import assert from "node:assert/strict";
import postgres from "npm:postgres@3.4.5";
import { coreApi, run } from "./worker.ts";

// Runs in CI against the disposable PostgreSQL and the real Core API container. The worker uses ci_expirer, a login
// with only the expire_accounts role. Never run it against a shared database: it deletes the accounts that are due.
const host = "127.0.0.1:" + (Deno.env.get("TEST_DB_PORT") ?? "5432");
const api = Deno.env.get("TEST_API_URL") ?? "http://localhost:8080";
const secret = "ci-internal-ci-internal-ci-internal-1";

Deno.test("reminds 7 days before, deletes only after that, and follows a changed departure date", async () => {
  const db = postgres(`postgres://postgres:ci-only@${host}/postgres`, { max: 1 });
  const worker = postgres(`postgres://ci_expirer:ci-only@${host}/postgres`, { max: 1 });
  const ids: string[] = [];
  // A student whose stay ended this many days ago, today being the day in the pilot city.
  const student = async (daysAgo: number, role = "STUDENT", domain = "example.invalid") => {
    const id = crypto.randomUUID();
    ids.push(id);
    await db`insert into core.users (id, name, school_email, password_hash, role, status, arrival_date, departure_date)
      select ${id}, 'Expiry Fixture', ${id + "@" + domain}, '!', ${role}, 'ACTIVE', day - 200, day - ${daysAgo}::int
      from (select (now() at time zone 'Europe/Lisbon')::date as day) today`;
    return id;
  };
  const reminder = async (id: string) => (await db`
    select r.delete_after - (now() at time zone 'Europe/Lisbon')::date as days,
      (select count(*)::int from core.outbox o where o.recipient_id = r.user_id and o.type = 'ACCOUNT_EXPIRING') as emails
    from ai.expiry_reminders r where user_id = ${id}`)[0];
  const status = async (id: string) => (await db`select status from core.users where id = ${id}`)[0].status;
  // As if this many nights had passed since the reminder.
  const later = (id: string, days: number) => db`update core.users u set departure_date = departure_date - ${days}::int,
    arrival_date = arrival_date - ${days}::int where id = ${id}`.then(() => db`update ai.expiry_reminders
    set departure_date = departure_date - ${days}::int, delete_after = delete_after - ${days}::int where user_id = ${id}`);
  try {
    for (const table of ["core.users", "core.student_profiles", "core.outbox", "core.v_email_recipient"]) {
      await assert.rejects(worker`select * from ${worker(table)}`, /permission denied/);
    }
    // It may queue only its own kind of email.
    await assert.rejects(worker`insert into core.outbox (type, recipient_id, payload)
      values ('EVENT_CANCELLED', ${crypto.randomUUID()}, '{}')`, /row-level security/);

    const early = await student(22); // expires in 8 days
    const due = await student(23); // in 7 days
    const overdue = await student(100); // no reminder yet, for example because the job didn't run
    const organiser = await student(100, "ORGANISER");
    const demo = await student(100, "STUDENT", "uni-demo.pt");
    const calls: string[] = [];
    const record = (id: string) => { calls.push(id); return Promise.resolve(204); };
    await run(worker, record);
    await run(worker, record); // the same night again: nothing more happens
    assert.equal(await reminder(early), undefined);
    assert.deepEqual({ ...(await reminder(due)) }, { days: 7, emails: 1 });
    assert.deepEqual({ ...(await reminder(overdue)) }, { days: 7, emails: 1 });
    assert.equal(await reminder(organiser), undefined);
    assert.equal(await reminder(demo), undefined);
    const [email] = await db`select payload from core.outbox where recipient_id = ${due}`;
    assert.deepEqual(Object.keys(email.payload).sort(), ["deleteAfter", "v"]);

    // On the 30th day after departure the account still exists; it is deleted the night after.
    await later(due, 7);
    await run(worker, record);
    assert.ok(!calls.includes(due) && !calls.includes(overdue), "nobody is deleted before the date in the email");

    // Extending the stay cancels the expiry. The next one is announced again.
    const extended = await student(24);
    await run(worker, record);
    await db`update core.users set departure_date = departure_date + 60 where id = ${extended}`;
    await db`update ai.expiry_reminders set delete_after = delete_after - 60 where user_id = ${extended}`;
    await run(worker, record);
    assert.ok(!calls.includes(extended));
    await db`update core.users set departure_date = departure_date - 59 where id = ${extended}`;
    await run(worker, record);
    assert.deepEqual({ ...(await reminder(extended)) }, { days: 7, emails: 2 });

    // The real endpoint: refuses a wrong secret and an account that isn't due, whatever the caller says.
    await later(due, 1);
    assert.equal(await coreApi(api, "x".repeat(secret.length))(due), 401);
    assert.equal(await coreApi(api, secret)(overdue), 409);
    assert.equal(await coreApi(api, secret)(organiser), 409);
    assert.equal(await status(due), "ACTIVE");
    const counts = await run(worker, coreApi(api, secret));
    assert.ok(counts.expired >= 1);
    assert.equal(counts.failed, 0);
    const [deleted] = await db`select * from core.users where id = ${due}`;
    assert.equal(deleted.status, "DELETED");
    assert.equal(deleted.name, "Deleted user");
    assert.ok(!deleted.school_email.includes("example.invalid"));
    assert.equal(deleted.departure_date, null);
    assert.equal(await reminder(due), undefined);
    for (const id of [early, overdue, extended, organiser, demo]) assert.equal(await status(id), "ACTIVE");
    assert.equal(await coreApi(api, secret)(due), 204); // again: nothing left to do

    // One failure doesn't stop the others.
    const first = await student(100);
    const second = await student(100);
    await run(worker, record);
    await later(first, 8);
    await later(second, 8);
    const down = await run(worker, () => Promise.reject(new Error("the Core API is down")));
    assert.equal(down.failed, 2);
  } finally {
    // The notification worker must not send these, and the next run must not find them.
    await db`delete from core.outbox where recipient_id = any(${ids})`;
    await db`delete from ai.expiry_reminders where user_id = any(${ids})`;
    await db`delete from core.users where id = any(${ids})`;
    await Promise.all([db.end(), worker.end()]);
  }
});
