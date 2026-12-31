// eSUN Ukraine (esunua.com) — the brand's own shop by its supplier Простір-Груп
// (Masteram). One page, /filament, lists every spool with price, photo and stock.

import { buildProduct, detectMaterial, findColor } from "../normalise.mjs";

// Colour names stay English in the shop. Longer names come first.
const COLORS = [
  [/rainbow/i, "перехідний"],
  [/color change|зміною кольору/i, "зі зміною кольору"],
  [/translucent light blue/i, "блакитний прозорий"],
  [/translucent blue/i, "синій прозорий"],
  [/translucent green/i, "зелений прозорий"],
  [/translucent orange/i, "помаранчевий прозорий"],
  [/twinkling gold/i, "золото"],
  [/twinkling purple/i, "фіолетовий"],
  [/limestone|pegmatite/i, "мармуровий"],
  [/bone white/i, "слонова кістка"],
  [/light khaki/i, "бежевий"],
  [/matcha green/i, "світло-зелений"],
  [/olive green/i, "оливковий"],
  [/holly green/i, "темно-зелений"],
  [/dark grey/i, "темно-сірий"],
  [/\bclear,/i, "прозорий"],
  [/\bwhite\b/i, "білий"],
  [/\bblack\b/i, "чорний"],
  [/\bgr[ea]y\b/i, "сірий"],
  [/\bblue\b/i, "синій"],
  [/\bgreen\b/i, "зелений"],
  [/\bred\b/i, "червоний"],
  [/\byellow\b/i, "жовтий"],
  [/\bpurple\b/i, "фіолетовий"],
  [/\bbeige\b/i, "бежевий"],
  [/\borange\b/i, "помаранчевий"],
  [/\bpink\b/i, "рожевий"],
  [/\bbrown\b/i, "коричневий"],
  [/\bsilver\b/i, "срібло"],
  [/\bgold\b/i, "золото"],
];

const pick = (html, re) => html.match(re)?.[1] ?? null;
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&").replace(/&nbsp;|\s+/g, " ").trim();

/** Filament records from the listing page. */
export function parseEsunListing(html, store) {
  return html
    .split(/<article class="card"/)
    .slice(1)
    .flatMap((card) => {
      const name = decode(pick(card, /class="card__title"><a [^>]*>([^<]+)</) ?? "");
      const path = pick(card, /class="card__title"><a href="([^"]+)"/);
      const material = detectMaterial(name);
      const price = Number((pick(card, /class="card__price">([^<]+)</) ?? "").replace(/&nbsp;|[^\d,.]/g, "").replace(",", "."));
      if (!material || !path || !price) return [];
      return [
        buildProduct(store, {
          name,
          url: new URL(path, store.base).href,
          price,
          image: decode(pick(card, /<img src="([^"]+)"/) ?? "") || null,
          inStock: /В наявності/.test(card) && !/Немає в наявності/.test(card),
          material,
          color: COLORS.find(([re]) => re.test(name))?.[1] ?? findColor(name),
          diameterMm: store.diameterMm,
          origin: store.origin,
          brandCountry: "CN",
        }),
      ];
    });
}

export async function scrapeEsunUa(store, { http, log }) {
  const html = await http.get(`${store.base}/filament`);
  const products = parseEsunListing(html, store);
  // Neither an empty nor a cut list may replace good data (see scrape.mjs).
  const cards = html.split('<article class="card"').length - 1;
  if (!products.length || products.length < cards) throw new Error(`read ${products.length} of ${cards} cards`);
  log(`  ${products.length} spools`);
  return { products, errors: [] };
}
