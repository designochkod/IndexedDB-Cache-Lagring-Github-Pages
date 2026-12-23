const CACHE_NAME = "site-v1";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const FILES = [
  "./",
  "./index.html",
  "./styles.css"
];
async function logToPage(level, message) {
  const pages = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true
  });

  for (const page of pages) {
    page.postMessage({
      type: "SW_LOG",
      level,
      message
    });
  }
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    await Promise.all(FILES.map(async path => {
      try {
        const response = await fetch(path);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const headers = new Headers(response.headers);
        headers.set("x-cached-at", String(Date.now()));

        const savedResponse = new Response(await response.arrayBuffer(), {
          status: response.status,
          statusText: response.statusText,
          headers
        });

        await cache.put(path, savedResponse);
        await logToPage("log", `[Cache] Sparad: ${path}`);
      } catch (error) {
        await logToPage("error", `[Cache] Kunde inte spara: ${path} — ${error}`);
      }
    }));

    self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();

    await Promise.all(
      names
        .filter(name => name.startsWith("covid-site-") && name !== CACHE_NAME)
        .map(name => caches.delete(name))
    );

    await self.clients.claim();
    await logToPage("log", "[Cache] Service Workern är aktiv.");
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cacheKey = new Request(url.origin + url.pathname);
    const cached = await cache.match(cacheKey);
    const savedAt = cached ? Number(cached.headers.get("x-cached-at")) : 0;

    if (cached && Date.now() - savedAt < MAX_AGE) {
      return cached;
    }

    try {
      const response = await fetch(request);

      if (!response.ok) {
        await logToPage(
          "error",
          `[Cache] Serverfel för ${url.pathname}: HTTP ${response.status}`
        );
        return cached || response;
      }

      const headers = new Headers(response.headers);
      headers.set("x-cached-at", String(Date.now()));

      const savedResponse = new Response(await response.clone().arrayBuffer(), {
        status: response.status,
        statusText: response.statusText,
        headers
      });

      await cache.put(cacheKey, savedResponse);
      await logToPage("log", `[Cache] Sparad/uppdaterad: ${url.pathname}`);

      return response;
    } catch (error) {
      if (cached) {
        await logToPage(
          "warn",
          `[Cache] Servern kunde inte nås; använder gammal cache: ${url.pathname}`
        );
        return cached;
      }

      await logToPage(
        "error",
        `[Cache] Kunde inte hämta eller cacha: ${url.pathname} — ${error}`
      );

      return new Response("Filen kunde inte hämtas.", { status: 503 });
    }
  })());
});
