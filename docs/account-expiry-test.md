# Account expiry on the shared test environment

The `expire-accounts` Edge Function runs every night (F18, rule 19, ADR-012). It queues a reminder email for students whose account expires within 7 days, and asks the Core API to delete the accounts that are due. `notify-subscribers` sends the email, so set that up first ([event-notifications-test.md](event-notifications-test.md)).

**Nothing is reminded or deleted until step 6.** Deleting an account can't be undone.

**Set up a verified email sender before step 6.** With Resend's test sender, reminders reach only the account owner's inbox. A reminder counts once it is queued, so other students would be deleted without having received it.

## Set up once

Merging to `main` applies the migration. Deploy `notify-subscribers` again before anything else: the version that is running doesn't know the new email.

1. **Internal secret.** On Render, open the Core API service and check that `INTERNAL_CALL_SECRET` exists. If not, add it with a new random value (`openssl rand -hex 32`) and redeploy. Without it, the API refuses every internal call.

2. **Database login.** In the Supabase SQL editor, create a login that has only the `expire_accounts` role. Keep the password out of chat, issues and the repository.

   ```sql
   create user expire_accounts_fn password '<long random password>' in role expire_accounts;
   ```

3. **Function secrets.** Set these under *Edge Functions → Secrets*:

   | Secret | Value |
   |---|---|
   | `EXPIRE_ACCOUNTS_DATABASE_URL` | The TLS session-pooler URL for `expire_accounts_fn` |
   | `EXPIRE_ACCOUNTS_SECRET` | A new random value, for the scheduler |
   | `INTERNAL_CALL_SECRET` | The same value as on Render |
   | `CORE_API_URL` | The API's address, for example `https://<service>.onrender.com`, with no path |

4. **Vault and deploy.**

   ```sql
   select vault.create_secret('<same value as EXPIRE_ACCOUNTS_SECRET>', 'expire_accounts_secret');
   ```

   ```
   npx supabase functions deploy notify-subscribers --project-ref <test-project-ref>
   npx supabase functions deploy expire-accounts --project-ref <test-project-ref>
   ```

5. **See who is affected first.** Everyone counted here is reminded on the first nights, at most 25 a run, and deleted a week later unless they change their departure date.

   ```sql
   select count(*) from core.v_account_expiry where expires_on <= current_date + 7;
   ```

6. **Schedule** it every night at 03:00 and 03:10 UTC. The first run wakes the Core API, which sleeps on the free test plan; the second deletes what the first could not. Running twice does nothing twice. Replace the project reference.

   ```sql
   select cron.schedule('expire-accounts', '0,10 3 * * *', $$
     select net.http_post(
       url := 'https://<test-project-ref>.supabase.co/functions/v1/expire-accounts',
       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
         'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'expire_accounts_secret')),
       body := '{}'::jsonb,
       timeout_milliseconds := 145000
     )
   $$);
   ```

## Check it

Use a test account of your own. Set its departure date to 25 days ago under **Edit my stay**, and run the `net.http_post(...)` statement once in the SQL editor.

- **Logs.** The JSON line with `"event":"expire-accounts"` has `reminded`, `expired`, `skipped` (the student changed their dates meanwhile) and `failed` (tried again on the next run). It has no personal data.
- **Email.** One email arrives with the deletion date. A second run sends nothing.
- **Extending.** Move the departure date to the future: the account is no longer due.

The Core API on the free test plan sleeps, and its first answer can take over a minute. The function waits 75 seconds. If that isn't enough, `failed` counts the account and the run 10 minutes later deletes it.

## Pause

`select cron.unschedule('expire-accounts');`. Reminders and accounts stay as they are. After a pause of any length, a student who wasn't reminded still gets 7 days.
