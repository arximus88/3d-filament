// What the shop-click counter stores. Kept apart from the endpoint so it can
// be tested without the Workers runtime.

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');

/** Hostname of every listed seller → its company id. */
export const shopHosts = (companies: { id: string; url: string }[]) =>
  new Map(companies.map(c => [host(c.url), c.id]));

/** The day in Ukraine, YYYY-MM-DD. */
export const kyivDay = (now: Date) => now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' });

export interface Click { store: string; url: string; page: string }

/** A click worth counting, or null: unknown shop, malformed or oversized input. */
export function parseClick(raw: string, hosts: Map<string, string>): Click | null {
  if (raw.length > 2000) return null;
  try {
    const { url, page } = JSON.parse(raw);
    if (typeof url !== 'string' || typeof page !== 'string' || url.length > 500) return null;
    const target = new URL(url);
    if (target.protocol !== 'https:' && target.protocol !== 'http:') return null;
    const store = hosts.get(host(url));
    if (!store) return null;
    target.hash = '';
    // Pages of this site only: a lowercase path, no query.
    return { store, url: target.href, page: /^\/[a-z0-9/-]{0,120}$/.test(page) ? page : '' };
  } catch {
    return null;
  }
}
