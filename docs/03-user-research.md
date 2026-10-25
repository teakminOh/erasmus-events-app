# 3. User Research

## Research method

An anonymous online survey ([Google Forms](https://forms.gle/prYXWvc1WH2uLNePA)) for **Erasmus and exchange students**, about how they find out about events in the city where they are studying. It takes about 2 minutes.

- **Respondents:** 9 Erasmus / exchange students.
- **Period:** 23–29 September 2026.
- **Raw answers:** [University Events Survey.csv](../University%20Events%20Survey.csv) (anonymous, no personal data collected).

| # | Question | Type | What it checks |
|---|---|---|---|
| 1 | How do you usually find out about events in your Erasmus city? | Multiple choice (group chats, Instagram, posters, friends, university email, other) | Where event information is today |
| 2 | Since arriving, have you missed an event you would have liked to attend? | Yes / No / Not sure | Whether the problem exists |
| 3 | If yes, what was the main reason? | Single choice (didn't know, found out too late, unclear information, lost in the group chat, other) | Why events are missed |
| 4 | How much more likely are you to go to an event if someone you know is going? | Scale 1–5 | Value of the friends feature |
| 5 | How easy has it been to meet people with similar interests in your Erasmus city? | Scale 1–5 | Value of interest-based discovery |
| 6 | Which filters would you use most when looking for events? | Multiple choice (category, date, location, price, friends going, language, other) | Which filters to build first |
| 7 | Would you use an app or website only for university events? | App / website only / maybe / no | Demand and platform |
| 8 | Would you trust an event more if the organiser was verified? | Scale 1–5 | Value of organiser verification |

## Findings

**1. Most students find events through group chats, and nobody uses official channels.**

| Channel | Respondents |
|---|---|
| Group chats (WhatsApp, Discord, etc.) | 7 / 9 |
| Friends | 5 / 9 |
| Instagram | 4 / 9 |
| Posters around campus | 0 / 9 |
| University email | 0 / 9 |

**2. Missing events is common.** 6 of 9 missed an event they wanted to attend, 2 were not sure and only 1 said no.

| Main reason (6 who answered *Yes*) | Respondents |
|---|---|
| I found out too late | 3 |
| I didn't know about it | 1 |
| The message got lost in the group chat | 1 |
| The information was unclear | 1 |

**3. Friends matter.** Average **4.1 / 5** for "more likely to go if someone I know is going"; 6 of 9 answered 4 or 5, and nobody answered below 3.

**4. Meeting people with similar interests is only moderately easy.** Average **3.2 / 5**; 2 of 9 answered 2 (hard), only 1 answered 5.

**5. Category and price are the filters students want.** 5 of 9 chose category and 4 of 9 chose price. Nobody chose date, location, friends going or language.

**6. There is demand, and many prefer a website.** 7 of 9 would use it: 4 would install an app and 3 would only use a website. 1 said maybe and 1 said no.

**7. Verification builds trust.** Average **4.2 / 5** for "trust an event more if the organiser was verified"; 7 of 9 answered 4 or 5.

## Limitations

- **Small sample:** 9 answers, so the results show a direction, not statistical proof.
- **Only students were asked.** Organisers (international student associations, the international office and buddy programmes) and moderators were not interviewed. The next step is the [organiser interview](#next-step--organiser-interview).

## Resulting product decisions

| Finding | Decision | Backlog |
|---|---|---|
| 1, 2: events are scattered in group chats and found out about too late | Keep a single **event feed** as the core of the MVP, and **notify subscribers** when an event changes or is cancelled. Consider a notification when a new event is published in a category the student follows. | F4, F16, F19 |
| 3: friends make students more likely to go | Keep **friends** and **which friends are going**. Students arrive knowing nobody, so also show **how many Erasmus students are going**. | F8, F9, F17 |
| 4: meeting people with similar interests is not easy | Keep interest-based recommendations and "Surprise me". | F19, AI1 |
| 5: category and price are the main filters | Keep the **category** filter. **Add a price (free / paid) field to events and a price filter.** | F3, F5 |
| 6: 3 of 9 want only a website | Build a **responsive web app first**, so nothing needs to be installed. | – |
| 7: verification builds trust | Keep **organiser verification** as a *Must*. | F2 |
| Limitations | In Sprint 2, interview organisers. | – |

## Next step – Organiser interview

A semi-structured interview (about 20 minutes) with 2–3 organisers from the pilot university: the pilot international student association, the international office and the buddy programme. **No interviews have been done yet**, so there are no results here.

| # | Question | What it checks |
|---|---|---|
| 1 | How many events do you organise per semester, and what kinds? | Volume of events for the app |
| 2 | Where do you announce an event today? How many places do you post the same event in? | Current channels and duplicated work |
| 3 | How do you reach students who have just arrived and aren't in your groups yet? | Reach problem for new students |
| 4 | How often does an event change time or place, or get cancelled? How do you tell people? | Value of change notifications (F16) |
| 5 | How do you know how many people are interested or going? | Value of the subscriber count |
| 6 | Do you sell tickets? Where? | Ticket link (F3) |
| 7 | Have fake or copied events ever been posted in your name? | Value of verification and reports (F2, F7) |
| 8 | Who in your team would publish events in the app? | Who needs an organiser account (F2) |
| 9 | Would the people who publish accept a one-time ID card check by a moderator? | Verification method (F2) |
| 10 | Would you publish your events in a new app? What would make you stop? | Willingness to adopt (main assumption) |
