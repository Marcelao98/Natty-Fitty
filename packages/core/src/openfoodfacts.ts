/**
 * Open Food Facts (produtos de mercado por código de barras).
 *
 * É dado feito pela comunidade: a qualidade varia. Por isso NADA daqui entra sem passar por `validarProdutoOff`, e o
 * app ainda pede a confirmação da pessoa antes de gravar. A rede é injetada (`fetch`), então o núcleo continua puro e testável.
 * Licença: dados sob ODbL; consultamos sob demanda e guardamos só o retrato do produto que a pessoa confirmou.
 */
import type { ProdutoOff } from './tipos.ts';

export type MotivoOff = 'codigo_invalido' | 'nao_encontrado' | 'sem_energia' | 'invalido' | 'incoerente' | 'rede';
export type ResultadoOff = { ok: true; produto: ProdutoOff } | { ok: false; motivo: MotivoOff; detalhe: string };

/** Provedor de produtos. O app de verdade usa o cliente abaixo; os testes usam um falso. */
export interface ProvedorProdutos {
  porCodigo(codigo: string): Promise<ResultadoOff>;
  /** Busca por nome: melhor esforço (o OFF costuma ficar fora do ar). */
  buscar?(texto: string): Promise<{ ok: true; produtos: ProdutoOff[]; descartados: number } | { ok: false; detalhe: string }>;
}

/** Soma de verificação do GTIN (EAN-8/UPC-12/EAN-13/GTIN-14): pega erro de digitação antes de gastar uma consulta. */
export function gtinValido(codigo: string): boolean {
  if (!/^\d+$/.test(codigo) || ![8, 12, 13, 14].includes(codigo.length)) return false;
  const d = [...codigo].map(Number);
  const verificador = d.pop()!;
  const soma = d.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10 === verificador;
}

/** Os códigos de barras válidos que aparecem no texto ("comi 30 g do 7891000100103"). */
export function codigosNoTexto(texto: string): string[] {
  return [...new Set((texto.match(/(?<![\d.,])\d{8,14}(?![\d])/g) ?? []).filter(gtinValido))];
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const r1 = (n: number) => Math.round(n * 10) / 10;
/** Texto de terceiros (nome/marca do produto) é só dado: sem caracteres de controle, curto, e nunca é instrução. */
const limpo = (t: string, max: number) => t.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** "395 g" → { n: 395, base: 'g' }; "2l" → { n: 2000, base: 'ml' }; "6 x 350 ml" ou lixo → null (não arriscamos). */
export function lerQuantidade(txt: unknown): { n: number; base: 'g' | 'ml' } | null {
  if (typeof txt !== 'string') return null;
  const m = txt.trim().toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(kg|g|gr|mg|ml|cl|l|lt|litros?)$/);
  if (!m) return null;
  const n = Number(m[1]);
  switch (m[2]) {
    case 'kg': return { n: n * 1000, base: 'g' };
    case 'g': case 'gr': return { n, base: 'g' };
    case 'mg': return { n: n / 1000, base: 'g' };
    case 'ml': return { n, base: 'ml' };
    case 'cl': return { n: n * 10, base: 'ml' };
    default: return { n: n * 1000, base: 'ml' };
  }
}

/**
 * Valida a resposta do OFF e devolve o produto com valores por 100 g/ml, ou o MOTIVO de recusar.
 * Regras (todas existem por um erro real que o OFF pode ter):
 *  - energia obrigatória (kcal, ou kJ convertido); entre 0 e 900 kcal/100 g;
 *  - macros nunca negativos, nunca >100 g, e proteína+carbo+gordura nunca >105 g em 100 g;
 *  - com os três macros presentes, a energia tem de bater com 4/4/9 (+ álcool a 7) dentro de 20% ou 25 kcal. Senão o
 *    rótulo foi digitado errado e é melhor recusar do que registrar uma caloria falsa.
 */
export function validarProdutoOff(resp: unknown, codigo: string, agora = new Date()): ResultadoOff {
  const r = resp as { status?: unknown; product?: Record<string, unknown> } | null;
  if (!r || typeof r !== 'object' || r.status === 0 || r.status === '0' || !r.product || typeof r.product !== 'object') {
    return { ok: false, motivo: 'nao_encontrado', detalhe: 'O Open Food Facts não tem esse código.' };
  }
  const p = r.product;
  const n = (p.nutriments && typeof p.nutriments === 'object' ? p.nutriments : {}) as Record<string, unknown>;
  const avisos: string[] = [];

  let kcal = num(n['energy-kcal_100g']);
  if (kcal == null) {
    const kj = num(n['energy_100g']) ?? num(n['energy-kj_100g']);
    if (kj != null) { kcal = Math.round(kj / 4.184); avisos.push('energia convertida de kJ'); }
  }
  if (kcal == null) return { ok: false, motivo: 'sem_energia', detalhe: 'O produto não tem calorias cadastradas.' };
  if (kcal < 0 || kcal > 900) return { ok: false, motivo: 'invalido', detalhe: `Calorias fora do possível (${kcal} kcal/100 g).` };

  const prot = num(n.proteins_100g), carb = num(n.carbohydrates_100g), gord = num(n.fat_100g), fibra = num(n.fiber_100g);
  for (const [nome, v] of [['proteína', prot], ['carboidrato', carb], ['gordura', gord], ['fibra', fibra]] as const) {
    if (v != null && (v < 0 || v > 100)) return { ok: false, motivo: 'invalido', detalhe: `${nome} fora do possível (${v} g/100 g).` };
  }
  if ((prot ?? 0) + (carb ?? 0) + (gord ?? 0) > 105) return { ok: false, motivo: 'invalido', detalhe: 'Proteína + carboidrato + gordura passam de 100 g em 100 g.' };

  if (prot != null && carb != null && gord != null) {
    const alcool = num(n.alcohol_100g) ?? 0;
    const estimado = 4 * prot + 4 * carb + 9 * gord + 7 * alcool;
    if (Math.abs(kcal - estimado) > Math.max(0.2 * kcal, 25)) {
      return { ok: false, motivo: 'incoerente', detalhe: `O rótulo cadastrado diz ${Math.round(kcal)} kcal, mas os macros dele somam ~${Math.round(estimado)} kcal. Prefiro não usar um dado que não fecha.` };
    }
  } else {
    avisos.push('sem todos os macros: conta só as calorias');
  }

  const qtd = lerQuantidade(p.quantity);
  const por = lerQuantidade(p.serving_size);
  const base: 'g' | 'ml' = qtd?.base === 'ml' || por?.base === 'ml' ? 'ml' : 'g';
  if (base === 'ml') avisos.push('por 100 ml (conta 1 ml = 1 g)');
  const nomeBruto = [p.product_name_pt, p.product_name, p.generic_name].find((x): x is string => typeof x === 'string' && limpo(x, 120) !== '');
  const nome = nomeBruto != null ? limpo(nomeBruto, 120) : undefined;
  const marca = typeof p.brands === 'string' && limpo(p.brands.split(',')[0]!, 60) ? limpo(p.brands.split(',')[0]!, 60) : undefined;

  return {
    ok: true,
    produto: {
      codigo, nome: nome ?? `Produto ${codigo}`, ...(marca ? { marca } : {}),
      ...(typeof p.quantity === 'string' && limpo(p.quantity, 40) ? { quantidade: limpo(p.quantity, 40) } : {}),
      ...(qtd && qtd.base === base ? { embalagem: r1(qtd.n) } : {}),
      ...(por && por.base === base ? { porcao: r1(por.n), porcaoTexto: limpo(String(p.serving_size), 40) } : {}),
      base, kcal: r1(kcal), prot: prot != null ? r1(prot) : null, gord: gord != null ? r1(gord) : null, carb: carb != null ? r1(carb) : null, fibra: fibra != null ? r1(fibra) : null,
      avisos, consultadoEm: agora.toISOString(),
    },
  };
}

export const CAMPOS_OFF = 'code,product_name,product_name_pt,generic_name,brands,quantity,serving_size,nutriments';

/** Texto para mostrar à pessoa antes de ela confirmar (ou para o modelo ler). */
export function descreverProduto(p: ProdutoOff): string {
  const m = (v: number | null) => (v == null ? '—' : String(v).replace('.', ','));
  return `${p.nome}${p.marca ? ` (${p.marca})` : ''}${p.quantidade ? `, ${p.quantidade}` : ''} · ${m(p.kcal)} kcal/100 ${p.base} · P ${m(p.prot)} C ${m(p.carb)} G ${m(p.gord)} g`;
}

type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface OpcoesClienteOff {
  fetch: FetchLike;
  agora?: () => Date;
  /** Endereço base (padrão: world.openfoodfacts.org). */
  base?: string;
  /** Só funciona fora do navegador (o navegador não deixa trocar o User-Agent). */
  userAgent?: string;
  timeoutMs?: number;
  /** Quanto tempo uma resposta fica na memória, em ms (padrão 10 min). */
  validadeMs?: number;
}

/** Cliente com cache em memória e tempo limite. Nunca lança: devolve o motivo. */
export function criarClienteOff(op: OpcoesClienteOff): ProvedorProdutos {
  const base = (op.base ?? 'https://world.openfoodfacts.org').replace(/\/$/, '');
  const agora = op.agora ?? (() => new Date());
  const cache = new Map<string, { em: number; r: ResultadoOff }>();
  const headers = op.userAgent ? { 'User-Agent': op.userAgent } : undefined;

  async function pegar(url: string): Promise<{ ok: true; json: unknown } | { ok: false; detalhe: string }> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), op.timeoutMs ?? 8000);
    try {
      const res = await op.fetch(url, { signal: ctl.signal, ...(headers ? { headers } : {}) });
      if (!res.ok) return { ok: false, detalhe: `O Open Food Facts respondeu ${res.status}.` };
      return { ok: true, json: await res.json() };
    } catch (e) {
      return { ok: false, detalhe: ctl.signal.aborted ? 'O Open Food Facts demorou demais.' : `Sem acesso ao Open Food Facts (${(e as Error).message ?? e}).` };
    } finally { clearTimeout(t); }
  }

  return {
    async porCodigo(codigo) {
      if (!gtinValido(codigo)) return { ok: false, motivo: 'codigo_invalido', detalhe: `"${codigo}" não é um código de barras válido (confira os números).` };
      const guardado = cache.get(codigo);
      if (guardado && agora().getTime() - guardado.em < (op.validadeMs ?? 600_000)) return guardado.r;
      const r = await pegar(`${base}/api/v2/product/${codigo}.json?fields=${CAMPOS_OFF}`);
      if (!r.ok) return { ok: false, motivo: 'rede', detalhe: r.detalhe };
      const res = validarProdutoOff(r.json, codigo, agora());
      cache.set(codigo, { em: agora().getTime(), r: res });
      return res;
    },
    async buscar(texto) {
      const q = texto.trim().slice(0, 80);
      if (!q) return { ok: false, detalhe: 'Faltou o que buscar.' };
      const r = await pegar(`${base}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=8&tagtype_0=countries&tag_contains_0=contains&tag_0=brazil&fields=${CAMPOS_OFF}`);
      if (!r.ok) return { ok: false, detalhe: r.detalhe };
      const lista = (r.json as { products?: Record<string, unknown>[] } | null)?.products;
      if (!Array.isArray(lista)) return { ok: false, detalhe: 'Resposta inesperada do Open Food Facts.' };
      const produtos: ProdutoOff[] = []; let descartados = 0;
      for (const p of lista) {
        const codigo = typeof p?.code === 'string' ? p.code : '';
        if (!gtinValido(codigo)) { descartados++; continue; }
        const v = validarProdutoOff({ status: 1, product: p }, codigo, agora());
        if (v.ok) produtos.push(v.produto); else descartados++;
      }
      return { ok: true, produtos, descartados };
    },
  };
}
