// Приёмник копий баз. Работает в Google Apps Script от имени владельца Диска.
// Право drive.file: программа видит только те файлы, которые создала сама.
// Ключ сервера: первый запрос сервера запоминает отпечаток ключа. Другой ключ программа не принимает.
const ROOT = 'Копии баз магазинов';
const NAME = /^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d\.dump$/;
const PART = 8 * 1024 * 1024;
const SHOP = /^[^\/\\'"<>]{1,60}$/;

function doGet() {
  return out({ ok: true, app: 'kopii' });
}

function doPost(e) {
  try {
    const r = JSON.parse(e.postData.contents);
    if (!allowed(r.key, r.a === 'pair')) return out({ error: 'key' });
    if (r.a === 'pair') return out({ ok: true, folder: folder(ROOT, null).id });
    if (!SHOP.test(r.shop || '')) return out({ error: 'shop' });
    if (r.a === 'list') return out({ ok: true, files: files(r.shop) });
    if (r.a === 'start') return out(start(r));
    if (r.a === 'check') return out(check(r));
    if (r.a === 'get') return out(get(r));
    if (r.a === 'prune') return out(prune(r));
    return out({ error: 'action' });
  } catch (x) {
    return out({ error: 'google', text: String(x && x.message || x).slice(0, 300) });
  }
}

// Запустите эту функцию вручную, если сервер получил новый ключ.
function resetKey() {
  PropertiesService.getScriptProperties().deleteProperty('key');
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function allowed(key, pair) {
  if (typeof key !== 'string' || key.length < 40) return false;
  const sum = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key));
  const store = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const old = store.getProperty('key');
    if (!old && pair) {
      store.setProperty('key', sum);
      return true;
    }
    return old === sum;
  } finally {
    lock.releaseLock();
  }
}

function esc(s) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function all(q) {
  let items = [], page;
  do {
    const r = Drive.Files.list({ q: q + ' and trashed = false', pageSize: 200, pageToken: page, orderBy: 'createdTime', fields: 'nextPageToken, files(id, name, size, md5Checksum)' });
    items = items.concat(r.files || []);
    page = r.nextPageToken;
  } while (page);
  return items;
}

function folder(name, parent) {
  const mime = 'application/vnd.google-apps.folder';
  const old = all("mimeType = '" + mime + "' and name = '" + esc(name) + "'" + (parent ? " and '" + parent + "' in parents" : ''))[0];
  return old || Drive.Files.create(parent ? { name: name, mimeType: mime, parents: [parent] } : { name: name, mimeType: mime }, null, { fields: 'id, name' });
}

function home(shop) {
  return folder(shop, folder(ROOT, null).id).id;
}

function files(shop) {
  return all("'" + home(shop) + "' in parents").filter(f => NAME.test(f.name));
}

// Google даёт адрес для загрузки одного файла. Сервер отправляет файл прямо на этот адрес.
function start(r) {
  if (!NAME.test(r.name || '')) return { error: 'name' };
  const x = google('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
    method: 'post', contentType: 'application/json; charset=UTF-8',
    headers: { 'X-Upload-Content-Type': 'application/octet-stream', 'X-Upload-Content-Length': String(Number(r.size)) },
    payload: JSON.stringify({ name: r.name, parents: [home(r.shop)] })
  });
  const h = x.getHeaders();
  return { ok: true, url: h.Location || h.location };
}

// Сверяет файл на Диске с файлом сервера. Неверный файл уходит в корзину.
function check(r) {
  const same = files(r.shop).filter(f => f.name === r.name);
  const good = same.filter(f => f.md5Checksum === r.md5).pop();
  same.filter(f => !good || f.id !== good.id).forEach(f => Drive.Files.update({ trashed: true }, f.id));
  return good ? { ok: true, file: good } : { error: 'md5' };
}

// Отдаёт серверу часть файла: так сервер возвращает копию с Диска.
function get(r) {
  const f = files(r.shop).filter(o => o.name === r.name).pop();
  if (!f) return { error: 'none' };
  const from = Math.max(0, Number(r.from) || 0), size = Number(f.size);
  const to = Math.min(size, from + PART) - 1;
  const x = google('https://www.googleapis.com/drive/v3/files/' + f.id + '?alt=media', { headers: { Range: 'bytes=' + from + '-' + to } });
  return { ok: true, size: size, md5: f.md5Checksum, data: Utilities.base64Encode(x.getContent()) };
}

function google(url, o) {
  o.headers = Object.assign({ Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, o.headers);
  o.muteHttpExceptions = true;
  const x = UrlFetchApp.fetch(url, o);
  if (x.getResponseCode() >= 300) throw new Error('Google ' + x.getResponseCode() + ': ' + x.getContentText().slice(0, 200));
  return x;
}

// Старые копии уходят в корзину Диска. Корзина хранит файл 30 дней.
function prune(r) {
  const keep = Math.max(7, Number(r.keep) || 30);
  const list = files(r.shop);
  const days = Array.from(new Set(list.map(f => f.name.slice(0, 19)))).sort().reverse();
  const old = new Set(days.slice(keep));
  const gone = list.filter(f => old.has(f.name.slice(0, 19)));
  gone.forEach(f => Drive.Files.update({ trashed: true }, f.id));
  return { ok: true, removed: gone.length };
}
