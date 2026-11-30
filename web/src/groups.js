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
