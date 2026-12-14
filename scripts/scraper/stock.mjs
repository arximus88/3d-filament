// Per-company, per-material stock summary for the shop directory, derived
// from the scraped catalog instead of guessing from homepage text.

// "PLA" on a company card covers PLA, PLA+, PLA-CF…; TPU also covers the
// generic "FLEX" label some stores use.
function matches(productMaterial, companyMaterial) {
  if (productMaterial === companyMaterial) return true;
  if (companyMaterial === "TPU" && productMaterial === "FLEX") return true;
  return productMaterial.startsWith(companyMaterial) && /^[+-]/.test(productMaterial.slice(companyMaterial.length));
}

// The family a catalog material belongs to: "PLA-CF" → "PLA", "ABS+" → "ABS".
const family = (m) => m.replace(/[+].*$/, "").replace(/-.*$/, "");

/**
 * The company's hand-listed materials, then every other material family its
 * catalog has, most products first. The hand list can be stale (a shop adds
 * ASA and nobody edits companies.json); the catalog is checked daily.
 */
export function companyMaterials(listed, items) {
  const counts = new Map();
  for (const p of items) {
    if (!p.material || p.material === "?" || listed.some((m) => matches(p.material, m))) continue;
    const f = family(p.material);
    counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  return [...listed, ...[...counts].sort((a, b) => b[1] - a[1]).map(([m]) => m)];
}

/**
 * @param {Array<{ id: string, materials: string[] }>} companies
 * @param {Array<object>} products  canonical catalog records
 * @returns {Record<string, Record<string, string>>} companyId → material →
 *          "in" | "out" | "unknown" (in companyMaterials order), plus
 *          `checkedAt`. Companies without scraped products are omitted.
 */
export function deriveStock(companies, products) {
  const byStore = Map.groupBy(products, (p) => p.store);
  const out = {};
  for (const company of companies) {
    const items = byStore.get(company.id);
    if (!items?.length) continue;
    const entry = {};
    for (const material of companyMaterials(company.materials, items)) {
      const relevant = items.filter((p) => matches(p.material, material));
      if (relevant.some((p) => p.inStock === true)) entry[material] = "in";
      else if (relevant.length && relevant.every((p) => p.inStock === false)) entry[material] = "out";
      else entry[material] = "unknown";
    }
    entry.checkedAt = items.reduce((max, p) => (p.checkedAt > max ? p.checkedAt : max), "");
    out[company.id] = entry;
  }
  return out;
}
