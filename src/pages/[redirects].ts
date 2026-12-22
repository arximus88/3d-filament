// Файл _redirects для Workers static assets: Cloudflare віддає з нього
// справжній 301 ще до пошуку файлу, без HTML-сторінки з meta refresh.
// Генерується тут, а не лежить у public/, бо частина правил залежить від
// даних: сторінки з реєстру (src/data/landings.json), чий матеріал чи колір
// зник у всіх продавців, ведуть на найближчу живу сторінку.
import type { APIRoute } from 'astro';
import { landingRedirects } from '../utils/catalog';

// Єдиний шлях цього маршруту — /_redirects (файл із підкресленням не стає
// маршрутом, тому ім'я передається параметром).
export function getStaticPaths() {
  return [{ params: { redirects: '_redirects' } }];
}

const STATIC_RULES = [
  '# Після заміни головної на каталог старі посилання /catalog ведуть на головну.',
  '/catalog          /  301',
  '/catalog/*        /:splat  301',
  '# Другий запис того самого магазину; лишилася одна сторінка.',
  '/company/petg-3dbro/  /company/3d-bro/  301',
  '/company/petg-3dbro   /company/3d-bro/  301',
];

export const GET: APIRoute = () => {
  const landing = landingRedirects.flatMap(({ from, to }) => [
    // Обидві форми: зі слешем і без (htmlHandling додає слеш лише існуючим сторінкам).
    `${from} ${to} 301`,
    `${from.replace(/\/$/, '')} ${to} 301`,
  ]);
  const lines = [
    ...STATIC_RULES,
    ...(landing.length ? ['', '# Опубліковані сторінки, яких більше немає в жодного продавця (src/data/landings.json).', ...landing] : []),
  ];
  return new Response(`${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
