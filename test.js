// node --test    (only invented data)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
for (const f of ['kit-text', 'kit', 'model', 'count', 'example', 'text']) require(`./${f}.js`);
const read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');

// ---------- colonies ----------
const matched = (truth, found) => truth.filter((t) => found.some((c) => Math.hypot(c.x - t.x, c.y - t.y) < t.r)).length;
const sure = (r) => r.spots.filter((c) => c.p >= 0.35);

test('both example plates: dish, colonies, touching pairs and colours', () => {
  for (const kind of Example.kinds) {
    const p = Example.plate(kind), dish = Count.findDish(p.data, p.w, p.h);
    assert.ok(Math.hypot(dish.x - 628, dish.y - 545) < 10 && Math.abs(dish.r - 480) < 20, `${kind}: dish ${JSON.stringify(dish)}`);
    const auto = Count.countPlate(p.data, p.w, p.h, dish);
    assert.equal(auto.which, 'light');
    assert.equal(auto.other > 25, kind === 'screen'); // mentions the blue colonies, but does not count them by itself
    const r = kind === 'screen' ? Count.countPlate(p.data, p.w, p.h, dish, 'both') : auto, found = sure(r);
    assert.ok(matched(p.truth, found) >= 0.93 * p.truth.length, `${kind}: ${matched(p.truth, found)} of ${p.truth.length}`);
    assert.ok(found.length <= 1.04 * p.truth.length, `${kind}: ${found.length} found`);
    if (kind !== 'screen') continue;
    const px = (c) => ({ c: [0, 1, 2].map((i) => p.data[4 * (Math.round(c.y + 2) * p.w + Math.round(c.x + 2)) + i]) });
    const g = Count.groups(found.map(px));
    const wrong = found.filter((c, i) => { const t = p.truth.find((q) => Math.hypot(c.x - q.x, c.y - q.y) < q.r); return t && t.look !== g[i]; }).length;
    assert.ok(wrong <= 2, `${wrong} in the wrong group`);
  }
});

test('an inverted photo gives the same colonies, now darker than the agar', () => {
  const p = Example.plate('blood'), dish = Count.findDish(p.data, p.w, p.h);
  const r = Count.countPlate(p.data.map((v, i) => (i % 4 === 3 ? 255 : 255 - v)), p.w, p.h, dish);
  assert.equal(r.which, 'dark');
  assert.ok(matched(p.truth, sure(r)) >= 0.93 * p.truth.length);
});

test('nothing on the plate, or no plate at all', () => {
  const w = 600, blank = new Uint8ClampedArray(w * w * 4).fill(200);
  assert.equal(Count.findDish(blank, w, w), null);
  assert.equal(Count.countPlate(blank, w, w, { x: 300, y: 300, r: 290 }).spots.length, 0);
});

test('dilutions', () => {
  assert.deepEqual(['10^-5', '1e-5', '-5', '10-5', '1:1000', '1/200', '0,01', '100x', '1', '10^5', 'abc', '', '0'].map(Count.dilution), [1e-5, 1e-5, 1e-5, 1e-5, 0.001, 0.005, 0.01, 0.01, 1, null, null, null, null]);
});

test('groups: one or no colonies', () => {
  assert.deepEqual(Count.groups([]), []);
  assert.deepEqual(Count.groups([{ c: [1, 2, 3] }]), [0]);
});

// ---------- the same in every tool: keep these ----------

test('tables: separators, quotes and numbers', () => {
  assert.deepEqual(Kit.parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n'), [['a', 'b'], ['x;1', 'say "hi"']]);
  assert.deepEqual(Kit.parseCsv('a,b\n1,\n'), [['a', 'b'], ['1', '']]);
  assert.deepEqual(['12,4', '1.234,5', '1,234.5', '1.234.567', '-0.5', '1e-3', 'A1', '', '1,2,3'].map(Kit.number), [12.4, 1234.5, 1234.5, 1234567, -0.5, 0.001, null, null, null]);
  assert.equal(Kit.toCsv([['a;b', 1.5, '=1+1', '-3', null]], 'nl'), `\uFEFF"a;b";1,5;'=1+1;-3;\r\n`);
  assert.ok(Kit.isNewer('1.10.0', '1.9.3') && !Kit.isNewer('1.0.0', '1.0.0') && !Kit.isNewer('0.9.9', '1.0.0'));
});

test('Dutch and English have the same texts, and every text that is used exists', () => {
  const gaps = (s) => [...JSON.stringify(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const T of [TEXT, KIT_TEXT]) {
    assert.deepEqual(Object.keys(T.nl).sort(), Object.keys(T.en).sort());
    for (const k of Object.keys(T.nl)) {
      assert.deepEqual(gaps(T.nl[k]), gaps(T.en[k]), k);
      assert.equal(Array.isArray(T.nl[k]) && T.nl[k].length, Array.isArray(T.en[k]) && T.en[k].length, k);
    }
  }
  const source = read('index.html') + read('app.js') + read('kit.js');
  for (const [, k] of source.matchAll(/(?:data-t="|\bt\(')(\w+)["']/g)) if (!k.endsWith('_')) assert.ok(k in TEXT.nl || k in KIT_TEXT.nl, k);
});

test('every element that the code asks for is on the page', () => {
  const html = read('index.html');
  for (const [, id] of (read('app.js') + read('kit.js')).matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('the build is one file that loads nothing from elsewhere', () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const html = read(`dist/${TOOL.file}`);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="(?!data:)|@import/);
});
