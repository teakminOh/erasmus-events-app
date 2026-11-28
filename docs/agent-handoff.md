# Sprint 2 handoff

## Last verified checkpoint · 28 November 2026

- [CI/CD run #2](https://github.com/teakminOh/erasmus-events-app/actions/runs/46153070411) deployed commit `7e3c919` from `main`. The Docker build, test deployment and eight live smoke checks passed. [Test API health](https://core-api-test-refs.onrender.com/actuator/health).
- The hosted student journey passed. The [Vercel website](https://erasmus-events-app.vercel.app) uses the [Render test API](https://core-api-test-refs.onrender.com/actuator/health). The API accepted the website's exact origin for sign-in. The hosted Supabase migration passed on commit `b8201e7`. [Run #17, attempt 2](https://github.com/teakminOh/erasmus-events-app/actions/runs/46189014041/attempts/2)
- Welcome Party began at **0 going**. Teak joined through the website. A fresh API sign-in showed the dedicated acceptance student subscribed with **1 going**, both before and after Teak reported the Render restart. Leaving through the API restored **0 going**, and a final read confirmed the student was unsubscribed. The provider dashboards' running commit IDs were not independently checked.

## Starting backlog

Teak approved the Sprint 2 goal: a verified organiser publishes an event, a student finds and subscribes to it, and an event change triggers a subscriber email. The sprint also includes a first AI recommendation with a non-AI fallback. Teak owns the first milestone (#3 and #4): persist subscriptions first, then connect the React client. Use free test resources and separate pull requests. Other contributors can take stories later.

| Issue | Acceptance and next action |
|---|---|
| [#2 Sprint kickoff](https://github.com/teakminOh/erasmus-events-app/issues/2) | At the next team meeting, record one thing to keep and one thing to improve from Sprint 1. Record other story owners as people take work. Arrange the organiser interviews described in [user research](03-user-research.md) when participants are available. Interview dates and retrospective feedback remain open. |
| [#3 Persistent subscriptions](https://github.com/teakminOh/erasmus-events-app/issues/3) | Closed. The hosted subscription and count survived the reported restart. |
| [#4 Student website](https://github.com/teakminOh/erasmus-events-app/issues/4) | Closed. The hosted browser join and API leave passed. Browser CI also covers leave and session expiry. |

## Architecture and remaining work

### Implementation and acceptance

- [PostgreSQL CI at `9f60e08`](https://github.com/teakminOh/erasmus-events-app/actions/runs/46158833915) passed the unit/API suite, SQL migration, container smoke test and restart check. Two simultaneous joins produced one success and one duplicate rejection. The student signed in after restart, still saw exactly one subscription, and could unsubscribe.

- Teak owns issues #3 and #4. [Database PR #6](https://github.com/teakminOh/erasmus-events-app/pull/6) contains the SQL migration, PostgreSQL stores, deployment instructions and a real-database restart check. [Student website PR #7](https://github.com/teakminOh/erasmus-events-app/pull/7) contains the React client and Vercel setup. [Browser CI](https://github.com/teakminOh/erasmus-events-app/actions/runs/46158683010) passed login, event discovery, join, page reload, leave and expired-session handling against the Core API.
- **Next product story** is [#9, host-university email sign-up and login](https://github.com/teakminOh/erasmus-events-app/issues/9). The pilot is Instituto Superior de Engenharia do Porto (ISEP). Accept the exact email domain `isep.ipp.pt`, comparing it case-insensitively. Start with [database task #10](https://github.com/teakminOh/erasmus-events-app/issues/10) to seed ISEP and store hashed, expiring, single-use verification tokens. [API task #11](https://github.com/teakminOh/erasmus-events-app/issues/11) activates the account when the student opens the emailed link.

React on Vercel calls the Spring Boot Core API on Render. The API owns authentication, event rules and the PostgreSQL `core` schema on Supabase. Supabase Edge Functions handle background work. The event change and each subscriber email job are saved in one transaction. Resend delivers email. Gemini powers the first recommendation with a non-AI fallback.

Use the [technical design](07-technical-design.md), [architecture decisions](08-adrs.md), [product backlog](05-product-backlog.md) and [team process](team-process.md). Sprint 2 also covers verification, organiser publishing, search, moderation, notifications, failure recovery and the first AI capability. The course review on 6 December requires actual per-member demo evidence, a burndown, retrospective and next-sprint backlog.

Update this file with the issue, PR, checks run, deployed commit and next action when each milestone changes. Keep pending reviews, hosted checks and team decisions explicit. Use GitHub or provider secret stores for credentials.
