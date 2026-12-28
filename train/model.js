// node model.js <folder>    Puts final1.json and final2.json from train.py into ../model.js.
const fs = require('node:fs'), d = process.argv[2], r = (n) => fs.readFileSync(`${d}/final${n}.json`, 'utf8').trim();
fs.writeFileSync(`${__dirname}/../model.js`, `'use strict';\n// Made by train/model.js from annotated photos (CC BY 4.0, https://doi.org/10.6084/m9.figshare.22022540). Do not edit.\nglobalThis.MODEL = {\nfirst: ${r(1)},\nsecond: ${r(2)},\n};\n`);
