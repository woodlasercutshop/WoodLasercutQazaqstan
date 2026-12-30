// Старый адрес магазина (GitHub Pages). Магазин работает на домашнем сервере, Supabase не используется.
// Эта страница открывает новый адрес. QR-коды и ссылки со старым адресом работают дальше.
// Домашний сервер не берёт этот файл: он ставит свой config.js с полем api.
window.SHOP = { name: 'WoodLasercut Qazaqstan', moved: 'https://admin-home-pc.tail1934ef.ts.net:10000/WoodLasercutQazaqstan/' };
(async function () {
  var to = window.SHOP.moved = window.SHOP.moved + location.search + location.hash;
  // Старое приложение на этом адресе убирает только свои файлы. Другие приложения GitHub остаются.
  try {
    if (navigator.serviceWorker) { var r = await navigator.serviceWorker.getRegistration(); if (r) await r.unregister(); }
    if (window.caches) { var k = await caches.keys(); await Promise.all(k.filter(function (x) { return x.indexOf('wlc-') === 0; }).map(function (x) { return caches.delete(x); })); }
  } catch (e) { /* переход важнее */ }
  location.replace(to);
})();
