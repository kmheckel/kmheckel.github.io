#!/usr/bin/env node
/* The numbers in the sections of "grow-fly" on the synapse dice and on genes, and the data of
 * that figure (assets/grow-fly/dev.json). Same grower and neuron model as the page.
 *
 *   python3 _tools/grow-fly.py ... --cache CACHE     (once; see grow-fly.py)
 *   node _tools/grow-fly-dev.js CACHE               about 6 minutes: ten flies (seeds 301-310) of each
 *                                                   genome, the no-dice sweep, overlap alone
 *   node _tools/grow-fly-dev.js CACHE --first       also the numbers for the first figure (+20 s)
 *   node _tools/grow-fly-dev.js CACHE --tuning      also seeds 101-110, where gain 1.3 was chosen (+1 min)
 *   node _tools/grow-fly-dev.js CACHE --refine      also the homeostatic tuning stage that failed (+5 min)
 * genes.bin itself comes from _tools/grow-fly-genes.py (about a quarter hour).
 */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const dir = path.join(__dirname, '..', 'assets', 'grow-fly');
const F = require(path.join(dir, 'grow-fly-core.js')), GE = require(path.join(dir, 'grow-fly-genes.js'));
const DATA = process.argv[2];
if (!DATA || DATA[0] === '-') { console.log('usage: node _tools/grow-fly-dev.js CACHE_DIR [--first] [--tuning] [--refine]'); process.exit(1); }
const flag = x => process.argv.includes(x);

const unzip = p => { const b = zlib.gunzipSync(fs.readFileSync(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const rd = (e, T) => { const b = fs.readFileSync(path.join(DATA, 'female.' + e)); return new T(b.buffer, b.byteOffset, b.length / T.BYTES_PER_ELEMENT); };
const FEM = F.decode(unzip(path.join(dir, 'female.bin'))), SWEEP = F.decode(unzip(path.join(DATA, 'female.sweep.bin')));
const GENES = GE.decode(unzip(path.join(dir, 'genes.bin')));
const REAL = { n: FEM.n, ptr: rd('ptr', Int32Array), post: rd('post', Int32Array), w: rd('w', Int16Array) };
const STATS = JSON.parse(fs.readFileSync(path.join(DATA, 'female.stats.json')));
const SR = F.cells(FEM, 'sugar', 1), SL = F.cells(FEM, 'sugar', 0), BIT = F.cells(FEM, 'bitter'), MN9 = F.cells(FEM, 'mn9'), RU = F.cells(FEM, 'roundup');
const sum = a => a.reduce((x, y) => x + y, 0);
const median = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const cv = a => { const m = sum(a) / a.length; return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / a.length) / m; };
const two = x => +x.toFixed(2);
const off = ids => { const a = new Uint8Array(FEM.n); ids.forEach(i => a[i] = 1); return a; };
const mn = (net, o) => { const c = F.sim(net, o); return sum(MN9.map(i => c[i])); };
const t0 = Date.now(), head = s => console.log(`\n== ${s}  [${((Date.now() - t0) / 1000).toFixed(0)} s]`);

function measure(net, s) {
  const base = { seed: 1000 + s }, go = o => mn(net, Object.assign({}, base, o));
  const right = go({ stim: SR });
  return {
    right, left: go({ stim: SL }),
    ru: go({ stim: SR, abl: off(RU) }) / Math.max(1, right),
    bitter: go({ stim: SR.concat(BIT) }) / Math.max(1, right),
    other: Math.max(...[1, 2, 3].map(k => go({ stim: F.otherSense(FEM, k, 64) }))),
  };
}
const real = measure(REAL, 0), half = real.right / 2;

// ten flies of one genome: everything the post's comparison table lists
function score(grow, first, robust = true) {
  const seeds = Array.from({ length: 10 }, (_, i) => first + i), rows = [], rob = [[], [], []];
  for (const s of seeds) {
    const net = grow(s);
    rows.push(measure(net, s));
    if (!robust) continue;
    rob[0].push(mn(net, { seed: 2000 + s, stim: SR, wsyn: 0.275 * 0.95 }));
    rob[1].push(mn(net, { seed: 3000 + s, stim: SR, wsyn: 0.275 * 1.05 }));
    rob[2].push(mn(net, Object.assign({ seed: 4000 + s, stim: SR }, F.varied(FEM.n, s))));
  }
  const col = k => rows.map(r => r[k]), right = col('right');
  const out = {
    right, bitter: col('bitter').map(two), other: col('other'), roundup: col('ru').map(two),
    summary: {
      right: `${median(right)} (${Math.min(...right)} to ${Math.max(...right)}), CV ${two(cv(right))}`,
      feed: right.filter(x => x >= half).length, left: median(col('left')),
      bitter: two(median(col('bitter'))), veto: col('bitter').filter(x => x <= 0.25).length,
      other: Math.max(...col('other')), roundup: two(median(col('ru'))),
    },
  };
  if (robust) out.summary.robust = rob.map(a => a.filter(x => x >= half).length);
  if (robust) out.summary.scrambled = [0, 1, 2].map(i => mn(grow(seeds[i], true), { seed: 5000 + i, stim: SR }));
  return out;
}
const table = (fly, rules, sigma) => (seed, scramble) => F.grow(fly, { rules, seed, sigma, scramble: !!scramble });
const g13 = GE.expand(GENES, { gain: 1.3 }), g10 = GE.expand(GENES, { gain: 1 });
const kb = p => fs.statSync(p).size;
const CONFIGS = [
  ['t40', 'table, 40,000 rules', 105362, table(FEM, 40000)],
  ['t100', 'table, 100,000 rules', kb(path.join(dir, 'female.bin')), table(FEM, 100000)],
  ['t180', 'table, 180,000 rules', STATS.bytes180, table(SWEEP, 180000)],
  ['n40', 'no dice, 40,000 rules', 105362, table(FEM, 40000, 0)],
  ['n100', 'no dice, 100,000 rules', kb(path.join(dir, 'female.bin')), table(FEM, 100000, 0)],
  ['g13', 'genes, gain 1.3', kb(path.join(dir, 'genes.bin')), table(g13, 100000)],
  ['g10', 'genes, gain 1.0', kb(path.join(dir, 'genes.bin')), table(g10, 100000)],
];

head('real wiring');
console.log(real);
head('ten flies of each genome (seeds 301 to 310)');
const data = { real: { right: real.right, bitter: two(real.bitter), other: real.other, roundup: two(real.ru) }, configs: [] };
for (const [id, label, bytes, grow] of CONFIGS) {
  const r = score(grow, 301);
  console.log(label, bytes, 'bytes', JSON.stringify(r.summary));
  data.configs.push({ id, label, bytes, right: r.right, bitter: r.bitter, other: r.other });
}
fs.writeFileSync(path.join(dir, 'dev.json'), JSON.stringify(data));

head('bitter left (median of ten flies, seeds 301 to 310) against the number of rules');
for (const K of [25000, 30000, 40000, 50000, 70000, 100000]) {
  const row = [];
  for (const sigma of [0, 0.4]) {
    const ratio = [], right = [];
    for (let s = 301; s <= 310; s++) {
      const net = F.grow(SWEEP, { rules: K, seed: s, sigma }), a = mn(net, { seed: 1000 + s, stim: SR });
      right.push(a); ratio.push(mn(net, { seed: 1000 + s, stim: SR.concat(BIT) }) / Math.max(1, a));
    }
    row.push(`${sigma ? 'dice' : 'no dice'}: bitter ${two(median(ratio))}, veto ${ratio.filter(x => x <= 0.25).length}/10, sugar ${median(right)}, CV ${two(cv(right))}, feed ${right.filter(x => x >= half).length}/10`);
  }
  console.log(K, row.join(' | '));
}

head('spread of synapse counts inside one rule (standard deviation of ln synapses)');
{
  const type = new Int32Array(FEM.n), side = new Uint8Array(FEM.n);
  for (let k = 0; k < 2 * FEM.T; k++) for (let i = FEM.start[k]; i < FEM.start[k + 1]; i++) { type[i] = k >> 1; side[i] = k & 1; }
  const spread = net => {
    const m = new Map();
    for (let i = 0; i < net.n; i++) for (let e = net.ptr[i]; e < net.ptr[i + 1]; e++) {
      const j = net.post[e], key = (type[i] * FEM.T + type[j]) * 2 + (side[i] ^ side[j]), x = Math.log(Math.abs(net.w[e]));
      if (!net.w[e]) continue;
      let r = m.get(key); if (!r) m.set(key, r = [0, 0, 0]);
      r[0]++; const d = x - r[1]; r[1] += d / r[0]; r[2] += d * (x - r[1]);
    }
    let ss = 0, df = 0;
    for (const [n, , s] of m.values()) if (n > 1) { ss += s; df += n - 1; }
    return two(Math.sqrt(ss / df));
  };
  console.log('real', spread(REAL), ' grown with dice (100,000 rules, fly 301)', spread(F.grow(FEM, { rules: 100000, seed: 301 })));
}

head('overlap alone, no genes');
{
  const t = GE.expand(GENES, { overlapOnly: true });
  console.log('MN9 in five flies', [301, 302, 303, 304, 305].map(s => mn(F.grow(t, { seed: s }), { seed: 1000 + s, stim: SR })));
}

if (flag('--first')) {
  head('the first figure: flies 1 to 3 on right sugar, plus bitter, Roundup silenced');
  for (const [label, fly, K, sigma] of [['genes 1.3', g13, 100000], ['genes 1.0', g10, 100000], ['no dice 40k', FEM, 40000, 0], ['no dice 100k', FEM, 100000, 0]]) {
    console.log(label, [1, 2, 3].map(s => {
      const net = F.grow(fly, { rules: K, seed: s, sigma }), go = o => mn(net, Object.assign({ seed: s, stim: SR }, o));
      return `fly ${s}: ${go({})}, +bitter ${go({ stim: SR.concat(BIT) })}, Roundup off ${go({ abl: off(RU) })}, scrambled ${mn(F.grow(fly, { rules: K, seed: s, sigma, scramble: true }), { seed: s, stim: SR })}`;
    }).join('; '));
  }
}

if (flag('--tuning')) {
  head('seeds 101 to 110, the set used to choose gain 1.3');
  for (const [label, fly] of [['genes 1.3', g13], ['genes 1.0', g10]]) console.log(label, JSON.stringify(score(table(fly, 100000), 101).summary));
  console.log('largest scrambled genes-1.3 count, ten flies:', Math.max(...Array.from({ length: 10 }, (_, i) => mn(F.grow(g13, { seed: 101 + i, scramble: true }), { seed: 5000 + i, stim: SR }))));
}

if (flag('--refine')) {
  head('homeostatic tuning: scale down excitation onto cells that fire too much under sensory noise (rate = target; seeds 101 to 110)');
  const sens = rd('sensory', Uint8Array), SENS = [];
  sens.forEach((v, i) => { if (v) SENS.push(i); });
  const refine = (net, seed, target) => {
    const w = Float32Array.from(net.w), out = { n: net.n, ptr: net.ptr, post: net.post, w };
    for (let ep = 0; ep < 6; ep++) {
      const c = F.sim(out, { stim: SENS, rate: target, ms: 200, seed: 7000 + seed * 31 + ep }), f = new Float32Array(net.n).fill(1);
      for (let i = 0; i < net.n; i++) if (!sens[i] && c[i] * 5 > target) f[i] = Math.sqrt(target / (c[i] * 5));
      for (let e = 0; e < w.length; e++) if (w[e] > 0 && f[net.post[e]] !== 1) w[e] *= f[net.post[e]];
    }
    return out;
  };
  console.log('no tuning', JSON.stringify(score(table(FEM, 100000), 101).summary));
  for (const hz of [5, 10]) console.log(`target ${hz} Hz`, JSON.stringify(score((s, scr) => refine(table(FEM, 100000)(s, scr), s, hz), 101).summary));
}
console.log(`\ndone in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
