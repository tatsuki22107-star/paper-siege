const CACHE_NAME = "paper-siege-v12";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=12",
  "./manifest.json?v=12",
  "./apple-touch-icon.png?v=12",
  "./icon-192.png?v=12",
  "./icon-512.png?v=12",
  "./icon.svg?v=12",
  "./js/data.js?v=12",
  "./js/sound.js?v=12",
  "./js/renderer.js?v=12",
  "./js/engine.js?v=12",
  "./js/ui.js?v=12"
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
