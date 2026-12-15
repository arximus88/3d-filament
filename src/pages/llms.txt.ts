// /llms.txt — a plain-text map of the site for AI assistants and answer
// engines (https://llmstxt.org): what the site is, the current headline
// numbers, and which pages hold which facts.

import type { APIRoute } from 'astro';
import {
  uaProducts,
  allProducts,
  isImported,
  dataDate,
  materialSummaries,
  trackedCompanies,
  plural,
  uah,
  colorLandings,
  colorHeading,
  comparisons,
} from '../utils/catalog';

export const GET: APIRoute = ({ site }) => {
  const url = (path: string) => new URL(path, site).href;
  const inStock = uaProducts.filter(p => p.inStock === true).length;
  const imported = allProducts.filter(isImported);
  const importedShops = new Set(imported.map(p => p.store)).size;
  // Imported brands are counted apart and never enter the summaries below.
  const importedNote = imported.length
    ? ` (+ ${plural(imported.length, 'товар', 'товари', 'товарів')} імпортних брендів у ${plural(importedShops, 'магазині', 'магазинах', 'магазинах')} України; вони не входять у зведені ціни)`
    : '';

  const materialLines = materialSummaries.map(m => {
    const price = m.stats
      ? `від ${uah(m.stats.min)}/кг, медіана ${uah(m.stats.median)}/кг, ${plural(m.stats.offers.length, 'пропозиція', 'пропозиції', 'пропозицій')} у наявності`
      : 'зараз немає в наявності';
    return `- [${m.material}](${url(`/material/${m.slug}/`)}): ${price}; продавці: ${m.brands.join(', ')}`;
  });
  const sellerLines = trackedCompanies.map(
    c => `- [${c.name}](${url(`/company/${c.id}/`)}): ${c.type === 'manufacturer' ? 'виробник' : 'магазин'}, ${c.city}`,
  );

  const colorLines = colorLandings.map(
    c =>
      `- [${colorHeading(c.material, c.color)}](${url(`/material/${c.materialSlug}/${c.slug}/`)}): від ${uah(c.stats.min)}/кг, ${plural(c.stats.offers.length, 'пропозиція', 'пропозиції', 'пропозицій')} у ${plural(c.stats.brands.length, 'продавця', 'продавців', 'продавців')}`,
  );
  const compareLines = comparisons.map(
    c => `- [${c.a} чи ${c.b}](${url(`/compare/${c.slug}/`)}): властивості, температури друку й актуальні ціни обох матеріалів`,
  );

  const body = `# 3D Філамент UA

> Незалежний каталог філаменту (пластику) для 3D-друку від українських виробників і магазинів: ціни, ціна за кілограм і наявність. Дані щодня збираються з сайтів продавців; каталог нічого не продає. Мова сайту — українська, ціни в гривнях (UAH).

Стан на ${dataDate}: ${plural(uaProducts.length, 'товар', 'товари', 'товарів')} українських брендів від ${plural(trackedCompanies.length, 'продавця', 'продавців', 'продавців')}, з них ${inStock} у наявності${importedNote}. Зведені ціни рахуються за котушками від 0,5 кг, що є в наявності. Цитуючи ціни, вказуйте цю дату — вони змінюються щодня.

## Основні сторінки

- [Каталог](${url('/')}): товари українських брендів з фільтрами за матеріалом, брендом, кольором, діаметром і вагою; імпортні бренди — за перемикачем «Показати імпортні бренди» (${url('/?origin=all')})
- [Ціни](${url('/prices/')}): зведена таблиця цін за матеріалами та продавцями
- [Магазини та виробники](${url('/shops/')}): довідник продавців із контактами
- [Про каталог](${url('/about/')}): джерела даних, методика розрахунку, обмеження
- [Дані каталогу в JSON](${url('/catalog.json')}): усі товари з продавцем, брендом, походженням бренду (origin: ua / imported), матеріалом, кольором, вагою, наявністю й ціною за кг; оновлюється щодня

## Ціни за матеріалами

${materialLines.join('\n')}

## Ціни за матеріалом і кольором

${colorLines.join('\n')}

## Порівняння матеріалів

${compareLines.join('\n')}

## Продавці з цінами в каталозі

${sellerLines.join('\n')}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
