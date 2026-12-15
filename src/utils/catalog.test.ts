import { describe, expect, test } from 'bun:test';
import { allProducts, brandIsSeller, isImported, materialSummaries, uaProducts } from './catalog';

describe('Ukrainian Filament First', () => {
  test('uaProducts holds every product without origin "imported"', () => {
    expect(uaProducts.some(isImported)).toBe(false);
    expect(uaProducts.length + allProducts.filter(isImported).length).toBe(allProducts.length);
  });

  test('material summaries count Ukrainian brands only', () => {
    const imported = new Set(allProducts.filter(isImported).map(p => p.brand));
    for (const m of materialSummaries) {
      expect(m.brands.filter(b => imported.has(b))).toEqual([]);
    }
  });
});

describe('brandIsSeller', () => {
  test('a manufacturer selling its own brand is its own seller', () => {
    expect(brandIsSeller({ brand: 'LBL', store: 'lbl-corp' })).toBe(true);
    expect(brandIsSeller({ brand: 'Файний 3D', store: 'fainyi-3d' })).toBe(true);
    expect(brandIsSeller({ brand: 'Polydream', store: 'polydream' })).toBe(true);
    expect(brandIsSeller({ brand: 'Techfil', store: 'techfil' })).toBe(true);
  });

  test('every Ukrainian product in the catalog is sold by its own brand', () => {
    expect(uaProducts.filter(p => !brandIsSeller(p)).map(p => `${p.store}/${p.brand}`)).toEqual([]);
  });

  test('a reseller is not', () => {
    expect(brandIsSeller({ brand: 'Fiberlogy', store: '3d4u' })).toBe(false);
    expect(brandIsSeller({ brand: 'Devil Design', store: '3d4u' })).toBe(false);
  });
});
