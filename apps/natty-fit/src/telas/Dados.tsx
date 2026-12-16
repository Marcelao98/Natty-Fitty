import { useMemo, useState } from 'react';
import { estatisticas, exportarCSV, formatar as f, hoje, lerNumero, proteinaDoDia, somarDias, type Estatisticas, type Registro } from '@natty-fit/core';
import { useDados } from '../estado.tsx';
import { salvarArquivo } from '../plataforma.ts';
import { ImportarCSV } from '../componentes/ImportarCSV.tsx';
import { dataTxt } from '../componentes/graficos.tsx';

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const txtNum = (n: number | undefined, casas: number) => (n == null ? '' : casas ? f(n, casas) : String(Math.round(n)));

const kc = (n: number) => Math.round(n).toLocaleString('pt-BR');
const sinal = (n: number, txt: string) => (n > 0 ? '+' : n < 0 ? '−' : '') + txt;

function Indicadores({ e, antes, meta }: { e: Estatisticas; antes?: Estatisticas; meta?: number }) {
  const dif = e.kcalMedia != null && antes?.kcalMedia != null ? Math.round(e.kcalMedia - antes.kcalMedia) : null;
  const fds = e.kcalDiasUteis != null && e.kcalFimDeSemana != null ? Math.round(e.kcalFimDeSemana - e.kcalDiasUteis) : null;
  const vsMeta = e.kcalMedia != null && meta ? Math.round(e.kcalMedia - meta) : null;
  return (
    <section className="bento">
      <div className="holo c3 mini">
        <div className="k">Média de calorias</div>
        <div className="v">{e.kcalMedia != null ? kc(e.kcalMedia) : '—'}<small>kcal/dia</small></div>
        {vsMeta != null && <div className="x">{vsMeta === 0 ? 'na meta' : `${kc(Math.abs(vsMeta))} ${vsMeta > 0 ? 'acima' : 'abaixo'} da meta`} · {e.diasNaMeta} de {e.diasComKcal} dias na meta</div>}
        {dif != null && <div className="x">{dif === 0 ? 'igual ao período anterior' : `${kc(Math.abs(dif))} a ${dif > 0 ? 'mais' : 'menos'} que no período anterior`}</div>}
      </div>
      <div className="holo c3 mini">
        <div className="k">Proteína por dia</div>
        <div className="v">{e.proteinaMedia != null ? Math.round(e.proteinaMedia) : '—'}<small>g</small></div>
        {e.proteinaPorKg != null && <div className="x">{f(e.proteinaPorKg, 1)} g por kg de peso</div>}
        <div className="x">{e.diasComProteina ? `${e.diasComProteina} ${e.diasComProteina === 1 ? 'dia' : 'dias'} com alimentos detalhados` : 'sem dias com alimentos detalhados'}</div>
      </div>
      <div className="holo c3 mini">
        <div className="k">Fim de semana vs dias úteis</div>
        <div className="v">{fds != null ? sinal(fds, kc(Math.abs(fds))) : '—'}<small>kcal/dia</small></div>
        {fds != null && <div className="x">sáb e dom {kc(e.kcalFimDeSemana!)} · seg a sex {kc(e.kcalDiasUteis!)}</div>}
      </div>
      <div className="holo c3 mini">
        <div className="k">Peso no período</div>
        <div className="v">{e.variacaoPeso != null ? sinal(Math.round(e.variacaoPeso * 10), f(Math.abs(e.variacaoPeso))) : '—'}<small>kg</small></div>
        <div className="x">pela média de 7 dias</div>
      </div>
    </section>
  );
}

function Linha({ r, media, kcalMedia }: { r: Registro; media?: number; kcalMedia?: number }) {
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
  const proteina = proteinaDoDia(r);
  const fds = [0, 6].includes(new Date(r.data + 'T12:00').getDay());
  return (
    <tr className={fds ? 'fds' : ''}>
      <td className="c-data">{DIAS[new Date(r.data + 'T12:00').getDay()]} · {r.data.slice(8)}/{r.data.slice(5, 7)}/{r.data.slice(2, 4)}</td>
      <td><input className="cel num" inputMode="decimal" value={peso} placeholder="—" onChange={e => setPeso(e.target.value)} onBlur={() => { const v = lerNumero(peso) ?? undefined; if (v !== r.peso) void gravar({ peso: v }); }} /></td>
      <td className="c-media">{media != null ? f(media, 2) : '—'}</td>
      <td><button className={'est' + (r.pesoEstimado ? ' on' : '')} disabled={r.peso == null} title="Peso estimado (não medido na balança)" onClick={() => void gravar({ pesoEstimado: !r.pesoEstimado })}>≈</button></td>
      <td><input className="cel num" inputMode="numeric" value={kcal} placeholder="—" onChange={e => setKcal(e.target.value)} onBlur={() => { const v = lerNumero(kcal) ?? undefined; if (v !== r.kcal) void gravar({ kcal: v }); }} /></td>
      <td className="c-media">{kcalMedia != null ? kc(kcalMedia) : '—'}</td>
      <td className="c-data">{proteina != null ? `${Math.round(proteina)} g` : '—'}</td>
      <td className="c-nota"><input className="cel" value={nota} placeholder="nota" onChange={e => setNota(e.target.value)} onBlur={() => { if (nota !== (r.nota ?? '')) void gravar({ nota }); }} /></td>
      <td><button className="apagar" title="Apagar este dia" onClick={async () => { if (confirm(`Apagar o dia ${dataTxt(r.data)}?`)) { await armazem.remover(r.data); await recarregar(); } }}>✕</button></td>
    </tr>
  );
}

interface Intervalo { de: string; ate: string; antes?: { de: string; ate: string } }
function intervalo(periodo: string, dia: string): Intervalo {
  if (periodo === 'todos') return { de: '0000-01-01', ate: '9999-12-31' };
  if (periodo.endsWith('d')) {
    // N dias fechados + hoje (que aparece na lista, mas não entra na média de calorias)
    const n = parseInt(periodo, 10), de = somarDias(dia, -n);
    return { de, ate: dia, antes: { de: somarDias(de, -n), ate: somarDias(de, -1) } };
  }
  const fimAnterior = somarDias(periodo + '-01', -1);
  return { de: periodo + '-01', ate: periodo + '-31', antes: { de: fimAnterior.slice(0, 7) + '-01', ate: fimAnterior } };
}

export function Dados() {
  const { registros, resumo, perfil, armazem, recarregar, aviso } = useDados();
  const [importando, setImportando] = useState(false);
  const [novaData, setNovaData] = useState(hoje());
  /** 'todos', um mês ('2026-12') ou os últimos N dias ('7d', '30d') */
  const [periodo, setPeriodo] = useState('todos');
  const [limite, setLimite] = useState(60);

  const medias = useMemo(() => new Map(resumo.serie.map(d => [d.data, d])), [resumo.serie]);
  const meses = useMemo(() => [...new Set(registros.map(r => r.data.slice(0, 7)))].reverse(), [registros]);
  const dia = hoje();
  const { de, ate, antes } = useMemo(() => intervalo(periodo, dia), [periodo, dia]);
  const lista = useMemo(() => [...registros].reverse().filter(r => r.data >= de && r.data <= ate), [registros, de, ate]);
  const numeros = useMemo(() => {
    const calc = (a: string, b: string) => estatisticas(registros, resumo.serie, perfil.metaKcal, a, b, dia);
    return { e: calc(de, ate), antes: antes && calc(antes.de, antes.ate) };
  }, [registros, resumo.serie, perfil.metaKcal, de, ate, antes, dia]);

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

      {registros.length > 0 && <Indicadores e={numeros.e} antes={numeros.antes} meta={perfil.metaKcal} />}

      <div className="holo">
        <div className="barra-ferr">
          <div className="add">
            <input type="date" value={novaData} max={hoje()} onChange={e => setNovaData(e.target.value)} />
            <button className="btn pri" onClick={adicionar}>+ Adicionar dia</button>
          </div>
          <select value={periodo} onChange={e => { setPeriodo(e.target.value); setLimite(60); }}>
            <option value="todos">Todo o histórico</option>
            <option value="7d">Últimos 7 dias</option>
            <option value="30d">Últimos 30 dias</option>
            {meses.map(m => <option key={m} value={m}>{dataTxt(m + '-01', { month: 'long', year: 'numeric' })}</option>)}
          </select>
        </div>
        {lista.length === 0 ? <div className="vazio-grafico">Nenhum dia registrado ainda.</div> : (
          <div className="tabela">
            <table>
              <thead><tr><th>Dia</th><th>Peso (kg)</th><th title="Média de peso dos últimos 7 dias">Peso 7d</th><th title="Peso estimado">≈</th><th>Calorias</th><th title="Média de calorias dos últimos 7 dias">Calorias 7d</th><th title="Só nos dias com alimentos detalhados">Proteína</th><th>Nota</th><th /></tr></thead>
              <tbody>{lista.slice(0, limite).map(r => <Linha key={r.data + JSON.stringify(r)} r={r} media={medias.get(r.data)?.media7} kcalMedia={r.data === dia ? undefined : medias.get(r.data)?.kcalMedia7} />)}</tbody>
            </table>
            {lista.length > limite && <button className="btn fantasma mais" onClick={() => setLimite(l => l + 90)}>Mostrar mais ({lista.length - limite})</button>}
          </div>
        )}
      </div>
    </div>
  );
}
