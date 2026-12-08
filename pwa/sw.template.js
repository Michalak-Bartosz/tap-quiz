/* TapQuiz service worker. Generated into dist/sw.js by pwa/vitePwaPlugin.ts, which fills in the placeholders below.
 * Strategy:
 *  - the app shell and all bundled assets are precached, so Hosts can open the app, library and creator offline;
 *  - navigations are served from the precached index.html (consistent with the precached hashed assets),
 *    except /docs/ (the MkDocs site, built into the same Pages artifact) and plain-text files, which go to the network;
 *  - Google Fonts are cached at runtime (stale-while-revalidate);
 *  - everything else (relays, YouTube, remote media) goes straight to the network.
 * A new version waits until the page asks for it (SKIP_WAITING), so a running game is never reloaded unexpectedly. */
const VERSION = '__VERSION__';
const PRECACHE = `tapquiz-precache-${VERSION}`;
const RUNTIME = 'tapquiz-runtime-v1';
const PRECACHE_URLS = __PRECACHE_URLS__;
const SHELL_URL = '__SHELL_URL__';
// Static hosts may send `Vary: Origin`; module scripts carry an Origin header the precache requests lack.
const MATCH = { ignoreVary: true };
// The documentation site (/docs/) and plain-text files such as llms.txt are separate pages, not routes of the app.
const DOCS_PREFIX = SHELL_URL + 'docs/';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PRECACHE).then((cache) => cache.addAll(PRECACHE_URLS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('tapquiz-precache-') && key !== PRECACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(request);
  const refresh = fetch(request).then((response) => {
    if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
    return response;
  });
  if (cached) { refresh.catch(() => {}); return cached; }
  return refresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith(DOCS_PREFIX) || /\.(txt|json|md|xml)$/i.test(url.pathname)) return;
    event.respondWith(caches.match(SHELL_URL, MATCH).then((shell) => shell || fetch(request)));
    return;
  }
  if (url.origin === self.location.origin) {
    event.respondWith(caches.match(request, MATCH).then((hit) => hit || fetch(request)));
    return;
  }
  if (FONT_HOSTS.includes(url.hostname)) event.respondWith(staleWhileRevalidate(request));
});
