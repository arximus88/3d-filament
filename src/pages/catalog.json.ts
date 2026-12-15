// /catalog.json — the whole catalog as data, for AI agents and scripts:
// every product with its seller, spool size and stock, plus the sellers.
// Listed in /.well-known/ard.json and /llms.txt.
//
// Same rule as the pages: a price is published only while the item is
// confirmed in stock, because out-of-stock prices are often stale.

import type { APIRoute } from 'astro';
import { allProducts, allTrackedCompanies, lastChecked, type Product } from '../utils/catalog';

export const GET: APIRoute = ({ site }) => {
  const url = (path: string) => new URL(path, site).href;
  const inStock = (p: Product) => p.inStock === true;

  const body = {
    name: '3D Філамент UA',
    description:
      'Ціни й наявність філаменту для 3D-друку в українських магазинах і у виробників. Дані щодня збираються з сайтів продавців; каталог нічого не продає.',
    site: url('/'),
    lastChecked,
    currency: 'UAH',
    notes: [
      'pricePerKg = pricePerSpool / weightKg.',
      'Prices are null unless inStock is true: out-of-stock prices on seller sites are often stale.',
      'minOrderKg is set only for sellers that sell in bulk (e.g. boxes of several spools).',
      'origin is "ua" for Ukrainian filament brands and "imported" for foreign brands sold by Ukrainian shops; brandCountry (ISO 3166-1 alpha-2) is set for imported brands. Price summaries on the site count only origin "ua".',
      'seller is the shop the product is sold by (sellers[].id); brand is the filament brand, which differs from the seller for resellers.',
      'sellers[].assortment, when known: "ua_only" (only Ukrainian brands), "mixed", or "imported_only".',
    ],
    sellers: allTrackedCompanies.map(c => ({
      id: c.id,
      name: c.name,
      type: c.type,
      city: c.city,
      ...(c.assortment ? { assortment: c.assortment } : {}),
      website: c.url,
      page: url(`/company/${c.id}/`),
    })),
    products: allProducts.map(p => ({
      seller: p.store,
      brand: p.brand,
      origin: p.origin ?? 'ua',
      ...(p.brandCountry ? { brandCountry: p.brandCountry } : {}),
      name: p.name,
      material: p.material,
      color: p.color,
      weightKg: p.weightKg,
      diameterMm: p.diameterMm,
      inStock: p.inStock,
      pricePerSpool: inStock(p) ? p.pricePerSpool : null,
      pricePerKg: inStock(p) ? p.pricePerKg : null,
      ...(p.minOrderKg ? { minOrderKg: p.minOrderKg } : {}),
      url: p.url,
    })),
  };

  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
