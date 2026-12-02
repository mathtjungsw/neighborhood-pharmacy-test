// tools/offline.mjs supplies the release and its exact matching HTML at build time.
const scope = self.registration.scope;
const prefix = 'dongne-pharmacy-' + new URL(scope).pathname + '-';
const currentPrefix = prefix + 'release-';
const cacheName = currentPrefix + release.version;
const shell = new URL('index.html', scope).href;
const assets = new Set(release.assets.map(path => new URL(path, scope).href));

function isGamePage(url) {
  const page = new URL(url);
  page.search = '';
  page.hash = '';
  return page.href === scope || page.href === shell;
}

self.addEventListener('message', event => {
  if (event.data === 'pharmacy-release') event.source?.postMessage({release: release.version});
});

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map(url => new Request(url, {
      cache: url.startsWith(new URL('assets/', scope).href) ? 'default' : 'no-cache',
    })));
    await cache.put(shell, new Response(release.html, {
      headers: {'Content-Type': 'text/html; charset=utf-8'},
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const older = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    const previous = older.filter(key => key.startsWith(currentPrefix)).at(-1);
    const migrating = older.some(key => !key.startsWith(currentPrefix));
    for (const key of older) {
      if (key !== previous) await caches.delete(key);
    }
    await self.clients.claim();
    for (const client of await self.clients.matchAll({type: 'window'})) {
      const url = new URL(client.url);
      const requestedRelease = older.length > 0 && url.searchParams.get('update') === release.version;
      if (!isGamePage(url) || !(migrating || requestedRelease)) continue;
      // A release link can initially be served by the preceding worker.
      // Navigate after activation so that the requested shell opens with the same save.
      url.searchParams.delete('update');
      client.navigate(url.href).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const navigation = request.mode === 'navigate' && isGamePage(request.url);
  if (navigation || assets.has(request.url)) {
    const key = navigation ? shell : request.url;
    event.respondWith(caches.open(cacheName).then(async cache => await cache.match(key) || fetch(request)));
  } else if (request.url.startsWith(new URL('assets/', scope).href)) {
    // A running game may still ask for a lazy-loaded chunk from the preceding build.
    event.respondWith((async () => {
      for (const key of await caches.keys()) {
        if (!key.startsWith(currentPrefix) || key === cacheName) continue;
        const response = await (await caches.open(key)).match(request);
        if (response) return response;
      }
      return fetch(request);
    })());
  }
});
