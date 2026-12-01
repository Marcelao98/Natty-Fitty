/**
 * A RÉGUA da Natty: frases reais de gente falando do jeito dela, com o que deveria acontecer.
 *
 * Como funciona:
 *  - `CASOS`: a Natty (só com as regras, sem IA) já acerta. Se algum quebrar, o CI falha.
 *  - `LACUNAS`: a Natty ainda erra. Rodam com `it.fails`: passam enquanto ela errar e FALHAM quando ela
 *    passar a acertar, e aí a frase tem de ser movida para `CASOS`. Assim a nota só sobe.
 *
 * Para acrescentar uma frase em que a Natty errou na vida real, copie-a para `LACUNAS` com o que era esperado.
 * Os números esperados vêm da TACO (conferidos à mão), nunca de um modelo.
 */
import { describe, expect, it } from 'vitest';
import { ArmazemMemoria, conversar, type Registro } from './index.ts';

const HOJE = '2026-11-30';

interface Caso {
  frase: string;
  /** o que deve ser verdade no registro de hoje depois da frase */
  confere: (r: Registro | undefined, mensagens: string[]) => boolean;
  /** por que isso importa / o que está errado, para quem ler a falha */
  nota?: string;
}

const kcalPerto = (r: Registro | undefined, alvo: number, folga = 3) => Math.abs((r?.kcal ?? -1) - alvo) <= folga;

export const CASOS: Caso[] = [
  { frase: 'peso 74,5', confere: r => r?.peso === 74.5 },
  { frase: 'pesei 82.4 hoje', confere: r => r?.peso === 82.4 },
  { frase: 'hoje deu 1800 kcal', confere: r => r?.kcal === 1800 },
  { frase: 'comi 650 kcal de lanche', confere: r => r?.kcal === 650 },
  { frase: 'tomei uma coca', confere: r => kcalPerto(r, 80) },
  { frase: 'comi 2 laranjas', confere: r => kcalPerto(r, 132) },
  { frase: 'comi uma banana e uma maçã', confere: r => r?.itens?.length === 2 },
  { frase: 'comi 200g de peito de frango grelhado', confere: r => kcalPerto(r, 318) },
  { frase: 'bebi 2 latas de cerveja', confere: r => kcalPerto(r, 285) },
];

export const LACUNAS: Caso[] = [
  {
    frase: 'almocei 130 g de arroz, 100 de carne e 60 de batata',
    nota: '"60 de batata" vira 60 unidades (8,4 kg, 4.334 kcal) e a carne some. Esperado: ~167 + 194 + ~50 kcal, 3 itens.',
    confere: r => (r?.itens?.length ?? 0) === 3 && (r?.kcal ?? 99999) < 600,
  },
  {
    frase: 'café foi 1 pão francês, 2 ovos e uma fatia de mussarela',
    nota: 'Não entendida pelas regras (com IA o README mostra funcionando). Esperado: 3 itens.',
    confere: r => (r?.itens?.length ?? 0) === 3,
  },
  {
    frase: 'tomei um copo de leite',
    nota: '"leite" é adivinhado como "Leite, de cabra". Esperado: leite de vaca.',
    confere: (_r, m) => !m.join(' ').toLowerCase().includes('cabra'),
  },
  {
    frase: 'comi 2 fatias de pão de forma',
    nota: '"pão de forma" é adivinhado como "Pão, aveia, forma". Esperado: pão de forma comum.',
    confere: (_r, m) => !m.join(' ').toLowerCase().includes('aveia'),
  },
  {
    frase: 'treinei perna',
    nota: 'Treino ainda não existe no modelo (Fase 1 do ROADMAP). Esperado: dia marcado como treinado.',
    confere: r => !!r && 'treino' in r,
  },
  {
    frase: 'fui na academia hoje',
    nota: 'Idem: treino sem detalhe.',
    confere: r => !!r && 'treino' in r,
  },
];

async function rodar(frase: string) {
  const armazem = new ArmazemMemoria();
  const resposta = await conversar(frase, armazem, { hoje: HOJE, memoria: {} });
  const registro = (await armazem.listar()).find(r => r.data === HOJE);
  return { registro, mensagens: resposta.mensagens };
}

describe('régua: o que a Natty já acerta', () => {
  for (const c of CASOS) {
    it(c.frase, async () => {
      const { registro, mensagens } = await rodar(c.frase);
      expect(c.confere(registro, mensagens), JSON.stringify({ registro, mensagens })).toBe(true);
    });
  }
});

describe('régua: lacunas conhecidas (viram CASOS quando passarem)', () => {
  for (const c of LACUNAS) {
    it.fails(c.frase, async () => {
      const { registro, mensagens } = await rodar(c.frase);
      expect(c.confere(registro, mensagens), c.nota).toBe(true);
    });
  }
});
