// Adds today's qualifying landing pages (material, colour, comparison) to
// src/data/landings.json. The registry only grows: a page that has been
// published once keeps being built after stock drops below the threshold,
// and turns into a 301 only when no seller lists it at all
// (see buildLandings in src/utils/catalog.ts). Run by the daily scrape.
//
//   bun scripts/update-landings.ts
import { publishedPaths, qualifyingPaths, uaProducts } from '../src/utils/catalog';

const file = new URL('../src/data/landings.json', import.meta.url);
const added = qualifyingPaths(uaProducts).filter(p => !publishedPaths.includes(p));
if (added.length === 0) {
  console.log(`landings: без змін (${publishedPaths.length} шляхів)`);
} else {
  const paths = [...new Set([...publishedPaths, ...added])].sort();
  await Bun.write(file, `${JSON.stringify({ paths }, null, 2)}\n`);
  console.log(`landings: +${added.length} → ${paths.length} шляхів\n${added.map(p => `  ${p}`).join('\n')}`);
}
