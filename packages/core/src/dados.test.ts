// Fase 1: macros por item, refeição, treino e migração silenciosa.
import { describe, expect, it } from 'vitest';
import {
  ArmazemMemoria, conversar, interpretar, migrarRegistro, percentuaisMacros, refeicaoDaFrase, refeicaoPorHorario, resolverItem, resumo,
  totaisDoDia, type Registro,
} from './index.ts';

const H = '2026-11-30';
const hora = (h: number, m = 0) => new Date(2026, 10, 30, h, m);

describe('macros por item', () => {
  it('grava proteína, carbo, gordura, fibra e o id da TACO, já calculados para a porção', async () => {
    const a = new ArmazemMemoria();
    await conversar('comi 200g de peito de frango grelhado', a, { hoje: H, agora: hora(12, 30), memoria: {} });
    const [r] = await a.listar();
    expect(r!.itens).toHaveLength(1);
    expect(r!.itens![0]).toMatchObject({ nome: 'Frango, peito, sem pele, grelhado', gramas: 200, tacoId: expect.any(Number), fonte: 'TACO' });
    expect(r!.itens![0]!.proteina).toBeGreaterThan(55);
    expect(r!.itens![0]!.carb).toBe(0);
    expect(r!.itens![0]!.gord).toBeGreaterThan(0);
  });
  it('a soma dos itens bate com o total do dia', async () => {
    const a = new ArmazemMemoria();
    await conversar('almocei 150 g de arroz, 120 g de frango grelhado e 80 g de feijão', a, { hoje: H, agora: hora(13), memoria: {} });
    const [r] = await a.listar();
    const t = totaisDoDia(r);
    expect(t.kcal).toBe(r!.kcal);
    expect(t.kcalDetalhadas).toBe(t.kcal);
    expect(t.kcalSemDetalhe).toBe(0);
    expect(t.cobertura).toBe(1);
    const p = t.percentuais!;
    expect(p.proteina + p.carb + p.gord).toBe(100);
  });
  it('dia com calorias sem detalhe aparece como "sem detalhe", sem inventar macros', async () => {
    const a = new ArmazemMemoria();
    await conversar('comi 650 kcal de lanche', a, { hoje: H, agora: hora(16), memoria: {} });
    await conversar('comi 200g de peito de frango grelhado', a, { hoje: H, agora: hora(19), memoria: {} });
    const t = totaisDoDia((await a.listar())[0]);
    expect(t.kcalSemDetalhe).toBe(650);
    expect(t.cobertura).toBeGreaterThan(0.2);
    expect(t.cobertura).toBeLessThan(0.4);
    expect(t.macros.carb).toBe(0);
  });
  it('só kcal, sem nenhum item: sem percentuais', () => {
    const t = totaisDoDia({ kcal: 1800 });
    expect(t.percentuais).toBeUndefined();
    expect(t.cobertura).toBe(0);
    expect(t.kcalSemDetalhe).toBe(1800);
  });
  it('percentuais usam 4/4/9 e somam 100', () => {
    expect(percentuaisMacros({ proteina: 100, carb: 100, gord: 44.4 })).toEqual({ proteina: 33, carb: 33, gord: 33 + 1 });
    expect(percentuaisMacros({ proteina: 0, carb: 0, gord: 0 })).toBeUndefined();
  });
  it('o modelo pode escolher o alimento pelo id da TACO', () => {
    const r = resolverItem({ alimento: 'qualquer coisa', quantidade: 100, unidade: 'g', id: 463 });
    expect(r.ok && r.taco.nome).toBe('Queijo, mozarela');
    expect(r.ok && r.certeza).toBe(true);
    expect(resolverItem({ alimento: 'arroz', quantidade: 100, unidade: 'g', id: 999999 }).ok).toBe(true); // id que não existe: cai na busca normal
  });
});

describe('refeição (nunca é perguntada)', () => {
  it('pelo horário, quando a pessoa não diz', () => {
    expect([hora(7), hora(12), hora(16), hora(20), hora(23), hora(3)].map(refeicaoPorHorario)).toEqual(['cafe', 'almoco', 'lanche', 'jantar', 'ceia', 'ceia']);
    expect([hora(5), hora(10), hora(15), hora(18), hora(22)].map(refeicaoPorHorario)).toEqual(['cafe', 'almoco', 'lanche', 'jantar', 'ceia']);
  });
  it('pelo que a pessoa disse', () => {
    expect(refeicaoDaFrase('almocei arroz')).toBe('almoco');
    expect(refeicaoDaFrase('jantei pizza')).toBe('jantar');
    expect(refeicaoDaFrase('cafe da manha foi pao')).toBe('cafe');
    expect(refeicaoDaFrase('lanchei uma banana')).toBe('lanche');
    expect(refeicaoDaFrase('comi arroz')).toBeUndefined();
  });
  it('a frase vence o horário', async () => {
    const a = new ArmazemMemoria();
    await conversar('jantei 200g de peito de frango grelhado', a, { hoje: H, agora: hora(9), memoria: {} });
    expect((await a.listar())[0]!.itens![0]!.refeicao).toBe('jantar');
  });
  it('sem a frase dizer, usa o horário (só para hoje)', async () => {
    const a = new ArmazemMemoria();
    await conversar('comi 200g de peito de frango grelhado', a, { hoje: H, agora: hora(8), memoria: {} });
    await conversar('ontem comi 100g de peito de frango grelhado', a, { hoje: H, agora: hora(8), memoria: {} });
    const regs = await a.listar();
    expect(regs.find(r => r.data === H)!.itens![0]!.refeicao).toBe('cafe');
    expect(regs.find(r => r.data === '2026-11-29')!.itens![0]!.refeicao).toBeUndefined();
  });
  it('a refeição sobrevive à pergunta de quantidade', async () => {
    const a = new ArmazemMemoria(); const mem = {};
    await conversar('almocei frango grelhado', a, { hoje: H, agora: hora(20), memoria: mem });
    await conversar('200 g', a, { hoje: H, agora: hora(20), memoria: mem });
    expect((await a.listar())[0]!.itens![0]!.refeicao).toBe('almoco');
  });
  it('totais por refeição', async () => {
    const a = new ArmazemMemoria();
    await conversar('cafe da manha foi 2 ovos', a, { hoje: H, agora: hora(8), memoria: {} });
    await conversar('almocei 150 g de arroz e 100 g de frango grelhado', a, { hoje: H, agora: hora(13), memoria: {} });
    const t = totaisDoDia((await a.listar())[0]);
    expect(Object.keys(t.porRefeicao).sort()).toEqual(['almoco', 'cafe']);
    expect(t.porRefeicao.almoco!.kcal).toBeGreaterThan(t.porRefeicao.cafe!.kcal);
  });
});

describe('treino (um toque, sem detalhe obrigatório)', () => {
  const tipos = (f: string) => interpretar(f, H).map(i => i.tipo);
  it('entende como a pessoa fala', () => {
    for (const f of ['treinei perna', 'fui na academia hoje', 'malhei', 'fiz treino hoje', 'treino B feito', 'já treinei', 'fui na academia e treinei costas', 'fiz uma corrida', 'Treinei peito e tríceps']) {
      expect(tipos(f), f).toContain('treino');
    }
  });
  it('não marca quando a pessoa diz que NÃO treinou ou só falou de treinar', () => {
    for (const f of ['hoje não treinei', 'nem fui na academia', 'vou treinar amanhã', 'posso treinar em jejum?', 'vou na academia depois']) {
      expect(tipos(f), f).not.toContain('treino');
    }
  });
  it('lê o grupo, se houver', () => {
    expect(interpretar('treinei perna', H)[0]).toMatchObject({ tipo: 'treino', grupo: 'perna' });
    expect(interpretar('treinei peito e triceps', H)[0]).toMatchObject({ grupo: 'peito e triceps' });
    expect(interpretar('treino B feito', H)[0]).toMatchObject({ grupo: 'treino B' });
    expect(interpretar('fui na academia', H)[0]).toEqual({ tipo: 'treino', data: H });
  });
  it('grava no dia, na data dita', async () => {
    const a = new ArmazemMemoria();
    const r = await conversar('ontem treinei perna', a, { hoje: H, memoria: {} });
    expect((await a.listar())[0]).toMatchObject({ data: '2026-11-29', treino: { feito: true, grupo: 'perna' } });
    expect(r.mensagens[0]).toMatch(/Treino \(perna\) anotado em 29 de nov/);
  });
  it('treino e comida na mesma frase não perdem nada', async () => {
    const a = new ArmazemMemoria();
    await conversar('treinei costas e depois comi 2 ovos', a, { hoje: H, memoria: {} });
    const [r] = await a.listar();
    expect(r!.treino).toEqual({ feito: true, grupo: 'costas' });
    expect(r!.itens).toHaveLength(1);
  });
  it('treinar não apaga o que já estava no dia', async () => {
    const a = new ArmazemMemoria();
    await conversar('peso 80,2', a, { hoje: H, memoria: {} });
    await conversar('comi 650 kcal de lanche', a, { hoje: H, memoria: {} });
    await conversar('fui na academia', a, { hoje: H, memoria: {} });
    expect((await a.listar())[0]).toMatchObject({ peso: 80.2, kcal: 650, treino: { feito: true } });
  });
  it('só treino já conta como dia registrado', async () => {
    const a = new ArmazemMemoria();
    await conversar('fui na academia', a, { hoje: H, memoria: {} });
    expect(resumo(await a.listar(), {}, H).diasRegistrados).toBe(1);
  });
  it('constância: dia sim, dia não', async () => {
    const dias = ['2026-11-24', '2026-11-26', '2026-11-28', '2026-11-30'];
    const a = new ArmazemMemoria(dias.map(data => ({ data, treino: { feito: true as const } })));
    const t = resumo(await a.listar(), {}, H).treino;
    expect(t.semana).toBe(4);
    expect(t.mes).toBe(4);
    expect(t.ultimo).toBe(H);
    expect(t.diasDesdeUltimo).toBe(0);
    expect(t.maiorPausa).toBe(1);
  });
  it('sem treino nenhum', async () => {
    const t = resumo([{ data: H, peso: 80 }], {}, H).treino;
    expect(t).toEqual({ semana: 0, mes: 0 });
  });
});

describe('migração silenciosa', () => {
  const antigo: Registro = {
    data: '2026-11-01', kcal: 167,
    itens: [{ nome: 'Arroz, tipo 1, cozido', gramas: 130, kcal: 167, proteina: 3.3, medida: '130 g', fonte: 'TACO' }],
  };
  it('completa carbo, gordura, fibra e o id da TACO a partir do nome gravado', () => {
    const [i] = migrarRegistro(antigo).itens!;
    expect(i).toMatchObject({ tacoId: 3, proteina: 3.3, carb: 36.5, gord: 0.3, fibra: 2.1 });
  });
  it('não mexe em quem não é da TACO nem em nome desconhecido', () => {
    const r: Registro = { data: '2026-11-01', kcal: 700, itens: [
      { nome: 'lanche', gramas: 0, kcal: 650, medida: 'valor informado', fonte: 'pessoa' },
      { nome: 'Alimento que não existe', gramas: 100, kcal: 50, fonte: 'TACO' },
    ] };
    expect(migrarRegistro(r)).toEqual(r);
  });
  it('é idempotente e mantém o total', () => {
    const uma = migrarRegistro(antigo), duas = migrarRegistro(uma);
    expect(duas).toEqual(uma);
    expect(uma.kcal).toBe(antigo.kcal);
    expect(totaisDoDia(uma).cobertura).toBe(1);
  });
  it('item antigo sem macros fica "sem detalhe" até migrar', () => {
    expect(totaisDoDia(antigo).cobertura).toBe(0);
  });
});
