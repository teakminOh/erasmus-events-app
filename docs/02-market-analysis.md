# Market Analysis – Student Event App

This document summarises research into existing event and community platforms, looking at the features, business models and limitations that matter for a student-focused event app.

## Competitors Analysed

| App | Platforms | Pricing | Main Limitation |
|-----|-----------|---------|-----------------|
| Meetup | Web / Mobile | Paid subscription (€12/month or €112/year), 7-day free trial | Paid to create groups |
| Fizz | iOS only | Free | Not available on Android or web; an anonymous campus social feed, not an events app |
| CORQ | Mobile only | Free for students (the university pays) | Only works if the university uses the Campus Labs / Engage platform |
| Eventbrite | Web / Mobile | Free for free events; fee per paid ticket | Not student-specific; anyone can publish |
| Luma | Web / Mobile | Free account | Not student-specific |

---

## Informal and non-digital alternatives

What students use today instead of an app (survey of 9 Erasmus / exchange students, see [03-user-research.md](03-user-research.md)):

| Alternative | Used by | Strengths | Weaknesses |
|---|---|---|---|
| **Group chats** (WhatsApp, Discord) | 7 / 9 | Already installed, instant, free | Event messages get buried; only reaches people already in the group; changes and cancellations get lost |
| **Friends** (word of mouth) | 5 / 9 | Trusted; friends make students more likely to go | Depends on who you know; hard for newcomers and Erasmus students |
| **Instagram** (association pages, stories) | 4 / 9 | Visual, easy to share | Stories disappear after 24 h; no filters by date, category or price; you must already follow the page |
| **Posters around campus** | 0 / 9 | Visible to everyone on campus | Only seen by chance; no reminders; quickly out of date |
| **University email** | 0 / 9 | Official and reliable | Mostly academic notices; ignored by students |

None of these gives one place with all events, filters, or updates when an event changes. This is the gap the app fills.

---

## Meetup

**Onboarding**
- On sign-up, asks the user to pick the categories they are interested in.
- Recommends groups straight after sign-up.

**Monetisation**
- Monthly subscription of **€12** or annual subscription of **€112**.
- **7-day** free trial.
- Creating a group requires payment.
- One of the subscription tiers gives access to the app's **API**.

**Features**
- Built-in chat.
- AI assistant that helps when creating a group.
- Unclear whether it has a friends feature.

---

## Fizz

- **Only works on iOS**, so Android and web users are left out.
- **Student-only:** sign-up requires a verified school email, and each student only sees their own college's community.
- **Anonymous social feed:** students post text, polls and photos without a name, with Reddit-style up/down votes and direct messages.
- **Moderation** by a team of student moderators.
- **Not built for events:** there is no event page, calendar or filter. Anonymity has also led to complaints about toxic content.
- Free for students.

---

## CORQ

- **Only works on mobile.**
- Made by Campus Labs. It shows events and student organisations from the university's **Engage** platform, so it only works if the **university pays for and runs** that platform.
- **Features:** events for today, this week or later; filters by distance, theme and perks (e.g. free food); add to calendar, share and RSVP; a QR **Event Pass** for check-in; a list of student organisations.
- Free for students; the university pays.
- **Weak points:** low app-store ratings (around 2 / 5), and universities report that students use it mostly in the first week.
- These requirements make it hard to use at institutions that have not joined, including most European universities.

---

## Eventbrite

- **General ticketing and event platform**, on web and mobile. Events can be browsed without an account.
- **Free to publish free events.** For paid events, Eventbrite charges a **service fee per ticket**; optional Pro plans add marketing tools.
- **Strengths:** large audience, ticketing and payments built in, check-in tools.
- **Weak points for students:** not student-specific, so campus events are mixed with commercial ones; anyone can publish, with no verified student organisers; ticket fees are a burden for small student associations.

---

## Luma

**Accounts & Discovery**
- Accounts can be created for free.
- Users subscribe to **topics** that group related events.
- Each topic has a **map** showing where its events take place.
- Users can create their own **calendar**.

**Event Creation**
- When creating an event, the organiser can set:
  - Location
  - Time range
  - Ticket price
  - Capacity
  - Whether attendance needs approval
- Events can be **public** or **private**.
- Supports multiple **ticket types**.
- Connects to **Stripe** for payments.

**Communication**
- Organisers can invite people.
- Organisers can message everyone attending the event.

---

## Feature Comparison

| Feature | Meetup | Fizz | CORQ | Eventbrite | Luma |
|---------|:------:|:----:|:----:|:----------:|:----:|
| Free to use | ❌ (trial only) | ✅ | ✅ (university pays) | ✅ (fee on paid tickets) | ✅ |
| Cross-platform | ✅ | ❌ (iOS) | ❌ (mobile) | ✅ | ✅ |
| Focused on events | ✅ | ❌ | ✅ | ✅ | ✅ |
| Student-only access | ❌ | ✅ (school email) | ✅ (campus login) | ❌ | ❌ |
| No institution enrollment needed | ✅ | – | ❌ | ✅ | ✅ |
| Verified organisers | – | – | ✅ (university-run) | ❌ | ❌ |
| Moderation | – | ✅ (student moderators) | ✅ (university-run) | – | – |
| Interest / topic selection | ✅ | – | – | – | ✅ |
| Event filters | – | ❌ | ✅ (distance, theme, perks) | ✅ | – |
| Group / event recommendations | ✅ | – | – | – | – |
| Chat / attendee messaging | ✅ | ✅ (DMs) | – | – | ✅ |
| AI-assisted creation | ✅ | – | – | – | – |
| Event map | – | – | – | – | ✅ |
| Personal calendar | – | – | ✅ | – | ✅ |
| Ticketing & payments | – | – | – | ✅ | ✅ (Stripe) |
| Public / private events | – | – | – | – | ✅ |
| Approval-based attendance | – | – | – | – | ✅ |
| Public API | ✅ (paid tier) | – | – | – | – |

*"–" = not observed or not analysed.*

---

## Key Takeaways

- **Gap in the market:** none of the apps is both student-focused and easy to access. CORQ targets students but depends on universities enrolling, Fizz is iOS-only and not about events, Meetup charges for key features, and Eventbrite and Luma are not student-specific.
- **The real competitor is the group chat**, which students already use. The app has to be easier than scrolling a chat, not just better than the other apps.
- **Features worth adopting:**
  - Choosing interests on sign-up, followed by personalised recommendations (Meetup, Luma).
  - Topic-based discovery with a map of events (Luma).
  - Flexible event setup: capacity, approval, public/private, ticket types (Luma).
  - Messaging between organisers and attendees (Meetup, Luma).
  - A personal calendar of events (Luma).
- **Things to avoid:**
  - Being limited to one platform (Fizz, CORQ).
  - Requiring institutions to enroll before students can use the app (CORQ).
  - Anonymous posting, which could lead to toxic content (Fizz).
  - Charging for basic actions such as creating a group (Meetup).

---

## Opportunity for Differentiation

- **Student-only:** sign-up requires a school email.
- **No institution enrolment needed**, unlike CORQ.
- **Cross-platform** (web and mobile), unlike Fizz.
- **Free core features**, unlike Meetup.
- **Social discovery:** the feed is driven by what friends are attending.
- **AI-powered discovery:** none of the analysed competitors offers a conversational assistant for finding events or a "Surprise me" recommendation mode. Meetup's AI only helps with creating groups.
- **Trust:** only verified organisers can publish, and a report system with moderators removes fake events. Eventbrite and Luma let anyone publish.
- **Updates that reach students:** subscribers are notified when an event changes or is cancelled, which group chats and Instagram do not do.

---

## Sources

Meetup and Luma were analysed by the team directly in the apps. Fizz, CORQ and Eventbrite were analysed from public information:

- [TechCrunch on Fizz](https://techcrunch.com/?p=2447455)
- [Protect Young Eyes – Fizz review](https://www.protectyoungeyes.com/apps/fizz-app-review)
- [Daemen Insight – Fizz](https://insight.daemen.edu/2025/10/whats-all-the-buzz-about/)
- [CORQ on the App Store](https://apps.apple.com/us/app/-/id940682997)
- [Purdue – CORQ](https://www.purdue.edu/sao/resources/corq-app.php)
- [Millersville – CORQ](https://blogs.millersville.edu/saem/corq/)
- [Wright State Guardian – CORQ](https://wsuguardian.com/the-corq-app-what-it-is-and-how-to-use-it/)
- [TickPick – Eventbrite 2026 changes](https://www.tickpick.com/blog/organizer/eventbrite-2026-fee-changes)
- [Posh – Eventbrite fees 2026](https://posh.vip/university/post/eventbrite-fees-explained-2026)
