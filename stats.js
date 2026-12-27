/* Motor estadístico. Sin dependencias; funciona en el navegador y en Node. */
(function (root) {
'use strict';
const S = {};
/* ---------- funciones especiales ---------- */
function lgamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  let a = c[0]; const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function gammaPQ(a, x) { // [P, Q] regularizadas
  if (x <= 0) return [0, 1];
  const lg = lgamma(a), pre = Math.exp(-x + a * Math.log(x) - lg);
  if (x < a + 1) {
    let ap = a, sum = 1 / a, del = sum;
    for (let i = 0; i < 10000; i++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-16) break; }
    const p = sum * pre; return [p, 1 - p];
  }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 10000; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-16) break;
  }
  const q = pre * h; return [1 - q, q];
}
function betacf(a, b, x) {
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d;
  for (let m = 1; m <= 10000; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}
function ibeta(x, a, b) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log1p(-x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
function invert(cdf, p, lo, hi) { // bisección sobre una cdf creciente
  if (!(p > 0 && p < 1)) return p <= 0 ? lo : hi;
  let a = isFinite(lo) ? lo : -1, b = isFinite(hi) ? hi : 1;
  if (!isFinite(lo)) while (cdf(a) > p) a *= 2;
  if (!isFinite(hi)) while (cdf(b) < p) b *= 2;
  for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (m === a || m === b) break; if (cdf(m) < p) a = m; else b = m; }
  return (a + b) / 2;
}
/* ---------- distribuciones ---------- */
const normCdf = (x, m = 0, s = 1) => { const z = (x - m) / s; const q = gammaPQ(0.5, z * z / 2)[1] / 2; return z > 0 ? 1 - q : q; };
const normPdf = (x, m = 0, s = 1) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
const normInv = (p, m = 0, s = 1) => p <= 0 ? -Infinity : p >= 1 ? Infinity : m + s * invert(z => normCdf(z), p, -40, 40);
const tCdf = (t, v) => { const q = ibeta(v / (v + t * t), v / 2, 0.5) / 2; return t > 0 ? 1 - q : q; };
const tPdf = (t, v) => Math.exp(lgamma((v + 1) / 2) - lgamma(v / 2) - 0.5 * Math.log(v * Math.PI) - (v + 1) / 2 * Math.log1p(t * t / v));
const tInv = (p, v) => p <= 0 ? -Infinity : p >= 1 ? Infinity : invert(t => tCdf(t, v), p, -Infinity, Infinity);
const chiCdf = (x, v) => x <= 0 ? 0 : gammaPQ(v / 2, x / 2)[0];
const chiSf = (x, v) => x <= 0 ? 1 : gammaPQ(v / 2, x / 2)[1];
const chiPdf = (x, v) => x < 0 ? 0 : x === 0 ? (v < 2 ? Infinity : v === 2 ? 0.5 : 0) : Math.exp((v / 2 - 1) * Math.log(x) - x / 2 - v / 2 * Math.LN2 - lgamma(v / 2));
const chiInv = (p, v) => invert(x => chiCdf(x, v), p, 0, Infinity);
const fCdf = (x, a, b) => x <= 0 ? 0 : ibeta(a * x / (a * x + b), a / 2, b / 2);
const fSf = (x, a, b) => x <= 0 ? 1 : ibeta(b / (b + a * x), b / 2, a / 2);
const fPdf = (x, a, b) => x < 0 ? 0 : x === 0 ? (a < 2 ? Infinity : a === 2 ? 1 : 0) : Math.exp(lgamma((a + b) / 2) - lgamma(a / 2) - lgamma(b / 2) + a / 2 * Math.log(a / b) + (a / 2 - 1) * Math.log(x) - (a + b) / 2 * Math.log1p(a * x / b));
const fInv = (p, a, b) => invert(x => fCdf(x, a, b), p, 0, Infinity);
const lchoose = (n, k) => lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1);
const binPmf = (k, n, p) => (k < 0 || k > n || k !== Math.floor(k)) ? 0 : p === 0 ? +(k === 0) : p === 1 ? +(k === n) : Math.exp(lchoose(n, k) + k * Math.log(p) + (n - k) * Math.log1p(-p));
const binCdf = (k, n, p) => { k = Math.floor(k); return k < 0 ? 0 : k >= n ? 1 : ibeta(1 - p, n - k, k + 1); };
const poisPmf = (k, l) => (k < 0 || k !== Math.floor(k)) ? 0 : l === 0 ? +(k === 0) : Math.exp(k * Math.log(l) - l - lgamma(k + 1));
const poisCdf = (k, l) => { k = Math.floor(k); return k < 0 ? 0 : l === 0 ? 1 : gammaPQ(k + 1, l)[1]; };
const discInv = (cdf, p) => { let k = 0; while (cdf(k) < p - 1e-12 && k < 1e7) k++; return k; };
/* Distribuciones para Calc: params -> {pdf,cdf,inv,random,discrete,range} */
S.dist = function (name, q) {
  const bad = m => { throw new Error(m); };
  if (name === 'normal') { if (!(q.sd > 0)) bad('La desviación debe ser > 0'); return { pdf: x => normPdf(x, q.mean, q.sd), cdf: x => normCdf(x, q.mean, q.sd), inv: p => normInv(p, q.mean, q.sd), range: [q.mean - 4 * q.sd, q.mean + 4 * q.sd] }; }
  if (name === 't') { if (!(q.df > 0)) bad('gl debe ser > 0'); return { pdf: x => tPdf(x, q.df), cdf: x => tCdf(x, q.df), inv: p => tInv(p, q.df), range: [-Math.min(8, -tInv(0.001, q.df)), Math.min(8, -tInv(0.001, q.df))] }; }
  if (name === 'chi2') { if (!(q.df > 0)) bad('gl debe ser > 0'); return { pdf: x => chiPdf(x, q.df), cdf: x => chiCdf(x, q.df), inv: p => chiInv(p, q.df), range: [0, chiInv(0.999, q.df)] }; }
  if (name === 'F') { if (!(q.df1 > 0 && q.df2 > 0)) bad('gl debe ser > 0'); return { pdf: x => fPdf(x, q.df1, q.df2), cdf: x => fCdf(x, q.df1, q.df2), inv: p => fInv(p, q.df1, q.df2), range: [0, Math.min(fInv(0.995, q.df1, q.df2), 30)] }; }
  if (name === 'binomial') { if (!(q.n >= 1 && q.p >= 0 && q.p <= 1)) bad('Revisa n y p'); const c = k => binCdf(k, q.n, q.p), m = q.n * q.p, s = Math.sqrt(m * (1 - q.p)); return { discrete: true, pdf: k => binPmf(k, q.n, q.p), cdf: c, inv: p => Math.min(discInv(c, p), q.n), range: [Math.max(0, Math.floor(m - 4 * s - 1)), Math.min(q.n, Math.ceil(m + 4 * s + 1))] }; }
  if (name === 'poisson') { if (!(q.mean >= 0)) bad('La media debe ser ≥ 0'); const c = k => poisCdf(k, q.mean); return { discrete: true, pdf: k => poisPmf(k, q.mean), cdf: c, inv: p => discInv(c, p), range: [Math.max(0, Math.floor(q.mean - 4 * Math.sqrt(q.mean) - 1)), Math.ceil(q.mean + 4 * Math.sqrt(q.mean) + 3)] }; }
  if (name === 'exponential') { if (!(q.scale > 0)) bad('La escala (media) debe ser > 0'); const th = q.threshold || 0; return { pdf: x => x < th ? 0 : Math.exp(-(x - th) / q.scale) / q.scale, cdf: x => x < th ? 0 : -Math.expm1(-(x - th) / q.scale), inv: p => th - q.scale * Math.log1p(-p), range: [th, th + 6 * q.scale] }; }
  if (name === 'uniform') { if (!(q.b > q.a)) bad('b debe ser mayor que a'); const w = q.b - q.a; return { pdf: x => x < q.a || x > q.b ? 0 : 1 / w, cdf: x => Math.max(0, Math.min(1, (x - q.a) / w)), inv: p => q.a + p * w, range: [q.a - w * 0.1, q.b + w * 0.1] }; }
  if (name === 'triangular') { const { a, c, b } = q; if (!(a <= c && c <= b && a < b)) bad('Debe cumplirse mínimo ≤ moda ≤ máximo'); return { pdf: x => x < a || x > b ? 0 : x < c ? 2 * (x - a) / ((b - a) * (c - a)) : x > c ? 2 * (b - x) / ((b - a) * (b - c)) : 2 / (b - a), cdf: x => x <= a ? 0 : x >= b ? 1 : x <= c ? (x - a) ** 2 / ((b - a) * (c - a)) : 1 - (b - x) ** 2 / ((b - a) * (b - c)), inv: p => p < (c - a) / (b - a) ? a + Math.sqrt(p * (b - a) * (c - a)) : b - Math.sqrt((1 - p) * (b - a) * (b - c)), range: [a, b] }; }
  bad('Distribución desconocida');
};
/* ---------- descriptiva ---------- */
const sum = a => a.reduce((s, v) => s + v, 0);
const mean = a => sum(a) / a.length;
const variance = a => { const m = mean(a); return a.length > 1 ? sum(a.map(v => (v - m) ** 2)) / (a.length - 1) : NaN; };
const sd = a => Math.sqrt(variance(a));
const sorted = a => a.slice().sort((x, y) => x - y);
function quantile(s, p) { // método de Minitab: posición (n+1)p
  const n = s.length, pos = (n + 1) * p;
  if (pos <= 1) return s[0]; if (pos >= n) return s[n - 1];
  const i = Math.floor(pos); return s[i - 1] + (pos - i) * (s[i] - s[i - 1]);
}
S.describe = function (a) {
  if (!a.length) throw new Error('La columna no tiene datos');
  const s = sorted(a), n = s.length;
  return { n, mean: mean(a), seMean: sd(a) / Math.sqrt(n), sd: sd(a), variance: variance(a), min: s[0], q1: quantile(s, .25), median: quantile(s, .5), q3: quantile(s, .75), max: s[n - 1], sum: sum(a), range: s[n - 1] - s[0], iqr: quantile(s, .75) - quantile(s, .25) };
};
/* ---------- contrastes ---------- */
/* alt: 'less' | 'ne' | 'greater' */
const pval = (stat, cdf, alt) => alt === 'less' ? cdf(stat) : alt === 'greater' ? 1 - cdf(stat) : Math.min(1, 2 * Math.min(cdf(stat), 1 - cdf(stat)));
function ciSym(est, se, q, conf, alt) { // q(p): cuantil de la referencia
  if (alt === 'ne') { const k = q(1 - (1 - conf) / 2); return [est - k * se, est + k * se]; }
  const k = q(conf); return alt === 'greater' ? [est - k * se, null] : [null, est + k * se];
}
const need = (c, m) => { if (!c) throw new Error(m); };
S.z1 = function ({ n, mean: m, sigma, mu0, conf, alt }) {
  need(n >= 1 && sigma > 0, 'Se necesitan n ≥ 1 y σ > 0');
  const se = sigma / Math.sqrt(n), z = mu0 == null ? null : (m - mu0) / se;
  return { se, z, p: z == null ? null : pval(z, x => normCdf(x), alt), ci: ciSym(m, se, normInv, conf, alt) };
};
S.t1 = function ({ n, mean: m, sd: s, mu0, conf, alt }) {
  need(n >= 2 && s >= 0, 'Se necesitan n ≥ 2 y la desviación');
  const se = s / Math.sqrt(n), df = n - 1, t = mu0 == null ? null : (m - mu0) / se;
  return { se, df, t, p: t == null ? null : pval(t, x => tCdf(x, df), alt), ci: ciSym(m, se, p => tInv(p, df), conf, alt) };
};
S.t2 = function ({ n1, m1, s1, n2, m2, s2, pooled, d0 = 0, conf, alt }) {
  need(n1 >= 2 && n2 >= 2, 'Cada muestra necesita al menos 2 datos');
  const diff = m1 - m2; let se, df, sp = null;
  if (pooled) { df = n1 + n2 - 2; sp = Math.sqrt(((n1 - 1) * s1 * s1 + (n2 - 1) * s2 * s2) / df); se = sp * Math.sqrt(1 / n1 + 1 / n2); }
  else { const a = s1 * s1 / n1, b = s2 * s2 / n2; se = Math.sqrt(a + b); df = Math.floor((a + b) ** 2 / (a * a / (n1 - 1) + b * b / (n2 - 1)) + 1e-9); }
  const t = (diff - d0) / se;
  return { diff, se, df, sp, t, p: pval(t, x => tCdf(x, df), alt), ci: ciSym(diff, se, p => tInv(p, df), conf, alt) };
};
function cpLower(x, n, a) { return x === 0 ? 0 : invert(p => ibeta(p, x, n - x + 1), a, 0, 1); }
function cpUpper(x, n, a) { return x === n ? 1 : invert(p => ibeta(p, x + 1, n - x), 1 - a, 0, 1); }
S.prop1 = function ({ x, n, p0, conf, alt, method }) {
  need(n >= 1 && x >= 0 && x <= n && Number.isInteger(x) && Number.isInteger(n), 'Revisa eventos y ensayos');
  const ph = x / n, a = 1 - conf; let ci, p = null, z = null;
  if (method === 'normal') {
    const se = Math.sqrt(ph * (1 - ph) / n); ci = ciSym(ph, se, normInv, conf, alt);
    if (p0 != null) { z = (ph - p0) / Math.sqrt(p0 * (1 - p0) / n); p = pval(z, v => normCdf(v), alt); }
  } else {
    ci = alt === 'ne' ? [cpLower(x, n, a / 2), cpUpper(x, n, a / 2)] : alt === 'greater' ? [cpLower(x, n, a), null] : [null, cpUpper(x, n, a)];
    if (p0 != null) {
      if (alt === 'less') p = binCdf(x, n, p0);
      else if (alt === 'greater') p = 1 - binCdf(x - 1, n, p0);
      else { const obs = binPmf(x, n, p0) * (1 + 1e-7); p = 0; for (let k = 0; k <= n; k++) { const q = binPmf(k, n, p0); if (q <= obs) p += q; } p = Math.min(1, p); }
    }
  }
  return { ph, ci, p, z };
};
S.prop2 = function ({ x1, n1, x2, n2, pooled, d0 = 0, conf, alt }) {
  need(n1 >= 1 && n2 >= 1 && x1 >= 0 && x1 <= n1 && x2 >= 0 && x2 <= n2, 'Revisa eventos y ensayos');
  need(!(pooled && d0 !== 0), 'La estimación conjunta (pooled) solo vale si la diferencia en H0 es 0');
  const p1 = x1 / n1, p2 = x2 / n2, diff = p1 - p2, seU = Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
  const pc = (x1 + x2) / (n1 + n2), se = pooled ? Math.sqrt(pc * (1 - pc) * (1 / n1 + 1 / n2)) : seU;
  const z = (diff - d0) / se;
  return { p1, p2, pc, diff, z, p: pval(z, v => normCdf(v), alt), ci: ciSym(diff, seU, normInv, conf, alt) };
};
S.var1 = function ({ n, s, sigma0, conf, alt }) {
  need(n >= 2 && s > 0, 'Se necesitan n ≥ 2 y s > 0');
  const df = n - 1, a = 1 - conf, v = df * s * s;
  const ci = alt === 'ne' ? [Math.sqrt(v / chiInv(1 - a / 2, df)), Math.sqrt(v / chiInv(a / 2, df))] : alt === 'greater' ? [Math.sqrt(v / chiInv(conf, df)), null] : [null, Math.sqrt(v / chiInv(a, df))];
  const chi = sigma0 ? v / (sigma0 * sigma0) : null;
  return { df, chi, p: chi == null ? null : pval(chi, x => chiCdf(x, df), alt), ci };
};
S.var2 = function ({ n1, s1, n2, s2, ratio0 = 1, conf, alt }) {
  need(n1 >= 2 && n2 >= 2 && s1 > 0 && s2 > 0, 'Se necesitan n ≥ 2 y s > 0');
  const d1 = n1 - 1, d2 = n2 - 1, r = s1 / s2, f = (r / ratio0) ** 2, a = 1 - conf;
  const lo = q => r / Math.sqrt(fInv(q, d1, d2));
  const ci = alt === 'ne' ? [lo(1 - a / 2), lo(a / 2)] : alt === 'greater' ? [lo(conf), null] : [null, lo(a)];
  return { d1, d2, ratio: r, f, p: pval(f, x => fCdf(x, d1, d2), alt), ci };
};
S.correlation = function (x, y) {
  need(x.length === y.length && x.length >= 3, 'Se necesitan al menos 3 parejas');
  const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0;
  x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; });
  need(sxx > 0 && syy > 0, 'Una de las columnas es constante');
  const r = sxy / Math.sqrt(sxx * syy), df = x.length - 2, t = r * Math.sqrt(df / Math.max(1e-300, 1 - r * r));
  return { r, df, t, p: Math.min(1, 2 * (1 - tCdf(Math.abs(t), df))), n: x.length, cov: sxy / (x.length - 1) };
};
S.andersonDarling = function (a) {
  const n = a.length; need(n >= 3, 'Se necesitan al menos 3 datos');
  const m = mean(a), s = sd(a); need(s > 0, 'Los datos son constantes');
  const z = sorted(a).map(v => (v - m) / s); let t = 0;
  for (let i = 0; i < n; i++) t += (2 * i + 1) * (Math.log(Math.max(1e-300, normCdf(z[i]))) + Math.log(Math.max(1e-300, normCdf(-z[n - 1 - i]))));
  const A = -n - t / n, As = A * (1 + 0.75 / n + 2.25 / (n * n));
  let p;
  if (As >= 0.6) p = Math.exp(1.2937 - 5.709 * As + 0.0186 * As * As);
  else if (As >= 0.34) p = Math.exp(0.9177 - 4.279 * As - 1.38 * As * As);
  else if (As >= 0.2) p = 1 - Math.exp(-8.318 + 42.796 * As - 59.938 * As * As);
  else p = 1 - Math.exp(-13.436 + 101.14 * As - 223.73 * As * As);
  return { A, p: As > 13 ? 0 : p, n, mean: m, sd: s };
};
/* ---------- no paramétricos ---------- */
S.sign = function (a, median0, alt, conf) {
  const n = a.length; need(n >= 1, 'Sin datos');
  const below = a.filter(v => v < median0).length, above = a.filter(v => v > median0).length, eq = n - below - above, m = below + above;
  let p = 1;
  if (m) {
    if (alt === 'greater') p = 1 - binCdf(above - 1, m, .5);
    else if (alt === 'less') p = 1 - binCdf(below - 1, m, .5);
    else p = Math.min(1, 2 * binCdf(Math.min(above, below), m, .5));
  }
  return { n, below, above, eq, p, median: S.describe(a).median };
};
function ranks(all) {
  const idx = all.map((v, i) => i).sort((i, j) => all[i] - all[j]), r = new Array(all.length), ties = [];
  for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && all[idx[j + 1]] === all[idx[i]]) j++; for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2 + 1; if (j > i) ties.push(j - i + 1); i = j + 1; }
  return { r, ties };
}
S.rankTests = function (a, b, alt) {
  const n1 = a.length, n2 = b.length, N = n1 + n2; need(n1 >= 2 && n2 >= 2, 'Cada muestra necesita al menos 2 datos');
  const { r, ties } = ranks(a.concat(b)), W = sum(r.slice(0, n1)), WB = N * (N + 1) / 2 - W;
  const mu = n1 * (N + 1) / 2, tieSum = sum(ties.map(t => t ** 3 - t));
  const sig = Math.sqrt(n1 * n2 / 12 * (N + 1 - tieSum / (N * (N - 1))));
  const zc = d => (d) / sig;
  const pN = s => alt === 'greater' ? 1 - normCdf(zc(W - mu - 0.5)) : alt === 'less' ? normCdf(zc(W - mu + 0.5)) : Math.min(1, 2 * (1 - normCdf(Math.max(0, Math.abs(W - mu) - 0.5) / s)));
  // diferencias de Hodges-Lehmann
  const d = []; for (const x of a) for (const y of b) d.push(x - y);
  // permutaciones: distribución exacta de la suma de rangos de A (rangos x2 para admitir empates)
  let exact = null, dist = null;
  if (N <= 120) {
    const r2 = r.map(v => Math.round(v * 2)), k = Math.min(n1, n2), total2 = sum(r2);
    const dp = Array.from({ length: k + 1 }, () => new Map()); dp[0].set(0, 1);
    for (const v of r2) for (let j = k; j >= 1; j--) for (const [s, c] of dp[j - 1]) dp[j].set(s + v, (dp[j].get(s + v) || 0) + c);
    let tot = 0; for (const c of dp[k].values()) tot += c;
    const obsD = W - WB; dist = new Map(); let pv = 0;
    for (const [s, c] of dp[k]) {
      const wa = k === n1 ? s / 2 : (total2 - s) / 2, diff = 2 * wa - N * (N + 1) / 2;
      dist.set(diff, (dist.get(diff) || 0) + c / tot);
      const center = (n1 - n2) * (N + 1) / 2;
      const hit = alt === 'greater' ? diff >= obsD - 1e-9 : alt === 'less' ? diff <= obsD + 1e-9 : Math.abs(diff - center) >= Math.abs(obsD - center) - 1e-9;
      if (hit) pv += c / tot;
    }
    exact = Math.min(1, pv);
  }
  return { n1, n2, W, WB, dsno: W - WB, p: pN(sig), pExact: exact, dist, ties: ties.length > 0, med1: S.describe(a).median, med2: S.describe(b).median, hl: S.describe(d).median };
};
/* ---------- ANOVA ---------- */
S.anova = function (groups, conf = 0.95) { // groups: [{name,n,mean,sd}]
  const k = groups.length; need(k >= 2, 'Se necesitan al menos 2 grupos');
  need(groups.every(g => g.n >= 1), 'Hay grupos sin datos');
  const N = sum(groups.map(g => g.n)), gm = sum(groups.map(g => g.n * g.mean)) / N;
  const ssF = sum(groups.map(g => g.n * (g.mean - gm) ** 2)), ssE = sum(groups.map(g => g.n > 1 ? (g.n - 1) * g.sd ** 2 : 0));
  const dfF = k - 1, dfE = N - k; need(dfE > 0, 'Faltan réplicas');
  const msF = ssF / dfF, msE = ssE / dfE, F = msF / msE, sp = Math.sqrt(msE), sst = ssF + ssE, q = tInv(1 - (1 - conf) / 2, dfE);
  let press = 0; for (const g of groups) press += g.n > 1 ? (g.n - 1) * g.sd ** 2 * (g.n / (g.n - 1)) ** 2 : NaN;
  return { N, ssF, ssE, sst, dfF, dfE, msF, msE, F, p: fSf(F, dfF, dfE), S: sp, r2: ssF / sst, r2adj: 1 - msE / (sst / (N - 1)), r2pred: Math.max(0, 1 - press / sst), ci: groups.map(g => [g.mean - q * sp / Math.sqrt(g.n), g.mean + q * sp / Math.sqrt(g.n)]) };
};
/* ---------- chi-cuadrado ---------- */
S.gof = function (obs, props) {
  need(obs.length >= 2, 'Se necesitan al menos 2 categorías');
  need(obs.every(v => v >= 0), 'Las frecuencias no pueden ser negativas');
  const n = sum(obs); let pr = props && props.length ? props : obs.map(() => 1);
  need(pr.length === obs.length, 'Las proporciones deben ser tantas como las categorías');
  const tot = sum(pr); need(tot > 0 && pr.every(v => v > 0), 'Las proporciones deben ser > 0');
  pr = pr.map(v => v / tot);
  const exp = pr.map(v => v * n), contrib = obs.map((o, i) => (o - exp[i]) ** 2 / exp[i]), chi = sum(contrib), df = obs.length - 1;
  return { n, props: pr, exp, contrib, chi, df, p: chiSf(chi, df), low: exp.filter(e => e < 5).length };
};
S.crosstab = function (t) {
  const R = t.length, C = t[0] && t[0].length; need(R >= 2 && C >= 2, 'La tabla debe ser al menos 2×2');
  need(t.every(r => r.length === C && r.every(v => v >= 0)), 'Todas las filas deben tener las mismas columnas');
  const rt = t.map(sum), ct = t[0].map((_, j) => sum(t.map(r => r[j]))), n = sum(rt);
  need(rt.every(v => v > 0) && ct.every(v => v > 0), 'Hay filas o columnas que suman 0');
  const exp = t.map((r, i) => r.map((_, j) => rt[i] * ct[j] / n));
  const contrib = t.map((r, i) => r.map((o, j) => (o - exp[i][j]) ** 2 / exp[i][j]));
  const chi = sum(contrib.map(sum)), df = (R - 1) * (C - 1);
  let lr = 0; t.forEach((r, i) => r.forEach((o, j) => { if (o > 0) lr += 2 * o * Math.log(o / exp[i][j]); }));
  return { rt, ct, n, exp, contrib, chi, df, p: chiSf(chi, df), lr, plr: chiSf(lr, df), low: exp.flat().filter(e => e < 5).length };
};
/* ---------- regresión (QR de Householder) ---------- */
function qr(X) {
  const n = X.length, p = X[0].length, A = X.map(r => r.slice()), vs = [];
  const norms = Array.from({ length: p }, (_, j) => Math.sqrt(sum(X.map(r => r[j] * r[j]))));
  for (let k = 0; k < p; k++) {
    let nr = 0; for (let i = k; i < n; i++) nr += A[i][k] ** 2; nr = Math.sqrt(nr);
    if (!(nr > 1e-9 * norms[k])) throw new Error('Predictores colineales o constantes: no se puede ajustar el modelo');
    const al = A[k][k] > 0 ? -nr : nr, v = new Array(n).fill(0);
    for (let i = k; i < n; i++) v[i] = A[i][k]; v[k] -= al;
    let vv = 0; for (let i = k; i < n; i++) vv += v[i] * v[i];
    for (let j = k; j < p; j++) { let d = 0; for (let i = k; i < n; i++) d += v[i] * A[i][j]; const f = 2 * d / vv; for (let i = k; i < n; i++) A[i][j] -= f * v[i]; }
    vs.push({ v, vv });
  }
  const R = []; for (let i = 0; i < p; i++) R.push(A[i].slice(0, p));
  const Ri = R.map(r => r.map(() => 0));
  for (let j = 0; j < p; j++) { Ri[j][j] = 1 / R[j][j]; for (let i = j - 1; i >= 0; i--) { let s = 0; for (let k = i + 1; k <= j; k++) s += R[i][k] * Ri[k][j]; Ri[i][j] = -s / R[i][i]; } }
  const solve = y => { const b = y.slice(); vs.forEach(({ v, vv }, k) => { let d = 0; for (let i = k; i < n; i++) d += v[i] * b[i]; const f = 2 * d / vv; for (let i = k; i < n; i++) b[i] -= f * v[i]; }); return Ri.map(r => sum(r.map((c, j) => c * b[j]))); };
  return { Ri, solve };
}
S.fit = function (X, y) { // X incluye la columna de unos
  const n = y.length, p = X[0].length; need(n > p, 'Hacen falta más observaciones (' + n + ') que coeficientes (' + p + ')');
  const { Ri, solve } = qr(X), b = solve(y);
  const XtXi = Ri.map(r1 => Ri.map(r2 => sum(r1.map((v, k) => v * r2[k]))));
  const fits = X.map(r => sum(r.map((v, j) => v * b[j]))), res = y.map((v, i) => v - fits[i]);
  const sse = sum(res.map(e => e * e)), my = mean(y), sst = sum(y.map(v => (v - my) ** 2)), dfE = n - p, mse = sse / dfE, s = Math.sqrt(mse);
  const h = X.map(r => { let t = 0; for (let k = 0; k < p; k++) { let z = 0; for (let j = 0; j <= k; j++) z += r[j] * Ri[j][k]; t += z * z; } return t; });
  const se = b.map((_, j) => Math.sqrt(mse * XtXi[j][j])), t = b.map((v, j) => v / se[j]), pv = t.map(v => 2 * (1 - tCdf(Math.abs(v), dfE)));
  const vif = b.map((_, j) => { if (j === 0) return null; const col = X.map(r => r[j]), m = mean(col); return XtXi[j][j] * sum(col.map(v => (v - m) ** 2)); });
  const std = res.map((e, i) => h[i] < 1 - 1e-12 ? e / (s * Math.sqrt(1 - h[i])) : NaN);
  const press = sum(res.map((e, i) => (e / (1 - h[i])) ** 2));
  const dfR = p - 1, ssr = sst - sse, F = dfR ? (ssr / dfR) / mse : NaN;
  const hlim = Math.min(3 * p / n, 0.99);
  const predict = (x0, conf = 0.95) => {
    const f = sum(x0.map((v, j) => v * b[j])); let q = 0;
    for (let k = 0; k < p; k++) { let z = 0; for (let j = 0; j <= k; j++) z += x0[j] * Ri[j][k]; q += z * z; }
    const k = tInv(1 - (1 - conf) / 2, dfE), sf = s * Math.sqrt(q), sp = s * Math.sqrt(1 + q);
    return { fit: f, se: sf, ci: [f - k * sf, f + k * sf], pi: [f - k * sp, f + k * sp], lev: q, extreme: q > hlim };
  };
  return { n, p, b, se, t, pv, vif, fits, res, std, h, sse, sst, ssr, dfR, dfE, mse, S: s, F, pF: dfR ? fSf(F, dfR, dfE) : NaN, r2: 1 - sse / sst, r2adj: 1 - mse / (sst / (n - 1)), r2pred: Math.max(0, 1 - press / sst), unusual: res.map((e, i) => ({ i, R: Math.abs(std[i]) > 2, X: h[i] > hlim })).filter(o => o.R || o.X), predict };
};
S.bestSubsets = function (cols, y, perSize = 2) { // cols: [{name,data}]
  const k = cols.length; need(k >= 2 && k <= 12, 'Elige entre 2 y 12 predictores');
  const n = y.length, X = set => y.map((_, i) => [1, ...set.map(j => cols[j].data[i])]);
  const full = S.fit(X(cols.map((_, j) => j)), y), out = [];
  const bySize = Array.from({ length: k + 1 }, () => []);
  for (let m = 1; m < (1 << k); m++) {
    const set = []; for (let j = 0; j < k; j++) if (m >> j & 1) set.push(j);
    let f; try { f = S.fit(X(set), y); } catch (e) { continue; }
    bySize[set.length].push({ vars: set.length, set, r2: f.r2, r2adj: f.r2adj, r2pred: f.r2pred, cp: f.sse / full.mse - (n - 2 * (set.length + 1)), S: f.S });
  }
  for (const g of bySize) out.push(...g.sort((a, b) => b.r2 - a.r2).slice(0, perSize));
  return out;
};
/* ---------- potencia ---------- */
function gauss(n) { const x = [], w = []; for (let i = 1; i <= n; i++) { let z = Math.cos(Math.PI * (i - .25) / (n + .5)), pp; for (let it = 0; it < 100; it++) { let p1 = 1, p2 = 0; for (let j = 1; j <= n; j++) { const p3 = p2; p2 = p1; p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j; } pp = n * (z * p1 - p2) / (z * z - 1); const z1 = z; z = z1 - p1 / pp; if (Math.abs(z - z1) < 1e-15) break; } x.push(z); w.push(2 / ((1 - z * z) * pp * pp)); } return { x, w }; }
const GL = gauss(160);
function nctCdf(t, df, nc) { // P(T<=t), t no central: integra sobre u = sqrt(chi2/df)
  const sdU = 1 / Math.sqrt(2 * df), lo = Math.max(0, 1 - 12 * sdU), hi = 1 + (df < 10 ? 6 : 12 * sdU);
  const half = (hi - lo) / 2, mid = (hi + lo) / 2, c = df / 2 * Math.log(df / 2) - lgamma(df / 2) + Math.LN2;
  let s = 0;
  for (let i = 0; i < GL.x.length; i++) { const u = mid + half * GL.x[i]; if (u <= 0) continue; s += GL.w[i] * normCdf(t * u - nc) * Math.exp(c + (df - 1) * Math.log(u) - df * u * u / 2); }
  return Math.min(1, Math.max(0, s * half));
}
function ncfSf(x, d1, d2, lam) {
  const l = lam / 2; if (l === 0) return fSf(x, d1, d2);
  const sdj = Math.sqrt(l), lo = Math.max(0, Math.floor(l - 12 * sdj - 10)), hi = Math.ceil(l + 12 * sdj + 20);
  const z = d1 * x / (d1 * x + d2); let cdf = 0;
  for (let j = lo; j <= hi; j++) cdf += Math.exp(j * Math.log(l) - l - lgamma(j + 1)) * ibeta(z, d1 / 2 + j, d2 / 2);
  return Math.min(1, Math.max(0, 1 - cdf));
}
/* potencia(n, d): d = diferencia (medias), p1 (proporciones) */
S.powerFn = function (o) {
  const { type, alt, alpha, sigma, p0, p2, k } = o;
  const zc = alt === 'ne' ? normInv(1 - alpha / 2) : normInv(1 - alpha);
  const tails = (mu, s) => { const up = () => normCdf((mu - zc) / s), dn = () => normCdf((-mu - zc) / s); return alt === 'greater' ? up() : alt === 'less' ? dn() : up() + dn(); };
  if (type === 'z1') return (n, d) => tails(d * Math.sqrt(n) / sigma, 1);
  if (type === 't1' || type === 'paired' || type === 't2') return (n, d) => {
    const two = type === 't2', df = two ? 2 * n - 2 : n - 1; if (df < 1) return NaN;
    const nc = d / (sigma * Math.sqrt((two ? 2 : 1) / n)), tc = tInv(alt === 'ne' ? 1 - alpha / 2 : 1 - alpha, df);
    const up = () => 1 - nctCdf(tc, df, nc), dn = () => nctCdf(-tc, df, nc);
    return alt === 'greater' ? up() : alt === 'less' ? dn() : up() + dn();
  };
  if (type === 'p1') return (n, p1) => {
    const s0 = Math.sqrt(p0 * (1 - p0) / n), s1 = Math.sqrt(p1 * (1 - p1) / n), d = p1 - p0;
    const up = () => normCdf((d - zc * s0) / s1), dn = () => normCdf((-d - zc * s0) / s1);
    return alt === 'greater' ? up() : alt === 'less' ? dn() : up() + dn();
  };
  if (type === 'p2') return (n, p1) => {
    const pc = (p1 + p2) / 2, s0 = Math.sqrt(2 * pc * (1 - pc) / n), s1 = Math.sqrt((p1 * (1 - p1) + p2 * (1 - p2)) / n), d = p1 - p2;
    const up = () => normCdf((d - zc * s0) / s1), dn = () => normCdf((-d - zc * s0) / s1);
    return alt === 'greater' ? up() : alt === 'less' ? dn() : up() + dn();
  };
  if (type === 'anova') return (n, d) => { const d1 = k - 1, d2 = k * (n - 1); if (d2 < 1) return NaN; return ncfSf(fInv(1 - alpha, d1, d2), d1, d2, n * d * d / (2 * sigma * sigma)); };
};
S.power = function (o) { // exactamente uno de n, diff, power a null
  const f = S.powerFn(o); let { n, diff, power } = o;
  const isP = o.type === 'p1' || o.type === 'p2', base = o.type === 'p1' ? o.p0 : o.type === 'p2' ? o.p2 : 0;
  need([n, diff, power].filter(v => v == null).length === 1, 'Deja en blanco exactamente uno: tamaño, diferencia/proporción o potencia');
  need(o.alpha > 0 && o.alpha < 1, 'α debe estar entre 0 y 1');
  if (!isP) need(o.sigma > 0, 'La desviación σ debe ser > 0');
  if (power != null) need(power > o.alpha && power < 1, 'La potencia debe estar entre α y 1');
  if (n != null) need(n >= 2 && Number.isInteger(n), 'n debe ser un entero ≥ 2');
  if (o.type === 'anova') { need(o.k >= 2, 'Niveles ≥ 2'); if (diff != null) diff = Math.abs(diff); }
  if (diff != null) {
    if (isP) need(diff > 0 && diff < 1, 'La proporción debe estar entre 0 y 1');
    const e = diff - base;
    if (o.type !== 'anova') need(!(o.alt === 'greater' && e <= 0) && !(o.alt === 'less' && e >= 0), 'El signo de la diferencia no concuerda con la hipótesis alternativa');
    if (n == null) need(e !== 0, 'Con diferencia 0 no existe tamaño de muestra');
  }
  if (power == null) return { n, diff, power: f(n, diff) };
  if (diff == null) {
    const dir = o.alt === 'less' ? -1 : 1;
    let lo, hi;
    if (isP) { lo = base; hi = dir > 0 ? 1 - 1e-9 : 1e-9; need(f(n, hi) >= power, 'No se alcanza esa potencia con ese n'); }
    else { lo = 0; hi = dir * o.sigma; let it = 0; while (f(n, hi) < power && it++ < 60) hi *= 2; }
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(n, m) < power) lo = m; else hi = m; }
    return { n, diff: (lo + hi) / 2, power };
  }
  let lo = 1, hi = 2;
  while (!(f(hi, diff) >= power)) { lo = hi; hi *= 2; need(hi < 2e6, 'El tamaño de muestra necesario es enorme'); }
  while (hi - lo > 1) { const m = Math.floor((lo + hi) / 2); if (f(m, diff) >= power) hi = m; else lo = m; }
  return { n: hi, diff, power: f(hi, diff), target: power };
};
S.sampleProp = function ({ p, margin, conf, N }) {
  need(margin > 0 && margin < 1 && p > 0 && p < 1, 'Proporción y margen deben estar entre 0 y 1');
  const z = normInv(1 - (1 - conf) / 2), n0 = z * z * p * (1 - p) / (margin * margin);
  const n = N ? n0 / (1 + (n0 - 1) / N) : n0;
  return { z, n0, n, ceil: Math.ceil(n - 1e-9) };
};
/* ---------- calculadora de columnas (sin eval) ---------- */
S.calc = function (expr, cols, len) { // cols: {nombreEnMinúsculas: [valores]}
  const tk = expr.match(/\s*('[^']*'|\d+([.,]\d+)?([eE][+-]?\d+)?|[A-Za-zÀ-ÿ_][\wÀ-ÿ]*|\*\*|[-+*/^(),;])/gy);
  need(tk && tk.join('').length >= expr.trimEnd().length, 'No entiendo la expresión');
  const t = tk.map(s => s.trim()); let i = 0;
  const F = { ln: Math.log, loge: Math.log, log: Math.log10, log10: Math.log10, logten: Math.log10, sqrt: Math.sqrt, exp: Math.exp, abs: Math.abs, round: Math.round };
  const agg = { mean: a => mean(a), stdev: a => sd(a), sum: a => sum(a), min: a => Math.min(...a), max: a => Math.max(...a), rank: null };
  const vec = v => Array.from({ length: len }, (_, k) => v(k));
  const op = (a, b, f) => vec(k => a[k] == null || b[k] == null ? null : f(a[k], b[k]));
  function add() { let a = mul(); while (t[i] === '+' || t[i] === '-') { const o = t[i++], b = mul(); a = op(a, b, o === '+' ? (x, y) => x + y : (x, y) => x - y); } return a; }
  function mul() { let a = un(); while (t[i] === '*' || t[i] === '/') { const o = t[i++], b = un(); a = op(a, b, o === '*' ? (x, y) => x * y : (x, y) => x / y); } return a; }
  function un() { if (t[i] === '-') { i++; return un().map(v => v == null ? null : -v); } if (t[i] === '+') { i++; return un(); } return pow(); }
  function pow() { const a = atom(); if (t[i] === '^' || t[i] === '**') { i++; return op(a, un(), Math.pow); } return a; }
  function atom() {
    const s = t[i++]; need(s != null, 'Expresión incompleta');
    if (s === '(') { const a = add(); need(t[i++] === ')', 'Falta un paréntesis'); return a; }
    if (/^\d/.test(s)) { const v = +s.replace(',', '.'); return vec(() => v); }
    const name = s.replace(/'/g, '').toLowerCase();
    if (t[i] === '(' && (name in F || name in agg)) {
      i++; const a = add(); need(t[i++] === ')', 'Falta un paréntesis');
      if (name in F) return a.map(v => v == null ? null : F[name](v));
      if (name === 'rank') { const ok = a.filter(v => v != null), r = ranks(ok).r; let j = 0; return a.map(v => v == null ? null : r[j++]); }
      const c = agg[name](a.filter(v => v != null)); return vec(() => c);
    }
    need(name in cols, 'No existe la columna o función «' + s + '»');
    return vec(k => cols[name][k] ?? null);
  }
  const r = add(); need(i === t.length, 'Sobra texto en la expresión');
  return r.map(v => v == null || !isFinite(v) ? null : v);
};
Object.assign(S, { lgamma, ibeta, normCdf, normPdf, normInv, tCdf, tPdf, tInv, chiCdf, chiPdf, chiInv, chiSf, fCdf, fPdf, fInv, fSf, binPmf, binCdf, poisCdf, nctCdf, ncfSf, mean, sd, sum, sorted, quantile, ranks });
if (typeof module !== 'undefined') module.exports = S; else root.ST = S;
})(this);
