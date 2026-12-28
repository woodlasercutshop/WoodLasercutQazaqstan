// Цены Магазина на Kaspi.kz: импорт прайс-листа, минимальная цена, предложение цены и ссылка на XML-файл.
import { L, html, raw, $$, money, date, toast, ask, pick, copy } from './ui.js';
import { icon } from './icons.js';
import { api, feedUrl } from './api.js';
import { acts, forms, render, run } from './state.js';
import { query } from './shop.js';

let K = { items: [], settings: {} };
const num = s => String(s ?? '').replace(/\D/g, '');
const offered = k => k.offer !== null && k.offer !== k.price;
const TESTS = { all: () => true, offer: offered, nomin: k => k.min_price === null, below: k => k.min_price !== null && k.price < k.min_price };

// ---------- Прайс-лист Kaspi в формате Excel ----------
const KNOWN = ['sku', 'model', 'brand', 'price', 'preorder'];
export function parseKaspi(sheets) {
  const rows = Object.values(sheets)[0] || [], h = rows.findIndex(([, r]) => { const a = r.map(v => v.trim().toLowerCase()); return ['sku', 'model', 'price'].every(k => a.includes(k)); });
  if (h < 0) return { items: [], errors: [L('Это не прайс-лист Kaspi. В файле нет столбцов SKU, model и price.', 'Бұл Kaspi прайс-парағы емес. Файлда SKU, model және price бағандары жоқ.')] };
  const head = rows[h][1].map(v => v.trim()), at = Object.fromEntries(KNOWN.map(k => [k, head.findIndex(v => v.toLowerCase() === k)]));
  const stores = head.map((v, i) => [v, i]).filter(([v]) => v && !KNOWN.includes(v.toLowerCase()) && /^[\w-]{1,40}$/.test(v)), items = [], errors = [], seen = new Set();
  for (const [no, r] of rows.slice(h + 1)) {
    const get = k => (r[at[k]] ?? '').trim(), sku = get('sku'), price = Number(get('price').replace(/[\s\u00a0]/g, '').replace(',', '.')), pre = get('preorder'), bad = (ru, kk) => errors.push(L('Строка {n}: ', '{n}-жол: ', { n: no }) + L(ru, kk));
    if (!sku) bad('нет SKU.', 'SKU жоқ.'); else if (seen.has(sku)) bad('SKU повторяется.', 'SKU қайталанады.');
    else if (!get('model')) bad('нет названия.', 'атауы жоқ.'); else if (!Number.isInteger(price) || price <= 0) bad('цена неверная.', 'бағасы қате.');
    else if (pre && !/^([0-9]|[12]\d|30)$/.test(pre)) bad('предзаказ неверный.', 'алдын ала тапсырыс қате.');
    seen.add(sku);
    items.push({ sku, model: get('model'), brand: get('brand'), price, preorder: +pre || null, stores: Object.fromEntries(stores.map(([v, i]) => [v, (r[i] ?? '').trim()]).filter(([, v]) => v)) });
  }
  if (!items.length && !errors.length) errors.push(L('В файле нет товаров.', 'Файлда тауар жоқ.'));
  return { items, errors };
}

acts.kImport = async el => {
  const [f] = await pick(false, '.xlsx'); if (!f) return;
  await run(el, async () => {
    const { readXlsx } = await import('./xlsx.js'); let sheets = {}; try { sheets = await readXlsx(f); } catch { /* файл не читается: ниже покажем ошибку */ }
    const { items, errors } = parseKaspi(sheets);
    if (errors.length) return toast(errors.slice(0, 3).join(' '), true);
    const now = new Set(items.map(i => i.sku)), gone = K.items.filter(k => !now.has(k.sku)).length;
    if (!await ask(L('Файл Kaspi', 'Kaspi файлы'), L('Товаров в файле: {n}. Из списка {shop} исчезнут: {g}. Цены и остатки станут как в файле. Kaspi снимает с продажи товары, которых нет в прайс-листе.', 'Файлдағы тауар: {n}. {shop} тізімінен жойылады: {g}. Бағалар мен қалдықтар файлдағыдай болады. Kaspi прайс-парақта жоқ тауарларды сатылымнан алады.', { n: items.length, g: gone }), L('Загрузить', 'Жүктеу'))) return;
    await api('kaspi_import', { items }); render(true); toast(L('Файл загружен', 'Файл жүктелді'));
  });
};

// ---------- Экран ----------
const row = k => html`<form class="krow" data-f="kSave"><input type="hidden" name="sku" value="${k.sku}"><p><b>${k.model}</b><br><span class="sub">${k.sku}${k.shop_price === null ? '' : `. ${L('Цена в {shop}: {p}', '{shop} бағасы: {p}', { p: money(k.shop_price) })}`}</span></p>
  <div class="cols3"><label>${L('Цена на Kaspi', 'Kaspi бағасы')}<input name="price" inputmode="numeric" required value="${k.price}"></label><label>${L('Минимум', 'Ең төменгі')}<input name="min_price" inputmode="numeric" value="${k.min_price}" placeholder="—"></label><label>${L('Конкурент', 'Бәсекелес')}<input name="rival" inputmode="numeric" value="${k.rival}" placeholder="—"></label></div>
  ${offered(k) ? html`<p>${L('Предложение: {p}.', 'Ұсыныс: {p}.', { p: money(k.offer) })} ${k.offer >= k.rival ? L('Минимум не ниже цены конкурента.', 'Ең төменгі баға бәсекелес бағасынан төмен емес.') : ''}</p>` : k.min_price !== null && k.price < k.min_price ? html`<p>${L('Цена ниже минимальной цены.', 'Баға ең төменгі бағадан төмен.')}</p>` : ''}
  <div class="btns"><button class="b ghost">${L('Сохранить', 'Сақтау')}</button>${offered(k) ? html`<button type="button" class="b" data-a="kAccept" data-sku="${k.sku}">${L('Принять', 'Қабылдау')}</button>` : ''}</div></form>`;

export const kaspiView = async () => {
  K = await api('kaspi_list'); const s = K.settings, t = TESTS[query().get('t')] ? query().get('t') : 'all', q = (query().get('q') || '').toLowerCase(), url = feedUrl(s.token);
  const a = K.items.filter(k => TESTS[t](k) && (!q || (k.model + k.sku).toLowerCase().includes(q))), old = s.imported_at && Date.now() - new Date(s.imported_at) > 864e5, n = K.items.filter(offered).length;
  return html`<h1>${L('Цены Kaspi', 'Kaspi бағалары')}</h1>
  <section class="panel"><h2>${L('Список товаров Kaspi', 'Kaspi тауарларының тізімі')}</h2><p>${L('Скачайте прайс-лист в кабинете Kaspi: Прайс-лист → Скачать в Excel. Загрузите этот файл сюда.', 'Kaspi кабинетінен прайс-парақты жүктеп алыңыз: Прайс-лист → Скачать в Excel. Осы файлды мұнда жүктеңіз.')}</p>
  ${s.imported_at ? html`<p class="sub">${L('Последний файл: {d}.', 'Соңғы файл: {d}.', { d: date(s.imported_at, 1) })} ${old ? L('Остатки могли устареть. Загрузите новый файл перед изменением цен.', 'Қалдықтар ескіруі мүмкін. Бағаларды өзгертпес бұрын жаңа файл жүктеңіз.') : ''}</p>` : ''}<div class="btns"><button class="b" data-a="kImport">${icon('upload')}${L('Загрузить файл Kaspi', 'Kaspi файлын жүктеу')}</button></div></section>
  ${K.items.length ? html`<form data-f="kSet" class="panel"><h2>${L('Ссылка для Kaspi', 'Kaspi сілтемесі')}</h2><div class="cols3"><label>${L('Название компании', 'Компания атауы')}<input name="company" value="${s.company}"></label><label>${L('ID продавца в Kaspi', 'Kaspi сатушы ID нөмірі')}<input name="merchant" autocomplete="off" value="${s.merchant}"></label><label>${L('Шаг цены, ₸', 'Баға қадамы, ₸')}<input name="step" inputmode="numeric" required value="${s.step}"></label></div>
  <label class="ck"><input type="checkbox" name="on" value="1" ${raw(s.on ? 'checked' : '')}>${L('Открыть прайс-лист по ссылке', 'Прайс-парақты сілтеме арқылы ашу')}</label>
  ${s.on ? html`<p class="sub">${L('Kaspi проверяет файл каждые 60 минут. Новая цена попадает на Kaspi автоматически.', 'Kaspi файлды әр 60 минут сайын тексереді. Жаңа баға Kaspi жүйесіне автоматты түрде түседі.')}</p>${url ? html`<div class="btns"><button type="button" class="b ghost" data-a="copy" data-t="${url}">${icon('copy')}${L('Скопировать ссылку', 'Сілтемені көшіру')}</button><a class="b ghost" href="${url}" target="_blank" rel="noopener">${L('Открыть файл', 'Файлды ашу')}</a></div>` : html`<p class="sub">${L('Ссылка работает после подключения Supabase.', 'Сілтеме Supabase қосылғаннан кейін жұмыс істейді.')}</p>`}` : ''}
  <div class="btns"><button class="b">${L('Сохранить', 'Сақтау')}</button></div></form>
  <form data-f="kSearch" class="join"><input type="search" name="q" value="${q}" placeholder="${L('Название или SKU', 'Атауы немесе SKU')}"><button class="b ghost">${L('Найти', 'Іздеу')}</button></form>
  <div class="chips">${[['all', L('Все', 'Барлығы')], ['offer', L('Новая цена', 'Жаңа баға')], ['nomin', L('Без минимума', 'Ең төменгісі жоқ')], ['below', L('Ниже минимума', 'Ең төменгіден төмен')]].map(([k, x]) => html`<a class="${k === t ? 'on' : ''}" href="#/cab/kaspi?t=${k}">${x} (${K.items.filter(TESTS[k]).length})</a>`)}</div>
  ${n ? html`<div class="btns"><button class="b" data-a="kAll">${L('Принять все предложения ({n})', 'Барлық ұсынысты қабылдау ({n})', { n })}</button></div>` : ''}<div>${a.map(row)}</div>${a.length ? '' : html`<div class="empty">${icon('box')}<p>${L('Товаров нет.', 'Тауар жоқ.')}</p></div>`}` : ''}`;
};
forms.kSearch = d => { location.hash = '#/cab/kaspi?q=' + encodeURIComponent(d.q); };
// Экран обновляется целиком. Поэтому сохраняются все изменённые строки, а не одна.
const saveRows = async () => { for (const f of $$('.krow')) { const e = f.elements; if (['price', 'min_price', 'rival'].some(k => e[k].value !== e[k].defaultValue)) await api('kaspi_save', { sku: e.sku.value, price: num(e.price.value), min_price: num(e.min_price.value), rival: num(e.rival.value) }); } };
forms.kSave = (d, f, b) => run(b, async () => { await saveRows(); render(true); toast(L('Сохранено', 'Сақталды')); });
forms.kSet = (d, f, b) => run(b, async () => { await saveRows(); await api('kaspi_set', { company: d.company, merchant: d.merchant, step: num(d.step), on: !!d.on }); render(true); toast(L('Сохранено', 'Сақталды')); });
const accept = (el, list) => run(el, async () => { await saveRows(); const { count } = await api('kaspi_accept', { items: list.map(k => ({ sku: k.sku, price: k.offer })) }); render(true); toast(L('Изменено цен: {n}', 'Өзгерген баға: {n}', { n: count })); });
acts.kAccept = el => accept(el, K.items.filter(k => k.sku === el.dataset.sku && offered(k)));
acts.kAll = async el => { const list = K.items.filter(offered); if (await ask(L('Новые цены', 'Жаңа бағалар'), L('{shop} изменит цены товаров: {n}. Цена не станет ниже минимума.', '{shop} тауар бағаларын өзгертеді: {n}. Баға ең төменгіден төмен түспейді.', { n: list.length }), L('Принять', 'Қабылдау'))) await accept(el, list); };
