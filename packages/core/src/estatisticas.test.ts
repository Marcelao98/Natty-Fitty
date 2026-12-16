import { describe, expect, it } from 'vitest';
import { estatisticas, proteinaDoDia, serie, type ItemConsumido, type Registro } from './index.ts';

const item = (kcal: number, proteina: number): ItemConsumido => ({ nome: 'x', gramas: 100, kcal, proteina, carb: 10, gord: 5, fonte: 'TACO' });
// 2026-01-02 é sexta; 03 e 04, fim de semana; 05, segunda (o "hoje" do teste)
const regs: Registro[] = [
  { data: '2026-01-01', peso: 81, kcal: 9000 },
  { data: '2026-01-02', peso: 80, kcal: 1800, itens: [item(1800, 120)] },
  { data: '2026-01-03', peso: 80, kcal: 2400, itens: [item(1000, 50)] },
  { data: '2026-01-04', kcal: 2600 },
  { data: '2026-01-05', peso: 79, kcal: 300, itens: [item(300, 10)] },
];
const calc = (de: string, ate: string, meta?: number) => estatisticas(regs, serie(regs, '2026-01-05'), meta, de, ate, '2026-01-05');

describe('estatísticas do período', () => {
  it('média só do período, sem o dia de hoje (incompleto)', () => {
    const e = calc('2026-01-02', '2026-01-05', 2000);
    expect(e.diasComKcal).toBe(3);
    expect(e.kcalMedia).toBeCloseTo(6800 / 3);
    expect(e.diasNaMeta).toBe(1);
    expect(e.kcalDiasUteis).toBe(1800);
    expect(e.kcalFimDeSemana).toBe(2500);
  });
  it('proteína só conta dia com detalhe suficiente', () => {
    expect(proteinaDoDia(regs[2]!)).toBeUndefined();
    const e = calc('2026-01-02', '2026-01-05');
    expect(e.diasComProteina).toBe(1);
    expect(e.proteinaMedia).toBe(120);
    expect(e.diasNaMeta).toBeUndefined();
  });
  it('peso: da média da véspera até a do fim do período', () => {
    expect(calc('2026-01-02', '2026-01-05').variacaoPeso).toBeCloseTo(80 - 81);
  });
  it('período vazio não inventa números', () => {
    const e = calc('2025-01-01', '2025-01-31', 2000);
    expect(e.kcalMedia).toBeUndefined();
    expect(e.proteinaMedia).toBeUndefined();
    expect(e.variacaoPeso).toBeUndefined();
  });
});
