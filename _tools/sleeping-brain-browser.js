#!/usr/bin/env node
/* Browser timings for "A sleeping brain is cheap to run": Chromium, one simulated second of sugar, best of 3.
   Serve the built site, then:  node sleeping-brain-browser.js http://127.0.0.1:4000      (needs playwright; about a minute)
   "slowdown 4" is Chrome's CPU throttle, a rough stand-in for a phone. It does not reach Web Workers, so this
   runs both engines on the main thread. It is not a measurement of any real phone. */
'use strict';
const os = require('os'), { chromium } = require('playwright');
(async () => {
  const site = process.argv[2] || 'http://127.0.0.1:4000', b = await chromium.launch();
  console.log(os.cpus()[0].model, '| Chromium', b.version(), '| load', os.loadavg().map(x => x.toFixed(1)).join(' '));
  for (const rate of [1, 4]) {
    const p = await b.newPage(), cdp = await p.context().newCDPSession(p);
    await p.goto(site + '/assets/sleeping-brain/sleeping-brain.css');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const r = await p.evaluate(async () => {
      const D = '/assets/sleeping-brain/';
      (0, eval)(await (await fetch(D + 'sleeping-brain-core.js')).text());
      const K = self.SleepingBrain;
      let t = performance.now();
      const buf = await new Response((await fetch(D + 'fly.bin')).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const G = K.parse(buf), w = K.weights(G, 'used'), S = G.head.stim.sugar, out = { unpack: performance.now() - t, js: 1e9, wasm: 1e9, dense: 1e9 };
      const time = (key, f) => { t = performance.now(); f(); out[key] = Math.min(out[key], performance.now() - t); };
      for (let k = 0; k < 3; k++) { const s = new K.Sim(G, w, {}); s.setStim(S, 150); time('js', () => s.run(10000)); }
      const x = (await WebAssembly.instantiate(await (await fetch(D + 'engine.wasm')).arrayBuffer(), { env: { js_log: Math.log, js_exp: Math.exp } })).instance.exports;
      const n = G.n, m = G.m, P = x.heap(), Q = P + 4 * (n + 1), W = Q + 4 * m;
      x.memory.grow(Math.ceil((W + 2 * m - x.memory.buffer.byteLength) / 65536));
      const B = x.memory.buffer;
      new Int32Array(B, P, n + 1).set(G.ptr); new Int32Array(B, Q, m).set(G.post); new Int16Array(B, W, m).set(w);
      for (const lazy of [1, 0]) for (let k = 0; k < 3; k++) {
        x.setup(n, P, Q, W, 1); new Int32Array(B, x.stimbuf(), S.length).set(S); x.stimulate(S.length, 150);
        time(lazy ? 'wasm' : 'dense', () => x.run(10000, lazy));
      }
      return out;
    });
    console.log('slowdown', rate, '| unpack', r.unpack.toFixed(0), 'ms | per simulated second: JavaScript', r.js.toFixed(0), 'ms, WebAssembly', r.wasm.toFixed(0), 'ms, stepping everyone', r.dense.toFixed(0), 'ms');
    await p.close();
  }
  await b.close();
})();
