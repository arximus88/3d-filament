// /catalog.json — the whole catalog as data, for AI agents and scripts:
// every product with its seller, spool size and stock, plus the sellers.
// Listed in /.well-known/ard.json and /llms.txt.
//
// Same rule as the pages: a price is published only while the item is
// confirmed in stock, because out-of-stock prices are often stale.

import type { APIRoute } from 'astro';
import { products, trackedCompanies, lastChecked } from '../utils/catalog';

export const GET: APIRoute = ({ site }) => {
  const url = (path: string) => new URL(path, site).href;
  const inStock = (p: (typeof products)[number]) => p.inStock === true;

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
    ],
    sellers: trackedCompanies.map(c => ({
      id: c.id,
      name: c.name,
      type: c.type,
      city: c.city,
      website: c.url,
      page: url(`/company/${c.id}/`),
    })),
    products: products.map(p => ({
      seller: p.store,
      brand: p.brand,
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
