/* Figures for "The perfect image generator is a photocopier". Needs photocopier-core.js. */
(function () {
  'use strict';
  var C = window.PCCore, W = C.W, H = C.H, P = C.P, T = C.STEPS, N = 200, FIRST = 1;
  var WIDTHS = [3, 5, 7, 9, 13, 17, 23, 29, 35, 43, 57];
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var base = document.querySelector('script[src*="photocopier.js"]').src.replace(/photocopier\.js.*$/, '');
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(text, fn) { var b = el('button', 'pc-btn', text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function size(w) { return w >= C.FULL ? 'whole image' : w + ' × ' + w + ' pixels'; }
  function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][n] || 'th'); }
  function visible(node, fn) {
    if (!('IntersectionObserver' in window)) { fn(true); return; }
    new IntersectionObserver(function (es) { fn(es[es.length - 1].isIntersecting); }, { rootMargin: '80px' }).observe(node);
  }

  // ------------------------------------------------------------- the engine
  // One request at a time, in a Worker when there is one.
  var pending = {}, nextId = 1, worker = null;
  try {
    worker = new Worker(base + 'photocopier-worker.js');
    worker.onmessage = function (e) { var q = pending[e.data.id]; delete pending[e.data.id]; if (q) q.done(e.data.out); };
    worker.onerror = function (e) {
      e.preventDefault(); worker = null;
      var old = pending; pending = {};
      Object.keys(old).forEach(function (k) { ask(old[k].m, old[k].done); });
    };
  } catch (err) { worker = null; }
  var sets = {};
  function hands(seed) { return sets[seed] || (sets[seed] = C.dataset(N, seed)); }
  var spare = null;
  function ask(m, done) {
    m.n = N; m.id = nextId++;
    if (worker) { pending[m.id] = { m: m, done: done }; worker.postMessage(m); return; }
    setTimeout(function () { var D = hands(m.data); spare = spare || C.buffers(D); done(C.job(D, spare, m)); }, 0);
  }

  // --------------------------------------------------------------- drawing
  var OFF = [16, 19, 12], ON = [181, 232, 83];
  function shade(v, dim) {
    var u = Math.max(0, Math.min(1, (v + 1) / 2)), d = dim || 1;
    return 'rgb(' + OFF.map(function (o, k) { return Math.round((o + (ON[k] - o) * u) * d); }).join(',') + ')';
  }
  var CELL = 16;
  // Draws an image; `box` = {i, r} dims everything outside the patch of radius r around pixel i.
  function paint(cv, im, box) {
    var c = CELL, g = cv.getContext('2d');
    if (cv.width !== W * c) { cv.width = W * c; cv.height = H * c; }
    var bx = box ? box.i % W : 0, by = box ? box.i / W | 0 : 0;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var inside = !box || (Math.abs(x - bx) <= box.r && Math.abs(y - by) <= box.r);
      g.fillStyle = shade(im[y * W + x], inside ? 1 : 0.38);
      g.fillRect(x * c, y * c, c, c);
    }
    if (box) {
      var x0 = Math.max(0, bx - box.r), y0 = Math.max(0, by - box.r), x1 = Math.min(W, bx + box.r + 1), y1 = Math.min(H, by + box.r + 1);
      g.lineWidth = 3; g.strokeStyle = '#fff'; g.strokeRect(x0 * c + 1.5, y0 * c + 1.5, (x1 - x0) * c - 3, (y1 - y0) * c - 3);
      g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeRect(bx * c, by * c, c, c);
      g.lineWidth = 3; g.strokeStyle = '#fff'; g.strokeRect(bx * c, by * c, c, c);
    }
  }
  function paintNear(cv, p, im) {
    paint(cv, p);
    if (!im) return;
    var g = cv.getContext('2d'), c = CELL;
    for (var i = 0; i < P; i++) {
      var a = p[i] > 0, b = im[i] > 0, x = i % W * c, y = (i / W | 0) * c;
      if (a === b) continue;
      if (a) { g.fillStyle = shade(-1); g.fillRect(x, y, c, c); g.lineWidth = 2; g.strokeStyle = shade(1); g.strokeRect(x + 2, y + 2, c - 4, c - 4); }
      else { g.fillStyle = '#f08a4b'; g.beginPath(); g.arc(x + c / 2, y + c / 2, c / 3.4, 0, 7); g.fill(); }
    }
  }
  function thumb(cv, im) {
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    for (var i = 0; i < P; i++) { g.fillStyle = shade(im[i]); g.fillRect(i % W, i / W | 0, 1, 1); }
  }
  function histogram(box, counts, from, to) {
    var max = 1, k;
    for (k = from; k <= to; k++) max = Math.max(max, counts[k] || 0);
    if (box.children.length !== to - from + 1) {
      box.textContent = '';
      for (k = from; k <= to; k++) {
        var d = el('div', 'pc-col' + (k === 5 ? ' pc-real' : ''));
        d.appendChild(el('b')); d.appendChild(el('i')); d.appendChild(el('span', null, k));
        box.appendChild(d);
      }
      var ax = el('p', 'pc-axis', 'fingers (every training hand has 5)');
      box.parentNode.insertBefore(ax, box.nextSibling);
    }
    for (k = from; k <= to; k++) {
      var n = counts[k] || 0, col = box.children[k - from];
      col.children[0].textContent = n || '';
      col.children[1].style.height = n / max * 72 + '%';
    }
    var words = [];
    for (k = from; k <= to; k++) if (counts[k]) words.push(k + ' fingers: ' + counts[k]);
    box.setAttribute('aria-label', words.join(', ') || 'Nothing counted yet');
  }

  // ========================================================= 1. dream a hand
  var S = { width: 7, look: 0, data: FIRST, target: 40, list: [], sel: 4, run: 0, on: false, busy: false, frame: 0 };
  var openSelected = null; // set by the second figure
  var PRESETS = [
    { name: 'See everything', width: 57, look: 0 },
    { name: 'See 7 × 7', width: 7, look: 0 },
    { name: 'Look first, then 7 × 7', width: 7, look: 10 }
  ];
  function dreamFigure() {
    var ws = $('pc-width'), ls = $('pc-look');
    ws.min = 0; ws.max = WIDTHS.length - 1; ws.step = 1;
    PRESETS.forEach(function (p) {
      p.b = button(p.name, function () { S.width = p.width; S.look = p.look; restart(); });
      $('pc-presets').appendChild(p.b);
    });
    ws.addEventListener('input', function () { S.width = WIDTHS[+ws.value]; later(); });
    ls.addEventListener('input', function () { S.look = +ls.value; later(); });
    $('pc-replay').addEventListener('click', function () { show(S.sel, true); });
    $('pc-more').addEventListener('click', function () { S.target += 40; pump(); });
    $('pc-data').addEventListener('click', function () { S.data++; restart(); });
    $('pc-reset').addEventListener('click', function () { S.width = 7; S.look = 0; S.data = FIRST; S.sel = 4; restart(); });
    var timer;
    function later() { labels(); clearTimeout(timer); timer = setTimeout(restart, 180); }
    paint($('pc-main'), C.noise(S.sel));
    paint($('pc-near'), new Float32Array(P).fill(-1));
    restart();
    visible($('pc-dream'), function (v) { S.on = v; if (v) pump(); });
  }
  function labels() {
    var ws = $('pc-width'), i = WIDTHS.indexOf(S.width);
    ws.value = i; ws.setAttribute('aria-valuetext', size(S.width));
    $('pc-width-out').textContent = size(S.width);
    $('pc-look').value = S.look;
    $('pc-look-out').textContent = S.look + ' of ' + T;
    PRESETS.forEach(function (p) { p.b.setAttribute('aria-pressed', p.width === S.width && p.look === S.look); });
  }
  function restart() {
    S.run++; S.list = []; S.target = 40; S.shown = false; S.first = true;
    S.sel = Math.min(S.sel, 39);
    labels(); $('pc-gallery').textContent = '';
    tally(); pump();
  }
  function request(seed, trace, done) {
    var run = S.run;
    ask({ data: S.data, seed: seed, width: S.width, look: S.look, trace: trace }, function (o) { if (run === S.run) done(o); });
  }
  function pump() {
    if (!S.on || S.inFlight === S.run) return;
    if (S.first) { S.first = false; show(S.sel, true); }
    if (S.list.length >= S.target) return;
    S.inFlight = S.run;
    request(S.list.length, false, function (o) {
      S.inFlight = 0; S.list.push(o); addThumb(o); tally();
      if (S.list.length === S.target) {
        var n = S.list.length;
        $('pc-live').textContent = n + ' dreams. ' + $('pc-hist').getAttribute('aria-label') + '. ' + $('pc-s-copy').textContent + ' exact copies.';
      }
      pump();
    });
  }
  function tally() {
    var h = {}, copy = 0, clean = 0, n = S.list.length;
    S.list.forEach(function (o) { h[o.info.fingers] = (h[o.info.fingers] || 0) + 1; copy += !o.info.diff; clean += o.info.clean; });
    histogram($('pc-hist'), h, 0, 9);
    $('pc-total').textContent = n + ' of ' + S.target;
    $('pc-s-copy').textContent = n ? copy + '/' + n : '–';
    $('pc-s-five').textContent = n ? (h[5] || 0) + '/' + n : '–';
    $('pc-s-clean').textContent = n ? clean + '/' + n : '–';
  }
  function addThumb(o) {
    var g = $('pc-gallery'), b = el('button', 'pc-thumb'), cv = el('canvas');
    b.type = 'button'; b.dataset.seed = o.seed; thumb(cv, o.im);
    b.appendChild(cv); b.appendChild(el('span', null, o.info.fingers + (o.info.clean ? '' : '*') + (o.info.diff ? '' : ' copy')));
    b.setAttribute('aria-label', 'Dream ' + (o.seed + 1) + ': ' + o.info.fingers + ' fingers' + (o.info.clean ? '' : ', malformed') + (o.info.diff ? '' : ', exact copy'));
    b.setAttribute('aria-pressed', o.seed === S.sel);
    b.addEventListener('click', function () { show(o.seed, true); });
    g.appendChild(b);
    while (g.children.length > 40) g.removeChild(g.firstChild);
  }
  function show(seed, animate) {
    S.sel = seed;
    var token = ++S.frame;
    Array.prototype.forEach.call($('pc-gallery').children, function (b) { b.setAttribute('aria-pressed', +b.dataset.seed === seed); });
    request(seed, true, function (o) {
      if (token !== S.frame) return;
      var tr = o.trace, k = animate && !still ? 0 : tr.length - 1, last = 0;
      $('pc-summary').textContent = '';
      function tick(t) {
        if (token !== S.frame) return;
        if (S.on && t - last > 70) {
          last = t;
          paint($('pc-main'), tr[k].x);
          var near = C.nearest(hands(S.data), tr[k].x0);
          $('pc-step').textContent = 'step ' + k + ' of ' + T;
          $('pc-near-n').textContent = '#' + (near.index + 1);
          if (k === tr.length - 1) { finish(o); return; }
          paintNear($('pc-near'), hands(S.data)[near.index]);
          k++;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }
  function finish(o) {
    var i = o.info;
    paintNear($('pc-near'), hands(S.data)[i.nearest], o.im);
    $('pc-near-n').textContent = '#' + (i.nearest + 1);
    $('pc-main').setAttribute('aria-label', 'Dream ' + (o.seed + 1) + ', a hand with ' + i.fingers + ' fingers');
    $('pc-summary').textContent = 'Dream ' + (o.seed + 1) + ' has ' + i.fingers + ' finger' + (i.fingers === 1 ? '' : 's') + '. ' +
      (i.diff ? 'It differs from training hand #' + (i.nearest + 1) + ', the closest of the 200, in ' + i.diff + ' of ' + P + ' pixels.'
        : 'It is training hand #' + (i.nearest + 1) + ', pixel for pixel.');
  }

  // ========================================================= 2. the votes
  var V = { width: 7, look: 0, data: FIRST, seed: 4, k: 12, i: 0, tr: null, which: 0 };
  function votesFigure() {
    var opts = [
      { name: 'Six fingers, 7 × 7', get: function () { return { width: 7, look: 0, data: FIRST, seed: 4 }; } },
      { name: 'A copy, whole image', get: function () { return { width: 57, look: 0, data: FIRST, seed: 4 }; } },
      { name: 'The dream shown above', get: function () { return { width: S.width, look: S.look, data: S.data, seed: S.sel }; } }
    ];
    opts.forEach(function (o, n) {
      o.b = button(o.name, function () { open(o.get(), n); });
      $('pc-v-presets').appendChild(o.b);
    });
    function open(q, n) {
      V.width = q.width; V.look = q.look; V.data = q.data; V.seed = q.seed; V.k = 12;
      opts.forEach(function (o, m) { o.b.setAttribute('aria-pressed', m === n); });
      var token = V.token = (V.token || 0) + 1;
      ask({ data: V.data, seed: V.seed, width: V.width, look: V.look, trace: true }, function (o) {
        if (token !== V.token) return;
        V.tr = o.trace; V.fingers = C.fingers(o.im);
        V.ords = hands(V.data).map(function (p) {
          var row = new Int8Array(W);
          C.fingers(p).forEach(function (f, j) { for (var c = 0; c < f.w; c++) row[f.x + c] = j + 1; });
          return row;
        });
        var f = V.fingers[Math.min(3, V.fingers.length - 1)];
        V.i = C.KNUCKLE * W + (f ? f.x : 14);
        draw();
      });
    }
    var st = $('pc-v-step'), cv = $('pc-v-main');
    st.addEventListener('input', function () { V.k = +st.value; if (V.tr) draw(); });
    cv.addEventListener('click', function (e) {
      var b = cv.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / b.width * W), y = Math.floor((e.clientY - b.top) / b.height * H);
      if (V.tr && x >= 0 && y >= 0 && x < W && y < H) { V.i = y * W + x; draw(); }
    });
    cv.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d || !V.tr) return;
      e.preventDefault();
      V.i = Math.max(0, Math.min(H - 1, (V.i / W | 0) + d[1])) * W + Math.max(0, Math.min(W - 1, V.i % W + d[0]));
      draw();
    });
    open(opts[0].get(), 0);
  }
  function draw() {
    // Step number V.k (0..30) shows the image after that many steps; its votes drive the next one.
    var f = V.tr[V.k], D = hands(V.data), kk = Math.max(1, f.k), width = kk > T - V.look ? C.FULL : V.width, r = (width - 1) / 2;
    var y = V.i / W | 0, x = V.i % W;
    $('pc-v-step').value = V.k;
    $('pc-v-step-out').textContent = V.k + ' of ' + T;
    $('pc-v-title').textContent = V.k === T ? 'The finished dream' : 'The image after ' + V.k + ' steps';
    paint($('pc-v-main'), f.x, { i: V.i, r: r });
    var w = C.votesAt(D, f.x, width, kk, V.i), order = w.map(function (_, n) { return n; }).sort(function (a, b) { return w[b] - w[a]; });
    var box = $('pc-voters');
    box.textContent = '';
    order.slice(0, 4).forEach(function (n) {
      var d = el('div', 'pc-voter'), c = el('canvas'), ink = D[n][V.i] > 0, o = V.ords[n][x];
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Training hand ' + (n + 1));
      paint(c, D[n], { i: V.i, r: r });
      d.appendChild(c);
      d.appendChild(el('b', null, '#' + (n + 1) + ' · ' + (w[n] * 100).toFixed(w[n] < 0.1 ? 1 : 0) + '%'));
      d.appendChild(el('span', null, ink ? (y > C.KNUCKLE ? ' says: palm' : ' says: ' + ordinal(o) + ' finger') : ' says: blank'));
      box.appendChild(d);
    });
    var ink = 0, voters = 0;
    w.forEach(function (p, n) { if (D[n][V.i] > 0) ink += p; if (p > 0.005) voters++; });
    $('pc-v-sum').textContent = voters + ' of ' + N + ' training hands hold more than 0.5% of this pixel\'s vote. Together the votes say ink with weight ' + Math.round(ink * 100) + '%.';
    // which finger am I?
    var host = $('pc-ord'), focus = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.f;
    host.textContent = '';
    if (!V.fingers.length) { host.textContent = 'This dream has no fingers.'; return; }
    var t = el('table'), hr = el('tr'), th = el('thead'), tb = el('tbody'), corner = el('th', null, 'dream');
    corner.scope = 'col'; hr.appendChild(corner);
    var cols = V.fingers.map(function (g, j) {
      var h = el('th'), b = button(String(j + 1), function () { V.i = C.KNUCKLE * W + g.x; draw(); });
      b.dataset.f = 'f' + j; b.setAttribute('aria-label', 'Box finger ' + (j + 1) + ' of the dream');
      b.setAttribute('aria-pressed', y === C.KNUCKLE && x >= g.x && x < g.x + g.w);
      h.scope = 'col'; h.appendChild(b); hr.appendChild(h);
      var v = [0, 0, 0, 0, 0, 0];
      for (var c = 0; c < g.w; c++) C.votesAt(D, f.x, width, kk, C.KNUCKLE * W + g.x + c).forEach(function (p, n) { v[V.ords[n][g.x + c]] += p / g.w; });
      return v;
    });
    th.appendChild(hr);
    [1, 2, 3, 4, 5, 0].forEach(function (o) {
      var tr = el('tr'), h = el('th', null, o ? ordinal(o) : 'none'); h.scope = 'row'; tr.appendChild(h);
      cols.forEach(function (v) {
        var p = Math.round(v[o] * 100), td = el('td', null, p ? p + '%' : '·'), a = v[o];
        td.style.background = shade(a * 2 - 1); if (a > 0.45) td.style.color = '#0b0b0b'; else if (p) td.style.color = '#eaeaea';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    t.appendChild(th); t.appendChild(tb); host.appendChild(t);
    if (focus) { var again = host.querySelector('[data-f="' + focus + '"]'); if (again) again.focus(); }
  }

  // ==================================================== 3. the exact count
  function countFigure() {
    var rows = C.allRows(), s = $('pc-c-width'), memo = {};
    function go() {
      var w = +s.value, h = memo[w] || (memo[w] = C.legalRows(rows, w)), total = 0;
      Object.keys(h).forEach(function (k) { total += h[k]; });
      $('pc-c-out').textContent = w + ' pixels';
      histogram($('pc-c-hist'), h, 1, 9);
      $('pc-c-sum').textContent = total.toLocaleString('en') + ' rows pass every local check. ' + h[5] + ' of them (' + Math.round(h[5] / total * 100) +
        '%) have five fingers' + (total === rows.length ? ', and those are exactly the real hands.' : ', and those are the real hands. The rest are fakes that no window of this size on this row can catch.');
    }
    s.addEventListener('input', go);
    go();
  }

  dreamFigure(); votesFigure(); countFigure();

  // Links in the text that load a setting into the first figure.
  document.querySelectorAll('[data-pc]').forEach(function (a) {
    a.addEventListener('click', function () { var q = a.dataset.pc.split(','); S.width = +q[0]; S.look = +q[1] || 0; S.data = FIRST; S.sel = 4; restart(); $('pc-dream').scrollIntoView({ behavior: still ? 'auto' : 'smooth' }); });
  });
})();
