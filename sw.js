// Service Worker: работа без интернета и уведомления при закрытом приложении.
// Имя магазина для уведомлений. Полное название стоит в config.js и в manifest.webmanifest.
const NAME = 'WoodLasercut Qazaqstan', PRE = 'wlc-', V = PRE + '4';
const SHELL = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css', 'css/fonts.css', 'js/protect.js', 'js/app.js', 'js/ui.js', 'js/api.js', 'js/state.js', 'js/shop.js', 'js/chat.js', 'js/icons.js', 'js/holidays.js', 'js/docs.js', 'icons/logo.webp', 'images/bg/gold-black.svg', 'icons/logo-head.webp', 'icons/icon-192.png', 'fonts/GolosText-cyrillic.woff2', 'fonts/GolosText-cyrillic-ext.woff2', 'fonts/Montserrat-cyrillic.woff2', 'fonts/Montserrat-cyrillic-ext.woff2'];
// На одном адресе GitHub живут разные приложения. Этот файл читает и удаляет только память этого магазина.
const own = (r, o) => caches.open(V).then(c => c.match(r, o));
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(x => new Request(x, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(x => x.startsWith(PRE) && x !== V); await Promise.all(old.map(x => caches.delete(x))); await self.clients.claim();
  if (old.length) for (const c of await self.clients.matchAll({ type: 'window' })) fresh(c);
})()));
// Новая версия: открытая страница обновляет себя сама. Страница со старым кодом не отвечает, её обновляет Service Worker.
function fresh(c) { const m = new MessageChannel(), t = setTimeout(() => c.navigate(c.url).catch(() => {}), 1500); m.port1.onmessage = () => clearTimeout(t); c.postMessage({ type: 'fresh' }, [m.port2]); }
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /\/(private|kaspi)\//.test(u.pathname)) return; // Закрытые фото телефон не хранит.
  const put = r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); } return r; };
  // Фото, шрифты и плакаты: сначала память. Код приложения: сначала интернет, без кэша браузера (GitHub Pages разрешает хранить файлы 10 минут).
  if (/\/(images|fonts|icons|posters|media)\//.test(u.pathname)) e.respondWith(own(e.request).then(m => m || fetch(e.request).then(put)));
  else e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(put).catch(async () => await own(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? own('index.html') : Response.error())));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { /* пустое уведомление */ }
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); list.forEach(c => c.postMessage({ type: 'push', data: d }));
    await self.registration.showNotification(NAME, { body: d.text || NAME, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: PRE + (d.id || Date.now()), renotify: true, silent: false, vibrate: [200, 100, 200, 100, 200], requireInteraction: ['order', 'request', 'payment', 'reminder', 'chat'].includes(d.type), data: { link: d.link || '#/' } });
  })());
});
self.addEventListener('notificationclick', e => { e.notification.close(); const link = e.notification.data?.link || '#/'; e.waitUntil((async () => { const l = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); if (l[0]) { l[0].postMessage({ type: 'open', link }); return l[0].focus(); } return self.clients.openWindow('./' + link); })()); });
