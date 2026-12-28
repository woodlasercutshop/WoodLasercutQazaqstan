// Общие функции: язык, шаблоны, окна, звук.
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem('wlc.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('wlc.' + k, JSON.stringify(v)); } catch { /* память заполнена */ } },
  del(k) { try { localStorage.removeItem('wlc.' + k); } catch { /* нет доступа */ } }
};
export let lang = store.get('lang', /^kk/.test(navigator.language) ? 'kk' : 'ru');
// Название магазина. Знак {shop} в любом тексте показывает это название.
let title = window.SHOP?.name || 'WoodLasercut Qazaqstan';
export const shopName = () => title; export const setName = n => { if (n?.trim()) title = n.trim(); };
let over = { ru: {}, kk: {} };
export const setLang = l => { lang = l; store.set('lang', l); document.documentElement.lang = l; };
export const setTexts = o => { over = { ru: o?.ru || {}, kk: o?.kk || {} }; };
// L(русский текст, казахский текст). Разработчик заменяет текст в кабинете, раздел «Тексты».
export const L = (ru, kk, v) => {
  let s = over[lang][ru] || (lang === 'kk' ? kk : ru);
  if (v) for (const k in v) s = s.replaceAll('{' + k + '}', v[k]);
  return s.replaceAll('{shop}', title);
};
// Поле записи на текущем языке. При пустом поле берётся второй язык.
export const F = (o, k) => o[k + '_' + lang] || o[k + '_ru'] || o[k + '_kk'] || '';

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const out = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(out).join('') : v === false || v === null || v === undefined || v === true ? '' : esc(v);
export const html = (s, ...v) => raw(s.reduce((a, x, i) => a + out(v[i - 1]) + x));

export const $ = (s, e = document) => e.querySelector(s);
export const $$ = (s, e = document) => [...e.querySelectorAll(s)];
export const money = n => Number(n || 0).toLocaleString('ru-RU') + ' ₸';
// Цена 0 означает «цена по запросу».
export const cost = n => Number(n) > 0 ? money(n) : L('Цена по запросу', 'Бағасы сұраныс бойынша');
export const date = (d, time) => new Date(d).toLocaleString(lang === 'kk' ? 'kk-KZ' : 'ru-RU', { timeZone: 'Asia/Almaty', day: 'numeric', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}) });
export const phoneView = p => String(p || '').replace(/^7(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 $1 $2 $3 $4');
export const normPhone = x => { const d = String(x).replace(/\D/g, ''); return /^8\d{10}$/.test(d) ? '7' + d.slice(1) : /^7\d{10}$/.test(d) ? d : /^7\d{9}$/.test(d) ? '7' + d : null; };
// Разрешены только безопасные адреса фотографий и ссылок.
// Ссылка на оплату: только адреса Kaspi. Телефон открывает их в приложении Kaspi.
export const kaspiLink = u => /^https:\/\/(qr\.kaspi\.kz\/|pay\.kaspi\.kz\/pay\/)[\w-]+$/.test(u || '') ? u : '';
export const src = u => /^(https:\/\/|data:image\/|images\/|icons\/|posters\/)/.test(u || '') || (u || '').startsWith(location.origin + '/') ? u : '';
export const href = u => /^(https:\/\/|#\/|tel:|mailto:)/.test(u || '') ? u : '#/';
export const wa = (phone, text) => `https://wa.me/${String(phone).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;

export function toast(text, bad) {
  const e = document.createElement('div'); e.className = 'toast' + (bad ? ' bad' : ''); e.textContent = text; e.setAttribute('role', 'status');
  $('#toasts').append(e); setTimeout(() => e.remove(), bad ? 6000 : 3500);
}
export function modal(title, body, cls = '') {
  const d = document.createElement('dialog'); d.className = 'modal ' + cls;
  d.innerHTML = html`<div class="modal-h"><h2>${title}</h2><button type="button" class="ib" data-a="close" aria-label="${L('Закрыть', 'Жабу')}">${raw('<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>')}</button></div><div class="modal-b">${body}</div>`.s;
  document.body.append(d); d.showModal(); d.addEventListener('close', () => d.remove());
  d.addEventListener('mousedown', e => { if (e.target === d) d.close(); });
  return d;
}
export const ask = (title, text, yes, danger) => new Promise(res => {
  const d = modal(title, html`<p>${text}</p><div class="btns"><button class="b ${danger ? 'danger' : ''}" value="1">${yes}</button><button class="b ghost" value="">${L('Отмена', 'Болдырмау')}</button></div>`);
  let r = false; $$('.btns button', d).forEach(b => b.onclick = () => { r = !!b.value; d.close(); }); d.addEventListener('close', () => res(r));
});
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
  toast(L('Скопировано', 'Көшірілді'));
}

// Звук уведомления: три ноты.
let ac;
export const unlockSound = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { /* звук недоступен */ } };
export function chime() {
  if (!store.get('sound', true)) return; unlockSound(); if (!ac) return;
  [[659, 0], [880, .14], [1175, .28]].forEach(([f, t]) => {
    const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.4, s + .02); g.gain.exponentialRampToValueAtTime(.001, s + .7); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + .75);
  });
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([120, 60, 120]);
}

// Файл фотографии -> JPEG (PNG для QR-кода) уменьшенного размера.
export async function shrink(file, max = 1400, png) {
  if (!/^image\//.test(file.type)) throw 'photo';
  let im; try { im = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw 'photo'; }
  const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext('2d'); if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(im, 0, 0, c.width, c.height);
  const type = png ? 'image/png' : 'image/jpeg', url = c.toDataURL(type, .84); return { type, data: url.split(',')[1], url };
}
export function pick(multiple, accept = 'image/*') {
  return new Promise(r => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.onchange = () => r([...i.files]); i.oncancel = () => r([]); i.click(); });
}
export function save(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const ERR = () => ({
  kaspi_min: L('Цена ниже минимальной цены.', 'Баға ең төменгі бағадан төмен.'), kaspi_set: L('Загрузите файл Kaspi. Введите название компании и ID продавца.', 'Kaspi файлын жүктеңіз. Компания атауын және сатушы ID нөмірін енгізіңіз.'),
  kaspi_link: L('Проверьте ссылку Kaspi Pay.', 'Kaspi Pay сілтемесін тексеріңіз.'), auth: L('Войдите в магазин.', 'Дүкенге кіріңіз.'), denied: L('У вас нет доступа.', 'Сізде рұқсат жоқ.'), phone: L('Проверьте номер телефона.', 'Телефон нөмірін тексеріңіз.'),
  login: L('Пароль неверный.', 'Құпиясөз қате.'), locked: L('Вход закрыт на 15 минут. Повторите вход позже.', 'Кіру 15 минутқа жабылды. Кейін қайталаңыз.'), blocked: L('Магазин закрыл этот кабинет.', 'Дүкен бұл кабинетті жапты.'),
  name: L('Введите имя.', 'Атыңызды енгізіңіз.'), agree: L('Примите пользовательское соглашение.', 'Пайдаланушы келісімін қабылдаңыз.'), too_many: L('Слишком много запросов. Повторите позже.', 'Сұраныс тым көп. Кейін қайталаңыз.'),
  wait: L('Магазин ещё не подтвердил заявку.', 'Дүкен өтінімді әлі растаған жоқ.'), otp_old: L('Код устарел. Код действует 3 минуты. Запросите новый код.', 'Код ескірді. Код 3 минут жарамды. Жаңа код сұраңыз.'), short8: L('Введите пароль: от 8 до 72 знаков.', 'Құпиясөзді енгізіңіз: 8-ден 72 таңбаға дейін.'), seller_dev: L('Это номер разработчика. Введите другой номер.', 'Бұл әзірлеушінің нөмірі. Басқа нөмір енгізіңіз.'), expired: L('Код устарел. Отправьте новую заявку.', 'Код ескірді. Жаңа өтінім жіберіңіз.'), otp: L('Код неверный.', 'Код қате.'),
  short: L('Пароль слишком короткий.', 'Құпиясөз тым қысқа.'), stock: L('На складе нет такого количества.', 'Қоймада мұндай саны жоқ.'), gone: L('Товар снят с продажи. Удалите товар из корзины.', 'Тауар сатылымнан алынды. Тауарды себеттен өшіріңіз.'),
  empty: L('Корзина пуста.', 'Себет бос.'), address: L('Введите адрес доставки.', 'Жеткізу мекенжайын енгізіңіз.'), not_bought: L('Отзыв доступен после оплаты этого товара.', 'Пікір осы тауар төленгеннен кейін ашылады.'),
  open_orders: L('Сначала завершите открытые заказы.', 'Алдымен ашық тапсырыстарды аяқтаңыз.'), price: L('Введите цену.', 'Бағасын енгізіңіз.'), title: L('Введите название.', 'Атауын енгізіңіз.'), category: L('Выберите раздел.', 'Бөлімді таңдаңыз.'),
  not_empty: L('Сначала перенесите товары из раздела.', 'Алдымен бөлімдегі тауарларды көшіріңіз.'), file: L('Этот файл не создан магазином {shop}.', 'Бұл файлды {shop} дүкені жасаған жоқ.'), photo: L('Файл не подходит. Выберите фото JPG, PNG или WEBP.', 'Файл жарамсыз. JPG, PNG немесе WEBP фото таңдаңыз.'),
  ai_key: L('ИИ не подключён. Добавьте ключ ANTHROPIC_API_KEY в Supabase.', 'ЖИ қосылмаған. Supabase жүйесіне ANTHROPIC_API_KEY кілтін қосыңыз.'), ai: L('ИИ не дал ответ. Повторите запрос.', 'ЖИ жауап бермеді. Сұранысты қайталаңыз.'),
  ai_refusal: L('ИИ отклонил этот запрос. Измените фото или название.', 'ЖИ бұл сұранысты қабылдамады. Фотоны немесе атауды өзгертіңіз.'), ai_limit: L('Лимит ИИ исчерпан. Повторите позже.', 'ЖИ шегі таусылды. Кейін қайталаңыз.'),
  net: L('Нет связи с сервером. Проверьте интернет.', 'Сервермен байланыс жоқ. Интернетті тексеріңіз.'), demo: L('Эта функция работает после подключения Supabase.', 'Бұл функция Supabase қосылғаннан кейін жұмыс істейді.'), bad: L('Проверьте данные.', 'Деректерді тексеріңіз.')
});
export const errText = c => ERR()[c] || L('Ошибка сервера. Повторите действие.', 'Сервер қатесі. Әрекетті қайталаңыз.');
