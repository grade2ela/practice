// Keeps a copy of the page on the phone, so it still opens with no signal.
// The page: use the newest from the internet, or the saved copy if that is slow or missing.
// The sounds: use the saved copy right away, and quietly update it for next time.
var CACHE = "spelling-2";
var SHELL = ["./", "style.css", "app.js", "words.js", "focus.js",
  "fonts/lexend-latin-400-normal.woff2", "fonts/lexend-latin-500-normal.woff2", "fonts/lxgw-wenkai-tc-subset.woff2",
  "audio/prompts.js", "audio/letters.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n.indexOf("spelling-") === 0 && n !== CACHE; })
      .map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (/\.pdf$/.test(url.pathname)) return;          // worksheets always come straight from the internet
  var home = new URL("./", self.registration.scope);
  var key = url.pathname === home.pathname + "index.html" ? home.href : url.origin + url.pathname;

  function fresh() {
    return fetch(e.request).then(function (r) {
      if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(key, copy); }); }
      return r;
    });
  }
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(key); }).then(function (old) {
    var net = fresh();
    if (!old) return net;
    if (/\/audio\//.test(url.pathname)) { net.catch(function () {}); return old; }
    return Promise.race([
      net.catch(function () { return old; }),
      new Promise(function (ok) { setTimeout(function () { ok(old); }, 3000); })
    ]);
  }));
});
