import assert from "node:assert/strict";
import postgres from "npm:postgres@3.4.5";
import { drain, remind } from "./worker.ts";

// These credentials belong only to the disposable CI service and its seeded fixtures.
const host = "127.0.0.1:" + (Deno.env.get("TEST_DB_PORT") ?? "5432");
Deno.test("event changes commit with their jobs; deliveries retry, deduplicate and stop", async () => {
  const db = postgres(`postgres://postgres:ci-only@${host}/postgres`, { max: 1 });
  const notifier = postgres(`postgres://ci_notifier:ci-only@${host}/postgres`, { max: 2 });
  const student = "00000000-0000-0000-0000-000000000104";
  const event = crypto.randomUUID();
  try {
    // The API tests share this database and may leave emails behind. This test counts only its own.
    await db`update core.outbox set status = 'SKIPPED' where status = 'PENDING'`;
    await db`
      insert into core.events (id, organiser_id, category_id, place_name, title, starts_at, ends_at, price, status)
      select ${event}, organiser_id, category_id, 'Fixture venue', 'Notification fixture', starts_at, ends_at, price, status
      from core.events where id = '00000000-0000-0000-0000-000000000401'`;
    await db`insert into core.subscriptions(user_id,event_id) values (${student},${event}) on conflict do nothing`;
    await db`update core.events set title = 'Fixture title', description = 'new description' where id = ${event}`;
    assert.equal((await db`select id from core.outbox where payload->>'eventId' = ${event}`).length, 0);

    await assert.rejects(db.begin(async (tx) => {
      await tx`set local role core_api`;
      await tx`update core.events set place_name = 'Rolled back' where id = ${event}`;
      throw new Error("rollback fixture");
    }), /rollback fixture/);
    assert.equal((await db`select id from core.outbox where payload->>'eventId' = ${event}`).length, 0);

    await db.begin(async (tx) => {
      await tx`set local role core_api`;
      await tx`update core.events set place_name = 'New venue' where id = ${event}`;
    });
    const jobs = await db`select * from core.outbox where payload->>'eventId' = ${event}`;
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].recipient_id, student);
    assert.equal(jobs[0].payload.v, 1);
    assert.equal(jobs[0].payload.place.startsWith("New venue"), true);
    assert.equal(JSON.stringify(jobs[0].payload).includes("@"), false);
    await assert.rejects(notifier`select * from core.users`, /permission denied/);

    // The provider accepted the first delivery but its reply was lost. Retry must reuse the same key.
    const delivered = new Set<string>();
    let calls = 0;
    const provider = async (id: string, email: string, _subject: string, text: string) => {
      assert.equal(email, "acceptance.student@uni-demo.pt");
      assert.match(text, /New venue/);
      assert.ok(text.includes(`Details: https://events.example/?event=${event}`), "the email links to the event page");
      delivered.add(id);
      calls++;
      if (calls === 1) throw new Error("lost response");
    };
    const site = "https://events.example";
    const first = await Promise.all([drain(notifier, provider, 25, undefined, site), drain(notifier, provider, 25, undefined, site)]);
    assert.equal(first.reduce((n, run) => n + run.retried, 0), 1);
    assert.equal(calls, 1);
    await db`update core.outbox set next_attempt_at = now() where status = 'PENDING'`;
    assert.equal((await drain(notifier, provider, 25, undefined, site)).sent, 1);
    assert.equal(delivered.size, 1);
    assert.equal(calls, 2);

    await db`update core.events set status = 'CANCELLED' where id = ${event}`;
    const failing = () => Promise.reject(new Error("test provider unavailable"));
    for (let i = 0; i < 3; i++) {
      await db`update core.outbox set next_attempt_at = now() where status = 'PENDING'`;
      const run = await drain(notifier, failing);
      assert.equal(i === 2 ? run.failed : run.retried, 1);
    }
    const [cancelled] = await db`select status, attempts from core.outbox
      where type = 'EVENT_CANCELLED' and payload->>'eventId' = ${event}`;
    assert.equal(cancelled.status, "FAILED");
    assert.equal(cancelled.attempts, 3);
    assert.equal((await drain(notifier, failing)).processed, 0);
  } finally {
    await Promise.all([db.end(), notifier.end()]);
  }
});

Deno.test("a student who moves up from a waitlist is emailed, and a cancellation also tells the waitlist", async () => {
  const db = postgres(`postgres://postgres:ci-only@${host}/postgres`, { max: 1 });
  const notifier = postgres(`postgres://ci_notifier:ci-only@${host}/postgres`, { max: 1 });
  const student = "00000000-0000-0000-0000-000000000104";
  const event = crypto.randomUUID();
  try {
    await db`
      insert into core.events (id, organiser_id, category_id, place_name, title, starts_at, ends_at, price, status, capacity)
      select ${event}, organiser_id, category_id, 'Fixture venue', 'Waitlist fixture', starts_at, ends_at, price, status, 1
      from core.events where id = '00000000-0000-0000-0000-000000000401'`;
    // Queued by the Core API (as core_api) when a place opens up.
    await db.begin(async (tx) => {
      await tx`set local role core_api`;
      await tx`insert into core.outbox (type, recipient_id, payload)
        values ('WAITLIST_PROMOTED', ${student}, ${tx.json({ v: 1, eventId: event, title: "Waitlist fixture" })})`;
    });
    const sent: { subject: string; text: string }[] = [];
    const provider = async (_id: string, _email: string, subject: string, text: string) => { sent.push({ subject, text }); };
    assert.equal((await drain(notifier, provider)).sent, 1);
    assert.equal(sent[0].subject, "Erasmus Events: a place opened up");
    assert.match(sent[0].text, /you're now going to Waitlist fixture/);

    await db`insert into core.waitlist (event_id, user_id) values (${event}, ${student})`;
    await db`update core.events set status = 'CANCELLED' where id = ${event}`;
    const [job] = await db`select recipient_id from core.outbox where type = 'EVENT_CANCELLED' and payload->>'eventId' = ${event}`;
    assert.equal(job.recipient_id, student);
  } finally {
    await Promise.all([db.end(), notifier.end()]);
  }
});

Deno.test("the expiry reminder says when the account is deleted and how to keep it", async () => {
  const db = postgres(`postgres://postgres:ci-only@${host}/postgres`, { max: 1 });
  const notifier = postgres(`postgres://ci_notifier:ci-only@${host}/postgres`, { max: 1 });
  try {
    await db`update core.outbox set status = 'SKIPPED' where status = 'PENDING'`;
    await db`insert into core.outbox (type, recipient_id, payload) values ('ACCOUNT_EXPIRING',
      '00000000-0000-0000-0000-000000000104', ${db.json({ v: 1, deleteAfter: "2027-01-05" })})`;
    const sent: { subject: string; text: string }[] = [];
    await drain(notifier, (_id, _email, subject, text) => { sent.push({ subject, text }); return Promise.resolve(); }, 25,
      undefined, "https://events.example");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].subject, "Erasmus Events: your account will be deleted soon");
    assert.match(sent[0].text, /deleted after 5 January 2027\./);
    assert.match(sent[0].text, /change your departure date\.\nhttps:\/\/events\.example$/);
  } finally {
    await Promise.all([db.end(), notifier.end()]);
  }
});

Deno.test("students are reminded once, the day before, if they joined earlier", async () => {
  const db = postgres(`postgres://postgres:ci-only@${host}/postgres`, { max: 1 });
  const notifier = postgres(`postgres://ci_notifier:ci-only@${host}/postgres`, { max: 2 });
  const [ana, ben, cleo, soon, later] = Array.from({ length: 5 }, () => crypto.randomUUID());
  const jobs = () => db`select recipient_id, payload from core.outbox where type = 'EVENT_REMINDER' order by created_at`;
  try {
    await db`update core.outbox set status = 'SKIPPED' where status = 'PENDING'`;
    for (const id of [ana, ben, cleo]) {
      await db`insert into core.users (id, name, school_email, password_hash, role, status)
        values (${id}, 'Synthetic', ${id + "@example.invalid"}, '!', 'STUDENT', ${id === cleo ? "SUSPENDED" : "ACTIVE"})`;
    }
    for (const [id, title, hours] of [[soon, "Hike", 20], [later, "Party", 30]] as const) {
      await db`
        insert into core.events (id, organiser_id, category_id, place_name, title, starts_at, ends_at, price, status)
        select ${id}, organiser_id, category_id, 'Main gate', ${title}, now() + ${hours} * interval '1 hour',
          now() + ${hours + 2} * interval '1 hour', 0, 'PUBLISHED'
        from core.events where id = '00000000-0000-0000-0000-000000000401'`;
    }
    // Ana joined both a week ago. Ben joined just now, so he knows. Cleo is suspended, and the demo account has no inbox.
    await db`insert into core.subscriptions (event_id, user_id, joined_at) values
      (${soon}, ${ana}, now() - interval '7 days'), (${later}, ${ana}, now() - interval '7 days'),
      (${soon}, ${ben}, now()), (${soon}, ${cleo}, now() - interval '7 days'),
      (${soon}, '00000000-0000-0000-0000-000000000104', now() - interval '7 days')`;

    // The notifier can only ask for the reminders, not read who goes where. Two runs at once don't remind twice.
    await assert.rejects(notifier`select * from core.subscriptions`, /permission denied/);
    const counts = await Promise.all([remind(notifier), remind(notifier)]);
    assert.equal(counts[0] + counts[1], 1);
    assert.equal(await remind(notifier), 0);
    assert.deepEqual((await jobs()).map((job) => job.recipient_id), [ana]);

    const sent: { subject: string; text: string }[] = [];
    await db`update core.outbox set payload = payload || '{"at": "2027-01-09T18:30:00Z"}' where type = 'EVENT_REMINDER'`;
    await drain(notifier, (_id, _email, subject, text) => { sent.push({ subject, text }); return Promise.resolve(); }, 25,
      undefined, "https://events.example");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].subject, "Erasmus Events: your event is coming up");
    assert.match(sent[0].text, /^Reminder: Hike starts on Saturday,? 9 January at 18:30, Main gate\.\n/);
    assert.ok(sent[0].text.endsWith(`\nDetails: https://events.example/?event=${soon}`));
    assert.doesNotMatch(sent[0].text, /New/);

    // Moved to another day: reminded again when that day comes.
    await db`update core.subscriptions set reminded_for = reminded_for - 3 where event_id = ${soon} and user_id = ${ana}`;
    assert.equal(await remind(notifier), 1);

    // At most 50 in 24 hours. The next ones wait until there is room.
    await db`insert into core.outbox (type, recipient_id, payload, status)
      select 'EVENT_REMINDER', ${ana}, '{"v": 1}', 'SKIPPED' from generate_series(1, 50)`;
    await db`update core.subscriptions set reminded_for = null where event_id = ${soon} and user_id = ${ana}`;
    assert.equal(await remind(notifier), 0);
  } finally {
    await db`delete from core.outbox where type = 'EVENT_REMINDER'`;
    await db`delete from core.subscriptions where event_id = any(${[soon, later]})`;
    await db`delete from core.events where id = any(${[soon, later]})`;
    await db`delete from core.users where id = any(${[ana, ben, cleo]})`;
    await Promise.all([db.end(), notifier.end()]);
  }
});
