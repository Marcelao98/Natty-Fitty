import { useState } from 'react';
import { formatar as f, importarCSV, type Campo, type Mapeamento, type Registro, type ResultadoImportacao } from '@natty-fit/core';
import { lerArquivo } from '../plataforma.ts';
import { useDados } from '../estado.tsx';
import { dataTxt } from './graficos.tsx';

const CAMPOS: [Campo, string][] = [['data', 'Data'], ['peso', 'Peso (kg)'], ['kcal', 'Calorias (kcal/dia)'], ['nota', 'Notas']];

/** Fluxo completo: escolher arquivo → conferir colunas → importar (mesclar ou substituir). */
export function ImportarCSV({ aoConcluir, cancelar }: { aoConcluir: (n: number) => void; cancelar?: () => void }) {
  const { armazem, registros, recarregar } = useDados();
  const [arq, setArq] = useState<{ nome: string; texto: string } | null>(null);
  const [map, setMap] = useState<Mapeamento | undefined>();
  const [modo, setModo] = useState<'mesclar' | 'substituir'>('mesclar');
  const res: ResultadoImportacao | null = arq ? importarCSV(arq.texto, map ? { mapeamento: map } : {}) : null;

  async function escolher() {
    const a = await lerArquivo('.csv,.tsv,.txt,text/csv');
    if (a) { setArq(a); setMap(undefined); }
  }
  async function confirmar() {
    if (!res) return;
    if (modo === 'substituir') await armazem.limpar();
    // Mesclar de verdade: o CSV só traz peso, calorias e nota; os itens (macros) e o treino do dia ficam como estão.
    const atuais = modo === 'mesclar' ? new Map((await armazem.listar()).map(r => [r.data, r])) : new Map<string, Registro>();
    const definidos = (r: Registro) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) as unknown as Registro;
    await armazem.salvarVarios(res.registros.map(r => ({ ...atuais.get(r.data), ...definidos(r) })));
    await recarregar();
    aoConcluir(res.registros.length);
  }

  if (!arq || !res) {
    return (
      <div className="importar">
        <button className="soltar" onClick={escolher}>
          <span className="soltar-i">⇪</span>
          <b>Escolher arquivo CSV</b>
          <span>Uma linha por dia, com data e pelo menos peso ou calorias. Aceito vírgula ou ponto e vírgula, datas 2026-06-09 ou 09/06/2026, decimal com vírgula ou ponto.</span>
        </button>
        <details className="formato">
          <summary>Ver um exemplo de formato</summary>
          <pre>{`Data,Peso,Calorias,Notas\n2026-06-09,82.4,1900,\n10/06/2026,"82,1",2100,treino de perna`}</pre>
        </details>
        {cancelar && <button className="btn fantasma" onClick={cancelar}>Voltar</button>}
      </div>
    );
  }

  const comPeso = res.registros.filter(r => r.peso != null).length;
  const comKcal = res.registros.filter(r => r.kcal != null).length;
  return (
    <div className="importar">
      <div className="imp-topo">
        <div><b>{arq.nome}</b><div className="sub">{res.registros.length} dias reconhecidos · {comPeso} com peso · {comKcal} com calorias</div></div>
        <button className="btn fantasma" onClick={escolher}>Trocar arquivo</button>
      </div>

      <div className="imp-map">
        {CAMPOS.map(([c, nome]) => (
          <label key={c}>
            <span>{nome}</span>
            <select value={res.mapeamento[c] ?? ''} onChange={e => setMap({ ...res.mapeamento, [c]: e.target.value === '' ? undefined : Number(e.target.value) })}>
              <option value="">— nenhuma —</option>
              {res.cabecalho.map((h, i) => <option key={i} value={i}>{h || `Coluna ${i + 1}`}</option>)}
            </select>
          </label>
        ))}
      </div>

      {res.registros.length > 0 && (
        <div className="tabela-mini">
          <table>
            <thead><tr><th>Data</th><th>Peso</th><th>Calorias</th><th>Nota</th></tr></thead>
            <tbody>
              {[...res.registros.slice(0, 3), ...res.registros.slice(-3)].map((r, i) => (
                <tr key={r.data + i}><td>{dataTxt(r.data, { day: '2-digit', month: 'short', year: 'numeric' })}</td><td>{r.peso != null ? f(r.peso) + (r.pesoEstimado ? ' (est.)' : '') : '—'}</td><td>{r.kcal != null ? Math.round(r.kcal).toLocaleString('pt-BR') : '—'}</td><td className="nota-c">{r.nota ?? ''}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(res.ignoradas.length > 0 || res.duplicadas.length > 0) && (
        <details className="avisos" open={res.registros.length === 0}>
          <summary>{res.ignoradas.length} linha(s) ignorada(s){res.duplicadas.length ? ` · ${res.duplicadas.length} data(s) repetida(s), ficou a última` : ''}</summary>
          <ul>{res.ignoradas.slice(0, 30).map(l => <li key={l.linha}>Linha {l.linha}: {l.motivo}</li>)}</ul>
        </details>
      )}

      {registros.length > 0 && (
        <div className="imp-modo">
          <label><input type="radio" checked={modo === 'mesclar'} onChange={() => setModo('mesclar')} /> Mesclar com os {registros.length} dias que já tenho (o arquivo vence nas datas repetidas)</label>
          <label><input type="radio" checked={modo === 'substituir'} onChange={() => setModo('substituir')} /> Substituir tudo pelo arquivo</label>
        </div>
      )}

      <div className="acoes-l">
        {cancelar && <button className="btn fantasma" onClick={cancelar}>Cancelar</button>}
        <button className="btn pri" disabled={!res.registros.length} onClick={confirmar}>Importar {res.registros.length} dias</button>
      </div>
    </div>
  );
}
