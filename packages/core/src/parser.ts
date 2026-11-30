import { lerData, somarDias } from './datas.ts';
import { lerNumero } from './numeros.ts';
import type { DataISO } from './tipos.ts';
import { lerRefeicao } from './refeicao.ts';
import type { ItemPedido } from './alimentos/index.ts';

export type Intencao =
  | { tipo: 'peso'; kg: number; data: DataISO }
  | { tipo: 'kcal'; kcal: number; data: DataISO; descricao?: string; modo: 'somar' | 'definir' }
  | { tipo: 'refeicao'; itens: ItemPedido[]; data: DataISO }
  /** só vem do cérebro: números da lista de lançamentos de hoje */
  | { tipo: 'remover'; numeros: number[]; data: DataISO }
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

/**
 * Entende frases simples, sem LLM. Pode devolver mais de uma intenção
 * ("peso 82,4 e comi 600 kcal").
 */
export function interpretar(texto: string, hoje: DataISO): Intencao[] {
  const t = sa(texto).trim();
  if (!t) return [{ tipo: 'desconhecido' }];

  // Assuntos sensíveis primeiro: cuidado vence qualquer outro.
  if (/passar fome|passando fome|parar de comer|nao comer nada|vomitar|vomitei|culpa (de|por|ao) comer|me sinto culpad|odeio (o )?meu corpo|nojo de mim|me odeio/.test(t)) return [{ tipo: 'cuidado' }];
  if (/remedio|medicamento|ozempic|mounjaro|sibutramina|anabolizante|diagnostic|doenca|sintoma|diabete|pressao alta|tireoide|receita medica|posso tomar/.test(t)) return [{ tipo: 'medico' }];

  const data = dataDaFrase(t, hoje);
  const out: Intencao[] = [];

  const p = t.match(new RegExp(String.raw`\b(?:peso|pesei|pesando|balanca(?: deu| marcou)?)\b[^\d]{0,12}` + NUM))
    ?? t.match(new RegExp(NUM + String.raw`\s*(?:kg|quilos?|kilos?)\b`));
  if (p) {
    const kg = lerNumero(p[1]);
    if (kg != null && kg >= 20 && kg <= 400) out.push({ tipo: 'peso', kg, data });
  }

  const definir = t.match(new RegExp(String.raw`\b(?:hoje deu|deu|total(?: de| do dia)?|fechei(?: o dia)?(?: com| em)?)\b[^\d]{0,6}` + NUM + String.raw`\s*(?:kcal|cal|calorias)?`));
  const somar = t.match(new RegExp(NUM + String.raw`\s*(?:kcal|cal|calorias)\b(.*)`));
  if (definir && (/(kcal|cal|calorias)/.test(t) || !p)) {
    const kcal = lerNumero(definir[1]);
    if (kcal != null && kcal > 0 && kcal <= 20000) out.push({ tipo: 'kcal', kcal, data, modo: 'definir' });
  } else if (somar) {
    const kcal = lerNumero(somar[1]);
    let descricao = (somar[2] ?? '').replace(/^\s*(de|do|da|com|no|na)\s+/, '').replace(/\b(ontem|anteontem|hoje)\b/g, '').replace(/\s+/g, ' ').trim();
    // mantém o texto original (com acento) da descrição
    if (descricao) {
      const i = sa(texto).lastIndexOf(descricao);
      if (i >= 0) descricao = texto.slice(i, i + descricao.length);
    }
    if (kcal != null && kcal > 0 && kcal <= 20000) out.push({ tipo: 'kcal', kcal, data, modo: 'somar', ...(descricao ? { descricao } : {}) });
  }
  // "comi 4 colheres de arroz e um bife": itens que a base de alimentos calcula
  if (!out.some(o => o.tipo === 'kcal')) {
    const itens = lerRefeicao(texto.replace(new RegExp(String.raw`\b(?:peso|pesei)\b[^\d]{0,12}` + NUM, 'i'), ''));
    if (itens.length) out.push({ tipo: 'refeicao', itens, data });
  }
  if (out.length) return out;

  if (/\b(resumo|como (eu )?(estou|to|tô|vou|ando)|status|relatorio|como esta(o)? (as coisas|indo))\b/.test(t)) return [{ tipo: 'resumo' }];
  if (/\b(salva|salvar|backup|guarda|guardar)\b/.test(t)) return [{ tipo: 'backup' }];
  if (/\b(ajuda|help|o que (voce|vc) (faz|entende)|comandos)\b/.test(t)) return [{ tipo: 'ajuda' }];
  if (/\b(obrigad|valeu|vlw|brigad)/.test(t)) return [{ tipo: 'agradecimento' }];
  if (/^(oi|ola|eai|e ai|opa|bom dia|boa tarde|boa noite|hey|salve)\b/.test(t)) return [{ tipo: 'saudacao' }];
  return [{ tipo: 'desconhecido' }];
}
