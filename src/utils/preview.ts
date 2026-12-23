// Only keys that have a rendered file in public/previews/ reach the page. A
// new colour from the daily scrape simply has no render until `bun run
// previews` is run by hand (it needs a GPU); that also updates the list.
import rendered from '../data/previews.json';
import { isImported, type Product } from './catalog';
import { previewKey } from './previewKey';

const files = new Set<string>(rendered);

export function previewOf(p: Product): string | undefined {
  if (isImported(p)) return undefined;
  const key = previewKey(p);
  return key && files.has(key) ? key : undefined;
}
