// BOZE (boze.com.ua) — OpenCart with the "Showcase" theme. Listing cards
// carry everything the catalog needs: name, price, code, photo and a stock
// sticker, so product pages are not opened.

import { buildProduct, findColor, normaliseColor } from "../normalise.mjs";

const pick = (html, re) => html.match(re)?.[1]?.trim() ?? null;

/** "PLA СІЛК ГОЛД 1KG" → "голд": what is left of a name without a dictionary colour. */
const leftover = (name) =>
  normaliseColor(name.replace(/^(?:CoPET\s*)?(?:\(PETg\)|PLA|PETG|ABS|HIPS)|СІЛК|\d+\s*KG$/giu, " ").replace("СВІТЛОЗЕЛЕНИЙ", "світло-зелений"));

/** Records from one category page. */
export function parseBozeListing(html, store, material) {
  return html
    .split('<div class="product-layout')
    .slice(1)
    .flatMap((card) => {
      const link = card.match(/href="([^"]+)" class="sc-module-title[^"]*">([^<]+)</);
      if (!link) return [];
      // The new price of a discounted card comes last.
      const price = [...card.matchAll(/class="sc-module-price[^"]*">\s*([\d\s]+)/g)].at(-1)?.[1].replace(/\s/g, "");
      const name = link[2].replace(/\s+/g, " ").trim();
      return [
        buildProduct(store, {
          name,
          color: findColor(name) ?? leftover(name),
          // The same product under its category path; the short address is canonical.
          url: `${store.base}/${link[1].split("/").at(-1)}`,
          price: price ? Number(price) : null,
          sku: pick(card, /Код товару: <\/span>([^<]+)</),
          image: pick(card, /"(https:[^"]*\/image\/cache\/(?:webp\/)?catalog\/[^"]+)"/),
          inStock: /sc-module-sticker[^>]*>\s*В наявності/.test(card) ? true : /sc-module-sticker[^>]*>\s*Продано/.test(card) ? false : null,
          material,
          diameterMm: 1.75,
        }),
      ];
    });
}

export async function scrapeBoze(store, { http, log }) {
  const products = new Map();
  const errors = [];
  for (const cat of store.categories) {
    try {
      for (let page = 1, pages = 1; page <= pages; page++) {
        const html = await http.get(`${store.base}${cat.url}${page > 1 ? `?page=${page}` : ""}`);
        pages = Math.max(pages, ...[...html.matchAll(/[?&]page=(\d+)"/g)].map((m) => Number(m[1])));
        const found = parseBozeListing(html, store, cat.material);
        for (const p of found) if (!products.has(p.url)) products.set(p.url, p);
        log(`  ${cat.url} page ${page}: ${found.length} products`);
      }
    } catch (err) {
      errors.push({ url: store.base + cat.url, error: String(err.message ?? err) });
      log(`  ! ${cat.url}: ${err.message}`);
    }
  }
  return { products: [...products.values()], errors };
}
