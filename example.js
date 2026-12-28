'use strict';
// Two invented plates, drawn pixel by pixel. Drawn means: nothing here says how well the program does on real photos.
globalThis.Example = (() => {
  function random(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), soft = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const KINDS = {
    screen: { name: 'plate-A-10^-5.jpg', dilution: '10^-5', volume: '0,1', seed: 7, table: [38, 42, 45], agar: [214, 196, 148], glow: 16, count: 112, clumps: 9, size: [7, 11],
      looks: [{ part: 0.72, colour: [250, 246, 226] }, { part: 0.28, colour: [44, 88, 142] }] },
    blood: { name: 'plate-B-10^-6.jpg', dilution: '10^-6', volume: '0,1', seed: 23, table: [205, 209, 208], agar: [140, 22, 20], glow: 26, count: 41, clumps: 4, size: [9, 15],
      looks: [{ part: 1, colour: [226, 214, 196] }] },
  };
  function plate(kind) {
    const K = KINDS[kind], rnd = random(K.seed), w = 1240, h = 1080, cx = 628, cy = 545, R = 480, data = new Uint8ClampedArray(w * h * 4);
    const colonies = [], add = (x, y) => {
      const pick = rnd(); let look = 0, sum = K.looks[0].part;
      while (pick > sum && look < K.looks.length - 1) sum += K.looks[++look].part;
      colonies.push({ x, y, r: K.size[0] + (K.size[1] - K.size[0]) * rnd() ** 1.5, look });
    };
    for (let tries = 0; colonies.length < K.count && tries < 9000; tries++) {
      const a = rnd() * 2 * Math.PI, d = Math.sqrt(rnd()) * (R - 48), x = cx + d * Math.cos(a), y = cy + d * Math.sin(a);
      if (colonies.some((c) => Math.hypot(c.x - x, c.y - y) < 34)) continue;
      add(x, y);
      if (colonies.length <= K.clumps && colonies.length < K.count) { const c = colonies.at(-1), b = rnd() * 6.28; add(x + 1.75 * c.r * Math.cos(b), y + 1.75 * c.r * Math.sin(b)); } // two that touch
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot(x - cx, y - cy), shade = 1 + 0.05 * ((x - cx) - (y - cy)) / R;
      const agar = K.agar.map((v) => v * shade + K.glow * (1 - (d / R) ** 2));
      let c = agar;
      if (d > R - 14) { // wall and rim of the dish
        const wall = mix(agar, [235, 238, 236], 0.45 + 0.25 * Math.sin(d * 0.9));
        c = mix(agar, wall, soft((d - R + 14) / 4));
        c = mix(c, K.table.map((v) => v * (1 - 0.35 * soft((R + 60 - d) / 70))), soft((d - R - 8) / 3));
      }
      const o = 4 * (y * w + x); data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
    }
    for (const c of colonies) for (let y = Math.floor(c.y - c.r - 5); y <= c.y + c.r + 5; y++) for (let x = Math.floor(c.x - c.r - 5); x <= c.x + c.r + 5; x++) {
      const o = 4 * (y * w + x), d = Math.hypot(x - c.x, y - c.y), body = soft((c.r - d) / 2.4 + 0.5), dome = 1 - 0.16 * (d / c.r) ** 2;
      const glint = 0.75 * soft(1.6 - Math.hypot(x - c.x + 0.4 * c.r, y - c.y + 0.4 * c.r) / (0.17 * c.r));
      const dark = 0.13 * soft((c.r + 3 - Math.hypot(x - c.x - 2, y - c.y - 2)) / 4); // shadow
      for (let p = 0; p < 3; p++) data[o + p] = (data[o + p] * (1 - dark) * (1 - body) + K.looks[c.look].colour[p] * dome * body) * (1 - glint * body) + 255 * glint * body;
    }
    for (let i = 0; i < data.length; i++) if (i % 4 < 3) data[i] += (rnd() - 0.5) * 7;
    return { name: K.name, dilution: K.dilution, volume: K.volume, w, h, data, truth: colonies };
  }
  return { kinds: Object.keys(KINDS), plate };
})();
