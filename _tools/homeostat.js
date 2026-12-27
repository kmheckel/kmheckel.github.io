#!/usr/bin/env node
/* Reproduces the numbers in "The machine that improves without learning".
 *   node _tools/homeostat.js          (about a minute and a half, no dependencies)
 * It uses the same core as the figures: assets/homeostat/homeostat-core.js.
 */
'use strict';
const H = require('../assets/homeostat/homeostat-core.js');
const med = H.median, share = (a, f) => (100 * a.filter(f).length / a.length).toFixed(1) + '%';
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const title = s => console.log('\n== ' + s);

title('Newborn wirings: 40,000 first draws, noise 0.1 (lifetimes capped at 100,000 steps)');
const CAP = 1e5, F = 40000, life = new Int32Array(F), grow = [];
for (let m = 0; m < F; m++) { const q = new H.Machine(1e6 + m); grow.push(H.growth(q.W)); life[m] = H.lifetime(q.W, 0.1, 9e6 + m, CAP); }
const L = Array.from(life);
console.log('stable (growth rate below 0):', share(grow, g => g < 0));
console.log('median lifetime', med(L), '| outlive 1,000 steps:', share(L, v => v > 1000), '| outlive 10,000:', share(L, v => v > 1e4), '| outlive 100,000:', share(L, v => v > CAP));
const st = L.filter((v, i) => grow[i] < 0), un = L.filter((v, i) => grow[i] >= 0);
console.log('stable wirings: median', med(st), '| unstable wirings: median', med(un), 'mean', mean(un).toFixed(0), 'outlive 1,000:', share(un, v => v > 1000));

title('Crisis rate against age: simulated, and predicted from newborn lifetimes alone');
const M = 1000, T = 1e5, lo = [1, 32, 100, 317, 1000, 3163, 10000, 31623, 100001];
function population(blame, noise) {
  const c = new Float64Array(8);
  for (let m = 0; m < M; m++) {
    const q = new H.Machine(2e6 + m); let t = 0;
    while (t < T) { t += q.coast(T - t, noise); if (q.bad) { let b = 0; while (t >= lo[b + 1]) b++; c[b]++; q.rewire(q.bad, blame); } }
  }
  return c.map((v, b) => 1000 * v / M / (lo[b + 1] - lo[b]));
}
// Renewal equation: u(t) = f(t) + sum_k f(k) u(t - k), where f is the lifetime distribution of a fresh wiring.
const f = new Float64Array(T + 1); L.forEach(v => { if (v <= T) f[v] += 1 / F; });
const ks = [], fs = []; for (let k = 1; k <= T; k++) if (f[k]) { ks.push(k); fs.push(f[k]); }
const u = new Float64Array(T + 1), pred = new Float64Array(8);
for (let t = 1, b = 0; t <= T; t++) {
  let s = f[t]; for (let i = 0; i < ks.length && ks[i] < t; i++) s += fs[i] * u[t - ks[i]];
  u[t] = s; while (t >= lo[b + 1]) b++; pred[b] += 1000 * s / (lo[b + 1] - lo[b]);
}
const rows = { everyone: population('all', 0.1), 'predicted (renewal)': pred, 'unit in pain': population('pain', 0.1), 'everyone, noise 0.2': population('all', 0.2) };
console.log('steps'.padEnd(22), lo.slice(0, 8).map((a, i) => (a + '-' + (lo[i + 1] - 1)).padStart(13)).join(''));
for (const k in rows) console.log(k.padEnd(22), Array.from(rows[k]).map(v => v.toFixed(3).padStart(13)).join(''));

title('Quality of a wiring just drawn, by the age of the machine that draws it (1,000 machines)');
for (const blame of ['all', 'pain']) {
  const bins = [[], [], [], []]; let id = 0;
  for (let m = 0; m < M; m++) {
    const q = new H.Machine(3e6 + m); let t = 0;
    while (t < 30000) { t += q.coast(30000 - t, 0.1); if (q.bad) { q.rewire(q.bad, blame); const b = Math.max(0, Math.min(3, Math.floor(Math.log10(t)) - 1)); if (bins[b].length < 6000) bins[b].push([H.lifetime(q.W, 0.1, 5e6 + id++, 3000), H.growth(q.W)]); } }
  }
  bins.forEach((b, i) => console.log(blame.padEnd(5), ['10-99', '100-999', '1,000-9,999', '10,000-30,000'][i].padEnd(14), 'n', String(b.length).padEnd(5), 'median lifetime', String(med(b.map(v => v[0]))).padEnd(4), 'stable', share(b, v => v[1] < 0)));
}

title('Interventions on 2,000 machines, blame everyone, noise 0.1 before the change');
for (const age of [0, 10000]) {
  const r = { 'left alone': [], 'noise doubled': [], 'unit 1 reversed': [], 'unit 1 reversed except its own feedback': [] }, g = [], gr = [];
  for (let m = 0; m < 2000; m++) {
    const q = new H.Machine(4e6 + m); let t = 0;
    while (t < age) { t += q.coast(age - t, 0.1); if (q.bad) q.rewire(q.bad, 'all'); }
    g.push(H.growth(q.W));
    r['left alone'].push(H.lifetime(q.W, 0.1, m + 1, 10000)); r['noise doubled'].push(H.lifetime(q.W, 0.2, m + 1, 10000));
    q.reverse(0); gr.push(H.growth(q.W)); r['unit 1 reversed'].push(H.lifetime(q.W, 0.1, m + 1, 10000));
    q.W[0] *= -1; r['unit 1 reversed except its own feedback'].push(H.lifetime(q.W, 0.1, m + 1, 10000));
  }
  console.log('age', age, '| wirings stable', share(g, v => v < 0), '| stable after reversal', share(gr, v => v < 0));
  for (const k in r) console.log('   ' + k.padEnd(42), 'median steps to next crisis', String(med(r[k])).padStart(6), '| outlive 1,000:', share(r[k], v => v > 1000));
}
let n = 0, still = 0;
for (let m = 0; n < 5000; m++) { const q = new H.Machine(6e6 + m); if (H.growth(q.W) < 0) { q.reverse(n++ % 4); if (H.growth(q.W) <= 0) still++; } }
console.log('of', n, 'stable wirings, still stable after one unit is reversed:', still);

title('Share of random wirings that are stable, by number of units');
{
  const g = new H.Rng(12);
  for (const [size, draws] of [[2, 100000], [4, 100000], [8, 300000]]) {
    const W = new Float64Array(size * size); let ok = 0;
    for (let d = 0; d < draws; d++) {
      let trace = 0; for (let i = 0; i < W.length; i++) W[i] = 2 * g.uniform() - 1;
      for (let i = 0; i < size; i++) trace += W[i * size + i];
      if (trace < 0 && H.growth(W, size) < 0) ok++; // a stable wiring always has a negative trace
    }
    console.log(size, 'units:', (100 * ok / draws).toFixed(3) + '%', 'of', draws);
  }
}

title('Two worlds taking turns: mean crises per visit, 1,000 machines, 5,000 steps a visit');
for (const rule of ['all', 'pain', 'book']) {
  const s = new Float64Array(8);
  for (let m = 0; m < 1000; m++) H.visits(rule, 7e6 + m, 8, 5000).forEach((v, i) => { s[i] += v / 1000; });
  console.log(rule.padEnd(5), Array.from(s).map(v => v.toFixed(1).padStart(6)).join(''));
}
