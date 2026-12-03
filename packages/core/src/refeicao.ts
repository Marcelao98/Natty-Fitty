/**
 * Refeições: "comi 4 colheres de arroz, 1 concha de feijão e um bife".
 * Quebra a frase em itens (regras ou cérebro), resolve cada item na TACO + IBGE e,
 * quando falta algo, a Natty pergunta. Nenhuma caloria é inventada.
 */
import { FONTES, chaveBusca, fonteDe, resolverItem, unidadeConhecida, type ItemPedido, type ItemResolvido } from './alimentos/index.ts';
import { formatar as f, lerNumero } from './numeros.ts';
import type { DataISO, Refeicao } from './tipos.ts';
import { descreverProduto } from './openfoodfacts.ts';

const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const PALAVRAS_NUM: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  meio: 0.5, meia: 0.5, 'meio a': 0.5,
};
const QTD = String.raw`(\d+(?:[.,]\d+)?|\d+\/\d+|½|um|uma|dois|duas|tres|três|quatro|cinco|seis|sete|oito|nove|dez|meio|meia)`;

function lerQtd(s: string): number | undefined {
  const t = sa(s);
  if (t === '½') return 0.5;
  const fr = t.match(/^(\d+)\/(\d+)$/);
  if (fr) return Number(fr[1]) / Number(fr[2]);
  return PALAVRAS_NUM[t] ?? lerNumero(t) ?? undefined;
}

/** Tenta separar "colheres de sopa de arroz" em unidade + alimento (unidade de até 4 palavras). */
const LIGA = /^(de|do|da|dos|das)$/i;
/** Separa a unidade do alimento: "colheres de sopa de arroz", "coca lata", "cerveja long neck". */
function separarUnidade(resto: string): { unidade?: string; alimento: string } {
  const palavras = resto.split(/\s+/);
  // unidade no começo (a mais longa que não termine em "de")
  for (let n = Math.min(4, palavras.length - 1); n >= 1; n--) {
    if (LIGA.test(palavras[n - 1]!)) continue;
    const u = palavras.slice(0, n).join(' ');
    if (unidadeConhecida(u)) {
      const alimento = palavras.slice(n).join(' ').replace(/^(de|do|da|dos|das)\s+/i, '');
      if (alimento) return { unidade: u, alimento };
    }
  }
  // unidade no fim: "coca lata"
  for (let n = Math.min(3, palavras.length - 1); n >= 1; n--) {
    const u = palavras.slice(-n).join(' ');
    if (unidadeConhecida(u) && !/^(bife|file|peito|coxa|asa|folha)/i.test(u)) {
      return { unidade: u, alimento: palavras.slice(0, -n).join(' ').replace(/\s+(de|do|da)$/i, '') };
    }
  }
  return { alimento: resto };
}

/** Um pedaço da frase → item. Aceita "4 colheres de arroz", "150g de frango", "arroz 4 colheres", "um bife". */
export function lerItem(pedaco: string): ItemPedido | null {
  let t = pedaco.trim().replace(/^(de|do|da|um pouco de|uns|umas)\s+/i, '').replace(/[.!?]+$/, '').trim();
  if (!t) return null;
  t = t.replace(/(\d)(g|kg|ml|l)\b/gi, '$1 $2'); // 150g → 150 g
  // "100 de carne", "60 de batata": número grande + "de" sem unidade só pode ser gramas
  const solto = t.match(/^(\d+(?:[.,]\d+)?)\s+de\s+(.+)$/i);
  if (solto) {
    const n = lerNumero(solto[1]!);
    if (n != null && n >= 20) return { alimento: solto[2]!, quantidade: n, unidade: 'g' };
  }
  // "2 bifes de 100 g" = 2 × 100 g de bife (a quantidade é o peso de cada um)
  const cada = t.match(new RegExp(`^${QTD}\\s+(.+?)\\s+de\\s+(\\d+(?:[.,]\\d+)?)\\s*(g|gr|ml)$`, 'i'));
  if (cada) {
    const n = lerQtd(cada[1]!), por = lerNumero(cada[3]!);
    if (n != null && por != null) return { alimento: cada[2]!, quantidade: Math.round(n * por * 100) / 100, unidade: cada[4]!.toLowerCase() === 'ml' ? 'ml' : 'g' };
  }
  let m = t.match(new RegExp(`^${QTD}\\s+(.+)$`, 'i'));
  if (m) {
    const qtd = lerQtd(m[1]!);
    const { unidade, alimento } = separarUnidade(m[2]!);
    return { alimento, quantidade: qtd, ...(unidade ? { unidade } : {}) };
  }
  m = t.match(new RegExp(`^(.+?)\\s+${QTD}\\s*(.*)$`, 'i'));
  if (m && (!m[3] || unidadeConhecida(m[3]))) {
    return { alimento: m[1]!, quantidade: lerQtd(m[2]!), ...(m[3] ? { unidade: m[3] } : {}) };
  }
  const { unidade, alimento } = separarUnidade(t);
  return { alimento, ...(unidade ? { unidade, quantidade: 1 } : {}) };
}

const VERBOS = /\b(comi|almocei|jantei|lanchei|tomei|bebi|merendei|beliscei|cafe da manha( foi)?|no almoco|no jantar|de lanche|lanche:)\b/;
/** Outro verbo no meio da frase ("tomei 2 cafés e comi 3 biscoitos") só separa os itens; não faz parte do alimento. */
const VERBO_NO_MEIO = /\b(?:comi|almocei|jantei|lanchei|tomei|bebi|merendei|beliscei)\b/gi;
/**
 * Onde um item termina e outro começa: vírgula (menos a decimal "1,5"), ponto e vírgula, "e", "com", "+", "mais"
 * e, sem nenhuma pontuação, o início de outra quantidade em gramas ("150g de arroz 120g de frango").
 */
const SEPARA_ITENS = /(?<!\d),|,(?!\d)|;|\s+e\s+|\s+com\s+|\s*\+\s*|\s+mais\s+|\s+(?=\d+(?:[.,]\d+)?\s*(?:g|gr|kg|ml)\s+de\b)/i;

/** O pedaço "arroz, 1 bife e 2 ovos" (sem verbo) → itens. */
export function lerItensDoCorpo(corpo: string): ItemPedido[] {
  return corpo.replace(VERBO_NO_MEIO, ',').split(SEPARA_ITENS)
    .map(x => lerItem(x ?? '')).filter((x): x is ItemPedido => x != null && x.alimento.length > 1);
}

/** "comi arroz, feijão e 1 bife" → itens. Vazio se a frase não parece uma refeição. */
export function lerRefeicao(texto: string): ItemPedido[] {
  const t = sa(texto.normalize('NFC'));
  const m = t.match(VERBOS);
  if (!m || m.index == null) return [];
  const corpo = texto.normalize('NFC').slice(m.index + m[0].length).replace(/^\s*:?\s*/, '')
    .replace(/\b(hoje|ontem|anteontem|agora|no almoço|no jantar|de manhã|à noite)\b/gi, ' ')
    .replace(VERBO_NO_MEIO, ',');
  return corpo.split(SEPARA_ITENS)
    .map(x => lerItem(x ?? '')).filter((x): x is ItemPedido => x != null && x.alimento.length > 1);
}

// ---------- pendências (conversa em mais de um turno) ----------
export interface RefeicaoPendente { data: DataISO; itens: ItemResolvido[]; refeicao?: Refeicao }
/** Estado da conversa entre turnos. O canal guarda este objeto (memória curta). */
export interface Memoria {
  pendente?: RefeicaoPendente;
  /** (modo IA) contador de mensagens da pessoa: confirmar algo exige uma mensagem NOVA da pessoa entre o pedido e a confirmação */
  turno?: number;
  /** (modo IA) o que já foi perguntado à pessoa e em que turno (produto de mercado, peso fora do comum) */
  confirmar?: Record<string, number>;
}

export function resolverTodos(itens: ItemPedido[], confirmados = new Set<number>(), usarPorcao = false, apelidos?: Record<string, number>): ItemResolvido[] {
  return itens.map((p, i) => resolverItem(p, { usarPorcao, confirmado: confirmados.has(i), apelidos }));
}

export const completa = (itens: ItemResolvido[]) => itens.every(i => i.ok && i.certeza);

const linhaItem = (i: Extract<ItemResolvido, { ok: true }>) =>
  `• ${i.taco.nome}: ${f(i.gramas, 0)} g${i.medida !== 'g' && i.medida !== 'ml' ? ` (${f(i.pedido.quantidade ?? 1, Number.isInteger(i.pedido.quantidade ?? 1) ? 0 : 1)} × ${i.medida.toLowerCase()})` : ''} = **${i.kcal} kcal**${i.pedido.estimado ? ' · estimativa' : ''}${fonteDe(i.taco) === 'USDA' ? ' · ≈ USDA' : fonteDe(i.taco) === 'OFF' ? ' · rótulo (OFF)' : ''}${i.porcaoPadrao ? ' · porção padrão' : ''}`;

/** Texto do resumo de uma refeição resolvida (com fonte). */
export function descreverRefeicao(itens: ItemResolvido[]): string {
  const ok = itens.filter((i): i is Extract<ItemResolvido, { ok: true }> => i.ok);
  const total = ok.reduce((a, i) => a + i.kcal, 0);
  const usouIbge = ok.some(i => i.medida !== 'g' && i.medida !== 'ml');
  const usou = (f: string) => ok.some(i => fonteDe(i.taco) === f);
  const fontes = [usou('TACO') || (!usou('USDA') && !usou('OFF')) ? FONTES.taco : null, usou('USDA') ? FONTES.usda : null, usou('OFF') ? FONTES.off : null, usouIbge ? FONTES.ibge : null].filter(Boolean).join(' · ');
  return [...ok.map(linhaItem), `Total: **${total.toLocaleString('pt-BR')} kcal**. Fonte: ${fontes}.`].join('\n');
}

/** Pergunta o que falta, item a item. */
export function perguntarPendencias(itens: ItemResolvido[]): string {
  const linhas: string[] = [];
  for (const i of itens) {
    const nome = i.pedido.alimento;
    if (i.ok && !i.certeza && i.taco.produto) {
      const av = i.taco.produto.avisos.length ? ` (${i.taco.produto.avisos.join('; ')})` : '';
      linhas.push(`• Produto ${i.taco.produto.codigo}: **${descreverProduto(i.taco.produto)}**${av}. Open Food Facts é dado da comunidade: confira com o rótulo. É esse? (sim ou não)`);
    } else if (i.ok && !i.certeza) linhas.push(`• "${nome}": achei **${i.taco.nome}** ${fonteDe(i.taco) === 'USDA' ? 'na USDA (EUA)' : 'na TACO'}. É isso? (sim, ou diga o nome certo)`);
    if (i.ok) continue;
    switch (i.motivo) {
      case 'sem_alimento': linhas.push(`• "${nome}": não achei na TACO. Me diga os ingredientes ou as calorias ("${nome} 500 kcal").`); break;
      case 'sem_quantidade': linhas.push(`• ${i.taco?.produto ? `Produto ${i.taco.produto.codigo}: **${descreverProduto(i.taco.produto)}** (Open Food Facts, confira com o rótulo)` : i.taco!.nome}: quanto? ${i.medidas?.length ? `Ex.: ${i.medidas.join(', ')} ou gramas` : '(em gramas)'}${i.porcao ? ` · ou "porção" (${i.porcao} g)` : ''}`); break;
      case 'sem_medida': linhas.push(`• ${i.taco?.produto ? `Produto ${i.taco.produto.codigo}: **${descreverProduto(i.taco.produto)}**` : i.taco!.nome}: não tenho a medida ${i.pedido.unidade ? `"${i.pedido.unidade}"` : '"unidade"'} para ele no IBGE. ${i.medidas?.length ? `Tenho: ${i.medidas.join(', ')}.` : ''} Ou diga em gramas.`); break;
      case 'so_cru': linhas.push(`• "${nome}": a TACO só tem **${i.taco!.nome}**. Calcular o prato pronto com o valor do cru daria errado. Diga o peso cru em gramas, ou as calorias.`); break;
      case 'so_po': linhas.push(`• "${nome}": a TACO só tem **${i.taco!.nome}**, que é outro produto. Me diga as calorias do rótulo.`); break;
    }
  }
  return linhas.join('\n');
}

const SIM = /^(sim|isso|pode|ok|confirmo|certo|exato|correto|registra|pode registrar|s)\b/;
const NAO = /^(nao|cancela|esquece|deixa|n)\b/;

export type PassoPendente =
  | { tipo: 'nada' }
  | { tipo: 'cancelado' }
  | { tipo: 'atualizado'; itens: ItemResolvido[]; aprendeu?: { chave: string; id: number }[] };

/**
 * Aplica a resposta da pessoa a uma refeição pendente: "sim", "não", "porção",
 * "4 colheres", "arroz 4 colheres", "o arroz era integral"...
 */
export function responderPendente(texto: string, pend: RefeicaoPendente, apelidos?: Record<string, number>): PassoPendente {
  const t = sa(texto).trim();
  if (NAO.test(t)) return { tipo: 'cancelado' };
  const itens = [...pend.itens];
  const refazer = (i: number, p: ItemPedido, opc: { usarPorcao?: boolean; confirmado?: boolean } = {}) => { itens[i] = resolverItem(p, { ...opc, apelidos }); };
  /** Só o que a PESSOA confirmou ou corrigiu vira apelido (nunca a escolha de um modelo). */
  const aprendeu: { chave: string; id: number }[] = [];

  if (SIM.test(t)) {
    itens.forEach((it, i) => {
      if (!(it.ok && !it.certeza)) return;
      refazer(i, it.pedido, { confirmado: true, usarPorcao: it.porcaoPadrao }); // mantém a porção que a pessoa escolheu
      if (fonteDe(it.taco) !== 'OFF') aprendeu.push({ chave: chaveBusca(it.pedido.alimento), id: it.taco.id }); // produto de mercado tem o próprio retrato no perfil
    });
    return { tipo: 'atualizado', itens, aprendeu };
  }
  if (/\bporc(ao|oes)\b/.test(t) && !/\d/.test(t)) {
    itens.forEach((it, i) => { if (!it.ok && it.motivo === 'sem_quantidade') refazer(i, it.pedido, { usarPorcao: true }); });
    return { tipo: 'atualizado', itens };
  }
  // respostas com quantidade: "4 colheres" (vai para o 1º item sem quantidade) ou "arroz 4 colheres"
  let mudou = false;
  for (const pedaco of texto.split(/,|;|\s+e\s+/)) {
    const novo = lerItem(pedaco);
    if (!novo) continue;
    const semQtd = novo.quantidade == null && !novo.unidade;
    const alvo = itens.findIndex(it => !it.ok || !it.certeza ? sa(it.pedido.alimento).split(' ')[0] === sa(novo.alimento).split(' ')[0] : false);
    if (alvo >= 0) {
      const antigo = itens[alvo]!.pedido;
      // "o arroz era integral": troca o nome e mantém a quantidade
      const perguntado = itens[alvo]!;
      refazer(alvo, semQtd ? { ...antigo, alimento: novo.alimento } : { ...antigo, ...novo });
      const agora = itens[alvo]!;
      // "diga o nome certo": o que ela corrigiu vira o apelido do que ela tinha dito ("leite" → "desnatado")
      if (agora.ok && agora.certeza && chaveBusca(antigo.alimento) !== chaveBusca(novo.alimento) && !(perguntado.ok && perguntado.taco.id === agora.taco.id && perguntado.certeza)) aprendeu.push({ chave: chaveBusca(antigo.alimento), id: agora.taco.id });
      mudou = true;
      continue;
    }
    const falta = itens.findIndex(it => !it.ok && (it.motivo === 'sem_quantidade' || it.motivo === 'sem_medida'));
    if (falta >= 0 && unidadeOuNumero(pedaco)) {
      const antigo = itens[falta]!.pedido;
      const q = lerItem(`${pedaco.trim()} ${antigo.alimento}`);
      if (q) { refazer(falta, { ...antigo, quantidade: q.quantidade, unidade: q.unidade }); mudou = true; }
    }
  }
  return mudou ? { tipo: 'atualizado', itens, ...(aprendeu.length ? { aprendeu } : {}) } : { tipo: 'nada' };
}

const unidadeOuNumero = (s: string) => new RegExp(`^\\s*${QTD}\\b`, 'i').test(sa(s)) || unidadeConhecida(sa(s).trim());
