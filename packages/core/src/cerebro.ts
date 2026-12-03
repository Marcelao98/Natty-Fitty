/**
 * Cérebro da Natty: o modelo de linguagem (via agentes como Claude Code, Codex, OpenCode).
 *
 * Agnóstico de modelo: um Cerebro só recebe um texto (prompt) e devolve um texto. Quem conduz a conversa com ele
 * (ferramentas, prompt, validação) está em agente.ts. Aqui só: a interface, a lista de lançamentos e a fila que troca
 * de agente sozinha quando um falha (cota, login, offline).
 */
import type { Registro } from './tipos.ts';

export interface Cerebro {
  /** Identificador estável (ex.: "claude", "codex"). */
  readonly id: string;
  /** Nome para mostrar (ex.: "Claude Code"). */
  readonly nome: string;
  /** Responde ao prompt. Deve lançar erro se não conseguir (sem cota, offline, recusa...). */
  pensar(prompt: string, sinal?: AbortSignal): Promise<string>;
}

export interface MensagemChat { de: 'natty' | 'voce'; texto: string }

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

export interface ResultadoFila<T> { valor: T; cerebro: Cerebro; pulados: { cerebro: Cerebro; erro: string }[] }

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

  /**
   * Pergunta ao primeiro cérebro disponível e entrega a resposta bruta a `ler`. Se o cérebro falhar OU a resposta não servir
   * (`ler` lança), ele fica de castigo e a vez passa para o próximo.
   */
  async pensarCom<T>(prompt: string, ler: (bruto: string) => T, sinal?: AbortSignal): Promise<ResultadoFila<T>> {
    const pulados: ResultadoFila<T>['pulados'] = [];
    const candidatos = this.disponiveis().length ? this.disponiveis() : this.cerebros;
    for (const c of candidatos) {
      try {
        const valor = ler(await c.pensar(prompt, sinal));
        this.castigo.delete(c.id); this.erros.delete(c.id); this.respondeu.add(c.id);
        return { valor, cerebro: c, pulados };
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
