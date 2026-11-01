# 9. Security and Privacy Assessment

Based on the architecture in [07-technical-design.md](07-technical-design.md) and the decisions in [08-adrs.md](08-adrs.md).

## Initial threat model

**Assets:** student accounts and personal data, ID card images, the trust in "verified organiser" events, the AI and email keys, and the AI budget.

| STRIDE | Threat | Mitigation |
|---|---|---|
| **Spoofing** | A non-student signs up | Only host-university email domains, with email verification (rule 1, ADR-010) |
| | Someone poses as an organiser to publish fake events | ID card checked by a moderator before the ORGANISER role is given (rule 2) |
| | Stolen session token | HTTPS only, short-lived JWT |
| **Tampering** | An organiser edits or cancels another organiser's event | Ownership checked on the server for every `/events/{id}` write |
| | SQL injection | Parameterised queries (Spring Data JPA); input validated on the server |
| | XSS through an event description | React escapes output by default; no raw HTML rendering |
| **Repudiation** | A moderator denies a decision | Reviewer and date stored on reports and verification requests (rule 8); structured logs with request id |
| **Information disclosure** | ID card image leaked | Private `id-cards` bucket, short-lived signed URL for moderators only, image deleted after the decision (rule 3, ADR-011) |
| | Who is going to an event is exposed | Only the going count is shown; names only for friends (rule 9) |
| | Personal data sent to the AI provider | Functions read only views with no name or email (ADR-005, ADR-009) |
| | AI or email key leaked | Keys only in backend secrets; AI key only in the Edge Functions; secret scanning in CI |
| **Denial of service** | Assistant abuse drains the AI budget | 5 questions per student per day (`429`), budget alert, non-AI fallback (NFR7) |
| | Password brute force on `/auth/login` | Rate limit per account (NFR6) |
| **Elevation of privilege** | A student calls moderator or organiser endpoints | Role checked on the server on every call; API tests for `403` (NFR6) |
| | A user token reaches `/internal/*` | Internal endpoints accept only the internal-call secret (ADR-012) |
| | Prompt injection in an event description | Event text passed as data; AI output only displays events; returned ids checked against the list (ADR-008) |
| **Abuse** | Spam, fake events or phishing ticket links | Reports and moderator review (F7); ticket links must be `https://` URLs (rule 5) |

## Sensitive data

| Data | Where | Handling |
|---|---|---|
| Name, school email | `core.users` | Read by email functions only through `core.v_email_recipient`; never in outbox rows or AI requests |
| Password | `core.users` | Stored only as a bcrypt hash (Spring Security, NFR6) |
| Arrival and departure dates | `core.users` | Used for expiry and to filter recommendations |
| ID card image | Supabase Storage, `id-cards` (private) | Moderators only, via signed URL; deleted after the decision |
| Subscriptions, interests, hidden events, friendships | `core.*` | Shown only to the user (and friends, for going); anonymised profile view for the AI |
| Assistant conversations | `ai.assistant_*` | Visible only to the student; deleted after 6 months or on request |
| Secrets (DB roles, AI, email, internal secret) | Render and Supabase secrets | Split by component; never in the frontend or the repository |

**Data processors** (to list in the privacy notice): Supabase, Render, Vercel, Resend (email and name), Google Gemini (anonymised data only, paid tier in production, ADR-019). **Assumption to confirm:** Supabase project hosted in an EU region.

## Access-control requirements

| Role | Can |
|---|---|
| **Anyone** | Sign up, verify email, log in |
| **STUDENT** | Browse, filter, subscribe, hide, use feeds and assistant, manage friends, suggest categories, report, request verification, edit or delete own account |
| **ORGANISER** | Student rights + create, edit and cancel **own** events |
| **MODERATOR** | Review reports and verification requests, view ID cards, approve categories, remove events, suspend users |
| **Internal** (`expire-accounts`) | `POST /internal/accounts/{id}/expire` only |

- Every endpoint except `/auth` needs a JWT; role and ownership are checked on the server.
- Default deny: a new endpoint is closed until a role is assigned.
- Database: one role per component and per Edge Function, minimal grants (ADR-005).
- Files: only through signed URLs issued after a permission check (ADR-011).

## Data-minimization measures

- No nationality, phone, photo or home address is collected.
- The ID card image is kept only until the decision; only the decision is stored.
- The AI receives anonymous ids, interests and active events, never name or email.
- Outbox rows store only user id, event id and change type.
- Other subscribers' names are never shown, only the count (except friends).
- Personalisation can be turned off (rule 15).

## Retention considerations

| Data | Kept for | How |
|---|---|---|
| Account and personal data | Until 30 days after departure (reminder at 7 days) | Nightly `expire-accounts` → anonymised (rules 18–19) |
| Account deleted by the user | Removed right away | `DELETE /me` + `ai-cleanup` |
| ID card image | Until the decision | Deleted by the Core API (rule 3) |
| Assistant conversations | 6 months, or until cleared | `ai-cleanup` (rule 17) |
| Sent outbox rows | 30 days | Cleanup job |
| Verification decisions, reports | 1 year, then anonymised | Cleanup job |
| Logs | 30 days; emails and tokens are never logged | Log retention setting of each host |
| Backups | 7 days; a deleted account remains in backups until they rotate | Daily backup job keeps only the last 7 |
