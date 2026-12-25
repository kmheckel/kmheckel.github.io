#!/usr/bin/env node
/* Reproduces every number quoted in the "ant that is never anywhere" post that is not read off a live figure.
 *   node _tools/mapless-ant.js             two or three minutes on two cores
 *   node _tools/mapless-ant.js --mushroom  adds the fixed-size memories (several minutes more)
 *   node _tools/mapless-ant.js --mushroom --write   also rewrites assets/mapless-ant/batch.json
 * It runs the same core.js as the page.
 */
'use strict';
const path = require('path'), fs = require('fs');
const wt = require('worker_threads');
const dir = path.join(__dirname, '../assets/mapless-ant/');
const A = require(dir + 'core.js').AntCore, D = A.D, N = 100;
const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

const jobs = {
  row(q) { let k = 0; for (let s = 1; s <= N; s++) k += A.trial(s, A.ROWS[q].o); return k; },

  // Stand d metres to the side of the route. Which way does the ant choose to go?
  offsets(d) {
    const err = [], back = [], floor = [];
    for (let s = 1; s <= N; s++) {
      const W = A.setup(s, {});
      for (let q = 0; q < 6; q++) {
        const i = 10 + q * 15, h = W.H[i] * D, side = q % 2 ? 1 : -1;
        const r = A.scan(W.mem, A.look(W.plants, W.route[i][0] - side * d * Math.sin(h), W.route[i][1] + side * d * Math.cos(h), 10), 0);
        const e = wrap(r.heading - W.H[i]);
        err.push(Math.abs(e)); back.push(-side * Math.sin(e * D)); floor.push(r.f[r.best]);
      }
    }
    return { d, medianErrorDeg: med(err), backTowardsRoute: +mean(back).toFixed(3), medianMismatchDeg: +med(floor).toFixed(2), within45: +mean(err.map(e => e < 45)).toFixed(2) };
  },

  // Same ground, same rule, different memories.
  sets() {
    const near = { one: 0, five: 0, nest100: 0, nest300: 0 }, side = { one: 0, five: 0 };
    for (let s = 1; s <= N; s++) {
      const T = A.terrain(s), st = A.drops(T.home, s, 1, 2)[0], h0 = T.sets.one[0][2] * D;
      for (const k in near) {
        const W = { plants: T.plants, home: T.home, route: T.route, mem: A.learn(T.plants, T.sets[k], 10, {}) };
        near[k] += A.release(W, ...st, { max: 80, free: true }).home;
        if (k in side) side[k] += A.release(W, T.route[0][0] - 0.375 * Math.sin(h0), T.route[0][1] + 0.375 * Math.cos(h0), st[2]).home;
      }
    }
    return { 'home from a random spot within 2 m of the nest': near, 'home from 37.5 cm to the side of the start (between two of the five walks)': side };
  },

  // Fourteen tall trees 30-60 m away, on top of the grass.
  trees() {
    const out = { start: 0, 'start 25 cm to the side': 0, 'start 50 cm to the side': 0 };
    for (let s = 1; s <= N; s++) {
      const r = A.rng(s + 777), W = A.setup(s, {});
      for (let i = 0; i < 14; i++) { const a = 2 * Math.PI * r(), d = 30 + 30 * r(); W.plants.push({ x: 5 + d * Math.cos(a), y: d * Math.sin(a), w: 2 + 4 * r(), h: 5 + 10 * r(), key: 1 }); }
      W.mem = A.learn(W.plants, W.H.map((h, i) => [W.route[i][0], W.route[i][1], h]), 10, {});
      [0, 0.25, 0.5].forEach((off, i) => { out[Object.keys(out)[i]] += A.release(W, ...A.startPose(W, { off })).home; });
    }
    return out;
  },

  shuffleCheck() { // not only the same score: the same path, to the last bit
    let same = 0;
    for (let s = 1; s <= N; s++) {
      const p = [{}, { shuffle: true }].map(o => { const W = A.setup(s, o); return JSON.stringify(A.release(W, ...A.startPose(W, {})).path); });
      same += p[0] === p[1];
    }
    return same;
  },

  used() { const u = [1000, 4000].map(c => mean([...Array(N)].map((_, i) => A.setup(i + 1, { cells: c }).mem.used / c))); return u.map(x => +x.toFixed(2)); }
};

if (!wt.isMainThread) {
  wt.parentPort.on('message', ([i, name, arg]) => wt.parentPort.postMessage([i, jobs[name](arg)]));
} else {
  const mb = process.argv.includes('--mushroom');
  const list = [];
  A.ROWS.forEach((r, q) => { if (mb || !r.o.cells) list.push(['row', q]); });
  [0, 0.1, 0.2, 0.3, 0.5, 1].forEach(d => list.push(['offsets', d]));
  list.push(['sets'], ['trees'], ['shuffleCheck'], ['used']);
  const res = []; let next = 0, left = list.length;
  const give = w => { if (next < list.length) { w.postMessage([next, ...list[next]]); next++; } else w.terminate(); };
  for (let t = 0; t < 2; t++) {
    const w = new wt.Worker(__filename);
    w.on('message', ([i, r]) => { res[i] = r; give(w); if (!--left) report(); });
    give(w);
  }
  function report() {
    const batch = {};
    console.log(`Homes out of ${N} random worlds`);
    list.forEach(([n, q], i) => { if (n === 'row') { batch[A.ROWS[q].id] = res[i]; console.log('  ' + A.ROWS[q].label.padEnd(36) + res[i]); } });
    console.log('\nHeading chosen from d metres beside the route (600 places)');
    list.forEach(([n], i) => { if (n === 'offsets') console.log('  ' + JSON.stringify(res[i])); });
    const get = n => res[list.findIndex(l => l[0] === n)];
    console.log('\nSame ground, different memories, homes out of', N, '\n ', JSON.stringify(get('sets'), null, 2));
    console.log('\nWith distant trees, homes out of', N, get('trees'));
    console.log('\nShuffled memories give a bit-identical path in', get('shuffleCheck'), 'of', N, 'worlds');
    console.log('Share of 1,000 and 4,000 synapses switched off by one walk:', get('used').join(', '));
    if (mb && process.argv.includes('--write')) fs.writeFileSync(dir + 'batch.json', JSON.stringify({ worlds: N, homes: batch }) + '\n');
  }
}
