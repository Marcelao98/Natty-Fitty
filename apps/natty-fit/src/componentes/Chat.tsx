import { useEffect, useRef, useState, type FormEvent } from 'react';
import { abertura, conversar } from '@natty-fit/core';
import { useDados } from '../estado.tsx';

interface Msg { de: 'natty' | 'voce'; txt: string; id: number }
let seq = 0;

/** Renderiza **destaque** sem usar innerHTML. */
export function Texto({ t }: { t: string }) {
  return <>{t.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p))}</>;
}

const SUGESTOES = ['peso 74,5', 'comi 650 kcal arroz e frango', 'como estou?', 'salva um backup'];

export function Chat({ aberto, fechar, pendente }: { aberto: boolean; fechar: () => void; pendente?: { t: string; id: number } | null }) {
  const { armazem, resumo, perfil, recarregar, backup } = useDados();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [txt, setTxt] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMsgs(abertura(resumo, perfil).map(t => ({ de: 'natty', txt: t, id: ++seq })));
    // só na primeira montagem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { log.current?.scrollTo({ top: 1e9, behavior: 'smooth' }); }, [msgs]);
  useEffect(() => { if (aberto) input.current?.focus(); }, [aberto]);

  async function enviar(texto: string) {
    const t = texto.trim(); if (!t) return;
    setMsgs(m => [...m, { de: 'voce', txt: t, id: ++seq }]);
    setTxt('');
    const r = await conversar(t, armazem);
    for (const a of r.acoes) {
      if (a.tipo === 'backup') await backup();
      if (a.tipo === 'atualizou') await recarregar();
    }
    setTimeout(() => setMsgs(m => [...m, ...r.mensagens.map(x => ({ de: 'natty' as const, txt: x, id: ++seq }))]), 280);
  }
  useEffect(() => { if (pendente) void enviar(pendente.t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [pendente]);

  return (
    <div className={'chat' + (aberto ? ' on' : '')} role="dialog" aria-label="Chat com a Natty">
      <div className="chat-h">
        <div className="avatar" />
        <div><b>Natty</b><div className="chat-s">● online · aprendendo nutrição</div></div>
        <button className="ic pequeno" onClick={fechar} aria-label="Fechar">✕</button>
      </div>
      <div className="chat-log" ref={log}>
        {msgs.map(m => <div key={m.id} className={'msg ' + m.de}><Texto t={m.txt} /></div>)}
      </div>
      <div className="chat-sug">{SUGESTOES.map(s => <button key={s} onClick={() => void enviar(s)}>{s}</button>)}</div>
      <form className="chat-f" onSubmit={(e: FormEvent) => { e.preventDefault(); void enviar(txt); }}>
        <input ref={input} value={txt} onChange={e => setTxt(e.target.value)} placeholder="Fale com a Natty…" autoComplete="off" />
        <button>Enviar</button>
      </form>
    </div>
  );
}
