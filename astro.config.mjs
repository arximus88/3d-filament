import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';

// The site's public origin. Everything that needs an absolute URL
// (canonical, sitemap, robots.txt, llms.txt, structured data) derives it
// from here, so moving to another domain is this one line.
const SITE = 'https://filaments.borys.app';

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
      // Every page is rebuilt from fresh data on each deploy.
      lastmod: new Date(),
      // The report form is noindex, so it stays out of the sitemap too.
      filter: (page) => !page.endsWith('/report/'),
    }),
  ],
});
