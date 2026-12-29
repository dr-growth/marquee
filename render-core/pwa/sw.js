// Makes the installed web app open with no connection. The web deploy puts this
// file beside index.html; the Mac hosts load the page over file:// and never
// register it.
//
// The page is fetched from the network first, so a new deploy shows up the next
// time the app is opened, with no version number to bump. The saved copy answers
// when the network fails, returns an error, or takes longer than PAGE_WAIT_MS.

const CACHE = "marquee-v1";
const PAGE = new URL("./", self.location.href).href;
const ABOUT = new URL("about.html", PAGE).href;
const EXTRAS = ["about.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"].map(
  (name) => new URL(name, PAGE).href,
);
const PAGE_WAIT_MS = 2500;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // Without the page there is no offline app, so a failure here fails the
      // install and the browser tries again on the next visit.
      await save(PAGE, { mustStore: true });
      await Promise.allSettled(EXTRAS.map((url) => save(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Every site on this github.io origin shares one cache list; touch only ours.
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith("marquee-") && name !== CACHE).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  const address = url.origin + url.pathname;
  const page = address === `${PAGE}index.html` ? PAGE : address;
  if (request.mode === "navigate" && (page === PAGE || page === ABOUT)) {
    const fresh = save(page);
    // A slow download still finishes and is ready for the next open.
    event.waitUntil(fresh.then(saveMissingExtras).catch(() => undefined));
    event.respondWith(answerPage(request, page, fresh));
  } else if (EXTRAS.includes(address)) {
    const fresh = save(address);
    event.waitUntil(fresh.catch(() => undefined));
    event.respondWith(saved(address).then((copy) => copy ?? fresh.catch(() => fetch(request))));
  }
});

async function answerPage(request, page, fresh) {
  const copy = await saved(page);
  if (!copy) return fresh.catch(() => fetch(request));
  const giveUp = new Promise((resolve) => setTimeout(resolve, PAGE_WAIT_MS, copy));
  return Promise.race([fresh.catch(() => copy), giveUp]);
}

// A file that failed to download at install, or that a later deploy added
// without changing this worker, is picked up the next time the app opens online.
async function saveMissingExtras() {
  const copies = await Promise.all(EXTRAS.map(saved));
  await Promise.allSettled(EXTRAS.filter((_, i) => !copies[i]).map((url) => save(url)));
}

function saved(url) {
  return caches.match(url, { cacheName: CACHE }).catch(() => undefined);
}

// Downloads a file completely, then replaces the saved copy. An error page or a
// connection that drops halfway rejects and leaves the saved copy alone.
async function save(url, { mustStore = false } = {}) {
  const response = await fetch(url, { cache: "no-cache" }); // GitHub Pages lets the HTTP cache keep files 10 minutes
  if (!response.ok || response.redirected) throw new Error(`${url} answered ${response.status}`);
  const copy = response.clone();
  await response.clone().arrayBuffer();
  try {
    const cache = await caches.open(CACHE);
    await cache.put(url, copy);
  } catch (error) {
    if (mustStore) throw error; // otherwise storage is full or off, and the download is still good
  }
  return response;
}
