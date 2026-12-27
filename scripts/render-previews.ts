// Renders the missing filament samples into public/previews/ with Slicenv's
// own renderer (its `catalog_shots` example). Run by hand on a machine with a
// GPU and ImageMagick, not in CI:
//
//   bun run previews          only the samples that are missing
//   bun run previews --all    everything again, after the renderer changed
//   bun run previews --only translucent   one preset again, the rest untouched
//
// SLICENV_DIR — the Slicenv checkout (default ~/Projects/personal-projects/slicenv).
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { isImported, allProducts } from '../src/utils/catalog';
import { previewKey } from '../src/utils/previewKey';

const slicenv = process.env.SLICENV_DIR ?? join(homedir(), 'Projects/personal-projects/slicenv');
// Its own target dir, so a build here never locks or grows Slicenv's.
const target = join(tmpdir(), 'slicenv-shots');
const out = join(import.meta.dir, '../public/previews');
mkdirSync(out, { recursive: true });

const wanted = new Set(allProducts.filter(p => !isImported(p)).map(previewKey).filter(k => k !== null));
const have = new Set(readdirSync(out).map(f => f.replace(/\.webp$/, '')));
const onlyAt = process.argv.indexOf('--only');
const only = onlyAt < 0 ? null : process.argv[onlyAt + 1];
if (only !== null && ![...wanted].some(k => k.startsWith(`${only}-`))) {
  throw new Error(`--only ${only}: no product uses this preset`);
}
const todo = [...wanted].filter(k => only !== null ? k.startsWith(`${only}-`) : process.argv.includes('--all') || !have.has(k));
console.log(`${wanted.size} samples needed, ${todo.length} to render`);

if (todo.length > 0) {
  await $`cargo build --release --locked -p viewer --example catalog_shots`.cwd(slicenv).env({ ...process.env, CARGO_TARGET_DIR: target });
  const tmp = mkdtempSync(join(tmpdir(), 'previews-'));
  const shots = todo.map(k => {
    const [preset, hex] = k.split('-');
    return `${preset}:#${hex}:${k}`;
  });
  await $`${join(target, 'release/examples/catalog_shots')} ${tmp} 960 ${shots}`.quiet();
  // The sample fills about half of the frame: crop to it and its shadow.
  await Promise.all(todo.map(k => $`magick ${join(tmp, `${k}.png`)} -crop 720x720+129+132 +repage -resize 640x640 -quality 82 ${join(out, `${k}.webp`)}`));
  rmSync(tmp, { recursive: true });
}

// The pages are built inside workerd, which can't list a folder: this can.
const files = readdirSync(out).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)).sort();
await Bun.write(join(import.meta.dir, '../src/data/previews.json'), `${JSON.stringify(files, null, 2)}\n`);
