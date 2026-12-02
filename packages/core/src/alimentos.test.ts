// Base de alimentos (TACO + IBGE) e refeições em vários turnos. Sem rede, sem dados pessoais.
import { describe, expect, it } from 'vitest';
import { ArmazemMemoria, conversar, lerRefeicao, resolverItem, TACO, type Memoria } from './index.ts';

const H = '2026-11-30';
const ok = (r: ReturnType<typeof resolverItem>) => { if (!r.ok) throw new Error(r.motivo); return r; };

describe('base de alimentos', () => {
  it('carregou a TACO e as medidas do IBGE', () => {
    expect(TACO.length).toBeGreaterThan(550);
  });
  it('calcula com gramas da medida caseira (IBGE) e kcal por 100 g (TACO)', () => {
    expect(ok(resolverItem({ alimento: 'feijão', quantidade: 1, unidade: 'concha' }))).toMatchObject({ gramas: 140, kcal: 107, certeza: true });
    expect(ok(resolverItem({ alimento: 'coca', quantidade: 1, unidade: 'lata' }))).toMatchObject({ gramas: 350, kcal: 117 });
    expect(ok(resolverItem({ alimento: 'frango', quantidade: 150, unidade: 'g' }))).toMatchObject({ kcal: 239 });
    expect(ok(resolverItem({ alimento: 'bife', quantidade: 1 })).taco.nome).toMatch(/^Carne, bovina/);
    expect(ok(resolverItem({ alimento: 'frango', quantidade: 1, unidade: 'coxa' })).taco.nome).toMatch(/^Frango, coxa/);
  });
  it('nunca mistura cru/pó com prato pronto e nunca troca de produto', () => {
    // macarrão de prato = cozido (USDA); o cru da TACO nunca serve para um prato pronto
    const macarrao = resolverItem({ alimento: 'macarrão', quantidade: 1, unidade: 'prato' });
    expect(macarrao.ok && macarrao.taco.nome).toBe('Macarrão, trigo, cozido');
    expect(macarrao.ok && macarrao.taco.nome).not.toMatch(/cru/);
    // "leite" sem tipo: palpite (integral) mas SEMPRE confirma, porque integral e desnatado diferem quase 2×
    const leite = resolverItem({ alimento: 'leite', quantidade: 1, unidade: 'copo' });
    expect(leite).toMatchObject({ ok: true, certeza: false });
    expect(leite.ok && leite.taco.nome).toBe('Leite, de vaca, integral, líquido');
    expect(resolverItem({ alimento: 'leite desnatado', quantidade: 1, unidade: 'copo' })).toMatchObject({ ok: true, certeza: true });
  });
  it('sem quantidade, pergunta (ou usa a porção do IBGE se a pessoa pedir)', () => {
    expect(resolverItem({ alimento: 'arroz' })).toMatchObject({ ok: false, motivo: 'sem_quantidade' });
    expect(ok(resolverItem({ alimento: 'arroz' }, { usarPorcao: true })).porcaoPadrao).toBe(true);
  });
});

describe('frases de refeição', () => {
  it('quebra a frase em itens', () => {
    expect(lerRefeicao('almocei 4 colheres de arroz, 1 concha de feijão e um bife')).toEqual([
      { alimento: 'arroz', quantidade: 4, unidade: 'colheres' },
      { alimento: 'feijão', quantidade: 1, unidade: 'concha' },
      { alimento: 'bife', quantidade: 1 },
    ]);
    expect(lerRefeicao('tomei uma coca lata')).toEqual([{ alimento: 'coca', quantidade: 1, unidade: 'lata' }]);
    expect(lerRefeicao('café da manhã: 2 ovos e meia banana')).toEqual([{ alimento: 'ovos', quantidade: 2 }, { alimento: 'banana', quantidade: 0.5 }]);
    expect(lerRefeicao('peso 80')).toEqual([]);
  });
});

describe('refeição em vários turnos', () => {
  it('pergunta o que falta, depois registra com a fonte', async () => {
    const a = new ArmazemMemoria([], { metaKcal: 2000 });
    const memoria: Memoria = {};
    const r1 = await conversar('almocei arroz e uma coca lata', a, { hoje: H, memoria });
    expect(r1.mensagens.join('\n')).toMatch(/Arroz, tipo 1, cozido: quanto\?/);
    // o que é certo (a coca) entra na hora; só o arroz fica esperando
    expect((await a.listar())[0]!.itens?.map(i => i.nome)).toEqual(['Refrigerante, tipo cola']);
    const r2 = await conversar('4 colheres', a, { hoje: H, memoria });
    expect(r2.mensagens[0]).toMatch(/Arroz, tipo 1, cozido[\s\S]*Fonte: TACO[\s\S]*Hoje: \*\*245 kcal/);
    expect(memoria.pendente).toBeUndefined();
    const [reg] = await a.listar();
    expect(reg).toMatchObject({ kcal: 245 });
    expect(reg!.itens?.map(i => i.nome)).toEqual(['Refrigerante, tipo cola', 'Arroz, tipo 1, cozido']);
  });
  it('confirmação de alimento duvidoso e cancelamento', async () => {
    const a = new ArmazemMemoria();
    const memoria: Memoria = {};
    const r1 = await conversar('comi 1 bife de alcatra', a, { hoje: H, memoria });
    expect(r1.mensagens.join('\n')).toMatch(/É isso\?/);
    await conversar('sim', a, { hoje: H, memoria });
    expect((await a.listar())[0]!.itens?.[0]?.nome).toMatch(/alcatra/);
    await conversar('jantei arroz', a, { hoje: H, memoria });
    const r3 = await conversar('não', a, { hoje: H, memoria });
    expect(r3.mensagens[0]).toMatch(/Descartei/);
    expect(memoria.pendente).toBeUndefined();
  });
  it('"comi 650 kcal" continua direto, sem base de alimentos', async () => {
    const a = new ArmazemMemoria();
    await conversar('comi 650 kcal arroz e frango', a, { hoje: H });
    expect((await a.listar())[0]).toMatchObject({ kcal: 650 });
  });
});
