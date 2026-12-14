// Армія Друк (armyprint.com) — a static site that publishes its whole range
// as a JSON feed for aggregators: one request, no HTML parsing.
//
// They sell 3 kg spools by the box only (min_order_kg in the feed, 15 kg at
// launch). Every product carries that minimum as `minOrderKg`, so the
// catalog can print it next to the price per kg.

import { buildProduct, normaliseColor } from "../normalise.mjs";

const FEED_PATH = "/products.json";

// Feed availability → catalog stock flag (unknown values stay null).
const STOCK = { in_stock: true, out_of_stock: false };

/** Feed material label → catalog label: "PETG ESD" → "PETG-ESD". */
const material = (label) => label.trim().replace(/\s+/g, "-");

/** Catalog records from the parsed feed. */
export function parseFeed(feed, store) {
  const minOrderKg = feed.shop?.min_order_kg ?? null;
  return (feed.items ?? []).map((item) =>
    buildProduct(store, {
      name: item.name,
      url: item.url,
      price: item.price_per_spool_uah ?? item.price_uah,
      currency: item.currency,
      sku: item.sku,
      image: item.image,
      inStock: STOCK[item.availability] ?? null,
      material: material(item.material),
      color: item.color ? normaliseColor(item.color) : null,
      weightKg: item.weight_kg,
      diameterMm: item.diameter_mm,
      minOrderKg,
    }),
  );
}

export async function scrapeArmyprint(store, { http, log }) {
  const url = store.base + FEED_PATH;
  const feed = JSON.parse(await http.get(url, { headers: { Accept: "application/json" } }));
  const products = parseFeed(feed, store);
  log(`  feed ${feed.shop?.updated_at ?? "?"}: ${products.length} items, min order ${feed.shop?.min_order_kg ?? "—"} kg`);
  return { products, errors: [] };
}
