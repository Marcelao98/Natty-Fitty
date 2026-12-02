// Fase 2: o modelo consulta (só leitura) antes de responder; o app continua sendo quem calcula e grava.
import { describe, expect, it } from 'vitest';
import {
  ArmazemMemoria, FilaDeCerebros, conversar, executarFerramenta, executarFerramentas, instrucoesCerebro, lerResposta, montarPrompt, resumo,
  type Cerebro, type Registro,
} from './index.ts';

const H = '2026-11-30';
const json = (o: unknown) => JSON.stringify(o);

/** Cérebro de mentira que responde em sequência e guarda os prompts que recebeu. */
function roteiro(...respostas: (unknown | Error)[]) {
  const prompts: string[] = [];
  let i = 0;
  const cerebro: Cerebro = {
    id: 'ia', nome: 'IA',
    async pensar(prompt) {
      prompts.push(prompt);
      const r = respostas[Math.min(i++, respostas.length - 1)];
      if (r instanceof Error) throw r;
      return typeof r === 'string' ? r : json(r);
    },
  };
  return { fila: new FilaDeCerebros([cerebro]), prompts, chamadas: () => i };
}

const diaCheio = (): Registro[] => [
  { data: '2026-11-28', peso: 80.5, kcal: 2000, treino: { feito: true, grupo: 'peito' } },
  { data: '2026-11-29', peso: 80.2, kcal: 1800 },
  { data: H, kcal: 167, itens: [{ nome: 'Arroz, tipo 1, cozido', gramas: 130, kcal: 167, proteina: 3.3, carb: 36.5, gord: 0.3, fibra: 2.1, medida: '130 g', fonte: 'TACO', tacoId: 3, refeicao: 'almoco' }] },
];

describe('lerResposta com ferramentas, treino e id', () => {
  it('aceita consulta sem fala e ignora ações junto (consulta primeiro)', () => {
    const r = lerResposta(json({ ferramentas: [{ nome: 'buscar_alimento', args: { consulta: 'leite' } }], acoes: [{ tipo: 'peso', kg: 80 }] }), H);
    expect(r.ferramentas).toEqual([{ nome: 'buscar_alimento', args: { consulta: 'leite' } }]);
    expect(r.acoes).toEqual([]);
    expect(r.fala).toBe('');
  });
  it('descarta ferramenta desconhecida, args malformados e limita a 5', () => {
    const r = lerResposta(json({ ferramentas: [
      { nome: 'apagar_tudo', args: {} }, { nome: 'ver_dia', args: 'x' }, { nome: 'ver_dia' },
      ...Array.from({ length: 9 }, () => ({ nome: 'ver_historico', args: { dias: 3 } })),
    ] }), H);
    expect(r.ferramentas!.length).toBe(5);
    expect(r.ferramentas!.every(c => ['ver_dia', 'ver_historico'].includes(c.nome))).toBe(true);
    expect(r.ferramentas![0]).toEqual({ nome: 'ver_dia', args: {} });
  });
  it('ferramenta inválida e sem fala continua sendo erro', () => {
    expect(() => lerResposta(json({ ferramentas: [{ nome: 'rm_rf' }] }), H)).toThrow(/sem fala/);
  });
  it('treino, refeição dita e id do alimento', () => {
    const r = lerResposta(json({ fala: 'Anotado.', acoes: [
      { tipo: 'treino', grupo: ' perna ', data: '2026-11-29' }, { tipo: 'treino' },
      { tipo: 'refeicao', refeicao: 'almoco', itens: [{ alimento: 'leite', id: 463, quantidade: 1, unidade: 'copo' }, { alimento: 'x', id: -4 }, { alimento: 'y', id: 1.5 }] },
      { tipo: 'refeicao', refeicao: 'brunch', itens: [{ alimento: 'pão' }] },
    ] }), H);
    expect(r.acoes[0]).toEqual({ tipo: 'treino', data: '2026-11-29', grupo: 'perna' });
    expect(r.acoes[1]).toEqual({ tipo: 'treino', data: undefined });
    expect(r.acoes[2]).toMatchObject({ tipo: 'refeicao', refeicao: 'almoco', itens: [{ alimento: 'leite', id: 463 }, { alimento: 'x' }, { alimento: 'y' }] });
    expect((r.acoes[2] as any).itens[1].id).toBeUndefined();
    expect((r.acoes[2] as any).itens[2].id).toBeUndefined();
    expect((r.acoes[3] as any).refeicao).toBeUndefined(); // refeição inventada é ignorada
  });
  it('a fala pode ter mais de 5 frases (limite de tamanho só contra lixo)', () => {
    const fala = Array.from({ length: 12 }, (_, i) => `Frase número ${i + 1}.`).join(' ');
    expect(lerResposta(json({ fala, acoes: [] }), H).fala).toBe(fala);
  });
});

describe('ferramentas de leitura', () => {
  const ctx = (regs = diaCheio()) => ({ regs, hoje: H });
  it('buscar_alimento lista candidatos com id, macros e medidas, marcando o que é outro produto', () => {
    const t = executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 'pão de forma' } }, ctx());
    expect(t).toMatch(/id \d+ · Pão, trigo, forma, integral · [\d.]+ kcal\/100 g · P [\d.]+ C [\d.]+ G [\d.]+ g/);
    expect(t).toMatch(/id 1004 · Pão, de forma, branco · 266 kcal\/100 g[^\n]*← o que o app escolheria sozinho/);
    expect(t).toMatch(/Pão, trigo, forma, integral/);
    expect(t).toMatch(/medidas: .*fatia/);
  });
  it('buscar_alimento mostra de onde vem cada número e marca os produtos diferentes', () => {
    const t = executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 'leite' } }, ctx());
    expect(t).toMatch(/id 1001 · Leite, de vaca, integral, líquido · 61 kcal\/100 g[^\n]*← o que o app escolheria sozinho/);
    expect(t).toMatch(/id 1003 · Leite, de vaca, desnatado, líquido/);
    expect(t).toMatch(/Leite, de cabra[^\n]*\(outro produto/);
    expect(t).toMatch(/fonte USDA/); // os complementos dizem que não são da TACO
    expect(executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 'xyzzy' } }, ctx())).toMatch(/Nada parecido/);
  });
  it('ver_dia mostra macros, lançamentos numerados e treino', () => {
    const t = executarFerramenta({ nome: 'ver_dia', args: {} }, ctx());
    expect(t).toMatch(/Dia 2026-11-30: 167 kcal · P 3.3 g · C 36.5 g · G 0.3 g/);
    expect(t).toMatch(/1\. Arroz, tipo 1, cozido — 130 g: 167 kcal · P 3.3 C 36.5 G 0.3 · almoço/);
    expect(executarFerramenta({ nome: 'ver_dia', args: { data: '2026-11-28' } }, ctx())).toMatch(/treino \(peito\)/);
    expect(executarFerramenta({ nome: 'ver_dia', args: { data: '2026-01-01' } }, ctx())).toMatch(/nada registrado/);
  });
  it('ver_historico resume os dias, a média e os treinos', () => {
    const t = executarFerramenta({ nome: 'ver_historico', args: { dias: 7 } }, ctx());
    expect(t).toMatch(/3 com registro, média 1322 kcal/);
    expect(t).toMatch(/1 com treino/);
    expect(t).toMatch(/2026-11-28: peso 80.5 · 2000 kcal · treino peito/);
  });
  it('args estranhos nunca derrubam nem vazam: data inválida, tipos errados, valores enormes', () => {
    const c = ctx();
    expect(() => executarFerramenta({ nome: 'ver_dia', args: { data: '2099-01-01' } }, c)).not.toThrow();
    expect(executarFerramenta({ nome: 'ver_dia', args: { data: '2099-01-01' } }, c)).toMatch(/^Dia 2026-11-30/); // futuro cai em hoje
    expect(executarFerramenta({ nome: 'ver_dia', args: { data: { x: 1 } } }, c)).toMatch(/^Dia 2026-11-30/);
    expect(executarFerramenta({ nome: 'ver_historico', args: { dias: 99999 } }, c)).toMatch(/Últimos 60 dias/);
    expect(executarFerramenta({ nome: 'ver_historico', args: { dias: 'muitos' } }, c)).toMatch(/Últimos 14 dias/);
    expect(executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 123 } }, c)).toMatch(/Faltou a "consulta"/);
    expect(executarFerramenta({ nome: 'buscar_alimento', args: { consulta: 'a'.repeat(5000) } }, c).length).toBeLessThan(4000);
  });
  it('executa várias e rotula cada uma', () => {
    const t = executarFerramentas([{ nome: 'ver_dia', args: {} }, { nome: 'ver_historico', args: { dias: 3 } }], ctx());
    expect(t).toMatch(/### ver_dia\(\{\}\)[\s\S]*### ver_historico\(\{"dias":3\}\)/);
  });
});

describe('laço de consulta (o modelo pesquisa, o app calcula e grava)', () => {
  it('consulta o alimento, escolhe pelo id e o app calcula pela TACO', async () => {
    const { fila, prompts, chamadas } = roteiro(
      { ferramentas: [{ nome: 'buscar_alimento', args: { consulta: 'pão de forma' } }] },
      { fala: 'Anotado, {t}.', acoes: [{ tipo: 'refeicao', refeicao: 'cafe', itens: [{ alimento: 'pão de forma', id: 50, quantidade: 2, unidade: 'fatia' }] }] },
    );
    const a = new ArmazemMemoria();
    const r = await conversar('comi 2 fatias de pão de forma de manhã', a, { hoje: H, agora: new Date(2026, 10, 30, 20), cerebro: fila, memoria: {} });
    expect(chamadas()).toBe(2);
    expect(prompts[1]).toMatch(/Resultado das suas consultas[\s\S]*### buscar_alimento[\s\S]*id 52/);
    const [reg] = await a.listar();
    expect(reg!.itens![0]).toMatchObject({ tacoId: 50, nome: 'Pão, glúten, forma', refeicao: 'cafe', fonte: 'TACO' });
    expect(reg!.kcal).toBe(Math.round(reg!.itens![0]!.gramas * 2.53));
    expect(r.mensagens[0]).toBe('Anotado, mestre.');
  });
  it('várias rodadas: ver_dia e depois ver_historico, até responder', async () => {
    const { fila, prompts } = roteiro(
      { ferramentas: [{ nome: 'ver_dia', args: {} }] },
      { ferramentas: [{ nome: 'ver_historico', args: { dias: 7 } }] },
      { fala: 'Você está indo bem, {t}.', acoes: [] },
    );
    const a = new ArmazemMemoria(diaCheio());
    const r = await conversar('como está minha semana?', a, { hoje: H, cerebro: fila, memoria: {} });
    expect(prompts).toHaveLength(3);
    expect(prompts[2]).toMatch(/### ver_dia[\s\S]*### ver_historico/); // as consultas se acumulam
    expect(r.mensagens[0]).toBe('Você está indo bem, mestre.');
    expect(await a.listar()).toEqual(diaCheio().map(x => expect.objectContaining({ data: x.data })));
  });
  it('consultar nunca grava: um modelo que "consulta e escreve junto" não escreve na rodada de consulta', async () => {
    const { fila } = roteiro(
      { ferramentas: [{ nome: 'ver_dia', args: {} }], acoes: [{ tipo: 'peso', kg: 10 }, { tipo: 'kcal', kcal: 999 }] },
      { fala: 'Pronto.', acoes: [] },
    );
    const a = new ArmazemMemoria();
    await conversar('oi', a, { hoje: H, cerebro: fila, memoria: {} });
    expect(await a.listar()).toEqual([]);
  });
  it('modelo que não para de consultar: para depois de 4 rodadas e cai nas regras, sem gravar nada', async () => {
    const { fila, chamadas } = roteiro({ ferramentas: [{ nome: 'ver_dia', args: {} }] });
    const a = new ArmazemMemoria();
    const r = await conversar('bla bla bla', a, { hoje: H, cerebro: fila, memoria: {} });
    expect(chamadas()).toBe(5); // 1 inicial + 4 rodadas
    expect(await a.listar()).toEqual([]);
    expect(r.mensagens.join(' ')).toMatch(/sem resposta agora/);
  });
  it('o antigo "consultar" continua funcionando junto com as ferramentas novas', async () => {
    const { fila, prompts } = roteiro(
      { fala: 'Vou ver.', acoes: [{ tipo: 'consultar', itens: [{ alimento: 'banana', quantidade: 1, unidade: 'unidade' }] }] },
      { fala: 'Uma banana tem uns 74 kcal.', acoes: [] },
    );
    await conversar('quanto tem uma banana?', new ArmazemMemoria(), { hoje: H, cerebro: fila, memoria: {} });
    expect(prompts[1]).toMatch(/Banana, prata, crua — 75 g = 74 kcal/);
  });
  it('erro no meio do laço: cai nas regras e nada fica pela metade', async () => {
    const { fila } = roteiro({ ferramentas: [{ nome: 'ver_dia', args: {} }] }, new Error('usage limit'));
    const a = new ArmazemMemoria();
    const r = await conversar('peso 80,2', a, { hoje: H, cerebro: fila, memoria: {} });
    expect(r.cerebro).toBeUndefined();
    expect(r.pulados?.[0]?.erro).toMatch(/usage limit/);
    expect((await a.listar())[0]).toMatchObject({ peso: 80.2 }); // as regras ainda registram o peso
  });
});

describe('ações novas vindas do modelo', () => {
  it('treino pelo modelo, e treino junto de refeição', async () => {
    const { fila } = roteiro({ fala: 'Anotado.', acoes: [
      { tipo: 'treino', grupo: 'costas' },
      { tipo: 'refeicao', itens: [{ alimento: 'frango grelhado', quantidade: 150, unidade: 'g' }] },
    ] });
    const a = new ArmazemMemoria();
    await conversar('treinei costas e comi 150g de frango', a, { hoje: H, agora: new Date(2026, 10, 30, 13), cerebro: fila, memoria: {} });
    const [r] = await a.listar();
    expect(r!.treino).toEqual({ feito: true, grupo: 'costas' });
    expect(r!.itens![0]).toMatchObject({ refeicao: 'almoco', carb: 0 });
  });
  it('trava de número continua valendo com o modelo livre', async () => {
    const { fila } = roteiro({ fala: 'Anotado.', acoes: [{ tipo: 'kcal', kcal: 130, descricao: 'arroz' }] });
    const a = new ArmazemMemoria();
    const r = await conversar('comi 130 g de arroz', a, { hoje: H, cerebro: fila, memoria: {} });
    expect(await a.listar()).toEqual([]);
    expect(r.mensagens.join(' ')).toMatch(/Não lancei 130 kcal/);
  });
  it('id inexistente escolhido pelo modelo não quebra: usa a busca normal', async () => {
    const { fila } = roteiro({ fala: 'Anotado.', acoes: [{ tipo: 'refeicao', itens: [{ alimento: 'arroz', id: 99999, quantidade: 100, unidade: 'g' }] }] });
    const a = new ArmazemMemoria();
    await conversar('comi 100 g de arroz', a, { hoje: H, cerebro: fila, memoria: {} });
    expect((await a.listar())[0]!.itens![0]!.nome).toBe('Arroz, tipo 1, cozido');
  });
});

describe('o prompt não emburrece mais o modelo', () => {
  const p = instrucoesCerebro();
  it('sem as travas antigas', () => {
    expect(p).not.toMatch(/NÃO use ferramentas/);
    expect(p).not.toMatch(/no máximo 5 frases/);
    expect(p).not.toMatch(/não leia nem escreva arquivos/i);
  });
  it('ensina a consultar e a registrar treino, sem pedir séries', () => {
    expect(p).toMatch(/buscar_alimento/); expect(p).toMatch(/ver_dia/); expect(p).toMatch(/ver_historico/);
    expect(p).toMatch(/"tipo": "treino"/);
    expect(p).toMatch(/Nunca peça séries/);
    expect(p).toMatch(/NUNCA invente calorias/);
    expect(p).toMatch(/CVV 188/);
  });
  it('o contexto traz 30 dias, treino, macros e 12 mensagens', () => {
    const regs = diaCheio();
    const hist = Array.from({ length: 20 }, (_, i) => ({ de: 'voce' as const, texto: `mensagem ${i}` }));
    const prompt = montarPrompt('oi', {
      perfil: { tratamento: 'mestre', tema: 'natty', configurado: true, criadoEm: H, metaKcal: 2000 },
      resumo: resumo(regs, {}, H), hoje: H, historico: hist, registroHoje: regs[2],
    });
    expect(prompt).toMatch(/## Últimos 30 dias/);
    expect(prompt).toMatch(/2026-11-28: peso 80,5 · kcal 2000 · média7 [\d,]+ · treino/);
    expect(prompt).toMatch(/Treino: 1 nos últimos 7 dias, 1 nos últimos 30; último há 2 dias/);
    expect(prompt).toMatch(/Macros de hoje \(100% das calorias com detalhe\): proteína 3,3 g, carboidrato 36,5 g/);
    expect(prompt).toContain('mensagem 19');
    expect(prompt).toContain('mensagem 8');
    expect(prompt).not.toContain('mensagem 7\n');
  });
});
