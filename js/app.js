// Запуск приложения: шапка, меню, страницы, уведомления.
import { L, shopName, html, raw, $, $$, lang, setLang, store, toast, chime, unlockSound, href, money } from './ui.js';
import { icon } from './icons.js';
import { api, fn, session, setSession, isStaff } from './api.js';
import { S, acts, forms, go, render, run, setRenderer, loadCatalog, applyTheme, cart, cmp } from './state.js';
import { pages, miss, shop, query, regPoll } from './shop.js';
import { guestPoll } from './chat.js';

let cab = null; const loadCab = async () => cab ||= await import('./cabinet.js');
const route = () => { const [a = '', b, c] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').map(decodeURIComponent); return [a || 'home', b, c]; };
// Страницы магазина: нижнее меню и боковое меню берут один список.
const PAGES = page => [['#/', 'home', L('Главная', 'Басты бет'), page === 'home'], ['#/catalog', 'grid', L('Каталог', 'Каталог'), page === 'catalog' || page === 'p'], ['#/holiday', 'gift', L('К празднику', 'Мерекеге'), page === 'holiday'],
  ['#/custom', 'ruler', L('Изделие на заказ', 'Тапсырыс беру'), page === 'custom'], ['#/compare', 'scale', L('Сравнение', 'Салыстыру'), page === 'compare', cmp.all().length], ['#/cart', 'cart', L('Корзина', 'Себет'), page === 'cart' || page === 'checkout', cart.count()], ['#/profile', 'user', session.user ? L('Профиль', 'Профиль') : L('Войти', 'Кіру'), ['profile', 'login', 'orders', 'order'].includes(page)]];
const item = ([h, i, t, on, b], side) => html`<a href="${h}" class="${on ? 'on' : ''}" ${raw(on ? 'aria-current="page"' : '')} ${raw(side ? 'data-a="sideClose"' : '')}>${icon(i)}<span>${t}</span>${b ? html`<b class="badge">${b}</b>` : ''}</a>`;
const menu = (page, side) => PAGES(page).map(x => item(x, side));
const more = page => [...(isStaff() ? [] : [['#/chat', 'chat', L('Чат с магазином', 'Дүкенмен чат')]]), ['#/about', 'info', L('О магазине', 'Дүкен туралы')], ['#/fav', 'heart', L('Избранное', 'Таңдаулы')], ['#/help/client', 'help', L('Инструкция и FAQ', 'Нұсқаулық және FAQ')], ['#/agreement', 'doc', L('Соглашение', 'Келісім')]].map(([h, i, t]) => item([h, i, t, h.split('/')[1] === page], true));
// Знак магазина и название. Последнее слово названия стоит второй строкой.
const brand = () => { const n = shopName(), i = n.lastIndexOf(' '); return html`<img src="icons/logo-head.webp" width="48" height="48" alt=""><span class="wm"><b>${i > 0 ? n.slice(0, i) : n}</b>${i > 0 ? html`<small>${n.slice(i + 1)}</small>` : ''}</span>`; };
function shell(page, sub) {
  document.title = (shopName()) + ' — ' + L('подарки и лазерная гравировка', 'сыйлықтар және лазермен ою'); const st = isStaff();
  $('#top').innerHTML = html`<div class="in bar"><button class="ib side-btn" data-a="side" aria-label="${L('Меню', 'Мәзір')}">${icon('menu')}</button><a class="logo" href="#/">${brand()}</a><form class="find" data-f="search" role="search"><input type="search" name="q" value="${page === 'catalog' ? query().get('q') : ''}" placeholder="${L('Найти подарок', 'Сыйлық іздеу')}" aria-label="${L('Найти подарок', 'Сыйлық іздеу')}"><button class="ib" aria-label="${L('Найти', 'Іздеу')}">${icon('search')}</button></form><button class="lang" data-a="lang" aria-label="${L('Қазақ тіліне ауысу', 'Перейти на русский язык')}">${lang === 'kk' ? 'РУС' : 'ҚАЗ'}</button>${session.user ? html`<a class="ib" href="#/inbox" aria-label="${L('Уведомления', 'Хабарландырулар')}">${icon('bell')}${S.unread ? html`<b class="badge">${S.unread}</b>` : ''}</a>` : ''}<a class="ib wideonly" href="#/fav" aria-label="${L('Избранное', 'Таңдаулы')}">${icon('heart')}</a></div>${S.offline ? html`<p class="netoff">${L('Нет интернета. Вы видите сохранённый каталог.', 'Интернет жоқ. Сіз сақталған каталогты көріп тұрсыз.')}</p>` : ''}`.s;
  // Нижнее меню покупателя: страницы магазина. У продавца и разработчика: вкладки кабинета и профиль.
  const work = [['#/cab/requests', 'request', L('Заявки', 'Өтінімдер'), sub === 'requests', S.badges.requests], ['#/cab/orders', 'order', L('Заказы', 'Тапсырыстар'), sub === 'orders', S.badges.orders], ['#/cab/products', 'box', L('Товары', 'Тауарлар'), sub === 'products' || sub === 'product'], ['#/cab/chats', 'chat', L('Чаты', 'Чаттар'), sub === 'chats' || sub === 'bot', S.badges.chats]];
  $('#nav').innerHTML = html`<div class="pages">${st ? [...work, PAGES(page).at(-1)].map(x => item(x)) : menu(page)}</div>`.s;
  document.body.classList.toggle('staff', st);
  // Круглая кнопка чата. На странице товара чат получает этот товар.
  const n = S.badges.chat || 0, fab = $('#fab'); fab.hidden = st || ['chat', 'checkout', 'custom', 'login'].includes(page); fab.href = page === 'p' ? '#/chat?p=' + encodeURIComponent(route()[1]) : '#/chat'; fab.setAttribute('aria-label', L('Чат с магазином', 'Дүкенмен чат')); fab.innerHTML = html`${icon('chat')}<b class="badge" ${raw(n ? '' : 'hidden')}>${n}</b>`.s;
  $('#side').innerHTML = html`<button class="side-x" data-a="sideClose">${icon('back')}<span>${L('Закрыть меню', 'Мәзірді жабу')}</span></button>${st && cab ? cab.sidebar(page === 'cab' ? ({ product: 'products', bot: 'chats' }[sub] || sub) : page === 'help' ? 'guide' : '', [...menu(page, true), more(page).find(x => x.s.includes('#/about'))]) : html`<div class="side-h"><b>${shopName()}</b></div><nav aria-label="${L('Страницы', 'Беттер')}">${menu(page, true)}</nav>${more(page)}`}`.s;
}
let turn = 0, last = '';
setRenderer(async keep => {
  const me = ++turn, [page, a, b] = route(), main = $('#main'), y = scrollY; if (last !== location.hash) { S.limit = 24; $$('dialog').forEach(d => d.close()); }
  // Несохранённое оформление остаётся только на вкладке «Оформление».
  if (S.draft && !(page === 'cab' && a === 'design')) { S.draft = false; applyTheme(S.settings.theme); }
  if (isStaff()) await loadCab(); shell(page, page === 'cab' ? a : ''); let v;
  try {
    if (page === 'cab') { if (!isStaff()) return go('#/login'); const w = cab.cabinet(a || 'orders', b); if (!keep) main.setAttribute('aria-busy', 'true'); v = await w; }
    else v = await (pages[page] || miss)(a);
  } catch (e) { console.error(e); v = html`<div class="in page"><div class="empty">${icon('globe')}<p>${L('Страница не загружена. Проверьте интернет.', 'Бет жүктелмеді. Интернетті тексеріңіз.')}</p><button class="b" data-a="again0">${L('Повторить', 'Қайталау')}</button></div></div>`; }
  if (me !== turn || !v) return; main.innerHTML = v.s; main.removeAttribute('aria-busy');
  if (keep || last === location.hash) scrollTo(0, y); else scrollTo(0, 0); last = location.hash; dispatchEvent(new Event('wlc-view'));
});
acts.again0 = () => render();
acts.close = el => el.closest('dialog').close();
acts.side = () => { $('#side').classList.add('open'); $('#shade').hidden = false; $('#side button').focus(); };
acts.sideClose = () => { if (!$('#side').classList.contains('open')) return; $('#side').classList.remove('open'); $('#shade').hidden = true; $('.side-btn')?.focus({ preventScroll: true }); };
addEventListener('keydown', e => { if (e.key === 'Escape') acts.sideClose(); });
acts.lang = () => { setLang(lang === 'kk' ? 'ru' : 'kk'); if (session.user) api('lang', { lang }).catch(() => {}); render(true); };
acts.logout = el => run(el, async () => { const s = await sub().catch(() => null); await api('logout', { endpoint: s?.endpoint }).catch(() => {}); setSession(null); S.badges = {}; S.unread = 0; acts.sideClose(); go('#/'); render(); });

document.addEventListener('click', e => { unlockSound(); const el = e.target.closest('[data-a]'); if (!el) return; if (el.getAttribute('href') === '#') e.preventDefault(); acts[el.dataset.a]?.(el); });
document.addEventListener('change', e => { const a = e.target.dataset.c; if (a) acts[a]?.(e.target); });
document.addEventListener('input', e => { const a = e.target.dataset.i; if (a) acts[a]?.(e.target); });
document.addEventListener('submit', e => { const f = e.target; if (!f.dataset.f) return; e.preventDefault(); forms[f.dataset.f]?.(Object.fromEntries(new FormData(f)), f, e.submitter || $('button:not([type=button])', f)); });
addEventListener('hashchange', () => render());

// ---------- Уведомления ----------
const sub = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function subscribe() {
  const reg = await navigator.serviceWorker.ready, key = un64((await fn('vapid')).key); let s = await reg.pushManager.getSubscription();
  if (s && s.options.applicationServerKey && String(new Uint8Array(s.options.applicationServerKey)) !== String(key)) { await s.unsubscribe(); s = null; }
  s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); const j = s.toJSON(); await api('push_save', { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
}
acts.pushOn = el => run(el, async () => {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return toast(/iPhone|iPad/.test(navigator.userAgent) ? L('Сначала добавьте {shop} на экран «Домой».', 'Алдымен {shop} қосымшасын басты экранға қосыңыз.') : L('Этот браузер не показывает уведомления.', 'Бұл браузер хабарландыру көрсетпейді.'), true);
  if (await Notification.requestPermission() !== 'granted') return toast(L('Разрешите уведомления в настройках телефона.', 'Телефон баптауларында хабарландыруға рұқсат беріңіз.'), true);
  await subscribe(); chime(); toast(L('Уведомления включены', 'Хабарландырулар қосылды'));
});
let lastId = store.get('lastn', 0);
async function poll() {
  regPoll(); guestPoll(); if (!session.token) return; const r = await api('poll').catch(() => null); if (!r) return;
  const old = JSON.stringify([S.badges, S.unread]); S.badges = r.badges || {}; S.unread = r.unread;
  if (r.last && r.last.id > lastId) { const text = lang === 'kk' ? r.last.kk : r.last.ru; if (r.unread) { chime(); toast(text); const p = location.hash; if (r.last.link && /^#\/(cab\/(orders|requests|reviews|chats$)|orders?)/.test(p) && !$('dialog') && !$('#main input:focus, #main textarea:focus')) render(true); } lastId = r.last.id; store.set('lastn', lastId); }
  if (old !== JSON.stringify([S.badges, S.unread])) { const [p, s] = route(); if (!$('.find input:focus')) shell(p, p === 'cab' ? s : ''); navigator.setAppBadge?.(r.unread).catch(() => {}); }
}
addEventListener('wlc-poll', poll); addEventListener('wlc-logout', () => { toast(L('Войдите снова.', 'Қайта кіріңіз.'), true); go('#/login'); });
addEventListener('wlc-login', () => { lastId = 0; poll(); if (window.Notification?.permission === 'granted') subscribe().catch(() => {}); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
// Новая версия приложения. Страница обновляется сразу. Форма с данными и открытое окно откладывают обновление.
let stale = false;
const refresh = () => { if (!stale || $('dialog') || /^#\/(checkout|custom|login|cab\/(product|design|shop|docs|texts|db)(\/|\?|$))/.test(location.hash) || $('#main input:focus, #main textarea:focus') || $$('#main input, #main textarea').some(x => x.type !== 'hidden' && x.value !== x.defaultValue)) return; stale = false; location.reload(); };
addEventListener('hashchange', refresh);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; refresh(); navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); });
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'fresh') { e.ports[0]?.postMessage(1); stale = true; refresh(); } else if (e.data?.type === 'push') { chime(); poll(); } else if (e.data?.type === 'open') go(href(e.data.link)); });

// ---------- Установка на телефон ----------
let inst; addEventListener('beforeinstallprompt', e => { e.preventDefault(); inst = e; if (!store.get('noinst')) $('#install').hidden = false; label(); });
const label = () => { $('#install').innerHTML = html`<span>${L('Установите {shop} на телефон.', '{shop} қосымшасын телефонға орнатыңыз.')}</span><button class="b" data-a="install">${L('Установить', 'Орнату')}</button><button class="ib" data-a="noinst" aria-label="${L('Закрыть', 'Жабу')}">${icon('plus')}</button>`.s; };
acts.install = () => { inst?.prompt(); $('#install').hidden = true; }; acts.noinst = () => { store.set('noinst', 1); $('#install').hidden = true; };

// Заставка: логотип виден не меньше 1,2 секунды при запуске. Обновление страницы не ждёт.
const seen = k => { try { return sessionStorage.getItem('wlc-' + k); } catch { return null; } }, mark = k => { try { sessionStorage.setItem('wlc-' + k, 1); } catch { /* нет доступа */ } };
const splashMin = seen('splash') ? 0 : 1200; mark('splash');
const hideSplash = () => setTimeout(() => { const s = $('#splash'); if (!s) return; s.classList.add('off'); setTimeout(() => s.remove(), 350); }, Math.max(0, splashMin - performance.now()));

(async () => {
  // Старый адрес: config.js открывает новый адрес. До перехода видна ссылка.
  const to = window.SHOP?.moved; if (to) { $('#main').innerHTML = html`<div class="in page"><div class="empty">${icon('globe')}<p>${L('Магазин работает по новому адресу. Мы открываем его.', 'Дүкен жаңа мекенжайда жұмыс істейді. Біз оны ашып жатырмыз.')}</p><a class="b" href="${to}">${L('Открыть магазин', 'Дүкенді ашу')}</a></div></div>`.s; $('#splash')?.remove(); return; }
  setLang(lang); $('#shade').onclick = acts.sideClose;
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
  const c = store.get('catalog'); if (c) { Object.assign(S, { settings: {} }); }
  try { await loadCatalog(); } catch (e) { console.error(e); $('#main').innerHTML = html`<div class="in page"><div class="empty">${icon('globe')}<p>${L('Магазин не загружен. Проверьте интернет и файл config.js.', 'Дүкен жүктелмеді. Интернетті және config.js файлын тексеріңіз.')}</p><button class="b" onclick="location.reload()">${L('Повторить', 'Қайталау')}</button></div></div>`.s; hideSplash(); return; }
  // Первый экран для гостя: окно входа и регистрации по телефону. Ссылка на товар открывает товар.
  if (!session.user && !seen('start') && ['', '#', '#/'].includes(location.hash)) { history.replaceState(null, '', '#/login'); S.first = true; }
  mark('start');
  await render(); hideSplash(); poll(); setInterval(poll, 20000); setInterval(() => { if ($('#regwait') && !document.hidden) regPoll(); }, 5000); setInterval(() => { if (!document.hidden && !/^#\/(cab|checkout|custom|login)/.test(location.hash)) loadCatalog().catch(() => {}); }, 300000);
  if (session.token && window.Notification?.permission === 'granted') subscribe().catch(() => {});
})();
