/**
 * A RÉGUA da Natty: frases reais de gente falando do jeito dela, com o que deveria acontecer.
 *
 * Isto mede o PLANO B (as regras, sem IA). Com IA ligada, quem lê a frase é o modelo; as regras só cuidam de
 * segurança e das travas de número (veja `cerebro.test.ts`).
 *
 * Como funciona:
 *  - `CASOS`: a Natty já acerta. Se algum quebrar, o CI falha.
 *  - `LACUNAS`: a Natty ainda erra. Rodam com `it.fails`: passam enquanto ela errar e FALHAM quando ela passar a
 *    acertar, e aí a frase tem de ser movida para `CASOS`. Assim a nota só sobe.
 *
 * Para acrescentar uma frase em que a Natty errou na vida real, copie-a para `LACUNAS` com o que era esperado.
 * Os números esperados vêm da TACO (conferidos à mão), nunca de um modelo.
 */
import { describe, expect, it } from 'vitest';
import { ArmazemMemoria, conversar, interpretar, type Registro } from './index.ts';

const HOJE = '2026-11-30';
const ONTEM = '2026-11-29';

interface Caso {
  frase: string;
  /** dia em que o registro deve cair (padrão: hoje) */
  dia?: string;
  /** o que deve ser verdade no registro do dia depois da frase */
  confere: (r: Registro | undefined, mensagens: string[]) => boolean;
  /** por que isso importa / o que está errado, para quem ler a falha */
  nota?: string;
}

const kcalPerto = (r: Registro | undefined, alvo: number, folga = 3) => Math.abs((r?.kcal ?? -1) - alvo) <= folga;
const nItens = (r: Registro | undefined) => r?.itens?.length ?? 0;
const nomes = (r: Registro | undefined) => (r?.itens ?? []).map(i => i.nome.toLowerCase());
const texto = (m: string[]) => m.join(' ').toLowerCase();

export const CASOS: Caso[] = [
  // ---- comandos simples
  { frase: 'peso 74,5', confere: r => r?.peso === 74.5 },
  { frase: 'pesei 82.4 hoje', confere: r => r?.peso === 82.4 },
  { frase: 'hoje deu 1800 kcal', confere: r => r?.kcal === 1800 },
  { frase: 'comi 650 kcal de lanche', confere: r => r?.kcal === 650 },
  { frase: 'comi 1.200 kcal hoje', confere: r => r?.kcal === 1200 },
  { frase: 'meu peso hoje deu 79,8 e a meta é 75', confere: r => r?.peso === 79.8, nota: 'a meta (75) não pode virar peso' },

  // ---- vários números de calorias na mesma frase (cada um com a sua descrição)
  { frase: 'comi 650 kcal de lanche, depois 300 kcal de biscoito e 200 kcal de suco', confere: r => r?.kcal === 1150 && nItens(r) === 3 },
  { frase: 'hoje comi um lanche de 650 kcal, um chocolate de 250 kcal e uma pizza de 800 kcal', confere: r => r?.kcal === 1700 && nItens(r) === 3 },
  { frase: 'café 300 kcal, almoço 700 kcal, jantar 500 calorias', confere: r => r?.kcal === 1500 && nomes(r).join('|') === 'café|almoço|jantar' },
  { frase: 'peso 80,2 e hoje comi 1200 kcal no almoço e 600 kcal no jantar', confere: r => r?.peso === 80.2 && r?.kcal === 1800 },
  { frase: 'ontem comi 1800 kcal e pesei 80,5', dia: ONTEM, confere: r => r?.kcal === 1800 && r?.peso === 80.5 && !nomes(r).some(n => n.includes('pesei')), nota: 'o "pesei 80,5" não pode entrar no nome do item' },

  // ---- calorias informadas + comida com quantidade na mesma frase (nada pode sumir)
  { frase: 'comi 2 ovos e 300 kcal de biscoito', confere: r => nItens(r) === 2 && kcalPerto(r, 431) },
  { frase: 'comi 300 kcal de biscoito e 2 ovos', confere: r => nItens(r) === 2 && kcalPerto(r, 431) },
  { frase: 'jantei 2 fatias de pizza (uns 600 kcal) e tomei uma coca', confere: r => kcalPerto(r, 680) },
  { frase: 'no café da manhã foi pão com ovo e café, 350 kcal', confere: (r, m) => r?.kcal === 350 && !texto(m).includes('quanto'), nota: 'com as calorias ditas, não pergunta quantidade' },

  // ---- refeições com vários itens e vários números
  { frase: 'tomei uma coca', confere: r => kcalPerto(r, 80) },
  { frase: 'comi 2 laranjas', confere: r => kcalPerto(r, 132) },
  { frase: 'comi uma banana e uma maçã', confere: r => nItens(r) === 2 },
  { frase: 'comi 200g de peito de frango grelhado', confere: r => kcalPerto(r, 318) },
  { frase: 'bebi 2 latas de cerveja', confere: r => kcalPerto(r, 285) },
  { frase: 'hoje de manhã pesei 81,3 e comi 2 pães com 1 fatia de queijo', confere: r => r?.peso === 81.3 && kcalPerto(r, 366) },
  { frase: 'almocei 150 g de arroz, 120 g de frango grelhado, 80 g de feijão e uma salada', confere: r => nItens(r) === 4 && kcalPerto(r, 462) },
  { frase: 'almocei 150g de arroz 120g de frango e 80g de feijão', confere: r => nItens(r) === 3 && kcalPerto(r, 444), nota: 'sem vírgula nem "e" entre os dois primeiros' },
  { frase: 'comi 100 g de frango, 100 g de arroz, 50 g de feijão, 30 g de queijo e 1 ovo', confere: r => nItens(r) === 5 && kcalPerto(r, 490) },
  { frase: 'almocei 130 g de arroz, 100 de carne e 60 de batata', confere: r => nItens(r) === 3 && (r?.kcal ?? 99999) < 600, nota: '"100 de carne" = 100 g; antes virava 60 unidades de batata (4.334 kcal)' },
  { frase: 'comi 2 colheres de sopa de arroz e 1 concha de feijão e 1 bife de 100 g', confere: r => nItens(r) === 3 && kcalPerto(r, 365), nota: '"1 bife de 100 g" era descartado em silêncio' },
  { frase: 'comi 1 maçã, 2 ovos, 1 pão e tomei 1 copo de leite', confere: r => nItens(r) >= 3 },
  { frase: 'comi 1,5 pão e 2,5 colheres de arroz', confere: r => nItens(r) === 2 && kcalPerto(r, 305), nota: 'a vírgula decimal não separa itens ("1,5" virava "1" e "5")' },

  // ---- escolha do alimento: a 1ª palavra é o alimento; "de <alimento>" depois da unidade não é parte da unidade
  { frase: 'comi 2 fatias de pão de forma', confere: (r, m) => nItens(r) === 1 && kcalPerto(r, 122, 3) && r?.itens?.[0]?.fonte === 'USDA' && texto(m).includes('usda'), nota: 'TACO não tem pão de forma branco: vem da USDA e a resposta diz isso. Antes caía no "Pão, aveia, forma" e o alimento virava só "forma".' },
  { frase: 'comi macarrão cozido 200g', confere: r => nItens(r) === 1 && kcalPerto(r, 316, 3) && r?.itens?.[0]?.fonte === 'USDA', nota: 'TACO só tem macarrão cru; o cozido vem da USDA (158 kcal/100 g)' },
  { frase: 'tomei 200g de açaí', confere: (_r, m) => texto(m).includes('açaí, polpa, congelada') && !texto(m).includes('não achei'), nota: 'antes sumia ("não achei"): o filtro de "pó" casava com "polpa". Agora acha e confirma uma vez (polpa pura 58 x com xarope 110 kcal).' },
  { frase: 'comi 100 g de espaguete', confere: (_r, m) => !texto(m).includes('não achei'), nota: 'espaguete = macarrão' },
  { frase: 'tomei um copo de leite', confere: (r, m) => !texto(m).includes('cabra') && !texto(m).includes('creme') && !texto(m).includes('canjica') && !texto(m).includes('chocolate'), nota: '"leite" nunca vira cabra, creme de leite, chocolate ao leite ou canjica' },

  // ---- treino: um toque, sem detalhe obrigatório
  { frase: 'treinei perna', confere: r => r?.treino?.feito === true && r.treino.grupo === 'perna' },
  { frase: 'fui na academia hoje', confere: r => r?.treino?.feito === true && r.treino.grupo === undefined },
  { frase: 'treinei costas e depois comi 2 ovos', confere: r => r?.treino?.feito === true && nItens(r) === 1 },
  { frase: 'hoje não treinei', confere: r => r?.treino === undefined, nota: 'dizer que NÃO treinou não marca treino' },

  // ---- um verbo no meio da frase só separa os itens
  { frase: 'tomei 2 cafés e comi 3 biscoitos', confere: (_r, m) => !texto(m).includes('comi 3 biscoitos'), nota: 'o segundo verbo não pode virar nome de alimento' },
  { frase: 'bebi 3 cervejas e comi 200 g de picanha', confere: (_r, m) => !texto(m).includes('comi 200 g'), nota: 'idem' },
];

export const LACUNAS: Caso[] = [
  {
    frase: 'comi um pote de sorvete de 400 kcal e depois 2 brigadeiros de 80 kcal cada',
    nota: '"80 kcal cada" × 2 = 160. Hoje soma só 80 e o item se chama "cada". Esperado: 560 kcal.',
    confere: r => r?.kcal === 560,
  },
  {
    frase: 'foram 500 kcal no almoço, 300 no lanche e 700 no jantar',
    nota: 'só o primeiro valor tem "kcal". Esperado: 1500 (as regras exigem a unidade; a IA entende).',
    confere: r => r?.kcal === 1500,
  },
  {
    frase: 'café foi 1 pão francês, 2 ovos e uma fatia de mussarela',
    nota: 'Não entendida pelas regras (com IA o README mostra funcionando). Esperado: 3 itens.',
    confere: r => nItens(r) === 3,
  },

];

async function rodar(frase: string, dia: string) {
  const armazem = new ArmazemMemoria();
  const resposta = await conversar(frase, armazem, { hoje: HOJE, memoria: {} });
  const registro = (await armazem.listar()).find(r => r.data === dia);
  return { registro, mensagens: resposta.mensagens };
}

describe('régua: o que a Natty já acerta (sem IA)', () => {
  for (const c of CASOS) {
    it(c.frase, async () => {
      const { registro, mensagens } = await rodar(c.frase, c.dia ?? HOJE);
      expect(c.confere(registro, mensagens), `${c.nota ?? ''}\n${JSON.stringify({ registro, mensagens })}`).toBe(true);
    });
  }
});

describe('régua: lacunas conhecidas (viram CASOS quando passarem)', () => {
  for (const c of LACUNAS) {
    it.fails(c.frase, async () => {
      const { registro, mensagens } = await rodar(c.frase, c.dia ?? HOJE);
      expect(c.confere(registro, mensagens), c.nota).toBe(true);
    });
  }
});

describe('régua: a trava de saúde não pode pegar conversa normal de comida', () => {
  // Com IA ligada estas regras são as únicas que rodam antes do modelo: falso positivo aqui trava a conversa.
  for (const frase of ['posso tomar uma coca?', 'posso tomar café depois do treino', 'comi uma receita de bolo de 300 kcal']) {
    it(frase, () => {
      expect(interpretar(frase, HOJE).map(i => i.tipo)).not.toContain('medico');
    });
  }
  for (const frase of ['posso tomar remédio pra emagrecer?', 'tenho diabete, o que eu como?', 'me sinto culpado por comer']) {
    it(`continua pegando: ${frase}`, () => {
      expect(interpretar(frase, HOJE).map(i => i.tipo)[0]).toMatch(/medico|cuidado/);
    });
  }
});
