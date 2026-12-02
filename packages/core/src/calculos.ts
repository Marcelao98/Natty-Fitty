import { diaDaSemana, diasEntre, hoje as hojeISO, somarDias } from './datas.ts';
import type { DataISO, Perfil, Registro } from './tipos.ts';

export const KCAL_POR_KG = 7700;

export interface DiaSerie {
  data: DataISO;
  peso?: number;
  kcal?: number;
  nota?: string;
  pesoEstimado?: boolean;
  treino?: boolean;
  /** Média das pesagens dos últimos 7 dias corridos (inclui hoje). */
  media7?: number;
  /** Média das calorias registradas nos últimos 7 dias corridos. */
  kcalMedia7?: number;
}

const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Ordena, remove duplicadas (a última vence) e descarta datas inválidas. */
export function normalizar(rs: Registro[]): Registro[] {
  const mapa = new Map<DataISO, Registro>();
  for (const r of rs) if (/^\d{4}-\d{2}-\d{2}$/.test(r.data)) mapa.set(r.data, r);
  return [...mapa.values()].sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Uma linha por dia corrido, do primeiro registro até `ate`, com as médias móveis.
 * Dias sem dado entram vazios: assim a média é "dos últimos 7 dias do calendário".
 */
export function serie(rs: Registro[], ate: DataISO = hojeISO()): DiaSerie[] {
  const regs = normalizar(rs);
  if (!regs.length) return [];
  const porData = new Map(regs.map(r => [r.data, r]));
  const fim = regs.at(-1)!.data > ate ? regs.at(-1)!.data : ate;
  const out: DiaSerie[] = [];
  for (let d = regs[0]!.data; d <= fim; d = somarDias(d, 1)) {
    const r = porData.get(d);
    out.push({ data: d, peso: r?.peso, kcal: r?.kcal, nota: r?.nota, pesoEstimado: r?.pesoEstimado, ...(r?.treino?.feito ? { treino: true } : {}) });
  }
  out.forEach((dia, i) => {
    const jan = out.slice(Math.max(0, i - 6), i + 1);
    const ps = jan.flatMap(j => (j.peso != null ? [j.peso] : []));
    const ks = jan.flatMap(j => (j.kcal != null ? [j.kcal] : []));
    if (ps.length) dia.media7 = media(ps);
    if (ks.length) dia.kcalMedia7 = media(ks);
  });
  return out;
}

/** Última média de 7 dias disponível (de hoje para trás). */
export function mediaAtual(s: DiaSerie[]): number | undefined {
  return s.findLast(d => d.media7 != null)?.media7;
}

export interface Tendencia {
  /** kg por semana; negativo = perdendo */
  kgPorSemana: number;
  /** quantos dias de média entraram na conta */
  pontos: number;
}

/** Regressão linear da média de 7 dias nos últimos `janela` dias. */
export function tendencia(s: DiaSerie[], janela = 28): Tendencia | null {
  const ult = s.slice(-janela).map((d, i) => [i, d.media7] as const).filter(([, v]) => v != null) as [number, number][];
  if (ult.length < 10) return null;
  const mx = media(ult.map(p => p[0])), my = media(ult.map(p => p[1]));
  const num = ult.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0);
  const den = ult.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  return { kgPorSemana: (num / den) * 7, pontos: ult.length };
}

export interface Projecao {
  data: DataISO;
  otimista: DataISO;
  cautelosa: DataISO;
  dias: number;
}

/** Quando a média chega na meta, no ritmo atual. Null se o ritmo não aponta pra meta. */
export function projecao(s: DiaSerie[], metaPeso: number | undefined, t = tendencia(s)): Projecao | null {
  const atual = mediaAtual(s);
  if (metaPeso == null || atual == null || !t || !s.length) return null;
  const falta = metaPeso - atual;
  const porDia = t.kgPorSemana / 7;
  if (Math.abs(falta) < 0.05) return null;
  if (Math.sign(falta) !== Math.sign(porDia) || Math.abs(porDia) < 0.005) return null;
  const dias = Math.round(falta / porDia);
  if (dias > 3 * 365) return null;
  const base = s.at(-1)!.data;
  return {
    dias,
    data: somarDias(base, dias),
    otimista: somarDias(base, Math.round(dias / 1.25)),
    cautelosa: somarDias(base, Math.round(dias / 0.75)),
  };
}

export interface Gasto {
  /** gasto diário estimado (TDEE) */
  kcal: number;
  ingestaoMedia: number;
  /** positivo = déficit */
  deficit: number;
  /** fração dos dias do período que têm calorias registradas (0..1) */
  cobertura: number;
}

/**
 * Gasto estimado = ingestão média − variação da média de peso × 7.700 / dias.
 * Ignora o dia de hoje (normalmente ainda incompleto).
 */
export function gastoEstimado(s: DiaSerie[], janela = 28): Gasto | null {
  const periodo = s.slice(-(janela + 1), -1);
  const comKcal = periodo.filter(d => d.kcal != null);
  const ini = periodo.find(d => d.media7 != null), fim = periodo.findLast(d => d.media7 != null);
  if (comKcal.length < 14 || !ini || !fim || ini === fim) return null;
  const dias = diasEntre(ini.data, fim.data);
  const ingestao = media(comKcal.map(d => d.kcal!));
  const kcal = ingestao - ((fim.media7! - ini.media7!) * KCAL_POR_KG) / dias;
  return { kcal, ingestaoMedia: ingestao, deficit: kcal - ingestao, cobertura: comKcal.length / periodo.length };
}

/** Dias seguidos com algum registro. Hoje ainda vazio não quebra a sequência. */
export function sequencia(s: DiaSerie[]): number {
  let i = s.length - 1;
  const tem = (d?: DiaSerie) => d != null && (d.peso != null || d.kcal != null);
  if (!tem(s[i])) i--;
  let n = 0;
  while (i >= 0 && tem(s[i])) { n++; i--; }
  return n;
}

/** Dias sem nenhum registro até hoje (inclusive). 0 se registrou hoje. */
export function diasSemRegistro(s: DiaSerie[]): number {
  let n = 0;
  for (let i = s.length - 1; i >= 0 && s[i]!.peso == null && s[i]!.kcal == null; i--) n++;
  return n;
}

/** % dos dias (com calorias, últimos 30, sem hoje) que ficaram até a meta + tolerância. */
export function aderencia(s: DiaSerie[], metaKcal: number | undefined, tolerancia = 100): number | null {
  if (!metaKcal) return null;
  const dias = s.slice(-31, -1).filter(d => d.kcal != null);
  if (dias.length < 5) return null;
  return dias.filter(d => d.kcal! <= metaKcal + tolerancia).length / dias.length;
}

/** Média de calorias por dia da semana (0 = domingo). */
export function porDiaDaSemana(s: DiaSerie[], janela = 84): (number | null)[] {
  const soma = Array(7).fill(0), n = Array(7).fill(0);
  for (const d of s.slice(-(janela + 1), -1)) {
    if (d.kcal == null) continue;
    const w = diaDaSemana(d.data);
    soma[w] += d.kcal; n[w]++;
  }
  return soma.map((v, i) => (n[i] ? v / n[i] : null));
}

export interface ResumoTreino {
  /** treinos nos últimos 7 dias (hoje incluso) */
  semana: number;
  /** treinos nos últimos 30 dias */
  mes: number;
  ultimo?: DataISO;
  /** dias desde o último treino (0 = treinou hoje) */
  diasDesdeUltimo?: number;
  /** maior intervalo sem treinar nas últimas 4 semanas (dia sim, dia não = 1) */
  maiorPausa?: number;
}

/** Constância de treino: quantos dias treinou, sem exigir sequência (dia sim, dia não conta). */
export function resumoTreino(s: DiaSerie[]): ResumoTreino {
  const dias = s.filter(d => d.treino);
  const conta = (n: number) => s.slice(-n).filter(d => d.treino).length;
  const ultimo = dias.at(-1)?.data;
  const fim = s.at(-1)?.data;
  const recentes = dias.filter(d => fim != null && diasEntre(d.data, fim) < 28).map(d => d.data);
  let maiorPausa: number | undefined;
  for (let i = 1; i < recentes.length; i++) maiorPausa = Math.max(maiorPausa ?? 0, diasEntre(recentes[i - 1]!, recentes[i]!) - 1);
  return {
    semana: conta(7), mes: conta(30),
    ...(ultimo ? { ultimo, diasDesdeUltimo: fim ? diasEntre(ultimo, fim) : undefined } : {}),
    ...(maiorPausa != null ? { maiorPausa } : {}),
  };
}

export interface Resumo {
  treino: ResumoTreino;
  serie: DiaSerie[];
  vazio: boolean;
  hoje?: DiaSerie;
  mediaAtual?: number;
  /** variação da média contra 7 dias atrás */
  variacaoSemana?: number;
  mediaInicial?: number;
  totalVariacao?: number;
  ultimoPeso?: { data: DataISO; kg: number };
  tendencia: Tendencia | null;
  projecao: Projecao | null;
  gasto: Gasto | null;
  sequencia: number;
  diasSemRegistro: number;
  aderencia: number | null;
  porDiaDaSemana: (number | null)[];
  /** 0..1 do caminho entre a média inicial e a meta */
  progresso?: number;
  diasRegistrados: number;
}

export function resumo(rs: Registro[], perfil: Pick<Perfil, 'metaPeso' | 'metaKcal'>, ate: DataISO = hojeISO()): Resumo {
  const s = serie(rs, ate);
  const vazio = !s.length;
  const atual = mediaAtual(s);
  const idxAtual = s.findLastIndex(d => d.media7 != null);
  const semanaAtras = idxAtual >= 7 ? s[idxAtual - 7]?.media7 : undefined;
  const inicial = s.find(d => d.media7 != null)?.media7;
  const ult = s.findLast(d => d.peso != null);
  const t = tendencia(s);
  let progresso: number | undefined;
  if (perfil.metaPeso != null && inicial != null && atual != null && inicial !== perfil.metaPeso) {
    progresso = Math.max(0, Math.min(1, (inicial - atual) / (inicial - perfil.metaPeso)));
  }
  return {
    serie: s,
    vazio,
    hoje: s.at(-1),
    mediaAtual: atual,
    variacaoSemana: atual != null && semanaAtras != null ? atual - semanaAtras : undefined,
    mediaInicial: inicial,
    totalVariacao: atual != null && inicial != null ? atual - inicial : undefined,
    ultimoPeso: ult ? { data: ult.data, kg: ult.peso! } : undefined,
    tendencia: t,
    projecao: projecao(s, perfil.metaPeso, t),
    gasto: gastoEstimado(s),
    sequencia: sequencia(s),
    diasSemRegistro: diasSemRegistro(s),
    aderencia: aderencia(s, perfil.metaKcal),
    porDiaDaSemana: porDiaDaSemana(s),
    progresso,
    diasRegistrados: s.filter(d => d.peso != null || d.kcal != null || d.treino).length,
    treino: resumoTreino(s),
  };
}
