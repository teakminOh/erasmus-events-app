/**
 * Groups the date-ordered feed by category (F4, #31). Sections come in the order of their soonest event,
 * and each section keeps its events soonest first. Categories without events have no section.
 */
export function groupByCategory(items) {
  const sections = new Map();
  for (const item of items) {
    const key = item.category.id;
    if (!sections.has(key)) sections.set(key, { id: key, name: item.category.name, items: [] });
    sections.get(key).items.push(item);
  }
  return [...sections.values()];
}

const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/** Groups the date-ordered feed by day, "Today" and "Tomorrow" first, so a student sees what's on soon. */
export function groupByDay(items, now = new Date()) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const sections = new Map();
  for (const item of items) {
    const start = new Date(item.startsAt);
    const key = new Date(start).setHours(0, 0, 0, 0);
    const days = Math.round((key - today) / 86_400_000);
    const name = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : dayName.format(start);
    if (!sections.has(key)) sections.set(key, { id: String(key), name, items: [] });
    sections.get(key).items.push(item);
  }
  return [...sections.values()];
}
