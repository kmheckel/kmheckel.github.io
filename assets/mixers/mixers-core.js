/* Matrix-mixer bench: the numerical core.
 * Every number on the page is computed here from real GPT-2 queries, keys and
 * values (see _tools/extract_mixers.py). Works in the browser (window.MXCore)
 * and in Node (module.exports) so the figures quoted in the post can be checked.
 */
(function (root) {
  'use strict';

  // ------------------------------------------------------------ data helpers
  function unpack(p) {
    var bin = typeof atob === 'function' ? atob(p.b64) : Buffer.from(p.b64, 'base64').toString('binary');
    var n = bin.length / 2, out = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      var v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
      if (v > 32767) v -= 65536;
      out[i] = v * p.scale;
    }
    var rows = [], c = p.shape[1];
    for (var r = 0; r < p.shape[0]; r++) rows.push(out.subarray(r * c, (r + 1) * c));
    return rows;
  }

  function zeros(n, m) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(new Float64Array(m));
    return a;
  }
  function dot(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

  // --------------------------------------------------------------- numerics
  // KIVI-style: keys per channel, values per token, asymmetric min-max, with
  // one scale per group (16 tokens for keys, 32 channels for values).
  // 1.58 bits means ternary {-1, 0, +1} times an absmean scale (BitNet b1.58).
  var KEY_GROUP = 16, VALUE_GROUP = 32;
  function quantRows(X, bits) {            // values: per token, groups of channels
    if (bits >= 16) return X;
    return X.map(function (row) {
      var out = new Float64Array(row.length);
      for (var c0 = 0; c0 < row.length; c0 += VALUE_GROUP) {
        var q = quantVec(row.subarray(c0, c0 + VALUE_GROUP), bits);
        out.set(q, c0);
      }
      return out;
    });
  }
  function quantCols(X, bits) {            // keys: per channel, groups of tokens
    if (bits >= 16) return X;
    var n = X.length, d = X[0].length, out = zeros(n, d);
    for (var t0 = 0; t0 < n; t0 += KEY_GROUP) {
      var t1 = Math.min(n, t0 + KEY_GROUP), col = new Float64Array(t1 - t0);
      for (var c = 0; c < d; c++) {
        for (var i = t0; i < t1; i++) col[i - t0] = X[i][c];
        var q = quantVec(col, bits);
        for (i = t0; i < t1; i++) out[i][c] = q[i - t0];
      }
    }
    return out;
  }
  function quantVec(x, bits) {
    var n = x.length, out = new Float64Array(n), i;
    if (bits < 2) {                        // ternary, absmean scale
      var g = 0;
      for (i = 0; i < n; i++) g += Math.abs(x[i]);
      g = g / n + 1e-8;
      for (i = 0; i < n; i++) out[i] = g * Math.max(-1, Math.min(1, Math.round(x[i] / g)));
      return out;
    }
    var lo = Infinity, hi = -Infinity;
    for (i = 0; i < n; i++) { if (x[i] < lo) lo = x[i]; if (x[i] > hi) hi = x[i]; }
    var levels = Math.pow(2, bits) - 1, s = (hi - lo) / levels || 1;
    for (i = 0; i < n; i++) out[i] = lo + Math.round((x[i] - lo) / s) * s;
    return out;
  }

  // ------------------------------------------------------- sequence levers
  // Each returns {keep: bool[L] rows that still exist, allow(i) -> weights per
  // original key column before softmax normalisation}. We express every edit
  // as "which keys can query i see, and with what extra logit".

  function surprisalOrder(surprisal) {
    var idx = [];
    for (var i = 1; i < surprisal.length; i++) idx.push(i);
    idx.sort(function (a, b) { return surprisal[b] - surprisal[a]; });
    return idx;                            // most surprising first
  }

  function rowSoftmax(logits, cols, bias) {
    var m = -Infinity, k, w = new Float64Array(logits.length);
    for (k = 0; k < cols.length; k++) m = Math.max(m, logits[cols[k]] + (bias ? bias[k] : 0));
    var s = 0;
    for (k = 0; k < cols.length; k++) { var e = Math.exp(logits[cols[k]] + (bias ? bias[k] : 0) - m); w[cols[k]] = e; s += e; }
    for (k = 0; k < cols.length; k++) w[cols[k]] /= s;
    return w;
  }

  // Build the mixing matrix after the sequence lever. Returns
  // {M: rows (null for removed rows), keep, entries: cache size at the end}.
  function sequenceStage(S, ctx, seq) {
    var L = S.length, keep = new Array(L).fill(true), M = new Array(L), i, j;
    var cols = function (i) { var c = []; for (var j = 0; j <= i; j++) c.push(j); return c; };
    var entries = L;

    if (seq.mode === 'compress') {
      var n = Math.max(2, Math.round(seq.keep * L));
      var order = surprisalOrder(ctx.surprisal).slice(0, n - 1);
      keep.fill(false); keep[0] = true;
      order.forEach(function (t) { keep[t] = true; });
      for (i = 0; i < L; i++) {
        if (!keep[i]) { M[i] = null; continue; }
        var c = [];
        for (j = 0; j <= i; j++) if (keep[j]) c.push(j);
        M[i] = rowSoftmax(S[i], c);
      }
      entries = n;
    } else if (seq.mode === 'stream') {
      for (i = 0; i < L; i++) {
        var c2 = [];
        for (j = 0; j <= i; j++) if (j < seq.sink || i - j < seq.window) c2.push(j);
        M[i] = rowSoftmax(S[i], c2);
      }
      entries = Math.min(L, seq.sink + seq.window);
    } else if (seq.mode === 'h2o') {
      var budget = Math.max(2, Math.round(seq.budget * L));
      var recent = Math.max(1, Math.floor(budget / 2));
      var cache = [], acc = new Float64Array(L);
      for (i = 0; i < L; i++) {
        cache.push(i);
        var w = rowSoftmax(S[i], cache);
        M[i] = w;
        cache.forEach(function (j) { acc[j] += w[j]; });
        while (cache.length > budget) {     // evict the lightest non-recent key
          var worst = -1, best = Infinity;
          for (var k = 0; k < cache.length; k++) {
            var jj = cache[k];
            if (jj > i - recent && cache.length > recent) continue;
            if (acc[jj] < best) { best = acc[jj]; worst = k; }
          }
          if (worst < 0) worst = 0;
          cache.splice(worst, 1);
        }
      }
      entries = Math.min(L, budget);
    } else if (seq.mode === 'merge') {
      // Merge the most similar adjacent key pairs (cosine), never the first token.
      var K = ctx.K, sims = [];
      for (j = 1; j < L - 1; j++) {
        var s = dot(K[j], K[j + 1]) / Math.sqrt(dot(K[j], K[j]) * dot(K[j + 1], K[j + 1]));
        sims.push([s, j]);
      }
      sims.sort(function (a, b) { return b[0] - a[0]; });
      var want = Math.round(seq.merge * L), used = new Array(L).fill(false), pairs = [];
      for (var p = 0; p < sims.length && pairs.length < want; p++) {
        var a = sims[p][1];
        if (used[a] || used[a + 1]) continue;
        used[a] = used[a + 1] = true; pairs.push(a);
      }
      var mergedAt = new Array(L).fill(-1);
      pairs.forEach(function (a) { mergedAt[a] = a; });
      var Km = {}, Vm = {};
      pairs.forEach(function (a) {
        Km[a] = ctx.K[a].map(function (x, c) { return (x + ctx.K[a + 1][c]) / 2; });
      });
      for (i = 0; i < L; i++) {
        // entries visible to query i: merged pairs fully in the past, else originals
        var logit = [], groups = [];
        for (j = 0; j <= i; j++) {
          if (mergedAt[j] === j && j + 1 <= i) {
            logit.push(dot(ctx.Q[i], Km[j]) * ctx.scale + Math.log(2));  // proportional attention
            groups.push([j, j + 1]); j++;
          } else {
            logit.push(S[i][j]); groups.push([j]);
          }
        }
        var mx = Math.max.apply(null, logit), tot = 0, e = logit.map(function (x) { var v = Math.exp(x - mx); tot += v; return v; });
        var row = new Float64Array(L);
        groups.forEach(function (g, gi) { g.forEach(function (jj) { row[jj] = e[gi] / tot / g.length; }); });
        M[i] = row;
      }
      ctx.mergedPairs = pairs;
      entries = L - pairs.length;
    } else {
      for (i = 0; i < L; i++) M[i] = rowSoftmax(S[i], cols(i));
    }
    return { M: M, keep: keep, entries: entries };
  }

  // ------------------------------------------------------ structure levers
  function solveSPD(A, b) {               // small Cholesky solve, A is r x r
    var r = b.length, Lm = zeros(r, r), i, j, k;
    for (i = 0; i < r; i++) {
      for (j = 0; j <= i; j++) {
        var s = A[i][j];
        for (k = 0; k < j; k++) s -= Lm[i][k] * Lm[j][k];
        Lm[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / Lm[j][j];
      }
    }
    var y = new Float64Array(r), x = new Float64Array(r);
    for (i = 0; i < r; i++) { var t = b[i]; for (k = 0; k < i; k++) t -= Lm[i][k] * y[k]; y[i] = t / Lm[i][i]; }
    for (i = r - 1; i >= 0; i--) { var u = y[i]; for (k = i + 1; k < r; k++) u -= Lm[k][i] * x[k]; x[i] = u / Lm[i][i]; }
    return x;
  }

  // Best fit of a causal matrix T (n x n, lower triangle) by mask * D * (U V^T),
  // with D[i][j] = gamma^(i-j). Alternating least squares, deterministic start.
  function fitMaskedLowRank(T, r, gamma, iters) {
    var n = T.length, i, j, a, b;
    var U = zeros(n, r), V = zeros(n, r), seed = 1;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
    for (i = 0; i < n; i++) for (a = 0; a < r; a++) { U[i][a] = rnd() * 0.1; V[i][a] = rnd() * 0.1 + (a === 0 ? 0.3 : 0); }
    var pw = new Float64Array(n);
    for (i = 0; i < n; i++) pw[i] = Math.pow(gamma, i);
    var lam = 1e-6;
    for (var it = 0; it < iters; it++) {
      for (var side = 0; side < 2; side++) {
        var X = side === 0 ? U : V, Y = side === 0 ? V : U;
        for (i = 0; i < n; i++) {
          var A = zeros(r, r), rhs = new Float64Array(r);
          var lo = side === 0 ? 0 : i, hi = side === 0 ? i : n - 1;
          for (j = lo; j <= hi; j++) {
            var row = side === 0 ? i : j, col = side === 0 ? j : i;
            var d = pw[row - col], t = T[row][col], y = Y[j];
            for (a = 0; a < r; a++) {
              rhs[a] += d * t * y[a];
              for (b = 0; b <= a; b++) A[a][b] += d * d * y[a] * y[b];
            }
          }
          for (a = 0; a < r; a++) { A[a][a] += lam; for (b = 0; b < a; b++) A[b][a] = A[a][b]; }
          X[i] = solveSPD(A, rhs);
        }
      }
    }
    var out = zeros(n, n);
    for (i = 0; i < n; i++) for (j = 0; j <= i; j++) out[i][j] = pw[i - j] * dot(U[i], V[j]);
    return out;
  }

  function fitToeplitz(T) {
    var n = T.length, t = new Float64Array(n), c = new Float64Array(n), i, j;
    for (i = 0; i < n; i++) for (j = 0; j <= i; j++) { t[i - j] += T[i][j]; c[i - j]++; }
    var out = zeros(n, n);
    for (i = 0; i < n; i++) for (j = 0; j <= i; j++) out[i][j] = t[i - j] / c[i - j];
    return out;
  }

  var GAMMAS = [1, 0.98, 0.95, 0.9, 0.8, 0.65, 0.45];

  // Apply the structure lever to the kept sub-matrix (in compressed order).
  function structureStage(stage, S, st) {
    var L = stage.M.length, idx = [];
    for (var i = 0; i < L; i++) if (stage.keep[i]) idx.push(i);
    var n = idx.length, info = {};
    if (st.mode === 'dense') return { M: stage.M, info: info };

    var out = new Array(L).fill(null), a, b;
    if (st.mode === 'window') {
      for (a = 0; a < n; a++) {
        var row = stage.M[idx[a]], w = new Float64Array(L), s = 0;
        for (b = Math.max(0, a - st.w + 1); b <= a; b++) { w[idx[b]] = row[idx[b]]; s += row[idx[b]]; }
        if (s > 0) for (b = 0; b < L; b++) w[b] /= s;
        else w[idx[a]] = 1;                // nothing survives: attend to self
        out[idx[a]] = w;
      }
      return { M: out, info: info };
    }
    var T = zeros(n, n);
    for (a = 0; a < n; a++) for (b = 0; b <= a; b++) T[a][b] = stage.M[idx[a]][idx[b]];
    var F;
    if (st.mode === 'toeplitz') F = fitToeplitz(T);
    else if (st.mode === 'lowrank') F = fitMaskedLowRank(T, st.r, 1, st.iters || 18);
    else if (st.mode === 'decay') {
      var best = null;
      GAMMAS.forEach(function (g) {
        var cand = fitMaskedLowRank(T, st.r, g, st.iters || 14), e = 0;
        for (var x = 0; x < n; x++) for (var y = 0; y <= x; y++) e += Math.pow(cand[x][y] - T[x][y], 2);
        if (!best || e < best.e) best = { e: e, F: cand, g: g };
      });
      F = best.F; info.gamma = best.g;
    }
    for (a = 0; a < n; a++) {
      var r2 = new Float64Array(L);
      for (b = 0; b <= a; b++) r2[idx[b]] = F[a][b];
      out[idx[a]] = r2;
    }
    return { M: out, info: info };
  }

  // ---------------------------------------------------------------- the run
  function prepare(head, surprisal) {
    var Q = unpack(head.q), K = unpack(head.k), V = unpack(head.v);
    var scale = 1 / Math.sqrt(Q[0].length);
    var ref = run({ Q: Q, K: K, V: V, scale: scale, surprisal: surprisal },
      { seq: { mode: 'none' }, struct: { mode: 'dense' }, bits: 16 }, null);
    return { Q: Q, K: K, V: V, scale: scale, surprisal: surprisal, ref: ref };
  }

  function logitsOf(Q, K, scale) {
    return Q.map(function (q, i) {
      var row = new Float64Array(Q.length).fill(-Infinity);
      for (var j = 0; j <= i; j++) row[j] = dot(q, K[j]) * scale;
      return row;
    });
  }

  function run(H, cfg, ref) {
    var L = H.Q.length, d = H.V[0].length, bits = cfg.bits;
    var K, V;
    if (bits < 16 && cfg.keepSink) {       // the first (sink) token stays exact, the rest is quantized
      K = [H.K[0]].concat(quantCols(H.K.slice(1), bits));
      V = [H.V[0]].concat(quantRows(H.V.slice(1), bits));
    } else {
      K = quantCols(H.K, bits); V = quantRows(H.V, bits);
    }
    var S = logitsOf(H.Q, K, H.scale);
    var ctx = { K: K, Q: H.Q, scale: H.scale, surprisal: H.surprisal };
    var seq = sequenceStage(S, ctx, cfg.seq);
    var st = structureStage(seq, S, cfg.struct);
    var M = st.M, Y = new Array(L), i, j, c;
    for (i = 0; i < L; i++) {
      if (!M[i]) { Y[i] = null; continue; }
      var y = new Float64Array(d);
      for (j = 0; j <= i; j++) { var m = M[i][j]; if (m) for (c = 0; c < d; c++) y[c] += m * V[j][c]; }
      Y[i] = y;
    }
    var res = { M: M, Y: Y, V: V, keep: seq.keep, entries: seq.entries, info: st.info, merged: ctx.mergedPairs || [] };
    if (!ref) return res;

    // error over the rows that still exist
    var num = 0, den = 0, rowErr = new Array(L);
    for (i = 0; i < L; i++) {
      if (!Y[i]) { rowErr[i] = null; continue; }
      var e = 0, r = 0;
      for (c = 0; c < d; c++) { e += Math.pow(Y[i][c] - ref.Y[i][c], 2); r += Math.pow(ref.Y[i][c], 2); }
      num += e; den += r; rowErr[i] = Math.sqrt(e / (r || 1));
    }
    res.err = Math.sqrt(num / den);
    res.rowErr = rowErr;

    // memory: cache or state, relative to a full 16-bit KV cache of L tokens
    var sm = cfg.struct.mode, n = seq.entries, words;
    if (sm === 'dense') words = 2 * n * d;
    else if (sm === 'window') words = 2 * Math.min(n, cfg.struct.w) * d;
    else if (sm === 'toeplitz') words = n * d;            // keep past values, no keys
    else words = cfg.struct.r * d;                         // recurrent state r x d
    var bitsUsed = sm === 'dense' || sm === 'window' ? bits : 16;  // fits store a float state
    res.memBits = words * bitsUsed;
    if (cfg.keepSink && bits < 16 && bitsUsed === bits) res.memBits += 2 * d * (16 - bits);
    res.memRatio = res.memBits / (2 * L * d * 16);

    // cost of producing the next token's output (last row)
    var li = L - 1;
    while (li > 0 && !M[li]) li--;          // the last row that still exists
    var last = M[li], nnz = 0;
    if (last) for (j = 0; j < L; j++) if (last[j]) nnz++;
    var mult, add;
    if (sm === 'lowrank' || sm === 'decay') { mult = 2 * cfg.struct.r * d + (sm === 'decay' ? cfg.struct.r * d : 0); add = 2 * cfg.struct.r * d; }
    else if (sm === 'toeplitz') { mult = nnz * d; add = nnz * d; }
    else if (bits < 2) { mult = 2 * nnz; add = 2 * nnz * d; }   // ternary K and V: signs, one scale each
    else { mult = 2 * nnz * d; add = 2 * nnz * d; }
    res.mult = mult; res.add = add;
    return res;
  }

  var api = { unpack: unpack, prepare: prepare, run: run, quantVec: quantVec, GAMMAS: GAMMAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MXCore = api;
})(this);
