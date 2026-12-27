/* Runs the denoiser off the main thread, one dream per message. */
importScripts('photocopier-core.js');
var cache = {};
self.onmessage = function (e) {
  var m = e.data, C = self.PCCore, key = m.n + ':' + m.data;
  if (cache.key !== key) { cache = { key: key, D: C.dataset(m.n, m.data) }; cache.L = C.buffers(cache.D); }
  self.postMessage({ id: m.id, out: C.job(cache.D, cache.L, m) });
};
