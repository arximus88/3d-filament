// Build-time view of the scraped catalog shared by the content pages
// (material pages, price summary, llms.txt): typed products, formatting and
// the price statistics those pages quote.
//
// "Ukrainian Filament First": the catalog's core is filament of Ukrainian
// brands (`uaProducts`). Foreign brands sold by Ukrainian shops
// (`origin: 'imported'`) are an opt-in layer: they show on the home page
// behind a toggle and on their shop's page, but never in price summaries,
// material / colour / comparison pages, FAQs or structured data.

import productsData from '../data/products.json';
import companiesData from '../data/companies.json';
import landingsData from '../data/landings.json';

export interface Product {
  store: string;
  storeType: string;
  brand: string;
  material: string;
  color: string | null;
  weightKg: number | null;
  lengthM: number | null;
  diameterMm: number | null;
  pricePerSpool: number | null;
  pricePerKg: number | null;
  currency: string;
  sku: string | null;
  url: string;
  image: string | null;
  inStock: boolean | null;
  name: string | null;
  checkedAt?: string;
  /** Smallest order the seller accepts, kg (bulk-only sellers). */
  minOrderKg?: number;
  /** Brand origin; missing means 'ua' (records scraped before the field existed). */
  origin?: 'ua' | 'imported';
  /** Brand's home country, ISO 3166-1 alpha-2 (imported brands only), e.g. "PL". */
  brandCountry?: string;
}

export interface Company {
  id: string;
  name: string;
  type: 'manufacturer' | 'shop';
  city: string;
  url: string;
  materials: string[];
  /** What the shop sells: only Ukrainian brands, a mix, or only imported ones. */
  assortment?: 'ua_only' | 'mixed' | 'imported_only';
}

export const isImported = (p: { origin?: string }) => p.origin === 'imported';

/** Every scraped product, Ukrainian and imported brands alike. */
export const allProducts = productsData.products as Product[];
/** Products of Ukrainian brands: the base of every summary and SEO page. */
export const uaProducts = allProducts.filter(p => !isImported(p));
export const companies = companiesData as Company[];
export const lastChecked: string = productsData.lastChecked;

/** "14 листопада 2026" — the date the prices were collected. */
export const dataDate = new Date(lastChecked)
  .toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Kyiv' })
  .replace(/\s*р\.$/, '');

/** Companies with Ukrainian-brand products in the catalog: the sellers price summaries count. */
export const trackedCompanies = companies.filter(c => uaProducts.some(p => p.store === c.id));
/** Every scraped company, including shops that sell only imported brands. */
export const allTrackedCompanies = companies.filter(c => allProducts.some(p => p.store === c.id));

/** Display name of the shop a product is sold by. */
export const storeName = (store: string) => companies.find(c => c.id === store)?.name ?? store;

/**
 * True when the brand is the seller itself (a manufacturer's own shop):
 * "LBL" at "LBL Corp", "Файний 3D" at "Fainyi 3D". False for a reseller
 * such as Fiberlogy at 3D4U, where the seller has to be named separately.
 */
export function brandIsSeller(p: { brand: string; store: string }) {
  const brand = colorSlug(p.brand);
  const seller = colorSlug(storeName(p.store));
  return brand === seller || seller.startsWith(`${brand}-`) || brand.startsWith(`${seller}-`);
}


/**
 * Materials to show for a company: the order stock.json was written in
 * (hand-listed ones, then the rest of its catalog by product count), or the
 * hand list for companies the scraper doesn't cover.
 */
export function materialsOf(company: { materials: string[] }, stock?: Record<string, unknown> | null): string[] {
  if (!stock || stock._error) return company.materials;
  const keys = Object.keys(stock).filter(k => k !== 'checkedAt' && k !== '_error');
  return keys.length ? keys : company.materials;
}

export const uah = (n: number) => `${Math.round(n).toLocaleString('uk-UA')} грн`;

/** "мін. замовлення 15 кг" for bulk-only sellers, null for everyone else. */
export const minOrderNote = (p: { minOrderKg?: number }) =>
  p.minOrderKg ? `мін. замовлення ${String(p.minOrderKg).replace('.', ',')} кг` : null;

const pluralRules = new Intl.PluralRules('uk');
/** plural(3, 'пропозиція', 'пропозиції', 'пропозицій') → "3 пропозиції" */
export function plural(n: number, one: string, few: string, many: string): string {
  const form = pluralRules.select(n);
  return `${n} ${form === 'one' ? one : form === 'few' ? few : many}`;
}

/** "PLA" → "pla", "ABS+" → "abs-plus" */
export const materialSlug = (material: string) =>
  material.toLowerCase().replace(/\+/g, '-plus').replace(/[^a-z0-9-]/g, '-');

// Price statistics count full spools only: the 100–250 g samples some
// manufacturers sell cost several times more per kg and would skew them.
const MIN_SPOOL_KG = 0.5;

export type Offer = Product & { pricePerSpool: number; pricePerKg: number; weightKg: number };

/** In-stock spools (≥ 0.5 kg) with a known price, cheapest per kg first. */
export function offersOf(items: Product[]): Offer[] {
  return items
    .filter(
      (p): p is Offer =>
        p.inStock === true && !!p.pricePerSpool && !!p.pricePerKg && !!p.weightKg && p.weightKg >= MIN_SPOOL_KG,
    )
    .sort((a, b) => a.pricePerKg - b.pricePerKg);
}

export interface PriceStats {
  offers: Offer[];
  min: number;
  median: number;
  max: number;
  brands: string[];
}

/** Price-per-kg statistics over `offersOf(items)`; null when there are none. */
export function priceStats(items: Product[]): PriceStats | null {
  const offers = offersOf(items);
  if (offers.length === 0) return null;
  const mid = offers.length >> 1;
  const median = offers.length % 2 ? offers[mid].pricePerKg : (offers[mid - 1].pricePerKg + offers[mid].pricePerKg) / 2;
  return {
    offers,
    min: offers[0].pricePerKg,
    median,
    max: offers[offers.length - 1].pricePerKg,
    brands: [...new Set(offers.map(o => o.brand))],
  };
}

export interface MaterialSummary {
  material: string;
  slug: string;
  total: number;
  inStock: number;
  brands: string[];
  stats: PriceStats | null;
}

// Materials with too few products don't get a page of their own.
const MIN_PRODUCTS_FOR_PAGE = 5;

/** Зведення по матеріалу з усіх його товарів. */
function summarize(material: string, items: Product[]): MaterialSummary {
  return {
    material,
    slug: materialSlug(material),
    total: items.length,
    inStock: items.filter(p => p.inStock === true).length,
    brands: [...new Set(items.map(p => p.brand))].sort((a, b) => a.localeCompare(b, 'uk')),
    stats: priceStats(items),
  };
}

/** Матеріали, що проходять поріг для власної сторінки; найбільше товарів — першими. */
function qualifyingMaterials(products: Product[]): MaterialSummary[] {
  return [...Map.groupBy(products, p => p.material)]
    .filter(([, items]) => items.length >= MIN_PRODUCTS_FOR_PAGE)
    .map(([material, items]) => summarize(material, items))
    .sort((a, b) => b.total - a.total);
}

/** Every material that gets its own page, most products first. */
export const materialSummaries: MaterialSummary[] = qualifyingMaterials(uaProducts);

/** What a product photo shows, in words: brand, material, colour, spool size. */
export function imageAlt(p: { brand: string; material: string; color: string | null; weightKg: number | null }) {
  const weight = p.weightKg ? `, котушка ${String(p.weightKg).replace('.', ',')} кг` : '';
  return `Філамент ${p.brand} ${p.material}${p.color ? ` ${p.color}` : ''}${weight}`;
}

/** schema.org Product for one catalog record, with the facts a photo is matched against. */
export function productSchema(p: Product) {
  return {
    '@type': 'Product',
    name: p.name ?? `${p.material} ${p.color ?? ''}`.trim(),
    url: p.url,
    image: p.image ?? undefined,
    // Google rejects SKUs with whitespace ("…_Transparent Yellow"); skip those.
    sku: p.sku && !/\s/.test(p.sku) ? p.sku : undefined,
    category: 'Філамент для 3D-друку',
    material: p.material,
    color: p.color ?? undefined,
    weight: p.weightKg ? { '@type': 'QuantitativeValue', value: p.weightKg, unitCode: 'KGM' } : undefined,
    brand: { '@type': 'Brand', name: p.brand },
    offers: {
      '@type': 'Offer',
      priceCurrency: p.currency,
      price: p.pricePerSpool,
      url: p.url,
      itemCondition: 'https://schema.org/NewCondition',
      availability: 'https://schema.org/InStock',
    },
  };
}

// ── Colour landing pages ────────────────────────────────────────────────
// A material × colour page exists only when it compares something: at least
// MIN_COLOR_OFFERS spools in stock from MIN_COLOR_SELLERS different sellers.
// Everything thinner stays a catalog filter and gets no URL of its own.
const MIN_COLOR_OFFERS = 5;
const MIN_COLOR_SELLERS = 3;

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i',
  й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh',
  ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', "'": '', 'ʼ': '',
};
/** "чорний" → "chornyi", "світло-сірий" → "svitlo-siryi" */
export const colorSlug = (color: string) =>
  [...color.toLowerCase()].map(ch => TRANSLIT[ch] ?? ch).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** "Чорний PETG філамент", or "PETG філамент кольору хакі" when the colour isn't an adjective. */
export function colorHeading(material: string, color: string) {
  const adjective = /(ий|ій)$/.test(color) && !color.includes(' ');
  return adjective
    ? `${color[0].toUpperCase()}${color.slice(1)} ${material} філамент`
    : `${material} філамент кольору ${color}`;
}

export interface ColorLanding {
  material: string;
  materialSlug: string;
  color: string;
  slug: string;
  stats: PriceStats;
}

/** Кольори, що проходять поріг (MIN_COLOR_OFFERS котушок від MIN_COLOR_SELLERS продавців). */
function qualifyingColors(summaries: MaterialSummary[]): ColorLanding[] {
  return summaries.flatMap(m =>
    [...Map.groupBy(m.stats?.offers ?? [], o => o.color)]
      .flatMap(([color, offers]) => {
        const stats = color ? priceStats(offers) : null;
        return stats && stats.offers.length >= MIN_COLOR_OFFERS && stats.brands.length >= MIN_COLOR_SELLERS
          ? [{ material: m.material, materialSlug: m.slug, color: color!, slug: colorSlug(color!), stats }]
          : [];
      })
      .sort((a, b) => b.stats.offers.length - a.stats.offers.length),
  );
}

export const colorLandings: ColorLanding[] = qualifyingColors(materialSummaries);

// ── Material comparisons ────────────────────────────────────────────────
/** Pairs people actually weigh against each other; each gets /compare/a-vs-b/. */
export const COMPARISONS: Array<{ a: string; b: string; verdict: string }> = [
  {
    a: 'PLA',
    b: 'PETG',
    verdict:
      'PLA беріть для декору, прототипів і першого досвіду друку: він найпростіший у налаштуванні. PETG — коли деталь має тримати навантаження, вологу або нагрів до 75–80 °C: кріплення, корпуси, вироби для вулиці.',
  },
  {
    a: 'PETG',
    b: 'ABS',
    verdict:
      'PETG простіший: друкується без закритої камери й майже не дає усадки. ABS варто обирати заради термостійкості близько 95–100 °C і можливості шліфувати та згладжувати деталь ацетоном — за умови, що є гарячий стіл і провітрювання.',
  },
  {
    a: 'PLA',
    b: 'ABS',
    verdict:
      'PLA друкується на будь-якому принтері й без запаху, але розм\'якшується вже при 55–60 °C. ABS витримує близько 95–100 °C і краще тримає удар, проте потребує гарячого столу, бажано закритої камери й провітрювання.',
  },
];
export const comparisonSlug = (a: string, b: string) => `${materialSlug(a)}-vs-${materialSlug(b)}`;
export interface Comparison {
  a: string;
  b: string;
  verdict: string;
  slug: string;
  left: MaterialSummary;
  right: MaterialSummary;
}

/** Порівняння, обидва матеріали яких є серед `pages`, тож кожне посилання веде на живу сторінку. */
function comparisonsOf(pages: MaterialSummary[]): Comparison[] {
  return COMPARISONS.flatMap(c => {
    const a = pages.find(m => m.material === c.a);
    const b = pages.find(m => m.material === c.b);
    return a && b ? [{ ...c, slug: comparisonSlug(c.a, c.b), left: a, right: b }] : [];
  });
}

/** Comparisons where both materials have a page, so every link resolves. */
export const comparisons = comparisonsOf(materialSummaries);

// ── Опубліковані сторінки не зникають ───────────────────────────────────
// Пороги вище вирішують, коли сторінка з'являється. Щойно вона з'явилась,
// її шлях потрапляє в src/data/landings.json (scripts/update-landings.ts,
// його запускає щоденний скрейп), і відтоді сторінка будується на кожному
// деплої, навіть коли наявність падає нижче порогу: Google бачить чесне
// «зараз немає в наявності» замість 404. Лише коли матеріал чи колір зник
// у всіх продавців, шлях стає постійним редиректом (колір → сторінка
// матеріалу, матеріал → /prices/).

export const materialPath = (slug: string) => `/material/${slug}/`;
export const colorPath = (material: string, color: string) => `/material/${material}/${color}/`;
export const comparePath = (slug: string) => `/compare/${slug}/`;
/** Куди веде зниклий матеріал. */
const PRICES_PATH = '/prices/';

/** Шляхи, що проходять поріг на цих даних: ними поповнюється реєстр. */
export function qualifyingPaths(products: Product[]): string[] {
  const materials = qualifyingMaterials(products);
  return [
    ...materials.map(m => materialPath(m.slug)),
    ...qualifyingColors(materials).map(c => colorPath(c.materialSlug, c.slug)),
    ...comparisonsOf(materials).map(c => comparePath(c.slug)),
  ];
}

export type MaterialPage = MaterialSummary & {
  /** Збережена лише тому, що колись була опублікована: зараз нижче порогу. */
  belowThreshold: boolean;
};

export interface ColorPage {
  material: string;
  materialSlug: string;
  color: string;
  slug: string;
  /** Котушки від 0,5 кг у наявності; null, коли їх немає. */
  stats: PriceStats | null;
  /** Усі товари українських брендів цього матеріалу й кольору, з наявністю чи без. */
  products: Product[];
  belowThreshold: boolean;
}

export type ComparisonPage = Comparison & { belowThreshold: boolean };

export interface Redirect {
  from: string;
  to: string;
}

export interface Landings {
  materials: MaterialPage[];
  colors: ColorPage[];
  comparisons: ComparisonPage[];
  redirects: Redirect[];
}

/** Найчастіше значення (наприклад «чорний», а не «Чорний» для одного slug). */
function mostCommon(values: string[]): string {
  const counts = Map.groupBy(values, v => v);
  return [...counts].sort((a, b) => b[1].length - a[1].length)[0][0];
}

const inStockCount = (page: { stats: PriceStats | null }) => page.stats?.offers.length ?? 0;
/** Спочатку те, що в наявності (більше пропозицій — вище); стабільне сортування зберігає порядок рівних. */
const byStock = <T extends { stats: PriceStats | null }>(pages: T[]) =>
  [...pages].sort((a, b) => inStockCount(b) - inStockCount(a));

/**
 * Усі SEO-сторінки для збірки: ті, що проходять поріг сьогодні, плюс кожен
 * шлях із `registry`, за яким є хоч один товар; і редиректи для шляхів
 * реєстру, яких немає вже в жодного продавця.
 */
export function buildLandings(products: Product[], registry: string[]): Landings {
  const qualifying = qualifyingMaterials(products);
  const qualifyingColorList = qualifyingColors(qualifying);
  const redirects: Redirect[] = [];

  const registered = registry.map(path => path.split('/').filter(Boolean));
  const registeredMaterials = registered.filter(p => p[0] === 'material' && p.length === 2).map(p => p[1]);
  const registeredColors = registered.filter(p => p[0] === 'material' && p.length === 3).map(p => [p[1], p[2]]);
  const registeredComparisons = registered.filter(p => p[0] === 'compare' && p.length === 2).map(p => p[1]);

  // Матеріали: спершу ті, що проходять поріг (порядок як був), потім із реєстру.
  const materials: MaterialPage[] = qualifying.map(m => ({ ...m, belowThreshold: false }));
  const keepMaterial = (slug: string) => {
    if (materials.some(m => m.slug === slug)) return true;
    const items = products.filter(p => materialSlug(p.material) === slug);
    if (items.length === 0) return false;
    const name = mostCommon(items.map(p => p.material));
    materials.push({ ...summarize(name, items.filter(p => p.material === name)), belowThreshold: true });
    return true;
  };
  for (const slug of registeredMaterials) {
    if (!keepMaterial(slug)) redirects.push({ from: materialPath(slug), to: PRICES_PATH });
  }

  // Кольори: спершу ті, що проходять поріг, потім із реєстру, якщо товари ще є.
  const colors: ColorPage[] = qualifyingColorList.map(c => ({
    ...c,
    products: products.filter(p => p.material === c.material && p.color === c.color),
    belowThreshold: false,
  }));
  for (const [mSlug, cSlug] of registeredColors) {
    if (colors.some(c => c.materialSlug === mSlug && c.slug === cSlug)) continue;
    const items = products.filter(p => materialSlug(p.material) === mSlug && p.color && colorSlug(p.color) === cSlug);
    if (items.length === 0) {
      // Сторінка матеріалу з товарами лишається, навіть якщо реєстр її пропустив.
      const to = keepMaterial(mSlug) ? materialPath(mSlug) : PRICES_PATH;
      redirects.push({ from: colorPath(mSlug, cSlug), to });
      continue;
    }
    keepMaterial(mSlug);
    const material = mostCommon(items.map(p => p.material));
    const color = mostCommon(items.map(p => p.color!));
    const own = items.filter(p => p.material === material && p.color === color);
    colors.push({ material, materialSlug: mSlug, color, slug: cSlug, stats: priceStats(own), products: own, belowThreshold: true });
  }

  // Порівняння: кожне, де обидва матеріали мають сторінку; порівняння з
  // реєстру, що втратило один бік, веде на сторінку того, що лишився.
  const comparisonPages: ComparisonPage[] = comparisonsOf(materials).map(c => ({
    ...c,
    belowThreshold: !bothQualify(qualifying, c),
  }));
  for (const slug of registeredComparisons) {
    if (comparisonPages.some(c => c.slug === slug)) continue;
    const def = COMPARISONS.find(c => comparisonSlug(c.a, c.b) === slug);
    const side = def && materials.find(m => m.material === def.a || m.material === def.b);
    redirects.push({ from: comparePath(slug), to: side ? materialPath(side.slug) : PRICES_PATH });
  }

  return { materials, colors, comparisons: comparisonPages, redirects };
}

function bothQualify(qualifying: MaterialSummary[], c: Comparison) {
  return qualifying.some(m => m.material === c.a) && qualifying.some(m => m.material === c.b);
}

/** Шляхи, які будь-коли публікувались (src/data/landings.json). */
export const publishedPaths: string[] = landingsData.paths;

export const landings = buildLandings(uaProducts, publishedPaths);
/** Усі сторінки матеріалів: ті, що проходять поріг, потім збережені з реєстру. */
export const materialPages = landings.materials;
/** Усі сторінки кольорів: ті, що проходять поріг, потім збережені з реєстру. */
export const colorPages = landings.colors;
export const comparisonPages = landings.comparisons;
/** Шляхи реєстру, яких немає в жодного продавця: 301 на найближчу сторінку. */
export const landingRedirects = landings.redirects;

/** Блок А: інші сторінки кольорів того самого матеріалу, спочатку в наявності. */
export function otherColors(page: { material: string; slug: string }, pages: ColorPage[] = colorPages): ColorPage[] {
  return byStock(pages.filter(c => c.material === page.material && c.slug !== page.slug));
}

/** Сторінки кольорів одного матеріалу, спочатку в наявності (блок кольорів на сторінці матеріалу). */
export function colorsOf(material: string, pages: ColorPage[] = colorPages): ColorPage[] {
  return byStock(pages.filter(c => c.material === material));
}

const SAME_COLOR_LIMIT = 8;

export interface SameColorLink {
  material: string;
  href: string;
  /** Котушок від 0,5 кг цього кольору в тому матеріалі в наявності. */
  inStock: number;
}

/**
 * Блок Б: той самий колір в інших матеріалах. Посилання на сторінку кольору,
 * де вона є, інакше на каталог із фільтром матеріалу й кольору (з показом
 * відсутніх, коли нічого немає в наявності). Спочатку те, що в наявності.
 */
export function sameColorElsewhere(
  page: { material: string; color: string },
  products: Product[] = uaProducts,
  pages: ColorPage[] = colorPages,
): SameColorLink[] {
  const slug = colorSlug(page.color);
  const byMaterial = Map.groupBy(
    products.filter(p => p.material !== page.material && p.color && colorSlug(p.color) === slug),
    p => p.material,
  );
  return [...byMaterial]
    .map(([material, items]) => {
      const inStock = offersOf(items).length;
      const own = pages.find(c => c.material === material && c.slug === slug);
      const href = own
        ? colorPath(own.materialSlug, own.slug)
        : `/?material=${encodeURIComponent(material)}&color=${encodeURIComponent(mostCommon(items.map(p => p.color!)))}${inStock ? '' : '&instock=0'}`;
      return { material, href, inStock, total: items.length };
    })
    .sort((a, b) => b.inStock - a.inStock || b.total - a.total)
    // Компактно: до SAME_COLOR_LIMIT посилань, але сторінку кольору не відкидаємо ніколи.
    .filter((link, i) => i < SAME_COLOR_LIMIT || !link.href.startsWith('/?'))
    .map(({ material, href, inStock }) => ({ material, href, inStock }));
}
