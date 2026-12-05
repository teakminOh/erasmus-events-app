# "Surprise me" on the shared test environment

The `surprise-me` Edge Function recomputes the picks for every active student and stores them in `ai.recommendations`. The Core API only reads the stored picks (`GET /api/v1/me/surprise-me`), so opening the tab never waits for the AI (ADR-007, BPMN 6).

The function reads only the anonymised views `core.v_student_profile` and `core.v_active_events`, as the database role `surprise_me`. It writes only `ai.recommendations`.

## Set up once

Apply the migrations first. CI runs `supabase db push` on every merge to `main`.

1. **Database login.** In the Supabase SQL editor, create a login that has only the `surprise_me` role. Choose a long random password and keep it out of chat, issues and the repository.

   ```sql
   create user surprise_me_fn password '<long random password>' in role surprise_me;
   ```

   Build its URL from the TLS **session pooler** URL in *Project Settings → Database*, using `surprise_me_fn` as the user.

2. **Function secrets.** Set these under *Edge Functions → Secrets*:

   | Secret | Value |
   |---|---|
   | `SURPRISE_ME_DATABASE_URL` | The pooler URL for `surprise_me_fn` from step 1 |
   | `SURPRISE_ME_SECRET` | A new random value, for example from `openssl rand -hex 32` |
   | `GEMINI_API_KEY` | The Gemini API key. Without it, the function stores rule-based picks only (`fallback = true`) |
   | `GEMINI_MODEL` | The Gemini model name, for example a Flash-Lite model (ADR-019). Optional: the function has a default |

3. **Vault.** Store the same `SURPRISE_ME_SECRET` value in Supabase Vault as `surprise_me_secret`, so the scheduler can send it.

   ```sql
   select vault.create_secret('<same value as SURPRISE_ME_SECRET>', 'surprise_me_secret');
   ```

4. **Deploy** from the repository root:

   ```
   npx supabase functions deploy surprise-me --project-ref <test-project-ref>
   ```

5. **Schedule** the function every 3 hours with pg_cron. Replace the project reference.

   ```sql
   select cron.schedule('surprise-me', '0 */3 * * *', $$
     select net.http_post(
       url := 'https://<test-project-ref>.supabase.co/functions/v1/surprise-me',
       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
         'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'surprise_me_secret')),
       body := '{}'::jsonb,
       timeout_milliseconds := 55000
     )
   $$);
   ```

## Run it now and check it

1. Run the `net.http_post(...)` statement above (without `cron.schedule`) once in the SQL editor.
2. Check the result:
   - **Logs.** In the Edge Function logs, find the JSON line with `"event":"surprise-me"`. Record `runId`, `durationMs`, `students`, `stored`, `ai`, `fallback`, `empty` and `failed`.
   - **Database.** `select fallback, count(*) from ai.recommendations group by fallback;`
   - **Website.** Sign in as a student and open **Surprise me**. You should see 3–5 events, each with a reason, labelled **AI suggestion** or **Picked by simple rules**.
3. **Fallback (degraded mode).** Set `GEMINI_MODEL` to a model that doesn't exist and run the function again. The log shows `fallback` > 0 and `ai` = 0, and the tab labels the picks **Picked by simple rules**. Afterwards, put the correct model back.

Keep evidence to run IDs, counters and timestamps. Never record keys, database URLs, prompts with student data, or provider payloads.

## Pause or roll back

- **Pause:** `select cron.unschedule('surprise-me');`. The stored picks stay readable until they become outdated: the Core API checks visibility again on every read.
- **Turn off the AI only:** delete `GEMINI_API_KEY`. The next run stores rule-based picks.
