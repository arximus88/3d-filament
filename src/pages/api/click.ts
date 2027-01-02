// Counts visits we send to shops. src/scripts/clicks.ts posts here; the
// totals are read with `bun run clicks`. Only day, shop, link and the page
// the click came from are stored: nothing about the visitor.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import companies from '../../data/companies.json';
import { kyivDay, parseClick, shopHosts } from '../../utils/clicks';

export const prerender = false;

const hosts = shopHosts(companies);
const reply = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });

export const POST: APIRoute = async ({ request, url }) => {
  if (request.headers.get('origin') !== url.origin) return reply(403);
  // The address is only a rate-limit key here; it is not stored.
  const { success } = await env.CLICK_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? '' });
  if (!success) return reply(429);

  const click = parseClick(await request.text(), hosts);
  if (!click) return reply(400);
  await env.CLICKS.prepare(
    `INSERT INTO clicks (day, store, url, page, n) VALUES (?, ?, ?, ?, 1)
     ON CONFLICT (day, store, url, page) DO UPDATE SET n = n + 1`,
  ).bind(kyivDay(new Date()), click.store, click.url, click.page).run();
  return reply(204);
};

export const ALL: APIRoute = () => reply(405);
