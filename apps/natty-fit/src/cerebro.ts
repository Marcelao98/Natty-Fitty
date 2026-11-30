/**
 * Liga a Natty ao Benjamim conforme os Ajustes. A fila troca de agente sozinha
 * quando um falha (cota, login, offline); sem nenhum, ela volta às regras.
 */
import { CerebroBenjamim, ConexaoBenjamim, FilaDeCerebros, instrucoesCerebro, type ConfigCerebro } from '@natty-fit/core';

let atual: { chave: string; conexao: ConexaoBenjamim; fila: FilaDeCerebros } | null = null;

export const CONFIG_PADRAO: ConfigCerebro = { ativo: false, url: 'http://127.0.0.1:7777', token: '', pasta: '', fila: ['claude', 'codex', 'opencode'] };

const emTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** No app de desktop, cria a pasta do cérebro com a personalidade (AGENTS.md/CLAUDE.md). */
export async function prepararPasta(pasta?: string): Promise<string | null> {
  if (!emTauri()) return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('preparar_cerebro', { pasta: pasta || null, instrucoes: instrucoesCerebro() });
}

export function filaDeCerebros(cfg: ConfigCerebro | undefined): FilaDeCerebros | undefined {
  if (!cfg?.ativo || !cfg.token || !cfg.pasta || !cfg.fila.length) return undefined;
  const chave = JSON.stringify(cfg);
  if (atual?.chave === chave) return atual.fila;
  atual?.conexao.fechar();
  const conexao = new ConexaoBenjamim({ url: cfg.url, token: cfg.token });
  const fila = new FilaDeCerebros(cfg.fila.map(id => new CerebroBenjamim(conexao, { id, label: NOMES[id] ?? id }, { pasta: cfg.pasta })));
  atual = { chave, conexao, fila };
  return fila;
}

export async function testarBenjamim(cfg: ConfigCerebro) {
  const con = new ConexaoBenjamim({ url: cfg.url, token: cfg.token });
  try { return await con.agentes(); } finally { con.fechar(); }
}

const NOMES: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' };
export const nomeAgente = (id: string) => NOMES[id] ?? id;
