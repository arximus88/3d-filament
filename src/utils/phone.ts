/** Icon id (in Icons.astro) of the Ukrainian mobile operator a number belongs to. */
export function operatorIcon(phone: string): string {
  const clean = phone.replace(/\D/g, '');
  if (clean.length >= 10) {
    const code = clean.slice(-10, -7);
    if (['067', '068', '096', '097', '098'].includes(code)) return '#icon-kyivstar';
    if (['050', '066', '095', '099'].includes(code)) return '#icon-vodafone';
    if (['063', '073', '093'].includes(code)) return '#icon-lifecell';
  }
  return '#icon-phone';
}

/** "+38 073 050-32-09, 067…" → individual numbers. */
export function splitPhones(phone?: string): string[] {
  return phone ? phone.split(',').map(p => p.trim()).filter(Boolean) : [];
}
