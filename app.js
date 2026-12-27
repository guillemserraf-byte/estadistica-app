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

/* ---------- interfaz ---------- */
let tab = 'datos', current = null;
let history = store.get('hist', []);
const formState = store.get('forms', {});
function go(t, id) { tab = t; current = id || null; render(); window.scrollTo(0, 0); }

function fieldEl(f, v, redraw) {
  const set = x => { v[f.id] = x; store.set('forms', formState); };
  const idAttr = 'f_' + f.id;
  if (f.t === 'check') return el('label', { class: 'check' }, el('input', { type: 'checkbox', id: idAttr, checked: v[f.id], onchange: e => { set(e.target.checked); redraw(); } }), f.label);
  const wrap = el('div', { class: 'field' }, el('label', { for: idAttr }, f.label));
  if (f.t === 'select' || f.t === 'col') {
    const opts = f.t === 'select' ? f.opts : [['', f.optional ? '(ninguna)' : 'Elige columna…'], ...cols.map((_, i) => [String(i), label(i) + ' (n=' + colInfo(i).n + ')'])];
    const s = el('select', { id: idAttr, onchange: e => { set(e.target.value); redraw(); } }, opts.map(([val, l]) => el('option', { value: val }, l)));
    s.value = v[f.id] ?? ''; wrap.append(s);
  } else if (f.t === 'cols') {
    const sel = new Set(v[f.id] || []);
    wrap.append(el('div', { class: 'chips' }, cols.map((_, i) => colInfo(i).n ? el('button', { type: 'button', class: sel.has(String(i)) ? 'chip on' : 'chip', onclick: e => { sel.has(String(i)) ? sel.delete(String(i)) : sel.add(String(i)); set([...sel]); e.target.classList.toggle('on'); } }, label(i)) : null)));
    if (!cols.some((_, i) => colInfo(i).n)) wrap.append(el('p', { class: 'muted' }, 'No hay datos. Escríbelos en la pestaña Datos.'));
  } else if (f.t === 'area') {
    wrap.append(el('textarea', { id: idAttr, rows: 4, autocapitalize: 'off', autocorrect: 'off', oninput: e => set(e.target.value) }, v[f.id] || ''));
  } else {
    wrap.append(el('input', { id: idAttr, type: 'text', inputmode: f.t === 'num' && !f.neg ? 'decimal' : null, autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', value: v[f.id] ?? '', placeholder: f.ph || '', oninput: e => set(e.target.value) }));
  }
  if (f.hint) wrap.append(el('small', {}, f.hint));
  return wrap;
}

function analysisView(a) {
  const v = formState[a.id] || (formState[a.id] = {});
  for (const f of a.fields) if (v[f.id] === undefined && f.def !== undefined) v[f.id] = f.def;
  const form = el('div', { class: 'card' }), out = el('div', { id: 'out' });
  const redraw = () => { form.replaceChildren(...a.fields.filter(f => !f.show || f.show(v)).map(f => fieldEl(f, v, redraw))); };
  redraw();
  const run = () => {
    document.activeElement?.blur();
    let blocks;
    try { blocks = a.run(v); } catch (e) { out.replaceChildren(el('div', { class: 'error' }, e.message)); out.scrollIntoView(); return; }
    out.replaceChildren(resultView(a.name, blocks));
    history.unshift({ name: a.name, when: new Date().toLocaleString('es-ES'), blocks }); history = history.slice(0, 15); store.set('hist', history);
    out.scrollIntoView({ behavior: 'smooth' });
  };
  return [el('button', { class: 'back', onclick: () => go(tab) }, '‹ Volver'), el('h2', {}, a.name), el('p', { class: 'path' }, a.group + ' > ' + a.name), a.help && el('p', { class: 'muted' }, a.help), form, el('button', { class: 'primary', onclick: run }, 'OK'), out];
}
function resultView(title, blocks) {
  const box = el('div', { class: 'card result' }, el('h3', {}, title));
  for (const b of blocks.flat()) {
    if (!b) continue;
    if (b.h) box.append(el('h4', {}, b.h));
    else if (b.p) box.append(el('p', {}, b.p));
    else if (b.warn) box.append(el('p', { class: 'warn' }, '⚠️ ' + b.warn));
    else if (b.text) box.append(el('p', { class: b.verdict ? 'verdict yes' : 'verdict' }, b.text));
    else if (b.body) box.append(el('div', { class: 'scroll' }, el('table', { class: b.head ? '' : 'kv' }, b.head && el('thead', {}, el('tr', {}, b.head.map(h => el('th', {}, h)))), el('tbody', {}, b.body.map(r => el('tr', {}, r.map(c => el('td', {}, String(c)))))))));
    else if (b.svg) box.append(el('div', { class: 'plot', html: b.svg }), el('button', { class: 'small', onclick: e => exportPng(b.svg, e.target) }, 'Convertir en imagen'));
  }
  return box;
}
function exportPng(svg, btn) {
  const img = new Image();
  img.onload = () => { const c = document.createElement('canvas'); c.width = img.width * 3; c.height = img.height * 3; const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height); const out = el('img', { src: c.toDataURL('image/png'), class: 'png', alt: 'Gráfico' }); btn.replaceWith(el('div', {}, el('small', {}, 'Mantén pulsada la imagen para guardarla o copiarla.'), out)); };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/* ---------- pestaña Datos ---------- */
function dataView() {
  const list = el('div', {});
  const preview = el('div', {});
  const drawPreview = () => {
    const info = cols.map((_, i) => tokens(cols[i].text)), n = Math.max(0, ...info.map(t => t.length));
    preview.replaceChildren(n ? el('details', { class: 'card' }, el('summary', {}, 'Ver hoja (' + n + ' filas)'), el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, ''), cols.map((_, i) => el('th', {}, label(i))))), el('tbody', {}, Array.from({ length: Math.min(n, 500) }, (_, r) => el('tr', {}, el('td', {}, String(r + 1)), info.map(t => el('td', {}, t[r] ?? '')))))))) : '');
  };
  cols.forEach((c, i) => {
    const count = el('small', {});
    const upd = () => { const x = colInfo(i); count.textContent = 'n = ' + x.n + (x.isText ? ' · texto' : ''); };
    const area = el('textarea', { rows: 3, placeholder: 'Valores separados por espacio o salto de línea', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', oninput: e => { c.text = e.target.value; saveCols(); upd(); drawPreview(); } }, c.text);
    const quick = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'Añadir un valor' });
    const add = sign => { if (!quick.value.trim()) return; c.text = (c.text.trim() ? c.text.trim() + '\n' : '') + (sign < 0 ? '-' : '') + quick.value.trim(); area.value = c.text; quick.value = ''; saveCols(); upd(); drawPreview(); quick.focus(); };
    quick.addEventListener('keydown', e => { if (e.key === 'Enter') add(1); });
    upd();
    list.append(el('div', { class: 'card' },
      el('div', { class: 'row' }, el('b', {}, 'C' + (i + 1)), el('input', { type: 'text', value: c.name, placeholder: 'Nombre', oninput: e => { c.name = e.target.value; saveCols(); drawPreview(); } }),
        el('button', { class: 'small', onclick: e => { if (!c.text.trim() || e.target.dataset.sure) { cols.splice(i, 1); if (!cols.length) cols.push({ name: '', text: '' }); saveCols(); render(); } else { e.target.dataset.sure = 1; e.target.textContent = '¿Borrar?'; } } }, '✕')),
      area, el('div', { class: 'row' }, quick, el('button', { class: 'small', onclick: () => add(1) }, '+'), el('button', { class: 'small', onclick: () => add(-1) }, '+ neg.')), count));
  });
  const paste = el('textarea', { rows: 4, placeholder: 'Pega aquí un bloque copiado de Excel' });
  const header = el('input', { type: 'checkbox', checked: true });
  const sepSel = el('select', {}, el('option', { value: 'auto' }, 'Separador: automático (tab, ; o espacios)'), el('option', { value: ',' }, 'CSV con comas (decimales con punto)'));
  const doImport = text => {
    const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim()); if (!lines.length) return;
    const sep = sepSel.value === ',' ? ',' : lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : /\s+/;
    const tab = lines.map(l => (sep instanceof RegExp ? l.trim() : l).split(sep).map(s => s.trim().replace(/^"|"$/g, '')));
    const head = header.checked && tab[0].some(s => toNum(s) == null && s !== '*') ? tab.shift() : null;
    const nc = Math.max(...tab.map(r => r.length), head ? head.length : 0);
    cols = cols.filter(c => c.text.trim() || c.name);
    for (let j = 0; j < nc; j++) cols.push({ name: head?.[j] || '', text: tab.map(r => (r[j] || '*').replace(/ /g, '_')).join('\n') });
    saveCols(); render();
  };
  const csv = el('textarea', { rows: 5, readonly: true, hidden: true });
  return [el('h2', {}, 'Datos'), el('p', { class: 'muted' }, 'Coma o punto decimal. * es un valor perdido. Se guardan en este dispositivo.'), list,
    el('button', { onclick: () => { cols.push({ name: '', text: '' }); saveCols(); render(); } }, '+ Columna'),
    el('details', { class: 'card' }, el('summary', {}, 'Pegar desde Excel o importar CSV'), paste, sepSel, el('label', { class: 'check' }, header, 'La primera fila son nombres'),
      el('button', { onclick: () => doImport(paste.value) }, 'Importar lo pegado'),
      el('input', { type: 'file', accept: '.csv,.txt,text/csv,text/plain', onchange: async e => { const f = e.target.files[0]; if (f) doImport(await f.text()); } }),
      el('button', { onclick: () => { const t = cols.map((_, i) => tokens(cols[i].text)), n = Math.max(0, ...t.map(x => x.length)); csv.value = [cols.map((_, i) => colName(i)).join(';'), ...Array.from({ length: n }, (_, r) => t.map(x => x[r] ?? '').join(';'))].join('\n'); csv.hidden = false; csv.select(); navigator.clipboard?.writeText(csv.value).catch(() => { }); } }, 'Exportar CSV (copiar)'), csv),
    preview, drawPreview(),
    el('button', { onclick: e => { if (e.target.dataset.sure) { cols = [{ name: '', text: '' }, { name: '', text: '' }]; saveCols(); render(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Pulsa otra vez para borrar todos los datos'; } } }, 'Borrar todos los datos')];
}

function menuView(menu, extra) {
  const groups = [...new Set(A.filter(a => a.menu === menu).map(a => a.group))];
  return [el('h2', {}, menu === 'stat' ? 'Stat' : menu === 'graph' ? 'Graph' : 'Calc'), extra, groups.map(g => [el('h4', {}, g), el('div', { class: 'menu' }, A.filter(a => a.menu === menu && a.group === g).map(a => el('button', { onclick: () => go(menu, a.id) }, a.name, a.es && el('small', {}, a.es))))])];
}
function histView() {
  return [el('h2', {}, 'Historial'), history.length ? history.map(h => el('details', {}, el('summary', {}, h.name + ' · ' + h.when), resultView(h.name, h.blocks))) : el('p', { class: 'muted' }, 'Aún no hay resultados.'),
    history.length ? el('button', { onclick: () => { history = []; store.set('hist', history); render(); } }, 'Vaciar historial') : null];
}
function render() {
  const main = $('main');
  let c;
  if (current === 'wizard') c = wizardView();
  else if (current) c = analysisView(byId(current));
  else if (tab === 'datos') c = dataView();
  else if (tab === 'hist') c = histView();
  else c = menuView(tab, tab === 'stat' ? el('button', { class: 'primary', onclick: () => go('stat', 'wizard') }, '¿Qué test uso?') : null);
  main.replaceChildren(...[c].flat(4).filter(x => x instanceof Node));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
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
  const step = node => { box.replaceChildren(el('h3', {}, node.q), el('div', { class: 'menu' }, node.o.map(([t, next]) => el('button', { onclick: () => { if (typeof next === 'string') go(byId(next).menu, next); else step(next); } }, t)))); };
  step(TREE);
  return [el('button', { class: 'back', onclick: () => go('stat') }, '‹ Volver'), el('h2', {}, '¿Qué test uso?'), box, el('button', { onclick: () => step(TREE) }, 'Empezar de nuevo')];
}
