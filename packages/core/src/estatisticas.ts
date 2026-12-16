import { normalizar, type DiaSerie } from './calculos.ts';
import { diaDaSemana } from './datas.ts';
import { totaisDoDia } from './macros.ts';
import type { DataISO, Registro } from './tipos.ts';

/** Abaixo disso o dia tem calorias demais sem detalhe, e a proteína somada ficaria menor que a real. */
export const COBERTURA_MINIMA = 0.8;

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);

/** Proteína do dia (g), só quando quase todas as calorias têm detalhe. Senão é "não sei", nunca um número menor. */
export function proteinaDoDia(r: Pick<Registro, 'kcal' | 'itens'>): number | undefined {
  const t = totaisDoDia(r);
  return t.cobertura >= COBERTURA_MINIMA ? t.macros.proteina : undefined;
}

export interface Estatisticas {
  kcalMedia?: number;
  diasComKcal: number;
  /** dias até a meta + tolerância; ausente sem meta */
  diasNaMeta?: number;
  proteinaMedia?: number;
  /** g de proteína por kg de peso médio do período */
  proteinaPorKg?: number;
  diasComProteina: number;
  kcalDiasUteis?: number;
  kcalFimDeSemana?: number;
  /** variação da média de 7 dias entre o começo e o fim do período */
  variacaoPeso?: number;
}

/**
 * Médias de um período (`de` e `ate` inclusos). Calorias e proteína ignoram `hoje`, que costuma estar incompleto;
 * dias sem registro ficam fora da média em vez de contar como zero.
 */
export function estatisticas(rs: Registro[], s: DiaSerie[], metaKcal: number | undefined, de: DataISO, ate: DataISO, hoje: DataISO, tolerancia = 100): Estatisticas {
  const dias = normalizar(rs).filter(r => r.data >= de && r.data <= ate && r.data !== hoje);
  const comKcal = dias.filter(r => r.kcal != null);
  const fds = (r: Registro) => [0, 6].includes(diaDaSemana(r.data));
  const kcal = (xs: Registro[]) => media(xs.map(r => r.kcal!));
  const proteinas = dias.flatMap(r => proteinaDoDia(r) ?? []);
  const proteinaMedia = media(proteinas);

  const noPeriodo = s.filter(d => d.data >= de && d.data <= ate && d.media7 != null);
  // o ponto de partida é a média da véspera; no começo do histórico, a primeira que existir
  const inicio = s.findLast(d => d.data < de && d.media7 != null) ?? noPeriodo[0];
  const fim = noPeriodo.at(-1);
  const pesoMedio = media(noPeriodo.map(d => d.media7!));

  return {
    kcalMedia: kcal(comKcal),
    diasComKcal: comKcal.length,
    ...(metaKcal ? { diasNaMeta: comKcal.filter(r => r.kcal! <= metaKcal + tolerancia).length } : {}),
    proteinaMedia,
    proteinaPorKg: proteinaMedia != null && pesoMedio ? proteinaMedia / pesoMedio : undefined,
    diasComProteina: proteinas.length,
    kcalDiasUteis: kcal(comKcal.filter(r => !fds(r))),
    kcalFimDeSemana: kcal(comKcal.filter(fds)),
    variacaoPeso: inicio && fim && inicio !== fim ? fim.media7! - inicio.media7! : undefined,
  };
}
