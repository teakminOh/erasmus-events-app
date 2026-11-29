# Test database setup

CI applies the versioned migrations to disposable PostgreSQL, runs the API with the restricted database role, and verifies the same subscription across a container restart. The default local API still runs in memory.

1. Create a free Supabase test project in the EU. Use its PostgreSQL **session pooler** connection details and SSL. In the GitHub `test` environment, set `MIGRATION_DATABASE_URL` to the migration-owner PostgreSQL URL. Keep it in the environment secret store.
2. After this change merges, run CI/CD for `main` and `test`. Confirm **Apply database migrations before deploy** passes. The additive migration creates the private `core` schema and restricted `core_api` group.
3. In Supabase, provision a separate LOGIN role with a generated password and membership in `core_api`. Keep `core` outside the exposed Data API schemas. On Render set `DB_JDBC_URL` to the session pooler JDBC URL with `sslmode=require`, `DB_USERNAME` to that login (including the pooler's project suffix), and `DB_PASSWORD` to its secret. Set `SPRING_PROFILES_ACTIVE=prod,postgres,demo` on the **test** service. Use the demo profile only with synthetic test data. Changes made in the old in-memory test service are ephemeral; this switch starts with fresh demo data.
4. Deploy test again. The test-only fixtures are inserted once in one transaction. Run the eight smoke checks. For the separate browser restart check, sign in as `acceptance.student@uni-demo.pt` using the test demo password from the walking-skeleton runbook. Use an upcoming event; an organiser can create new events as the original fixtures age.
5. Roll back by redeploying the previous compatible app image and restoring the previous profile if required. Preserve the database and migration history. Returning to memory stops serving the persisted rows until the PostgreSQL profile is enabled again.

### Student verification email

On the Render test API, set `STUDENT_WEB_ORIGIN` to the HTTPS origin of the Vercel student site, `VERIFICATION_EMAIL_FROM` to a sender authorised by Resend, and `RESEND_API_KEY` to the sending key. Use Render's environment settings for secrets. New registration requires the PostgreSQL profile. A missing or unavailable mail provider returns HTTP 503 and rolls back the token change. Existing student logins remain available.

The email opens `/#verify-email=<token>` on the student website. The frontend reads the fragment, removes it from browser history and submits the token to `POST /api/v1/auth/verify-email` when the student confirms. Tokens expire after 30 minutes. A resend becomes available after one minute and replaces the previous token. CI exercises the flow with disposable PostgreSQL and a fake email sender. Hosted acceptance requires a real ISEP inbox and the verification screen from #13.
