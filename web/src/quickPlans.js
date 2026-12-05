// "Ask people to meet you" (F25): one tap fills in a new plan, so a newcomer only has to add the place.
// The categories are the Erasmus ones from migration 20261203000100, with fixed ids.
const category = n => ({ id: `6a0c1f2e-0001-4c5e-9b1a-00000000000${n}` });
const WEEKEND_TRIP = category(1), HIKE = category(2), LANGUAGE = category(3), FOOD = category(4), STUDY = category(5);

function at(base, daysAhead, hour) {
  const d = new Date(base);
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return d;
}
const tomorrow = (now, hour) => at(now, 1, hour);
// The coming Saturday; on a Saturday, the next one.
const saturday = (now, hour) => at(now, (6 - now.getDay() + 7) % 7 || 7, hour);
// Two hours from now, on the next half hour.
function soon(now) {
  const d = new Date(now.getTime() + 2 * 3600_000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return d;
}

export const QUICK_PLANS = [
  { key: 'coffee', label: 'Coffee or a drink', emoji: '☕', title: 'Coffee or a drink, anyone?', category: FOOD,
    start: soon, hours: 2 },
  { key: 'language', label: 'Language exchange', emoji: '🗣', title: 'Language exchange', category: LANGUAGE,
    start: now => tomorrow(now, 18), hours: 2 },
  { key: 'hike', label: 'Hike this weekend', emoji: '🥾', title: 'Hike this weekend', category: HIKE,
    start: now => saturday(now, 9), hours: 6 },
  { key: 'trip', label: 'Weekend trip', emoji: '🚗', title: 'Weekend trip', category: WEEKEND_TRIP,
    start: now => saturday(now, 8), hours: 36 },
  { key: 'study', label: 'Study together', emoji: '📚', title: 'Study together', category: STUDY,
    start: now => tomorrow(now, 15), hours: 2 }
];

/** The values a quick plan puts in the new-plan form: four places, so it stays a small group. */
export function fromQuickPlan(plan, now = new Date()) {
  const startsAt = plan.start(now);
  return {
    title: plan.title,
    category: plan.category,
    startsAt: startsAt.toISOString(),
    endsAt: new Date(startsAt.getTime() + plan.hours * 3600_000).toISOString(),
    capacity: 4
  };
}
