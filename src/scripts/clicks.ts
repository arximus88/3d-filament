// Tell /api/click when a visitor leaves for a shop. The server decides which
// hosts are shops, so every outside link is reported except social networks.
// `__counted` is set in BaseHead: the live site only, and not for browsers
// that opted out at /#nocount.
const SOCIAL = /(^|\.)(t\.me|telegram\.me|instagram\.com|facebook\.com)$/;
// One count per link per page view: a double click is one visit to the shop.
const sent = new Set<string>();

function report(event: MouseEvent) {
  // Cards open the preview panel and cancel the click: no visit happened.
  if (event.defaultPrevented || event.button > 1) return;
  const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="http"]');
  if (!link || link.origin === location.origin || SOCIAL.test(link.hostname) || sent.has(link.href)) return;
  sent.add(link.href);
  navigator.sendBeacon('/api/click', JSON.stringify({ url: link.href, page: location.pathname }));
}

if ((window as { __counted?: boolean }).__counted) {
  // On window, so page handlers have had their chance to cancel.
  window.addEventListener('click', report);
  window.addEventListener('auxclick', report);
}
