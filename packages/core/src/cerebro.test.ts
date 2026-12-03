// Cérebro: fila agnóstica de modelos + cliente do Benjamim, testados com um Benjamim falso (sem rede).
import { describe, expect, it } from 'vitest';
import { CerebroBenjamim, ConexaoBenjamim, FilaDeCerebros, lerPasso, type Cerebro, type FabricaWS } from './index.ts';

const cerebroFixo = (id: string, resposta: string | Error): Cerebro => ({
  id, nome: id.toUpperCase(),
  async pensar() { if (resposta instanceof Error) throw resposta; return resposta; },
});
const json = (o: unknown) => JSON.stringify(o);

describe('lerPasso (o protocolo do agente)', () => {
  it('lê ferramentas e fala, mesmo cercadas de texto', () => {
    expect(lerPasso('claro!\n```json\n' + json({ ferramentas: [{ nome: 'ver_dia', args: { data: '2026-11-30' } }] }) + '\n```')).toEqual({ tipo: 'ferramentas', chamadas: [{ nome: 'ver_dia', args: { data: '2026-11-30' } }] });
    expect(lerPasso(json({ fala: '  Oi, mestre.  ' }))).toEqual({ tipo: 'fala', fala: 'Oi, mestre.' });
  });
  it('ferramentas vencem a fala e os args malformados viram {}', () => {
    expect(lerPasso(json({ fala: 'x', ferramentas: [{ nome: 'ver_dia', args: 'oi' }, { nome: 5 }] }))).toEqual({ tipo: 'ferramentas', chamadas: [{ nome: 'ver_dia', args: {} }, { nome: '5', args: {} }] });
  });
  it('limita o número de chamadas por rodada', () => {
    const r = lerPasso(json({ ferramentas: Array.from({ length: 40 }, () => ({ nome: 'ver_dia', args: {} })) }));
    expect(r.tipo === 'ferramentas' && r.chamadas.length).toBe(10);
  });
  it('recusa o que não é confiável (o cérebro vai de castigo e a fila segue)', () => {
    for (const lixo of ['Claude usage limit reached', '', '{', '{"fala": ""}', '{"fala": 5}', '{"ferramentas": []}', '[1,2]']) expect(() => lerPasso(lixo), lixo).toThrow();
  });
});

describe('fila de cérebros', () => {
  it('pula quem falha (ou responde lixo) e coloca de castigo', async () => {
    let agora = 0;
    const fila = new FilaDeCerebros([
      cerebroFixo('claude', new Error('usage limit')),
      cerebroFixo('codex', 'sem json aqui'),
      cerebroFixo('opencode', json({ fala: 'Oi, mestre.' })),
    ], { castigoMs: 1000, agora: () => agora });
    const r = await fila.pensarCom('x', lerPasso);
    expect(r.cerebro.id).toBe('opencode');
    expect(r.valor).toEqual({ tipo: 'fala', fala: 'Oi, mestre.' });
    expect(r.pulados.map(p => p.cerebro.id)).toEqual(['claude', 'codex']);
    expect(fila.disponiveis().map(c => c.id)).toEqual(['opencode']);
    agora = 2000;
    expect(fila.disponiveis()).toHaveLength(3);
  });
  it('erro quando ninguém responde', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('a', new Error('x'))]);
    await expect(fila.pensarCom('x', lerPasso)).rejects.toThrow(/nenhum cérebro/);
  });
  it('estado para a tela de Ajustes', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('a', new Error('sem login')), cerebroFixo('b', json({ fala: 'ok' }))]);
    await fila.pensarCom('x', lerPasso);
    expect(fila.estado().map(e => [e.id, e.situacao])).toEqual([['a', 'descansando'], ['b', 'ok']]);
  });
});

// ---------- Benjamim falso ----------
type Roteiro = (m: Record<string, unknown>, responder: (x: unknown) => void) => void;
function benjamimFalso(roteiro: Roteiro, enviados: Record<string, unknown>[] = []): FabricaWS {
  return class {
    onopen: ((e: unknown) => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onclose: ((e: unknown) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    readyState = 1;
    constructor(_url: string) { setTimeout(() => this.onopen?.({}), 0); }
    send(d: string) {
      const m = JSON.parse(d);
      enviados.push(m);
      const responder = (x: unknown) => setTimeout(() => this.onmessage?.({ data: JSON.stringify(x) }), 0);
      if (m.type === 'hello') return responder(m.token === 'certo' ? { type: 'hello.ok', serverVersion: '0.1', protocolVersion: 1 } : { type: 'hello.denied', reason: 'bad token' });
      roteiro(m, responder);
    }
    close() { setTimeout(() => this.onclose?.({}), 0); }
  };
}

describe('cérebro Benjamim', () => {
  const evento = (event: Record<string, unknown>) => ({ type: 'event', event });

  it('cria sessão, manda o prompt, junta o texto e recusa ferramentas', async () => {
    const enviados: Record<string, unknown>[] = [];
    const WS = benjamimFalso((m, r) => {
      if (m.type === 'session.create') r({ type: 'session.created', reqId: m.reqId, sessionId: 's1', agentId: m.agentId });
      if (m.type === 'prompt.send') {
        r(evento({ type: 'permission_request', sessionId: 's1', requestId: 'p1', title: 'ler arquivo', options: [{ optionId: 'ok', name: 'Permitir', kind: 'allow_once' }, { optionId: 'nao', name: 'Recusar', kind: 'reject_once' }] }));
        r(evento({ type: 'message_delta', sessionId: 's1', messageId: 'm1', text: '{"fala": "Oi' }));
        r(evento({ type: 'message_delta', sessionId: 's1', messageId: 'm1', text: ', mestre.", "acoes": []}' }));
        r(evento({ type: 'turn_end', sessionId: 's1', stopReason: 'end_turn' }));
      }
    }, enviados);
    const c = new CerebroBenjamim(new ConexaoBenjamim({ url: 'http://127.0.0.1:7777', token: 'certo', WebSocket: WS }), { id: 'claude', label: 'Claude Code' }, { pasta: '/tmp/natty' });
    const txt = await c.pensar('oi');
    expect(lerPasso(txt)).toEqual({ tipo: 'fala', fala: 'Oi, mestre.' });
    expect(enviados.find(m => m.type === 'session.create')).toMatchObject({ agentId: 'claude', cwd: '/tmp/natty' });
    expect(enviados.find(m => m.type === 'permission.respond')).toMatchObject({ requestId: 'p1', optionId: 'nao' });
  });

  it('erro do agente (ex.: limite de uso) rejeita para a fila seguir', async () => {
    const WS = benjamimFalso((m, r) => {
      if (m.type === 'session.create') r({ type: 'session.created', reqId: m.reqId, sessionId: 's1', agentId: m.agentId });
      if (m.type === 'prompt.send') {
        r(evento({ type: 'error', sessionId: 's1', code: 'agent_error', message: 'usage limit reached' }));
        r(evento({ type: 'turn_end', sessionId: 's1', stopReason: 'end_turn' }));
      }
    });
    const c = new CerebroBenjamim(new ConexaoBenjamim({ url: 'http://127.0.0.1:7777', token: 'certo', WebSocket: WS }), { id: 'claude', label: 'Claude' }, { pasta: '/tmp' });
    await expect(c.pensar('oi')).rejects.toThrow(/usage limit/);
  });

  it('token errado vira erro claro', async () => {
    const con = new ConexaoBenjamim({ url: 'http://127.0.0.1:7777', token: 'errado', WebSocket: benjamimFalso(() => {}) });
    await expect(con.conectar()).rejects.toThrow(/recusou/);
  });

  it('lista os agentes', async () => {
    const WS = benjamimFalso((m, r) => {
      if (m.type === 'agents.list') r({ type: 'agents', reqId: m.reqId, agents: [{ id: 'codex', label: 'Codex', status: 'ready' }] });
    });
    const con = new ConexaoBenjamim({ url: 'http://127.0.0.1:7777', token: 'certo', WebSocket: WS });
    expect(await con.agentes()).toEqual([{ id: 'codex', label: 'Codex', status: 'ready', modelos: undefined }]);
  });
});
