// Category accent colours. Each pair has a strong colour for text and lines (≥ 4.5:1 on white and on its tint,
// WCAG 2.1 AA, NFR10) and a light tint for backgrounds.
const PALETTE = {
  coral: { strong: '#b23a26', tint: '#fde9e3' },
  blue: { strong: '#1d5ea8', tint: '#e2ecfa' },
  violet: { strong: '#6a3d9e', tint: '#efe7fa' },
  teal: { strong: '#0d6a61', tint: '#dbf2ee' },
  amber: { strong: '#8a5300', tint: '#fcefd6' },
  rose: { strong: '#a3305a', tint: '#fbe5ed' }
};
const KNOWN = { parties: 'coral', sports: 'blue', culture: 'violet', trips: 'teal', food: 'amber', music: 'rose' };
const ORDER = Object.keys(PALETTE);

/** The same category always gets the same colour; well-known ones get a fitting colour. */
export function categoryColours(category) {
  const name = (category?.name ?? '').toLowerCase();
  const key = KNOWN[name] ?? ORDER[[...(category?.id ?? name)].reduce((sum, c) => sum + c.charCodeAt(0), 0) % ORDER.length];
  return PALETTE[key];
}

/** CSS custom properties for an element that shows a category. */
export function accentStyle(category) {
  const { strong, tint } = categoryColours(category);
  return { '--accent': strong, '--accent-tint': tint };
}
