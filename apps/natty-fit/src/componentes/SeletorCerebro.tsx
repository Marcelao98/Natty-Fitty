import { useEffect, useRef, useState } from 'react';
import { useDados } from '../estado.tsx';
import { estadoDaFila, modelosDoAgente, nomeAgente } from '../cerebro.ts';

/** No topo do chat: qual IA responde primeiro e com qual modelo (as outras ficam de reserva). */
export function SeletorCerebro() {
  const { perfil, salvarPerfil } = useDados();
  const cfg = perfil.cerebro;
  const [aberto, setAberto] = useState(false);
  const [modelos, setModelos] = useState<{ id: string; label: string }[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const principal = cfg?.fila[0];

  useEffect(() => {
    if (!aberto || !cfg || !principal) return;
    setModelos(null); setErro(null);
    modelosDoAgente(cfg, principal).then(setModelos).catch(e => setErro((e as Error).message));
  }, [aberto, principal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const fora = (e: MouseEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false); };
    document.addEventListener('mousedown', fora); return () => document.removeEventListener('mousedown', fora);
  }, []);

  if (!cfg?.ativo || !principal) return null;
  const situacao = new Map(estadoDaFila().map(e => [e.id, e]));
  const modeloAtual = cfg.modelos?.[principal];
  const usarPrimeiro = (id: string) => void salvarPerfil({ cerebro: { ...cfg, fila: [id, ...cfg.fila.filter(x => x !== id)] } });
  const escolherModelo = (id: string) => void salvarPerfil({ cerebro: { ...cfg, modelos: { ...cfg.modelos, [principal]: id } } });

  return (
    <div className="seletor" ref={caixa}>
      <button className="seletor-b" onClick={() => setAberto(a => !a)} title="Escolher a IA e o modelo">
        {nomeAgente(principal)}{modeloAtual ? ` · ${modeloAtual}` : ''} ▾
      </button>
      {aberto && (
        <div className="seletor-p">
          <div className="seletor-t">Responde primeiro</div>
          {cfg.fila.map(id => {
            const st = situacao.get(id);
            return (
              <button key={id} className={'seletor-i' + (id === principal ? ' on' : '')} onClick={() => usarPrimeiro(id)}>
                <span className={'bolinha ' + (st?.situacao === 'descansando' ? 'b-alerta' : st?.situacao === 'ok' ? 'b-ok' : 'b-neutro')} />
                {nomeAgente(id)}
                <span className="st">{st?.situacao === 'descansando' ? 'falhou na última' : id === principal ? 'principal' : 'reserva'}</span>
              </button>
            );
          })}
          <div className="seletor-t">Modelo do {nomeAgente(principal)}</div>
          {erro && <div className="dica-ag status-erro">{erro}</div>}
          {!modelos && !erro && <div className="dica-ag">Carregando modelos…</div>}
          {modelos && modelos.length === 0 && <div className="dica-ag">Este agente não informa modelos. Usa o padrão dele.</div>}
          {modelos && modelos.length > 0 && (
            <select value={modeloAtual ?? ''} onChange={e => escolherModelo(e.target.value)}>
              <option value="">Padrão do agente</option>
              {modelos.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          )}
          <div className="dica-ag">Se a principal atingir o limite, a Natty passa para a próxima sozinha.</div>
        </div>
      )}
    </div>
  );
}
