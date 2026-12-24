/* Draws the single-neuron figure. Needs spikes-core.js first. */
(function () {
  'use strict';
  var C = window.SpikesCore;
  var fig = document.getElementById('sp-neuron');
  if (!fig || !C) return;

  var INPUT = '010010001010000100101000000010010101000001001000101000010010'.split('').map(Number);
  var RATE = 0.0015, CLIP = 0.04, MAX_W = 1.5, MAX_STEPS = 80;
  var GREEN = '#b5e853', BLUE = '#338ced', INK = '#eaeaea', LINE = '#4a4a4a', GRID = '#262626';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var PRESETS = [
    { label: 'Learn 8 spikes', w: 0.3, beta: 0.9, target: 8, surrogate: 'triangular' },
    { label: 'Use the true derivative', w: 0.3, beta: 0.9, target: 8, surrogate: 'none' },
    { label: 'A silent neuron', w: 0.1, beta: 0.9, target: 8, surrogate: 'triangular' },
    { label: 'Wake it with a long tail', w: 0.1, beta: 0.9, target: 8, surrogate: 'arctan' }
  ];

  var state = {}, start = {}, timer = null, steps = 0;
  function $(id) { return document.getElementById(id); }

  // ------------------------------------------------------------------- svg
  var NS = 'http://www.w3.org/2000/svg';
  function svg(host, w, h, label) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', label);
    host.replaceChildren(s);
    return s;
  }
  function add(parent, tag, attrs, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  function path(points) {
    return points.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('');
  }
  // Each figure is drawn at its real width, so text keeps its size on a phone.
  function width(id) { return Math.max(260, Math.round($(id).clientWidth)); }

  // --------------------------------------------------------------- tooltip
  var tip = document.createElement('div');
  tip.className = 'mx-tip';
  document.body.appendChild(tip);
  function showTip(ev, value, label) {
    var a = document.createElement('div'), b = document.createElement('div');
    a.className = 'mx-tip-v'; a.textContent = value;
    b.className = 'mx-tip-l'; b.textContent = label;
    tip.replaceChildren(a, b);
    tip.style.display = 'block';
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, ev.clientX + 14) + 'px';
    tip.style.top = Math.max(8, ev.clientY - tip.offsetHeight - 10) + 'px';
  }
  function hideTip() { tip.style.display = 'none'; }

  // --------------------------------------------------------------- drawing
  var LEFT = 34, RIGHT = 8;

  function hoverSteps(s, w, h, r) {
    var line = add(s, 'line', { y1: 0, y2: h, stroke: '#777', 'stroke-width': 1, visibility: 'hidden' });
    var dx = (w - LEFT - RIGHT) / INPUT.length;
    var hit = add(s, 'rect', { x: LEFT, y: 0, width: w - LEFT - RIGHT, height: h, fill: 'transparent' });
    hit.addEventListener('pointermove', function (ev) {
      var box = s.getBoundingClientRect();
      var t = Math.floor(((ev.clientX - box.left) * w / box.width - LEFT) / dx);
      t = Math.max(0, Math.min(INPUT.length - 1, t));
      var x = LEFT + (t + 0.5) * dx;
      line.setAttribute('x1', x); line.setAttribute('x2', x);
      line.setAttribute('visibility', 'visible');
      showTip(ev, 'V = ' + r.V[t].toFixed(2) + (r.s[t] ? ', fires' : ''),
        'step ' + t + ', surrogate ' + r.g[t].toFixed(3) + (INPUT[t] ? ', input spike' : ''));
    });
    hit.addEventListener('pointerleave', function () { line.setAttribute('visibility', 'hidden'); hideTip(); });
  }

  function drawTrace(r) {
    var w = width('sp-trace'), h = 218, top = 52, bottom = 176, dx = (w - LEFT - RIGHT) / INPUT.length;
    var s = svg($('sp-trace'), w, h, 'Input spikes, membrane potential and ' + r.count + ' output spikes over 60 steps');
    var max = Math.max(1.5, Math.max.apply(null, r.V) * 1.05);
    var min = Math.min(0, Math.min.apply(null, r.V));
    function X(t) { return LEFT + (t + 0.5) * dx; }
    function Y(v) { return bottom - (v - min) / (max - min) * (bottom - top); }
    add(s, 'text', { x: LEFT, y: 11 }, 'input');
    add(s, 'text', { x: LEFT, y: h - 2 }, 'output');
    add(s, 'line', { x1: LEFT, x2: w - RIGHT, y1: Y(0), y2: Y(0), stroke: LINE });
    add(s, 'line', { x1: LEFT, x2: w - RIGHT, y1: Y(1), y2: Y(1), stroke: INK, 'stroke-dasharray': '4 4' });
    add(s, 'text', { x: LEFT - 6, y: Y(0) + 4, 'text-anchor': 'end' }, '0');
    add(s, 'text', { x: LEFT - 6, y: Y(1) + 4, 'text-anchor': 'end' }, '1');
    add(s, 'text', { x: w - RIGHT, y: 44, 'text-anchor': 'end' }, 'dashed line: threshold');
    INPUT.forEach(function (on, t) {
      if (on) add(s, 'line', { x1: X(t), x2: X(t), y1: 17, y2: 32, stroke: INK, 'stroke-width': 2 });
      if (r.s[t]) add(s, 'line', { x1: X(t), x2: X(t), y1: 186, y2: 202, stroke: GREEN, 'stroke-width': 3 });
    });
    add(s, 'path', { d: path(r.V.map(function (v, t) { return [X(t), Y(v)]; })), fill: 'none', stroke: GREEN, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    hoverSteps(s, w, h, r);
  }

  function drawGate(r) {
    var w = width('sp-gate'), h = 84, base = 64, dx = (w - LEFT - RIGHT) / INPUT.length;
    var s = svg($('sp-gate'), w, h, 'Surrogate derivative at each step');
    add(s, 'text', { x: LEFT - 6, y: base + 2, 'text-anchor': 'end' }, '0');
    add(s, 'text', { x: LEFT - 6, y: 14, 'text-anchor': 'end' }, '1');
    add(s, 'line', { x1: LEFT, x2: w - RIGHT, y1: 10, y2: 10, stroke: GRID });
    r.g.forEach(function (g, t) {
      var bar = g * (base - 10);
      if (bar > 0.3) add(s, 'rect', { x: LEFT + t * dx + 1, y: base - bar, width: Math.max(1, dx - 2), height: bar, fill: BLUE });
    });
    add(s, 'line', { x1: LEFT, x2: w - RIGHT, y1: base, y2: base, stroke: LINE });
    add(s, 'text', { x: w - RIGHT, y: h - 4, 'text-anchor': 'end' }, 'time →');
    if (state.surrogate === 'none') add(s, 'text', { x: LEFT + 8, y: 40, 'class': 'sp-ink' }, 'Zero everywhere: nothing gets through.');
    hoverSteps(s, w, h, r);
  }

  function drawStairs(r) {
    var w = width('sp-stairs'), h = 250, top = 14, bottom = 212, left = 30, right = 10, maxN = 20;
    var s = svg($('sp-stairs'), w, h, 'Spike count is a staircase in the weight. Now ' + r.count + ' spikes at w = ' + state.w.toFixed(2));
    function X(v) { return left + v / MAX_W * (w - left - right); }
    function Y(n) { return bottom - n / maxN * (bottom - top); }
    [0, 4, 8, 12, 16, 20].forEach(function (n) {
      add(s, 'line', { x1: left, x2: w - right, y1: Y(n), y2: Y(n), stroke: n ? GRID : LINE });
      add(s, 'text', { x: left - 6, y: Y(n) + 4, 'text-anchor': 'end' }, n);
    });
    [0, 0.5, 1, 1.5].forEach(function (v) {
      add(s, 'text', { x: X(v), y: bottom + 16, 'text-anchor': v === 1.5 ? 'end' : 'middle' }, v);
    });
    add(s, 'text', { x: (left + w - right) / 2, y: h - 4, 'text-anchor': 'middle' }, 'weight w');
    add(s, 'line', { x1: left, x2: w - right, y1: Y(state.target), y2: Y(state.target), stroke: INK, 'stroke-dasharray': '4 4' });
    add(s, 'text', { x: left + 4, y: Y(state.target) - 5, 'class': 'sp-ink' }, 'target');

    var points = [], last = null, N = 600;
    for (var i = 0; i <= N; i++) {
      var v = i / N * MAX_W, n = C.simulate(INPUT, params(v)).count;
      if (last !== null && n !== last) points.push([X(v), Y(last)]);
      if (n !== last || i === N) points.push([X(v), Y(n)]);
      last = n;
    }
    add(s, 'path', { d: path(points), fill: 'none', stroke: GREEN, 'stroke-width': 2 });

    // The slope the surrogate reports, drawn as a tangent and cut to the plot.
    var a = -0.18, b = 0.18;
    if (r.slope > 0) {
      a = Math.max(a, -r.count / r.slope);
      b = Math.min(b, (maxN - r.count) / r.slope);
    }
    a = Math.max(a, -state.w); b = Math.min(b, MAX_W - state.w);
    add(s, 'line', { x1: X(state.w + a), y1: Y(r.count + a * r.slope), x2: X(state.w + b), y2: Y(r.count + b * r.slope), stroke: BLUE, 'stroke-width': 3 });
    add(s, 'circle', { cx: X(state.w), cy: Y(r.count), r: 6, fill: INK, stroke: '#0b0b0b', 'stroke-width': 2 });

    var hit = add(s, 'rect', { x: left, y: 0, width: w - left - right, height: bottom, fill: 'transparent' });
    hit.addEventListener('pointermove', function (ev) {
      var box = s.getBoundingClientRect();
      var v = ((ev.clientX - box.left) * w / box.width - left) / (w - left - right) * MAX_W;
      v = Math.max(0, Math.min(MAX_W, v));
      var n = C.simulate(INPUT, params(v)).count;
      showTip(ev, n + (n === 1 ? ' spike' : ' spikes'), 'at w = ' + v.toFixed(2));
    });
    hit.addEventListener('pointerleave', hideTip);
  }

  // ----------------------------------------------------------------- state
  function params(w) {
    return { w: w, beta: state.beta, threshold: 1, surrogate: state.surrogate, k: state.k };
  }

  function summary(r) {
    var after = steps ? ' after ' + steps + (steps === 1 ? ' step' : ' steps') : '';
    if (r.count === state.target) return 'On target' + after + '. The error is zero, so training stops here.';
    if (r.slope === 0) {
      return state.surrogate === 'none'
        ? 'Stuck. The true derivative is zero, so no step can move the weight.'
        : 'Stuck. The membrane never comes close enough to the threshold for this surrogate to pass any gradient.';
    }
    return (r.count < state.target ? 'Too few spikes' : 'Too many spikes') + after + '. The blue line is the slope that training sees.';
  }

  function draw() {
    var r = C.simulate(INPUT, params(state.w));
    var kind = C.SURROGATES[state.surrogate];
    drawTrace(r); drawGate(r); drawStairs(r);
    $('sp-w').value = state.w; $('sp-w-out').textContent = state.w.toFixed(2);
    $('sp-beta').value = state.beta; $('sp-beta-out').textContent = state.beta.toFixed(2);
    $('sp-target').value = state.target; $('sp-target-out').textContent = state.target;
    $('sp-k').disabled = !kind.k;
    if (kind.k) {
      $('sp-k').min = kind.k[0]; $('sp-k').max = kind.k[1]; $('sp-k').step = 0.5; $('sp-k').value = state.k;
    }
    $('sp-k-out').textContent = kind.k ? state.k : '–';
    $('sp-m-count').textContent = r.count;
    $('sp-m-count-n').textContent = 'target ' + state.target;
    $('sp-m-slope').textContent = r.slope.toFixed(1);
    $('sp-m-slope-n').textContent = 'extra spikes per unit of w, as the backward pass sees it';
    $('sp-summary').textContent = summary(r);
    $('sp-train').textContent = timer ? 'Stop' : 'Train';
    Array.prototype.forEach.call($('sp-surrogates').children, function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.key === state.surrogate));
    });
  }

  function stop() { clearInterval(timer); timer = null; }

  // Returns false once there is nothing left to do.
  function takeStep() {
    var move = C.step(INPUT, params(state.w), state.target, RATE, CLIP);
    var next = Math.max(0, Math.min(MAX_W, state.w + move));
    if (next === state.w) return false;
    state.w = next; steps++;
    return true;
  }

  function train() {
    if (timer) { stop(); draw(); return; }
    var left = MAX_STEPS;
    if (reduceMotion) { while (left-- && takeStep()); draw(); return; }
    timer = setInterval(function () {
      if (!left-- || !takeStep()) stop();
      draw();
    }, 90);
    draw();
  }

  function load(p) {
    stop(); steps = 0;
    var k = C.SURROGATES[p.surrogate].k;
    state = { w: p.w, beta: p.beta, target: p.target, surrogate: p.surrogate, k: p.k || (k ? k[2] : 0) };
    start = Object.assign({}, state);
    draw();
  }

  // -------------------------------------------------------------- controls
  function button(cls, label, onClick) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }
  PRESETS.forEach(function (p) {
    $('sp-presets').appendChild(button('mx-chip', p.label, function () { load(p); train(); }));
  });
  Object.keys(C.SURROGATES).forEach(function (key) {
    var b = button('mx-seg', C.SURROGATES[key].label, function () {
      stop(); steps = 0;
      var k = C.SURROGATES[key].k;
      state.surrogate = start.surrogate = key;
      state.k = start.k = k ? k[2] : 0;
      draw();
    });
    b.dataset.key = key;
    $('sp-surrogates').appendChild(b);
  });
  [['sp-w', 'w'], ['sp-beta', 'beta'], ['sp-target', 'target'], ['sp-k', 'k']].forEach(function (c) {
    $(c[0]).addEventListener('input', function (ev) {
      stop(); steps = 0;
      state[c[1]] = start[c[1]] = Number(ev.target.value);
      draw();
    });
  });
  $('sp-step').addEventListener('click', function () { stop(); takeStep(); draw(); });
  $('sp-train').addEventListener('click', train);
  $('sp-reset').addEventListener('click', function () { load(start); });

  var lastWidth = fig.clientWidth;
  window.addEventListener('resize', function () {
    if (fig.clientWidth !== lastWidth) { lastWidth = fig.clientWidth; draw(); }
  });
  load(PRESETS[0]);
})();
