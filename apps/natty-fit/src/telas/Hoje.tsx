import { useState } from 'react';
import { abertura, formatar as f, observacoes } from '@natty-fit/core';
import { useDados } from '../estado.tsx';
import { Constancia, GraficoKcal, GraficoPeso, PorDiaDaSemana, Spark, dataTxt } from '../componentes/graficos.tsx';
import { Texto } from '../componentes/Chat.tsx';

const kc = (n: number) => Math.round(n).toLocaleString('pt-BR');
const sinal = (n: number) => (n > 0.04 ? '+' : n < -0.04 ? '−' : '') + f(Math.abs(n));

export function Hoje({ falar }: { falar: (t: string) => void }) {
  const { resumo: r, perfil } = useDados();
  const [janela, setJanela] = useState(90);
  const meta = perfil.metaPeso, metaK = perfil.metaKcal;
  const hoje = r.hoje;
  const kcalHoje = hoje?.kcal ?? 0;
  const balao = abertura(r, perfil).join(' ');
  const obs = observacoes(r, perfil);
  const agora = new Date();
  const ola = agora.getHours() < 12 ? 'Bom dia' : agora.getHours() < 18 ? 'Boa tarde' : 'Boa noite';
  const tratamento = perfil.tratamento || 'mestre';

  const marcos: number[] = [];
  if (meta != null && r.mediaInicial != null && r.mediaInicial > meta) {
    const passo = r.mediaInicial - meta > 12 ? 4 : 2;
    for (let k = Math.floor(r.mediaInicial) - 1; k > meta; k -= passo) marcos.push(k);
  }
  const pos = (v: number) => (r.mediaInicial! - v) / (r.mediaInicial! - meta!) * 100;
  const perdido = r.totalVariacao != null ? -r.totalVariacao : 0;

  return (
    <>
      <section className="hero">
        <div className="hero-e">
          <div className="ola">{ola}, <em>{tratamento}</em>. {agora.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}.</div>
          <div className="rotulo">Peso · média de 7 dias</div>
          <div className="grande">{f(r.mediaAtual)}<small>kg</small></div>
          <div className="chips">
            {r.variacaoSemana != null && <span className={'chip' + (r.variacaoSemana < 0 ? ' bom' : '')}>semana <b>{sinal(r.variacaoSemana)} kg</b></span>}
            {r.totalVariacao != null && <span className="chip">total <b>{sinal(r.totalVariacao)} kg</b></span>}
            {r.ultimoPeso && <span className="chip">{r.ultimoPeso.data === hoje?.data ? 'pesagem hoje' : `última pesagem (${dataTxt(r.ultimoPeso.data)})`} <b>{f(r.ultimoPeso.kg)}</b></span>}
            {r.tendencia && <span className="chip">ritmo <b>{f(-r.tendencia.kgPorSemana, 2)} kg/sem</b></span>}
          </div>

          {meta != null && r.progresso != null && (
            <div className="jornada">
              <div className="jornada-h"><span>Início <b>{f(r.mediaInicial)} kg</b></span><span><b className="destaque">{Math.round(r.progresso * 100)}%</b> do caminho</span><span>Meta <b>{f(meta)} kg</b></span></div>
              <div className="trilho">
                <div className="trilho-p" style={{ width: `${r.progresso * 100}%` }} />
                {marcos.map(k => <div key={k} className={'marco' + (r.mediaAtual! <= k ? ' ok' : '')} style={{ left: `${pos(k)}%` }}><span>{k}</span></div>)}
                <div className="eu" style={{ left: `${r.progresso * 100}%` }} />
              </div>
            </div>
          )}

          <div className="previsao">
            {r.projecao ? (
              <>
                <div><div className="rotulo" style={{ margin: '0 0 4px' }}>Meta prevista</div><div className="previsao-d">{dataTxt(r.projecao.data, { day: '2-digit', month: 'short', year: 'numeric' })}</div></div>
                <div className="previsao-t">Faixa provável entre <b>{dataTxt(r.projecao.otimista)}</b> e <b>{dataTxt(r.projecao.cautelosa)}</b>, no ritmo das últimas 4 semanas. Eu recalculo a cada registro.</div>
              </>
            ) : (
              <div className="previsao-t">{meta == null ? 'Defina uma meta em Ajustes e eu calculo quando você chega lá.' : 'Preciso de umas semanas de tendência pra prever a data da meta.'}</div>
            )}
          </div>
        </div>
        <div className="hero-d">
          <div className="halo" />
          <img src="/natty-fit.webp" alt="Natty, robô assistente, em roupa de academia" />
          {balao && (
            <div className="balao">
              <div className="quem">Natty</div>
              <div><Texto t={balao} /></div>
              <div className="balao-a">
                <button onClick={() => falar('como estou?')}>Resumo</button>
                <button onClick={() => falar('ajuda')}>O que você entende?</button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="bento">
        <div className="holo c3 mini"><div className="k">Na semana</div><div className="v">{r.variacaoSemana != null ? sinal(r.variacaoSemana) : '—'}<small>kg</small></div><div className="x">média vs 7 dias atrás</div><Spark serie={r.serie} /></div>
        <div className="holo c3 mini">
          <div className="k">Calorias hoje</div>
          <div className="v">{kc(kcalHoje)}{metaK ? <small>/ {kc(metaK)}</small> : <small>kcal</small>}</div>
          {metaK ? <><div className="barra"><i style={{ width: `${Math.min(100, (kcalHoje / metaK) * 100)}%` }} /></div><div className="x">{kcalHoje <= metaK ? `restam ${kc(metaK - kcalHoje)} kcal` : `${kc(kcalHoje - metaK)} acima da meta`}</div></> : <div className="x">sem meta de calorias</div>}
        </div>
        <div className="holo c3 mini"><div className="k">Sequência</div><div className="v">{r.sequencia}<small>dias</small></div><div className="x">{r.diasRegistrados} dias registrados no total</div></div>
        <div className="holo c3 mini">
          <div className="k">Dias na meta · 30d</div>
          <div className="v">{r.aderencia != null ? Math.round(r.aderencia * 100) : '—'}<small>%</small></div>
          <div className="barra"><i style={{ width: `${(r.aderencia ?? 0) * 100}%` }} /></div><div className="x">calorias até a meta + 100</div>
        </div>

        <div className="holo c12">
          <div className="holo-h">
            <div><h3>Evolução do peso</h3>
              <div className="legenda"><span><i className="lg-linha" />Média 7 dias</span><span><i className="lg-ponto" />Pesagem do dia</span>{r.projecao && <span><i className="lg-trac" />Projeção · faixa otimista ↔ cautelosa</span>}</div></div>
            <div className="seg">{[[30, '30d'], [90, '90d'], [180, '6m'], [100000, 'Tudo']].map(([j, n]) => <button key={j} className={janela === j ? 'on' : ''} onClick={() => setJanela(j as number)}>{n}</button>)}</div>
          </div>
          <GraficoPeso r={r} meta={meta} janela={janela} />
        </div>

        <div className="holo c8">
          <div className="holo-h"><div><h3>Calorias · últimos 30 dias</h3><div className="sub">Ciano = dia útil · lilás = fim de semana · dourada = média 7d · tracejada = meta</div></div></div>
          <GraficoKcal r={r} meta={metaK} />
        </div>
        <div className="holo c4">
          <h3>Gasto estimado</h3><div className="sub">Aprendido com os seus dados (28 dias)</div>
          {r.gasto ? (
            <>
              <div className="eq">
                <div className="b o"><div className="v">{kc(r.gasto.kcal)}</div><div className="k">gasto/dia</div></div><div className="op">−</div>
                <div className="b"><div className="v">{kc(r.gasto.ingestaoMedia)}</div><div className="k">ingestão</div></div><div className="op">=</div>
                <div className="b"><div className="v c">{kc(r.gasto.deficit)}</div><div className="k">{r.gasto.deficit >= 0 ? 'déficit' : 'superávit'}</div></div>
              </div>
              <div className="nota">Ingestão média − variação da média de peso × 7.700 kcal/kg. {Math.round(r.gasto.cobertura * 100)}% dos dias têm calorias; dias sem registro deixam a estimativa menos precisa.</div>
            </>
          ) : <div className="nota">Preciso de pelo menos 14 dias com calorias e pesagens pra estimar seu gasto.</div>}
        </div>

        <div className="holo c4"><h3>Por dia da semana</h3><div className="sub">Calorias médias · marca = meta</div><div style={{ marginTop: 14 }}><PorDiaDaSemana valores={r.porDiaDaSemana} meta={metaK} /></div></div>
        <div className="holo c4"><h3>Constância</h3><div className="sub">Últimas 20 semanas</div><div style={{ marginTop: 14 }}><Constancia serie={r.serie} /></div>
          <div className="mapa-leg"><span><i className="h0" />nada</span><span><i className="h1" />parcial</span><span><i className="h2" />peso + kcal</span></div></div>
        <div className="holo c4"><h3>Marcos</h3><div className="sub">A Natty comemora cada um</div>
          <div className="conquistas">
            {[1, 2, 3, 5, 7, 10].map(k => <div key={k} className={'conq' + (perdido >= k ? '' : ' off')}><div className="i">◆</div>−{k} kg</div>)}
          </div>
        </div>

        {obs.length > 0 && (
          <div className="holo c12">
            <h3 style={{ marginBottom: 14 }}>A Natty notou</h3>
            <div className="obs">{obs.map((o, i) => <div key={i} className="obs-i"><i>{o.icone}</i><div><Texto t={o.texto} /></div></div>)}</div>
          </div>
        )}
      </section>
    </>
  );
}
