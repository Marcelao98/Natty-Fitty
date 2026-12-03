/**
 * Ferramentas de LEITURA que o cérebro (IA) pode pedir antes de responder.
 *
 * Funcionam por texto, com qualquer modelo, sem depender de MCP: o modelo responde `{"ferramentas":[...]}`,
 * o app executa e devolve o resultado no prompt seguinte. Elas só LEEM. Escrever continua só pelas ações
 * (peso, refeição, treino...), que o app valida e calcula. Assim o modelo ganha liberdade para consultar e
 * pensar sem nunca ganhar o poder de gravar número por conta própria.
 */
import { buscarTaco, fonteDe, medidasCaseiras } from './alimentos/index.ts';
import { lancamentos } from './cerebro.ts';
import { somarDias } from './datas.ts';
import { NOME_REFEICAO, totaisDoDia } from './macros.ts';
import { descreverProduto, type ProvedorProdutos } from './openfoodfacts.ts';
import type { DataISO, ProdutoOff, Registro } from './tipos.ts';

export interface ChamadaFerramenta { nome: string; args: Record<string, unknown> }

export interface ContextoFerramentas {
  regs: Registro[]; hoje: DataISO;
  /** consulta de produtos (Open Food Facts); ausente = desligada */
  produtos?: ProvedorProdutos;
  /** produtos que a pessoa já confirmou (perfil) */
  snapshots?: Record<string, ProdutoOff>;
}

const n1 = (n: number | null | undefined) => (n == null ? '—' : String(Math.round(n * 10) / 10));
const ehData = (d: unknown, hoje: DataISO): d is DataISO => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= hoje && d >= somarDias(hoje, -400);

function buscarAlimento(args: Record<string, unknown>): string {
  const consulta = typeof args.consulta === 'string' ? args.consulta.trim().slice(0, 80) : '';
  if (!consulta) return 'Faltou a "consulta" (o nome do alimento).';
  const limite = typeof args.limite === 'number' ? Math.max(1, Math.min(10, Math.round(args.limite))) : 6;
  const estritos = buscarTaco(consulta, 10);
  const certos = new Set(estritos.map(a => a.id));
  const palpite = estritos[0];
  // Primeiro as opções legítimas do pedido (o que o app aceitaria), depois os parecidos/outros produtos.
  const lista = [...estritos, ...buscarTaco(consulta, 20, { amplo: true }).filter(a => !certos.has(a.id))].slice(0, limite);
  if (!lista.length) return `Nada parecido com "${consulta}" na TACO. Peça à pessoa os ingredientes ou as calorias (não invente).`;
  const linhas = lista.map(a => {
    const medidas = medidasCaseiras(consulta, a.nome);
    return `- id ${a.id} · ${a.nome} · ${n1(a.kcal)} kcal/100 g · P ${n1(a.prot)} C ${n1(a.carb)} G ${n1(a.gord)} g${fonteDe(a) === 'USDA' ? ' · fonte USDA (EUA, aproximado)' : ''}${medidas.length ? ` · medidas: ${medidas.join(', ')}` : ''}${palpite?.id === a.id ? ' · ← o que o app escolheria sozinho' : certos.has(a.id) ? '' : ' · (outro produto/parecido, só use se for esse mesmo)'}`;
  });
  return `Resultados para "${consulta}" (TACO, por 100 g; use o "id" na ação refeicao):\n${linhas.join('\n')}${palpite ? '' : '\n(O app NÃO teria escolhido nenhum sozinho: se nenhum for o que a pessoa comeu, pergunte a ela.)'}`;
}

function verDia(args: Record<string, unknown>, c: ContextoFerramentas): string {
  const data = ehData(args.data, c.hoje) ? args.data : c.hoje;
  const r = c.regs.find(x => x.data === data);
  if (!r) return `Dia ${data}: nada registrado.`;
  const t = totaisDoDia(r);
  const cab = [
    r.peso != null ? `peso ${n1(r.peso)} kg` : null,
    r.kcal != null ? `${Math.round(r.kcal)} kcal` : null,
    t.percentuais ? `P ${n1(t.macros.proteina)} g · C ${n1(t.macros.carb)} g · G ${n1(t.macros.gord)} g (${t.percentuais.proteina}%/${t.percentuais.carb}%/${t.percentuais.gord}% das calorias)${t.cobertura < 0.99 ? `, detalhado em ${Math.round(t.cobertura * 100)}% do dia` : ''}` : null,
    r.treino?.feito ? `treino${r.treino.grupo ? ` (${r.treino.grupo})` : ''}` : null,
  ].filter(Boolean).join(' · ');
  const lista = lancamentos(r).map(l => {
    const it = l.indice != null ? r.itens?.[l.indice] : undefined;
    const macros = it && it.carb != null ? ` · P ${n1(it.proteina)} C ${n1(it.carb)} G ${n1(it.gord)}` : '';
    return `${l.n}. ${l.nome}${l.medida ? ` — ${l.medida}` : ''}: ${l.kcal} kcal${macros}${it?.refeicao ? ` · ${NOME_REFEICAO[it.refeicao]}` : ''}`;
  });
  return `Dia ${data}: ${cab || 'só anotações'}${lista.length ? `\nLançamentos (números para "remover", só valem para HOJE):\n${lista.join('\n')}` : ''}${r.nota ? `\nAnotação: ${r.nota.slice(0, 200)}` : ''}`;
}

function verHistorico(args: Record<string, unknown>, c: ContextoFerramentas): string {
  const dias = typeof args.dias === 'number' ? Math.max(1, Math.min(60, Math.round(args.dias))) : 14;
  const ini = somarDias(c.hoje, -(dias - 1));
  const regs = c.regs.filter(r => r.data >= ini && r.data <= c.hoje);
  if (!regs.length) return `Nada registrado nos últimos ${dias} dias.`;
  const linhas = regs.map(r => {
    const t = totaisDoDia(r);
    return `${r.data}: peso ${r.peso != null ? n1(r.peso) : '—'} · ${r.kcal != null ? Math.round(r.kcal) : '—'} kcal${t.percentuais ? ` · P ${n1(t.macros.proteina)} C ${n1(t.macros.carb)} G ${n1(t.macros.gord)}` : ''}${r.treino?.feito ? ` · treino${r.treino.grupo ? ` ${r.treino.grupo}` : ''}` : ''}`;
  });
  const comKcal = regs.filter(r => r.kcal != null);
  const media = comKcal.length ? Math.round(comKcal.reduce((a, r) => a + r.kcal!, 0) / comKcal.length) : null;
  return `Últimos ${dias} dias (${regs.length} com registro${media != null ? `, média ${media} kcal nos dias com calorias` : ''}, ${regs.filter(r => r.treino?.feito).length} com treino):\n${linhas.join('\n')}`;
}

const textoProduto = (p: ProdutoOff, confirmado: boolean) =>
  `${descreverProduto(p)}${p.porcao != null ? ` · porção do rótulo ${p.porcao} ${p.base}` : ''}${p.embalagem != null ? ` · embalagem ${p.embalagem} ${p.base}` : ''}${p.avisos.length ? ` · avisos: ${p.avisos.join('; ')}` : ''}\n  ` +
  (confirmado ? '(a pessoa JÁ confirmou este produto antes)' : '(AINDA NÃO confirmado: o app vai pedir a confirmação da pessoa antes de gravar)') +
  `\n  Para registrar: {"alimento":"<nome>","codigo":"${p.codigo}","quantidade":N,"unidade":"g"|"ml"|"porção"|"embalagem"}`;

async function buscarProduto(args: Record<string, unknown>, c: ContextoFerramentas): Promise<string> {
  const codigo = typeof args.codigo === 'string' ? args.codigo.replace(/\D/g, '').slice(0, 14) : '';
  const consulta = typeof args.consulta === 'string' ? args.consulta.trim().slice(0, 80) : '';
  if (codigo) {
    const guardado = c.snapshots?.[codigo];
    if (guardado) return `Produto ${codigo}: ${textoProduto(guardado, true)}`;
    if (!c.produtos) return 'A consulta ao Open Food Facts está desligada. Peça à pessoa as calorias do rótulo (não invente).';
    const r = await c.produtos.porCodigo(codigo);
    return r.ok ? `Produto ${codigo} (Open Food Facts, dado da comunidade): ${textoProduto(r.produto, false)}` : `Produto ${codigo} NÃO utilizável: ${r.detalhe} Peça as calorias do rótulo (não invente).`;
  }
  if (!consulta) return 'Passe o "codigo" (de barras) ou uma "consulta". O código é bem mais confiável.';
  if (!c.produtos?.buscar) return 'A busca por nome não está disponível. Peça o código de barras ou as calorias do rótulo.';
  const r = await c.produtos.buscar(consulta);
  if (!r.ok) return `A busca por nome falhou: ${r.detalhe} Peça o código de barras ao usuário.`;
  if (!r.produtos.length) return `Nenhum produto válido para "${consulta}"${r.descartados ? ` (${r.descartados} descartados por dados incompletos ou incoerentes)` : ''}. Peça o código de barras.`;
  return `Produtos para "${consulta}" (Open Food Facts; busca por nome é instável e os dados são da comunidade, então confirme com a pessoa):\n` +
    r.produtos.slice(0, 5).map(p => `- código ${p.codigo} · ${descreverProduto(p)}`).join('\n');
}

export function executarFerramenta(ch: ChamadaFerramenta, c: ContextoFerramentas): string {
  switch (ch.nome) {
    case 'buscar_produto': return 'Esta consulta usa a internet: use executarFerramentasAsync.';
    case 'buscar_alimento': return buscarAlimento(ch.args);
    case 'ver_dia': return verDia(ch.args, c);
    case 'ver_historico': return verHistorico(ch.args, c);
    default: return `Ferramenta desconhecida: ${ch.nome}.`;
  }
}

/** Como `executarFerramentas`, mas também consulta produtos pela internet (buscar_produto). */
export async function executarFerramentasAsync(chs: ChamadaFerramenta[], c: ContextoFerramentas): Promise<string> {
  const partes: string[] = [];
  for (const ch of chs.slice(0, 5)) {
    partes.push(`### ${ch.nome}(${JSON.stringify(ch.args)})\n${ch.nome === 'buscar_produto' ? await buscarProduto(ch.args, c) : executarFerramenta(ch, c)}`);
  }
  return partes.join('\n\n');
}

/** Executa as chamadas (no máximo 5) e junta os resultados num texto para o próximo prompt. */
export function executarFerramentas(chs: ChamadaFerramenta[], c: ContextoFerramentas): string {
  return chs.slice(0, 5).map(ch => `### ${ch.nome}(${JSON.stringify(ch.args)})\n${executarFerramenta(ch, c)}`).join('\n\n');
}
