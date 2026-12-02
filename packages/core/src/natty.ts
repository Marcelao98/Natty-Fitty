/**
 * A Natty independente de canal. Dashboard, Benjamim, Discord ou WhatsApp chamam
 * `conversar()` com um Armazem e recebem texto + ações. Nada aqui conhece interface.
 */
import { resumo as calcResumo, type Resumo } from './calculos.ts';
import { deISO, hoje as hojeISO } from './datas.ts';
import { aplicar, falas, type Sorteio } from './falas.ts';
import { formatar as f } from './numeros.ts';
import { interpretar, type Intencao } from './parser.ts';
import { lancamentos, montarPrompt, type FilaDeCerebros, type MensagemChat } from './cerebro.ts';
import { executarFerramentasAsync } from './ferramentas.ts';
import { gtinValido, type ProvedorProdutos } from './openfoodfacts.ts';
import { MAX_ITENS_PRATO, MAX_PRATOS, chavePrato, descreverPrato, expandirPratos, montarPrato, problemaNoNome } from './pratos.ts';
import { fonteDe } from './alimentos/index.ts';
import { completa, descreverRefeicao, perguntarPendencias, resolverTodos, responderPendente, type Memoria } from './refeicao.ts';
import { resolverItem, type ItemPedido, type ItemResolvido } from './alimentos/index.ts';
import { refeicaoPorHorario } from './macros.ts';
import type { Armazem, DataISO, Perfil, Refeicao, Registro } from './tipos.ts';

export type Acao = { tipo: 'backup' } | { tipo: 'atualizou'; datas: DataISO[] };

export interface Resposta {
  mensagens: string[];
  acoes: Acao[];
  intencoes: Intencao[];
  /** Qual cérebro respondeu (ausente = regras). */
  cerebro?: { id: string; nome: string };
  /** Cérebros que falharam antes deste turno ser respondido. */
  pulados?: { id: string; nome: string; erro: string }[];
}

export interface OpcoesConversa {
  hoje?: DataISO;
  sorteio?: Sorteio;
  /** Fila de cérebros (LLMs). Sem ela, a Natty usa só as regras. */
  cerebro?: FilaDeCerebros;
  historico?: MensagemChat[];
  sinal?: AbortSignal;
  /** "Agora" (relógio) para deduzir a refeição pelo horário. Padrão: a hora do aparelho. */
  agora?: Date;
  /** Memória curta entre turnos (refeição esperando quantidade/confirmação). O canal guarda o objeto. */
  memoria?: Memoria;
  /** Consulta de produtos de mercado por código de barras (Open Food Facts). Sem isso, a Natty pede as calorias do rótulo. */
  produtos?: ProvedorProdutos;
}

/**
 * Com IA ligada, as regras de leitura NÃO interpretam a frase: a IA conduz tudo (peso, calorias, refeições).
 * Só ficam com as regras o que é segurança (saúde/cuidado) e o comando do app (backup). As travas de número
 * (calorias que a pessoa não disse, peso absurdo) valem sempre, para qualquer cérebro.
 */
const SO_REGRAS = new Set<Intencao['tipo']>(['backup', 'medico', 'cuidado']);
/** Quantas vezes o modelo pode consultar o app antes de responder. */
const MAX_RODADAS = 4;

/**
 * Números que a pessoa pode ter dado como CALORIAS. Fora: o que vem com unidade de massa/volume/idade
 * ("130 g", "2 kg", "500 ml", "30 anos"), que não são calorias e deixavam um número inventado passar.
 */
export function numerosDeCalorias(texto: string): Set<number> {
  const ok = new Set<number>();
  for (const m of texto.matchAll(/\d[\d.,]*/g)) {
    const depois = texto.slice((m.index ?? 0) + m[0].length);
    if (/^\s*(?:g|gr|grs|gramas?|kg|kgs|quilos?|kilos?|mg|ml|l|litros?|%|cm|m|anos?|min|minutos?|h|horas?|x)\b/i.test(depois)) continue;
    const n = Number(m[0].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));
    if (Number.isFinite(n)) ok.add(Math.round(n));
  }
  return ok;
}

/** Texto para a IA sobre o que a TACO respondeu. */
function textoConsulta(itens: ItemResolvido[]): string {
  return itens.map(i => {
    const q = `${i.pedido.quantidade ?? ''} ${i.pedido.unidade ?? ''} ${i.pedido.alimento}`.replace(/\s+/g, ' ').trim();
    if (i.ok) return `- ${q}: ${i.taco.nome} — ${i.gramas} g = ${i.kcal} kcal${i.prot != null ? `, proteína ${i.prot} g` : ''}${i.certeza ? '' : ' (item aproximado, confirme com a pessoa)'}${i.porcaoPadrao ? ' (porção padrão IBGE)' : ''}. Por 100 g: ${Math.round(i.taco.kcal)} kcal.`;
    if (i.taco) return `- ${q}: ${i.taco.nome} — por 100 g: ${Math.round(i.taco.kcal)} kcal${i.taco.prot != null ? `, proteína ${i.taco.prot} g` : ''}. ${i.motivo === 'so_cru' ? 'Só existe cru na TACO.' : i.motivo === 'so_po' ? 'Só existe em pó na TACO.' : 'Sem quantidade/medida para calcular a porção.'}`;
    return `- ${q}: não está na TACO.`;
  }).join('\n');
}
const CONVERSA_SOLTA = new Set<Intencao['tipo']>(['desconhecido', 'saudacao', 'agradecimento']);

const dataCurta = (d: DataISO) => deISO(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');

export async function conversar(texto: string, armazem: Armazem, opcoes: OpcoesConversa = {}): Promise<Resposta> {
  const hoje = opcoes.hoje ?? hojeISO();
  const sorteio = opcoes.sorteio;
  const perfil = await armazem.lerPerfil();
  let intencoes = interpretar(texto, hoje);
  const msgs: string[] = [];
  const acoes: Acao[] = [];
  const alteradas: DataISO[] = [];
  let regs = await armazem.listar();
  const doDia = (d: DataISO): Registro => ({ ...(regs.find(r => r.data === d) ?? { data: d }) });
  let usado: Resposta['cerebro'];
  let pulados: Resposta['pulados'];
  const mem = opcoes.memoria;
  const ignoradas: string[] = [];
  let jaRespondeuPendente = false;

  /**
   * Registra na hora os itens certos; os duvidosos viram pendência. Várias refeições no mesmo turno
   * (almoço + jantar) juntam as dúvidas numa pergunta só, em vez de uma apagar a outra.
   */
  const duvidas: ItemResolvido[] = [];
  /** dias que mudaram por kcal e ainda não tiveram o total mostrado */
  const totais = new Set<DataISO>();
  let dataDuvidas: DataISO | undefined;
  let rotuloDuvidas: Refeicao | undefined;
  const ofAtivo = perfil.openFoodFacts !== false ? opcoes.produtos : undefined;
  /**
   * Itens com código de barras: usa o retrato que a pessoa já confirmou (perfil) ou consulta o Open Food Facts (validado).
   * Quem falha vira aviso e SAI da conta: nunca se registra caloria de produto que não passou na validação.
   */
  const prepararProdutos = async (itens: ItemPedido[]): Promise<ItemPedido[]> => {
    const prontos: ItemPedido[] = [];
    for (const it of itens) {
      if (!it.codigo) { prontos.push(it); continue; }
      if (!gtinValido(it.codigo)) { msgs.push(`O código ${it.codigo} não é um código de barras válido (o último dígito não confere). Digite de novo ou me diga as calorias do rótulo, {t}.`); continue; }
      const guardado = perfil.produtos?.[it.codigo];
      if (guardado) { prontos.push({ ...it, alimento: guardado.nome, produto: guardado, produtoConfirmado: true }); continue; }
      if (!ofAtivo) { msgs.push(`Não consultei o produto ${it.codigo}: a consulta ao Open Food Facts está desligada. Me diga as calorias do rótulo ("... kcal"), {t}.`); continue; }
      const r = await ofAtivo.porCodigo(it.codigo);
      if (r.ok) prontos.push({ ...it, alimento: r.produto.nome, produto: r.produto });
      else msgs.push(`Não usei o produto ${it.codigo}: ${r.detalhe} Se quiser, me diga as calorias do rótulo, {t}.`);
    }
    return prontos;
  };
  const refeicao = async (data: DataISO, itens: ItemResolvido[], rotulo?: Refeicao) => {
    // Refeição: a que a pessoa disse; senão, pelo horário (só para hoje). Nunca se pergunta.
    const qual = rotulo ?? (data === hoje ? refeicaoPorHorario(opcoes.agora ?? new Date()) : undefined);
    const certos = itens.filter((i): i is Extract<ItemResolvido, { ok: true }> => i.ok && i.certeza);
    if (!completa(itens)) { duvidas.push(...itens.filter(i => !(i.ok && i.certeza))); dataDuvidas ??= data; rotuloDuvidas ??= qual; }
    if (!certos.length) return;
    const r = doDia(data);
    const total = certos.reduce((a, i) => a + i.kcal, 0);
    r.kcal = (r.kcal ?? 0) + total;
    r.itens = [...(r.itens ?? []), ...certos.map(i => ({
      nome: i.taco.nome, gramas: i.gramas, kcal: i.kcal,
      ...(fonteDe(i.taco) === 'OFF' ? { codigoBarras: i.taco.codigo } : { tacoId: i.taco.id }),
      ...(i.prot != null ? { proteina: i.prot } : {}), ...(i.carb != null ? { carb: i.carb } : {}),
      ...(i.gord != null ? { gord: i.gord } : {}), ...(i.fibra != null ? { fibra: i.fibra } : {}),
      ...(qual ? { refeicao: qual } : {}),
      ...(i.pedido.prato ? { prato: i.pedido.prato } : {}),
      medida: i.medida === 'g' || i.medida === 'ml' ? `${i.gramas} ${i.medida}` : `${f(i.pedido.quantidade ?? 1, Number.isInteger(i.pedido.quantidade ?? 1) ? 0 : 1)} × ${i.medida.toLowerCase()}`,
      fonte: fonteDe(i.taco),
    }))];
    const resumoNota = certos.map(i => `${i.taco.nome.split(',')[0]} ${i.gramas}g (${i.kcal})`).join('; ');
    r.nota = r.nota ? `${r.nota}; ${resumoNota}` : resumoNota;
    // Produto de mercado confirmado (está entre os "certos"): guarda o retrato dos valores no perfil, que nunca mais muda.
    const novos = certos.filter(i => i.taco.produto && !perfil.produtos?.[i.taco.produto.codigo]);
    if (novos.length) {
      perfil.produtos = { ...(perfil.produtos ?? {}), ...Object.fromEntries(novos.map(i => [i.taco.produto!.codigo, i.taco.produto!])) };
      await armazem.salvarPerfil(perfil);
    }
    await armazem.salvar(r); alteradas.push(data);
    regs = await armazem.listar();
    const doPrato = [...new Set(certos.map(i => i.pedido.prato).filter((x): x is string => !!x))];
    let m = `Registrado${data !== hoje ? ` em ${dataCurta(data)}` : ''}, {t}${doPrato.length ? ` (${doPrato.join(', ')})` : ''}:\n${descreverRefeicao(certos)}`;
    totais.delete(data); // esta mensagem já mostra o total do dia
    if (data === hoje) m += `\nHoje: **${Math.round(r.kcal).toLocaleString('pt-BR')} kcal**${perfil.metaKcal ? ` de ${perfil.metaKcal.toLocaleString('pt-BR')}` : ''}.`;
    msgs.push(m);
  };

  // Resposta a uma refeição pendente ("4 colheres", "sim", "porção", "não")
  if (mem?.pendente && intencoes.every(i => CONVERSA_SOLTA.has(i.tipo))) {
    const passo = responderPendente(texto, mem.pendente, perfil.apelidos);
    if (passo.tipo === 'cancelado') { delete mem.pendente; msgs.push('Tudo bem, {t}. Descartei essa refeição.'); intencoes = []; }
    else if (passo.tipo === 'atualizado') {
      await refeicao(mem.pendente.data, passo.itens, mem.pendente.refeicao); intencoes = []; jaRespondeuPendente = true;
      if (passo.aprendeu?.length) { // a pessoa confirmou/corrigiu: lembra, para não perguntar de novo
        perfil.apelidos = { ...(perfil.apelidos ?? {}), ...Object.fromEntries(passo.aprendeu.map(a => [a.chave, a.id])) };
        await armazem.salvarPerfil(perfil);
      }
    }
  }

  // Com IA ligada, ela conduz a conversa; as regras ficam com os comandos exatos e a segurança.
  const dasRegras = (i: Intencao) => SO_REGRAS.has(i.tipo);
  if (opcoes.cerebro && intencoes.length && !intencoes.some(dasRegras)) {
    try {
      const resumoAgora = calcResumo(regs, perfil, hoje);
      const pendente = mem?.pendente ? `Data ${mem.pendente.data}.\n${perguntarPendencias(mem.pendente.itens)}` : undefined;
      const base = { perfil, resumo: resumoAgora, hoje, historico: opcoes.historico, pendente, registroHoje: regs.find(x => x.data === hoje) };
      let r = await opcoes.cerebro.pensar(montarPrompt(texto, base), hoje, opcoes.sinal);
      pulados = r.pulados.map(p => ({ id: p.cerebro.id, nome: p.cerebro.nome, erro: p.erro }));
      // Consultas de LEITURA antes da resposta final (buscar_alimento, ver_dia, ver_historico e o antigo "consultar").
      // O app executa, devolve no prompt seguinte e o modelo decide. Até MAX_RODADAS; elas nunca gravam nada.
      let consultas = '';
      for (let rodada = 0; rodada < MAX_RODADAS; rodada++) {
        const chamadas = r.resposta.ferramentas ?? [];
        const antigas = r.resposta.acoes.flatMap(a => (a.tipo === 'consultar' ? a.itens : []));
        if (!chamadas.length && !antigas.length) break;
        const partes: string[] = [];
        if (chamadas.length) partes.push(await executarFerramentasAsync(chamadas, { regs, hoje, produtos: ofAtivo, snapshots: perfil.produtos }));
        if (antigas.length) partes.push(textoConsulta(antigas.map(i => resolverItem(i, { usarPorcao: true, apelidos: perfil.apelidos }))));
        consultas += (consultas ? '\n\n' : '') + partes.join('\n\n');
        const prox = await opcoes.cerebro.pensar(montarPrompt(texto, { ...base, consulta: consultas }), hoje, opcoes.sinal);
        pulados.push(...prox.pulados.map(p => ({ id: p.cerebro.id, nome: p.cerebro.nome, erro: p.erro })));
        r = prox;
      }
      // Ainda pedindo consulta depois das rodadas: não dá para confiar numa resposta sem ações. Cai nas regras.
      if (r.resposta.ferramentas?.length) throw new Error('o modelo não chegou a uma resposta');
      usado = { id: r.cerebro.id, nome: r.cerebro.nome };
      // Calorias só entram se o NÚMERO foi dito pela pessoa; comida vira itens para a base de alimentos.
      const numerosDitos = numerosDeCalorias(texto);
      const novas = r.resposta.acoes.flatMap((a): Intencao[] => {
        if (a.tipo === 'peso') return [{ tipo: 'peso', kg: a.kg, data: a.data ?? hoje }];
        if (a.tipo === 'refeicao') return a.itens.length ? [{ tipo: 'refeicao', itens: a.itens, data: a.data ?? hoje, ...(a.refeicao ? { refeicao: a.refeicao } : {}) }] : [];
        if (a.tipo === 'salvar_prato') return [{ tipo: 'salvar_prato', nome: a.nome, itens: a.itens }];
        if (a.tipo === 'apagar_prato') return [{ tipo: 'apagar_prato', nome: a.nome }];
        if (a.tipo === 'treino') return [{ tipo: 'treino', data: a.data ?? hoje, ...(a.grupo ? { grupo: a.grupo } : {}) }];
        if (a.tipo === 'remover') return [{ tipo: 'remover', numeros: a.numeros, data: hoje }];
        if (a.tipo === 'kcal') {
          if (numerosDitos.has(Math.round(a.kcal))) return [{ tipo: 'kcal', kcal: a.kcal, data: a.data ?? hoje, modo: a.modo ?? 'somar', descricao: a.descricao }];
          ignoradas.push(`${Math.round(a.kcal)} kcal${a.descricao ? ` (${a.descricao})` : ''}`);
        }
        return [];
      });
      if (mem?.pendente && novas.some(n => n.tipo === 'refeicao')) delete mem.pendente; // a IA mandou a refeição completa
      intencoes = novas;
      msgs.push(r.resposta.fala);
    } catch (e) {
      pulados = ((e as { pulados?: { cerebro: { id: string; nome: string }; erro: string }[] }).pulados ?? [])
        .map(p => ({ id: p.cerebro.id, nome: p.cerebro.nome, erro: p.erro }));
      // Sem IA: as regras seguem do jeito delas.
      if (intencoes.some(i => i.tipo === 'desconhecido')) msgs.push(falas.cerebroIndisponivel());
      intencoes = intencoes.filter(i => i.tipo !== 'desconhecido');
    }
  }
  const falaDoCerebro = usado != null;
  // Transparência: o que a IA pediu e o app recusou (número de calorias que a pessoa não disse).
  if (ignoradas.length) msgs.push(`Não lancei ${ignoradas.join(', ')}: esse número não veio de você, {t}. Calorias de comida eu só tiro da tabela TACO; se você souber o valor, me diga.`);

  for (const it of intencoes) {
    switch (it.tipo) {
      case 'peso': {
        const antes = calcResumo(regs, perfil, hoje).mediaAtual;
        if (antes != null && Math.abs(it.kg - antes) > 8) { msgs.push(falas.pesoEstranho(it.kg)); break; }
        const r = doDia(it.data);
        r.peso = it.kg; delete r.pesoEstimado;
        await armazem.salvar(r); alteradas.push(it.data);
        regs = await armazem.listar();
        const depois = calcResumo(regs, perfil, hoje);
        let m = falas.pesoRegistrado(it.kg, depois.variacaoSemana, sorteio);
        if (it.data !== hoje) m = m.replace('Registrado', `Registrado em ${dataCurta(it.data)}`);
        if (!falaDoCerebro) msgs.push(m);
        const marcoAntes = antes != null && depois.mediaInicial != null ? Math.floor(depois.mediaInicial - antes) : 0;
        const marcoDepois = depois.totalVariacao != null ? Math.floor(-depois.totalVariacao) : 0;
        if (marcoDepois > marcoAntes && marcoDepois >= 1) msgs.push(falas.marco(marcoDepois));
        break;
      }
      case 'kcal': {
        const r = doDia(it.data);
        const antes = r.kcal ?? 0;
        r.kcal = it.modo === 'definir' ? it.kcal : antes + it.kcal;
        // vira um item, para dar para ver e apagar depois; "definir" troca o total, então os itens antigos deixam de valer
        if (it.modo === 'definir') delete r.itens;
        else r.itens = [...(r.itens ?? []), { nome: it.descricao?.trim() || 'calorias informadas', gramas: 0, kcal: Math.round(it.kcal), medida: 'valor informado', fonte: 'pessoa' as const }];
        if (it.descricao) {
          const item = `${it.descricao} (${Math.round(it.kcal)})`;
          r.nota = r.nota ? `${r.nota}; ${item}` : item;
        }
        await armazem.salvar(r); alteradas.push(it.data);
        regs = await armazem.listar();
        let m = falas.kcalRegistrada(it.kcal, r.kcal, it.data === hoje ? perfil.metaKcal : undefined, it.modo === 'definir', sorteio);
        if (it.data !== hoje) m = `(${dataCurta(it.data)}) ${m}`;
        // Com o cérebro, a fala é dele; no fim acrescento só o total de cada dia (contas do core).
        if (falaDoCerebro) totais.add(it.data); else msgs.push(m);
        break;
      }
      case 'refeicao':
        {
          const itensProntos = await prepararProdutos(expandirPratos(it.itens, perfil.pratos));
          if (itensProntos.length) await refeicao(it.data, resolverTodos(itensProntos, undefined, false, perfil.apelidos), it.refeicao);
        }
        break;
      case 'treino': {
        const r = doDia(it.data);
        r.treino = { feito: true, ...(it.grupo ? { grupo: it.grupo } : {}) };
        await armazem.salvar(r); alteradas.push(it.data);
        regs = await armazem.listar();
        const t = calcResumo(regs, perfil, hoje).treino;
        msgs.push(falas.treinoRegistrado(it.grupo, t.semana, it.data !== hoje ? dataCurta(it.data) : undefined, sorteio));
        break;
      }
      case 'remover': {
        const r = doDia(it.data);
        const lista = lancamentos(r);
        const alvo = lista.filter(l => it.numeros.includes(l.n));
        const faltam = it.numeros.filter(n => !lista.some(l => l.n === n));
        if (!alvo.length) { msgs.push(`Não achei ${faltam.length > 1 ? 'esses lançamentos' : 'esse lançamento'} na lista de hoje, {t}. Nada foi apagado.`); break; }
        const indices = new Set(alvo.flatMap(l => (l.indice != null ? [l.indice] : [])));
        r.itens = (r.itens ?? []).filter((_, i) => !indices.has(i));
        if (!r.itens.length) delete r.itens;
        const kcal = Math.max(0, Math.round((r.kcal ?? 0) - alvo.reduce((a, l) => a + l.kcal, 0)));
        if (kcal > 0) r.kcal = kcal; else delete r.kcal;
        await armazem.salvar(r); alteradas.push(it.data);
        regs = await armazem.listar();
        let m = `Apaguei, {t}:\n${alvo.map(l => `• ${l.nome.replace(/ \(anotação:.*$/, '')}: **${l.kcal} kcal**`).join('\n')}`;
        if (faltam.length) m += `\n(Não achei: ${faltam.join(', ')}.)`;
        m += `\nHoje: **${Math.round(r.kcal ?? 0).toLocaleString('pt-BR')} kcal**${perfil.metaKcal ? ` de ${perfil.metaKcal.toLocaleString('pt-BR')}` : ''}.`;
        msgs.push(m);
        break;
      }
      case 'salvar_prato': {
        const problema = problemaNoNome(it.nome);
        const chave = chavePrato(it.nome);
        const existia = !!perfil.pratos?.[chave];
        if (problema) { msgs.push(`${problema} Tente de novo, {t}.`); break; }
        if (!existia && Object.keys(perfil.pratos ?? {}).length >= MAX_PRATOS) { msgs.push(`Você já tem ${MAX_PRATOS} pratos, {t}. Apague algum ("apaga o prato ...") para guardar outro.`); break; }
        if (!it.itens.length || it.itens.length > MAX_ITENS_PRATO) { msgs.push(`Não entendi os ingredientes de "${it.nome}", {t}. Diga assim: "salva ${it.nome}: 1 pão francês, 2 fatias de presunto e 2 de mussarela".`); break; }
        const base = expandirPratos(it.itens, perfil.pratos);
        const prontos = await prepararProdutos(base);
        if (prontos.length !== base.length) { msgs.push(`Não guardei o prato "${it.nome}": algum produto não passou na conferência, {t}.`); break; }
        const res = resolverTodos(prontos, undefined, false, perfil.apelidos);
        if (!completa(res)) {
          msgs.push(`Não guardei o prato "${it.nome}" ainda, {t}: falta fechar a conta de algum ingrediente (um prato só vale com tudo conferido).\n${perguntarPendencias(res)}\nMe mande o prato de novo com as quantidades.`);
          break;
        }
        const prato = montarPrato(it.nome, res as Extract<ItemResolvido, { ok: true }>[], opcoes.agora ?? new Date());
        perfil.pratos = { ...(perfil.pratos ?? {}), [chave]: prato };
        await armazem.salvarPerfil(perfil);
        msgs.push(`${existia ? 'Atualizei' : 'Guardei'}, {t}: ${descreverPrato(prato, perfil.produtos)}.\nAgora é só dizer "comi um ${prato.nome}".`);
        break;
      }
      case 'apagar_prato': {
        const chave = chavePrato(it.nome);
        const prato = perfil.pratos?.[chave];
        if (!prato) { msgs.push(`Não achei um prato chamado "${it.nome}", {t}. Diga "meus pratos" para ver a lista.`); break; }
        const { [chave]: _apagado, ...resto } = perfil.pratos!;
        perfil.pratos = resto;
        await armazem.salvarPerfil(perfil);
        msgs.push(`Apaguei o prato **${prato.nome}**, {t}. O que você já registrou com ele continua no histórico.`);
        break;
      }
      case 'listar_pratos': {
        const lista = Object.values(perfil.pratos ?? {});
        msgs.push(lista.length ? `Seus pratos, {t}:\n${lista.map(p => `• ${descreverPrato(p, perfil.produtos)}`).join('\n')}` : 'Você ainda não guardou nenhum prato, {t}. Diga: "salva bauru: 1 pão francês, 2 fatias de presunto e 2 de mussarela".');
        break;
      }
      case 'codigo_invalido':
        msgs.push(`O código ${it.codigo} não parece um código de barras válido (o último dígito não confere). Digite de novo ou me diga as calorias do rótulo, {t}.`);
        break;
      case 'resumo': {
        const s = calcResumo(regs, perfil, hoje);
        msgs.push(falas.resumo({
          media: s.mediaAtual, variacao: s.variacaoSemana, ritmo: s.tendencia?.kgPorSemana,
          meta: s.projecao ? deISO(s.projecao.data).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' }) : undefined,
          seq: s.sequencia,
        }));
        break;
      }
      case 'backup':
        acoes.push({ tipo: 'backup' });
        msgs.push(falas.backup(calcResumo(regs, perfil, hoje).diasRegistrados));
        break;
      case 'ajuda': msgs.push(falas.ajuda()); break;
      case 'saudacao': msgs.push(falas.saudacao(sorteio)); break;
      case 'agradecimento': msgs.push(falas.agradecimento(sorteio)); break;
      case 'medico': msgs.push(falas.medico()); break;
      case 'cuidado': msgs.push(falas.cuidado()); break;
      default: msgs.push(falas.desconhecido(sorteio));
    }
  }
  if (mem) {
    if (duvidas.length && dataDuvidas) mem.pendente = { data: dataDuvidas, itens: duvidas, ...(rotuloDuvidas ? { refeicao: rotuloDuvidas } : {}) };
    else if (intencoes.some(i => i.tipo === 'refeicao') || jaRespondeuPendente) delete mem.pendente;
  }
  if (duvidas.length) msgs.push(`Para fechar a conta, {t}:\n${[...new Set(perguntarPendencias(duvidas).split('\n'))].join('\n')}`);
  for (const d of totais) {
    const kcal = regs.find(x => x.data === d)?.kcal ?? 0;
    msgs.push(`Total de ${dataCurta(d)}: **${Math.round(kcal).toLocaleString('pt-BR')} kcal**${d === hoje && perfil.metaKcal ? ` de ${perfil.metaKcal.toLocaleString('pt-BR')}` : ''}.`);
  }
  if (alteradas.length) acoes.push({ tipo: 'atualizou', datas: alteradas });
  return { mensagens: msgs.map(m => aplicar(m, perfil.tratamento)), acoes, intencoes, ...(usado ? { cerebro: usado } : {}), ...(pulados?.length ? { pulados } : {}) };
}

/** Falas que a Natty diz por iniciativa própria ao abrir o app. */
export function abertura(s: Resumo, perfil: Perfil, agora = new Date()): string[] {
  const h = agora.getHours();
  const cumprimento = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const out: string[] = [];
  if (s.vazio) return [aplicar(`${cumprimento}, {t}. Ainda não tenho nenhum dado. Me diga seu peso ("peso 82,4") e eu começo a aprender.`, perfil.tratamento)];
  const sumiu = falas.sumiu(s.diasSemRegistro);
  if (sumiu) out.push(sumiu);
  else if (s.mediaAtual != null) {
    let m = `${cumprimento}, {t}. Média da semana: **${f(s.mediaAtual)} kg**`;
    if (s.variacaoSemana != null && Math.abs(s.variacaoSemana) >= 0.1) m += `, ${f(Math.abs(s.variacaoSemana))} ${s.variacaoSemana < 0 ? 'abaixo' : 'acima'} da semana passada`;
    out.push(m + '.');
  }
  const hojeR = s.hoje;
  if (hojeR && hojeR.peso == null && h < 12) out.push('Ainda não recebi o peso de hoje. Quer registrar?');
  else if (hojeR && hojeR.kcal == null && h >= 18) out.push('As calorias de hoje ainda estão em branco. Quer registrar agora?');
  return out.map(m => aplicar(m, perfil.tratamento));
}

/** Observações para o painel "A Natty notou". */
export function observacoes(s: Resumo, perfil: Perfil): { icone: string; texto: string }[] {
  const out: { icone: string; texto: string }[] = [];
  const nomes = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  if (s.variacaoSemana != null) {
    out.push(s.variacaoSemana <= -0.1
      ? { icone: '◆', texto: `A média de 7 dias desceu **${f(-s.variacaoSemana)} kg** esta semana. Isso é um bom sinal, e eu gostei.` }
      : s.variacaoSemana >= 0.1
        ? { icone: '◆', texto: `A média subiu **${f(s.variacaoSemana)} kg** na semana. Oscilação acontece. Eu olho a tendência de 4 semanas.` }
        : { icone: '◆', texto: 'Média estável esta semana. Estabilidade também é informação.' });
  }
  const dow = s.porDiaDaSemana.map((v, i) => [i, v] as const).filter((x): x is readonly [number, number] => x[1] != null);
  if (dow.length >= 5) {
    const [iMax, vMax] = dow.reduce((a, b) => (b[1] > a[1] ? b : a));
    const mediaGeral = dow.reduce((a, b) => a + b[1], 0) / dow.length;
    if (vMax > mediaGeral * 1.15) out.push({ icone: '◐', texto: `**${nomes[iMax]![0]!.toUpperCase() + nomes[iMax]!.slice(1)}** é o dia com mais calorias (média ${Math.round(vMax).toLocaleString('pt-BR')}). Não é bronca, é um dado.` });
  }
  if (s.projecao) out.push({ icone: '✦', texto: `No ritmo atual, a meta chega por volta de **${deISO(s.projecao.data).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}**. Se o ritmo mudar, eu recalculo sozinha.` });
  else if (perfil.metaPeso != null && s.tendencia && s.mediaAtual != null && s.mediaAtual > perfil.metaPeso) out.push({ icone: '✦', texto: 'Ainda não consigo prever a data da meta: o ritmo das últimas semanas está estável ou subindo.' });
  if (s.totalVariacao != null && s.totalVariacao < 0) {
    const perdido = -s.totalVariacao;
    const proximo = Math.floor(perdido) + 1;
    out.push({ icone: '◇', texto: `Faltam **${f(proximo - perdido)} kg** para o marco de −${proximo} kg. Já estou preparando a comemoração. Acho que se faz assim.` });
  }
  if (s.gasto && s.gasto.cobertura < 0.8) out.push({ icone: '◌', texto: `Só ${Math.round(s.gasto.cobertura * 100)}% dos dias recentes têm calorias. Quanto mais dias, melhor eu estimo seu gasto.` });
  return out.map(o => ({ ...o, texto: aplicar(o.texto, perfil.tratamento) }));
}
