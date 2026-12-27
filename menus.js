'use strict';
const BS = 'Stat > Basic Statistics', SUM = [['cols', 'Samples in columns'], ['sum', 'Summarized data']];
const srcF = selF('src', 'Datos', SUM);
const inCols = is('src', 'cols'), inSum = is('src', 'sum');
const muF = (id, label) => numF(id, label, { neg: true });
const alphaOf = v => 1 - conf(v);

/* ---- Basic Statistics ---- */
def({ id: 'desc', menu: 'stat', group: BS, name: 'Display Descriptive Statistics', es: 'Media, desviación, cuartiles', fields: [colsF('y', 'Variables'), colF('by', 'By variable (opcional)', { optional: true }), chkF('pl', 'Histograma y boxplot')],
  run(v) {
    if (!v.y?.length) throw new Error('Elige al menos una variable');
    const sets = [];
    for (const i of v.y) { if (v.by) grouped(i, v.by).forEach(g => sets.push({ name: colName(+i) + ' | ' + g.name, data: g.data, all: colInfo(+i) })); else sets.push({ name: colName(+i), data: data(i), all: colInfo(+i) }); }
    const d = sets.map(s => ST.describe(s.data));
    const keys = [['N', 'n'], ['Mean', 'mean'], ['SE Mean', 'seMean'], ['StDev', 'sd'], ['Variance', 'variance'], ['Sum', 'sum'], ['Minimum', 'min'], ['Q1', 'q1'], ['Median', 'median'], ['Q3', 'q3'], ['Maximum', 'max'], ['Range', 'range'], ['IQR', 'iqr']];
    return [H('Statistics'), T(['', ...sets.map(s => s.name)], keys.map(([l, k]) => [l, ...d.map(x => F(x[k]))])), P('Cuartiles como Minitab: posición (n+1)p con interpolación.'),
      v.pl ? sets.map(s => [G(PL.histogram(s.data, s.name, true)), G(PL.boxplot([s], s.name))]) : null];
  } });

def({ id: 'z1', menu: 'stat', group: BS, name: '1-Sample Z', es: 'Media con σ conocida', help: 'Supuestos: muestra aleatoria, σ conocida, población normal o n grande.',
  fields: [srcF, colF('y', 'Muestra', { show: inCols }), numF('n', 'Sample size', { show: inSum }), muF('m', 'Sample mean'), numF('sigma', 'Known standard deviation'), chkF('test', 'Perform hypothesis test', true), muF('mu0', 'Hypothesized mean'), altF, confF].map(f => f.id === 'm' ? { ...f, show: inSum } : f.id === 'mu0' || f.id === 'alt' ? { ...f, show: v => v.test } : f),
  run(v) {
    const s = v.src === 'cols' ? stats(data(v.y)) : { n: N(v, 'n', 'n'), mean: N(v, 'm', 'media') };
    const mu0 = v.test ? N(v, 'mu0', 'media hipotética') : null, sigma = N(v, 'sigma', 'σ'), c = conf(v), alt = v.test ? v.alt : 'ne';
    const r = ST.z1({ ...s, sigma, mu0, conf: c, alt });
    return [H('Descriptive Statistics'), KV([['N', s.n], ['Mean', F(s.mean)], ['SE Mean', F(r.se)], ciBlock(r.ci, c, 'μ')]),
      v.test ? testBlocks({ h0: 'μ = ' + F(mu0), h1: 'μ ' + SIGN[alt] + ' ' + F(mu0), statName: 'Z-Value', stat: r.z, p: r.p, alt, alpha: 1 - c, distName: 'normal', params: { mean: 0, sd: 1 }, distText: 'Normal(0; 1)' }) : null];
  } });

def({ id: 't1', menu: 'stat', group: BS, name: '1-Sample t', es: 'Una media, σ desconocida', help: 'Supuestos: muestra aleatoria y población aproximadamente normal (compruébalo con Normality Test o Probability Plot) o n grande.',
  fields: [srcF, colF('y', 'Muestra', { show: inCols }), numF('n', 'Sample size', { show: inSum }), { ...muF('m', 'Sample mean'), show: inSum }, numF('s', 'Standard deviation', { show: inSum }), chkF('test', 'Perform hypothesis test', true), { ...muF('mu0', 'Hypothesized mean'), show: v => v.test }, { ...altF, show: v => v.test }, confF, chkF('pl', 'Gráficos de la muestra', false, { show: inCols })],
  run(v) {
    const d = v.src === 'cols' ? data(v.y) : null;
    const s = d ? stats(d) : { n: N(v, 'n', 'n'), mean: N(v, 'm', 'media'), sd: N(v, 's', 'desviación') };
    const mu0 = v.test ? N(v, 'mu0', 'media hipotética') : null, c = conf(v), alt = v.test ? v.alt : 'ne';
    const r = ST.t1({ ...s, mu0, conf: c, alt });
    return [H('Descriptive Statistics'), KV([['N', s.n], ['Mean', F(s.mean)], ['StDev', F(s.sd)], ['SE Mean', F(r.se)], ciBlock(r.ci, c, 'μ'), ['DF', r.df]]),
      v.test ? testBlocks({ h0: 'μ = ' + F(mu0), h1: 'μ ' + SIGN[alt] + ' ' + F(mu0), statName: 'T-Value', stat: r.t, p: r.p, alt, alpha: 1 - c, distName: 't', params: { df: r.df }, distText: 't con ' + r.df + ' gl' }) : null,
      d && v.pl ? [G(PL.histogram(d, colName(+v.y), true)), G(PL.probplot([{ name: '', data: d }], colName(+v.y)))] : null];
  } });

const twoSrc = selF('src', 'Datos', [['cols', 'Cada muestra en su columna'], ['stack', 'Una columna de valores y otra de grupos'], ['sum', 'Summarized data']]);
const twoFields = [twoSrc, colF('y1', 'Sample 1', { show: inCols }), colF('y2', 'Sample 2', { show: inCols }), colF('y', 'Samples', { show: is('src', 'stack') }), colF('g', 'Sample IDs', { show: is('src', 'stack') })];
const sumFields = ['1', '2'].flatMap(k => [numF('n' + k, 'Sample ' + k + ': size', { show: inSum }), { ...muF('m' + k, 'Sample ' + k + ': mean'), show: inSum }, numF('s' + k, 'Sample ' + k + ': standard deviation', { show: inSum })]);
function twoSamples(v) {
  if (v.src === 'sum') return { names: ['1', '2'], s: ['1', '2'].map(k => ({ n: N(v, 'n' + k, 'n' + k), mean: N(v, 'm' + k, 'media ' + k), sd: N(v, 's' + k, 'desviación ' + k) })) };
  let g;
  if (v.src === 'stack') { g = grouped(v.y, v.g); if (g.length !== 2) throw new Error('La columna de grupos debe tener exactamente 2 valores distintos'); }
  else g = [v.y1, v.y2].map(i => ({ data: data(i), name: colName(+i) }));
  return { names: g.map(x => x.name), d: g.map(x => x.data), s: g.map(x => stats(x.data)) };
}
def({ id: 't2', menu: 'stat', group: BS, name: '2-Sample t', es: 'Dos medias independientes', help: 'Supuestos: muestras independientes y aleatorias, poblaciones normales o n grandes. «Asumir varianzas iguales» solo si las desviaciones son parecidas.',
  fields: [...twoFields, ...sumFields, chkF('pooled', 'Assume equal variances'), muF('d0', 'Hypothesized difference'), altF, confF, chkF('pl', 'Boxplot', false, { show: v => v.src !== 'sum' })].map(f => f.id === 'd0' ? { ...f, def: '0' } : f),
  run(v) {
    const { names, s, d } = twoSamples(v), c = conf(v), d0 = N(v, 'd0', 'diferencia');
    const r = ST.t2({ n1: s[0].n, m1: s[0].mean, s1: s[0].sd, n2: s[1].n, m2: s[1].mean, s2: s[1].sd, pooled: v.pooled, d0, conf: c, alt: v.alt });
    return [H('Method'), KV([['μ₁', names[0]], ['μ₂', names[1]], ['Difference', 'μ₁ - μ₂'], ['Varianzas', v.pooled ? 'iguales (pooled)' : 'no se suponen iguales (Welch)']]), H('Descriptive Statistics'), descTable(names, s),
      H('Estimation for Difference'), KV([['Difference', F(r.diff)], r.sp != null ? ['Pooled StDev', F(r.sp)] : null, ciBlock(r.ci, c, 'Difference'), ['DF', r.df]].filter(Boolean)),
      testBlocks({ h0: 'μ₁ - μ₂ = ' + F(d0), h1: 'μ₁ - μ₂ ' + SIGN[v.alt] + ' ' + F(d0), statName: 'T-Value', stat: r.t, p: r.p, alt: v.alt, alpha: 1 - c, distName: 't', params: { df: r.df }, distText: 't con ' + r.df + ' gl' }),
      v.pl && d ? G(PL.boxplot(d.map((x, i) => ({ name: names[i], data: x })), 'muestras')) : null];
  } });

def({ id: 'paired', menu: 'stat', group: BS, name: 'Paired t', es: 'Datos apareados', help: 'Se analiza la diferencia de cada pareja. Supuesto: las diferencias son aproximadamente normales.',
  fields: [srcF, colF('y1', 'Sample 1', { show: inCols }), colF('y2', 'Sample 2', { show: inCols }), numF('n', 'Número de parejas', { show: inSum }), { ...muF('m', 'Media de las diferencias'), show: inSum }, numF('s', 'Desviación de las diferencias', { show: inSum }), { ...muF('d0', 'Hypothesized mean difference'), def: '0' }, altF, confF, chkF('pl', 'Histograma de las diferencias', false, { show: inCols })],
  run(v) {
    const c = conf(v), d0 = N(v, 'd0', 'diferencia'); let s, diff, extra = null;
    if (v.src === 'cols') { const [a, b] = rows([v.y1, v.y2]); diff = a.map((x, i) => x - b[i]); s = stats(diff); extra = descTable([colName(+v.y1), colName(+v.y2), 'Difference'], [stats(a), stats(b), s]); }
    else s = { n: N(v, 'n', 'n'), mean: N(v, 'm', 'media'), sd: N(v, 's', 'desviación') };
    const r = ST.t1({ ...s, mu0: d0, conf: c, alt: v.alt });
    return [H('Descriptive Statistics'), extra || descTable(['Difference'], [s]), H('Estimation for Paired Difference'), KV([['Mean', F(s.mean)], ['StDev', F(s.sd)], ['SE Mean', F(r.se)], ciBlock(r.ci, c, 'μ_difference'), ['DF', r.df]]),
      testBlocks({ h0: 'μ_difference = ' + F(d0), h1: 'μ_difference ' + SIGN[v.alt] + ' ' + F(d0), statName: 'T-Value', stat: r.t, p: r.p, alt: v.alt, alpha: 1 - c, distName: 't', params: { df: r.df }, distText: 't con ' + r.df + ' gl' }),
      diff && v.pl ? G(PL.histogram(diff, 'Diferencias', true)) : null];
  } });

function events(v, col) { // columna binaria -> (eventos, ensayos). Evento = último valor en orden alfanumérico
  const c = colInfo(+col), vals = c.raw.filter(x => x != null), u = [...new Set(vals)].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  if (!vals.length) throw new Error('Columna vacía'); if (u.length > 2) throw new Error('La columna debe tener solo 2 valores distintos');
  const ev = u[u.length - 1]; return { x: vals.filter(y => y === ev).length, n: vals.length, ev };
}
def({ id: 'p1', menu: 'stat', group: BS, name: '1 Proportion', es: 'Una proporción', help: 'Binomial exacta (opción por defecto de Minitab) o aproximación normal (válida si np y n(1-p) ≥ 5).',
  fields: [srcF, colF('y', 'Columna con 2 valores', { show: inCols }), numF('x', 'Number of events', { show: inSum }), numF('n', 'Number of trials', { show: inSum }), selF('method', 'Method', [['exact', 'Exact'], ['normal', 'Normal approximation']]), chkF('test', 'Perform hypothesis test', true), numF('p0', 'Hypothesized proportion', { show: x => x.test }), { ...altF, show: x => x.test }, confF],
  run(v) {
    const s = v.src === 'cols' ? events(v, v.y) : { x: N(v, 'x', 'eventos'), n: N(v, 'n', 'ensayos') };
    const p0 = v.test ? N(v, 'p0', 'proporción hipotética') : null, c = conf(v), alt = v.test ? v.alt : 'ne';
    if (p0 != null && !(p0 > 0 && p0 < 1)) throw new Error('La proporción hipotética debe estar entre 0 y 1');
    const r = ST.prop1({ ...s, p0, conf: c, alt, method: v.method });
    const out = [s.ev ? P('Evento = ' + s.ev) : null, H('Descriptive Statistics'), KV([['N', s.n], ['Event', s.x], ['Sample p', F(r.ph)], ciBlock(r.ci, c, 'p')]), v.method === 'normal' && (s.x < 5 || s.n - s.x < 5) ? W('Hay menos de 5 eventos o no eventos: la aproximación normal no es fiable.') : null];
    if (!v.test) return out;
    if (v.method === 'normal') return [...out, testBlocks({ h0: 'p = ' + p0, h1: 'p ' + SIGN[alt] + ' ' + p0, statName: 'Z-Value', stat: r.z, p: r.p, alt, alpha: 1 - c, distName: 'normal', params: { mean: 0, sd: 1 }, distText: 'Normal(0; 1)' })];
    return [...out, H('Test'), KV([['Null hypothesis', 'H₀: p = ' + p0], ['Alternative hypothesis', 'H₁: p ' + SIGN[alt] + ' ' + p0], ['P-Value', Fp(r.p)]]), P('Referencia: Binomial(' + s.n + '; ' + p0 + ').'), verdict(r.p, 1 - c, 'p ' + SIGN[alt] + ' ' + p0),
      alt === 'ne' ? P('El p-valor exacto bilateral puede diferir ligeramente de Minitab en casos asimétricos.') : null];
  } });

def({ id: 'p2', menu: 'stat', group: BS, name: '2 Proportions', es: 'Dos proporciones', help: 'Aproximación normal; conviene que haya al menos 5 eventos y 5 no eventos en cada muestra.',
  fields: [selF('src', 'Datos', [['sum', 'Summarized data'], ['cols', 'Cada muestra en su columna']]), colF('y1', 'Sample 1', { show: inCols }), colF('y2', 'Sample 2', { show: inCols }), numF('x1', 'Sample 1: events', { show: inSum }), numF('n1', 'Sample 1: trials', { show: inSum }), numF('x2', 'Sample 2: events', { show: inSum }), numF('n2', 'Sample 2: trials', { show: inSum }), chkF('pooled', 'Use the pooled estimate of the proportion', true), { ...muF('d0', 'Hypothesized difference'), def: '0' }, altF, confF],
  run(v) {
    const a = v.src === 'cols' ? events(v, v.y1) : { x: N(v, 'x1', 'eventos 1'), n: N(v, 'n1', 'ensayos 1') }, b = v.src === 'cols' ? events(v, v.y2) : { x: N(v, 'x2', 'eventos 2'), n: N(v, 'n2', 'ensayos 2') };
    const c = conf(v), d0 = N(v, 'd0', 'diferencia'), r = ST.prop2({ x1: a.x, n1: a.n, x2: b.x, n2: b.n, pooled: v.pooled, d0, conf: c, alt: v.alt });
    return [H('Descriptive Statistics'), T(['Sample', 'N', 'Event', 'Sample p'], [['1', a.n, a.x, F(r.p1, 6)], ['2', b.n, b.x, F(r.p2, 6)]]), H('Estimation for Difference'), KV([['Difference p₁ - p₂', F(r.diff, 6)], ciBlock(r.ci, c, 'Difference')]), P('El intervalo usa siempre las proporciones por separado.'),
      v.pooled ? P('Proporción conjunta: ' + F(r.pc, 6)) : null,
      [a, b].some(s => s.x < 5 || s.n - s.x < 5) ? W('Alguna muestra tiene menos de 5 eventos o no eventos: usa con cautela.') : null,
      testBlocks({ h0: 'p₁ - p₂ = ' + F(d0), h1: 'p₁ - p₂ ' + SIGN[v.alt] + ' ' + F(d0), statName: 'Z-Value', stat: r.z, p: r.p, alt: v.alt, alpha: 1 - c, distName: 'normal', params: { mean: 0, sd: 1 }, distText: 'Normal(0; 1)' })];
  } });

def({ id: 'var1', menu: 'stat', group: BS, name: '1 Variance', es: 'Una desviación', help: 'Método chi-cuadrado: exige población normal (es muy sensible a la no normalidad).',
  fields: [srcF, colF('y', 'Muestra', { show: inCols }), numF('n', 'Sample size', { show: inSum }), numF('s', 'Sample standard deviation', { show: inSum }), numF('s0', 'Hypothesized standard deviation (opcional)'), altF, confF],
  run(v) {
    const s = v.src === 'cols' ? stats(data(v.y)) : { n: N(v, 'n', 'n'), sd: N(v, 's', 'desviación') };
    const s0 = N(v, 's0', 'σ0', true), c = conf(v), r = ST.var1({ n: s.n, s: s.sd, sigma0: s0, conf: c, alt: v.alt });
    return [H('Descriptive Statistics'), KV([['N', s.n], ['StDev', F(s.sd)], ['Variance', F(s.sd ** 2)], ciBlock(r.ci, c, 'σ'), ciBlock(r.ci.map(x => x == null ? null : x * x), c, 'σ²')]),
      s0 ? testBlocks({ h0: 'σ = ' + s0, h1: 'σ ' + SIGN[v.alt] + ' ' + s0, statName: 'Chi-Square (gl ' + r.df + ')', stat: r.chi, p: r.p, alt: v.alt, alpha: 1 - c, distName: 'chi2', params: { df: r.df }, distText: 'χ² con ' + r.df + ' gl' }) : null];
  } });

def({ id: 'var2', menu: 'stat', group: BS, name: '2 Variances', es: 'Comparar dos desviaciones (F)', help: 'Test F, que en Minitab se activa en Opciones > «Usar prueba e intervalos de confianza basados en la distribución normal». Exige poblaciones normales. Sin esa opción Minitab usa Bonett/Levene, que aquí no está.',
  fields: [...twoFields, ...sumFields.filter(f => f.id[0] !== 'm'), altF, confF],
  run(v) {
    let s, names;
    if (v.src === 'sum') { names = ['1', '2']; s = ['1', '2'].map(k => ({ n: N(v, 'n' + k, 'n' + k), sd: N(v, 's' + k, 's' + k) })); } else ({ s, names } = twoSamples(v));
    const c = conf(v), r = ST.var2({ n1: s[0].n, s1: s[0].sd, n2: s[1].n, s2: s[1].sd, conf: c, alt: v.alt });
    return [H('Descriptive Statistics'), T(['Sample', 'N', 'StDev', 'Variance'], s.map((x, i) => [names[i], x.n, F(x.sd), F(x.sd ** 2)])), H('Ratio of Standard Deviations'), KV([['Estimated ratio σ₁/σ₂', F(r.ratio)], ciBlock(r.ci, c, 'ratio')]),
      testBlocks({ h0: 'σ₁/σ₂ = 1', h1: 'σ₁/σ₂ ' + SIGN[v.alt] + ' 1', statName: 'F (gl ' + r.d1 + '; ' + r.d2 + ')', stat: r.f, p: r.p, alt: v.alt, alpha: 1 - c, distName: 'F', params: { df1: r.d1, df2: r.d2 }, distText: 'F(' + r.d1 + '; ' + r.d2 + ')' })];
  } });

def({ id: 'corr', menu: 'stat', group: BS, name: 'Correlation', es: 'Correlación de Pearson', fields: [colsF('y', 'Variables (2 o más)'), chkF('pl', 'Scatterplots', true)],
  run(v) {
    if (!(v.y?.length >= 2)) throw new Error('Elige al menos 2 columnas');
    const d = rows(v.y), out = [], plots = [];
    for (let i = 0; i < v.y.length; i++) for (let j = i + 1; j < v.y.length; j++) { const r = ST.correlation(d[i], d[j]), a = colName(+v.y[i]), b = colName(+v.y[j]); out.push([a + ' – ' + b, F(r.r, 4), Fp(r.p), F(r.cov)]); if (v.pl && plots.length < 6) plots.push(G(PL.xy([{ name: '', x: d[i], y: d[j] }], { title: b + ' vs ' + a, xlabel: a, ylabel: b }))); }
    return [T(['Par', 'Correlation', 'P-Value', 'Covariance'], out), P('H₀: ρ = 0. La correlación solo mide relación lineal y no implica causalidad.'), plots];
  } });

def({ id: 'norm', menu: 'stat', group: BS, name: 'Normality Test', es: 'Anderson-Darling', fields: [colF('y', 'Variable'), numF('a', 'α', { def: '0,05' })],
  run(v) {
    const d = data(v.y), r = ST.andersonDarling(d), a = N(v, 'a', 'α');
    return [KV([['Mean', F(r.mean)], ['StDev', F(r.sd)], ['N', r.n], ['AD', F(r.A, 3)], ['P-Value', Fp(r.p)]]), G(PL.probplot([{ name: '', data: d }], colName(+v.y))),
      { verdict: r.p < a, text: r.p < a ? 'p < α: se rechaza H₀ (los datos no parecen normales).' : 'p ≥ α: no se puede rechazar H₀; los datos son compatibles con una normal (no demuestra que lo sean).' }];
  } });

/* ---- Nonparametrics ---- */
const NP = 'Stat > Nonparametrics';
def({ id: 'sign', menu: 'stat', group: NP, name: '1-Sample Sign', es: 'Test del signo', help: 'Para datos apareados, calcula antes la columna de diferencias (Calc > Calculadora) y usa mediana 0. Los empates con la mediana se descartan.',
  fields: [colF('y', 'Variable'), { ...muF('m0', 'Test median'), def: '0' }, altF, numF('a', 'α', { def: '0,05' })],
  run(v) {
    const d = data(v.y), m0 = N(v, 'm0', 'mediana'), r = ST.sign(d, m0, v.alt), a = N(v, 'a', 'α');
    return [KV([['N', r.n], ['Median', F(r.median)], ['Below', r.below], ['Equal', r.eq], ['Above', r.above], ['P-Value', Fp(r.p)]]), P('H₀: mediana = ' + m0 + '. H₁: mediana ' + SIGN[v.alt] + ' ' + m0 + '. Referencia: Binomial(' + (r.below + r.above) + '; 0,5).'),
      G(PL.dist(ST.dist('binomial', { n: r.below + r.above || 1, p: 0.5 }), v.alt === 'greater' ? [[r.above, Infinity]] : v.alt === 'less' ? [[-Infinity, r.above]] : [[-Infinity, Math.min(r.above, r.below)], [Math.max(r.above, r.below), Infinity]], 'Número de valores por encima')), verdict(r.p, a, 'la mediana es ' + SIGN[v.alt] + ' ' + m0)];
  } });
const rankFields = [selF('src', 'Datos', [['cols', 'Cada muestra en su columna'], ['stack', 'Una columna de valores y otra de grupos']]), ...twoFields.slice(1), altF, numF('a', 'α', { def: '0,05' })];
def({ id: 'dsno', menu: 'stat', group: NP, name: 'DSNO', es: 'Diferencia de sumas de números de orden (tema 8)', help: 'El test de la asignatura: se ordenan todos los datos, se suman los números de orden de cada tratamiento y se compara la diferencia con todas las asignaciones posibles. Supuesto: muestras independientes y asignación al azar.',
  fields: [...rankFields, selF('ties', 'Si hay valores empatados', [['avg', 'Número de orden medio'], ['seq', 'Correlativos, muestra 1 primero (como el ejemplo de clase)']])],
  run(v) {
    const { d, names } = twoSamples(v), a = N(v, 'a', 'α');
    const split = (x, k) => x + Math.max(1, Math.abs(x)) * k * 1e-13; // rompe todos los empates
    const seq = v.ties === 'seq', r = ST.rankTests(seq ? d[0].map((x, i) => split(x, i)) : d[0], seq ? d[1].map((x, i) => split(x, i + 1000)) : d[1], v.alt);
    if (r.pExact == null) throw new Error('Demasiados datos para el cálculo exacto (máximo 120 en total). Usa Mann-Whitney.');
    const xs = [...r.dist.keys()].sort((x, y) => x - y), I = Infinity, obs = r.dsno, c = (r.n1 - r.n2) * (r.n1 + r.n2 + 1) / 2, k = Math.abs(obs - c);
    const step = xs.length > 1 ? xs[1] - xs[0] : 1;
    const hit = x => v.alt === 'greater' ? x >= obs : v.alt === 'less' ? x <= obs : Math.abs(x - c) >= k;
    const pts = xs.map(x => ({ x, p: r.dist.get(x) }));
    return [KV([['Suma de números de orden ' + names[0], F(r.W)], ['Suma de números de orden ' + names[1], F(r.WB)], ['DSNO (1 − 2)', F(r.dsno)], ['P-Value exacto (permutaciones)', Fp(r.pExact)]]),
      G(PL.xy([{ name: '', x: pts.map(o => o.x), y: pts.map(o => o.p) }], { title: 'Distribución de DSNO si H₀ es cierta', xlabel: 'DSNO', ylabel: 'Probabilidad', lines: [{ pts: [[obs, 0], [obs, Math.max(...pts.map(o => o.p))]], dash: true }] })),
      P('La línea discontinua marca el DSNO observado. El p-valor es la probabilidad de un valor igual o más extremo.'), verdict(r.pExact, a, 'el primer tratamiento da valores ' + (v.alt === 'ne' ? 'distintos' : v.alt === 'less' ? 'menores' : 'mayores'))];
  } });
def({ id: 'mw', menu: 'stat', group: NP, name: 'Mann-Whitney', es: 'Dos muestras independientes', help: 'Supuesto: muestras independientes, distribuciones de forma parecida.', fields: rankFields,
  run(v) {
    const { d, names } = twoSamples(v), r = ST.rankTests(d[0], d[1], v.alt), a = N(v, 'a', 'α');
    return [H('Descriptive Statistics'), T(['Sample', 'N', 'Median'], [[names[0], r.n1, F(r.med1)], [names[1], r.n2, F(r.med2)]]), KV([['Difference (Hodges-Lehmann)', F(r.hl)], ['W-Value', F(r.W)], ['P-Value', Fp(r.p)]]), P('Aproximación normal con corrección por continuidad' + (r.ties ? ' y por empates' : '') + ', como Minitab. No se calcula el intervalo de confianza de la diferencia.'), r.pExact != null ? P('P-valor exacto por permutaciones: ' + Fp(r.pExact)) : null, verdict(r.p, a, 'η₁ ' + SIGN[v.alt] + ' η₂')];
  } });

/* ---- ANOVA ---- */
def({ id: 'anova', menu: 'stat', group: 'Stat > ANOVA', name: 'One-Way', es: 'Comparar varias medias', help: 'Supuestos: muestras independientes, residuos normales y misma varianza en todos los grupos (desviación mayor / menor < 2).',
  fields: [selF('src', 'Datos', [['stack', 'Respuesta en una columna, factor en otra'], ['cols', 'Cada nivel en su columna'], ['sum', 'N, medias y desviaciones']]), colF('y', 'Response', { show: is('src', 'stack') }), colF('g', 'Factor', { show: is('src', 'stack') }), colsF('ys', 'Responses', { show: inCols }),
    txtF('ns', 'N de cada grupo', { show: inSum, ph: '10 10 10' }), txtF('ms', 'Medias', { show: inSum }), txtF('ss', 'Desviaciones', { show: inSum }), confF, chkF('pl', 'Gráficos y residuos', true, { show: x => x.src !== 'sum' })],
  run(v) {
    let groups, raw = null;
    if (v.src === 'sum') { const n = list(v.ns, 'N'), m = list(v.ms, 'medias'), s = list(v.ss, 'desviaciones'); if (n.length !== m.length || n.length !== s.length) throw new Error('Las tres listas deben tener la misma longitud'); groups = n.map((x, i) => ({ name: String(i + 1), n: x, mean: m[i], sd: s[i] })); }
    else { raw = v.src === 'stack' ? grouped(v.y, v.g) : (v.ys || []).map(i => ({ name: colName(+i), data: data(i) })); groups = raw.map(g => ({ name: g.name, ...stats(g.data) })); }
    const c = conf(v), r = ST.anova(groups, c);
    const out = [H('Method'), P('H₀: todas las medias son iguales. H₁: no todas las medias son iguales. α = ' + F(1 - c)), H('Analysis of Variance'),
      T(['Source', 'DF', 'Adj SS', 'Adj MS', 'F-Value', 'P-Value'], [['Factor', r.dfF, F(r.ssF), F(r.msF), F(r.F, 2), Fp(r.p)], ['Error', r.dfE, F(r.ssE), F(r.msE), '', ''], ['Total', r.N - 1, F(r.sst), '', '', '']]),
      H('Model Summary'), T(['S', 'R-sq', 'R-sq(adj)', 'R-sq(pred)'], [[F(r.S), F(100 * r.r2, 2) + '%', F(100 * r.r2adj, 2) + '%', F(100 * r.r2pred, 2) + '%']]),
      H('Means'), T(['Factor', 'N', 'Mean', 'StDev', F(c * 100) + '% CI'], groups.map((g, i) => [g.name, g.n, F(g.mean), F(g.sd), '(' + F(r.ci[i][0]) + '; ' + F(r.ci[i][1]) + ')'])), P('Desv.Est. agrupada = ' + F(r.S)),
      Math.max(...groups.map(g => g.sd)) > 2 * Math.min(...groups.map(g => g.sd)) ? W('La mayor desviación supera el doble de la menor: la igualdad de varianzas es dudosa.') : null,
      testBlocks({ h0: 'μ₁ = μ₂ = …', h1: 'alguna media es distinta', statName: 'F-Value', stat: r.F, p: r.p, alt: 'greater', alpha: 1 - c, distName: 'F', params: { df1: r.dfF, df2: r.dfE }, distText: 'F(' + r.dfF + '; ' + r.dfE + ')' })];
    if (raw && v.pl) { const fit = { res: [], fits: [] }; raw.forEach((g, i) => g.data.forEach(x => { fit.res.push(x - groups[i].mean); fit.fits.push(groups[i].mean); })); out.push(G(PL.boxplot(raw, 'Respuesta')), H('Residual Plots'), PL.fourInOne(fit).map(G), P('En «Versus Order» el orden es por grupo, no por orden de recogida.')); }
    return out;
  } });

/* ---- Tables ---- */
const TB = 'Stat > Tables';
def({ id: 'gof', menu: 'stat', group: TB, name: 'Chi-Square Goodness-of-Fit', es: 'Bondad de ajuste', help: 'Condición habitual: frecuencias esperadas ≥ 5. Si has estimado parámetros con los datos, hay que restar además esos grados de libertad.',
  fields: [txtF('obs', 'Observed counts', { ph: '20 25 30 25' }), txtF('pr', 'Proporciones esperadas (vacío = iguales)', { ph: 'p. ej. 0,5 0,3 0,2' }), numF('est', 'Parámetros estimados con los datos', { def: '0' }), numF('a', 'α', { def: '0,05' })],
  run(v) {
    const obs = list(v.obs, 'frecuencias'), pr = String(v.pr || '').trim() ? list(v.pr, 'proporciones') : null, r = ST.gof(obs, pr), est = N(v, 'est', 'parámetros'), df = r.df - est, a = N(v, 'a', 'α');
    if (df < 1) throw new Error('No quedan grados de libertad');
    const p = ST.chiSf(r.chi, df);
    return [T(['Category', 'Observed', 'Test Proportion', 'Expected', 'Contribution'], obs.map((o, i) => [i + 1, o, F(r.props[i]), F(r.exp[i]), F(r.contrib[i])])), T(['N', 'DF', 'Chi-Sq', 'P-Value'], [[r.n, df, F(r.chi), Fp(p)]]),
      r.low ? W(r.low + ' categoría(s) con frecuencia esperada < 5: agrupa categorías.') : null, pPlot('chi2', { df }, r.chi, 'greater', 'χ² con ' + df + ' gl'), verdict(p, a, 'los datos no siguen el reparto propuesto')];
  } });
def({ id: 'ct', menu: 'stat', group: TB, name: 'Cross Tabulation and Chi-Square', es: 'Tabla de contingencia', help: 'H₀: las dos variables son independientes. Condición habitual: esperadas ≥ 5.',
  fields: [selF('src', 'Datos', [['tab', 'Escribir la tabla'], ['cols', 'Dos columnas categóricas']]), { id: 'tab', t: 'area', label: 'Tabla (una fila por línea)', show: is('src', 'tab') }, colF('r', 'Rows', { show: inCols }), colF('c', 'Columns', { show: inCols }), numF('a', 'α', { def: '0,05' })],
  run(v) {
    let t, rn, cn;
    if (v.src === 'tab') { t = String(v.tab || '').split('\n').filter(l => l.trim()).map(l => list(l, 'tabla')); rn = t.map((_, i) => 'Fila ' + (i + 1)); cn = (t[0] || []).map((_, i) => 'Col ' + (i + 1)); }
    else { const [a, b] = rows([v.r, v.c], [v.r, v.c]).map(x => x.map(String)); rn = [...new Set(a)].sort(); cn = [...new Set(b)].sort(); t = rn.map(x => cn.map(y => a.filter((z, i) => z === x && b[i] === y).length)); }
    const r = ST.crosstab(t), al = N(v, 'a', 'α');
    return [P('Cada celda: observado / esperado / contribución a χ².'), T(['', ...cn, 'All'], [...t.map((row, i) => [rn[i], ...row.map((o, j) => o + ' / ' + F(r.exp[i][j], 2) + ' / ' + F(r.contrib[i][j], 3)), r.rt[i]]), ['All', ...r.ct, r.n]]),
      T(['', 'Chi-Square', 'DF', 'P-Value'], [['Pearson', F(r.chi, 3), r.df, Fp(r.p)], ['Likelihood Ratio', F(r.lr, 3), r.df, Fp(r.plr)]]), r.low ? W(r.low + ' celda(s) con frecuencia esperada < 5.') : null, pPlot('chi2', { df: r.df }, r.chi, 'greater', 'χ² con ' + r.df + ' gl'), verdict(r.p, al, 'las variables están relacionadas')];
  } });

/* ---- Regression ---- */
const RG = 'Stat > Regression';
def({ id: 'line', menu: 'stat', group: RG, name: 'Fitted Line Plot', es: 'Recta o curva con una X', fields: [colF('y', 'Response (Y)'), colF('x', 'Predictor (X)'), selF('deg', 'Type', [['1', 'Linear'], ['2', 'Quadratic'], ['3', 'Cubic']]), chkF('band', 'Intervalos CI y PI 95%'), chkF('res', 'Residual Plots')],
  run(v) {
    const [y, x] = rows([v.y, v.x]), k = +v.deg, row = a => [1, a, a * a, a ** 3].slice(0, k + 1), f = ST.fit(x.map(row), y), yn = colName(+v.y), xn = colName(+v.x);
    const eq = yn + ' = ' + f.b.map((b, i) => (i ? (b < 0 ? ' - ' : ' + ') + F(Math.abs(b)) + ' ' + xn + (i > 1 ? '^' + i : '') : F(b))).join('');
    const lo = Math.min(...x), hi = Math.max(...x), xs = Array.from({ length: 80 }, (_, i) => lo + (hi - lo) * i / 79), pr = xs.map(a => f.predict(row(a)));
    const lines = [{ pts: xs.map((a, i) => [a, pr[i].fit]) }];
    if (v.band) for (const [key, color] of [['ci', '#16a34a'], ['pi', '#9333ea']]) for (const j of [0, 1]) lines.push({ color, dash: true, pts: xs.map((a, i) => [a, pr[i][key][j]]) });
    return [P('Ecuación de regresión: ' + eq), T(['S', 'R-sq', 'R-sq(adj)'], [[F(f.S), F(100 * f.r2, 2) + '%', F(100 * f.r2adj, 2) + '%']]), G(PL.xy([{ name: '', x, y }], { title: 'Gráfica de línea ajustada', xlabel: xn, ylabel: yn, lines })), v.band ? P('Verde: intervalo de confianza de la media. Morado: intervalo de predicción.') : null,
      H('Analysis of Variance'), T(['Source', 'DF', 'SS', 'MS', 'F', 'P'], [['Regression', f.dfR, F(f.ssr), F(f.ssr / f.dfR), F(f.F, 2), Fp(f.pF)], ['Error', f.dfE, F(f.sse), F(f.mse), '', ''], ['Total', f.n - 1, F(f.sst), '', '', '']]), v.res ? PL.fourInOne(f).map(G) : null];
  } });

function design(v) {
  const xs = v.x || [], cat = v.cat || [];
  if (!xs.length && !cat.length) throw new Error('Elige algún predictor');
  const all = [v.y, ...xs, ...cat.filter(i => !xs.includes(i))];
  if (xs.includes(v.y) || cat.includes(v.y)) throw new Error('La respuesta no puede ser predictor');
  const d = rows(all, cat), col = i => d[all.indexOf(i)], y = col(v.y);
  const terms = [], info = {};
  for (const i of xs) if (!cat.includes(i)) { info[colName(+i).toLowerCase()] = { type: 'num' }; terms.push({ name: colName(+i), data: col(i), vars: [colName(+i)], f: [{ v: colName(+i), pow: 1 }] }); }
  for (const i of cat) { const raw = col(i).map(String), levels = [...new Set(raw)].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })); info[colName(+i).toLowerCase()] = { type: 'cat', levels }; for (const l of levels.slice(1)) terms.push({ name: colName(+i) + '_' + l, data: raw.map(z => +(z === l)), vars: [colName(+i)], f: [{ v: colName(+i), level: l, pow: 1 }] }); }
  const main = terms.slice();
  for (const t of String(v.terms || '').split(/[\s;,]+/).filter(Boolean)) {
    const parts = t.split('*'), sets = parts.map(p => { const sq = p.match(/^(.*)\^(\d)$/), nm = (sq ? sq[1] : p).toLowerCase(); let m = main.filter(x => x.vars[0].toLowerCase() === nm); const ci = /^c(\d+)$/.exec(nm); if (!m.length && ci && cols[+ci[1] - 1]) m = main.filter(x => x.vars[0] === colName(+ci[1] - 1)); if (!m.length) throw new Error('Término «' + t + '»: «' + nm + '» no está entre los predictores'); return sq ? m.map(x => ({ name: x.name + '^' + sq[2], data: x.data.map(a => a ** +sq[2]), vars: x.vars, f: x.f.map(q => ({ ...q, pow: q.pow * +sq[2] })) })) : m; });
    let comb = sets[0]; for (const s of sets.slice(1)) comb = comb.flatMap(a => s.map(b => ({ name: a.name + '*' + b.name, data: a.data.map((x, i) => x * b.data[i]), vars: [...a.vars, ...b.vars], f: [...a.f, ...b.f] })));
    terms.push(...comb);
  }
  return { y, terms, info, main };
}
const regFields = [colF('y', 'Response'), colsF('x', 'Continuous predictors'), colsF('cat', 'Categorical predictors')];
def({ id: 'reg', menu: 'stat', group: RG, name: 'Fit Regression Model', es: 'Regresión simple y múltiple', help: 'Para transformar variables (ln, raíz, inversa) crea antes la columna en Calc > Calculadora. Las categóricas se codifican 0/1 con el primer nivel como referencia.',
  fields: [...regFields, txtF('terms', 'Términos extra (opcional)', { ph: 'x^2  x1*x2', hint: 'Usa los nombres de columna sin espacios, o C1, C2…' }), txtF('new', 'Predict: valores nuevos (opcional)', { ph: 'un valor por predictor, en orden' }), confF, chkF('res', 'Residual Plots (Four in one)', true)],
  run(v) {
    const { y, terms, info } = design(v), c = conf(v), X = y.map((_, i) => [1, ...terms.map(t => t.data[i])]), f = ST.fit(X, y), yn = colName(+v.y), names = ['Constant', ...terms.map(t => t.name)];
    const eq = yn + ' = ' + f.b.map((b, i) => i ? (b < 0 ? ' - ' : ' + ') + F(Math.abs(b)) + ' ' + names[i] : F(b)).join('');
    const seqDesc = terms.map((t, i) => { const r = (f.t[i + 1] ** 2) * f.mse; return [t.name, 1, F(r), F(r), F(f.t[i + 1] ** 2, 2), Fp(f.pv[i + 1])]; });
    const out = [H('Regression Equation'), P(eq), H('Coefficients'), T(['Term', 'Coef', 'SE Coef', 'T-Value', 'P-Value', 'VIF'], names.map((n, i) => [n, F(f.b[i]), F(f.se[i]), F(f.t[i], 2), Fp(f.pv[i]), i ? F(f.vif[i], 2) : ''])),
      f.vif.some(x => x > 5) ? W('Hay VIF > 5: predictores muy correlacionados (colinealidad).') : null,
      H('Model Summary'), T(['S', 'R-sq', 'R-sq(adj)', 'R-sq(pred)'], [[F(f.S), F(100 * f.r2, 2) + '%', F(100 * f.r2adj, 2) + '%', F(100 * f.r2pred, 2) + '%']]),
      H('Analysis of Variance'), T(['Source', 'DF', 'Adj SS', 'Adj MS', 'F-Value', 'P-Value'], [['Regression', f.dfR, F(f.ssr), F(f.ssr / f.dfR), F(f.F, 2), Fp(f.pF)], ...seqDesc, ['Error', f.dfE, F(f.sse), F(f.mse), '', ''], ['Total', f.n - 1, F(f.sst), '', '', '']]),
      (v.cat || []).length ? P('En categóricas con 3 o más niveles, esta tabla muestra cada indicadora por separado; Minitab las agrupa en una fila.') : null,
      H('Fits and Diagnostics for Unusual Observations'), f.unusual.length ? [T(['Obs', yn, 'Fit', 'Resid', 'Std Resid', ''], f.unusual.map(u => [u.i + 1, F(y[u.i]), F(f.fits[u.i]), F(f.res[u.i]), F(f.std[u.i], 2), (u.R ? 'R ' : '') + (u.X ? 'X' : '')])), P('R: residuo estandarizado grande. X: valor de X inusual. «Obs» cuenta solo las filas completas.')] : P('Ninguna.')];
    if (String(v.new || '').trim()) {
      const vals = tokens(v.new), preds = [...(v.x || []).filter(i => !(v.cat || []).includes(i)), ...(v.cat || [])].map(i => colName(+i));
      if (vals.length !== preds.length) throw new Error('Predict necesita ' + preds.length + ' valores en este orden: ' + preds.join(', '));
      const at = {}; preds.forEach((n, k) => { const inf = info[n.toLowerCase()]; if (inf.type === 'num') { at[n] = toNum(vals[k]); if (at[n] == null) throw new Error('Valor no numérico para ' + n); } else { if (!inf.levels.includes(vals[k])) throw new Error(n + ' solo admite: ' + inf.levels.join(', ')); at[n] = vals[k]; } });
      const x0 = [1, ...terms.map(t => t.f.reduce((prod, q) => prod * (q.level != null ? +(at[q.v] === q.level) : at[q.v]) ** q.pow, 1))];
      const p = f.predict(x0, c);
      out.push(H('Prediction'), P(preds.map(n => n + ' = ' + at[n]).join(', ')), T(['Fit', 'SE Fit', F(c * 100) + '% CI', F(c * 100) + '% PI'], [[F(p.fit), F(p.se), '(' + F(p.ci[0]) + '; ' + F(p.ci[1]) + ')', '(' + F(p.pi[0]) + '; ' + F(p.pi[1]) + ')']]), p.extreme ? W('Punto muy alejado de los datos: la predicción es una extrapolación.') : null);
    }
    if (v.res) out.push(H('Residual Plots'), PL.fourInOne(f).map(G));
    addColumn('RESI', f.res); addColumn('FITS', f.fits);
    out.push(P('Residuos y valores ajustados guardados en las columnas RESI y FITS.' + (f.n < colInfo(+v.y).raw.length ? ' Ojo: se han omitido filas incompletas.' : '')));
    return out;
  } });
def({ id: 'best', menu: 'stat', group: RG, name: 'Best Subsets', es: 'Selección de variables (R², Cp)', help: 'Busca R-sq(adj) alto, S bajo y Cp cercano al número de coeficientes (variables + 1).',
  fields: [...regFields, txtF('terms', 'Términos extra (opcional)', { ph: 'x^2  x1*x2' }), numF('k', 'Modelos por tamaño', { def: '2' })],
  run(v) {
    const { y, terms } = design(v), r = ST.bestSubsets(terms, y, Math.max(1, N(v, 'k', 'modelos')));
    return [P('Variables: ' + terms.map((t, i) => (i + 1) + ' = ' + t.name).join(', ')), T(['Vars', 'R-Sq', 'R-Sq (adj)', 'R-Sq (pred)', 'Mallows Cp', 'S', 'Incluye'], r.map(o => [o.vars, F(100 * o.r2, 1), F(100 * o.r2adj, 1), F(100 * o.r2pred, 1), F(o.cp, 1), F(o.S), o.set.map(j => terms[j].name).join(', ')]))];
  } });

/* ---- Power and Sample Size ---- */
const PW = 'Stat > Power and Sample Size';
const POW = [['z1', '1-Sample Z'], ['t1', '1-Sample t'], ['t2', '2-Sample t'], ['paired', 'Paired t'], ['p1', '1 Proportion'], ['p2', '2 Proportions'], ['anova', 'One-Way ANOVA']];
for (const [type, name] of POW) {
  const isP = type === 'p1' || type === 'p2';
  def({ id: 'pow_' + type, menu: 'stat', group: PW, name: 'Power: ' + name, help: 'Rellena dos de los tres primeros campos y deja en blanco el que quieres calcular.' + (type === 't2' || type === 'anova' || type === 'p2' ? ' El tamaño es por grupo.' : type === 'paired' ? ' El tamaño es el número de parejas.' : ''),
    fields: [type === 'anova' ? numF('k', 'Number of levels', { def: '3' }) : null, numF('n', 'Sample sizes'), isP ? numF('d', type === 'p1' ? 'Comparison proportions (p real)' : 'Comparison proportions (p₁)') : muF('d', type === 'anova' ? 'Maximum difference between means' : 'Differences (valor real − H₀)'), numF('pw', 'Power values', { ph: 'p. ej. 0,8' }),
      type === 'p1' ? numF('p0', 'Hypothesized proportion', { def: '0,5' }) : null, type === 'p2' ? numF('p2', 'Baseline proportion (p₂)', { def: '0,5' }) : null,
      isP ? null : numF('sigma', type === 'paired' ? 'Standard deviation de las diferencias' : 'Standard deviation'), type === 'anova' ? null : altF, numF('a', 'Significance level', { def: '0,05' }), chkF('curve', 'Power curve', true)].filter(Boolean),
    run(v) {
      const o = { type, alt: type === 'anova' ? 'ne' : v.alt, alpha: N(v, 'a', 'α'), n: N(v, 'n', 'n', true), diff: N(v, 'd', 'diferencia', true), power: N(v, 'pw', 'potencia', true), sigma: isP ? null : N(v, 'sigma', 'σ'), p0: type === 'p1' ? N(v, 'p0', 'p₀') : null, p2: type === 'p2' ? N(v, 'p2', 'p₂') : null, k: type === 'anova' ? N(v, 'k', 'niveles') : null };
      const solved = o.n == null ? 'n' : o.diff == null ? 'diff' : 'power';
      const r = ST.power(o), dl = isP ? 'Comparison p' : type === 'anova' ? 'Maximum Difference' : 'Difference';
      const out = [H('Results'), T([dl, 'Sample Size', ...(solved === 'n' ? ['Target Power', 'Actual Power'] : ['Power'])], [[F(r.diff), r.n, ...(solved === 'n' ? [F(r.target), F(r.power, 6)] : [F(r.power, 6)])]]),
        type === 't2' || type === 'anova' || type === 'p2' ? P('El tamaño de muestra es por grupo' + (type === 'anova' ? ' (total ' + r.n * o.k + ').' : '.')) : null,
        solved === 'diff' && o.alt === 'ne' && !isP && type !== 'anova' ? P('En bilateral, la misma potencia vale para ±' + F(Math.abs(r.diff)) + '.') : null,
        { verdict: false, text: 'Potencia = P(rechazar H₀ cuando la diferencia real es la indicada) = 1 − β.' }];
      if (v.curve) {
        const fn = ST.powerFn(o), base = type === 'p1' ? o.p0 : type === 'p2' ? o.p2 : 0;
        let xs;
        if (isP) { const w = Math.max(Math.abs(r.diff - base) * 2, 0.1); xs = Array.from({ length: 61 }, (_, i) => base - w + 2 * w * i / 60).filter(x => x > 0.001 && x < 0.999 && (o.alt !== 'greater' || x >= base) && (o.alt !== 'less' || x <= base)); }
        else { const w = (Math.abs(r.diff) || o.sigma) * 1.8; const lo = o.alt === 'greater' || type === 'anova' ? 0 : -w, hi = o.alt === 'less' ? 0 : w; xs = Array.from({ length: 61 }, (_, i) => lo + (hi - lo) * i / 60); }
        out.push(G(PL.xy([{ name: '', x: [r.diff], y: [r.power] }], { title: 'Curva de potencia (n = ' + r.n + ')', xlabel: dl, ylabel: 'Potencia', yr: [0, 1.04], lines: [{ pts: xs.map(x => [x, fn(r.n, x)]) }], hlines: [o.alpha] })));
      }
      return out;
    } });
}
def({ id: 'nprop', menu: 'stat', group: PW, name: 'Sample Size: proporción', es: 'Encuestas, con población finita', fields: [numF('p', 'Proporción prevista (0,5 si no se sabe)', { def: '0,5' }), numF('e', 'Margen de error (p. ej. 0,03)'), numF('N', 'Tamaño de la población (opcional)'), confF],
  run(v) {
    const c = conf(v), pop = N(v, 'N', 'población', true), r = ST.sampleProp({ p: N(v, 'p', 'p'), margin: N(v, 'e', 'margen'), conf: c, N: pop });
    return [KV([['z', F(r.z, 4)], ['n₀ (población infinita)', F(r.n0, 2)], pop ? ['n con corrección finita', F(r.n, 2)] : null, ['Muestra necesaria', r.ceil]].filter(Boolean)), P('n₀ = z²·p(1−p)/e²' + (pop ? ' ;  n = n₀ / (1 + (n₀−1)/N)' : ''))];
  } });

/* ---- Calc ---- */
const DISTS = [['normal', 'Normal'], ['t', 't'], ['chi2', 'Chi-Square'], ['F', 'F'], ['binomial', 'Binomial'], ['poisson', 'Poisson'], ['exponential', 'Exponential'], ['uniform', 'Uniform'], ['triangular', 'Triangular']];
const distFields = [selF('dist', 'Distribución', DISTS), { ...muF('mean', 'Mean'), show: is('dist', 'normal', 'poisson') }, numF('sd', 'Standard deviation', { show: is('dist', 'normal') }), numF('df', 'Degrees of freedom', { show: is('dist', 't', 'chi2') }), numF('df1', 'Numerator DF', { show: is('dist', 'F') }), numF('df2', 'Denominator DF', { show: is('dist', 'F') }), numF('nn', 'Number of trials', { show: is('dist', 'binomial') }), numF('p', 'Event probability', { show: is('dist', 'binomial') }), numF('scale', 'Scale (= media)', { show: is('dist', 'exponential') }), { ...muF('th', 'Threshold'), def: '0', show: is('dist', 'exponential') }, { ...muF('a', 'Lower endpoint'), show: is('dist', 'uniform', 'triangular') }, { ...muF('c', 'Mode'), show: is('dist', 'triangular') }, { ...muF('b', 'Upper endpoint'), show: is('dist', 'uniform', 'triangular') }]
  .map(f => f.id === 'mean' ? { ...f, def: '0' } : f.id === 'sd' ? { ...f, def: '1' } : f);
function getDist(v) {
  const k = v.dist, n = (id, w) => N(v, id, w);
  const q = k === 'normal' ? { mean: n('mean', 'media'), sd: n('sd', 'desviación') } : k === 't' || k === 'chi2' ? { df: n('df', 'gl') } : k === 'F' ? { df1: n('df1', 'gl numerador'), df2: n('df2', 'gl denominador') } : k === 'binomial' ? { n: n('nn', 'n'), p: n('p', 'p') } : k === 'poisson' ? { mean: n('mean', 'media') } : k === 'exponential' ? { scale: n('scale', 'escala'), threshold: n('th', 'umbral') } : k === 'uniform' ? { a: n('a', 'mínimo'), b: n('b', 'máximo') } : { a: n('a', 'mínimo'), c: n('c', 'moda'), b: n('b', 'máximo') };
  const name = DISTS.find(d => d[0] === k)[1];
  return { d: ST.dist(k, q), title: name + ' (' + Object.values(q).join('; ') + ')' };
}
def({ id: 'prob', menu: 'calc', group: 'Calc', name: 'Probability Distributions', es: 'Probabilidad, acumulada e inversa',
  fields: [...distFields, selF('what', 'Calcular', [['cdf', 'Cumulative probability P(X ≤ x)'], ['sf', 'P(X ≥ x)'], ['between', 'P(a ≤ X ≤ b)'], ['pdf', 'Probability / Density'], ['inv', 'Inverse cumulative']]), txtF('val', 'Valores (separados por espacios)')],
  run(v) {
    const { d, title } = getDist(v), xs = list(v.val, 'valores'), I = Infinity;
    const cdfLt = x => d.discrete ? d.cdf(Math.ceil(x) - 1) : d.cdf(x);
    if (v.what === 'between') { if (xs.length !== 2 || xs[0] > xs[1]) throw new Error('Escribe dos valores: a y b, con a ≤ b'); const p = d.cdf(xs[1]) - cdfLt(xs[0]); return [P(title), KV([['P(' + xs[0] + ' ≤ X ≤ ' + xs[1] + ')', F(p, 6)]]), G(PL.dist(d, [[xs[0], xs[1]]], title, xs))]; }
    if (v.what === 'inv') { if (xs.some(p => p < 0 || p > 1)) throw new Error('Las probabilidades deben estar entre 0 y 1'); const q = xs.map(p => d.inv(p)); return [P(title), T(['P(X ≤ x)', 'x'], xs.map((p, i) => [p, F(q[i])])), d.discrete ? P('En distribuciones discretas se da el menor x con P(X ≤ x) ≥ p.') : null, G(PL.dist(d, [[-I, q[0]]], title, [q[0]]))]; }
    if (v.what === 'pdf') return [P(title), T(['x', d.discrete ? 'P(X = x)' : 'f(x)'], xs.map(x => [x, F(d.pdf(x), 6)])), G(PL.dist(d, d.discrete ? xs.map(x => [x, x]) : [], title, xs))];
    const sf = v.what === 'sf';
    return [P(title), T(['x', sf ? 'P(X ≥ x)' : 'P(X ≤ x)'], xs.map(x => [x, F(sf ? 1 - cdfLt(x) : d.cdf(x), 6)])), G(PL.dist(d, sf ? [[xs[0], I]] : [[-I, xs[0]]], title, [xs[0]]))];
  } });
def({ id: 'calculator', menu: 'calc', group: 'Calc', name: 'Calculator', es: 'Columnas nuevas a partir de otras', help: 'Operadores + - * / ^. Funciones: ln, log10, sqrt, exp, abs, round, rank, mean, stdev, sum, min, max. Usa C1, C2… o el nombre entre comillas simples. Decimales con punto o coma.',
  fields: [txtF('name', 'Store result in (nombre)', { ph: 'lnY' }), txtF('expr', 'Expression', { ph: 'ln(C1)' })],
  run(v) {
    const map = {}; let len = 0;
    cols.forEach((c, i) => { const x = colInfo(i); if (!x.isText) { map['c' + (i + 1)] = x.nums; if (c.name) map[c.name.toLowerCase()] = x.nums; len = Math.max(len, x.nums.length); } });
    if (!len) throw new Error('No hay datos');
    if (!String(v.name || '').trim()) throw new Error('Pon un nombre a la columna');
    const r = ST.calc(String(v.expr || ''), map, len), i = addColumn(v.name.trim(), r);
    return [P('Guardado en ' + label(i)), T(['Fila', v.name], r.slice(0, 50).map((x, k) => [k + 1, F(x)]))];
  } });
def({ id: 'random', menu: 'calc', group: 'Calc', name: 'Random Data', es: 'Generar muestras', fields: [...distFields, numF('rows', 'Number of rows of data to generate', { def: '30' }), txtF('name', 'Store in column', { def: 'Aleatorio' })],
  run(v) {
    const { d, title } = getDist(v), n = N(v, 'rows', 'filas'); if (!(n >= 1 && n <= 5000 && Number.isInteger(n))) throw new Error('Entre 1 y 5000 filas');
    const xs = Array.from({ length: n }, () => d.inv(Math.min(1 - 1e-12, Math.max(1e-12, Math.random())))), i = addColumn((v.name || 'Aleatorio').trim(), xs);
    return [P(n + ' valores de ' + title + ' guardados en ' + label(i)), G(PL.histogram(xs, colName(i), !d.discrete))];
  } });

/* ---- Graph ---- */
const GR = 'Graph';
const gdef = (id, name, fields, run, es) => def({ id, menu: 'graph', group: GR, name, es, fields, run });
const gFields = [colsF('y', 'Graph variables'), colF('g', 'Grupos (opcional, con una sola variable)', { optional: true })];
function gData(v) { if (!v.y?.length) throw new Error('Elige una variable'); if (v.g) return { name: colName(+v.y[0]), groups: grouped(v.y[0], v.g) }; return { name: v.y.map(i => colName(+i)).join(', '), groups: v.y.map(i => ({ name: colName(+i), data: data(i) })) }; }
gdef('g_hist', 'Histogram', [colF('y', 'Variable'), chkF('fit', 'With fit (curva normal)', true)], v => [G(PL.histogram(data(v.y), colName(+v.y), v.fit))]);
gdef('g_dot', 'Dotplot', gFields, v => { const d = gData(v); return [G(PL.dotplot(d.groups, d.name))]; });
gdef('g_box', 'Boxplot', gFields, v => { const d = gData(v); return [G(PL.boxplot(d.groups, d.name)), P('Línea: mediana. Cruz roja: media. *: dato atípico (a más de 1,5·IQR de la caja).')]; });
gdef('g_scatter', 'Scatterplot', [colF('y', 'Y variable'), colF('x', 'X variable'), colF('g', 'Grupos (opcional)', { optional: true }), chkF('fit', 'With regression line')], v => {
  const d = rows(v.g ? [v.y, v.x, v.g] : [v.y, v.x], v.g ? [v.g] : []), [y, x, g] = d;
  const names = g ? [...new Set(g.map(String))].sort() : [''];
  const series = names.map(n => { const ix = x.map((_, i) => i).filter(i => !g || String(g[i]) === n); return { name: n, x: ix.map(i => x[i]), y: ix.map(i => y[i]) }; });
  const lines = v.fit ? series.map((s, i) => { const mx = ST.mean(s.x), my = ST.mean(s.y), sxx = ST.sum(s.x.map(a => (a - mx) ** 2)); if (!sxx) return { pts: [] }; const b1 = ST.sum(s.x.map((a, k) => (a - mx) * (s.y[k] - my))) / sxx, f = { b: [my - b1 * mx, b1] }, lo = Math.min(...s.x), hi = Math.max(...s.x); return { pts: [[lo, f.b[0] + f.b[1] * lo], [hi, f.b[0] + f.b[1] * hi]], color: g ? ['#2563eb', '#dc2626', '#16a34a', '#9333ea'][i % 4] : '#dc2626' }; }) : [];
  return [G(PL.xy(series, { title: 'Gráfica de dispersión de ' + colName(+v.y) + ' vs. ' + colName(+v.x), xlabel: colName(+v.x), ylabel: colName(+v.y), lines }))];
});
gdef('g_prob', 'Probability Plot', gFields, v => { const d = gData(v); return [G(PL.probplot(d.groups, d.name)), T(['Sample', 'N', 'Mean', 'StDev', 'AD', 'P-Value'], d.groups.map(g => { const r = ST.andersonDarling(g.data); return [g.name, r.n, F(r.mean), F(r.sd), F(r.A, 3), Fp(r.p)]; }))]; });
gdef('g_ts', 'Time Series Plot', [colsF('y', 'Series')], v => { if (!v.y?.length) throw new Error('Elige una variable'); const series = v.y.map(i => { const d = numeric(i), ix = d.map((x, k) => k).filter(k => d[k] != null); return { name: colName(+i), x: ix.map(k => k + 1), y: ix.map(k => d[k]) }; }); return [G(PL.xy(series, { title: 'Gráfica de series de tiempo', xlabel: 'Índice', connect: true }))]; });
gdef('g_dist', 'Probability Distribution Plot', [...distFields, selF('tail', 'Shaded area', [['right', 'Right tail'], ['left', 'Left tail'], ['both', 'Both tails'], ['mid', 'Middle']]), selF('by', 'Definir por', [['p', 'Probability'], ['x', 'X value']]), numF('prob', 'Probability', { def: '0,05', show: is('by', 'p') }), { ...muF('x1', 'X value 1'), show: is('by', 'x') }, { ...muF('x2', 'X value 2'), show: v => v.by === 'x' && (v.tail === 'mid' || v.tail === 'both') }], v => {
  const { d, title } = getDist(v), I = Infinity; let a, b, reg, p;
  if (v.by === 'p') {
    const q = N(v, 'prob', 'probabilidad'); if (!(q > 0 && q < 1)) throw new Error('Probabilidad entre 0 y 1');
    if (v.tail === 'left') { a = d.inv(q); reg = [[-I, a]]; } else if (v.tail === 'right') { a = d.inv(1 - q); reg = [[a, I]]; } else if (v.tail === 'both') { a = d.inv(q / 2); b = d.inv(1 - q / 2); reg = [[-I, a], [b, I]]; } else { a = d.inv((1 - q) / 2); b = d.inv(1 - (1 - q) / 2); reg = [[a, b]]; }
  } else { a = N(v, 'x1', 'x1'); if (v.tail === 'mid' || v.tail === 'both') b = N(v, 'x2', 'x2'); reg = v.tail === 'left' ? [[-I, a]] : v.tail === 'right' ? [[a, I]] : v.tail === 'mid' ? [[a, b]] : [[-I, a], [b, I]]; }
  const below = x => d.discrete ? d.cdf(Math.ceil(x) - 1) : d.cdf(x);
  p = reg.reduce((s, [lo, hi]) => s + (hi === I ? 1 : d.cdf(hi)) - (lo === -I ? 0 : below(lo)), 0);
  return [G(PL.dist(d, reg, title, [a, b].filter(x => x != null))), KV([['Valor(es) de X', [a, b].filter(x => x != null).map(x => F(x)).join(' ; ')], ['Área sombreada', F(p, 6)]]), d.discrete && v.by === 'p' ? P('Distribución discreta: el área real no coincide exactamente con la pedida y puede superar la probabilidad indicada.') : null];
}, 'Área sombreada');

/* ---------- arranque ---------- */
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
$('#shade').addEventListener('click', () => { openMenu = null; renderMenu(); });
render();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => { });
