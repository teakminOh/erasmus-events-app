# 7. Technical Design

## Architecture (C4 levels in UML)

### Logical view – Level 1 (System Context)

![Logical view level 1](diagrams/uml/c4-l1-logical.svg)

### Logical view – Level 2 (Containers)

![Logical view level 2](diagrams/uml/c4-l2-logical.svg)

- The **Frontend** requires the **Core API**'s **Events REST API** and the **Storage API** (only with signed URLs issued by the Core API). It never calls the AI or email providers, or the Edge Functions.
- The backend is split into **two independently deployable components**: the **Core API** (Docker container) and **AI & Jobs** (Supabase Edge Functions). Only these two talk to external systems, through the system's ports. The reasons for the split are in [Backend architecture](#backend-architecture).
- The Responsible AI controls are shared: the Core API **rate-limits** assistant requests, and AI & Jobs **removes personal data**, **grounds** the AI in the app's active events and **falls back** to non-AI behaviour.

**Responsibilities**

| Component | Responsibilities |
|---|---|
| **Frontend** | Screens for the feeds, event details (with the going count), the assistant chat, profile/friends, event creation, and the moderator queues. Talks to the Core API, and to File Storage through signed URLs. |
| **Core API** | Authentication and roles, business rules (see [Main business rules](#main-business-rules)), event CRUD, subscriptions, friends, reports and verification. Builds the Events and "For you" feeds (database queries, no AI) and reads the stored "Surprise me" picks. Issues signed Storage URLs. Sends the sign-up verification email. Writes the **outbox** rows that start the asynchronous work. |
| **AI & Jobs** | Five Edge Functions: `assistant` (chatbot, AI2), `surprise-me` (BPMN 6), `notify-subscribers` (BPMN 9), `ai-cleanup` (deletes AI data when a user deletes their account or clears their history) and `expire-accounts` (BPMN 10). It is the **only component that holds the AI key**. |
| **Database** | One PostgreSQL with **two schemas**: `core` (owned by the Core API) and `ai` (owned by AI & Jobs). See [Data ownership](#responsibilities-and-data-ownership). |
| **File Storage** | ID card images (private, deleted after the decision) and event images (public). |

### Physical view – Level 1 (System Context)

![Physical view level 1](diagrams/uml/c4-l1-physical.svg)

### Physical view – Level 2 (Containers)

![Physical view level 2](diagrams/uml/c4-l2-physical.svg)

| Node | Hosts |
|---|---|
| **Vercel** | Static build of the frontend |
| **Render** (container host) | `core-api` Docker image (REST API) |
| **Supabase** | PostgreSQL + pgvector (schemas `core` and `ai`), Storage buckets (`id-cards` private, `event-images` public), **pg_cron + pg_net** (scheduler), and the **Edge Functions** runtime with the five AI & Jobs functions (BPMN 6, 9 and 10 in [04-product-vision.md](04-product-vision.md)), each deployed on its own |
| **GitHub Actions** | CI/CD: on every merge into `main`, builds and tests everything, applies database migrations, then deploys the frontend, the Core API image and the Edge Functions that changed |

**Deployment notes**

- **Secrets are split by component.** The Core API holds its database role, the Storage key, the email key (verification email) and the internal-call secret. The Edge Functions hold the AI key, the email key and their own database roles. **The AI key never reaches the Core API.**
- The browser uploads and downloads files **directly** from Supabase Storage, but only with a **short-lived signed URL** issued by the Core API after it checks permissions.
- **"For you"** is a normal database query run by the Core API when the student opens it, with no AI.
- **"Surprise me"** is computed by `surprise-me` in the **background** (every 3 hours) and stored in the `ai` schema. Opening it therefore doesn't wait for the AI. The chatbot is the only feature that calls the AI provider while the student waits.
- Every connection uses HTTPS/TLS.

---

## Backend architecture


### Components and boundaries

| Component | Runtime | Deployed with | Responsibility | Triggered by |
|---|---|---|---|---|
| **Core API** | Docker container (Render) | GitHub Actions → Render | Everything the user waits for that needs no AI: auth, roles, events, subscriptions, friends, reports, verification, "For you", signed URLs | Frontend (REST) |
| `assistant` | Edge Function, **synchronous** | `supabase functions deploy assistant` | AI2 chatbot: takes the question and the active events, calls the AI, stores the conversation, returns the answer and event ids | Core API |
| `surprise-me` | Edge Function, **scheduled** | `supabase functions deploy surprise-me` | BPMN 6: creates embeddings for new or changed events and recomputes "Surprise me" picks for active students | pg_cron, every 3 hours |
| `notify-subscribers` | Edge Function, **asynchronous** | `supabase functions deploy notify-subscribers` | BPMN 9: sends one email per `EVENT_CHANGED` / `EVENT_CANCELLED` / `WAITLIST_PROMOTED` / `ACCOUNT_EXPIRING` / `EVENT_REMINDER` outbox row, and first queues the event reminders that are due (rule 28) | pg_cron, every minute |
| `ai-cleanup` | Edge Function, **asynchronous** | `supabase functions deploy ai-cleanup` | Deletes a user's recommendations and assistant conversations on `USER_DELETED` / `USER_HISTORY_CLEARED` outbox rows, and conversations older than 6 months (rule 17) | pg_cron, every minute |
| `expire-accounts` | Edge Function, **scheduled** | `supabase functions deploy expire-accounts` | BPMN 10: queues the 7-day reminder in the outbox and asks the Core API to delete expired accounts (rule 19) | pg_cron, every night (twice, 10 minutes apart) |

**Why the boundary is between Core API and AI & Jobs:**

- **Different runtime profiles.** The Core API answers short requests. The functions make slow, unreliable calls to the AI and email providers, or run batch work. If the two shared a process, a slow AI provider or a long batch could use up the threads the API needs.
- **Different reasons to change.** Prompts, the AI model, embeddings and email templates change often during Sprint 3. Business rules change rarely. With the split, a prompt change redeploys only `assistant` or `surprise-me`.
- **Different secrets.** Only the functions have the AI key, so a vulnerability in the public-facing API cannot leak it.
- **Different failure domains.** If the AI provider or a function fails, students can still browse, filter, subscribe and organise (see [Failure handling](#failure-handling)).

**Why not more services:** the Core API is not split further. Events, subscriptions, friends and moderation are small, tightly related and often change together in one transaction (for example, cancelling an event and queueing its notifications). Splitting them would add network calls and distributed transactions for no benefit at this size.

### Responsibilities and data ownership

Each schema has **one owner** that writes it. The other component can only read it through **read-only views**, or write through the **outbox contract**. These rules are **enforced by PostgreSQL roles**, not by convention: each component connects with its own role, and each Edge Function has its own role with only the grants in its row.

| Data | Owner (writes) | Other access |
|---|---|---|
| `core.*`: users, universities, categories, events, subscriptions, friendships, messages, reports, verification requests, hidden events | **Core API** (`core_api` role) | None directly |
| `core.v_active_events` (view): published, not ended, no open report | Core API | `assistant`, `surprise-me`: `SELECT` |
| `core.v_student_profile` (view): anonymised profile (user id, interests, subscribed categories, hidden events, departure date, personalisation flag). No name or email. | Core API | `surprise-me`: `SELECT` |
| `core.outbox` (contract table) | Core API inserts rows; `expire-accounts` inserts only `ACCOUNT_EXPIRING` rows; `core.queue_event_reminders()` inserts `EVENT_REMINDER` rows when `notify-subscribers` calls it | Functions: `SELECT`, and `UPDATE` only on `status`, `attempts`, `processed_at` |
| `ai.event_embeddings` | `surprise-me` | – |
| `ai.recommendations` | `surprise-me` | Core API: `SELECT` (to serve "Surprise me") |
| `ai.assistant_conversations`, `ai.assistant_messages` | `assistant`; `ai-cleanup` deletes | Core API: `SELECT` (to show history) |
| `core.v_account_expiry` (view): user id, departure date and expiry date of students. No name or email. | Core API | `expire-accounts`: `SELECT` |
| `ai.expiry_reminders` (who was reminded, for which departure date, and the date the email gave) | `expire-accounts` | Core API: `SELECT`, and `DELETE` with the account |
| `ai.v_expired_accounts` (view): accounts that are due and were reminded | `expire-accounts` | Core API: `SELECT` (checked again before deleting) |

`notify-subscribers` also reads email addresses through a narrow view, `core.v_email_recipient(user_id, email)`, only for people with a pending email. Outbox rows never store them.

### Synchronous and asynchronous communication

| From → To | Style | Why |
|---|---|---|
| Frontend → Core API | **Synchronous** (HTTPS/JSON) | The user is waiting. |
| Core API → `assistant` | **Synchronous** (HTTPS, internal secret, **10 s timeout**) | The student is waiting for the answer. The Core API authenticates the student and rate-limits first, then sends only the user id and the question. |
| `expire-accounts` → Core API `POST /internal/accounts/{id}/expire` | **Synchronous** (HTTPS, internal secret) | Deleting an account (rule 18) changes `core` data and cancels events, which are Core API rules. The function calls them instead of copying them. The endpoint is idempotent. |
| Core API → functions via `core.outbox` | **Asynchronous** (transactional outbox, polled by pg_cron) | Slow external calls (email) and cross-schema clean-ups must not make the user wait, and must survive failures. |
| pg_cron → `surprise-me`, `expire-accounts` | **Asynchronous** (schedule) | Batch work over all students. |

Outbox rows are small and **versioned**, for example `{ "v": 1, "type": "EVENT_CHANGED", "eventId": …, "userId": …, "change": "TIME" }`. Each `type` has exactly one consumer.

### Coupling and cohesion

- **High cohesion:** the Core API holds all business rules that change data in the user's request. Each function does one job and depends on one external system (`notify-subscribers` → email, `assistant` and `surprise-me` → AI).
- **Loose coupling:** functions never call each other. They depend on the Core API only through three **explicit contracts**: the read-only views, the outbox table and the internal expire endpoint. The Core API depends on the functions only through the `assistant` endpoint, and it has a fallback for it.
- **Known coupling – the shared PostgreSQL:** both components use the same database instance. We accept this because the domain is small and relational, and it lets the event change and its outbox rows be saved in one transaction. It is kept under control by separate schemas, one role per component with minimal grants, views as the only read path into `core`, and migrations reviewed in pull requests (CODEOWNERS per schema).
- **Coupling to Supabase:** Edge Functions and pg_cron are Supabase features. The functions are plain TypeScript with no framework, so they could run as a small container if needed. Everything else is standard PostgreSQL.

### Deployment implications

- **Independent deployment:** the Core API image and each Edge Function have their own CI job and are deployed only when their folder changes. Redeploying `assistant` doesn't touch the Core API or the other functions.
- **Database first, backwards-compatible:** migrations run before the components are deployed. They must not break the version that is still running: add a column or view first, use it in the next deploy, and remove old ones in a later release. Views and the outbox are versioned contracts (`v` field), so a function that wasn't redeployed keeps working.
- **Environments:** one Supabase project and one Core API service for **test** and for **production**, and Vercel preview deployments for every pull request.
- **Limits to plan for:** Edge Functions have execution-time limits and cold starts. `surprise-me` therefore processes students in batches (a cursor in `ai.job_runs`) across several calls, and `assistant` is kept small so its cold start fits inside the 10 s timeout.
- **Rollback:** each component is rolled back on its own by redeploying the previous image or function version from Git.

### Failure handling

| Failure | What happens |
|---|---|
| **AI provider down or slow** | `assistant`: the Core API stops waiting after 10 s and shows *"It was not possible to retrieve the events"* (BPMN 8); the feed and filters keep working. `surprise-me`: keeps the last stored picks, or uses a rule-based pick marked as fallback ([06-responsible-ai.md](06-responsible-ai.md)). |
| **`assistant` function down** | Same as above: the Core API timeout and fallback apply. The rest of the app is not affected. |
| **Email service down** | Outbox rows stay `PENDING` and are retried on the next run. After 3 failed attempts they are marked `FAILED` and logged. |
| **A function crashes mid-batch** | A row is marked processed only **after** its work succeeds, so unprocessed rows are retried. Work is **idempotent**: emails are keyed by outbox row id, recomputing picks or embeddings overwrites the old result, and the expire endpoint does nothing for an already deleted account. |
| **Core API down** | The app is unavailable to users, but already-queued notifications are still sent and scheduled jobs still run. `expire-accounts` retries the expire call the next night. |
| **pg_cron doesn't run** | Work waits in the outbox; nothing is lost. The age of the oldest `PENDING` row is monitored. |
| **Supabase down** | The whole app is unavailable (single provider for data). Accepted for the MVP. |

---

## Data model (UML class diagram)

![UML class diagram](diagrams/uml/domain-model.svg)

- **Subscription** (User ↔ Event) and **Friendship** (User ↔ User) are **association classes**, because the link itself has data.
- **AssistantMessage** is part of its conversation (composition): deleting a conversation deletes its messages.
- **arrivalDate** and **departureDate** are the student's mobility period. They limit recommendations and set when the account expires.

### Main business rules

1. A user can only register with an email whose domain belongs to a registered host **University**. After verifying the email, a student must enter an **arrivalDate** and a **departureDate**: the departure must be after the arrival, and the stay can't be longer than 12 months.
2. Users with role **ORGANISER** create **OFFICIAL** events, shown with a "Verified organiser" badge. A student becomes an organiser when a **VerificationRequest** is **APPROVED** by a moderator. Since Sprint 2, an active **STUDENT** can create **PLAN**s (F20), which follow the same rules as events. Moderators can create neither (`403 CANNOT_CREATE_EVENTS`). The kind is set once, from the creator's role at creation.
3. The ID card image is deleted after the request is decided; only the decision is kept.
4. An association, the international office or a buddy programme is not a separate account: the person who publishes is verified as an organiser, and the name of what they represent is stored in **organisationName** (optional, so individual students can also organise). The moderator checks it during verification, and it is shown on that organiser's events.
5. An event must have a title, a start and end date, a place, a category and a price in euros (**0** means free; it can't be negative). The ticket link and image are optional; the ticket link must be an `https://` URL.
6. A user can subscribe to an event only once, and only while the event is **PUBLISHED** and has not ended. If the event has a **capacity** (1–50 places) and is full, the student is put on the **waitlist** instead (F21).
7. A friendship is created as **PENDING** by the *requester* and becomes **ACCEPTED** only when the *addressee* accepts. There is one row per pair. A request can only be sent to someone the sender sees under rule 23, at most 20 a day; sending one to somebody who already asked accepts them. A **DECLINED** request stays, and still looks pending to its sender, so it can't be repeated. Ending a friendship sets **REMOVED**, with the person who ended it as the addressee: only they can ask again. Friendships are between students: they are not shown once either becomes an organiser. A report between two people hides their friendship, requests and invites.
8. A report targets **either** an event **or** a user, never both. When it is decided, the reviewing moderator and the date are recorded.
9. An event's **going count** is its number of subscriptions. The names of other subscribers are never shown, except the first names and photos of the student's friends (F9) and, for the creator and the students going, the first names (and home countries, if given) of everyone going to that event (F22, F23). Students who turn on the list of rule 23 also see each other there.
10. A suggested **Category** is not visible in filters until a moderator approves it.
11. Only **PUBLISHED** events that haven't ended can be recommended or mentioned by the assistant. Events with an **OPEN** report, and events that start after the student's **departureDate**, are excluded.
12. Every "For you" event and every **Recommendation** has a human-readable **reason** that is shown to the student.
13. A **Recommendation** is a "Surprise me" pick made by the AI, or by the rule-based fallback when the AI fails (then **fallback** is true). It prefers events in categories the student is not interested in and has never subscribed to. If there are none, it uses the categories the student has subscribed to least.
14. An event a student **hides** ("Not interested") is never recommended to them again. This is stored even when personalisation is off. Nobody can hide their own event.
15. Personalisation uses the student's **subscriptions**. If **personalisationEnabled** is false, "For you" ignores them and uses only the student's chosen interests, the friends going (F9) and popular events.
16. An **ASSISTANT** message can only reference events that exist. Every event it mentions is linked through *references*.
17. Assistant conversations are deleted after **6 months**, or right away when the student clears their history.
18. When a user deletes their account, its status becomes **DELETED**, the name, school email and mobility dates are replaced with anonymous values, and their subscriptions, friendships, invites, messages (sent and received), recommendations and assistant conversations are deleted. Events they organised are cancelled.
19. **30 days after the departureDate**, the account is deleted as in rule 18 by a nightly job, and a reminder email is sent 7 days before. If the student changes their departure date, the expiry date moves with it. Nobody is deleted before a reminder was queued at least 7 days earlier: a student reminded late (a missed night, or a date in the past) still gets 7 full days. The rule covers **students**, who can change their dates; organisers and moderators have no stay to change, and the shared demo accounts are never deleted.
20. When a place is freed (a student going leaves, or the creator raises the capacity), the first student on the **waitlist** becomes going **in the same transaction**, and a `WAITLIST_PROMOTED` outbox row is added. The capacity can't be lowered below the number going (`409 CAPACITY_BELOW_GOING`). Joins and leaves lock the event row, so two students can't take the last place.
21. An event's optional **chat link** must be a `https://chat.whatsapp.com/…` or `https://t.me/…` invite, and is returned only to the creator and the students going.
22. **Home country** (ISO 3166 code) and up to 6 **languages** (ISO 639 codes) are optional profile fields, stored apart from `core.users` in `core.student_profiles`, and are not part of the anonymised AI views.
23. **Around the same time as you** (F26) is off until the student turns on **discoverable**, and it works both ways. Two students see each other only if both turned it on, both are active students of the same university, the other has not left yet, and neither has reported the other. Someone the student said hi to, or who waits for their answer, is under friends instead (rule 7); someone they declined or removed stays listed, so they can change their mind. The demo accounts have no university, so they only see each other. The optional **photo** is a JPEG of up to 100 KB, visible under the same rule, to friends, to someone the owner said hi to, and to a moderator while there is an open report about its owner.
24. **Instagram** (a name) and **WhatsApp** (a number with its country code) are optional profile fields, checked by format only, and returned only to the student and to accepted friends. The number is not verified.
25. An **event invite** (F27) can be sent together with a request, for an upcoming event that is active and is the sender's own or one they are going to. It does not reserve a place. Friends can share any upcoming active event in their chat.
26. A **message** (F28) is between two students who are friends (rule 7) when it is sent. It has a text of up to 1000 characters, an event, or both. A student sends at most 30 a minute. The website makes its id, so a repeated request saves it once, and an id of another message is refused (`409 MESSAGE_ID_TAKEN`). When a request is accepted, its text and invite become the first message. When a friendship ends, the chat is hidden from the one who ended it (**hidden_from**) and read-only for the other; what both ended is deleted. A report between the two hides it from both. The API never returns when a message was read.
27. A **prompt answer** (F29) belongs to one of six fixed prompts and has up to 120 characters. A student has at most two, for different prompts. They are returned to the student, to the people who see them in "Around the same time as you" (rule 23), to accepted friends, and to a moderator while there is an open report about the student. A request can name the prompt it replies to; the API copies the answer from the profile (**quote**), so nobody can put words in someone's mouth. A request needs a message or an invite (`400 EMPTY_MESSAGE`).
28. An **event reminder** (F30) is emailed once for each student and day of the event, between 24 hours and 1 hour before the start, to students going who joined at least 24 hours before it. At most 50 are queued in 24 hours, soonest events first. The demo accounts get none.

---

## API outline

The Frontend talks only to the Core API's **Events REST API** (`/api/v1`, JSON over HTTPS). Every endpoint except the `/auth` ones needs the user's token (`Authorization: Bearer <JWT>`), and the Core API checks the role on each call.

| Area | Endpoints | Who | Feature |
|---|---|---|---|
| **Account** | `POST /auth/signup`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/login` (`remember` for 30 days), `POST /auth/forgot-password`, `POST /auth/reset-password` | Anyone | F1, F31 |
| | `GET /me`, `PATCH /me` (mobility dates, interests, personalisation, `discoverable`, `instagram`, `whatsapp`, `prompts`), `DELETE /me` (rule 18), `DELETE /me/history` (rule 17) | Student | F1, F18 |
| **Events** | `GET /events` (filters: category, place, date, price, `kind`, `duringMyStay`, `friendsGoing`, `mine`), `GET /events/{id}` (with going count and friends going) | Student | F4, F5, F9, F17, F30 |
| | `POST /events`, `PATCH /events/{id}`, `POST /events/{id}/cancel`, `POST /events/{id}/image-upload-url` | Organiser of the event | F3, F16 |
| | `PUT /events/{id}/subscription`, `DELETE /events/{id}/subscription`, `PUT /events/{id}/hidden` | Student | F6, rule 14 |
| **Feeds** | `GET /me/for-you` (up to 20 events, each with `reason`, `categoryName` and `going`), `GET /me/surprise-me` | Student | F19, AI1 |
| **People** | `GET /me/people` (up to 20, best matches first), `GET /people/{id}/photo`, `PUT /me/photo` (`image/jpeg`), `DELETE /me/photo` | Student | F26 |
| **Assistant** | `POST /assistant/messages` (rate-limited), `GET /assistant/conversations`, `PATCH /assistant/messages/{id}/rating` | Student | AI2 |
| **Friends** | `GET /friends` (friends, requests, sent), `POST /friends/requests` (`userId`, `message` or `eventId`, optional `prompt`), `POST /friends/requests/{userId}/accept`, `POST /friends/requests/{userId}/decline`, `DELETE /friends/{userId}` | Student | F8 |
| | `GET /me/invitable-events` | Student | F27 |
| **Chats** | `GET /chats` (last message, unread, whose turn), `GET /chats/{userId}/messages` (newest 50, older with `before`), `POST /chats/{userId}/messages` (`id`, `text`, `eventId`), `POST /chats/{userId}/read` (`messageId`) | Student | F28 |
| **Categories** | `GET /categories`, `POST /categories` (suggest) | Student | F11 |
| | `POST /categories/{id}/approve` | Moderator | F11 |
| **Reports** | `POST /reports` (`eventId` or `userId`, a reason `FAKE`, `SPAM`, `OFFENSIVE` or `OTHER`, optional details) | Student, organiser, moderator | F7 |
| | `GET /reports?status=OPEN`, `POST /reports/{id}/decision` (`DISMISS`, `REMOVE_EVENT` or `SUSPEND_USER`; closes every open report on the same target) | Moderator | F7 |
| **Verification** | `POST /verification-requests` (returns a signed upload URL for the ID card) | Student | F2 |
| | `GET /verification-requests?status=PENDING`, `GET /verification-requests/{id}/id-card-url`, `POST /verification-requests/{id}/decision` | Moderator | F2 |
| **Internal** | `POST /internal/accounts/{id}/expire` (internal-call secret, not reachable with a user token) | `expire-accounts` | F18 |

**Conventions**

- Lists are paginated (`?cursor=…&limit=…`).
- Errors use one JSON shape, `{ "code": "...", "message": "..." }`, with the usual status codes: `400` invalid input, `401` not logged in, `403` wrong role, `404` not found, `409` rule broken (for example subscribing twice), `429` rate limit.
- If the assistant doesn't answer within 10 s, `POST /assistant/messages` returns `503` with code `ASSISTANT_UNAVAILABLE`, and the Frontend shows the fallback message (BPMN 8).
- The API is versioned in the path (`/api/v1`), so a breaking change becomes `/api/v2`.

## Asynchronous workflow

**Notify subscribers when an event changes or is cancelled** (F16, BPMN 9 in [04-product-vision.md](04-product-vision.md)).

An event can have many subscribers, and sending one email each would make the organiser wait and fail if the email service is down. The work is therefore split in two:

1. **Request (synchronous).** The organiser changes the time or place, or cancels the event. The **Core API** saves the event and, **in the same database transaction**, adds one `EVENT_CHANGED` or `EVENT_CANCELLED` row per subscriber to `core.outbox` (status `PENDING`). A cancellation also adds a row for each student on the waitlist. When a waitlisted student is moved up (rule 20), the Core API adds a `WAITLIST_PROMOTED` row in the same transaction ("A place opened up: you're now going to …"). It then answers the organiser straight away. The same happens when an organiser's account is deleted or expires, because their events are cancelled (rule 18).
2. **Background job (asynchronous).** Every minute, **pg_cron** calls the `notify-subscribers` Edge Function (through pg_net). The function takes a batch of `PENDING` rows, reads each recipient's email through `core.v_email_recipient`, sends the email through the email service and marks the row `SENT`.

**Reminders (F30)** use the same job. Before it sends, `notify-subscribers` calls `core.queue_event_reminders()`, which marks the subscription as reminded and adds the `EVENT_REMINDER` row in one statement. The function runs with its owner's rights, so the job still can't read who goes where, and it needs no schedule of its own. If queueing fails, the other emails are still sent.

- **Nothing lost:** the event change and its outbox rows are saved in one transaction, so a change is never saved without its notifications.
- **No duplicates:** each email is sent with the outbox row id as its idempotency key, so a retry after a crash doesn't send it twice. Runs that overlap don't take the same rows (`FOR UPDATE SKIP LOCKED`).
- **Retries:** if sending fails, `attempts` goes up and the row is retried on the next run. After 3 failed attempts it is marked `FAILED` and logged.
- **Monitoring:** the age of the oldest `PENDING` row is tracked. If it grows, the job or the email service is not working.
- **Privacy:** an outbox row only stores the user id, event id and type of change. Sent rows are deleted after 30 days.
- **No extra infrastructure:** the queue is a table in the existing PostgreSQL database, so no message broker is needed for the MVP.

The same outbox carries `USER_DELETED` and `USER_HISTORY_CLEARED` rows to `ai-cleanup`, so the AI data of a deleted account or a cleared history is removed within about a minute without the Core API writing to the `ai` schema. *Until the assistant (AI2) and `ai-cleanup` exist, the only AI data is the "Surprise me" picks, so the Core API deletes them itself in the same transaction (#16).*

## External integration

The system uses two external systems. Both are called only from the backend, through the ports in the logical view, and their keys are stored as secrets (see [Deployment notes](#physical-view--level-2-containers)).

| External system | Used by | What is sent | If it fails |
|---|---|---|---|
| **AI provider (LLM)** | `assistant` (chat answers), `surprise-me` (embeddings and picks) | Anonymous user id, the student's question or anonymised profile, and active events only. Never name or email. | Assistant: fallback message after 10 s. "Surprise me": last stored picks or the rule-based fallback. |
| **Email service** | Core API (verification and password reset emails), `notify-subscribers` (event changed or cancelled, a place opened up, the reminder the day before an event, and the 7-day reminder queued by `expire-accounts`) | Recipient email, and the event or account details for that email. | Verification: the student can ask for a new link. Notifications and reminders: retried from the outbox, then marked `FAILED`. |

- **Swappable providers:** each provider is called through one small module in the code, so it can be changed without touching the rest of the system.
- **Cost control:** the assistant is rate-limited per user, and "Surprise me" runs in the background every 3 hours instead of on each request.


---

## Non-functional requirements

Targets are for the pilot (~300 active students, ~100 active events, see [Operating costs](#operating-costs)). They are checked in Sprint 3, as the assignment asks for performance, accessibility and resilience evidence.

| # | Quality | Requirement | Why | How we check it |
|---|---|---|---|---|
| NFR1 | Performance | Feed, filters, event page and "For you" answer in **≤ 1 s (p95)** with 50 concurrent users. "Surprise me" opens just as fast. | The student is waiting. These are database queries, and "Surprise me" picks are precomputed, so the AI never adds latency (ADR-007). 50 users ≈ welcome-week peak. | Load test on the test environment |
| NFR2 | Performance | The assistant answers in **≤ 10 s**, otherwise the fallback message is shown. | Longest a user waits for a chat answer; it fits the Edge Function cold start (BPMN 8). | Timeout test with a slow AI stub |
| NFR3 | Reliability | **≥ 99 %** of change/cancel emails sent **within 5 min**. None lost or sent twice. | Success criterion in [04](04-product-vision.md#success-criteria-mvp). A moved event the student never hears about is the problem we solve. | Outbox: same transaction, idempotency key, 3 retries ([Asynchronous workflow](#asynchronous-workflow)); integration test that crashes the job mid-batch |
| NFR4 | Availability | **≥ 99 %** monthly uptime of the Core API during the semester. Browsing, filtering, subscribing and publishing keep working when the AI or email provider is down. | Events happen at fixed times; an outage before an event hurts most. The Render Starter plan doesn't sleep (ADR-018). | Uptime check on `/health`; degraded-mode demo with AI and email disabled ([Failure handling](#failure-handling)) |
| NFR5 | Scalability | Handles the pilot with **no plan change** except Render. The assistant prompt holds up to **500 active events**; above that it moves to pgvector retrieval. | Keeps cost at ≈ €57–169/month; upgrade paths are known (ADR-008, Supabase Pro). | Load test; Supabase usage dashboard |
| NFR6 | Security | Only host-university emails can sign up. Every endpoint except `/auth` needs a JWT, and the role is checked **on the server** on each call. All traffic uses HTTPS. The AI key exists only in the Edge Functions. Files are accessed only through short-lived signed URLs. Passwords are stored only as bcrypt hashes. Wrong passwords are limited to 10 per account and 100 per IP address in 15 minutes, and reset emails to 3 per account and 20 per address in an hour (`429`, ADR-022). Confirmation emails are limited to 5 per account and 100 per address in an hour. In a day a student can post 20 plans, an organiser 100 events, one event can change its time or place 10 times, and a user can suggest 5 categories. The website only runs its own scripts and only talks to the API and Supabase Storage (Content Security Policy). | Trust is the product: only verified organisers can publish (ADR-009, ADR-010, ADR-011). | API tests for wrong role → `403` and for the login limit; dependency and secret scanning in CI; threat model in [09](09-security-privacy.md) |
| NFR7 | Security | Assistant rate limit of **5 questions per student per day** (`429` beyond that). | Prevents abuse and caps the worst-case AI cost. | API test |
| NFR8 | Privacy (GDPR) | No name or email is sent to the AI provider. ID card images are deleted once the decision is made. Accounts are anonymised **30 days after departure**, conversations deleted after **6 months**, sent outbox rows after **30 days**. Verification decisions and reports are anonymised after **1 year**, logs kept **30 days** (no emails or tokens) and backups **7 days**. Personalisation can be turned off. | Students are EU users, and these rules are needed for data minimisation (business rules 3, 17–19). | Tests on the nightly expiry job; review of AI request payloads |
| NFR9 | Usability | Mobile-first responsive UI from **360 px** wide, in English. Subscribe to an event in **≤ 2 taps** from the feed. Each recommendation shows its reason. | Students use their phones, come from many countries and have little time (personas in [04](04-product-vision.md#personas)). | Usability test with 5 Erasmus students (task success, SUS ≥ 70) |
| NFR10 | Accessibility | **WCAG 2.1 AA**: keyboard navigation, labels, 4.5:1 contrast. | Required by the assignment (§6.1); React accessible components (ADR-015). | axe (WCAG 2.2 A and AA) on every screen in CI, at 320 px and 1280 px wide, + manual keyboard/screen-reader check |
| NFR11 | Observability | Structured JSON logs with a request id. A `/health` endpoint on the Core API. Metrics: latency, error rate, age of the oldest `PENDING` outbox row (alert at > 5 min), AI fallback rate. | Required by the assignment (§6.7). The outbox age is the first sign of a broken email job. | Operational dashboard (Sprint 2) |
| NFR12 | Maintainability | Each component is deployed on its own by CI after tests, static analysis and dependency checks pass. Migrations are backwards-compatible. Rollback = redeploy the previous version. | Small team, frequent changes to prompts (ADR-002, ADR-014). | GitHub Actions pipeline |
| NFR13 | AI trustworthiness | **0 invented events**, dates or places on the 50-question test set. The app works fully without AI. | Responsible AI ([06](06-responsible-ai.md#evaluation-approach)). | Offline evaluation before release |

---

## Operating costs

Monthly estimate for the **pilot**: one host university, **~300 active students** (≥ 30 % of incoming students, [04-product-vision.md](04-product-vision.md)) and **~100 active events** at a time. Prices are the providers' public list prices, checked in November 2026 ([Vercel](https://vercel.com/pricing), [Render](https://render.com/pricing), [Supabase](https://supabase.com/pricing), [Resend](https://resend.com/pricing), [Gemini](https://ai.google.dev/gemini-api/docs/pricing)). The **test** environment runs entirely on free plans, so only production is costed.

### Breakdown (production)

| Item | Plan | €/month | Why this plan |
|---|---|---|---|
| **Frontend** (Vercel) | Hobby | 0 | Static build; Hobby is free for non-commercial use, which covers a university pilot. Pro (€18/user) only if the app is commercialised. |
| **Core API** (Render) | Starter, 512 MB | 6 | The free plan sleeps after 15 min, which breaks the assistant's 10 s timeout and the nightly expire call (ADR-018). |
| **Database, Storage, Edge Functions** (Supabase) | Free | 0 | Usage fits the free limits: ~0.1 GB of data (500 MB), < 100 MB of images (1 GB), ~90 k function calls/month from the every-minute jobs (500 k), and ~2–3 GB of egress (5 GB) if event images are compressed to ≤ 50 KB. Free projects pause after a week without activity; the app's traffic and a daily GitHub Actions ping (for semester breaks) prevent it. The two free projects are used by test and production. |
| **Email** (Resend) | Pro, 50 k emails | 18 | Monthly volume (~800: 300 sign-ups, ~200 change notices, 300 expiry reminders) fits the free 3,000, but sign-ups in welcome week, expiry reminders at the end of the semester and one cancelled event with > 100 subscribers each exceed the **100/day** free limit (ADR-017). |
| **AI – "Surprise me"** (Gemini 3.1 Flash-Lite, €0.22 / €1.34 per 1 M input/output tokens) | Paid tier | 128 | 300 students × 8 runs/day × 30 days = 72 k calls × (~6.5 k input + ~250 output tokens) ≈ €0.0018/call. |
| **AI – assistant** (same model) | Paid tier | 16 | 300 students × 10 questions/month = 3 k calls × (~21 k input tokens, i.e. all active events, + ~400 output) ≈ €0.005/call. Not in the MVP (release 2). |
| **AI – embeddings** (`gemini-embedding-001`, €0.13 / 1 M tokens) | Paid tier | < 0.01 | ~60 new or changed events/month × ~200 tokens. |
| **CI/CD** (GitHub Actions) | Free | 0 | ~60 merges × ~10 min, plus the daily Supabase ping and backup (~3 min/day) = ~700 min/month, under the 2,000 free minutes. |
| **Total** | | **≈ €169** | **≈ €0.56 per active student per month** |

The AI uses the **paid tier** in production because data sent on the free tier may be reviewed by Google, and real student data must not be (ADR-019).

### Cost drivers and controls

- **"Surprise me" is three-quarters of the bill.** Recomputing every student every 3 hours mostly repeats work, since only ~15 events are published per week. Recomputing a student only when their inputs change (new event in their candidate categories, new subscription or "not interested") would cut it to ~1 run/day: **≈ €16**, and the **total to ≈ €57/month (≈ €0.19 per student)**. Gemini's Batch API (−50 %) fits this background job too.
- **The assistant grows with the number of events**, because the prompt holds all active events (ADR-008). Above ~500 events, switch to retrieval with pgvector, as planned in ADR-008.
- **Worst case is capped:** a per-user rate limit (5 questions/day → at most 45 k calls, ≈ €240) and a **budget alert** in Google Cloud. When the quota is used up, the normal AI fallbacks apply, so the app keeps working ([Failure handling](#failure-handling)).
- **Fixed vs variable:** hosting, email and domain (~€25) are fixed. Only AI grows with students: roughly **+€0.11 per extra student per month** with the optimisation above.
- **When to upgrade Supabase:** Pro (€22/month) when moving beyond the pilot, or when egress or storage approaches the free limits; it adds daily backups and removes pausing.
- **Who pays:** the app is free for students; at ≈ €57–169/month (≈ €342–1,014 per semester), the pilot can be funded by the international office or the student association.
