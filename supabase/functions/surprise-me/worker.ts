import postgres from "npm:postgres@3.4.5";
import { type Candidate, type Pick, type Profile, rulePicks } from "./picks.ts";

type Database = ReturnType<typeof postgres>;

/** How one student's picks are chosen. #52 only has the rules; #53 adds the AI with these rules as fallback. */
export type Choose = (profile: Profile, events: Candidate[], now: Date) => Promise<{ picks: Pick[]; fallback: boolean }>;

export const ruleBased: Choose = (profile, events, now) =>
  Promise.resolve({ picks: rulePicks(profile, events, now), fallback: true });

export function emptyCounts() {
  return { students: 0, stored: 0, ai: 0, fallback: 0, empty: 0, failed: 0 };
}

/**
 * Recomputes "Surprise me" for every active student (ADR-007). Reads only the anonymised views the surprise_me
 * role can see, and replaces each student's picks in one transaction, so the Core API never sees a half update.
 */
export async function recompute(sql: Database, choose: Choose = ruleBased, counts = emptyCounts(), deadlineMs = 50_000) {
  const now = new Date();
  const deadline = Date.now() + deadlineMs;
  const events: Candidate[] = (await sql`
    select id::text, title, coalesce(description, '') as description, category_id::text, category_name, starts_at,
      (starts_at at time zone 'Europe/Lisbon')::date::text as local_date
    from core.v_active_events where starts_at > now()`)
    .map((r) => ({ id: r.id, title: r.title, description: r.description, categoryId: r.category_id,
      categoryName: r.category_name, startsAt: new Date(r.starts_at), localDate: r.local_date }));
  const profiles: Profile[] = (await sql`
    select student_id::text, departure_date::text, interests::text[], hidden_event_ids::text[],
      subscribed_category_counts
    from core.v_student_profile order by student_id`)
    .map((r) => ({ studentId: r.student_id, departureDate: r.departure_date, interests: r.interests ?? [],
      hiddenEventIds: r.hidden_event_ids ?? [], subscribedCategoryCounts: r.subscribed_category_counts ?? {} }));

  for (const profile of profiles) {
    if (Date.now() > deadline) break; // the next scheduled run continues; picks stay valid until then
    counts.students++;
    try {
      const { picks, fallback } = await choose(profile, events, now);
      await sql.begin(async (tx) => {
        await tx`delete from ai.recommendations where student_id = ${profile.studentId}`;
        for (const pick of picks) {
          await tx`insert into ai.recommendations (student_id, event_id, reason, fallback)
            values (${profile.studentId}, ${pick.eventId}, ${pick.reason}, ${fallback})`;
        }
      });
      counts.stored += picks.length;
      if (picks.length === 0) counts.empty++;
      else if (fallback) counts.fallback++;
      else counts.ai++;
    } catch {
      // Keep the student's previous picks and carry on with the others (06-responsible-ai.md).
      counts.failed++;
    }
  }
  return counts;
}
