import { lerData, somarDias } from './datas.ts';
import { lerNumero } from './numeros.ts';
import type { DataISO, Refeicao } from './tipos.ts';
import { refeicaoDaFrase } from './macros.ts';
import { codigosNoTexto, gtinValido } from './openfoodfacts.ts';
import { lerItensDoCorpo, lerRefeicao } from './refeicao.ts';
import type { ItemPedido } from './alimentos/index.ts';

export type Intencao =
  | { tipo: 'peso'; kg: number; data: DataISO }
  | { tipo: 'kcal'; kcal: number; data: DataISO; descricao?: string; modo: 'somar' | 'definir' }
  | { tipo: 'refeicao'; itens: ItemPedido[]; data: DataISO; refeicao?: Refeicao }
  /** "treinei perna": só marca o dia; o grupo é opcional */
  | { tipo: 'treino'; data: DataISO; grupo?: string }
  /** só vem do cérebro: números da lista de lançamentos de hoje */
  | { tipo: 'remover'; numeros: number[]; data: DataISO }
  /** "salva meu bauru: 1 pão francês, 2 fatias de presunto...": a pessoa define um prato */
  | { tipo: 'salvar_prato'; nome: string; itens: ItemPedido[] }
  | { tipo: 'apagar_prato'; nome: string }
  | { tipo: 'listar_pratos' }
  /** parece um código de barras mas o dígito verificador não confere (erro de digitação) */
  | { tipo: 'codigo_invalido'; codigo: string }
  | { tipo: 'resumo' }
  | { tipo: 'backup' }
  | { tipo: 'ajuda' }
  | { tipo: 'saudacao' }
  | { tipo: 'agradecimento' }
  | { tipo: 'medico' }
  | { tipo: 'cuidado' }
  | { tipo: 'desconhecido' };

const sa = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** "ontem", "anteontem", "dia 28/11", "em 28/11/2026" → data. Padrão: hoje. */
function dataDaFrase(t: string, hoje: DataISO): DataISO {
  if (/\banteontem\b/.test(t)) return somarDias(hoje, -2);
  if (/\bontem\b/.test(t)) return somarDias(hoje, -1);
  const m = t.match(/\b(?:dia|em|no dia)\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (m) {
    const ano = m[3] ?? hoje.slice(0, 4);
    const d = lerData(`${m[1]}/${m[2]}/${ano}`);
    if (d) return d > hoje && !m[3] ? somarDias(d, -365) : d;
  }
  return hoje;
}

const NUM = String.raw`(\d{1,5}(?:[.,]\d{1,3})?)`;

const TREINO = /\b(?:treinei|treinamos|malhei|fui (?:na|a|pra|para a?) academia|fui malhar|fiz (?:o |um )?treino|treino (?:feito|de hoje|do dia|[abc]\b)|academia (?:hoje|feita|ok)|ja treinei|fiz (?:uma )?(?:corrida|caminhada|musculacao))\b/;
const TREINO_SO_PERGUNTA = /\b(?:vou treinar|vou na academia|posso treinar|devo treinar|quando treinar)\b/;
const GRUPOS = /\b(perna|pernas|inferiores|peito|costas|ombros?|bracos?|biceps|triceps|abdomen|abdominal|gluteos?|panturrilha|cardio|corrida|correr|caminhada|funcional|crossfit|natacao|bike|bicicleta|spinning|futebol|luta|jiu|muay thai|boxe|yoga|pilates|full body|corpo todo|superiores)\b/g;

/** "treinei perna", "fui na academia", "treino B feito": marca o dia; o grupo é opcional. Nunca pergunta nada. */
function lerTreino(texto: string, t: string, data: DataISO): Intencao | null {
  if (!TREINO.test(t) || TREINO_SO_PERGUNTA.test(t)) return null;
  if (/\b(?:nao|nem)\s+(?:treinei|fui|malhei|fiz)\b/.test(t)) return null; // "hoje não treinei"
  const grupos = [...new Set([...t.matchAll(GRUPOS)].map(m => m[1]!))];
  const letra = t.match(/\btreino ([abc])\b/)?.[1];
  const grupo = grupos.length ? grupos.join(' e ') : letra ? `treino ${letra.toUpperCase()}` : undefined;
  return { tipo: 'treino', data, ...(grupo ? { grupo } : {}) };
}

const RE_SALVAR_PRATO = /^\s*(?:salva|salvar|guarda|guardar|cadastra|cadastrar|cria|criar)\s+(?:(?:o|a|meu|minha|um|uma)\s+)?(?:(?:prato|receita)\s+)?(.{2,40}?)\s*(?::|=|\bcomo\b|\bque (?:tem|leva)\b|\bfeito de\b)\s*(.+)$/;
const RE_APAGAR_PRATO = /^\s*(?:apaga|apagar|remove|remover|esquece|esquecer|exclui|excluir|deleta|deletar)\s+(?:(?:o|a|meu|minha)\s+)?(?:prato|receita)\s+(.{2,40}?)\s*$/;
const RE_LISTAR_PRATOS = /^\s*(?:meus\s+pratos|(?:quais|qual)\s+(?:sao\s+)?(?:os\s+)?(?:meus\s+)?pratos(?:\s+(?:que\s+)?(?:eu\s+)?(?:tenho|salvei|cadastrei))?|list(?:a|ar)\s+(?:de\s+|dos\s+)?(?:meus\s+)?pratos|mostra(?:r)?\s+(?:os\s+)?(?:meus\s+)?pratos)\s*\??\s*$/;

function lerComandoDePrato(texto: string, t: string): Intencao | null {
  if (RE_LISTAR_PRATOS.test(t)) return { tipo: 'listar_pratos' };
  const ap = t.match(RE_APAGAR_PRATO);
  if (ap) { const i = t.indexOf(ap[1]!); return { tipo: 'apagar_prato', nome: texto.slice(i, i + ap[1]!.length).trim() }; }
  const sv = t.match(RE_SALVAR_PRATO);
  if (sv && !/\b(backup|dados)\b/.test(sv[1]!)) {
    const i = t.indexOf(sv[1]!), j = t.length - sv[2]!.length;
    const itens = lerItensDoCorpo(texto.slice(j)).map(x => { const c = codigosNoTexto(x.alimento)[0]; return c ? { ...x, alimento: 'produto', codigo: c } : x; });
    return { tipo: 'salvar_prato', nome: texto.slice(i, i + sv[1]!.length).trim(), itens };
  }
  return null;
}

const UNID_PRODUTO = /(?:(\d+(?:[.,]\d+)?|um|uma|dois|duas|meia|meio)\s*)?(porcoes|porcao|pacotes?|embalagens?|latas?|garrafas?|caixas?|potes?|saches?|barras?|unidades?|kg|gramas?|gr|g|ml|litros?|l)\b/;
const NUM_PALAVRA: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, meia: 0.5, meio: 0.5 };

/** Quantidade de um produto de mercado: "30 g", "2 porções", "1 lata", "meia embalagem". Sem nada, a Natty pergunta. */
function lerQuantidadeProduto(t: string): { quantidade?: number; unidade?: string } {
  const sem = t.replace(/\d{8,14}/g, ' ');
  const m = sem.match(UNID_PRODUTO);
  if (!m) return {};
  const bruto = m[1];
  const q = bruto == null ? 1 : NUM_PALAVRA[bruto] ?? lerNumero(bruto);
  if (q == null || q <= 0) return {};
  const u = m[2]!;
  const unidade = /^porc/.test(u) ? 'porção' : /^(pacote|embalagem|lata|garrafa|caixa|pote|sache|barra|unidade)/.test(u) ? 'embalagem' : /^(kg)$/.test(u) ? 'kg' : /^(g|gr|grama)/.test(u) ? 'g' : /^(ml)$/.test(u) ? 'ml' : /^(l|litro)/.test(u) ? 'l' : undefined;
  return unidade ? { quantidade: q, unidade } : {};
}

/** Onde termina uma ideia dentro da frase: vírgula, ponto e vírgula, ponto, "e", "depois", "mais". */
const SEPARADOR = /[,;.]|\s+e\s+|\s+depois\b|\s+mais\s+/;
/** Fim da descrição que vem DEPOIS do número: só corta em "e" quando o que vem é outro item com quantidade. */
const SEPARADOR_DEPOIS = /[,;.]|\s+depois\b|\s+e\s+(?=\d|um\s|uma\s|pesei\b|peso\b)/;
const E_COM_QUANTIDADE = /^\s+e\s+(?=\d|um\s|uma\s|pesei\b|peso\b)/;
const PREPOSICAO = /^(?:de|do|da|com|no|na|em)\s+\S/;
const LIXO_COMECO = /^(?:(?:hoje|ontem|anteontem|comi|tomei|bebi|almocei|jantei|lanchei|foi|deu|um|uma|uns|umas|o|a|no|na|de)(?:\s+|$))+/;
const LIXO_FIM = /(?:\s+(?:de|do|da|com|em|no|na|foi|deu))+$/;
const LIXO_DESCRICAO = /\b(ontem|anteontem|hoje)\b/g;

/**
 * Lê todas as calorias informadas na frase, cada uma com a sua descrição, e devolve também o que sobrou
 * (sem os pedaços "N kcal de algo") para o leitor de refeições. Só texto; nada é inventado.
 */
function lerKcais(texto: string): { achados: { kcal: number; descricao?: string }[]; resto: string } {
  const t = sa(texto);
  const ocorrencias = [...t.matchAll(new RegExp(NUM + String.raw`\s*(?:kcal|cal|calorias)\b`, 'g'))];
  const achados: { kcal: number; descricao?: string }[] = [];
  const cortes: [number, number][] = [];
  let pos = 0;
  ocorrencias.forEach((m, i) => {
    const ini = m.index ?? 0, fim = ini + m[0].length;
    const kcal = lerNumero(m[1]!);
    const proximo = ocorrencias[i + 1]?.index ?? t.length;
    if (kcal == null || kcal <= 0 || kcal > 20000) { pos = fim; return; }
    let descricao = '';
    let corteIni = ini, corteFim = fim;
    const depois = t.slice(fim, proximo);
    const dDepois = depois.split(SEPARADOR_DEPOIS)[0]!.trim().replace(/\s+(?:e|mais)$/, '').trim();
    const fimDepois = fim + depois.indexOf(dDepois) + dDepois.length;
    // 1) depois do número, com preposição: "650 kcal de lanche"
    // 2) antes do número: "um lanche de 650 kcal", "almoço 700 kcal"
    // 3) depois do número, sem preposição: "650 kcal arroz e frango"
    const antes = t.slice(pos, ini);
    const trecho = antes.split(SEPARADOR).pop() ?? '';
    const limpo = trecho.trim().replace(LIXO_COMECO, '').replace(LIXO_FIM, '').trim();
    const usarDepois = () => { corteFim = fimDepois; const e = t.slice(corteFim).match(E_COM_QUANTIDADE); if (e) corteFim += e[0].length; };
    if (PREPOSICAO.test(dDepois)) {
      descricao = dDepois.replace(/^(?:de|do|da|com|no|na|em)\s+/, '');
      usarDepois();
    } else if (limpo && !/\d/.test(limpo)) {
      descricao = limpo; corteIni = pos + antes.length - trecho.length;
    } else if (dDepois && /^[a-z]/.test(dDepois)) {
      descricao = dDepois;
      usarDepois();
    }
    descricao = descricao.replace(LIXO_DESCRICAO, '').replace(/\s+/g, ' ').trim();
    if (descricao) { // mantém o texto original (com acento)
      const i0 = t.indexOf(descricao, Math.max(0, corteIni - 1));
      if (i0 >= 0) descricao = texto.slice(i0, i0 + descricao.length);
    }
    achados.push({ kcal, ...(descricao ? { descricao } : {}) });
    cortes.push([corteIni, corteFim]);
    pos = corteFim;
  });
  let resto = '', cursor = 0;
  for (const [a, b] of cortes) { resto += texto.slice(cursor, a) + ' '; cursor = b; }
  resto += texto.slice(cursor);
  return { achados, resto };
}

/**
 * Entende frases simples, sem LLM. Pode devolver mais de uma intenção
 * ("peso 82,4 e comi 600 kcal").
 */
export function interpretar(texto: string, hoje: DataISO): Intencao[] {
  const t = sa(texto).trim();
  if (!t) return [{ tipo: 'desconhecido' }];

  // Assuntos sensíveis primeiro: cuidado vence qualquer outro.
  if (/passar fome|passando fome|parar de comer|nao comer nada|vomitar|vomitei|culpa (de|por|ao) comer|me sinto culpad|odeio (o )?meu corpo|nojo de mim|me odeio/.test(t)) return [{ tipo: 'cuidado' }];
  if (/remedio|medicamento|ozempic|mounjaro|sibutramina|anabolizante|diagnostic|doenca|sintoma|diabete|pressao alta|tireoide|receita medica/.test(t)) return [{ tipo: 'medico' }];

  const data = dataDaFrase(t, hoje);
  const out: Intencao[] = [];

  // "Meus pratos": definir, apagar e listar. Só com o verbo explícito (nunca por "X é ..." solto).
  const prato = lerComandoDePrato(texto, t);
  if (prato) return [prato];

  // Código de barras de um produto de mercado ("comi 30 g do 7891000100103"): valores vêm do Open Food Facts, nunca do texto.
  const codigos = codigosNoTexto(texto);
  if (codigos.length) {
    const item = lerQuantidadeProduto(t);
    const qual = refeicaoDaFrase(t);
    return [{ tipo: 'refeicao', data, ...(qual ? { refeicao: qual } : {}), itens: codigos.map(codigo => ({ alimento: 'produto', codigo, ...(codigos.length === 1 ? item : {}) })) }];
  }
  // Parece código de barras mas não confere: avisa, em vez de deixar o número virar outra coisa (peso, calorias...).
  const falsoCodigo = (texto.match(/(?<![\d.,])\d{8,14}(?!\d)/g) ?? []).find(c => !gtinValido(c) && (c.length !== 8 && c.length !== 14 ? [12, 13].includes(c.length) : /(codigo|barras|ean|gtin)/.test(t)));
  if (falsoCodigo) return [{ tipo: 'codigo_invalido', codigo: falsoCodigo }];

  const treino = lerTreino(texto, t, data);
  if (treino) out.push(treino);

  const p = t.match(new RegExp(String.raw`\b(?:peso|pesei|pesando|balanca(?: deu| marcou)?)\b[^\d]{0,12}` + NUM))
    ?? t.match(new RegExp(NUM + String.raw`\s*(?:kg|quilos?|kilos?)\b`));
  if (p) {
    const kg = lerNumero(p[1]);
    if (kg != null && kg >= 20 && kg <= 400) out.push({ tipo: 'peso', kg, data });
  }

  const definir = t.match(new RegExp(String.raw`\b(?:hoje deu|deu|total(?: de| do dia)?|fechei(?: o dia)?(?: com| em)?)\b[^\d]{0,6}` + NUM + String.raw`\s*(?:kcal|cal|calorias)?`));
  // Texto que sobra para o leitor de refeições (o que não foi "N kcal de algo").
  let resto = texto;
  if (definir && (/(kcal|cal|calorias)/.test(t) || !p)) {
    const kcal = lerNumero(definir[1]);
    if (kcal != null && kcal > 0 && kcal <= 20000) out.push({ tipo: 'kcal', kcal, data, modo: 'definir' });
  } else {
    // TODAS as ocorrências de "N kcal", cada uma com a sua descrição ("650 kcal de lanche", "lanche de 650 kcal").
    const kcais = lerKcais(texto);
    for (const k of kcais.achados) out.push({ tipo: 'kcal', kcal: k.kcal, data, modo: 'somar', ...(k.descricao ? { descricao: k.descricao } : {}) });
    resto = kcais.resto;
  }
  // "comi 4 colheres de arroz e um bife": itens que a base de alimentos calcula. Vale também junto de calorias
  // informadas ("comi 2 ovos e 300 kcal de biscoito"): os ovos não podem sumir.
  if (!out.some(o => o.tipo === 'kcal' && o.modo === 'definir')) {
    let itens = lerRefeicao(resto.replace(new RegExp(String.raw`\b(?:peso|pesei)\b[^\d]{0,12}` + NUM, 'i'), ''));
    // Com calorias informadas, só entram itens com quantidade ("2 ovos"); "pão com ovo, 350 kcal" já está nas calorias.
    if (out.some(o => o.tipo === 'kcal')) itens = itens.filter(i => i.quantidade != null);
    const qual = refeicaoDaFrase(t);
    if (itens.length) out.push({ tipo: 'refeicao', itens, data, ...(qual ? { refeicao: qual } : {}) });
  }
  if (out.length) return out;

  if (/\b(resumo|como (eu )?(estou|to|tô|vou|ando)|status|relatorio|como esta(o)? (as coisas|indo))\b/.test(t)) return [{ tipo: 'resumo' }];
  // backup só com frase de backup: "guarda meu bauru" é um prato, não um backup
  if (/\bbackup\b/.test(t) || /^\s*(salva|salvar|guarda|guardar)(\s+(o|os|meu|meus|um|tudo))*(\s+dados)?\s*[.!]?\s*$/.test(t)) return [{ tipo: 'backup' }];
  if (/\b(ajuda|help|o que (voce|vc) (faz|entende)|comandos)\b/.test(t)) return [{ tipo: 'ajuda' }];
  if (/\b(obrigad|valeu|vlw|brigad)/.test(t)) return [{ tipo: 'agradecimento' }];
  if (/^(oi|ola|eai|e ai|opa|bom dia|boa tarde|boa noite|hey|salve)\b/.test(t)) return [{ tipo: 'saudacao' }];
  return [{ tipo: 'desconhecido' }];
}
