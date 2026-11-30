import type { DataISO } from './tipos.ts';

const pad = (n: number) => String(n).padStart(2, '0');

export function paraISO(d: Date): DataISO {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Converte ISO para Date ao meio-dia local (evita problemas de fuso/horário de verão). */
export function deISO(s: DataISO): Date {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a!, m! - 1, d!, 12);
}

export function somarDias(s: DataISO, n: number): DataISO {
  const d = deISO(s);
  d.setDate(d.getDate() + n);
  return paraISO(d);
}

export function diasEntre(a: DataISO, b: DataISO): number {
  return Math.round((deISO(b).getTime() - deISO(a).getTime()) / 864e5);
}

export function hoje(): DataISO {
  return paraISO(new Date());
}

/** 0 = domingo ... 6 = sábado */
export function diaDaSemana(s: DataISO): number {
  return deISO(s).getDay();
}

/**
 * Aceita `aaaa-mm-dd`, `dd/mm/aaaa`, `dd/mm/aa`, `dd-mm-aaaa` e `aaaa/mm/dd`.
 * Retorna null se não reconhecer ou se a data não existir.
 */
export function lerData(txt: string): DataISO | null {
  const t = txt.trim();
  let a: number, m: number, d: number;
  let r = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (r) { a = +r[1]!; m = +r[2]!; d = +r[3]!; }
  else if ((r = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) {
    d = +r[1]!; m = +r[2]!; a = +r[3]!;
    if (a < 100) a += 2000;
  } else return null;
  const dt = new Date(a, m - 1, d, 12);
  if (dt.getFullYear() !== a || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return paraISO(dt);
}
