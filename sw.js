/* Clipeia — service worker: abre rápido (casca em cache) e recebe notificações. */
const CACHE = "clipeia-v1";
const CASCA = ["/", "/manifest.webmanifest", "/icones/icone-192.png", "/icones/selo-96.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CASCA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Supabase, fontes e vídeos vão direto para a rede
  if (req.mode === "navigate") {
    // página: rede primeiro (sempre a versão nova), cache se estiver sem internet
    e.respondWith(fetch(req).then((r) => {
      const copia = r.clone();
      caches.open(CACHE).then((c) => c.put("/", copia));
      return r;
    }).catch(() => caches.match("/")));
    return;
  }
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icones/")) {
    e.respondWith(caches.match(req).then((m) => m || fetch(req).then((r) => {
      const copia = r.clone();
      caches.open(CACHE).then((c) => c.put(req, copia));
      return r;
    })));
  }
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Clipeia", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Clipeia", {
    body: d.body || "", tag: d.tag || undefined, renotify: !!d.tag,
    icon: "/icones/icone-192.png", badge: "/icones/selo-96.png", data: { url: d.url || "/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const alvo = new URL((e.notification.data && e.notification.data.url) || "/", location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) {
      if (c.url.startsWith(location.origin)) { c.focus(); c.postMessage({ tipo: "ir", url: alvo }); return; }
    }
    return self.clients.openWindow(alvo);
  }));
});
