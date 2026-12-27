#!/usr/bin/env node
/* Every number in "fly-interp" that the page does not compute live. It runs the same
 * engine as the figures, on the same shipped files.
 *
 *   node _tools/fly-interp.js             about a minute
 *   node _tools/fly-interp.js --search    also re-run the 20 circuit searches (+1 min)
 *   node _tools/fly-interp.js --screen    also silence every pool neuron alone (+10 min)
 *   node _tools/fly-interp.js --brian2    spike-for-spike check against Brian2 (needs pip install brian2)
 *   node _tools/fly-interp.js --other DIR no synapse floor, other sign guesses (+3 min, DIR as below)
 *   node _tools/fly-interp.js --build DIR rebuild brain.bin and sub.json from the four
 *        fafb_*.csv.gz files of https://zenodo.org/records/23427197 (CC BY 4.0), about 10 minutes
 */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), readline = require('readline');
const dir = path.join(__dirname, '..', 'assets', 'fly-interp');
const F = require(path.join(dir, 'fly-interp.js'));
const flag = x => process.argv.includes(x);
const WEIGHTS = [0.85, 0.9, 0.95, 0.975, 1, 1.05, 1.1];
const sum = a => a.reduce((x, y) => x + y, 0), mean = a => sum(a) / a.length;
const median = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const t0 = Date.now(), say = (...x) => console.log(...x, `  [${((Date.now() - t0) / 1000).toFixed(0)} s]`);

async function rows(file, f) {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  let head = true;
  for await (const line of rl) { if (head) { head = false; continue; } f(line.split(',')); }
}

async function connectome(raw, variants = [{}]) {
  const info = new Map();
  await rows(path.join(raw, 'fafb_classification.csv.gz'), c => info.set(c[0], { sup: c[2], sub: c[4], side: c[6], type: '', nt: '' }));
  await rows(path.join(raw, 'fafb_cell_types.csv.gz'), c => { const x = info.get(c[0]); if (x) x.type = c[1]; });
  await rows(path.join(raw, 'fafb_neurotransmitter_types.csv.gz'), c => { const x = info.get(c[0]); if (x) x.nt = c[2]; });
  const ids = [...info.keys()].sort(), n = ids.length, idx = new Map(ids.map((r, i) => [r, i]));
  const meta = ids.map(r => info.get(r));
  let keys = new Float64Array(1 << 22), m = 0;
  await rows(path.join(raw, 'fafb_connections.csv.gz'), c => {
    if (m === keys.length) { const k = new Float64Array(m * 2); k.set(keys); keys = k; }
    keys[m++] = (idx.get(c[0]) * n + idx.get(c[1])) * 16384 + +c[3];
  });
  keys = keys.subarray(0, m).sort();
  return variants.map(({ floor = 5, unknownSensory = 1, unknownOther = 0 }) => {
    // GABA and glutamate inhibit, other known transmitters excite. Unknown: excitatory for
    // sensory neurons, otherwise 0 (the neuron sends nothing).
    const sign = meta.map(x => x.nt === 'GABA' || x.nt === 'GLUT' ? -1 : x.nt ? 1 : x.sup === 'sensory' ? unknownSensory : unknownOther);
    const ptr = new Int32Array(n + 1), post = [], w = [];
    let pairs = 0;
    for (let a = 0; a < m;) {
      const key = Math.floor(keys[a] / 16384); let syn = 0;
      while (a < m && Math.floor(keys[a] / 16384) === key) syn += keys[a++] % 16384;
      pairs++;
      const i = Math.floor(key / n);
      if (syn >= floor && sign[i]) { post.push(key % n); w.push(sign[i] * syn); ptr[i + 1]++; }
    }
    for (let i = 0; i < n; i++) ptr[i + 1] += ptr[i];
    console.log(`${n} neurons, ${pairs} connected pairs, ${post.length} kept (>= ${floor} synapses, sign not 0)`);
    return { net: { n, ptr, post: Int32Array.from(post), w: Int16Array.from(w) }, ids, meta, sign };
  });
}

// Does anything hinge on the 5-synapse floor or on the guessed signs? Same twenty circuits.
async function other(raw) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, 'sub.json')));
  const G = l => l.map(i => d.glob[i]), sugar = G(d.sugar), B = sugar.concat(G(d.bitter)), mn9 = G(d.mn9);
  const names = ['no synapse floor', 'unknown sensory 0', 'unknown all excitatory', 'unknown non-sensory inhibitory'];
  const nets = await connectome(raw, [{ floor: 1 }, { unknownSensory: 0 }, { unknownOther: 1 }, { unknownOther: -1 }]);
  nets.forEach(({ net }, k) => {
    const m = (stim, o) => mean([4, 5, 6].map(seed => full(net, stim, mn9, Object.assign({ seed }, o))));
    const b = m(sugar), fr = d.circuits.map(c => m(sugar, { abl: only(net.n, [...G(c), ...sugar, ...mn9]) }) / b);
    say(`${names[k]}: sugar ${b.toFixed(0)}, sugar+bitter ${m(B).toFixed(0)}, with CB0219 off ${m(B, { abl: off(net.n, d.groups.cb0219.ids) }).toFixed(0)}, median circuit share ${median(fr).toFixed(2)}`);
  });
}

function encode(net) {
  const streams = [[], [], []];
  const put = (s, x) => { while (x >= 128) { s.push((x & 127) | 128); x >>>= 7; } s.push(x); };
  for (let i = 0; i < net.n; i++) {
    put(streams[0], net.ptr[i + 1] - net.ptr[i]);
    let last = 0;
    for (let e = net.ptr[i]; e < net.ptr[i + 1]; e++) { put(streams[1], net.post[e] - last); last = net.post[e]; }
  }
  for (const x of net.w) put(streams[2], x >= 0 ? 2 * x : -2 * x - 1);
  const head = Buffer.from(Uint32Array.from([net.n, net.post.length, ...streams.map(s => s.length)]).buffer);
  return zlib.gzipSync(Buffer.concat([head, ...streams.map(s => Buffer.from(s))]), { level: 9 });
}

const full = (net, stim, mn9, opt = {}) => {
  const c = F.sim(net, Object.assign({ stim }, opt));
  return c[mn9[0]] + c[mn9[1]];
};
const off = (n, list) => { const a = new Uint8Array(n); list.forEach(i => { a[i] = 1; }); return a; };
const only = (n, list) => { const a = new Uint8Array(n).fill(1); list.forEach(i => { a[i] = 0; }); return a; };

async function build(raw) {
  const [{ net, ids, meta, sign }] = await connectome(raw);
  const where = f => ids.map((_, i) => i).filter(f);
  const sugar = where(i => meta[i].sub === 'sugar/water' && meta[i].side === 'right');
  const bitter = where(i => meta[i].sub === 'bitter');
  const mn9 = ['720575940660219265', '720575940618238523'].map(r => ids.indexOf(r));
  const groups = {
    cb0219: { short: 'CB0219', type: 'CB0219' }, roundup: { short: 'Roundup', type: 'CB0553' },
    cb0480: { short: 'CB0480', type: 'CB0480' }, rounddown: { short: 'Rounddown', type: 'DNge080' }
  };
  for (const g of Object.values(groups)) { g.ids = where(i => meta[i].type === g.type); delete g.type; }
  const counts = F.sim(net, { stim: sugar, seed: 1 });
  const skip = new Set([...sugar, ...mn9]);
  const poolG = where(i => counts[i] > 0 && !skip.has(i));
  const glob = [...new Set([...poolG, ...sugar, ...bitter, ...mn9])].sort((a, b) => a - b);
  const keep = new Uint8Array(net.n); glob.forEach(i => { keep[i] = 1; });
  const small = F.induce(net, keep), L = i => small.map[i];
  const d = {
    n: glob.length, glob, ptr: [...small.ptr], post: [...small.post], w: [...small.w],
    sign: glob.map(i => sign[i]), type: glob.map(i => meta[i].type), side: glob.map(i => meta[i].side),
    alias: { CB0553: 'Roundup', DNge080: 'Rounddown', CB0701: 'MN9' },
    pool: [...poolG].sort((a, b) => counts[b] - counts[a] || a - b).map(L),
    sugar: sugar.map(L), bitter: bitter.map(L), mn9: mn9.map(L),
    roundup: groups.roundup.ids.map(L), groups,
    base: mean([1, 2, 3].map(seed => full(net, sugar, mn9, { seed }))), weights: WEIGHTS
  };
  const S = new F.Sub(d);
  d.circuits = [];
  for (let k = 1; k <= 20; k++) { d.circuits.push(S.search(k).keep.sort((a, b) => a - b)); say('circuit', k, d.circuits[k - 1].length); }
  const union = [...new Set([].concat(...d.circuits))];
  d.curves = {
    full: WEIGHTS.map(f => Math.round(mean([4, 5, 6].map(seed => full(net, sugar, mn9, { seed, wsyn: 0.275 * f }))))),
    union: WEIGHTS.map(f => Math.round(S.score(union, { seeds: [4, 5, 6], wsyn: 0.275 * f })))
  };
  const S_B = sugar.concat(bitter), one = (stim, o) => full(net, stim, mn9, Object.assign({ seed: 1 }, o));
  d.table = [
    ['sugar · seed 1', one(sugar)],
    ['sugar + bitter · seed 1', one(S_B)],
    ['sugar + bitter · CB0219 off · seed 1', one(S_B, { abl: off(net.n, groups.cb0219.ids) })],
    ['sugar · Roundup off · seed 1', one(sugar, { abl: off(net.n, groups.roundup.ids) })]
  ];
  fs.writeFileSync(path.join(dir, 'sub.json'), JSON.stringify(d));
  fs.writeFileSync(path.join(dir, 'brain.bin'), encode(net));
  say('wrote sub.json and brain.bin');
}

function check() {
  const d = JSON.parse(fs.readFileSync(path.join(dir, 'sub.json')));
  const gz = fs.readFileSync(path.join(dir, 'brain.bin')), buf = zlib.gunzipSync(gz);
  const net = F.decode(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const S = new F.Sub(d), G = l => l.map(i => d.glob[i]);
  const sugar = G(d.sugar), bitter = G(d.bitter), mn9 = G(d.mn9), pool = G(d.pool), B = sugar.concat(bitter);
  const C = d.circuits.map(G), n = net.n;
  const m = (stim, opt = {}, seeds = [4, 5, 6]) => mean(seeds.map(seed => full(net, stim, mn9, Object.assign({ seed }, opt))));
  say(`files: ${n} neurons, ${net.post.length} connections, brain.bin ${gz.length} bytes`);
  say(`sugar cells ${sugar.length}, bitter ${bitter.length}, pool ${pool.length} (inhibitory ${d.pool.filter(i => d.sign[i] < 0).length}, unknown ${d.pool.filter(i => !d.sign[i]).length}), sub.json edges ${d.post.length}`);
  const base = m(sugar, {}, [4, 5, 6, 7, 8, 9]);
  say(`whole brain MN9, sugar: seeds 1-3 ${d.base.toFixed(1)}, seeds 4-9 ${base.toFixed(1)}`);

  // the twenty circuits
  const freq = {}; d.circuits.forEach(c => c.forEach(i => { freq[i] = (freq[i] || 0) + 1; }));
  const J = [];
  d.circuits.forEach((a, x) => d.circuits.slice(x + 1).forEach(b => { const A = new Set(a), k = b.filter(i => A.has(i)).length; J.push(k / (a.length + b.length - k)); }));
  const sizes = d.circuits.map(c => c.length).sort((a, b) => a - b);
  say(`circuits: distinct ${new Set(d.circuits.map(String)).size}, sizes ${sizes[0]}-${sizes[19]} (median ${median(sizes)}), median Jaccard ${median(J).toFixed(2)}, union ${Object.keys(freq).length}, in all 20: ${Object.keys(freq).filter(i => freq[i] === 20).map(i => d.type[i] + ' ' + d.side[i])}`);
  const members = [].concat(...d.circuits);
  say(`memberships ${members.length}: excitatory ${members.filter(i => d.sign[i] > 0).length}, inhibitory ${members.filter(i => d.sign[i] < 0).length}`);
  [[1, 2, 3], [4, 5, 6]].forEach(s => console.log(`  circuits 1-3, seeds ${s}: ${d.circuits.slice(0, 3).map(c => S.score(c, { seeds: s }).toFixed(0))}`));
  const held = d.circuits.map(c => S.score(c, { seeds: [4, 5, 6, 7, 8, 9] }) / base);
  say(`alone, fresh seeds 4-9, share of whole brain: median ${median(held).toFixed(2)}, ${Math.min(...held).toFixed(2)}-${Math.max(...held).toFixed(2)}`);
  const exact = mean([4, 5, 6].map(seed => full(net, sugar, mn9, { seed, abl: only(n, [...C[0], ...sugar, ...mn9]) })));
  say(`second route, circuit 1 alone: in the whole brain ${exact}, in the small network ${S.score(d.circuits[0], { seeds: [4, 5, 6] })}`);

  // controls
  const b3 = m(sugar);
  const del = C.map(c => m(sugar, { abl: off(n, c) }, [4]) / b3);
  say(`delete one circuit, keep the rest of the brain: median ${median(del).toFixed(2)}, max ${Math.max(...del).toFixed(2)}`);
  const rnd = F.mulberry(7), draw = (from, k) => { const p = [...from], o = []; for (let i = 0; i < k; i++) o.push(p.splice(rnd() % p.length, 1)[0]); return o; };
  const union = Object.keys(freq).map(Number);
  say(`delete 14 random pool neurons: median ${median(Array.from({ length: 10 }, () => m(sugar, { abl: off(n, draw(pool, 14)) }, [4]) / b3)).toFixed(2)}`);
  say(`delete 14 random neurons of the union: median ${median(Array.from({ length: 10 }, () => m(sugar, { abl: off(n, draw(G(union), 14)) }, [4]) / b3)).toFixed(2)}`);
  const R = G(d.roundup);
  say(`delete Roundup pair: ${(m(sugar, { abl: off(n, R) }) / b3).toFixed(2)}; each alone ${R.map(i => (m(sugar, { abl: off(n, [i]) }) / b3).toFixed(2))}`);
  say(`delete circuit but keep Roundup: median ${median(C.map(c => m(sugar, { abl: off(n, c.filter(i => !R.includes(i))) }, [4]) / b3)).toFixed(2)}`);
  const rand = Array.from({ length: 100 }, () => S.score(draw(d.pool, 14), { seeds: [4] }));
  say(`100 random sets of 14, alone: ${rand.filter(x => x > 0).length} give any MN9 spike`);
  const c1 = F.sim(net, { stim: sugar, seed: 1 });
  say(`14 busiest pool neurons alone: ${S.score([...d.pool].sort((a, b) => c1[d.glob[b]] - c1[d.glob[a]]).slice(0, 14))}`);
  say(`union of 20 alone (${union.length}): ${S.score(union, { seeds: [4, 5, 6] }).toFixed(0)}`);

  // synaptic weight
  console.log('weight   whole  union  circuits(median)  circuit1');
  for (const f of WEIGHTS) {
    const o = { wsyn: 0.275 * f, seeds: [4, 5, 6] }, all = d.circuits.map(c => S.score(c, o)), i = WEIGHTS.indexOf(f);
    console.log(` x${f}\t${d.curves.full[i]}\t${d.curves.union[i]}\t${median(all).toFixed(0)}\t\t${all[0].toFixed(0)}`);
  }
  say('');
  // other settings: whole brain, and the median circuit as a share of it
  const nrm = F.mulberry(11), gauss = () => Math.sqrt(-2 * Math.log((nrm() + 1) / 4294967297)) * Math.cos(2 * Math.PI * nrm() / 4294967296);
  const variants = [['dt 0.05 ms', { dt: 0.05 }], ['dt 0.2 ms', { dt: 0.2 }]];
  for (let k = 1; k <= 3; k++) variants.push([`varied cells #${k}`, {
    thr: Float32Array.from({ length: n }, () => 7 * Math.exp(0.1 * gauss())),
    tau: Float32Array.from({ length: n }, () => 20 * Math.exp(0.2 * gauss()))
  }]);
  for (const [name, o] of variants) {
    const b = m(sugar, o, [4]);
    const fr = C.map(c => {
      const keep = new Uint8Array(n); [...c, ...sugar, ...mn9].forEach(i => { keep[i] = 1; });
      const s = F.induce(net, keep), k = Object.assign({ seed: 4 }, o);
      if (o.thr) { k.thr = s.nodes.map(i => o.thr[i]); k.tau = s.nodes.map(i => o.tau[i]); }
      return full(s, sugar.map(i => s.map[i]), mn9.map(i => s.map[i]), k) / b;
    });
    say(`${name}: whole brain ${b}, median circuit share ${median(fr).toFixed(2)} (${Math.min(...fr).toFixed(2)}-${Math.max(...fr).toFixed(2)})`);
  }

  // bitter
  const g = d.groups, sb = m(B);
  say(`sugar ${b3.toFixed(0)}, sugar+bitter ${sb.toFixed(1)}`);
  for (const [k, v] of Object.entries(g)) say(`  ${v.short} off: sugar ${m(sugar, { abl: off(n, v.ids) }).toFixed(0)}, sugar+bitter ${m(B, { abl: off(n, v.ids) }).toFixed(0)}`);
  say(`  CB0219 one at a time, sugar+bitter: ${g.cb0219.ids.map(i => m(B, { abl: off(n, [i]) }).toFixed(0))}`);
  const cs = F.sim(net, { stim: sugar, seed: 4 }), cb = F.sim(net, { stim: B, seed: 4 });
  say(`  CB0219 spikes: sugar ${g.cb0219.ids.map(i => cs[i])}, sugar+bitter ${g.cb0219.ids.map(i => cb[i])}`);
  const into = (from, to) => { let t = 0; for (const i of from) for (let e = net.ptr[i]; e < net.ptr[i + 1]; e++) if (to.includes(net.post[e])) t += Math.abs(net.w[e]); return t; };
  say(`  synapses (>=5 per pair): bitter cells -> CB0219 ${into(bitter, g.cb0219.ids)}; CB0219 -> Roundup ${into(g.cb0219.ids, R)}, -> Rounddown ${into(g.cb0219.ids, g.rounddown.ids)}`);
  for (const f of [0.95, 1.05]) say(`  weight x${f}: sugar+bitter ${m(B, { wsyn: 0.275 * f })}, with CB0219 off ${m(B, { wsyn: 0.275 * f, abl: off(n, g.cb0219.ids) }).toFixed(0)}`);

  const sh = [1, 2, 3].map(k => full(F.shuffled(net, k), sugar, mn9, { seed: 1 }));
  say(`shuffled wiring, three shuffles, MN9: ${sh}`);

  if (flag('--search')) {
    const same = d.circuits.filter((c, k) => String(S.search(k + 1).keep.sort((a, b) => a - b)) === String(c)).length;
    say(`re-ran the searches: ${same}/20 identical to sub.json`);
  }
  if (flag('--screen')) {
    const r = pool.map((i, k) => [m(sugar, { abl: off(n, [i]) }) / b3, d.type[d.pool[k]], d.side[d.pool[k]]]).sort((a, b) => a[0] - b[0]);
    say(`single silencing: ${r.filter(x => x[0] <= 0.8).length} of ${pool.length} take MN9 to <= 80%:`, r.slice(0, 4).map(x => `${x[1]} ${x[2]} ${x[0].toFixed(2)}`).join(', '));
  }
  if (flag('--brian2')) brian2(net, sugar, B, mn9);
}

// The same model written in Brian2, driven by the same input kicks, compared spike by spike.
function brian2(net, sugar, B, mn9) {
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'fi-'));
  const save = (name, a) => fs.writeFileSync(path.join(tmp, name), Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  save('ptr', net.ptr); save('post', net.post); save('w', net.w);
  fs.writeFileSync(path.join(tmp, 'check.py'), `
import numpy as np
from brian2 import *
prefs.codegen.target='cython'; defaultclock.dt=0.1*ms
ptr=np.fromfile('ptr',np.int32); post=np.fromfile('post',np.int32); w=np.fromfile('w',np.int16); n=len(ptr)-1
for name in ('sugar','bitter'):
    stim=np.fromfile(name+'.stim',np.int32); kick=np.fromfile(name+'.in',np.int32).reshape(-1,2)
    mine=set(map(tuple,np.fromfile(name+'.out',np.int32).reshape(-1,2).tolist()))
    G=NeuronGroup(n,'''dv/dt=(g-v)/(20*ms):volt (unless refractory)
    dg/dt=-g/(5*ms):volt (unless refractory)
    rfc:second''',threshold='v>7*mV',reset='v=0*mV;g=0*mV',refractory='rfc',method='linear')
    G.rfc=2.2*ms; G.rfc[stim]=0*ms
    pos=np.full(n,-1); pos[stim]=np.arange(len(stim))
    In=SpikeGeneratorGroup(len(stim),pos[kick[:,1]],kick[:,0]*0.1*ms)
    K=Synapses(In,G,on_pre='v+=68.75*mV'); K.connect(i=np.arange(len(stim)),j=stim)
    S=Synapses(G,G,'q:volt (constant)',on_pre='g+=q',delay=1.8*ms)
    S.connect(i=np.repeat(np.arange(n),np.diff(ptr)),j=post); S.q=w*0.275*mV
    M=SpikeMonitor(G); net=Network(G,In,K,S,M); net.run(1000.1*ms)
    theirs={x for x in zip(np.round(M.t/(0.1*ms)).astype(int).tolist(),M.i[:].tolist()) if 1<=x[0]<=10000}
    print(name,'Brian2',len(theirs),'spikes, engine',len(mine),', identical (step, neuron):',len(mine&theirs))
`);
  for (const [name, stim] of [['sugar', sugar], ['bitter', B]]) {
    const inp = [], out = [];
    F.sim(net, { stim, seed: 1, onInput: (t, i) => inp.push(t, i), onSpike: (t, i) => out.push(t, i) });
    save(name + '.stim', Int32Array.from(stim)); save(name + '.in', Int32Array.from(inp)); save(name + '.out', Int32Array.from(out));
  }
  console.log(require('child_process').execFileSync(process.env.PYTHON || 'python3', ['check.py'], { cwd: tmp }).toString());
}

(async () => {
  const k = process.argv.indexOf('--build');
  if (k > 0) await build(process.argv[k + 1]);
  check();
  const o = process.argv.indexOf('--other');
  if (o > 0) await other(process.argv[o + 1]);
})();
