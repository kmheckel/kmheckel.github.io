/* pond: the figures. All data is static and was computed by _tools/pond-fly.py and pond-worm.py. */
(function () {
  'use strict';
  var box = document.querySelector('.pd-src');
  if (!box) return;
  var BASE = box.getAttribute('data-base');
  var $ = function (id) { return document.getElementById(id); };
  var GREEN = '#b5e853', BLUE = '#6fb4ff', GREY = '#a3a3a3';
  var FONT = '12px Monaco, Menlo, Consolas, monospace';
  function num(x) { return Math.round(x).toLocaleString('en-GB'); }
  function pc(x) { return Math.round(100 * x) + '%'; }
  function canvas(id, height) {
    var c = $(id), W = Math.max(240, c.clientWidth), dpr = window.devicePixelRatio || 1;
    var H = typeof height === 'function' ? height(W) : height;
    c.width = W * dpr; c.height = H * dpr; c.style.height = H + 'px';
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.font = FONT; g.textBaseline = 'middle';
    return { c: c, g: g, W: W, H: H };
  }
  function press(sel, attr, then) {
    var all = document.querySelectorAll(sel);
    Array.prototype.forEach.call(all, function (b) {
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(all, function (o) { o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        then(b.getAttribute(attr));
      });
    });
  }
  function noise(i) { var s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }

  // ---------------------------------------------------------------- dots
  function dots(id, cells, colour, rmax, alpha, ends) {
    var k = canvas(id, 110), g = k.g, L = 10, R = k.W - 10, mid = 46;
    var big = cells.reduce(function (m, c) { return Math.max(m, c[0] + c[1]); }, 1);
    var pad = 10; L += pad; R -= pad;
    g.fillStyle = '#333'; g.fillRect(L, 88, R - L, 1); g.fillRect((L + R) / 2, 4, 1, 84);
    g.fillStyle = colour; g.globalAlpha = alpha;
    cells.forEach(function (c, i) {
      var t = c[0] + c[1], x = L + (R - L) * c[0] / t + (noise(i + 5000) - 0.5) * 2 * pad, r = Math.max(1, rmax * Math.sqrt(t / big));
      g.beginPath(); g.arc(x, mid + (noise(i) - 0.5) * 70, r, 0, 6.2832); g.fill();
    });
    g.globalAlpha = 1; g.fillStyle = GREY;
    g.textAlign = 'left'; g.fillText(ends[0], L, 100);
    g.textAlign = 'right'; g.fillText(ends[1], R, 100);
  }
  function figSwitch(F, W_) {
    var pair = 'dv', sex = 'herm';
    var ENDS = { dv: ['all ventral', 'all dorsal'], ab: ['all backward', 'all forward'], cross: ['same side', 'opposite side'] };
    function draw() {
      // x is the share going to the first number of each pair
      var fly = F.dots.map(function (d) { return [d[1], d[2]]; });
      dots('pd-flydots', fly, GREEN, 4, 0.22, ['all one way', 'all the other']);
      $('pd-flyread').innerHTML = '<b>' + pc(F.dot.syn) + '</b> of synapses come from cells that send at least nine tenths one way (' + num(F.dot.n) + ' cells counted per pair and leg).';
      var d = W_[pair][sex];
      var cells = d.cells.map(function (c) { return pair === 'cross' ? [c[0], c[1]] : pair === 'ab' ? [c[1], c[0]] : [c[0], c[1]]; });
      // dv: c = [dorsal, ventral]; ab: c = [A, B]; cross: [opposite, same]
      dots('pd-wormdots', cells, BLUE, 9, 0.6, ENDS[pair]);
      var share = pair === 'cross' ? d.one : d.share;
      var text = '<b>' + pc(share) + '</b> ';
      if (pair === 'cross') text = 'Now the cells are excitatory motor neurons and the targets are the inhibitory D cells. <b>' + pc(d.share) + '</b> of those synapses reach the D cell that relaxes the opposite side (shuffled labels ' + pc(d.null) + ').';
      else text += 'of premotor contacts come from cells at least nine tenths one-sided. Shuffled motor labels give ' + pc(d.null) + ' (' + d.cells.length + ' cells).';
      $('pd-wormread').innerHTML = text;
    }
    press('#pd-switch [data-w]', 'data-w', function (v) { pair = v; draw(); });
    press('#pd-switch [data-sex]', 'data-sex', function (v) { sex = v; draw(); });
    return draw;
  }

  // ---------------------------------------------------------------- recipe
  function figRecipe(F) {
    var from = $('pd-from'), to = $('pd-to'), g_ = 'hemilineage', n = F.muscles.length, geo, cur;
    F.legs.forEach(function (name, i) {
      [from, to].forEach(function (s) { var o = document.createElement('option'); o.value = i; o.textContent = name + ' leg'; s.appendChild(o); });
    });
    from.value = 0; to.value = 2;
    function short(s) { return s.replace('Sternal ', 'St. ').replace('Sternotrochanter', 'Sternotroch.').replace(' rotator', ' rot.').replace('posterior', 'post.').replace('anterior', 'ant.').replace('extensor', 'ext.').replace('depressor', 'depr.').replace('reductor', 'red.').replace('promotor', 'prom.').replace('remotor', 'rem.').replace('abductor', 'abd.').replace('adductor', 'add.'); }
    function draw() {
      var a = +from.value, b = +to.value, G = F.groupings[g_], M = G.m[a][b];
      var k = canvas('pd-heat', function (W) { var L = W < 500 ? 96 : 150; return Math.min(26, Math.floor((W - L - 4) / n)) * n + 24; });
      var g = k.g, L = k.W < 500 ? 96 : 150, s = Math.min(26, Math.floor((k.W - L - 4) / n));
      var diag = 0, off = 0, best = 0;
      for (var i = 0; i < n; i++) {
        var top = 0;
        for (var j = 0; j < n; j++) {
          var v = M[i * n + j] / 99;
          if (i === j) diag += v; else off += v;
          if (M[i * n + j] > M[i * n + top]) top = j;
          g.fillStyle = 'rgb(' + Math.round(20 + 161 * v) + ',' + Math.round(20 + 212 * v) + ',' + Math.round(20 + 63 * v) + ')';
          g.fillRect(L + j * s, i * s, s - 1, s - 1);
        }
        if (top === i) best++;
        g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(L + i * s + 0.5, i * s + 0.5, s - 2, s - 2);
        g.fillStyle = GREY; g.textAlign = 'right';
        g.font = (k.W < 500 ? '9px' : '11px') + ' Monaco, Menlo, monospace';
        g.fillText(short(F.muscles[i]).slice(0, k.W < 500 ? 17 : 22), L - 5, i * s + s / 2);
      }
      g.textAlign = 'left'; g.fillText('same order across →', L, n * s + 12);
      var score = (diag / n - off / (n * (n - 1))) / G.lr;
      var idx = { 'hemilineage': 0, 'cell type': 1, 'type, in all six legs': 2, 'random bags of types': 3 };
      $('pd-score').innerHTML = (a === b ? 'A leg against itself always matches perfectly, so this is not a test. Choose two different legs. ' :
        'This pair of legs scores <b>' + score.toFixed(2) + '</b> (1.00 is as good as left against right). ') +
        best + ' of ' + n + ' rows are brightest on the diagonal.<br>Averages in the post for ' + g_ + ': front to middle ' + G.score[0].toFixed(2) +
        ', front to hind ' + G.score[1].toFixed(2) + ', middle to hind ' + G.score[2].toFixed(2) + '.' +
        (idx[g_] === 3 ? ' (Random bags: mean of 20 draws; the picture shows one of them.)' : '');
      geo = { L: L, s: s }; cur = M;
    }
    $('pd-heat').addEventListener('click', function (e) {
      var r = e.target.getBoundingClientRect();
      var j = Math.floor((e.clientX - r.left - geo.L) / geo.s), i = Math.floor((e.clientY - r.top) / geo.s);
      if (i >= 0 && i < n && j >= 0 && j < n) $('pd-cell').textContent = F.muscles[i] + ' against ' + F.muscles[j] + ': similarity ' + (cur[i * n + j] / 99).toFixed(2);
    });
    from.addEventListener('change', draw); to.addEventListener('change', draw);
    press('#pd-recipe [data-g]', 'data-g', function (v) { g_ = v; $('pd-cell').textContent = 'Tap a square.'; draw(); });
    return draw;
  }

  // ---------------------------------------------------------------- wiring
  function figWire(W_) {
    var w = W_.wire, n = w.x.length, slot, step, drawn = [], cost, timer = null, seed = 7;
    function rand() { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }
    function reset() {
      clearInterval(timer); timer = null;
      slot = w.x.map(function (_, i) { return i; }); step = 0; drawn = []; cost = w.real;
      $('pd-swap').textContent = 'Swap to improve';
    }
    function hue(i) { var t = w.x[i]; return 'hsl(' + Math.round(70 + 200 * t) + ',80%,62%)'; }
    function draw(label) {
      var k = canvas('pd-hist', 170), g = k.g, L = 6, R = k.W - 6, base = 132;
      var X = function (v) { return L + (R - L) * v / 1.5; };
      var max = Math.max.apply(null, w.hist);
      g.fillStyle = BLUE;
      w.hist.forEach(function (c, i) { if (c) g.fillRect(X(i * w.bin), base - Math.max(1, c / max * 110), Math.max(1, X(w.bin) - X(0) - 1), Math.max(1, c / max * 110)); });
      g.fillStyle = '#eaeaea';
      drawn.forEach(function (v) { g.fillRect(X(v), base + 2, 1.5, 8); });
      function mark(v, colour, text, y, align) {
        g.fillStyle = colour; g.fillRect(X(v) - 1, y + 7, 2, base - y - 7);
        g.textAlign = align; g.fillText(text, X(v), y);
      }
      mark(w.real, GREEN, 'real ' + w.real.toFixed(2), 34, 'center');
      mark(w.best, '#ff9d5c', 'swapped ' + w.best.toFixed(2), 12, 'left');
      if (step > 0 && cost !== w.real) mark(cost, '#fff', 'now ' + cost.toFixed(2), 56, 'center');
      g.fillStyle = GREY; g.textAlign = 'left'; g.fillText('0', X(0), 156);
      g.textAlign = 'center'; g.fillText('1 = shuffled', X(1), 156); g.fillText('wire cost', X(0.4), 156);
      var b = canvas('pd-body', 46), h = b.g;
      h.strokeStyle = '#444'; h.strokeRect(2.5, 6.5, b.W - 5, 32);
      for (var i = 0; i < n; i++) { h.fillStyle = hue(i); h.fillRect(3 + (b.W - 7) * w.x[slot[i]], 9 + noise(i) * 20, 2, 7); }
      $('pd-histread').innerHTML = label || ('The real layout costs <b>' + w.real.toFixed(2) + '</b> of a shuffled one. The cheapest of ' + num(w.shuffles) + ' shuffles cost ' + w.min.toFixed(2) + '.');
    }
    $('pd-shuffle').addEventListener('click', function () {
      reset();
      var v = w.sample[Math.floor(rand() * w.sample.length)];
      drawn = this._d = (this._d || []).concat(v); cost = v;
      // show a fresh random layout in the body strip
      for (var i = n - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = slot[i]; slot[i] = slot[j]; slot[j] = t; }
      draw('A shuffled worm: cost <b>' + v.toFixed(2) + '</b>. Shuffles so far: ' + drawn.length + ', the cheapest ' + Math.min.apply(null, drawn).toFixed(2) + '. The real worm is at ' + w.real.toFixed(2) + '.');
    });
    function advance() {
      if (step >= w.steps.length) return stop();
      var p = w.steps[step++];
      for (var q = 0; q < p.s.length; q += 2) { var t = slot[p.s[q]]; slot[p.s[q]] = slot[p.s[q + 1]]; slot[p.s[q + 1]] = t; }
      cost = p.c;
      draw(num(p.k) + ' of ' + num(w.swaps) + ' swaps: cost <b>' + p.c.toFixed(2) + '</b>. Real worm ' + w.real.toFixed(2) + '.');
      if (step >= w.steps.length) stop('No swap of two neurons helps any more. Cost <b>' + w.best.toFixed(2) + '</b>, which is ' + (w.real / w.best).toFixed(1) + ' times cheaper than the real worm. Head and tail colours are now mixed.');
    }
    function stop(text) { clearInterval(timer); timer = null; $('pd-swap').textContent = 'Swap to improve'; if (text) $('pd-histread').innerHTML = text; }
    $('pd-swap').addEventListener('click', function () {
      if (timer) { stop(); return; }
      if (step === 0 || step >= w.steps.length) reset();
      this.textContent = 'Pause';
      advance(); timer = setInterval(advance, 70);
    });
    $('pd-reset').addEventListener('click', function () { reset(); this.ownerDocument.getElementById('pd-shuffle')._d = []; draw(); });
    reset();
    return function () { draw(timer || step ? $('pd-histread').innerHTML : undefined); };
  }

  function figGrowth(W_) {
    var d = W_.dev;
    return function () {
      var k = canvas('pd-grow', 190), g = k.g, w = k.W / d.syn.length, max = Math.max.apply(null, d.syn);
      d.syn.forEach(function (v, i) {
        var h = v / max * 140;
        g.fillStyle = BLUE; g.fillRect(i * w + 3, 160 - h, w - 6, h);
        g.textAlign = 'center'; g.fillStyle = '#eaeaea'; g.fillText(k.W < 420 ? (v / 1000).toFixed(1) + 'k' : num(v), i * w + w / 2, 151 - h);
        g.fillStyle = GREY; g.fillText(d.stage[i] === 'adult' && k.W < 420 ? 'ad.' : d.stage[i], i * w + w / 2, 175);
      });
    };
  }

  function get(name) { return fetch(BASE + name + '.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  Promise.all([get('fly'), get('worm')]).then(function (d) {
    var draws = [figSwitch(d[0], d[1]), figRecipe(d[0]), figWire(d[1]), figGrowth(d[1])];
    var all = function () { draws.forEach(function (f) { f(); }); };
    all();
    var last = document.documentElement.clientWidth, t;
    window.addEventListener('resize', function () {
      if (document.documentElement.clientWidth === last) return;
      last = document.documentElement.clientWidth; clearTimeout(t); t = setTimeout(all, 150);
    });
  }).catch(function (e) {
    ['pd-flyread', 'pd-score', 'pd-histread'].forEach(function (i) { $(i).textContent = 'The figure data did not load (' + e.message + ').'; });
  });
})();
