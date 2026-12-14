// Prom.ua storefronts (u3df.com.ua, 3dfilament.com.ua, …).
//
// Listing pages embed a JSON-LD Product (name, price, availability, sku,
// image, url) for each of their 24 cards, so a store costs a few dozen
// requests and we never open product pages. `/ua/product_list` alone is not
// the whole catalog on every store, so the group listings from the sitemap
// are walked too. Listings also carry nozzles, pens and sample sets — only
// filament spools are kept.
//
// Some stores (Pochatok) leave the spool weight out of the product name; it
// is only in the spec table of the product page. Those few pages are opened
// to read it (and the colour, when the name has none).

import { extractProducts } from "../jsonld.mjs";
import { buildProduct, findColor, looksLikeFilament, normaliseColor, parseSpecs } from "../normalise.mjs";

const MAX_PAGES = 80;

const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);

// Ukrainian-language group (category) listings from the store's sitemap.
async function groupUrls(store, http) {
  const index = await http.get(`${store.base}/sitemap.xml`);
  const urls = [];
  for (const sitemap of locs(index).filter((u) => /sitemap_groups-\d+\.xml$/.test(u))) {
    urls.push(...locs(await http.get(sitemap)).filter((u) => u.startsWith(`${store.base}/ua/g`)));
  }
  return urls;
}

const decodeEntities = (s) =>
  s.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** The spec table of a Prom product page: { "Вага": "0.75 кг", "Колір": "Білий", … }. */
export function promAttributes(html) {
  const attrs = {};
  const re = /data-qaid="attribute_name">([^<]+)<\/td>\s*<td[^>]*data-qaid="attribute_value">([^<]+)</g;
  for (const [, name, value] of html.matchAll(re)) attrs[decodeEntities(name).trim()] = decodeEntities(value).trim();
  return attrs;
}

/** Weight and colour from the spec table, for what the name didn't say. */
export function specsFromAttributes(attrs) {
  const weightKg = parseSpecs(attrs["Вага"] ?? "").weightKg;
  return {
    weightKg: weightKg && weightKg >= 0.1 && weightKg <= 10 ? weightKg : null,
    color: attrs["Колір"] ? normaliseColor(attrs["Колір"]) : null,
  };
}

/**
 * @param {object} store  registry entry; `store.base` is the origin
 * @param {{ http: ReturnType<import("../http.mjs").createClient>, log: Function }} ctx
 */
export async function scrapeProm(store, { http, log }) {
  const products = [];
  const errors = [];
  const seen = new Set();
  let skipped = 0;
  let detailLookups = 0;

  const listings = [`${store.base}/ua/product_list`];
  try {
    listings.push(...(await groupUrls(store, http)));
  } catch (err) {
    errors.push({ url: `${store.base}/sitemap.xml`, error: String(err.message ?? err) });
  }

  for (const [i, listing] of listings.entries()) {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const url = page > 1 ? `${listing}/page_${page}` : listing;
      let html;
      try {
        html = await http.get(url);
      } catch (err) {
        // The very first page failing means the store is unreachable;
        // anything later just leaves the catalog partial.
        if (i === 0 && page === 1) throw err;
        errors.push({ url, error: String(err.message ?? err) });
        break;
      }
      const fresh = extractProducts(html, url).filter((it) => !seen.has(it.url));
      // Past the last page Prom serves the first one again.
      if (fresh.length === 0) break;
      for (const it of fresh) {
        seen.add(it.url);
        if (!looksLikeFilament(it.name)) {
          skipped++;
          continue;
        }
        const raw = { ...it, brand: store.brand };
        if (parseSpecs(it.name).weightKg === null) {
          try {
            const extra = specsFromAttributes(promAttributes(await http.get(it.url)));
            detailLookups++;
            if (extra.weightKg) raw.weightKg = extra.weightKg;
            if (extra.color && !findColor(it.name)) raw.color = extra.color;
          } catch (err) {
            errors.push({ url: it.url, error: String(err.message ?? err) });
          }
        }
        products.push(buildProduct(store, raw));
      }
    }
  }
  log(`  ${listings.length} listings: ${products.length} filaments, ${skipped} other items skipped, ${detailLookups} product pages read for weight`);
  return { products, errors };
}
