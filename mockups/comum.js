// Natty Fit — mockups. Dados 100% FICTÍCIOS + mini biblioteca de gráficos em SVG.
// Nada aqui vira código do app; é só pra aprovar o visual.

const NF = (() => {
  // ---------- dados fictícios ----------
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;

  const META_PESO = 72.0, META_KCAL = 1900, INICIO = 82.6;
  const dias = [];
  const fim = new Date('2026-11-30T12:00:00');
  const N = 140;
  let real = INICIO;
  for (let i = N - 1; i >= 0; i--) {
    const d = new Date(fim); d.setDate(fim.getDate() - i);
    const dow = d.getDay();
    const fds = dow === 6 || dow === 0;
    let kcal = Math.round((META_KCAL - 80 + gauss() * 180 + (fds ? 650 + rnd() * 900 : 0)) / 10) * 10;
    real -= 0.052 + gauss() * 0.01;
    let peso = +(real + gauss() * 0.45 + (dow === 1 ? 0.35 : 0)).toFixed(1);
    const semPeso = rnd() < 0.12, semKcal = rnd() < 0.06;
    dias.push({ data: d, kcal: semKcal ? null : kcal, peso: semPeso ? null : peso });
  }
  dias[dias.length - 1].kcal = 1240; // hoje, parcial

  // média móvel de 7 dias (ignora dias sem peso)
  dias.forEach((x, i) => {
    const jan = dias.slice(Math.max(0, i - 6), i + 1);
    const p = jan.filter(j => j.peso != null).map(j => j.peso);
    const k = jan.filter(j => j.kcal != null).map(j => j.kcal);
    x.media = p.length ? p.reduce((a, b) => a + b) / p.length : null;
    x.kcalMedia = k.length ? k.reduce((a, b) => a + b) / k.length : null;
  });

  const ult = dias[dias.length - 1];
  const media = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const ult28 = dias.slice(-28);
  // tendência: regressão linear da média nos últimos 28 dias
  const ys = ult28.map(d => d.media), xs = ys.map((_, i) => i);
  const mx = media(xs), my = media(ys);
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const ritmoSemana = slope * 7; // kg/sem (negativo = perdendo)
  const kcal28 = media(ult28.filter(d => d.kcal != null).slice(0, -1).map(d => d.kcal));
  const gasto = Math.round((kcal28 - slope * 7700) / 10) * 10;
  const diasAteMeta = (ult.media - META_PESO) / -slope;
  const dataMeta = new Date(fim); dataMeta.setDate(fim.getDate() + Math.round(diasAteMeta));
  const dataMetaOtim = new Date(fim); dataMetaOtim.setDate(fim.getDate() + Math.round(diasAteMeta / 1.25));
  const dataMetaPess = new Date(fim); dataMetaPess.setDate(fim.getDate() + Math.round(diasAteMeta / 0.75));
  let seq = 0;
  for (let i = dias.length - 1; i >= 0 && (dias[i].peso != null || dias[i].kcal != null); i--) seq++;
  const ult30 = dias.slice(-31, -1).filter(d => d.kcal != null);
  const aderencia = Math.round(100 * ult30.filter(d => d.kcal <= META_KCAL + 100).length / ult30.length);
  const porDow = [0, 1, 2, 3, 4, 5, 6].map(w => {
    const k = dias.filter(d => d.data.getDay() === w && d.kcal != null).slice(0, -0 || undefined).map(d => d.kcal);
    return Math.round(media(k));
  });
  const semanaAtras = dias[dias.length - 8].media;
  const inicioMedia = dias[6].media;

  const stats = {
    META_PESO, META_KCAL,
    mediaHoje: ult.media, pesoHoje: dias.findLast(d => d.peso != null).peso,
    varSemana: ult.media - semanaAtras, perdido: inicioMedia - ult.media, inicio: inicioMedia,
    ritmoSemana, gasto, deficit: gasto - kcal28, kcal28, kcalHoje: ult.kcal,
    dataMeta, dataMetaOtim, dataMetaPess, seq, aderencia, porDow,
    progresso: (inicioMedia - ult.media) / (inicioMedia - META_PESO),
    registros: dias.filter(d => d.peso != null || d.kcal != null).length,
  };

  // ---------- helpers ----------
  const fmt = (n, c = 1) => n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const fmtData = (d, o = { day: '2-digit', month: 'short' }) => d.toLocaleDateString('pt-BR', o).replace('.', '');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  let tip;
  const tooltip = (html, ev) => {
    if (!tip) { tip = document.createElement('div'); tip.className = 'nf-tip'; document.body.appendChild(tip); }
    if (!html) { tip.style.opacity = 0; return; }
    tip.innerHTML = html; tip.style.opacity = 1;
    const r = tip.getBoundingClientRect();
    let x = ev.clientX + 14, y = ev.clientY - r.height - 10;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
    if (y < 8) y = ev.clientY + 16;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  };

  // ---------- gráfico de peso: pontos diários + média 7d + projeção ----------
  function graficoPeso(host, { janela = 90, projetar = true, altura = 300 } = {}) {
    host.innerHTML = '';
    const W = host.clientWidth || 800, H = altura;
    const m = { t: 18, r: 92, b: 28, l: 40 };
    const dados = dias.slice(-janela);
    const diasProj = projetar ? Math.min(Math.round((stats.dataMetaPess - fim) / 864e5) + 4, 120) : 0;
    const t0 = dados[0].data.getTime(), t1 = fim.getTime() + diasProj * 864e5;
    const vals = dados.flatMap(d => [d.peso, d.media]).filter(v => v != null).concat([stats.META_PESO]);
    const y0 = Math.floor(Math.min(...vals) - 0.6), y1 = Math.ceil(Math.max(...vals) + 0.3);
    const X = t => m.l + (t - t0) / (t1 - t0) * (W - m.l - m.r);
    const Y = v => m.t + (y1 - v) / (y1 - y0) * (H - m.t - m.b);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'nf-svg' }, host);
    const defs = el('defs', {}, svg);
    const g = el('linearGradient', { id: 'gArea' + host.id, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#F2D58F', 'stop-opacity': .22 }, g);
    el('stop', { offset: 1, 'stop-color': '#F2D58F', 'stop-opacity': 0 }, g);
    const glow = el('filter', { id: 'glow' + host.id, x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    el('feGaussianBlur', { stdDeviation: 3, result: 'b' }, glow);
    const mg = el('feMerge', {}, glow); el('feMergeNode', { in: 'b' }, mg); el('feMergeNode', { in: 'SourceGraphic' }, mg);

    // grade
    const passo = (y1 - y0) > 6 ? 2 : 1;
    for (let v = y0; v <= y1; v += passo) {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: 'nf-grid' }, svg);
      el('text', { x: m.l - 8, y: Y(v) + 4, class: 'nf-axis', 'text-anchor': 'end' }, svg).textContent = v;
    }
    // meses
    let mesAnt = -1;
    for (let t = t0; t <= t1; t += 864e5) {
      const d = new Date(t);
      if (d.getDate() === 1 && d.getMonth() !== mesAnt) {
        mesAnt = d.getMonth();
        el('line', { x1: X(t), x2: X(t), y1: m.t, y2: H - m.b, class: 'nf-grid nf-grid-v' }, svg);
        el('text', { x: X(t) + 4, y: H - 8, class: 'nf-axis' }, svg).textContent = fmtData(d, { month: 'short' });
      }
    }
    // hoje
    el('line', { x1: X(fim), x2: X(fim), y1: m.t, y2: H - m.b, class: 'nf-hoje' }, svg);
    el('text', { x: X(fim) - 4, y: m.t + 10, class: 'nf-axis', 'text-anchor': 'end' }, svg).textContent = 'hoje';

    // meta
    el('line', { x1: m.l, x2: W - m.r, y1: Y(stats.META_PESO), y2: Y(stats.META_PESO), class: 'nf-meta' }, svg);
    el('text', { x: W - m.r + 8, y: Y(stats.META_PESO) + 4, class: 'nf-lbl nf-lbl-meta' }, svg).textContent = `Meta ${fmt(stats.META_PESO)}`;

    // projeção (faixa + linha tracejada)
    if (projetar) {
      const tA = fim.getTime(), vA = stats.mediaHoje;
      const ptsAt = (taxa) => { const out = []; for (let k = 0; k <= diasProj; k += 2) out.push([tA + k * 864e5, Math.max(stats.META_PESO, vA + taxa * k)]); return out; };
      const r = stats.ritmoSemana / 7;
      const otim = ptsAt(r * 1.25), pess = ptsAt(r * 0.75), cen = ptsAt(r);
      const d = 'M' + otim.map(p => `${X(p[0])},${Y(p[1])}`).join('L') + 'L' + pess.reverse().map(p => `${X(p[0])},${Y(p[1])}`).join('L') + 'Z';
      el('path', { d, class: 'nf-faixa' }, svg);
      el('path', { d: 'M' + cen.map(p => `${X(p[0])},${Y(p[1])}`).join('L'), class: 'nf-proj' }, svg);
      const xm = X(stats.dataMeta.getTime());
      el('circle', { cx: xm, cy: Y(stats.META_PESO), r: 5, class: 'nf-alvo' }, svg);
      el('text', { x: xm, y: Y(stats.META_PESO) + 20, class: 'nf-lbl nf-lbl-proj', 'text-anchor': 'middle' }, svg).textContent = '≈ ' + fmtData(stats.dataMeta);
    }

    // área + linha da média
    const linha = dados.filter(d => d.media != null).map(d => [X(d.data.getTime()), Y(d.media)]);
    el('path', { d: 'M' + linha.map(p => p.join(',')).join('L') + `L${linha.at(-1)[0]},${H - m.b}L${linha[0][0]},${H - m.b}Z`, fill: `url(#gArea${host.id})` }, svg);
    // pontos diários
    dados.forEach(d => { if (d.peso != null) el('circle', { cx: X(d.data.getTime()), cy: Y(d.peso), r: 2.6, class: 'nf-ponto' }, svg); });
    el('path', { d: 'M' + linha.map(p => p.join(',')).join('L'), class: 'nf-linha', filter: `url(#glow${host.id})` }, svg);
    const lp = linha.at(-1);
    el('circle', { cx: lp[0], cy: lp[1], r: 5, class: 'nf-fim' }, svg);
    el('text', { x: W - m.r + 8, y: lp[1] - 6, class: 'nf-lbl nf-lbl-media' }, svg).textContent = `Média 7d`;
    el('text', { x: W - m.r + 8, y: lp[1] + 10, class: 'nf-lbl nf-lbl-media nf-strong' }, svg).textContent = `${fmt(stats.mediaHoje)} kg`;

    // hover
    const cross = el('line', { y1: m.t, y2: H - m.b, class: 'nf-cross', opacity: 0 }, svg);
    const dot = el('circle', { r: 5, class: 'nf-fim', opacity: 0 }, svg);
    const hit = el('rect', { x: m.l, y: 0, width: X(fim) - m.l + 6, height: H, fill: 'transparent' }, svg);
    hit.addEventListener('mousemove', ev => {
      const r = svg.getBoundingClientRect();
      const px = (ev.clientX - r.left) * (W / r.width);
      const t = t0 + (px - m.l) / (W - m.l - m.r) * (t1 - t0);
      const d = dados.reduce((a, b) => Math.abs(b.data - t) < Math.abs(a.data - t) ? b : a);
      cross.setAttribute('x1', X(d.data)); cross.setAttribute('x2', X(d.data)); cross.setAttribute('opacity', 1);
      dot.setAttribute('cx', X(d.data)); dot.setAttribute('cy', Y(d.media)); dot.setAttribute('opacity', 1);
      tooltip(`<b>${fmtData(d.data, { weekday: 'short', day: '2-digit', month: 'short' })}</b>
        <div><i class="sw sw-g"></i>Média 7d <span>${fmt(d.media, 2)} kg</span></div>
        <div><i class="sw sw-l"></i>Pesagem <span>${d.peso != null ? fmt(d.peso) + ' kg' : 'sem pesagem'}</span></div>
        <div><i class="sw sw-c"></i>Calorias <span>${d.kcal != null ? d.kcal.toLocaleString('pt-BR') + ' kcal' : '—'}</span></div>`, ev);
    });
    hit.addEventListener('mouseleave', () => { cross.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); tooltip(null); });
  }

  // ---------- barras de calorias com linha da meta ----------
  function graficoKcal(host, { janela = 30, altura = 220 } = {}) {
    host.innerHTML = '';
    const W = host.clientWidth || 600, H = altura;
    const m = { t: 16, r: 84, b: 24, l: 40 };
    const dados = dias.slice(-janela);
    const max = Math.ceil(Math.max(...dados.map(d => d.kcal || 0), stats.META_KCAL) / 500) * 500;
    const bw = (W - m.l - m.r) / dados.length;
    const Y = v => m.t + (1 - v / max) * (H - m.t - m.b);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'nf-svg' }, host);
    for (let v = 0; v <= max; v += 1000) {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: 'nf-grid' }, svg);
      el('text', { x: m.l - 8, y: Y(v) + 4, class: 'nf-axis', 'text-anchor': 'end' }, svg).textContent = v ? (v / 1000) + 'k' : '0';
    }
    dados.forEach((d, i) => {
      const x = m.l + i * bw + 1, w = Math.max(2, bw - 2);
      const fds = [0, 6].includes(d.data.getDay());
      if (i % 7 === (janela - 1) % 7) el('text', { x: x + w / 2, y: H - 6, class: 'nf-axis', 'text-anchor': 'middle' }, svg).textContent = fmtData(d.data, { day: '2-digit' });
      const g = el('g', { class: 'nf-bar-g' }, svg);
      el('rect', { x: x - 1, y: m.t, width: bw, height: H - m.t - m.b, fill: 'transparent' }, g);
      if (d.kcal == null) { el('rect', { x, y: Y(0) - 3, width: w, height: 3, rx: 1.5, class: 'nf-bar-vazia' }, g); }
      else {
        const h = Y(0) - Y(d.kcal);
        const hoje = i === dados.length - 1;
        el('path', { d: `M${x},${Y(0)}V${Y(d.kcal) + 4}q0,-4 4,-4h${w - 8}q4,0 4,4V${Y(0)}Z`, class: 'nf-bar' + (hoje ? ' nf-bar-hoje' : '') + (fds ? ' nf-bar-fds' : '') }, g);
      }
      g.addEventListener('mousemove', ev => tooltip(`<b>${fmtData(d.data, { weekday: 'long', day: '2-digit', month: 'short' })}</b>
        <div><i class="sw sw-c"></i>Ingerido <span>${d.kcal != null ? d.kcal.toLocaleString('pt-BR') + ' kcal' : 'sem registro'}</span></div>
        <div><i class="sw sw-g"></i>Meta <span>${stats.META_KCAL.toLocaleString('pt-BR')} kcal</span></div>
        ${d.kcal != null ? `<div class="dim">${d.kcal > stats.META_KCAL ? '+' : ''}${(d.kcal - stats.META_KCAL).toLocaleString('pt-BR')} kcal vs meta</div>` : ''}`, ev));
      g.addEventListener('mouseleave', () => tooltip(null));
    });
    const k7 = dias.at(-2).kcalMedia;
    const yM = Y(stats.META_KCAL), yK = Y(k7);
    let lM = yM + 4, lK = yK + 4;
    if (Math.abs(yM - yK) < 16) { const c = (yM + yK) / 2; lK = c - 4; lM = c + 12; if (yM < yK) [lK, lM] = [lM, lK]; }
    el('line', { x1: m.l, x2: W - m.r, y1: yM, y2: yM, class: 'nf-meta' }, svg);
    el('text', { x: W - m.r + 8, y: lM, class: 'nf-lbl nf-lbl-meta' }, svg).textContent = 'Meta ' + stats.META_KCAL.toLocaleString('pt-BR');
    el('line', { x1: m.l, x2: W - m.r, y1: yK, y2: yK, class: 'nf-media-k' }, svg);
    el('text', { x: W - m.r + 8, y: lK, class: 'nf-lbl nf-lbl-media' }, svg).textContent = 'Média ' + (Math.round(k7 / 10) * 10).toLocaleString('pt-BR');
  }

  // ---------- calorias médias por dia da semana ----------
  function graficoSemana(host) {
    host.innerHTML = '';
    const nomes = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const ordem = [1, 2, 3, 4, 5, 6, 0];
    const max = Math.max(...stats.porDow);
    ordem.forEach(w => {
      const v = stats.porDow[w];
      const row = document.createElement('div'); row.className = 'nf-dow';
      row.innerHTML = `<span class="nf-dow-n">${nomes[w]}</span><span class="nf-dow-t"><span class="nf-dow-b${v > stats.META_KCAL + 200 ? ' alto' : ''}" style="width:${v / max * 100}%"></span><span class="nf-dow-m" style="left:${stats.META_KCAL / max * 100}%"></span></span><span class="nf-dow-v">${v.toLocaleString('pt-BR')}</span>`;
      row.addEventListener('mousemove', ev => tooltip(`<b>${nomes[w]} — média</b><div>${v.toLocaleString('pt-BR')} kcal <span class="dim">(meta ${stats.META_KCAL.toLocaleString('pt-BR')})</span></div>`, ev));
      row.addEventListener('mouseleave', () => tooltip(null));
      host.appendChild(row);
    });
  }

  // ---------- mapa de constância (estilo calendário) ----------
  function mapaConstancia(host, semanas = 20) {
    host.innerHTML = '';
    const grid = document.createElement('div'); grid.className = 'nf-heat';
    const ini = dias.length - semanas * 7;
    const desloc = (dias[Math.max(0, ini)].data.getDay() + 6) % 7;
    for (let k = 0; k < desloc; k++) grid.appendChild(Object.assign(document.createElement('i'), { className: 'h-x' }));
    const lista = dias.slice(Math.max(0, ini));
    grid.style.gridTemplateColumns = `repeat(${Math.ceil((desloc + lista.length) / 7)}, 1fr)`;
    lista.forEach(d => {
      const n = (d.peso != null) + (d.kcal != null);
      const c = document.createElement('i'); c.className = 'h' + n;
      c.addEventListener('mousemove', ev => tooltip(`<b>${fmtData(d.data, { weekday: 'short', day: '2-digit', month: 'short' })}</b><div>${n === 2 ? 'Peso + calorias' : n === 1 ? (d.peso != null ? 'Só peso' : 'Só calorias') : 'Sem registro'}</div>`, ev));
      c.addEventListener('mouseleave', () => tooltip(null));
      grid.appendChild(c);
    });
    host.appendChild(grid);
  }

  // ---------- anel de progresso ----------
  function anel(host, frac, { tam = 120, esp = 10 } = {}) {
    host.innerHTML = '';
    const r = (tam - esp) / 2, c = 2 * Math.PI * r;
    const svg = el('svg', { viewBox: `0 0 ${tam} ${tam}`, width: tam, height: tam }, host);
    const defs = el('defs', {}, svg);
    const g = el('linearGradient', { id: 'gAnel' + host.id, x1: 0, y1: 0, x2: 1, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#9FDCF5' }, g); el('stop', { offset: .5, 'stop-color': '#C9BDF2' }, g); el('stop', { offset: 1, 'stop-color': '#F2D58F' }, g);
    el('circle', { cx: tam / 2, cy: tam / 2, r, fill: 'none', stroke: 'rgba(255,255,255,.07)', 'stroke-width': esp }, svg);
    el('circle', { cx: tam / 2, cy: tam / 2, r, fill: 'none', stroke: `url(#gAnel${host.id})`, 'stroke-width': esp, 'stroke-linecap': 'round', 'stroke-dasharray': `${c * frac} ${c}`, transform: `rotate(-90 ${tam / 2} ${tam / 2})` }, svg);
  }

  // ---------- sparkline ----------
  function spark(host, campo = 'media', n = 30) {
    host.innerHTML = '';
    const W = host.clientWidth || 160, H = host.clientHeight || 36;
    const v = dias.slice(-n).map(d => d[campo]).filter(x => x != null);
    const lo = Math.min(...v), hi = Math.max(...v);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H }, host);
    el('path', { d: 'M' + v.map((y, i) => `${i / (v.length - 1) * (W - 4) + 2},${2 + (hi - y) / (hi - lo || 1) * (H - 4)}`).join('L'), class: 'nf-spark' }, svg);
  }

  // ---------- chat (regras simples, só demonstração) ----------
  function chat(log, form, input, trat = 'mestre') {
    const add = (quem, txt) => {
      const b = document.createElement('div'); b.className = 'msg ' + quem; b.innerHTML = txt;
      log.appendChild(b); log.scrollTop = log.scrollHeight;
    };
    form.addEventListener('submit', e => {
      e.preventDefault();
      const t = input.value.trim(); if (!t) return;
      add('eu', t); input.value = '';
      const n = t.toLowerCase().replace(',', '.');
      let r;
      let mm;
      if ((mm = n.match(/peso\s*(\d+(\.\d+)?)/))) r = `Registrado, ${trat}: <b>${fmt(+mm[1])} kg</b>. A média da semana está em <b>${fmt(stats.mediaHoje)}</b>. Olho a média, não o dia.`;
      else if ((mm = n.match(/(\d{2,4})\s*kcal/))) r = `Anotei <b>${(+mm[1]).toLocaleString('pt-BR')} kcal</b>. Hoje somam <b>${(stats.kcalHoje + +mm[1]).toLocaleString('pt-BR')}</b> de ${stats.META_KCAL.toLocaleString('pt-BR')}.`;
      else if (/salva|backup/.test(n)) r = `Backup guardado, ${trat}. ${stats.registros} dias de dados, seguros comigo.`;
      else if (/como estou|resumo/.test(n)) r = `Média 7d: <b>${fmt(stats.mediaHoje)} kg</b> (${fmt(stats.varSemana, 1)} na semana). Ritmo de ${fmt(-stats.ritmoSemana, 2)} kg/sem. Meta por volta de <b>${fmtData(stats.dataMeta)}</b>.`;
      else r = `Ainda estou aprendendo essa frase. Tente "peso 82,4" ou "comi 650 kcal".`;
      setTimeout(() => add('natty', r), 450);
    });
    return add;
  }

  return { dias, stats, fmt, fmtData, graficoPeso, graficoKcal, graficoSemana, mapaConstancia, anel, spark, chat, tooltip };
})();
