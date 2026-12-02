// Várias fontes sem perder a confiança: de onde veio cada número, e a Natty aprendendo só o que a PESSOA confirma.
import { describe, expect, it } from 'vitest';
import {
  ALIMENTOS, ArmazemMemoria, COMPLEMENTOS, FilaDeCerebros, TACO, buscarTaco, chaveBusca, conversar, resolverItem, totaisDoDia,
  type Cerebro, type Memoria,
} from './index.ts';

const H = '2026-11-30';
const meio = new Date(2026, 10, 30, 13);

describe('complementos da USDA', () => {
  it('têm origem rastreável e ids que não colidem com a TACO', () => {
    expect(COMPLEMENTOS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(ALIMENTOS.map(a => a.id)).size).toBe(ALIMENTOS.length);
    expect(new Set(ALIMENTOS.map(a => a.nome)).size).toBe(ALIMENTOS.length);
    for (const a of COMPLEMENTOS) {
      expect(a.fonte, a.nome).toBe('USDA');
      expect(a.id, a.nome).toBeGreaterThanOrEqual(1001);
      expect(a.fdcId, a.nome).toBeGreaterThan(100000);
      expect(a.original, a.nome).toMatch(/\w/);
      expect(a.publicado, a.nome).toBe('USDA SR Legacy, 2018-04');
    }
    for (const a of TACO) expect(a.id, a.nome).toBeLessThan(1000);
  });
  it('calorias batem com os macros (4/4/9), com folga', () => {
    for (const a of COMPLEMENTOS) {
      // bebidas alcoólicas: o álcool (7 kcal/g) tem calorias que a conta 4/4/9 não enxerga, por natureza
      if (a.prot == null || a.gord == null || a.carb == null || /^Vinho/.test(a.nome)) continue;
      const est = 4 * a.prot + 4 * a.carb + 9 * a.gord;
      expect(Math.abs(a.kcal - est) / a.kcal, `${a.nome}: ${a.kcal} x ${Math.round(est)}`).toBeLessThan(0.25);
    }
  });
  it('valores-chave conferem com a USDA (conferidos à mão no CSV oficial)', () => {
    const v = (id: number) => ALIMENTOS.find(a => a.id === id)!;
    expect(v(1001)).toMatchObject({ kcal: 61, prot: 3.2, gord: 3.3, carb: 4.8, fdcId: 171265 });
    expect(v(1004)).toMatchObject({ kcal: 266, fdcId: 174924 });
    expect(v(1006)).toMatchObject({ kcal: 158, fdcId: 169737 });
    expect(v(1012)).toMatchObject({ kcal: 128, fdcId: 175177 });
  });
  it('a TACO continua mandando: nada do que já estava na TACO muda de escolha', () => {
    for (const [q, nome] of [['arroz', 'Arroz, tipo 1, cozido'], ['feijão', 'Feijão, carioca, cozido'], ['banana', 'Banana, prata, crua'], ['queijo', 'Queijo, mozarela'], ['pão francês', 'Pão, trigo, francês'], ['peito de frango', 'Frango, peito, sem pele, grelhado']] as const) {
      expect(buscarTaco(q, 1)[0]?.nome, q).toBe(nome);
    }
  });
});

describe('a resposta diz de onde veio cada número', () => {
  it('item da USDA vem marcado, com a fonte certa, e a TACO não é citada à toa', async () => {
    const a = new ArmazemMemoria();
    const r = await conversar('comi 200 g de tilápia', a, { hoje: H, agora: meio, memoria: {} });
    expect(r.mensagens[0]).toMatch(/Tilápia, cozida: 200 g = \*\*256 kcal\*\* · ≈ USDA/);
    expect(r.mensagens[0]).toMatch(/Fonte: USDA FoodData Central/);
    expect(r.mensagens[0]).not.toMatch(/TACO 4ª ed/);
    expect((await a.listar())[0]!.itens![0]).toMatchObject({ fonte: 'USDA', tacoId: 1012 });
  });
  it('refeição com as duas fontes cita as duas', async () => {
    const a = new ArmazemMemoria();
    const r = await conversar('almocei 150 g de arroz e 200 g de tilápia', a, { hoje: H, agora: meio, memoria: {} });
    expect(r.mensagens[0]).toMatch(/Fonte: TACO 4ª ed[^\n]*USDA FoodData Central/);
    const itens = (await a.listar())[0]!.itens!;
    expect(itens.map(i => i.fonte).sort()).toEqual(['TACO', 'USDA']);
    expect(totaisDoDia((await a.listar())[0]).cobertura).toBe(1); // macros valem para as duas fontes
  });
  it('a pergunta cita a fonte certa', async () => {
    const r = await conversar('comi 2 fatias de pizza', new ArmazemMemoria(), { hoje: H, agora: meio, memoria: {} });
    expect(r.mensagens.join(' ')).toMatch(/Pizza, de queijo[^\n]* na USDA \(EUA\)\. É isso\?/);
    const r2 = await conversar('tomei 200g de açaí', new ArmazemMemoria(), { hoje: H, agora: meio, memoria: {} });
    expect(r2.mensagens.join(' ')).toMatch(/Açaí, polpa, congelada\*\* na TACO\. É isso\?/);
  });
});

describe('aprende só o que a pessoa confirma', () => {
  it('"leite" pergunta uma vez; depois do "sim", lembra e não pergunta mais', async () => {
    const a = new ArmazemMemoria(); const mem: Memoria = {};
    const r1 = await conversar('tomei um copo de leite', a, { hoje: H, agora: meio, memoria: mem });
    expect(r1.mensagens.join(' ')).toMatch(/Leite, de vaca, integral, líquido\*\* na USDA \(EUA\)\. É isso\?/);
    expect(await a.listar()).toEqual([]); // não gravou nada ainda
    await conversar('sim', a, { hoje: H, agora: meio, memoria: mem });
    expect((await a.listar())[0]!.itens![0]).toMatchObject({ tacoId: 1001, fonte: 'USDA' });
    expect((await a.lerPerfil()).apelidos).toEqual({ leite: 1001 });
    // outro dia, mesma frase: direto
    const r3 = await conversar('ontem tomei um copo de leite', a, { hoje: H, agora: meio, memoria: mem });
    expect(r3.mensagens.join(' ')).not.toMatch(/É isso\?/);
    expect((await a.listar()).find(r => r.data === '2026-11-29')!.itens![0]).toMatchObject({ tacoId: 1001 });
  });
  it('se ela corrige ("é desnatado"), o apelido passa a ser o que ela corrigiu', async () => {
    const a = new ArmazemMemoria(); const mem: Memoria = {};
    await conversar('tomei um copo de leite', a, { hoje: H, agora: meio, memoria: mem });
    await conversar('leite desnatado', a, { hoje: H, agora: meio, memoria: mem });
    expect((await a.listar())[0]!.itens![0]).toMatchObject({ tacoId: 1003 });
    expect((await a.lerPerfil()).apelidos).toEqual({ leite: 1003 });
    await conversar('ontem tomei um copo de leite', a, { hoje: H, agora: meio, memoria: mem });
    expect((await a.listar()).find(r => r.data === '2026-11-29')!.itens![0]).toMatchObject({ tacoId: 1003 });
  });
  it('"não" não ensina nada', async () => {
    const a = new ArmazemMemoria(); const mem: Memoria = {};
    await conversar('tomei um copo de leite', a, { hoje: H, agora: meio, memoria: mem });
    await conversar('não', a, { hoje: H, agora: meio, memoria: mem });
    expect((await a.lerPerfil()).apelidos).toBeUndefined();
    expect(await a.listar()).toEqual([]);
  });
  it('a escolha de um modelo NUNCA vira apelido', async () => {
    const cerebro: Cerebro = { id: 'ia', nome: 'IA', async pensar() {
      return JSON.stringify({ fala: 'Anotado.', acoes: [{ tipo: 'refeicao', itens: [{ alimento: 'leite', id: 1003, quantidade: 240, unidade: 'ml' }] }] });
    } };
    const a = new ArmazemMemoria();
    await conversar('tomei leite', a, { hoje: H, agora: meio, cerebro: new FilaDeCerebros([cerebro]), memoria: {} });
    expect((await a.listar())[0]!.itens![0]).toMatchObject({ tacoId: 1003 }); // o id do modelo vale para ESTE registro
    expect((await a.lerPerfil()).apelidos).toBeUndefined(); // mas não vira regra
  });
  it('apelido com id que não existe mais é ignorado, sem quebrar', () => {
    const r = resolverItem({ alimento: 'leite', quantidade: 1, unidade: 'copo' }, { apelidos: { leite: 987654 } });
    expect(r).toMatchObject({ ok: true, certeza: false });
    expect(r.ok && r.taco.nome).toBe('Leite, de vaca, integral, líquido');
  });
  it('a chave do apelido ignora acento, plural e sinônimo', () => {
    expect(chaveBusca('Leite')).toBe(chaveBusca('leite'));
    expect(chaveBusca('espaguete')).toBe('macarrao');
    expect(chaveBusca('Bolachas')).toBe('biscoito');
    expect(chaveBusca('pães de forma')).toBe(chaveBusca('pão de forma'));
  });
});
