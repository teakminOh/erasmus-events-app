# 9. Security and Privacy Assessment

This assessment covers the architecture in [07-technical-design.md](07-technical-design.md), its security and privacy requirements (NFR6–NFR8, NFR11 in [Non-functional requirements](07-technical-design.md#non-functional-requirements)) and the decisions in [08-adrs.md](08-adrs.md). The users are mostly Erasmus students at a university in the EU, so the **GDPR** applies. The app processes personal data of students, and identity documents of organisers.

Each measure is marked as **Done** (in the walking skeleton, [10-walking-skeleton.md](10-walking-skeleton.md)) or **Planned** (with the sprint or feature that adds it). The [last section](#status-in-the-walking-skeleton) lists the open items.

## Initial threat model

**Assets**

| Asset | Why it matters |
|---|---|
| Accounts and tokens (JWT) | Whoever has them acts as the student, organiser or moderator |
| ID card images (F2) | Identity documents: the most sensitive data in the system |
| Personal data of students | Name, school email, mobility dates, interests, subscriptions, friends, assistant conversations |
| The organiser and moderator roles | Publishing events and removing content; the trust in "verified organiser" is the product's value ([01-problem-opportunity.md](01-problem-opportunity.md)) |
| Secrets | JWT signing secret, database roles, Storage key, email key, AI key, internal-call secret |
| Availability and cost | The AI budget and the email limits can be used up by abuse |

**Trust boundaries:** the browser ↔ the Core API (public internet), the Core API ↔ the Edge Functions (internal secret), the components ↔ the database (one role each), and the backend ↔ external providers (AI, email).

**Threats** (STRIDE)

| # | Threat | Example | Mitigation | Status |
|---|---|---|---|---|
| T1 | **Spoofing:** someone who isn't a student signs up | A user registers with a personal email | Only emails from a registered university domain, verified by email link (rule 1, ADR-010) | Planned (F1, Sprint 2) |
| T2 | **Spoofing:** stolen or guessed password | Credential stuffing on `POST /auth/login` | BCrypt password hashes; the same error, `401 INVALID_CREDENTIALS`, whether the email exists or not, with the same response time; at most 10 wrong passwords per account and 100 per IP address in 15 minutes (`429`, NFR6, ADR-022); a password reset ends every login of the account | Done |
| T3 | **Spoofing:** fake organiser publishes fake or paid-scam events | A student pretends to represent an association | Moderator checks the ID card before the role becomes `ORGANISER` (rule 2, F2); reports and removal (F7) | Role check: Done. Verification: Planned (F2) |
| T4 | **Tampering:** a user changes a token to raise their role | Editing the `role` claim | The JWT is signed (HS256) with a server-only secret of at least 32 bytes; signature and expiry are checked on every request | Done |
| T5 | **Elevation of privilege:** calling an endpoint the role doesn't allow | A student calls `POST /events` or `/categories/{id}/approve` directly | Role and ownership checked in the Core API on every call, never only in the frontend (F2, F3 acceptance criteria); deny by default | Done |
| T6 | **Elevation of privilege:** the internal endpoint is called from outside | `POST /internal/accounts/{id}/expire` with a user token | Separate internal-call secret of at least 32 bytes, compared in constant time; user tokens are refused, and so is every call when no secret is set. The API also checks that the account is due and its owner was reminded (ADR-012) | Done |
| T7 | **Information disclosure:** an ID card image leaks | Guessing or sharing a file URL | Private `id-cards` bucket; only the reviewing moderator gets a short-lived signed URL; image deleted after the decision (rule 3, ADR-011) | Planned (F2) |
| T8 | **Information disclosure:** who goes to which event | Listing the subscribers of an event to find a person | The API returns only the going count; first names and photos only of the student's own accepted friends, who are told so when they become friends; a report, or ending the friendship, hides them at once (rules 7, 9, F9, F17) | Done |
| T16 | **Information disclosure:** someone uses the list of people (F26) to look up or collect students | A demo login, or a student of another university, lists real people | Opt-in and mutual, same university only, at most 20 people, first names only, an arrival range instead of dates; the API answers `404` for a photo the viewer may not see, the same as for no photo; demo accounts only see each other (rule 23) | Done |
| T17 | **Harassment:** someone uses requests or invites to bother students, or to collect phone numbers | Saying hi to everybody, asking again after a "no", or accepting contact only to get a number | Only people who can already see each other; one request per pair, 20 a day; a "no" is final and not announced; contact links only between accepted friends; removing or reporting ends contact at once, and the request's message is filled into the report (rules 7, 24) | Done |
| T9 | **Information disclosure:** personal data sent to the AI provider | The prompt contains a name or email | Only anonymous ids, the question, anonymised profile views and active events are sent; functions read only views with no name or email; one provider module for Gemini (ADR-005, ADR-009, ADR-019, NFR8) | Planned (AI1, AI2) |
| T10 | **Information disclosure:** secrets in the code or the frontend | The AI key in the JavaScript bundle | Secrets only in environment variables of the component that needs them; the AI key only in the Edge Functions; nothing secret in Git or the frontend; secret scanning in CI (ADR-009, NFR6) | Env vars: Done. Secret scanning: Planned |
| T11 | **Tampering:** prompt injection in event text | An organiser writes instructions to the AI in a description | Event text passed as data; AI output only displays events, and the returned ids are checked against the list sent; reported events excluded (ADR-008, [06-responsible-ai.md](06-responsible-ai.md#risks-and-mitigations)) | Planned (AI2) |
| T12 | **Tampering:** injection and malicious content | SQL injection in filters; a script in an event title; a phishing ticket link | Parameterised queries only; React escapes text by default, no raw HTML rendering; ticket links must be `https://` URLs (rule 5); input length limits | Validation and URL check: Done. Others with the database and frontend |
| T13 | **Denial of service / cost:** abuse of expensive features | Flooding the assistant, or creating many events with many subscribers to exhaust the email quota | Assistant limited to 5 questions per student per day (`429`, NFR7); AI budget alert and non-AI fallback; request size limits; daily email volume monitored (ADR-017); limits on sign-ups, confirmation emails, new events, moved events and suggested categories (NFR6) | Assistant planned (AI2, F16); the other limits done |
| T14 | **Repudiation:** a moderator's decision is disputed | "I never removed that event" | Each report and verification decision records the moderator and the date (rule 8, F2); structured logs with a request id (NFR11) | Done (F2, F7: `core.reports.reviewer_id` and `decided_at`) |
| T15 | **Information disclosure:** a cross-component breach | A bug in a function reads or changes `core` data | One database role per component with minimal grants; functions read `core` only through views (ADR-005) | Planned (with the database) |

### Threat maps (attack trees)

Each tree starts from an attacker's **goal** (red) and shows the **attacks** that reach it (yellow) and their **mitigations** below them. The numbers (T1–T15) refer to the table above.

| Colour | Meaning |
|---|---|
| Red | Attacker's goal |
| Yellow | Attack |
| Green | Mitigation already in the walking skeleton |
| Light green, dashed border | Mitigation planned (see the sprint in the table above) |

**1. Abuse of account creation**

![Attack tree 1 – abuse of account creation](diagrams/uml/attack-tree-signup.svg)

**2. Account takeover**

![Attack tree 2 – account takeover](diagrams/uml/attack-tree-account-takeover.svg)

**3. Gaining organiser or moderator powers**

![Attack tree 3 – gaining organiser or moderator powers](diagrams/uml/attack-tree-privilege.svg)

**4. Stealing personal data**

![Attack tree 4 – stealing personal data](diagrams/uml/attack-tree-data.svg)

**5. Abusing events, the AI and free-plan limits**

![Attack tree 5 – abusing events, the AI and free-plan limits](diagrams/uml/attack-tree-content-ai.svg)

The trees are PlantUML files in [diagrams/uml](diagrams/uml) (`attack-tree-*.puml`, with the shared style in `_attack-tree.iuml`). They are edited and exported to SVG like the other diagrams ([team-process.md](team-process.md#editing-the-diagrams)). When a planned mitigation is implemented, change its `<<planned>>` to `<<done>>` and export again.

## Sensitive data

| Data | Where | Sensitivity | How it is handled |
|---|---|---|---|
| **ID card image** | Supabase Storage, `id-cards` (private) | **Very high** (identity document) | Uploaded directly with a signed URL, seen only by the reviewing moderator, deleted when the request is decided. Only the decision is kept (rule 3, ADR-011) |
| **Password** | `core.users.password_hash` | High | Stored only as a BCrypt hash. Never logged or returned by the API |
| **School email, name** | `core.users` | Personal data | Used for login and emails only. Read by the email functions through the narrow view `core.v_email_recipient`, never stored in outbox rows (07, [Asynchronous workflow](07-technical-design.md#asynchronous-workflow)). Not shown to other students |
| **Home country and languages** (F23) | `core.student_profiles` | Personal data, **optional** ("Prefer not to say" is the default) | Shown to the creator and the students going to the same plan, next to the first name, and, if the student turned it on, in the list of people who arrived around the same time (rule 23). Not in the anonymised AI views. Deleted with the account (rule 19) |
| **Profile photo** (F26) | `core.student_profiles.photo` | Personal data, **optional** | Cropped and re-encoded in the browser, which drops the location a camera stores. Up to 100 KB, kept in the row so it is deleted in the same transaction as the account. Visible only under rule 23, to friends and to someone the owner said hi to, and to a moderator while there is an open report about the person |
| **Instagram name and WhatsApp number** (F8) | `core.student_profiles.instagram`, `.whatsapp` | Personal data, **optional** | Returned only to the student and to accepted friends (rule 24). The form says that WhatsApp shows the phone number. Not in the AI views. Deleted with the account |
| **Prompt answers** (F29) | `core.student_prompts` | Personal data, **optional** (free text of up to 120 characters) | Shown to the people who see the student under rule 23, to accepted friends, and to a moderator while there is an open report about them (rule 27). The form shows them as part of what others see. Not in the AI views. Deleted with the account; an answer that was quoted in a request or message is deleted with that request or message |
| **Requests and invites** (F8, F27) | `core.friendships`, `core.event_invites` | Personal data (social graph, a message of up to 300 characters) | Seen only by the two people. Deleted with the account of either |
| **Messages between friends** (F28) | `core.messages` | Personal data, **private communication** (free text may contain anything) | Read and written only by two accepted friends; the API checks it on every call (rule 26). Moderators and the AI have no access. Never logged. Not encrypted end to end: whoever runs the database could read them. Links are shown as plain text. Someone who is removed keeps read access, so abuse can be reported. Deleted with the account of either |
| **Who's going** (first names, F22) | `core.subscriptions` + `core.users` | Personal data | Returned by the API only to the plan's creator and the students going; never in the feed. Only the first name, never the email |
| **Group chat link** (F22) | `core.events.chat_link` | Confidential to the people going | Only `https://chat.whatsapp.com/…` and `https://t.me/…` invites are accepted (`INVALID_CHAT_LINK`), so a plan can't link to a phishing page. Returned only to the creator and the students going |
| **Waitlist** (F21) | `core.waitlist` | Personal data (behaviour) | Visible to the student as their own position; others see only the count. Promotion emails go through the outbox, which holds ids only |
| **Arrival and departure dates** | `core.users` | Personal data | Used to filter recommendations and to set the account expiry (rule 19) |
| **Interests, subscriptions, hidden events, friends** | `core` | Personal data (behaviour, social graph) | Shown only to the student, except the going count and friends going (rule 9). The AI sees them only through `core.v_student_profile`, without name or email |
| **Assistant conversations** | `ai` schema | Personal data (free text may contain anything) | Deleted after 6 months or when the student clears the history (rule 17). Not logged |
| **Recommendations, embeddings** | `ai` schema | Derived data | Linked to the anonymous user id only. Deleted with the account |
| **Reports** | `core.reports` | Personal data of reporter and target | Visible only to moderators. The reporter's identity is not shown to the reported user |
| **Secrets** (DB roles, AI, email, internal secret, JWT) | Render and Supabase secrets | High | Split by component; never in the frontend or the repository |
| **Organisation name** | `core.users` | Public by design | Shown on the organiser's events (rule 4) |
| **Event data** | `core.events`, public `event-images` bucket | Public | Meant to be seen by all students |
| **Survey answers** | [`University Events Survey.csv`](../University%20Events%20Survey.csv) | None | Anonymous, no personal data collected ([03-user-research.md](03-user-research.md)) |

Apart from the optional home country (F23), profile photo (F26), Instagram name and WhatsApp number (F8), and prompt answers (F29), the app collects **no** nationality, home university, home address, location tracking, payment data (tickets are only external links) or special categories of data (GDPR art. 9).

**Legal basis and processors (GDPR)**

- **Legal basis:** the account data is needed to provide the service the student signs up for (contract, art. 6(1)(b)). Personalisation of "For you" and "Surprise me" can be turned off (`personalisationEnabled`). ID card verification is only for students who choose to become organisers.
- **Processors:** Supabase (database, storage, functions), Render (Core API), Vercel (static frontend, no personal data stored), Resend (email address and name, ADR-017), and Google Gemini (anonymised data only, paid tier in production, ADR-019). Each needs a data processing agreement. Render runs in Frankfurt (EU, set in [`render.yaml`](../render.yaml)). **Assumption to confirm:** the Supabase project is hosted in an EU region.
- **Privacy notice:** shown at sign-up. It says what is collected, why, for how long, who the processors are, and how to delete the account. It must exist before the pilot.
- **Data subject rights:** see (`GET /me`), correct (`PATCH /me`), delete (`DELETE /me`, rule 18) and clear history (`DELETE /me/history`, rule 17), all in the app itself, under "Edit my stay" → "Your data" (#16). Deleting cancels the events the user organises (their subscribers are emailed), gives their places to the waitlist, deletes a pending organiser request with its ID card image, and signs out the old token at once. Clearing the history deletes hidden events, past subscriptions and the "Surprise me" picks; events still to come stay joined. The shared demo accounts, whose password is published, cannot be deleted.

**Handling rules for the team**

- No personal data in logs: log user ids and error codes, never emails, names, passwords, tokens, questions or ID card references. The Core API's error handler returns a generic message for unexpected errors and logs the details on the server only.
- No real personal data in test environments: tests and the test environment use demo accounts only.
- Every connection uses HTTPS/TLS. Render, Vercel and Supabase provide it, and data at rest is encrypted by the providers.

## Access-control requirements

**Principles** (NFR6): deny by default, so a new endpoint is closed until a role is assigned. Every request is checked in the Core API (the frontend only hides buttons). There are two layers: the **role** (what kind of user) and **ownership** (whose data).

| Action | Student | Organiser | Moderator | Internal (secret) |
|---|---|---|---|---|
| Log in, see the feed and event details, subscribe, suggest categories | ✅ | ✅ | ✅ | – |
| See and change **own** profile, delete own account, clear own history | ✅ | ✅ | ✅ | – |
| Create events | Plans only (F20) | Official events | – | – |
| Change or cancel an event or plan | Only **their own** plan, while published and not ended | Only **their own**, while published and not ended | – | – |
| See who's going and the group chat link (F22) | Only for plans they created or are going to | Same | – | – |
| See people who arrived around the same time, and their photos (F26) | Only if both turned it on, same university | – | Photo of a person with an open report | – |
| Say hi to someone, see a friend's Instagram and WhatsApp, invite (F8, F27) | Say hi: only to people they see (F26). Contact links: only accepted friends | – | – | – |
| Read and write messages (F28) | Only with accepted friends. Read only, if the friend removed them | – | – | – |
| Report an event or user | ✅ | ✅ | ✅ | – |
| See report and verification queues, decide | – | – | ✅ | – |
| See an ID card image | – | – | Only the **reviewing** moderator, through a short-lived signed URL | – |
| Approve categories | – | – | ✅ | – |
| Expire an account | – | – | – | `expire-accounts` only |
| Call the `assistant` function | – | – | – | Core API only |

**Requirements**

1. **AC1 – Authentication.** All `/api/v1` endpoints except `POST /auth/*` require a valid, unexpired JWT (`401 UNAUTHORIZED` otherwise). Tokens expire after 12 hours, or after 30 days if the user chose "Keep me signed in"; a moderator's always after 1 hour (ADR-022). *Done.*
2. **AC2 – Roles.** The role comes from the user's account and is checked on every call (`403` otherwise). *Done.*
3. **AC3 – Ownership.** Organisers change only their own events. Users read and change only their own profile, subscriptions and conversations. *Done for events.*
4. **AC4 – Account status.** Only `ACTIVE` accounts can log in. A **suspended or deleted** account, or a **role change**, must take effect on the next request, not only when the token expires. *Done.* Login checks the status, and only after the right password it says whether the account is suspended (`403 ACCOUNT_SUSPENDED`) or its email isn't confirmed (`403 ACCOUNT_NOT_ACTIVE`). On every request, a filter after the JWT check reads the user and returns `401 ACCOUNT_NOT_ACTIVE` when the account is no longer `ACTIVE` or its role changed (F7, #47), so the web client signs them out. Cost: one lookup by primary key per request.
5. **AC5 – No enumeration.** Login, sign-up and "Forgot your password?" give the same answer whether or not an email is registered. Other users' data is never returned by id unless the role allows it (`404`, not `403`, for data the user may not know exists). *Login: Done.*
6. **AC6 – Service-to-service.** The internal-call secret is separate from user tokens, different per environment, and accepted only on `/internal/*` and by the `assistant` function. User tokens are refused there (ADR-012). *Done* for `/internal/*`; the `assistant` function is planned.
7. **AC7 – Database.** One PostgreSQL role per component and per Edge Function, with only the grants in the [data ownership table](07-technical-design.md#responsibilities-and-data-ownership) (ADR-005). The Core API never connects as the database owner. *Planned.*
8. **AC8 – Files.** Signed URLs only after a permission check, short-lived (minutes). The `id-cards` bucket is private (ADR-011). *Planned.*
9. **AC9 – Browser.** CORS allows only the app's own frontend origins. No cookies, so no CSRF; the token is sent in the `Authorization` header. *Done.*
10. **AC10 – Operations.** Only team members have access to the hosting dashboards, with two-factor authentication. Production deploys need a reviewer's approval in the GitHub `production` environment. Secrets are rotated if a member leaves or a secret leaks.

## Data-minimization measures

| Measure | Where |
|---|---|
| Only the data each feature needs: home country and languages are optional, and there is no phone, photo, home address, home university, location tracking or payment data | Domain model ([07](07-technical-design.md#data-model-uml-class-diagram)) |
| ID card images deleted as soon as the request is decided; only the decision and the reason are kept | Rule 3, F2 |
| The AI provider receives anonymous ids, the question, anonymised profiles and active events only, never name or email | ADR-009, [06-responsible-ai.md](06-responsible-ai.md) |
| Functions read personal data through narrow views: `v_student_profile` without name or email, `v_email_recipient` only when sending an email | ADR-005 |
| Outbox rows hold only ids and the type of change, never emails or names; sent rows deleted after 30 days | [Asynchronous workflow](07-technical-design.md#asynchronous-workflow) |
| Other students see only the going count; names only of the student's friends | Rule 9, F17 |
| First names, home countries and the group chat link are shown only to the people going to the same plan, and the check is in the API, not the UI | F22, F23 |
| Personalisation can be turned off; "For you" then ignores the subscription history | Rule 15 |
| The Core API sends the `assistant` function only the user id and the question | ADR-009 |
| Logs hold ids and error codes, not personal data | [Sensitive data](#sensitive-data) |
| Accounts are automatically deleted after the mobility period, so data isn't kept "just in case" | Rule 19, F18 |
| The user-research survey was anonymous | [03-user-research.md](03-user-research.md) |

## Retention considerations

The periods are set by NFR8 in [07-technical-design.md](07-technical-design.md#non-functional-requirements).

| Data | Kept for | Then |
|---|---|---|
| **Account** (name, school email, mobility dates, interests, home country, languages, prompt answers) | Until **30 days after the departure date** (reminder at least 7 days before; students only, an organiser deletes their account themselves) | Nightly `expire-accounts` anonymises it: name, email and dates replaced; subscriptions, friendships, messages, recommendations and conversations deleted; events they organised cancelled (rules 18, 19) |
| **Account deleted by the user** | Removed right away | `DELETE /me` (rule 18); `ai-cleanup` once the assistant exists |
| **ID card image** | Until the moderator decides | Deleted by the Core API (rule 3) |
| **Messages between friends** | Until the account of either of the two is deleted, or both ended the friendship | Deleted by the Core API (rules 18 and 26) |
| **Assistant conversations** | **6 months**, or until the student clears the history | Deleted by `ai-cleanup` (rule 17) |
| **Recommendations, embeddings** | Until recomputed (every 3 hours) or the event ends | Overwritten or deleted; deleted with the account |
| **Outbox rows** | Until sent; sent rows **30 days** | Deleted by a cleanup job |
| **Expiry reminders** (`ai.expiry_reminders`) | Until the account is deleted | Deleted |
| **Verification decisions, reports** | **1 year** | Anonymised by a cleanup job |
| **Events** | As long as the organiser's account; ended events stay for subscribers' history | Cancelled when the organiser's account is deleted |
| **Logs** | **30 days**; emails and tokens are never logged | Log retention setting of each host |
| **Backups** | **7 days** | Daily backup job keeps only the last 7. A deleted account remains in backups until they rotate; this is stated in the privacy notice |

## Status in the walking skeleton

The walking skeleton is only the Core API, with data in memory ([10-walking-skeleton.md](10-walking-skeleton.md)).

**Done**

- BCrypt password hashes. Login gives the same error, with the same timing, for an unknown email and a wrong password.
- Signed JWTs (HS256) that expire after 12 hours, 30 days ("Keep me signed in") or 1 hour (moderators). Each carries the session version of the account, so a password reset ends them all.
- Password reset links hold a random 256-bit token. Only its hash is stored. It works once, for 30 minutes, and is never logged.
- The secret comes from the environment, must be at least 32 bytes, and Render generates one per environment.
- Deny-by-default access, role checks, and the organiser-ownership check on events.
- Input validation and length limits on every request body, and `https://`-only ticket links (rule 5).
- CORS limited to configured origins, no cookies, and stateless sessions.
- Generic `500` answers. No personal data in logs.
- Only `/actuator/health` and `/actuator/info` are public, without details.
- The container runs as a non-root user.

**To do before real users** (Sprint 2 unless noted)

| Item | Requirement |
|---|---|
| Re-check the role and status from the database on every request, so a suspension takes effect immediately | AC4 |
| Sign-up restricted to university domains, with email verification | T1, F1 |
| Database roles and grants per component | AC7 |
| Remove the demo accounts and their shared password from the production environment | – |
| Organiser verification with the private ID card bucket and signed URLs | T7, AC8, F2 |
| Assistant limit of 5 questions per day (Sprint 3) | T13, NFR7 |
| Data processing agreements, Supabase in an EU region, and the privacy notice (before the pilot) | [Sensitive data](#sensitive-data) |
| Dependency and secret scanning in CI (for example GitHub Dependabot and secret scanning) | NFR6, NFR12 |
| **Report a plan or a user**: done in Sprint 3 (F7, #47). Any signed-in user reports an event, a plan or a person; a moderator dismisses it, removes the event or suspends the account. The shared demo moderator can't see or decide reports, as for ID cards; the review needs a personal moderator account | T4, F7, F20 |
