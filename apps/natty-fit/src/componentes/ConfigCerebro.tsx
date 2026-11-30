import { useState } from 'react';
import type { AgenteBenjamim, ConfigCerebro as Cfg } from '@natty-fit/core';
import { useDados } from '../estado.tsx';
import { CONFIG_PADRAO, nomeAgente, prepararPasta, testarBenjamim } from '../cerebro.ts';

/** Ajustes do cérebro: Benjamim, token, pasta e a fila de agentes (ordem de reserva). */
export function ConfigCerebro() {
  const { perfil, salvarPerfil, aviso } = useDados();
  const [c, setC] = useState<Cfg>({ ...CONFIG_PADRAO, ...perfil.cerebro });
  const [agentes, setAgentes] = useState<AgenteBenjamim[] | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; txt: string } | null>(null);
  const [testando, setTestando] = useState(false);

  async function testar() {
    setTestando(true); setStatus(null);
    try {
      const ag = await testarBenjamim(c);
      setAgentes(ag);
      setStatus({ ok: true, txt: `Conectado. ${ag.length} agente(s) no Benjamim.` });
      // agentes novos entram no fim da fila
      setC(x => ({ ...x, fila: [...x.fila.filter(id => ag.some(a => a.id === id)), ...ag.map(a => a.id).filter(id => !x.fila.includes(id))] }));
    } catch (e) {
      setStatus({ ok: false, txt: (e as Error).message });
    } finally { setTestando(false); }
  }
  async function pasta() {
    try {
      const p = await prepararPasta(c.pasta);
      if (p) { setC(x => ({ ...x, pasta: p })); aviso('Pasta do cérebro pronta, com a personalidade da Natty.'); }
      else aviso('No navegador eu não crio pastas. Crie à mão ou use o app de desktop.');
    } catch (e) { aviso((e as Error).message); }
  }
  const mover = (i: number, d: -1 | 1) => setC(x => {
    const f = [...x.fila]; const j = i + d;
    if (j < 0 || j >= f.length) return x;
    [f[i], f[j]] = [f[j]!, f[i]!]; return { ...x, fila: f };
  });
  const ids = agentes ? agentes.map(a => a.id) : c.fila;
  const ordenados = [...c.fila.filter(id => ids.includes(id)), ...ids.filter(id => !c.fila.includes(id))];

  return (
    <div className="holo">
      <h3>Cérebro (IA)</h3>
      <div className="sub">A Natty pensa através do Benjamim e troca de agente sozinha quando um acaba o limite. As calorias nunca vêm da IA: vêm da TACO.</div>
      <div className="campos" style={{ marginTop: 14 }}>
        <label className="imp-modo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={c.ativo} onChange={e => setC({ ...c, ativo: e.target.checked })} /> Usar cérebro (sem ele, a Natty entende só frases simples)
        </label>
        <div className="linha-2">
          <label className="campo"><span>Endereço do Benjamim</span><div className="entrada"><input value={c.url} onChange={e => setC({ ...c, url: e.target.value })} /></div></label>
          <label className="campo"><span>Token</span><div className="entrada"><input type="password" value={c.token} onChange={e => setC({ ...c, token: e.target.value })} placeholder="o que o Benjamim mostra ao iniciar" /></div></label>
        </div>
        <label className="campo"><span>Pasta do cérebro</span>
          <div className="entrada"><input value={c.pasta} onChange={e => setC({ ...c, pasta: e.target.value })} placeholder="/home/você/.natty-fit/cerebro" /><button type="button" className="link" onClick={() => void pasta()}>preparar</button></div>
          <small>Precisa existir e estar nas pastas permitidas do Benjamim (allowedRoots). Lá ficam AGENTS.md/CLAUDE.md com a personalidade.</small>
        </label>
        <div className="campo">
          <span>Ordem de reserva</span>
          <div className="cerebro-fila">
            {ordenados.map((id, i) => {
              const a = agentes?.find(x => x.id === id);
              const on = c.fila.includes(id);
              return (
                <div key={id} className="cerebro-ag">
                  <input type="checkbox" checked={on} onChange={() => setC(x => ({ ...x, fila: on ? x.fila.filter(y => y !== id) : [...x.fila, id] }))} />
                  <span className="ord">{on ? c.fila.indexOf(id) + 1 : '—'}</span>
                  <span>{a?.label ?? nomeAgente(id)}</span>
                  <span className="st">{a ? a.status : ''}</span>
                  {on && <><button type="button" onClick={() => mover(c.fila.indexOf(id), -1)} aria-label="subir">↑</button><button type="button" onClick={() => mover(c.fila.indexOf(id), 1)} aria-label="descer">↓</button></>}
                </div>
              );
            })}
          </div>
          <small>Se todos falharem, a Natty volta às regras e avisa. Nada para.</small>
        </div>
        {status && <small className={status.ok ? 'status-ok' : 'status-erro'}>{status.txt}</small>}
      </div>
      <div className="acoes-l">
        <button className="btn" disabled={testando || !c.token} onClick={() => void testar()}>{testando ? 'Testando…' : 'Testar conexão'}</button>
        <button className="btn pri" onClick={async () => { await salvarPerfil({ cerebro: c }); aviso('Cérebro salvo.'); }}>Salvar</button>
      </div>
    </div>
  );
}
