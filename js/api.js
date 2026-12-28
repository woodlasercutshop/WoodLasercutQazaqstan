// Связь с сервером Supabase. Без настроек работает демо-режим: та же база внутри браузера.
import { store } from './ui.js';
const C = window.SHOP || {};
export const demo = !(C.url && C.key);
const base = (C.url || '').trim().replace(/\/+$/, '');
export const session = { token: store.get('token'), user: store.get('user') };
export const device = store.get('device') || (() => { const d = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); store.set('device', d); return d; })();
export function setSession(s) { session.token = s?.token || null; session.user = s?.user || null; store.set('token', session.token); store.set('user', session.user); }
export const isStaff = () => ['seller', 'developer'].includes(session.user?.role);
export const isDev = () => session.user?.role === 'developer';

let db;
async function demoDb() {
  return db ||= (async () => {
    const [{ PGlite }, { pgcrypto }, schema, seed] = await Promise.all([import('../demo/pglite/index.js'), import('../demo/pglite/contrib/pgcrypto.js'),
      fetch('supabase/01_schema.sql').then(r => r.text()), fetch('supabase/02_seed.sql').then(r => r.text())]);
    let d; try { d = await PGlite.create({ dataDir: 'idb://wlc-demo', relaxedDurability: true, extensions: { pgcrypto } }); } catch { d = await PGlite.create({ extensions: { pgcrypto } }); }
    if (!(await d.query(`select to_regclass('wlc.kaspi') r`)).rows[0].r) {
      await d.exec(schema); await d.exec(seed);
      await d.exec(`select wlc.set_developer('77000000002', 'demo-laser-2')`);
    }
    return d;
  })();
}
// Изменения данных создают уведомления. Поэтому после них приложение просит сервер отправить уведомления.
const PUSHES = /^(login|register|request_again|order_|review_add|broadcast|chat_(send|call|reply))/;
export async function api(a, p = {}) {
  let r;
  if (demo) r = (await (await demoDb()).query('select public.wlc_api($1, $2, $3::jsonb) r', [a, session.token, JSON.stringify(p)])).rows[0].r;
  else {
    let q; try { q = await fetch(base + '/rest/v1/rpc/wlc_api', { method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ a, t: session.token, p }) }); } catch { throw 'net'; }
    if (!q.ok) { console.error(a, q.status, await q.text()); throw 'server'; }
    r = await q.json();
  }
  if (r?.error) { if (r.error === 'auth' && session.token) { setSession(null); dispatchEvent(new Event('wlc-logout')); } throw r.error; }
  if (!demo && PUSHES.test(a)) fn('flush').catch(() => {});
  return r;
}
export async function fn(action, p = {}) {
  if (demo) { if (action === 'upload') return { url: `data:${p.type};base64,${p.data}` }; if (action === 'sign') return { url: p.path }; throw 'demo'; }
  let q; try { q = await fetch(base + '/functions/v1/wlc', { method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, token: session.token, ...p }) }); } catch { throw 'net'; }
  const r = await q.json().catch(() => ({ error: 'server' })); if (r.error) throw r.error; if (!q.ok) throw 'server'; return r;
}
export const feedUrl = token => demo ? '' : `${base}/functions/v1/wlc-kaspi/${token}.xml`;
export const upload = (s, priv) => fn('upload', { type: s.type, data: s.data, private: !!priv }).then(r => r.url);
