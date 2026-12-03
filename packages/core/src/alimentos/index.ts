/**
 * Base de alimentos: calorias SEMPRE vêm daqui, nunca de um modelo de linguagem.
 *
 * Fontes (reprodução permitida com citação da fonte):
 *  - TACO — Tabela Brasileira de Composição de Alimentos, 4ª ed. rev. e ampl. NEPA/UNICAMP, Campinas, 2011.
 *    Valores por 100 g da parte comestível.
 *  - IBGE — Pesquisa de Orçamentos Familiares 2008-2009: Tabela de medidas referidas para os alimentos
 *    consumidos no Brasil. Rio de Janeiro, 2011. Gramas por medida caseira.
 */
import tacoJson from './dados/taco.json' with { type: 'json' };
import medidasJson from './dados/medidas.json' with { type: 'json' };
import complementosJson from './dados/complementos.json' with { type: 'json' };
import type { ProdutoOff } from '../tipos.ts';

export type FonteAlimento = 'TACO' | 'USDA' | 'OFF';
/**
 * Um alimento da base, por 100 g. Sem `fonte` = TACO. Os da USDA (complementos) trazem `fdcId` e a descrição original,
 * para qualquer número poder ser conferido na fonte.
 */
export interface AlimentoTaco {
  id: number; nome: string; cat: string; kcal: number; prot: number | null; gord: number | null; carb: number | null; fibra: number | null;
  fonte?: FonteAlimento; fdcId?: number; original?: string; publicado?: string;
  /** só produtos de mercado (Open Food Facts) */
  codigo?: string; produto?: ProdutoOff;
}
export const fonteDe = (a: AlimentoTaco): FonteAlimento => a.fonte ?? 'TACO';
interface MedidaIbge { n: string; p?: string; m: Record<string, number> }

/** Só a TACO oficial (591 alimentos). */
export const TACO = tacoJson as AlimentoTaco[];
/** Alimentos que a TACO não tem, da USDA FoodData Central (CC0). Ids 1001+. */
export const COMPLEMENTOS = complementosJson as AlimentoTaco[];
/** O que a busca enxerga: TACO primeiro (oficial, brasileira), complementos depois. */
export const ALIMENTOS: AlimentoTaco[] = [...TACO, ...COMPLEMENTOS];
const MEDIDAS = medidasJson as MedidaIbge[];

export const FONTES = {
  taco: 'TACO 4ª ed. (NEPA/UNICAMP, 2011)',
  ibge: 'IBGE, POF 2008-2009 — medidas referidas',
  usda: 'USDA FoodData Central, SR Legacy (EUA; valor de referência, pode diferir do produto brasileiro)',
  off: 'Open Food Facts (dados da comunidade; confira o rótulo)',
} as const;

// ---------- texto ----------
const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PARADAS = new Set(['de', 'do', 'da', 'dos', 'das', 'com', 'sem', 'e', 'a', 'o', 'os', 'as', 'um', 'uma', 'tipo', 'em', 'no', 'na', 'ao', 'etc', 'nao', 'se', 'aplica']);
/** Singular simples: "feijões"→"feijao", "pães"→"pao", "ovos"→"ovo", "colheres"→"colher". */
const singular = (w: string) =>
  w.length <= 3 ? w : w.replace(/oes$|aes$/, 'ao').replace(/eses$/, 'es').replace(/res$/, 'r').replace(/ns$/, 'm').replace(/is$/, 'l').replace(/([^s])s$/, '$1');
export const tokens = (s: string) => sa(s).split(/[^a-z0-9]+/).filter(w => w && !PARADAS.has(w)).map(singular);

/**
 * Nome do dia a dia → item exato da TACO. Só escolhe QUAL item da tabela usar
 * (o mais comum); nenhum número sai daqui. A Natty sempre mostra o item escolhido.
 */
const PADRAO_TACO: Record<string, string> = {
  arroz: 'Arroz, tipo 1, cozido', 'arroz branco': 'Arroz, tipo 1, cozido', 'arroz integral': 'Arroz, integral, cozido',
  feijao: 'Feijão, carioca, cozido', 'feijao preto': 'Feijão, preto, cozido', 'feijao carioca': 'Feijão, carioca, cozido',
  banana: 'Banana, prata, crua', ovo: 'Ovo, de galinha, inteiro, cozido/10minutos', 'ovo cozido': 'Ovo, de galinha, inteiro, cozido/10minutos',
  'ovo frito': 'Ovo, de galinha, inteiro, frito', 'pao de queijo': 'Pão, de queijo, assado', pao: 'Pão, trigo, francês',
  // a TACO só tem pão de forma de aveia/glúten/milho/integral; o branco comum vem da USDA
  'pao de forma': 'Pão, de forma, branco',
  leite: 'Leite, de vaca, integral, líquido', 'leite integral': 'Leite, de vaca, integral, líquido',
  'pao frances': 'Pão, trigo, francês', cerveja: 'Cerveja, pilsen 2', coca: 'Refrigerante, tipo cola', 'coca cola': 'Refrigerante, tipo cola',
  refrigerante: 'Refrigerante, tipo cola', refri: 'Refrigerante, tipo cola', guarana: 'Refrigerante, tipo guaraná',
  cafe: 'Café, infusão 10%', frango: 'Frango, peito, sem pele, grelhado', 'peito de frango': 'Frango, peito, sem pele, grelhado',
  bife: 'Carne, bovina, contra-filé, sem gordura, grelhado', carne: 'Carne, bovina, contra-filé, sem gordura, grelhado',
  batata: 'Batata, inglesa, cozida', 'batata frita': 'Batata, inglesa, frita', salada: 'Alface, americana, crua', alface: 'Alface, americana, crua',
  queijo: 'Queijo, mozarela', mussarela: 'Queijo, mozarela', 'queijo mussarela': 'Queijo, mozarela', presunto: 'Presunto, com capa de gordura',
  tapioca: 'Tapioca, com manteiga', farofa: 'Mandioca, farofa, temperada', maca: 'Maçã, Fuji, com casca, crua', laranja: 'Laranja, pêra, crua',
};
/** Nome do dia a dia → nome do alimento nas medidas do IBGE. */
const PADRAO_IBGE: Record<string, string> = {
  arroz: 'arroz polido parboilizado', 'arroz branco': 'arroz polido parboilizado', feijao: 'feijao preto mulatinho roxo rosinha etc',
  'feijao preto': 'feijao preto mulatinho roxo rosinha etc', 'feijao carioca': 'feijao preto mulatinho roxo rosinha etc',
  pao: 'pao de sal', 'pao frances': 'pao de sal', bife: 'carne bovina', carne: 'carne bovina', frango: 'frango', 'peito de frango': 'frango',
  coca: 'refrigerante de cola tradicional', 'coca cola': 'refrigerante de cola tradicional', refrigerante: 'refrigerante de cola tradicional',
  refri: 'refrigerante de cola tradicional', guarana: 'refrigerante de guarana tradicional', ovo: 'ovo de galinha', cerveja: 'cerveja com ou sem alcool',
  salada: 'alface', mussarela: 'queijo mussarela', queijo: 'queijo mussarela',
};
const chave = (s: string) => tokens(s).join(' ');
/** Padrões que são só um PALPITE: o app mostra, pergunta uma vez e (com a confirmação) aprende. */
const PADRAO_INCERTO = new Set(['leite']);
const PADRAO_TACO_N = new Map(Object.entries(PADRAO_TACO).map(([k, v]) => [chave(k), v]));
const PADRAO_IBGE_N = new Map(Object.entries(PADRAO_IBGE).map(([k, v]) => [chave(k), v]));
const PREPARO_PEDIDO = /^(cozid[oa]|grelhad[oa]|assad[oa]|fervid[oa]|cru|crua)$/;
/** Padrão do nome, aceitando o preparo junto quando ele bate com o padrão ("batata cozida" → batata inglesa cozida). */
function padraoDe(q: string[]): string | undefined {
  const exato = PADRAO_TACO_N.get(q.join(' '));
  if (exato) return exato;
  const preparos = q.filter(w => PREPARO_PEDIDO.test(w));
  if (!preparos.length) return undefined;
  const base = PADRAO_TACO_N.get(q.filter(w => !PREPARO_PEDIDO.test(w)).join(' '));
  const raiz = (w: string) => (w.startsWith('cru') ? 'cru' : w.slice(0, -1)); // cozida → cozid
  return base && preparos.every(w => sa(base).includes(raiz(w))) ? base : undefined;
}
/** "bife de alcatra" → "carne bovina alcatra" (o corte manda; "bife" é só o formato). */
/** Jeitos de falar que apontam pro mesmo alimento (já sem acento e no singular). */
const SINONIMOS: Record<string, string[]> = {
  espaguete: ['macarrao'], spaghetti: ['macarrao'], penne: ['macarrao'], talharim: ['macarrao'], parafuso: ['macarrao'], macarronada: ['macarrao'],
  bolacha: ['biscoito'], kibe: ['quibe'], ketchup: ['catchup'], cachaca: ['cana', 'aguardente'], pinga: ['cana', 'aguardente'], hamburger: ['hamburguer'],
};
const expandir = (consulta: string) => {
  const t = tokens(consulta).flatMap(w => SINONIMOS[w] ?? [w]);
  return t.length > 1 && (t[0] === 'bife' || t[0] === 'file') ? ['carne', 'bovina', ...t.slice(1)] : t;
};

/** Forma normalizada de um pedido (sem acento, singular, sinônimos resolvidos): é a chave dos apelidos aprendidos. */
export const chaveBusca = (consulta: string) => expandir(consulta).join(' ');

/** Grau de preparo preferido quando a pessoa não diz (cozido/grelhado antes de frito). */
const bonusPreparo = (s: string) => (/cozid|grelhad|assad/.test(s) ? 1.5 : /refogad|ensopad/.test(s) ? 1 : /frit/.test(s) ? 0.3 : 0);
/**
 * Produtos DIFERENTES do que foi pedido: nunca são escolhidos sozinhos por uma palavra genérica
 * ("leite" não vira leite condensado, em pó, de cabra, de coco ou fermentado). Palavras inteiras: antes, " po" casava com "polpa".
 */
const MODIFICADORES: [RegExp, string][] = [
  [/\bcondensad/, 'condensad'], [/\binstantane/, 'instantane'], [/\bachocolatad/, 'achocolatad'], [/\bpo\b/, 'po'],
  [/\bdesidratad/, 'desidratad'], [/\bcristalizad/, 'cristalizad'], [/\bem calda\b/, 'em calda'], [/\bdoce em\b/, 'doce em'],
  [/\bxarope\b/, 'xarope'], [/\bem conserva\b/, 'em conserva'], [/\bcabra\b/, 'cabra'], [/\bfermentad/, 'fermentad'], [/\bcoco\b/, 'coco'],
];
const COZIDOS = /cozid|grelhad|assad|refogad|frit|ensopad|preparad/;
const CATS_COZIDAS = new Set(['Cereais e derivados', 'Leguminosas e derivados', 'Carnes e derivados', 'Pescados e frutos do mar', 'Ovos e derivados']);

const TACO_TOK = ALIMENTOS.map(a => ({ a, t: tokens(a.nome), s: sa(a.nome) }));

/** Melhores alimentos da TACO para a consulta (o 1º é o escolhido). */
export function buscarTaco(consulta: string, limite = 5, opcoes: { amplo?: boolean } = {}): AlimentoTaco[] {
  const q = expandir(consulta);
  if (!q.length) return [];
  const padrao = padraoDe(q);
  const fixo = padrao ? ALIMENTOS.find(a => a.nome === padrao) : undefined;
  // A 1ª palavra pedida é o alimento ("leite", "pão"); as outras só o qualificam. Se existe alimento que começa
  // com ela, só ele serve: "leite" nunca vira "Creme de Leite", "Chocolate ao leite" ou "Canjica com leite".
  // `amplo` (usado pelas ferramentas da IA): mostra também parecidos e produtos diferentes, pra o modelo escolher.
  const temCabeca = !opcoes.amplo && TACO_TOK.some(x => x.t[0] === q[0]);
  const pontuados = TACO_TOK.map(({ a, t, s }) => {
    const acertos = q.filter(w => t.some(x => x === w || (w.length >= 4 && x.startsWith(w)))).length;
    if (!acertos) return null;
    let p = acertos / q.length * 10;
    if (t[0] === q[0]) p += 2; // "Arroz, ..." para "arroz"
    p -= (t.length - acertos) * 0.25; // prefere nomes curtos/genéricos
    if (fonteDe(a) === 'TACO') p += 0.5; // em empate, a tabela oficial brasileira vence
    const pediuPreparo = q.some(w => COZIDOS.test(w) || w === 'cru' || w === 'crua');
    if (!pediuPreparo) {
      if (CATS_COZIDAS.has(a.cat)) p += COZIDOS.test(s) ? bonusPreparo(s) : /\bcrua?\b/.test(s) ? -1.5 : 0;
      else p += /\bcrua?\b/.test(s) ? 0.5 : 0;
    }
    return { a, p, acertos, cabeca: t[0] === q[0] };
  }).filter((x): x is { a: AlimentoTaco; p: number; acertos: number; cabeca: boolean } => x != null && x.acertos >= Math.ceil(q.length / 2)
    && (x.cabeca || !temCabeca)
    // Produto diferente do que foi pedido (leite → leite condensado/em pó): nunca escolhe sozinho.
    && (opcoes.amplo || !MODIFICADORES.some(([re, base]) => re.test(sa(x.a.nome)) && !q.some(w => base.startsWith(w)))));
  const lista = pontuados.sort((x, y) => y.p - x.p).map(x => x.a);
  return (fixo ? [fixo, ...lista.filter(a => a !== fixo)] : lista).slice(0, limite);
}

const MED_TOK = MEDIDAS.map(m => ({ m, t: tokens(m.n + ' ' + (m.p ?? '')) }));

/** Alimento do IBGE (com suas medidas) mais parecido com a consulta. */
export function buscarMedidas(consulta: string, nomeTaco?: string): MedidaIbge | null {
  const q = tokens(PADRAO_IBGE_N.get(chave(consulta)) ?? consulta);
  const extra = nomeTaco ? tokens(nomeTaco) : [];
  const preparoTaco = nomeTaco ? sa(nomeTaco) : '';
  let melhor: { m: MedidaIbge; p: number } | null = null;
  for (const { m, t } of MED_TOK) {
    const ac = q.filter(w => t.some(x => x === w || (w.length >= 4 && x.startsWith(w)))).length;
    if (!ac || ac < Math.ceil(q.length / 2)) continue;
    let p = ac * 3 + extra.filter(w => t.includes(w)).length - t.length * 0.3;
    if (t[0] === q[0]) p += 2;
    if (m.p) {
      const prep = sa(m.p);
      const casa = (a: RegExp, b: RegExp) => a.test(preparoTaco) && b.test(prep);
      p += casa(/cozid/, /crozid|cozid/) || casa(/grelhad/, /grelhad/) || casa(/frit/, /frit/) || casa(/assad/, /assad/) || casa(/\bcrua?\b/, /cru/) ? 0.5 : -1;
    }
    if (!melhor || p > melhor.p) melhor = { m, p };
  }
  return melhor?.m ?? null;
}

// ---------- unidades ----------
/** Unidade falada → medidas do IBGE, em ordem de preferência. */
const UNIDADES: [RegExp, string[]][] = [
  [/^colher(es)? (de )?(arroz|servir)/, ['COLHER DE ARROZ/SERVIR']],
  [/^colher(es)? (de )?sobremesa/, ['COLHER DE SOBREMESA']],
  [/^colher(es)? (de )?cha/, ['COLHER DE CHA']],
  [/^colher(es)? (de )?cafe/, ['COLHER DE CAFE']],
  [/^colher(es)?/, ['COLHER DE SOPA', 'COLHER DE ARROZ/SERVIR']],
  [/^conchas?/, ['CONCHA']], [/^escumadeiras?/, ['ESCUMADEIRA']],
  [/^xicaras? (de )?cafe/, ['XICARA DE CAFE']], [/^xicaras?/, ['XICARA DE CHA']],
  [/^copos? grandes?/, ['COPO GRANDE']], [/^copos? (de )?requeijao/, ['COPO DE REQUEIJAO']],
  [/^copos? americanos?/, ['COPO AMERICANO']], [/^copos?/, ['COPO MEDIO', 'COPO AMERICANO']],
  [/^latinhas?/, ['LATA (250 ML)', 'LATA (350 ML)', 'LATA (N. E.)']],
  [/^latas?/, ['LATA (350 ML)', 'LATA (N. E.)']],
  [/^garrafas?/, ['GARRAFA (N. E.)', 'GARRAFA (600 ML)']],
  [/^fatias?/, ['FATIA']], [/^pedac?os?/, ['PEDACO']], [/^porc(ao|oes)/, ['PORCAO']],
  [/^pratos? fundos?/, ['PRATO FUNDO']], [/^pratos?/, ['PRATO RASO']],
  [/^tigelas?|^cumbucas?/, ['TIGELA', 'CUMBUCA']], [/^bifes?/, ['BIFE']], [/^files?/, ['FILE', 'BIFE']],
  [/^postas?/, ['POSTA']], [/^coxas?/, ['COXA']], [/^sobrecoxas?/, ['SOBRECOXA']], [/^asas?/, ['ASA']],
  [/^peitos?/, ['PEITO']], [/^espetinhos?|^espetos?/, ['ESPETINHO', 'ESPETO']], [/^pegador(es)?/, ['PEGADOR']],
  [/^garfadas?/, ['GARFADA']], [/^punhados?/, ['PUNHADO']], [/^doses?/, ['DOSE']], [/^tac(a|as)/, ['TACA']],
  [/^canecas?/, ['CANECA']], [/^barras?/, ['BARRA']], [/^pacotes?/, ['PACOTE']], [/^potes?/, ['POTE']],
  [/^rodelas?/, ['RODELA']], [/^gomos?/, ['GOMO']], [/^folhas?/, ['FOLHA']], [/^pires/, ['PIRES']],
  [/^unidades? pequenas?/, ['UNIDADE PEQUENA', 'UNIDADE']], [/^(unidades?|un)\b/, ['UNIDADE']],
];
const DIRETAS: [RegExp, number][] = [[/^(g|gr|gramas?)$/, 1], [/^(kg|quilos?|kilos?)$/, 1000], [/^(ml|mililitros?)$/, 1], [/^(l|litros?)$/, 1000]];

/** Depois do nome da unidade, estas palavras ainda fazem parte dela ("colher de sopa", "xícara de café"). */
const COMPLEMENTO_DE_UNIDADE = /^(?:de|do|da)\s+(?:sopa|cha|cafe|sobremesa|arroz|servir|requeijao|vidro)\b/;

export function unidadeConhecida(u: string): boolean {
  const s = sa(u).trim();
  if (DIRETAS.some(([r]) => r.test(s))) return true;
  return UNIDADES.some(([r]) => {
    const m = s.match(r);
    if (!m) return false;
    // "fatias de pão", "copo de leite", "pedaço de bolo": o "de <alimento>" não é parte da unidade.
    const resto = s.slice(m[0].length).trim();
    return !/^(?:de|do|da|dos|das)\s+\S/.test(resto) || COMPLEMENTO_DE_UNIDADE.test(resto);
  });
}

/** Gramas de UMA unidade para este alimento. null = não sei (a Natty pergunta). */
export function gramasPorUnidade(unidade: string | undefined, medidas: MedidaIbge | null): { g: number; medida: string; fonte: 'direta' | 'ibge' } | null {
  const u = sa(unidade ?? '').trim();
  for (const [r, g] of DIRETAS) if (r.test(u)) return { g, medida: u, fonte: 'direta' };
  // sem unidade ("2 ovos", "1 banana") = unidade
  const candidatas = u ? UNIDADES.find(([r]) => r.test(u))?.[1] : ['UNIDADE', 'UNIDADE PEQUENA'];
  if (!candidatas || !medidas) return null;
  const mlNaUnidade = u.match(/(\d+)\s*ml/);
  if (mlNaUnidade) { const k = Object.keys(medidas.m).find(k => k.includes(`(${mlNaUnidade[1]} ML)`)); if (k) return { g: medidas.m[k]!, medida: k, fonte: 'ibge' }; }
  for (const c of candidatas) if (medidas.m[c] != null) return { g: medidas.m[c]!, medida: c, fonte: 'ibge' };
  return null;
}

const PREPAROS = /^(cozid|grelhad|assad|refogad|frit|crua?|cozido10minuto|inteiro|tipo|1|2|vaca|liquid|mesa|trigo)/;
/** A escolha é segura quando veio da lista de padrões ou quando o nome da TACO não traz nada além do que foi pedido. */
export function correspondenciaSegura(consulta: string, taco: AlimentoTaco): boolean {
  const q = expandir(consulta);
  // Palpite do app, mas a diferença entre as variações é grande (leite integral 61 x desnatado 34 kcal): confirma uma vez.
  if (padraoDe(q) === taco.nome) return !PADRAO_INCERTO.has(q.join(' '));
  const extras = tokens(taco.nome).filter(t => !q.some(w => t === w || (w.length >= 4 && t.startsWith(w))) && !PREPAROS.test(t));
  return extras.length === 0;
}

/** Até 3 medidas caseiras que o IBGE tem para o alimento, em ordem de uso comum. */
const ORDEM_MEDIDAS = ['UNIDADE', 'BIFE', 'FILE', 'FATIA', 'COLHER DE SOPA', 'COLHER DE ARROZ/SERVIR', 'CONCHA', 'COPO AMERICANO', 'COPO MEDIO', 'LATA (350 ML)', 'PEDACO', 'COXA', 'XICARA DE CHA', 'PRATO RASO'];
function sugerirMedidas(m: MedidaIbge | null): string[] {
  if (!m) return [];
  return ORDEM_MEDIDAS.filter(k => m.m[k] != null).slice(0, 3).map(k => `${k.toLowerCase().replace('/servir', '').replace(' (350 ml)', '')} (${m.m[k]} g)`);
}

/** `id`: alimento da TACO escolhido pelo modelo a partir de `buscar_alimento` (o app confere que existe). */
const macro = (v: number | null, fator: number) => (v == null ? null : Math.round(v * fator * 10) / 10);

/** Medidas caseiras do IBGE para o alimento ("fatia (20 g)"), até 3, as mais usadas primeiro. */
export const medidasCaseiras = (consulta: string, nomeTaco?: string): string[] => sugerirMedidas(buscarMedidas(consulta, nomeTaco));

export interface ItemPedido {
  alimento: string; quantidade?: number; unidade?: string; id?: number;
  /** Produto de mercado pelo código de barras. Os VALORES nunca vêm de quem pede: vêm da consulta validada (`produto`). */
  codigo?: string;
  /** (interno) veio da expansão de um prato da pessoa */
  prato?: string;
  /** (interno) a quantidade é uma estimativa */
  estimado?: boolean;
  /** (interno) o produto já validado, preenchido pelo app depois de consultar o Open Food Facts ou ler o perfil */
  produto?: ProdutoOff;
  /** (interno) a pessoa já confirmou este produto antes (está no perfil) */
  produtoConfirmado?: boolean;
}

export type ItemResolvido =
  | { ok: true; pedido: ItemPedido; taco: AlimentoTaco; gramas: number; kcal: number; prot: number | null; carb: number | null; gord: number | null; fibra: number | null; medida: string; porcaoPadrao: boolean; certeza: boolean }
  | { ok: false; pedido: ItemPedido; motivo: 'sem_alimento' | 'sem_quantidade' | 'sem_medida' | 'so_cru' | 'so_po'; taco?: AlimentoTaco; porcao?: number; medidas?: string[] };

/**
 * Transforma "4 colheres de arroz" em gramas e kcal, só com TACO + IBGE.
 * `usarPorcao`: aceita a "porção" padrão do IBGE quando falta quantidade.
 */
/** Produto de mercado: unidades que fazem sentido são g/ml, "porção" (do rótulo) e "embalagem" (a inteira). */
function resolverProduto(p: ItemPedido, opcoes: { usarPorcao?: boolean; confirmado?: boolean }): ItemResolvido {
  const prod = p.produto;
  if (!prod) return { ok: false, pedido: p, motivo: 'sem_alimento' };
  const taco: AlimentoTaco = {
    id: 0, nome: prod.nome + (prod.marca && !prod.nome.toLowerCase().includes(prod.marca.toLowerCase()) ? ` (${prod.marca})` : ''), cat: 'Produtos de mercado',
    kcal: prod.kcal, prot: prod.prot, gord: prod.gord, carb: prod.carb, fibra: prod.fibra, fonte: 'OFF', codigo: prod.codigo, produto: prod,
  };
  const certeza = opcoes.confirmado === true || p.produtoConfirmado === true;
  const medidas = [prod.porcao != null ? `porção (${prod.porcao} ${prod.base})` : null, prod.embalagem != null ? `embalagem (${prod.embalagem} ${prod.base})` : null].filter((x): x is string => x != null);
  let gramas: number, medida: string, porcaoPadrao = false;
  if (p.quantidade == null && !p.unidade) {
    if (!opcoes.usarPorcao || prod.porcao == null) return { ok: false, pedido: p, motivo: 'sem_quantidade', taco, porcao: prod.porcao, medidas };
    gramas = prod.porcao; medida = 'porção (rótulo)'; porcaoPadrao = true;
  } else {
    const q = p.quantidade ?? 1;
    const u = sa(p.unidade ?? '').trim();
    const direta = DIRETAS.find(([r]) => r.test(u));
    if (direta) { gramas = q * direta[1]; medida = u.startsWith('m') || u.startsWith('l') ? 'ml' : 'g'; }
    else if (/^porc(ao|oes)/.test(u) && prod.porcao != null) { gramas = q * prod.porcao; medida = 'porção (rótulo)'; }
    // "1 lata" de um produto de 2 litros não pode virar 2 L calado: acima de 1 kg/L a embalagem não vale como unidade
    else if (/^(embalagem|embalagens)$/.test(u) && prod.embalagem != null && prod.embalagem <= 1000) { gramas = q * prod.embalagem; medida = 'embalagem'; }
    else return { ok: false, pedido: p, motivo: 'sem_medida', taco, porcao: prod.porcao, medidas };
  }
  const fator = gramas / 100;
  return { ok: true, pedido: p, taco, gramas: Math.round(gramas), medida, porcaoPadrao, certeza, kcal: Math.round(prod.kcal * fator), prot: macro(prod.prot, fator), carb: macro(prod.carb, fator), gord: macro(prod.gord, fator), fibra: macro(prod.fibra, fator) };
}

export function resolverItem(p: ItemPedido, opcoes: { usarPorcao?: boolean; confirmado?: boolean; apelidos?: Record<string, number> } = {}): ItemResolvido {
  if (p.codigo) return resolverProduto(p, opcoes);
  // "1 coxa de frango": a parte do animal também diz QUAL alimento é.
  const parte = sa(p.unidade ?? '').match(/^(sobrecoxa|coxa|asa|peito)/)?.[1];
  const consulta = parte && !sa(p.alimento).includes(parte) ? `${p.alimento} ${parte}` : p.alimento;
  // Se o modelo escolheu um id da TACO, vale (o app confere que ele existe); senão a busca decide.
  // Ou um apelido que a PESSOA confirmou antes ("leite" → o desnatado): vale e não pergunta de novo.
  const aprendido = p.id == null ? opcoes.apelidos?.[chaveBusca(consulta)] : undefined;
  const escolhido = p.id != null ? ALIMENTOS.find(a => a.id === p.id) : aprendido != null ? ALIMENTOS.find(a => a.id === aprendido) : undefined;
  const taco = escolhido ?? buscarTaco(consulta)[0];
  if (!taco) return { ok: false, pedido: p, motivo: 'sem_alimento' };
  const certeza = escolhido != null || opcoes.confirmado === true || correspondenciaSegura(consulta, taco);
  // Nunca mistura estados: kcal do cru (ou em pó) com o peso do pronto dá número errado.
  const pediu = sa(p.alimento), nome = sa(taco.nome);
  if (/\bpo\b/.test(nome) && !/\bpo\b/.test(pediu)) return { ok: false, pedido: p, motivo: 'so_po', taco };
  if (CATS_COZIDAS.has(taco.cat) && /\bcrua?\b/.test(nome) && !/\bcru/.test(pediu)) return { ok: false, pedido: p, motivo: 'so_cru', taco };
  const medidas = buscarMedidas(p.alimento, taco.nome);
  const porcao = medidas?.m['PORCAO'];
  const sugestoes = sugerirMedidas(medidas);
  let gramas: number, medida: string, porcaoPadrao = false;
  if (p.quantidade == null && !p.unidade) {
    if (!opcoes.usarPorcao || porcao == null) return { ok: false, pedido: p, motivo: 'sem_quantidade', taco, porcao, medidas: sugestoes };
    gramas = porcao; medida = 'porção (IBGE)'; porcaoPadrao = true;
  } else {
    const primeira = sa(p.alimento).split(/\s+/)[0] ?? '';
    const u = gramasPorUnidade(p.unidade, medidas)
      ?? (!p.unidade && unidadeConhecida(primeira) ? gramasPorUnidade(primeira, medidas) : null);
    if (!u) return { ok: false, pedido: p, motivo: 'sem_medida', taco, porcao, medidas: sugestoes };
    gramas = (p.quantidade ?? 1) * u.g;
    medida = u.medida;
  }
  const fator = gramas / 100;
  return {
    ok: true, pedido: p, taco, gramas: Math.round(gramas), medida, porcaoPadrao, certeza,
    kcal: Math.round(taco.kcal * fator),
    prot: macro(taco.prot, fator), carb: macro(taco.carb, fator), gord: macro(taco.gord, fator), fibra: macro(taco.fibra, fator),
  };
}
