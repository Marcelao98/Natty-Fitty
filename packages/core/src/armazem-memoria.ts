import { normalizar } from './calculos.ts';
import { PERFIL_PADRAO, type Armazem, type DataISO, type Perfil, type Registro } from './tipos.ts';

/** Armazém em memória. Base para testes e para outras implementações (localStorage, etc.). */
export class ArmazemMemoria implements Armazem {
  protected regs = new Map<DataISO, Registro>();
  protected perfil: Perfil = { ...PERFIL_PADRAO };

  constructor(inicial: Registro[] = [], perfil?: Partial<Perfil>) {
    for (const r of inicial) this.regs.set(r.data, { ...r });
    if (perfil) this.perfil = { ...this.perfil, ...perfil };
  }
  /** chamado depois de cada mudança; subclasses persistem aqui */
  protected async persistir(): Promise<void> {}

  async listar() { return normalizar([...this.regs.values()].map(r => ({ ...r }))); }
  async salvar(r: Registro) { this.regs.set(r.data, limparRegistro(r)); await this.persistir(); }
  async salvarVarios(rs: Registro[]) { for (const r of rs) this.regs.set(r.data, limparRegistro(r)); await this.persistir(); }
  async remover(data: DataISO) { this.regs.delete(data); await this.persistir(); }
  async limpar() { this.regs.clear(); await this.persistir(); }
  async lerPerfil() { return { ...this.perfil }; }
  async salvarPerfil(p: Perfil) { this.perfil = { ...p }; await this.persistir(); }
}

/** Copia só o que é dado válido do registro (sem NaN, sem texto vazio). */
export function limparRegistro(r: Registro): Registro {
  const o: Registro = { data: r.data };
  if (r.peso != null && Number.isFinite(r.peso)) o.peso = r.peso;
  if (r.kcal != null && Number.isFinite(r.kcal)) o.kcal = r.kcal;
  if (r.nota?.trim()) o.nota = r.nota.trim();
  if (r.pesoEstimado && o.peso != null) o.pesoEstimado = true;
  if (r.itens?.length) o.itens = r.itens.map(i => ({ ...i }));
  if (r.treino?.feito) o.treino = { ...r.treino };
  return o;
}
