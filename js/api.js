// Связь с сервером. Домашний сервер ставит в config.js поле api. Без него приложение берёт адрес Supabase (url и key).
import { store } from './ui.js';
const C = window.SHOP || {};
const base = (C.url || '').trim().replace(/\/+$/, ''), HOME = !!C.api;
const at = (home, old) => HOME ? new URL(home, document.baseURI).href : base + old, head = { ...(C.key ? { apikey: C.key } : {}), 'Content-Type': 'application/json' };
export const session = { token: store.get('token'), user: store.get('user') };
export const device = store.get('device') || (() => { const d = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); store.set('device', d); return d; })();
export function setSession(s) { session.token = s?.token || null; session.user = s?.user || null; store.set('token', session.token); store.set('user', session.user); }
export const isStaff = () => ['seller', 'developer'].includes(session.user?.role);
export const isDev = () => session.user?.role === 'developer';

// Изменения данных создают уведомления. Поэтому после них приложение просит сервер отправить уведомления.
const PUSHES = /^(login|register|request_again|order_|review_add|broadcast|chat_(send|call|reply))/;
export async function api(a, p = {}) {
  let q; try { q = await fetch(at('api', '/rest/v1/rpc/wlc_api'), { method: 'POST', headers: head, body: JSON.stringify({ a, t: session.token, p }) }); } catch { throw 'net'; }
  if (!q.ok) { console.error(a, q.status, await q.text()); throw 'server'; }
  const r = await q.json();
  if (r?.error) { if (r.error === 'auth' && session.token) { setSession(null); dispatchEvent(new Event('wlc-logout')); } throw r.error; }
  if (PUSHES.test(a)) fn('flush').catch(() => {});
  return r;
}
export async function fn(action, p = {}) {
  let q; try { q = await fetch(at('fn', '/functions/v1/wlc'), { method: 'POST', headers: head, body: JSON.stringify({ action, token: session.token, ...p }) }); } catch { throw 'net'; }
  const r = await q.json().catch(() => ({ error: 'server' })); if (r.error) throw r.error; if (!q.ok) throw 'server'; return r;
}
export const feedUrl = token => at(`kaspi/${token}.xml`, `/functions/v1/wlc-kaspi/${token}.xml`);
export const upload = (s, priv) => fn('upload', { type: s.type, data: s.data, private: !!priv }).then(r => r.url);
