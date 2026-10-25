# 1. Problem and Opportunity Report

## Target community

**Incoming Erasmus and exchange students** at a host university, together with the **people and organisations that organise events for them or help them settle in**:

- **International student associations**.
- The university's **international office** and its welcome or orientation activities.
- **Buddy / mentor programmes** and individual students who organise activities for exchange students.

Local students are **not** the target of this release. The product, research and success criteria focus only on exchange students.

## Problem statement

- **Students:** Erasmus students stay only one or two semesters and arrive knowing nobody. Events are how they meet people, but they are scattered across group chats and Instagram, so students **find out too late** and miss them. In a short stay, a missed event can't be caught next time.
- **Organisers:** every semester new students arrive who aren't in their chats yet. Organisers repost the same event in many places and still don't reach everyone.

**Link to the theme (disruptions affecting everyday life):** events often change or get cancelled, and in a group chat the update gets lost. The app gives each event one up-to-date page and **notifies** subscribers of every change (F16 in [05-product-backlog.md](05-product-backlog.md)).

## Stakeholder map

| Stakeholder | Interest |
|---|---|
| **Erasmus / exchange students** | Find and attend events during their stay, settle in and meet people with the same interests. |
| **Organisers** (international student associations, international office, buddy programmes, individual students) | Reach every incoming student each semester and keep them up to date when events change. |
| **Moderators** | Verify organisers and review reports. |

## Problem evidence

- **Survey** of 9 Erasmus / exchange students (details in [03-user-research.md](03-user-research.md)):
  - 7 of 9 find out about events through **group chats**; nobody uses posters or university email.
  - 6 of 9 **missed an event** they wanted to attend, mostly because they **found out too late**.
  - Meeting people with similar interests scored only **3.2 / 5**.
  - 7 of 9 would use an app or website only for these events.

## Assumptions and risks

**Risks**

| Risk | Mitigation |
|---|---|
| Spam and fake events | Only verified organisers can publish (F2); report system and moderators (F7). |
| Organisers don't adopt the app, so there are no events (empty app) | Start with one host university and one international student association, and invite them to publish before students are invited. Interview them first. |
| Low use because students only stay one or two semesters | Onboard students during their first weeks (welcome days), when they need events the most. Measure success per semester. |
| Security risks (account takeover, data leaks) | School email verification, role-based access control, HTTPS, secrets only in the backend (see [09-security-privacy.md](09-security-privacy.md)). |
| Sensitive data in ID card images | Private storage, only the reviewing moderator can see it, deleted after the decision. |
| AI gives wrong or invented answers | The assistant only answers from events in the app, and every AI feature has a non-AI fallback (see [06-responsible-ai.md](06-responsible-ai.md)). |
| High number of users or requests | Containerised backend that can be scaled, cached feeds, rate-limited AI calls. |

**Assumptions**

| Assumption | How to validate | Status |
|---|---|---|
| Erasmus students currently find events mainly in group chats | Survey | Supported (7 / 9) |
| Erasmus students miss events because of this | Survey | Supported (6 / 9) |
| Erasmus students would use a dedicated events app or website | Survey | Supported (7 / 9) |
| A verified organiser makes events more trustworthy | Survey | Supported (average 4.2 / 5) |
| Associations and other organisers are willing to publish their events in the app | Interview association / international office organisers | Not yet validated |
| People will not lie when joining | School email verification and organiser ID check | Reduced by design |
| Users have access to the internet | – | Accepted |
