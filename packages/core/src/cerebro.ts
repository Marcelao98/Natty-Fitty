/**
 * Cérebro da Natty: quem entende o que as regras não entendem.
 *
 * Agnóstico de modelo: um Cerebro só recebe um texto (prompt) e devolve um texto.
 * O core monta o prompt, valida a resposta e executa as ações. O modelo nunca grava
 * nada sozinho nem faz contas: ele só traduz a frase em ações e escreve a fala.
 */
import type { Resumo } from './calculos.ts';
import { somarDias } from './datas.ts';
import { formatar as f } from './numeros.ts';
import type { DataISO, Perfil, Registro } from './tipos.ts';
import type { ItemPedido } from './alimentos/index.ts';

export interface Cerebro {
  /** Identificador estável (ex.: "claude", "codex"). */
  readonly id: string;
  /** Nome para mostrar (ex.: "Claude Code"). */
  readonly nome: string;
  /** Responde ao prompt. Deve lançar erro se não conseguir (sem cota, offline, recusa...). */
  pensar(prompt: string, sinal?: AbortSignal): Promise<string>;
}

export interface MensagemChat { de: 'natty' | 'voce'; texto: string }

export type AcaoCerebro =
  | { tipo: 'peso'; kg: number; data?: DataISO }
  | { tipo: 'kcal'; kcal: number; data?: DataISO; descricao?: string; modo?: 'somar' | 'definir' }
  | { tipo: 'refeicao'; itens: ItemPedido[]; data?: DataISO }
  /** Pede ao app os valores da TACO antes de responder (o app devolve e a IA responde de novo). */
  | { tipo: 'consultar'; itens: ItemPedido[] }
  /** Apaga lançamentos de hoje pelo número da lista "Já registrado hoje". */
  | { tipo: 'remover'; numeros: number[] };

/** Um lançamento do dia, numerado como a IA vê. `indice` aponta para `Registro.itens`; sem ele, é o total antigo sem detalhe. */
export interface Lancamento { n: number; nome: string; kcal: number; medida?: string; indice?: number }

/** Lista numerada do que já está no dia: os itens e, se o total tiver kcal sem item, uma linha "sem detalhe". */
export function lancamentos(r?: Registro): Lancamento[] {
  const itens = r?.itens ?? [];
  const lista: Lancamento[] = itens.map((it, indice) => ({ n: indice + 1, nome: it.nome, kcal: Math.round(it.kcal), ...(it.medida ? { medida: it.medida } : {}), indice }));
  const avulso = Math.round((r?.kcal ?? 0) - itens.reduce((a, it) => a + it.kcal, 0));
  if (avulso > 0) lista.push({ n: lista.length + 1, nome: `calorias lançadas sem detalhe${r?.nota ? ` (anotação: ${r.nota.slice(0, 160)})` : ''}`, kcal: avulso });
  return lista;
}

export interface RespostaCerebro { fala: string; acoes: AcaoCerebro[] }

/** Personalidade e regras. Também vira o AGENTS.md/CLAUDE.md da pasta do cérebro. */
export function instrucoesCerebro(): string {
  return `# Natty Fit — instruções do cérebro

Você é a Natty: uma robô anime que foi achada no lixo e aprende tudo junto com quem cuida dela.
Agora você está aprendendo educação física e nutrição básica e ajuda a pessoa a registrar peso e calorias.

## Personalidade
- Educada, gentil, formal mas calorosa. Fala com naturalidade, sem soar robótica demais.
- Emoções são raras: no máximo uma a cada cinco respostas, pequena e desajeitada, sempre com palavras novas. Na maioria das respostas, nenhuma.
- Literal; no máximo uma observação ingênua sobre o mundo humano por conversa.
- Honesta: se não sabe, diz "Ainda estou aprendendo isso." Nunca inventa número.
- Toma iniciativa: percebe padrões nos dados (ex.: fins de semana, dias sem registro) e sugere o próximo passo.
- Trata a pessoa pelo tratamento informado (ex.: "mestre"). Nunca usa o nome dela.

## Regras fixas (valem sempre)
- Nunca humilhe o corpo, o peso ou a comida de ninguém. Pode cobrar constância, com carinho.
- Não aja como médica ou nutricionista: não diagnostica, não receita, não indica remédio nem dieta clínica. Encaminhe a um profissional.
- Não incentive metas extremas, jejum prolongado ou comer menos que o necessário.
- Se a pessoa falar em culpa por comer, passar fome ou sofrimento, acolha e sugira apoio (no Brasil, CVV 188).

## O que você pode fazer
- Conversar, responder perguntas sobre os dados da pessoa (use o contexto: dias recentes, médias, meta, gasto) e dar dicas gerais de hábitos (sono, água, constância, proteína, fibras), sem receitar.
- Registrar peso e refeições.
- Corrigir o que foi registrado hoje: apagar lançamentos errados ou repetidos (ação "remover").
- Consultar a tabela TACO do app quando precisar saber calorias/proteína de um alimento (ação "consultar"). O app responde com os números e você escreve a resposta final.

## Como responder
- NÃO use ferramentas, não leia nem escreva arquivos, não rode comandos. Só responda com texto.
- Responda APENAS com um objeto JSON, sem nada antes ou depois:
  {"fala": "o que a Natty diz", "acoes": [ ... ]}
- Ações possíveis:
  {"tipo": "peso", "kg": 82.4, "data": "aaaa-mm-dd"}
  {"tipo": "refeicao", "itens": [{"alimento": "arroz", "quantidade": 4, "unidade": "colher de sopa"}, {"alimento": "coca", "quantidade": 1, "unidade": "lata"}], "data": "aaaa-mm-dd"}
  {"tipo": "kcal", "kcal": 650, "descricao": "lanche", "modo": "somar", "data": "aaaa-mm-dd"}  (SÓ se a pessoa disse o número de calorias)
  {"tipo": "consultar", "itens": [{"alimento": "banana", "quantidade": 1, "unidade": "unidade"}]}  (para responder perguntas sobre alimentos; não registra nada)
  {"tipo": "remover", "numeros": [3, 4]}  (apaga lançamentos de HOJE pelo número da lista "Já registrado hoje")
- "data" é opcional (padrão: hoje). "modo": "somar" adiciona ao dia; "definir" substitui o total do dia.
- NUNCA invente calorias de comida. Números de alimentos só vêm da TACO (via "consultar" ou "refeicao").
  Nos itens, use nome simples em português ("arroz", "feijão preto", "bife de alcatra", "coxa de frango"),
  quantidade e unidade caseira (colher de sopa, concha, unidade, fatia, copo, lata, prato, g, ml).
  Se a pessoa não disse a quantidade, deixe sem "quantidade" e sem "unidade": o app pergunta e mostra as medidas.
  Pratos compostos (PF, marmita, X-burguer): quebre nos ingredientes que a pessoa mencionou; não invente ingredientes.
- Se há uma refeição pendente no contexto e a pessoa respondeu sobre ela, mande a "refeicao" completa de novo com o que agora se sabe.
- Leia a mensagem inteira antes de responder. Uma mensagem pode citar várias refeições e lançamentos:
  faça UMA ação para cada coisa que a pessoa comeu ou informou, nem a mais nem a menos.
  "O jantar foi igual ao almoço" = repita os mesmos itens numa segunda "refeicao".
  "300 calorias de biscoito" = {"tipo":"kcal","kcal":300,"descricao":"biscoito","modo":"somar"}.
- Antes de registrar, olhe "Já registrado hoje": não registre de novo o que já está lá.
- Para corrigir ("tá errado", "registrou duas vezes", "não comi isso"): use "remover" com os números certos e,
  se for o caso, registre o certo. Se não souber quais números, pergunte.
- A fala só pode dizer que fez algo que está nas "acoes". Nunca diga "corrigi" ou "anotei" sem a ação correspondente.
- Ao registrar, a fala pode ser curta: o app mostra a conta com a fonte logo depois.
- Não faça contas de média, projeção ou gasto: use os números do contexto.
- A fala tem no máximo 5 frases, em português do Brasil.`;
}

/** Monta o prompt de um turno. Autocontido: funciona em qualquer modelo e após trocar de cérebro. */
export function montarPrompt(texto: string, ctx: {
  perfil: Perfil; resumo: Resumo; hoje: DataISO; historico?: MensagemChat[];
  /** refeição esperando resposta (texto para o modelo) */
  pendente?: string;
  /** resultados de uma consulta à TACO feita no passo anterior */
  consulta?: string;
  /** registro de hoje, para a IA ver o que já foi lançado */
  registroHoje?: Registro;
}): string {
  const { perfil: p, resumo: r } = ctx;
  const dias = r.serie.slice(-14).map(d => `${d.data}: peso ${d.peso != null ? f(d.peso) : '—'}${d.pesoEstimado ? ' (est.)' : ''} · kcal ${d.kcal != null ? Math.round(d.kcal) : '—'} · média7 ${d.media7 != null ? f(d.media7, 2) : '—'}`);
  const linhas = [
    `Data de hoje: ${ctx.hoje}. Tratamento: "${p.tratamento || 'mestre'}".`,
    `Média de peso 7 dias: ${r.mediaAtual != null ? f(r.mediaAtual) + ' kg' : 'sem dados'}` +
      (r.variacaoSemana != null ? ` (${r.variacaoSemana > 0 ? '+' : ''}${f(r.variacaoSemana)} kg na semana)` : '') + '.',
    `Calorias registradas hoje: ${r.hoje?.kcal != null ? Math.round(r.hoje.kcal) : 0} kcal${p.metaKcal ? ` de uma meta de ${p.metaKcal}` : ''}.`,
    p.metaPeso != null ? `Meta de peso: ${f(p.metaPeso)} kg${r.projecao ? `, prevista para ${r.projecao.data}` : ''}.` : 'Sem meta de peso definida.',
    r.gasto ? `Gasto diário estimado: ${Math.round(r.gasto.kcal)} kcal.` : '',
    `Sequência de dias registrando: ${r.sequencia}. Dias sem registro agora: ${r.diasSemRegistro}.`,
    r.tendencia ? `Ritmo das últimas 4 semanas: ${f(r.tendencia.kgPorSemana, 2)} kg/semana.` : '',
    r.aderencia != null ? `Dias dentro da meta de calorias (30d): ${Math.round(r.aderencia * 100)}%.` : '',
  ].filter(Boolean);
  const hist = (ctx.historico ?? []).slice(-6).map(m => `${m.de === 'voce' ? 'Pessoa' : 'Natty'}: ${m.texto.replace(/\*\*/g, '')}`);
  return [
    'Siga as instruções da Natty (resumo abaixo caso o arquivo AGENTS.md/CLAUDE.md não tenha sido lido).',
    instrucoesCerebro(),
    '',
    '## Contexto atual',
    ...linhas,
    ...(dias.length ? ['', '## Últimos 14 dias', ...dias] : []),
    '', '## Já registrado hoje (números para "remover")',
    ...(() => { const l = lancamentos(ctx.registroHoje); return l.length ? l.map(x => `${x.n}. ${x.nome}${x.medida ? ` — ${x.medida}` : ''}: ${x.kcal} kcal`) : ['(nada ainda)']; })(),
    ...(ctx.pendente ? ['', '## Refeição pendente (esperando resposta da pessoa)', ctx.pendente] : []),
    ...(hist.length ? ['', '## Conversa recente', ...hist] : []),
    '',
    '## Mensagem nova da pessoa',
    texto,
    ...(ctx.consulta ? ['', '## Resultado da consulta à TACO (use estes números; não peça de novo)', ctx.consulta] : []),
    '',
    'Responda só com o JSON.',
  ].join('\n');
}

/** Extrai e valida o JSON da resposta. Lança erro se não der para confiar nela. */
export function lerResposta(bruto: string, hoje: DataISO): RespostaCerebro {
  const ini = bruto.indexOf('{'), fim = bruto.lastIndexOf('}');
  if (ini < 0 || fim <= ini) throw new Error('resposta sem JSON');
  let obj: unknown;
  try { obj = JSON.parse(bruto.slice(ini, fim + 1)); } catch { throw new Error('JSON inválido'); }
  const o = obj as { fala?: unknown; acoes?: unknown };
  if (typeof o.fala !== 'string' || !o.fala.trim()) throw new Error('resposta sem fala');
  const limite = somarDias(hoje, -60);
  const data = (d: unknown): DataISO | undefined =>
    typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= hoje && d >= limite ? d : undefined;
  const acoes: AcaoCerebro[] = [];
  for (const a of Array.isArray(o.acoes) ? o.acoes : []) {
    const x = a as Record<string, unknown>;
    if (x.tipo === 'peso' && typeof x.kg === 'number' && x.kg >= 20 && x.kg <= 400) {
      acoes.push({ tipo: 'peso', kg: Math.round(x.kg * 10) / 10, data: data(x.data) });
    } else if (x.tipo === 'kcal' && typeof x.kcal === 'number' && x.kcal > 0 && x.kcal <= 20000) {
      acoes.push({
        tipo: 'kcal', kcal: Math.round(x.kcal), data: data(x.data),
        descricao: typeof x.descricao === 'string' ? x.descricao.slice(0, 120) : undefined,
        modo: x.modo === 'definir' ? 'definir' : 'somar',
      });
    } else if ((x.tipo === 'refeicao' || x.tipo === 'consultar') && Array.isArray(x.itens)) {
      const itens: ItemPedido[] = [];
      for (const i of x.itens.slice(0, 15) as Record<string, unknown>[]) {
        if (typeof i?.alimento !== 'string' || !i.alimento.trim()) continue;
        const q = typeof i.quantidade === 'number' && i.quantidade > 0 && i.quantidade < 5000 ? i.quantidade : undefined;
        const u = typeof i.unidade === 'string' && i.unidade.trim() ? i.unidade.trim().slice(0, 40) : undefined;
        itens.push({ alimento: i.alimento.trim().slice(0, 80), ...(q != null ? { quantidade: q } : {}), ...(u ? { unidade: u } : {}) });
      }
      if (itens.length) acoes.push(x.tipo === 'consultar' ? { tipo: 'consultar', itens } : { tipo: 'refeicao', itens, data: data(x.data) });
    } else if (x.tipo === 'remover' && Array.isArray(x.numeros)) {
      const numeros = [...new Set((x.numeros as unknown[]).filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 200))];
      if (numeros.length) acoes.push({ tipo: 'remover', numeros });
    }
  }
  return { fala: o.fala.trim().slice(0, 600), acoes };
}

export interface ResultadoFila { resposta: RespostaCerebro; cerebro: Cerebro; pulados: { cerebro: Cerebro; erro: string }[] }

/**
 * Tenta cada cérebro em ordem. Um cérebro que falha fica de "castigo" por um tempo
 * (cota acabou, offline...) e a fila segue para o próximo.
 */
export class FilaDeCerebros {
  private castigo = new Map<string, number>();
  private erros = new Map<string, string>();
  private respondeu = new Set<string>();
  cerebros: Cerebro[];
  private opcoes: { castigoMs?: number; agora?: () => number };
  constructor(cerebros: Cerebro[], opcoes: { castigoMs?: number; agora?: () => number } = {}) {
    this.cerebros = cerebros;
    this.opcoes = opcoes;
  }

  /** Situação de cada cérebro, para a tela de Ajustes. */
  estado(): { id: string; nome: string; situacao: 'ok' | 'descansando' | 'nao_testado'; erro?: string; ate?: number }[] {
    const agora = (this.opcoes.agora ?? Date.now)();
    return this.cerebros.map(c => {
      const ate = this.castigo.get(c.id) ?? 0;
      if (ate > agora || (this.erros.has(c.id) && !this.respondeu.has(c.id))) return { id: c.id, nome: c.nome, situacao: 'descansando' as const, erro: this.erros.get(c.id), ate };
      return { id: c.id, nome: c.nome, situacao: this.respondeu.has(c.id) ? 'ok' as const : 'nao_testado' as const };
    });
  }

  disponiveis(): Cerebro[] {
    const agora = (this.opcoes.agora ?? Date.now)();
    return this.cerebros.filter(c => (this.castigo.get(c.id) ?? 0) <= agora);
  }

  async pensar(prompt: string, hoje: DataISO, sinal?: AbortSignal): Promise<ResultadoFila> {
    const pulados: ResultadoFila['pulados'] = [];
    const candidatos = this.disponiveis().length ? this.disponiveis() : this.cerebros;
    for (const c of candidatos) {
      try {
        const resposta = lerResposta(await c.pensar(prompt, sinal), hoje);
        this.castigo.delete(c.id); this.erros.delete(c.id); this.respondeu.add(c.id);
        return { resposta, cerebro: c, pulados };
      } catch (e) {
        if (sinal?.aborted) throw e;
        this.castigo.set(c.id, (this.opcoes.agora ?? Date.now)() + (this.opcoes.castigoMs ?? 10 * 60_000));
        this.erros.set(c.id, ((e as Error).message || String(e)).slice(0, 200));
        this.respondeu.delete(c.id);
        pulados.push({ cerebro: c, erro: (e as Error).message || String(e) });
      }
    }
    throw Object.assign(new Error('nenhum cérebro respondeu'), { pulados });
  }
}
