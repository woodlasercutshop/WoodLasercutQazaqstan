// Чтение и запись файлов Excel (.xlsx) без внешних библиотек.
// Лист: { name, head: [текст], tech: [bool], widths: [число], rows: [[ячейка]], lists: { номер столбца: [значения] или 'формула' } }.
// Ячейка: текст, число, null или { d: серийная дата Excel, t: true для даты со временем }.
const enc = new TextEncoder(), dec = new TextDecoder();
const MAX = 150 * 1024 * 1024;
const crcT = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
async function pump(bytes, tr, max = Infinity) {
  const rd = new Blob([bytes]).stream().pipeThrough(tr).getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { rd.cancel(); throw 'file'; } out.push(value); }
  return new Uint8Array(await new Blob(out).arrayBuffer());
}

async function zip(files) {
  const parts = [], dir = []; let off = 0, size = 0;
  for (const [name, text] of files) {
    const nm = enc.encode(name), raw = enc.encode(text), pack = typeof CompressionStream === 'function' ? await pump(raw, new CompressionStream('deflate-raw')) : raw;
    const h = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x800], [4, pack === raw ? 0 : 8], [6, 0], [8, 0x21], [22, nm.length], [24, 0]].forEach(([o, v]) => h.setUint16(o, v, true));
    [[10, crc(raw)], [14, pack.length], [18, raw.length]].forEach(([o, v]) => h.setUint32(o, v, true));
    const hb = new Uint8Array(h.buffer), tail = new DataView(new ArrayBuffer(14)); tail.setUint32(10, off, true);
    parts.push(Uint8Array.of(80, 75, 3, 4), hb, nm, pack);
    dir.push(Uint8Array.of(80, 75, 1, 2, 20, 0), hb, new Uint8Array(tail.buffer), nm);
    off += 30 + nm.length + pack.length; size += 46 + nm.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

async function unzip(buf) {
  const v = new DataView(buf), b = new Uint8Array(buf), out = {}; let e = buf.byteLength - 22, left = MAX;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw 'file';
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw 'file';
    const nl = v.getUint16(p + 28, true), name = dec.decode(b.subarray(p + 46, p + 46 + nl)), m = v.getUint16(p + 10, true), o = v.getUint32(p + 42, true), len = v.getUint32(p + 20, true);
    if (/\.(xml|rels)$/.test(name)) {
      const s = o + 30 + v.getUint16(o + 26, true) + v.getUint16(o + 28, true), d = b.subarray(s, s + len);
      if (m !== 0 && m !== 8) throw 'file';
      const x = m ? await pump(d, new DecompressionStream('deflate-raw'), left) : d; left -= x.length; if (left < 0) throw 'file';
      out[name] = x;
    }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

const col = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
const colNo = r => [...r.replace(/[^A-Z]/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
// Excel пишет управляющие знаки в виде _x000D_. Такой же текст пользователя нужно экранировать.
const x = s => String(s).replace(/_x([0-9A-Fa-f]{4})_/g, '_x005F_x$1_').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/\r\n?/g, '\n').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const unx = s => s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PK = 'http://schemas.openxmlformats.org/package/2006';

const STYLES = `${XML}<styleSheet xmlns="${NS}"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="165" formatCode="dd\\.mm\\.yyyy\\ hh:mm"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2F6B4F"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF7A7A7A"/></patternFill></fill></fills>
<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="8"><xf/><xf numFmtId="49" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="3" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="164" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf numFmtId="165" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf fontId="1" fillId="3" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function sheetXml(s, first) {
  const cell = (v, r, c, st) => {
    const a = `r="${col(c)}${r}"`;
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return `<c ${a} s="${Number.isInteger(v) ? 2 : 7}"><v>${v}</v></c>`;
    if (typeof v === 'object') return `<c ${a} s="${v.t ? 4 : 3}"><v>${v.d}</v></c>`;
    return `<c ${a} s="${st ?? 1}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  };
  const n = s.head.length, end = `${col(n - 1)}${s.rows.length + 1}`, lists = Object.entries(s.lists || {});
  return `${XML}<worksheet xmlns="${NS}"><sheetViews><sheetView ${first ? 'tabSelected="1" ' : ''}workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1" ht="32" customHeight="1">${s.head.map((h, i) => cell(h, 1, i, s.tech?.[i] ? 6 : 5)).join('')}</row>${s.rows.map((q, i) => `<row r="${i + 2}" ht="15" customHeight="1">${q.map((v, c) => cell(v, i + 2, c)).join('')}</row>`).join('')}</sheetData>${s.rows.length && n > 1 ? `<autoFilter ref="A1:${end}"/>` : ''}${lists.length ? `<dataValidations count="${lists.length}">${lists.map(([c, l]) => `<dataValidation type="list" allowBlank="1" sqref="${col(+c)}2:${col(+c)}5000"><formula1>${x(typeof l === 'string' ? l : `"${l.join(',')}"`)}</formula1></dataValidation>`).join('')}</dataValidations>` : ''}</worksheet>`;
}

export function writeXlsx(sheets) {
  const each = f => sheets.map((s, i) => f(s, i + 1)).join(''), T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${PK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${each((s, i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${T}worksheet+xml"/>`)}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${PK}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${each((s, i) => `<sheet name="${x(s.name)}" sheetId="${i}" r:id="rId${i}"/>`)}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${PK}/relationships">${each((s, i) => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s, !i)])]);
}

const all = (n, t) => [...n.getElementsByTagNameNS('*', t)], kids = (n, t) => [...n.children].filter(c => c.localName === t);
// Текст ячейки без фонетических подсказок (rPh).
const txt = n => unx(all(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join(''));

// Результат: { имя листа: [[номер строки, [текст ячейки]]] }.
export async function readXlsx(file) {
  if (file.size > 40 * 1024 * 1024) throw 'file';
  let z; try { z = await unzip(await file.arrayBuffer()); } catch (e) { throw e instanceof RangeError || e instanceof TypeError ? 'file' : e; }
  const xml = p => { if (!z[p]) return null; const d = new DOMParser().parseFromString(dec.decode(z[p]), 'application/xml'); if (all(d, 'parsererror').length) throw 'file'; return d; };
  const full = (dir, t) => t.startsWith('/') ? t.slice(1) : new URL(t, 'http://x/' + dir).pathname.slice(1);
  const main = all(xml('_rels/.rels') || (() => { throw 'file'; })(), 'Relationship').find(r => r.getAttribute('Type').endsWith('/officeDocument')), wp = main && full('', main.getAttribute('Target')), wb = wp && xml(wp);
  if (!wb) throw 'file';
  const dir = wp.replace(/[^/]*$/, ''), rels = Object.fromEntries(all(xml(`${dir}_rels/${wp.slice(dir.length)}.rels`), 'Relationship').map(r => [r.getAttribute('Id'), r])), ss = Object.values(rels).find(r => r.getAttribute('Type').endsWith('/sharedStrings'));
  const sx = ss && xml(full(dir, ss.getAttribute('Target'))), shared = sx ? all(sx, 'si').map(txt) : [], out = {};
  for (const s of all(wb, 'sheet')) {
    const id = [...s.attributes].find(a => a.localName === 'id' && a.name !== 'id')?.value, d = rels[id] && xml(full(dir, rels[id].getAttribute('Target'))); if (!d) continue;
    let rn = 0; const rows = [];
    for (const r of all(d, 'row')) {
      rn = +r.getAttribute('r') || rn + 1; let cn = -1; const q = [];
      for (const c of kids(r, 'c')) {
        const ref = c.getAttribute('r'); cn = ref ? colNo(ref) : cn + 1; if (cn > 500) break;
        const t = c.getAttribute('t'), v = kids(c, 'v')[0]?.textContent ?? '';
        q[cn] = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? txt(c) : t === 'b' ? (v === '1' ? 'true' : 'false') : t === 'str' || t === 'e' ? unx(v) : /e/i.test(v) && Number.isSafeInteger(+v) ? String(+v) : v;
      }
      if (q.some(v => v?.trim())) rows.push([rn, Array.from(q, v => v ?? '')]);
    }
    out[s.getAttribute('name')] = rows;
  }
  return out;
}
