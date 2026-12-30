# 8. Architecture Decision Records

One section per decision, numbered in order (ADR-001, ADR-002, …). The architecture these decisions produce is described in [07-technical-design.md](07-technical-design.md).

## Decisions

| ADR | Decision | Status |
|---|---|---|
| [ADR-001](#adr-001--responsive-web-app-hosted-as-a-static-build) | Responsive web app hosted as a static build | Accepted |
| [ADR-002](#adr-002--two-backend-components-core-api-and-ai--jobs) | Two backend components: Core API and AI & Jobs | Accepted |
| [ADR-003](#adr-003--supabase-as-the-data-and-jobs-platform) | Supabase as the data and jobs platform | Accepted |
| [ADR-004](#adr-004--one-postgresql-database-with-pgvector) | One PostgreSQL database, with pgvector for embeddings | Accepted |
| [ADR-005](#adr-005--schema-ownership-enforced-by-database-roles) | Schema ownership enforced by database roles | Accepted |
| [ADR-006](#adr-006--transactional-outbox-instead-of-a-message-broker) | Transactional outbox instead of a message broker | Accepted |
| [ADR-007](#adr-007--only-the-assistant-calls-the-ai-while-the-student-waits) | Only the assistant calls the AI while the student waits | Accepted |
| [ADR-008](#adr-008--assistant-grounded-in-all-active-events) | Assistant grounded in all active events | Accepted |
| [ADR-009](#adr-009--ai-key-and-external-providers-only-in-the-backend) | AI key and external providers only in the backend | Accepted |
| [ADR-010](#adr-010--authentication-and-roles-in-the-core-api) | Authentication and roles in the Core API | Accepted |
| [ADR-011](#adr-011--files-uploaded-directly-to-storage-with-signed-urls) | Files uploaded directly to Storage with signed URLs | Accepted |
| [ADR-012](#adr-012--account-expiry-through-an-internal-core-api-endpoint) | Account expiry through an internal Core API endpoint | Accepted |
| [ADR-013](#adr-013--versioned-rest-api) | Versioned REST API | Accepted |
| [ADR-014](#adr-014--independent-deployment-with-backwards-compatible-migrations) | Independent deployment with backwards-compatible migrations | Accepted |
| [ADR-015](#adr-015--react-for-the-frontend) | React for the frontend | Accepted |
| [ADR-016](#adr-016--java-and-spring-boot-for-the-core-api) | Java and Spring Boot for the Core API | Accepted |
| [ADR-017](#adr-017--resend-as-the-email-service) | Resend as the email service | Accepted |
| [ADR-018](#adr-018--render-as-the-container-host) | Render as the container host | Accepted |
| [ADR-019](#adr-019--gemini-as-the-ai-provider) | Gemini as the AI provider | Accepted |
| [ADR-020](#adr-020--student-plans-share-the-events-table-with-a-separate-waitlist-and-api-gated-participants) | Student plans share the events table, with a separate waitlist and API-gated participants | Accepted |
| [ADR-021](#adr-021--chat-between-friends-stored-in-postgresql-and-updated-by-polling) | Chat between friends stored in PostgreSQL and updated by polling | Accepted |
| [ADR-022](#adr-022--longer-logins-password-reset-and-a-login-limit-in-memory) | Longer logins, password reset, and a login limit in memory | Accepted |

---

## ADR-001 – Responsive web app hosted as a static build

**Status:** Accepted

**Context**

Students use phones and laptops with different operating systems. The product must be cross-platform ([02-market-analysis.md](02-market-analysis.md): Fizz is iOS only, CORQ is mobile only), and the team has a few sprints to deliver it.

**Decision**

The client is one **responsive web application**, built as static files and hosted on **Vercel**. It talks only to the Core API, and to File Storage through signed URLs.

**Alternatives considered**

- Native iOS and Android apps.
- A cross-platform mobile app.
- A web app plus a mobile app.

**Decision rationale**

- One code base works on every phone and computer with a browser, with nothing to install. This matters for Erasmus students who arrive this week and get the link from a group chat.
- In the survey, 3 of the 7 students who would use the product would only use a website ([03-user-research.md](03-user-research.md)).
- No app store review delays each release.
- Vercel gives a preview deployment for every pull request at no cost.

**Consequences and trade-offs**

- No push notifications or offline use in this release. Event changes reach students by email instead (F16).
- The app can later become a progressive web app (installable) without a rewrite.
- The frontend is a static build, so all logic and secrets stay in the backend.

---

## ADR-002 – Two backend components: Core API and AI & Jobs

**Status:** Accepted

**Context**

The assignment requires at least two independently deployable backend components. The system has short user requests (feeds, events, subscriptions) and slow or batch work (AI calls, emails, nightly expiry).

**Decision**

The backend has two components:

- **Core API**: a Docker container with all business rules the user waits for and that need no AI.
- **AI & Jobs**: five Supabase Edge Functions (`assistant`, `surprise-me`, `notify-subscribers`, `ai-cleanup`, `expire-accounts`), each deployed on its own.

The Core API is not split further. See [Backend architecture](07-technical-design.md#backend-architecture).

**Alternatives considered**

- **Modular monolith:** one container with the AI and job code as modules.
- **Microservices per domain:** separate services for events, subscriptions, friends and moderation.
- **Edge Functions only:** the whole backend as functions, with no container.

**Decision rationale**

- The two components have **different runtime profiles, reasons to change, secrets and failure domains**. A slow AI provider or a long batch can't use up the threads the API needs, and a prompt change redeploys only one function.
- Events, subscriptions, friends and moderation are small and often change together in one transaction (for example, cancelling an event and queueing its notifications). Splitting them would add network calls and distributed transactions for no benefit.
- The assignment requires containers, and the business rules are easier to test in one normal service than spread over functions.

**Consequences and trade-offs**

- Two runtimes, two deployment pipelines and two sets of logs to operate.
- Contracts between the components (views, outbox, internal endpoints) must be kept stable and versioned (ADR-005, ADR-006).
- Edge Functions have execution-time limits and cold starts, so `surprise-me` works in batches and `assistant` is kept small.

---

## ADR-003 – Supabase as the data and jobs platform

**Status:** Accepted

**Context**

The system needs a database, file storage, a scheduler and a runtime for the AI & Jobs functions. The team is small and has no budget for running its own infrastructure.

**Decision**

Use **Supabase** for PostgreSQL (with pgvector), Storage buckets, **pg_cron + pg_net** (scheduler) and the **Edge Functions** runtime. The Core API runs on a separate container host, Render (ADR-018).

**Alternatives considered**

- Separate managed services for each need (e.g. a managed PostgreSQL, S3 storage, a cloud scheduler and AWS Lambda).
- Running PostgreSQL, storage and a scheduler ourselves in containers.

**Decision rationale**

- One platform with a free tier covers four needs, with one dashboard and one set of credentials to manage.
- The database is standard PostgreSQL, so data and migrations are not tied to Supabase.
- The scheduler runs inside the database, next to the outbox it reads (ADR-006).

**Consequences and trade-offs**

- **Single provider for data:** if Supabase is down, the whole app is unavailable. Accepted for the MVP ([Failure handling](07-technical-design.md#failure-handling)).
- **Coupling to Supabase** for Edge Functions and pg_cron. The functions are plain TypeScript with no framework, so they could run as a small container if needed.
- Free-tier limits (database size, function calls) must be watched.

---

## ADR-004 – One PostgreSQL database, with pgvector for embeddings

**Status:** Accepted

**Context**

The domain is relational (users, events, subscriptions, friendships, reports). "Surprise me" also needs embeddings of events to find related ones. The assignment says not to add database technologies unless the requirements justify it.

**Decision**

Use **one PostgreSQL database** for all data. Event embeddings are stored in the same database with the **pgvector** extension (`ai.event_embeddings`).

**Alternatives considered**

- A separate vector database (e.g. Pinecone, Qdrant).
- A document database (e.g. MongoDB) for events.

**Decision rationale**

- The data has many relationships and rules that need constraints and transactions (rules 6, 7 and 8).
- pgvector is enough for the number of events of one university, and similarity queries can be joined with the event filters (published, not ended, before the departure date).
- One technology to back up, secure and learn.

**Consequences and trade-offs**

- Both backend components share one database instance. This coupling is controlled by ADR-005.
- If the number of events grows a lot, vector search may need its own service later.

---

## ADR-005 – Schema ownership enforced by database roles

**Status:** Accepted

**Context**

With one shared database (ADR-004), either component could read or change the other's data, which would couple them and make independent deployment unsafe.

**Decision**

The database has two schemas, `core` (owned by the Core API) and `ai` (owned by AI & Jobs). Each schema has **one owner** that writes it. The other component reads it only through **read-only views** (`core.v_active_events`, `core.v_student_profile`, `core.v_email_recipient`) or writes through the **outbox** (ADR-006). This is enforced by **one PostgreSQL role per component**, and per Edge Function, with only the grants it needs. See [Responsibilities and data ownership](07-technical-design.md#responsibilities-and-data-ownership).

**Alternatives considered**

- One schema, with ownership by convention only.
- One database per component, with APIs between them.

**Decision rationale**

- Roles make the boundary **enforceable**, not just documented: a function can't write `core` data by mistake.
- Views are a stable contract, and they expose only what is needed. For example, `v_student_profile` has no name or email, which supports the privacy rules for the AI.
- Separate databases would lose the single transaction between an event change and its outbox rows.

**Consequences and trade-offs**

- Views are a versioned contract: changes must stay backwards compatible (ADR-014).
- Migrations for both schemas are reviewed in pull requests, with CODEOWNERS per schema.
- More roles and grants to set up in the migrations.

---

## ADR-006 – Transactional outbox instead of a message broker

**Status:** Accepted

**Context**

When an event changes or is cancelled, every subscriber must get an email (F16). Sending them in the request would make the organiser wait and fail if the email service is down. Deleting an account must also clean up AI data that the Core API can't write.

**Decision**

The Core API writes one row per piece of work to the **`core.outbox`** table **in the same transaction** as the change. **pg_cron** calls the consuming Edge Function every minute, which takes a batch of `PENDING` rows (`FOR UPDATE SKIP LOCKED`), does the work and marks each row processed. Each row `type` has exactly one consumer, and rows are versioned (`"v": 1`). See [Asynchronous workflow](07-technical-design.md#asynchronous-workflow).

**Alternatives considered**

- A message broker (e.g. RabbitMQ, Kafka) or a hosted queue.
- A Redis-based job queue.
- Sending the emails directly from the Core API in the background.

**Decision rationale**

- **Nothing lost:** a change is never saved without its notifications, which a broker can't guarantee without its own outbox.
- **No extra infrastructure:** the queue is a table in the existing database.
- Retries, duplicates and failures are handled simply: rows are marked processed only after success, emails use the row id as idempotency key, and rows are marked `FAILED` after 3 attempts.

**Consequences and trade-offs**

- Up to about a minute of delay before an email is sent (eventual consistency). This fits the target of 99 % of notification emails delivered within 5 minutes ([04-product-vision.md](04-product-vision.md)).
- Polling adds a small constant load on the database.
- The age of the oldest `PENDING` row must be monitored to detect a stopped job or email service.
- If the volume grows a lot, a real queue may be needed.

---

## ADR-007 – Only the assistant calls the AI while the student waits

**Status:** Accepted

**Context**

AI providers are slow, cost money per call and can be unavailable. The assignment requires a non-AI baseline or fallback, and the app must stay usable without AI ([06-responsible-ai.md](06-responsible-ai.md)).

**Decision**

- **"For you"** (F19) is a normal database query in the Core API, with no AI. It is also the non-AI baseline.
- **"Surprise me"** (AI1) is computed by `surprise-me` in the background every 3 hours and stored in `ai.recommendations`. Opening it only reads the stored picks.
- The **assistant** (AI2) is the only feature that calls the AI provider while the student waits, with a **10 s timeout** and a fallback message.

**Alternatives considered**

- Calling the AI every time a student opens "For you" or "Surprise me".
- Using AI for "For you" as well.

**Decision rationale**

- Feeds open fast and keep working when the AI provider is down.
- Cost is predictable: one batch every 3 hours instead of one call per page view.
- "For you" stays explainable (each event has a reason, rule 12) and gives a fair baseline to compare the AI against.

**Consequences and trade-offs**

- "Surprise me" picks can be up to 3 hours old, so a new event appears there only after the next run.
- If the AI fails, "Surprise me" shows the last stored picks or rule-based picks marked as fallback.
- The background job processes all active students, including those who don't open "Surprise me".

---

## ADR-008 – Assistant grounded in all active events

**Status:** Accepted

**Context**

The assistant must never invent events, dates or places, and event descriptions written by organisers could contain prompt-injection attempts.

**Decision**

`assistant` sends the AI **the question plus all active events** (`core.v_active_events`: published, not ended, no open report). The AI filters them, answers using only those events and returns their ids. Every returned id is checked against the list and shown as a real event card. If nothing matches, the assistant says so (BPMN 8).

**Alternatives considered**

- Retrieval first (RAG): search the events with embeddings and send only the top matches.
- Letting the AI answer from its own knowledge or search the web.

**Decision rationale**

- The number of active events at one university is small enough to fit in one prompt, so no retrieval step is needed.
- The AI sees every candidate event, so it doesn't miss a match because of a bad search.
- Answers can only reference events that exist (rule 16), and event text is passed as data, not as instructions.

**Consequences and trade-offs**

- Prompt size, and therefore cost and response time, grows with the number of active events. If it gets too large, a retrieval step with pgvector can be added.
- The assistant is rate-limited per user to control cost.

---

## ADR-009 – AI key and external providers only in the backend

**Status:** Accepted

**Context**

The system uses an AI provider and an email service. Their keys are valuable, and the AI provider must not receive personal data.

**Decision**

- Only the backend calls external systems. The frontend never calls the AI or email providers, or the Edge Functions.
- **Only the AI & Jobs functions hold the AI key.** The Core API calls `assistant` with an internal secret and sends only the user id and the question.
- Each provider is called through **one small module** in the code.
- Only anonymous ids, anonymised profiles and active events are sent to the AI provider, never name or email.

See [External integration](07-technical-design.md#external-integration).

**Alternatives considered**

- Calling the AI provider from the Core API.
- Calling providers from the frontend with a restricted key.

**Decision rationale**

- A vulnerability in the public-facing Core API can't leak the AI key.
- The provider modules make it possible to change provider without touching the rest of the system.
- Removing personal data in one place makes the privacy rule easy to check.

**Consequences and trade-offs**

- Secrets are split by component and must be managed in two places (container host and Supabase).
- The assistant request has one extra internal hop (Core API → `assistant`).

---

## ADR-010 – Authentication and roles in the Core API

**Status:** Accepted

**Context**

Only students of the host university may register (rule 1), and only verified organisers may publish events (rule 2). Moderators review reports and verification requests.

**Decision**

The **Core API** handles sign-up, email verification and login. A user can only register with an email whose domain belongs to a registered **University**. After login, the Core API issues a **JWT** that the frontend sends on every call (`Authorization: Bearer <JWT>`), and the Core API checks the role (**STUDENT**, **ORGANISER**, **MODERATOR**) on each call. A student becomes an organiser only when a moderator approves their ID card (F2). Service-to-service calls use a separate **internal-call secret**.

**Alternatives considered**

- University single sign-on.
- Social login (Google, Facebook).
- A hosted authentication service.

**Decision rationale**

- Checking the email domain is the simplest way to keep the app for real students, and works for any university without integrating with its systems.
- University single sign-on would require an agreement with each university, and social login doesn't prove the user is a student.
- Keeping authentication with the business rules means roles are checked in one place.

**Consequences and trade-offs**

- The team must implement password storage, email verification and token expiry securely.
- A student who loses access to their school email can't recover their account.
- The assignment allows mocked authentication for the MVP, so the walking skeleton may start with a simple login and add email verification later.
- How long a login lasts, password reset and the login limit are decided in ADR-022.

---

## ADR-011 – Files uploaded directly to Storage with signed URLs

**Status:** Accepted

**Context**

Organisers upload ID card images (private, deleted after the decision, rule 3) and event images (public). Passing files through the Core API would use its bandwidth and memory.

**Decision**

The browser uploads and downloads files **directly** from Supabase Storage, but only with a **short-lived signed URL** issued by the Core API after it checks permissions. ID cards go to the private `id-cards` bucket, event images to the public `event-images` bucket.

**Alternatives considered**

- Uploading through the Core API.
- Storing images in the database.

**Decision rationale**

- Large files don't pass through the API, so it stays fast.
- The Core API still decides who can upload or see each file, for example only moderators can get the URL of an ID card.

**Consequences and trade-offs**

- The Core API must delete the ID card image after the decision.
- A signed URL can be used by anyone who has it until it expires, so it is kept short-lived.

---

## ADR-012 – Account expiry through an internal Core API endpoint

**Status:** Accepted

**Context**

Accounts are deleted 30 days after the departure date, with a reminder 7 days before (rule 19). Deleting an account changes `core` data and cancels the organiser's events (rule 18), which are Core API rules.

**Decision**

The `expire-accounts` Edge Function runs every night. It queues the reminders in the outbox (ADR-006) and, for each expired account, calls **`POST /internal/accounts/{id}/expire`** on the Core API with the internal-call secret. The endpoint is **idempotent**.

**Alternatives considered**

- The function deletes the account directly in the database.
- A scheduled job inside the Core API.

**Decision rationale**

- The deletion rules (anonymise, delete subscriptions and friendships, cancel events and notify subscribers) exist only once, in the Core API.
- The function keeps no write access to `core` (ADR-005).
- Keeping scheduled work in AI & Jobs means the Core API container doesn't need a scheduler.

**Consequences and trade-offs**

- If the Core API is down, expiry waits until the next night. A delay of one day is acceptable.
- `notify-subscribers` sends the reminder like every other email, so there is one place that sends, retries and avoids duplicates, and `expire-accounts` never sees an email address.
- The Core API checks again, with the account locked, that it is due and that a reminder was queued at least 7 days before. Someone with the secret still can't delete an account early.
- The internal endpoint must not be reachable with a user token.

---

## ADR-013 – Versioned REST API

**Status:** Accepted

**Context**

The frontend and the Core API are deployed separately, and the API must stay simple to test and document.

**Decision**

The Core API exposes a **REST API with JSON over HTTPS**, versioned in the path (`/api/v1`). Lists use cursor pagination, and errors use one JSON shape (`{ "code": "...", "message": "..." }`) with the usual status codes. See [API outline](07-technical-design.md#api-outline).

**Alternatives considered**

- GraphQL.
- gRPC.

**Decision rationale**

- The screens map to simple resources (events, subscriptions, feeds, reports), so REST is enough.
- REST works in any browser, is easy to cache and test, and is known by the whole team.
- A version in the path lets a breaking change become `/api/v2` while the old frontend keeps working.

**Consequences and trade-offs**

- Some screens could need several calls. Where it matters, one endpoint returns the related data together (for example, `GET /events/{id}` includes the going count and friends going).
- The API documentation must be kept up to date with the code.

---

## ADR-014 – Independent deployment with backwards-compatible migrations

**Status:** Accepted

**Context**

The Core API and each Edge Function are deployed on their own (ADR-002) but share one database (ADR-004). A migration that breaks the running version of one component would bring it down.

**Decision**

**GitHub Actions** builds and tests everything on every merge into `main`, **applies database migrations first**, then deploys only the components whose folder changed. Migrations must be **backwards compatible**: add a column or view first, use it in the next deploy, and remove old ones in a later release. There is one **test** and one **production** environment, and a Vercel preview for every pull request. See [Deployment implications](07-technical-design.md#deployment-implications).

**Alternatives considered**

- Deploying all components together on every change.
- Running migrations manually.

**Decision rationale**

- A prompt or email template change redeploys only one function, which is quicker and less risky.
- A component that wasn't redeployed keeps working, because views and outbox rows are versioned.
- Each component can be rolled back on its own by redeploying the previous version from Git.

**Consequences and trade-offs**

- Removing a column or view takes two releases.
- The pipeline is more complex: one job per component, plus migrations.
- Two environments to keep in sync.

---

## ADR-015 – React for the frontend

**Status:** Accepted

**Context**

The client is a responsive web app built as static files and hosted on Vercel (ADR-001). It has many interactive screens: feeds, filters, event details, the assistant chat, profile and friends, event creation and the moderator queues.

**Decision**

The frontend is a **React** single-page application, built to static files and deployed to Vercel. It calls only the Core API's REST API (ADR-013).

**Alternatives considered**

- Angular.
- Vue.
- Next.js with server-side rendering.

**Decision rationale**

- React has the largest ecosystem of component libraries, including accessible ones, which helps with the assignment's accessibility and usability requirement.
- A React app builds to static files, which fits ADR-001 and Vercel's free hosting.
- Server-side rendering isn't needed: almost all content is behind login, so search engine indexing doesn't matter.
- If a mobile app is needed later, React Native reuses the same knowledge.

**Consequences and trade-offs**

- React is only the view layer, so routing, data fetching and forms need extra libraries, which the team must choose and keep consistent.
- Pages are rendered in the browser, so the first load needs the JavaScript bundle. The bundle size must be watched on slow mobile connections.

---

## ADR-016 – Java and Spring Boot for the Core API

**Status:** Accepted

**Context**

The Core API holds authentication, roles and all business rules (ADR-002, ADR-010). Several rules need a database transaction, for example saving an event change together with its outbox rows (ADR-006). It must run as a Docker container, and the assignment asks for health checks, metrics and structured logs.

**Decision**

The Core API is written in **Java** with **Spring Boot**, and packaged as a Docker image.

**Alternatives considered**

- Node.js with TypeScript (e.g. NestJS or Express), the same language as the Edge Functions.
- Python (e.g. FastAPI).
- C# with ASP.NET Core.

**Decision rationale**

- **Spring Security** handles JWT validation and role checks on each endpoint (ADR-010).
- **Declarative transactions** (`@Transactional`) make the event change and its outbox rows easy to save together (ADR-006).
- **Spring Boot Actuator** gives health checks and metrics with little code, for the observability requirement.
- Mature testing tools (JUnit, and Testcontainers with a real PostgreSQL) for the business rules.
- Static typing catches many errors at compile time in the component that holds the most rules.

**Consequences and trade-offs**

- The backend uses **two languages**: Java in the Core API and TypeScript in the Edge Functions. This is acceptable because they only share contracts (views, outbox rows and HTTP endpoints), not code.
- The JVM uses more memory and starts more slowly than Node.js. The container host plan must have enough memory, and a free plan that stops the container when idle would make the first request slow.
- More boilerplate than lighter frameworks, which Spring Boot's defaults reduce.

---

## ADR-017 – Resend as the email service

**Status:** Accepted

**Context**

Three components send email: the Core API (sign-up verification), `notify-subscribers` (event changed or cancelled, F16) and `expire-accounts` (7-day reminder, sent by `notify-subscribers` from the outbox). Notifications are sent from the outbox with the **outbox row id as idempotency key**, so a retry doesn't send the same email twice (ADR-006). The provider must work from Java (Core API) and TypeScript (Edge Functions) and have a free plan for the pilot.

**Decision**

Use **Resend** through its REST API. The Edge Functions call it with `fetch` and the Core API with Resend's Java SDK. Every outbox email is sent with the outbox row id in the `Idempotency-Key` header. Emails are sent from the project's own domain, verified in Resend.

**Alternatives considered**

| Provider | Free plan (October 2026) | Why not chosen |
|---|---|---|
| **Brevo** | 300 emails/day | Supports idempotency keys, but with a shorter window; Brevo branding in the footer on the free plan. A good second choice. |
| **Postmark** | 100 emails/month | Very good deliverability, but the free plan is too small. |
| **SendGrid** | No permanent free plan (60-day trial) | Costs money from the start. |
| **Amazon SES** | No general free plan for new accounts | Cheapest at large volume, but needs an AWS account and approval to leave the sandbox. |

**Decision rationale**

- Resend's `Idempotency-Key` header (kept for 24 hours) matches the outbox design exactly: the row id is the key, and a retry after a crash is ignored.
- Supabase's own documentation sends email from Edge Functions with Resend, so the integration is simple.
- It has a simple REST API and an official Java SDK, so both components use the same provider.
- The free plan (3,000 emails/month) is enough for the pilot.

**Consequences and trade-offs**

- **The free plan allows only 100 emails per day.** Cancelling one event with more than 100 subscribers would exceed it. The extra emails would fail, be retried and, after 3 attempts, be marked `FAILED`; retries a minute apart don't help against a daily limit. Daily volume must be monitored, and the paid plan (no daily limit, about $20/month) is needed before launching at a whole university.
- The team needs access to a domain's DNS to verify it (SPF and DKIM records).
- Students' email addresses and names are sent to Resend, which must be listed as a data processor in the privacy assessment ([09-security-privacy.md](09-security-privacy.md)).
- Resend is called through one provider module (ADR-009), so switching to Brevo only changes that module.

---

## ADR-018 – Render as the container host

**Status:** Accepted

**Context**

The Core API is a Docker image (ADR-002, ADR-016) and needs a host. The assignment requires delivery in containers, a documented rollback, and separate test and production environments (ADR-014). The team has little or no budget.

**Decision**

The Core API runs on **Render** as a Docker web service. GitHub Actions builds and tests the image on every merge into `main`, then triggers the Render deploy. There is one Render service for **test** and one for **production**, each with its own secrets. Render checks a health endpoint (Spring Boot Actuator) before switching traffic to a new deploy.

**Alternatives considered**

- **Railway:** similar ease of use, but no permanent free plan (pay per usage).
- **Google Cloud Run:** scales to zero with a free allowance, but needs a Google Cloud project, a billing account and more setup.
- **A virtual machine** with Docker installed: full control, but the team would have to manage the server, TLS and updates.

**Decision rationale**

- Render deploys straight from a Dockerfile or image, with managed HTTPS, logs and one-click rollback to a previous deploy, which covers the rollback requirement.
- It has a free plan, and an always-on plan (about $7/month) when needed.
- It needs no infrastructure knowledge beyond Docker, so the team spends its time on the product.

**Consequences and trade-offs**

- **The free plan stops the service after 15 minutes without traffic**, and the next request waits about a minute for it to start, longer for a JVM (ADR-016). This is acceptable for the test environment but not for production: the assistant's 10 s timeout and the nightly `expire-accounts` call (ADR-012) would fail on a sleeping service. Production uses the paid always-on plan.
- The free and entry plans have 512 MB of memory, so the JVM's memory settings must be tuned for it.
- The Core API depends on a second provider besides Supabase. If Render is down, the app is unavailable, but queued notifications and scheduled jobs keep running ([Failure handling](07-technical-design.md#failure-handling)).
- The container is a standard Docker image, so it can move to another host without code changes.

---

## ADR-019 – Gemini as the AI provider

**Status:** Accepted

**Context**

`assistant` needs a language model that answers from a list of events and returns their ids (ADR-008). `surprise-me` needs a model to pick events and write a reason, and an embedding model for `ai.event_embeddings` (ADR-004). Both are Edge Functions written in TypeScript (ADR-002). The team has little or no budget.
**Decision**

- Use the **Google Gemini API**: a Flash or Flash-Lite model for the assistant and "Surprise me", and `gemini-embedding-001` for embeddings.
- The model name is configuration, not code, so it can change without a code change.
- The Edge Functions call the Gemini REST API with `fetch` through one provider module (ADR-009), and ask for **structured JSON output** (answer text and event ids) so the ids can be checked against the list.

**Alternatives considered**

- **OpenAI** (GPT models): mature API, but no free tier for development.
- **Anthropic** (Claude models): strong at following instructions, but no free tier for development.

**Decision rationale**

- The free tier lets the team build and run the AI evaluation (about 50 test questions, [06-responsible-ai.md](06-responsible-ai.md)) at no cost.
- One provider covers both the language model and the embeddings.
- Flash models have a large context window, so all active events fit in one prompt (ADR-008), and they are fast enough for the 10 s timeout (ADR-007).
- Structured output makes the grounding check simple: the function reads the returned ids instead of parsing free text.
- Gemini has configurable safety settings, which provide the provider safety filters that [06-responsible-ai.md](06-responsible-ai.md) relies on for harmful answers.
- On the paid tier, Google doesn't use prompts or responses to improve its products, which supports the privacy rules in [06-responsible-ai.md](06-responsible-ai.md).

**Consequences and trade-offs**

- **Free-tier limits are low and can change**. Development and test may hit them, especially when `surprise-me` processes many students. When a limit is hit, the normal fallbacks apply (ADR-007).
- Test data sent on the free tier may be read by Google's reviewers, so it must never contain real student data.
- Changing provider means changing the provider module and re-creating all embeddings, because embeddings from different models can't be compared.

---

## ADR-020 – Student plans share the events table, with a separate waitlist and API-gated participants

**Status:** Accepted (3 December 2026)

**Context**

After the Sprint 2 review, the product had to focus on students who arrive knowing no one (see [04-product-vision.md](04-product-vision.md)). Any verified student can now post a **plan** that others join (F20). A plan can have limited places with a waitlist (F21), and the people going see each other and a group chat link (F22). The work had to fit in Sprint 2 without breaking what reads `core.subscriptions`: the going count, the change and cancel emails (F16), and the recommendations view that "Surprise me" uses (AI1).

**Decision**

- A plan is a row in `core.events` with `kind = 'PLAN'`. An organiser's event has `kind = 'OFFICIAL'`. The kind is set at creation from the creator's role.
- `capacity` is a nullable column on `core.events`; null means no limit.
- The waitlist is a **separate table**, `core.waitlist`. `core.subscriptions` keeps meaning "going".
- Joining and leaving lock the event row (`select … for update`). Moving the first waitlisted student up is one SQL statement that deletes them from the waitlist, adds the subscription and adds a `WAITLIST_PROMOTED` outbox row.
- Who's going and the group chat link are returned **only by the API**, and only to the creator and the students going. The feed never includes them.
- The group chat is an external **WhatsApp or Telegram link**, not a chat inside the app.
- The optional home country and languages are stored in a separate table, `core.student_profiles`.

**Alternatives considered**

- **A separate `plans` table:** every feed, filter, subscription, email and test would have needed a second version.
- **A status column on `core.subscriptions`** (`GOING` or `WAITLISTED`): every reader of the table, including the AI views, would have had to add a filter, and a missed filter would count waitlisted students as going.
- **Hiding names and the chat link only in the website:** the API would still send them to everyone, so anyone could read them from the response.
- **A chat inside the app** (F13): real-time messaging, moderation and storage of messages were too much for the time left, and students already use WhatsApp.

**Decision rationale**

- Plans reuse the existing feed, filters, subscriptions, edit and cancel rules and change emails, so they shipped in Sprint 2.
- The separate waitlist table leaves every reader of `core.subscriptions` unchanged.
- The row lock and the single statement mean two students can't take the last place, and a promotion is never saved without its email.
- Checking access in the API follows the principle that the frontend only hides buttons ([09-security-privacy.md](09-security-privacy.md#access-control-requirements)).

**Consequences and trade-offs**

- Verified organisers are no longer the only people who can publish, so reporting plans and users (F7) matters more. It is planned for Sprint 3. Until then, only verified university accounts can post.
- The chat link only allows WhatsApp and Telegram, so students using other apps can't add theirs.
- The notifier's row-level security policies and `core.v_email_recipient` had to be updated for the new email type.

---

## ADR-021 – Chat between friends stored in PostgreSQL and updated by polling

**Status:** Accepted. It changes the decision in ADR-020 to have no chat inside the app, for friends only. The group chat of an event stays an external link (F13).

**Context**

- Friends (F8) could only continue on Instagram or WhatsApp. Someone who added neither could not be answered at all.
- The Core API runs as one container on Render's free plan, which sleeps when nobody uses it. The website is static, on Vercel.
- The browser talks only to the Core API. It has no access to the database.
- Messages between students are private and can be abusive, so who can read and write them has to be checked in one place.

**Decision**

- Messages are rows in `core.messages`, written and read only through the Core API, with the same friendship check as the rest of the app (rule 26).
- The website asks for new messages every 4 seconds while a chat is on the screen, and every 30 seconds for the number on the "Messages" tab. It stops while the page is hidden.
- The browser makes the message id. Sending again after a lost connection saves the message once.
- There are no emails about messages and no read receipts.

**Alternatives considered**

- **WebSocket or server-sent events:** messages arrive at once, but every open page holds a connection, a restart or a sleeping container drops them all, and reconnecting needs the same "what did I miss" request as polling.
- **Supabase Realtime:** the browser would read the database directly, so the friendship and report rules would need a second version as row-level security policies, and the website would need a second login.
- **An external chat service:** private messages of students would go to another company, with another account and price.
- **Only WhatsApp and Instagram, as before:** students would have to share a phone number or an account before they know each other.

**Decision rationale**

- Polling uses the API, login, roles and tests that exist already. A delay of a few seconds is fine for arranging to meet.
- One request reads at most 50 rows through an index, which is small at the size of the pilot.

**Consequences and trade-offs**

- A message can take up to 4 seconds to appear, and the number on the tab up to 30 seconds.
- Open pages cause steady requests. With many students online, server-sent events would be the next step. The API's data and rules would stay the same.
- While somebody has the site open, the free container doesn't go to sleep.
- The messages are not encrypted end to end. Moderators have no access to them, so they decide on what the reporter writes.

---

## ADR-022 – Longer logins, password reset, and a login limit in memory

**Status:** Accepted

**Context**

A login lasted one hour and ended with the browser tab. That doesn't fit an app with a chat that students open several times a day. A student who forgot the password lost the account, and passwords could be guessed without a limit (T2, NFR6).

**Decision**

- A login lasts **12 hours** and is kept in the tab (`sessionStorage`). With **"Keep me signed in"**, which is off by default, it lasts **30 days** and is kept on the device (`localStorage`). Moderators always get **1 hour**, because they see ID cards and reports.
- Each user has a **session version**, which is also in the JWT. The Core API reads the user on every request already (AC4), so it compares the two there. A password reset raises the version, which ends every login of the account.
- **Password reset** works like email verification (ADR-010): a random token in an emailed link, stored only as a hash, used once, valid for 30 minutes. The answer is the same with or without an account. The email is sent after the answer, by the Core API and not through the outbox, because the outbox may not hold a token.
- The **login limit** counts wrong passwords in the memory of the Core API: 10 per account and 100 per IP address in 15 minutes. The visitor's address comes from the header that Cloudflare, in front of Render, sets.

**Alternatives considered**

- **Refresh tokens in an HttpOnly cookie:** scripts can't read them. The website (Vercel) and the API (Render) are on different sites, and browsers increasingly block such cookies. It would need one domain for both.
- **A list of sessions in the database:** could end one device only. It needs a write per login and a clean-up, for something no student has asked for.
- **Counting in the database or in Redis:** survives restarts and works with several containers. There is one container (ADR-018), and each guess would cost a write.
- **Locking the account until support unlocks it:** anybody could lock out anybody, and there is no support team.

**Decision rationale**

- It uses the check, the email sender and the token pattern that exist already, with one new column and one new table.

**Consequences and trade-offs**

- A script injected into the website could steal a login that is valid for up to 30 days, instead of 1 hour. React escapes all text, the website loads no third-party scripts, and a password reset ends a stolen login.
- Signing out removes the token from the device but doesn't end it on the server. Only a password reset, a suspension or the expiry does.
- Someone can keep an account from signing in by guessing wrong 10 times every 15 minutes. Students who are signed in stay signed in, and a password reset lifts the limit.
- A restart of the container forgets the counts. A second container would need a shared count.
- Behind a proxy other than Cloudflare the visitor's address is unknown. Then only the limit per account applies.

---

## Template

```markdown
## ADR-NNN – Title

**Status:** Proposed | Accepted | Superseded by ADR-NNN

**Context**

**Decision**

**Alternatives considered**

**Decision rationale**

**Consequences and trade-offs**
```
