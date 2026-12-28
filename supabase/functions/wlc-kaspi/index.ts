// Магазин WoodLasercut Qazaqstan. Edge Function «wlc-kaspi»: XML прайс-лист для Магазина на Kaspi.kz.
// Адрес файла: /functions/v1/wlc-kaspi/КЛЮЧ.xml. Kaspi читает файл без входа, поэтому параметр «Verify JWT» выключен.
// Kaspi снимает с продажи товары, которых нет в файле. Поэтому при ошибке функция отвечает ошибкой, а не пустым файлом.
type Item = { sku: string; model: string; brand: string; price: number; stores: Record<string, string>; preorder: number | null };
export type Feed = { company: string; merchant: string; date: string; items: Item[] };

const MARK: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
// deno-lint-ignore no-control-regex
const x = (s: unknown) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"']/g, (c) => MARK[c]);

function stock(store: string, value: string, preorder: number | null): string {
  const count = /^\d+$/.test(value) ? +value : null, yes = count === null ? /^(yes|да|иә|true)$/i.test(value) : count > 0;
  return `<availability available="${yes ? "yes" : "no"}" storeId="${x(store)}"${preorder ? ` preOrder="${preorder}"` : ""}${count === null ? "" : ` stockCount="${count}"`}/>`;
}

export function xml(f: Feed): string {
  const offers = f.items.map((i) => {
    const a = Object.entries(i.stores).map(([k, v]) => stock(k, String(v), i.preorder)).join("");
    return `<offer sku="${x(i.sku)}"><model>${x(i.model)}</model>${i.brand ? `<brand>${x(i.brand)}</brand>` : ""}${a ? `<availabilities>${a}</availabilities>` : ""}<price>${i.price}</price></offer>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<kaspi_catalog xmlns="kaspiShopping" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="kaspiShopping http://kaspi.kz/kaspishopping.xsd" date="${x(f.date)}">
<company>${x(f.company)}</company>
<merchantid>${x(f.merchant)}</merchantid>
<offers>
${offers.join("\n")}
</offers>
</kaspi_catalog>
`;
}

async function feed(token: string): Promise<Feed | null> {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS"), key: string = (keys ? JSON.parse(keys).default : "") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) headers.Authorization = `Bearer ${key}`;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/wlc_svc`, { method: "POST", headers, body: JSON.stringify({ a: "kaspi_feed", p: { token } }) });
  if (!r.ok) throw new Error(`svc kaspi_feed: ${r.status} ${await r.text()}`);
  return r.json();
}

if (import.meta.main) Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("method", { status: 405 });
  const token = new URL(req.url).pathname.match(/\/([0-9a-f]{64})\.xml$/)?.[1];
  if (!token) return new Response("not found", { status: 404 });
  try {
    const f = await feed(token);
    if (!f) return new Response("not found", { status: 404 });
    if (!f.items.length) return new Response("empty", { status: 503 });
    return new Response(xml(f), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 });
  }
});
