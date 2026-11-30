// Testes sem rede e sem dados reais: todos os números abaixo são inventados.
import { describe, expect, it } from 'vitest';
import {
  ArmazemMemoria, abertura, conversar, dadosDeExemplo, exportarCSV, importarCSV, interpretar, lerData, lerNumero,
  resumo, serie, sequencia, somarDias, sugerirKcal, validarMetas, aplicar,
} from './index.ts';

const fixo = () => 0;

describe('números e datas', () => {
  it('lê decimal brasileiro e americano', () => {
    expect(lerNumero('82,4')).toBe(82.4);
    expect(lerNumero('82.4')).toBe(82.4);
    expect(lerNumero('1.950')).toBe(1950);
    expect(lerNumero('1.950,5')).toBe(1950.5);
    expect(lerNumero('2,000.0')).toBe(2000);
    expect(lerNumero('1600.0')).toBe(1600);
    expect(lerNumero('')).toBeNull();
  });
  it('lê vários formatos de data e recusa datas impossíveis', () => {
    expect(lerData('2026-06-09')).toBe('2026-06-09');
    expect(lerData('09/06/2026')).toBe('2026-06-09');
    expect(lerData('9/6/26')).toBe('2026-06-09');
    expect(lerData('31/02/2026')).toBeNull();
    expect(somarDias('2026-02-28', 1)).toBe('2026-03-01');
  });
});

const CSV_FICTICIO = `Data,Calorias,Peso,Notas,Calorias_Avg7d,Peso_Avg7d
2026-01-01,2000.0,90.0,,2000.0,90.0
2026-01-02,1800.0,89.6,"Treino, depois jantar",1900.0,89.8
2026-01-03,,89.8,(peso estimado),1900.0,89.8
2026-01-04,2600.0,,Festa,2133.3,89.8
xx/yy,1,2,,
2026-01-05,1900.0,89.2,,2075.0,89.65
2026-01-05,1950.0,89.1,corrigido,2085.0,89.62
`;

describe('importação de CSV', () => {
  const r = importarCSV(CSV_FICTICIO);
  it('detecta colunas pelo nome e ignora as de média', () => {
    expect(r.mapeamento).toEqual({ data: 0, kcal: 1, peso: 2, nota: 3 });
  });
  it('importa, ignora linha ruim com motivo e resolve duplicada', () => {
    expect(r.registros).toHaveLength(5);
    expect(r.ignoradas).toHaveLength(1);
    expect(r.ignoradas[0]!.motivo).toMatch(/Data inválida/);
    expect(r.duplicadas).toEqual(['2026-01-05']);
    expect(r.registros.at(-1)).toMatchObject({ data: '2026-01-05', peso: 89.1, kcal: 1950 });
  });
  it('marca peso estimado e mantém vírgula dentro de aspas', () => {
    expect(r.registros[2]!.pesoEstimado).toBe(true);
    expect(r.registros[1]!.nota).toBe('Treino, depois jantar');
  });
  it('aceita ponto e vírgula, data brasileira e cabeçalho em inglês', () => {
    const x = importarCSV('date;weight;kcal\n01/02/2026;80,5;1.900\n');
    expect(x.registros).toEqual([{ data: '2026-02-01', peso: 80.5, kcal: 1900 }]);
  });
  it('exportar e importar de volta dá o mesmo resultado (idempotente)', () => {
    const volta = importarCSV(exportarCSV(r.registros));
    expect(volta.registros).toEqual(r.registros);
  });
});

describe('cálculos', () => {
  const regs = importarCSV(CSV_FICTICIO).registros;
  it('média de 7 dias corridos, ignorando dias sem pesagem', () => {
    const s = serie(regs, '2026-01-05');
    expect(s.map(d => d.media7 && Math.round(d.media7 * 100) / 100)).toEqual([90, 89.8, 89.8, 89.8, 89.63]);
  });
  it('a média esquece pesagens com mais de 7 dias', () => {
    const s = serie([{ data: '2026-01-01', peso: 100 }, { data: '2026-01-08', peso: 80 }], '2026-01-08');
    expect(s.at(-1)!.media7).toBe(80);
  });
  it('sequência não quebra se hoje ainda está vazio', () => {
    expect(sequencia(serie(regs, '2026-01-06'))).toBe(5);
    expect(sequencia(serie(regs, '2026-01-07'))).toBe(0);
  });
  it('resumo com dados de exemplo tem tendência de queda, projeção e gasto', () => {
    const r = resumo(dadosDeExemplo('2026-11-30'), { metaPeso: 75, metaKcal: 1900 }, '2026-11-30');
    expect(r.tendencia!.kgPorSemana).toBeLessThan(0);
    expect(r.projecao!.data > '2026-11-30').toBe(true);
    expect(r.projecao!.otimista <= r.projecao!.data && r.projecao!.data <= r.projecao!.cautelosa).toBe(true);
    expect(r.gasto!.kcal).toBeGreaterThan(r.gasto!.ingestaoMedia);
    expect(r.progresso).toBeGreaterThan(0);
  });
  it('sem projeção quando o ritmo vai para o lado contrário da meta', () => {
    const sobe = Array.from({ length: 30 }, (_, i) => ({ data: somarDias('2026-01-01', i), peso: 80 + i * 0.05 }));
    expect(resumo(sobe, { metaPeso: 75 }, '2026-01-30').projecao).toBeNull();
  });
});

describe('metas seguras', () => {
  it('recusa ritmo extremo, calorias abaixo do piso e peso-alvo abaixo do saudável', () => {
    const p = validarMetas({ metaPeso: 45, ritmoSemanal: 2, metaKcal: 900 }, { pesoAtual: 80, alturaCm: 175, sexo: 'masculino' });
    expect(p.map(x => x.campo).sort()).toEqual(['metaKcal', 'metaPeso', 'ritmoSemanal']);
    expect(p.find(x => x.campo === 'ritmoSemanal')!.sugestao).toBe(0.8);
  });
  it('aceita meta razoável', () => {
    expect(validarMetas({ metaPeso: 72, ritmoSemanal: 0.5, metaKcal: 1900 }, { pesoAtual: 80, alturaCm: 175 })).toEqual([]);
  });
  it('sugestão de kcal respeita o piso', () => {
    expect(sugerirKcal(2500, 0.5)).toBe(1950);
    expect(sugerirKcal(1600, 1, 'masculino')).toBe(1500);
  });
});

describe('parser', () => {
  const H = '2026-11-30';
  it('entende peso e calorias', () => {
    expect(interpretar('peso 82,4', H)).toEqual([{ tipo: 'peso', kg: 82.4, data: H }]);
    expect(interpretar('82.4 kg', H)).toEqual([{ tipo: 'peso', kg: 82.4, data: H }]);
    expect(interpretar('comi 650 kcal arroz e frango', H)).toEqual([{ tipo: 'kcal', kcal: 650, data: H, modo: 'somar', descricao: 'arroz e frango' }]);
    expect(interpretar('hoje deu 1.900 kcal', H)).toEqual([{ tipo: 'kcal', kcal: 1900, data: H, modo: 'definir' }]);
    expect(interpretar('ontem comi 500 kcal de pão', H)).toEqual([{ tipo: 'kcal', kcal: 500, data: '2026-11-29', modo: 'somar', descricao: 'pão' }]);
    expect(interpretar('peso 74,9 dia 28/11', H)[0]).toEqual({ tipo: 'peso', kg: 74.9, data: '2026-11-28' });
  });
  it('entende duas coisas na mesma frase', () => {
    expect(interpretar('peso 82,4 e comi 600 kcal', H).map(i => i.tipo)).toEqual(['peso', 'kcal']);
  });
  it('desvia de assunto médico e acolhe sofrimento', () => {
    expect(interpretar('posso tomar remédio pra emagrecer?', H)).toEqual([{ tipo: 'medico' }]);
    expect(interpretar('quero passar fome até sábado', H)).toEqual([{ tipo: 'cuidado' }]);
  });
  it('outras intenções', () => {
    expect(interpretar('como estou?', H)).toEqual([{ tipo: 'resumo' }]);
    expect(interpretar('salva um backup', H)).toEqual([{ tipo: 'backup' }]);
    expect(interpretar('blá', H)).toEqual([{ tipo: 'desconhecido' }]);
  });
});

describe('conversa', () => {
  const H = '2026-11-30';
  it('registra peso, soma calorias e usa o tratamento configurado', async () => {
    const a = new ArmazemMemoria([], { tratamento: 'comandante', metaKcal: 2000 });
    const r1 = await conversar('peso 82,4', a, { hoje: H, sorteio: fixo });
    expect(r1.mensagens[0]).toMatch(/^Registrado, comandante: \*\*82,4 kg\*\*/);
    await conversar('comi 650 kcal arroz e frango', a, { hoje: H, sorteio: fixo });
    const r3 = await conversar('comi 400 kcal lanche', a, { hoje: H, sorteio: fixo });
    expect(r3.mensagens[0]).toMatch(/Hoje somam \*\*1\.050\*\*/);
    const [reg] = await a.listar();
    expect(reg).toMatchObject({ data: H, peso: 82.4, kcal: 1050, nota: 'arroz e frango (650); lanche (400)' });
  });
  it('não registra peso absurdo comparado ao histórico', async () => {
    const a = new ArmazemMemoria(dadosDeExemplo(H));
    const r = await conversar('peso 30', a, { hoje: H });
    expect(r.acoes).toEqual([]);
  });
  it('nunca comenta corpo ou comida de forma negativa', async () => {
    const a = new ArmazemMemoria(dadosDeExemplo(H), { metaKcal: 1500 });
    for (let i = 0; i < 10; i++) {
      const r = await conversar('comi 3000 kcal', a, { hoje: H, sorteio: () => i / 10 });
      expect(r.mensagens.join(' ')).not.toMatch(/gord|feio|nojo|vergonha|exagero|guloso|porcaria|lixo/i);
    }
  });
  it('cobra constância quando some', () => {
    const regs = [{ data: '2026-11-20', peso: 80 }, { data: '2026-11-25', peso: 79.8, kcal: 1800 }];
    const s = resumo(regs, {}, H);
    expect(abertura(s, { tratamento: 'mestre' } as never)[0]).toMatch(/^Mestre, faz 5 dias/);
  });
  it('tratamento vira maiúsculo no começo da frase', () => {
    expect(aplicar('{t}, oi. Tudo bem, {t}?', 'chefe')).toBe('Chefe, oi. Tudo bem, chefe?');
  });
});
