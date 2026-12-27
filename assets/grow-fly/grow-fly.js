/* grow-fly: the figures. The work happens in grow-fly-worker.js. */
(function () {
  'use strict';
  var box = document.querySelector('.gf-src');
  if (!box) return;
  var $ = function (id) { return document.getElementById(id); };
  var BASE = box.getAttribute('data-base');
  var SIZES = [5000, 10000, 15000, 25000, 40000, 100000];
  var KB = { 5000: 21, 10000: 34, 15000: 46, 25000: 71, 40000: 105, 100000: 225 };
  var NAMES = { sugar: 'sugar', bitter: 'bitter', cb0219: 'CB0219', roundup: 'Roundup', cb0480: 'CB0480', rounddown: 'Rounddown', mn9: 'MN9' };
  function num(x) { return Math.round(x).toLocaleString('en-GB'); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svg(tag, attrs, parent, text) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function pressed(b) { return b.getAttribute('aria-pressed') === 'true'; }

  var worker = null, waiting = {}, nid = 1, loads = {};
  function call(msg, done) {
    if (!worker) {
      worker = new Worker(new URL(BASE + 'grow-fly-worker.js', location.href));
      worker.onmessage = function (ev) { var h = waiting[ev.data.id]; delete waiting[ev.data.id]; if (h) h(ev.data); };
      worker.onerror = function (e) {
        Object.keys(waiting).forEach(function (k) { waiting[k]({ error: e.message || 'the background thread failed' }); });
        waiting = {};
      };
    }
    msg.id = nid++; waiting[msg.id] = done; worker.postMessage(msg);
  }
  function load(name) {
    if (!loads[name]) loads[name] = new Promise(function (ok, no) {
      call({ cmd: 'load', name: name, url: new URL(BASE + name + '.bin', location.href).href }, function (m) {
        if (m.error) { delete loads[name]; no(new Error(m.error)); } else ok(m);
      });
    });
    return loads[name];
  }

  // ------------------------------------------------------------ figure 1
  function figGrow(R) {
    var seed = 1, got = {}, loading = false, busy = false, again = false, taste = 'sugar', side = 1, gain = 0;
    var nodice = $('gf-nodice');
    var slider = $('gf-size'), cv = $('gf-raster'), loadB = $('gf-load'), status = $('gf-status');
    var silence = $('gf-silence'), scramble = $('gf-scramble');
    var shown = { times: R.first.times, labels: R.first.rows.map(function (s) { return s.split(' ')[0].toLowerCase(); }), rate: R.first.rate };

    function draw() {
      var W = Math.max(280, cv.parentNode.clientWidth), L = 92, rh = 13, top = 4, n = shown.times.length;
      var rateH = 52, H = top + n * rh + 10 + rateH + 20, dpr = window.devicePixelRatio || 1;
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      var g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      var X = function (ms) { return L + ms / 1000 * (W - L - 4); };
      g.font = '12px Monaco, Menlo, Consolas, monospace'; g.textBaseline = 'middle';
      var prev = null, start = 0;
      shown.times.forEach(function (list, k) {
        var name = shown.labels[k], y = top + k * rh;
        if (name !== prev) {
          var m = 1; while (shown.labels[k + m] === name) m++;
          g.fillStyle = name === 'mn9' ? '#b5e853' : '#bdbdbd'; g.textAlign = 'right';
          g.fillText(NAMES[name], L - 8, y + m * rh / 2);
          g.fillStyle = '#2c2c2c'; g.fillRect(0, y, W, 1);
          prev = name; start = k;
        }
        g.fillStyle = name === 'mn9' ? '#b5e853' : name === 'sugar' || name === 'bitter' ? '#8a8a8a' : '#eaeaea';
        list.forEach(function (t) { g.fillRect(X(t), y + 2, 1.5, rh - 3); });
      });
      var y0 = top + n * rh + 10, peak = Math.max.apply(null, shown.rate.concat([50]));
      g.fillStyle = '#2c2c2c'; g.fillRect(0, y0 - 5, W, 1);
      g.fillStyle = '#6fb4ff';
      shown.rate.forEach(function (v, i) {
        var h = v / peak * rateH;
        g.fillRect(X(i * 5), y0 + rateH - h, Math.max(1, (W - L - 4) / 200 - 0.5), h);
      });
      g.fillStyle = '#bdbdbd'; g.textAlign = 'right';
      g.fillText('all cells', L - 8, y0 + rateH / 2 - 7); g.fillText('per 5 ms', L - 8, y0 + rateH / 2 + 8);
      g.textAlign = 'left'; g.fillText('0', X(0), H - 8);
      g.textAlign = 'right'; g.fillText('1 second', X(1000), H - 8);
    }
    function sizeText() {
      var k = SIZES[+slider.value];
      slider.disabled = !!gain;
      loadB.hidden = !!gain || !!got.female;
      $('gf-sizeout').textContent = gain ? '100,000 rules predicted from 343 KB of genes' : num(k) + ' rules, ' + KB[k] + ' KB';
    }
    function readouts(m) {
      $('gf-mn9').textContent = m.mn9;
      $('gf-edges').textContent = num(m.edges);
      $('gf-active').textContent = num(m.active);
      $('gf-shared').textContent = m.shared ? Math.round(100 * m.shared.share) + '%' : '–';
      $('gf-sharedsub').textContent = m.shared ? 'also in fly ' + m.shared.seed + ' (' + (m.shared.gain ? 'genes' : num(m.shared.size) + ' rules') + (m.shared.scramble ? ', scrambled' : '') + ')' : 'grow a second fly to compare';
    }
    function describe() {
      var w = ['fly ' + seed, gain ? 'genes ×' + gain.toFixed(1) : num(SIZES[+slider.value] / 1000) + 'k rules', taste === 'other' ? 'another sense' : (side ? 'right' : 'left') + ' sugar' + (taste === 'bitter' ? ' + bitter' : '')];
      if (pressed(silence)) w.push('Roundup silenced');
      if (pressed(scramble)) w.push('scrambled');
      if (pressed(nodice)) w.push('no dice');
      return w.join(' · ');
    }
    function run() {
      $('gf-fly').textContent = seed;
      if (!got[source()]) return;
      if (busy) { again = true; return; }
      busy = true;
      var what = describe();
      status.textContent = (gain ? 'Reading the genes, growing fly ' : 'Growing fly ') + seed + ' and simulating 1 s…';
      call({ cmd: 'run', size: gain ? 100000 : SIZES[+slider.value], seed: seed, taste: taste, silence: pressed(silence), scramble: pressed(scramble), side: side, raster: true, compare: true, gain: gain || undefined, sigma: pressed(nodice) ? 0 : undefined }, function (m) {
        busy = false;
        if (m.error) { status.textContent = 'That run failed (' + m.error + ').'; return; }
        shown = m; draw(); readouts(m);
        status.textContent = what + ': MN9 ' + m.mn9 + ' spikes. ' + (m.tExpand ? 'Table predicted from the genes in ' + (m.tExpand / 1000).toFixed(1) + ' s. ' : '') + 'Grown in ' + (m.tGrow / 1000).toFixed(2) + ' s, simulated in ' + ((m.ms - m.tGrow) / 1000).toFixed(2) + ' s.';
        var tb = $('gf-log'), tr = el('tr');
        tr.appendChild(el('td', null, what)); tr.appendChild(el('td', 'gf-num', m.mn9));
        var td = el('td'), bar = el('span', 'gf-bar'); bar.style.width = Math.min(100, m.mn9 / 2.5) + '%'; td.appendChild(bar); tr.appendChild(td);
        tb.insertBefore(tr, tb.firstChild);
        while (tb.children.length > 10) tb.removeChild(tb.lastChild);
        if (again) { again = false; run(); }
      });
    }
    function source() { return gain ? 'genes' : 'female'; }
    function start() {
      var name = source();
      if (loading) return;
      loading = true; loadB.disabled = true;
      status.textContent = gain ? 'Downloading the genes…' : 'Downloading the rule table…';
      load(name).then(function () {
        loading = false; got[name] = true;
        loadB.disabled = false; sizeText();
        if (source() === name) run(); else start();
      }).catch(function (e) { loading = false; loadB.disabled = false; status.textContent = 'Could not load the file (' + e.message + ').'; });
    }
    // any control loads what it needs first
    function act() { sizeText(); $('gf-fly').textContent = seed; if (got[source()]) run(); else start(); }

    loadB.addEventListener('click', start);
    $('gf-new').addEventListener('click', function () { seed++; act(); });
    $('gf-first').addEventListener('click', function () { seed = 1; act(); });
    slider.addEventListener('input', sizeText);
    slider.addEventListener('change', act);
    var tastes = Array.prototype.slice.call(document.querySelectorAll('#gf-grow [data-taste]'));
    tastes.forEach(function (b) {
      b.addEventListener('click', function () {
        taste = b.getAttribute('data-taste');
        tastes.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        act();
      });
    });
    var sideBs = Array.prototype.slice.call(document.querySelectorAll('#gf-grow [data-side]'));
    sideBs.forEach(function (b) {
      b.addEventListener('click', function () {
        side = +b.getAttribute('data-side');
        sideBs.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        $('gf-real').textContent = R.realsugar[side];
        act();
      });
    });
    var genomes = Array.prototype.slice.call(document.querySelectorAll('#gf-grow [data-gain]'));
    genomes.forEach(function (b) {
      b.addEventListener('click', function () {
        gain = +b.getAttribute('data-gain');
        genomes.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        act();
      });
    });
    [silence, scramble, nodice].forEach(function (b) {
      b.addEventListener('click', function () { b.setAttribute('aria-pressed', !pressed(b)); act(); });
    });
    sizeText(); draw();
    readouts({ mn9: R.first.mn9, edges: R.first.edges, active: R.first.active });
    $('gf-real').textContent = R.realsugar[side];
    status.textContent = 'Showing fly 1, computed earlier. Load the table to grow your own.';
    var lastW = cv.parentNode.clientWidth;
    window.addEventListener('resize', function () { if (cv.parentNode.clientWidth !== lastW) { lastW = cv.parentNode.clientWidth; draw(); } });

    return function (size) {
      gain = 0; genomes.forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-gain') === '0'); });
      slider.value = SIZES.indexOf(size); act(); $('gf-grow').scrollIntoView({ block: 'start' }); };
  }

  // ------------------------------------------------------------ figure 2
  function figCurve(R, growAt) {
    var host = $('gf-curve'), cond = 'as is', side = 'right', pick = { kind: 'table', i: 5 };
    var chips = Array.prototype.slice.call(document.querySelectorAll('#gf-sizefig [data-cond]'));
    function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }); return s[s.length >> 1]; }
    function kb(b) { return b < 1e6 ? Math.round(b / 1000) + ' KB' : (b / 1e6).toFixed(1) + ' MB'; }
    function describe() {
      var p = R[pick.kind][pick.i], v = p.mn9[side][cond];
      var what = pick.kind === 'table' ? (p.n > 100000 ? 'All ' + num(p.n) + ' rules' : 'A table of ' + num(p.n) + ' rules')
        : p.n > 2e6 ? 'All ' + num(p.n) + ' real connections' : 'The ' + num(p.n) + ' strongest real connections';
      $('gf-point').textContent = what + ', ' + kb(p.bytes) + '. MN9 in five runs: ' + v.join(', ') + '. Median ' + median(v) + '; the real brain gives ' + R.real[side][cond] + '.';
      var can = pick.kind === 'table' && p.n <= 100000;
      $('gf-use').hidden = !can;
      if (can) $('gf-use').textContent = 'Grow one with ' + num(p.n) + ' rules in the first figure';
    }
    function draw() {
      var W = Math.max(280, host.clientWidth), H = 320, L = 38, Rt = 12, T = 12, B = 40;
      var ymax = 280, x0 = Math.log10(15000), x1 = Math.log10(6e6);
      var X = function (b) { return L + (Math.log10(b) - x0) / (x1 - x0) * (W - L - Rt); };
      var Y = function (v) { return T + (1 - Math.min(v, ymax) / ymax) * (H - T - B); };
      host.textContent = '';
      var s = svg('svg', { width: W, height: H, role: 'group', 'aria-label': 'MN9 spikes against genome size on disk, for rule tables and for lists of the strongest real connections' }, host);
      [0, 50, 100, 150, 200, 250].forEach(function (v) {
        svg('line', { x1: L, x2: W - Rt, y1: Y(v), y2: Y(v), stroke: '#262626' }, s);
        svg('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end', class: 'gf-tick' }, s, v);
      });
      [[3e4, '30 KB'], [1e5, '100 KB'], [3e5, '300 KB'], [1e6, '1 MB'], [4e6, '4 MB']].forEach(function (t) {
        if (W < 420 && t[0] === 3e5) return;
        svg('line', { x1: X(t[0]), x2: X(t[0]), y1: H - B, y2: H - B + 4, stroke: '#888' }, s);
        svg('text', { x: X(t[0]), y: H - B + 17, 'text-anchor': 'middle', class: 'gf-tick' }, s, t[1]);
      });
      svg('text', { x: (L + W - Rt) / 2, y: H - 5, 'text-anchor': 'middle', class: 'gf-tick' }, s, 'size on disk, compressed');
      var real = R.real[side][cond];
      svg('line', { x1: L, x2: W - Rt, y1: Y(real), y2: Y(real), stroke: '#eaeaea', 'stroke-dasharray': '7 4' }, s);
      svg('text', { x: L + 4, y: Y(real) - 5, class: 'gf-tick gf-light' }, s, 'real brain');
      [['wires', '#6fb4ff', '3 3'], ['table', '#b5e853', '']].forEach(function (k) {
        var pts = R[k[0]];
        svg('path', { d: pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.bytes).toFixed(1) + ' ' + Y(median(p.mn9[side][cond])).toFixed(1); }).join(''), fill: 'none', stroke: k[1], 'stroke-width': 2, 'stroke-dasharray': k[2] }, s);
        pts.forEach(function (p, i) {
          var v = p.mn9[side][cond], x = X(p.bytes), y = Y(median(v));
          svg('line', { x1: x, x2: x, y1: Y(Math.min.apply(null, v)), y2: Y(Math.max.apply(null, v)), stroke: k[1], 'stroke-width': 1, opacity: 0.6 }, s);
          if (k[0] === 'table') svg('circle', { cx: x, cy: y, r: 5, fill: k[1] }, s);
          else svg('rect', { x: x - 4.5, y: y - 4.5, width: 9, height: 9, fill: k[1] }, s);
          if (pick.kind === k[0] && pick.i === i) svg('circle', { cx: x, cy: y, r: 10, fill: 'none', stroke: '#fff', 'stroke-width': 2 }, s);
          var hit = svg('circle', { cx: x, cy: y, r: 14, fill: 'transparent', class: 'gf-hit', tabindex: 0, role: 'button', 'data-key': k[0] + i,
            'aria-label': (k[0] === 'table' ? 'rule table, ' : 'real connections, ') + kb(p.bytes) + ', median MN9 ' + median(v) }, s);
          function choose() {
            pick = { kind: k[0], i: i }; draw(); describe();
            var again = host.querySelector('[data-key="' + k[0] + i + '"]'); if (again) again.focus({ preventScroll: true });
          }
          hit.addEventListener('click', choose);
          hit.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
        });
      });
    }
    chips.forEach(function (b) {
      b.addEventListener('click', function () {
        cond = b.getAttribute('data-cond');
        chips.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        draw(); describe();
      });
    });
    var sideChips = Array.prototype.slice.call(document.querySelectorAll('#gf-sizefig [data-cside]'));
    sideChips.forEach(function (b) {
      b.addEventListener('click', function () {
        side = b.getAttribute('data-cside');
        sideChips.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        draw(); describe();
      });
    });
    $('gf-use').addEventListener('click', function () { growAt(R.table[pick.i].n); });
    draw(); describe();
    window.addEventListener('resize', draw);
  }

  // ------------------------------------------------------------ figure 3
  function figSexes(R) {
    var seed = 1, size = 100000, busy = false;
    var runB = $('gf-xrun'), status = $('gf-xstatus');
    var sizes = Array.prototype.slice.call(document.querySelectorAll('#gf-sexes [data-size]'));
    var cases = [['female', 'female'], ['female', 'male'], ['male', 'female'], ['male', 'male']];
    function clear() {
      cases.forEach(function (c) {
        var card = $('gf-x-' + c[0] + '-' + c[1]);
        card.querySelector('[data-v="mn9"]').textContent = '–';
        card.querySelector('[data-v="rest"]').textContent = 'not run yet';
      });
    }
    function go() {
      if (busy) return;
      busy = true; runB.disabled = true;
      $('gf-xnew').disabled = true; sizes.forEach(function (b) { b.disabled = true; });
      clear();
      status.textContent = 'Loading both tables…';
      var k = 0;
      function finish(text) {
        busy = false; runB.disabled = false; $('gf-xnew').disabled = false;
        sizes.forEach(function (b) { b.disabled = false; });
        status.textContent = text;
      }
      function step() {
        if (k === cases.length) { finish('All four grown as fly ' + seed + ' from ' + num(size) + ' rules.'); return; }
        var c = cases[k++];
        status.textContent = 'Growing ' + k + ' of 4…';
        call({ cmd: 'run', rules: c[0], body: c[1], size: size, seed: seed, taste: 'sugar', both: true }, function (m) {
          if (m.error) { finish('That run failed (' + m.error + ').'); return; }
          var card = $('gf-x-' + c[0] + '-' + c[1]);
          card.querySelector('[data-v="mn9"]').textContent = m.mn9;
          card.querySelector('[data-v="rest"]').textContent = num(m.active) + ' cells fired · another sense: ' + m.other;
          step();
        });
      }
      Promise.all([load('female'), load('male')]).then(function () {
        runB.textContent = 'Grow all four';
        step();
      }).catch(function (e) { finish('Could not load the tables (' + e.message + ').'); });
    }
    runB.addEventListener('click', go);
    $('gf-xnew').addEventListener('click', function () { seed++; go(); });
    sizes.forEach(function (b) {
      b.addEventListener('click', function () {
        size = +b.getAttribute('data-size');
        sizes.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        clear(); status.textContent = 'Press the button to grow with ' + num(size) + ' rules.';
      });
    });
    $('gf-realf').textContent = R.realsugar[1];
    $('gf-realm').textContent = R.realmale;
    $('gf-realfo').textContent = Math.min.apply(null, R.realother) + ' to ' + Math.max.apply(null, R.realother);
    $('gf-realmo').textContent = Math.min.apply(null, R.realmaleother) + ' to ' + Math.max.apply(null, R.realmaleother);
  }

  // ------------------------------------------------------------ figure: kinds of genome
  function figDev(D) {
    var host = $('gf-devplot'), metric = 'right';
    var M = {
      right: { max: 350, ticks: [0, 100, 200, 300], line: D.real.right / 2, lineName: 'half of real', unit: '',
        count: function (v) { return 'feeds ' + v.filter(function (x) { return x >= D.real.right / 2; }).length + '/10'; },
        note: 'MN9 spikes on right-side sugar. A fly "feeds" if it reaches half of the real brain\'s ' + D.real.right + '.' },
      bitter: { max: 1, ticks: [0, 0.25, 0.5, 0.75, 1], line: 0.25, lineName: '25%', unit: '%',
        count: function (v) { return 'veto ' + v.filter(function (x) { return x <= 0.25; }).length + '/10'; },
        note: 'MN9 with sugar + bitter, as a share of the same fly\'s sugar response. The real brain gives 0. A veto holds at 25% or less.' },
      other: { max: 280, ticks: [0, 50, 100, 150, 200, 250], line: null, unit: '',
        count: function (v) { return 'max ' + Math.max.apply(null, v); },
        note: 'MN9 spikes when 64 other sensory cells are stimulated instead, worst of three sets. The real brain, on the same three sets, gives at most ' + D.real.other + '.' }
    };
    function draw() {
      var m = M[metric], W = Math.max(280, host.clientWidth), L = 10, Rt = 14, rowH = 52, top = 6;
      var H = top + D.configs.length * rowH + 30;
      var X = function (v) { return L + Math.min(v, m.max) / m.max * (W - L - Rt); };
      host.textContent = '';
      var s = svg('svg', { width: W, height: H, role: 'img', 'aria-label': m.note + ' ' + D.configs.map(function (c) { return c.label + ': ' + m.count(c[metric]); }).join('; ') + '.' }, host);
      m.ticks.forEach(function (v) {
        svg('line', { x1: X(v), x2: X(v), y1: top, y2: H - 28, stroke: '#222' }, s);
        svg('text', { x: X(v), y: H - 12, 'text-anchor': v ? 'middle' : 'start', class: 'gf-tick' }, s, m.unit ? Math.round(v * 100) + '%' : v);
      });
      if (m.line != null) svg('line', { x1: X(m.line), x2: X(m.line), y1: top, y2: H - 28, stroke: '#eaeaea', 'stroke-dasharray': '6 4' }, s);
      D.configs.forEach(function (c, i) {
        var y = top + i * rowH, mid = y + 35, v = c[metric], genes = c.id.charAt(0) === 'g', nodice = c.id.charAt(0) === 'n';
        svg('line', { x1: L, x2: W - Rt, y1: mid, y2: mid, stroke: '#333' }, s);
        svg('text', { x: L, y: y + 13, class: 'gf-tick gf-light gf-halo' }, s, c.label + (W > 520 ? ' · ' : ' ') + Math.round(c.bytes / 1000) + ' KB');
        svg('text', { x: W - Rt, y: y + 13, 'text-anchor': 'end', class: 'gf-tick gf-halo' }, s, m.count(v));
        v.forEach(function (x, k) {
          var cx = X(x), cy = mid + (k % 3 - 1) * 4;
          if (genes) svg('rect', { x: cx - 3.5, y: cy - 3.5, width: 7, height: 7, fill: '#6fb4ff', opacity: 0.85 }, s);
          else svg('circle', { cx: cx, cy: cy, r: 3.8, fill: nodice ? 'none' : '#b5e853', stroke: '#b5e853', 'stroke-width': 1.3, opacity: 0.85 }, s);
        });
        var a = v.slice().sort(function (p, q) { return p - q; }), med = (a[4] + a[5]) / 2;
        svg('line', { x1: X(med), x2: X(med), y1: mid - 10, y2: mid + 10, stroke: '#fff', 'stroke-width': 2 }, s);
      });
      $('gf-devnote').textContent = m.note + (m.line != null ? ' Dashed line: ' + m.lineName + '.' : '');
    }
    var chips = Array.prototype.slice.call(document.querySelectorAll('#gf-devfig [data-metric]'));
    chips.forEach(function (b) {
      b.addEventListener('click', function () {
        metric = b.getAttribute('data-metric');
        chips.forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
        draw();
      });
    });
    draw();
    var lastW = host.clientWidth;
    window.addEventListener('resize', function () { if (host.clientWidth !== lastW) { lastW = host.clientWidth; draw(); } });
  }

  fetch(BASE + 'dev.json').then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(figDev).catch(function (e) { $('gf-devnote').textContent = 'The figure could not load its data (' + e.message + ').'; });

  fetch(BASE + 'results.json').then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (R) {
    var growAt = figGrow(R);
    figCurve(R, growAt);
    figSexes(R);
  }).catch(function (e) {
    box.hidden = false;
    box.textContent = 'The figures could not load their data (' + e.message + ').';
  });
})();
