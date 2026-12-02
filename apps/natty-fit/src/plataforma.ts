/**
 * Tudo que depende de onde o app roda (navegador, Tauri desktop, Tauri mobile) fica aqui.
 * Armazenamento: SQLite no app de desktop (tauri-plugin-sql), localStorage no navegador.
 * Ainda falta: trocar salvarArquivo por plugin-fs no Tauri.
 */
import { ArmazemMemoria, ArmazemSql, PERFIL_PADRAO, validarPacote, type ArmazemApp, type BancoSql, type Pacote } from '@natty-fit/core';
import { emTauri } from './cerebro.ts';

export type { Pacote };

const CHAVE = 'natty-fit:v1';

/** Navegador: guarda tudo no localStorage (dados só neste navegador). */
export class ArmazemLocal extends ArmazemMemoria implements ArmazemApp {
  constructor() {
    super();
    const legado = lerLegado();
    if (legado) this.carregar(legado);
  }
  carregar(p: Pick<Pacote, 'perfil' | 'registros'>) {
    this.regs.clear();
    for (const r of p.registros ?? []) this.regs.set(r.data, r);
    this.perfil = { ...PERFIL_PADRAO, ...p.perfil };
  }
  async pacote(): Promise<Pacote> {
    return { app: 'natty-fit', versao: 1, exportadoEm: new Date().toISOString(), perfil: await this.lerPerfil(), registros: await this.listar() };
  }
  protected override async persistir() {
    const { perfil, registros } = await this.pacote();
    localStorage.setItem(CHAVE, JSON.stringify({ perfil, registros }));
  }
  async restaurar(p: Pacote) {
    if (!validarPacote(p)) throw new Error('Arquivo de backup inválido.');
    this.carregar(p);
    await this.persistir();
  }
  async apagarTudo() {
    localStorage.removeItem(CHAVE);
    this.carregar({ perfil: { ...PERFIL_PADRAO }, registros: [] });
  }
}

/** Os dados que versões antigas guardavam no navegador. Nunca são apagados por aqui. */
function lerLegado(): Pacote | null {
  try {
    const raw = localStorage.getItem(CHAVE);
    if (!raw) return null;
    const o = JSON.parse(raw) as Partial<Pacote>;
    return { app: 'natty-fit', versao: 1, exportadoEm: '', perfil: { ...PERFIL_PADRAO, ...o.perfil }, registros: Array.isArray(o.registros) ? o.registros : [] };
  } catch { return null; /* dado corrompido: começa vazio */ }
}

/**
 * Abre o armazém certo para onde o app roda:
 *  - app de desktop (Tauri): SQLite no disco; na primeira vez, importa em silêncio o que havia no localStorage;
 *  - navegador: localStorage.
 */
export async function abrirArmazem(): Promise<ArmazemApp> {
  if (!emTauri()) return new ArmazemLocal();
  const { default: Database } = await import('@tauri-apps/plugin-sql');
  const db = await Database.load('sqlite:natty-fit.db');
  const banco: BancoSql = {
    async executar(sql, params = []) { await db.execute(sql, params); },
    async consultar<T>(sql: string, params: unknown[] = []) { return db.select<T[]>(sql, params); },
  };
  return ArmazemSql.abrir(banco, lerLegado() ?? undefined);
}

export function salvarArquivo(nome: string, conteudo: string, tipo = 'text/plain') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: `${tipo};charset=utf-8` }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function lerArquivo(aceita: string): Promise<{ nome: string; texto: string } | null> {
  return new Promise(res => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept: aceita });
    i.onchange = async () => { const f = i.files?.[0]; res(f ? { nome: f.name, texto: await f.text() } : null); };
    i.oncancel = () => res(null);
    i.click();
  });
}
