/* grow-fly: turn a gene genome (genes.bin) into a rule table that grow-fly-core.js can grow.
 * The genes are fitted by _tools/grow-fly-genes.py. Used by the Web Worker and by Node. */
(function (root) {
  'use strict';

  function decode(buf) {
    var dv = new DataView(buf), len = dv.getUint32(0, true);
    var head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
    var b = new Uint8Array(buf, 4 + len), p = 0, T = head.T, d = head.d, i, t;
    var cnt = new Int32Array(2 * T);
    for (i = 0; i < 2 * T; i++, p += 2) cnt[i] = b[p] | (b[p + 1] << 8);
    var sign = new Int8Array(T);
    for (i = 0; i < T; i++) sign[i] = b[p++] - 1;
    var other = b.slice(p, p + T); p += T;
    function numbers(n, scale) {
      var a = new Float64Array(n);
      for (var j = 0; j < n; j++) a[j] = (b[p++] << 24 >> 24) * scale;
      return a;
    }
    var U = numbers(T * d, head.scale.U), V = numbers(T * d, head.scale.V), s = numbers(T, head.scale.s), r = numbers(T, head.scale.r);
    function floats(n) {
      var a = new Float64Array(n);
      for (var j = 0; j < n; j++, p += 4) a[j] = new DataView(b.buffer, b.byteOffset + p, 4).getFloat32(0, true);
      return a;
    }
    var h = floats(d), g = floats(2);
    function profile() { // how many neuropils per type, then which, then how many synapses
      var nk = b.subarray(p, p + T); p += T;
      var at = new Int32Array(T + 1);
      for (t = 0; t < T; t++) at[t + 1] = at[t] + nk[t];
      var m = at[T], where = b.slice(p, p + m), v = new Float64Array(m);
      p += m;
      for (i = 0; i < m; i++) v[i] = Math.pow(2, (b[p++] - 16) / 8);
      return { at: at, where: where, v: v };
    }
    var out = profile(), inn = profile();
    var start = new Int32Array(2 * T + 1);
    for (i = 0; i < 2 * T; i++) start[i + 1] = start[i] + cnt[i];
    return { head: head, T: T, n: start[2 * T], cnt: cnt, start: start, sign: sign, other: other,
      U: U, V: V, s: s, r: r, h: h, g: g, out: out, inn: inn };
  }

  // Predict the synapses between every pair of types, keep the `rules` pairs that give each
  // receiving cell the most, and write them as a rule table.
  // o = {rules, gain, overlapOnly}. gain multiplies every predicted synapse count.
  function expand(G, o) {
    var N = o.rules || 100000, gain = o.gain || 1, flat = !!o.overlapOnly;
    var T = G.T, d = G.head.d, M = G.head.M, mir = G.head.mir, cnt = G.cnt, out = G.out, inn = G.inn;
    var a, b, k, i, j, t, x;
    var cells = new Float64Array(T);
    for (t = 0; t < T; t++) cells[t] = cnt[2 * t] + cnt[2 * t + 1];
    // synapses received in each neuropil by all cells (mirrored pairs pooled), to normalise overlap
    var den = new Float64Array(M), col = [];
    for (k = 0; k < M; k++) col.push([]);
    var mine = new Float64Array(M);
    for (t = 0; t < T; t++) {
      mine.fill(0);
      for (j = inn.at[t]; j < inn.at[t + 1]; j++) { mine[inn.where[j]] = inn.v[j]; col[inn.where[j]].push(t, inn.v[j]); }
      for (k = 0; k < M; k++) den[k] += cells[t] * (mine[k] + mine[mir[k]]) / 2;
    }

    var keys = [], score = [], total = [], thr = 0;
    function prune() {
      var sorted = Float64Array.from(score).sort(), cut = sorted[sorted.length - N], spare = N, m = 0, n;
      for (n = 0; n < score.length; n++) if (score[n] > cut) spare--;
      for (n = 0; n < score.length; n++) {
        if (score[n] > cut || (score[n] === cut && spare-- > 0)) { keys[m] = keys[n]; score[m] = score[n]; total[m] = total[n]; m++; }
      }
      keys.length = score.length = total.length = m; thr = cut;
    }
    var overlap = [new Float64Array(T), new Float64Array(T)], hu = new Float64Array(d);
    for (a = 0; a < T; a++) {
      if (!G.sign[a]) continue;
      overlap[0].fill(0); overlap[1].fill(0);
      for (j = out.at[a]; j < out.at[a + 1]; j++) {
        k = out.where[j];
        var od = out.v[j] / Math.max(den[k], 1);
        for (x = 0; x < 2; x++) {
          var list = col[x ? mir[k] : k], acc = overlap[x];
          for (i = 0; i < list.length; i += 2) acc[list[i]] += od * list[i + 1];
        }
      }
      var l = cnt[2 * a], r = cnt[2 * a + 1];
      for (x = 0; x < 2; x++) {
        var ov = overlap[x], g = flat ? G.head.flat : G.g[x];
        for (k = 0; k < d; k++) hu[k] = x ? G.U[a * d + k] * G.h[k] : G.U[a * d + k];
        for (b = 0; b < T; b++) {
          if (ov[b] === 0) continue;
          var size = x ? l * cnt[2 * b + 1] + r * cnt[2 * b] : l * cnt[2 * b] + r * cnt[2 * b + 1];
          if (!size) continue;
          var z = g;
          if (!flat) {
            z += G.s[a] + G.r[b];
            for (k = 0, i = b * d; k < d; k++, i++) z += hu[k] * G.V[i];
          }
          var syn = Math.exp(z > 12 ? 12 : z < -30 ? -30 : z) * ov[b] * size, st = syn / Math.max(cells[b], 1);
          if (st > thr) { keys.push((a * T + b) * 2 + x); score.push(st); total.push(syn); }
        }
      }
      if (score.length > 3 * N) prune();
    }
    if (score.length > N) prune();

    // synapses per possible pair -> share of pairs connected (p) and synapses per connection (w)
    var curve = G.head.curve;
    function perConnection(m) {
      var v = Math.log2(m), n = curve.length;
      if (v <= curve[0][0]) return curve[0][1];
      if (v >= curve[n - 1][0]) return curve[n - 1][1];
      var q = 1;
      while (curve[q][0] < v) q++;
      return curve[q - 1][1] + (curve[q][1] - curve[q - 1][1]) * (v - curve[q - 1][0]) / (curve[q][0] - curve[q - 1][0]);
    }
    var R = keys.length, order = new Uint32Array(R);
    for (i = 0; i < R; i++) order[i] = i;
    order.sort(function (p, q) { return keys[p] - keys[q]; });
    var key = new Float64Array(R), pc = new Uint8Array(R), wc = new Uint8Array(R);
    for (i = 0; i < R; i++) {
      var at = order[i], id = keys[at], side = id % 2, ab = (id - side) / 2;
      a = Math.floor(ab / T); b = ab - a * T;
      var sz = side ? cnt[2 * a] * cnt[2 * b + 1] + cnt[2 * a + 1] * cnt[2 * b] : cnt[2 * a] * cnt[2 * b] + cnt[2 * a + 1] * cnt[2 * b + 1];
      var mean = total[at] * gain / sz, w = Math.max(perConnection(mean), mean), p = Math.min(mean / w, 1);
      key[i] = id;
      pc[i] = Math.max(0, Math.min(255, Math.round(-2 * Math.log2(p))));
      wc[i] = Math.max(0, Math.min(255, Math.round(2 * Math.log2(w / 5))));
    }
    return { head: { cuts: [R], groups: G.head.groups }, T: T, n: G.n, cnt: cnt, sign: G.sign, other: G.other,
      blocks: [{ key: key, pc: pc, wc: wc }], map: null, start: G.start };
  }

  var API = { decode: decode, expand: expand };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.GrowFlyGenes = API;
})(typeof self !== 'undefined' ? self : this);
