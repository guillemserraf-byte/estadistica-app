/* Gráficos SVG. Colores fijos (fondo blanco) para que la imagen exportada sea legible. */
(function () {
'use strict';
const C = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#4b5563', '#be185d'];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = v => { if (!isFinite(v)) return ''; const a = Math.abs(v); return a && (a >= 1e5 || a < 1e-3) ? v.toExponential(1) : String(+v.toPrecision(5)); };
function ticks(lo, hi, n = 5) {
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}
const pad = (lo, hi) => { const d = (hi - lo) || Math.abs(lo) || 1; return [lo - d * 0.06, hi + d * 0.06]; };
function frame({ title, xlabel, ylabel, xr, yr, W = 360, H = 270, xt, yt, ml = 46, small }) {
  const mr = 12, mt = title ? 26 : 10, mb = xlabel ? 36 : 22, w = W - ml - mr, h = H - mt - mb;
  const X = v => ml + (v - xr[0]) / (xr[1] - xr[0]) * w, Y = v => mt + h - (v - yr[0]) / (yr[1] - yr[0]) * h;
  let s = `<rect width="${W}" height="${H}" fill="#fff"/>`;
  if (title) s += `<text x="${W / 2}" y="16" text-anchor="middle" font-size="12" font-weight="600">${esc(title)}</text>`;
  for (const t of (yt || ticks(yr[0], yr[1]))) { const v = typeof t === 'object' ? t.v : t; s += `<line x1="${ml}" x2="${ml + w}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e5e7eb"/><text x="${ml - 4}" y="${Y(v) + 3}" text-anchor="end" font-size="9">${esc(typeof t === 'object' ? t.l : fmt(t))}</text>`; }
  for (const t of (xt || ticks(xr[0], xr[1]))) { const v = typeof t === 'object' ? t.v : t; s += `<line x1="${X(v)}" x2="${X(v)}" y1="${mt + h}" y2="${mt + h + 3}" stroke="#6b7280"/><text x="${X(v)}" y="${mt + h + 13}" text-anchor="middle" font-size="9">${esc(typeof t === 'object' ? t.l : fmt(t))}</text>`; }
  s += `<path d="M${ml} ${mt}V${mt + h}H${ml + w}" fill="none" stroke="#6b7280"/>`;
  if (xlabel) s += `<text x="${ml + w / 2}" y="${H - 6}" text-anchor="middle" font-size="10">${esc(xlabel)}</text>`;
  if (ylabel) s += `<text transform="translate(10 ${mt + h / 2}) rotate(-90)" text-anchor="middle" font-size="10">${esc(ylabel)}</text>`;
  return { X, Y, s, W, H, ml, mt, w, h };
}
const wrap = (f, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.W} ${f.H}" width="${f.W}" height="${f.H}" font-family="Helvetica,Arial,sans-serif" fill="#111">${f.s}${body}</svg>`;
const legend = (f, names) => names.length < 2 ? '' : names.map((n, i) => `<circle cx="${f.ml + 8}" cy="${f.mt + 8 + i * 11}" r="3.5" fill="${C[i % 8]}"/><text x="${f.ml + 15}" y="${f.mt + 11 + i * 11}" font-size="9">${esc(n)}</text>`).join('');
const P = {};
P.histogram = (data, name, fit) => {
  const s = ST.sorted(data), n = s.length, lo = s[0], hi = s[n - 1];
  const ints = s.every(Number.isInteger) && hi - lo <= 25;
  let edges;
  if (ints) { edges = []; for (let v = lo - 0.5; v <= hi + 0.5; v++) edges.push(v); }
  else { const t = ticks(lo, hi === lo ? lo + 1 : hi, Math.min(20, Math.max(5, Math.ceil(Math.log2(n) + 1)))), st = t[1] - t[0]; edges = []; for (let v = Math.floor(lo / st) * st - st / 2; ; v += st) { edges.push(+v.toPrecision(12)); if (v > hi) break; } }
  const counts = edges.slice(1).map((e, i) => s.filter(v => v >= edges[i] && (v < e || (i === edges.length - 2 && v <= e))).length);
  const m = ST.mean(s), sd = ST.sd(s), bw = edges[1] - edges[0];
  const ymax = Math.max(...counts, fit && sd > 0 ? n * bw * ST.normPdf(m, m, sd) : 0) * 1.1;
  const f = frame({ title: 'Histograma de ' + name, xlabel: name, ylabel: 'Frecuencia', xr: [edges[0], edges[edges.length - 1]], yr: [0, ymax] });
  let b = counts.map((c, i) => `<rect x="${f.X(edges[i])}" y="${f.Y(c)}" width="${f.X(edges[i + 1]) - f.X(edges[i])}" height="${f.Y(0) - f.Y(c)}" fill="#93c5fd" stroke="#1d4ed8"/>`).join('');
  if (fit && sd > 0) { let d = ''; for (let i = 0; i <= 120; i++) { const x = edges[0] + (edges[edges.length - 1] - edges[0]) * i / 120; d += (i ? 'L' : 'M') + f.X(x) + ' ' + f.Y(n * bw * ST.normPdf(x, m, sd)); } b += `<path d="${d}" fill="none" stroke="#dc2626" stroke-width="1.6"/>`; }
  return wrap(f, b);
};
const range = groups => { const all = groups.flatMap(g => g.data); return pad(Math.min(...all), Math.max(...all)); };
P.dotplot = (groups, name) => {
  const xr = range(groups), H = Math.max(150, 40 + groups.length * 70);
  const f = frame({ title: 'Gráfica de puntos de ' + name, xlabel: name, xr, yr: [0, groups.length], H, yt: groups.map((g, i) => ({ v: groups.length - i - 0.85, l: groups.length > 1 ? String(g.name).slice(0, 8) : '' })) });
  let b = '';
  groups.forEach((g, i) => {
    const bins = {}, step = (xr[1] - xr[0]) / 70;
    for (const v of ST.sorted(g.data)) { const k = Math.round((v - xr[0]) / step); bins[k] = (bins[k] || 0) + 1; }
    const max = Math.max(...Object.values(bins)), base = f.Y(groups.length - i - 0.92), r = Math.min(2.8, (f.h / groups.length * 0.8) / (2 * max));
    for (const [k, c] of Object.entries(bins)) for (let j = 0; j < c; j++) b += `<circle cx="${f.X(xr[0] + k * step)}" cy="${base - j * 2 * r}" r="${r}" fill="${C[i % 8]}"/>`;
  });
  return wrap(f, b);
};
P.boxplot = (groups, name) => {
  const f = frame({ title: 'Gráfica de caja de ' + name, ylabel: name, xr: [0, groups.length], yr: range(groups), xt: groups.map((g, i) => ({ v: i + 0.5, l: String(g.name).slice(0, 10) })) });
  let b = '';
  groups.forEach((g, i) => {
    const d = ST.describe(g.data), lf = d.q1 - 1.5 * d.iqr, uf = d.q3 + 1.5 * d.iqr, inside = g.data.filter(v => v >= lf && v <= uf);
    const x = f.X(i + 0.5), bw = Math.min(40, f.w / groups.length * 0.5), lo = Math.min(d.q1, ...inside), hi = Math.max(d.q3, ...inside);
    b += `<path d="M${x} ${f.Y(hi)}V${f.Y(d.q3)}M${x} ${f.Y(d.q1)}V${f.Y(lo)}" stroke="#111"/><rect x="${x - bw / 2}" y="${f.Y(d.q3)}" width="${bw}" height="${Math.max(1, f.Y(d.q1) - f.Y(d.q3))}" fill="#bfdbfe" stroke="#111"/><path d="M${x - bw / 2} ${f.Y(d.median)}h${bw}" stroke="#111" stroke-width="2"/><path d="M${x - 4} ${f.Y(d.mean) - 4}l8 8m0 -8l-8 8" stroke="#dc2626"/>`;
    for (const v of g.data) if (v < lf || v > uf) b += `<text x="${x}" y="${f.Y(v) + 4}" text-anchor="middle" font-size="12">*</text>`;
  });
  return wrap(f, b);
};
/* series: [{name,x,y}] ; line: [[x,y],...] */
P.xy = (series, o = {}) => {
  const xs = series.flatMap(s => s.x), ys = series.flatMap(s => s.y).concat((o.lines || []).flatMap(l => l.pts.map(p => p[1])), (o.hlines || []));
  const f = frame({ title: o.title, xlabel: o.xlabel, ylabel: o.ylabel, xr: pad(Math.min(...xs), Math.max(...xs)), yr: o.yr || pad(Math.min(...ys), Math.max(...ys)), W: o.W, H: o.H, yt: o.yt });
  let b = '';
  for (const h of (o.hlines || [])) b += `<line x1="${f.ml}" x2="${f.ml + f.w}" y1="${f.Y(h)}" y2="${f.Y(h)}" stroke="#9ca3af" stroke-dasharray="4 3"/>`;
  for (const l of (o.lines || [])) b += `<path d="${l.pts.map((p, i) => (i ? 'L' : 'M') + f.X(p[0]) + ' ' + f.Y(p[1])).join('')}" fill="none" stroke="${l.color || '#dc2626'}" ${l.dash ? 'stroke-dasharray="5 3"' : ''}/>`;
  series.forEach((s, i) => {
    if (o.connect) b += `<path d="${s.x.map((x, j) => (j ? 'L' : 'M') + f.X(x) + ' ' + f.Y(s.y[j])).join('')}" fill="none" stroke="${C[i % 8]}"/>`;
    if (!o.noPoints) s.x.forEach((x, j) => b += `<circle cx="${f.X(x)}" cy="${f.Y(s.y[j])}" r="2.8" fill="${C[i % 8]}"/>`);
  });
  return wrap(f, b + legend(f, series.map(s => s.name)));
};
P.probplot = (groups, name, o = {}) => {
  const pts = groups.map(g => { const s = ST.sorted(g.data), n = s.length; return { name: g.name, x: s, y: s.map((_, i) => ST.normInv((i + 1 - 0.3) / (n + 0.4))) }; });
  const zmax = Math.max(2.4, ...pts.flatMap(p => p.y.map(Math.abs)));
  const yt = [1, 5, 10, 25, 50, 75, 90, 95, 99].map(p => ({ v: ST.normInv(p / 100), l: String(p) }));
  const lines = groups.map((g, i) => { const m = ST.mean(g.data), s = ST.sd(g.data); return { color: C[i % 8], pts: [[m - zmax * s, -zmax], [m + zmax * s, zmax]] }; });
  const xs = pts.flatMap(p => p.x), [a, b] = pad(Math.min(...xs), Math.max(...xs));
  // recorta las rectas al rango de los datos
  for (const l of lines) { const [[x0, y0], [x1, y1]] = l.pts, sl = (y1 - y0) / (x1 - x0), c = x => [x, y0 + sl * (x - x0)]; l.pts = [c(Math.max(a, x0)), c(Math.min(b, x1))]; }
  return P.xy(pts, { title: o.title ?? 'Gráfica de probabilidad de ' + name, xlabel: name, ylabel: 'Porcentaje', yt, yr: [-zmax, zmax], lines, W: o.W, H: o.H });
};
/* densidad con área sombreada: regions = [[a,b],...] */
P.dist = (d, regions, title, marks) => {
  let [lo, hi] = d.range;
  for (const m of (marks || [])) { if (isFinite(m)) { const w = hi - lo; if (m < lo) lo = Math.max(m, lo - 2 * w) - w * 0.05; if (m > hi) hi = Math.min(m, hi + 2 * w) + w * 0.05; } }
  const inReg = x => regions.some(([a, b]) => x >= a - 1e-9 && x <= b + 1e-9);
  if (d.discrete) {
    lo = Math.floor(lo); hi = Math.ceil(hi); const step = Math.max(1, Math.ceil((hi - lo) / 200));
    const ks = []; for (let k = lo; k <= hi; k += step) ks.push(k);
    const ys = ks.map(k => d.pdf(k)), f = frame({ title, xr: [lo - 0.8, hi + 0.8], yr: [0, Math.max(...ys) * 1.12 || 1], H: 220 });
    const bw = Math.max(1.5, f.w / (hi - lo + 2) * 0.55);
    return wrap(f, ks.map((k, i) => `<rect x="${f.X(k) - bw / 2}" y="${f.Y(ys[i])}" width="${bw}" height="${f.Y(0) - f.Y(ys[i])}" fill="${inReg(k) ? '#dc2626' : '#93c5fd'}"/>`).join(''));
  }
  const N = 400, xs = Array.from({ length: N + 1 }, (_, i) => lo + (hi - lo) * i / N), ys = xs.map(x => { const v = d.pdf(x); return isFinite(v) ? v : 0; });
  const sortedY = ys.slice().sort((a, b) => a - b), ymax = Math.min(sortedY[N], sortedY[Math.floor(N * 0.97)] * 2.5) * 1.12 || 1;
  const f = frame({ title, xr: [lo, hi], yr: [0, ymax], H: 220 });
  const Y = v => f.Y(Math.min(v, ymax));
  let b = '';
  for (const [a, c] of regions) {
    const x0 = Math.max(a, lo), x1 = Math.min(c, hi); if (x1 <= x0) continue;
    let p = `M${f.X(x0)} ${f.Y(0)}`; for (let i = 0; i <= 120; i++) { const x = x0 + (x1 - x0) * i / 120, v = d.pdf(x); p += `L${f.X(x)} ${Y(isFinite(v) ? v : ymax)}`; }
    b += `<path d="${p}L${f.X(x1)} ${f.Y(0)}Z" fill="#fca5a5"/>`;
  }
  b += `<path d="${xs.map((x, i) => (i ? 'L' : 'M') + f.X(x) + ' ' + Y(ys[i])).join('')}" fill="none" stroke="#1d4ed8" stroke-width="1.6"/>`;
  for (const m of (marks || [])) if (m > lo && m < hi) b += `<line x1="${f.X(m)}" x2="${f.X(m)}" y1="${f.Y(0)}" y2="${f.mt + 12}" stroke="#111" stroke-dasharray="3 3"/><text x="${f.X(m)}" y="${f.mt + 9}" text-anchor="middle" font-size="9">${esc(fmt(m))}</text>`;
  return wrap(f, b);
};
P.fourInOne = (fit, name) => {
  const o = { W: 360, H: 240 };
  return [
    P.probplot([{ name: '', data: fit.res }], 'Residuo', { title: 'Gráfica de probabilidad normal', ...o }),
    P.xy([{ name: '', x: fit.fits, y: fit.res }], { title: 'vs. ajustes', xlabel: 'Valor ajustado', ylabel: 'Residuo', hlines: [0], ...o }),
    P.histogram(fit.res, 'Residuo', false),
    P.xy([{ name: '', x: fit.res.map((_, i) => i + 1), y: fit.res }], { title: 'vs. orden', xlabel: 'Orden de observación', ylabel: 'Residuo', hlines: [0], connect: true, ...o })
  ];
};
window.PL = P;
})();
