// node extract.js <gt.json> <folder with .rgba> <out> [first.json from train.py]
// Writes the numbers per spot (float32) and their label for train.py. See train/README.md.
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const fs = require('node:fs'), path = require('node:path');
require('../count.js');
const overlap = ({ x: X, y: Y, r: R }, b) => { // circle as a square against the annotated box, which was drawn with some room around it
  const c = { x: X, y: Y, r: 1.4 * R };
  const x = Math.min(c.x + c.r, b[0] + b[2]) - Math.max(c.x - c.r, b[0]), y = Math.min(c.y + c.r, b[1] + b[3]) - Math.max(c.y - c.r, b[1]);
  if (x <= 0 || y <= 0) return 0;
  return x * y / (4 * c.r * c.r + b[2] * b[3] - x * y);
};
const inBox = (c, b) => Math.abs(c.x - b[0] - b[2] / 2) <= b[2] / 2 + 1 && Math.abs(c.y - b[1] - b[3] / 2) <= b[3] / 2 + 1;
if (isMainThread) (async () => {
  const [gtFile, dir, out, modelFile] = process.argv.slice(2);
  const plates = JSON.parse(fs.readFileSync(gtFile)), next = { i: 0 };
  const parts = await Promise.all([0, 1, 2, 3].map(() => new Promise((ok, no) => {
    const w = new Worker(__filename, { workerData: { dir, modelFile } }), got = [];
    const give = () => (next.i < plates.length ? w.postMessage([next.i, plates[next.i++]]) : (w.postMessage(null), ok(got)));
    w.on('message', (m) => { got.push(m); give(); }); w.on('error', no); give();
  })));
  const all = parts.flat().sort((a, b) => a.i - b.i), fd = fs.openSync(out + '.f32', 'w');
  for (const p of all) fs.writeSync(fd, Buffer.from(p.rows.buffer));
  fs.writeFileSync(out + '.json', JSON.stringify(all.map(({ rows, ...p }) => ({ ...p, n: rows.length / p.width }))));
  const T = (k) => all.reduce((a, p) => a + p[k], 0);
  console.log(`${all.length} plates, ${T('boxes')} colonies, ${T('hit')} with a spot (${(100 * T('hit') / T('boxes')).toFixed(1)}%), no dish: ${all.filter((p) => !p.dish.score).map((p) => p.f)}`);
})();
else {
  const models = workerData.modelFile ? JSON.parse(fs.readFileSync(workerData.modelFile)) : null;
  parentPort.on('message', (m) => {
    if (!m) return process.exit();
    const [i, p] = m, rgba = new Uint8Array(fs.readFileSync(path.join(workerData.dir, p.f + '.rgba')));
    const dish = Count.findDish(rgba, p.w, p.h) || { x: p.w / 2, y: p.h / 2, r: Math.min(p.w, p.h) / 2 };
    const spots = Count.count(rgba, p.w, p.h, dish, models ? { model: { first: models.models[models.fold[i]] }, raw: null } : { raw: true });
    const label = new Uint8Array(spots.length), size = models ? 'f2' : 'f';
    let hit = 0;
    if (!models) p.b.forEach((b) => { let top = 0.015, best = -1; spots.forEach((c, k) => { if (!inBox(c, b)) return; const o = overlap(c, b); if (o > 0.25) label[k] = 1; if (o > top) { top = o; best = k; } }); if (best >= 0) { label[best] = 1; hit++; } });
    else { // each colony gets one spot
      const pairs = [];
      p.b.forEach((b, j) => spots.forEach((c, k) => { if (inBox(c, b)) pairs.push([overlap(c, b), k, j]); }));
      const used = new Set();
      for (const [o, k, j] of pairs.sort((a, b) => b[0] - a[0])) if (o > 0.015 && !label[k] && !used.has(j)) { label[k] = 1; used.add(j); hit++; }
    }
    const width = (spots[0]?.[size].length || 0) + 1, rows = new Float32Array(spots.length * width);
    spots.forEach((c, k) => { rows.set(c[size], k * width); rows[(k + 1) * width - 1] = label[k]; });
    parentPort.postMessage({ i, f: p.f, boxes: p.b.length, hit, dish, width, rows });
  });
}
