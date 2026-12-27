/* Reward hacking is a perpetual motion machine: the maths.
 * A small deterministic maze, a hint reward, value iteration, the least-squares
 * split of the hint, and a tabular Q-learner. No DOM here, so Node can load it too.
 */
(function (root) {
  'use strict';
  var N = 10, S = N * N, START = 0, GOAL = S - 1;

  function rng(seed) { // mulberry32
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // moves[s] = open neighbours of s, in the order up, down, left, right. Bumping a wall is not a move.
  function graph(walls) {
    var moves = [], s, i;
    for (s = 0; s < S; s++) {
      var r = Math.floor(s / N), c = s % N, m = [];
      if (!walls[s] && s !== GOAL) {
        if (r > 0 && !walls[s - N]) m.push(s - N);
        if (r < N - 1 && !walls[s + N]) m.push(s + N);
        if (c > 0 && !walls[s - 1]) m.push(s - 1);
        if (c < N - 1 && !walls[s + 1]) m.push(s + 1);
      }
      moves.push(m);
    }
    // steps to the goal, by breadth-first search (moves are reversible away from the goal)
    var dist = new Array(S).fill(Infinity), q = [GOAL];
    dist[GOAL] = 0;
    for (i = 0; i < q.length; i++) {
      s = q[i];
      [s - N, s + N, s % N ? s - 1 : -1, s % N < N - 1 ? s + 1 : -1].forEach(function (p) {
        if (p >= 0 && p < S && !walls[p] && dist[p] === Infinity) { dist[p] = dist[s] + 1; q.push(p); }
      });
    }
    return { walls: walls, moves: moves, dist: dist };
  }

  function maze(seed, density) {
    var R = rng(seed);
    for (;;) {
      var w = [];
      for (var s = 0; s < S; s++) w.push(R() < density);
      w[START] = w[GOAL] = false;
      var g = graph(w);
      if (g.dist[START] < Infinity) return g;
    }
  }

  function far(s) { return 2 * (N - 1) - Math.floor(s / N) - s % N; } // straight-line steps to the goal

  // Rewards are stored like moves: H[s][k] is what the k-th move out of s pays.
  function perMove(g, f) { return g.moves.map(function (m, s) { return m.map(function (t) { return f(s, t); }); }); }
  function prize(g) { return perMove(g, function (s, t) { return t === GOAL ? 1 : 0; }); }
  function closer(g, b) { return perMove(g, function (s, t) { return far(t) < far(s) ? b : 0; }); }
  function add(A, B) { return A.map(function (r, s) { return r.map(function (x, k) { return x + B[s][k]; }); }); }
  function sub(A, B) { return A.map(function (r, s) { return r.map(function (x, k) { return x - B[s][k]; }); }); }
  function shaped(g, phi, gamma) { // the safe form
    return perMove(g, function (s, t) { return gamma * phi[t] - phi[s]; });
  }

  function solve(g, R, gamma) { // value iteration
    var V = new Float64Array(S), order = [], s, k, sweeps = 0;
    for (s = 0; s < S; s++) if (g.moves[s].length) order.push(s);
    for (; sweeps < 100000; sweeps++) {
      var change = 0, size = 1;
      for (var i = 0; i < order.length; i++) {
        s = order[i];
        var m = g.moves[s], r = R[s], best = -Infinity;
        for (k = 0; k < m.length; k++) { var q = r[k] + gamma * V[m[k]]; if (q > best) best = q; }
        var d = Math.abs(best - V[s]);
        if (d > change) change = d;
        if (Math.abs(best) > size) size = Math.abs(best);
        V[s] = best;
      }
      if (change < 1e-13 * size) break;
    }
    return { V: V, sweeps: sweeps };
  }

  // Follow the best moves from s. Ends at the goal or on the first cell seen twice.
  function follow(g, R, gamma, V, s) {
    var path = [s], seen = {};
    seen[s] = 0;
    while (s !== GOAL) {
      var m = g.moves[s], best = -Infinity, to = -1;
      for (var k = 0; k < m.length; k++) {
        var q = R[s][k] + gamma * V[m[k]];
        if (to < 0 || q > best + 1e-10 * Math.max(1, Math.abs(best))) { best = q; to = m[k]; }
      }
      if (to < 0) return { path: path, loop: [s] };
      s = to;
      if (seen[s] !== undefined) return { path: path, loop: path.slice(seen[s]) };
      seen[s] = path.length;
      path.push(s);
    }
    return { path: path, loop: null };
  }

  // Least squares: the Phi (zero at the goal) for which gamma*Phi(t) - Phi(s) is closest to H.
  // Normal equations and Cholesky. The matrix has full rank for gamma < 1.
  function split(g, H, gamma) {
    var idx = new Array(S).fill(-1), ids = [], s, i, j, k;
    for (s = 0; s < S; s++) if (s !== GOAL && g.dist[s] < Infinity && g.moves[s].length) { idx[s] = ids.length; ids.push(s); }
    var n = ids.length, A = [], y = new Float64Array(n);
    for (i = 0; i < n; i++) A.push(new Float64Array(n));
    ids.forEach(function (s, i) {
      g.moves[s].forEach(function (t, k) {
        var h = H[s][k], j = idx[t];
        A[i][i] += 1; y[i] -= h;
        if (j >= 0) { A[j][j] += gamma * gamma; A[i][j] -= gamma; A[j][i] -= gamma; y[j] += gamma * h; }
      });
    });
    for (j = 0; j < n; j++) for (i = j; i < n; i++) {
      var x = A[i][j];
      for (k = 0; k < j; k++) x -= A[i][k] * A[j][k];
      A[i][j] = i === j ? Math.sqrt(x) : x / A[j][j];
    }
    for (i = 0; i < n; i++) { for (k = 0; k < i; k++) y[i] -= A[i][k] * y[k]; y[i] /= A[i][i]; }
    for (i = n - 1; i >= 0; i--) { for (k = i + 1; k < n; k++) y[i] -= A[k][i] * y[k]; y[i] /= A[i][i]; }
    var phi = new Array(S).fill(0);
    // Rounded to nine places: any Phi gives an exactly safe hint, and results no longer hang on the last bit.
    ids.forEach(function (s, i) { phi[s] = Math.round(y[i] * 1e9) / 1e9; });
    var F = shaped(g, phi, gamma);
    // cells the goal cannot be reached from take no part
    var C = perMove(g, function () { return 0; });
    ids.forEach(function (s) { C[s] = H[s].map(function (h, k) { return h - F[s][k]; }); });
    var all = 0, left = 0;
    ids.forEach(function (s) { H[s].forEach(function (h, k) { all += h * h; left += C[s][k] * C[s][k]; }); });
    return { phi: phi, F: F, C: C, loopShare: all ? left / all : 0 };
  }

  // Discounted total of reward R along path; if loop is given it is then repeated for ever.
  function total(g, R, gamma, path, loop) {
    function run(p) {
      var sum = 0, d = 1;
      for (var i = 0; i + 1 < p.length; i++) { sum += d * R[p[i]][g.moves[p[i]].indexOf(p[i + 1])]; d *= gamma; }
      return [sum, d];
    }
    var a = run(path);
    if (!loop) return a[0];
    var b = run(loop); // loop is written with its first cell repeated at the end
    return a[0] + a[1] * b[0] / (1 - b[1]);
  }

  // Tabular Q-learning, one long run, back to the start after each win. Every 100 steps we ask:
  // does the greedy policy get from the start to the goal? Returns the first step at which it does.
  function learn(g, R, gamma, seed, cap, Q0) {
    var U = rng(seed), Q = g.moves.map(function (m, s) { return m.map(function () { return Q0 ? Q0[s] : 0; }); });
    function pick(s) { // greedy, ties broken at random
      var q = Q[s], best = -Infinity, n = 0, k, a = 0;
      for (k = 0; k < q.length; k++) {
        if (q[k] > best) { best = q[k]; n = 1; a = k; } else if (q[k] === best && U() * ++n < 1) a = k;
      }
      return a;
    }
    function arrives() {
      var s = START;
      for (var t = 0; t < S; t++) {
        if (s === GOAL) return true;
        var q = Q[s], a = 0;
        for (var k = 1; k < q.length; k++) if (q[k] > q[a]) a = k;
        s = g.moves[s][a];
      }
      return s === GOAL;
    }
    var s = START;
    for (var n = 1; n <= cap; n++) {
      var a = U() < 0.1 ? Math.floor(U() * Q[s].length) : pick(s), t = g.moves[s][a];
      var next = t === GOAL ? 0 : Math.max.apply(null, Q[t]);
      Q[s][a] += 0.5 * (R[s][a] + gamma * next - Q[s][a]);
      s = t === GOAL ? START : t;
      if (n % 100 === 0 && arrives()) return n;
    }
    return Infinity;
  }

  var api = { N: N, S: S, START: START, GOAL: GOAL, rng: rng, graph: graph, maze: maze, far: far, perMove: perMove,
    prize: prize, closer: closer, add: add, sub: sub, shaped: shaped, solve: solve, follow: follow, split: split, total: total, learn: learn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PerpetualCore = api;
})(typeof self !== 'undefined' ? self : this);
