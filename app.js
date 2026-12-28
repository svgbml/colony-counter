'use strict';
// The screen. kit.js supplies $, el, t, num, download, onFiles, seal, recall and remember; count.js does the counting.
const plates = [], MODES = ['fix', 'erase', 'dish', 'group'], WHICH = ['auto', 'light', 'dark', 'both'], CYAN = '#1ee6f7', YELLOW = '#ffd21f';
let plate = null, photo = null, mode = 'fix', message = null, busy = false, names = recall('groups', [null, null]);
let view = { s: 1, x: 0, y: 0 }; // photo to screen: s * photo + (x, y), in CSS pixels
const canvas = $('view'), pen = canvas.getContext('2d');
const pause = () => new Promise((ok) => { setTimeout(ok, 30); });
const say = (...m) => { message = m; $('status').textContent = t(...m); };

// ---------- counts ----------
// A colony counts if you said so (hand), and otherwise if it is likely enough (p) at this sensitivity.
const likely = (c) => c.p >= plate.cut;
const shown = (p) => p.spots.filter((c) => c.hand ?? c.p >= p.cut);
const tally = (p) => {
  const all = shown(p), auto = p.spots.filter((c) => c.p >= p.cut).length;
  return { n: all.length, auto, added: all.filter((c) => c.p < p.cut).length, removed: p.spots.filter((c) => c.hand === false && c.p >= p.cut).length, g1: all.filter((c) => c.g).length };
};
function perMl(p) {
  const d = Count.dilution(p.dilution), v = Kit.number(p.volume);
  return d && v > 0 ? shown(p).length / (d * v) : null;
}
const power = (n) => { if (!n) return '0'; const [a, b] = n.toExponential(2).split('e'); return `${num(Number(a))} × 10${[...String(Number(b))].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[c])).join('')}`; };

function remeasure(p, pixels, w, k, x0, y0) { // colour of each colony: the median of its middle, so that a glint does not matter
  for (const c of p.spots) {
    if (c.c) continue;
    const X = (c.x - x0) * k, Y = (c.y - y0) * k, r = Math.max(1, c.r * k * 0.7), s = [[], [], []];
    for (let y = Math.ceil(Y - r); y <= Y + r; y++) for (let x = Math.ceil(X - r); x <= X + r; x++) {
      if (x < 0 || y < 0 || x >= w || y >= w || Math.hypot(x - X, y - Y) > r) continue;
      for (let i = 0; i < 3; i++) s[i].push(pixels[4 * (y * w + x) + i]);
    }
    c.c = s.map(Count.median);
  }
}
function dishPixels(p, image) { // the dish, always equally large
  const k = Count.RADIUS / p.dish.r, w = Math.round(2.1 * Count.RADIUS), x0 = p.dish.x - w / 2 / k, y0 = p.dish.y - w / 2 / k;
  const c = el('canvas', { width: w, height: w }), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  g.drawImage(image, 0, 0);
  return { c, w, k, x0, y0, pixels: g.getImageData(0, 0, w, w).data };
}
function countPlate(p, image) {
  const { c, w, k, x0, y0, pixels } = dishPixels(p, image);
  const { which, other, spots } = Count.countPlate(pixels, w, w, { x: w / 2, y: w / 2, r: Count.RADIUS }, p.which);
  const old = p.spots.filter((s) => s.hand !== undefined);
  p.found = which; p.other = other;
  p.spots = spots.map((s) => ({ x: x0 + s.x / k, y: y0 + s.y / k, r: 1.25 * s.r / k, p: s.p, g: 0 }));
  for (const o of old) { // what you corrected stays corrected
    const same = near(p.spots, o.x, o.y, 0);
    if (same) same.hand = o.hand; else if (o.hand) p.spots.push({ ...o, p: 0 });
  }
  remeasure(p, pixels, w, k, x0, y0);
  p.undo = [];
  if (p.grouped) regroup(p);
  p.thumb = el('canvas', { width: 88, height: 88 });
  const g = p.thumb.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, w, 0, 0, 88, 88);
}
function regroup(p) { const s = shown(p), g = Count.groups(s); s.forEach((c, i) => { c.g = g[i]; }); }
function near(list, x, y, slack) {
  let best = null, d = Infinity;
  for (const c of list) { const e = Math.hypot(c.x - x, c.y - y); if (e < Math.max(c.r, slack) && e < d) { d = e; best = c; } }
  return best;
}

// ---------- opening ----------
function newPlate(name, source, w, h, extra = {}) {
  const g = el('canvas', {}), f = Math.min(1, 1200 / Math.max(w, h));
  g.width = Math.round(w * f); g.height = Math.round(h * f);
  const c = g.getContext('2d', { willReadFrequently: true });
  c.drawImage(extra.image, 0, 0, g.width, g.height);
  const d = Count.findDish(c.getImageData(0, 0, g.width, g.height).data, g.width, g.height);
  const p = { name: name.replace(/\.\w{2,5}$/, ''), file: name, source, w, h, dish: d ? { x: d.x / f, y: d.y / f, r: d.r / f } : { x: w / 2, y: h / 2, r: Math.min(w, h) / 2.05 }, noDish: !d,
    which: extra.which || 'auto', cut: 0.35, spots: [], undo: [], grouped: false, dilution: extra.dilution || '', volume: extra.volume || plates.at(-1)?.volume || '' };
  return p;
}
async function openAll(list) { // list: [{ name, load }]
  if (busy) return;
  setBusy(true);
  let first = null, problem = null;
  for (const [i, { name, load, ...extra }] of list.entries()) {
    say('counting', { i: i + 1, n: list.length });
    await pause();
    try {
      const image = await load(), p = newPlate(name, load, image.width, image.height, { ...extra, image });
      countPlate(p, image);
      if (extra.grouped) { p.grouped = true; regroup(p); }
      plates.push(p);
      if (p.noDish) problem = ['noDish', { name }];
      if (!first) { first = p; mode = 'fix'; show(p, image); } else { image.close?.(); render(); }
    } catch { problem = ['bad', { name }]; }
  }
  setBusy(false);
  if (problem) say(...problem); else { message = null; $('status').textContent = ''; }
  render();
}
function setBusy(on) { busy = on; if (on) document.body.dataset.busy = ''; else delete document.body.dataset.busy; }
function show(p, image) {
  if (photo !== image) photo?.close?.();
  plate = p; photo = image;
  render(); fit();
}
async function select(p) {
  if (busy || p === plate) return;
  setBusy(true);
  try { show(p, await p.source()); } catch { say('bad', { name: p.file }); }
  setBusy(false);
}
async function recount() {
  setBusy(true);
  say('counting', { i: 1, n: 1 });
  await pause();
  countPlate(plate, photo);
  message = null; $('status').textContent = '';
  setBusy(false);
  render();
}

// ---------- drawing ----------
function size() {
  const b = $('stage').getBoundingClientRect(), k = devicePixelRatio || 1;
  canvas.width = Math.round(b.width * k); canvas.height = Math.round(b.height * k);
  return b;
}
function fit() {
  const b = size(), top = $('tools').offsetHeight + 18, room = Math.min(b.width - 20, b.height - top - 14);
  if (!plate) return;
  view.s = room / (2.06 * plate.dish.r);
  view.x = b.width / 2 - view.s * plate.dish.x;
  view.y = top + (b.height - top) / 2 - view.s * plate.dish.y;
  draw();
}
function marks(g, p, s, x, y, bold = 1) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const c of shown(p)) {
    const X = c.x * s + x, Y = c.y * s + y, r = Math.max(4 * bold, c.r * s + 1.5 * bold), two = p.grouped && c.g;
    g.beginPath();
    if (two) { const q = r * 1.25; g.moveTo(X, Y - q); g.lineTo(X + q, Y); g.lineTo(X, Y + q); g.lineTo(X - q, Y); g.closePath(); } else g.arc(X, Y, r, 0, 7);
    g.lineWidth = 4 * bold; g.strokeStyle = '#0b1214b0'; g.stroke();
    g.lineWidth = 2 * bold; g.strokeStyle = two ? YELLOW : CYAN; g.stroke();
    if (c.hand && c.p < p.cut) { g.beginPath(); g.arc(X, Y, 2.6 * bold, 0, 7); g.fillStyle = two ? YELLOW : CYAN; g.fill(); g.lineWidth = bold; g.strokeStyle = '#0b1214'; g.stroke(); }
  }
}
function draw() {
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, canvas.width, canvas.height);
  if (!plate) return;
  const k = devicePixelRatio || 1, { s, x, y } = view, d = plate.dish;
  pen.setTransform(s * k, 0, 0, s * k, x * k, y * k);
  pen.imageSmoothingEnabled = s * k < 3; pen.imageSmoothingQuality = 'high';
  pen.drawImage(photo, 0, 0);
  if (mode === 'dish') { // darken what is not counted
    pen.beginPath(); pen.rect(0, 0, plate.w, plate.h); pen.moveTo(d.x + d.r, d.y); pen.arc(d.x, d.y, d.r, 0, 2 * Math.PI); pen.fillStyle = '#0b121499'; pen.fill('evenodd');
  }
  pen.beginPath(); pen.arc(d.x, d.y, d.r, 0, 7);
  pen.lineWidth = (mode === 'dish' ? 4 : 1.5) / s; pen.strokeStyle = mode === 'dish' ? YELLOW : '#ffffffb0'; pen.stroke();
  if (mode !== 'dish') marks(pen, plate, s * k, x * k, y * k, k);
  if (brush && mode === 'erase') { pen.setTransform(k, 0, 0, k, 0, 0); pen.beginPath(); pen.arc(...brush, BRUSH, 0, 7); pen.fillStyle = '#ffffff40'; pen.fill(); pen.lineWidth = 1.5; pen.strokeStyle = '#0b1214'; pen.stroke(); }
}

// ---------- texts and controls ----------
function drums(n) {
  const s = String(n).padStart(4, '0'), box = $('drums');
  while (box.children.length < s.length) box.append(el('div', { className: 'drum' }, el('div', { textContent: '0\n1\n2\n3\n4\n5\n6\n7\n8\n9' })));
  while (box.children.length > s.length) box.firstChild.remove();
  [...s].forEach((c, i) => { box.children[i].firstChild.style.transform = `translateY(${-64 * c}px)`; });
}
function render() { // called at the start, after a change of language and after every edit
  const p = plate, c = p ? tally(p) : { n: 0 };
  drums(c.n);
  $('start').hidden = !!p; $('tools').hidden = !p; $('work').hidden = !p; $('tip').hidden = !p;
  $('plates').hidden = plates.length < 2;
  $('clear').disabled = !p;
  $('status').textContent = message ? t(...message) : '';
  $('count').textContent = p ? t('counted', { n: num(c.n) }) : '';
  $('parts').textContent = p ? [t('found', { n: num(c.auto) }), c.added && t('added', { n: num(c.added) }), c.removed && t('removed', { n: num(c.removed) })].filter(Boolean).join(', ') : '';
  $('how').replaceChildren(...TEXT[lang].how.map((x) => el('li', {}, x)));
  if (!p) { size(); return; }
  if (mode === 'group' && !p.grouped) mode = 'fix';
  $('modes').ariaLabel = t('mode');
  $('modes').replaceChildren(...MODES.filter((m) => m !== 'group' || p.grouped).map((m) => el('button', { type: 'button', role: 'radio', ariaChecked: String(m === mode), onclick: () => { mode = m; render(); $('modes').querySelector('[aria-checked="true"]').focus(); } }, t('mode_' + m))));
  $('tip').textContent = t('tip_' + mode);
  $('undo').disabled = !p.undo.length;
  $('cut').value = 100 - 100 * p.cut;
  $('which').replaceChildren(...WHICH.map((w) => el('option', { value: w, selected: w === p.which }, w === 'auto' && p.which === 'auto' ? t('which_autoNow', { w: t('now_' + p.found) }) : t('which_' + w))));
  $('other').hidden = !p.other || p.which !== 'auto';
  $('other').textContent = p.other ? t(p.found === 'light' ? 'otherDark' : 'otherLight', { n: num(p.other) }) : '';
  $('split').checked = p.grouped; $('groups').hidden = !p.grouped;
  for (const i of [0, 1]) { const e = $('groups').querySelectorAll('input')[i]; if (e !== document.activeElement) e.value = groupName(i); e.ariaLabel = t('groupName'); }
  $('n0').textContent = num(c.n - c.g1); $('n1').textContent = num(c.g1);
  for (const [id, v] of [['plateName', p.name], ['dilution', p.dilution], ['volume', p.volume]]) if ($(id) !== document.activeElement) $(id).value = v;
  const v = perMl(p);
  $('cfu').textContent = p.dilution && !Count.dilution(p.dilution) ? t('badDilution') : p.volume && !(Kit.number(p.volume) > 0) ? t('badVolume') : v === null ? '' : t('cfu', { n: power(v) });
  canvas.ariaLabel = t('view', { name: p.name, n: c.n });
  $('plates').replaceChildren(...plates.map((q) => el('button', { type: 'button', ariaCurrent: String(q === p), title: q.name, onclick: () => select(q) }, q.thumb, el('b', {}, num(shown(q).length)), el('span', {}, q.name))));
  draw();
}
const groupName = (i) => names[i] || t('group_' + i);

// ---------- corrections ----------
const BRUSH = 20;
let brush = null;
const keep = () => { plate.undo.push(plate.spots.map((c) => ({ ...c }))); if (plate.undo.length > 60) plate.undo.shift(); };
function remove(c) { if (likely(c)) c.hand = false; else if (c.p) delete c.hand; else plate.spots.splice(plate.spots.indexOf(c), 1); }
function tap(x, y) { // in photo pixels
  const on = shown(plate), hit = near(on, x, y, 9 / view.s);
  if (mode === 'group') { if (hit) { keep(); hit.g = 1 - hit.g; render(); } return; }
  if (!hit && Math.hypot(x - plate.dish.x, y - plate.dish.y) > plate.dish.r) return;
  keep();
  if (hit) remove(hit);
  else {
    let c = near(plate.spots.filter((s) => !on.includes(s)), x, y, 0); // a spot the program doubted already has the right size
    if (c) { if (likely(c)) delete c.hand; else c.hand = true; } else {
      c = { x, y, r: Count.median(on.map((s) => s.r)) || plate.dish.r / 80, p: 0, g: 0, hand: true };
      plate.spots.push(c);
      const q = el('canvas', { width: 21, height: 21 }), g = q.getContext('2d'), k = 9 / c.r;
      g.setTransform(k, 0, 0, k, 10.5 - x * k, 10.5 - y * k); g.drawImage(photo, 0, 0);
      remeasure({ spots: [c] }, g.getImageData(0, 0, 21, 21).data, 21, k, x - 10.5 / k, y - 10.5 / k);
    }
    if (plate.grouped && on.length) { // the group whose colour is closest
      const far = (g) => { const l = on.filter((s) => s.g === g); return l.length ? Math.hypot(...[0, 1, 2].map((i) => c.c[i] - l.reduce((a, s) => a + s.c[i], 0) / l.length)) : Infinity; };
      c.g = +(far(1) < far(0));
    }
  }
  render();
}
function erase(x, y) { const hits = shown(plate).filter((c) => Math.hypot(c.x - x, c.y - y) < BRUSH / view.s + c.r * 0.5); hits.forEach(remove); if (hits.length) render(); else draw(); }
function zoom(f, x, y) {
  const s = Math.max(0.02, Math.min(40, view.s * f)); f = s / view.s;
  view = { s, x: x - f * (x - view.x), y: y - f * (y - view.y) };
  draw();
}

// ---------- mouse, pen and fingers ----------
const down = new Map();
let act = null; // what the current drag does
const at = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const inPhoto = ([x, y]) => [(x - view.x) / view.s, (y - view.y) / view.s];
canvas.onpointerdown = (e) => {
  if (!plate || busy || (e.button && e.button !== 1)) return;
  canvas.setPointerCapture(e.pointerId);
  const p = at(e);
  down.set(e.pointerId, p);
  if (down.size === 2) { if (act?.kind === 'dish') plate.dish = act.dish; act = { kind: 'pinch' }; brush = null; draw(); return; }
  if (down.size > 2) return;
  const [x, y] = inPhoto(p), d = plate.dish;
  if (mode === 'erase' && !e.button) { keep(); act = { kind: 'erase' }; brush = p; erase(x, y); } else if (mode === 'dish' && !e.button) {
    const q = Math.hypot(x - d.x, y - d.y), edge = Math.abs(q - d.r) < 22 / view.s;
    act = { kind: q < d.r || edge ? 'dish' : 'move', edge, dish: { ...d }, from: [x, y] };
  } else act = { kind: 'move', start: p, tap: !e.button };
};
canvas.onpointermove = (e) => {
  if (!plate) return;
  const p = at(e), old = down.get(e.pointerId);
  if (!old) { if (mode === 'erase') { brush = e.pointerType === 'mouse' ? p : null; draw(); } return; }
  if (act?.kind === 'pinch') {
    const [a, b] = [...down.values()], before = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    down.set(e.pointerId, p);
    const [c, f] = [...down.values()];
    view.x += (c[0] + f[0]) / 2 - mid[0]; view.y += (c[1] + f[1]) / 2 - mid[1];
    zoom(Math.hypot(c[0] - f[0], c[1] - f[1]) / Math.max(1, before), (c[0] + f[0]) / 2, (c[1] + f[1]) / 2);
    return;
  }
  const [x, y] = inPhoto(p);
  if (act?.kind === 'erase') { brush = p; erase(x, y); } else if (act?.kind === 'dish') {
    const d = act.dish;
    plate.dish = act.edge ? { ...d, r: Math.max(20, Math.hypot(x - d.x, y - d.y)) } : { ...d, x: d.x + x - act.from[0], y: d.y + y - act.from[1] };
    draw();
  } else if (act?.kind === 'move') {
    if (act.tap && Math.hypot(p[0] - act.start[0], p[1] - act.start[1]) < 6) return;
    act.tap = false;
    view.x += p[0] - old[0]; view.y += p[1] - old[1];
    draw();
  }
  down.set(e.pointerId, p);
};
canvas.onpointerup = canvas.onpointercancel = (e) => {
  if (!down.delete(e.pointerId) || !act) return;
  const a = act;
  if (a.kind === 'pinch') { if (!down.size) act = null; return; }
  act = null; brush = null;
  if (e.type === 'pointerup' && a.tap && mode !== 'dish') tap(...inPhoto(at(e)));
  else if (a.kind === 'dish' && JSON.stringify(a.dish) !== JSON.stringify(plate.dish)) recount();
  else draw();
};
canvas.onpointerleave = () => { if (!down.size && brush) { brush = null; draw(); } };
canvas.addEventListener('wheel', (e) => { if (!plate) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), ...at(e)); }, { passive: false });
const middle = () => { const b = canvas.getBoundingClientRect(); return [b.width / 2, b.height / 2]; };
$('more').onclick = () => zoom(1.4, ...middle());
$('less').onclick = () => zoom(1 / 1.4, ...middle());
$('fit').onclick = fit;
const undo = () => { if (plate?.undo.length && !busy) { plate.spots = plate.undo.pop(); render(); } };
$('undo').onclick = undo;
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); undo(); } });
new ResizeObserver(fit).observe($('stage'));

// ---------- the panel ----------
$('cut').oninput = () => { plate.cut = 1 - $('cut').value / 100; if (plate.grouped) regroup(plate); render(); };
$('which').onchange = () => { if (busy) return render(); plate.which = $('which').value; recount(); };
$('split').onchange = () => { plate.grouped = $('split').checked; if (plate.grouped) { regroup(plate); mode = 'group'; } render(); };
for (const i of [0, 1]) { const e = $('groups').querySelectorAll('input')[i]; e.oninput = () => { names[i] = e.value.trim() || null; remember('groups', names); }; e.onblur = render; }
$('plateName').oninput = () => { plate.name = $('plateName').value; render(); };
$('dilution').oninput = () => { plate.dilution = $('dilution').value; render(); };
$('volume').oninput = () => { plate.volume = $('volume').value; render(); };
$('drop').onclick = async () => {
  if (busy) return;
  const i = plates.indexOf(plate), next = plates[i + 1] || plates[i - 1];
  plates.splice(i, 1);
  if (next) return select(next);
  plate = null; photo?.close?.(); photo = null; mode = 'fix';
  render(); draw();
};
$('savePicture').onclick = () => {
  const p = plate, d = p.dish, w = Math.round(Math.min(2400, Math.max(1200, 2.1 * d.r))), k = w / (2.1 * d.r), top = Math.round(w * 0.075);
  const c = el('canvas', { width: w, height: w + top }), g = c.getContext('2d'), x = w / 2 - d.x * k, y = top + w / 2 - d.y * k, n = tally(p);
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, w + top);
  g.imageSmoothingQuality = 'high';
  g.setTransform(k, 0, 0, k, x, y); g.drawImage(photo, 0, 0);
  marks(g, p, k, x, y, w / 1000);
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, top);
  g.fillStyle = '#14323a'; g.font = `600 ${top * 0.42}px "Segoe UI", system-ui, sans-serif`; g.textBaseline = 'middle';
  g.fillText([`${p.name}: ${t('counted', { n: num(n.n) })}`, p.grouped && `${groupName(0)} ${n.n - n.g1}, ${groupName(1)} ${n.g1}`].filter(Boolean).join('   '), top * 0.4, top / 2, w - top * 0.8);
  c.toBlob((b) => download(`${p.name.replace(/[^\p{L}\p{N} ._-]/gu, '_') || 'plate'}.png`, b, 'image/png'), 'image/png');
};
$('save').onclick = () => {
  const split = plates.some((p) => p.grouped);
  download(t('outFile'), Kit.toCsv([[t('c_name'), t('c_file'), t('c_count'), ...(split ? [groupName(0), groupName(1)] : []), ...['auto', 'added', 'removed', 'which', 'sensitivity', 'dilution', 'volume', 'cfu'].map((k) => t('c_' + k))],
    ...plates.map((p) => { const c = tally(p); return [p.name, p.file, c.n, ...(split ? (p.grouped ? [c.n - c.g1, c.g1] : ['', '']) : []), c.auto, c.added, c.removed, t('which_' + p.found), Math.round(100 - 100 * p.cut), Count.dilution(p.dilution) ?? p.dilution, Kit.number(p.volume) ?? p.volume, perMl(p) === null ? '' : Number(perMl(p).toPrecision(4))]; })], lang));
};
$('example').onclick = () => openAll(Example.kinds.map((k) => {
  const { name, w, h, data, truth, ...rest } = Example.plate(k), c = el('canvas', { width: w, height: h });
  c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
  return { name, load: async () => c, ...rest, ...(k === 'screen' && { grouped: true, which: 'both' }) };
}));
addEventListener('beforeunload', (e) => { if (plates.some((p) => p.spots.some((c) => c.hand !== undefined))) e.preventDefault(); });
onFiles((list) => openAll(list.map((f) => ({ name: f.name, load: () => createImageBitmap(f) }))));
start();
