// Чат покупателя с магазином. На вопрос сначала отвечает бот, непонятный вопрос получает магазин.
import { L, F, cost, html, raw, $, date, phoneView, src, wa, store, lang, chime } from './ui.js';
import { icon } from './icons.js';
import { api, session, device, isStaff } from './api.js';
import { S, acts, forms, go, render, run, setBadge } from './state.js';
import { pages, query } from './shop.js';

const LINKS = () => [[/^#\/custom/, L('Заказать по размерам', 'Өлшем бойынша тапсырыс')], [/^#\/orders?/, L('Открыть заказ', 'Тапсырысты ашу')], [/^#\/help/, L('Открыть инструкцию', 'Нұсқаулықты ашу')], [/^#\/agreement/, L('Открыть соглашение', 'Келісімді ашу')], [/^#\/about/, L('О магазине', 'Дүкен туралы')], [/^#\/catalog/, L('Открыть каталог', 'Каталогты ашу')]];
const goods = p => html`<a class="cp" href="#/p/${p.id}">${src(p.photos[0]) ? html`<img src="${src(p.photos[0])}" alt="" loading="lazy">` : icon('box')}<span>${F(p, 'title')}<b>${cost(p.final)}</b></span></a>`;
const who = (a, side) => a === 'bot' ? L('Бот {shop}', '{shop} боты') : a === 'seller' ? side === 'seller' ? L('Продавец', 'Сатушы') : L('Магазин', 'Дүкен') : side === 'seller' ? L('Покупатель', 'Сатып алушы') : '';
// side: кто смотрит чат. Свои сообщения стоят справа.
const bubble = (m, side) => { const mine = m.author === side, p = S.byId[m.product_id], link = LINKS().find(x => x[0].test(m.link)); return html`<li class="msg ${m.author} ${mine ? 'mine' : ''}" data-id="${m.id}">${mine ? '' : html`<b class="who">${icon(m.author === 'bot' ? 'spark' : 'user')}${who(m.author, side)}</b>`}${p ? goods(p) : ''}<p class="pre">${m.text}</p>${(m.items || []).map(i => S.byId[i]).filter(Boolean).map(goods)}${link && side === 'client' ? html`<a class="link" href="${m.link}">${link[1]}</a>` : ''}<time>${date(m.created_at, 1)}</time></li>`; };

// Открытый чат: последнее сообщение, черновик и товар вопроса.
let cur = null, timer = 0; const drafts = {};
const where = () => { const m = location.hash.match(/^#\/(?:cab\/chats\/([0-9a-f-]{36})|chat(?=\?|$))/); return m && { id: m[1] || '', side: m[1] ? 'seller' : 'client' }; };
const load = (w, after) => w.id ? api('chat_open', { id: w.id, after }) : api('chat_get', { device, after });
const status = r => { const c = r.chat || {}; return c.mode === 'human' ? c.wait ? L('Магазин получил вопрос. Дождитесь ответа.', 'Дүкен сұрақты алды. Жауап күтіңіз.') : L('Вам отвечает магазин.', 'Сізге дүкен жауап береді.') : c.wait ? L('Магазин получил вопрос. Бот отвечает на другие вопросы.', 'Дүкен сұрақты алды. Басқа сұрақтарға бот жауап береді.') : r.bot === false ? L('Вам ответит магазин.', 'Сізге дүкен жауап береді.') : L('На вопросы отвечает бот. Вы можете позвать сотрудника.', 'Сұрақтарға бот жауап береді. Сіз қызметкерді шақыра аласыз.'); };
const tools = r => { const human = r.chat?.mode === 'human'; return html`${!human && r.bot !== false ? html`<button type="button" class="b ghost" data-a="chatCall">${icon('user')}${L('Позвать сотрудника', 'Қызметкерді шақыру')}</button>` : ''}${human && r.bot !== false ? html`<button type="button" class="b ghost" data-a="chatBot">${icon('spark')}${L('Спросить бота', 'Боттан сұрау')}</button>` : ''}`; };
const stools = c => html`<span class="st ${c.wait ? 'new' : ''}">${c.wait ? L('Ждёт ответа', 'Жауап күтуде') : c.mode === 'bot' ? L('Отвечает бот', 'Бот жауап береді') : L('Отвечает продавец', 'Сатушы жауап береді')}</span>${c.mode === 'human' || c.wait ? html`<button class="b ghost" data-a="chatMode" data-m="bot">${icon('spark')}${L('Включить бота', 'Ботты қосу')}</button>` : html`<button class="b ghost" data-a="chatMode" data-m="human">${icon('user')}${L('Отвечать самому', 'Өзім жауап беремін')}</button>`}`;
// Новые сообщения добавляются в конец. Поле ввода не меняется.
function show(r) {
  const box = $('#msgs'); if (!box || !cur) return; const add = r.messages.filter(m => m.id > cur.last); if (add.length) cur.last = add.at(-1).id;
  const down = box.scrollHeight - box.scrollTop - box.clientHeight < 160; $('.hello', box)?.toggleAttribute('hidden', !!cur.last);
  box.insertAdjacentHTML('beforeend', add.map(m => bubble(m, cur.side).s).join('')); if (add.length && (down || add.some(m => m.author === cur.side))) box.scrollTop = box.scrollHeight;
  const st = $('#chatst'), tl = $('#chattools'), a = cur.side === 'client' ? status(r) : '', b = (cur.side === 'client' ? tools(r) : stools(r.chat)).s; if (st && st.textContent !== a) st.textContent = a; if (tl.dataset.s !== b) { tl.dataset.s = b; tl.innerHTML = b; }
  return add;
}
async function tick() {
  clearTimeout(timer); const w = where(); if (!w || !cur) { cur = null; return; } const me = cur;
  if (!document.hidden) try { const r = await load(w, cur.last); if (me !== cur) return; if (show(r)?.some(m => m.author !== me.side && m.author !== 'bot')) chime(); } catch (e) { if (e === 'auth' || e === 'bad') return; }
  if (me === cur) timer = setTimeout(tick, 4000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && cur) tick(); });
addEventListener('wlc-view', () => { clearTimeout(timer); if (!where()) { cur = null; return; } const b = $('#msgs'); if (b) { b.scrollTop = b.scrollHeight; timer = setTimeout(tick, 4000); } });
const begin = (w, r) => { cur = { ...w, last: r.messages.at(-1)?.id || 0 }; };
const field = (key, ph, max) => html`<form class="say" data-f="${key ? 'chatReply' : 'chatSend'}"><label class="vh" for="say">${ph}</label><textarea id="say" name="text" rows="1" maxlength="${max}" required placeholder="${ph}" data-i="chatDraft">${drafts[key] || ''}</textarea><button class="b" aria-label="${L('Отправить', 'Жіберу')}">${icon('send')}</button></form>`;

pages.chat = async () => {
  if (isStaff()) { go('#/cab/chats'); return html``; }
  const r = await load({ id: '' }, 0), p = S.byId[query().get('p')]; begin({ id: '', side: 'client' }, r); store.set('chat', r.messages.length > 0); setBadge('chat', 0);
  const o = query().get('o'); if (o && !drafts['']) drafts[''] = L('Вопрос о заказе №{n}: ', '№{n} тапсырыс туралы сұрақ: ', { n: o.replace(/\D/g, '') });
  const quick = p ? [L('Есть в наличии?', 'Қоймада бар ма?'), L('Какой размер?', 'Өлшемі қандай?'), L('Какая цена?', 'Бағасы қанша?'), L('Сколько стоит доставка?', 'Жеткізу қанша тұрады?')] : [L('Как оплатить?', 'Қалай төлеймін?'), L('Есть доставка?', 'Жеткізу бар ма?'), L('Где вы находитесь?', 'Мекенжайыңыз қандай?'), L('Сделаете изделие по моему эскизу?', 'Бұйымды менің эскизім бойынша жасайсыз ба?')];
  return html`<div class="in page chatp"><h1>${L('Чат с магазином', 'Дүкенмен чат')}</h1><p class="sub" id="chatst" role="status">${status(r)}</p>
  <ol id="msgs" class="msgs" tabindex="0" aria-live="polite" aria-label="${L('Сообщения', 'Хабарламалар')}"><li class="msg bot hello" ${raw(r.messages.length ? 'hidden' : '')}><b class="who">${icon('spark')}${L('Бот {shop}', '{shop} боты')}</b><p>${L('Здравствуйте! Напишите вопрос о товаре, оплате, доставке или заказе.', 'Сәлеметсіз бе! Тауар, төлем, жеткізу немесе тапсырыс туралы сұрақ жазыңыз.')}</p></li>${r.messages.map(m => bubble(m, 'client'))}</ol>
  ${r.bot === false ? '' : html`<div class="chips quick">${quick.map(t => html`<button type="button" data-a="chatQuick" data-t="${t}">${t}</button>`)}</div>`}
  ${p ? html`<div class="about-p">${goods(p)}<a class="ib" href="#/chat" aria-label="${L('Убрать товар', 'Тауарды алып тастау')}">${icon('plus')}</a></div>` : ''}${field('', L('Ваш вопрос', 'Сұрағыңыз'), 1000)}<div class="btns" id="chattools" data-s="${tools(r).s}">${tools(r)}</div>
  ${session.user ? '' : html`<p class="sub">${L('Войдите в магазин, чтобы получать ответы в уведомлениях.', 'Жауапты хабарландыру арқылы алу үшін дүкенге кіріңіз.')} <a href="#/login" data-a="chatLogin">${L('Войти', 'Кіру')}</a></p>`}</div>`;
};
acts.chatLogin = () => store.set('after', '#/chat');
acts.chatDraft = el => { drafts[cur?.id || ''] = el.value; el.style.height = 'auto'; el.style.height = Math.min(140, el.scrollHeight + 2) + 'px'; };
const send = async (a, p = {}) => { const me = cur, r = await api(a, { device, lang, after: cur.last, ...p }); store.set('chat', true); if (me === cur) show(r); };
const clean = f => { const t = f.elements.text; t.value = ''; t.style.height = ''; drafts[cur?.id || ''] = ''; };
// Товар прикладывается к первому вопросу о нём.
const about = () => { const id = query().get('p'), old = cur.asked; cur.asked = id; return id && id !== old ? { product_id: id } : {}; };
const ask = async text => { const me = cur, old = cur.asked, p = about(); try { await send('chat_send', { text, ...p }); } catch (e) { me.asked = old; throw e; } };
forms.chatSend = (d, f, b) => { if (!d.text.trim() || !cur) return; return run(b, async () => { await ask(d.text); clean(f); f.elements.text.focus(); }); };
acts.chatQuick = el => run(el, () => ask(el.dataset.t));
acts.chatCall = el => run(el, () => send('chat_call')); acts.chatBot = el => run(el, () => send('chat_bot'));
// На компьютере Enter отправляет сообщение, Shift+Enter начинает новую строку.
document.addEventListener('keydown', e => { if (e.target.id === 'say' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); e.target.form.requestSubmit(); } });

// Непрочитанные ответы для покупателя без входа.
export async function guestPoll() { if (session.token || !store.get('chat') || where()) return; const r = await api('chat_peek', { device }).catch(() => null); if (!r) return; if (r.unread > (S.badges.chat || 0)) chime(); setBadge('chat', r.unread); }

// ---------- Кабинет ----------
export async function chatList() {
  const { items } = await api('chats');
  return html`<h1>${L('Чаты', 'Чаттар')}</h1><nav class="chips"><a class="on" href="#/cab/chats">${L('Сообщения', 'Хабарламалар')}</a><a href="#/cab/bot">${L('Ответы бота', 'Бот жауаптары')}</a></nav>${items.length ? items.map(c => html`<a class="ocard chatrow ${c.wait ? 'fresh' : ''}" href="#/cab/chats/${c.id}"><b>${c.name || L('Гость №{n}', 'Қонақ №{n}', { n: c.no })}</b><span class="st ${c.wait ? 'new' : ''}">${c.wait ? L('Ждёт ответа', 'Жауап күтуде') : c.mode === 'bot' ? L('Отвечает бот', 'Бот жауап береді') : L('Отвечено', 'Жауап берілді')}</span><span class="sub">${date(c.updated_at, 1)}</span><span class="lastm">${c.last ? html`${who(c.last.author, 'seller')}: ${c.last.text}` : ''}</span></a>`) : html`<div class="empty">${icon('chat')}<p>${L('Сообщений нет.', 'Хабарлама жоқ.')}</p></div>`}`;
}
export async function chatThread(id) {
  const w = { id, side: 'seller' }, r = await load(w, 0), c = r.chat; begin(w, r);
  return html`<div class="chatp"><nav class="crumbs"><a href="#/cab/chats">${L('Чаты', 'Чаттар')}</a></nav><h1>${c.name || L('Гость №{n}', 'Қонақ №{n}', { n: c.no })}</h1><p class="sub">${c.phone ? html`<a href="${wa(c.phone, '')}" target="_blank" rel="noopener">${phoneView(c.phone)}</a>` : L('Покупатель не вошёл в магазин. Он увидит ответ в этом чате.', 'Сатып алушы дүкенге кірмеген. Ол жауапты осы чатта көреді.')}</p>
  <div class="btns" id="chattools" data-s="${stools(c).s}">${stools(c)}</div><ol id="msgs" class="msgs" tabindex="0" aria-live="polite" aria-label="${L('Сообщения', 'Хабарламалар')}">${r.messages.map(m => bubble(m, 'seller'))}</ol>${field(id, L('Ответ покупателю', 'Сатып алушыға жауап'), 2000)}<button class="link" data-a="chatDel" data-id="${id}">${L('Удалить чат', 'Чатты өшіру')}</button></div>`;
}
forms.chatReply = (d, f, b) => { if (!d.text.trim() || !cur) return; const me = cur; return run(b, async () => { const r = await api('chat_reply', { id: me.id, text: d.text, after: me.last }); if (me === cur) { show(r); clean(f); f.elements.text.focus(); } dispatchEvent(new Event('wlc-poll')); }); };
acts.chatMode = el => { const me = cur; return run(el, async () => { const r = await api('chat_mode', { id: me.id, mode: el.dataset.m, after: me.last }); if (me === cur) show(r); dispatchEvent(new Event('wlc-poll')); }); };
