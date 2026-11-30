import { useMemo, useState } from 'react';
import { exportarCSV, formatar as f, hoje, lerNumero, type Registro } from '@natty-fit/core';
import { useDados } from '../estado.tsx';
import { salvarArquivo } from '../plataforma.ts';
import { ImportarCSV } from '../componentes/ImportarCSV.tsx';
import { dataTxt } from '../componentes/graficos.tsx';

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const txtNum = (n: number | undefined, casas: number) => (n == null ? '' : casas ? f(n, casas) : String(Math.round(n)));

function Linha({ r, media }: { r: Registro; media?: number }) {
  const { armazem, recarregar, aviso } = useDados();
  const [peso, setPeso] = useState(txtNum(r.peso, 1));
  const [kcal, setKcal] = useState(txtNum(r.kcal, 0));
  const [nota, setNota] = useState(r.nota ?? '');

  async function gravar(parcial: Partial<Registro>) {
    const novo: Registro = { ...r, ...parcial };
    if (novo.peso != null && (novo.peso < 20 || novo.peso > 400)) { aviso('Peso fora do normal. Não salvei.'); setPeso(txtNum(r.peso, 1)); return; }
    await armazem.salvar(novo);
    await recarregar();
  }
  const fds = [0, 6].includes(new Date(r.data + 'T12:00').getDay());
  return (
    <tr className={fds ? 'fds' : ''}>
      <td className="c-data">{DIAS[new Date(r.data + 'T12:00').getDay()]} · {r.data.slice(8)}/{r.data.slice(5, 7)}/{r.data.slice(2, 4)}</td>
      <td><input className="cel num" inputMode="decimal" value={peso} placeholder="—" onChange={e => setPeso(e.target.value)} onBlur={() => { const v = lerNumero(peso) ?? undefined; if (v !== r.peso) void gravar({ peso: v }); }} /></td>
      <td className="c-media">{media != null ? f(media, 2) : '—'}</td>
      <td><button className={'est' + (r.pesoEstimado ? ' on' : '')} disabled={r.peso == null} title="Peso estimado (não medido na balança)" onClick={() => void gravar({ pesoEstimado: !r.pesoEstimado })}>≈</button></td>
      <td><input className="cel num" inputMode="numeric" value={kcal} placeholder="—" onChange={e => setKcal(e.target.value)} onBlur={() => { const v = lerNumero(kcal) ?? undefined; if (v !== r.kcal) void gravar({ kcal: v }); }} /></td>
      <td className="c-nota"><input className="cel" value={nota} placeholder="nota" onChange={e => setNota(e.target.value)} onBlur={() => { if (nota !== (r.nota ?? '')) void gravar({ nota }); }} /></td>
      <td><button className="apagar" title="Apagar este dia" onClick={async () => { if (confirm(`Apagar o dia ${dataTxt(r.data)}?`)) { await armazem.remover(r.data); await recarregar(); } }}>✕</button></td>
    </tr>
  );
}

export function Dados() {
  const { registros, resumo, armazem, recarregar, aviso } = useDados();
  const [importando, setImportando] = useState(false);
  const [novaData, setNovaData] = useState(hoje());
  const [mes, setMes] = useState('todos');
  const [limite, setLimite] = useState(60);

  const medias = useMemo(() => new Map(resumo.serie.map(d => [d.data, d.media7])), [resumo.serie]);
  const meses = useMemo(() => [...new Set(registros.map(r => r.data.slice(0, 7)))].reverse(), [registros]);
  const lista = useMemo(() => [...registros].reverse().filter(r => mes === 'todos' || r.data.startsWith(mes)), [registros, mes]);

  async function adicionar() {
    if (registros.some(r => r.data === novaData)) { aviso('Esse dia já existe na tabela. Edite direto na linha.'); return; }
    await armazem.salvar({ data: novaData, nota: '' });
    await recarregar();
  }

  if (importando) return (
    <div className="pagina"><div className="holo"><h2>Importar CSV</h2><ImportarCSV cancelar={() => setImportando(false)} aoConcluir={n => { aviso(`${n} dias importados.`); setImportando(false); }} /></div></div>
  );

  return (
    <div className="pagina">
      <div className="pag-h">
        <div><h2>Seus dados</h2><div className="sub">{registros.length} dias · clique em qualquer célula para editar · salva sozinho</div></div>
        <div className="acoes-l">
          <button className="btn" onClick={() => setImportando(true)}>⇪ Importar CSV</button>
          <button className="btn" disabled={!registros.length} onClick={() => salvarArquivo(`natty-fit-${hoje()}.csv`, exportarCSV(registros), 'text/csv')}>⇩ Exportar CSV</button>
        </div>
      </div>

      <div className="holo">
        <div className="barra-ferr">
          <div className="add">
            <input type="date" value={novaData} max={hoje()} onChange={e => setNovaData(e.target.value)} />
            <button className="btn pri" onClick={adicionar}>+ Adicionar dia</button>
          </div>
          <select value={mes} onChange={e => { setMes(e.target.value); setLimite(60); }}>
            <option value="todos">Todos os meses</option>
            {meses.map(m => <option key={m} value={m}>{dataTxt(m + '-01', { month: 'long', year: 'numeric' })}</option>)}
          </select>
        </div>
        {lista.length === 0 ? <div className="vazio-grafico">Nenhum dia registrado ainda.</div> : (
          <div className="tabela">
            <table>
              <thead><tr><th>Dia</th><th>Peso (kg)</th><th>Média 7d</th><th title="Peso estimado">≈</th><th>Calorias</th><th>Nota</th><th /></tr></thead>
              <tbody>{lista.slice(0, limite).map(r => <Linha key={r.data + JSON.stringify(r)} r={r} media={medias.get(r.data)} />)}</tbody>
            </table>
            {lista.length > limite && <button className="btn fantasma mais" onClick={() => setLimite(l => l + 90)}>Mostrar mais ({lista.length - limite})</button>}
          </div>
        )}
      </div>
    </div>
  );
}
