/* Growing neural CA: the three figures. Needs neural-ca-core.js first. */
(function () {
  'use strict';
  var C = window.NCACore, root = document.querySelector('.nc[data-src]');
  if (!C || !root) return;
  var W = 64, H = 48, CX = 32, CY = 24, SEED = 1;
  var COL = { grow: '#ff8a5c', persist: '#6fa8ff', heal: '#b5e853' };
  var DASH = { grow: [2, 3], persist: [8, 4], heal: [] };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CH = C.CH;

  function all(f, s) { return Array.prototype.slice.call(f.querySelectorAll(s)); }
  function out(f, k) { return f.querySelector('[data-out="' + k + '"]'); }
  function fmt(e) { return e < 0.1 ? e.toFixed(3) : e < 10 ? e.toFixed(2) : e.toFixed(1); }
  function press(list, on) { list.forEach(function (b) { b.setAttribute('aria-pressed', b === on ? 'true' : 'false'); }); }
  function onScreen(fig, part, cb) {          // visible once this fraction of it shows
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { var e = es[es.length - 1]; cb(e.isIntersecting && e.intersectionRatio >= part); }, { threshold: [0, part] }).observe(fig);
  }
  // one frame loop per figure: runs only when visible and playing, at most 24 ms of steps a frame
  function loop(perSec, step, draw) {
    var on = false, last = 0, acc = 0, raf = 0;
    function tick(now) {
      raf = 0; if (!on) return;
      acc = Math.min(acc + (now - (last || now)) / 1000 * perSec(), 30); last = now;
      var t0 = performance.now(), did = false;
      while (acc >= 1 && performance.now() - t0 < 24) { step(); acc--; did = true; }
      if (did) draw();
      raf = requestAnimationFrame(tick);
    }
    return function (go) { if (go && !on) { on = true; last = 0; acc = 0; if (!raf) raf = requestAnimationFrame(tick); } else if (!go) on = false; };
  }

  // ------------------------------------------------------------- drawing
  var BG = [19, 21, 17], small = document.createElement('canvas');
  small.width = W; small.height = H;
  var sg = small.getContext('2d'), img = sg.createImageData(W, H);
  function b255(v) { return v > 0 ? (v < 1 ? v * 255 : 255) : 0; }
  function paint(cv, dish) {
    var s = dish.s, d = img.data;
    for (var i = 0; i < dish.n; i++) {
      var p = i * CH, a = s[p + 3]; a = a > 0 ? (a < 1 ? a : 1) : 0;
      for (var c = 0; c < 3; c++) d[4 * i + c] = Math.min(255, b255(s[p + c]) + (1 - a) * BG[c]);
      d[4 * i + 3] = 255;
    }
    sg.putImageData(img, 0, 0);
    var g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, cv.width, cv.height);
    return g;
  }
  function paintHidden(cv, dish, ch) {
    var g = cv.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    for (var i = 0; i < dish.n; i++) {
      var v = dish.s[i * CH + 4 + ch], t = Math.sqrt(Math.min(1, Math.abs(v)));
      var c = v < 0 ? [80, 150, 255] : [181, 232, 83];
      d[4 * i] = c[0] * t; d[4 * i + 1] = c[1] * t; d[4 * i + 2] = c[2] * t; d[4 * i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }

  // ---------------------------------------------------------- figure 1
  function dishFig(D) {
    var fig = document.getElementById('nc-dish'); if (!fig) return;
    var cv = fig.querySelector('canvas'), dish = new C.Dish(W, H, SEED);
    var kind = 'grow', run = 0, spots, goal, playing = !reduce, visible = false, perSec = 20, tool = 'erase', down = false, hurt = null, cursor = null;
    var go = loop(function () { return perSec; }, step, draw);
    var bPlay = fig.querySelector('[data-act="play"]');

    function model() { return D.models[kind + run]; }
    function plantAll(list) {
      dish.clear(); spots = list; hurt = null;
      spots.forEach(function (q) { dish.plant(q[0], q[1]); });
      goal = C.goal(D.target, D.n, W, H, spots);
    }
    function step() { dish.step(model()); }
    function say() {
      var t = dish.t, e = dish.error(goal), n = dish.living();
      if (!n) return 'Nothing is alive, so nothing can happen. Start again.';
      if (hurt != null) return 'Damaged at step ' + hurt + '. ' + (t - hurt) + ' steps since.';
      if (t === 0) return 'One living cell. Press Play.';
      if (t < 40) return 'Growing.';
      if (t <= 64) return 'In training, the picture was graded about now.';
      if (kind === 'grow') return 'Training never looked past step 64. ' + (t - 64) + ' steps beyond it.';
      return e < 0.2 ? 'Fully grown and holding.' : 'Drifting from the target.';
    }
    function draw() {
      var g = paint(cv, dish), k = cv.width / W;
      if (dish.t < 12) spots.forEach(function (q) {
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc((q[0] + 0.5) * k, (q[1] + 0.5) * k, 14, 0, 7); g.stroke();
      });
      if (cursor) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(cursor[0] * k, cursor[1] * k, (tool === 'erase' ? 3 : 0.8) * k, 0, 7); g.stroke(); }
      out(fig, 't').textContent = dish.t.toLocaleString('en-US');
      out(fig, 'n').textContent = dish.living().toLocaleString('en-US');
      out(fig, 'e').textContent = fmt(dish.error(goal));
      out(fig, 'say').textContent = say();
    }
    function sync() { bPlay.textContent = playing ? 'Pause' : 'Play'; go(playing && visible); }
    function restart(list) { plantAll(list || [[CX, CY]]); if (!reduce) playing = true; sync(); draw(); }
    function pick(sel, f) { var bs = all(fig, sel); bs.forEach(function (b) { b.addEventListener('click', function () { press(bs, b); f(b); }); }); }

    pick('[data-kind]', function (b) { kind = b.dataset.kind; restart(); });
    pick('[data-run]', function (b) { run = +b.dataset.run; restart(); });
    pick('[data-speed]', function (b) { perSec = +b.dataset.speed; });
    pick('[data-tool]', function (b) { tool = b.dataset.tool; });
    bPlay.addEventListener('click', function () { playing = !playing; sync(); });
    fig.querySelector('[data-act="reset"]').addEventListener('click', function () { restart(); });
    fig.querySelector('[data-act="two"]').addEventListener('click', function () { restart([[16, CY], [48, CY]]); });
    all(fig, '[data-cut]').forEach(function (b) {
      b.addEventListener('click', function () { dish.wipe(D.cuts[b.dataset.cut]); hurt = dish.t; draw(); });
    });
    function at(e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
    function rub(q) { dish.wipe(function (x, y) { return Math.pow(x + 0.5 - q[0], 2) + Math.pow(y + 0.5 - q[1], 2) > 9; }); hurt = dish.t; }
    cv.addEventListener('pointerdown', function (e) {
      var q = at(e); cursor = q;
      if (tool === 'plant') {
        var s = [Math.floor(q[0]), Math.floor(q[1])];
        dish.plant(s[0], s[1]); spots = spots.concat([s]); goal = C.goal(D.target, D.n, W, H, spots);
      } else { down = true; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } rub(q); }
      draw();
    });
    cv.addEventListener('pointermove', function (e) { cursor = at(e); if (down) rub(cursor); draw(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) {
      cv.addEventListener(n, function (e) { down = false; if (n !== 'pointerup' || e.pointerType !== 'mouse') cursor = null; draw(); });
    });
    onScreen(cv, 0.5, function (v) { visible = v; sync(); });
    plantAll([[CX, CY]]);
    if (reduce) for (var i = 0; i < 60; i++) step();   // no motion: show a grown creature
    sync(); draw();
  }

  // ------------------------------------------------- figures 2 and 3: charts
  // Stored curves first; the button recomputes all nine in a worker.
  function chartFig(D, o) {
    var fig = document.getElementById(o.id); if (!fig) return;
    var cv = fig.querySelector('canvas'), h = +cv.getAttribute('height'), xs = o.data.x, live = null, worker = null;
    var bLive = fig.querySelector('[data-act="live"]'), bOrig = fig.querySelector('[data-act="orig"]'), read = out(fig, 'read');
    function draw() {
      var w = cv.clientWidth || 600, r = window.devicePixelRatio || 1;
      cv.width = Math.round(w * r); cv.height = Math.round(h * r); cv.style.height = h + 'px';
      var g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0);
      var l = 52, b = h - 40, t = 14, R = w - 14;
      var fx = o.logX ? Math.log : Number, fy = o.logY ? Math.log : Number;
      var X = function (v) { return l + (R - l) * (fx(v) - fx(o.x0)) / (fx(o.x1) - fx(o.x0)); };
      var Y = function (v) { v = Math.min(o.y1, Math.max(o.y0, v)); return b - (b - t) * (fy(v) - fy(o.y0)) / (fy(o.y1) - fy(o.y0)); };
      g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, w, h);
      if (o.band) { g.fillStyle = '#23271b'; g.fillRect(X(o.band[0]), t, X(o.band[1]) - X(o.band[0]), b - t); }
      g.font = '12px Monaco, "Lucida Console", monospace'; g.lineWidth = 1;
      o.yt.forEach(function (v) {
        g.strokeStyle = '#262626'; g.beginPath(); g.moveTo(l, Y(v)); g.lineTo(R, Y(v)); g.stroke();
        g.fillStyle = '#a3a3a3'; g.textAlign = 'right'; g.fillText(String(v), l - 7, Y(v) + 4);
      });
      g.textAlign = 'left'; g.strokeStyle = '#8a8a8a'; g.setLineDash([1, 4]); g.beginPath(); g.moveTo(l, Y(o.ref[0])); g.lineTo(R, Y(o.ref[0])); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#a3a3a3'; g.fillText(o.ref[1], l + 6, Y(o.ref[0]) - 6);
      g.textAlign = 'center';
      (w < 480 ? o.xtSmall : o.xt).forEach(function (v) { g.fillText(v.toLocaleString('en-US'), Math.max(l, Math.min(R - 14, X(v))), b + 17); });
      g.fillText(o.xname, (l + R) / 2, b + 34);
      var src = live || o.data.error;
      Object.keys(src).forEach(function (k) {
        var kind = k.replace(/\d/, '');
        g.strokeStyle = COL[kind]; g.setLineDash(DASH[kind]); g.lineWidth = 2; g.beginPath();
        src[k].forEach(function (v, i) { if (i) g.lineTo(X(xs[i]), Y(v)); else g.moveTo(X(xs[i]), Y(v)); });
        g.stroke();
      });
      g.setLineDash([]);
    }
    function summary() {
      var src = live || o.data.error;
      read.textContent = o.reads.map(function (q) {
        var i = xs.indexOf(q[0]);
        return q[1] + ', runs 1 to 3: ' + ['grow', 'persist', 'heal'].map(function (k) {
          return k + ' ' + [0, 1, 2].map(function (r) { var v = src[k + r] && src[k + r][i]; return v == null ? '…' : fmt(v); }).join(', ');
        }).join(' · ') + '.';
      }).join(' ');
    }
    function stop() { if (worker) { worker.terminate(); worker = null; } bLive.disabled = false; }
    bLive.addEventListener('click', function () {
      stop(); bLive.disabled = true; bOrig.hidden = false; live = {};
      worker = new Worker(D.coreUrl.replace('neural-ca-core.js', 'neural-ca-worker.js'));
      worker.onmessage = function (ev) {
        if (ev.data.done) { stop(); summary(); return; }
        (live[ev.data.k] = live[ev.data.k] || []).push(ev.data.e); draw(); summary();
      };
      worker.onerror = function () { stop(); live = null; draw(); read.textContent = 'This browser would not start the background worker, so only the stored curves are shown.'; };
      var nine = {}; Object.keys(o.data.error).forEach(function (k) { nine[k] = D.models[k]; });
      worker.postMessage({ job: o.job, models: nine, target: D.target, n: D.n, x: xs, seed: 1 + Math.floor(Math.random() * 1e9) });
      draw(); summary();
    });
    bOrig.addEventListener('click', function () { stop(); live = null; bOrig.hidden = true; draw(); summary(); });
    window.addEventListener('resize', draw);
    draw(); summary();
  }

  // ---------------------------------------------------------- figure 4
  function insideFig(D) {
    var fig = document.getElementById('nc-inside'); if (!fig) return;
    var kind = 'heal', run = 0, how = 'shuffle', playing = false, visible = false, start = 100;
    var goal = C.goal(D.target, D.n, W, H, [[CX, CY]]);
    var NAMES = { shuffle: 'hidden numbers shuffled', zero: 'hidden numbers set to zero', none: 'also untouched' };
    var pair = all(fig, '[data-dish]').map(function (box) {
      var hid = box.querySelector('.nc-hid'), cs = [];
      for (var c = 0; c < 8; c++) { var v = document.createElement('canvas'); v.width = W; v.height = H; v.setAttribute('role', 'img'); v.setAttribute('aria-label', 'hidden number ' + (c + 1)); hid.appendChild(v); cs.push(v); }
      return { dish: new C.Dish(W, H, SEED), pic: box.querySelector('.nc-pic'), hid: cs, e: out(box, 'e') };
    });
    var bPlay = fig.querySelector('[data-act="play"]');
    var go = loop(function () { return 20; }, function () { pair.forEach(function (p) { p.dish.step(D.models[kind + run]); }); }, draw);
    function draw() {
      pair.forEach(function (p) { paint(p.pic, p.dish); p.hid.forEach(function (v, c) { paintHidden(v, p.dish, c); }); p.e.textContent = fmt(p.dish.error(goal)); });
      var t = pair[0].dish.t - start; out(fig, 't').textContent = t + (t === 1 ? ' step' : ' steps') + ' after the change';
    }
    function sync() { bPlay.textContent = playing ? 'Pause' : 'Play'; go(playing && visible); }
    var job = 0;
    function reset() {                       // grow for 100 steps in small slices, then alter the second dish
      var mine = ++job, a = pair[0].dish, m = D.models[kind + run];
      playing = false; sync(); out(fig, 'name').textContent = NAMES[how];
      a.clear(); a.plant(CX, CY);
      (function slice() {
        if (mine !== job) return;
        var t0 = performance.now();
        while (a.t < start && performance.now() - t0 < 30) a.step(m);
        if (a.t < start) { setTimeout(slice, 0); return; }
        var b = pair[1].dish; b.load(a.save());
        if (how === 'shuffle') b.scramble(7);
        if (how === 'zero') for (var i = 0; i < b.n; i++) b.s.fill(0, i * CH + 4, i * CH + CH);
        draw();
      })();
    }
    function pick(sel, f) { var bs = all(fig, sel); bs.forEach(function (b) { b.addEventListener('click', function () { press(bs, b); f(b); reset(); }); }); }
    pick('[data-do]', function (b) { how = b.dataset.do; });
    pick('[data-kind]', function (b) { kind = b.dataset.kind; });
    pick('[data-run]', function (b) { run = +b.dataset.run; });
    bPlay.addEventListener('click', function () { if (pair[0].dish.t < start) return; playing = !playing; sync(); });
    fig.querySelector('[data-act="reset"]').addEventListener('click', reset);
    onScreen(fig, 0.05, function (v) { visible = v; sync(); });
    reset();
  }

  fetch(root.dataset.src).then(function (r) { return r.json(); }).then(function (d) {
    var D = { n: d.target.n, target: Float64Array.from(C.b64bytes(d.target.rgba), function (v) { return v / 255; }), models: {}, curves: d.curves,
      coreUrl: root.dataset.core,
      cuts: {                                 // each says which cells survive
        half: function (x) { return x >= CX; },
        hole: function (x, y) { return (x - CX) * (x - CX) + (y - CY - 1) * (y - CY - 1) >= 25; },
        arm: function (x, y) { return y < CY - 5; }
      } };
    Object.keys(d.models).forEach(function (k) { D.models[k] = C.unpackModel(d.models[k]); });
    dishFig(D); 
    chartFig(D, { id: 'nc-horizon', job: 'horizon', data: d.curves.horizon, logX: true, logY: true, x0: 1, x1: 5000, y0: 0.001, y1: 30, band: [40, 64],
      yt: [0.001, 0.01, 0.1, 1, 10], xt: [1, 10, 100, 1000, 5000], xtSmall: [1, 10, 100, 1000], xname: 'step', ref: [1, 'an empty dish'],
      reads: [[1000, 'Error at step 1,000'], [5000, 'At step 5,000']] });
    chartFig(D, { id: 'nc-age', job: 'age', data: d.curves.age, x0: 15, x1: 100, y0: 0, y1: 0.6,
      yt: [0, 0.2, 0.4, 0.6], xt: [15, 25, 40, 64, 80, 100], xtSmall: [15, 40, 64, 100], xname: 'age at the cut, in steps', ref: [0.5, 'half a creature, no regrowth'],
      reads: [[20, 'Cut at step 20'], [100, 'Cut at step 100']] });
     insideFig(D);
    window.NCA_READY = D;
  }).catch(function (e) {
    all(document, '.nc-fig').forEach(function (f) { var p = document.createElement('p'); p.className = 'nc-read'; p.textContent = 'The trained weights did not load, so this figure cannot run.'; f.insertBefore(p, f.firstChild); });
    if (window.console) console.warn(e);
  });
})();
