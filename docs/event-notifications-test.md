# Event-change email on the shared test environment

Apply the event-notification migration before deploying the worker. PostgreSQL enqueues one versioned job per subscriber when the event's time or place changes or the organiser cancels it. The event edit and all jobs share one transaction. The API never needs the notifier credential.

1. In Supabase, create a dedicated database login with membership in `notify_subscribers`. Use its TLS session-pooler URL for the function secret `NOTIFIER_DATABASE_URL`.
2. In Edge Function secrets, set `RESEND_API_KEY`, `NOTIFICATION_EMAIL_FROM` (a verified sender), and a generated random `NOTIFIER_SECRET`. Keep the scheduler's copy of that last value in Supabase Vault as `notifier_secret`.
3. Deploy from the repository with `supabase functions deploy notify-subscribers --project-ref <test-project-ref>`. The function checks its dedicated bearer secret on every request.
4. In Supabase Cron, enable the Cron and HTTP extensions and schedule the SQL below every minute. Replace the project reference in the URL. Vault supplies the bearer at execution time.

```sql
select net.http_post(
    url := 'https://<test-project-ref>.supabase.co/functions/v1/notify-subscribers',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
        'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'notifier_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
);
```

5. Subscribe with a consenting test inbox, then change the event's place. Check for one email with the new place within five minutes. Save the run ID, elapsed time and outbox status as review evidence.

Each invocation logs counts for processed, sent, retried, failed and skipped jobs. A lease lasts one minute. Concurrent runs skip claimed jobs. Resend gets the job UUID as its idempotency key. After three attempts, or when the provider's deduplication window is nearly over, an uncertain job becomes `FAILED`. Check provider delivery history before any manual retry. A deactivated recipient is skipped.

**Event reminders (F30).** After the migration `20261230000400_event_reminders.sql`, deploy the function again as in step 3. It needs no new secret or schedule: each run first queues the reminders that are due, and `reminders` in the log line says how many. To check it, join an event with a consenting test inbox and, in the SQL editor, set `joined_at` of that subscription to two days ago and the event's start to 20 hours from now. Changing the start also sends the "event updated" email. With Resend's test sender, only the account owner's inbox gets them.

To pause delivery, disable the Cron job. Pending rows remain in PostgreSQL. Rolling back the app can leave the additive schema in place.

In Edge Function logs, match the response's `runId` to the JSON record for `notify-subscribers`. Each authenticated run that enters the worker records its elapsed milliseconds, status and delivery counters, including partial progress when a database call fails. Record those fields with the deployed commit for #79. For #41 also record the inbox arrival time relative to the edit and the number of emails received. Use counts and timestamps for review evidence and keep addresses, provider payloads and signed links private.
