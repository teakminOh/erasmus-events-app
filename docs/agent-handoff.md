# Sprint 2 handoff

## Status · 5 December 2026

The professor asked, at the review on 3 December, for the app to focus on students who arrive knowing no one. Student plans shipped in four PRs, all reviewed by Tomas and merged on 4 December:

| PR | Feature |
|---|---|
| #129 | Student plans (F20) |
| #130 | Places and a waitlist (F21) |
| #131 | Who's going and a group chat link (F22) |
| #132 | Home country, languages and Erasmus filters (F23, F24) |

**Deployment:**
- `main` at `f245349` is deployed. CI/CD, the student web client and CodeQL passed.
- The hosted smoke test passed again on 5 December.
- The CI deploy of `f191ea6` (#131) failed its smoke test once: subscribing returned 500. The next deploy and every later run passed, and the cause is not known. Watch for it during the rehearsal.
- `notify-subscribers` was redeployed on 5 December with the `WAITLIST_PROMOTED` email.

**Open:**

| Item | Next action |
|---|---|
| #134 "Meet people this week" first screen (F25) | Tomas reviews, then merge and deploy. Web only, plus demo categories. |
| Hosted run of the plan flow | Post a plan with 1 place, a second student joins, a third joins the waitlist, the second leaves. Check that the "A place opened up" email reaches the ISEP inbox within 5 minutes. Record the commit and the run, without personal data. |
| #50, #52, #53, #55, #56 Surprise me (AI1) | Branch `feature/52-rule-based-picks` has one commit (30 November) and no PR. If #52 and #55 are not merged on 5 December, show AI1 as in progress at the review, with the evaluation plan (#56). |
| #19 Organiser verification | Tomas records the hosted browser journey and closes the story. |
| Moved to Sprint 3 | Reporting plans and users (F7, #47, more important now that any student can post), a language for each plan and a language filter, and an opt-in list of other Erasmus students here now. |

**Docs updated for the review:**
- Vision: the vision, success criteria, Inês, the MVP and BPMN 11.
- Backlog: F20–F25 with acceptance criteria, the Sprint 2 goal and the release plan.
- Business rules 2, 6, 9 and 20–22, and the waitlist email.
- ADR-020.
- Security and privacy: who sees names, countries and the chat link, and the reporting gap.

## Status · 30 November 2026

`main` is at `c2a68cb` and deployed. CI/CD, the student web client and CodeQL all passed. The Sprint 2 milestone has 47 issues closed and 6 open, and all open ones belong to Tomas (`TK-dev-ptfl`). There are no open PRs.

**Teak's stories are all closed with hosted evidence:**
- Sign-up (#9).
- Verification storage and decisions (#20, #21).
- Hide and undo (#35).
- Event-change email (#41), including the retry and cancel paths.
- Background-job evidence (#79) and operations checks (#75).

| Open | Next action |
|---|---|
| #19 Organiser verification | API evidence is on #21. The form and moderator queue (#22) shipped in #125. Tomas records the hosted browser journey and closes the story. |
| #50, #52, #53, #55, #56 Surprise me (AI1) | Work has started on branch `feature/52-rule-based-picks`. Build #52 before #53. Recommendations must leave out `hidden_event_ids` from the profile view (see #35). Show the same screen working while the provider is down. Teak reviews each PR. |

**Hosted setup in place:**
- Render has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set.
- The Edge Function `notify-subscribers` is deployed, and a `pg_cron` job calls it every minute. Its secret is in Vault under `notifier_secret`.
- Resend uses the test sender, so email reaches only the account owner's ISEP inbox. Sending to other students needs a verified team domain. [Runbook](event-notifications-test.md).

**Before 6 December:**
- Rehearse the demo.
- Update the architecture document and the product backlog to match what shipped.
- Collect the burndown, the retrospective and the next-sprint backlog.

The sections below are historical context.

## Organiser verification storage (#20)

The migration adds `core.verification_requests` and a private Supabase `id-cards` bucket. Use the request UUID as the object key. A pending request may have an assigned reviewer before the final decision. #21 owns the signed URLs, moderator checks, role change and deletion of the image after a decision.

The shared database applied the storage migration and the [deployed smoke tests passed](https://github.com/teakminOh/erasmus-events-app/actions/runs/46277980418). PRs #90 through #100 are merged. The November 28 review queue below is historical.

### Organiser request and review (#21 and #22)

On Render set `SUPABASE_URL` to the test project origin and `SUPABASE_SERVICE_ROLE_KEY` to its server-only service role JWT. Use a private moderator account for this flow. The published demo moderator cannot access identity documents. Provision the moderator through an administrator after verifying the account holder. Use a synthetic photo during acceptance.

All routes below sit under `/api/v1/verification-requests` and require a bearer token.

| Action | Response |
|---|---|
| Student POSTs `{"organisationName":"Society"}` or `{}` | `201 {id,uploadUrl}`. PUT a JPEG or PNG (maximum 5 MiB) directly to that URL within five minutes. Resubmitting renews the link for the same unclaimed request. |
| Student GETs `/mine` | Own requests, latest first, including status and rejection reason. |
| Moderator GETs `?status=PENDING` | Pending queue, including request IDs and the assigned reviewer. |
| Moderator GETs `/{id}/id-card-url` | `{url}`, valid for two minutes. The first successful read claims review. |
| Reviewer POSTs `/{id}/decision` | Send `{"decision":"APPROVED"}` after viewing the photo, or `{"decision":"REJECTED","reason":"Photo unreadable"}`. A 204 confirms deletion. On a storage outage the committed decision is retained and deletion retries. Sign in again after approval to obtain the organiser role. |

Hosted acceptance requires a student upload, a private moderator decision and confirmation that the old photo URL stops working. Record the deployed commit and the outcome. Keep the signed URLs and card image out of the evidence.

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
- The pilot is Instituto Superior de Engenharia do Porto (ISEP). Sign-up accepts its exact email domain `isep.ipp.pt` case-insensitively. Hosted acceptance of [student sign-up #9](https://github.com/teakminOh/erasmus-events-app/issues/9) needs teammate review, deployment, the frontend verification screen and receipt in an ISEP inbox.

### Sprint 2 issue review · 28 November 2026

- The milestone contains 53 issues, including parent stories and implementation tasks. At review time 50 were open. Reconcile #26 and #27 with the hosted join, restart and leave evidence above and the existing subscription tests. Start #10 from the deployed schema, which already has account status and mobility dates. Agree the sign-up API contract so #13 can proceed alongside #11. Prove the flow with a verification email received in an ISEP inbox.
- Follow #19 and #24 through organiser approval and publishing, then #30/#32 through discovery. #25 can use the seeded organiser while approval is being built. For #41, show an event change reaching a subscriber through the deployed Edge Function and Resend. For #50, reserve time for both a real AI pick and the same screen working during provider failure. Build #52 before #53. Record evidence alongside the relevant tests (#70), operational checks (#75) and API contracts (#80).
- Align the release table in the product backlog with the milestone. The assignment requires the first AI capability and fallback this sprint. The table puts AI1 in Sprint 3 and moderation (F7) in Sprint 2, while GitHub places #50 in Sprint 2 and #47 in Sprint 3. Agree moderation scope before accepting #50, which excludes reported events. Its hidden-event exclusion also depends on #35.
- Assign someone to collect evidence for the 6 December review as stories finish. Include the live journey, failure demonstration, initial metrics, test results, current architecture and backlog, burndown, working method, one completed story per member, retrospective actions and next-sprint backlog with one ready story per member. The assignment lists the engineering deliverables in §7.2.2 and the course presentation brief is in `lectures-and-assignment-info/info.pdf`.

### Sprint 2 work split

Teak's backend work is on review branches. #26 is closed with hosted evidence. Use the table below to review and deploy the new work; feature CI uses a disposable database. Merge in the listed order to preserve the Supabase migration sequence. The branches share commits, so preserving the original commits when merging avoids duplicate diffs. The team requires another member's approval.

| PR | Implemented and ready for integration |
|---|---|
| [#91](https://github.com/teakminOh/erasmus-events-app/pull/91), [#92](https://github.com/teakminOh/erasmus-events-app/pull/92), [#93](https://github.com/teakminOh/erasmus-events-app/pull/93) | ISEP schema, sign-up, verification, resend, mobility dates and approved interests. Issues #11 and #12 give Tomas the JSON contracts for #13 and #14. |
| [#94](https://github.com/teakminOh/erasmus-events-app/pull/94), [#95](https://github.com/teakminOh/erasmus-events-app/pull/95) | Combined text/category/place/date/price search in PostgreSQL, cursor pagination, per-student hide and undo. Tomas can build #34 and #38 against these routes. |
| [#96](https://github.com/teakminOh/erasmus-events-app/pull/96) | Restricted profile and candidate views, worker-owned `ai.recommendations` per ADR-004/007, and `GET /me/surprise-me`. #51 and #54 specify the database and frontend contracts. Tomas owns generation, fallback and UI. Connect the report exclusion to the candidate view when #47 lands. |
| [#97](https://github.com/teakminOh/erasmus-events-app/pull/97) | Transactional per-subscriber jobs, a restricted notifier role and a scheduled-function implementation. CI tests provider failure, repeat delivery and isolation. The hosted function, secrets, cron schedule and delivery within five minutes still need verification. |
| [#98](https://github.com/teakminOh/erasmus-events-app/pull/98) | Database readiness, correlation IDs, structured request logs, protected Prometheus metrics and SLI queries. |
| [#99](https://github.com/teakminOh/erasmus-events-app/pull/99) | Integrates the preceding branches, generates the OpenAPI contract and exercises it in CI. [Combined backend CI](https://github.com/teakminOh/erasmus-events-app/actions/runs/46198083346) and [browser CI](https://github.com/teakminOh/erasmus-events-app/actions/runs/46198083421) passed. Merge last. |

For a free first email check, use a Resend account associated with the consenting ISEP recipient and its test sender. Sending to other recipients requires DNS verification of a team-controlled domain or subdomain. Credentials belong in Render or Supabase secrets. The approved architecture uses Resend's HTTP API. [Resend test sender restrictions](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)

The [Sprint 2 milestone](https://github.com/teakminOh/erasmus-events-app/milestone/1) had 50 open issues on 28 November. The table includes parent stories. Their owners verify the complete journey and link the evidence from the implementation tickets. Each person gathers evidence for their own stories and reviews the other's PRs.

| Area | Teak (`teakminOh`) | Tomas (`TK-dev-ptfl`) |
|---|---|---|
| Student sign-up and mobility | #9, #10, #11, #12 | #13, #14 |
| Organiser approval and publishing | #20, #21 | #19, #22, #24, #25 |
| Discover, subscribe and hide | #26, #33, #35, #36, #37 | #27, #30, #31, #32, #34, #38 |
| Event-change email | #41, #42, #43, #44 | #45 |
| AI suggestions and fallback | #51, #54 | #50, #52, #53, #55, #56 |
| Delivery, tests and operations | #63, #71, #75, #76, #77, #78, #79, #80 | #66, #68, #69, #70, #72, #73, #74 |

- **Next for Teak.** Support review and live acceptance, then implement private organiser verification storage and decisions (#20/#21). Branch protection (#63), dedicated PostgreSQL integration test infrastructure (#71), and evidence for all background jobs (#79) also remain open.
- **Next for Tomas.** Review the feature PRs. #25 can use the seeded organiser immediately. Use the contracts on #11/#12 for registration screens and #51/#54 for the recommendation workflow. Each person records their own demo evidence.
- **Keep shared-file changes small.** Teak owns the database migrations. Tomas coordinates edits to the shared CI workflow under #66/#70. If a Teak-owned task needs a CI change, agree which PR carries that change. Each person links their own demo or test result to the relevant story. For #26/#27, compare existing evidence with the acceptance criteria before writing more code.

React on Vercel calls the Spring Boot Core API on Render. The API owns authentication, event rules and the PostgreSQL `core` schema on Supabase. Supabase Edge Functions handle background work. The event change and each subscriber email job are saved in one transaction. Resend delivers email. Gemini powers the first recommendation with a non-AI fallback.

Use the [technical design](07-technical-design.md), [architecture decisions](08-adrs.md), [product backlog](05-product-backlog.md) and [team process](team-process.md). Sprint 2 also covers verification, organiser publishing, search, moderation, notifications, failure recovery and the first AI capability. The course review on 6 December requires actual per-member demo evidence, a burndown, retrospective and next-sprint backlog.

Update this file with the issue, PR, checks run, deployed commit and next action when each milestone changes. Keep pending reviews, hosted checks and team decisions explicit. Use GitHub or provider secret stores for credentials.
