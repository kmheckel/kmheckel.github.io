#!/usr/bin/env node
/* Reproduces every number in "The perfect image generator is a photocopier" that the
 * figures do not show live, and checks the browser code against independent routes.
 *   node _tools/photocopier.js          about a minute
 *   node _tools/photocopier.js --long   adds the training-set-size and step-count sweeps
 */
'use strict';
const C = require('../assets/photocopier/photocopier-core.js');
const { W, H, P, KNUCKLE, STEPS: T } = C, S = 40;
const pct = (a, b) => (100 * a / b).toFixed(1) + '%';
const bits = im => { let b = 0; for (let c = 0; c < W; c++) if (im[KNUCKLE * W + c] > 0) b |= 1 << c; return b; };
const runs = b => { let c = 0, p = 0; for (; b; b >>>= 1) { if (b & 1 && !p) c++; p = b & 1; } return c; };

// ---------------------------------------------------------------- sampling
function run(name, width, look, { sets = [1, 2, 3, 4, 5], n = 200, steps = T } = {}) {
  const h = {}, five = []; let copy = 0, clean = 0, newFive = 0, rowCopy = 0, legal = 0, diff = 0, all = 0;
  for (const s of sets) {
    const D = C.dataset(n, s), L = C.buffers(D), rows = D.map(bits), have = new Set(rows); let f = 0;
    for (let j = 0; j < S; j++) {
      const im = C.dream(D, j, k => k > steps - look ? C.FULL : width, { buffers: L, steps }), m = C.measure(D, im), b = bits(im);
      h[m.fingers] = (h[m.fingers] || 0) + 1; all++; copy += !m.diff; clean += m.clean; diff += m.diff;
      f += m.fingers === 5; newFive += m.fingers === 5 && m.diff > 0; rowCopy += have.has(b);
      const w = Math.min(width, W), mask = 2 ** w - 1; let ok = true;
      for (let p = 0; ok && p + w <= W; p++) ok = rows.some(r => ((r >>> p) & mask) === ((b >>> p) & mask));
      legal += ok;
    }
    five.push(f);
  }
  const fives = five.reduce((a, b) => a + b);
  console.log(`${name.padEnd(26)} copies ${pct(copy, all).padStart(6)}  five ${pct(fives, all).padStart(6)} (${pct(Math.min(...five), S)}-${pct(Math.max(...five), S)} per set)` +
    `  clean ${pct(clean, all)}  new+five ${pct(newFive, all)}  knuckle row copied ${pct(rowCopy, all)}  row locally correct ${pct(legal, all)}  mean diff ${(diff / all).toFixed(1)}  ${JSON.stringify(h)}`);
}
console.log(`\nSampling: ${S} dreams from each of 5 training sets of 200 hands`);
for (const w of [57, 29, 17, 7, 3]) run(`patch ${w}`, w, 0);
run('first 10 steps full, then 7', 7, 10);

// ------------------------------------------------------- check the denoiser
// The page uses correlations and running sums. Here: the textbook formula, squared
// distances over explicitly cut patches, in a separate implementation.
{
  const D = C.dataset(200, 1), L = C.buffers(D), x = C.noise(4); let worst = 0;
  for (const w of [3, 7, 29, 57]) for (const k of [30, 20, 8]) {
    const ab = C.alphaBar(k, T), a = Math.sqrt(ab), v = 1 - ab, r = (w - 1) / 2;
    const y = D[7].map((p, i) => a * p + Math.sqrt(v) * x[i]), fast = C.denoise(D, y, r, a, v, L);
    for (let i = 0; i < P; i += 13) {
      const e = D.map(p => { let s = 0; for (let q = 0; q < P; q++) if (Math.abs(q % W - i % W) <= r && Math.abs((q / W | 0) - (i / W | 0)) <= r) s += (y[q] - a * p[q]) ** 2; return -s / (2 * v); });
      const m = Math.max(...e); let z = 0, s = 0; e.forEach((l, n) => { const g = Math.exp(l - m); z += g; s += g * D[n][i]; });
      worst = Math.max(worst, Math.abs(s / z - fast[i]));
    }
  }
  console.log(`\nDenoiser against the textbook formula: largest difference ${worst.toExponential(1)}`);
}

// -------------------------------------------------------- the exact count
const rows = C.allRows();
console.log(`\nExact count. Real knuckle rows: ${rows.length} (${new Set(rows).size} distinct)`);
for (const w of [5, 7, 13, 15, 17, 19, 21, 23, 25]) {
  const h = C.legalRows(rows, w), t = Object.values(h).reduce((a, b) => a + b);
  console.log(`window ${String(w).padStart(2)}: ${String(t).padStart(5)} locally correct rows, ${pct(h[5], t)} five-fingered  ${JSON.stringify(h)}`);
}
// Second route: test all 2^28 rows one by one.
for (const w of [7, 23]) {
  const m = 2 ** w - 1, ok = [], h = {};
  for (let p = 0; p + w <= W; p++) { ok[p] = new Uint8Array(2 ** w); for (const r of rows) ok[p][(r >>> p) & m] = 1; }
  for (let b = 0; b < 2 ** W; b++) { let p = 0; while (p < ok.length && ok[p][(b >>> p) & m]) p++; if (p === ok.length) { const f = runs(b); h[f] = (h[f] || 0) + 1; } }
  console.log(`  all 2^28 rows, window ${w}: ${JSON.stringify(h) === JSON.stringify(C.legalRows(rows, w)) ? 'same counts' : 'MISMATCH ' + JSON.stringify(h)}`);
}
// The seam example in the text.
{
  const read = s => [...s].reduce((b, c, i) => b | (c === '#') << i, 0);
  const A = read('##...##...##...##...##......'), B = read('.....##...##...##...##...##.'), F = read('##...##...##...##...##...##.');
  const passes = w => { for (let p = 0; p + w <= W; p++) { const m = 2 ** w - 1; if (![A, B].some(r => ((r >>> p) & m) === ((F >>> p) & m))) return false; } return true; };
  let w = 1; while (passes(w + 1)) w++;
  console.log(`Seam example: A and B are real ${rows.includes(A) && rows.includes(B)}; fingers ${runs(A)}, ${runs(B)}, fake ${runs(F)}; the fake passes every window up to ${w} pixels`);
}

if (process.argv.includes('--long')) {
  console.log('\nTraining-set size, patch 7'); for (const n of [50, 200, 800]) run(`${n} hands`, 7, 0, { n, sets: [1, 2, 3] });
  console.log('Number of steps, patch 7'); for (const steps of [30, 100]) run(`${steps} steps`, 7, 0, { steps, sets: [1, 2] });
  console.log('How long to look first, then patch 7'); for (const l of [0, 3, 5, 7, 10, 12, 15, 20]) run(`first ${l} steps full`, 7, l, { sets: [1, 2, 3] });
}
