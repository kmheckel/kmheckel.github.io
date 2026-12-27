/* Slow jobs for the ant figures, off the main thread. One worker per figure; terminate to cancel. */
importScripts('core.js');
var A = self.AntCore;
self.onmessage = function (e) {
  var m = e.data;
  if (m.job === 'field') { // which way would the ant step from each grid point?
    var mem = A.learn(m.plants, m.poses, 10, {});
    m.points.forEach(function (p, i) {
      var r = A.scan(mem, A.look(m.plants, p[0], p[1], 10), 0);
      self.postMessage({ i: i, h: r.heading, f: r.f[r.best] });
    });
    self.postMessage({ done: true });
  } else if (m.job === 'drops') {
    var W = { plants: m.plants, home: m.home, route: [m.home], mem: A.learn(m.plants, m.poses, 10, {}) };
    m.starts.forEach(function (s) { self.postMessage(A.release(W, s[0], s[1], s[2], { max: 80, free: true })); });
    self.postMessage({ done: true });
  } else if (m.job === 'keys') { // pull up each plant alone and release the ant from the start
    var X = { route: m.route, home: m.route[m.route.length - 1], plants: m.plants };
    X.mem = A.learn(m.plants, m.poses, m.res, {});
    m.tryThese.forEach(function (k, i) {
      X.plants = m.plants.filter(function (p, j) { return j !== k; });
      var r = A.release(X, m.poses[0][0], m.poses[0][1], m.poses[0][2], {});
      self.postMessage({ i: i, k: k, home: r.home });
    });
    self.postMessage({ done: true });
  } else if (m.job === 'batch') {
    for (var s = m.from; s <= m.to; s++) {
      for (var q = 0; q < A.ROWS.length; q++) self.postMessage({ s: s, q: q, home: A.trial(s, A.ROWS[q].o) });
    }
    self.postMessage({ done: true });
  }
};
