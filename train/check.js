// node check.js <gt.json> <folder with .rgba> <folder with folds1.json and folds2.json>
// Counts every plate as the program does (dish, light or dark, sensitivity 65), with the forests that never saw that species.
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads');
const fs = require('node:fs');
require('../count.js');
const [gtFile, dir, folds] = isMainThread ? process.argv.slice(2) : workerData;
const plates = JSON.parse(fs.readFileSync(gtFile));
if (isMainThread) (async () => {
  let next = 0;
  const all = (await Promise.all([0, 1, 2, 3].map(() => new Promise((ok, no) => {
    const w = new Worker(__filename, { workerData: process.argv.slice(2) }), got = [], give = () => (next < plates.length ? w.postMessage(next++) : (w.postMessage(null), ok(got)));
    w.on('message', (m) => { got.push(m); give(); }); w.on('error', no); give();
  })))).flat();
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1], pct = (v) => `${(100 * v).toFixed(1)}%`;
  for (const [name, set] of [['all', all], ['15-300 colonies', all.filter((p) => p.truth >= 15 && p.truth <= 300)]]) {
    const e = set.map((p) => Math.abs(p.n - p.truth) / p.truth);
    console.log(`${name}: ${set.length} plates, median error ${pct(med([...e]))}, within 10%: ${pct(e.filter((v) => v <= 0.1).length / e.length)}, within 25%: ${pct(e.filter((v) => v <= 0.25).length / e.length)}`);
  }
  console.log('not seen as light:', all.filter((p) => p.which !== 'light').map((p) => `${p.f} ${p.which} ${p.n}/${p.truth}`).join(', '));
})();
else {
  const [a, b] = [1, 2].map((n) => JSON.parse(fs.readFileSync(`${folds}/folds${n}.json`)));
  parentPort.on('message', (i) => {
    if (i === null) return process.exit();
    const p = plates[i], rgba = new Uint8Array(fs.readFileSync(`${dir}/${p.f}.rgba`));
    globalThis.MODEL = { first: a.models[a.fold[i]], second: b.models[b.fold[i]] };
    const dish = Count.findDish(rgba, p.w, p.h) || { x: p.w / 2, y: p.h / 2, r: Math.min(p.w, p.h) / 2 }, r = Count.countPlate(rgba, p.w, p.h, dish);
    parentPort.postMessage({ f: p.f, which: r.which, n: r.spots.filter((c) => c.p >= 0.35).length, truth: p.b.length });
  });
}
