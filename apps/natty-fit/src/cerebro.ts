/**
 * Cérebro da Natty. No app de desktop, ela liga o Benjamim embutido sozinha (um interruptor).
 * No navegador (modo dev), dá para apontar para um Benjamim rodando à mão.
 * A fila troca de agente quando um falha (cota, login, offline); sem nenhum, ela volta às regras.
 */
import { CerebroBenjamim, ConexaoBenjamim, FilaDeCerebros, instrucoesCerebro, type ConfigCerebro } from '@natty-fit/core';

let atual: { chave: string; conexao: ConexaoBenjamim; fila: FilaDeCerebros } | null = null;

export const CONFIG_PADRAO: ConfigCerebro = { ativo: false, url: 'http://127.0.0.1:7777', token: '', pasta: '', fila: ['claude', 'codex', 'opencode'] };
const ORDEM = ['claude', 'codex', 'opencode'];

export const emTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export interface AgenteLocal { id: string; label: string; instalado: boolean; dica: string }
export interface StatusIa { ok: boolean; url: string; token: string; pasta: string; node: string | null; agentes: AgenteLocal[]; erro: string | null }

async function invocar<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

/** Liga o Benjamim embutido e devolve a configuração pronta para usar. */
export async function ligarIa(filaAtual?: string[]): Promise<{ status: StatusIa; config?: ConfigCerebro }> {
  const status = await invocar<StatusIa>('ligar_ia', { instrucoes: instrucoesCerebro() });
  if (!status.ok) return { status };
  const instalados = status.agentes.filter(a => a.instalado).map(a => a.id);
  const base = filaAtual?.length ? filaAtual : ORDEM;
  const fila = [...base.filter(id => instalados.includes(id)), ...instalados.filter(id => !base.includes(id))];
  return { status, config: { ativo: true, url: status.url, token: status.token, pasta: status.pasta, fila } };
}

export const desligarIa = () => (emTauri() ? invocar<void>('desligar_ia') : Promise.resolve());

/** Modo manual: só cria a pasta do cérebro. */
export async function prepararPasta(pasta?: string): Promise<string | null> {
  if (!emTauri()) return null;
  return invocar<string>('preparar_cerebro', { pasta: pasta || null, instrucoes: instrucoesCerebro() });
}

export function filaDeCerebros(cfg: ConfigCerebro | undefined): FilaDeCerebros | undefined {
  if (!cfg?.ativo || !cfg.token || !cfg.pasta || !cfg.fila.length) return undefined;
  const chave = JSON.stringify(cfg);
  if (atual?.chave === chave) return atual.fila;
  atual?.conexao.fechar();
  const conexao = new ConexaoBenjamim({ url: cfg.url, token: cfg.token });
  // Como no Benjamim: a IA escolhida é sempre tentada primeiro; a reserva só cobre a mensagem em que ela falhar.
  const fila = new FilaDeCerebros(cfg.fila.map(id => new CerebroBenjamim(conexao, { id, label: nomeAgente(id) }, { pasta: cfg.pasta, ...(cfg.modelos?.[id] ? { modelo: cfg.modelos[id] } : {}) })), { castigoMs: 0 });
  atual = { chave, conexao, fila };
  return fila;
}

/** Deixa o agente principal pronto em segundo plano, para a primeira resposta não esperar ele iniciar. */
export function aquecerIa(cfg: ConfigCerebro | undefined) {
  const principal = filaDeCerebros(cfg)?.cerebros[0];
  if (principal instanceof CerebroBenjamim) principal.aquecer().catch(() => { /* a fila trata na hora de usar */ });
}

/** Situação de cada agente na fila atual (ok, descansando por limite/erro, ainda não usado). */
export const estadoDaFila = () => atual?.fila.estado() ?? [];

const cacheModelos = new Map<string, { id: string; label: string }[]>();
/** Modelos que um agente oferece (consulta uma vez por sessão do app). */
export async function modelosDoAgente(cfg: ConfigCerebro, agentId: string) {
  if (cacheModelos.has(agentId)) return cacheModelos.get(agentId)!;
  const con = atual?.conexao ?? new ConexaoBenjamim({ url: cfg.url, token: cfg.token });
  const lista = await con.modelosDe(agentId, cfg.pasta);
  cacheModelos.set(agentId, lista);
  return lista;
}

export async function testarBenjamim(cfg: ConfigCerebro) {
  const con = new ConexaoBenjamim({ url: cfg.url, token: cfg.token });
  try { return await con.agentes(); } finally { con.fechar(); }
}

const NOMES: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' };
export const nomeAgente = (id: string) => NOMES[id] ?? id;
