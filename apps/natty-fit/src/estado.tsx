import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hoje, resumo, type Perfil, type Registro, type Resumo } from '@natty-fit/core';
import type { ArmazemApp } from '@natty-fit/core';
import { abrirArmazem, salvarArquivo } from './plataforma.ts';
import { desligarIa, emTauri, ligarIa, type StatusIa } from './cerebro.ts';

interface Estado {
  armazem: ArmazemApp;
  carregado: boolean;
  registros: Registro[];
  perfil: Perfil;
  resumo: Resumo;
  recarregar: () => Promise<void>;
  salvarPerfil: (p: Partial<Perfil>) => Promise<void>;
  backup: () => Promise<void>;
  aviso: (txt: string) => void;
  avisoAtual: string | null;
  /** IA (Benjamim embutido, só no app de desktop) */
  ia: { status: StatusIa | null; ligando: boolean };
  ligarIa: () => Promise<void>;
  desligarIa: () => Promise<void>;
}

const Ctx = createContext<Estado | null>(null);
/** Abre o banco (SQLite no desktop) e só então monta o app. Se falhar, mostra o motivo em vez de tela em branco. */
export function ProvedorDados({ children }: { children: ReactNode }) {
  const [armazem, setArmazem] = useState<ArmazemApp | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    abrirArmazem().then(setArmazem, e => setErro(`Não consegui abrir os dados: ${(e as Error).message ?? e}`));
  }, []);
  if (erro) return <div role="alert" style={{ padding: 24 }}>{erro}</div>;
  if (!armazem) return null;
  return <ProvedorDadosPronto armazem={armazem}>{children}</ProvedorDadosPronto>;
}

function ProvedorDadosPronto({ armazem, children }: { armazem: ArmazemApp; children: ReactNode }) {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [avisoAtual, setAviso] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const [r, p] = await Promise.all([armazem.listar(), armazem.lerPerfil()]);
    setRegistros(r); setPerfil(p);
  }, []);
  useEffect(() => { void recarregar(); }, [recarregar]);
  useEffect(() => { if (perfil) document.documentElement.dataset.tema = perfil.tema; }, [perfil?.tema]);

  const timer = useRef<number | undefined>(undefined);
  const aviso = useCallback((txt: string) => {
    setAviso(txt);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAviso(null), 2800);
  }, []);

  const salvarPerfil = useCallback(async (parcial: Partial<Perfil>) => {
    const atual = await armazem.lerPerfil();
    await armazem.salvarPerfil({ ...atual, ...parcial });
    await recarregar();
  }, [recarregar]);

  const backup = useCallback(async () => {
    const p = await armazem.pacote();
    salvarArquivo(`natty-fit-backup-${hoje()}.json`, JSON.stringify(p, null, 1), 'application/json');
    aviso(`◆ Backup guardado · ${p.registros.length} dias`);
  }, [aviso]);

  const [ia, setIa] = useState<{ status: StatusIa | null; ligando: boolean }>({ status: null, ligando: false });
  const ligar = useCallback(async () => {
    if (!emTauri()) return;
    setIa(x => ({ ...x, ligando: true }));
    try {
      const atualP = await armazem.lerPerfil();
      const { status, config } = await ligarIa(atualP.cerebro?.fila);
      setIa({ status, ligando: false });
      await armazem.salvarPerfil({ ...atualP, cerebro: config ?? { ...(atualP.cerebro ?? { url: '', token: '', pasta: '', fila: [] }), ativo: false } });
      await recarregar();
      if (!status.ok && status.erro) aviso(status.erro);
    } catch (e) {
      setIa({ status: null, ligando: false });
      aviso(`Não consegui ligar a IA: ${(e as Error).message ?? e}`);
    }
  }, [aviso, recarregar]);
  const desligar = useCallback(async () => {
    await desligarIa();
    const atualP = await armazem.lerPerfil();
    if (atualP.cerebro) await armazem.salvarPerfil({ ...atualP, cerebro: { ...atualP.cerebro, ativo: false } });
    setIa({ status: null, ligando: false });
    await recarregar();
  }, [recarregar]);
  // Ao abrir o app de desktop: se a IA estava ligada, liga de novo (token novo a cada início).
  const iniciou = useRef(false);
  useEffect(() => {
    if (!perfil || iniciou.current) return;
    iniciou.current = true;
    if (emTauri() && perfil.cerebro?.ativo) void ligar();
  }, [perfil, ligar]);

  const res = useMemo(() => resumo(registros, perfil ?? {}), [registros, perfil]);
  const valor: Estado | null = perfil && {
    armazem, carregado: true, registros, perfil, resumo: res, recarregar, salvarPerfil, backup, aviso, avisoAtual,
    ia, ligarIa: ligar, desligarIa: desligar,
  };
  if (!valor) return null;
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useDados(): Estado {
  const c = useContext(Ctx);
  if (!c) throw new Error('useDados fora do ProvedorDados');
  return c;
}
