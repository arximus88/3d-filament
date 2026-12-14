// Receives the "Виправити дані" form from filaments.borys.app/report/,
// checks Turnstile and mails the report to the owner.

interface Env {
  EMAIL: { send(message: Record<string, unknown>): Promise<{ messageId: string }> };
  TURNSTILE_SECRET: string;
  REPORT_TO: string;
}

const SITE = 'https://filaments.borys.app';
const FROM = { email: 'filaments@borys.app', name: '3D Філамент UA' };

// Keep in step with the options on src/pages/report.astro.
const REASONS: Record<string, string> = {
  price: 'Неправильна ціна',
  stock: 'Неправильна наявність',
  shop: 'Дані магазину',
  add: 'Додати магазин чи виробника',
  other: 'Інше',
};

const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const field = (form: FormData, name: string, max: number) =>
  String(form.get(name) ?? '').trim().slice(0, max);

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

async function turnstileOk(token: string, ip: string | null, secret: string) {
  if (!token) return false;
  const body = new FormData();
  body.set('secret', secret);
  body.set('response', token);
  if (ip) body.set('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  const out = (await res.json()) as { success?: boolean; hostname?: string };
  return out.success === true && out.hostname === new URL(SITE).hostname;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
    if (request.headers.get('origin') !== SITE) return json({ ok: false, error: 'origin' }, 403);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return json({ ok: false, error: 'form' }, 400);
    }

    // Honeypot: people never see this field, naive bots fill it.
    if (field(form, 'website', 200)) return json({ ok: true });

    const reason = REASONS[field(form, 'reason', 20)] ? field(form, 'reason', 20) : 'other';
    const page = field(form, 'page', 300);
    const message = field(form, 'message', 3000);
    const contact = field(form, 'contact', 200);
    if (message.length < 5) return json({ ok: false, error: 'message' }, 400);

    const ip = request.headers.get('cf-connecting-ip');
    if (!(await turnstileOk(field(form, 'cf-turnstile-response', 2048), ip, env.TURNSTILE_SECRET))) {
      return json({ ok: false, error: 'captcha' }, 403);
    }

    const pageUrl = page.startsWith('/') ? SITE + page : page;
    const replyTo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? contact : undefined;
    const rows: [string, string][] = [
      ['Причина', REASONS[reason]],
      ['Сторінка', pageUrl || '—'],
      ['Контакт', contact || '—'],
      ['Країна', request.headers.get('cf-ipcountry') ?? '—'],
    ];

    const text = `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${message}\n`;
    const html =
      `<table cellpadding="4" style="border-collapse:collapse;font:14px/1.4 sans-serif">` +
      rows.map(([k, v]) => `<tr><td style="color:#606873">${k}</td><td>${escapeHtml(v)}</td></tr>`).join('') +
      `</table><p style="font:15px/1.5 sans-serif;white-space:pre-wrap">${escapeHtml(message)}</p>`;

    try {
      await env.EMAIL.send({
        to: env.REPORT_TO,
        from: FROM,
        ...(replyTo ? { replyTo } : {}),
        subject: `[3D Філамент] ${REASONS[reason]}${page ? ` — ${page}` : ''}`,
        text,
        html,
      });
    } catch (err) {
      console.error('send failed', err);
      return json({ ok: false, error: 'send' }, 502);
    }
    return json({ ok: true });
  },
};
