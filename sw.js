// ============================================================
// sw.js — HARFS Service Worker
// ------------------------------------------------------------
// Caches the app shell (HTML/CSS/JS) so the app boots even fully
// offline. Data (league tables, match history, Golden Moments,
// music) is handled separately by js/offline.js via IndexedDB —
// this worker intentionally leaves api.github.com and the Worker
// APIs alone (network-only for those), since offline.js already
// knows how to fall back to cached data for them.
//
// Paths below are relative ('./...'), so this works correctly
// whether the site is served from the domain root or from a
// GitHub Pages subpath (username.github.io/repo-name/).
// ============================================================
// IMPORTANT — bump this (e.g. v3 -> v4) on every deploy that changes ANY
// app-shell file (index.html or anything in js/ or css/). Browsers only
// re-fetch and re-install this service worker when sw.js's own bytes
// change; if this constant stays the same, the old cache keeps being
// served (this is a "serve cached immediately, refresh in the background"
// strategy — see the fetch handler below), which can leave a user's
// browser running a MIX of old-cached JS files alongside a freshly loaded
// index.html (or vice versa) for a while after a patch — exactly the kind
// of inconsistency that looks like "random things broke" after an update.
const CACHE_VERSION = 'harfs-shell-v236';
const GAME_CACHE_VERSION = 'harfs-games-v1';
// The games live inside this repo now (same origin). Keep GAME_DIR identical to GAME_DIR in js/chat.js.
const GAME_DIR = 'Game-main/';
const GAME_SCOPE_PATH = new URL('./' + GAME_DIR, self.registration.scope).pathname;   // e.g. /HARFS_League/Game-main/
// Runtime cache for static images pulled from other origins: HARFS team
// logos + Golden Moment media (raw.githubusercontent.com) and live-score
// league/team badges (media.api-sports.io). None of this was cached before,
// which is exactly why team logos and moment photos could vanish once
// offline even after being viewed successfully while online — the previous
// service worker explicitly left every cross-origin request untouched.
// These are effectively immutable once uploaded, so cache-first (with a
// silent background refresh) is safe and avoids ever re-downloading them.
const IMAGE_CACHE_VERSION = 'harfs-images-v2';
const IMAGE_CACHE_HOSTS = ['raw.githubusercontent.com'];
const APP_SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './css/mba.css',
  './css/flow.css',
  './css/effects.css',
  './css/fonts-inline.css',
  './css/chat.css',
  './css/lite.css',
  './css/lite-vendor.css',
  './js/config.js',
  './js/match-history-fx.js',
  './js/glass-init.js',
  './js/vendor/harfs-glass.js',
  './js/offline.js',
  './js/snapshot.js',
  './js/auth.js',
  './js/sessions.js',
  './js/offline-gh.js',
  './js/notifications.js',
  './js/appearance.js',
  './js/ui-common.js',
  './js/memories.js',
  './js/admin.js',
  './js/overall.js',
  './js/records.js',
  './js/season.js',
  './js/shop.js',
  './js/league-ops.js',
  './js/profile-photos.js',
  './js/access.js',
  './js/reactions.js',
  './js/music-covers.js',
  './js/audio.js',
  './js/club-logos.js',
  './js/magazine.js',
  './js/gif-encoder.js',
  './js/magazine-comments.js',
  './js/ai-chat.js',
  './js/mba.js',
  './js/flow.js',
  './js/cards.js',
  './js/season-layout.js',
  './js/beta-nav.js',
  './js/verify.js',
  './js/admin-music.js',
  './js/chat.js',
  './Game-main/previews.js',
  './Game-main/chess/index.html',
  './js/lite-net.js',
  './js/vendor/qrcode.min.js',
  './js/lite-ui.js',
  './fonts/manifest.json',
  './fonts/Champions-Bold.woff2',
  './fonts/danstevis.woff2',
  './fonts/Far_MashinTahrir.woff2',
  './js/main.js',
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_VERSION)
      // cache:'reload' skips the browser's own HTTP cache (GitHub Pages sends
      // max-age=600). cache.addAll() didn't, so right after a deploy the new
      // worker could precache a STALE copy of some files next to fresh ones
      // (e.g. new index.html + old appearance.js) — a mixed app. Each asset
      // is fetched fresh and independently, so one missing file can't block
      // the rest.
      .then(cache => Promise.all(APP_SHELL.map(url =>
        fetch(new Request(url, { cache:'reload' }))
          .then(res => (res && res.ok) ? cache.put(url, res) : null)
          .catch(() => {})
      )))
      .catch(() => {}) // never block install
  );
});

self.addEventListener('activate', event => {
  const keep = [CACHE_VERSION, IMAGE_CACHE_VERSION, GAME_CACHE_VERSION];
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !keep.includes(k)).map(k => caches.delete(k))))
      // one-time clean-up: JSON entries that older versions stored in the image cache
      .then(() => caches.open(IMAGE_CACHE_VERSION).then(cache => cache.keys().then(reqs =>
        Promise.all(reqs.filter(r => new URL(r.url).pathname.endsWith('.json')).map(r => cache.delete(r))))).catch(() => {}))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Static images (team logos, Golden Moment photos/videos, live-score
  // badges) from the known image hosts: cache-first, with a background
  // refetch to pick up rare changes (e.g. a team's logo file being
  // replaced) — never left to fail purely because we're offline.
  // moment_reactions.json lives on the same host but is LIVE data (reactions change all the time):
  // never cache-first, always straight from the network (js/reactions.js keeps its own offline copy).
  // Same for every JSON file (league data, magazine ...): the app keeps its own offline copy in IndexedDB, and a cache-first
  // answer here handed out data one visit old and stored one new entry per '?t=<timestamp>' URL (the cache only ever grew).
  if (url.hostname === 'raw.githubusercontent.com' && url.pathname.endsWith('.json')) return;

  if (IMAGE_CACHE_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open(IMAGE_CACHE_VERSION).then(cache =>
        cache.match(req).then(cached => {
          const network = fetch(req).then(res => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          }).catch(() => cached);
          return cached || network;
        })
      )
    );
    return;
  }

  // Offline Game Hub & sub-game assets (the games folder of this repo):
  // Cache every HTML, JS, CSS, image, audio, and font file so all games work
  // 100% offline, while refreshing in the background when online to pick up
  // game updates or newly added games.
  if (url.origin === self.location.origin && url.pathname.startsWith(GAME_SCOPE_PATH)
      && !url.pathname.endsWith('/previews.js')) {   // previews.js belongs to the versioned shell, or an old copy draws into the new cards
    event.respondWith(
      caches.open(GAME_CACHE_VERSION).then(cache =>
        cache.match(req, { ignoreSearch: false }).then(cached => {
          const network = fetch(req, { cache: 'no-cache' }).then(res => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone());
            }
            return res;
          }).catch(() => cached);
          return cached || network;
        })
      )
    );
    return;
  }

  // Everything else cross-origin (GitHub API JSON, the two Cloudflare
  // Workers, CDN libraries) is left to the network as before — js/offline.js
  // is what supplies the offline fallback for the app's actual data.
  if (url.origin !== self.location.origin) return;

  // data/snapshot.json (the one-file data copy for a device's first visit) must always come from the network —
  // js/snapshot.js asks for it with cache:'no-cache'; serving it from this cache would hand out old league data.
  if (url.pathname.endsWith('/data/snapshot.json')) return;

  event.respondWith(
    caches.open(CACHE_VERSION).then(cache =>
      cache.match(req).then(cached => {
        // Atomic versioned shell: serve HTML, CSS, JS and fonts together from the active CACHE_VERSION
        // so a newly deployed index.html is never mixed with an older cached stylesheet or script.
        if (cached) return cached;
        return fetch(req, { cache:'no-cache' }).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => caches.match(req));
      })
    )
  );
});


// ---------------------------------------------------------------------------------------------
// PUSH NOTIFICATIONS — the Worker (worker.js → PUSH NOTIFICATIONS) sends an encrypted JSON payload
// { title, body, url, tag }; tapping a notification opens the app on the right page.
// ---------------------------------------------------------------------------------------------
const NOTIF_ICON = 'https://raw.githubusercontent.com/Harfsleague/HARFS_Data/main/icon-192.png';
self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'HARFS League', {
    body: d.body || '',
    icon: NOTIF_ICON,
    badge: NOTIF_ICON,
    tag: d.tag || 'harfs',
    renotify: true,
    data: { url: d.url || '' }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '';
  event.waitUntil((async () => {
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of wins) {
      if ('focus' in c) { await c.focus(); c.postMessage({ type: 'harfs-open', target }); return; }
    }
    await clients.openWindow('./' + (target ? '?open=' + encodeURIComponent(target) : ''));
  })());
});
