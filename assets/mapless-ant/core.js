/* The ant that is never anywhere: the model itself, with no drawing code.
 * Shared by the figures, their worker and _tools/mapless-ant.js, so all three run the same ant.
 *
 * World: grass blades (triangles) on flat ground. The ant sees one thing, the skyline: how high the
 * grass reaches at each of 360 compass degrees. Training stores egocentric skylines along one walk.
 * Afterwards the ant turns on the spot, faces the heading that looks most familiar and steps 10 cm.
 */
(function (root) {
  'use strict';
  var D = Math.PI / 180, STEP = 0.1, HOME = 0.3, SCAN = 3, LOST = 3;

  function rng(seed) { // mulberry32
    var a = (seed * 2654435761) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); }

  // 150 plants in an 18 m x 10 m field. key decides the order in which plants are pulled.
  function makePlants(seed) {
    var r = rng(seed), out = [];
    for (var i = 0; i < 150; i++) {
      out.push({ x: -4 + 18 * r(), y: -5 + 10 * r(), w: 0.05 + 0.25 * r(), h: 0.2 + r(), key: r() });
    }
    return out;
  }
  function sinRoute(seed) { // a winding 10 m route, feeder at x = 0, nest at x = 10
    var r = rng(seed + 50021), s = function () { return r() < 0.5 ? -1 : 1; };
    var a = (0.5 + 0.7 * r()) * s(), b = (0.3 + 0.3 * r()) * s(), pts = [];
    for (var i = 0; i <= 1000; i++) {
      var x = i / 100;
      pts.push([x, a * Math.sin(Math.PI * x / 10) + b * Math.sin(2 * Math.PI * x / 10)]);
    }
    return resample(pts);
  }
  function resample(pts) { // one point every 10 cm
    var out = [pts[0].slice()], need = STEP;
    for (var i = 1; i < pts.length; i++) {
      var ax = pts[i - 1][0], ay = pts[i - 1][1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, L = Math.hypot(dx, dy), at = 0;
      while (L - at >= need) { at += need; out.push([ax + dx * at / L, ay + dy * at / L]); need = STEP; }
      need -= L - at;
    }
    return out;
  }
  function smooth(pts, passes) {
    for (var k = 0; k < passes; k++) {
      pts = pts.map(function (p, i) {
        if (!i || i === pts.length - 1) return p;
        return [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4];
      });
    }
    return pts;
  }
  function routeDist(route, x, y) {
    var m = Infinity;
    for (var i = 0; i < route.length; i++) { var d = Math.hypot(route[i][0] - x, route[i][1] - y); if (d < m) m = d; }
    return m;
  }
  // Nothing grows within 35 cm of the path, so the ant never has to walk through a plant on it.
  function clearRoute(plants, route) {
    return plants.filter(function (p) { return routeDist(route, p.x, p.y) > 0.35 + p.w; });
  }
  function headings(route) {
    var h = [];
    for (var i = 0; i + 1 < route.length; i++) h.push(Math.round(Math.atan2(route[i + 1][1] - route[i][1], route[i + 1][0] - route[i][0]) / D));
    return h;
  }

  function skyline(plants, x, y) { // elevation (radians) of the grass at each compass degree
    var v = new Float64Array(360);
    for (var i = 0; i < plants.length; i++) {
      var p = plants[i], dx = p.x - x, dy = p.y - y, r = Math.hypot(dx, dy) + 1e-6;
      var el = Math.atan2(p.h, r), hw = Math.atan2(p.w, r) / D, c = Math.atan2(dy, dx) / D;
      for (var k = Math.ceil(c - hw - 0.5); k + 0.5 < c + hw; k++) {
        var e = el * (1 - Math.abs(k + 0.5 - c) / hw), j = ((k % 360) + 360) % 360;
        if (e > v[j]) v[j] = e;
      }
    }
    return v;
  }
  function blur(v, res) { // running mean over res degrees; one pixel is one entry
    var out = new Float64Array(360), s = 0, i;
    for (i = 0; i < res; i++) s += v[i];
    for (i = 0; i < 360; i++) { out[i] = s / res; s += v[(i + res) % 360] - v[i]; }
    return out;
  }
  function ego(b, res, h, out, at) { // the view when facing h, left edge = straight behind
    var n = 360 / res, j = (((h - 180) % 360) + 360) % 360;
    for (var k = 0; k < n; k++) { out[at + k] = b[j]; j += res; if (j >= 360) j -= 360; }
  }
  function look(plants, x, y, res) { return blur(skyline(plants, x, y), res); }

  // poses: [[x, y, heading], ...]. Exact memory keeps every view. With opt.cells it keeps none of
  // them: only one bit per cell of a sparse random code ("mushroom body").
  function learn(plants, poses, res, opt) {
    opt = opt || {};
    var n = 360 / res, M = new Float64Array(poses.length * n), i;
    for (i = 0; i < poses.length; i++) ego(look(plants, poses[i][0], poses[i][1], res), res, poses[i][2], M, i * n);
    var mem = { res: res, n: n, count: poses.length, views: M, cells: 0 };
    if (opt.cells) {
      var r = rng((opt.seed || 1) + 90001), nk = opt.cells, F = Math.min(10, n);
      mem.cells = nk; mem.active = nk / 100; mem.fan = F;
      mem.src = new Uint8Array(nk * F); mem.sgn = new Float64Array(nk * F);
      for (i = 0; i < nk; i++) {
        var pool = []; for (var q = 0; q < n; q++) pool.push(q);
        for (var f = 0; f < F; f++) { mem.src[i * F + f] = pool.splice(Math.floor(r() * pool.length), 1)[0]; mem.sgn[i * F + f] = r() < 0.5 ? -1 : 1; }
      }
      mem.syn = new Uint8Array(nk).fill(1);
      for (i = 0; i < poses.length; i++) code(mem, M, i * n).forEach(function (c) { mem.syn[c] = 0; });
      mem.used = 0; for (i = 0; i < nk; i++) mem.used += 1 - mem.syn[i];
    }
    return mem;
  }
  function kth(a, k) { // k-th smallest, by quickselect (scrambles a)
    var lo = 0, hi = a.length - 1;
    while (lo < hi) {
      var p = a[(lo + hi) >> 1], i = lo, j = hi;
      while (i <= j) {
        while (a[i] < p) i++;
        while (a[j] > p) j--;
        if (i <= j) { var t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
      }
      if (k <= j) hi = j; else if (k >= i) lo = i; else break;
    }
    return a[k];
  }
  function code(mem, V, at) { // the 1% most excited cells
    var n = mem.n, F = mem.fan, nk = mem.cells, src = mem.src, sgn = mem.sgn, m = 0, i, o = 0;
    var a = mem.drive || (mem.drive = new Float64Array(nk)), z = mem.spare || (mem.spare = new Float64Array(nk));
    for (i = 0; i < n; i++) m += V[at + i] / n;
    for (i = 0; i < nk; i++) {
      var s = 0;
      for (var e = o + F; o < e; o++) s += sgn[o] * (V[at + src[o]] - m);
      a[i] = z[i] = s;
    }
    var th = kth(z, nk - mem.active), out = [];
    for (i = 0; i < nk && out.length < mem.active; i++) if (a[i] >= th) out.push(i);
    return out;
  }
  function shuffle(mem, seed) { // really permutes the stored rows
    var r = rng(seed), n = mem.n, V = mem.views;
    for (var i = mem.count - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      for (var k = 0; k < n; k++) { var t = V[i * n + k]; V[i * n + k] = V[j * n + k]; V[j * n + k] = t; }
    }
  }

  // Turn on the spot. Returns the strangeness of each of the 120 headings and the winner.
  // Exact memory: RMS difference, in degrees, to the closest stored view.
  // Mushroom body: how many of the active cells still have an unused synapse, in percent.
  function scan(mem, b, h0) {
    var n = mem.n, K = 360 / SCAN, V = new Float64Array(n), f = new Float64Array(K), who = new Int32Array(K).fill(-1), best = 0;
    for (var k = 0; k < K; k++) {
      ego(b, mem.res, h0 - 180 + k * SCAN, V, 0);
      if (mem.cells) {
        var c = code(mem, V, 0), s = 0;
        for (var q = 0; q < c.length; q++) s += mem.syn[c[q]];
        f[k] = 100 * s / mem.active;
      } else {
        var m = Infinity, M = mem.views;
        for (var i = 0, o = 0; i < mem.count; i++, o += n) {
          var d = 0;
          for (var j = 0; j < n && d < m; j++) { var e = V[j] - M[o + j]; d += e * e; }
          if (d < m) { m = d; who[k] = i; }
        }
        f[k] = Math.sqrt(m / n) / D;
      }
      if (f[k] < f[best] - 1e-12 || (Math.abs(f[k] - f[best]) <= 1e-12 && Math.abs(k - K / 2) < Math.abs(best - K / 2))) best = k;
    }
    return { f: f, best: best, heading: h0 - 180 + best * SCAN, who: who[best] };
  }

  function setup(seed, o) { // one random world, one walk
    var route = sinRoute(seed), plants = clearRoute(makePlants(seed), route), H = headings(route);
    var res = 360 / (o.pixels || 36);
    var mem = learn(plants, H.map(function (h, i) { return [route[i][0], route[i][1], h]; }), res, { cells: o.cells, seed: seed });
    if (o.shuffle) shuffle(mem, seed + 7);
    if (o.pulled) plants = plants.filter(function (p) { return p.key >= o.pulled; });
    return { route: route, plants: plants, H: H, mem: mem, home: route[route.length - 1] };
  }
  function release(W, x, y, h, o) { // walk until home, lost or out of time
    o = o || {};
    var path = [[x, y]], max = o.max || 3 * W.route.length, r = o.jitter ? rng(o.jseed || 1) : null;
    for (var t = 0; t < max; t++) {
      h = scan(W.mem, look(W.plants, x, y, W.mem.res), h).heading;
      if (r) h = Math.round(h + o.jitter * gauss(r));
      x += STEP * Math.cos(h * D); y += STEP * Math.sin(h * D);
      path.push([x, y]);
      if (Math.hypot(x - W.home[0], y - W.home[1]) < HOME) return { home: true, path: path };
      if (!o.free && routeDist(W.route, x, y) > LOST) break;
    }
    return { home: false, path: path };
  }
  function startPose(W, o) { // o.at: fraction along the route; o.off: metres to its left
    var i = Math.round((o.at || 0) * (W.H.length - 1)), p = W.route[i], h = W.H[i] * D, d = o.off || 0;
    return [p[0] - d * Math.sin(h), p[1] + d * Math.cos(h), o.spin == null ? W.H[i] : o.spin];
  }
  function trial(seed, o) {
    var W = setup(seed, o), s = startPose(W, o);
    return release(W, s[0], s[1], s[2], { jitter: o.jitter, jseed: seed + 31 }).home;
  }

  // "Learning walk": n views within rad metres of the nest, every one of them facing the nest.
  function nestPoses(home, n, rad) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var th = 2 * Math.PI * i * 0.381966, r = rad * Math.sqrt((i + 0.5) / n);
      out.push([home[0] + r * Math.cos(th), home[1] + r * Math.sin(th), Math.round(th / D) + 180]);
    }
    return out;
  }

  // One patch of ground and four ways to fill the same kind of memory. Plants are cleared from every
  // path and from around the nest, so all four are compared on identical ground.
  function terrain(seed) {
    var route = sinRoute(seed), H = headings(route), home = route[route.length - 1], last = route.length - 1, plants = makePlants(seed);
    var walks = [0, -0.25, 0.25, -0.5, 0.5].map(function (d) { // side by side at the start, one nest at the end
      return d ? resample(route.map(function (p, i) {
        var h = H[Math.min(i, last - 1)] * D, k = d * (1 - i / last);
        return [p[0] - k * Math.sin(h), p[1] + k * Math.cos(h)];
      })) : route;
    });
    walks.forEach(function (w) { plants = clearRoute(plants, w); });
    plants = plants.filter(function (p) { return Math.hypot(p.x - home[0], p.y - home[1]) > 0.5 + p.w; });
    var poses = function (w) { return headings(w).map(function (h, i) { return [w[i][0], w[i][1], h]; }); };
    return {
      route: route, walks: walks, home: home, plants: plants,
      sets: { one: poses(walks[0]), five: [].concat.apply([], walks.map(poses)), nest100: nestPoses(home, 100, 2), nest300: nestPoses(home, 300, 2) }
    };
  }
  function drops(home, seed, n, rad) { // n random release poses within rad metres of the nest
    var r = rng(seed + 4000), out = [];
    for (var i = 0; i < n; i++) {
      var a = 2 * Math.PI * r(), q = rad * Math.sqrt(r());
      out.push([home[0] + q * Math.cos(a), home[1] + q * Math.sin(a), Math.floor(360 * r())]);
    }
    return out;
  }

  // The rows of the "many worlds" figure, in order.
  var ROWS = [
    { id: 'base', label: 'nothing changed', o: {} },
    { id: 'shuffle', label: 'memories shuffled', o: { shuffle: true } },
    { id: 'kidnap', label: 'carried back to 30% of the route', o: { at: 0.3, spin: 200 } },
    { id: 'jitter', label: 'steps wobble by 10°', o: { jitter: 10 } },
    { id: 'px12', label: '12 pixels', o: { pixels: 12 } },
    { id: 'px6', label: '6 pixels', o: { pixels: 6 } },
    { id: 'px4', label: '4 pixels', o: { pixels: 4 } },
    { id: 'off25', label: 'starts 25 cm to the side', o: { off: 0.25 } },
    { id: 'off50', label: 'starts 50 cm to the side', o: { off: 0.5 } },
    { id: 'off100', label: 'starts 1 m to the side', o: { off: 1 } },
    { id: 'pull10', label: '10% of plants pulled up', o: { pulled: 0.1 } },
    { id: 'pull30', label: '30% of plants pulled up', o: { pulled: 0.3 } },
    { id: 'mb4000', label: 'memory of 4,000 bits', o: { cells: 4000 } },
    { id: 'mb1000', label: 'memory of 1,000 bits', o: { cells: 1000 } }
  ];

  root.AntCore = {
    ROWS: ROWS, terrain: terrain, drops: drops,
    D: D, STEP: STEP, HOME: HOME, SCAN: SCAN, LOST: LOST, rng: rng, makePlants: makePlants, sinRoute: sinRoute, resample: resample,
    smooth: smooth, routeDist: routeDist, clearRoute: clearRoute, headings: headings, skyline: skyline, blur: blur, look: look, ego: ego,
    learn: learn, shuffle: shuffle, scan: scan, setup: setup, release: release, startPose: startPose, trial: trial, nestPoses: nestPoses
  };
})(typeof module !== 'undefined' ? module.exports : self);
