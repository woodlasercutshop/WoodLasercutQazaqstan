// Праздничное оформление. Даты: Республика Казахстан.
import { L, raw } from './ui.js';
export const HOLIDAYS = {
  newyear: { from: '12-15', to: '01-10', wall: '#151c18', bg: ['#c98d1f', '#1c3a30', '#0d0b09'], floor: '#120d0a', ink: '#fff6e2', dots: ['#e8b23a', '#d8413a', '#f4eee6', '#4aa3d8'], name: () => L('Новый год', 'Жаңа жыл'), hi: () => L('С Новым годом!', 'Жаңа жылыңызбен!') },
  nauryz: { from: '03-14', to: '03-25', wall: '#1a2116', bg: ['#e0a92a', '#2f5a32', '#0f0c08'], floor: '#120d0a', ink: '#fff6e2', dots: ['#e2574c', '#f2c14e', '#ffffff', '#2f7d52'], name: () => L('Наурыз', 'Наурыз'), hi: () => L('С праздником Наурыз!', 'Наурыз мейрамы құтты болсын!') },
  may7: { from: '05-05', to: '05-07', wall: '#1c2017', bg: ['#d09a26', '#36452a', '#0e0c09'], floor: '#120d0a', ink: '#fff6e2', dots: ['#e8b23a', '#d8413a', '#fdf9ec', '#9db68a'], name: () => L('День защитника Отечества, 7 Мая', 'Отан қорғаушылар күні, 7 Мамыр'), hi: () => L('С Днём защитника Отечества!', 'Отан қорғаушылар күнімен!') },
  may9: { from: '05-08', to: '05-10', wall: '#2a1210', bg: ['#d8982a', '#6d1a17', '#0f0907'], floor: '#120d0a', ink: '#fff6e2', dots: ['#f2c14e', '#fff6ea', '#e2574c', '#f2c14e'], name: () => L('День Победы, 9 Мая', 'Жеңіс күні, 9 Мамыр'), hi: () => L('С Днём Победы!', 'Жеңіс күні құтты болсын!') },
  republic: { from: '10-20', to: '10-26', wall: '#0f2329', bg: ['#e2ad2c', '#12606f', '#0b0d0e'], floor: '#120d0a', ink: '#fff6e2', dots: ['#fbd24e', '#ffffff', '#fbd24e', '#bfeaf2'], name: () => L('День Республики', 'Республика күні'), hi: () => L('С Днём Республики!', 'Республика күні құтты болсын!') },
  independence: { from: '12-10', to: '12-17', wall: '#10202f', bg: ['#dba52a', '#174a72', '#0a0c10'], floor: '#120d0a', ink: '#fff6e2', dots: ['#fbd24e', '#ffffff', '#7fd3e2', '#fbd24e'], name: () => L('День Независимости', 'Тәуелсіздік күні'), hi: () => L('С Днём Независимости!', 'Тәуелсіздік күні құтты болсын!') }
};
export function current(theme) {
  const h = theme?.holiday || 'auto'; if (h !== 'auto') return HOLIDAYS[h] ? h : '';
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty', month: '2-digit', day: '2-digit' }).format(new Date()).slice(-5);
  // День Независимости важнее, чем Новый год, пока периоды совпадают.
  return ['independence', 'may7', 'may9', 'republic', 'nauryz', 'newyear'].find(k => { const { from, to } = HOLIDAYS[k]; return from <= to ? d >= from && d <= to : d >= from || d <= to; }) || '';
}
// Рисунки украшений: центр в точке 0 0, размер около 40.
const HORN = 'M0 0V-7C0-14-4-19-10-19-17-19-18-11-13-9-9-8-8-12-10-14M0-7C0-14 4-19 10-19 17-19 18-11 13-9 9-8 8-12 10-14';
const horn = (c, w = 3) => `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${HORN}"/><path d="${HORN}" transform="rotate(180)"/><path d="M-13 0L-8-4-3 0-8 4zM13 0L8-4 3 0 8 4z"/></g>`;
const poly = (r, q, n, c) => `<path fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" d="M${Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * (i / n - .5), z = i % 2 ? r * q : r; return `${(z * Math.cos(a)).toFixed(1)} ${(z * Math.sin(a)).toFixed(1)}`; }).join('L')}z"/>`;
const star = (r, c) => poly(r, .42, 5, c);
const flake = (c, w = 2.4) => `<g fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round">${[0, 60, 120, 180, 240, 300].map(a => `<path d="M0 0V-17M-5-14 0-9 5-14M-4-8 0-4 4-8" transform="rotate(${a})"/>`).join('')}</g>`;
const tulip = (c, g = '#2f7d52') => `<path d="M0 18V0" stroke="${g}" stroke-width="3" stroke-linecap="round"/><path d="M0 18C-9 16-12 8-11 2-4 5 0 10 0 18 0 10 4 5 11 2 12 8 9 16 0 18z" fill="${g}"/><path d="M-9-7C-10-17-5-15-4-19-1-15 0-15 0-20 0-15 1-15 4-19 5-15 10-17 9-7 8 3-8 3-9-7z" fill="${c}"/>`;
const sun = (r, c) => `<circle r="${r * .52}" fill="${c}"/>${poly(r, .7, 16, c)}`;
const carn = (c, g) => `<path d="M0 18V2" stroke="${g}" stroke-width="3" stroke-linecap="round"/><path d="M0 14C-7 12-9 6-9 2-3 4 0 8 0 14 0 8 3 4 9 2 9 6 7 12 0 14z" fill="${g}"/><path d="M-5-2h10l-2 7h-6z" fill="${g}"/><path d="M-12-9l3-6 4 2 2-6 3 4 3-4 2 6 4-2 3 6-7 8H-5z" fill="${c}"/>`;
const svg = (w, h, b) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${b}</svg>`)}")`;
const at = (x, y, b, s = 1, r = 0) => `<g transform="translate(${x} ${y})rotate(${r})scale(${s})">${b}</g>`;
// Знак праздника: a и b стоят на фоне приложения, icon стоит у заголовков, fall падает по экрану.
const MARK = {
  newyear: { a: flake('#fff'), b: star(9, '#ffd66b'), icon: flake('#17683f', 3), fall: ['#8fbfe0', '#b4d7ec', '#7fb2d8'].map(c => flake(c, 3)) },
  nauryz: { a: horn('#fff'), b: tulip('#fff', '#fff'), icon: tulip('#e2402f'), fall: ['#ffa9bf', '#ffc9d6', '#f7b733'].map(c => `<path d="M0-16C12-8 12 8 0 16-12 8-12-8 0-16z" fill="${c}"/>`) },
  may7: { a: star(14, '#fff'), b: horn('#fff'), icon: star(17, '#c8912b'), fall: ['#e0a92e', '#2fa9c4', '#6d9a62'].map(c => star(14, c)) },
  may9: { a: carn('#fff', '#fff'), b: star(11, '#ffd66b'), icon: carn('#cf352c', '#2f7d3f'), fall: ['#d63a30', '#e8685d', '#e0a92e'].map((c, i) => i < 2 ? `<path d="M0-14C14-10 12 10 0 14-8 6-10-6 0-14z" fill="${c}"/>` : star(13, c)) },
  republic: { a: sun(18, '#ffe27a'), b: horn('#fff'), icon: sun(18, '#e0a100'), fall: ['#12a5c0', '#f4c22b', '#7fd3e2'].map((c, i) => `<path d="M-6-13h12v26h-12z" fill="${c}" transform="rotate(${i * 25})"/>`) },
  independence: { a: horn('#fff'), b: sun(15, '#ffe27a'), icon: horn('#126a94', 4), fall: ['#f4c22b', '#8fc4e4', '#12a5c0'].map((c, i) => i === 1 ? flake(c, 3) : star(13, c)) }
};
// Фон приложения на время праздника: градиент и узор.
export const holidayBg = h => { const m = MARK[h], c = HOLIDAYS[h].bg; return `${svg(180, 180, `<g opacity=".2">${at(45, 45, m.a, 1.25)}${at(135, 135, m.a, 1.25)}</g><g opacity=".17">${at(135, 45, m.b)}${at(45, 135, m.b)}</g>`)} 0 0/150px, linear-gradient(160deg,${c[0]},${c[1]} 55%,${c[2]})`; };
export const holidayIcon = h => svg(44, 44, at(22, 22, MARK[h].icon));
export const holidayDates = h => { const f = d => d.split('-').reverse().join('.'); return `${f(HOLIDAYS[h].from)} – ${f(HOLIDAYS[h].to)}`; };
// Главный баннер: готовые кадры 3D-сцены. Сцена хранится в tools/hero-scene.py.
const shot = (h, v) => `images/hero/${HOLIDAYS[h] ? h : 'base'}-${v}.webp`;
export const heroArt = (h, small) => raw(`<picture class="hero-bg">${small ? '' : `<source media="(min-width:1000px)" srcset="${shot(h, 'wide')}">`}<img src="${shot(h, small ? 'wide' : 'tall')}" alt="" fetchpriority="high"></picture>`);
// Гирлянда под шапкой: у каждого праздника своя.
const flag = (c, b) => `<path d="M-19 0h38L0 34z" fill="${c}"/><path d="M-19 0h38l-2.5 4h-33z" fill="#0002"/>${b}`;
const GAR = {
  newyear: i => `<g class="tw" style="animation-delay:${i * -.55}s"><path d="M-3 0h6v5h-6z" fill="#c9a24a"/><path d="M0 4c9 5 8 18 0 21-8-3-9-16 0-21z" fill="${['#ffcf4d', '#e5443a', '#fff3d6', '#4fb0e6'][i]}"/></g>`,
  nauryz: i => flag(['#d8392e', '#f6c343', '#fffaf0', '#2f8a55'][i], at(0, 12, horn(['#fff', '#a8322a', '#d8392e', '#fff'][i], 3.6), .5)),
  may7: i => flag(['#2f6b41', '#f0bd45', '#1b9dba', '#f0bd45'][i], at(0, 12, star(8, ['#f0bd45', '#2f6b41', '#fff', '#2f6b41'][i]))),
  may9: i => i % 2 ? at(0, 17, star(13, '#f3bd45')) : at(0, 20, carn('#e5473c', '#3f8a4c'), .95),
  republic: i => flag(['#12a5c0', '#ffd447', '#ffffff', '#ffd447'][i], at(0, 12, sun(9, ['#ffe680', '#0f8fae', '#12a5c0', '#0f8fae'][i]))),
  independence: i => flag(['#0f8fae', '#ffffff', '#ffd447', '#ffffff'][i], at(0, 12, horn(['#ffe680', '#0f7f9e', '#15537d', '#0f7f9e'][i], 3.6), .5))
};
export const garland = h => { if (!HOLIDAYS[h]) return '';
  const rope = 'M0 4Q26 13 52 8T104 4 156 8 208 4', fir = h === 'newyear' ? `<path d="${rope}" fill="none" stroke="#1f6b41" stroke-width="13" stroke-dasharray="2 2.2"/><path d="${rope}" fill="none" stroke="#2f8a55" stroke-width="8" stroke-dasharray="1.6 3"/>` : '';
  return raw(`<svg class="garland" width="100%" height="48" aria-hidden="true"><defs><pattern id="gar" width="208" height="48" patternUnits="userSpaceOnUse">${fir || `<path d="${rope}" fill="none" stroke="#fff" stroke-width="2"/>`}${[26, 78, 130, 182].map((x, i) => at(x, [9, 6, 5, 6][i], GAR[h](i))).join('')}</pattern></defs><rect width="100%" height="48" fill="url(#gar)"/></svg>`); };
let timer, now = '';
export function particles(h, on) {
  const key = on && HOLIDAYS[h] && !matchMedia('(prefers-reduced-motion: reduce)').matches ? h : ''; if (key === now) return; now = key;
  clearInterval(timer); document.querySelector('#snow')?.remove(); if (!key) return;
  const box = document.createElement('div'), pics = MARK[h].fall.map(b => svg(44, 44, at(22, 22, b))); box.id = 'snow'; box.setAttribute('aria-hidden', 'true'); document.body.append(box);
  const add = () => { if (document.hidden || box.childElementCount > 13) return; const e = document.createElement('i'), s = 12 + Math.random() * 14; e.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;background-image:${pics[Math.random() * pics.length | 0]};animation-duration:${10 + Math.random() * 8}s`; e.onanimationend = () => e.remove(); box.append(e); };
  add(); timer = setInterval(add, 900);
}
