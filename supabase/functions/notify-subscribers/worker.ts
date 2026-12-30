import postgres from "npm:postgres@3.4.5";

type Database = ReturnType<typeof postgres>;
type Delivery = (id: string, recipient: string, subject: string, text: string) => Promise<void>;

type Job = {
  id: string;
  type: string;
  attempts: number;
  email: string | null;
  payload: { v: number; eventId?: string; title?: string; deleteAfter?: string; startsAt?: string; endsAt?: string; place?: string;
    at?: string; where?: string };
};

const longDate = (day: string) => new Date(day).toLocaleDateString("en-GB",
  { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// The pilot city's time, which is the time on the event's page.
const dayAndTime = (at: string) => new Date(at).toLocaleString("en-GB",
  { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Lisbon" });

// Subject and first line for each kind of job the Core API queues.
function message(job: Job): [string, string] {
  switch (job.type) {
    case "EVENT_CANCELLED":
      return ["Erasmus Events: event cancelled", `${job.payload.title} was cancelled.`];
    case "EVENT_CHANGED":
      return ["Erasmus Events: event updated", `${job.payload.title} changed.`];
    case "WAITLIST_PROMOTED": // F21: a place opened up and the student moved up from the waitlist
      return ["Erasmus Events: a place opened up", `A place opened up: you're now going to ${job.payload.title}.`];
    case "EVENT_REMINDER": // F30: the day before
      return ["Erasmus Events: your event is coming up",
        `Reminder: ${job.payload.title} starts on ${dayAndTime(job.payload.at!)}, ${job.payload.where}.\n`
        + 'Can\'t come any more? Open it and choose "Not going anymore", so someone else can take your place.'];
    case "ACCOUNT_EXPIRING": // F18: 7 days before the account is deleted (rule 19)
      return ["Erasmus Events: your account will be deleted soon",
        `Your stay has ended, so your account and personal data will be deleted after ${longDate(job.payload.deleteAfter!)}.\n`
        + 'Are you staying longer? Sign in before then, open "Edit my stay" and change your departure date.'];
    default:
      throw new Error("Unsupported job type");
  }
}

/** F30: queues an email for everyone whose event is about a day away. The database decides who, once for each event day. */
export async function remind(sql: Database): Promise<number> {
  const [{ queued }] = await sql`select core.queue_event_reminders() as queued`;
  return queued;
}

export function emptyCounts() {
  return { processed: 0, sent: 0, retried: 0, failed: 0, skipped: 0 };
}

// `site` is the student website (https origin); when set, each email links to the event page (#45).
export async function drain(sql: Database, deliver: Delivery, limit = 25, counts = emptyCounts(), site = "") {
  // A crashed final attempt or a retry beyond Resend's 24-hour deduplication window needs review.
  const abandoned = await sql`
    update core.outbox set status = 'FAILED', processed_at = now()
    where status = 'PENDING' and next_attempt_at <= now()
      and (attempts >= 3 or first_attempt_at < now() - interval '23 hours')
    returning id`;
  counts.failed += abandoned.length;
  counts.processed += abandoned.length;

  const deadline = Date.now() + 40_000;
  for (let index = 0; index < limit && Date.now() < deadline; index++) {
    // Commit the lease before calling the provider. Concurrent invocations skip locked work.
    const [job] = await sql<Job[]>`
      with due as (
        select id from core.outbox where status = 'PENDING' and next_attempt_at <= now()
          and attempts < 3 and (first_attempt_at is null or first_attempt_at >= now() - interval '23 hours')
        order by next_attempt_at, id limit 1 for update skip locked
      ), claimed as (
        update core.outbox o set attempts = attempts + 1, next_attempt_at = now() + interval '1 minute',
          first_attempt_at = coalesce(first_attempt_at, now())
        from due where o.id = due.id returning o.*
      )
      select c.id, c.type, c.attempts, c.payload, r.email
      from claimed c left join core.v_email_recipient r on r.user_id = c.recipient_id`;
    if (!job) break;
    counts.processed++;

    let status: "SENT" | "FAILED" | "PENDING" | "SKIPPED";
    if (!job.email) {
      status = "SKIPPED";
    } else {
      try {
        if (job.payload.v !== 1) throw new Error("Unsupported payload");
        const [subject, opening] = message(job);
        const lines = [opening];
        if (job.payload.startsAt) lines.push(`New time: ${job.payload.startsAt} to ${job.payload.endsAt}`);
        if (job.payload.place) lines.push(`New place: ${job.payload.place}`);
        if (site && job.payload.eventId) lines.push(`Details: ${site}/?event=${encodeURIComponent(job.payload.eventId)}`);
        if (site && job.type === "ACCOUNT_EXPIRING") lines.push(site);
        await deliver(job.id, job.email, subject, lines.join("\n"));
        status = "SENT";
      } catch {
        status = job.attempts >= 3 ? "FAILED" : "PENDING";
      }
    }
    const updated = await sql`
      update core.outbox set status = ${status},
        processed_at = case when ${status}::text = 'PENDING' then null else now() end
      where id = ${job.id} and attempts = ${job.attempts} and status = 'PENDING' returning id`;
    if (!updated.length) continue;
    if (status === "SENT") counts.sent++;
    else if (status === "SKIPPED") counts.skipped++;
    else if (status === "FAILED") counts.failed++;
    else counts.retried++;
  }
  return counts;
}
