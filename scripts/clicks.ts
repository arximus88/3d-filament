// How many visitors we sent to shops:  bun run clicks [days=30]
import config from '../cloudflare.config';
import companies from '../src/data/companies.json';
import data from '../src/data/products.json';
import { kyivDay } from '../src/utils/clicks';

const days = Number(process.argv[2] ?? 30);
if (!Number.isInteger(days) || days < 1) throw new Error('usage: bun run clicks [days]');
const since = kyivDay(new Date(Date.now() - (days - 1) * 86_400_000));
const id = (config as any).worker.env.CLICKS.id as string;

async function query(sql: string): Promise<any[]> {
  const proc = Bun.spawn(['bunx', 'cf', 'd1', 'query', id, '--sql', sql], { stdout: 'pipe', stderr: 'pipe' });
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  const json = out.slice(out.search(/^[[{]/m));
  if (code !== 0) throw new Error(err || out);
  const body = JSON.parse(json);
  return (Array.isArray(body) ? body[0] : body).results;
}

const where = `WHERE day >= '${since}'`;
const [stores, links, pages] = await Promise.all([
  query(`SELECT store, SUM(n) AS n FROM clicks ${where} GROUP BY store ORDER BY n DESC`),
  query(`SELECT store, url, SUM(n) AS n FROM clicks ${where} GROUP BY store, url ORDER BY n DESC LIMIT 15`),
  query(`SELECT page, SUM(n) AS n FROM clicks ${where} GROUP BY page ORDER BY n DESC LIMIT 10`),
]);

const shop = new Map(companies.map(c => [c.id, c.name]));
const product = new Map(data.products.map(p => [p.url, p.name]));
const print = (title: string, rows: [number, string][]) =>
  console.log(`\n${title}\n${rows.map(([n, text]) => `${String(n).padStart(5)}  ${text}`).join('\n') || '    —'}`);

console.log(`Переходи до магазинів з ${since}: ${stores.reduce((sum, r) => sum + r.n, 0)}`);
print('Магазини', stores.map(r => [r.n, shop.get(r.store) ?? r.store]));
print('Товари й посилання', links.map(r => [r.n, `${shop.get(r.store) ?? r.store}: ${product.get(r.url) ?? r.url}`]));
print('З яких сторінок', pages.map(r => [r.n, r.page || '(невідомо)']));
