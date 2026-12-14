import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The site's public origin. Everything that needs an absolute URL
// (canonical, sitemap, robots.txt, llms.txt, structured data) derives it
// from here, so moving to another domain is this one line.
const SITE = 'https://filaments.borys.app';

export default defineConfig({
  site: SITE,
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
