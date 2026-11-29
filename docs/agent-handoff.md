# Sprint 2 handoff

## Organiser verification storage (#20)

The migration adds `core.verification_requests` and a private Supabase `id-cards` bucket. Use the request UUID as the object key. A pending request may have an assigned reviewer before the final decision. #21 owns the signed URLs, moderator checks, role change and deletion of the image after a decision.

Merge this migration after the earlier numbered Sprint 2 migrations through `20261128000500` have reached the shared database. CI exercises the privacy policies with disposable tables and synthetic records. After deployment, verify a signed upload and moderator-only read with a synthetic image when #21 is available.

## Last verified checkpoint · 28 November 2026

- [CI/CD run #2](https://github.com/teakminOh/erasmus-events-app/actions/runs/46153070411) deployed commit `7e3c919` from `main`. The Docker build, test deployment and eight live smoke checks passed. [Test API health](https://core-api-test-refs.onrender.com/actuator/health).
- [PR #1](https://github.com/teakminOh/erasmus-events-app/pull/1) merged the deployment evidence into `main` at `66768ed`. The walking skeleton serves seeded users and events from memory. Its data resets on restart.
- The first milestone covers a student signing in through a browser, finding an event, subscribing, and seeing the same subscription after an API restart. Supabase test and Vercel projects still need provisioning.

## Starting backlog

Teak approved the Sprint 2 goal: a verified organiser publishes an event, a student finds and subscribes to it, and an event change triggers a subscriber email. The sprint also includes a first AI recommendation with a non-AI fallback. Teak owns the first milestone (#3 and #4): persist subscriptions first, then connect the React client. Use free test resources and separate pull requests. Other contributors can take stories later.

| Issue | Acceptance and next action |
|---|---|
| [#2 Sprint kickoff](https://github.com/teakminOh/erasmus-events-app/issues/2) | At the next team meeting, record one thing to keep and one thing to improve from Sprint 1. Record other story owners as people take work. Arrange the organiser interviews described in [user research](03-user-research.md) when participants are available. Interview dates and retrospective feedback remain open. |
| [#3 Persistent subscriptions](https://github.com/teakminOh/erasmus-events-app/issues/3) | Implement the four store interfaces with PostgreSQL. Test against a real database, restart the API, and verify a student's subscription and count survive. |
| [#4 Student website](https://github.com/teakminOh/erasmus-events-app/issues/4) | Connect a React client to the existing login, events and subscription endpoints. Verify login, details, join, leave and expired-session handling. |

## Architecture and remaining work

### Implementation and acceptance

- [PostgreSQL CI at `9f60e08`](https://github.com/teakminOh/erasmus-events-app/actions/runs/46158833915) passed the unit/API suite, SQL migration, container smoke test and restart check. Two simultaneous joins produced one success and one duplicate rejection. The student signed in after restart, still saw exactly one subscription, and could unsubscribe.

- Teak owns issues #3 and #4. [Database PR #6](https://github.com/teakminOh/erasmus-events-app/pull/6) contains the SQL migration, PostgreSQL stores, deployment instructions and a real-database restart check. [Student website PR #7](https://github.com/teakminOh/erasmus-events-app/pull/7) contains the React client and Vercel setup. [Browser CI](https://github.com/teakminOh/erasmus-events-app/actions/runs/46158683010) passed login, event discovery, join, page reload, leave and expired-session handling against the Core API.
- **Next hosted checkpoint:** obtain teammate review, provision the free Supabase test project and follow `docs/postgres-test.md` in #6. Import the website in Vercel using `web/README.md` in #7. Configure the deployed origin on Render, then sign in with the dedicated acceptance student, subscribe, restart the test API and check the same count. Record the URLs, commit and result here after observing it.

React on Vercel calls the Spring Boot Core API on Render. The API owns authentication, event rules and the PostgreSQL `core` schema on Supabase. Supabase Edge Functions handle background work. The event change and each subscriber email job are saved in one transaction. Resend delivers email. Gemini powers the first recommendation with a non-AI fallback.

Use the [technical design](07-technical-design.md), [architecture decisions](08-adrs.md), [product backlog](05-product-backlog.md) and [team process](team-process.md). Sprint 2 also covers verification, organiser publishing, search, moderation, notifications, failure recovery and the first AI capability. The course review on 6 December requires actual per-member demo evidence, a burndown, retrospective and next-sprint backlog.

Update this file with the issue, PR, checks run, deployed commit and next action when each milestone changes. Keep pending reviews, hosted checks and team decisions explicit. Use GitHub or provider secret stores for credentials.
