/* Runs the brain off the main thread: unpacks the file, steps the model, and times the two engines. */
'use strict';
importScripts('sleeping-brain-core.js');
var K = self.SleepingBrain, G = null, sim = null, sign = null, mixed = null, wasm = null, race = 0, skipT = 0, skipU = 0;

function go(steps) { var b = sim.updates; sim.run(steps); if (sim.lazy) { skipT += steps; skipU += sim.updates - b; } }   // what skipping has cost so far
function fail(e) { postMessage({ type: 'error', text: String(e && e.message || e) }); }

async function unpack(url) {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack compressed files (it has no DecompressionStream). A version from 2023 or later can.');
  var r = await fetch(url);
  if (!r.ok) throw new Error('The file did not download (HTTP ' + r.status + ').');
  var got = 0, shown = 0, size = +r.headers.get('Content-Length') || 0;
  var count = new TransformStream({ transform: function (chunk, c) {
    got += chunk.length; if (got - shown > 60000) { shown = got; postMessage({ type: 'progress', got: got, size: size }); } c.enqueue(chunk);
  } });
  return new Response(r.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

function frame(ms, steps) {
  var n = G.n, look = new Uint8Array(sim.state), a, i, near = sim.t - 25;
  for (i = 0; i < n; i++) if (look[i] === 2 && sim.fired[i] > near) look[i] = 4;
  var c = sim.count(); c.skipT = skipT; c.skipU = skipU;
  if (sim.lazy) for (a = 0; a < sim.na; a++) look[sim.arm[a]] |= 8;
  else for (i = 0; i < n; i++) if (sim.s[i] > sim.theta) { look[i] |= 8; c.awake++; }
  postMessage({ type: 'frame', look: look, c: c, ms: ms, steps: steps }, [look.buffer]);
}

function reset(o) {
  skipT = skipU = 0;
  if (o.shuffled && !mixed) mixed = K.shuffled(G.post, 1);
  sim = new K.Sim(G, sign, { seed: o.seed, lazy: o.lazy, post: o.shuffled ? mixed : null });
  sim.setStim(o.stim ? G.head.stim[o.stim] : [], 150); sim.setBackground(o.bg);
}

/* The two engines need different bookkeeping, so switching means catching everyone up (to dense) or listing the awake (to lazy). */
function engine(lazy) {
  if (sim.lazy === lazy) return;
  var i, k, n = G.n, t = sim.t, ks = 1 / 3;
  if (!lazy) {
    for (i = 0; i < n; i++) { k = t - sim.last[i]; if (k > 0) { var A = Math.exp(-k / 200), B = Math.exp(-k / 50); sim.u[i] = A * sim.u[i] + ks * (A - B) * sim.s[i]; sim.s[i] *= B; } sim.is[i] = 0; }
    sim.na = 0;
  } else {
    var na = 0; for (i = 0; i < n; i++) { sim.last[i] = t; if (sim.s[i] > sim.theta) { sim.is[i] = 1; sim.arm[na++] = i; } } sim.na = na;
  }
  sim.lazy = lazy;
}

async function runRace(o) {
  var id = ++race;
  if (!wasm) wasm = (await WebAssembly.instantiate(await (await fetch('engine.wasm')).arrayBuffer(), { env: { js_log: Math.log, js_exp: Math.exp } })).instance.exports;
  var base = wasm.heap(), n = G.n, m = G.m, P = base, Q = P + 4 * (n + 1), W = Q + 4 * m, need = W + 2 * m;
  if (wasm.memory.buffer.byteLength < need) wasm.memory.grow(Math.ceil((need - wasm.memory.buffer.byteLength) / 65536));
  if (o.shuffled && !mixed) mixed = K.shuffled(G.post, 1);
  var B = wasm.memory.buffer;
  new Int32Array(B, P, n + 1).set(G.ptr); new Int32Array(B, Q, m).set(o.shuffled ? mixed : G.post); new Int16Array(B, W, m).set(sign);
  var S = G.head.stim.sugar;
  for (var r = 0; r < o.rates.length; r++) for (var lazy = 1; lazy >= 0; lazy--) {
    var best = Infinity;
    for (var rep = 0; rep < (o.reps || 1); rep++) {
      wasm.setup(n, P, Q, W, 1); new Int32Array(B, wasm.stimbuf(), S.length).set(S); wasm.stimulate(S.length, 150);
      if (o.rates[r]) wasm.background(o.rates[r], 0);
      var ms = 0;
      for (var k = 0; k < 10; k++) {                    // ten chunks, so that Stop works
        var t0 = performance.now(); wasm.run(1000, lazy); ms += performance.now() - t0;
        await new Promise(function (go) { setTimeout(go, 0); });
        if (id !== race) { postMessage({ type: 'stopped' }); return; }
      }
      best = Math.min(best, ms);
    }
    postMessage({ type: 'lap', shuffled: o.shuffled, rate: o.rates[r], lazy: !!lazy, ms: best });
  }
  postMessage({ type: 'raced' });
}

onmessage = async function (e) {
  var o = e.data;
  try {
    if (o.cmd === 'load') {
      var buf = await unpack(o.url); postMessage({ type: 'progress', got: 1, size: 1, unpack: true });
      G = K.parse(buf); sign = K.weights(G, 'used'); mixed = null; sim = null;
      postMessage({ type: 'ready', head: G.head, full: o.full });
    }
    else if (o.cmd === 'reset') { reset(o); if (o.lead) go(o.lead); frame(0, 0); }
    else if (o.cmd === 'tune') { engine(o.lazy); if (o.input) sim.setStim(o.stim ? G.head.stim[o.stim] : [], 150); if (o.noise) sim.setBackground(o.bg); }
    else if (o.cmd === 'run') { var t0 = performance.now(); go(o.steps); frame(performance.now() - t0, o.steps); }
    else if (o.cmd === 'race') runRace(o).catch(fail);
    else if (o.cmd === 'stop') { race++; }
  } catch (err) { fail(err); }
};
