// /.well-known/ard.json — Agentic Resource Discovery manifest (ARD v0.91,
// https://agenticresourcediscovery.org/spec/): tells AI agents which
// machine-readable resources the site offers. Advertised from every page
// with <link rel="ard"> (BaseHead.astro). Lighthouse checks it under
// "Agentic browsing"; it validates the manifest, not the linked files.
//
// llms.txt is not listed: ARD reserves text/markdown for agent skills
// (Lighthouse wants profile="urn:air:agent-skills"), and agents find
// /llms.txt at its own well-known path anyway.

import type { APIRoute } from 'astro';
import { lastChecked } from '../../utils/catalog';

export const GET: APIRoute = ({ site }) => {
  const url = (path: string) => new URL(path, site).href;
  const publisher = site!.hostname;

  const manifest = {
    entries: [
      {
        identifier: `urn:air:${publisher}:filament-catalog`,
        displayName: '3D Філамент UA — ціни й наявність філаменту в Україні',
        type: 'application/json',
        url: url('/catalog.json'),
        description:
          'Every filament spool tracked by the catalog: seller, brand, material, colour, spool weight, diameter, stock, price per spool and per kg (UAH), refreshed daily from Ukrainian sellers.',
        representativeQueries: [
          'Де найдешевше купити чорний PETG філамент в Україні?',
          'Скільки коштує кілограм PLA в українських магазинах?',
          'Які українські виробники мають ABS у наявності?',
          'Cheapest PETG filament per kg in Ukraine',
        ],
        tags: ['3d-printing', 'filament', 'prices', 'ukraine'],
        updatedAt: lastChecked,
      },
    ],
  };

  return new Response(JSON.stringify(manifest, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
