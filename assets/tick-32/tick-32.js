/* Figures for "The universe that ends at tick 32". Needs tick-32-core.js. */
(function () {
  'use strict';
  var C = window.T32;
  if (!C || !document.getElementById('tk-world')) return;
  var GREEN = '#b5e853', BLUE = '#5aa9ff', ORANGE = '#ff9a4d', DIM = '#a3a3a3', NS = 'http://www.w3.org/2000/svg';
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (tag === 'button') e.type = 'button';
    return e;
  }
  function S(tag, at, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in at) e.setAttribute(k, at[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); }
  function plural(n, w) { return fmt(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function pick(box, items, on, get) {     // a row of single-choice buttons
    var bs = items.map(function (it) {
      var b = el('button', 'tk-btn', it.label);
      if (it.title) b.setAttribute('aria-label', it.title);
      b.addEventListener('click', function () { on(it.value); });
      box.appendChild(b);
      return b;
    });
    return function () { bs.forEach(function (b, i) { b.setAttribute('aria-pressed', String(items[i].value === get())); }); };
  }
  function onResize(node, fn) {
    var w = 0;
    new ResizeObserver(function () { if (node.clientWidth !== w) { w = node.clientWidth; fn(); } }).observe(node);
  }

  // One pixel per cell, scaled up by CSS (image-rendering: pixelated).
  function paint(cv, g, N, scale) {
    var k = scale || 1, W = N * k, c = cv.getContext('2d');
    if (cv.width !== W) { cv.width = W; cv.height = W; }
    var im = c.createImageData(W, W), d = im.data;
    for (var y = 0, p = 0; y < W; y++) for (var x = 0; x < W; x++, p += 4) {
      var on = g[Math.floor(y / k) * N + Math.floor(x / k)];
      var edge = k > 3 && (x % k === k - 1 || y % k === k - 1);
      if (on && !edge) { d[p] = 181; d[p + 1] = 232; d[p + 2] = 83; }
      else if (on) { d[p] = 120; d[p + 1] = 155; d[p + 2] = 52; }
      else if (edge) { d[p] = d[p + 1] = d[p + 2] = 20; }
      d[p + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }

  // ================================================================ world
  (function world() {
    var N = 64, self = false, start = C.place(C.FACE, N), what = 'face', seed = 1;
    var now = start, tick = 0, timer = 0, visible = true, cursor = null;
    var cv = $('tk-cv'), scrub = $('tk-scrub'), play = $('tk-play');

    function cycle() { return C.fate(N, self); }
    var fate = cycle();

    function goTo(t) { tick = t; now = C.jump(start, N, self, t); draw(); }
    function step() { tick++; now = C.apply(now, N, self, 1); draw(); }

    function sentence() {
      var p = C.population(now), blank = C.population(start) === 0;
      if (blank) return 'An empty world stays empty. Drag on the grid to draw something.';
      if (p === 0) return tick === 0 ? '' : 'Extinct. Every cell is off, and off is all it will ever be.';
      if (tick === 0) return 'Tick 0: your drawing. Press Play, or draw on it.';
      if (C.same(now, start)) return 'Tick ' + fmt(tick) + ': the first frame is back, cell for cell.';
      var wide = Math.min(tick, N - 2 * tick);   // widest drawing whose copies stay apart, across the seam too
      if (C.twoPart(tick) === tick && wide >= tick - 1) return 'Tick ' + tick + ' is a power of two: ' + (self ? 'eight copies around the original' : 'eight copies') + ', each ' + plural(tick, 'cell') + ' from the start. Drawings wider than ' + plural(wide, 'cell') + ' overlap.';
      if (!self && C.twoPart(N) === N && tick === N / 2 - 1) return 'Tick ' + tick + ': ' + fmt(p) + ' live cells, and one tick to go.';
      return 'Tick ' + fmt(tick) + ': ' + plural(p, 'live cell') + '.';
    }

    function draw() {
      paint(cv, now, N, Math.max(2, Math.ceil(cv.clientWidth * Math.min(2, window.devicePixelRatio || 1) / N)));
      if (cursor) {
        var c = cv.getContext('2d'), k = cv.width / N;
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(cursor.x * k, cursor.y * k, k, k);
      }
      scrub.max = N; scrub.value = Math.min(tick, N);
      $('tk-scrub-out').textContent = 'tick 0 to ' + N;
      $('tk-tick').textContent = fmt(tick);
      $('tk-pop').textContent = fmt(C.population(now));
      var m = C.memory(N, self, tick);
      $('tk-mem').textContent = m == null ? '–' : fmt(m) + ' / ' + fmt(N * N);
      $('tk-meter').style.width = (m == null ? 0 : 100 * m / N / N) + '%';
      $('tk-say').textContent = sentence();
      $('tk-back').disabled = tick === 0;
      marks();
    }

    // film strip
    var strip = [];
    function moments() {
      if (C.twoPart(N) === N) return [0, N / 8, N / 4, N / 2 - 1, N / 2];
      return [0, 16, 32, fate.period - 1 + fate.lead, fate.period + fate.lead];
    }
    function buildStrip() {
      var box = $('tk-strip'); box.textContent = ''; strip = [];
      moments().forEach(function (t) {
        var b = el('button', 'tk-frame'), c = el('canvas', 'tk-cv');
        c.setAttribute('aria-hidden', 'true');
        paint(c, C.jump(start, N, self, t), N, 1);
        b.appendChild(c); b.appendChild(el('span', '', 'tick ' + fmt(t)));
        b.addEventListener('click', function () { stop(); goTo(t); });
        box.appendChild(b); strip.push({ t: t, b: b });
      });
    }
    function marks() { strip.forEach(function (f) { f.b.setAttribute('aria-pressed', String(f.t === tick)); }); }

    function stop() { clearTimeout(timer); timer = 0; $('tk-say').setAttribute('aria-live', 'polite'); play.textContent = 'Play'; play.setAttribute('aria-pressed', 'false'); }
    function loop() {
      if (!visible) { timer = setTimeout(loop, 400); return; }
      step();
      var over = C.population(now) === 0 || C.same(now, start);
      if (over) { stop(); return; }
      var pow = C.twoPart(tick) === tick && tick >= 4, last = !self && tick === N / 2 - 1;
      timer = setTimeout(loop, pow || last ? 1100 : 130);
    }
    play.addEventListener('click', function () {
      if (timer) { stop(); return; }
      if (C.population(now) === 0) goTo(0);
      $('tk-say').setAttribute('aria-live', 'off'); play.textContent = 'Pause'; play.setAttribute('aria-pressed', 'true');
      timer = setTimeout(loop, 60);
    });
    $('tk-step').addEventListener('click', function () { stop(); step(); });
    $('tk-back').addEventListener('click', function () { stop(); if (tick) goTo(tick - 1); });
    $('tk-rewind').addEventListener('click', function () { stop(); goTo(0); });
    scrub.addEventListener('input', function () { stop(); goTo(+scrub.value); });
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(cv);

    var showPreset, showSize;
    function fresh(g) { start = g; now = g; tick = 0; buildStrip(); draw(); showPreset(); showSize(); }
    function preset() {
      if (what === 'hiss') return C.noise(N, seed);
      if (what === 'dot') return C.place(['#'], N);
      if (what === 'empty') return new Uint8Array(N * N);
      return C.place(C.FACE, N);
    }
    showPreset = pick($('tk-presets'), [
      { label: 'Face', value: 'face' }, { label: 'One cell', value: 'dot' }, { label: 'Hiss', value: 'hiss', title: 'Random hiss' }, { label: 'Empty', value: 'empty' }
    ], function (v) { stop(); what = v; fresh(preset()); }, function () { return what; });
    showSize = pick($('tk-sizes'), [32, 47, 59, 64, 65, 128].map(function (n) { return { label: String(n), value: n }; }), function (n) {
      stop(); cursor = null;
      // carry a hand drawing over, centred
      var old = start, M = N; N = n; fate = cycle();
      if (what === 'own') {
        var g = new Uint8Array(N * N), o = (N >> 1) - (M >> 1);
        for (var y = 0; y < M; y++) for (var x = 0; x < M; x++) if (old[y * M + x] && x + o >= 0 && y + o >= 0 && x + o < N && y + o < N) g[(y + o) * N + x + o] = 1;
        fresh(g);
      } else fresh(preset());
    }, function () { return N; });
    $('tk-self').addEventListener('change', function () { stop(); self = this.checked; fate = cycle(); fresh(start); });
    $('tk-jump').addEventListener('submit', function (e) {
      e.preventDefault(); stop();
      var t = Number($('tk-to').value.replace(/[,\s_]/g, ''));
      if (!Number.isSafeInteger(t) || t < 0) { $('tk-say').textContent = 'Type a whole number from 0 to 9,007,199,254,740,991.'; return; }
      goTo(t);
      if (t > 64) $('tk-say').textContent += ' Reached with ' + plural(C.jump.applications, 'pass') .replace('passs', 'passes') + ' over the grid, not ' + fmt(t) + '.';
    });

    // drawing
    var pen = null, lastPt = null;
    function at(e) {
      var b = cv.getBoundingClientRect(), w = cv.clientWidth, h = cv.clientHeight;
      return { x: Math.floor((e.clientX - b.left - cv.clientLeft) / w * N), y: Math.floor((e.clientY - b.top - cv.clientTop) / h * N) };
    }
    function set(x, y, v) { if (x >= 0 && y >= 0 && x < N && y < N) now[y * N + x] = v; }
    function begin() { stop(); now = now.slice(); start = now; tick = 0; what = 'own'; }
    cv.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      var p = at(e); if (p.x < 0 || p.y < 0 || p.x >= N || p.y >= N) return;
      begin(); cursor = null; pen = now[p.y * N + p.x] ? 0 : 1; lastPt = p; set(p.x, p.y, pen);
      cv.setPointerCapture(e.pointerId); draw();
    });
    cv.addEventListener('pointermove', function (e) {
      if (pen == null) return;
      var p = at(e), n = Math.max(Math.abs(p.x - lastPt.x), Math.abs(p.y - lastPt.y), 1);
      for (var i = 1; i <= n; i++) set(Math.round(lastPt.x + (p.x - lastPt.x) * i / n), Math.round(lastPt.y + (p.y - lastPt.y) * i / n), pen);
      lastPt = p; draw();
    });
    function up() { if (pen == null) return; pen = null; fresh(now); }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d && e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!cursor) cursor = { x: N >> 1, y: N >> 1 };
      if (d) { cursor.x = (cursor.x + d[0] + N) % N; cursor.y = (cursor.y + d[1] + N) % N; draw(); }
      else { begin(); set(cursor.x, cursor.y, now[cursor.y * N + cursor.x] ? 0 : 1); fresh(now); }
    });
    cv.addEventListener('blur', function () { if (cursor) { cursor = null; draw(); } });
    fresh(start);
    onResize(cv, draw);
  })();

  // =============================================================== routes
  (function routes() {
    var box = $('tk-rgrid'), svg = $('tk-rsvg'), sel = { x: 1, y: 2 }, cells = [], DIRS = [];
    for (var a = -1; a < 2; a++) for (var b = -1; b < 2; b++) if (a || b) DIRS.push([b, a]);
    var NAME = { '0,-1': 'north', '1,-1': 'north-east', '1,0': 'east', '1,1': 'south-east', '0,1': 'south', '-1,1': 'south-west', '-1,0': 'west', '-1,-1': 'north-west' };
    function list(x, y) {
      return DIRS.map(function (d) { return [d, [x - d[0], y - d[1]]]; })
        .filter(function (r) { return NAME[r[1].join()]; });
    }
    svg.setAttribute('viewBox', '0 0 500 500');
    function show() {
      cells.forEach(function (c) { c.b.setAttribute('aria-pressed', String(c.x === sel.x && c.y === sel.y)); });
      svg.textContent = '';
      var rs = list(sel.x, sel.y), pairs = 0, dbl = null, seen = {};
      function P(x, y) { return [250 + x * 100, 250 + y * 100]; }
      rs.forEach(function (r) {
        var k = r[0].join(), m = r[1].join();
        if (k === m) dbl = r; else if (!seen[m]) { seen[k] = 1; pairs++; }
        var o = P(0, 0), q = P(r[0][0], r[0][1]), e = P(sel.x, sel.y), single = k === m;
        var back = sel.x === 0 && sel.y === 0;
        [16, single ? 7 : 5].forEach(function (w, i) {
          svg.appendChild(S('polyline', { points: [o, q, e].join(' '), fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
            stroke: i ? (single ? '#fff' : ORANGE) : '#0b0b0b', 'stroke-width': i ? w : w - 3, 'stroke-dasharray': i && !single ? '12 11' : 'none' }));
        });
        svg.appendChild(S('circle', { cx: q[0], cy: q[1], r: 10, fill: single ? '#fff' : ORANGE, stroke: '#0b0b0b', 'stroke-width': 3 }));
        if (back) return;
      });
      svg.appendChild(S('circle', { cx: 250, cy: 250, r: 15, fill: '#0b0b0b', stroke: '#fff', 'stroke-width': 5 }));
      var n = rs.length, t = plural(n, 'route') + '. ';
      if (pairs) t += (pairs === 1 ? 'One pair makes' : pairs + ' pairs make') + ' the same two moves in opposite order (dashed), so they cancel. ';
      t += dbl ? 'The route that goes ' + NAME[dbl[0].join()] + ' twice (white) has no partner, so the cell is lit.' : 'Nothing is left over, so the cell is dark.';
      $('tk-rsay').textContent = t;
    }
    for (var y = -2; y <= 2; y++) for (var x = -2; x <= 2; x++) (function (x, y) {
      var n = list(x, y).length, c = el('button', 'tk-cell' + (n % 2 ? ' tk-on' : ''));
      c.appendChild(el('span', '', n));
      c.setAttribute('aria-label', n + ' routes, ' + (n % 2 ? 'lit' : 'dark') + '. Column ' + (x + 3) + ', row ' + (y + 3));
      c.addEventListener('click', function () { sel = { x: x, y: y }; show(); });
      box.appendChild(c); cells.push({ b: c, x: x, y: y });
    })(x, y);
    sel = { x: 2, y: 0 }; show();

    var land = $('tk-land'), step = 16, me = false, W = 340, pad = 30, L = W - 2 * pad;
    land.setAttribute('viewBox', '0 0 ' + W + ' ' + W);
    function X(c) { return pad + (c + 32) / 64 * L; }
    function drawLand() {
      land.textContent = '';
      land.appendChild(S('rect', { x: pad, y: pad, width: L, height: L, fill: '#000', stroke: '#555', 'stroke-dasharray': '4 4' }));
      var wrap = step === 32, spots = DIRS.map(function (d) { return { x: d[0] * step, y: d[1] * step }; });
      land.appendChild(S('circle', { cx: X(0), cy: X(0), r: me ? 11 : 6, fill: me ? GREEN : 'none', stroke: me ? GREEN : '#888', 'stroke-width': 1.5 }));
      spots.forEach(function (s) {
        var r = step < 4 ? 4 : 11;
        land.appendChild(S('circle', { cx: X(s.x), cy: X(s.y), r: r, fill: wrap ? '#0b0b0b' : GREEN, stroke: wrap ? ORANGE : GREEN, 'stroke-width': 2, 'stroke-dasharray': wrap ? '4 3' : 'none' }));
        if (wrap) land.appendChild(S('text', { x: X(s.x), y: X(s.y) + 5, 'text-anchor': 'middle', 'font-size': 14, fill: '#fff' }, s.x && s.y ? 'C' : s.x ? 'A' : 'B'));
      });
      if (step >= 4 && !wrap) land.appendChild(S('text', { x: X(step / 2), y: X(0) - 6, 'text-anchor': 'middle', 'font-size': 13, fill: DIM }, step));
      $('tk-lsay').textContent = wrap
        ? 'Tick 32. Two copies land on A, two on B, four on C. Every count is even, so all eight cancel. ' + (me ? 'Only the original is left: the first frame is back.' : 'The world is empty.')
        : 'Tick ' + step + '. Eight landing spots' + (me ? ' and the original' : '') + ', each hit once, ' + plural(step, 'cell') + ' out. Lit.';
      showD();
    }
    var showD = pick($('tk-doubles'), [1, 2, 4, 8, 16, 32].map(function (n) { return { label: String(n), value: n, title: 'Tick ' + n }; }), function (n) { step = n; drawLand(); }, function () { return step; });
    $('tk-land-self').addEventListener('change', function () { me = this.checked; drawLand(); });
    drawLand();
  })();

  // ================================================================ sides
  (function sides() {
    var box = $('tk-chart'), self = true, sel = 59, data = { true: [], false: [] }, LO = 3, HI = 100;
    var showR = pick($('tk-sides-ctl'), [{ label: 'Count myself too', value: true }, { label: 'Eight neighbours only', value: false }], function (v) { self = v; draw(); }, function () { return self; });
    function words(ticks) {
      var s = ticks / 60;
      if (s < 120) return Math.round(s * 10) / 10 + ' seconds';
      if (s < 7200) return Math.round(s / 60) + ' minutes';
      if (s < 172800) return Math.round(s / 3600) + ' hours';
      if (s < 86400 * 730) return Math.round(s / 86400) + ' days';
      return fmt(Math.round(s / 86400 / 365.25)) + ' years';
    }
    function draw() {
      showR();
      var W = Math.max(280, box.clientWidth), H = 250, l = 46, r = 4, t = 10, b = 40, D = data[self], bw = (W - l - r) / (HI - LO + 1);
      function Y(v) { return H - b - Math.log10(v) / 12.6 * (H - t - b); }
      var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, 'aria-hidden': 'true' });
      [[1, '1'], [1e3, '10³'], [1e6, '10⁶'], [1e9, '10⁹'], [1e12, '10¹²']].forEach(function (k) {
        svg.appendChild(S('line', { x1: l, x2: W - r, y1: Y(k[0]), y2: Y(k[0]), stroke: '#262626' }));
        svg.appendChild(S('text', { x: l - 6, y: Y(k[0]) + 4, 'text-anchor': 'end', 'font-size': 13, fill: DIM }, k[1]));
      });
      for (var n = LO; n <= HI; n++) {
        var f = D[n]; if (!f) continue;
        var x = l + (n - LO) * bw, y = Math.min(Y(f.period), H - b - 3), w = Math.max(1.5, bw - 1.2);
        var pow = C.twoPart(n) === n, on = n === sel;
        svg.appendChild(S('rect', { x: x, y: y, width: w, height: H - b - y, fill: on ? '#fff' : pow ? '#fff3b0' : '#7ba532' }));
        if (f.dies) svg.appendChild(S('text', { x: x + w / 2, y: H - b - 8, 'text-anchor': 'middle', 'font-size': 14, fill: ORANGE }, '×'));
        if (on) svg.appendChild(S('path', { d: 'M' + (x + w / 2) + ' ' + (H - b + 3) + 'l-5 8h10z', fill: '#fff' }));
      }
      [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].forEach(function (n) {
        if (Math.abs(n - sel) > 1 && !(W < 420 && n % 20)) svg.appendChild(S('text', { x: Math.min(l + (n - LO + 0.5) * bw, W - 13), y: H - b + 17, 'text-anchor': 'middle', 'font-size': 13, fill: DIM }, n));
      });
      svg.appendChild(S('text', { x: l, y: H - 4, 'font-size': 13, fill: DIM }, W < 420 ? 'ticks to repeat, by world side' : 'ticks to repeat (log scale), by world side'));
      box.textContent = ''; box.appendChild(svg);
      var g = D[sel], s = 'Side ' + sel + ': ';
      if (!g) s += 'working…';
      else if (g.dies) s += 'everything is dead by tick ' + g.dies + '.';
      else {
        s += 'repeats every ' + plural(g.period, 'tick') + ', ' + words(g.period) + ' at 60 ticks a second' + (g.lead ? ', once the first ' + plural(g.lead, 'tick') + (g.lead === 1 ? ' is' : ' are') + ' over' : '') + '.';
      }
      $('tk-csay').textContent = s;
      box.setAttribute('aria-valuenow', sel); box.setAttribute('aria-valuetext', s);
      box._at = function (px) { return Math.max(LO, Math.min(HI, LO + Math.floor((px / box.clientWidth * W - l) / bw))); };
    }
    function choose(e) { sel = box._at(e.clientX - box.getBoundingClientRect().left); draw(); }
    box.addEventListener('click', choose);
    box.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' && e.buttons === 1) choose(e); });
    box.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10, Home: -200, End: 200 }[e.key];
      if (!d) return;
      e.preventDefault(); sel = Math.max(LO, Math.min(HI, sel + d)); draw();
    });
    // work in slices so the page never stalls
    var queue = [];
    [true, false].forEach(function (m) { for (var n = LO; n <= HI; n++) queue.push([m, n]); });
    function work() {
      var end = performance.now() + 25;
      while (queue.length && performance.now() < end) { var q = queue.shift(); data[q[0]][q[1]] = C.fate(q[1], q[0]); }
      if (queue.length) setTimeout(work, 15);
      draw();
    }
    onResize(box, draw);
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { io.disconnect(); work(); } }, { rootMargin: '600px' });
      io.observe(box);
    } else work();
  })();

  // ============================================================= families
  (function families() {
    var N = 64, K = 9, a = C.place(C.MARK_A, N, 20, 28), rowsB = C.MARK_B.map(function (r) { return r.split(''); });
    var cv = $('tk-fam'), t = $('tk-fam-t'), pix = $('tk-edit'), btn = [];
    function flat(rows) { var o = []; rows.forEach(function (r) { for (var i = 0; i < 7; i++) o.push(r[i] === '#' ? 1 : 0); }); return o; }
    var A = flat(C.MARK_A);
    // exact copies in the real (combined) world: the 7x7 matches and its border is empty
    function copies(g, P) {
      var n = 0;
      for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
        for (var j = -1, ok = true; j < 8 && ok; j++) for (var i = -1; i < 8 && ok; i++) {
          var want = i < 0 || j < 0 || i > 6 || j > 6 ? 0 : P[j * 7 + i];
          if (g[((y + j + N) % N) * N + (x + i + N) % N] !== want) ok = false;
        }
        if (ok) n++;
      }
      return n;
    }
    function draw() {
      var B = flat(rowsB), T = +t.value, b = C.place(rowsB.map(function (r) { return r.join(''); }), N, 44, 36);
      var ga = C.jump(a, N, false, T), gb = C.jump(b, N, false, T), g = ga.map(function (v, i) { return v ^ gb[i]; });
      cv.width = cv.height = N * K;
      var c = cv.getContext('2d');
      c.fillStyle = '#000'; c.fillRect(0, 0, N * K, N * K);
      for (var i = 0; i < N * N; i++) {
        var x = (i % N) * K, y = Math.floor(i / N) * K;
        if (ga[i] && gb[i]) { c.strokeStyle = '#8a8a8a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 2, y + 2); c.lineTo(x + 7, y + 7); c.moveTo(x + 7, y + 2); c.lineTo(x + 2, y + 7); c.stroke(); }
        else if (ga[i]) { c.fillStyle = GREEN; c.fillRect(x, y, K - 1, K - 1); }
        else if (gb[i]) { c.strokeStyle = BLUE; c.lineWidth = 2.5; c.strokeRect(x + 1.5, y + 1.5, K - 4, K - 4); }
      }
      var diff = 0;
      btn.forEach(function (q, i) { q.setAttribute('aria-pressed', String(!!B[i])); var d = B[i] !== A[i]; q.classList.toggle('tk-diff', d); diff += d; });
      var nb = B.some(Boolean), s;
      if (!nb) s = 'B is blank. Click some cells.';
      else if (C.population(g) === 0) s = 'Tick ' + T + ': both families are extinct.';
      else if (!diff) s = 'B is now the same as A. Exact copies in the world: ' + copies(g, A) + '.';
      else { var ca = copies(g, A), cb = copies(g, B); s = 'Tick ' + T + '. Exact copies of A: ' + ca + '. Of B: ' + cb + (ca + cb ? '.' : T > 24 ? '. No whole copies at this tick. Both families vanish at tick 32.' : '. They pass through each other and come out whole at tick ' + (T < 8 ? 8 : T < 16 ? 16 : 24) + '.'); }
      $('tk-fsay').textContent = s;
      $('tk-fam-out').textContent = T;
    }
    for (var i = 0; i < 49; i++) (function (i) {
      var q = el('button'); q.setAttribute('aria-label', 'Row ' + (Math.floor(i / 7) + 1) + ', column ' + (i % 7 + 1));
      q.addEventListener('click', function () { var r = rowsB[Math.floor(i / 7)]; r[i % 7] = r[i % 7] === '#' ? '.' : '#'; draw(); });
      pix.appendChild(q); btn.push(q);
    })(i);
    t.addEventListener('input', draw); draw();

    var svg = $('tk-comp'), s = $('tk-s'), seed = 2, GENS = 200, RUNS = 200;
    function comp() {
      var W = Math.max(270, svg.clientWidth || 400), H = W < 400 ? 280 : 360, l = 44, r = 8, top = 10, b = 38, v = Math.round(+s.value * 100) / 100;
      var runs = C.compete(v, RUNS, GENS, 64, 8, seed);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H); svg.textContent = '';
      function X(k) { return l + k / GENS * (W - l - r); }
      function Y(p) { return H - b - p * (H - b - top); }
      [0, 0.5, 1].forEach(function (p) {
        svg.appendChild(S('line', { x1: l, x2: W - r, y1: Y(p), y2: Y(p), stroke: '#2a2a2a' }));
        svg.appendChild(S('text', { x: l - 6, y: Y(p) + 4, 'text-anchor': 'end', 'font-size': 13, fill: DIM }, p * 100 + '%'));
      });
      [0, 100, 200].forEach(function (k) { svg.appendChild(S('text', { x: X(k), y: H - b + 17, 'text-anchor': k === 200 ? 'end' : k ? 'middle' : 'start', 'font-size': 13, fill: DIM }, k)); });
      svg.appendChild(S('text', { x: l, y: H - 3, 'font-size': 13, fill: DIM }, "generation (up: B's share)"));
      runs.slice(0, 40).forEach(function (q) {
        svg.appendChild(S('polyline', { points: q.map(function (p, k) { return X(k).toFixed(1) + ',' + Y(p).toFixed(1); }).join(' '), fill: 'none', stroke: BLUE, 'stroke-width': 1.3, 'stroke-opacity': 0.55 }));
      });
      var win = 0, lose = 0;
      runs.forEach(function (q) { var e = q[GENS]; if (e === 1) win++; else if (e === 0) lose++; });
      $('tk-s-out').textContent = v.toFixed(2) + '×'; $('tk-seed-n').textContent = 'seed ' + seed;
      $('tk-ssay').textContent = 'After 200 generations B has taken over in ' + win + ' of 200 runs and died out in ' + lose + '.' + (win + lose < 200 ? ' ' + (200 - win - lose) + ' undecided.' : '') + (v === 1 ? ' With no difference in success, only luck is left.' : '');
    }
    s.addEventListener('input', comp);
    $('tk-seed').addEventListener('click', function () { seed++; comp(); });
    onResize(svg, comp); comp();
  })();
})();
