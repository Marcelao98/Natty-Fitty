// Qualidade da base de alimentos: pega erro de dado ANTES de ele virar caloria errada na conversa.
import { describe, expect, it } from 'vitest';
import { TACO, buscarTaco, resolverItem } from './index.ts';

/** Ids que a TACO original tem e a nossa base NÃO tem (o gerador descartou a linha). Pendência conhecida: ver ROADMAP. */
const FALTANDO_CONHECIDO = [450, 457, 458, 516, 517, 591];
/** Itens da TACO com energia fora da conta 4/4/9 (valor da própria TACO; conferido). */
const FORA_DA_CONTA_OK = new Set([513 /* Fermento em pó, químico */]);

describe('qualidade da base TACO', () => {
  it('ids e nomes são únicos', () => {
    expect(new Set(TACO.map(a => a.id)).size).toBe(TACO.length);
    expect(new Set(TACO.map(a => a.nome)).size).toBe(TACO.length);
  });
  it('nenhum número negativo ou absurdo', () => {
    for (const a of TACO) {
      expect(a.kcal, a.nome).toBeGreaterThanOrEqual(0);
      expect(a.kcal, a.nome).toBeLessThanOrEqual(900);
      for (const v of [a.prot, a.gord, a.carb, a.fibra]) if (v != null) { expect(v, a.nome).toBeGreaterThanOrEqual(0); expect(v, a.nome).toBeLessThanOrEqual(100); }
    }
  });
  it('as calorias batem com os macros (4/4/9), com folga', () => {
    for (const a of TACO) {
      if (a.prot == null || a.gord == null || a.carb == null || a.kcal < 20 || FORA_DA_CONTA_OK.has(a.id)) continue;
      const est = 4 * a.prot + 4 * a.carb + 9 * a.gord;
      const d = Math.abs(a.kcal - est);
      expect(d / a.kcal > 0.25 && d > 30, `${a.id} ${a.nome}: ${a.kcal} kcal x ${Math.round(est)} pelos macros`).toBe(false);
    }
  });
  it('lacunas conhecidas não crescem (se esta lista mudar, atualize-a de propósito)', () => {
    const ids = new Set(TACO.map(a => a.id));
    const faltando = Array.from({ length: Math.max(...ids) }, (_, i) => i + 1).filter(i => !ids.has(i));
    expect(faltando).toEqual(FALTANDO_CONHECIDO);
    // Óleos/azeites (gordura 100 g; proteína e carbo "NA" na TACO) e a cachaça (álcool; macros "NA"): ficam "sem detalhe".
    expect(TACO.filter(a => a.prot == null || a.gord == null || a.carb == null).map(a => a.id)).toEqual([259, 260, 267, 268, 269, 270, 271, 272, 472]);
  });
  it('alimentos básicos do dia a dia existem e resolvem para o item certo', () => {
    const cases: [string, RegExp][] = [
      ['arroz', /^Arroz, tipo 1, cozido/], ['feijão', /^Feijão, carioca, cozido/], ['ovo frito', /^Ovo, de galinha, inteiro, frito/],
      ['banana', /^Banana, prata/], ['mussarela', /^Queijo, mozarela/], ['presunto', /^Presunto/], ['paçoca', /^Paçoca/], ['batata doce cozida', /^Batata, doce, cozida/],
      ['pão francês', /^Pão, trigo, francês/], ['pão de forma', /^Pão, de forma, branco/], ['leite', /^Leite, de vaca, integral, líquido/], ['macarrão cozido', /^Macarrão, trigo, cozido/], ['açaí', /^Açaí, polpa/],
    ];
    for (const [q, re] of cases) expect(buscarTaco(q, 1)[0]?.nome, q).toMatch(re);
  });
  it('a conta de uma porção é a da tabela (kcal/100 g × gramas)', () => {
    const r = resolverItem({ alimento: 'arroz', quantidade: 200, unidade: 'g' });
    expect(r.ok && r.kcal).toBe(Math.round(128.3 * 2));
    expect(r.ok && r.carb).toBe(56.2);
  });
});
