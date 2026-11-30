/**
 * Lê número escrito do jeito brasileiro ou americano:
 * "82,4" · "82.4" · "1.950" (milhar) · "1.950,5" · "2,000.0" · "1950 kcal".
 */
export function lerNumero(txt: string | undefined | null): number | null {
  if (txt == null) return null;
  let t = String(txt).trim().replace(/[^\d.,-]/g, '');
  if (!t || !/\d/.test(t)) return null;
  const temV = t.includes(','), temP = t.includes('.');
  if (temV && temP) {
    // o último separador é o decimal
    if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(/,/g, '');
  } else if (temV) {
    t = t.replace(',', '.');
  } else if (temP && /^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, ''); // "1.950" = mil novecentos e cinquenta
  }
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const arred = (n: number, casas = 1) => Math.round(n * 10 ** casas) / 10 ** casas;

export function formatar(n: number | null | undefined, casas = 1): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}
