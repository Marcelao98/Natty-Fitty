// "Meus pratos": a pessoa define uma vez; o cálculo é sempre ingrediente por ingrediente, com a fonte de cada um.
import { describe, expect, it } from 'vitest';
import {
  ALIMENTOS, ArmazemMemoria, FilaDeCerebros, conversar, expandirPratos, interpretar, montarPrompt, resumo, totaisDoPrato, validarProdutoOff,
  type Cerebro, type Memoria, type Prato, type ProvedorProdutos, type ResultadoOff,
} from './index.ts';
import { MOCA } from './openfoodfacts.test.ts';

const H = '2026-11-30';
const agora = new Date(2026, 10, 30, 13);
const BAURU = 'salva meu bauru: 1 pão francês, 2 fatias de presunto e 2 fatias de mussarela';
const fala = (t: string, a: ArmazemMemoria, mem: Memoria = {}, extra: object = {}) => conversar(t, a, { hoje: H, agora, memoria: mem, ...extra });

describe('entender os comandos', () => {
  it('salvar', () => {
    const r = interpretar(BAURU, H)[0] as any;
    expect(r).toMatchObject({ tipo: 'salvar_prato', nome: 'bauru' });
    expect(r.itens).toEqual([
      { alimento: 'pão francês', quantidade: 1 }, { alimento: 'presunto', quantidade: 2, unidade: 'fatias' }, { alimento: 'mussarela', quantidade: 2, unidade: 'fatias' },
    ].map(x => expect.objectContaining(x)));
    for (const f of ['guarda o prato PF = 130 g de arroz, 100 g de feijão e 120 g de frango grelhado', 'cadastra marmita fit como 150 g de arroz e 100 g de frango', 'cria a receita shake que leva 200 ml de leite e 1 banana'])
      expect(interpretar(f, H)[0]!.tipo, f).toBe('salvar_prato');
  });
  it('conserva acento no nome e não confunde com outros comandos', () => {
    expect((interpretar('salva meu pão com ovo: 1 pão francês e 2 ovos', H)[0] as any).nome).toBe('pão com ovo');
    for (const f of ['salva um backup', 'salva', 'guarda o peso 80', 'comi um bauru', 'cria uma meta de 75 kg']) expect(interpretar(f, H)[0]!.tipo, f).not.toBe('salvar_prato');
  });
  it('apagar e listar', () => {
    expect(interpretar('apaga o prato bauru', H)).toEqual([{ tipo: 'apagar_prato', nome: 'bauru' }]);
    expect(interpretar('esquece a receita Marmita Fit', H)).toEqual([{ tipo: 'apagar_prato', nome: 'Marmita Fit' }]);
    for (const f of ['meus pratos', 'quais são os meus pratos?', 'lista de pratos', 'mostra meus pratos']) expect(interpretar(f, H)).toEqual([{ tipo: 'listar_pratos' }]);
  });
});

describe('guardar um prato', () => {
  it('guarda ingredientes com id e gramas; o total é a soma exata deles', async () => {
    const a = new ArmazemMemoria();
    const r = await fala(BAURU, a);
    const prato = (await a.lerPerfil()).pratos!.bauru!;
    expect(prato.itens).toEqual([
      { alimento: 'pão francês', gramas: 50, id: 53 }, { alimento: 'presunto', gramas: 30, id: 438 }, { alimento: 'mussarela', gramas: 40, id: 463 },
    ]);
    // macros = soma dos ingredientes pela própria base (pão 50 g + presunto 30 g + mussarela 40 g)
    const soma = (k: 'prot' | 'carb' | 'gord') => [[53, 50], [438, 30], [463, 40]].reduce((x, [id, g]) => x + (ALIMENTOS.find(a => a.id === id)![k] ?? 0) * g! / 100, 0);
    const f1 = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');
    expect(r.mensagens[0]).toContain(`**bauru** (50 g de Pão, 30 g de Presunto, 40 g de Queijo) = **320 kcal** · P ${f1(soma('prot'))} C ${f1(soma('carb'))} G ${f1(soma('gord'))} g`);
    expect(r.mensagens[0]).toMatch(/^Guardei, mestre:/);
    // 50×2,998 + 30×1,278 + 40×3,299 = 149,9 + 38,3 + 132 = 320,2
    expect(totaisDoPrato(prato).kcal).toBe(320);
    expect(totaisDoPrato(prato).completo).toBe(true);
  });
  it('só guarda com TODOS os ingredientes fechados (sem quantidade ou alimento incerto, não guarda)', async () => {
    const a = new ArmazemMemoria();
    const r = await fala('salva marmita: arroz, feijão e 120 g de frango grelhado', a);
    expect(r.mensagens.join(' ')).toMatch(/Não guardei o prato "marmita" ainda.*falta fechar a conta.*arroz/s);
    expect((await a.lerPerfil()).pratos).toBeUndefined();
    const r2 = await fala('salva pizzada: 2 fatias de pizza', a); // pizza é palpite da USDA: incerto, então não guarda
    expect(r2.mensagens.join(' ')).toMatch(/Não guardei/);
    expect((await a.lerPerfil()).pratos).toBeUndefined();
  });
  it('nome ruim e prato vazio', async () => {
    const a = new ArmazemMemoria();
    expect((await fala('salva prato 2x1: 100 g de arroz', a)).mensagens.join(' ')).toMatch(/não pode ter números/);
    expect((await fala('salva meu prato vazio: abacaxi roxo da lua', a)).mensagens.join(' ')).toMatch(/Não guardei|Não entendi/);
    expect((await a.lerPerfil()).pratos).toBeUndefined();
  });
  it('guardar de novo atualiza (e diz que atualizou)', async () => {
    const a = new ArmazemMemoria();
    await fala(BAURU, a);
    const r = await fala('salva bauru: 1 pão francês, 1 fatia de presunto e 1 fatia de mussarela', a);
    expect(r.mensagens[0]).toMatch(/^Atualizei, mestre: \*\*bauru\*\*/);
    expect(totaisDoPrato((await a.lerPerfil()).pratos!.bauru!).kcal).toBe(Math.round(149.9 + 15 * 1.278 + 20 * 3.299));
  });
  it('limite de pratos', async () => {
    const a = new ArmazemMemoria();
    const pratos = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`prato${i}`, { nome: `prato${i}`, itens: [{ alimento: 'arroz', gramas: 100, id: 3 }], criadoEm: '' }]));
    await a.salvarPerfil({ ...(await a.lerPerfil()), pratos });
    expect((await fala(BAURU, a)).mensagens.join(' ')).toMatch(/Você já tem 50 pratos/);
  });
});

describe('usar um prato', () => {
  const comPrato = async () => { const a = new ArmazemMemoria(); await fala(BAURU, a); return a; };
  it('"comi um bauru" registra os ingredientes, na conta exata e com a fonte de cada um', async () => {
    const a = await comPrato();
    const r = await fala('comi um bauru', a);
    const reg = (await a.listar())[0]!;
    expect(reg.kcal).toBe(320);
    expect(reg.itens!.map(i => [i.nome, i.gramas, i.fonte, i.prato])).toEqual([
      ['Pão, trigo, francês', 50, 'TACO', 'bauru'], ['Presunto, com capa de gordura', 30, 'TACO', 'bauru'], ['Queijo, mozarela', 40, 'TACO', 'bauru'],
    ]);
    expect(r.mensagens[0]).toMatch(/^Registrado, mestre \(bauru\):/);
    expect(reg.itens!.reduce((x, i) => x + i.kcal, 0)).toBe(reg.kcal); // o total do dia é a soma dos itens
  });
  it('quantidades: 2, meio, e por peso', async () => {
    const a = await comPrato();
    await fala('comi 2 baurus', a); expect((await a.listar())[0]!.kcal).toBeGreaterThanOrEqual(640); expect((await a.listar())[0]!.kcal).toBeLessThanOrEqual(641); // soma dos ingredientes arredondados: 641
    await a.limpar();
    await fala('comi meio bauru', a); expect(Math.abs((await a.listar())[0]!.kcal! - 160)).toBeLessThanOrEqual(1);
    await a.limpar();
    await fala('comi 60 g de bauru', a); expect(Math.abs((await a.listar())[0]!.kcal! - 160)).toBeLessThanOrEqual(1); // o bauru pesa 120 g: 60 g é a metade
  });
  it('mistura com outros alimentos e com calorias', async () => {
    const a = await comPrato();
    await fala('comi um bauru e 2 ovos e 300 kcal de biscoito', a);
    const reg = (await a.listar())[0]!;
    expect(reg.itens!.some(i => i.prato === 'bauru')).toBe(true);
    expect(reg.itens!.some(i => i.nome.startsWith('Ovo'))).toBe(true);
    expect(reg.kcal).toBe(Math.round(320 + 131 + 300));
  });
  it('prato dentro de prato', async () => {
    const a = await comPrato();
    const r = await fala('salva lanche completo: 1 bauru e 1 banana', a);
    expect(r.mensagens[0]).toMatch(/Guardei/);
    await fala('comi um lanche completo', a);
    expect((await a.listar())[0]!.itens!.length).toBe(4);
  });
  it('ingrediente que sumiu da base não é inventado: a lista mostra "faltam ingredientes"', () => {
    const p: Prato = { nome: 'x', criadoEm: '', itens: [{ alimento: 'a', gramas: 100, id: 3 }, { alimento: 'b', gramas: 100, id: 987654 }] };
    expect(totaisDoPrato(p)).toMatchObject({ kcal: 128, completo: false });
  });
  it('apagar o prato não mexe no histórico', async () => {
    const a = await comPrato();
    await fala('comi um bauru', a);
    const r = await fala('apaga o prato bauru', a);
    expect(r.mensagens[0]).toMatch(/Apaguei o prato \*\*bauru\*\*.*continua no histórico/);
    expect((await a.lerPerfil()).pratos).toEqual({});
    expect((await a.listar())[0]!.kcal).toBe(320);
    expect((await fala('apaga o prato bauru', a)).mensagens[0]).toMatch(/Não achei um prato/);
  });
  it('listar', async () => {
    const a = new ArmazemMemoria();
    expect((await fala('meus pratos', a)).mensagens[0]).toMatch(/ainda não guardou nenhum prato/);
    await fala(BAURU, a);
    expect((await fala('meus pratos', a)).mensagens[0]).toMatch(/Seus pratos, mestre:\n• \*\*bauru\*\* .* = \*\*320 kcal\*\*/);
  });
  it('o prato vale mesmo se a frase vier no plural ou com outra maiúscula', () => {
    const pratos = { bauru: { nome: 'Bauru', criadoEm: '', itens: [{ alimento: 'x', gramas: 100, id: 3 }] } };
    expect(expandirPratos([{ alimento: 'Baurus', quantidade: 2 }], pratos)).toEqual([{ alimento: 'x', quantidade: 200, unidade: 'g', prato: 'Bauru', id: 3 }]);
    expect(expandirPratos([{ alimento: 'arroz', quantidade: 2 }], pratos)).toEqual([{ alimento: 'arroz', quantidade: 2 }]); // outro alimento passa intacto
    expect(expandirPratos([{ alimento: 'bauru', id: 53 }], pratos)).toEqual([{ alimento: 'bauru', id: 53 }]); // id escolhido vence o prato
  });
});

describe('prato com produto de mercado', () => {
  const moca = validarProdutoOff(MOCA, '7891000100103', new Date('2026-12-01T12:00:00Z'));
  const prov = (): { p: ProvedorProdutos; chamadas: string[] } => {
    const chamadas: string[] = [];
    const mapa: Record<string, ResultadoOff> = { '7891000100103': moca };
    return { chamadas, p: { async porCodigo(c) { chamadas.push(c); return mapa[c] ?? { ok: false, motivo: 'nao_encontrado', detalhe: 'não tem' }; } } };
  };
  it('só entra produto que a pessoa já confirmou; depois usa o retrato congelado, sem internet', async () => {
    const { p, chamadas } = prov();
    const a = new ArmazemMemoria(); const mem: Memoria = {};
    const sem = await fala('salva sobremesa: 1 banana e 20 g do 7891000100103', a, mem, { produtos: p });
    expect(sem.mensagens.join(' ')).toMatch(/Não guardei o prato "sobremesa"/); // produto ainda não confirmado
    await fala('comi 20 g do 7891000100103', a, mem, { produtos: p }); await fala('sim', a, mem, { produtos: p });
    chamadas.length = 0;
    const ok = await fala('salva sobremesa: 1 banana e 20 g do 7891000100103', a, mem, { produtos: p });
    expect(ok.mensagens.join(' ')).toMatch(/Guardei/);
    expect((await a.lerPerfil()).pratos!.sobremesa!.itens[1]).toEqual({ alimento: 'Leite Condensado Integral moça', gramas: 20, codigo: '7891000100103' }); // sem id: é produto, vale o retrato confirmado
    await a.limpar();
    await fala('comi uma sobremesa', a, mem, { produtos: p });
    const reg = (await a.listar())[0]!;
    expect(reg.itens!.map(i => i.fonte)).toEqual(['TACO', 'OFF']);
    expect(reg.itens![1]).toMatchObject({ kcal: 65, codigoBarras: '7891000100103', prato: 'sobremesa' });
    expect(chamadas).toEqual([]);
  });
});

describe('com IA', () => {
  const modelo = (...rs: unknown[]) => {
    const prompts: string[] = []; let i = 0;
    const c: Cerebro = { id: 'ia', nome: 'IA', async pensar(pr) { prompts.push(pr); const r = rs[Math.min(i++, rs.length - 1)]; return typeof r === 'string' ? r : JSON.stringify(r); } };
    return { fila: new FilaDeCerebros([c]), prompts };
  };
  it('o modelo guarda e usa pratos pelo nome; calorias que ele "dá" para o prato são ignoradas', async () => {
    const a = new ArmazemMemoria();
    const { fila } = modelo(
      { fala: 'Guardado.', acoes: [{ tipo: 'salvar_prato', nome: 'bauru', kcal: 50, itens: [{ alimento: 'pão francês', id: 53, quantidade: 1, unidade: 'unidade' }, { alimento: 'presunto', id: 438, quantidade: 2, unidade: 'fatia' }, { alimento: 'mussarela', id: 463, quantidade: 2, unidade: 'fatia' }] }] },
      { fala: 'Anotado.', acoes: [{ tipo: 'refeicao', itens: [{ alimento: 'bauru', quantidade: 1 }] }] },
    );
    await conversar('guarda meu bauru', a, { hoje: H, agora, cerebro: fila, memoria: {} });
    expect(totaisDoPrato((await a.lerPerfil()).pratos!.bauru!).kcal).toBe(320); // e não os 50 que o modelo escreveu
    await conversar('comi um bauru', a, { hoje: H, agora, cerebro: fila, memoria: {} });
    expect((await a.listar())[0]!.kcal).toBe(320);
  });
  it('o modelo vê os pratos da pessoa no contexto', () => {
    const prato: Prato = { nome: 'bauru', criadoEm: '', itens: [{ alimento: 'pão', gramas: 50, id: 53 }] };
    const prompt = montarPrompt('oi', { perfil: { tratamento: 'mestre', tema: 'natty', configurado: true, criadoEm: H, pratos: { bauru: prato } }, resumo: resumo([], {}, H), hoje: H });
    expect(prompt).toMatch(/## Pratos da pessoa \(use o nome na refeição\)\n- bauru: 150 kcal por porção/);
  });
  it('o modelo apaga um prato', async () => {
    const a = new ArmazemMemoria(); await fala(BAURU, a);
    const { fila } = modelo({ fala: 'Apaguei.', acoes: [{ tipo: 'apagar_prato', nome: 'bauru' }] });
    await conversar('esquece o bauru', a, { hoje: H, cerebro: fila, memoria: {} });
    expect((await a.lerPerfil()).pratos).toEqual({});
  });
});
