/* LinkPro service worker (scope: /link/). Keeps the app working offline.
   Netlify sign-in and publishing always go straight to the network. */
const PREFIX = "linkpro-";
const CACHE = PREFIX + "v1";
const SHELL = [
  "./", "./index.html", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png",
  "./apple-touch-icon.png", "./favicon.svg"
];
/* PDF reader, so dropping a PDF also works offline */
const LIBS = [
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL).then(() => c.addAll(LIBS).catch(() => {})))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      // Caches are shared by every app on easylandx.github.io: only remove old LinkPro ones
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const save = (key, res) => {
  const copy = res.clone();
  return caches.open(CACHE).then((c) => c.put(key, copy));
};
const saved = (key) => caches.open(CACHE).then((c) => c.match(key));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (LIBS.includes(req.url)) {
    e.respondWith(saved(req.url).then((hit) => hit || fetch(req)));
    return;
  }

  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  // Opening the app: newest page first, saved copy when offline
  if (req.mode === "navigate") {
    if (url.pathname !== scope.pathname && url.pathname !== scope.pathname + "index.html") return;
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) e.waitUntil(save("./index.html", res));
          return res;
        })
        .catch(() => saved("./index.html"))
    );
    return;
  }

  // Icons and the manifest: saved copy at once, refreshed in the background
  e.respondWith(
    saved(req).then((hit) => {
      const fresh = fetch(req).then((res) => {
        if (res.ok) e.waitUntil(save(req, res));
        return res;
      });
      if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
      return fresh;
    })
  );
});
