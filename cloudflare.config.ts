// The site is one Cloudflare Worker: the prerendered pages are its static
// assets, and the few on-demand routes (/api/*) run in the Worker.
// Deploy: Workers Builds runs `bun run build` and `bunx cf deploy --prebuilt`
// on every push to main (by hand: `bun run deploy`).
//
// Secrets are not in this file (the repo is public). Set them once with
// `bunx cf deploy --secrets-file <file>`; for `astro dev`, put them in
// `.dev.vars`:
//   TURNSTILE_SECRET  secret key of the "3D Filament report form" widget
//   REPORT_TO         where reports go; must be a verified Email Routing
//                     destination address on the account
import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'filaments',
    compatibilityDate: '2026-12-01',
    assets: {
      // /company/x → /company/x/, as on Pages.
      htmlHandling: 'auto-trailing-slash',
      // Unknown paths get dist/404.html with status 404, never the home page.
      notFoundHandling: '404-page',
      // The endpoints must reach the Worker, not the 404 page.
      runWorkerFirst: ['/api/*'],
    },
    env: {
      EMAIL: bindings.sendEmail({ allowedSenderAddresses: ['filaments@borys.app'] }),
      TURNSTILE_SECRET: bindings.secret(),
      REPORT_TO: bindings.secret(),
      // Shop-click counter (/api/click); schema in scripts/clicks.sql.
      CLICKS: bindings.d1({ id: 'e9e454f3-2b7f-4b1c-a2bb-bdb5a0c6a33a' }),
      CLICK_LIMIT: bindings.rateLimit({ namespace: '4201', simple: { limit: 30, period: 60 } }),
    },
    domains: ['filaments.borys.app'],
    // One public address only: no duplicate copy of the site on workers.dev.
    workersDev: false,
    observability: { enabled: true },
  },
});
