/**
 * Macros e totais do dia, sempre DERIVADOS dos itens gravados (nada é guardado em duplicidade).
 *
 * Um dia pode ter calorias sem detalhe ("hoje deu 1800 kcal"): essas calorias contam no total, mas não têm macros.
 * Por isso os percentuais vêm com a `cobertura` (fração das calorias do dia que tem detalhe) e nunca inventam macros.
 */
import type { ItemConsumido, Refeicao, Registro } from './tipos.ts';

export interface Macros { proteina: number; carb: number; gord: number; fibra: number }
export type GrupoRefeicao = Refeicao | 'sem';
export const REFEICOES: readonly Refeicao[] = ['cafe', 'almoco', 'lanche', 'jantar', 'ceia'];
export const NOME_REFEICAO: Record<GrupoRefeicao, string> = { cafe: 'café da manhã', almoco: 'almoço', lanche: 'lanche', jantar: 'jantar', ceia: 'ceia', sem: 'sem refeição' };

export interface TotaisDia {
  /** total de calorias do dia (o gravado em `Registro.kcal`) */
  kcal: number;
  /** calorias que têm detalhe de macros (itens da TACO com carb e gord) */
  kcalDetalhadas: number;
  /** o resto (calorias informadas sem detalhe, ou itens antigos sem macros) */
  kcalSemDetalhe: number;
  /** fração (0..1) das calorias do dia com detalhe. 0 se o dia não tem calorias. */
  cobertura: number;
  /** soma dos macros dos itens com detalhe */
  macros: Macros;
  /** % das calorias dos macros que vêm de proteína/carbo/gordura (4/4/9). Ausente se não há detalhe. */
  percentuais?: { proteina: number; carb: number; gord: number };
  porRefeicao: Partial<Record<GrupoRefeicao, { kcal: number } & Macros>>;
}

const KCAL_POR_G = { proteina: 4, carb: 4, gord: 9 } as const;
const r1 = (n: number) => Math.round(n * 10) / 10;
export const temDetalhe = (i: ItemConsumido) => i.fonte !== 'pessoa' && i.carb != null && i.gord != null && i.proteina != null;

/** % de proteína, carboidrato e gordura nas calorias dos macros (4/4/9). Soma 100. */
export function percentuaisMacros(m: Pick<Macros, 'proteina' | 'carb' | 'gord'>): { proteina: number; carb: number; gord: number } | undefined {
  const p = m.proteina * KCAL_POR_G.proteina, c = m.carb * KCAL_POR_G.carb, g = m.gord * KCAL_POR_G.gord;
  const t = p + c + g;
  if (t <= 0) return undefined;
  const pp = Math.round((p / t) * 100), pc = Math.round((c / t) * 100);
  return { proteina: pp, carb: pc, gord: Math.max(0, 100 - pp - pc) };
}

export function totaisDoDia(r: Pick<Registro, 'kcal' | 'itens'> | undefined): TotaisDia {
  const itens = r?.itens ?? [];
  const vazio = (): { kcal: number } & Macros => ({ kcal: 0, proteina: 0, carb: 0, gord: 0, fibra: 0 });
  const macros: Macros = { proteina: 0, carb: 0, gord: 0, fibra: 0 };
  const porRefeicao: TotaisDia['porRefeicao'] = {};
  let detalhadas = 0;
  for (const i of itens) {
    if (!temDetalhe(i)) continue;
    detalhadas += i.kcal;
    macros.proteina += i.proteina!; macros.carb += i.carb!; macros.gord += i.gord!; macros.fibra += i.fibra ?? 0;
    const g = (porRefeicao[i.refeicao ?? 'sem'] ??= vazio());
    g.kcal += i.kcal; g.proteina += i.proteina!; g.carb += i.carb!; g.gord += i.gord!; g.fibra += i.fibra ?? 0;
  }
  const total = r?.kcal ?? 0;
  const kcalDetalhadas = Math.min(detalhadas, total || detalhadas);
  for (const k of ['proteina', 'carb', 'gord', 'fibra'] as const) macros[k] = r1(macros[k]);
  for (const g of Object.values(porRefeicao)) { g.kcal = Math.round(g.kcal); for (const k of ['proteina', 'carb', 'gord', 'fibra'] as const) g[k] = r1(g[k]); }
  return {
    kcal: total,
    kcalDetalhadas: Math.round(kcalDetalhadas),
    kcalSemDetalhe: Math.max(0, Math.round(total - kcalDetalhadas)),
    cobertura: total > 0 ? Math.min(1, kcalDetalhadas / total) : 0,
    macros,
    ...(detalhadas > 0 ? { percentuais: percentuaisMacros(macros) } : {}),
    porRefeicao,
  };
}

/**
 * Refeição pelo horário, quando a pessoa não disse qual foi. Nunca é perguntada.
 * 5h–10h café · 10h–15h almoço · 15h–18h lanche · 18h–22h jantar · 22h–5h ceia.
 */
export function refeicaoPorHorario(agora: Date): Refeicao {
  const h = agora.getHours() + agora.getMinutes() / 60;
  if (h >= 5 && h < 10) return 'cafe';
  if (h >= 10 && h < 15) return 'almoco';
  if (h >= 15 && h < 18) return 'lanche';
  if (h >= 18 && h < 22) return 'jantar';
  return 'ceia';
}

/** A refeição que a pessoa disse na frase ("almocei", "no jantar", "café da manhã", "de lanche"). Já sem acento. */
export function refeicaoDaFrase(textoSemAcento: string): Refeicao | undefined {
  const t = textoSemAcento;
  if (/\b(almocei|almoco)\b/.test(t)) return 'almoco';
  if (/\b(jantei|janta|jantar)\b/.test(t)) return 'jantar';
  if (/\b(cafe da manha|cafe da manhã|tomei cafe|de manha)\b/.test(t) || /\bcafe foi\b/.test(t)) return 'cafe';
  if (/\b(lanchei|lanche|merendei|merenda)\b/.test(t)) return 'lanche';
  if (/\b(ceia|ceei)\b/.test(t)) return 'ceia';
  return undefined;
}
