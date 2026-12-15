// The site is one Cloudflare Worker: the prerendered pages are its static
// assets, and the few on-demand routes (/api/report) run in the Worker.
// Build and deploy: `bun run build && bunx cf deploy`.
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
      // The form endpoint must reach the Worker, not the 404 page.
      runWorkerFirst: ['/api/*'],
    },
    env: {
      EMAIL: bindings.sendEmail({ allowedSenderAddresses: ['filaments@borys.app'] }),
      TURNSTILE_SECRET: bindings.secret(),
      REPORT_TO: bindings.secret(),
    },
    observability: { enabled: true },
  },
});
