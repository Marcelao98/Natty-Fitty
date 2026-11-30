import type { Sexo } from './tipos.ts';

/**
 * Limites de segurança. São fixos no código de propósito: o app não aceita metas extremas.
 * Valores conservadores de referência geral; devem ser revisados com um profissional de nutrição.
 */
export const LIMITES = {
  /** perda máxima por semana, em fração do peso atual (1%) */
  ritmoMaxFracao: 0.01,
  /** teto absoluto de perda por semana, kg */
  ritmoMaxKg: 1.0,
  /** piso de calorias diárias */
  kcalMinima: { feminino: 1200, masculino: 1500, outro: 1200 } as const,
  /** IMC mínimo aceito como meta de peso */
  imcMinimo: 18.5,
  pesoMin: 30,
  pesoMax: 350,
} as const;


export interface Problema { campo: 'metaPeso' | 'ritmoSemanal' | 'metaKcal'; mensagem: string; sugestao?: number }

export function ritmoMaximo(pesoAtual: number): number {
  return Math.min(LIMITES.ritmoMaxKg, pesoAtual * LIMITES.ritmoMaxFracao);
}

export function kcalMinima(sexo: Sexo = 'outro'): number {
  return LIMITES.kcalMinima[sexo];
}

export function pesoMinimoSaudavel(alturaCm: number): number {
  const m = alturaCm / 100;
  return Math.ceil(LIMITES.imcMinimo * m * m * 10) / 10;
}

/** Sugere a meta de calorias a partir do gasto estimado e do ritmo desejado, respeitando o piso. */
export function sugerirKcal(gasto: number, ritmoSemanal: number, sexo: Sexo = 'outro'): number {
  const alvo = gasto - (ritmoSemanal * 7700) / 7;
  return Math.max(kcalMinima(sexo), Math.round(alvo / 50) * 50);
}

export function validarMetas(
  m: { metaPeso?: number; ritmoSemanal?: number; metaKcal?: number },
  ctx: { pesoAtual?: number; alturaCm?: number; sexo?: Sexo },
): Problema[] {
  const p: Problema[] = [];
  if (m.metaPeso != null) {
    if (m.metaPeso < LIMITES.pesoMin || m.metaPeso > LIMITES.pesoMax) p.push({ campo: 'metaPeso', mensagem: 'Esse peso não parece real.' });
    else if (ctx.alturaCm) {
      const min = pesoMinimoSaudavel(ctx.alturaCm);
      if (m.metaPeso < min) p.push({ campo: 'metaPeso', mensagem: `Essa meta fica abaixo de um peso saudável para a sua altura. O mínimo que aceito é ${min.toLocaleString('pt-BR')} kg.`, sugestao: min });
    }
  }
  if (m.ritmoSemanal != null) {
    if (m.ritmoSemanal <= 0) p.push({ campo: 'ritmoSemanal', mensagem: 'O ritmo precisa ser maior que zero.' });
    else if (ctx.pesoAtual) {
      const max = Math.floor(ritmoMaximo(ctx.pesoAtual) * 100) / 100;
      if (m.ritmoSemanal > max) p.push({ campo: 'ritmoSemanal', mensagem: `Rápido demais. O máximo que aceito é ${max.toLocaleString('pt-BR')} kg por semana.`, sugestao: max });
    }
  }
  if (m.metaKcal != null) {
    const min = kcalMinima(ctx.sexo);
    if (m.metaKcal < min) p.push({ campo: 'metaKcal', mensagem: `Abaixo de ${min.toLocaleString('pt-BR')} kcal por dia eu não acompanho. Isso é assunto pra um profissional.`, sugestao: min });
  }
  return p;
}
