// Artline (artline.ua) — an electronics shop with imported filament
// (Creality, Bambu Lab, Elegoo, eSUN). Listing cards carry name, price,
// brand, photo and stock; pages are `/brand=<slug>/page=N`.

import { buildProduct, detectMaterial, findColor } from "../normalise.mjs";

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&");
const pick = (html, re) => html.match(re)?.[1] ?? null;

/** Filament records from one listing page (the shop mixes in resin and multi-spool boxes). */
export function parseArtlineListing(html, store) {
  return html
    .split(/data-ga-product\s/)
    .slice(1)
    .flatMap((card) => {
      const full = decode(pick(card, /data-name="([^"]*)"/) ?? "");
      if (!/filament|філамент/i.test(full) || /набір|смола|\d\s*[xх×]\s*\d|кг\s*\+/iu.test(full)) return [];
      const sku = pick(full, /\(([^()]+)\)\s*$/);
      const name = full.replace(/\s*\([^()]+\)\s*$/, "").replace(/Filament \(пластик\)/, "філамент");
      const material = detectMaterial(name.replace(/\s+Plus\b/i, "+"));
      const label = pick(card, /data-brand="([^"]*)"/) ?? "";
      const brand = Object.keys(store.brands).find((b) => b.toLowerCase() === label.toLowerCase());
      if (!material || !brand) return [];
      // "…, 1.75мм, синій, без котушки"; fancy names ("арктичний шепіт") stay in the name only.
      const color = findColor(name.split(/1[.,]75\s*мм/u).at(-1));
      return [
        buildProduct(store, {
          name,
          url: pick(card, /href="([^"#]+)"/),
          price: Number(pick(card, /data-price="([\d.]+)"/)) || null,
          sku,
          image: pick(card, /<img\s+class="goods-card__image"\s+src="([^"]+)"/),
          // Out of stock, the buy button turns into «Повідомити» (notify me).
          inStock: !/Повідомити/.test(card) && /data-pre-order="0"/.test(card),
          brand,
          material,
          color,
          origin: store.origin,
          brandCountry: store.brands[brand],
        }),
      ];
    });
}

export async function scrapeArtline(store, { http, log }) {
  const products = new Map();
  const errors = [];
  for (const slug of store.brandPages) {
    const path = `/uk/catalog/filamenty-i-smoly/brand=${slug}`;
    try {
      for (let page = 1, pages = 1; page <= pages; page++) {
        const html = await http.get(`${store.base}${path}${page > 1 ? `/page=${page}` : ""}`);
        pages = Math.max(pages, ...[...html.matchAll(/\/page=(\d+)"/g)].map((m) => Number(m[1])));
        const found = parseArtlineListing(html, store);
        for (const p of found) products.set(p.url, p);
        log(`  ${slug} page ${page}/${pages}: ${found.length} spools`);
      }
    } catch (err) {
      errors.push({ url: store.base + path, error: String(err.message ?? err) });
      log(`  ! ${slug}: ${err.message}`);
    }
  }
  return { products: [...products.values()], errors };
}
