const CACHE_NAME = "paper-siege-v11";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=11",
  "./manifest.json?v=11",
  "./apple-touch-icon.png?v=11",
  "./icon-192.png?v=11",
  "./icon-512.png?v=11",
  "./icon.svg?v=11",
  "./js/data.js?v=11",
  "./js/sound.js?v=11",
  "./js/renderer.js?v=11",
  "./js/engine.js?v=11",
  "./js/ui.js?v=11"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request, { cache: "no-cache" }).then(function (response) {
      if (response && response.status === 200 && response.type === "basic") {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(event.request, copy);
        });
      }
      return response;
    }).catch(function () {
      return caches.match(event.request);
    })
  );
});
