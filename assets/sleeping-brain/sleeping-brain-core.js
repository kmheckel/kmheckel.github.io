/* Whole-brain leaky integrate-and-fire model (the equations and constants of Shiu et al. 2024),
   stepped at 0.1 ms, with two interchangeable engines:
     lazy  - steps only the neurons that are awake, and catches a sleeper up in one jump when input lands;
     dense - steps every neuron, every time.
   Used by the worker in the page and by _tools/sleeping-brain.js, so both run the same code. */
(function (root) {
  'use strict';
  var DELAY = 18, REFR = 21, WS = 0.275, TAU_M = 20, TAU_S = 5, DT = 0.1, OFF = 1 << 30;

  /* small seeded generator (mulberry32) */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Unpack fly.bin (already gunzipped). See _tools/sleeping-brain-pack.py for the layout. */
  function parse(buf) {
    var dv = new DataView(buf), hl = dv.getUint32(0, true), b = new Uint8Array(buf);
    var head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl)));
    var n = head.n, m = head.m, p = 4 + hl, i, e, k;
    var flags = b.slice(p, p + n); p += n;
    var ptr = new Int32Array(n + 1);
    for (i = 0; i < n; i++) ptr[i + 1] = ptr[i] + dv.getUint16(p + 2 * i, true);
    p += 2 * n;
    var post = new Int32Array(m), count = new Int16Array(m), end = p + head.a, q = end;
    function get() { var x = 0, s = 0, c; do { c = b[p++]; x |= (c & 127) << s; s += 7; } while (c & 128); return x; }
    for (i = 0; i < n; i++) for (k = 0, e = ptr[i]; e < ptr[i + 1]; e++) { k += get(); post[e] = k; }
    p = q;
    for (e = 0; e < m; e++) count[e] = get() + head.min;
    return { head: head, n: n, m: m, flags: flags, ptr: ptr, post: post, count: count };
  }

  /* Signs of the output of every neuron. rule:
     'used'    unknown transmitter takes the majority sign of its cell type (the rule in the post)
     'raw'     unknown transmitter has no effect at all (the trap)
     'plus'    every unknown is excitatory;   'minus'  every unknown is inhibitory
     'type'    everybody, labelled or not, takes the majority sign of its cell type */
  function weights(g, rule) {
    var w = new Int16Array(g.m), i, e, f, s;
    for (i = 0; i < g.n; i++) {
      f = g.flags[i]; var raw = (f & 3) === 1 ? 1 : (f & 3) === 2 ? -1 : 0;
      s = rule === 'raw' ? raw : rule === 'plus' ? (raw || 1) : rule === 'minus' ? (raw || -1) :
          rule === 'type' ? ((f & 8) ? -1 : 1) : ((f & 4) ? -1 : 1);
      for (e = g.ptr[i]; e < g.ptr[i + 1]; e++) w[e] = s * g.count[e];
    }
    return w;
  }

  /* Degree-matched random wiring: shuffle who receives each connection. Every neuron keeps its number of
     outputs, their sizes and sign, and its number of inputs. */
  function shuffled(post, seed) {
    var r = rng(seed), q = post.slice(), i, j, t;
    for (i = q.length - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = q[i]; q[i] = q[j]; q[j] = t; }
    return q;
  }

  /* one 0.1 ms step of all n neurons; returns the new length of the spike list */
  function everyone(n, u, s, ref, sp, c, t, TH, em, es, C) {
    for (var i = 0; i < n; i++) {
      if (t <= ref[i]) continue;
      var g = s[i], x = em * u[i] + C * g;
      if (x > TH) { sp[c++] = i; u[i] = 0; s[i] = 0; ref[i] = t + REFR; } else { u[i] = x; s[i] = g * es; }
    }
    return c;
  }

  function Sim(g, w, opt) {
    opt = opt || {};
    var n = g.n, me = this, ptr = g.ptr;
    this.g = g; this.w = w; this.post = opt.post || g.post;
    this.lazy = opt.lazy !== false; this.theta = opt.theta || 7;
    var u = this.u = new Float64Array(n), s = this.s = new Float64Array(n);
    var ref = this.ref = new Int32Array(n), last = this.last = new Int32Array(n);
    var is = this.is = new Uint8Array(n), arm = this.arm = new Int32Array(n);
    this.state = new Uint8Array(n);                 // 1 = heard something, 2 = has fired
    this.fired = new Int32Array(n).fill(-OFF);      // time of the last spike
    var em = Math.exp(-DT / TAU_M), es = Math.exp(-DT / TAU_S), ks = TAU_S / (TAU_M - TAU_S), C = ks * (em - es);
    var TB = 20000, pm = new Float64Array(TB), ps = new Float64Array(TB), k;
    for (k = 0; k < TB; k++) { pm[k] = Math.exp(-DT * k / TAU_M); ps[k] = Math.exp(-DT * k / TAU_S); }
    var ring = [], rn = new Int32Array(DELAY + 1);
    for (k = 0; k <= DELAY; k++) ring.push(new Int32Array(n + 4096));
    this.t = 0; this.na = 0; this.spikes = 0; this.events = 0; this.updates = 0;
    this.record = opt.record ? [] : null;
    var rand = rng(opt.seed || 1), src = [], next = [], soon = OFF, lam = 0, tb = OFF, faint = false;

    this.setStim = function (list, hz) {
      src.forEach(function (i) { ref[i] = me.t; u[i] = s[i] = 0; last[i] = me.t; });
      src = Array.from(list); me.logq = Math.log(1 - hz * DT * 1e-3); next = []; soon = OFF;
      src.forEach(function (i, j) {
        ref[i] = OFF; u[i] = s[i] = 0;               // a driven neuron only relays its input spikes
        next[j] = me.t + 1 + Math.floor(Math.log(1 - rand()) / me.logq); soon = Math.min(soon, next[j]);
      });
    };
    /* Every neuron also fires on its own at hz. onlyCost: those spikes are delivered but have no effect,
       which is how the Loihi 2 paper scaled activity. */
    this.setBackground = function (hz, onlyCost) {
      lam = n * hz * DT * 1e-3; faint = !!onlyCost;
      tb = lam > 0 ? me.t + 1 - Math.log(1 - rand()) / lam : OFF;
    };

    this.run = function (steps) {
      var post = me.post, w = me.w, TH = me.theta, lazy = me.lazy, state = me.state, fired = me.fired;
      var na = me.na, t = me.t, T = t + steps, ev = 0, upd = 0, nsp = 0, i, j, a, e, b, x, k, m;
      while (t < T) {
        t++;
        var slot = t % (DELAY + 1), sp = ring[slot], c = 0;
        while (tb < t + 1) {
          i = Math.floor(rand() * n); tb -= Math.log(1 - rand()) / lam;
          if (faint) { if (c < sp.length) sp[c++] = ~i; } else if (t > ref[i]) { sp[c++] = i; u[i] = s[i] = 0; ref[i] = t + REFR; last[i] = t; }
        }
        if (t >= soon) for (soon = OFF, j = 0; j < src.length; j++) {
          if (next[j] === t) { sp[c++] = src[j]; next[j] = t + 1 + Math.floor(Math.log(1 - rand()) / me.logq); }
          if (next[j] < soon) soon = next[j];
        }
        if (lazy) {
          for (m = 0, a = 0, upd += na; a < na; a++) {
            i = arm[a];
            if (t <= ref[i]) { is[i] = 0; continue; }
            x = em * u[i] + C * s[i]; s[i] *= es; last[i] = t;
            if (x > TH) { sp[c++] = i; u[i] = s[i] = 0; ref[i] = t + REFR; is[i] = 0; continue; }
            u[i] = x;
            if (s[i] > TH) arm[m++] = i; else is[i] = 0;      // drive below threshold: go to sleep
          }
          na = m;
        } else {
          c = everyone(n, u, s, ref, sp, c, t, TH, em, es, C);
          upd += n;
          if (t % 10000 === 0) for (i = 0; i < n; i++) {      // keep dead traces out of the slow denormal range
            if (Math.abs(u[i]) < 1e-30) u[i] = 0; if (Math.abs(s[i]) < 1e-30) s[i] = 0;
          }
        }
        rn[slot] = c;
        for (j = 0; j < c; j++) { i = sp[j]; if (i < 0) { nsp++; continue; } nsp++; state[i] = 2; fired[i] = t; if (me.record) me.record.push(t * 262144 + i); }
        /* spikes sent 1.8 ms ago arrive now */
        var ds = (t + 1) % (DELAY + 1), q = ring[ds];
        for (j = 0; j < rn[ds]; j++) {
          var from = q[j], ws = WS; if (from < 0) { from = ~from; ws = WS * 1e-9; }
          a = ptr[from]; b = ptr[from + 1]; ev += b - a;
          if (lazy) for (e = a; e < b; e++) {
            i = post[e]; if (!state[i]) state[i] = 1; if (t <= ref[i]) continue;
            if (!is[i] && (k = t - last[i]) > 0) {            // wake-up call: jump over the missed steps
              if (k < TB) { u[i] = pm[k] * u[i] + ks * (pm[k] - ps[k]) * s[i]; s[i] *= ps[k]; } else u[i] = s[i] = 0;
              last[i] = t;
            }
            s[i] += ws * w[e];
            if (!is[i] && s[i] > TH) { is[i] = 1; arm[na++] = i; }
          } else for (e = a; e < b; e++) {
            i = post[e]; if (!state[i]) state[i] = 1; if (t > ref[i]) s[i] += ws * w[e];
          }
        }
        rn[ds] = 0;
      }
      me.t = t; me.na = na; me.spikes += nsp; me.events += ev; me.updates += upd;
    };
    this.count = function () {
      var h = 0, f = 0; for (var i = 0; i < n; i++) { if (me.state[i]) h++; if (me.state[i] === 2) f++; }
      return { heard: h, fired: f, awake: me.na, spikes: me.spikes, events: me.events, updates: me.updates, t: me.t };
    };
  }

  var api = { parse: parse, weights: weights, shuffled: shuffled, Sim: Sim, rng: rng, DT: DT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SleepingBrain = api;
})(typeof self !== 'undefined' ? self : this);
