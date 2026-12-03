// As ferramentas de LEITURA que o modelo pode chamar (buscar_alimento, ver_dia, ver_historico). O laço do agente está em agente.test.ts.
import { describe, expect, it } from 'vitest';
import { executarFerramenta, executarFerramentas, type Registro } from './index.ts';

const H = '2026-11-30';
const diaCheio = (): Registro[] => [
  { data: '2026-11-28', peso: 80.5, kcal: 2000, treino: { feito: true, grupo: 'peito' } },
  { data: '2026-11-29', peso: 80.2, kcal: 1800 },
  { data: H, kcal: 167, itens: [{ nome: 'Arroz, tipo 1, cozido', gramas: 130, kcal: 167, proteina: 3.3, carb: 36.5, gord: 0.3, fibra: 2.1, medida: '130 g', fonte: 'TACO', tacoId: 3, refeicao: 'almoco' }] },
];

describe('ferramentas de leitura', () => {
  const ctx = (regs = diaCheio()) => ({ regs, hoje: H });
  it('buscar_alimento lista candidatos com id, macros e medidas, marcando o que é outro produto', () => {
    const t = executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 'pão de forma' } }, ctx());
    expect(t).toMatch(/id \d+ · Pão, trigo, forma, integral · [\d.]+ kcal\/100 g · P [\d.]+ C [\d.]+ G [\d.]+ g/);
    expect(t).toMatch(/id 1004 · Pão, de forma, branco · 266 kcal\/100 g[^\n]*← o que o app escolheria sozinho/);
    expect(t).toMatch(/Pão, trigo, forma, integral/);
    expect(t).toMatch(/medidas: .*fatia/);
  });
  it('buscar_alimento mostra de onde vem cada número e marca os produtos diferentes', () => {
    const t = executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 'leite' } }, ctx());
    expect(t).toMatch(/id 1001 · Leite, de vaca, integral, líquido · 61 kcal\/100 g[^\n]*← o que o app escolheria sozinho/);
    expect(t).toMatch(/id 1003 · Leite, de vaca, desnatado, líquido/);
    expect(t).toMatch(/Leite, de cabra[^\n]*\(outro produto/);
    expect(t).toMatch(/fonte USDA/); // os complementos dizem que não são da TACO
    expect(executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 'xyzzy' } }, ctx())).toMatch(/Nada parecido/);
  });
  it('ver_dia mostra macros, lançamentos numerados e treino', () => {
    const t = executarFerramenta({ nome: 'ver_dia', args: {} }, ctx());
    expect(t).toMatch(/Dia 2026-11-30: 167 kcal · P 3.3 g · C 36.5 g · G 0.3 g/);
    expect(t).toMatch(/1\. Arroz, tipo 1, cozido — 130 g: 167 kcal · P 3.3 C 36.5 G 0.3 · almoço/);
    expect(executarFerramenta({ nome: 'ver_dia', args: { data: '2026-11-28' } }, ctx())).toMatch(/treino \(peito\)/);
    expect(executarFerramenta({ nome: 'ver_dia', args: { data: '2026-01-01' } }, ctx())).toMatch(/nada registrado/);
  });
  it('ver_historico resume os dias, a média e os treinos', () => {
    const t = executarFerramenta({ nome: 'ver_historico', args: { dias: 7 } }, ctx());
    expect(t).toMatch(/3 com registro, média 1322 kcal/);
    expect(t).toMatch(/1 com treino/);
    expect(t).toMatch(/2026-11-28: peso 80.5 · 2000 kcal · treino peito/);
  });
  it('args estranhos nunca derrubam nem vazam: data inválida, tipos errados, valores enormes', () => {
    const c = ctx();
    expect(() => executarFerramenta({ nome: 'ver_dia', args: { data: '2099-01-01' } }, c)).not.toThrow();
    expect(executarFerramenta({ nome: 'ver_dia', args: { data: '2099-01-01' } }, c)).toMatch(/^Dia 2026-11-30/); // futuro cai em hoje
    expect(executarFerramenta({ nome: 'ver_dia', args: { data: { x: 1 } } }, c)).toMatch(/^Dia 2026-11-30/);
    expect(executarFerramenta({ nome: 'ver_historico', args: { dias: 99999 } }, c)).toMatch(/Últimos 60 dias/);
    expect(executarFerramenta({ nome: 'ver_historico', args: { dias: 'muitos' } }, c)).toMatch(/Últimos 14 dias/);
    expect(executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 123 } }, c)).toMatch(/Faltou a "consulta"/);
    expect(executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 'a'.repeat(5000) } }, c).length).toBeLessThan(4000);
  });
  it('executa várias e rotula cada uma', () => {
    const t = executarFerramentas([{ nome: 'ver_dia', args: {} }, { nome: 'ver_historico', args: { dias: 3 } }], ctx());
    expect(t).toMatch(/### ver_dia\(\{\}\)[\s\S]*### ver_historico\(\{"dias":3\}\)/);
  });
});
