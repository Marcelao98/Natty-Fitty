import { useEffect, useState } from 'react';
import type { AgenteBenjamim, ConfigCerebro as Cfg } from '@natty-fit/core';
import { useDados } from '../estado.tsx';
import { CONFIG_PADRAO, emTauri, estadoDaFila, nomeAgente, prepararPasta, testarBenjamim } from '../cerebro.ts';

const quando = (ms?: number) => (ms ? new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');

/** Cérebro (IA): no app de desktop é um interruptor; o resto é automático. */
export function ConfigCerebro() {
  const { perfil, ia, ligarIa, desligarIa, salvarPerfil } = useDados();
  const ligada = !!perfil.cerebro?.ativo;
  const fila = perfil.cerebro?.fila ?? [];
  const [, tique] = useState(0);
  useEffect(() => { const t = setInterval(() => tique(x => x + 1), 5000); return () => clearInterval(t); }, []);
  const situacao = new Map(estadoDaFila().map(e => [e.id, e]));

  const mover = (i: number, d: -1 | 1) => {
    const f = [...fila]; const j = i + d;
    if (j < 0 || j >= f.length || !perfil.cerebro) return;
    [f[i], f[j]] = [f[j]!, f[i]!];
    void salvarPerfil({ cerebro: { ...perfil.cerebro, fila: f } });
  };

  if (!emTauri()) return <ConfigManual />;

  const agentes = ia.status?.agentes ?? fila.map(id => ({ id, label: nomeAgente(id), instalado: true, dica: '' }));
  const ordenados = [...agentes].sort((a, b) => (fila.indexOf(a.id) + 1 || 99) - (fila.indexOf(b.id) + 1 || 99));

  return (
    <div className="holo">
      <div className="holo-h" style={{ marginBottom: 0 }}>
        <div>
          <h3>IA da Natty</h3>
          <div className="sub">Entende frases livres. Usa os agentes de IA instalados neste computador e troca sozinha quando um atinge o limite. As calorias nunca vêm da IA: vêm da TACO.</div>
        </div>
        <button className={'chave' + (ligada ? ' on' : '')} disabled={ia.ligando} onClick={() => void (ligada ? desligarIa() : ligarIa())} aria-pressed={ligada} aria-label="Ligar ou desligar a IA">
          <i />
        </button>
      </div>
      {ia.ligando && <div className="nota">Ligando…</div>}
      {ia.status?.erro && <div className="nota status-erro">{ia.status.erro}</div>}
      {(ligada || ia.status) && (
        <div className="cerebro-fila" style={{ marginTop: 14 }}>
          {ordenados.map(a => {
            const st = situacao.get(a.id);
            const naFila = fila.indexOf(a.id);
            const texto = !a.instalado ? 'não instalado'
              : st?.situacao === 'descansando' ? `descansando até ${quando(st.ate)}`
              : st?.situacao === 'ok' ? 'pronto' : ligada ? 'na fila' : '';
            return (
              <div key={a.id} className={'cerebro-ag' + (a.instalado ? '' : ' off')} title={st?.erro ?? (a.instalado ? '' : a.dica)}>
                <span className="ord">{naFila >= 0 ? naFila + 1 : '—'}</span>
                <span className={'bolinha ' + (!a.instalado ? 'b-off' : st?.situacao === 'descansando' ? 'b-alerta' : st?.situacao === 'ok' ? 'b-ok' : 'b-neutro')} />
                <span>{a.label}</span>
                <span className="st">{texto}</span>
                {naFila >= 0 && <><button type="button" onClick={() => mover(naFila, -1)} aria-label="subir">↑</button><button type="button" onClick={() => mover(naFila, 1)} aria-label="descer">↓</button></>}
              </div>
            );
          })}
          {ordenados.filter(a => !a.instalado).map(a => <small key={a.id} className="dica-ag">{a.label}: {a.dica}</small>)}
          {[...situacao.values()].filter(s => s.situacao === 'descansando' && s.erro).map(s => <small key={s.id} className="dica-ag">{s.nome}: {s.erro}</small>)}
        </div>
      )}
      <details className="avancado"><summary>Avançado</summary><ConfigManual embutido /></details>
    </div>
  );
}

/** Modo manual (navegador ou Benjamim próprio): endereço, token e pasta. */
function ConfigManual({ embutido = false }: { embutido?: boolean }) {
  const { perfil, salvarPerfil, aviso } = useDados();
  const [c, setC] = useState<Cfg>({ ...CONFIG_PADRAO, ...perfil.cerebro });
  const [agentes, setAgentes] = useState<AgenteBenjamim[] | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; txt: string } | null>(null);
  useEffect(() => { setC({ ...CONFIG_PADRAO, ...perfil.cerebro }); }, [perfil.cerebro]);

  async function testar() {
    setStatus(null);
    try {
      const ag = await testarBenjamim(c);
      setAgentes(ag);
      setStatus({ ok: true, txt: `Conectado: ${ag.map(a => a.label).join(', ')}.` });
      setC(x => ({ ...x, fila: [...x.fila.filter(id => ag.some(a => a.id === id)), ...ag.map(a => a.id).filter(id => !x.fila.includes(id))] }));
    } catch (e) { setStatus({ ok: false, txt: (e as Error).message }); }
  }
  const corpo = (
    <div className="campos" style={{ marginTop: 14 }}>
      <label className="imp-modo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <input type="checkbox" checked={c.ativo} onChange={e => setC({ ...c, ativo: e.target.checked })} /> Usar este Benjamim
      </label>
      <div className="linha-2">
        <label className="campo"><span>Endereço</span><div className="entrada"><input value={c.url} onChange={e => setC({ ...c, url: e.target.value })} /></div></label>
        <label className="campo"><span>Token</span><div className="entrada"><input type="password" value={c.token} onChange={e => setC({ ...c, token: e.target.value })} /></div></label>
      </div>
      <label className="campo"><span>Pasta do cérebro</span>
        <div className="entrada"><input value={c.pasta} onChange={e => setC({ ...c, pasta: e.target.value })} placeholder="/home/você/.natty-fit/cerebro" />
          {emTauri() && <button type="button" className="link" onClick={async () => { const p = await prepararPasta(c.pasta); if (p) setC(x => ({ ...x, pasta: p })); }}>preparar</button>}</div>
      </label>
      {agentes && <small>Ordem: {c.fila.map(nomeAgente).join(' → ')}</small>}
      {status && <small className={status.ok ? 'status-ok' : 'status-erro'}>{status.txt}</small>}
      <div className="acoes-l">
        <button className="btn" disabled={!c.token} onClick={() => void testar()}>Testar</button>
        <button className="btn pri" onClick={async () => { await salvarPerfil({ cerebro: c }); aviso('Salvo.'); }}>Salvar</button>
      </div>
    </div>
  );
  if (embutido) return corpo;
  return (
    <div className="holo">
      <h3>IA da Natty</h3>
      <div className="sub">No navegador, conecte a um Benjamim rodando neste computador. No app de desktop isso é automático.</div>
      {corpo}
    </div>
  );
}
