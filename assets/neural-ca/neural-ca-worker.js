/* Runs the nine rules in the background for the two charts. */
importScripts('neural-ca-core.js');
onmessage = function (ev) {
  var q = ev.data, C = self.NCACore, W = 64, H = 48;
  var goal = C.goal(q.target, q.n, W, H, [[32, 24]]);
  var runs = Object.keys(q.models).map(function (k) {
    var d = new C.Dish(W, H, q.seed); d.plant(32, 24); return { k: k, d: d };
  });
  q.x.forEach(function (t) {
    runs.forEach(function (r) {
      while (r.d.t < t) r.d.step(q.models[r.k]);
      var keep = r.d.save();
      if (q.job === 'age') {                       // cut away the left half, run 50 more steps
        r.d.wipe(function (x) { return x >= 32; });
        for (var i = 0; i < 50; i++) r.d.step(q.models[r.k]);
      }
      postMessage({ k: r.k, e: r.d.error(goal) });
      r.d.load(keep);
    });
  });
  postMessage({ done: true });
};
