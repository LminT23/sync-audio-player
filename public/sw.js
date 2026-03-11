// Service Worker for Sync Audio Player PWA
const CACHE_NAME = 'sync-audio-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/css/style.css',
  '/js/app.js',
  '/docs.html'
];

// 安装时缓存静态资源
self.addEventListener('install', (event) => {
  console.log('[SW] Service Worker 安装中...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] 缓存静态资源');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('[SW] 跳过等待，立即激活');
        return self.skipWaiting();
      })
  );
});

// 激活时清理旧缓存
self.addEventListener('activate', (event) => {
  console.log('[SW] Service Worker 激活中...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => {
            console.log('[SW] 删除旧缓存:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      console.log('[SW] 声明控制所有客户端');
      return self.clients.claim();
    })
  );
});

// 拦截请求，优先从缓存读取
self.addEventListener('fetch', (event) => {
  // 跳过非 GET 请求
  if (event.request.method !== 'GET') {
    return;
  }

  // 跳过 Socket.IO 请求
  if (event.request.url.includes('socket.io')) {
    return;
  }

  // 跳过音频文件（太大，不适合缓存）
  if (event.request.url.match(/\.(mp3|wav|ogg|m4a|aac|flac)$/)) {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then((cachedResponse) => {
        // 如果缓存中有，返回缓存
        if (cachedResponse) {
          console.log('[SW] 从缓存返回:', event.request.url);
          return cachedResponse;
        }

        // 否则从网络获取
        return fetch(event.request)
          .then((networkResponse) => {
            // 只缓存成功的响应
            if (!networkResponse || networkResponse.status !== 200) {
              return networkResponse;
            }

            // 克隆响应（因为 response 只能读取一次）
            const responseToCache = networkResponse.clone();

            caches.open(CACHE_NAME)
              .then((cache) => {
                console.log('[SW] 缓存新资源:', event.request.url);
                cache.put(event.request, responseToCache);
              });

            return networkResponse;
          })
          .catch((error) => {
            console.error('[SW] 网络请求失败:', error);
            // 可以返回离线页面
            return caches.match('/offline.html');
          });
      })
  );
});

// 后台同步（用于离线时记录的操作）
self.addEventListener('sync', (event) => {
  console.log('[SW] 后台同步:', event.tag);
  if (event.tag === 'sync-audio') {
    event.waitUntil(
      // 可以在这里处理离线时的操作
      Promise.resolve()
    );
  }
});

// 推送通知（可选）
self.addEventListener('push', (event) => {
  console.log('[SW] 收到推送:', event);
  const options = {
    body: event.data ? event.data.text() : '新消息',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-72x72.png',
    vibrate: [100, 50, 100]
  };
  event.waitUntil(
    self.registration.showNotification('同步音频播放器', options)
  );
});

console.log('[SW] Service Worker 已加载');
