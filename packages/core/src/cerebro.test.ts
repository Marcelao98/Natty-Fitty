// Cérebro: fila agnóstica de modelos + cliente do Benjamim, testados com um Benjamim falso (sem rede).
import { describe, expect, it } from 'vitest';
import {
  ArmazemMemoria, CerebroBenjamim, ConexaoBenjamim, FilaDeCerebros, conversar, lerResposta, montarPrompt, resumo,
  type Cerebro, type FabricaWS,
} from './index.ts';

const H = '2026-11-30';
const json = (o: unknown) => JSON.stringify(o);
const cerebroFixo = (id: string, resposta: string | Error): Cerebro => ({
  id, nome: id.toUpperCase(),
  async pensar() { if (resposta instanceof Error) throw resposta; return resposta; },
});

describe('lerResposta', () => {
  it('aceita JSON cercado de texto e valida as ações', () => {
    const r = lerResposta('```json\n' + json({ fala: 'Anotei.', acoes: [
      { tipo: 'refeicao', itens: [{ alimento: 'arroz', quantidade: 4, unidade: 'colher de sopa' }, { alimento: '' }, { alimento: 'feijão' }] },
      { tipo: 'peso', kg: 500 },
      { tipo: 'peso', kg: 74.46, data: '2030-01-01' },
      { tipo: 'apagar_tudo' },
    ] }) + '\n```', H);
    expect(r.fala).toBe('Anotei.');
    expect(r.acoes).toEqual([
      { tipo: 'refeicao', itens: [{ alimento: 'arroz', quantidade: 4, unidade: 'colher de sopa' }, { alimento: 'feijão' }], data: undefined },
      { tipo: 'peso', kg: 74.5, data: undefined },
    ]);
  });
  it('recusa resposta sem JSON ou sem fala', () => {
    expect(() => lerResposta('Claude usage limit reached', H)).toThrow();
    expect(() => lerResposta(json({ acoes: [] }), H)).toThrow();
  });
});

describe('fila de cérebros', () => {
  it('pula quem falha e coloca de castigo', async () => {
    let agora = 0;
    const fila = new FilaDeCerebros([
      cerebroFixo('claude', new Error('usage limit')),
      cerebroFixo('codex', 'sem json aqui'),
      cerebroFixo('opencode', json({ fala: 'Oi, mestre.', acoes: [] })),
    ], { castigoMs: 1000, agora: () => agora });
    const r = await fila.pensar('x', H);
    expect(r.cerebro.id).toBe('opencode');
    expect(r.pulados.map(p => p.cerebro.id)).toEqual(['claude', 'codex']);
    expect(fila.disponiveis().map(c => c.id)).toEqual(['opencode']);
    agora = 2000;
    expect(fila.disponiveis()).toHaveLength(3);
  });
  it('erro quando ninguém responde', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('a', new Error('x'))]);
    await expect(fila.pensar('x', H)).rejects.toThrow(/nenhum cérebro/);
  });
});

describe('conversa com cérebro', () => {
  it('segurança fica com as regras (não chama o cérebro); o resto vai para a IA, até "peso 80"', async () => {
    let chamadas = 0;
    const fila = new FilaDeCerebros([{ id: 'c', nome: 'C', async pensar() { chamadas++; return json({ fala: 'Anotado.', acoes: [{ tipo: 'peso', kg: 80 }] }); } }]);
    const a = new ArmazemMemoria();
    await conversar('posso tomar remédio?', a, { hoje: H, cerebro: fila });
    await conversar('me sinto culpado por comer', a, { hoje: H, cerebro: fila });
    expect(chamadas).toBe(0);
    await conversar('peso 80', a, { hoje: H, cerebro: fila });
    expect(chamadas).toBe(1);
    expect((await a.listar())[0]).toMatchObject({ peso: 80 });
  });
  it('trava de número: gramas, kg e ml não valem como calorias', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('c', json({ fala: 'Ok.', acoes: [{ tipo: 'kcal', kcal: 130, descricao: 'arroz' }] }))]);
    const a = new ArmazemMemoria();
    const r = await conversar('comi 130 g de arroz', a, { hoje: H, cerebro: fila });
    expect(await a.listar()).toEqual([]);
    expect(r.mensagens.join(' ')).toMatch(/Não lancei 130 kcal/);
  });
  it('trava de número: vários valores de calorias na mesma frase passam', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('c', json({ fala: 'Ok.', acoes: [
      { tipo: 'kcal', kcal: 500, descricao: 'almoço' }, { tipo: 'kcal', kcal: 300, descricao: 'lanche' }, { tipo: 'kcal', kcal: 700, descricao: 'jantar' },
    ] }))]);
    const a = new ArmazemMemoria();
    await conversar('foram 500 no almoço, 300 no lanche e 700 kcal no jantar', a, { hoje: H, cerebro: fila });
    expect((await a.listar())[0]!.kcal).toBe(1500);
  });
  it('frase livre vai para o cérebro, mas as calorias vêm da TACO', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('claude', json({ fala: 'Anotado, {t}.', acoes: [
      { tipo: 'refeicao', itens: [{ alimento: 'frango', quantidade: 150, unidade: 'g' }] },
      { tipo: 'kcal', kcal: 900, descricao: 'chute do modelo' },
    ] }))]);
    const a = new ArmazemMemoria([], { metaKcal: 2000, tratamento: 'chefe' });
    const r = await conversar('o rango de hoje foi 150 g de peito de frango', a, { hoje: H, cerebro: fila });
    expect(r.cerebro).toEqual({ id: 'claude', nome: 'CLAUDE' });
    expect(r.mensagens[0]).toBe('Anotado, chefe.');
    const [reg] = await a.listar();
    expect(reg!.kcal).toBe(239); // 150 g × 159,2 kcal/100 g (TACO); os 900 kcal inventados foram ignorados
    expect(reg!.itens?.[0]).toMatchObject({ nome: 'Frango, peito, sem pele, grelhado', gramas: 150, fonte: 'TACO' });
  });
  it('kcal do cérebro só entra se a pessoa disse o número', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('c', json({ fala: 'Ok.', acoes: [{ tipo: 'kcal', kcal: 450 }] }))]);
    const a = new ArmazemMemoria();
    await conversar('o lanche da tarde deu 450 calorias', a, { hoje: H, cerebro: fila });
    expect((await a.listar())[0]?.kcal).toBe(450);
  });
  it('sem cérebro disponível, volta para as regras e avisa', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('claude', new Error('limit'))]);
    const r = await conversar('o rango foi bom hoje', new ArmazemMemoria(), { hoje: H, cerebro: fila });
    expect(r.cerebro).toBeUndefined();
    expect(r.pulados?.[0]?.id).toBe('claude');
    expect(r.mensagens[0]).toMatch(/cérebro está sem resposta/);
  });
  it('"consultar": a IA pergunta à TACO e responde com os números dela', async () => {
    const prompts: string[] = [];
    const respostas = [
      json({ fala: 'Vou ver.', acoes: [{ tipo: 'consultar', itens: [{ alimento: 'banana', quantidade: 1, unidade: 'unidade' }] }] }),
      json({ fala: 'Uma banana prata tem 74 kcal, {t}.', acoes: [] }),
    ];
    const fila = new FilaDeCerebros([{ id: 'c', nome: 'C', async pensar(p: string) { prompts.push(p); return respostas.shift()!; } }]);
    const a = new ArmazemMemoria();
    const r = await conversar('quantas calorias tem uma banana?', a, { hoje: H, cerebro: fila });
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toMatch(/Resultado da consulta à TACO[\s\S]*Banana, prata, crua — 75 g = 74 kcal/);
    expect(r.mensagens).toEqual(['Uma banana prata tem 74 kcal, mestre.']);
    expect(await a.listar()).toEqual([]);
  });
  it('com IA ligada, a refeição também passa por ela (e a conta continua da TACO)', async () => {
    let chamou = 0;
    const fila = new FilaDeCerebros([{ id: 'c', nome: 'C', async pensar() { chamou++; return json({ fala: 'Anotei.', acoes: [{ tipo: 'refeicao', itens: [{ alimento: 'coca', quantidade: 1, unidade: 'lata' }] }] }); } }]);
    const a = new ArmazemMemoria();
    await conversar('tomei uma coca lata', a, { hoje: H, cerebro: fila });
    expect(chamou).toBe(1);
    expect((await a.listar())[0]?.kcal).toBe(117);
  });
  it('se a IA cair, a refeição segue pelas regras', async () => {
    const fila = new FilaDeCerebros([cerebroFixo('x', new Error('limite'))]);
    const a = new ArmazemMemoria();
    await conversar('tomei uma coca lata', a, { hoje: H, cerebro: fila });
    expect((await a.listar())[0]?.kcal).toBe(117);
  });
  it('prompt leva contexto, regras e histórico', () => {
    const p = montarPrompt('oi', { perfil: { tratamento: 'mestre', tema: 'natty', configurado: true, criadoEm: H, metaKcal: 1900 }, resumo: resumo([{ data: H, peso: 80, kcal: 500 }], {}, H), hoje: H, historico: [{ de: 'voce', texto: 'antes' }] });
    expect(p).toMatch(/Nunca humilhe/);
    expect(p).toMatch(/500 kcal de uma meta de 1900/);
    expect(p).toMatch(/Pessoa: antes/);
  });

  // O caso real: 3 lançamentos antigos de 170 kcal sem detalhe + o almoço registrado em dobro por engano.
  const diaBagunçado = () => {
    const a = new ArmazemMemoria();
    const item = (nome: string, kcal: number) => ({ nome, gramas: 100, kcal, fonte: 'TACO' as const });
    void a.salvar({ data: H, kcal: 510 + 167 + 167 + 132, nota: 'amendoim', itens: [item('Arroz, tipo 1, cozido', 167), item('Arroz, tipo 1, cozido', 167), item('Laranja, pêra, crua', 132)] });
    return a;
  };

  it('a IA vê o que já foi registrado hoje, numerado', async () => {
    const prompts: string[] = [];
    const fila = new FilaDeCerebros([{ id: 'c', nome: 'C', async pensar(p: string) { prompts.push(p); return json({ fala: 'Certo.', acoes: [] }); } }]);
    await conversar('o que tem hoje?', diaBagunçado(), { hoje: H, cerebro: fila });
    expect(prompts[0]).toMatch(/1\. Arroz, tipo 1, cozido: 167 kcal/);
    expect(prompts[0]).toMatch(/4\. calorias lançadas sem detalhe \(anotação: amendoim\): 510 kcal/);
  });

  it('"remover" apaga de verdade, inclusive o total antigo sem detalhe', async () => {
    const a = diaBagunçado();
    const fila = new FilaDeCerebros([cerebroFixo('c', json({ fala: 'Apaguei o repetido e o amendoim.', acoes: [{ tipo: 'remover', numeros: [2, 4, 99] }] }))]);
    const r = await conversar('registrou o arroz duas vezes e esse amendoim tá errado', a, { hoje: H, cerebro: fila });
    const dia = (await a.listar())[0]!;
    expect(dia.kcal).toBe(167 + 132);
    expect(dia.itens!.map(i => i.nome)).toEqual(['Arroz, tipo 1, cozido', 'Laranja, pêra, crua']);
    expect(r.mensagens.join('\n')).toMatch(/Apaguei[\s\S]*510 kcal[\s\S]*Não achei: 99[\s\S]*Hoje: \*\*299 kcal/);
  });

  it('almoço e jantar com a mesma dúvida: o certo entra na hora, uma pergunta só, e o "sim" vale para os dois', async () => {
    const a = new ArmazemMemoria();
    const memoria = {};
    const almoco = [{ alimento: 'arroz', quantidade: 130, unidade: 'g' }, { alimento: 'bife de alcatra', quantidade: 100, unidade: 'g' }];
    const fila = new FilaDeCerebros([cerebroFixo('c', json({ fala: 'Anotado.', acoes: [{ tipo: 'refeicao', itens: almoco }, { tipo: 'refeicao', itens: almoco }] }))]);
    const r1 = await conversar('almoço 130 g de arroz e 100 de alcatra, jantar igual', a, { hoje: H, cerebro: fila, memoria });
    expect(r1.mensagens.join('\n').match(/É isso\?/g)).toHaveLength(1);
    expect((await a.listar())[0]!.itens?.map(i => i.nome)).toEqual(['Arroz, tipo 1, cozido', 'Arroz, tipo 1, cozido']);
    await conversar('sim', a, { hoje: H, cerebro: fila, memoria });
    expect((await a.listar())[0]!.itens?.filter(i => /alcatra/.test(i.nome))).toHaveLength(2);
    expect(memoria).toEqual({});
  });

  it('calorias informadas viram item (dá para apagar) e o app avisa o que recusou', async () => {
    const a = new ArmazemMemoria();
    const fila = new FilaDeCerebros([cerebroFixo('c', json({ fala: 'Anotado.', acoes: [
      { tipo: 'kcal', kcal: 300, descricao: 'biscoito frito', modo: 'somar' },
      { tipo: 'kcal', kcal: 170, descricao: 'amendoim', modo: 'somar' },
    ] }))]);
    const r = await conversar('adiciona 300 calorias de biscoito frito e um punhado de amendoim', a, { hoje: H, cerebro: fila });
    const dia = (await a.listar())[0]!;
    expect(dia.kcal).toBe(300);
    expect(dia.itens).toEqual([{ nome: 'biscoito frito', gramas: 0, kcal: 300, medida: 'valor informado', fonte: 'pessoa' }]);
    expect(r.mensagens.join('\n')).toMatch(/Não lancei 170 kcal \(amendoim\)/);
  });
});

// ---------- Benjamim falso ----------
type Roteiro = (m: Record<string, unknown>, responder: (x: unknown) => void) => void;
function benjamimFalso(roteiro: Roteiro, enviados: Record<string, unknown>[] = []): FabricaWS {
  return class {
    onopen: ((e: unknown) => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onclose: ((e: unknown) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    readyState = 1;
    constructor(_url: string) { setTimeout(() => this.onopen?.({}), 0); }
    send(d: string) {
      const m = JSON.parse(d);
      enviados.push(m);
      const responder = (x: unknown) => setTimeout(() => this.onmessage?.({ data: JSON.stringify(x) }), 0);
      if (m.type === 'hello') return responder(m.token === 'certo' ? { type: 'hello.ok', serverVersion: '0.1', protocolVersion: 1 } : { type: 'hello.denied', reason: 'bad token' });
      roteiro(m, responder);
    }
    close() { setTimeout(() => this.onclose?.({}), 0); }
  };
}

describe('cérebro Benjamim', () => {
  const evento = (event: Record<string, unknown>) => ({ type: 'event', event });

  it('cria sessão, manda o prompt, junta o texto e recusa ferramentas', async () => {
    const enviados: Record<string, unknown>[] = [];
    const WS = benjamimFalso((m, r) => {
      if (m.type === 'session.create') r({ type: 'session.created', reqId: m.reqId, sessionId: 's1', agentId: m.agentId });
      if (m.type === 'prompt.send') {
        r(evento({ type: 'permission_request', sessionId: 's1', requestId: 'p1', title: 'ler arquivo', options: [{ optionId: 'ok', name: 'Permitir', kind: 'allow_once' }, { optionId: 'nao', name: 'Recusar', kind: 'reject_once' }] }));
        r(evento({ type: 'message_delta', sessionId: 's1', messageId: 'm1', text: '{"fala": "Oi' }));
        r(evento({ type: 'message_delta', sessionId: 's1', messageId: 'm1', text: ', mestre.", "acoes": []}' }));
        r(evento({ type: 'turn_end', sessionId: 's1', stopReason: 'end_turn' }));
      }
    }, enviados);
    const c = new CerebroBenjamim(new ConexaoBenjamim({ url: 'http://127.0.0.1:7777', token: 'certo', WebSocket: WS }), { id: 'claude', label: 'Claude Code' }, { pasta: '/tmp/natty' });
    const txt = await c.pensar('oi');
    expect(lerResposta(txt, H).fala).toBe('Oi, mestre.');
    expect(enviados.find(m => m.type === 'session.create')).toMatchObject({ agentId: 'claude', cwd: '/tmp/natty' });
    expect(enviados.find(m => m.type === 'permission.respond')).toMatchObject({ requestId: 'p1', optionId: 'nao' });
  });

  it('erro do agente (ex.: limite de uso) rejeita para a fila seguir', async () => {
    const WS = benjamimFalso((m, r) => {
      if (m.type === 'session.create') r({ type: 'session.created', reqId: m.reqId, sessionId: 's1', agentId: m.agentId });
      if (m.type === 'prompt.send') {
        r(evento({ type: 'error', sessionId: 's1', code: 'agent_error', message: 'usage limit reached' }));
        r(evento({ type: 'turn_end', sessionId: 's1', stopReason: 'end_turn' }));
      }
    });
    const c = new CerebroBenjamim(new ConexaoBenjamim({ url: 'http://127.0.0.1:7777', token: 'certo', WebSocket: WS }), { id: 'claude', label: 'Claude' }, { pasta: '/tmp' });
    await expect(c.pensar('oi')).rejects.toThrow(/usage limit/);
  });

  it('token errado vira erro claro', async () => {
    const con = new ConexaoBenjamim({ url: 'http://127.0.0.1:7777', token: 'errado', WebSocket: benjamimFalso(() => {}) });
    await expect(con.conectar()).rejects.toThrow(/recusou/);
  });

  it('lista os agentes', async () => {
    const WS = benjamimFalso((m, r) => {
      if (m.type === 'agents.list') r({ type: 'agents', reqId: m.reqId, agents: [{ id: 'codex', label: 'Codex', status: 'ready' }] });
    });
    const con = new ConexaoBenjamim({ url: 'http://127.0.0.1:7777', token: 'certo', WebSocket: WS });
    expect(await con.agentes()).toEqual([{ id: 'codex', label: 'Codex', status: 'ready', modelos: undefined }]);
  });
});
