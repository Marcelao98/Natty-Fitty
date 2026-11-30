import { useEffect, useRef, useState, type ReactNode } from 'react';
import { deISO, diaDaSemana, formatar as f, somarDias, type DiaSerie, type Resumo } from '@natty-fit/core';

// ---------- utilidades ----------
let tipEl: HTMLDivElement | null = null;
export function dica(html: string | null, ev?: { clientX: number; clientY: number }) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'dica'; document.body.appendChild(tipEl); }
  if (!html || !ev) { tipEl.style.opacity = '0'; return; }
  tipEl.innerHTML = html; tipEl.style.opacity = '1';
  const r = tipEl.getBoundingClientRect();
  let x = ev.clientX + 14, y = ev.clientY - r.height - 10;
  if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
  if (y < 8) y = ev.clientY + 16;
  tipEl.style.left = `${x}px`; tipEl.style.top = `${y}px`;
}

export const dataTxt = (d: string, o: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }) =>
  deISO(d).toLocaleDateString('pt-BR', o).replace('.', '');
const kc = (n: number) => Math.round(n).toLocaleString('pt-BR');

function useLargura<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e!.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function Vazio({ children }: { children: ReactNode }) {
  return <div className="vazio-grafico">{children}</div>;
}

// ---------- peso: pontos + média 7d + projeção ----------
export function GraficoPeso({ r, meta, janela, altura = 320 }: { r: Resumo; meta?: number; janela: number; altura?: number }) {
  const [ref, W] = useLargura<HTMLDivElement>();
  const [hover, setHover] = useState<DiaSerie | null>(null);
  const dados = r.serie.slice(-janela);
  const comMedia = dados.filter(d => d.media7 != null);
  if (comMedia.length < 2) return <div ref={ref}><Vazio>Registre alguns pesos e o gráfico aparece aqui.</Vazio></div>;

  const H = altura, m = { t: 18, r: 96, b: 28, l: 40 };
  const hojeD = dados.at(-1)!.data;
  const proj = r.projecao;
  // o eixo vai até um pouco depois da data prevista; a faixa cautelosa é cortada ali
  const diasProj = proj ? Math.min(Math.round(proj.dias * 1.2) + 7, 400) : 0;
  const t0 = deISO(dados[0]!.data).getTime(), t1 = deISO(hojeD).getTime() + diasProj * 864e5;
  const vals = dados.flatMap(d => [d.peso, d.media7]).filter((v): v is number => v != null);
  if (meta != null && proj) vals.push(meta);
  const y0 = Math.floor(Math.min(...vals) - 0.6), y1 = Math.ceil(Math.max(...vals) + 0.4);
  const W_ = Math.max(W, 300);
  const X = (d: string) => m.l + (deISO(d).getTime() - t0) / (t1 - t0) * (W_ - m.l - m.r);
  const Y = (v: number) => m.t + (y1 - v) / (y1 - y0) * (H - m.t - m.b);
  const passo = Math.max(1, Math.ceil((y1 - y0) / 5));
  const grade: number[] = []; for (let v = y0; v <= y1; v += passo) grade.push(v);
  const meses: string[] = [];
  for (let d = dados[0]!.data; deISO(d).getTime() <= t1; d = somarDias(d, 1)) if (d.endsWith('-01')) meses.push(d);
  const linha = comMedia.map(d => `${X(d.data)},${Y(d.media7!)}`);
  const ult = comMedia.at(-1)!;

  let faixa = '', cen = '';
  if (proj && meta != null) {
    const v0 = ult.media7!, taxa = r.tendencia!.kgPorSemana / 7;
    const pts = (k: number) => { const out: [string, number][] = []; for (let i = 0; i <= diasProj; i += 2) out.push([somarDias(hojeD, i), meta < v0 ? Math.max(meta, v0 + taxa * k * i) : Math.min(meta, v0 + taxa * k * i)]); return out; };
    const o = pts(1.25), p = pts(0.75).reverse(), c = pts(1);
    faixa = 'M' + o.map(([d, v]) => `${X(d)},${Y(v)}`).join('L') + 'L' + p.map(([d, v]) => `${X(d)},${Y(v)}`).join('L') + 'Z';
    cen = 'M' + c.map(([d, v]) => `${X(d)},${Y(v)}`).join('L');
  }

  const mover = (ev: React.MouseEvent<SVGRectElement>) => {
    const rect = (ev.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const px = (ev.clientX - rect.left) * (W_ / rect.width);
    const t = t0 + (px - m.l) / (W_ - m.l - m.r) * (t1 - t0);
    const d = dados.reduce((a, b) => Math.abs(deISO(b.data).getTime() - t) < Math.abs(deISO(a.data).getTime() - t) ? b : a);
    setHover(d);
    dica(`<b>${dataTxt(d.data, { weekday: 'short', day: '2-digit', month: 'short' })}</b>
      <div><i class="sw sw-1"></i>Média 7d <span>${d.media7 != null ? f(d.media7, 2) + ' kg' : '—'}</span></div>
      <div><i class="sw sw-2"></i>Pesagem <span>${d.peso != null ? f(d.peso) + ' kg' + (d.pesoEstimado ? ' (est.)' : '') : 'sem pesagem'}</span></div>
      <div><i class="sw sw-3"></i>Calorias <span>${d.kcal != null ? kc(d.kcal) + ' kcal' : '—'}</span></div>
      ${d.nota ? `<p>${d.nota.replace(/</g, '&lt;').slice(0, 140)}</p>` : ''}`, ev);
  };

  return (
    <div ref={ref}>
      {W > 0 && (
        <svg viewBox={`0 0 ${W_} ${H}`} width={W_} height={H} className="svg">
          <defs>
            <linearGradient id="gPesoArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--c1)" stopOpacity=".22" /><stop offset="1" stopColor="var(--c1)" stopOpacity="0" /></linearGradient>
            <filter id="brilho" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>
          {grade.map(v => <g key={v}><line x1={m.l} x2={W_ - m.r} y1={Y(v)} y2={Y(v)} className="g-grade" /><text x={m.l - 8} y={Y(v) + 4} className="g-eixo" textAnchor="end">{v}</text></g>)}
          {meses.map(d => <g key={d}><line x1={X(d)} x2={X(d)} y1={m.t} y2={H - m.b} className="g-grade g-grade-v" /><text x={X(d) + 4} y={H - 8} className="g-eixo">{dataTxt(d, { month: 'short' })}</text></g>)}
          {diasProj > 0 && <><line x1={X(hojeD)} x2={X(hojeD)} y1={m.t} y2={H - m.b} className="g-hoje" /><text x={X(hojeD) - 4} y={m.t + 10} className="g-eixo" textAnchor="end">hoje</text></>}
          {meta != null && meta >= y0 && meta <= y1 && <><line x1={m.l} x2={W_ - m.r} y1={Y(meta)} y2={Y(meta)} className="g-meta" /><text x={W_ - m.r + 8} y={Y(meta) + 4} className="g-rot">Meta {f(meta)}</text></>}
          {faixa && <path d={faixa} className="g-faixa" />}
          {cen && <path d={cen} className="g-proj" />}
          {proj && meta != null && <><circle cx={X(proj.data)} cy={Y(meta)} r={5} className="g-alvo" /><text x={X(proj.data)} y={Y(meta) + 20} className="g-rot g-rot-3" textAnchor="middle">≈ {dataTxt(proj.data)}</text></>}
          <path d={`M${linha.join('L')}L${X(ult.data)},${H - m.b}L${X(comMedia[0]!.data)},${H - m.b}Z`} fill="url(#gPesoArea)" />
          {dados.map(d => d.peso != null && <circle key={d.data} cx={X(d.data)} cy={Y(d.peso)} r={2.6} className={'g-ponto' + (d.pesoEstimado ? ' est' : '')} />)}
          <path d={`M${linha.join('L')}`} className="g-linha" filter="url(#brilho)" />
          <circle cx={X(ult.data)} cy={Y(ult.media7!)} r={5} className="g-fim" />
          <text x={W_ - m.r + 8} y={Y(ult.media7!) - 6} className="g-rot g-rot-1">Média 7d</text>
          <text x={W_ - m.r + 8} y={Y(ult.media7!) + 10} className="g-rot g-rot-1 forte">{f(ult.media7!)} kg</text>
          {hover && <><line x1={X(hover.data)} x2={X(hover.data)} y1={m.t} y2={H - m.b} className="g-cruz" />{hover.media7 != null && <circle cx={X(hover.data)} cy={Y(hover.media7)} r={5} className="g-fim" />}</>}
          <rect x={m.l} y={0} width={X(hojeD) - m.l + 6} height={H} fill="transparent" onMouseMove={mover} onMouseLeave={() => { setHover(null); dica(null); }} />
        </svg>
      )}
    </div>
  );
}

// ---------- calorias: barras + meta + média ----------
export function GraficoKcal({ r, meta, janela = 30, altura = 230 }: { r: Resumo; meta?: number; janela?: number; altura?: number }) {
  const [ref, W] = useLargura<HTMLDivElement>();
  const dados = r.serie.slice(-janela);
  if (!dados.some(d => d.kcal != null)) return <div ref={ref}><Vazio>Registre calorias ("comi 650 kcal") e as barras aparecem aqui.</Vazio></div>;
  const W_ = Math.max(W, 300), H = altura, m = { t: 16, r: 92, b: 24, l: 40 };
  const max = Math.ceil(Math.max(...dados.map(d => d.kcal ?? 0), meta ?? 0) / 500) * 500 || 500;
  const bw = (W_ - m.l - m.r) / dados.length;
  const Y = (v: number) => m.t + (1 - v / max) * (H - m.t - m.b);
  const k7 = r.serie.at(-2)?.kcalMedia7 ?? r.serie.at(-1)?.kcalMedia7;
  let lM = meta != null ? Y(meta) + 4 : 0, lK = k7 != null ? Y(k7) + 4 : 0;
  if (meta != null && k7 != null && Math.abs(Y(meta) - Y(k7)) < 16) {
    const c = (Y(meta) + Y(k7)) / 2;
    [lK, lM] = Y(meta) < Y(k7) ? [c + 12, c - 4] : [c - 4, c + 12];
  }
  const grade: number[] = []; for (let v = 0; v <= max; v += max > 3000 ? 1000 : 500) grade.push(v);
  return (
    <div ref={ref}>
      {W > 0 && (
        <svg viewBox={`0 0 ${W_} ${H}`} width={W_} height={H} className="svg">
          {grade.map(v => <g key={v}><line x1={m.l} x2={W_ - m.r} y1={Y(v)} y2={Y(v)} className="g-grade" /><text x={m.l - 8} y={Y(v) + 4} className="g-eixo" textAnchor="end">{v ? `${(v / 1000).toLocaleString('pt-BR')}k` : '0'}</text></g>)}
          {dados.map((d, i) => {
            const x = m.l + i * bw + 1, w = Math.max(2, bw - 2);
            const fds = [0, 6].includes(diaDaSemana(d.data));
            const hoje = i === dados.length - 1;
            const rr = Math.min(4, w / 2);
            return (
              <g key={d.data} className="g-barra-g"
                onMouseMove={ev => dica(`<b>${dataTxt(d.data, { weekday: 'long', day: '2-digit', month: 'short' })}</b>
                  <div><i class="sw sw-3"></i>Ingerido <span>${d.kcal != null ? kc(d.kcal) + ' kcal' : 'sem registro'}</span></div>
                  ${meta ? `<div><i class="sw sw-1"></i>Meta <span>${kc(meta)} kcal</span></div>` : ''}
                  ${d.kcal != null && meta ? `<p>${d.kcal > meta ? '+' : ''}${kc(d.kcal - meta)} kcal vs meta</p>` : ''}`, ev)}
                onMouseLeave={() => dica(null)}>
                <rect x={x - 1} y={m.t} width={bw} height={H - m.t - m.b} fill="transparent" />
                {i % 7 === (dados.length - 1) % 7 && <text x={x + w / 2} y={H - 6} className="g-eixo" textAnchor="middle">{dataTxt(d.data, { day: '2-digit' })}</text>}
                {d.kcal == null
                  ? <rect x={x} y={Y(0) - 3} width={w} height={3} rx={1.5} className="g-barra-vazia" />
                  : <path d={`M${x},${Y(0)}V${Y(d.kcal) + rr}q0,-${rr} ${rr},-${rr}h${w - 2 * rr}q${rr},0 ${rr},${rr}V${Y(0)}Z`} className={'g-barra' + (fds ? ' fds' : '') + (hoje ? ' hoje' : '')} />}
              </g>
            );
          })}
          {meta != null && <><line x1={m.l} x2={W_ - m.r} y1={Y(meta)} y2={Y(meta)} className="g-meta" /><text x={W_ - m.r + 8} y={lM} className="g-rot">Meta {kc(meta)}</text></>}
          {k7 != null && <><line x1={m.l} x2={W_ - m.r} y1={Y(k7)} y2={Y(k7)} className="g-media-k" /><text x={W_ - m.r + 8} y={lK} className="g-rot g-rot-1">Média {kc(Math.round(k7 / 10) * 10)}</text></>}
        </svg>
      )}
    </div>
  );
}

// ---------- por dia da semana ----------
const NOMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export function PorDiaDaSemana({ valores, meta }: { valores: (number | null)[]; meta?: number }) {
  const max = Math.max(...valores.map(v => v ?? 0), meta ?? 0);
  if (!max) return <Vazio>Sem calorias suficientes ainda.</Vazio>;
  return (
    <div className="dow">
      {[1, 2, 3, 4, 5, 6, 0].map(w => {
        const v = valores[w];
        return (
          <div key={w} className="dow-l" onMouseMove={ev => dica(`<b>${NOMES[w]} · média</b><div>${v != null ? kc(v) + ' kcal' : 'sem dados'}${meta ? ` <span>meta ${kc(meta)}</span>` : ''}</div>`, ev)} onMouseLeave={() => dica(null)}>
            <span className="dow-n">{NOMES[w]}</span>
            <span className="dow-t">
              <span className={'dow-b' + (meta && v && v > meta + 200 ? ' alto' : '')} style={{ width: `${((v ?? 0) / max) * 100}%` }} />
              {meta && <span className="dow-m" style={{ left: `${(meta / max) * 100}%` }} />}
            </span>
            <span className="dow-v">{v != null ? kc(v) : '—'}</span>
          </div>
        );
      })}
    </div>
  );
}

// ---------- constância ----------
export function Constancia({ serie, semanas = 20 }: { serie: DiaSerie[]; semanas?: number }) {
  if (!serie.length) return <Vazio>Nada registrado ainda.</Vazio>;
  const lista = serie.slice(-semanas * 7);
  const desloc = (diaDaSemana(lista[0]!.data) + 6) % 7;
  const cols = Math.ceil((desloc + lista.length) / 7);
  return (
    <div className="mapa" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
      {Array.from({ length: desloc }, (_, i) => <i key={'x' + i} className="h-x" />)}
      {lista.map(d => {
        const n = Number(d.peso != null) + Number(d.kcal != null);
        return <i key={d.data} className={'h' + n} onMouseMove={ev => dica(`<b>${dataTxt(d.data, { weekday: 'short', day: '2-digit', month: 'short' })}</b><div>${n === 2 ? 'Peso + calorias' : n === 1 ? (d.peso != null ? 'Só peso' : 'Só calorias') : 'Sem registro'}</div>`, ev)} onMouseLeave={() => dica(null)} />;
      })}
    </div>
  );
}

// ---------- sparkline ----------
export function Spark({ serie, n = 21 }: { serie: DiaSerie[]; n?: number }) {
  const v = serie.slice(-n).map(d => d.media7).filter((x): x is number => x != null);
  if (v.length < 2) return null;
  const W = 240, H = 36, lo = Math.min(...v), hi = Math.max(...v);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="spark">
      <path d={'M' + v.map((y, i) => `${(i / (v.length - 1)) * (W - 4) + 2},${2 + ((hi - y) / (hi - lo || 1)) * (H - 4)}`).join('L')} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
