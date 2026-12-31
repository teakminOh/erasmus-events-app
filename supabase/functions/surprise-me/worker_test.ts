import assert from "node:assert/strict";
import postgres from "npm:postgres@3.4.5";
import { recompute } from "./worker.ts";

// Runs in CI against the disposable PostgreSQL with the demo data (3 events, one per category). The worker uses
// ci_surprise, a login with only the surprise_me role. Everything it stores is removed again at the end.
Deno.test("stores rule-based picks per student, respects hidden and reported events and replaces old picks", async () => {
  const db = postgres("postgres://postgres:ci-only@127.0.0.1:5432/postgres", { max: 1 });
  const worker = postgres("postgres://ci_surprise:ci-only@127.0.0.1:5432/postgres", { max: 1 });
  const student = "00000000-0000-0000-0000-000000000104"; // acceptance student: no interests or history
  const culture = "00000000-0000-0000-0000-000000000403";
  const started = new Date();
  const report = crypto.randomUUID();
  const picksOf = () => db`select event_id::text, reason, fallback from ai.recommendations
    where student_id = ${student} order by created_at, event_id`;
  try {
    await assert.rejects(worker`select * from core.users`, /permission denied/);

    // Upcoming events before the student's departure; earlier CI steps may have added some to the demo ones.
    const eligible = async () => Number((await db`
      select count(*) from core.v_active_events e
      where e.starts_at > now() and (e.starts_at at time zone 'Europe/Lisbon')::date <= (select departure_date
        from core.users where id = ${student})
        and not exists (select from core.hidden_events h where h.user_id = ${student} and h.event_id = e.id)`)[0].count);

    const first = await recompute(worker);
    assert.equal(first.failed, 0);
    const picks = await picksOf();
    assert.equal(picks.length, Math.min(5, await eligible()));
    assert.ok(picks.length >= 3, "the demo data has three upcoming events");
    assert.ok(picks.every((p) => p.fallback === true && p.reason.length > 10));

    // "Not interested" (rule 14): the hidden event is dropped on the next run, and the old picks are replaced.
    await db`insert into core.hidden_events (user_id, event_id) values (${student}, ${culture})`;
    await recompute(worker);
    const after = await picksOf();
    assert.equal(after.length, Math.min(5, await eligible()));
    assert.ok(!after.some((p) => p.event_id === culture));

    // F7 (#47, rule 11): an event with an open report is never picked, for any student.
    const reported = after[0].event_id;
    await db`insert into core.reports (id, reporter_id, event_id, reason)
      values (${report}, '00000000-0000-0000-0000-000000000101', ${reported}, 'FAKE')`;
    await recompute(worker);
    const withReport = await picksOf();
    assert.equal(withReport.length, Math.min(5, await eligible()));
    assert.ok(!withReport.some((p) => p.event_id === reported));
  } finally {
    await db`delete from core.reports where id = ${report}`;
    await db`delete from core.hidden_events where user_id = ${student} and event_id = ${culture}`;
    await db`delete from ai.recommendations where created_at >= ${started}`;
    await worker.end();
    await db.end();
  }
});
