# Market Analysis - Erasmus Events App

This document summarises research into the channels Erasmus students use today and the existing event and community platforms. It looks at the features, business models and limitations that matter for an events app for Erasmus students and their organisers.

## Informal and non-digital alternatives

What Erasmus students use today instead of an app (survey of 9 Erasmus / exchange students, see [03-user-research.md](03-user-research.md)):

| Alternative | Used by | Strengths | Weaknesses |
|---|---|---|---|
| **Group chats** (WhatsApp, Discord, Telegram, including the associations' groups) | 7 / 9 | Already installed, instant, free | Event messages get buried; only reaches people already in the group, which new arrivals often aren't; changes and cancellations get lost |
| **Friends** (word of mouth) | 5 / 9 | Trusted; friends make students more likely to go | Erasmus students arrive knowing almost nobody |
| **Instagram** (association pages, stories) | 4 / 9 | Visual, easy to share | Stories disappear after 24 h; no filters by date, category or price; you must already follow the page |
| **Posters around campus** | 0 / 9 | Visible to everyone on campus | Only seen by chance; no reminders; quickly out of date |
| **University email** | 0 / 9 | Official and reliable | Mostly academic notices; ignored by students |

None of these gives one place with all events, filters, or updates when an event changes. This is the gap the app fills.

---

## General event platforms

| App | Platforms | Pricing | Main Limitation |
|-----|-----------|---------|-----------------|
| Meetup | Web / Mobile | Paid subscription (€12/month or €112/year), 7-day free trial | Paid to create groups; not for students |
| Eventbrite | Web / Mobile | Free for free events; fee per paid ticket | Not for students; anyone can publish |
| Luma | Web / Mobile | Free account | Not for students |

## Student apps

| App | Platforms | Pricing | Main Limitation |
|-----|-----------|---------|-----------------|
| Fizz | iOS only | Free | Not available on Android or web; an anonymous campus social feed, not an events app |
| CORQ | Mobile only | Free for students (the university pays) | Only works if the university uses the Campus Labs / Engage platform; US-focused |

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
- **Weak points for Erasmus students:** not student-specific, so their events are mixed with commercial ones; anyone can publish, with no verified organisers; ticket fees are a burden for small associations.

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
| Free to use  | ❌ (trial only) | ✅ | ✅ (university pays) | ✅ (fee on paid tickets) | ✅ |
| Cross-platform  | ✅ | ❌ (iOS) | ❌ (mobile) | ✅ | ✅ |
| Focused on events | ✅ | ❌ | ✅ | ✅ | ✅ |
| Made for Erasmus students  | ❌ | ❌ | ❌ | ❌ | ❌ |
| No institution enrolment needed | ✅ | - | ❌ | ✅ | ✅ |
| Verified organisers | - | - | ✅ (university-run) | ❌ | ❌ |
| Moderation  | - | ✅ (student moderators) | ✅ (university-run) | - | - |
| Interest / topic selection  | ✅ | - | - | - | ✅ |
| Event filters  | - | ❌ | ✅ (distance, theme, perks) | ✅ | - |
| Personalised recommendations  | ✅ | - | - | - | - |
| Notified when an event changes  | - | - | - | - | - |
| Chat / attendee messaging  | ✅ | ✅ (DMs) | - | - | ✅ |
| AI-assisted creation  | ✅ | - | - | - | - |
| Event map |-| - | - | - | ✅ |
| Personal calendar|  - | - | ✅ | - | ✅ |
| Ticketing & payments | - | - | - | ✅ | ✅ (Stripe) |



---

## Key Takeaways

- **The real competitor is the group chat**, which students already use. The app has to be easier than scrolling a chat, not just better than the other apps.
- **Organisers already have many tools**, and each association uses different ones. Publishing in our app must be quicker than posting in a group chat, or organisers won't adopt it.
- **Features worth adopting:**
  - Choosing interests on sign-up, followed by personalised recommendations (Meetup, Luma).
  - Topic-based discovery with a map of events (Luma).
  - A personal calendar of events (Luma, CORQ).
- **Things to avoid:**
  - Being limited to one platform (Fizz, CORQ).
  - Requiring institutions to enrol before students can use the app (CORQ).
  - Anonymous posting, which could lead to toxic content (Fizz).
  - Charging for basic actions such as creating a group (Meetup).

---

## Opportunity for Differentiation

- **Updates that reach students:** subscribers are notified when an event changes or is cancelled, which group chats, Instagram and the analysed platforms do not do.
- **A personal feed, not a list:** filters by category and price, "For you" and "Surprise me".
- **AI-powered discovery:** none of the analysed platforms offers a conversational assistant for finding events or a "Surprise me" mode. Meetup's AI only helps with creating groups.
- **Trust:** only verified organisers can publish, and a report system with moderators removes fake events.
- **No institution enrolment needed**, unlike CORQ, and **free**, unlike Meetup.
- **Cross-platform** (responsive web first), unlike Fizz.

---

## Sources

Meetup and Luma were analysed by the team directly in the apps. The other platforms were analysed from public information:

- [U.Porto - News and events](https://international.up.pt/web/en_newsandevents.html)
- [TechCrunch on Fizz](https://techcrunch.com/?p=2447455)
- [Protect Young Eyes - Fizz review](https://www.protectyoungeyes.com/apps/fizz-app-review)
- [Daemen Insight - Fizz](https://insight.daemen.edu/2025/10/whats-all-the-buzz-about/)
- [CORQ on the App Store](https://apps.apple.com/us/app/-/id940682997)
- [Purdue - CORQ](https://www.purdue.edu/sao/resources/corq-app.php)
- [Millersville - CORQ](https://blogs.millersville.edu/saem/corq/)
- [Wright State Guardian - CORQ](https://wsuguardian.com/the-corq-app-what-it-is-and-how-to-use-it/)
- [TickPick - Eventbrite 2026 changes](https://www.tickpick.com/blog/organizer/eventbrite-2026-fee-changes)
- [Posh - Eventbrite fees 2026](https://posh.vip/university/post/eventbrite-fees-explained-2026)
