
"use strict";

const BUILD_VERSION = "v5";
const CACHE_NAME = "lgs-host-static-" + BUILD_VERSION;

const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js"
];

const ASSET_URLS = ASSETS.map(function (path) {
  return new URL(path, self.registration.scope).href;
});

function markResponse(response, source) {
  const headers = new Headers(response.headers);

  headers.set("X-LGS-Source", source);
  headers.set("X-LGS-Cache-Version", CACHE_NAME);
  headers.set("X-LGS-Worker-Version", BUILD_VERSION);

  return new Response(response.clone().body, {
    status: response.status,
    statusText: response.statusText,
    headers: headers
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(ASSETS);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys.filter(function (key) {
            return key.indexOf("lgs-host-static-") === 0 &&
              key !== CACHE_NAME;
          }).map(function (key) {
            return caches.delete(key);
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener("message", function (event) {
  if (!event.data ||
      event.data.type !== "LGS_GET_VERSION") return;

  if (!event.ports || !event.ports[0]) return;

  event.ports[0].postMessage({
    type: "LGS_VERSION",
    buildVersion: BUILD_VERSION,
    cacheName: CACHE_NAME
  });
});

self.addEventListener("fetch", function (event) {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;
  if (ASSET_URLS.indexOf(url.href) === -1) return;

  event.respondWith((async function () {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);

    if (cached) {
      return markResponse(cached, "cache");
    }

    try {
      const networkResponse = await fetch(request);
      return markResponse(networkResponse, "network");
    } catch (error) {
      if (request.mode === "navigate") {
        const fallbackURL = new URL(
          "./index.html",
          self.registration.scope
        ).href;

        const fallback = await cache.match(fallbackURL);

        if (fallback) {
          return markResponse(fallback, "cache");
        }
      }

      throw error;
    }
  })());
});
