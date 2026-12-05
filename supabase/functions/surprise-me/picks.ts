// "Surprise me" picks without AI (#52): the baseline, and the fallback when the AI fails (06-responsible-ai.md).
// Pure functions, so rule 13 and the exclusions can be tested without a database.

/** A row of core.v_student_profile: anonymised, no name or email. */
export type Profile = {
  studentId: string; // internal join key only, never sent to the AI provider
  departureDate: string; // YYYY-MM-DD
  interests: string[]; // category ids
  hiddenEventIds: string[];
  subscribedCategoryCounts: Record<string, number>; // empty when personalisation is off
};

/** A row of core.v_active_events, with the start date in the host city's time zone. */
export type Candidate = {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  categoryName: string;
  startsAt: Date;
  localDate: string; // YYYY-MM-DD in Europe/Lisbon, compared with the departure date
};

export type Pick = { eventId: string; reason: string };

export const MAX_PICKS = 5;

/**
 * Events a student may be shown: upcoming, not after their departure date and not hidden by them
 * (acceptance criteria of US-09, rules 11 and 14). Cancelled and ended events are already outside the view.
 */
export function eligible(profile: Profile, events: Candidate[], now: Date): Candidate[] {
  const hidden = new Set(profile.hiddenEventIds);
  return events.filter((e) => e.startsAt > now && e.localDate <= profile.departureDate && !hidden.has(e.id));
}

/**
 * Rule 13: categories the student is not interested in and has never subscribed to come first. After them, the
 * categories they have subscribed to least (fewest first, a chosen interest last within the same count).
 */
export function rankCategories(profile: Profile, categoryIds: string[]): { unexplored: string[]; rest: string[] } {
  const interested = new Set(profile.interests);
  const count = (id: string) => profile.subscribedCategoryCounts[id] ?? 0;
  const unique = [...new Set(categoryIds)];
  const unexplored = unique.filter((id) => !interested.has(id) && count(id) === 0);
  const rest = unique.filter((id) => !unexplored.includes(id))
    .sort((a, b) => count(a) - count(b) || Number(interested.has(a)) - Number(interested.has(b)));
  return { unexplored, rest };
}

/** Takes the soonest event of each category in turn, so the picks are spread over several categories. */
function roundRobin(categories: string[], byCategory: Map<string, Candidate[]>, max: number): Candidate[] {
  const chosen: Candidate[] = [];
  for (let round = 0; chosen.length < max; round++) {
    let added = false;
    for (const category of categories) {
      const event = byCategory.get(category)?.[round];
      if (event && chosen.length < max) {
        chosen.push(event);
        added = true;
      }
    }
    if (!added) break;
  }
  return chosen;
}

/**
 * The candidates for one student, best first: unexplored categories, then the least-subscribed ones. The AI (#53)
 * chooses among these too, so its picks also follow rule 13.
 */
export function candidatesFor(profile: Profile, events: Candidate[], now: Date, max = 20): Candidate[] {
  const open = eligible(profile, events, now).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const byCategory = new Map<string, Candidate[]>();
  for (const e of open) byCategory.set(e.categoryId, [...(byCategory.get(e.categoryId) ?? []), e]);
  const { unexplored, rest } = rankCategories(profile, [...byCategory.keys()]);
  const first = roundRobin(unexplored, byCategory, max);
  return first.length >= max ? first : [...first, ...roundRobin(rest, byCategory, max - first.length)];
}

/** A one-line reason a student can read (rule 12), based only on the category. */
export function ruleReason(profile: Profile, event: Candidate): string {
  const count = profile.subscribedCategoryCounts[event.categoryId] ?? 0;
  if (count === 0 && !profile.interests.includes(event.categoryId)) {
    return `Something new: you haven't tried a ${event.categoryName} event yet.`;
  }
  return count === 0
    ? `You like ${event.categoryName} but haven't joined one yet.`
    : `A change from your usual: you rarely go to ${event.categoryName} events.`;
}

/** Up to five rule-based picks, each with its reason. */
export function rulePicks(profile: Profile, events: Candidate[], now: Date): Pick[] {
  return candidatesFor(profile, events, now, MAX_PICKS).map((e) => ({ eventId: e.id, reason: ruleReason(profile, e) }));
}
