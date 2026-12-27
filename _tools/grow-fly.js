#!/usr/bin/env node
/* Every number in "grow-fly" that the page does not compute live. It grows brains with the same
 * code and the same table files as the figures, and compares them with the real wiring.
 *
 *   python3 _tools/grow-fly.py --flywire A --malecns B --cache DIR    (once, about 40 s)
 *   node _tools/grow-fly.js DIR              about a minute: single brains, controls, overlap
 *   node _tools/grow-fly.js DIR --curve      also the size curve and its figure data (+4 min)
 *   node _tools/grow-fly.js DIR --more       also other rankings, literal rules, both sexes (+2 min)
 */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const dir = path.join(__dirname, '..', 'assets', 'grow-fly');
const F = require(path.join(dir, 'grow-fly-core.js'));
const DATA = process.argv[2];
if (!DATA || DATA[0] === '-') { console.log('usage: node _tools/grow-fly.js CACHE_DIR [--curve] [--more]'); process.exit(1); }
const flag = x => process.argv.includes(x);

const load = p => { const b = zlib.gunzipSync(fs.readFileSync(p)); return F.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const realNet = name => {
  const rd = (e, T) => { const b = fs.readFileSync(path.join(DATA, name + '.' + e)); return new T(b.buffer, b.byteOffset, b.length / T.BYTES_PER_ELEMENT); };
  const ptr = rd('ptr', Int32Array);
  return { n: ptr.length - 1, ptr, post: rd('post', Int32Array), w: rd('w', Int16Array) };
};
const FEM = load(path.join(dir, 'female.bin')), MALE = load(path.join(dir, 'male.bin'));
const FULL = load(path.join(DATA, 'female.full.bin'));
const REAL = realNet('female');
const SUGAR = F.cells(FEM, 'sugar', 1), BITTER = F.cells(FEM, 'bitter'), MN9 = F.cells(FEM, 'mn9'), RU = F.cells(FEM, 'roundup');
const STATS = JSON.parse(fs.readFileSync(path.join(DATA, 'female.stats.json')));
const sum = a => a.reduce((x, y) => x + y, 0), mean = a => sum(a) / a.length;
const median = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const range = a => `median ${median(a)} (${Math.min(...a)} to ${Math.max(...a)})`;
const off = ids => { const a = new Uint8Array(FEM.n); ids.forEach(i => a[i] = 1); return a; };
function run(net, o = {}) {
  const c = F.sim(net, Object.assign({ stim: SUGAR, seed: 1 }, o));
  let active = 0;
  for (let i = 0; i < net.n; i++) if (c[i]) active++;
  return { mn9: sum((o.mn9 || MN9).map(i => c[i])), active };
}
// the four conditions of every robustness claim; noise seeds are never the ones the page uses
const COND = {
  'as is': s => ({ seed: 1000 + s }),
  'weight x0.95': s => ({ seed: 2000 + s, wsyn: 0.275 * 0.95 }),
  'weight x1.05': s => ({ seed: 3000 + s, wsyn: 0.275 * 1.05 }),
  'varied neurons': s => Object.assign({ seed: 4000 + s }, F.varied(FEM.n, s)),
};
const t0 = Date.now(), head = s => console.log(`\n== ${s}  [${((Date.now() - t0) / 1000).toFixed(0)} s]`);

head('the data');
console.log(STATS);
console.log('connections per 100k-rule brain and table sizes: download', (fs.statSync(path.join(dir, 'female.bin')).size / 1024).toFixed(0), 'KB female,',
  (fs.statSync(path.join(dir, 'male.bin')).size / 1024).toFixed(0), 'KB male');

head('the runs the first figure does (flies 1, 2, 3 at 100,000 and 40,000 rules)');
for (const K of [100000, 40000]) for (const s of [1, 2, 3]) {
  const g = F.grow(FEM, { rules: K, seed: s });
  const a = run(g, { seed: s });
  console.log(`${K} rules, fly ${s}: ${g.post.length} connections, ${g.rules} rules used; sugar ${a.mn9} (${a.active} fired);`,
    `+bitter ${run(g, { seed: s, stim: SUGAR.concat(BITTER) }).mn9}; Roundup off ${run(g, { seed: s, abl: off(RU) }).mn9};`,
    `scrambled ${run(F.grow(FEM, { rules: K, seed: s, scramble: true }), { seed: s }).mn9};`,
    `other sense ${[1, 2, 3, 4, 5].map(k => run(g, { seed: s, stim: F.otherSense(FEM, k, 64) }).mn9).join(' ')}`);
}
head('real female wiring');
console.log('sugar', [1, 2, 3].map(s => run(REAL, { seed: s }).mn9), '+bitter', run(REAL, { stim: SUGAR.concat(BITTER) }).mn9,
  'Roundup off', run(REAL, { abl: off(RU) }).mn9, 'other sense', [1, 2, 3, 4, 5].map(k => run(REAL, { stim: F.otherSense(FEM, k, 64) }).mn9));

head('ten new flies (seeds 101 to 110) under four conditions');
for (const [label, c] of Object.entries(COND)) {
  const real = run(REAL, c(1)).mn9, ru = run(REAL, Object.assign(c(1), { abl: off(RU) })).mn9;
  console.log(`${label}: real ${real}, Roundup off ${ru}`);
  for (const K of [40000, 100000]) {
    const A = [], B = [], C = [], S = [], O = [];
    for (let s = 101; s <= 110; s++) {
      const g = F.grow(FEM, { rules: K, seed: s }), a = run(g, c(s)).mn9;
      A.push(a);
      B.push(run(g, Object.assign(c(s), { abl: off(RU) })).mn9 / Math.max(1, a));
      C.push(run(g, Object.assign(c(s), { stim: SUGAR.concat(BITTER) })).mn9);
      S.push(run(F.grow(FEM, { rules: K, seed: s, scramble: true }), c(s)).mn9);
      O.push(run(g, Object.assign(c(s), { stim: F.otherSense(FEM, s, 64) })).mn9);
    }
    console.log(`  ${K} rules: sugar ${range(A)}; feed (half of real or more) ${A.filter(x => x >= real / 2).length}/10;` +
      ` left without Roundup ${(100 * median(B)).toFixed(0)}% (max ${(100 * Math.max(...B)).toFixed(0)}%); +bitter ${range(C)}; scrambled ${range(S)}; other sense max ${Math.max(...O)}`);
  }
}

head('the two sides of the tongue');
const LEFT = F.cells(FEM, 'sugar', 0);
{
  const out = (net, ids) => { let syn = 0, n = 0; for (const i of ids) for (let e = net.ptr[i]; e < net.ptr[i + 1]; e++) { syn += Math.abs(net.w[e]); n++; } return `${syn} synapses in ${n} connections`; };
  const g = F.grow(FEM, { rules: 100000, seed: 1 });
  console.log('outputs of the sugar neurons: real right', out(REAL, SUGAR), '| real left', out(REAL, LEFT), '| grown right', out(g, SUGAR), '| grown left', out(g, LEFT));
  console.log('right-side sugar neurons whose outputs are net inhibitory:', SUGAR.filter(i => { let t = 0; for (let e = REAL.ptr[i]; e < REAL.ptr[i + 1]; e++) t += REAL.w[e]; return t < 0; }).length, 'of', SUGAR.length);
  const few = strongest(400000).net;
  console.log('strongest 400,000 connections:', out(few, SUGAR), 'leave the right sugar neurons');
  console.log('real brain fires', run(REAL, {}).active, 'neurons on right sugar; left sugar + bitter MN9', run(REAL, { stim: LEFT.concat(BITTER) }).mn9);
  console.log('real brain, left sugar', [1, 2, 3].map(s => run(REAL, { seed: s, stim: LEFT }).mn9), 'Roundup off', run(REAL, { stim: LEFT, abl: off(RU) }).mn9);
  for (const K of [40000, 100000]) {
    const right = [], left = [], lru = [], scaled = [];
    for (let s = 101; s <= 110; s++) {
      const g = F.grow(FEM, { rules: K, seed: s }), l = run(g, { seed: 1000 + s, stim: LEFT }).mn9;
      right.push(run(g, { seed: 1000 + s }).mn9); left.push(l);
      lru.push(run(g, { seed: 1000 + s, stim: LEFT, abl: off(RU) }).mn9 / Math.max(1, l));
      // control: give the grown right-side sugar neurons only as many synapses as the real ones have
      const total = (net) => SUGAR.reduce((t, i) => { for (let e = net.ptr[i]; e < net.ptr[i + 1]; e++) t += Math.abs(net.w[e]); return t; }, 0);
      const k = total(REAL) / total(g), w = g.w.slice();
      for (const i of SUGAR) for (let e = g.ptr[i]; e < g.ptr[i + 1]; e++) w[e] = Math.round(w[e] * k);
      scaled.push(run({ n: g.n, ptr: g.ptr, post: g.post, w }, { seed: 1000 + s }).mn9);
    }
    console.log(`  ${K} rules: right ${range(right)}; left ${range(left)}, without Roundup ${(100 * median(lru)).toFixed(0)}% left;`,
      `right with real synapse total ${range(scaled)}, ${scaled.filter(x => x >= 63).length}/10 reach half`);
  }
}

head('wiring control: same grown brain, every target permuted');
for (const s of [1, 2, 3]) {
  const g = F.grow(FEM, { rules: 40000, seed: s }), r = F.mulberry(s), post = g.post.slice(), w = g.w;
  for (let i = post.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = post[i]; post[i] = post[j]; post[j] = t; }
  console.log('fly', s, run({ n: g.n, ptr: g.ptr, post, w }, { seed: s }).mn9);
}

head('how much input the motor neuron and its premotor cells keep (real = 100%)');
{
  const into = (net, ids) => { const want = new Uint8Array(net.n); ids.forEach(i => want[i] = 1); let t = 0, n = 0; for (let e = 0; e < net.post.length; e++) if (want[net.post[e]]) { t += net.w[e]; n++; } return [t, n]; };
  const exc = (net, ids) => { const want = new Uint8Array(net.n); ids.forEach(i => want[i] = 1); let t = 0; for (let e = 0; e < net.post.length; e++) if (want[net.post[e]] && net.w[e] > 0) t += net.w[e]; return t; };
  const groups = { MN9, Roundup: RU };
  const nets = [['real', REAL, 0], ['100k table', F.grow(FEM, { rules: 100000, seed: 1 }), 0]];
  for (const E of [100000, 400000, 1000000]) { const x = strongest(E); nets.push([`strongest ${E}`, x.net, x.min]); }
  for (const [name, net, min] of nets) {
    console.log(name, min ? `(fewest synapses kept: ${min})` : '', Object.entries(groups).map(([g, ids]) =>
      `${g}: ${into(net, ids)[1]} connections, excitatory synapses ${(100 * exc(net, ids) / exc(REAL, ids)).toFixed(0)}%`).join('; '));
  }
}

head('how much of a grown brain is the real one');
function shared(a, b) { // share of a's connections that are also in b
  const mark = new Int32Array(a.n).fill(-1);
  let n = 0;
  for (let i = 0; i < a.n; i++) {
    for (let e = b.ptr[i]; e < b.ptr[i + 1]; e++) mark[b.post[e]] = i;
    for (let e = a.ptr[i]; e < a.ptr[i + 1]; e++) if (mark[a.post[e]] === i) n++;
  }
  return n / a.post.length;
}
{
  for (const K of [40000, 100000]) {
    const a = F.grow(FEM, { rules: K, seed: 1 }), b = F.grow(FEM, { rules: K, seed: 2 });
    console.log(`${K} rules: grown found in real ${(100 * shared(a, REAL)).toFixed(1)}%, real found in grown ${(100 * shared(REAL, a)).toFixed(1)}%, fly 1 found in fly 2 ${(100 * shared(a, b)).toFixed(1)}%`);
  }
  // rules that can only come out one way, and the connections they make
  let lit = 0, done = 0, edges = 0;
  const T = FEM.T, one = t => FEM.cnt[2 * t] <= 1 && FEM.cnt[2 * t + 1] <= 1;
  for (const B of FEM.blocks) for (let r = 0; r < B.key.length && done < 40000; r++, done++) {
    const x = B.key[r] % 2, ab = (B.key[r] - x) / 2, a = Math.floor(ab / T), b = ab % T;
    if (!B.pc[r]) for (let q = 0; q < 2; q++) edges += FEM.cnt[2 * a + q] * FEM.cnt[2 * b + (q ^ x)];
    if (!B.pc[r] && one(a) && one(b)) lit++;
  }
  const g = F.grow(FEM, { rules: 40000, seed: 1 });
  console.log(`of 40,000 rules, ${(100 * lit / 40000).toFixed(0)}% join one cell to one cell with certainty; connections from rules with probability 1: ${(100 * edges / g.post.length).toFixed(0)}%`);
  console.log(`types with at most two cells: ${(100 * STATS.types_le2).toFixed(0)}%`);
}

// ------------------------------------------------------------------ size curve
function varint(out, x) { while (x > 127) { out.push((x % 128) | 128); x = Math.floor(x / 128); } out.push(x); }
// The same coding for both kinds of genome: sorted keys as variable-length differences, then codes.
function tableBytes(tab, K) {
  const out = [];
  for (let i = 0; i < 2 * tab.T; i++) out.push(tab.cnt[i] & 255, tab.cnt[i] >> 8);
  for (let i = 0; i < tab.T; i++) out.push(tab.sign[i] + 1);
  let done = 0;
  for (const B of tab.blocks) {
    const m = Math.min(B.key.length, K - done);
    let last = 0;
    for (let r = 0; r < m; r++) { varint(out, B.key[r] - last); last = B.key[r]; }
    for (let r = 0; r < m; r++) out.push(B.pc[r]);
    for (let r = 0; r < m; r++) out.push(B.wc[r]);
    done += m;
  }
  return zlib.gzipSync(Buffer.from(out), { level: 9 }).length;
}
// The E real connections with the most synapses (ties broken at random), and their size on disk.
function strongest(E) {
  const n = REAL.n, total = REAL.post.length, r = F.mulberry(9);
  const score = new Float64Array(total), order = new Int32Array(total);
  for (let e = 0; e < total; e++) { score[e] = Math.abs(REAL.w[e]) + r(); order[e] = e; }
  const cut = E >= total ? -1 : Float64Array.from(score).sort()[total - E - 1];
  const ptr = new Int32Array(n + 1), post = [], w = [], keys = [], codes = [];
  let last = 0;
  for (let i = 0; i < n; i++) {
    for (let e = REAL.ptr[i]; e < REAL.ptr[i + 1]; e++) if (score[e] > cut) {
      post.push(REAL.post[e]); w.push(REAL.w[e]);
      const k = i * n + REAL.post[e];
      varint(keys, k - last); last = k;
      codes.push(Math.max(0, Math.round(2 * Math.log2(Math.abs(REAL.w[e]) / 5))));
    }
    ptr[i + 1] = post.length;
  }
  const bytes = zlib.gzipSync(Buffer.concat([Buffer.from(keys), Buffer.from(codes)]), { level: 9 }).length;
  let min = Infinity; for (const x of w) min = Math.min(min, Math.abs(x));
  return { net: { n, ptr, post: Int32Array.from(post), w: Int16Array.from(w) }, bytes, edges: post.length, min };
}

if (flag('--curve')) {
  head('behaviour against size');
  const sides = { right: SUGAR, left: F.cells(FEM, 'sugar', 0) };
  const curve = { real: {}, table: [], wires: [] };
  for (const [side, stim] of Object.entries(sides)) {
    curve.real[side] = {};
    for (const [label, c] of Object.entries(COND)) curve.real[side][label] = Math.round(mean([1, 2, 3].map(s => run(REAL, Object.assign(c(s), { stim })).mn9)));
  }
  console.log('real brain (mean of 3 noise seeds):', curve.real);
  const point = (nets, extra) => {
    const p = Object.assign({ mn9: {} }, extra);
    for (const [side, stim] of Object.entries(sides)) {
      p.mn9[side] = {};
      for (const [label, c] of Object.entries(COND)) p.mn9[side][label] = [1, 2, 3, 4, 5].map(i => run(nets(i), Object.assign(c(200 + i), { stim })).mn9);
    }
    console.log(p.n, p.bytes, 'right', JSON.stringify(p.mn9.right['as is']), 'left', JSON.stringify(p.mn9.left['as is']));
    return p;
  };
  console.log('rule tables: rules, bytes, MN9');
  for (const K of [5000, 10000, 15000, 25000, 40000, 100000, STATS.rules]) {
    const tab = K > 100000 ? FULL : FEM;
    const grown = [1, 2, 3, 4, 5].map(i => F.grow(tab, { rules: K, seed: 200 + i }));
    curve.table.push(point(i => grown[i - 1], { n: K, bytes: tableBytes(tab, K) }));
  }
  console.log('strongest real connections: connections, bytes, MN9');
  for (const E of [25000, 50000, 100000, 200000, 400000, 1000000, REAL.post.length]) {
    const s = strongest(E);
    curve.wires.push(point(() => s.net, { n: s.edges, bytes: s.bytes }));
  }
  // one stored run, so that the first figure has something to show before the download
  const g = F.grow(FEM, { rules: 100000, seed: 1 });
  const rows = watched(FEM);
  const want = new Map(rows.flatMap((r, k) => [[r.i, k]])), times = rows.map(() => []), rate = new Array(200).fill(0);
  const c = F.sim(g, { stim: SUGAR, seed: 1, onSpike: (t, i) => { rate[Math.floor((t - 1) / 50)]++; const k = want.get(i); if (k !== undefined) times[k].push(Math.round(t / 10)); } });
  let active = 0;
  for (let i = 0; i < g.n; i++) if (c[i]) active++;
  curve.first = { mn9: sum(MN9.map(i => c[i])), active, edges: g.post.length, rows: rows.map(r => r.label), times, rate };
  curve.realsugar = [run(REAL, { stim: F.cells(FEM, 'sugar', 0) }).mn9, run(REAL).mn9];
  curve.realmale = run(realNet('male'), { stim: F.cells(MALE, 'sugar', 1), mn9: F.cells(MALE, 'mn9') }).mn9;
  curve.realmaleother = [1, 2, 3, 4, 5].map(k => run(realNet('male'), { stim: F.otherSense(MALE, k, 64), mn9: F.cells(MALE, 'mn9') }).mn9);
  curve.realother = [1, 2, 3, 4, 5].map(k => run(REAL, { stim: F.otherSense(FEM, k, 64) }).mn9);
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(curve));
}
function watched(fly) { // the rows of the raster in the first figure
  const rows = [];
  const add = (label, list, take) => list.slice(0, take).forEach((i, k) => rows.push({ label: label + ' ' + (k + 1), i }));
  add('sugar', F.cells(fly, 'sugar', 1), 6); add('bitter', F.cells(fly, 'bitter'), 2);
  add('CB0219', F.cells(fly, 'cb0219'), 2); add('Roundup', F.cells(fly, 'roundup'), 2); add('CB0480', F.cells(fly, 'cb0480'), 2);
  add('Rounddown', F.cells(fly, 'rounddown'), 2); add('MN9', F.cells(fly, 'mn9'), 2);
  return rows;
}

if (flag('--more')) {
  head('other ways to rank the rules (3 flies each; MN9 on sugar)');
  const T = FULL.T, all = [];
  for (const B of FULL.blocks) for (let r = 0; r < B.key.length; r++) {
    const x = B.key[r] % 2, ab = (B.key[r] - x) / 2, a = Math.floor(ab / T), b = ab % T;
    const p = Math.pow(2, -B.pc[r] / 2), w = 5 * Math.pow(2, B.wc[r] / 2);
    let pairs = 0;
    for (let q = 0; q < 2; q++) pairs += FULL.cnt[2 * a + q] * FULL.cnt[2 * b + (q ^ x)];
    all.push({ key: B.key[r], a, b, total: p * w * pairs, pc: B.pc[r], wc: B.wc[r] });
  }
  const size = t => FULL.cnt[2 * t] + FULL.cnt[2 * t + 1], into = new Float64Array(T);
  all.forEach(e => into[e.b] += e.total);
  const scores = { 'per receiving cell (used)': e => e.total / size(e.b), 'total synapses': e => e.total,
    'share of receiver\'s input': e => e.total / into[e.b], 'per sending cell': e => e.total / size(e.a),
    'per receiving cell x share': e => e.total / size(e.b) * e.total / into[e.b] };
  for (const [name, f] of Object.entries(scores)) {
    const top = all.map(e => [f(e), e]).sort((u, v) => v[0] - u[0]).slice(0, 40000).map(u => u[1]).sort((u, v) => u.key - v.key);
    const tab = Object.assign({}, FULL, { blocks: [{ key: top.map(e => e.key), pc: top.map(e => e.pc), wc: top.map(e => e.wc) }] });
    console.log(name, [1, 2, 3].map(s => run(F.grow(tab, { rules: 40000, seed: s }), { seed: s }).mn9));
  }
  head('only the rules between one-per-side types, or only the others (40,000-rule table)');
  const one = t => FEM.cnt[2 * t] <= 1 && FEM.cnt[2 * t + 1] <= 1;
  for (const [name, f] of [['both ends one cell per side', (a, b) => one(a) && one(b)], ['the rest', (a, b) => !(one(a) && one(b))]]) {
    const out = [1, 2, 3, 4, 5].map(s => { const g = F.grow(FEM, { rules: 40000, seed: s, filter: f }); return { mn9: run(g, { seed: s }).mn9, rules: g.rules }; });
    console.log(name, out[0].rules, 'rules:', out.map(o => o.mn9));
  }
  head('both sexes: whose rules x whose neurons (5 flies each)');
  const B = { female: FEM, male: MALE };
  for (const K of [40000, 100000]) for (const d of ['female', 'male']) for (const b of ['female', 'male']) {
    const stim = F.mappedCells(B[d], B[b], 'sugar', 1), mn9 = F.mappedCells(B[d], B[b], 'mn9');
    const nets = [1, 2, 3, 4, 5].map(s => F.grow(B[d], { body: B[b], rules: K, seed: s }));
    const a = nets.map((g, i) => run(g, { seed: i + 1, stim, mn9 }));
    const o = nets.map((g, i) => run(g, { seed: i + 1, mn9, stim: F.otherSense(B[b], i + 1, 64) }).mn9);
    console.log(`${K} ${d} rules, ${b} neurons: sugar`, a.map(x => x.mn9), 'fired', a.map(x => x.active), 'other sense', o);
  }
  head('twenty flies each at 100,000 rules: how many reach half the real brain');
  for (const b of ['female', 'male']) {
    const stim = F.mappedCells(FEM, B[b], 'sugar', 1), mn9 = F.mappedCells(FEM, B[b], 'mn9');
    const half = run(realNet(b), { stim: F.cells(B[b], 'sugar', 1), mn9: F.cells(B[b], 'mn9') }).mn9 / 2;
    const a = Array.from({ length: 20 }, (_, i) => run(F.grow(FEM, { body: B[b], rules: 100000, seed: i + 1 }), { seed: i + 1, stim, mn9 }).mn9);
    console.log(`female rules, ${b} neurons: ${range(a)}; ${a.filter(x => x >= half).length}/20`);
  }
  head('female rules, male neurons, four conditions (5 new flies, 100,000 rules)');
  const stim = F.mappedCells(FEM, MALE, 'sugar', 1), mn9 = F.mappedCells(FEM, MALE, 'mn9'), MR = realNet('male');
  console.log('male sugar cells', stim.length, 'female types present in the male table', MALE.map.filter(x => x >= 0).length);
  for (const [label, c] of Object.entries(COND)) {
    const cm = s => label === 'varied neurons' ? Object.assign({ seed: 4000 + s }, F.varied(MALE.n, s)) : c(s);
    const a = [301, 302, 303, 304, 305].map(s => run(F.grow(FEM, { body: MALE, rules: 100000, seed: s }), Object.assign(cm(s), { stim, mn9 })).mn9);
    console.log(label, 'real male', run(MR, Object.assign(cm(1), { stim: F.cells(MALE, 'sugar', 1), mn9 })).mn9, 'grown', a);
  }
}
head('done');
