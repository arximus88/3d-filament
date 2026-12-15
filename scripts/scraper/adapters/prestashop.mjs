// PrestaShop 1.7 storefronts (3d4u.com.ua) — a shop reselling foreign
// brands, so every product carries its real brand from the store's
// manufacturer field, not the shop's name.
//
// A category page asked for with `Accept: application/json` returns the
// listing as JSON (`products[]`: name, url, price_amount, reference,
// manufacturer_name, cover image) and honours `resultsPerPage`, so the
// whole catalog is a handful of requests. Availability is not in that
// JSON, only in the product page microdata
// (`<link itemprop="availability" href="https://schema.org/InStock">`),
// so every product page is opened once.

import { buildProduct, detectMaterial, findColor, parseSpecs } from "../normalise.mjs";

const PER_PAGE = 200;

// Product lines named without a material word, mapped to the base polymer
// so detectMaterial can read them: Devil Design SILK and Fiberlogy
// FiberSilk / FiberSatin / FiberWood are PLA-based, FiberFlex / MattFlex
// are flexible filaments (the catalog's generic "FLEX"), PAN is nylon.
const LINE_ALIASES = [
  [/\bSILK(?:\s+DUAL)?\b|\bFIBER(?:SILK|SATIN|WOOD)\b/giu, "PLA"],
  [/\b(?:FIBERFLEX|MATTFLEX)\b/giu, "FLEX"],
  [/\bPAN\b/giu, "NYLON"],
  [/\b(GF|CF)N\b/giu, "$1"],
  // "PLA+CF", "PETG+PTFE": a filled base polymer, not the "PLA+" grade.
  [/\+(?=[A-Z])/giu, " "],
];

/** Catalog material for a product name, e.g. "Fiberlogy FiberSilk …" → "PLA". */
export function prestashopMaterial(name) {
  let text = name;
  for (const [re, to] of LINE_ALIASES) text = text.replace(re, to);
  const material = detectMaterial(text);
  if (material) return material;
  return /\bCPE\b/i.test(name) ? "CPE" : null;
}

/**
 * Spool weight in kg. Names state it ("850 г", "1 кг"), except a few that
 * drop the unit ("… 330") — the URL slug then has it ("…-330g-…").
 * Multi-spool boxes ("8 по 1 кг", "8x1kg") return the total weight.
 */
export function prestashopWeight(name, slug = "") {
  const box = name.match(/(\d+)\s*(?:по|x|×)\s*(\d+(?:[.,]\d+)?)\s*(?:кг|kg)/iu) ?? slug.match(/(\d+)x(\d+)kg/);
  if (box) return Number(box[1]) * Number(box[2].replace(",", "."));
  const fromName = parseSpecs(name).weightKg;
  if (fromName) return fromName;
  const kg = slug.match(/(?:^|-)(\d+)kg(?:-|$)/);
  if (kg) return Number(kg[1]);
  const g = slug.match(/(?:^|-)(\d{3,4})g(?:-|$)/);
  return g ? Number(g[1]) / 1000 : null;
}

/** Brand without the store's packaging suffix: "Devil Design NR" → "Devil Design". */
export const prestashopBrand = (manufacturer) => manufacturer?.replace(/\s+NR$/i, "").trim() || null;

// Brand → country (ISO-2), for the "Імпорт · PL" badge.
const BRAND_COUNTRY = { "Devil Design": "PL", Fiberlogy: "PL" };

// Sets of several spools or colours are not a spool of filament.
const NOT_A_SPOOL = /набір|набор|\bset\b/iu;

/** Catalog record from one JSON listing item, or null when it isn't a filament spool. */
export function parseListingItem(item, store) {
  const name = item.name?.trim();
  if (!name || NOT_A_SPOOL.test(name)) return null;
  const material = prestashopMaterial(name);
  if (!material) return null;
  const brand = prestashopBrand(item.manufacturer_name);
  const diameter = name.match(/(?<![\d.,])(1[.,]75|2[.,]85)(?![\d])/);
  return buildProduct(store, {
    name,
    url: item.canonical_url || item.url,
    price: Number(item.price_amount) || null,
    sku: item.reference || null,
    image: item.cover?.bySize?.home_default?.url ?? item.cover?.large?.url ?? null,
    brand,
    material,
    color: findColor(name),
    weightKg: prestashopWeight(name, item.link_rewrite ?? ""),
    diameterMm: diameter ? Number(diameter[1].replace(",", ".")) : null,
    origin: store.origin,
    brandCountry: BRAND_COUNTRY[brand],
  });
}

/** In stock per the product page's schema.org microdata; null when absent. */
export function parseAvailability(html) {
  const m = html.match(/itemprop=["']availability["'][^>]*href=["']https?:\/\/schema\.org\/(\w+)["']/i);
  return m ? /^(InStock|LimitedAvailability)$/i.test(m[1]) : null;
}

/**
 * @param {object} store
 * @param {string} store.base
 * @param {string[]} store.categories  category paths, e.g. "/uk/3d-materials/c6"
 */
export async function scrapePrestashop(store, { http, log }) {
  const products = [];
  const errors = [];
  const seen = new Set();
  const getJson = async (url) =>
    JSON.parse(await http.get(url, { headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } }));

  for (const path of store.categories) {
    const items = [];
    try {
      // Page 1 lives at the bare URL (`?page=1` redirects there).
      for (let page = 1, pages = 1; page <= pages; page++) {
        const url = `${store.base}${path}?resultsPerPage=${PER_PAGE}${page > 1 ? `&page=${page}` : ""}`;
        const data = await getJson(url);
        items.push(...(data.products ?? []));
        pages = data.pagination?.pages_count ?? 1;
      }
    } catch (err) {
      errors.push({ url: store.base + path, error: String(err.message ?? err) });
      log(`  ! ${path}: ${err.message}`);
    }
    const records = items.map((item) => parseListingItem(item, store)).filter(Boolean);
    log(`  ${path}: ${items.length} listed, ${records.length} filament spools`);

    for (const record of records) {
      if (seen.has(record.url)) continue;
      seen.add(record.url);
      try {
        record.inStock = parseAvailability(await http.get(record.url));
        products.push(record);
      } catch (err) {
        errors.push({ url: record.url, error: String(err.message ?? err) });
        log(`    ! ${err.message}`);
      }
    }
  }
  return { products, errors };
}
