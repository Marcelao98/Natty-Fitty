/** Como um item resolvido (já com fonte e conta feita) vira o que fica gravado no dia. Compartilhado pelas regras e pelo agente. */
import { fonteDe, type ItemResolvido } from './alimentos/index.ts';
import type { ItemConsumido, Refeicao } from './tipos.ts';
import { formatar as f } from './numeros.ts';

export function paraItemConsumido(i: Extract<ItemResolvido, { ok: true }>, qual?: Refeicao): ItemConsumido {
  const q = i.pedido.quantidade ?? 1;
  return {
    nome: i.taco.nome, gramas: i.gramas, kcal: i.kcal,
    ...(fonteDe(i.taco) === 'OFF' ? { codigoBarras: i.taco.codigo } : { tacoId: i.taco.id }),
    ...(i.prot != null ? { proteina: i.prot } : {}), ...(i.carb != null ? { carb: i.carb } : {}),
    ...(i.gord != null ? { gord: i.gord } : {}), ...(i.fibra != null ? { fibra: i.fibra } : {}),
    ...(qual ? { refeicao: qual } : {}),
    ...(i.pedido.prato ? { prato: i.pedido.prato } : {}),
    ...(i.pedido.estimado ? { estimado: true as const } : {}),
    medida: i.medida === 'g' || i.medida === 'ml' ? `${i.gramas} ${i.medida}` : `${f(q, Number.isInteger(q) ? 0 : 1)} × ${i.medida.toLowerCase()}`,
    fonte: fonteDe(i.taco),
  };
}
