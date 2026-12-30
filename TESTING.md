# Test strategy and evidence

Assignment §8.3 and Sprint 2 deliverable 10. Status: 29 November 2026.

The biggest risks are the business rules, the subscription data in PostgreSQL and the sign-up flow, so most tests are fast unit and API tests, backed by tests on a real PostgreSQL and a few browser tests. Every PR runs them all, and `main` only accepts a PR with green checks and one approval.

## What we test

| Type | Tests | What they cover |
|---|---|---|
| Unit | [`EventServiceTest`](core-api/src/test/java/pt/labdsof/events/coreapi/service/EventServiceTest.java), [`CategoryServiceTest`](core-api/src/test/java/pt/labdsof/events/coreapi/service/CategoryServiceTest.java) (23); web components in `web/src/*.test.jsx` (18) | Event rules (who creates, validation, subscribe once, cancelled/ended events, feed order and filters); category approval; join/leave/disabled button states, event list, sign-in errors |
| Integration | [`ApiTest`](core-api/src/test/java/pt/labdsof/events/coreapi/ApiTest.java), [`RegistrationApiTest`](core-api/src/test/java/pt/labdsof/events/coreapi/RegistrationApiTest.java), [`VerificationApiTest`](core-api/src/test/java/pt/labdsof/events/coreapi/VerificationApiTest.java), [`PostgresJourneyTest`](core-api/src/test/java/pt/labdsof/events/coreapi/PostgresJourneyTest.java) (24); SQL tests in [`supabase/tests`](supabase/tests) and [`scripts`](scripts) | The API over HTTP with security and PostgreSQL: login, roles, events, search, sign-up and email verification, organiser approval, two simultaneous joins give one subscription, database permissions |
| Contract | OpenAPI check in CI | The API's documented shape: auth scheme, public routes, error responses |
| End-to-end | [`web/tests/student.spec.js`](web/tests/student.spec.js) (2) | In a browser against the API on PostgreSQL: sign in, join an event (count + 1), reload, leave; expired session goes back to sign-in |
| Smoke | [`scripts/smoke.sh`](scripts/smoke.sh) (8 checks) | The built container and every deployment actually work |
| Resilience | [`verify-restart.sh`](scripts/verify-restart.sh), `PostgresHealthApiTest`, notification [`worker_test.ts`](supabase/functions/notify-subscribers/worker_test.ts) | Data survives an API restart; a lost database takes the API out of traffic; a failing email provider is retried without sending twice; account expiry ([`worker_test.ts`](supabase/functions/expire-accounts/worker_test.ts)) reminds once, waits 7 days and carries on when a call fails |
| Security | Auth tests above; Checkstyle, SpotBugs, ESLint, CodeQL, `npm audit`, Dependabot | `401`/`403` and roles; common code vulnerabilities and known-vulnerable dependencies |

## Evidence

- [CI/CD on `main`](https://github.com/teakminOh/erasmus-events-app/actions/runs/46298829106) (tests, analysis, container, smoke, restart, contract, deploy), with the `core-api-test-reports` and `core-api-openapi` artifacts
- [Web client on `main`](https://github.com/teakminOh/erasmus-events-app/actions/runs/46298829089); E2E on PostgreSQL in [PR #114](https://github.com/teakminOh/erasmus-events-app/actions/runs/46301265045/job/141466502081); component tests in [PR #115](https://github.com/teakminOh/erasmus-events-app/actions/runs/46303154332/job/141472414425)
- [CodeQL](https://github.com/teakminOh/erasmus-events-app/actions/runs/46298829105) and the repository Security tab
- Hosted restart check: [agent handoff](docs/agent-handoff.md)

## Not tested yet

| Area | Risk | Plan |
|---|---|---|
| AI recommendations (quality and fallback) | High | Sprint 3 evaluation set and provider-failure test (#50, #55, #56) |
| Performance and load | Medium | Sprint 3 load test of the feed and subscribe endpoints |
| Real email delivery, hosted Supabase Storage and cron | Medium | CI uses a fake provider and plain PostgreSQL; checked by hand on the test environment (#41, #79) |
| Screens not built yet (sign-up, mobility, organiser, moderator) | – | Tests added with each screen (#13, #14, #19, #22) |
| Accessibility; browsers other than Chromium | Medium / low | Sprint 3 accessibility review; more browsers if time allows |

## Running the tests

```bash
cd core-api && ./mvnw verify                   # unit + API tests, Checkstyle, SpotBugs (PostgreSQL tests need RUN_POSTGRES_TESTS=true)
cd web && npm ci && npm run lint && npm test   # lint + component tests
cd web && npm run build && npm run test:e2e    # browser tests, Core API on http://localhost:8080
scripts/smoke.sh http://localhost:8080
```
