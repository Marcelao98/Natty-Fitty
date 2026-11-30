/**
 * A Natty independente de canal. Dashboard, Benjamim, Discord ou WhatsApp chamam
 * `conversar()` com um Armazem e recebem texto + ações. Nada aqui conhece interface.
 */
import { resumo as calcResumo, type Resumo } from './calculos.ts';
import { deISO, hoje as hojeISO } from './datas.ts';
import { aplicar, falas, type Sorteio } from './falas.ts';
import { formatar as f } from './numeros.ts';
import { interpretar, type Intencao } from './parser.ts';
import type { Armazem, DataISO, Perfil, Registro } from './tipos.ts';

export type Acao = { tipo: 'backup' } | { tipo: 'atualizou'; datas: DataISO[] };

export interface Resposta {
  mensagens: string[];
  acoes: Acao[];
  intencoes: Intencao[];
}

const dataCurta = (d: DataISO) => deISO(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');

export async function conversar(texto: string, armazem: Armazem, opcoes: { hoje?: DataISO; sorteio?: Sorteio } = {}): Promise<Resposta> {
  const hoje = opcoes.hoje ?? hojeISO();
  const sorteio = opcoes.sorteio;
  const perfil = await armazem.lerPerfil();
  const intencoes = interpretar(texto, hoje);
  const msgs: string[] = [];
  const acoes: Acao[] = [];
  const alteradas: DataISO[] = [];
  let regs = await armazem.listar();
  const doDia = (d: DataISO): Registro => ({ ...(regs.find(r => r.data === d) ?? { data: d }) });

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
        msgs.push(m);
        const marcoAntes = antes != null && depois.mediaInicial != null ? Math.floor(depois.mediaInicial - antes) : 0;
        const marcoDepois = depois.totalVariacao != null ? Math.floor(-depois.totalVariacao) : 0;
        if (marcoDepois > marcoAntes && marcoDepois >= 1) msgs.push(falas.marco(marcoDepois));
        break;
      }
      case 'kcal': {
        const r = doDia(it.data);
        const antes = r.kcal ?? 0;
        r.kcal = it.modo === 'definir' ? it.kcal : antes + it.kcal;
        if (it.descricao) {
          const item = `${it.descricao} (${Math.round(it.kcal)})`;
          r.nota = r.nota ? `${r.nota}; ${item}` : item;
        }
        await armazem.salvar(r); alteradas.push(it.data);
        regs = await armazem.listar();
        let m = falas.kcalRegistrada(it.kcal, r.kcal, it.data === hoje ? perfil.metaKcal : undefined, it.modo === 'definir', sorteio);
        if (it.data !== hoje) m = `(${dataCurta(it.data)}) ${m}`;
        msgs.push(m);
        break;
      }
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
  if (alteradas.length) acoes.push({ tipo: 'atualizou', datas: alteradas });
  return { mensagens: msgs.map(m => aplicar(m, perfil.tratamento)), acoes, intencoes };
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
