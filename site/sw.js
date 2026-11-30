/* Service worker minimo: la pagina resta consultabile offline con l'ultima
   copia dei dati. Strategia "network first, cache come rete di sicurezza":
   i dati freschi vincono sempre, la cache serve solo quando la rete manca. */
const CACHE = "photonic-event-v2";
const CORE = ["./", "./index.html", "./styles.css", "./places.js", "./app.js", "./manifest.webmanifest"];
const LIBRARIES = new Set([
  "https://cdn.jsdelivr.net/npm/fullcalendar@6.1.22/index.global.min.js",
  "https://cdn.jsdelivr.net/npm/@fullcalendar/core@6.1.22/locales/it.global.min.js",
  "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css",
  "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await Promise.allSettled([...LIBRARIES, "./data/events.json", "./data/health.json"]
      .map((url) => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("photonic-event-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const library = LIBRARIES.has(request.url);
  // Le tessere OpenStreetMap seguono la cache HTTP del browser, non quella PWA.
  if (!library && !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (library) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => {});
      return response;
    } catch {
      return await cache.match(request) ||
        (request.mode === "navigate" && await cache.match("./index.html")) || Response.error();
    }
  })());
});
