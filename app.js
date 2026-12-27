'use strict';
const $ = s => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v); } for (const k of kids.flat()) if (k != null && k !== false) e.append(k); return e; };
const store = { get(k, d) { try { const v = localStorage.getItem('estad.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('estad.' + k, JSON.stringify(v)); } catch { } } };

/* ---------- hoja de datos ---------- */
let cols = store.get('cols', [{ name: '', text: '' }, { name: '', text: '' }]);
const saveCols = () => store.set('cols', cols);
const tokens = text => text.split(/\n|\t|;| +/).map(s => s.trim()).filter(Boolean);
const toNum = s => { if (s == null) return null; const t = String(s).trim().replace('−', '-').replace(',', '.'); return /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t) ? +t : null; };
const isMissing = s => s === '*';
const label = i => 'C' + (i + 1) + (cols[i].name ? ' ' + cols[i].name : '');
const colName = i => cols[i].name || 'C' + (i + 1);
function colInfo(i) {
  const t = tokens(cols[i].text), nums = t.map(s => isMissing(s) ? null : toNum(s));
  const isText = t.some((s, k) => !isMissing(s) && nums[k] == null);
  return { raw: t.map(s => isMissing(s) ? null : s), nums, isText, n: t.filter(s => !isMissing(s)).length };
}
function numeric(i, allowMissing = true) {
  if (i === '' || i == null) throw new Error('Elige una columna');
  const c = colInfo(+i);
  if (c.isText) throw new Error(label(+i) + ' contiene texto');
  const v = allowMissing ? c.nums : c.nums.filter(x => x != null);
  if (!v.some(x => x != null)) throw new Error(label(+i) + ' está vacía');
  return v;
}
const data = i => numeric(i, false);
/* filas completas de varias columnas */
function rows(ids, textOk = []) {
  const cs = ids.map(i => { if (i === '' || i == null) throw new Error('Elige las columnas'); const c = colInfo(+i); if (c.isText && !textOk.includes(i)) throw new Error(label(+i) + ' contiene texto'); return c.isText ? c.raw : c.nums; });
  const len = cs[0].length;
  if (cs.some(c => c.length !== len)) throw new Error('Las columnas deben tener el mismo número de filas (usa * para los valores perdidos)');
  const keep = []; for (let k = 0; k < len; k++) if (cs.every(c => c[k] != null)) keep.push(k);
  if (!keep.length) throw new Error('No hay filas completas');
  return cs.map(c => keep.map(k => c[k]));
}
function grouped(y, g) { // columna de respuesta + columna de grupos
  const [v, gr] = rows([y, g], [g]), m = new Map();
  v.forEach((x, k) => { const key = String(gr[k]); if (!m.has(key)) m.set(key, []); m.get(key).push(x); });
  return [...m].sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true })).map(([name, data]) => ({ name, data }));
}
function addColumn(name, values) {
  let i = cols.findIndex(c => !c.text.trim() && (!c.name || c.name === name));
  const old = cols.findIndex(c => c.name === name); if (old >= 0) i = old;
  if (i < 0) { cols.push({ name: '', text: '' }); i = cols.length - 1; }
  cols[i] = { name, text: values.map(v => v == null ? '*' : String(+v.toPrecision(12))).join('\n') };
  saveCols(); return i;
}

/* ---------- formato de resultados ---------- */
function F(v, d) {
  if (v == null || (typeof v === 'number' && isNaN(v))) return '*';
  if (typeof v !== 'number') return v;
  if (!isFinite(v)) return v > 0 ? '∞' : '-∞';
  if (d != null) return v.toFixed(d);
  if (Number.isInteger(v) && Math.abs(v) < 1e9) return String(v);
  const a = Math.abs(v); if (a >= 1e7 || a < 1e-4) return v.toExponential(4);
  return v.toFixed(a >= 1000 ? 2 : a >= 100 ? 3 : a >= 10 ? 4 : 5);
}
const Fp = p => p == null ? '*' : p < 0.0005 ? '0.000 (' + p.toExponential(2) + ')' : p.toFixed(p < 0.01 ? 4 : 3);
const H = h => ({ h }), P = p => ({ p }), T = (head, body) => ({ head, body }), G = svg => ({ svg }), W = w => ({ warn: w }), KV = pairs => ({ head: null, body: pairs });
const SIGN = { less: '<', ne: '≠', greater: '>' };
function ciBlock(ci, conf, what) {
  const c = F(conf * 100) + '%';
  if (ci[0] == null) return [c + ' Upper Bound for ' + what, F(ci[1])];
  if (ci[1] == null) return [c + ' Lower Bound for ' + what, F(ci[0])];
  return [c + ' CI for ' + what, '(' + F(ci[0]) + '; ' + F(ci[1]) + ')'];
}
function verdict(p, alpha, h1) {
  return { verdict: p < alpha, text: p < alpha ? `p = ${Fp(p)} < α = ${+alpha.toFixed(4)}: se rechaza H₀. Hay evidencia de que ${h1}.` : `p = ${Fp(p)} ≥ α = ${+alpha.toFixed(4)}: no se puede rechazar H₀. No hay evidencia suficiente de que ${h1}.` };
}
/* dibujo del p-valor */
function pPlot(distName, params, stat, alt, title) {
  const d = ST.dist(distName, params), I = Infinity;
  let reg;
  if (alt === 'less') reg = [[-I, stat]]; else if (alt === 'greater') reg = [[stat, I]];
  else if (distName === 'normal' || distName === 't') reg = [[-I, -Math.abs(stat)], [Math.abs(stat), I]];
  else { const c = d.cdf(stat); reg = c > 0.5 ? [[stat, I], [-I, d.inv(1 - c)]] : [[-I, stat], [d.inv(1 - c), I]]; }
  const marks = alt === 'ne' && (distName === 'normal' || distName === 't') ? [-Math.abs(stat), Math.abs(stat)] : [stat];
  return G(PL.dist(d, reg, title, marks));
}
function testBlocks({ h0, h1, statName, stat, p, alt, alpha, distName, params, distText }) {
  return [H('Test'), KV([['Null hypothesis', 'H₀: ' + h0], ['Alternative hypothesis', 'H₁: ' + h1]]), T([statName, 'P-Value'], [[F(stat), Fp(p)]]),
    ...(distName ? [P('Distribución de referencia si H₀ es cierta: ' + distText + '. El área roja es el p-valor.'), pPlot(distName, params, stat, alt, distText)] : []),
    verdict(p, alpha, h1)];
}

/* ---------- formularios ---------- */
const altF = { id: 'alt', t: 'select', label: 'Alternative hypothesis', opts: [['ne', 'Difference ≠ hypothesized'], ['less', 'Difference < hypothesized'], ['greater', 'Difference > hypothesized']], def: 'ne' };
const confF = { id: 'conf', t: 'num', label: 'Confidence level (%)', def: '95' };
const colF = (id, label, o = {}) => ({ id, t: 'col', label, ...o });
const colsF = (id, label, o = {}) => ({ id, t: 'cols', label, ...o });
const numF = (id, label, o = {}) => ({ id, t: 'num', label, ...o });
const selF = (id, label, opts, def, o = {}) => ({ id, t: 'select', label, opts, def: def ?? opts[0][0], ...o });
const chkF = (id, label, def = false, o = {}) => ({ id, t: 'check', label, def, ...o });
const txtF = (id, label, o = {}) => ({ id, t: 'text', label, ...o });
const is = (id, ...vals) => v => vals.includes(v[id]);

const A = [];  // análisis: {id, menu, group, name, help, fields, run(v)}
const def = o => A.push(o);
const byId = id => A.find(a => a.id === id);

/* lectura de valores */
function N(v, id, what, opt) { const s = v[id]; if (s == null || String(s).trim() === '') { if (opt) return null; throw new Error('Falta: ' + what); } const x = toNum(s); if (x == null) throw new Error('No es un número: ' + what); return x; }
const conf = v => { const c = N(v, 'conf', 'nivel de confianza'); if (!(c > 0 && c < 100)) throw new Error('El nivel de confianza debe estar entre 0 y 100'); return c / 100; };
const list = (s, what) => { const t = tokens(String(s || '')); const x = t.map(toNum); if (!t.length || x.includes(null)) throw new Error('Escribe números separados por espacios: ' + what); return x; };
const stats = a => ({ n: a.length, mean: ST.mean(a), sd: ST.sd(a) });
const descTable = (names, arr) => T(['Sample', 'N', 'Mean', 'StDev', 'SE Mean'], arr.map((s, i) => [names[i], s.n, F(s.mean), F(s.sd), F(s.sd / Math.sqrt(s.n))]));

/* ---------- interfaz (organizada como Minitab) ---------- */
let view = 'worksheet', current = null, lastDialog = null, openMenu = null, openCol = null;
let history = store.get('hist', []);
const formState = store.get('forms', {});
const openSecs = {};

/* Menús en el orden de Minitab. [texto, id, valores] o [texto, [hijos]] */
const distMenu = id => [['Chi-cuadrada…', 'chi2'], ['Normal…', 'normal'], ['F…', 'F'], ['t…', 't'], ['Uniforme…', 'uniform'], ['Binomial…', 'binomial'], ['Poisson…', 'poisson'], ['Exponencial…', 'exponential'], ['Triangular…', 'triangular']].map(([l, d]) => [l, id, { dist: d }]);
const MENUS = {
  Archivo: [['Nueva hoja de trabajo (borrar datos)', '!new'], ['Abrir o pegar desde Excel…', '!import'], ['Guardar hoja como CSV (copiar)…', '!export']],
  Calc: [['Calculadora…', 'calculator'], ['Datos aleatorios', distMenu('random')], ['Distribuciones de probabilidad', distMenu('prob')]],
  'Estadísticas': [
    ['Estadísticas básicas', [['Mostrar estadísticos descriptivos…', 'desc'], ['Z de 1 muestra…', 'z1'], ['t de 1 muestra…', 't1'], ['t de 2 muestras…', 't2'], ['t pareada…', 'paired'], ['1 proporción…', 'p1'], ['2 proporciones…', 'p2'], ['1 varianza…', 'var1'], ['2 varianzas…', 'var2'], ['Correlación…', 'corr'], ['Prueba de normalidad…', 'norm']]],
    ['Regresión', [['Gráfica de línea ajustada…', 'line'], ['Regresión', [['Ajustar modelo de regresión…', 'reg'], ['Mejores subconjuntos…', 'best']]]]],
    ['ANOVA', [['Un solo factor…', 'anova']]],
    ['Tablas', [['Tabulación cruzada y Chi-cuadrada…', 'ct'], ['Prueba de chi-cuadrada de bondad de ajuste (una variable)…', 'gof']]],
    ['No paramétricos', [['Prueba de signo para 1 muestra…', 'sign'], ['Mann-Whitney…', 'mw'], ['DSNO… (de clase, no está en Minitab)', 'dsno']]],
    ['Potencia y tamaño de la muestra', [['Tamaño de la muestra para estimación (proporción)…', 'nprop'], ['Z de 1 muestra…', 'pow_z1'], ['t de 1 muestra…', 'pow_t1'], ['t de 2 muestras…', 'pow_t2'], ['t pareada…', 'pow_paired'], ['1 proporción…', 'pow_p1'], ['2 proporciones…', 'pow_p2'], ['ANOVA de un solo factor…', 'pow_anova']]]
  ],
  'Gráfica': [['Gráfica de dispersión…', 'g_scatter'], ['Histograma…', 'g_hist'], ['Gráfica de puntos…', 'g_dot'], ['Gráfica de probabilidad…', 'g_prob'], ['Gráfica de distribución de probabilidad…', 'g_dist'], ['Gráfica de caja…', 'g_box'], ['Gráfica de series de tiempo…', 'g_ts']],
  Asistente: [['¿Qué prueba uso?', 'wizard']]
};
/* botones de cada diálogo */
const SEC = { conf: 'Options', alt: 'Options', d0: 'Options', pooled: 'Options', method: 'Options', a: 'Options', band: 'Options', ties: 'Options', terms: 'Model', new: 'Predict', pl: 'Graphs', res: 'Graphs', curve: 'Graphs' };
const SECNAME = { Model: 'Modelo', Options: 'Opciones', Graphs: 'Gráficas', Predict: 'Predecir' };
const NOSEC = ['prob', 'random', 'g_dist']; // aquí «a» es un parámetro de la distribución
const TITLES = { z1: 'One-Sample Z for the Mean', t1: 'One-Sample t for the Mean', t2: 'Two-Sample t for the Mean', paired: 'Paired t for the Mean', p1: 'One-Sample Proportion', p2: 'Two-Sample Proportion', var1: 'One Variance', var2: 'Two Variances', anova: 'One-Way Analysis of Variance', gof: 'Chi-Square Goodness-of-Fit Test', reg: 'Regression', best: 'Best Subsets Regression' };
const titleOf = a => a.id.startsWith('pow_') ? 'Potencia y tamaño de la muestra: ' + tr(a.name.replace('Power: ', '')) : tr(a.name);

function show(v) { view = v; current = null; openMenu = null; render(); window.scrollTo(0, 0); }
function openDialog(id, preset) {
  if (preset) { formState[id] = { ...(formState[id] || {}), ...preset }; }
  current = id; view = 'dialog'; openMenu = null; lastDialog = id; render(); window.scrollTo(0, 0);
}

function fieldEl(f, v, redraw) {
  const set = x => { v[f.id] = x; store.set('forms', formState); };
  const idAttr = 'f_' + f.id;
  if (f.t === 'check') return el('label', { class: 'check' }, el('input', { type: 'checkbox', id: idAttr, checked: v[f.id], onchange: e => { set(e.target.checked); redraw(); } }), tr(f.label));
  const wrap = el('div', { class: 'field' }, el('label', { for: idAttr }, tr(f.label)));
  if (f.t === 'select' || f.t === 'col') {
    const opts = f.t === 'select' ? f.opts : [['', f.optional ? '(ninguna)' : 'Elige columna…'], ...cols.map((_, i) => [String(i), label(i) + ' (n=' + colInfo(i).n + ')'])];
    const s = el('select', { id: idAttr, onchange: e => { set(e.target.value); redraw(); } }, opts.map(([val, l]) => el('option', { value: val }, tr(l))));
    s.value = v[f.id] ?? ''; wrap.append(s);
  } else if (f.t === 'cols') {
    const sel = new Set(v[f.id] || []);
    wrap.append(el('div', { class: 'collist' }, cols.map((_, i) => colInfo(i).n ? el('button', { type: 'button', class: sel.has(String(i)) ? 'on' : '', onclick: e => { sel.has(String(i)) ? sel.delete(String(i)) : sel.add(String(i)); set([...sel]); e.target.classList.toggle('on'); } }, label(i)) : null)));
    if (!cols.some((_, i) => colInfo(i).n)) wrap.append(el('p', { class: 'muted' }, 'No hay datos. Escríbelos en la hoja de trabajo.'));
  } else if (f.t === 'area') {
    wrap.append(el('textarea', { id: idAttr, rows: 4, autocapitalize: 'off', autocorrect: 'off', oninput: e => set(e.target.value) }, v[f.id] || ''));
  } else {
    wrap.append(el('input', { id: idAttr, type: 'text', inputmode: f.t === 'num' && !f.neg ? 'decimal' : null, autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', value: v[f.id] ?? '', placeholder: f.ph || '', oninput: e => set(e.target.value) }));
  }
  if (f.hint) wrap.append(el('small', {}, f.hint));
  return wrap;
}

function menuPath(a) {
  if (a.menu === 'graph') return 'Gráfica > ' + tr(a.name);
  if (a.menu === 'calc') return 'Calc > ' + tr(a.name);
  const g = a.group.split(' > ').pop(), G = { 'Basic Statistics': 'Estadísticas básicas', Regression: 'Regresión', ANOVA: 'ANOVA', Tables: 'Tablas', Nonparametrics: 'No paramétricos', 'Power and Sample Size': 'Potencia y tamaño de la muestra' };
  return 'Estadísticas > ' + G[g] + (a.id === 'reg' || a.id === 'best' ? ' > Regresión' : '') + ' > ' + tr(a.name.replace('Power: ', ''));
}
function dialogView(a) {
  const v = formState[a.id] || (formState[a.id] = {});
  for (const f of a.fields) if (v[f.id] === undefined && f.def !== undefined) v[f.id] = f.def;
  const secOf = f => NOSEC.includes(a.id) ? null : SEC[f.id] || null;
  const body = el('div', { class: 'dbody' }), err = el('div', { id: 'out' }), help = el('p', { class: 'muted', hidden: true }, a.help || '');
  const open = openSecs[a.id] || (openSecs[a.id] = new Set());
  const redraw = () => {
    const vis = a.fields.filter(f => !f.show || f.show(v));
    const names = ['Model', 'Options', 'Graphs', 'Predict'].filter(n => vis.some(f => secOf(f) === n));
    body.replaceChildren(...vis.filter(f => !secOf(f)).map(f => fieldEl(f, v, redraw)),
      el('div', { class: 'secbar' }, names.map(n => el('button', { type: 'button', class: open.has(n) ? 'on' : '', onclick: () => { open.has(n) ? open.delete(n) : open.add(n); redraw(); } }, SECNAME[n] + '…'))),
      ...names.filter(n => open.has(n)).map(n => el('fieldset', {}, el('legend', {}, SECNAME[n]), vis.filter(f => secOf(f) === n).map(f => fieldEl(f, v, redraw)))));
  };
  redraw();
  const run = () => {
    document.activeElement?.blur();
    let blocks;
    try { blocks = a.run(v); } catch (e) { err.replaceChildren(el('div', { class: 'error' }, e.message)); err.scrollIntoView({ block: 'center' }); return; }
    history.unshift({ name: titleOf(a), when: new Date().toLocaleString('es-ES'), blocks }); history = history.slice(0, 15); store.set('hist', history);
    show('session');
  };
  return el('div', { class: 'dialog' },
    el('div', { class: 'dtitle' }, el('span', {}, titleOf(a)), el('button', { 'aria-label': 'Cerrar', onclick: () => show('worksheet') }, '✕')),
    el('div', { class: 'dpath' }, menuPath(a)),
    body, help, err,
    el('div', { class: 'dfoot' }, a.help ? el('button', { onclick: () => help.hidden = !help.hidden }, 'Ayuda') : el('span', {}), el('button', { class: 'ok', onclick: run }, 'Aceptar'), el('button', { onclick: () => show('worksheet') }, 'Cancelar')));
}
function resultView(title, blocks) {
  const box = el('div', { class: 'result' }, el('h3', {}, title));
  for (const b of blocks.flat(3)) {
    if (!b) continue;
    if (b.h) box.append(el('h4', {}, tr(b.h)));
    else if (b.p) box.append(el('p', {}, b.p));
    else if (b.warn) box.append(el('p', { class: 'warn' }, '⚠️ ' + b.warn));
    else if (b.text) box.append(el('p', { class: b.verdict ? 'verdict yes' : 'verdict' }, b.text));
    else if (b.body) box.append(el('div', { class: 'scroll' }, el('table', { class: b.head ? '' : 'kv' }, b.head && el('thead', {}, el('tr', {}, b.head.map(h => el('th', {}, tr(h))))), el('tbody', {}, b.body.map(r => el('tr', {}, r.map((c, i) => el('td', {}, String(i ? c : tr(c))))))))));
    else if (b.svg) box.append(el('div', { class: 'plot', html: b.svg }), el('button', { class: 'small', onclick: e => exportPng(b.svg, e.target) }, 'Convertir en imagen'));
  }
  return box;
}
function exportPng(svg, btn) {
  const img = new Image();
  img.onload = () => { const c = document.createElement('canvas'); c.width = img.width * 3; c.height = img.height * 3; const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height); const out = el('img', { src: c.toDataURL('image/png'), class: 'png', alt: 'Gráfico' }); btn.replaceWith(el('div', {}, el('small', {}, 'Mantén pulsada la imagen para guardarla o copiarla.'), out)); };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function sessionView() {
  const back = lastDialog && byId(lastDialog) ? el('button', { class: 'back', onclick: () => openDialog(lastDialog) }, '‹ Editar último diálogo') : null;
  if (!history.length) return [el('p', { class: 'muted' }, 'No hay resultados todavía. Elige un análisis en los menús de arriba.')];
  const [last, ...old] = history;
  return [back, el('div', { class: 'card' }, resultView(last.name, last.blocks)),
    old.length ? el('h4', {}, 'Anteriores') : null, old.map(h => el('details', { class: 'card' }, el('summary', {}, h.name + ' · ' + h.when), resultView(h.name, h.blocks))),
    el('button', { onclick: () => { history = []; store.set('hist', history); render(); } }, 'Vaciar la salida')];
}

/* ---------- Worksheet ---------- */
const MAXROWS = 300;
function setCell(c, r, value) {
  while (cols.length <= c) cols.push({ name: '', text: '' });
  const t = tokens(cols[c].text), val = value.trim().replace(/[ ;]+/g, '_');
  if (!val && r >= t.length) return;
  while (t.length < r) t.push('*');
  t[r] = val || '*';
  if (!val && r === t.length - 1) while (t.length && t[t.length - 1] === '*') t.pop();
  cols[c].text = t.join('\n'); saveCols();
}
function worksheetView() {
  const nc = Math.max(cols.length, 4), data = Array.from({ length: nc }, (_, i) => cols[i] ? tokens(cols[i].text) : []);
  const len = Math.max(0, ...data.map(d => d.length)), nr = Math.min(MAXROWS, Math.max(15, len + 5));
  const focusCell = (r, c) => $(`input[data-r="${r}"][data-c="${c}"]`)?.focus();
  let cur = null;
  const bar = el('div', { class: 'cellbar', hidden: true });
  const hold = (txt, fn) => el('button', { onpointerdown: e => e.preventDefault(), onclick: fn }, txt);
  bar.append(hold('↓ Abajo', () => cur && focusCell(+cur.dataset.r + 1, cur.dataset.c)), hold('→ Derecha', () => cur && focusCell(cur.dataset.r, +cur.dataset.c + 1)), hold('± Signo', () => { if (!cur) return; cur.value = cur.value.startsWith('-') ? cur.value.slice(1) : '-' + cur.value; setCell(+cur.dataset.c, +cur.dataset.r, cur.value); }), hold('Hecho', () => cur?.blur()));
  const isText = i => cols[i] && colInfo(i).isText;
  const head = el('thead', {},
    el('tr', {}, el('th', {}, ''), data.map((_, i) => el('th', {}, el('button', { class: openCol === i ? 'colh on' : 'colh', onclick: () => { openCol = openCol === i ? null : i; render(); } }, 'C' + (i + 1) + (isText(i) ? '-T' : '') + ' ▾')))),
    el('tr', {}, el('th', {}, ''), data.map((_, i) => el('th', {}, el('input', { type: 'text', value: cols[i]?.name || '', 'aria-label': 'Nombre de C' + (i + 1), autocorrect: 'off', oninput: e => { while (cols.length <= i) cols.push({ name: '', text: '' }); cols[i].name = e.target.value; saveCols(); } })))));
  const body = el('tbody', {}, Array.from({ length: nr }, (_, r) => el('tr', {}, el('td', {}, String(r + 1)), data.map((d, c) => el('td', {}, el('input', { type: 'text', inputmode: isText(c) ? 'text' : 'decimal', value: d[r] ?? '', 'data-r': r, 'data-c': c, autocorrect: 'off', autocapitalize: 'off', autocomplete: 'off',
    onfocus: e => { cur = e.target; bar.hidden = false; e.target.select(); }, onblur: () => setTimeout(() => { if (!document.activeElement?.dataset?.r) bar.hidden = true; }, 100),
    oninput: e => setCell(c, r, e.target.value), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); focusCell(r + 1, c); } } }))))));
  let panel = null;
  if (openCol != null) {
    const i = openCol;
    panel = el('div', { class: 'card' }, el('b', {}, 'C' + (i + 1) + ': escribir o pegar toda la columna'),
      el('textarea', { rows: 4, placeholder: 'Valores separados por espacio o salto de línea', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', oninput: e => { while (cols.length <= i) cols.push({ name: '', text: '' }); cols[i].text = e.target.value; saveCols(); } }, cols[i]?.text || ''),
      el('div', { class: 'row' }, el('button', { onclick: () => { openCol = null; render(); } }, 'Aplicar'),
        cols[i] ? el('button', { onclick: e => { if (e.target.dataset.sure) { cols.splice(i, 1); if (!cols.length) cols.push({ name: '', text: '' }); openCol = null; saveCols(); render(); } else { e.target.dataset.sure = 1; e.target.textContent = '¿Seguro? Borrar C' + (i + 1); } } }, 'Borrar columna') : null));
  }
  return [bar, panel, el('div', { class: 'sheet' }, el('table', {}, head, body)),
    len > MAXROWS ? el('p', { class: 'warn' }, 'Se muestran las primeras ' + MAXROWS + ' filas de ' + len + '. Los cálculos usan todas.') : null,
    el('div', { class: 'row' }, el('button', { onclick: () => { while (cols.length < nc) cols.push({ name: '', text: '' }); cols.push({ name: '', text: '' }); saveCols(); render(); } }, '+ Columna'), el('button', { onclick: () => show('import') }, 'Pegar desde Excel')),
    el('p', { class: 'muted' }, 'Coma o punto decimal. * es un valor perdido. Los datos se guardan en este dispositivo.')];
}
function importView() {
  const paste = el('textarea', { rows: 6, placeholder: 'Pega aquí un bloque copiado de Excel' });
  const header = el('input', { type: 'checkbox', checked: true });
  const sepSel = el('select', {}, el('option', { value: 'auto' }, 'Separador: automático (tab, ; o espacios)'), el('option', { value: ',' }, 'CSV con comas (decimales con punto)'));
  const doImport = text => {
    const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim()); if (!lines.length) return;
    const sep = sepSel.value === ',' ? ',' : lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : /\s+/;
    const tab = lines.map(l => (sep instanceof RegExp ? l.trim() : l).split(sep).map(s => s.trim().replace(/^"|"$/g, '')));
    const head = header.checked && tab[0].some(s => toNum(s) == null && s !== '*') ? tab.shift() : null;
    const nc = Math.max(...tab.map(r => r.length), head ? head.length : 0);
    while (cols.length && !cols[cols.length - 1].text.trim() && !cols[cols.length - 1].name) cols.pop();
    for (let j = 0; j < nc; j++) cols.push({ name: head?.[j] || '', text: tab.map(r => (r[j] || '*').replace(/ /g, '_')).join('\n') });
    saveCols(); show('worksheet');
  };
  return [el('h2', {}, 'Abrir o pegar datos'), paste, sepSel, el('label', { class: 'check' }, header, 'La primera fila son nombres'),
    el('button', { class: 'primary', onclick: () => doImport(paste.value) }, 'Importar lo pegado'),
    el('p', { class: 'muted' }, 'O abre un archivo CSV:'), el('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', onchange: async e => { const f = e.target.files[0]; if (f) doImport(await f.text()); } }),
    el('button', { onclick: () => show('worksheet') }, 'Cancelar')];
}
function exportView() {
  const t = cols.map((_, i) => tokens(cols[i].text)), n = Math.max(0, ...t.map(x => x.length));
  const text = [cols.map((_, i) => colName(i)).join(';'), ...Array.from({ length: n }, (_, r) => t.map(x => x[r] ?? '').join(';'))].join('\n');
  const area = el('textarea', { rows: 10, readonly: true }, text), msg = el('p', { class: 'muted' });
  return [el('h2', {}, 'Guardar como CSV'), area, el('button', { class: 'primary', onclick: () => { area.select(); navigator.clipboard.writeText(text).then(() => msg.textContent = 'Copiado.').catch(() => msg.textContent = 'No se pudo copiar: selecciona el texto y cópialo a mano.'); } }, 'Copiar'), msg, el('button', { onclick: () => show('worksheet') }, 'Cerrar')];
}
function newView() {
  return [el('h2', {}, 'Nueva hoja de trabajo'), el('p', {}, 'Se borrarán todos los datos de la hoja. No se puede deshacer.'),
    el('button', { class: 'primary', onclick: () => { cols = [{ name: '', text: '' }]; openCol = null; saveCols(); show('worksheet'); } }, 'Borrar los datos'), el('button', { onclick: () => show('worksheet') }, 'Cancelar')];
}

/* ---------- barra de menús ---------- */
function pick(id, preset) {
  openMenu = null;
  if (id[0] === '!') show(id.slice(1));
  else if (id === 'wizard') show('wizard');
  else openDialog(id, preset);
}
const expanded = new Set();
function menuList(items, path = openMenu) {
  return items.map(([text, target, preset]) => {
    if (!Array.isArray(target)) return el('button', { class: 'item', onclick: () => pick(target, preset) }, text);
    const key = path + '/' + text, isOpen = expanded.has(key);
    return [el('button', { class: 'item parent', onclick: () => { if (isOpen) expanded.delete(key); else { for (const k of [...expanded]) if (!key.startsWith(k + '/')) expanded.delete(k); expanded.add(key); } renderMenu(); } }, el('span', {}, text), el('span', {}, isOpen ? '▾' : '▸')),
      isOpen ? el('div', { class: 'sub' }, menuList(target, key).flat(3).filter(Boolean)) : null];
  });
}
function renderMenu() {
  $('#menubar').replaceChildren(...Object.keys(MENUS).map(m => el('button', { class: openMenu === m ? 'on' : '', onclick: () => { openMenu = openMenu === m ? null : m; renderMenu(); } }, m)));
  const drop = $('#drop'); drop.hidden = !openMenu; $('#shade').hidden = !openMenu;
  drop.replaceChildren(...openMenu ? menuList(MENUS[openMenu]).flat(3).filter(Boolean) : []);
}
function render() {
  const c = view === 'dialog' ? dialogView(byId(current)) : view === 'session' ? sessionView() : view === 'wizard' ? wizardView() : view === 'import' ? importView() : view === 'export' ? exportView() : view === 'new' ? newView() : worksheetView();
  $('main').replaceChildren(...[c].flat(4).filter(x => x instanceof Node));
  renderMenu();
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
}

/* ---------- asistente ---------- */
const TREE = { q: '¿Qué quieres estudiar?', o: [
  ['Una media o mediana', { q: '¿Qué sabes?', o: [['Conozco σ de la población', 'z1'], ['No conozco σ (datos normales o n grande)', 't1'], ['Datos no normales y muestra pequeña', 'sign']] }],
  ['Comparar dos medias', { q: '¿Cómo son las muestras?', o: [['Apareadas (mismo individuo o bloque)', { q: '¿Las diferencias son aproximadamente normales?', o: [['Sí', 'paired'], ['No', 'sign']] }], ['Independientes', { q: '¿Las poblaciones son aproximadamente normales?', o: [['Sí (o n grandes)', 't2'], ['No', 'mw']] }]] }],
  ['Comparar 3 o más medias', 'anova'],
  ['Proporciones', { q: '¿Cuántas?', o: [['Una, contra un valor', 'p1'], ['Dos entre sí', 'p2'], ['Varias categorías de una variable contra un reparto teórico', 'gof'], ['Relación entre dos variables categóricas', 'ct']] }],
  ['Variabilidad', { q: '¿Cuántas varianzas?', o: [['Una', 'var1'], ['Dos', 'var2']] }],
  ['Relación entre variables numéricas', { q: '¿Qué necesitas?', o: [['Solo medir la asociación lineal', 'corr'], ['Predecir Y a partir de una X', 'line'], ['Varias X, términos cuadráticos o categóricas', 'reg'], ['Elegir qué variables meter', 'best']] }],
  ['Cuántos datos necesito o qué potencia tengo', { q: '¿De qué análisis?', o: [['1-Sample Z', 'pow_z1'], ['1-Sample t', 'pow_t1'], ['2-Sample t', 'pow_t2'], ['Paired t', 'pow_paired'], ['1 Proportion', 'pow_p1'], ['2 Proportions', 'pow_p2'], ['ANOVA', 'pow_anova'], ['Estimar una proporción (encuesta)', 'nprop']] }]
] };
function wizardView() {
  const box = el('div', {});
  const step = node => { box.replaceChildren(el('h3', {}, node.q), el('div', { class: 'menu' }, node.o.map(([t, next]) => el('button', { onclick: () => { if (typeof next === 'string') openDialog(next); else step(next); } }, tr(t))))); };
  step(TREE);
  return [el('h2', {}, '¿Qué prueba uso?'), box, el('button', { onclick: () => step(TREE) }, 'Empezar de nuevo')];
}
