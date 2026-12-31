// WooCommerce shops (tiraplast.com.ua, skywire.com.ua, ua3d.com.ua) through
// the public Store API every WooCommerce site ships for its own cart:
// `/wp-json/wc/store/v1/products` lists name, price, stock, photo and
// attributes, 100 products per request, so no product page is opened.
//
// A "variable" product (SkyWire: with a spool / refill) shows only its lowest
// price in the list. With `variations: true` the variations are read too and
// each becomes its own record, so a refill never passes for a full spool.

import { buildProduct, detectMaterial, findColor, normaliseColor, NOT_A_SPOOL, parseSpecs } from "../normalise.mjs";

const PER_PAGE = 100;
const FIELDS = "id,name,type,parent,sku,permalink,prices,is_in_stock,images,attributes,categories,variation";

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** Store API price: an integer string in minor units ("49000", 2 → 490). */
export function wooPrice(prices) {
  const n = Number(prices?.price) / 10 ** (prices?.currency_minor_unit ?? 2);
  return n > 0 ? n : null;
}

/** Terms of the first attribute whose name matches, e.g. /колір/i → ["Сірий"]. */
const terms = (item, re) => (item.attributes ?? []).find((a) => re.test(a.name))?.terms?.map((t) => t.name) ?? [];

// "PLA Plus" is the "PLA+" grade; PAHT is a high-temperature nylon.
const materialText = (name) => name.replace(/\s+Plus\b/i, "+").replace(/\bPAHT\b/gi, "NYLON");

/** "Філамент … 1кг, без котушки, темно-синій" → "темно-синій". */
function trailingColor(name) {
  const tail = name.split(",").slice(1).at(-1)?.trim();
  return tail && !/\d/.test(tail) ? findColor(tail) : null;
}

// Shop categories named after a colour: "Помаранчеві філаменти".
const CATEGORY_COLORS = {
  білі: "білий", чорні: "чорний", сірі: "сірий", червоні: "червоний", помаранчеві: "помаранчевий",
  жовті: "жовтий", зелені: "зелений", сині: "синій", фіолетові: "фіолетовий", рожеві: "рожевий",
  коричневі: "коричневий", прозорі: "прозорий",
};
const categoryColor = (item) =>
  (item.categories ?? []).map((c) => CATEGORY_COLORS[c.name.split(" ")[0].toLowerCase()]).find(Boolean) ?? null;

/** Shop's own colour name in quotes: "Філамент PETG «Капучино» 022" → "капучино". */
const quotedColor = (name) => normaliseColor(name.match(/[«“"]([^»”"]+)[»”"]/u)?.[1]);

/** Colour: words in the name first, then the colour attribute, a colour category, a quoted name. */
export function wooColor(item, name) {
  const attr = terms(item, /^колір/i);
  return (
    trailingColor(name) ??
    findColor(name) ??
    (attr.length ? normaliseColor(attr.join("-")) : null) ??
    categoryColor(item) ??
    quotedColor(name)
  );
}

/** Catalog record for one Store API item, or null when it isn't a spool the store entry covers. */
export function parseWooItem(item, store, variation = null) {
  // "1.75кг, 1кг" (UA3D): the diameter with a wrong unit, not a weight.
  const name = decode(item.name).replace(/1([.,])75\s*кг/iu, "1$175 мм");
  // Support material isn't the plastic it is made for; "тестовий … мікс" is a box of samples.
  if (NOT_A_SPOOL.test(name) || /\bsupport\b|підтрим|тестов/iu.test(name)) return null;
  const material = detectMaterial(materialText(name));
  if (!material) return null;

  // A multi-brand shop: only brands listed in the registry, and only while
  // the shop itself doesn't call the item Ukrainian.
  let brand = store.brand;
  if (store.brands) {
    brand = Object.keys(store.brands).find((b) => new RegExp(`(^|\\s)${b}(\\s|$)`, "i").test(name));
    if (!brand || terms(item, /країна/i).includes("Україна")) return null;
  }

  const source = variation ?? item;
  const price = wooPrice(source.prices);
  if (!price) return null;
  const refill = variation ? /без котушки/iu.test(variation.variation) : false;
  const weightTerm = terms(item, /^вага/i)[0];
  const weight = parseSpecs(name).weightKg ?? (weightTerm ? Number(weightTerm.replace(",", ".").match(/[\d.]+/)?.[0]) || null : null);

  return buildProduct(store, {
    name: refill ? `${name}, без котушки` : name,
    url: source.permalink,
    price,
    currency: source.prices.currency_code,
    sku: source.sku || null,
    image: item.images?.[0]?.src ?? null,
    inStock: source.is_in_stock,
    brand,
    material,
    color: wooColor(item, name),
    weightKg: weight,
    diameterMm: parseSpecs(name).diameterMm ?? store.diameterMm,
    lengthM: null,
    origin: store.origin,
    brandCountry: store.brands?.[brand],
  });
}

/**
 * @param {object} store
 * @param {string} store.base
 * @param {number} [store.category]        category id to list; whole shop when absent
 * @param {boolean} [store.variations]     read variations as separate records
 * @param {Record<string, string>} [store.brands]  brand → country: the only brands taken
 * @param {number} [store.diameterMm]      for shops that sell one diameter and don't repeat it in names
 */
export async function scrapeWooCommerce(store, { http, log }) {
  const errors = [];
  const list = async (query) => {
    const items = [];
    for (let page = 1; ; page++) {
      const url = `${store.base}/wp-json/wc/store/v1/products?${query}per_page=${PER_PAGE}&page=${page}&_fields=${FIELDS}`;
      const batch = JSON.parse(await http.get(url, { headers: { Accept: "application/json" } }));
      items.push(...batch);
      if (batch.length < PER_PAGE) return items;
    }
  };

  // An incomplete list would silently drop products, so a failed page fails
  // the store and its previous data is kept (see scrape.mjs).
  const items = await list(store.category ? `category=${store.category}&` : "");
  const byParent = Map.groupBy(store.variations ? await list("type=variation&") : [], (v) => v.parent);

  const records = items.flatMap((item) => {
    const variants = byParent.get(item.id);
    // Two refill cores of one spool size differ only in the hub: one record is enough.
    if (!variants) return [parseWooItem(item, store)];
    const byName = new Map();
    for (const v of variants) {
      const r = parseWooItem(item, store, v);
      const old = r && byName.get(r.name);
      if (r && (!old || (r.inStock && !old.inStock))) byName.set(r.name, r);
    }
    return [...byName.values()];
  });
  const products = [...new Map(records.filter(Boolean).map((r) => [r.url, r])).values()];
  log(`  ${items.length} listed, ${products.length} filament records`);
  return { products, errors };
}
