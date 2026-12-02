// Open Food Facts: dado de comunidade, então tudo passa por validação rígida. Fixtures = respostas REAIS (01/12/2026), enxutas.
import { describe, expect, it } from 'vitest';
import { codigosNoTexto, criarClienteOff, descreverProduto, gtinValido, lerQuantidade, validarProdutoOff } from './index.ts';

export const MOCA = { status: 1, product: { code: '7891000100103', product_name: 'Leite Condensado Integral moça', brands: 'Nestlé, Moça', quantity: '395 g', serving_size: '20 g',
  nutriments: { 'energy-kcal_100g': 325, energy_100g: 1365, proteins_100g: 7, carbohydrates_100g: 55, fat_100g: 8, fiber_100g: 0, sugars_100g: 55 } } };
export const COCA = { status: 1, product: { code: '7894900011517', product_name: 'Refrigerante Coca-Cola 2Lt', brands: 'Coca-Cola', quantity: '2l', serving_size: '350 ml',
  nutriments: { 'energy-kcal_100g': 44, energy_100g: 179.714285714286, proteins_100g: 0, carbohydrates_100g: 10.5714285714286, fat_100g: 0, sugars_100g: 10.5714285714286 } } };
const AGORA = new Date('2026-12-01T12:00:00Z');
const com = (nutr: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ status: 1, product: { code: '7891000100103', product_name: 'Teste', nutriments: nutr, ...extra } });

describe('código de barras', () => {
  it('confere o dígito verificador (pega erro de digitação)', () => {
    expect(gtinValido('7891000100103')).toBe(true);
    expect(gtinValido('7894900011517')).toBe(true);
    expect(gtinValido('7891000100104')).toBe(false); // um dígito errado
    expect(gtinValido('7891000100130')).toBe(false); // dois dígitos trocados
    expect(gtinValido('12345')).toBe(false);
    expect(gtinValido('78910001001O3')).toBe(false);
    expect(gtinValido('')).toBe(false);
    expect(gtinValido('96385074')).toBe(true); // EAN-8
    expect(gtinValido('036000291452')).toBe(true); // UPC-12
  });
  it('acha os códigos válidos no texto e ignora números comuns', () => {
    expect(codigosNoTexto('comi 30 g do 7891000100103')).toEqual(['7891000100103']);
    expect(codigosNoTexto('código de barras 7894900011517 e 7891000100103')).toEqual(['7894900011517', '7891000100103']);
    expect(codigosNoTexto('peso 80,2 e 1800 kcal e 12345678')).toEqual([]);
    expect(codigosNoTexto('o telefone é 11987654321')).toEqual([]); // 11 dígitos nunca é GTIN
    expect(codigosNoTexto('7891000100104')).toEqual([]);
  });
});

describe('validarProdutoOff (dados reais)', () => {
  it('leite condensado Moça: aceita, por 100 g, com porção e embalagem', () => {
    const r = validarProdutoOff(MOCA, '7891000100103', AGORA);
    expect(r.ok && r.produto).toMatchObject({ nome: 'Leite Condensado Integral moça', marca: 'Nestlé', kcal: 325, prot: 7, carb: 55, gord: 8, base: 'g', embalagem: 395, porcao: 20, porcaoTexto: '20 g', consultadoEm: '2026-12-01T12:00:00.000Z' });
  });
  it('Coca-Cola: líquido (por 100 ml), macros arredondados, porção em ml', () => {
    const r = validarProdutoOff(COCA, '7894900011517', AGORA);
    expect(r.ok && r.produto).toMatchObject({ kcal: 44, carb: 10.6, prot: 0, gord: 0, base: 'ml', embalagem: 2000, porcao: 350 });
    expect(r.ok && r.produto.avisos).toContain('por 100 ml (conta 1 ml = 1 g)');
  });
  it('mostra o produto para a pessoa conferir', () => {
    const r = validarProdutoOff(MOCA, '7891000100103', AGORA);
    expect(r.ok && descreverProduto(r.produto)).toBe('Leite Condensado Integral moça (Nestlé), 395 g · 325 kcal/100 g · P 7 C 55 G 8 g');
  });
});

describe('o que NÃO pode entrar', () => {
  it('produto que não existe', () => {
    expect(validarProdutoOff({ status: 0, status_verbose: 'product not found' }, '7898024396601')).toMatchObject({ ok: false, motivo: 'nao_encontrado' });
    expect(validarProdutoOff(null, 'x')).toMatchObject({ ok: false, motivo: 'nao_encontrado' });
    expect(validarProdutoOff('lixo', 'x')).toMatchObject({ ok: false, motivo: 'nao_encontrado' });
    expect(validarProdutoOff({ status: 1 }, 'x')).toMatchObject({ ok: false, motivo: 'nao_encontrado' });
  });
  it('sem calorias', () => {
    expect(validarProdutoOff(com({}), '7891000100103')).toMatchObject({ ok: false, motivo: 'sem_energia' });
    expect(validarProdutoOff(com({ proteins_100g: 5 }), '7891000100103')).toMatchObject({ ok: false, motivo: 'sem_energia' });
    expect(validarProdutoOff(com({ 'energy-kcal_100g': 'abc' }), '7891000100103')).toMatchObject({ ok: false, motivo: 'sem_energia' });
  });
  it('rótulo que não fecha com os macros (erro de digitação clássico)', () => {
    const r = validarProdutoOff(com({ 'energy-kcal_100g': 3250, proteins_100g: 7, carbohydrates_100g: 55, fat_100g: 8 }), '7891000100103');
    expect(r).toMatchObject({ ok: false, motivo: 'invalido' }); // 3250 kcal/100 g é impossível
    const r2 = validarProdutoOff(com({ 'energy-kcal_100g': 120, proteins_100g: 7, carbohydrates_100g: 55, fat_100g: 8 }), '7891000100103');
    expect(r2).toMatchObject({ ok: false, motivo: 'incoerente' });
    expect(!r2.ok && r2.detalhe).toMatch(/diz 120 kcal.*somam ~320 kcal/);
  });
  it('valores impossíveis', () => {
    expect(validarProdutoOff(com({ 'energy-kcal_100g': 100, fat_100g: -3 }), '7891000100103')).toMatchObject({ ok: false, motivo: 'invalido' });
    expect(validarProdutoOff(com({ 'energy-kcal_100g': 100, carbohydrates_100g: 250 }), '7891000100103')).toMatchObject({ ok: false, motivo: 'invalido' });
    expect(validarProdutoOff(com({ 'energy-kcal_100g': 400, proteins_100g: 50, carbohydrates_100g: 50, fat_100g: 50 }), '7891000100103')).toMatchObject({ ok: false, motivo: 'invalido' });
    expect(validarProdutoOff(com({ 'energy-kcal_100g': -5 }), '7891000100103')).toMatchObject({ ok: false, motivo: 'invalido' });
  });
});

describe('o que entra com ressalva', () => {
  it('energia só em kJ: converte e avisa', () => {
    const r = validarProdutoOff(com({ energy_100g: 1365 }), '7891000100103');
    expect(r.ok && r.produto.kcal).toBe(326);
    expect(r.ok && r.produto.avisos).toContain('energia convertida de kJ');
  });
  it('só calorias, sem macros: aceita e avisa (conta só as calorias)', () => {
    const r = validarProdutoOff(com({ 'energy-kcal_100g': 250 }), '7891000100103');
    expect(r.ok && r.produto).toMatchObject({ kcal: 250, prot: null, carb: null, gord: null });
    expect(r.ok && r.produto.avisos.join(' ')).toMatch(/sem todos os macros/);
  });
  it('zero caloria é válido (refrigerante zero)', () => {
    expect(validarProdutoOff(com({ 'energy-kcal_100g': 0, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 0 }), '7891000100103').ok).toBe(true);
  });
  it('bebida alcoólica: o álcool conta nas calorias (7 kcal/g)', () => {
    expect(validarProdutoOff(com({ 'energy-kcal_100g': 43, proteins_100g: 0.5, carbohydrates_100g: 3.5, fat_100g: 0, alcohol_100g: 4.5 }), '7891000100103').ok).toBe(true);
    expect(validarProdutoOff(com({ 'energy-kcal_100g': 43, proteins_100g: 0.5, carbohydrates_100g: 3.5, fat_100g: 0 }), '7891000100103').ok).toBe(false);
  });
  it('sem nome: usa o código; embalagem em formato estranho não vira número', () => {
    const r = validarProdutoOff({ status: 1, product: { nutriments: { 'energy-kcal_100g': 100 }, quantity: '6 x 350 ml' } }, '7891000100103');
    expect(r.ok && r.produto.nome).toBe('Produto 7891000100103');
    expect(r.ok && r.produto.embalagem).toBeUndefined();
  });
  it('lê quantidades', () => {
    expect(lerQuantidade('395 g')).toEqual({ n: 395, base: 'g' });
    expect(lerQuantidade('1,5 kg')).toEqual({ n: 1500, base: 'g' });
    expect(lerQuantidade('2l')).toEqual({ n: 2000, base: 'ml' });
    expect(lerQuantidade('350 ML')).toEqual({ n: 350, base: 'ml' });
    expect(lerQuantidade('6 x 350 ml')).toBeNull();
    expect(lerQuantidade('uma lata')).toBeNull();
    expect(lerQuantidade(undefined)).toBeNull();
  });
});

describe('cliente (rede falsa)', () => {
  const resp = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => corpo });
  it('busca por código, valida e guarda em cache', async () => {
    const urls: string[] = [];
    const c = criarClienteOff({ fetch: async u => { urls.push(u); return resp(MOCA); }, agora: () => AGORA });
    const a = await c.porCodigo('7891000100103'), b = await c.porCodigo('7891000100103');
    expect(a.ok && b.ok).toBe(true);
    expect(urls).toHaveLength(1); // a segunda saiu do cache
    expect(urls[0]).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/7891000100103\.json\?fields=/);
  });
  it('código inválido nem chega à rede', async () => {
    let chamou = false;
    const c = criarClienteOff({ fetch: async () => { chamou = true; return resp(MOCA); } });
    expect(await c.porCodigo('7891000100104')).toMatchObject({ ok: false, motivo: 'codigo_invalido' });
    expect(chamou).toBe(false);
  });
  it('rede fora do ar, 503, resposta quebrada e tempo esgotado: nunca lança', async () => {
    expect(await criarClienteOff({ fetch: async () => { throw new Error('offline'); } }).porCodigo('7891000100103')).toMatchObject({ ok: false, motivo: 'rede' });
    expect(await criarClienteOff({ fetch: async () => resp({}, 503) }).porCodigo('7891000100103')).toMatchObject({ ok: false, motivo: 'rede', detalhe: expect.stringMatching(/503/) });
    expect(await criarClienteOff({ fetch: async () => ({ ok: true, status: 200, json: async () => { throw new Error('json ruim'); } }) }).porCodigo('7891000100103')).toMatchObject({ ok: false, motivo: 'rede' });
    const lento = criarClienteOff({ timeoutMs: 20, fetch: (_u, init) => new Promise((_ok, no) => init?.signal?.addEventListener('abort', () => no(new Error('abortado')))) });
    expect(await lento.porCodigo('7891000100103')).toMatchObject({ ok: false, motivo: 'rede', detalhe: expect.stringMatching(/demorou demais/) });
  });
  it('erro de rede NÃO fica em cache (tenta de novo depois)', async () => {
    let n = 0;
    const c = criarClienteOff({ fetch: async () => (++n === 1 ? resp({}, 503) : resp(MOCA)), agora: () => AGORA });
    expect((await c.porCodigo('7891000100103')).ok).toBe(false);
    expect((await c.porCodigo('7891000100103')).ok).toBe(true);
  });
  it('busca por nome: devolve só os produtos válidos e conta os descartados', async () => {
    const ruim = { code: '7891000100103', product_name: 'Quebrado', nutriments: { 'energy-kcal_100g': 120, proteins_100g: 7, carbohydrates_100g: 55, fat_100g: 8 } };
    const c = criarClienteOff({ fetch: async () => resp({ products: [MOCA.product, ruim, { code: '123', product_name: 'sem gtin' }, COCA.product] }), agora: () => AGORA });
    const r = await c.buscar!('leite condensado');
    expect(r.ok && r.produtos.map(p => p.codigo)).toEqual(['7891000100103', '7894900011517']);
    expect(r.ok && r.descartados).toBe(2);
    expect(await criarClienteOff({ fetch: async () => resp('<html>503</html>', 200) }).buscar!('x')).toMatchObject({ ok: false });
    expect(await criarClienteOff({ fetch: async () => resp({}, 503) }).buscar!('x')).toMatchObject({ ok: false });
  });
});
