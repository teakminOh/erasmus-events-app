import postgres from "npm:postgres@3.4.5";

type Database = ReturnType<typeof postgres>;
/** Asks the Core API to delete one account and returns the HTTP status. */
export type Expire = (userId: string) => Promise<number>;

/** The email provider's daily limit is shared with sign-up. The rest are reminded, and so deleted, a night later. */
export const REMINDERS_PER_RUN = 50;

export function emptyCounts() {
  return { reminded: 0, expired: 0, skipped: 0, failed: 0 };
}

/**
 * Rule 19: queues the reminder for students whose account expires within 7 days, then has the Core API delete the
 * accounts that are due (ADR-012). Running it twice does nothing more. What fails is tried again the next night.
 */
export async function run(sql: Database, expire: Expire, counts = emptyCounts(), deadlineMs = 60_000) {
  // One statement, so a reminder is never recorded without its email being queued, or the other way round.
  // Someone reminded late still gets the full 7 days.
  const queued = await sql`
    with today as (select (now() at time zone 'Europe/Lisbon')::date as day), due as (
      insert into ai.expiry_reminders as old (user_id, departure_date, delete_after)
      select e.user_id, e.departure_date, greatest(e.expires_on, today.day + 7)
      from core.v_account_expiry e cross join today
      where e.expires_on <= today.day + 7 and not exists (
        select from ai.expiry_reminders r where r.user_id = e.user_id and r.departure_date = e.departure_date)
      order by e.expires_on, e.user_id limit ${REMINDERS_PER_RUN}
      on conflict (user_id) do update set departure_date = excluded.departure_date,
        delete_after = excluded.delete_after, created_at = now()
        where old.departure_date <> excluded.departure_date
      returning user_id, delete_after
    )
    insert into core.outbox (type, recipient_id, payload)
    select 'ACCOUNT_EXPIRING', user_id, jsonb_build_object('v', 1, 'deleteAfter', delete_after) from due`;
  counts.reminded = queued.count;

  const deadline = Date.now() + deadlineMs;
  for (const { user_id } of await sql`select user_id::text from ai.v_expired_accounts order by user_id`) {
    if (Date.now() > deadline) break;
    const status = await expire(user_id).catch(() => 0);
    if (status === 204) counts.expired++;
    else if (status === 409) counts.skipped++; // the student changed their dates meanwhile
    else counts.failed++;
  }
  return counts;
}

/** The internal endpoint of the Core API. The first call may have to wait for a sleeping test service (ADR-018). */
export function coreApi(url: string, secret: string): Expire {
  return async (userId) => {
    const response = await fetch(`${url}/internal/accounts/${userId}/expire`, {
      method: "POST",
      headers: { Authorization: "Bearer " + secret },
      signal: AbortSignal.timeout(75_000),
    });
    await response.body?.cancel();
    return response.status;
  };
}
