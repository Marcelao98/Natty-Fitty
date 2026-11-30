import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { hoje, resumo, type Perfil, type Registro, type Resumo } from '@natty-fit/core';
import { ArmazemLocal, salvarArquivo } from './plataforma.ts';

interface Estado {
  armazem: ArmazemLocal;
  carregado: boolean;
  registros: Registro[];
  perfil: Perfil;
  resumo: Resumo;
  recarregar: () => Promise<void>;
  salvarPerfil: (p: Partial<Perfil>) => Promise<void>;
  backup: () => Promise<void>;
  aviso: (txt: string) => void;
  avisoAtual: string | null;
}

const Ctx = createContext<Estado | null>(null);
const armazem = new ArmazemLocal();

export function ProvedorDados({ children }: { children: ReactNode }) {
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

  const res = useMemo(() => resumo(registros, perfil ?? {}), [registros, perfil]);
  const valor: Estado | null = perfil && {
    armazem, carregado: true, registros, perfil, resumo: res, recarregar, salvarPerfil, backup, aviso, avisoAtual,
  };
  if (!valor) return null;
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useDados(): Estado {
  const c = useContext(Ctx);
  if (!c) throw new Error('useDados fora do ProvedorDados');
  return c;
}
