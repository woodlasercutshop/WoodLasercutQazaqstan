// Общее состояние приложения и реестр действий.
import { store, setTexts, setName, toast, errText, L } from './ui.js';
import { api, session, isStaff } from './api.js';
import { current, particles, garland, holidayBg, holidayIcon } from './holidays.js';
export const S = { products: [], categories: [], promos: [], reviews: [], settings: {}, byId: {}, cats: {}, badges: {}, unread: 0, holiday: '' };
export const acts = {}, forms = {};
export const go = h => { if (location.hash === h) render(); else location.hash = h; };
let renderer = () => {};
export const setRenderer = f => { renderer = f; };
export const render = keep => renderer(keep);
// Одна кнопка запускает одно действие. Ошибка показывается на экране.
export async function run(btn, f) {
  if (btn?.disabled) return; if (btn) { btn.disabled = true; btn.classList.add('busy'); }
  try { return await f(); } catch (e) { if (typeof e !== 'string') console.error(e); toast(errText(typeof e === 'string' ? e : 'server'), true); }
  finally { if (btn) { btn.disabled = false; btn.classList.remove('busy'); } }
}
export function put(d) {
  Object.assign(S, d); S.byId = Object.fromEntries(S.products.map(p => [p.id, p])); S.cats = Object.fromEntries(S.categories.map(c => [c.id, c]));
  setName(S.settings.shop?.name); setTexts(S.settings.texts); applyTheme(S.settings.theme);
}
export async function loadCatalog() {
  try { const d = await api('catalog'); put(d); store.set('catalog', d); S.offline = false; }
  catch (e) { const d = store.get('catalog'); if (!d) throw e; put(d); S.offline = true; }
}
export const FONTS = ['Golos Text', 'Montserrat', 'Rubik', 'Inter', 'Nunito', 'Roboto', 'Noto Sans', 'Noto Serif', 'Lora', 'Comfortaa', 'Open Sans', 'Raleway', 'Oswald', 'Geologica', 'Onest'];
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v || '') ? v : d;
export const onColor = h => lum(h) > .36 ? '#1c1a17' : '#ffffff';
export function applyTheme(t = {}) {
  const r = document.documentElement, set = (k, v) => r.style.setProperty(k, v), bg = hex(t.bg, '#ffffff'), ac = hex(t.accent, '#f6a21c'), wood = hex(t.wood, '#171310');
  set('--accent', ac); set('--on-accent', onColor(ac)); set('--wood', wood); set('--on-wood', onColor(wood)); set('--ink', hex(t.ink, '#222528')); set('--bg', bg);
  set('--radius', (Number(t.radius) || 0) + 'px'); set('--line-w', (t.border ?? 1) + 'px'); r.style.fontSize = (Number(t.scale) || 100) + '%';
  r.dataset.frame = ['line', 'shadow', 'double', 'ornament'].includes(t.frame) ? t.frame : 'line';
  const font = f => FONTS.includes(f) ? f : 'Golos Text';
  set('--font', `"${font(t.font)}"`); set('--head', `"${font(t.head || 'Montserrat')}"`);
  for (const f of new Set([font(t.font), font(t.head)])) if (!['Golos Text', 'Montserrat'].includes(f)) {
    const id = 'f-' + f.replace(/ /g, ''); if (!document.getElementById(id)) { const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, '+')}:wght@400;500;700&display=swap`; document.head.append(l); }
  }
  const ph = /^(https:\/\/|data:image\/|images\/|media\/)[^"\\)]+$/.test(t.bg_photo || '') ? new URL(t.bg_photo, document.baseURI).href : '';
  S.holiday = current(t);
  // Праздник меняет встроенный фон. Своё фото фона остаётся.
  const hol = S.holiday && !/^(https:|data:|media\/)/.test(t.bg_photo || ''); set('--hol-bg', hol ? holidayBg(S.holiday) : 'none'); set('--hol-icon', S.holiday ? holidayIcon(S.holiday) : 'none');
  const c = document.body.classList; c.toggle('hol', !!hol); c.toggle('has-bg', !!(ph || hol)); c.toggle('lit', !!S.holiday); set('--bg-photo', ph ? `url("${ph}")` : 'none'); set('--bg-dim', (t.bg_dim ?? 85) + '%');
  const g = document.querySelector('#garland'); if (g && g.dataset.h !== S.holiday) { g.dataset.h = S.holiday; g.innerHTML = garland(S.holiday) + ''; }
  r.dataset.holiday = S.holiday; particles(S.holiday, t.particles !== false);
}
export const cart = { all: () => store.get('cart', []), set(id, qty) { let c = cart.all().filter(x => x.id !== id || qty > 0); const e = c.find(x => x.id === id); if (e) e.qty = Math.min(999, qty); else if (qty > 0) c.push({ id, qty }); store.set('cart', c); }, qty: id => cart.all().find(x => x.id === id)?.qty || 0, count: () => cart.all().reduce((n, x) => n + x.qty, 0), clear: () => store.del('cart') };
export const listOf = k => ({ all: () => store.get(k, []), has: id => store.get(k, []).includes(id), toggle(id, max = 200) { const a = store.get(k, []); const on = !a.includes(id); store.set(k, on ? [id, ...a].slice(0, max) : a.filter(x => x !== id)); return on; }, clear: () => store.del(k) });
export const fav = listOf('fav'), cmp = listOf('cmp');
export const seen = { all: () => store.get('seen', []), add: id => store.set('seen', [id, ...store.get('seen', []).filter(x => x !== id)].slice(0, 12)) };
// Число новых ответов продавца на круглой кнопке чата.
export const setBadge = (k, n) => { S.badges = { ...S.badges, [k]: n }; const b = document.querySelector('#fab .badge'); if (b) { b.textContent = n; b.hidden = !n; } };
// Корневой раздел: в нём лежат все разделы каталога.
export const ROOT = 'laser';
export const kids = id => S.categories.filter(c => c.parent === id);
export const inCat = (p, id) => !id || p.category === id || S.cats[p.category]?.parent === id;
export { session, isStaff };
