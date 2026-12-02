/**
 * Armazém em SQLite, independente do driver (Tauri usa tauri-plugin-sql; os testes usam node:sqlite).
 *
 * Modelo: UMA linha por dia (`registro`), com os itens e o treino em JSON. Cada gravação é um único comando,
 * logo atômica: o plugin SQL do Tauri usa um pool de conexões e não dá para garantir uma transação entre
 * vários comandos. O banco só tem dado da pessoa; a TACO continua no código.
 *
 * Só usa `?` posicional (cada valor aparece uma vez, na ordem), que funciona em qualquer driver SQLite.
 */
import { normalizar } from './calculos.ts';
import { limparRegistro } from './armazem-memoria.ts';
import { migrarRegistro } from './migrar.ts';
import { PERFIL_PADRAO, type Armazem, type DataISO, type ItemConsumido, type Perfil, type Registro, type Treino } from './tipos.ts';

export interface BancoSql {
  executar(sql: string, params?: unknown[]): Promise<void>;
  consultar<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

/** Arquivo de backup/exportação (e o que o app antigo guardava no navegador). */
export interface Pacote {
  app: 'natty-fit';
  versao: 1;
  exportadoEm: string;
  perfil: Perfil;
  registros: Registro[];
}

/** O que a interface precisa além do `Armazem`: backup, restauração e "apagar tudo". */
export interface ArmazemApp extends Armazem {
  pacote(): Promise<Pacote>;
  restaurar(p: Pacote): Promise<void>;
  apagarTudo(): Promise<void>;
}

export const validarPacote = (p: unknown): p is Pacote =>
  !!p && typeof p === 'object' && (p as Pacote).app === 'natty-fit' && Array.isArray((p as Pacote).registros);

/** Cada item é uma versão do esquema, aplicada em ordem e uma só vez. Nunca edite uma antiga: acrescente. */
export const MIGRACOES_SQL: string[][] = [
  [
    `CREATE TABLE IF NOT EXISTS registro (
       data TEXT PRIMARY KEY,
       peso REAL,
       kcal REAL,
       nota TEXT,
       peso_estimado INTEGER NOT NULL DEFAULT 0,
       treino TEXT,
       itens TEXT,
       atualizado_em TEXT NOT NULL
     )`,
    `CREATE TABLE IF NOT EXISTS perfil (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL)`,
  ],
];

export async function prepararBanco(b: BancoSql): Promise<void> {
  await b.executar(`CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)`);
  const [linha] = await b.consultar<{ valor: string }>(`SELECT valor FROM meta WHERE chave = 'versao'`);
  let versao = Number(linha?.valor ?? 0);
  if (!Number.isInteger(versao) || versao < 0) versao = 0;
  if (versao > MIGRACOES_SQL.length) throw new Error(`O banco é de uma versão mais nova do app (${versao}). Atualize o Natty Fit.`);
  for (; versao < MIGRACOES_SQL.length; versao++) {
    for (const sql of MIGRACOES_SQL[versao]!) await b.executar(sql);
    await b.executar(`INSERT INTO meta (chave, valor) VALUES ('versao', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor`, [String(versao + 1)]);
  }
}

interface Linha {
  data: string; peso: number | null; kcal: number | null; nota: string | null;
  peso_estimado: number; treino: string | null; itens: string | null;
}

/** JSON que pode estar corrompido: nunca derruba a leitura do dia inteiro. */
function lerJson<T>(txt: string | null): T | undefined {
  if (!txt) return undefined;
  try { return JSON.parse(txt) as T; } catch { return undefined; /* dado ilegível: o dia abre sem esse detalhe */ }
}

function deLinha(l: Linha): Registro {
  const r: Registro = { data: l.data };
  if (l.peso != null) r.peso = l.peso;
  if (l.kcal != null) r.kcal = l.kcal;
  if (l.nota) r.nota = l.nota;
  if (l.peso_estimado && r.peso != null) r.pesoEstimado = true;
  const itens = lerJson<ItemConsumido[]>(l.itens);
  if (itens?.length) r.itens = itens;
  const treino = lerJson<Treino>(l.treino);
  if (treino?.feito) r.treino = treino;
  return migrarRegistro(r);
}

const UPSERT = `INSERT INTO registro (data, peso, kcal, nota, peso_estimado, treino, itens, atualizado_em)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(data) DO UPDATE SET peso = excluded.peso, kcal = excluded.kcal, nota = excluded.nota,
    peso_estimado = excluded.peso_estimado, treino = excluded.treino, itens = excluded.itens, atualizado_em = excluded.atualizado_em`;

export class ArmazemSql implements ArmazemApp {
  private banco: BancoSql;
  private constructor(banco: BancoSql) { this.banco = banco; }

  /**
   * Abre (e prepara) o banco. Se estiver vazio e houver um `legado` (os dados que o app guardava no navegador),
   * importa tudo em silêncio. O legado nunca é apagado por aqui.
   */
  static async abrir(banco: BancoSql, legado?: Pacote): Promise<ArmazemSql> {
    await prepararBanco(banco);
    const a = new ArmazemSql(banco);
    if (legado && validarPacote(legado) && await a.vazio()) await a.restaurar(legado);
    return a;
  }

  private async vazio(): Promise<boolean> {
    const [r] = await this.banco.consultar<{ n: number }>(`SELECT COUNT(*) AS n FROM registro`);
    const [p] = await this.banco.consultar<{ n: number }>(`SELECT COUNT(*) AS n FROM perfil`);
    return (r?.n ?? 0) === 0 && (p?.n ?? 0) === 0;
  }

  async listar(): Promise<Registro[]> {
    const linhas = await this.banco.consultar<Linha>(`SELECT data, peso, kcal, nota, peso_estimado, treino, itens FROM registro ORDER BY data`);
    return normalizar(linhas.map(deLinha));
  }

  async salvar(r: Registro): Promise<void> {
    const o = limparRegistro(r);
    await this.banco.executar(UPSERT, [
      o.data, o.peso ?? null, o.kcal ?? null, o.nota ?? null, o.pesoEstimado ? 1 : 0,
      o.treino?.feito ? JSON.stringify(o.treino) : null, o.itens?.length ? JSON.stringify(o.itens) : null,
      new Date().toISOString(),
    ]);
  }

  async salvarVarios(rs: Registro[]): Promise<void> { for (const r of rs) await this.salvar(r); }
  async remover(data: DataISO): Promise<void> { await this.banco.executar(`DELETE FROM registro WHERE data = ?`, [data]); }
  async limpar(): Promise<void> { await this.banco.executar(`DELETE FROM registro`); }

  async lerPerfil(): Promise<Perfil> {
    const [l] = await this.banco.consultar<{ json: string }>(`SELECT json FROM perfil WHERE id = 1`);
    return { ...PERFIL_PADRAO, ...(lerJson<Partial<Perfil>>(l?.json ?? null) ?? {}) };
  }

  async salvarPerfil(p: Perfil): Promise<void> {
    await this.banco.executar(`INSERT INTO perfil (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json`, [JSON.stringify(p)]);
  }

  async pacote(): Promise<Pacote> {
    return { app: 'natty-fit', versao: 1, exportadoEm: new Date().toISOString(), perfil: await this.lerPerfil(), registros: await this.listar() };
  }

  async restaurar(p: Pacote): Promise<void> {
    if (!validarPacote(p)) throw new Error('Arquivo de backup inválido.');
    await this.limpar();
    await this.salvarPerfil({ ...PERFIL_PADRAO, ...p.perfil });
    await this.salvarVarios(p.registros);
  }

  async apagarTudo(): Promise<void> {
    await this.limpar();
    await this.banco.executar(`DELETE FROM perfil`);
  }
}
