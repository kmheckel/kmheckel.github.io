/* The ant that is never anywhere: drawing and controls. The model is in core.js.
 * No libraries, no requests beyond this site's own files.
 */
(function () {
  'use strict';
  var A = window.AntCore, D = A.D, SEED = 10;
  var INK = '#eaeaea', DIM = '#a3a3a3', GREEN = '#b5e853', BLUE = '#6fb0ff', LOSTC = '#ff8a4c';
  var FONT = '13px Monaco, "Bitstream Vera Sans Mono", "Lucida Console", Terminal, monospace';
  var FONT12 = FONT.replace('13px', '12px');
  var X0 = -1.5, X1 = 11.5, Y1 = 2.75;
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var base = (document.querySelector('script[src*="mapless-ant.js"]') || {}).src || '';
  function worker() { return new Worker(base.replace(/mapless-ant\.js.*$/, 'worker.js')); }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function choices(box, items, get, set) {
    var bs = items.map(function (it) {
      var b = el('button', 'an-btn', it.label);
      b.type = 'button';
      b.addEventListener('click', function () { set(it.v); sync(); });
      box.appendChild(b);
      return b;
    });
    function sync() { bs.forEach(function (b, i) { b.setAttribute('aria-pressed', items[i].v === get() ? 'true' : 'false'); }); }
    sync();
    return sync;
  }
  function fit(c, h) { // size a canvas to its box at device resolution
    var w = Math.max(120, Math.floor(c.clientWidth)), k = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) {
      c.width = Math.round(w * k); c.height = Math.round(h * k); c.style.height = h + 'px';
    }
    var g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    g.w = w; g.h = h;
    return g;
  }
  function onScreen(node, fn) {
    if (!('IntersectionObserver' in window)) { fn(true); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { fn(e.isIntersecting); }); }, { threshold: 0.15 }).observe(node);
  }
  function turned(a) { a = (((a + 180) % 360) + 360) % 360 - 180; return a; }
  function side(a) { return Math.abs(a) < 2 ? 'straight ahead' : Math.round(Math.abs(a)) + '° to the ' + (a > 0 ? 'left' : 'right'); }

  // ----------------------------------------------------------- the field
  function frame(c) {
    var s = Math.max(120, Math.floor(c.clientWidth)) / (X1 - X0), g = fit(c, Math.round(s * 2 * Y1));
    g.s = s;
    g.X = function (x) { return (x - X0) * s; };
    g.Y = function (y) { return (Y1 - y) * s; };
    return g;
  }
  function world(c, e) {
    var b = c.getBoundingClientRect(), s = c.clientWidth / (X1 - X0);
    return [(e.clientX - b.left - c.clientLeft) / s + X0, Y1 - (e.clientY - b.top - c.clientTop) / s];
  }
  function drawPlants(g, plants, gone, rings) {
    plants.forEach(function (p, i) {
      var x = g.X(p.x), y = g.Y(p.y), r = Math.max(2, (0.05 + 0.11 * p.h) * g.s);
      if (gone && gone(p, i)) {
        g.strokeStyle = '#6a6a6a'; g.lineWidth = 1; g.beginPath();
        g.moveTo(x - 3, y - 3); g.lineTo(x + 3, y + 3); g.moveTo(x + 3, y - 3); g.lineTo(x - 3, y + 3); g.stroke();
      } else {
        g.fillStyle = 'rgba(96,128,62,' + (0.45 + 0.45 * p.h / 1.2) + ')';
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
      if (rings && rings.indexOf(i) >= 0) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 4, 0, 7); g.stroke(); }
    });
  }
  function line(g, pts, colour, width, dash) {
    if (pts.length < 2) return;
    g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash || []); g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(function (p, i) { if (i) g.lineTo(g.X(p[0]), g.Y(p[1])); else g.moveTo(g.X(p[0]), g.Y(p[1])); });
    g.stroke(); g.setLineDash([]);
  }
  function tag(g, text, x, y, colour) { // label with a black halo, kept inside the frame
    g.font = FONT; g.textAlign = 'left'; g.textBaseline = 'middle';
    var w = g.measureText(text).width;
    x = Math.min(Math.max(4, x), g.w - w - 4); y = Math.min(Math.max(10, y), g.h - 10);
    g.strokeStyle = '#050505'; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeText(text, x, y);
    g.fillStyle = colour; g.fillText(text, x, y);
  }
  function drawNest(g, p, r) {
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(g.X(p[0]), g.Y(p[1]), A.HOME * g.s, 0, 7); g.stroke();
    tag(g, 'nest', g.X(p[0]) - 16, g.Y(p[1]) + (g.Y(p[1]) + A.HOME * g.s > g.h - 22 ? -1 : 1) * (A.HOME * g.s + 12), '#fff');
  }
  function cross(g, p, c) {
    var x = g.X(p[0]), y = g.Y(p[1]);
    g.strokeStyle = c; g.lineWidth = 2; g.beginPath();
    g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); g.stroke();
  }

  // ------------------------------------------------- what the ant gets
  var TOP = 45; // degrees of elevation at the top of the strip
  function drawEye(g, fine, now, mem, labels) { // left on the left: pixels run from +180 down to -180
    var n = now.length, w = g.w, H = g.h - 18, i, X = function (a) { return w * (180 - a) / 360; }, Y = function (e) { return H - Math.min(1, e / D / TOP) * (H - 4); };
    if (fine) {
      g.fillStyle = '#1d2a12'; g.beginPath(); g.moveTo(w, H);
      for (i = 0; i < 360; i++) g.lineTo(X(i + 0.5 - 180), Y(fine[i]));
      g.lineTo(0, H); g.fill();
    }
    for (i = 0; i < n; i++) {
      var a = -180 + (i + 1) * 360 / n, x = X(a), bw = w / n;
      g.fillStyle = 'rgba(181,232,83,0.5)'; g.fillRect(x + 0.5, Y(now[i]), Math.max(1, bw - 1), H - Y(now[i]));
    }
    if (mem) {
      g.strokeStyle = BLUE; g.lineWidth = 2; g.beginPath();
      for (i = 0; i < n; i++) {
        var l = X(-180 + i * 360 / n), q = X(-180 + (i + 1) * 360 / n), y = Y(mem[i]);
        if (i) g.lineTo(l, y); else g.moveTo(l, y);
        g.lineTo(q, y);
      }
      g.stroke();
    }
    g.fillStyle = '#444'; g.fillRect(0, H, w, 1);
    axis(g, H + 12);
  }
  function axis(g, y) {
    g.font = FONT12; g.fillStyle = DIM; g.textBaseline = 'middle';
    [['left', 90], ['ahead', 0], ['right', -90]].forEach(function (t) { g.textAlign = 'center'; g.fillText(t[0], g.w * (180 - t[1]) / 360, y); });
    g.textAlign = 'left'; g.fillText('behind', 0, y);
    g.textAlign = 'right'; g.fillText('behind', g.w, y);
    g.textAlign = 'left';
  }

  // ============================================================= figure 1
  function initLab(fig) {
    var $ = function (s) { return fig.querySelector(s); };
    var field = $('.an-field'), eye = $('.an-eye'), turn = $('.an-turn'), memC = $('.an-mem'), status = $('.an-status');
    var bRun = $('.an-run'), pull = $('.an-pull'), pullOut = $('.an-pull-out'), bKeys = $('.an-keys');
    var S = { seed: SEED, pixels: 36, kind: 'exact', tool: 'carry', speed: 14 };
    var all, route, H, mem, gone, rings, ant, scan, view, phase = 'learn', learnt = 0, playing = false, visible = false, last = 0, acc = 0, drawing = null, spinN = 0, job = null, queued = false, drewAt = -1e9;

    choices($('.an-speeds'), [{ label: 'slow', v: 3 }, { label: 'normal', v: 14 }, { label: 'fast', v: 90 }], function () { return S.speed; }, function (v) { S.speed = v; });
    var syncTool = choices($('.an-tools'), [{ label: 'carry the ant there', v: 'carry' }, { label: 'pull a plant', v: 'pull' }, { label: 'draw a new route', v: 'draw' }],
      function () { return S.tool; }, function (v) {
        S.tool = v; field.classList.toggle('an-drawing', v === 'draw');
        if (v === 'draw') { play(false); say('Draw a line at least 3 m long, about a quarter of the width of the field. The ant will walk it once, and its end becomes the nest.'); }
      });
    var syncPix = choices($('.an-pixels'), [{ label: '36', v: 36 }, { label: '12', v: 12 }, { label: '6', v: 6 }, { label: '4', v: 4 }], function () { return S.pixels; }, function (v) { S.pixels = v; relearn(); });
    var syncKind = choices($('.an-kinds'), [{ label: 'every view, in order', v: 'exact' }, { label: 'every view, shuffled', v: 'shuffled' }, { label: '4,000 bits', v: 4000 }, { label: '1,000 bits', v: 1000 }],
      function () { return S.kind; }, function (v) { S.kind = v; relearn(); });

    function say(t) { status.textContent = t; }
    function poses() { return H.map(function (h, i) { return [route[i][0], route[i][1], h]; }); }
    function isGone(p, i) { return p.key < pull.value / 100 || gone[i]; }
    function standing() { return all.filter(function (p, i) { return !isGone(p, i); }); }
    function stopKeys() { if (job) { job.terminate(); job = null; } bKeys.textContent = 'Find plants it cannot lose'; bKeys.setAttribute('aria-pressed', 'false'); }

    function newRoute(r) {
      stopKeys();
      route = r; H = A.headings(route); all = A.clearRoute(A.makePlants(S.seed), route);
      gone = {}; rings = []; pull.value = 0; pullOut.textContent = '0%';
      $('.an-seed').textContent = 'world ' + S.seed;
      build(); learnt = 0;
      if (still) { learnt = H.length; toStart(); } else { phase = 'learn'; ant = { x: route[0][0], y: route[0][1], h: H[0], path: [route[0]] }; sense(); play(true); say('Training: the ant is led along the route once, storing a view every 10 cm.'); }
      draw();
    }
    function build() {
      mem = A.learn(all, poses(), 360 / S.pixels, { cells: typeof S.kind === 'number' ? S.kind : 0, seed: S.seed });
      if (S.kind === 'shuffled') A.shuffle(mem, S.seed + 7);
      $('.an-mem-h').textContent = mem.cells ? 'Everything it remembers: ' + mem.cells.toLocaleString('en') + ' bits' : 'Everything it remembers: ' + mem.count + ' views';
      $('.an-eye-h').textContent = mem.cells ? 'What the ant sees now' : 'What the ant sees now, and the memory it matches';
      $('.an-mem-note').textContent = mem.cells ?
        'One dot per synapse. Dark ones were switched off in training: ' + Math.round(100 * mem.used / mem.cells) + '% of them. The views themselves are gone.' :
        S.kind === 'shuffled' ? 'One row per view, now in random order. The blue marker is the closest match. It jumps about, and the ant’s path does not change.' :
          'One row per view, first at the top. Brighter means taller grass. The blue marker is the closest match. Nothing tells the ant to try the next row.';
    }
    function relearn() { stopKeys(); rings = []; build(); learnt = H.length; toStart(true); }
    function place(x, y, h, go, why) {
      ant = { x: x, y: y, h: h, path: [[x, y]] };
      phase = 'run'; learnt = H.length; ant.why = why || '';
      sense();
      if (go) play(true);
      draw(); report();
    }
    function toStart(go) { var p = A.startPose({ route: route, H: H }, {}); place(p[0], p[1], p[2], go); }
    function sense() {
      view = A.look(standing(), ant.x, ant.y, mem.res);
      scan = A.scan(mem, view, ant.h);
    }
    function step() {
      if (phase === 'learn') {
        learnt++;
        if (learnt >= H.length) { toStart(true); return; }
        ant.x = route[learnt][0]; ant.y = route[learnt][1]; ant.h = H[learnt]; sense();
        return;
      }
      if (phase !== 'run') return;
      ant.h = scan.heading;
      ant.x += A.STEP * Math.cos(ant.h * D); ant.y += A.STEP * Math.sin(ant.h * D);
      ant.path.push([ant.x, ant.y]);
      var home = route[route.length - 1];
      if (Math.hypot(ant.x - home[0], ant.y - home[1]) < A.HOME) phase = 'home';
      else if (A.routeDist(route, ant.x, ant.y) > A.LOST || ant.path.length > 3 * route.length) phase = 'lost';
      sense();
      if (phase !== 'run') play(false);
    }
    function report() {
      if (phase === 'learn') return;
      var n = ant.path.length - 1, how = (mem.cells ? (scan.f[scan.best] < 0.5 ? 'the view it chose looks completely familiar' : 'the view it chose looks only ' + Math.round(scan.f[scan.best]) + '% new to it') : 'it misses its closest memory by ' + scan.f[scan.best].toFixed(1) + '° per pixel');
      if (phase === 'home') say('Home after ' + n + ' steps. ' + (ant.why || '') + 'The ant does not know it has arrived: the figure stops it.');
      else if (phase === 'lost') say('Lost after ' + n + ' steps. ' + (ant.why || '') + (A.routeDist(route, ant.x, ant.y) > A.LOST ? 'It is more than 3 m from the route, ' : 'It ran out of time, ') + 'and ' + how + '.');
      else if (!playing) say(ant.why + 'Step ' + n + '. The best heading is ' + side(turned(scan.heading - ant.h)) + ', where ' + how + '.');
      else say(ant.why + 'Step ' + n + ': turn on the spot, face the most familiar way, step 10 cm.');
    }
    function play(on) {
      playing = on;
      bRun.textContent = on ? 'Pause' : 'Release';
      bRun.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on && still) { while (phase === 'learn' || phase === 'run') step(); draw(); report(); return; }
      if (on) { last = 0; kick(); }
    }
    function kick() { if (!queued && playing && visible) { queued = true; requestAnimationFrame(tick); } }
    function tick(t) {
      queued = false;
      if (!playing || !visible) return;
      if (last) acc += Math.min(0.1, (t - last) / 1000) * (phase === 'learn' ? 45 : S.speed);
      last = t;
      var t0 = performance.now(), did = false;
      while (acc >= 1 && playing && performance.now() - t0 < 25) { acc--; step(); did = true; }
      if (acc > 5) acc = 0;
      if (did) { draw(); if (phase !== 'learn' && (phase !== 'run' || ant.path.length % 10 === 1)) report(); }
      kick();
    }

    function draw() {
      var g = frame(field), n = mem.n, i;
      drawPlants(g, all, isGone, rings);
      line(g, phase === 'learn' ? route.slice(0, learnt + 1) : route, BLUE, 2, [6, 5]);
      drawNest(g, route[route.length - 1]);
      tag(g, 'start', g.X(route[0][0]) - 18, g.Y(route[0][1]) + (route[0][1] > 0 && route.length > 10 && route[8][1] < route[0][1] ? -16 : 18), BLUE);
      if (drawing) line(g, drawing, '#fff', 2);
      if (phase !== 'learn') line(g, ant.path, phase === 'lost' ? LOSTC : GREEN, 3);
      if (phase === 'lost') cross(g, ant.path[ant.path.length - 1], LOSTC);
      var x = g.X(ant.x), y = g.Y(ant.y), F = petals();
      if (phase === 'run') {
        g.fillStyle = 'rgba(181,232,83,0.28)'; g.beginPath();
        for (i = 0; i < 120; i++) {
          var a = (ant.h - 180 + i * 3) * D, r = 10 + 60 * F[i] * F[i] * Math.min(1, g.s / 60);
          g.lineTo(x + r * Math.cos(a), y - r * Math.sin(a));
        }
        g.closePath(); g.fill();
      }
      var h = (phase === 'run' ? scan.heading : ant.h) * D;
      if (phase === 'run') { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40 * Math.cos(h), y - 40 * Math.sin(h)); g.stroke(); }
      g.save(); g.translate(x, y); g.rotate(-h); g.fillStyle = '#fff'; g.strokeStyle = '#050505'; g.lineWidth = 1.5;
      [[-6, 4], [0, 2.6], [5, 3]].forEach(function (b) { g.beginPath(); g.arc(b[0], 0, b[1], 0, 7); g.fill(); g.stroke(); });
      g.restore();

      // The strip shows the view in the heading the ant has chosen.
      var hd = phase === 'learn' ? ant.h : scan.heading, now = new Float64Array(n), fine = new Float64Array(360), m = null;
      A.ego(view, mem.res, hd, now, 0);
      A.ego(A.skyline(standing(), ant.x, ant.y), 1, hd, fine, 0);
      if (phase === 'learn') m = null; else if (scan.who >= 0) m = mem.views.subarray(scan.who * n, (scan.who + 1) * n);
      drawEye(fit(eye, 118), fine, now, m);
      drawTurn(fit(turn, 112), F);
      drawMem(fit(memC, 230));
    }
    function petals() { // 1 = as familiar as it gets, 0 = the strangest heading right now
      var f = scan.f, hi = Math.max.apply(null, f), lo = Math.min.apply(null, f);
      return Array.prototype.map.call(f, function (v) { return hi - lo < 1e-9 ? 0.5 : (hi - v) / (hi - lo); });
    }
    function drawTurn(g, F) {
      var H1 = g.h - 18, w = g.w, i, X = function (k) { return w * (1 - (k * 3) / 360); };
      if (phase === 'learn') { g.font = FONT; g.fillStyle = DIM; g.textBaseline = 'middle'; g.fillText('The ant is only learning.', 4, H1 / 2); axis(g, H1 + 12); return; }
      g.fillStyle = 'rgba(181,232,83,0.18)'; g.strokeStyle = GREEN; g.lineWidth = 2;
      g.beginPath();
      for (i = 0; i <= 120; i++) g.lineTo(X(i), H1 - 4 - F[i % 120] * (H1 - 14));
      g.stroke(); g.lineTo(0, H1); g.lineTo(w, H1); g.fill();
      g.fillStyle = '#444'; g.fillRect(0, H1, w, 1);
      var bx = X(scan.best);
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, 2); g.lineTo(bx, H1); g.stroke();
      g.font = FONT12; g.fillStyle = '#fff'; g.textBaseline = 'top'; g.textAlign = bx > w * 0.6 ? 'right' : 'left';
      g.lineJoin = 'round'; g.strokeStyle = '#0b0b0b'; g.lineWidth = 4;
      var tx = bx + (bx > w * 0.6 ? -6 : 6); g.strokeText('step this way', tx, 2); g.fillText('step this way', tx, 2);
      axis(g, H1 + 12);
    }
    function drawMem(g) {
      var i, k, n = mem.n;
      if (mem.cells) {
        var cols = mem.cells > 2000 ? 80 : 40, rows = mem.cells / cols, d = Math.min(g.w / cols, g.h / rows);
        for (i = 0; i < mem.cells; i++) { g.fillStyle = mem.syn[i] ? '#8fb84a' : '#1d1d1d'; g.fillRect((i % cols) * d, Math.floor(i / cols) * d, d - 1, d - 1); }
        return;
      }
      var L = 14, W = g.w - L, rh = g.h / mem.count, shown = phase === 'learn' ? learnt : mem.count;
      for (i = 0; i < shown; i++) for (k = 0; k < n; k++) {
        var e = Math.min(1, mem.views[i * n + k] / (35 * D));
        g.fillStyle = 'rgb(' + Math.round(14 + 200 * e) + ',' + Math.round(18 + 230 * e) + ',' + Math.round(12 + 120 * e * e) + ')';
        g.fillRect(L + W * (n - 1 - k) / n, i * rh, W / n + 0.6, rh + 0.6);
      }
      if (phase !== 'learn' && scan.who >= 0) {
        var y = (scan.who + 0.5) * rh;
        g.strokeStyle = BLUE; g.lineWidth = 2; g.strokeRect(L + 1, y - 3, W - 2, 6);
        g.fillStyle = BLUE; g.beginPath(); g.moveTo(0, y - 7); g.lineTo(11, y); g.lineTo(0, y + 7); g.fill();
      }
    }

    // controls
    bRun.addEventListener('click', function () {
      if (playing) { play(false); report(); return; }
      if (phase === 'home' || phase === 'lost') toStart(true); else play(true);
    });
    $('.an-step').addEventListener('click', function () {
      play(false);
      if (phase === 'learn') { learnt = H.length; toStart(false); return; }
      if (phase !== 'run') { toStart(false); return; }
      step(); draw(); report();
    });
    $('.an-again').addEventListener('click', function () { play(false); toStart(false); });
    fig.querySelectorAll('.an-kid').forEach(function (b) {
      b.addEventListener('click', function () {
        spinN++;
        var p = A.startPose({ route: route, H: H }, { at: +b.dataset.at, off: +b.dataset.off });
        place(p[0], p[1], p[2], true, 'Kidnapped to ' + b.textContent.replace('back to 30%', '30% of the way along') + '. ');
      });
    });
    pull.addEventListener('input', function () { stopKeys(); pullOut.textContent = pull.value + '%'; toStart(true); });
    $('.an-replant').addEventListener('click', function () { stopKeys(); gone = {}; rings = []; pull.value = 0; pullOut.textContent = '0%'; toStart(true); });
    bKeys.addEventListener('click', function () {
      if (job) { stopKeys(); say('Search stopped.'); return; }
      // The search asks about single plants, exact memory and the full view, so undo any pulling, shrinking and coarsening first.
      if (mem.cells || S.pixels !== 36) { if (mem.cells) S.kind = 'exact'; S.pixels = 36; syncKind(); syncPix(); build(); }
      play(false); gone = {}; rings = []; pull.value = 0; pullOut.textContent = '0%';
      var cand = [];
      all.forEach(function (p, i) { if (p.x > X0 && p.x < X1 && Math.abs(p.y) < Y1) cand.push(i); });
      toStart(false);
      bKeys.textContent = 'Stop searching'; bKeys.setAttribute('aria-pressed', 'true');
      job = worker();
      job.onmessage = function (e) {
        var m = e.data;
        if (m.done) {
          stopKeys();
          say(rings.length ? rings.length + ' of the ' + cand.length + ' plants in view matter on their own. Pull any one ringed plant and it gets lost; pull any other single plant and it still gets home.' : 'The ant can lose any single one of the ' + cand.length + ' plants in view and still get home.');
          draw(); return;
        }
        if (!m.home) { rings.push(m.k); draw(); }
        if (m.i % 5 === 0) say('Pulling up one plant at a time and releasing the ant: ' + (m.i + 1) + ' of ' + cand.length + '.');
      };
      job.postMessage({ job: 'keys', plants: all, poses: poses(), route: route, res: mem.res, tryThese: cand });
    });
    $('.an-new').addEventListener('click', function () { S.seed++; newRoute(A.sinRoute(S.seed)); });
    $('.an-reset').addEventListener('click', function () {
      S.seed = SEED; S.pixels = 36; S.kind = 'exact'; S.tool = 'carry'; field.classList.remove('an-drawing');
      syncTool(); syncPix(); syncKind(); newRoute(A.sinRoute(SEED));
    });

    // the grass
    field.addEventListener('click', function (e) {
      if (performance.now() - drewAt < 400) return; // the click that ends a drawn route
      var p = world(field, e);
      if (S.tool === 'carry') { spinN++; place(p[0], p[1], Math.floor(360 * A.rng(900 + spinN)()), true, 'Kidnapped to ' + Math.round(100 * A.routeDist(route, p[0], p[1])) + ' cm from the route. '); }
      if (S.tool === 'pull') {
        var b = -1, bd = 0.5;
        all.forEach(function (q, i) { var d = Math.hypot(q.x - p[0], q.y - p[1]); if (d < bd && (gone[i] || !isGone(q, i))) { bd = d; b = i; } });
        if (b < 0) { say('No plant there. Click closer to one.'); return; }
        stopKeys();
        if (gone[b]) delete gone[b]; else gone[b] = true;
        toStart(true);
      }
    });
    field.addEventListener('pointerdown', function (e) {
      if (S.tool !== 'draw') return;
      e.preventDefault(); play(false); drawing = [world(field, e)];
      try { field.setPointerCapture(e.pointerId); } catch (x) { /* synthetic events */ }
    });
    field.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      var p = world(field, e), q = drawing[drawing.length - 1];
      p[0] = Math.min(X1 - 0.35, Math.max(X0 + 0.35, p[0])); p[1] = Math.min(Y1 - 0.35, Math.max(0.35 - Y1, p[1]));
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) { drawing.push(p); draw(); }
    });
    function finish() {
      if (!drawing) return;
      drewAt = performance.now();
      var r = drawing.length > 2 ? A.resample(A.smooth(A.resample(drawing), 20)) : []; drawing = null;
      if (r.length < 30) { say('Too short: that was ' + (r.length / 10).toFixed(1) + ' m. Draw at least 3 m.'); draw(); return; }
      S.tool = 'carry'; syncTool(); field.classList.remove('an-drawing');
      newRoute(r);
    }
    field.addEventListener('pointerup', finish);
    field.addEventListener('pointercancel', function () { drawing = null; draw(); });

    window.addEventListener('resize', draw);
    onScreen(fig, function (v) { visible = v; last = 0; kick(); });
    newRoute(A.sinRoute(SEED));
    fig.antState = function () { return { phase: phase, steps: ant.path.length - 1, x: ant.x, y: ant.y, rings: rings.length, count: mem.count, route: route }; }; // for tests
  }

  // ============================================================= figure 2
  function initShift(fig) {
    var W = A.setup(SEED, {}), i = 50, p = W.route[i], h = W.H[i], sl = fig.querySelector('input'), out = fig.querySelector('output');
    var one = A.learn(W.plants, [[p[0], p[1], h]], 10, {}), zero = A.scan(one, A.look(W.plants, p[0], p[1], 10), h);
    function draw() {
      var d = sl.value / 100, x = p[0] - d * Math.sin(h * D), y = p[1] + d * Math.cos(h * D);
      var b = A.look(W.plants, x, y, 10), r = A.scan(one, b, h), now = new Float64Array(36), err = turned(r.heading - h);
      out.textContent = sl.value + ' cm';
      A.ego(b, 10, h, now, 0);
      drawEye(fit(fig.querySelector('.an-shift-eye'), 110), null, now, one.views);
      var g = fit(fig.querySelector('.an-shift-c'), 190), T = 8, B = g.h - 20, hi = 12, L = 30;
      var X = function (k) { return L + (g.w - L) * (1 - k * 3 / 360); }, Y = function (v) { return B - (B - T) * v / hi; };
      g.font = FONT12; g.textBaseline = 'middle';
      [0, 5, 10].forEach(function (v) { g.fillStyle = '#262626'; g.fillRect(L, Y(v), g.w - L, 1); g.fillStyle = DIM; g.textAlign = 'left'; g.fillText(v + '°', 0, Y(v)); });
      [[zero.f, '#6b6b6b', 1.5], [r.f, GREEN, 2.5]].forEach(function (q) {
        g.strokeStyle = q[1]; g.lineWidth = q[2]; g.lineJoin = 'round'; g.beginPath();
        for (var k = 0; k <= 120; k++) g.lineTo(X(k), Y(q[0][k % 120]));
        g.stroke();
      });
      var bx = X(r.best), by = Y(r.f[r.best]);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(bx, by, 5, 0, 7); g.fill();
      [['left', 90], ['ahead', 0], ['right', -90]].forEach(function (t) { g.fillStyle = DIM; g.textAlign = 'center'; g.fillText(t[0], L + (g.w - L) * (180 - t[1]) / 360, B + 12); });
      var c = r.f.slice().sort(), mid = c[60];
      fig.querySelector('.an-shift-s').textContent = 'Best heading: ' + (Math.abs(err) < 2 ? 'exactly right' : Math.round(Math.abs(err)) + '° off') + '. Mismatch there: ' + r.f[r.best].toFixed(1) + '°, against ' + mid.toFixed(1) + '° for a typical heading.';
    }
    sl.addEventListener('input', draw); window.addEventListener('resize', draw); draw();
  }

  // ============================================================= figure 3
  function initGroove(fig) {
    var T = A.terrain(SEED), c = fig.querySelector('.an-gfield'), status = fig.querySelector('.an-gs'), set = 'one', cache = {}, arrows = [], paths = [], w = null, w2 = null, started = false, clicks = 0, pts = [];
    var NAME = { one: 'one walk', five: 'five walks', nest100: '100 views facing the nest', nest300: '300 views facing the nest' };
    for (var y = -2.4375; y <= 2.44; y += 0.375) for (var x = -1.3; x <= 11.4; x += 0.375) pts.push([x, y]);
    choices(fig.querySelector('.an-sets'), [{ label: 'one walk (' + T.sets.one.length + ' views)', v: 'one' }, { label: 'five walks', v: 'five' }, { label: '100 views facing the nest', v: 'nest100' }, { label: '300 facing the nest', v: 'nest300' }],
      function () { return set; }, function (v) { set = v; paths = []; stopDrop(); compute(); });
    function stopDrop() { if (w2) { w2.terminate(); w2 = null; } }
    function compute() {
      if (w) { w.terminate(); w = null; }
      arrows = cache[set] || [];
      if (arrows.length === pts.length) { status.textContent = 'Click the field to drop an ant.'; draw(); return; }
      arrows = []; draw(); status.textContent = 'Asking the ant at ' + pts.length + ' spots…';
      w = worker(); var mine = set, dirty = false;
      w.onmessage = function (e) {
        if (mine !== set) return;
        if (e.data.done) { cache[mine] = arrows; w = null; status.textContent = 'Click the field to drop an ant.'; draw(); return; }
        arrows[e.data.i] = e.data;
        if (!dirty) { dirty = true; requestAnimationFrame(function () { dirty = false; draw(); }); }
      };
      w.postMessage({ job: 'field', plants: T.plants, poses: T.sets[set], points: pts });
    }
    function draw() {
      var g = frame(c);
      drawPlants(g, T.plants);
      if (set === 'one') line(g, T.walks[0], BLUE, 1.5, [6, 5]);
      if (set === 'five') T.walks.forEach(function (r) { line(g, r, BLUE, 1.5, [6, 5]); });
      if (set.indexOf('nest') === 0) { g.fillStyle = BLUE; T.sets[set].forEach(function (p) { g.beginPath(); g.arc(g.X(p[0]), g.Y(p[1]), 1.6, 0, 7); g.fill(); }); }
      var len = 0.15 * g.s;
      arrows.forEach(function (a) {
        var p = pts[a.i], q = Math.max(0, Math.min(1, 1 - (a.f - 1) / 5)), X = g.X(p[0]), Y = g.Y(p[1]), u = Math.cos(a.h * D), v = -Math.sin(a.h * D);
        g.strokeStyle = 'rgba(234,234,234,' + (0.25 + 0.75 * q) + ')'; g.lineWidth = 1 + 1.6 * q;
        g.beginPath(); g.moveTo(X - u * len, Y - v * len); g.lineTo(X + u * len, Y + v * len);
        var k = Math.max(3, len * 0.7);
        g.lineTo(X + u * len - k * (u * 0.8 - v * 0.6), Y + v * len - k * (v * 0.8 + u * 0.6));
        g.moveTo(X + u * len, Y + v * len); g.lineTo(X + u * len - k * (u * 0.8 + v * 0.6), Y + v * len - k * (v * 0.8 - u * 0.6));
        g.stroke();
      });
      paths.forEach(function (r) { line(g, r.path, r.home ? GREEN : LOSTC, 2.5, r.home ? null : [4, 4]); if (!r.home) cross(g, r.path[r.path.length - 1], LOSTC); });
      drawNest(g, T.home);
    }
    function drop(starts, say) {
      stopDrop(); w2 = worker(); var done = 0, homes = 0, mine = set;
      w2.onmessage = function (e) {
        if (mine !== set) return;
        if (e.data.done) { stopDrop(); return; }
        paths.push(e.data); done++; homes += e.data.home; draw(); status.textContent = say(homes, done, e.data);
      };
      w2.postMessage({ job: 'drops', plants: T.plants, poses: T.sets[set], home: T.home, starts: starts });
    }
    fig.querySelector('.an-drop').addEventListener('click', function () {
      paths = [];
      drop(A.drops(T.home, SEED, 40, 2), function (h, d) { return h + ' of ' + d + ' ants found the nest from random spots within 2 m of it. Memory: ' + NAME[set] + '.'; });
    });
    fig.querySelector('.an-gclear').addEventListener('click', function () { stopDrop(); paths = []; status.textContent = 'Click the field to drop an ant.'; draw(); });
    c.addEventListener('click', function (e) {
      var p = world(c, e); clicks++;
      if (paths.length > 12) paths = [];
      drop([[p[0], p[1], Math.floor(360 * A.rng(500 + clicks)())]], function (h, d, r) { return r.home ? 'Home in ' + (r.path.length - 1) + ' steps.' : 'Not home after 80 steps.'; });
    });
    window.addEventListener('resize', draw); draw();
    onScreen(fig, function (v) { if (v && !started) { started = true; compute(); } });
  }

  // ============================================================= figure 4
  function initWorlds(fig) {
    var box = fig.querySelector('.an-bars'), b = fig.querySelector('.an-batch'), msg = fig.querySelector('.an-batch-s'), w = null;
    fetch(fig.dataset.src).then(function (r) { return r.json(); }).then(function (data) {
      var rows = A.ROWS.map(function (r) {
        var e = el('div', 'an-bar'), t = el('span', 'an-bar-t'), f = el('span', 'an-bar-f'), k = el('span', 'an-bar-k'), v = el('span', 'an-bar-v'), n = data.homes[r.id];
        e.appendChild(el('span', 'an-bar-l', r.label)); t.appendChild(f); t.appendChild(k); e.appendChild(t); e.appendChild(v); box.appendChild(e);
        k.style.left = 'calc(' + n + '% - 1px)';
        return { f: f, v: v, n: n };
      });
      function stored() { fig.classList.remove('an-live'); rows.forEach(function (r) { r.f.style.width = r.n + '%'; r.v.textContent = r.n + '%'; }); }
      function stop() { if (w) w.terminate(); w = null; b.textContent = 'Run it again in this browser'; b.setAttribute('aria-pressed', 'false'); }
      stored();
      b.addEventListener('click', function () {
        if (w) { stop(); return; }
        var got = rows.map(function () { return [0, 0]; });
        fig.classList.add('an-live'); b.textContent = 'Stop'; b.setAttribute('aria-pressed', 'true');
        rows.forEach(function (r) { r.f.style.width = 0; r.v.textContent = '0/0'; });
        w = worker();
        w.onmessage = function (e) {
          var m = e.data;
          if (m.done) { stop(); msg.textContent = 'Done: all ' + data.worlds + ' worlds.'; return; }
          var g = got[m.q], r = rows[m.q]; g[0] += m.home; g[1]++;
          r.f.style.width = 100 * g[0] / g[1] + '%'; r.v.textContent = g[0] + '/' + g[1];
          msg.textContent = 'World ' + m.s + ' of ' + data.worlds + '.';
        };
        w.postMessage({ job: 'batch', from: 1, to: data.worlds });
      });
    });
  }

  [['an-lab', initLab], ['an-shift', initShift], ['an-groove', initGroove], ['an-worlds', initWorlds]].forEach(function (f) {
    var n = document.getElementById(f[0]);
    if (n) f[1](n);
  });
})();
