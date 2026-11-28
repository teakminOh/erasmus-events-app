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

### Sprint 2 issue review · 28 November 2026

- The milestone contains 53 issues, including parent stories and implementation tasks. At review time 50 were open. Reconcile #26 and #27 with the hosted join, restart and leave evidence above and the existing subscription tests. Start #10 from the deployed schema, which already has account status and mobility dates. Agree the sign-up API contract so #13 can proceed alongside #11. Prove the flow with a verification email received in an ISEP inbox.
- Follow #19 and #24 through organiser approval and publishing, then #30/#32 through discovery. #25 can use the seeded organiser while approval is being built. For #41, show an event change reaching a subscriber through the deployed Edge Function and Resend. For #50, reserve time for both a real AI pick and the same screen working during provider failure. Build #52 before #53. Record evidence alongside the relevant tests (#70), operational checks (#75) and API contracts (#80).
- Align the release table in the product backlog with the milestone. The assignment requires the first AI capability and fallback this sprint. The table puts AI1 in Sprint 3 and moderation (F7) in Sprint 2, while GitHub places #50 in Sprint 2 and #47 in Sprint 3. Agree moderation scope before accepting #50, which excludes reported events. Its hidden-event exclusion also depends on #35.
- Assign someone to collect evidence for the 6 December review as stories finish. Include the live journey, failure demonstration, initial metrics, test results, current architecture and backlog, burndown, working method, one completed story per member, retrospective actions and next-sprint backlog with one ready story per member. The assignment lists the engineering deliverables in §7.2.2 and the course presentation brief is in `lectures-and-assignment-info/info.pdf`.

### Sprint 2 work split

Teak opened [PR #91 for the ISEP registration migration](https://github.com/teakminOh/erasmus-events-app/pull/91). [PR CI](https://github.com/teakminOh/erasmus-events-app/actions/runs/46195295036) passed the migration and registration SQL checks on disposable PostgreSQL, the existing container smoke checks and the restart test. Teammate approval and merge are pending. The hosted migration runs after merge. [Issue #11](https://github.com/teakminOh/erasmus-events-app/issues/11) now contains the proposed JSON contract for Tomas to mock in #13.

The [Sprint 2 milestone](https://github.com/teakminOh/erasmus-events-app/milestone/1) had 50 open issues on 28 November. The table includes parent stories. Their owners verify the complete journey and link the evidence from the implementation tickets. Each person gathers evidence for their own stories and reviews the other's PRs.

| Area | Teak (`teakminOh`) | Tomas (`TK-dev-ptfl`) |
|---|---|---|
| Student sign-up and mobility | #9, #10, #11, #12 | #13, #14 |
| Organiser approval and publishing | #20, #21 | #19, #22, #24, #25 |
| Discover, subscribe and hide | #26, #33, #35, #36, #37 | #27, #30, #31, #32, #34, #38 |
| Event-change email | #41, #42, #43, #44 | #45 |
| AI suggestions and fallback | #51, #54 | #50, #52, #53, #55, #56 |
| Delivery, tests and operations | #63, #71, #75, #76, #77, #78, #79, #80 | #66, #68, #69, #70, #72, #73, #74 |

- **Start in parallel.** Teak starts #10 (ISEP migration), then #11. Tomas starts #25 (organiser form) against the existing event endpoints using the seeded organiser. Both branch from `main`.
- **Agree on shared interfaces early.** Teak posts the sign-up request, response and error examples in #11 so Tomas can build #13 with mock responses. For recommendations, Teak shares the #51 view and #54 response shape. Tomas can prepare #56 while #51 and #12 are in progress. Integrate #52 with real data once both prerequisites land.
- **Keep shared-file changes small.** Teak owns the database migrations. Tomas coordinates edits to the shared CI workflow under #66/#70. If a Teak-owned task needs a CI change, agree which PR carries that change. Each person links their own demo or test result to the relevant story. For #26/#27, compare existing evidence with the acceptance criteria before writing more code.

React on Vercel calls the Spring Boot Core API on Render. The API owns authentication, event rules and the PostgreSQL `core` schema on Supabase. Supabase Edge Functions handle background work. The event change and each subscriber email job are saved in one transaction. Resend delivers email. Gemini powers the first recommendation with a non-AI fallback.

Use the [technical design](07-technical-design.md), [architecture decisions](08-adrs.md), [product backlog](05-product-backlog.md) and [team process](team-process.md). Sprint 2 also covers verification, organiser publishing, search, moderation, notifications, failure recovery and the first AI capability. The course review on 6 December requires actual per-member demo evidence, a burndown, retrospective and next-sprint backlog.

Update this file with the issue, PR, checks run, deployed commit and next action when each milestone changes. Keep pending reviews, hosted checks and team decisions explicit. Use GitHub or provider secret stores for credentials.
