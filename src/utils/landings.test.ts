import { describe, expect, test } from 'bun:test';
import {
  buildLandings,
  colorPath,
  colorPages,
  comparePath,
  landingRedirects,
  materialPages,
  comparisonPages,
  materialPath,
  otherColors,
  publishedPaths,
  qualifyingPaths,
  sameColorElsewhere,
  type Product,
} from './catalog';

// Синтетичний товар: бренд = продавець, котушка 1 кг.
let n = 0;
function product(material: string, color: string, brand: string, inStock = true, price = 500): Product {
  n++;
  return {
    store: brand.toLowerCase(), storeType: 'manufacturer', brand, material, color,
    weightKg: 1, lengthM: null, diameterMm: 1.75, pricePerSpool: price, pricePerKg: price,
    currency: 'UAH', sku: `sku-${n}`, url: `https://example.com/${n}`, image: null, inStock, name: `${material} ${color} ${n}`,
  };
}
const many = (material: string, color: string, sellers: string[], inStock = true) =>
  sellers.map((s, i) => product(material, color, s, inStock, 400 + i * 10));

// Сьогодні: PLA чорний проходить поріг (5 котушок від 5 продавців).
const plaBlack = many('PLA', 'чорний', ['A', 'B', 'C', 'D', 'E']);
const plaWhiteRich = many('PLA', 'білий', ['A', 'B', 'C', 'D', 'E']);

describe('реєстр: опублікована сторінка не зникає', () => {
  test('колір нижче порогу, але з товарами — будується з чесною статистикою', () => {
    // Білий PLA колись був сторінкою, тепер лише 2 котушки в наявності, решта — ні.
    const products = [
      ...plaBlack,
      ...many('PLA', 'білий', ['A', 'B']),
      ...many('PLA', 'білий', ['C', 'D'], false),
    ];
    expect(qualifyingPaths(products)).not.toContain(colorPath('pla', 'bilyi'));
    const l = buildLandings(products, [materialPath('pla'), colorPath('pla', 'bilyi')]);
    const white = l.colors.find(c => c.slug === 'bilyi')!;
    expect(white).toBeDefined();
    expect(white.belowThreshold).toBe(true);
    expect(white.stats!.offers.length).toBe(2);
    expect(white.products.length).toBe(4);
    expect(l.redirects).toEqual([]);
  });

  test('колір без жодної котушки в наявності — сторінка лишається, stats = null', () => {
    const products = [...plaBlack, ...many('PLA', 'білий', ['A', 'B', 'C'], false)];
    const l = buildLandings(products, [colorPath('pla', 'bilyi')]);
    const white = l.colors.find(c => c.slug === 'bilyi')!;
    expect(white.stats).toBeNull();
    expect(white.products.length).toBe(3);
  });

  test('матеріал нижче порогу (менше 5 товарів) — сторінка лишається', () => {
    const products = [...plaBlack, ...many('PC', 'чорний', ['A', 'B'])];
    expect(qualifyingPaths(products)).not.toContain(materialPath('pc'));
    const l = buildLandings(products, [materialPath('pc')]);
    const pc = l.materials.find(m => m.slug === 'pc')!;
    expect(pc.belowThreshold).toBe(true);
    expect(pc.total).toBe(2);
    // Сторінки, що проходять поріг, ідуть першими й не позначені.
    expect(l.materials[0]).toMatchObject({ slug: 'pla', belowThreshold: false });
  });

  test('нові сторінки й далі з’являються лише за поточними порогами', () => {
    const products = [...plaBlack, ...many('PLA', 'білий', ['A', 'B', 'C', 'D'])];
    const l = buildLandings(products, []);
    expect(l.colors.map(c => c.slug)).toEqual(['chornyi']);
  });

  test('порівняння з реєстру лишається, поки обидва матеріали мають сторінки', () => {
    const products = [...plaBlack, ...many('PETG', 'чорний', ['A', 'B'])];
    const l = buildLandings(products, [materialPath('petg'), comparePath('pla-vs-petg')]);
    expect(l.comparisons.map(c => c.slug)).toEqual(['pla-vs-petg']);
    expect(l.comparisons[0].belowThreshold).toBe(true);
  });
});

describe('реєстр: повністю зниклий колір чи матеріал — 301', () => {
  test('колір, якого немає в жодного продавця, веде на сторінку матеріалу', () => {
    const l = buildLandings(plaBlack, [materialPath('pla'), colorPath('pla', 'bilyi')]);
    expect(l.colors.some(c => c.slug === 'bilyi')).toBe(false);
    expect(l.redirects).toEqual([{ from: '/material/pla/bilyi/', to: '/material/pla/' }]);
  });

  test('зник увесь матеріал: і матеріал, і його колір ведуть на /prices/', () => {
    const l = buildLandings(plaBlack, [materialPath('pc'), colorPath('pc', 'chornyi')]);
    expect(l.redirects).toEqual([
      { from: '/material/pc/', to: '/prices/' },
      { from: '/material/pc/chornyi/', to: '/prices/' },
    ]);
  });

  test('порівняння без одного з матеріалів веде на сторінку того, що лишився', () => {
    const l = buildLandings(plaBlack, [comparePath('pla-vs-petg')]);
    expect(l.redirects).toEqual([{ from: '/compare/pla-vs-petg/', to: '/material/pla/' }]);
  });
});

describe('блоки посилань на сторінці кольору', () => {
  const products = [
    ...plaBlack,
    ...plaWhiteRich,
    ...many('PLA', 'сірий', ['A'], false),
    ...many('PETG', 'чорний', ['A', 'B', 'C', 'D', 'E']),
    ...many('ABS', 'чорний', ['A'], false),
    ...many('TPU', 'чорний', ['A']),
  ];
  const l = buildLandings(products, [colorPath('pla', 'siryi')]);

  test('А: інші кольори матеріалу, спочатку ті, що в наявності', () => {
    const black = l.colors.find(c => c.material === 'PLA' && c.slug === 'chornyi')!;
    expect(otherColors(black, l.colors).map(c => c.slug)).toEqual(['bilyi', 'siryi']);
  });

  test('Б: той самий колір в інших матеріалах — сторінка, де є, інакше каталог', () => {
    const links = sameColorElsewhere({ material: 'PLA', color: 'чорний' }, products, l.colors);
    expect(links).toEqual([
      { material: 'PETG', href: '/material/petg/chornyi/', inStock: 5 },
      { material: 'TPU', href: '/?material=TPU&color=%D1%87%D0%BE%D1%80%D0%BD%D0%B8%D0%B9', inStock: 1 },
      // Нічого в наявності: фільтр каталогу показує й відсутні товари.
      { material: 'ABS', href: '/?material=ABS&color=%D1%87%D0%BE%D1%80%D0%BD%D0%B8%D0%B9&instock=0', inStock: 0 },
    ]);
  });
});

describe('блок Б компактний', () => {
  test('не більше 8 посилань на каталог, сторінки кольорів — завжди', () => {
    const materials = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10'];
    const products = [
      ...plaBlack,
      ...materials.flatMap(m => many(m, 'чорний', ['A'])),
      ...many('PETG', 'чорний', ['A', 'B', 'C', 'D', 'E'], false),
    ];
    // PETG чорний — сторінка з реєстру без наявності: стоїть останньою, але не відкидається.
    const l = buildLandings(products, [materialPath('petg'), colorPath('petg', 'chornyi')]);
    const links = sameColorElsewhere({ material: 'PLA', color: 'чорний' }, products, l.colors);
    expect(links.length).toBe(9);
    expect(links.at(-1)).toEqual({ material: 'PETG', href: '/material/petg/chornyi/', inStock: 0 });
  });
});

describe('реальні дані', () => {
  test('кожен шлях реєстру або будується, або є редиректом', () => {
    const built = new Set([
      ...materialPages.map(m => materialPath(m.slug)),
      ...colorPages.map(c => colorPath(c.materialSlug, c.slug)),
      ...comparisonPages.map(c => comparePath(c.slug)),
    ]);
    const redirected = new Set(landingRedirects.map(r => r.from));
    expect(publishedPaths.filter(p => !built.has(p) && !redirected.has(p))).toEqual([]);
  });

  test('реєстр відсортований і без дублікатів', () => {
    expect(publishedPaths).toEqual([...new Set(publishedPaths)].sort());
  });
});
