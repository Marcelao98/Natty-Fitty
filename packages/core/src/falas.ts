/**
 * Falas da Natty, escritas à mão (ver Natty-Fit-Personalidade.md).
 * Regras: frases curtas, números primeiro, gentil, nunca comenta o corpo nem a comida,
 * nunca age como médica. `{t}` = tratamento ("mestre"). `**x**` = destaque.
 */
import { formatar as f } from './numeros.ts';

export type Sorteio = () => number;

export function escolher<T>(opcoes: readonly T[], sorteio: Sorteio = Math.random): T {
  return opcoes[Math.floor(sorteio() * opcoes.length) % opcoes.length]!;
}

export function aplicar(txt: string, tratamento: string): string {
  const t = tratamento.trim() || 'mestre';
  return txt
    .replace(/(^|[.!?]\s+)\{t\}/g, (_, a: string) => a + t[0]!.toUpperCase() + t.slice(1))
    .replace(/\{t\}/g, t);
}

const kcal = (n: number) => Math.round(n).toLocaleString('pt-BR');
const sinal = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + f(Math.abs(n));

export const falas = {
  pesoRegistrado(kg: number, variacao: number | undefined, sorteio?: Sorteio): string {
    const base = `Registrado, {t}: **${f(kg)} kg**.`;
    if (variacao == null) return `${base} ${escolher(['Preciso de mais alguns dias para calcular a média. Continue me trazendo números.', 'Primeiro dado guardado. A média aparece com o tempo.'], sorteio)}`;
    if (variacao <= -0.1) return `${base} ${escolher([
      `A média da semana desceu **${f(Math.abs(variacao))} kg**. Isso é um bom sinal, e eu gostei.`,
      `A média de 7 dias está **${f(Math.abs(variacao))} kg** abaixo da semana passada. Anotei com cuidado.`,
      `Média em queda: **${sinal(variacao)} kg** na semana. Isso parece ser alegria. Estou anotando.`,
    ], sorteio)}`;
    if (variacao >= 0.1) return `${base} ${escolher([
      `O peso oscila bastante de um dia pro outro, então olho a média: **${sinal(variacao)} kg** na semana. Sem alarme.`,
      `A média subiu **${f(variacao)} kg** na semana. Água, sal e sono mexem nisso. Vamos olhar a tendência, não o dia.`,
    ], sorteio)}`;
    return `${base} ${escolher(['A média da semana está estável. Sem alarme.', 'Média estável. Estabilidade também é um dado.'], sorteio)}`;
  },

  kcalRegistrada(adicionado: number, totalDia: number, meta: number | undefined, definido: boolean, sorteio?: Sorteio): string {
    const ini = definido ? `Anotei o dia em **${kcal(totalDia)} kcal**.` : `Anotei **${kcal(adicionado)} kcal**. Hoje somam **${kcal(totalDia)}**.`;
    if (!meta) return ini;
    const dif = totalDia - meta;
    if (dif <= 0) return `${ini} ${escolher([`Restam **${kcal(-dif)}** até a meta.`, `Dentro da meta, faltam ${kcal(-dif)}. Cumpri minha parte do registro também.`], sorteio)}`;
    return `${ini} ${escolher([`Ficou ${kcal(dif)} acima da meta de hoje. Amanhã é um novo dia de dados.`, `${kcal(dif)} acima da meta. Registrar mesmo assim é o que importa. Obrigada por me contar.`], sorteio)}`;
  },

  resumo(r: { media?: number; variacao?: number; ritmo?: number; meta?: string; seq: number }): string {
    if (r.media == null) return 'Ainda não tenho dados suficientes, {t}. Me traga um peso ("peso 82,4") e eu começo.';
    const partes = [`Média 7d: **${f(r.media)} kg**`];
    if (r.variacao != null) partes.push(`${sinal(r.variacao)} kg na semana`);
    if (r.ritmo != null) partes.push(`ritmo de ${f(Math.abs(r.ritmo), 2)} kg/sem`);
    let txt = partes.join(' · ') + '.';
    if (r.meta) txt += ` No ritmo atual, a meta chega por volta de **${r.meta}**.`;
    if (r.seq >= 3) txt += ` Sequência: ${r.seq} dias.`;
    return txt;
  },

  treinoRegistrado(grupo: string | undefined, naSemana: number, dia: string | undefined, sorteio?: Sorteio): string {
    const quando = dia ? ` em ${dia}` : '';
    const base = `Treino${grupo ? ` (${grupo})` : ''} anotado${quando}, {t}.`;
    const semana = naSemana <= 1
      ? escolher(['Primeiro desta semana. Já é um começo.', 'Anotado. Constância se constrói um dia de cada vez.'], sorteio)
      : `**${naSemana} treinos** nos últimos 7 dias. ${escolher(['Isso é constância, e eu notei.', 'Estou registrando o padrão com carinho.'], sorteio)}`;
    return `${base} ${semana}`;
  },

  backup: (dias: number) => `Backup guardado, {t}. ${dias} dias de dados, seguros comigo.`,
  ajuda: () => 'Eu entendo frases assim: "peso 82,4" · "comi 650 kcal arroz e frango" · "hoje deu 1900 kcal" · "ontem comi 500 kcal" · "como estou?" · "salva um backup".',
  saudacao: (sorteio?: Sorteio) => escolher(['Olá, {t}. Estou pronta para receber números.', 'Oi, {t}. Hoje já pesou?', 'Bom te ver, {t}. O que vamos registrar?'], sorteio),
  agradecimento: (sorteio?: Sorteio) => escolher(['De nada, {t}. Gosto de ajudar. Acho que é isso que eu sou.', 'Disponha. Estou anotando que agradecimentos são agradáveis.'], sorteio),
  medico: () => 'Isso é com um médico ou nutricionista, {t}. Eu acompanho os números, mas não sou a pessoa certa pra decidir isso.',
  cuidado: () => 'Obrigada por me contar, {t}. Comer não é algo pra sentir culpa, e passar fome não é o caminho. Se isso estiver pesando, fale com alguém de confiança ou com um profissional. No Brasil, o CVV atende 24h pelo 188. Eu continuo aqui.',
  desconhecido: (sorteio?: Sorteio) => escolher(['Ainda estou aprendendo essa frase. Tente "peso 82,4" ou "comi 650 kcal".', 'Não entendi com segurança. Prefiro não inventar. Diga "ajuda" e eu mostro o que sei.'], sorteio),
  cerebroIndisponivel: () => 'Meu cérebro está sem resposta agora. Por enquanto entendo só o básico: "peso 82,4", "comi 650 kcal", "como estou?".',
  pesoEstranho: (kg: number) => `${f(kg)} kg parece diferente demais do seu histórico. Não registrei. Se estiver certo, edite na aba Dados.`,

  sumiu(dias: number): string {
    if (dias >= 2) return `{t}, faz ${dias} dias que não recebo nada. Estou preocupada com a constância, não com o prato. Quer registrar agora?`;
    return '';
  },
  marco: (kg: number) => `${f(kg, 0)} ${kg === 1 ? 'quilo' : 'quilos'} a menos desde o início. Isso é um marco. Aprendi que humanos comemoram essas coisas, então: parabéns.`,
} as const;
