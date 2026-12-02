// Armazém SQLite testado de verdade (node:sqlite), com o mesmo contrato do armazém em memória.
import { describe, expect, it } from 'vitest';
import {
  ArmazemMemoria, ArmazemSql, MIGRACOES_SQL, conversar, prepararBanco, totaisDoDia, type BancoSql, type Pacote, type Registro,
} from './index.ts';

async function banco(): Promise<BancoSql & { db: any }> {
  const { DatabaseSync } = (await import('node:sqlite' as string)) as any;
  const db = new DatabaseSync(':memory:');
  return {
    db,
    async executar(sql, p = []) { db.prepare(sql).run(...p); },
    async consultar(sql, p = []) { return db.prepare(sql).all(...p) as any; },
  };
}

const H = '2026-11-30';
const dia = (data: string, extra: Partial<Registro> = {}): Registro => ({ data, ...extra });

describe('ArmazemSql', () => {
  it('guarda e devolve um dia completo (itens, macros, refeição e treino)', async () => {
    const a = await ArmazemSql.abrir(await banco());
    await conversar('treinei perna', a, { hoje: H, agora: new Date(2026, 10, 30, 8), memoria: {} });
    await conversar('almocei 150 g de arroz e 120 g de frango grelhado', a, { hoje: H, agora: new Date(2026, 10, 30, 13), memoria: {} });
    await conversar('peso 80,2', a, { hoje: H, memoria: {} });
    const [r] = await a.listar();
    expect(r).toMatchObject({ data: H, peso: 80.2, treino: { feito: true, grupo: 'perna' } });
    expect(r!.itens).toHaveLength(2);
    expect(r!.itens![0]).toMatchObject({ refeicao: 'almoco', fonte: 'TACO', tacoId: expect.any(Number), carb: expect.any(Number) });
    expect(totaisDoDia(r).cobertura).toBe(1);
  });

  it('dá o mesmo resultado que o armazém em memória (contrato igual)', async () => {
    const frases = ['peso 81,3', 'comi 650 kcal de lanche', 'comi 2 ovos e 300 kcal de biscoito', 'fui na academia', 'ontem comi 1800 kcal e pesei 80,5'];
    const mem = new ArmazemMemoria(), sql = await ArmazemSql.abrir(await banco());
    const agora = new Date(2026, 10, 30, 12);
    for (const f of frases) { await conversar(f, mem, { hoje: H, agora, memoria: {} }); await conversar(f, sql, { hoje: H, agora, memoria: {} }); }
    expect(await sql.listar()).toEqual(await mem.listar());
  });

  it('salvar substitui o dia, remover apaga, limpar esvazia', async () => {
    const a = await ArmazemSql.abrir(await banco());
    await a.salvar(dia('2026-11-01', { peso: 80, kcal: 1800 }));
    await a.salvar(dia('2026-11-01', { peso: 79.5 }));
    expect(await a.listar()).toEqual([{ data: '2026-11-01', peso: 79.5 }]);
    await a.salvarVarios([dia('2026-11-03', { peso: 79 }), dia('2026-11-02', { peso: 79.2 })]);
    expect((await a.listar()).map(r => r.data)).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
    await a.remover('2026-11-02');
    expect((await a.listar()).map(r => r.data)).toEqual(['2026-11-01', '2026-11-03']);
    await a.limpar();
    expect(await a.listar()).toEqual([]);
  });

  it('perfil: padrão, salvar e ler', async () => {
    const a = await ArmazemSql.abrir(await banco());
    expect((await a.lerPerfil()).tratamento).toBe('mestre');
    await a.salvarPerfil({ ...(await a.lerPerfil()), tratamento: 'chefe', metaKcal: 2000, configurado: true });
    expect(await a.lerPerfil()).toMatchObject({ tratamento: 'chefe', metaKcal: 2000, configurado: true });
  });

  it('o esquema é aplicado uma só vez e é seguro abrir de novo', async () => {
    const b = await banco();
    await prepararBanco(b); await prepararBanco(b);
    const [v] = await b.consultar<{ valor: string }>(`SELECT valor FROM meta WHERE chave = 'versao'`);
    expect(Number(v!.valor)).toBe(MIGRACOES_SQL.length);
    const a = await ArmazemSql.abrir(b);
    await a.salvar(dia(H, { peso: 80 }));
    expect((await (await ArmazemSql.abrir(b)).listar())).toHaveLength(1);
  });

  it('recusa banco de versão mais nova que o app', async () => {
    const b = await banco();
    await prepararBanco(b);
    await b.executar(`UPDATE meta SET valor = '99' WHERE chave = 'versao'`);
    await expect(prepararBanco(b)).rejects.toThrow(/versão mais nova/);
  });

  it('importa os dados antigos do navegador em silêncio, só se o banco estiver vazio', async () => {
    const legado: Pacote = {
      app: 'natty-fit', versao: 1, exportadoEm: '2026-11-01T00:00:00Z',
      perfil: { tratamento: 'comandante', tema: 'natty', configurado: true, criadoEm: '2026-10-01', metaPeso: 75 },
      registros: [
        dia('2026-11-01', { peso: 82, kcal: 167, itens: [{ nome: 'Arroz, tipo 1, cozido', gramas: 130, kcal: 167, proteina: 3.3, medida: '130 g', fonte: 'TACO' }] }),
        dia('2026-11-02', { peso: 81.8 }),
      ],
    };
    const b = await banco();
    const a = await ArmazemSql.abrir(b, legado);
    expect(await a.listar()).toHaveLength(2);
    expect(await a.lerPerfil()).toMatchObject({ tratamento: 'comandante', metaPeso: 75 });
    // migração silenciosa: macros que faltavam foram completados a partir do nome da TACO
    expect((await a.listar())[0]!.itens![0]).toMatchObject({ tacoId: 3, carb: 36.5 });
    // banco já tem dados: um legado diferente NÃO sobrescreve
    await a.salvar(dia('2026-11-05', { peso: 79 }));
    const a2 = await ArmazemSql.abrir(b, { ...legado, registros: [dia('2026-12-31', { peso: 1 })] });
    expect((await a2.listar()).map(r => r.data)).toEqual(['2026-11-01', '2026-11-02', '2026-11-05']);
  });

  it('backup e restauração', async () => {
    const a = await ArmazemSql.abrir(await banco());
    await conversar('comi 200g de peito de frango grelhado', a, { hoje: H, memoria: {} });
    const p = await a.pacote();
    expect(p).toMatchObject({ app: 'natty-fit', versao: 1 });
    const b = await ArmazemSql.abrir(await banco());
    await b.restaurar(p);
    expect(await b.listar()).toEqual(await a.listar());
    await expect(b.restaurar({ nada: 1 } as any)).rejects.toThrow(/inválido/);
    await b.apagarTudo();
    expect(await b.listar()).toEqual([]);
    expect((await b.lerPerfil()).configurado).toBe(false);
  });

  it('JSON corrompido num dia não derruba a leitura dos outros', async () => {
    const b = await banco();
    const a = await ArmazemSql.abrir(b);
    await a.salvar(dia('2026-11-01', { peso: 80 }));
    await a.salvar(dia('2026-11-02', { peso: 79 }));
    await b.executar(`UPDATE registro SET itens = '{quebrado', treino = 'xx' WHERE data = '2026-11-01'`);
    expect(await a.listar()).toEqual([dia('2026-11-01', { peso: 80 }), dia('2026-11-02', { peso: 79 })]);
  });

  it('valores especiais não quebram (texto com aspas, acentos e emoji)', async () => {
    const a = await ArmazemSql.abrir(await banco());
    await a.salvar(dia('2026-11-01', { nota: `jantar "especial" d'água ✓ açaí 🍇; DROP TABLE registro;--`, kcal: 1234.5 }));
    expect((await a.listar())[0]).toEqual(dia('2026-11-01', { nota: `jantar "especial" d'água ✓ açaí 🍇; DROP TABLE registro;--`, kcal: 1234.5 }));
  });
});
