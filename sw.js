/* 我的老六 · 离线壳 */
const CACHE_PREFIX = 'laolao06-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v7`;
/* 只清理本应用以前版本的缓存，不碰同一 GitHub Pages 域名下其他 App 的缓存。 */
const LEGACY_CACHE_PREFIXES = ['pink06-shell-'];
const SCOPE = self.registration.scope;
const asset = (path) => new URL(path, SCOPE).href;

const APP_SHELL = [
  '',
  'index.html',
  'css/styles.css?v=1.4.0',
  'js/data.js?v=1.4.0',
  'js/store.js?v=1.4.0',
  'js/ai.js?v=1.4.0',
  'js/app.js?v=1.4.0',
  'manifest.webmanifest',
  'assets/icon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/apple-touch-icon.png',
  'assets/splash-1290x2796.png',
].map(asset);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async (url) => {
      try {
        const response = await fetch(new Request(url, { cache: 'reload' }));
        if (response.ok) await cache.put(url, response);
      } catch (error) {
        // 单个资源失败不阻塞安装，下次联网时再补。
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const ours = (key) => key.startsWith(CACHE_PREFIX) || LEGACY_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix));
    await Promise.all(keys.filter((key) => key !== CACHE_NAME && ours(key)).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        if (fresh.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(asset('index.html'), fresh.clone());
        }
        return fresh;
      } catch (error) {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(asset('index.html'))) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const fresh = await fetch(request);
      if (fresh.ok) {
        await cache.put(request, fresh.clone());
      }
      return fresh;
    } catch (error) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
