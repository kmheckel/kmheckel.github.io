#!/usr/bin/env node
/* Reproduces every number in the "universe that ends at tick 32" post.
 *   node _tools/tick-32.js          (a few seconds)
 * The figures use assets/tick-32/tick-32-core.js, which computes tick t by
 * doubling. This script checks that against a plain cell-by-cell simulator and
 * against Gaussian elimination over GF(2), written separately below.
 */
'use strict';
const T = require('../assets/tick-32/tick-32-core.js');
const pop = T.population;
let failures = 0;
function check(name, got, want) {
  const ok = want === undefined || JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log((want === undefined ? '      ' : ok ? 'ok    ' : 'FAIL  ') + name + ': ' + JSON.stringify(got) + (ok ? '' : '  expected ' + JSON.stringify(want)));
}

// ---- 1. an independent simulator: count live neighbours, take the parity
function slow(g, N, self) {
  const h = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let c = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      if (!a && !b && !self) continue;
      c += g[((y + a + N) % N) * N + (x + b + N) % N];
    }
    h[y * N + x] = c % 2;
  }
  return h;
}
function run(g, N, self, t) { for (let i = 0; i < t; i++) g = slow(g, N, self); return g; }

console.log('\nJumping agrees with simulating');
for (const N of [32, 47, 59, 64, 65]) for (const self of [false, true]) {
  const g = T.noise(N, 5);
  check(`side ${N}, ${self ? 9 : 8} cells, 301 ticks`, T.same(run(g, N, self, 301), T.jump(g, N, self, 301)), true);
}

console.log('\nThe lead figure');
const face = T.place(T.FACE, 64), hiss = T.noise(64, 1);
check('face, live cells at tick 0, 15, 16, 31, 32', [0, 15, 16, 31, 32].map(t => pop(run(face, 64, false, t))));
check('hiss (seed 1), live cells at tick 0, 31, 32', [0, 31, 32].map(t => pop(run(hiss, 64, false, t))));
check('hiss at tick 31, counting itself', pop(run(hiss, 64, true, 31)));
for (const N of [32, 64, 128]) {
  const f = T.place(T.FACE, N);
  check(`side ${N}: dead at N/2, alive one tick before`, [pop(run(f, N, false, N / 2)), pop(run(f, N, false, N / 2 - 1)) > 0], [0, true]);
  check(`side ${N}: counting itself, back at N/2`, T.same(run(f, N, true, N / 2), f), true);
}
let least = 1e9, dead = 0;
for (let k = 1; k <= 200; k++) {
  const g = T.jump(T.noise(64, k), 64, false, 31), p = pop(g);
  if (p && !pop(T.apply(g, 64, false, 1))) dead++;
  least = Math.min(least, p);
}
check('200 seeds of hiss: dead at exactly tick 32', dead, 200);
check('200 seeds of hiss: fewest live cells at tick 31', least);
const f65 = T.place(T.FACE, 65);
check('side 65: face back every 63 ticks from tick 1', T.same(run(f65, 65, false, 1), run(f65, 65, false, 64)), true);
check('side 65: face, live cells at tick 32, 33', [32, 33].map(t => pop(run(f65, 65, false, t))));
const f59 = T.place(T.FACE, 59), P = 536870911;
check('side 59, 9 cells: applications needed for the long jump', (T.jump(f59, 59, true, P), T.jump.applications), 29);
check('side 59, 9 cells: same as tick 0?', T.same(T.jump(f59, 59, true, P), f59), true);
check('side 59, 9 cells: live cells at start, one tick early', [pop(f59), pop(T.jump(f59, 59, true, P - 1))]);
check('days for that many ticks at 60 a second', +(P / 60 / 86400).toFixed(1));

console.log('\nOne changed cell');
const scar = face.slice(); scar[32 * 64 + 32] ^= 1;
check('cells that differ at tick 1, 15, 16', [1, 15, 16].map(t => {
  const a = run(face, 64, false, t), b = run(scar, 64, false, t);
  return a.reduce((s, v, i) => s + (v ^ b[i]), 0);
}), [8, 416, 8]);

// ---- 2. how many bits of the first frame survive: rank of the t-tick map
function rank(N, self, t) {
  const words = Math.ceil(N * N / 32), pivots = new Map();
  let r = 0;
  for (let i = 0; i < N * N; i++) {
    const e = new Uint8Array(N * N); e[i] = 1;
    const g = T.jump(e, N, self, t), v = new Uint32Array(words);
    for (let j = 0; j < N * N; j++) if (g[j]) v[j >> 5] |= 1 << (j & 31);
    for (let w = words - 1; w >= 0; w--) {
      while (v[w]) {
        const key = w * 32 + 31 - Math.clz32(v[w]), p = pivots.get(key);
        if (!p) { pivots.set(key, v.slice()); r++; w = -1; break; }
        for (let k = 0; k <= w; k++) v[k] ^= p[k];
      }
      if (w < 0) break;
    }
  }
  return r;
}
console.log('\nBits of the first frame still recoverable (rank over GF(2))');
for (let t = 0; t <= 8; t++) check(`side 16, tick ${t}`, rank(16, false, t), 256 - 32 * t);
for (const t of [1, 16, 31, 32]) check(`side 64, tick ${t}`, rank(64, false, t), 4096 - 128 * t);
for (const [N, r] of [[47, 2208], [59, 3480], [65, 4096]]) check(`side ${N}, ticks 1 and 2`, [rank(N, false, 1), rank(N, false, 2)], [r, r]);
for (const N of [32, 47, 59, 64, 65]) check(`side ${N}, counting itself, tick 1`, rank(N, true, 1), N * N);

// ---- 3. cycle lengths, and brute force for every short one
console.log('\nCycle of a single live cell, by side (9 cells | 8 cells)');
let brute = 0;
for (let N = 3; N <= 100; N++) {
  const row = [true, false].map(self => {
    const f = T.fate(N, self);
    if (f.period <= 4200 && N <= 66) {     // watch it happen, tick by tick
      let g = new Uint8Array(N * N); g[(N >> 1) * N + (N >> 1)] = 1;
      g = run(g, N, self, f.lead);
      const start = g; let n = 0;
      if (f.dies) { if (pop(g)) { failures++; console.log('FAIL', N); } }
      else {
        do { g = T.apply(g, N, self, 1); n++; } while (!T.same(g, start));
        if (n !== f.period) { failures++; console.log('FAIL', N, n, f); }
      }
      brute++;
    }
    return f.dies ? `dies at ${f.dies}` : `${f.period.toLocaleString('en')}${f.lead ? ` after ${f.lead}` : ''}`;
  });
  console.log(String(N).padStart(5), row.join('  |  '));
}
check('cycles confirmed by watching every tick', brute);
check('side 59, 9 cells', T.fate(59, true).period, 2 ** 29 - 1);
check('side 47, 9 cells', T.fate(47, true).period, 2 ** 23 - 1);

// ---- 4. the selection toy
console.log('\nCompetition for 64 homes, B starts with 8, 200 runs, 200 generations, seed 2');
{ // neutral case over many seeds: the expected share of wins is exactly 1 in 8
  let w = 0; for (let k = 1; k <= 40; k++) w += T.compete(1, 200, 600, 64, 8, k).filter(l => l[600] === 1).length;
  check("s = 1, mean wins per 200 over 40 seeds, 600 generations (theory 25)", w / 40);
}
for (const s of [1, 1.05, 1.1, 1.2, 1.5]) {
  const e = T.compete(s, 200, 200, 64, 8, 2).map(l => l[l.length - 1]);
  // Kimura's diffusion estimate, for comparison
  const S = 2 * 64 * Math.log(s), u = s === 1 ? 1 / 8 : (1 - Math.exp(-S / 8)) / (1 - Math.exp(-S));
  check(`s = ${s}`, { Bwins: e.filter(x => x === 1).length, Awins: e.filter(x => x === 0).length, undecided: e.filter(x => x > 0 && x < 1).length, diffusionEstimate: Math.round(200 * u) });
}
console.log(failures ? `\n${failures} FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
