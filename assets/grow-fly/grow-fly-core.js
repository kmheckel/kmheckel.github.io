/* grow-fly: unpack a rule table, grow a wiring from it, run it. No libraries.
 * Loaded by the page's Web Worker and by _tools/grow-fly.js in Node. */
(function (root) {
  'use strict';

  var SIGMA = 0.4; // spread of synapse counts around a rule's mean (log-normal)

  // ---------------------------------------------------------------- the file
  function decode(buf) {
    var len = new DataView(buf).getUint32(0, true);
    var head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
    var b = new Uint8Array(buf, 4 + len), p = 0, T = head.T, i;
    var cnt = new Int32Array(2 * T);
    for (i = 0; i < 2 * T; i++, p += 2) cnt[i] = b[p] | (b[p + 1] << 8);
    var sign = new Int8Array(T);
    for (i = 0; i < T; i++) sign[i] = b[p++] - 1;
    var other = b.slice(p, p + T); p += T;
    var blocks = [], lo = 0;
    head.cuts.forEach(function (hi) {
      var m = hi - lo, key = new Float64Array(m), k = 0;
      for (var r = 0; r < m; r++) {
        var x = 0, mul = 1, c;
        do { c = b[p++]; x += (c & 127) * mul; mul *= 128; } while (c & 128);
        k += x; key[r] = k;
      }
      blocks.push({ key: key, pc: b.slice(p, p + m), wc: b.slice(p + m, p + 2 * m) });
      p += 2 * m; lo = hi;
    });
    var map = null;
    if (head.mapped) {
      map = new Int32Array(T);
      for (i = 0; i < T; i++, p += 2) map[i] = (b[p] | (b[p + 1] << 8)) << 16 >> 16;
    }
    var start = new Int32Array(2 * T + 1);
    for (i = 0; i < 2 * T; i++) start[i + 1] = start[i] + cnt[i];
    return { head: head, T: T, n: start[2 * T], cnt: cnt, sign: sign, other: other, blocks: blocks, map: map, start: start };
  }

  // The neurons of the named group, as indices into a grown brain. side: 0 left, 1 right, else both.
  function cells(fly, name, side) {
    var out = [];
    (fly.head.groups[name] || []).forEach(function (t) {
      for (var s = 0; s < 2; s++) {
        if ((side === 0 || side === 1) && s !== side) continue;
        for (var i = fly.start[2 * t + s]; i < fly.start[2 * t + s + 1]; i++) out.push(i);
      }
    });
    return out;
  }
  // For a table from `donor` read by the neurons of `body`: donor type -> body type (-1: none).
  function typeMap(donor, body) {
    var m = new Int32Array(donor.T), i;
    if (donor === body) { for (i = 0; i < donor.T; i++) m[i] = i; return m; }
    m.fill(-1);
    if (body.map) { for (i = 0; i < body.T; i++) if (body.map[i] >= 0) m[body.map[i]] = i; }
    else { for (i = 0; i < donor.T; i++) m[i] = donor.map[i]; }
    return m;
  }
  // The same named cells for a body that is not the donor: types are matched by name through map.
  function mappedCells(donor, body, name, side) {
    var m = typeMap(donor, body), g = {};
    g[name] = (donor.head.groups[name] || []).map(function (t) { return m[t]; }).filter(function (t) { return t >= 0; });
    return cells({ head: { groups: g }, start: body.start }, name, side);
  }

  // ---------------------------------------------------------------- random numbers
  function mulberry(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(a, b) {
    var h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ b;
    h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return (h ^ (h >>> 16)) | 0;
  }

  // Control: deal the receiving types of the rules out again. A rule keeps its sender, share and
  // weight, and gets the receiver of another rule whose receiving type has the same number of
  // cells, so the grown brain has as many connections as before.
  function scrambledReceivers(fly, K, seed) {
    var T = fly.T, groups = new Map(), out = [], done = 0, r = mulberry(hash(seed, 77));
    for (var bl = 0; bl < fly.blocks.length && done < K; bl++) {
      var B = fly.blocks[bl], m = Math.min(B.key.length, K - done), col = new Int32Array(m);
      for (var i = 0; i < m; i++) {
        var key = B.key[i], ab = (key - key % 2) / 2, b = ab % T;
        col[i] = b;
        var g = fly.cnt[2 * b] + ',' + fly.cnt[2 * b + 1];
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push([col, i]);
      }
      out.push(col); done += m;
    }
    groups.forEach(function (at) {
      for (var i = at.length - 1; i > 0; i--) {
        var j = Math.floor(r() * (i + 1)), p = at[i], q = at[j], t = p[0][p[1]];
        p[0][p[1]] = q[0][q[1]]; q[0][q[1]] = t;
      }
    });
    return out;
  }

  // ---------------------------------------------------------------- growth
  // donor: whose rules. opt: body (whose neurons; default donor), rules (how many, strongest
  // first), seed (which individual), scramble, filter(a, b, x) to keep only some rules, sigma (spread of
  // synapse counts; 0 gives every connection of a rule the same count).
  // Each (rule, side) has its own random stream, so a bigger table only adds connections.
  function grow(donor, opt) {
    var body = opt.body || donor, K = opt.rules || donor.head.cuts[donor.head.cuts.length - 1];
    var seed = opt.seed || 1, map = typeMap(donor, body), T = donor.T, cnt = body.cnt, start = body.start;
    var sig = opt.sigma === undefined ? SIGMA : opt.sigma;
    var sb2 = opt.scramble ? scrambledReceivers(donor, K, seed) : null, filter = opt.filter;
    var cap = 1 << 20, pre = new Int32Array(cap), post = new Int32Array(cap), w = new Int16Array(cap), E = 0;
    var done = 0, used = 0;
    function more() {
      var c = cap * 2, a = new Int32Array(c), b = new Int32Array(c), d = new Int16Array(c);
      a.set(pre); b.set(post); d.set(w); pre = a; post = b; w = d; cap = c;
    }
    for (var bl = 0; bl < donor.blocks.length && done < K; bl++) {
      var B = donor.blocks[bl], m = Math.min(B.key.length, K - done);
      for (var r = 0; r < m; r++) {
        var key = B.key[r], x = key % 2, ab = (key - x) / 2, a = Math.floor(ab / T), b = ab - a * T;
        if (sb2) b = sb2[bl][r];
        if (filter && !filter(a, b, x)) continue;
        var sg = donor.sign[a];
        var ta = map[a], tb = map[b];
        if (!sg || ta < 0 || tb < 0) continue;
        used++;
        var p = Math.min(1, Math.pow(2, -B.pc[r] / 2)), wm = 5 * Math.pow(2, B.wc[r] / 2);
        var lq = p < 1 ? Math.log(1 - p) : 0;
        for (var q = 0; q < 2; q++) {
          var na = cnt[2 * ta + q], nb = cnt[2 * tb + (q ^ x)], size = na * nb;
          if (!size) continue;
          var rnd = mulberry(hash(hash(seed, a * 2 + q), b * 2 + x));
          var sa = start[2 * ta + q], sb = start[2 * tb + (q ^ x)], at = -1;
          for (;;) { // jump straight from one connected pair to the next
            at += p < 1 ? 1 + Math.floor(Math.log(1 - rnd()) / lq) : 1;
            if (at >= size) break;
            var z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.283185307179586 * rnd());
            var s = Math.max(1, Math.round(wm * Math.exp(sig * z - sig * sig / 2)));
            if (E === cap) more();
            pre[E] = sa + Math.floor(at / nb); post[E] = sb + (at % nb); w[E] = sg * Math.min(s, 32767); E++;
          }
        }
      }
      done += m;
    }
    var n = body.n, ptr = new Int32Array(n + 1), i, e;
    for (e = 0; e < E; e++) ptr[pre[e] + 1]++;
    for (i = 0; i < n; i++) ptr[i + 1] += ptr[i];
    var fill = ptr.slice(0, n), P = new Int32Array(E), W = new Int16Array(E);
    for (e = 0; e < E; e++) { var k = fill[pre[e]]++; P[k] = post[e]; W[k] = w[e]; }
    return { n: n, ptr: ptr, post: P, w: W, rules: used };
  }

  // ---------------------------------------------------------------- the neurons
  // Shiu et al.'s leaky integrate-and-fire model: exact update of dv/dt = (g - v)/20 ms and
  // dg/dt = -g/5 ms, 0.1 ms step, 1.8 ms delay, 2.2 ms refractory (input dropped), threshold
  // 7 mV above rest, 0.275 mV per synapse. Stimulated neurons get a 68.75 mV kick from a
  // Poisson source and have no refractory period.
  // o = {stim, seed, rate, wsyn, abl, thr, tau, onSpike(step, neuron)}; returns spike counts.
  function sim(net, o) {
    var n = net.n, ptr = net.ptr, post = net.post, w = net.w, stim = o.stim, abl = o.abl || null;
    var wsyn = o.wsyn || 0.275, dt = 0.1, steps = Math.round((o.ms || 1000) / dt);
    var D = 18, R = 21, thr = o.thr || null, tau = o.tau || null;
    var v = new Float64Array(n), g = new Float64Array(n), ref = new Int32Array(n);
    var es = Math.exp(-dt / 5), em = Math.exp(-dt / 20), C = 5 / 15 * (em - es);
    var act = new Int32Array(n), na = 0, on = new Uint8Array(n), isS = new Uint8Array(n);
    var q = [], qn = new Int32Array(D + 1), cnt = new Int32Array(n), i, k, t, e;
    for (i = 0; i <= D; i++) q.push(new Int32Array(n));
    var s = (Math.imul(o.seed || 1, 2654435761) + 1) >>> 0;
    function next() { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; }
    for (k = 0; k < 8; k++) next();
    var th = Math.floor((o.rate || 150) * dt * 1e-3 * 4294967296);
    for (k = 0; k < stim.length; k++) { isS[stim[k]] = 1; if (!on[stim[k]]) { on[stim[k]] = 1; act[na++] = stim[k]; } }
    for (t = 1; t <= steps; t++) {
      var slot = t % (D + 1), sp = q[slot], m = 0;
      for (var a = 0; a < na; a++) {
        i = act[a];
        if (t <= ref[i]) continue;
        var e_m = em, c = C, T = 7;
        if (tau) { e_m = Math.exp(-dt / tau[i]); c = 5 / (tau[i] - 5) * (e_m - es); }
        if (thr) T = thr[i];
        var x = e_m * v[i] + c * g[i];
        v[i] = x; g[i] *= es;
        if (x > T) {
          v[i] = 0; g[i] = 0; ref[i] = t + (isS[i] ? 0 : R); sp[m++] = i; cnt[i]++;
          if (o.onSpike) o.onSpike(t, i);
        }
      }
      qn[slot] = m;
      for (k = 0; k < stim.length; k++) {
        if (next() < th) { i = stim[k]; if (t > ref[i]) v[i] += 68.75; }
      }
      var ds = (t + 1) % (D + 1), qd = q[ds];
      for (var j = 0; j < qn[ds]; j++) {
        var src = qd[j];
        if (abl && abl[src]) continue;
        for (e = ptr[src]; e < ptr[src + 1]; e++) {
          i = post[e];
          if (t <= ref[i] || !w[e]) continue;
          g[i] += wsyn * w[e];
          if (!on[i]) { on[i] = 1; act[na++] = i; }
        }
      }
    }
    return cnt;
  }

  // Unequal neurons: thresholds and membrane time constants drawn around the standard values.
  function varied(n, seed) {
    var r = mulberry(hash(seed, 5)), thr = new Float64Array(n), tau = new Float64Array(n);
    function z() { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185307179586 * r()); }
    for (var i = 0; i < n; i++) { thr[i] = 7 * Math.exp(0.1 * z()); tau[i] = 20 * Math.exp(0.15 * z()); }
    return { thr: thr, tau: tau };
  }

  // k-th set of `size` sensory cells that are neither taste nor visual.
  function otherSense(fly, k, size) {
    var pool = [], t, s, i, r = mulberry(hash(k, 31));
    for (t = 0; t < fly.T; t++) if (fly.other[t]) for (i = fly.start[2 * t]; i < fly.start[2 * t + 2]; i++) pool.push(i);
    var out = [];
    for (s = 0; s < size && pool.length; s++) { var j = Math.floor(r() * pool.length); out.push(pool[j]); pool[j] = pool[pool.length - 1]; pool.pop(); }
    return out;
  }

  var API = { decode: decode, cells: cells, mappedCells: mappedCells, typeMap: typeMap, grow: grow, sim: sim,
    varied: varied, otherSense: otherSense, mulberry: mulberry };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.GrowFly = API;
})(typeof self !== 'undefined' ? self : this);
