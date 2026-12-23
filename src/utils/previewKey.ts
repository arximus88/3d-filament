// Which rendered sample a product gets: "<Slicenv preset>-<hex>".
// Shops give only a colour name, so the shade comes from our own table and the
// finish from words in the name. When either would be a guess the product gets
// no render (null) and the panel shows the shop photo alone.
import { colorHex } from './colorHex';

interface Named {
  material: string;
  color: string | null;
  name: string | null;
}

// Two or more colours, or an effect one flat colour can't show.
const NO_RENDER = /дуокол|двокол|мультик|хамелеон|градієнт|перехідн|неон|neon|флуоресц|хромний|флок|чорне золото|conductive|антипірен/u;

// First match wins: a fibre or an effect matters more than the base plastic.
const FINISHES: Array<[RegExp, string]> = [
  [/carbon|-cf(?![a-z])/u, 'cf'],
  [/glass fiber|-gf(?![a-z])/u, 'gf'],
  [/мармур|marble/u, 'marble'],
  [/glitter|гліт|блискіт|sparkle/u, 'sparkle'],
  [/люмін|фосфор|світиться|glow/u, 'glow'],
  [/дерев|wood/u, 'wood'],
  [/silk|шовк/u, 'silk'],
  [/прозор|безкольор|transparent|translucent/u, 'translucent'],
  [/матов|matte/u, 'matte'],
  [/металік|metallic|перлам|перлин|(^|[\s-])(золот(о|ий)|срібл|бронз|мідь|сталь)/u, 'metal'],
];

const BASE: Array<[RegExp, string]> = [
  [/^PLA/, 'basic'],
  [/^(PETG|PCTG|PET)/, 'petg'],
  [/^(TPU|TPE|FLEX)/, 'tpu'],
  [/^(ABS|mABS|ASA|HIPS|PC|PBT|PP)/, 'abs'],
  [/^Nylon/, 'pa'],
];

const UNKNOWN = colorHex(null);

export function previewKey(p: Named): string | null {
  const text = `${p.material} ${p.name ?? ''} ${p.color ?? ''}`.toLowerCase();
  if (NO_RENDER.test(text)) return null;
  const preset = FINISHES.find(([re]) => re.test(text))?.[1] ?? BASE.find(([re]) => re.test(p.material))?.[1];
  if (!preset) return null;
  let hex = colorHex(p.color);
  // Wood and carbon fibre are often sold without a colour name: their own.
  if (hex === UNKNOWN && preset === 'wood') hex = /темне/u.test(text) ? '#6b4a2e' : '#b98d5e';
  if (hex === UNKNOWN && preset === 'cf') hex = '#1a1a1a';
  if (hex === UNKNOWN || !hex.startsWith('#')) return null;
  return `${preset}-${hex.slice(1)}`;
}
