// База {shop} в файле Excel. Экспорт создаёт листы. Импорт читает листы и находит изменения.
import { lang, normPhone, shopName } from './ui.js';
import { writeXlsx, readXlsx } from './xlsx.js';

const t = a => a[lang === 'kk' ? 1 : 0], YES = ['Да', 'Иә'], NO = ['Нет', 'Жоқ'];
const LONG = ['Длинные данные', 'Ұзын деректер'], SET = ['Настройки', 'Баптаулар'], HELP = ['Инструкция', 'Нұсқаулық'], LIMIT = 32000;
const ID = ['ID (не менять)', 'ID (өзгертпеңіз)'], C = (k, ru, kk, type = 'text', w = 18, o = {}) => ({ k, h: [ru, kk], type, w, ...o });
const E = {
  lang: { ru: ['Русский', 'Орысша'], kk: ['Казахский', 'Қазақша'] },
  delivery: { pickup: ['Самовывоз', 'Өзі алып кету'], delivery: ['Доставка', 'Жеткізу'] },
  okind: { cart: ['Товары', 'Тауарлар'], custom: ['На заказ', 'Тапсырыспен'] },
  status: { new: ['Ждёт подтверждения', 'Растауды күтуде'], confirmed: ['Ждёт оплаты', 'Төлемді күтуде'], claimed: ['Проверка оплаты', 'Төлем тексерілуде'], paid: ['Оплачен', 'Төленді'], cancelled: ['Отменён', 'Тоқтатылды'] },
  stage: { making: ['В работе', 'Жұмыста'], delivery: ['Доставка', 'Жеткізілуде'], done: ['Получен', 'Алынды'] },
  rkind: { register: ['Регистрация', 'Тіркелу'], reset: ['Новый пароль', 'Жаңа құпиясөз'], login: ['Вход', 'Кіру'] },
  rstatus: { new: ['Новая', 'Жаңа'], approved: ['Подтверждена', 'Расталды'], done: ['Завершена', 'Аяқталды'], rejected: ['Отклонена', 'Қабылданбады'] },
  pkind: { banner: ['Баннер', 'Баннер'], promo: ['Акция', 'Акция'], ad: ['Реклама', 'Жарнама'], news: ['Объявление', 'Хабарландыру'] },
  scope: { all: ['Все товары', 'Барлық тауар'], category: ['Разделы', 'Бөлімдер'], products: ['Выбранные товары', 'Таңдалған тауарлар'] },
  vstatus: { new: ['Новый', 'Жаңа'], ok: ['Опубликован', 'Жарияланды'], hidden: ['Скрыт', 'Жасырылды'] }
};
const uuid = () => crypto.randomUUID(), sort = C('sort', 'Порядок', 'Реті', 'int', 10, { def: 0 }), active = (ru, kk) => C('active', ru, kk, 'bool', 12, { def: true });
const made = C('created_at', 'Создано', 'Құрылған', 'time', 17, { ro: 1, def: () => new Date().toISOString() });
// ro: импорт не меняет это поле у старой записи. info: столбец только для чтения. req: поле обязательно.
const SHEETS = {
  products: { h: ['Товары', 'Тауарлар'], mode: 'edit', id: () => 'r' + uuid().replace(/-/g, ''), cols: [C('id', ...ID, 'id', 24), C('title_ru', 'Название, РУС', 'Атауы, РУС', 'text', 38), C('title_kk', 'Название, ҚАЗ', 'Атауы, ҚАЗ', 'text', 38), C('category', 'Раздел', 'Бөлім', 'cat', 30, { req: 1 }), C('price', 'Цена, ₸', 'Бағасы, ₸', 'int', 12, { req: 1 }), C('stock', 'Количество', 'Саны', 'int', 12, { def: null }), C('rating', 'Рейтинг', 'Рейтинг', 'rate', 10, { def: null }),
    active('В продаже', 'Сатылымда'), C('made_to_order', 'Под заказ', 'Тапсырыспен', 'bool', 12, { def: false }), C('size', 'Размер', 'Өлшемі'), C('color_ru', 'Цвет, РУС', 'Түсі, РУС'), C('color_kk', 'Цвет, ҚАЗ', 'Түсі, ҚАЗ'), C('brand', 'Бренд', 'Бренд'), C('sku', 'Артикул', 'Артикул'),
    C('desc_ru', 'Описание, РУС', 'Сипаттама, РУС', 'text', 50), C('desc_kk', 'Описание, ҚАЗ', 'Сипаттама, ҚАЗ', 'text', 50), C('specs', 'Характеристики, РУС', 'Сипаттар, РУС', 'spec_ru', 40), C('specs', 'Характеристики, ҚАЗ', 'Сипаттар, ҚАЗ', 'spec_kk', 40), C('photos', 'Фото', 'Фото', 'lines', 40, { def: [] }),
    C('holiday', 'К празднику', 'Мерекеге', 'bool', 12, { def: false }), C('holiday_ru', 'Текст к празднику, РУС', 'Мереке мәтіні, РУС', 'text', 30), C('holiday_kk', 'Текст к празднику, ҚАЗ', 'Мереке мәтіні, ҚАЗ', 'text', 30), sort, made] },
  categories: { h: ['Разделы', 'Бөлімдер'], mode: 'edit', id: () => 'c' + uuid().replace(/-/g, ''), cols: [C('id', ...ID, 'id', 24), C('path', 'Полное название', 'Толық атауы', 'info', 38), C('ru', 'Название, РУС', 'Атауы, РУС', 'text', 34, { req: 1 }), C('kk', 'Название, ҚАЗ', 'Атауы, ҚАЗ', 'text', 34), C('parent', 'Главный раздел', 'Негізгі бөлім', 'cat', 30, { def: null }), C('icon', 'Значок', 'Белгіше', 'text', 14, { def: 'box' }), active('Включён', 'Қосулы'), sort] },
  promos: { h: ['Акции и реклама', 'Акция және жарнама'], mode: 'edit', id: uuid, cols: [C('id', ...ID, 'uuid', 38), C('kind', 'Вид', 'Түрі', 'pkind', 14, { def: 'banner' }), C('title_ru', 'Название, РУС', 'Атауы, РУС', 'text', 34), C('title_kk', 'Название, ҚАЗ', 'Атауы, ҚАЗ', 'text', 34), C('text_ru', 'Текст, РУС', 'Мәтін, РУС', 'text', 44), C('text_kk', 'Текст, ҚАЗ', 'Мәтін, ҚАЗ', 'text', 44), C('percent', 'Скидка, %', 'Жеңілдік, %', 'int', 11, { def: 0, max: 90 }), C('code', 'Промокод', 'Промокод', 'text', 14, { def: null }),
    C('scope', 'Товары со скидкой', 'Жеңілдік тауарлары', 'scope', 20, { def: 'all' }), C('target', 'ID товаров или разделов', 'Тауар не бөлім ID', 'lines', 28, { def: [] }), C('starts', 'Начало', 'Басталуы', 'day', 13, { def: null }), C('ends', 'Конец', 'Аяқталуы', 'day', 13, { def: null }), active('Включено', 'Қосулы'), sort, C('image', 'Фото', 'Фото', 'text', 30), C('art', 'Рисунок', 'Сурет', 'text', 14), C('link', 'Ссылка', 'Сілтеме', 'text', 24), C('holiday', 'Код праздника', 'Мереке коды', 'text', 16)] },
  customers: { h: ['Покупатели', 'Сатып алушылар'], mode: 'add', id: uuid, cols: [C('id', ...ID, 'uuid', 38), C('phone', 'Телефон', 'Телефон', 'phone', 16, { req: 1 }), C('name', 'Имя', 'Аты', 'text', 26), C('city', 'Город', 'Қала', 'text', 18, { def: null }), C('address', 'Адрес', 'Мекенжай', 'text', 38, { def: null }), C('lang', 'Язык', 'Тіл', 'lang', 12, { def: 'ru' }), C('blocked', 'Закрыт', 'Жабық', 'bool', 11, { def: false }), C('agreed_at', 'Принял соглашение', 'Келісімді қабылдады', 'time', 19, { def: null }), made] },
  orders: { h: ['Заказы', 'Тапсырыстар'], mode: 'add', cols: [C('id', ...ID, 'uuid', 38), C('no', 'Номер', 'Нөмірі', 'int', 10, { req: 1 }), made, C('status', 'Статус', 'Күйі', 'status', 22, { def: 'new' }), C('stage', 'Этап', 'Кезең', 'stage', 14), C('name', 'Имя', 'Аты', 'text', 24), C('phone', 'Телефон', 'Телефон', 'text', 16), C('sum_items', 'Состав заказа', 'Тапсырыс құрамы', 'info', 50), C('subtotal', 'Сумма без скидки, ₸', 'Жеңілдіксіз сома, ₸', 'int', 15, { def: 0 }), C('discount', 'Скидка, ₸', 'Жеңілдік, ₸', 'int', 12, { def: 0 }), C('delivery_cost', 'Цена доставки, ₸', 'Жеткізу бағасы, ₸', 'int', 14, { def: 0 }), C('total', 'Итого, ₸', 'Барлығы, ₸', 'int', 13, { def: 0 }), C('code', 'Промокод', 'Промокод', 'text', 14, { def: null }),
    C('delivery', 'Получение', 'Алу тәсілі', 'delivery', 14, { def: 'pickup' }), C('city', 'Город', 'Қала'), C('address', 'Адрес', 'Мекенжай', 'text', 36), C('comment', 'Комментарий', 'Түсініктеме', 'text', 36), C('seller_note', 'Заметка продавца', 'Сатушы жазбасы', 'text', 30), C('confirmed_at', 'Подтверждён', 'Расталған', 'time', 17, { def: null }), C('paid_at', 'Оплачен', 'Төленген', 'time', 17, { def: null }), C('archived', 'В архиве', 'Мұрағатта', 'bool', 11, { def: false }),
    C('kind', 'Вид заказа', 'Тапсырыс түрі', 'okind', 13, { def: 'cart' }), C('stock_taken', 'Остаток списан', 'Қалдық шегерілді', 'bool', 14, { def: false }), C('reminded_at', 'Напоминание', 'Еске салу', 'time', 17, { def: null }), C('user_id', 'ID покупателя', 'Сатып алушы ID', 'uuid', 38, { def: null }), C('receipt', 'Чек (служебное)', 'Чек (қызметтік)', 'text', 24, { def: null }), C('items', 'Товары (служебное)', 'Тауарлар (қызметтік)', 'json', 24, { def: [] }), C('custom', 'Изделие на заказ (служебное)', 'Тапсырыс бұйым (қызметтік)', 'json', 24, { def: null })] },
  requests: { h: ['Заявки', 'Өтінімдер'], mode: 'add', cols: [C('id', ...ID, 'uuid', 38), C('no', 'Номер', 'Нөмірі', 'int', 10, { req: 1 }), made, C('kind', 'Вид', 'Түрі', 'rkind', 16, { req: 1 }), C('status', 'Статус', 'Күйі', 'rstatus', 16, { def: 'rejected' }), C('phone', 'Телефон', 'Телефон', 'text', 16, { req: 1 }), C('name', 'Имя', 'Аты', 'text', 26), C('lang', 'Язык', 'Тіл', 'lang', 12, { def: 'ru' }), C('decided_at', 'Дата решения', 'Шешім күні', 'time', 17, { def: null }), C('archived', 'В архиве', 'Мұрағатта', 'bool', 11, { def: true })] },
  reviews: { h: ['Отзывы', 'Пікірлер'], mode: 'add', cols: [C('id', ...ID, 'uuid', 38), made, C('name', 'Имя', 'Аты', 'text', 24), C('product', 'Товар', 'Тауар', 'info', 36), C('rating', 'Оценка', 'Баға', 'int', 10, { def: 5, min: 1, max: 5 }), C('text', 'Текст', 'Мәтін', 'text', 50), C('reply', 'Ответ продавца', 'Сатушы жауабы', 'text', 40), C('status', 'Статус', 'Күйі', 'vstatus', 15, { def: 'new' }), C('photos', 'Фото', 'Фото', 'lines', 30, { def: [] }), C('product_id', 'ID товара', 'Тауар ID', 'text', 24, { def: null }), C('user_id', 'ID покупателя', 'Сатып алушы ID', 'uuid', 38, { def: null })] }
};
export const NAMES = () => Object.fromEntries([...Object.entries(SHEETS).map(([k, s]) => [k, t(s.h)]), ['settings', t(SET)]]);

// ---------- Даты: в файле стоит время Казахстана (UTC+5) ----------
const EPOCH = Date.UTC(1899, 11, 30), DAY = 864e5, ZONE = 5 * 36e5;
const serial = (iso, time) => time ? (Date.parse(iso) + ZONE - EPOCH) / DAY : (Date.parse(iso + 'T00:00:00Z') - EPOCH) / DAY;
function readDate(s, time) {
  let ms; const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s) || (x => x && [0, x[3], x[2], x[1], x[4], x[5], x[6]])(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s));
  if (m) { ms = Date.UTC(m[3], m[2] - 1, m[1], m[4] || 0, m[5] || 0, m[6] || 0); if (new Date(ms).getUTCDate() !== +m[1]) throw 0; }
  else if (/^\d+(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) ms = EPOCH + Math.round(+s * DAY); else throw 0;
  return time ? new Date(ms - ZONE).toISOString() : new Date(ms).toISOString().slice(0, 10);
}

// ---------- Разделы: в файле стоит полное название ----------
const path = (c, by, i) => { const k = i ? 'kk' : 'ru', n = x => x[k] || x.ru; return c.parent && by[c.parent] ? `${n(by[c.parent])} / ${n(c)}` : n(c); };
const low = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
function catFinder(list) {
  const by = Object.fromEntries(list.map(c => [c.id, c])), m = new Map(), add = (k, id) => { k = low(k); if (k) m.set(k, m.has(k) && m.get(k) !== id ? null : id); };
  for (const c of list) { add(path(c, by, 0), c.id); add(path(c, by, 1), c.id); }
  const full = new Map(m); m.clear(); for (const c of list) { add(c.ru, c.id); add(c.kk, c.id); }
  return s => by[s] ? s : full.get(low(s)) ?? m.get(low(s));
}

// ---------- Значение базы -> ячейка ----------
const one = s => String(s ?? '').replace(/\s*\n\s*/g, ' ');
const specText = (v, l) => (v || []).map(s => { const a = one(s['k_' + l]), b = one(s['v_' + l]); return a || b ? `${a}: ${b}` : ''; }).join('\n').replace(/\n+$/, '');
function toCell(c, v, cats, row) {
  if (c.type.startsWith('spec_')) return specText(v, c.type.slice(5));
  if (v === null || v === undefined) return '';
  switch (c.type) {
    case 'int': case 'rate': return Number(v);
    case 'bool': return t(v ? YES : NO);
    case 'time': case 'day': return { d: serial(v, c.type === 'time'), t: c.type === 'time' };
    case 'lines': return v.join('\n');
    case 'json': return JSON.stringify(v);
    case 'cat': return cats[v] ? path(cats[v], cats, lang === 'kk') : String(v);
    default: return E[c.type] ? (E[c.type][v] ? t(E[c.type][v]) : String(v)) : String(v);
  }
}
const info = (key, r, d, cats) => key === 'categories' ? { ...r, path: path(r, cats, lang === 'kk') }
  : key === 'orders' ? { ...r, sum_items: r.kind === 'custom' ? r.custom?.what : (r.items || []).map(i => `${(lang === 'kk' && i.kk) || i.ru} × ${i.qty}`).join('\n') }
  : key === 'reviews' ? { ...r, product: (p => p && ((lang === 'kk' && p.title_kk) || p.title_ru))(d.products.find(p => p.id === r.product_id)) } : r;

const RULES = () => (lang === 'kk' ? `${shopName()} дүкенінің дерекқоры
Файлда сатып алушылардың жеке деректері бар. Файлды басқа адамға жібермеңіз.
Деректерді өзгерту
1. Қажет парақты ашыңыз.
2. Ұяшықтағы мәнді өзгертіңіз.
3. Файлды .xlsx пішімінде сақтаңыз.
4. ${shopName()} кабинетінде «Дерекқор» қойындысын ашыңыз.
5. «Excel файлынан импорттау» түймесін басыңыз.
Ережелер
Парақ атауын өзгертпеңіз.
Бірінші жолды өзгертпеңіз.
ID бағанын өзгертпеңіз.
Жаңа тауар үшін ID ұяшығын бос қалдырыңыз.
Импорт тауарларды, бөлімдерді, акцияларды және баптауларды өзгертеді.
Импорт жаңа сатып алушыларды, тапсырыстарды, өтінімдерді және пікірлерді қосады. Импорт олардың ескі жазбаларын өзгертпейді.
Импорт жазбаларды өшірмейді.
Сұр баған қызметтік деректерді көрсетеді. Сұр бағанды өзгертпеңіз.
Сипаттың әр жолы: «Қасиет: мән».
Фотоның әр жолы: бір сілтеме.` : `База магазина ${shopName()}
Файл содержит личные данные покупателей. Не отправляйте файл другим людям.
Изменение данных
1. Откройте нужный лист.
2. Измените значение в ячейке.
3. Сохраните файл в формате .xlsx.
4. Откройте в кабинете ${shopName()} вкладку «База данных».
5. Нажмите «Импорт из Excel».
Правила
Не меняйте название листа.
Не меняйте первую строку.
Не меняйте столбец ID.
Оставьте ячейку ID пустой для нового товара.
Импорт меняет товары, разделы, акции и настройки.
Импорт добавляет новых покупателей, новые заказы, новые заявки и новые отзывы. Импорт не меняет их старые записи.
Импорт не удаляет записи.
Серый столбец содержит служебные данные. Не меняйте серый столбец.
Каждая строка характеристик: «Свойство: значение».
Каждая строка фото: одна ссылка.`).split('\n').map(s => [s]);
const SETH = [['Группа', 'Топ'], ['Поле', 'Өріс'], ['Значение', 'Мән'], ['Тип (не менять)', 'Түрі (өзгертпеңіз)']], LONGH = [['Код', 'Код'], ['Часть', 'Бөлік'], ['Данные', 'Деректер']];

export function exportXlsx(d) {
  const cats = Object.fromEntries(d.categories.map(c => [c.id, c])), long = [];
  // Ячейка Excel вмещает 32767 знаков. Длинный текст уходит на отдельный лист.
  const fit = v => {
    if (typeof v !== 'string' || v.length <= LIMIT) return v;
    const id = `[[wlc:${long.length + 1}]]`; let i = 0, n = 0;
    while (i < v.length) { let e = Math.min(v.length, i + LIMIT); const c = v.charCodeAt(e - 1); if (e < v.length && c >= 0xD800 && c < 0xDC00) e--; long.push([id, ++n, v.slice(i, e)]); i = e; }
    return id;
  };
  const pos = { categories: 'sort', products: 'sort', promos: 'sort' }, out = [];
  for (const [key, s] of Object.entries(SHEETS)) {
    const rows = [...(d[key] || [])].sort((a, b) => pos[key] ? (a.sort - b.sort) || String(a.id).localeCompare(b.id) : String(b.created_at).localeCompare(a.created_at));
    if (key === 'categories') rows.sort((a, b) => (a.parent ? 1 : 0) - (b.parent ? 1 : 0));
    const lists = {}; s.cols.forEach((c, i) => {
      if (c.type === 'bool') lists[i] = [t(YES), t(NO)]; else if (E[c.type]) lists[i] = Object.values(E[c.type]).map(t);
      else if (c.type === 'cat') lists[i] = `'${t(SHEETS.categories.h)}'!$B$2:$B$1000`;
    });
    out.push({ name: t(s.h), head: s.cols.map(c => t(c.h)), tech: s.cols.map(c => ['id', 'uuid', 'info', 'json'].includes(c.type) || c.k === 'receipt'), widths: s.cols.map(c => c.w), lists, rows: rows.map(r => { const q = info(key, r, d, cats); return s.cols.map(c => fit(toCell(c, q[c.k], cats))); }) });
  }
  out.push({ name: t(SET), head: SETH.map(t), tech: [1, 1, 0, 1], widths: [16, 22, 70, 18], rows: Object.entries(d.settings || {}).flatMap(([g, o]) => Object.entries(o || {}).map(([k, v]) => [g, k, fit(typeof v === 'string' ? v : JSON.stringify(v)), typeof v === 'string' ? 'text' : 'json'])) });
  if (long.length) out.push({ name: t(LONG), head: LONGH.map(t), tech: [1, 1, 1], widths: [16, 10, 80], rows: long });
  const [h, ...r] = RULES(); return writeXlsx([{ name: t(HELP), head: h, widths: [110], rows: r }, ...out]);
}

// ---------- Ячейка -> значение базы ----------
const UU = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, bad = (ru, kk) => { throw { msg: t([ru, kk]) }; };
function fromCell(c, raw, find) {
  const s = raw.trim();
  if (c.type === 'lines') return s ? raw.split('\n').map(x => x.trim()).filter(Boolean) : [];
  if (c.type === 'text') return s ? raw.replace(/\r\n?/g, '\n') : c.def === null ? null : c.def || '';
  if (!s) return typeof c.def === 'function' ? c.def() : c.def ?? (c.type === 'stage' ? '' : null);
  switch (c.type) {
    case 'int': case 'rate': {
      const n = +s.replace(/[\s\u00a0\u202f₸%]/g, '').replace(',', '.'), max = c.type === 'rate' ? 5 : c.max ?? (c.k === 'stock' || c.k === 'sort' ? 2147483647 : 999999999999);
      if (!Number.isFinite(n) || n > max || n < (c.min ?? (c.k === 'sort' ? -2147483648 : 0)) || (c.type === 'int' && !Number.isInteger(n))) bad('Введите правильное число.', 'Дұрыс сан енгізіңіз.');
      return c.type === 'rate' ? Math.round(n * 10) / 10 : n;
    }
    case 'bool': { const l = low(s); if ([...YES.map(low), 'true', '1', '+', 'yes'].includes(l)) return true; if ([...NO.map(low), 'false', '0', '-', 'no'].includes(l)) return false; return bad('Введите «Да» или «Нет».', '«Иә» немесе «Жоқ» енгізіңіз.'); }
    case 'time': case 'day': try { return readDate(s, c.type === 'time'); } catch { return bad('Введите дату в формате ДД.ММ.ГГГГ.', 'Күнді КК.АА.ЖЖЖЖ пішімінде енгізіңіз.'); }
    case 'uuid': return UU.test(s) ? s.toLowerCase() : bad('Восстановите ID или очистите ячейку.', 'ID мәнін қалпына келтіріңіз немесе ұяшықты тазалаңыз.');
    case 'phone': return normPhone(s) || bad('Проверьте номер телефона.', 'Телефон нөмірін тексеріңіз.');
    case 'json': try { return JSON.parse(s); } catch { return bad('Служебные данные изменены.', 'Қызметтік деректер өзгертілген.'); }
    case 'cat': return find(s) || bad('Такого раздела нет.', 'Мұндай бөлім жоқ.');
    case 'id': return s;
    default: { const e = Object.entries(E[c.type]).find(([k, v]) => k === s || v.some(x => low(x) === low(s))); return e ? e[0] : bad('Выберите значение из списка.', 'Тізімнен мән таңдаңыз.'); }
  }
}
function fromSpecs(ru, kk) {
  const f = s => (s || '').replace(/\r\n?/g, '\n').split('\n').map(x => { const i = x.indexOf(':'); return i < 0 ? [x.trim(), ''] : [x.slice(0, i).trim(), x.slice(i + 1).trim()]; });
  const a = f(ru), b = f(kk); return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({ k_ru: a[i]?.[0] || '', v_ru: a[i]?.[1] || '', k_kk: b[i]?.[0] || '', v_kk: b[i]?.[1] || '' })).filter(x => Object.values(x).some(Boolean));
}
const flat = v => String(typeof v === 'object' && v ? v.d : v ?? '').replace(/\r\n?/g, '\n').trim();
const canon = v => JSON.stringify(v, (_, o) => o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1)) : o);

// cur: текущая база (ответ export). Результат: { errors, data: { лист: записи }, count: { лист: { add, edit } } }.
export async function importXlsx(file, cur, dev) {
  const book = await readXlsx(file), get = h => Object.entries(book).find(([n]) => h.some(x => low(x) === low(n)))?.[1], errors = [], data = {}, count = {}, long = {}, auto = {};
  if (![...Object.values(SHEETS).map(s => s.h), SET].some(get)) throw 'file';
  for (const [, r] of (get(LONG) || []).slice(1).sort((a, b) => a[1][1] - b[1][1])) long[r[0].trim()] = (long[r[0].trim()] || '') + (r[2] || '');
  const open = v => { const k = v.trim(); if (!/^\[\[wlc:\d+\]\]$/.test(k)) return v; if (!(k in long)) bad(`Нет листа «${t(LONG)}».`, `«${t(LONG)}» парағы жоқ.`); return long[k]; };
  const curCats = Object.fromEntries(cur.categories.map(c => [c.id, c])); let find = catFinder(cur.categories);

  const sheet = (key, pass) => {
    const s = SHEETS[key], rows = get(s.h); data[key] = []; count[key] = { add: 0, edit: 0 }; if (!rows?.length) return [];
    const err = (n, c, m) => errors.push(`${t(s.h)}, ${t(['строка', 'жол'])} ${n}${c ? `, ${t(c.h)}` : ''}. ${m}`), head = rows[0][1].map(low);
    const at = s.cols.map(c => head.findIndex(h => c.h.some(x => low(x) === h))), idAt = at[0];
    if (idAt < 0) { err(rows[0][0], s.cols[0], t(['Столбец не найден.', 'Баған табылмады.'])); return []; }
    const old = new Map(cur[key].map(r => [r.id, r])), phones = new Set(key === 'customers' ? cur[key].map(r => r.phone) : []), seen = new Set(), all = [];
    for (const [n, q] of rows.slice(1)) {
      // Строка без данных, кроме служебного столбца, не считается записью.
      if (!s.cols.some((c, i) => at[i] >= 0 && c.type !== 'info' && q[at[i]]?.trim())) continue;
      let id; try { id = fromCell({ ...s.cols[0], def: null }, q[idAt] ?? ''); } catch (e) { err(n, s.cols[0], e.msg); continue; }
      if (!id) { if (!s.id) { err(n, s.cols[0], t(['Введите ID.', 'ID енгізіңіз.'])); continue; } id = auto[key + n] ||= s.id(); }
      if (seen.has(id)) { err(n, s.cols[0], t(['Этот ID повторяется.', 'Бұл ID қайталанады.'])); continue; } seen.add(id);
      const o = old.get(id); if (o && s.mode === 'add') continue;
      const r = o ? { ...o } : {}; let ok = true; const spec = {};
      s.cols.forEach((c, i) => {
        if (!i || c.type === 'info') return;
        if (pass && c.type === 'cat') { if (o) r[c.k] = o[c.k]; return; }
        try {
          const v = at[i] < 0 ? null : open(q[at[i]] ?? '');
          if (o && (v === null || c.ro || flat(v) === flat(toCell(c, o[c.k], curCats)))) return;
          if (c.type.startsWith('spec_')) { spec[c.type.slice(5)] = v ?? ''; return; }
          if (c.req && !v?.trim()) bad('Заполните эту ячейку.', 'Бұл ұяшықты толтырыңыз.');
          r[c.k] = fromCell(c, v ?? '', find);
        } catch (e) { if (!e?.msg) throw e; ok = false; err(n, c, e.msg); }
      });
      if (Object.keys(spec).length) r.specs = fromSpecs(spec.ru ?? specText(o?.specs, 'ru'), spec.kk ?? specText(o?.specs, 'kk')); else if (key === 'products') r.specs ??= [];
      r.id = id;
      if ('title_ru' in r) { if (!(r.title_ru + (r.title_kk || '')).trim()) { ok = false; err(n, s.cols.find(c => c.k === 'title_ru'), t(['Заполните эту ячейку.', 'Бұл ұяшықты толтырыңыз.'])); } r.title_ru ||= r.title_kk; }
      if (key === 'categories') r.kk ||= r.ru;
      if (key === 'products') { r.updated_at ??= new Date().toISOString(); if (r.photos?.length > 12) { ok = false; err(n, s.cols.find(c => c.k === 'photos'), t(['Оставьте не более 12 фото.', '12 фотодан артық қоспаңыз.'])); } }
      if (key === 'customers' && r.phone) { if (phones.has(r.phone)) continue; phones.add(r.phone); }
      all.push({ n, r, o, ok, err });
    }
    return all;
  };
  const take = (key, all) => { for (const { r, o, ok } of all) { if (!ok || (o && canon(r) === canon(o))) continue; data[key].push(r); count[key][o ? 'edit' : 'add']++; } };

  // Первый проход находит новые разделы. Второй проход читает главный раздел.
  const names = sheet('categories', true).map(x => x.r); errors.length = 0;
  const before = find, withNew = list => { const ids = new Set(list.map(c => c.id)), now = catFinder([...list, ...cur.categories.filter(c => !ids.has(c.id))]); find = s => now(s) || before(s); };
  withNew(names);
  const cats = sheet('categories');
  withNew(cats.map(x => x.r));
  const byId = { ...curCats, ...Object.fromEntries(cats.map(x => [x.r.id, x.r])) };
  for (const x of cats) if (x.r.parent && (x.r.parent === x.r.id || byId[x.r.parent]?.parent || Object.values(byId).some(c => c.parent === x.r.id))) { x.ok = false; x.err(x.n, SHEETS.categories.cols.find(c => c.k === 'parent'), t(['Выберите раздел первого уровня.', 'Бірінші деңгейдегі бөлімді таңдаңыз.'])); }
  take('categories', cats);
  for (const k of Object.keys(SHEETS)) if (k !== 'categories') take(k, sheet(k));

  data.settings = {}; count.settings = { add: 0, edit: 0 };
  for (const [n, [g0, k0, v0 = '', ty = 'text']] of (get(SET) || []).slice(1)) {
    const g = (g0 || '').trim(), k = (k0 || '').trim(); if (!k || !(g === 'shop' || g === 'bot' || (dev && ['theme', 'texts', 'docs'].includes(g)))) continue;
    try {
      const old = cur.settings[g]?.[k]; let v = open(v0);
      if (old !== undefined && flat(v) === flat(typeof old === 'string' ? old : JSON.stringify(old))) continue;
      if (ty.trim() === 'json') v = fromCell({ type: 'json', def: null }, v);
      if (g === 'shop' && ['kaspi_phone', 'whatsapp'].includes(k)) v = fromCell({ type: 'phone' }, v) || bad('Проверьте номер телефона.', 'Телефон нөмірін тексеріңіз.');
      (data.settings[g] ||= { ...cur.settings[g] })[k] = v; count.settings.edit++;
    } catch (e) { if (!e?.msg) throw e; errors.push(`${t(SET)}, ${t(['строка', 'жол'])} ${n}. ${e.msg}`); }
  }
  return { errors, data, count };
}
