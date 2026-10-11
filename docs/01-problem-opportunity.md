# 1. Problem and Opportunity Report

## Target community

**University students**, both local students and Erasmus / exchange students, together with the people who organise events for them (student associations, university groups and individual students).

## Problem statement

University events are not in a centralised place. They are mostly shared in group chats, where the event message gets buried under unrelated messages. This makes it hard to know **what** is happening, **where** and **when**, so students miss events they would have enjoyed. Organisers, in turn, struggle to reach students outside their own group chats.

The app will also make it easier to meet people with the same interests.

**Link to the theme (disruptions affecting everyday life):** 
- Student events change often: the time or place moves, an event is cancelled, or tickets run out. In a group chat the update is just another message, so it gets lost like the original announcement, and students turn up at the wrong time or place, or **find out too late** (the most common reason for missing an event in our survey). The app gives each event a single page that the organiser keeps up to date, so students always see its current state, and everyone subscribed is **notified** when it changes or is cancelled (F16 in [05-product-backlog.md](05-product-backlog.md)).


## Stakeholder map

- Students (local and Erasmus): find and attend events.
- Organisers (student associations, groups, individual students): publish events.
- Moderators: verify organisers and review reports.

## Problem evidence

- **Survey** of 9 Erasmus / exchange students (details in [03-user-research.md](03-user-research.md)):
  - 7 of 9 find out about events through **group chats**; nobody uses posters or university email.
  - 6 of 9 **missed an event** they wanted to attend, mostly because they **found out too late**.
  - 7 of 9 would use an app or website only for university events.
- Screenshots of group chats showing the event message and the spam messages sent before the event (TODO).

## Assumptions and risks

**Risks**

| Risk | Mitigation |
|---|---|
| Spam and fake events | Only verified organisers can publish (F2); report system and moderators (F7). |
| Not enough users or events at launch (empty app) | Start with one university and invite student associations to publish first. |
| Security risks (account takeover, data leaks) | School email verification, role-based access control, HTTPS, secrets only in the backend (see [09-security-privacy.md](09-security-privacy.md)). |
| Sensitive data in ID card images | Private storage, only the reviewing moderator can see it, deleted after the decision. |
| AI gives wrong or invented answers | The assistant only answers from events in the app, and every AI feature has a non-AI fallback (see [06-responsible-ai.md](06-responsible-ai.md)). |
| High number of users or requests | Containerised backend that can be scaled, cached feeds, rate-limited AI calls. |

**Assumptions**

| Assumption | How to validate | Status |
|---|---|---|
| Students currently find events mainly in group chats | Survey | Supported (7 / 9) |
| Students miss events because of this | Survey | Supported (6 / 9) |
| Students would use a dedicated events app or website | Survey | Supported (7 / 9) |
| A verified organiser makes events more trustworthy | Survey | Supported (average 4.2 / 5) |
| Local students have the same problem as Erasmus students | Survey local students | Not yet validated |
| Organisers are willing to publish their events in the app | Interview student associations | Not yet validated |
| People will not lie when joining | School email verification and organiser ID check | Reduced by design |
| Users have access to the internet | – | Accepted |
