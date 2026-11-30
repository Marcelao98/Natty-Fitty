/**
 * Cérebro que pensa através do Benjamim (gateway local de agentes, protocolo WebSocket v1).
 * Cada agente do Benjamim (Claude Code, Codex, OpenCode...) vira um Cerebro; a FilaDeCerebros
 * troca de agente sozinha quando um falha (cota, login, offline).
 *
 * Cliente mínimo escrito a partir de @benjamim/core/protocol (v1). Quando o pacote for publicado,
 * dá para trocar por BenjamimClient sem mudar a interface Cerebro.
 */
import type { Cerebro } from './cerebro.ts';

export const BENJAMIM_PROTOCOLO = 1;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Msg = { type: string; reqId?: string; [k: string]: any };

export interface AgenteBenjamim { id: string; label: string; status: string; modelos?: { id: string; label: string }[] }

/** Construtor de WebSocket (o do navegador, o global do Node 22, ou um falso nos testes). */
export type FabricaWS = new (url: string) => {
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: unknown) => void) | null;
  onerror: ((e: unknown) => void) | null;
  send(d: string): void;
  close(): void;
  readyState: number;
};

export class ErroBenjamim extends Error {
  codigo: string;
  constructor(codigo: string, mensagem: string) { super(mensagem); this.codigo = codigo; }
}

const urlWS = (url: string) => {
  const u = new URL(url);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.pathname = `${u.pathname.replace(/\/$/, '')}/ws`;
  u.hash = ''; u.search = '';
  return u.toString();
};

const RESPOSTAS = new Set(['agents', 'session.created', 'sessions', 'session.history']);

export class ConexaoBenjamim {
  private ws: InstanceType<FabricaWS> | null = null;
  private aberta: Promise<void> | null = null;
  private seq = 0;
  private pendentes = new Map<string, { ok: (m: Msg) => void; erro: (e: Error) => void }>();
  private ouvintes = new Set<(m: Msg) => void>();
  private opcoes: { url: string; token: string; WebSocket?: FabricaWS; timeoutMs?: number };

  constructor(opcoes: { url: string; token: string; WebSocket?: FabricaWS; timeoutMs?: number }) { this.opcoes = opcoes; }

  /** Conecta (uma vez) e faz o `hello`. Reconecta sozinha na próxima chamada se a conexão cair. */
  conectar(): Promise<void> {
    if (this.aberta) return this.aberta;
    const WS = this.opcoes.WebSocket ?? (globalThis as any).WebSocket as FabricaWS | undefined;
    if (!WS) return Promise.reject(new ErroBenjamim('sem_websocket', 'WebSocket indisponível neste ambiente'));
    this.aberta = new Promise<void>((ok, erro) => {
      let ws: InstanceType<FabricaWS>;
      try { ws = new WS(urlWS(this.opcoes.url)); } catch (e) { erro(new ErroBenjamim('url', (e as Error).message)); return; }
      this.ws = ws;
      const t = setTimeout(() => { erro(new ErroBenjamim('timeout', 'Benjamim não respondeu')); ws.close(); }, this.opcoes.timeoutMs ?? 5000);
      ws.onopen = () => ws.send(JSON.stringify({ type: 'hello', token: this.opcoes.token, clientVersion: 'natty-fit/0.1', protocolVersion: BENJAMIM_PROTOCOLO }));
      ws.onerror = () => { clearTimeout(t); erro(new ErroBenjamim('offline', 'Benjamim não está rodando nesse endereço')); };
      ws.onclose = () => {
        clearTimeout(t);
        this.ws = null; this.aberta = null;
        for (const p of this.pendentes.values()) p.erro(new ErroBenjamim('fechou', 'conexão com o Benjamim caiu'));
        this.pendentes.clear();
        for (const o of this.ouvintes) o({ type: '__fechou' });
      };
      ws.onmessage = e => {
        let m: Msg;
        try { m = JSON.parse(String(e.data)); } catch { return; }
        if (m.type === 'hello.ok') { clearTimeout(t); ok(); }
        else if (m.type === 'hello.denied') { clearTimeout(t); erro(new ErroBenjamim('token', `Benjamim recusou: ${m.reason ?? 'token inválido'}`)); ws.close(); }
        if (m.reqId && this.pendentes.has(m.reqId) && (RESPOSTAS.has(m.type) || m.type === 'error')) {
          const p = this.pendentes.get(m.reqId)!; this.pendentes.delete(m.reqId);
          if (m.type === 'error') p.erro(new ErroBenjamim(m.code, m.message)); else p.ok(m);
        }
        for (const o of this.ouvintes) o(m);
      };
    });
    this.aberta.catch(() => { this.aberta = null; });
    return this.aberta;
  }

  enviar(m: Msg): string {
    if (!this.ws) throw new ErroBenjamim('fechou', 'sem conexão com o Benjamim');
    const reqId = m.reqId ?? `n${++this.seq}`;
    this.ws.send(JSON.stringify({ ...m, reqId }));
    return reqId;
  }

  async pedir(m: Msg): Promise<Msg> {
    await this.conectar();
    return new Promise((ok, erro) => {
      const reqId = `n${++this.seq}`;
      this.pendentes.set(reqId, { ok, erro });
      try { this.enviar({ ...m, reqId }); } catch (e) { this.pendentes.delete(reqId); erro(e as Error); }
    });
  }

  ouvir(f: (m: Msg) => void): () => void { this.ouvintes.add(f); return () => this.ouvintes.delete(f); }

  async agentes(): Promise<AgenteBenjamim[]> {
    const r = await this.pedir({ type: 'agents.list' });
    return (r.agents as any[]).map(a => ({
      id: a.id, label: a.label, status: a.status,
      modelos: a.capabilities?.models?.map((x: any) => ({ id: String(x.id ?? x.modelId ?? x), label: String(x.label ?? x.name ?? x.id ?? x) })),
    }));
  }

  /** Modelos de um agente. O agente só informa depois de abrir uma sessão (não gasta tokens). */
  async modelosDe(agentId: string, pasta: string): Promise<{ id: string; label: string }[]> {
    let lista = (await this.agentes()).find(a => a.id === agentId)?.modelos;
    if (!lista?.length) {
      const s = await this.pedir({ type: 'session.create', agentId, cwd: pasta });
      try { this.enviar({ type: 'session.close', sessionId: s.sessionId }); } catch { /* */ }
      lista = (await this.agentes()).find(a => a.id === agentId)?.modelos;
    }
    return lista ?? [];
  }

  fechar() { this.ws?.close(); }
}

export interface OpcoesCerebroBenjamim {
  /** Pasta de trabalho do agente (precisa existir e estar em `allowedRoots` do Benjamim). */
  pasta: string;
  /** Tempo máximo de um turno. Padrão 90 s (o primeiro uso de `npx` pode demorar). */
  timeoutMs?: number;
  /** Abre uma sessão nova a cada N turnos, para o histórico do agente não crescer à toa. */
  turnosPorSessao?: number;
  modelo?: string;
}

export class CerebroBenjamim implements Cerebro {
  private sessao: string | null = null;
  private turnos = 0;
  private conexao: ConexaoBenjamim;
  private agente: { id: string; label: string };
  private opcoes: OpcoesCerebroBenjamim;

  constructor(conexao: ConexaoBenjamim, agente: { id: string; label: string }, opcoes: OpcoesCerebroBenjamim) {
    this.conexao = conexao; this.agente = agente; this.opcoes = opcoes;
  }

  get id() { return this.agente.id; }
  get nome() { return this.agente.label; }

  private abrindo: Promise<string> | null = null;

  /** Sobe o agente e abre a sessão antes da primeira mensagem (o agente leva ~2-3 s para iniciar). */
  async aquecer(): Promise<void> { await this.conexao.conectar(); await this.garantirSessao(); }

  private garantirSessao(): Promise<string> {
    if (this.sessao && this.turnos < (this.opcoes.turnosPorSessao ?? 12)) return Promise.resolve(this.sessao);
    // aquecer() e pensar() podem chegar juntos: os dois esperam a mesma sessão
    this.abrindo ??= this.abrirSessao().finally(() => { this.abrindo = null; });
    return this.abrindo;
  }

  private async abrirSessao(): Promise<string> {
    if (this.sessao) { try { this.conexao.enviar({ type: 'session.close', sessionId: this.sessao }); } catch { /* ignora */ } }
    const r = await this.conexao.pedir({ type: 'session.create', agentId: this.agente.id, cwd: this.opcoes.pasta, ...(this.opcoes.modelo ? { model: this.opcoes.modelo } : {}) });
    this.sessao = r.sessionId as string; this.turnos = 0;
    return this.sessao;
  }

  async pensar(prompt: string, sinal?: AbortSignal): Promise<string> {
    await this.conexao.conectar();
    const sid = await this.garantirSessao();
    this.turnos++;
    return new Promise<string>((ok, erro) => {
      const textos = new Map<string, string>();
      let reqPrompt = '';
      const fim = (e?: Error) => {
        clearTimeout(t); parar(); sinal?.removeEventListener('abort', abortar);
        if (e) { this.sessao = null; erro(e); return; }
        const lista = [...textos.values()];
        ok(lista.findLast(x => x.includes('{')) ?? lista.join('\n'));
      };
      const abortar = () => { try { this.conexao.enviar({ type: 'prompt.cancel', sessionId: sid }); } catch { /* */ } fim(new ErroBenjamim('cancelado', 'cancelado')); };
      const t = setTimeout(() => { try { this.conexao.enviar({ type: 'prompt.cancel', sessionId: sid }); } catch { /* */ } fim(new ErroBenjamim('timeout', `${this.nome} demorou demais`)); }, this.opcoes.timeoutMs ?? 90_000);
      sinal?.addEventListener('abort', abortar);
      const parar = this.conexao.ouvir(m => {
        if (m.type === '__fechou') return fim(new ErroBenjamim('fechou', 'conexão com o Benjamim caiu'));
        if (m.type === 'error' && (m.reqId === reqPrompt || m.sessionId === sid)) return fim(new ErroBenjamim(m.code, m.message));
        if (m.type !== 'event') return;
        const ev = m.event as Msg;
        if (ev.type === 'status' && ev.agentId === this.agente.id && ev.state === 'crashed') return fim(new ErroBenjamim('crash', `${this.nome} caiu`));
        if (ev.sessionId !== sid) return;
        switch (ev.type) {
          case 'message_delta': textos.set(ev.messageId, (textos.get(ev.messageId) ?? '') + ev.text); break;
          case 'permission_request': {
            // A Natty nunca deixa o agente usar ferramentas: recusa tudo.
            const recusa = (ev.options as any[]).find(o => o.kind === 'reject_once') ?? (ev.options as any[]).find(o => o.kind === 'reject_always');
            try {
              if (recusa) this.conexao.enviar({ type: 'permission.respond', requestId: ev.requestId, optionId: recusa.optionId });
              else this.conexao.enviar({ type: 'prompt.cancel', sessionId: sid });
            } catch { /* */ }
            break;
          }
          case 'error': return fim(new ErroBenjamim(ev.code, ev.message));
          case 'turn_end':
            if (ev.stopReason === 'end_turn' || ev.stopReason === 'max_turn_requests') return fim();
            return fim(new ErroBenjamim(ev.stopReason, `${this.nome} parou: ${ev.stopReason}`));
        }
      });
      try { reqPrompt = this.conexao.enviar({ type: 'prompt.send', sessionId: sid, text: prompt }); }
      catch (e) { fim(e as Error); }
    });
  }
}
