// Service Worker - 我的世界·卡牌对战 PWA
// 缓存静态资源，支持离线加载界面，安装为独立应用

const CACHE_NAME = 'mc-card-battle-v1.3.251';
const STATIC_ASSETS = [
  '/',
  '/public/index.html',
  '/public/css/style.css',
  '/public/css/board.css',
  '/public/css/ui-comfort.css',
  '/public/css/mobile.css',
  '/public/js/game.js',
  '/public/js/keybinds.js',
  '/public/js/audio.js',
  '/public/js/story-cg.js',
  '/public/js/battle-preload.js',
  '/public/css/story-cg.css',
  '/public/manifest.json',
  '/public/images/icon.svg',
  '/public/images/steve.png',
  '/public/images/alex.jpg',
  '/public/images/golem.jpg',
  '/public/images/evoker.jpg',
  '/public/images/vex.jpg',
  '/public/images/vex_empowered.jpg',
  '/public/images/splash-logo.png'
];

// 安装：预缓存核心静态资源
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        return Promise.allSettled(
          STATIC_ASSETS.map((url) =>
            cache.add(url).catch(() => {
              // 单个资源缓存失败不影响整体安装
            })
          )
        );
      })
      .then(() => self.skipWaiting())
  );
});

// 激活：清理旧缓存
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        );
      })
      .then(() => self.clients.claim())
  );
});

// 请求拦截：缓存优先，网络回退
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // WebSocket 请求不缓存
  if (url.protocol === 'ws:' || url.protocol === 'wss:') {
    return;
  }

  // API 请求走网络
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(event.request).catch(() => new Response('{}', { headers: { 'Content-Type': 'application/json' } })));
    return;
  }

  // GET 请求：缓存优先
  if (event.request.method === 'GET') {
    event.respondWith(
      caches.match(event.request)
        .then((cached) => {
          if (cached) {
            // 有缓存，同时后台更新
            fetch(event.request)
              .then((response) => {
                if (response && response.status === 200) {
                  const clone = response.clone();
                  caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                }
              })
              .catch(() => {});
            return cached;
          }
          // 无缓存，走网络
          return fetch(event.request)
            .then((response) => {
              if (!response || response.status !== 200 || response.type === 'opaque') {
                return response;
              }
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
              return response;
            })
            .catch(() => {
              // 网络失败，尝试返回缓存的 index.html 作为 SPA 回退
              if (url.pathname.endsWith('.html') || !path.extname(url.pathname)) {
                return caches.match('/public/index.html');
              }
              return new Response('离线模式：无法连接服务器', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
            });
        })
    );
  }
});

// 辅助函数
const path = {
  extname(p) {
    const idx = p.lastIndexOf('.');
    return idx >= 0 ? p.substring(idx) : '';
  }
};
