#!/usr/bin/env node
/* Numbers for "A sleeping brain is cheap to run". Needs only node (18+) and the files in assets/sleeping-brain.
     node sleeping-brain.js            every count in the post, and the lazy-versus-dense check (about a minute)
     node sleeping-brain.js --time     JavaScript timings on this machine
     node sleeping-brain.js --dump D   write the graph as raw arrays for sleeping-brain.c (add --shuffled for random wiring,
                                       --stim sugarAll or sugarRight for another input) and the spike list of one
                                       sugar second, which sleeping-brain-brian2.py checks against Brian2
     node sleeping-brain.js --taste F  rebuild taste.bin, the small file the page runs before you load the brain
     add --file F to use another packed graph, such as the 15-million-connection one (see sleeping-brain-pack.py)

   Numbers for the Loihi 2 paragraph (needs the raw tables, see sleeping-brain-pack.py; about 2 minutes):
     python3 sleeping-brain-pack.py FOLDER all.bin --min 1
     node sleeping-brain.js --file all.bin --dump g1 [--stim sugarRight]
     node sleeping-brain.js --dump g5
     gcc -O3 -march=native -ffast-math -DREAL=float -o fly32 sleeping-brain.c -lm
     ./fly32 g5 lazy 0 0 1 10000 5 && ./fly32 g1 lazy 0 0 1 10000 5
   The post quotes each full-graph time as 20 ms (the table) times its ratio to the g5 left-side sugar time, run back to back.
   Browser timings: sleeping-brain-browser.js. The data is FlyWire (Dorkenwald et al. 2024, Schlegel et al. 2024), CC BY 4.0; sleeping-brain-pack.py says how it was packed. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), os = require('os');
const DIR = path.join(__dirname, '../assets/sleeping-brain');
const K = require(path.join(DIR, 'sleeping-brain-core.js'));
const arg = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] || true; };
const zip = zlib.gunzipSync(fs.readFileSync(arg('--file') || path.join(DIR, 'fly.bin')));
const G = K.parse(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length)), S = G.head.stim, N = G.n;
const W = {}; const wt = r => W[r] || (W[r] = K.weights(G, r));
const f0 = x => Math.round(x).toLocaleString('en-US');

function run(o) {
  const sim = new K.Sim(G, wt(o.rule || 'used'), o);
  if (o.stim) sim.setStim(S[o.stim], 150);
  if (o.bg) sim.setBackground(o.bg, o.faint);
  const steps = o.steps || 10000, t0 = performance.now(); sim.run(steps);
  const c = sim.count(); c.ms = performance.now() - t0; c.mean = c.updates / steps; c.sim = sim; return c;
}
const show = (name, c) => console.log('  ' + name.padEnd(46) + 'heard ' + f0(c.heard).padStart(7) + '  fired ' + f0(c.fired).padStart(7) +
  '  spikes ' + f0(c.spikes).padStart(9) + '  deliveries ' + f0(c.events).padStart(11) + '  awake/step ' + c.mean.toFixed(1).padStart(7) + ' (' + (100 * c.mean / N).toFixed(2) + '%)');

if (arg('--dump')) {
  const D = arg('--dump'), B = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength); fs.mkdirSync(D, { recursive: true });
  fs.writeFileSync(D + '/ptr.i32', B(G.ptr)); fs.writeFileSync(D + '/post.i32', B(arg('--shuffled') ? K.shuffled(G.post, 1) : G.post));
  fs.writeFileSync(D + '/w.i16', B(wt('used'))); fs.writeFileSync(D + '/stim.i32', B(Int32Array.from([(S[arg('--stim') || 'sugar']).length, ...S[arg('--stim') || 'sugar']])));
  const c = run({ stim: arg('--stim') || 'sugar', record: 1 }), pairs = [];
  for (const x of c.sim.record.sort((a, b) => a - b)) pairs.push(Math.floor(x / 262144), x % 262144);
  fs.writeFileSync(D + '/spikes.i32', B(Int32Array.from(pairs))); console.log(c.spikes, 'spikes written');
} else if (arg('--taste')) {
  /* Only a neuron that fires can affect another one. Keep the outputs of those that fire in the first second (sugar, seed 1). */
  const c = run({ stim: 'sugar' }), keep = c.sim.state, deg = Buffer.alloc(2 * N), A = [], B = [];
  const put = (o, x) => { while (x > 127) { o.push(x & 127 | 128); x = Math.floor(x / 128); } o.push(x); };
  let m = 0;
  for (let i = 0; i < N; i++) if (keep[i] === 2) {
    deg.writeUInt16LE(G.ptr[i + 1] - G.ptr[i], 2 * i);
    for (let e = G.ptr[i], k = 0; e < G.ptr[i + 1]; e++, m++) { put(A, G.post[e] - k); k = G.post[e]; put(B, G.count[e] - G.head.min); }
  }
  let h = JSON.stringify({ ...G.head, m, a: A.length, b: B.length, stim: { sugar: S.sugar }, part: 'outputs of the ' + c.fired + ' neurons that fire in the first second' });
  while ((4 + Buffer.byteLength(h)) % 8) h += ' ';
  const len = Buffer.alloc(4); len.writeUInt32LE(Buffer.byteLength(h));
  const out = zlib.gzipSync(Buffer.concat([len, Buffer.from(h), Buffer.from(G.flags), deg, Buffer.from(A), Buffer.from(B)]), { level: 9 });
  fs.writeFileSync(arg('--taste'), out); console.log('taste.bin', m, 'connections', out.length, 'bytes');
} else if (arg('--time')) {
  console.log(os.cpus()[0].model, '| node', process.version, '| load', os.loadavg().map(x => x.toFixed(1)).join(' '), '| best of 5, ms per simulated second');
  const best = (o, k) => { let b = 1e9; while (k--) b = Math.min(b, run(o).ms); return b.toFixed(0); };
  for (const bg of [0, 0.5, 5]) console.log('  sugar + background ' + bg + ' Hz: lazy', best({ stim: 'sugar', bg }, 5), ' dense', (best({ stim: 'sugar', bg, lazy: false, steps: 1000 }, 5) * 10) + ' (from 0.1 s)');
} else {
  console.log(`${f0(N)} neurons, ${f0(G.m)} connections\n\n1. Sugar, one simulated second, 21 left-side sugar neurons at 150 Hz`);
  show('seed 1 (the page)', run({ stim: 'sugar' }));
  const many = []; for (let seed = 1; seed <= 20; seed++) many.push(run({ stim: 'sugar', seed }));
  const rg = k => { const v = many.map(c => c[k]).sort((a, b) => a - b); return f0(v[0]) + ' to ' + f0(v[19]) + ', median ' + f0((v[9] + v[10]) / 2); };
  console.log('  20 seeds: awake/step', rg('mean'), '| fired', rg('fired'), '| heard', rg('heard'));
  show('bitter (21 neurons)', run({ stim: 'bitter' })); show('looming (54 LC4 neurons)', run({ stim: 'looming' }));

  console.log('\n2. Lazy against dense, same seed, float64: spike lists compared one by one');
  for (const o of [{ stim: 'sugar', steps: 10000 }, { stim: 'looming', steps: 3000 }, { stim: 'sugar', bg: 1, steps: 3000 }]) {
    const a = run({ ...o, record: 1 }).sim.record.sort((x, y) => x - y), b = run({ ...o, record: 1, lazy: false }).sim.record.sort((x, y) => x - y);
    console.log('  ', JSON.stringify(o), a.length, 'spikes,', a.length === b.length && a.every((x, i) => x === b[i]) ? 'identical' : 'DIFFERENT');
  }
  console.log('\n3. Unknown transmitters: other rules (sugar left; right-side sugar)');
  for (const rule of ['used', 'type', 'plus', 'minus', 'raw']) { show(rule, run({ stim: 'sugar', rule })); show(rule + ', right side', run({ stim: 'sugarRight', rule })); }

  console.log('\n4. Random wiring with the same degrees (3 shuffles)');
  for (const k of [1, 2, 3]) { const post = K.shuffled(G.post, k); show('sugar, shuffle ' + k, run({ stim: 'sugar', post })); if (k === 1) for (const bg of [0.1, 1, 5]) show('  + background ' + bg + ' Hz', run({ stim: 'sugar', post, bg })); }

  console.log('\n5. Lower threshold (mV), sugar');
  for (const theta of [7, 5, 3.5]) show(theta + ' mV = ' + Math.ceil(theta / 0.275) + ' synapses', run({ stim: 'sugar', theta }));

  console.log('\n6. Background spikes, sugar on');
  for (const rule of ['used', 'raw', 'minus']) for (const bg of rule === 'used' ? [0.1, 0.5, 1, 2, 5, 10] : [0.1, 1]) show(rule + ', ' + bg + ' Hz', run({ stim: 'sugar', bg, rule }));

  console.log('\n7. After the sugar stops (awake at the end of each 0.1 s; sugar off after 1 s)');
  for (const o of [{ stim: 'sugar' }, { stim: 'sugar', rule: 'raw' }, { stim: 'sugar', rule: 'minus' }, { stim: 'bitter' }]) {
    const s = new K.Sim(G, wt(o.rule || 'used'), {}), a = []; s.setStim(S[o.stim], 150);
    for (let k = 0; k < 20; k++) { if (k === 10) s.setStim([], 150); s.run(1000); a.push(s.na); } console.log('  ', JSON.stringify(o), a.join(' '));
  }
  console.log('\n8. How many of the awake would really fire if nothing more arrived? (exact peak, sugar)');
  const s = new K.Sim(G, wt('used'), {}); s.setStim(S.sugar, 150); let awake = 0, will = 0, most = 0;
  for (let t = 0; t < 10000; t++) {
    s.run(1); most = Math.max(most, s.na); awake += s.na;
    for (let a = 0; a < s.na; a++) { const i = s.arm[a], q = 3 * s.u[i] + s.s[i]; if (q > 0 && q / 4 * Math.cbrt(q / (4 * s.s[i])) > 7) will++; }
  }
  console.log('   awake/step', (awake / 1e4).toFixed(1), ' certain to fire', (will / 1e4).toFixed(1), ' most awake at once', most);
}
