import { hoje as hojeISO, diaDaSemana, somarDias } from './datas.ts';
import type { DataISO, Registro } from './tipos.ts';

/** Dados FICTÍCIOS para explorar o app sem usar dados pessoais. Determinístico. */
export function dadosDeExemplo(ate: DataISO = hojeISO(), dias = 120): Registro[] {
  let s = 42;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  let real = 84.0;
  const out: Registro[] = [];
  for (let i = dias - 1; i >= 0; i--) {
    const data = somarDias(ate, -i);
    const w = diaDaSemana(data);
    const fds = w === 0 || w === 6;
    real -= 0.05 + g() * 0.01;
    const r: Registro = { data };
    if (rnd() > 0.12) r.peso = Math.round((real + g() * 0.45 + (w === 1 ? 0.3 : 0)) * 10) / 10;
    if (rnd() > 0.06 && i > 0) r.kcal = Math.round((1850 + g() * 180 + (fds ? 600 + rnd() * 800 : 0)) / 10) * 10;
    if (r.peso != null || r.kcal != null) out.push(r);
  }
  return out;
}
