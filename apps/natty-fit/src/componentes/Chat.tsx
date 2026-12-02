import { useEffect, useRef, useState, type FormEvent } from 'react';
import { abertura, conversar, type Memoria, type MensagemChat } from '@natty-fit/core';
import { useDados } from '../estado.tsx';
import { aquecerIa, filaDeCerebros } from '../cerebro.ts';
import { clienteOff } from '../off.ts';
import { SeletorCerebro } from './SeletorCerebro.tsx';

interface Msg { de: 'natty' | 'voce' | 'sistema'; txt: string; id: number; via?: string }
let seq = 0;

/** Renderiza **destaque** sem usar innerHTML (quebras de linha via CSS pre-line). */
export function Texto({ t }: { t: string }) {
  return <>{t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p))}</>;
}

const SUGESTOES = ['peso 74,5', 'almocei 4 colheres de arroz, 1 concha de feijão e um bife', 'tomei uma coca lata', 'como estou?'];

export function Chat({ aberto, fechar, pendente }: { aberto: boolean; fechar: () => void; pendente?: { t: string; id: number } | null }) {
  const { armazem, resumo, perfil, recarregar, backup } = useDados();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [txt, setTxt] = useState('');
  const [pensando, setPensando] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const memoria = useRef<Memoria>({});
  const historico = useRef<MensagemChat[]>([]);

  useEffect(() => {
    setMsgs(abertura(resumo, perfil).map(t => ({ de: 'natty', txt: t, id: ++seq })));
    // só na primeira montagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // IA ligada (ou trocou de agente/modelo): já sobe o agente, antes da primeira mensagem.
  useEffect(() => { aquecerIa(perfil.cerebro); }, [perfil.cerebro]);
  useEffect(() => { log.current?.scrollTo({ top: 1e9, behavior: 'smooth' }); }, [msgs, pensando]);
  useEffect(() => { if (aberto) input.current?.focus(); }, [aberto]);

  async function enviar(texto: string) {
    const t = texto.trim(); if (!t || pensando) return;
    setMsgs(m => [...m, { de: 'voce', txt: t, id: ++seq }]);
    setTxt('');
    setPensando(true);
    try {
      const r = await conversar(t, armazem, { cerebro: filaDeCerebros(perfil.cerebro), memoria: memoria.current, historico: historico.current, ...(perfil.openFoodFacts !== false ? { produtos: clienteOff() } : {}) });
      for (const a of r.acoes) {
        if (a.tipo === 'backup') await backup();
        if (a.tipo === 'atualizou') await recarregar();
      }
      historico.current = [...historico.current, { de: 'voce' as const, texto: t }, ...r.mensagens.map(x => ({ de: 'natty' as const, texto: x }))].slice(-12);
      const novas: Msg[] = [];
      if (r.pulados?.length) {
        novas.push({ de: 'sistema', id: ++seq, txt: r.cerebro
          ? `${r.pulados.map(p => p.nome).join(', ')} não respondeu. Usei ${r.cerebro.nome}.`
          : `Nenhum cérebro respondeu (${r.pulados.map(p => p.nome).join(', ')}). Usei só as regras.` });
      }
      novas.push(...r.mensagens.map(x => ({ de: 'natty' as const, txt: x, id: ++seq, ...(r.cerebro ? { via: r.cerebro.nome } : {}) })));
      setMsgs(m => [...m, ...novas]);
    } finally {
      setPensando(false);
    }
  }
  useEffect(() => { if (pendente) void enviar(pendente.t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [pendente]);

  return (
    <div className={'chat' + (aberto ? ' on' : '')} role="dialog" aria-label="Chat com a Natty">
      <div className="chat-h">
        <div className="avatar" />
        <div><b>Natty</b><div className="chat-s">● online · {perfil.cerebro?.ativo ? 'IA ligada' : 'modo básico'}</div></div>
        <SeletorCerebro />
        <button className="ic pequeno" style={{ marginLeft: perfil.cerebro?.ativo ? 0 : 'auto' }} onClick={fechar} aria-label="Fechar">✕</button>
      </div>
      <div className="chat-log" ref={log}>
        {msgs.map(m => (
          <div key={m.id} className={'msg ' + m.de}>
            <Texto t={m.txt} />
            {m.via && <span className="via">via {m.via}</span>}
          </div>
        ))}
        {pensando && <div className="msg natty pensando" aria-label="Natty está pensando"><i /><i /><i /></div>}
      </div>
      <div className="chat-sug">{SUGESTOES.map(s => <button key={s} onClick={() => void enviar(s)}>{s}</button>)}</div>
      <form className="chat-f" onSubmit={(e: FormEvent) => { e.preventDefault(); void enviar(txt); }}>
        <input ref={input} value={txt} onChange={e => setTxt(e.target.value)} placeholder="Fale com a Natty…" autoComplete="off" />
        <button disabled={pensando}>Enviar</button>
      </form>
    </div>
  );
}
