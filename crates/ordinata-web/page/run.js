import { start } from './engine.js';

const $ = (id) => document.getElementById(id);
const EXAMPLE = '1\t2.9\t0.4\n2\t3.6\t0.4\n3\t5.9\t0.5\n4\t6.3\t0.5\n5\t8.8\t0.6\n6\t9.0\t0.7\n7\t12.4\t0.9\n8\t12.1\t1.1';
const fit = await start(await WebAssembly.compileStreaming(fetch(new URL('ordinata.wasm', import.meta.url))));

// ---- readings, as typed

/** Rows of numbers from pasted text: tabs, semicolons, commas or spaces, with a point or a decimal comma. */
function rows(text) {
  return text.split('\n').map((line, at) => {
    const cells = /[\t;]/.test(line) ? line.replaceAll(',', '.').split(/[\t;]/) : line.split(/[,\s]+/);
    const numbers = cells.map((c) => c.trim()).filter(Boolean).map(Number);
    return { at, numbers, blank: !line.trim() };
  }).filter((row) => !row.blank);
}

function readings() {
  const all = rows($('readings').value);
  const good = all.filter((r) => r.numbers.length >= 2 && r.numbers.slice(0, 3).every(Number.isFinite));
  const heading = all[0] && !good.includes(all[0]) ? 1 : 0;
  const bad = all.length - good.length - heading;
  const each = Number($('each').value.replace(',', '.')) || 0;
  const u = good.map((r) => (each > 0 ? each : r.numbers[2] > 0 ? r.numbers[2] : 0));
  return { at: good.map((r) => r.at), x: good.map((r) => r.numbers[0]), y: good.map((r) => r.numbers[1]), u, bad };
}

// ---- the fit

let shown = null; // what is on screen: readings, reply, scales

function solve({ scales, report = false } = {}) {
  const data = readings();
  const degree = Number($('degree').value);
  const need = degree + 2;
  if (data.x.length < need) return say(`${need} readings or more, please: one on each line, x then y.`, true);
  const lo = Math.min(...data.x), hi = Math.max(...data.x);
  if (lo === hi) return say('Every reading has the same x, so there is no line to find.', true);

  // Without uncertainties, the scatter of the readings about the fit is the only word on how good they are.
  let scatter = null;
  if (data.u.includes(0)) {
    const plain = fit({ title: 'Scatter', x: data.x, y: data.y, u: data.x.map(() => 1), degree, at: [], report: false });
    scatter = Math.sqrt(plain.rss / plain.freedom);
    if (!(scatter > 1e-12 * Math.max(...data.y.map(Math.abs)))) return say('These readings lie exactly on the line. Give their uncertainty in the third column.', true);
    data.u = data.x.map(() => scatter);
  }
  const room = (hi - lo) * 0.04, steps = 48;
  const at = Array.from({ length: steps + 1 }, (_, i) => lo - room + (i / steps) * (hi - lo + 2 * room));
  const where = $('where').value.trim() === '' ? NaN : Number($('where').value.replace(',', '.'));
  if (Number.isFinite(where)) at.push(where);
  const reply = fit({ title: `${degree === 1 ? 'A line' : 'A curve'} through ${data.x.length} readings`, x: data.x, y: data.y, u: data.u, degree, at, report });
  const there = Number.isFinite(where) ? reply.line.pop() : null;
  say([
    scatter && `No uncertainties given, so each reading counts as ± ${short(scatter)}, from their scatter about the ${degree === 1 ? 'line' : 'curve'}.`,
    data.bad > 0 && `${data.bad} ${data.bad === 1 ? 'row was' : 'rows were'} left out: not two or three numbers.`,
  ].filter(Boolean).join(' '));
  shown = { data, degree, reply, there, scatter, scales: scales ?? scaled(data, reply) };
  draw();
  write();
  return reply;
}

function say(text, wrong = false) {
  $('note').textContent = text;
  $('note').classList.toggle('is-wrong', wrong);
  return null;
}

// ---- numbers

const short = (v) => String(Number(v.toPrecision(2)));
/** A value and its standard uncertainty, both to the uncertainty's second digit. */
function pm(value, u) {
  if (!(u > 0)) return String(Number(value.toPrecision(6)));
  const big = Math.max(Math.abs(value), u), power = Math.floor(Math.log10(big));
  if (power >= 6 || power < -4) return `(${pm(value / 10 ** power, u / 10 ** power)}) × 10${[...String(power)].map((c) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(c)]).join('')}`;
  const digits = Math.min(12, Math.max(0, 1 - Math.floor(Math.log10(u))));
  return `${value.toFixed(digits)} ± ${u.toFixed(digits)}`.replaceAll('-', '−');
}

function write() {
  const { reply, there, scatter } = shown;
  const terms = ['', ' x', ' x²', ' x³'];
  const equation = $('equation');
  equation.replaceChildren('y = ');
  reply.estimates.forEach((value, i) => {
    if (i) equation.append(' + ');
    const part = pm(value, reply.uncertainties[i]);
    equation.append(part.startsWith('(') ? part : `(${part})`, terms[i]);
  });
  const list = [['Readings', shown.data.x.length], ['Degrees of freedom', reply.freedom.toFixed(0)]];
  if (!scatter && reply.reducedChiSquare != null) list.push(['Scatter against the stated uncertainty', `${reply.reducedChiSquare.toFixed(2)} (1 is what to expect)`]);
  $('numbers').replaceChildren(...list.map(([name, value]) => {
    const div = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = name; dd.textContent = value; div.append(dt, dd); return div;
  }));
  $('there').textContent = there ? `y = ${pm(there[1], there[2])}` : '';
  $('warnings').replaceChildren(...reply.warnings.map(([, message]) => Object.assign(document.createElement('li'), { textContent: message })));
}

// ---- the picture

const plot = $('plot');
const node = (name, attributes, parent = plot) => {
  const made = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
  parent.append(made); return made;
};

function scaled({ x, y, u }, { line }) {
  const ys = [...y.map((v, i) => v - 2 * u[i]), ...y.map((v, i) => v + 2 * u[i]), ...line.map((p) => p[1])];
  const lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * 0.05 || 1;
  return { x: [line[0][0], line.at(-1)[0]], y: [lo - pad, hi + pad] };
}
function ticks([lo, hi], about) {
  const raw = (hi - lo) / about, ten = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * ten).find((s) => s >= raw);
  const found = [];
  for (let v = Math.ceil(lo / step); v * step <= hi; v++) found.push(Number((v * step).toPrecision(12)));
  return found;
}

let held = null;
function draw() {
  const { data, reply, there, scales } = shown;
  const { width, height } = plot.getBoundingClientRect();
  const box = { left: 52, right: width - 14, top: 14, bottom: height - 30 };
  const px = (v) => box.left + ((v - scales.x[0]) / (scales.x[1] - scales.x[0])) * (box.right - box.left);
  const py = (v) => box.bottom - ((v - scales.y[0]) / (scales.y[1] - scales.y[0])) * (box.bottom - box.top);
  shown.toY = (at) => scales.y[0] + ((box.bottom - at) / (box.bottom - box.top)) * (scales.y[1] - scales.y[0]);
  const focused = plot.contains(document.activeElement) ? document.activeElement.dataset.index : null;
  const title = plot.querySelector('title');
  plot.replaceChildren(title);
  plot.setAttribute('viewBox', `0 0 ${width} ${height}`);
  for (const v of ticks(scales.x, width / 90)) {
    node('line', { class: 'grid', x1: px(v), x2: px(v), y1: box.top, y2: box.bottom });
    node('text', { x: px(v), y: height - 8, 'text-anchor': 'middle' }).textContent = String(v).replace('-', '−');
  }
  for (const v of ticks(scales.y, height / 60)) {
    node('line', { class: 'grid', x1: box.left, x2: box.right, y1: py(v), y2: py(v) });
    node('text', { x: box.left - 8, y: py(v) + 4, 'text-anchor': 'end' }).textContent = String(v).replace('-', '−');
  }
  const { line } = reply;
  const edge = (sign) => line.map(([x, y, u]) => `${px(x).toFixed(1)},${py(y + sign * 2 * u).toFixed(1)}`);
  if (line.length) {
    node('path', { class: 'band', d: `M${edge(1).join('L')}L${edge(-1).reverse().join('L')}Z` });
    node('path', { class: 'line', d: `M${line.map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join('L')}` });
  }
  if (there && there[0] >= scales.x[0] && there[0] <= scales.x[1]) {
    node('path', { class: 'there', fill: 'none', d: `M${px(there[0])},${box.bottom}V${py(there[1])}H${box.left}` });
  }
  data.x.forEach((x, i) => {
    const g = node('g', { class: 'point' + (held === i ? ' is-held' : ''), tabindex: 0, role: 'slider', 'data-index': i, 'aria-label': `Reading ${i + 1}, x ${x}`, 'aria-valuenow': data.y[i], 'aria-orientation': 'vertical' });
    node('line', { class: 'bar', x1: px(x), x2: px(x), y1: py(data.y[i] - data.u[i]), y2: py(data.y[i] + data.u[i]) }, g);
    for (const end of [-1, 1]) node('line', { class: 'bar', x1: px(x) - 4, x2: px(x) + 4, y1: py(data.y[i] + end * data.u[i]), y2: py(data.y[i] + end * data.u[i]) }, g);
    node('circle', { class: 'dot', cx: px(x), cy: py(data.y[i]), r: 6 }, g);
    node('circle', { class: 'grab', cx: px(x), cy: py(data.y[i]), r: 20 }, g);
    if (focused === String(i)) g.focus({ preventScroll: true });
  });
}

/** Move a reading and put its new y back in the text, where the visitor can see it. */
function move(index, y) {
  const { data, scales } = shown;
  const span = scales.y[1] - scales.y[0], digits = Math.max(0, 2 - Math.floor(Math.log10(span)));
  const lines = $('readings').value.split('\n'), row = data.at[index];
  let seen = 0;
  lines[row] = lines[row].replace(/[^\t;,\s]+/g, (cell) => (seen++ === 1 ? y.toFixed(digits) : cell));
  $('readings').value = lines.join('\n');
  solve({ scales });
}
let next = 0;
plot.addEventListener('pointerdown', (event) => {
  const point = event.target.closest('.point'); if (!point) return;
  event.preventDefault(); held = Number(point.dataset.index); plot.setPointerCapture(event.pointerId); draw();
});
plot.addEventListener('pointermove', (event) => {
  if (held === null) return;
  const y = shown.toY(event.clientY - plot.getBoundingClientRect().top);
  cancelAnimationFrame(next); next = requestAnimationFrame(() => held !== null && move(held, y));
});
const letGo = () => { if (held === null) return; held = null; solve(); };
plot.addEventListener('pointerup', letGo); plot.addEventListener('pointercancel', letGo);
plot.addEventListener('keydown', (event) => {
  const step = { ArrowUp: 1, ArrowDown: -1 }[event.key], point = event.target.closest('.point');
  if (!step || !point) return;
  event.preventDefault();
  const i = Number(point.dataset.index), { scales, data } = shown;
  move(i, data.y[i] + step * (scales.y[1] - scales.y[0]) / 100);
});

// ---- controls

const attempt = () => { try { solve(); } catch (error) { say(error.message, true); } };
for (const id of ['readings', 'degree', 'each', 'where']) $(id).addEventListener('input', attempt);
$('readings').addEventListener('keydown', (event) => { // Escape, then Tab, leaves the box; Tab alone types a tab
  if (event.key === 'Escape') $('readings').blur();
});
document.querySelector('.fit-in').addEventListener('submit', (event) => event.preventDefault());
new ResizeObserver(() => shown && draw()).observe(plot);

$('report').addEventListener('click', () => {
  const reply = solve({ report: true }); if (!reply) return;
  const url = URL.createObjectURL(new Blob([reply.report], { type: 'text/html' }));
  Object.assign(document.createElement('a'), { href: url, download: 'fit-report.html' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
});
$('link').addEventListener('click', async ({ currentTarget: button }) => {
  const packed = rows($('readings').value).map((r) => r.numbers.slice(0, 3)).filter((n) => n.length > 1 && n.every(Number.isFinite)).join(';');
  history.replaceState(null, '', '#' + new URLSearchParams({ r: packed, k: $('degree').value, ...($('each').value && { u: $('each').value }), ...($('where').value && { x: $('where').value }) }));
  const label = button.textContent;
  try { await navigator.clipboard.writeText(location.href); button.textContent = 'Copied'; } catch { button.textContent = 'It’s in the address bar'; }
  setTimeout(() => { button.textContent = label; }, 1800);
});

function open() {
  const asked = new URLSearchParams(location.hash.slice(1));
  $('readings').value = asked.get('r')?.replaceAll(';', '\n').replaceAll(',', '\t') || EXAMPLE;
  if (['1', '2', '3'].includes(asked.get('k'))) $('degree').value = asked.get('k');
  $('each').value = asked.get('u') ?? '';
  $('where').value = asked.get('x') ?? (asked.has('r') ? '' : '6.5');
  attempt();
}
addEventListener('hashchange', open);
open();
