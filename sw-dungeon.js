/* Keeps 《符文地牢》 playable without a connection. Registered by dungeon-offline.js for /dungeon* only; the rest of the site never meets it.
 *
 * What the page names with this release's version never changes, so it comes from the cache first. The page itself and everything
 * without a version come from the network when there is one: an update is never missed. Pictures live in a cache of their own, so a new
 * release of the code does not download twenty-five megabytes of art again.
 */
'use strict';
const V = new URL(location.href).searchParams.get('v') || 'dev', CODE = 'wordrelic-code-' + V, ART = 'wordrelic-art', PAGE = 'dungeon.html', PATIENCE = 3500;
const EXTRA = ['assets/dungeon/fonts/noto-serif-tc-title-900.woff2', 'assets/dungeon/fonts/noto-sans-phonetic-500.woff2', 'assets/dungeon/licenses.txt'];
const ours = html => html.includes('?v=' + V + '"');

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CODE), res = await fetch(PAGE, { cache: 'reload' }); if (!res.ok) throw new Error('page ' + res.status);
  const html = await res.clone().text(); if (!ours(html)) throw new Error('another release'); await cache.put(PAGE, res);
  const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]).filter(r => /\.(js|css|svg|woff2|webmanifest|png)(\?|$)/.test(r));
  await Promise.all([...new Set([...refs, ...EXTRA])].map(async r => { const x = await fetch(r, { cache: r.includes('?v=') ? 'default' : 'reload' }); if (!x.ok) throw new Error(r + ' ' + x.status); await cache.put(r, x); }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('wordrelic-code-') && k !== CODE) await caches.delete(k); await self.clients.claim(); })()));

/** The network, unless it is slower than a player's patience or not there at all. */
async function fresh(req, key, worth) {
  const cache = await caches.open(CODE), net = fetch(req).then(async res => { if (res.ok && (!worth || worth(await res.clone().text()))) await cache.put(key, res.clone()); return res; });
  const got = await Promise.race([net.catch(() => null), new Promise(r => setTimeout(r, PATIENCE))]); return got || (await cache.match(key, { ignoreSearch: true })) || net;
}
/** The cache; the network only the first time. A picture replaces its own older versions. */
async function kept(req, name) {
  const cache = await caches.open(name), hit = await cache.match(req); if (hit) return hit; const res = await fetch(req); if (res.status !== 200) return res;
  if (name === ART) for (const k of await cache.keys()) if (new URL(k.url).pathname === new URL(req.url).pathname) await cache.delete(k); await cache.put(req, res.clone()); return res;
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  if (r.mode === 'navigate') { if (/\/dungeon(\.html)?$/.test(u.pathname)) e.respondWith(fresh(r, PAGE, ours)); return; }
  if (/\/assets\/dungeon\/(models|live)\//.test(u.pathname)) e.respondWith(kept(r, ART)); else if (u.searchParams.has('v')) { if (u.searchParams.get('v') === V) e.respondWith(kept(r, CODE)); } else if (/\/assets\/(dungeon|app)\/|\/cards-(data|extra)\.js$|\/dungeon\.webmanifest$/.test(u.pathname)) e.respondWith(fresh(r, r));
});
/* An installed game asks for all of its pictures, one after another, so it can be played on a plane. */
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'fill') return;
  e.waitUntil((async () => { const cache = await caches.open(ART); for (const url of e.data.urls || []) { try { if (!(await cache.match(url))) { const r = await fetch(url); if (r.status === 200) await cache.put(url, r); } } catch (err) { return; } } })());
});
