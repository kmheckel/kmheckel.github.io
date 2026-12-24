/* One leaky integrate-and-fire neuron with a surrogate gradient.
 * Same update order and surrogate formulas as spyx.nn.LIF and spyx.axn in
 * Spyx 1.0.0; _tools/check_spikes.py compares the two.
 */
(function (global) {
  'use strict';

  // Each surrogate stands in for the derivative of the step at x = V - threshold.
  var SURROGATES = {
    triangular: { label: 'Triangular', k: [0.5, 5, 2], g: function (x, k) { return Math.max(0, 1 - Math.abs(k * x)); } },
    arctan: { label: 'Arctan', k: [0.5, 5, 2], g: function (x, k) { var u = k * Math.PI * x; return 1 / ((1 + u * u) * Math.PI); } },
    superspike: { label: 'SuperSpike', k: [1, 50, 25], g: function (x, k) { var u = 1 + k * Math.abs(x); return 1 / (u * u); } },
    none: { label: 'True derivative', k: null, g: function () { return 0; } }
  };

  /* Returns the trace, the spike count, and d(count)/dw through the surrogate.
   * dV carries dV/dw forward in time, which for a single weight gives the same
   * number as backpropagation through time. */
  function simulate(input, p) {
    var g = SURROGATES[p.surrogate].g, V = 0, dV = 0;
    var out = { V: [], s: [], g: [], count: 0, slope: 0 };
    for (var t = 0; t < input.length; t++) {
      var x = V - p.threshold;
      var s = x > 0 ? 1 : 0, gt = g(x, p.k), ds = gt * dV;
      out.V.push(V); out.s.push(s); out.g.push(gt);
      out.count += s; out.slope += ds;
      V = p.beta * V + p.w * input[t] - s * p.threshold;
      dV = p.beta * dV + input[t] - ds * p.threshold;
    }
    return out;
  }

  // Gradient step on (count - target)^2, clipped so that one step stays visible.
  function step(input, p, target, rate, clip) {
    var r = simulate(input, p);
    var move = -rate * 2 * (r.count - target) * r.slope;
    return Math.max(-clip, Math.min(clip, move));
  }

  var api = { SURROGATES: SURROGATES, simulate: simulate, step: step };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.SpikesCore = api;
})(this);
