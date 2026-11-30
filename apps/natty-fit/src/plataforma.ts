/**
 * Tudo que depende de onde o app roda (navegador, Tauri desktop, Tauri mobile) fica aqui.
 * Hoje: implementação de navegador (localStorage + download de arquivo).
 * No Tauri: trocar ArmazemLocal por SQLite (tauri-plugin-sql) e salvarArquivo por plugin-fs.
 */
import { ArmazemMemoria, PERFIL_PADRAO, type Perfil, type Registro } from '@natty-fit/core';

const CHAVE = 'natty-fit:v1';

export interface Pacote {
  app: 'natty-fit';
  versao: 1;
  exportadoEm: string;
  perfil: Perfil;
  registros: Registro[];
}

export class ArmazemLocal extends ArmazemMemoria {
  constructor() {
    super();
    try {
      const raw = localStorage.getItem(CHAVE);
      if (raw) this.carregar(JSON.parse(raw) as Pacote);
    } catch { /* dado corrompido: começa vazio */ }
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
    if (p?.app !== 'natty-fit' || !Array.isArray(p.registros)) throw new Error('Arquivo de backup inválido.');
    this.carregar(p);
    await this.persistir();
  }
  async apagarTudo() {
    localStorage.removeItem(CHAVE);
    this.carregar({ perfil: { ...PERFIL_PADRAO }, registros: [] });
  }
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
