/**
 * "Meus pratos": o que a pessoa come todo dia e nenhuma tabela traz (bauru, PF, marmita, a feijoada da casa dela).
 * Um prato é só uma LISTA de ingredientes com fonte e gramas; as calorias saem sempre da soma deles.
 */
import { ALIMENTOS, chaveBusca, type ItemPedido, type ItemResolvido } from './alimentos/index.ts';
import type { ItemPrato, Prato, ProdutoOff } from './tipos.ts';

export const MAX_PRATOS = 50;
export const MAX_ITENS_PRATO = 20;

/** A chave de um prato: o nome sem acento, no singular ("Baurus" e "bauru" são o mesmo prato). */
export const chavePrato = (nome: string) => chaveBusca(nome);
export const pesoDoPrato = (p: Prato) => p.itens.reduce((a, i) => a + i.gramas, 0);

/** Por que um nome não serve (ou null se serve). */
export function problemaNoNome(nome: string): string | null {
  const n = nome.trim();
  if (n.length < 2) return 'O nome do prato precisa ter pelo menos 2 letras.';
  if (n.length > 40) return 'O nome do prato é longo demais (máximo 40 letras).';
  if (/[\d]/.test(n)) return 'O nome do prato não pode ter números (eles confundem com quantidades).';
  if (!chavePrato(n)) return 'Não entendi o nome do prato.';
  return null;
}

/** Um prato a partir de itens JÁ resolvidos e confirmados (nunca de números soltos). */
export function montarPrato(nome: string, itens: Extract<ItemResolvido, { ok: true }>[], agora: Date): Prato {
  return {
    nome: nome.trim(),
    criadoEm: agora.toISOString(),
    itens: itens.map((i): ItemPrato => ({
      alimento: i.pedido.alimento.slice(0, 80),
      gramas: Math.round(i.gramas * 10) / 10,
      ...(i.taco.fonte === 'OFF' ? { codigo: i.taco.codigo } : { id: i.taco.id }),
    })),
  };
}

const PESO: [RegExp, number][] = [[/^(g|gr|grama|gramas)$/, 1], [/^(kg|quilo|quilos|kilo|kilos)$/, 1000], [/^(ml|mililitro|mililitros)$/, 1], [/^(l|litro|litros)$/, 1000]];

/**
 * Troca "comi 2 baurus" pelos ingredientes do bauru, na quantidade certa. "200 g de feijoada" vira a fração do peso do prato.
 * O resto do pedido passa como está.
 */
export function expandirPratos(itens: ItemPedido[], pratos: Record<string, Prato> | undefined): ItemPedido[] {
  if (!pratos) return itens;
  return itens.flatMap(it => {
    const prato = it.id == null && !it.codigo ? pratos[chavePrato(it.alimento)] : undefined;
    if (!prato) return [it];
    const q = it.quantidade ?? 1;
    const unidade = (it.unidade ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const peso = PESO.find(([r]) => r.test(unidade))?.[1];
    const fator = peso != null ? (pesoDoPrato(prato) > 0 ? (q * peso) / pesoDoPrato(prato) : 0) : q;
    return prato.itens.map((p): ItemPedido => ({
      alimento: p.alimento, quantidade: Math.round(p.gramas * fator * 10) / 10, unidade: 'g', prato: prato.nome,
      ...(p.id != null ? { id: p.id } : {}), ...(p.codigo ? { codigo: p.codigo } : {}),
    }));
  });
}

export interface TotaisPrato { kcal: number; proteina: number; carb: number; gord: number; completo: boolean }

/** Calorias e macros de UMA porção do prato (a soma dos ingredientes). `completo` = todos os ingredientes ainda existem. */
export function totaisDoPrato(p: Prato, produtos?: Record<string, ProdutoOff>): TotaisPrato {
  const t = { kcal: 0, proteina: 0, carb: 0, gord: 0, completo: true };
  for (const i of p.itens) {
    const a = i.id != null ? ALIMENTOS.find(x => x.id === i.id) : undefined;
    const o = i.codigo ? produtos?.[i.codigo] : undefined;
    const base = a ?? o;
    if (!base) { t.completo = false; continue; }
    const f = i.gramas / 100;
    t.kcal += base.kcal * f; t.proteina += (base.prot ?? 0) * f; t.carb += (base.carb ?? 0) * f; t.gord += (base.gord ?? 0) * f;
  }
  const r = (n: number) => Math.round(n * 10) / 10;
  return { kcal: Math.round(t.kcal), proteina: r(t.proteina), carb: r(t.carb), gord: r(t.gord), completo: t.completo };
}

const g = (n: number) => String(n).replace('.', ',');

export function descreverPrato(p: Prato, produtos?: Record<string, ProdutoOff>): string {
  const t = totaisDoPrato(p, produtos);
  const ings = p.itens.map(i => `${g(Math.round(i.gramas))} g de ${(i.id != null ? ALIMENTOS.find(a => a.id === i.id)?.nome.split(',')[0] : undefined) ?? i.alimento}`).join(', ');
  return `**${p.nome}** (${ings}) = **${t.kcal} kcal** · P ${g(t.proteina)} C ${g(t.carb)} G ${g(t.gord)} g${t.completo ? '' : ' (faltam ingredientes na base)'}`;
}
