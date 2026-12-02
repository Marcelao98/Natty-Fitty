/**
 * Migração SILENCIOSA dos registros antigos (a pessoa não vê nem responde nada).
 *
 * Itens antigos só gravavam a proteína. Como o nome gravado é o nome exato da TACO e as gramas também, os
 * macros que faltam saem da MESMA conta que seria feita na hora (valor da TACO × gramas / 100). Se o nome não
 * bate com nenhum alimento da TACO, o item fica como está ("sem detalhe") e nada é inventado.
 */
import { ALIMENTOS } from './alimentos/index.ts';
import type { ItemConsumido, Registro } from './tipos.ts';

const POR_NOME = new Map(ALIMENTOS.map(a => [a.nome, a]));
const r1 = (n: number) => Math.round(n * 10) / 10;

export function migrarItem(i: ItemConsumido): ItemConsumido {
  if (i.fonte === 'pessoa' || i.fonte === 'OFF') return i; // calorias da pessoa e produtos de mercado: nada a recalcular
  const a = POR_NOME.get(i.nome);
  if (!a) return i;
  const f = i.gramas / 100;
  return {
    ...i,
    tacoId: i.tacoId ?? a.id,
    proteina: i.proteina ?? (a.prot != null ? r1(a.prot * f) : undefined),
    carb: i.carb ?? (a.carb != null ? r1(a.carb * f) : undefined),
    gord: i.gord ?? (a.gord != null ? r1(a.gord * f) : undefined),
    fibra: i.fibra ?? (a.fibra != null ? r1(a.fibra * f) : undefined),
  };
}

export function migrarRegistro(r: Registro): Registro {
  if (!r.itens?.length) return r;
  return { ...r, itens: r.itens.map(migrarItem) };
}

export const migrarRegistros = (rs: Registro[]): Registro[] => rs.map(migrarRegistro);
