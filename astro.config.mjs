import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';

// The site's public origin. Everything that needs an absolute URL
// (canonical, sitemap, robots.txt, llms.txt, structured data) derives it
// from here, so moving to another domain is this one line.
const SITE = 'https://filaments.borys.app';

// Дата останнього скрейпу: products.json.lastChecked.
const DATA_DATE = JSON.parse(readFileSync(new URL('./src/data/products.json', import.meta.url), 'utf8')).lastChecked;
// Сторінки з цінами: головна, /prices/, магазини, компанії, матеріали,
// кольори й порівняння.
const PRICE_PAGES = [/^\/$/, /^\/prices\/$/, /^\/shops\/$/, /^\/company\//, /^\/material\//, /^\/compare\//];

export default defineConfig({
  site: SITE,
  // Deployed as a Cloudflare Worker (cloudflare.config.ts). Every page is
  // still prerendered; only routes with `export const prerender = false`
  // (the report form's /api/report) run in the Worker.
  adapter: cloudflare({
    // No astro:assets images on the site, so no Images binding.
    imageService: 'passthrough',
  }),
  // No sessions either, so no KV namespace gets provisioned.
  session: false,
  // The CSS is small (≈ 6 KiB compressed per page), so inline it: two
  // render-blocking stylesheet requests cost more than the bytes do.
  build: { inlineStylesheets: 'always' },
  integrations: [
    sitemap({
      // The report form is noindex; /imported-cards/ is a fragment of the home page.
      filter: (page) => !page.endsWith('/report/') && !page.endsWith('/imported-cards/'),
      // lastmod — дата зібраних цін, і лише для сторінок, які з них
      // будуються. Статичні сторінки (/about/) lastmod не отримують: дата
      // деплою нічого не каже про їхній зміст.
      serialize(item) {
        const { pathname } = new URL(item.url);
        if (PRICE_PAGES.some((re) => re.test(pathname))) item.lastmod = DATA_DATE;
        else delete item.lastmod;
        return item;
      },
    }),
  ],
});
