# 4. Product Vision

The **motive** for the product (why it needs to exist) is in [01-problem-opportunity.md](01-problem-opportunity.md). This document describes **where we want to get to** and **for whom**.

## Vision

> **No Erasmus student spends their exchange alone: from the day they arrive, they can find people to do things with, ask others to join them, and know what is happening for them in their host city.**

*Updated after the Sprint 2 review on 3 December 2026.* The professor asked for a sharper focus on the student who arrives in a foreign city knowing no one. The product now starts from **people meeting each other**: any verified student can post a **plan** ("Algarve this weekend", "hike to Peneda-Gerês", "coffee, anyone?") and others join it, next to the official events from verified organisers.

## Positioning statement

> **For** Erasmus and exchange students **who** have only a few months in a new city and want to meet people and take part in its student life, **our app** is a free web and mobile hub **where** they join plans posted by other exchange students or post their own, and find the official events organised for them, kept up to date and matched to their interests. **Unlike** the WhatsApp groups and Instagram pages they use today, or general platforms like Meetup and Eventbrite, **our product** is made only for exchange students, only verified organisers can publish, and every change or cancellation reaches the students who are going.

## Value proposition

| For | Value |
|---|---|
| **Erasmus students** | From the first screen, plans by other exchange students this week that they can join with one tap, and quick plans to ask others to meet them ("coffee or a drink", "language exchange", "hike this weekend"). Once going, they see who else is going, where they come from, and the plan's group chat. One place with all the events for internationals, from their first week. Filter by category and price, see how many other students and which friends are going, and get notified when an event changes or is cancelled. A "For you" feed suggests events that match their interests, an AI "Surprise me" tab suggests something new, and an AI assistant answers questions like *"What's on this Friday night?"*, so a short stay isn't wasted. |
| **Organisers** (international student associations, international office, buddy programmes) | One channel to reach every incoming student, including those who aren't in their group chats yet. A verified badge builds trust, a subscriber count shows interest, and one edit updates everyone who is going instead of reposting in many chats. |

## Success criteria (MVP)

Measured **per semester**, starting with the first semester of the pilot (one host university and one international student association).

| Criterion | Target |
|---|---|
| Incoming Erasmus students at the pilot university who register | ≥ 30 % of the semester's incoming students |
| Verified organisers | ≥ 1 (from the pilot association) |
| Published events and student plans | ≥ 20 in the first month of the semester |
| Student plans that get at least one other student going | ≥ 30 % of plans |
| Registered students who join or post a plan in their first two weeks | ≥ 30 % |
| Students who subscribe to at least one event | ≥ 40 % of registered students |
| Notification emails delivered after an event changes or is cancelled | ≥ 99 % within 5 minutes |
| Fake/spam events reported and removed | 100 % reviewed within 48 h |
| Organiser verification turnaround | ≤ 48 h |
| Subscriptions coming from recommendations ("For you" + "Surprise me") | ≥ 25 % of all subscriptions |
| Chatbot answers rated helpful (thumbs up) | ≥ 70 % |
| Chatbot answers that mention a non-existent event or wrong date/place | 0 % on the evaluation test set |

---

## Personas

### Inês – the incoming Erasmus student (primary persona)

| | |
|---|---|
| **Age / course** | 21, Informatics Engineering student from Spain, on Erasmus for one semester |
| **Context** | Arrived two weeks ago and knows almost nobody. Was added to a dozen WhatsApp groups (associations, faculty, housing) and has them muted because of the noise. |
| **Goals** | Make friends quickly, go to trips, parties and cultural events, and make the most of her five months. |
| **Pain points** | Event messages get lost in the group chats. She often finds out about an event the day after. She doesn't know anyone going, so she hesitates to go alone. When an event moved, she only found out at the door. |
| **How the app helps** | The first screen shows plans by other students this week. She taps "I'm in" on a Saturday hike, sees who's going (Ana from Italy, Zoe from France) and joins the group chat. The next week she posts "coffee, anyone?" herself and two students join. A single feed of events for internationals, filtered by category and price. She sees how many students are going and, later, which friends. She is notified when an event she's going to changes. She asks the AI assistant *"anything free and outdoors this weekend?"* instead of scrolling, and opens "Surprise me" to try something new. |
| **Quote** | *"I only find out about events when someone posts the photos."* |

### Rui – the association events volunteer (secondary persona)

| | |
|---|---|
| **Age / role** | 23, local master's student and events coordinator of an international student association in the city |
| **Context** | Organises 3–5 events per week at the start of the semester (welcome days, trips, parties, cultural nights). Sells tickets through an external link. |
| **Goals** | Reach every new Erasmus student, including those who haven't joined the association's groups yet, and keep everyone up to date when plans change. |
| **Pain points** | Posting the same message in many group chats. New students arrive every semester and don't know where to look. No idea how many people are interested. Changes don't reach everyone. Copied or fake event posts confuse students. |
| **How the app helps** | He is verified once as an organiser and his events show the association's name. One place to publish with a ticket link, a subscriber count, and one edit that notifies everyone who is going. "For you" and "Surprise me" show his events to students who are likely to be interested. |
| **Quote** | *"We spend more time spamming group chats than organising the event."* |

### Marta – the moderator (supporting persona)

| | |
|---|---|
| **Age / role** | 24, master's student and platform moderator (team member or university staff) |
| **Context** | Responsible for keeping the platform trustworthy. |
| **Goals** | Approve real organisers quickly and remove fake events, spam and abusive users. |
| **Pain points** | Needs clear evidence to decide, and a queue so nothing is forgotten. |
| **How the app helps** | A verification queue with the submitted ID, and a report queue with the reported content and reason. |

---

## Principal user journeys

### Use case diagram (UML)

![UML use case diagram](diagrams/uml/use-case.svg)

- **Erasmus student** is the only kind of student account.
- **Organiser** inherits every use case of **Erasmus student** (generalisation) and can also create, edit and cancel events.
- **Moderator** reviews verification requests, handles reports and approves suggested categories.
- The **Email service** and **AI provider** are secondary actors (external systems). There is no payment provider in this release.
- *Search / filter events* **extends** *Browse event feed*.
- Event group chat and paid promotion aren't shown because they are out of scope for this release (MoSCoW: Won't).

### Main user journey (end to end)

![Main user journey](diagrams/bpmn/00-main-journey.svg)

The success case for the two main personas in one diagram: **Rui** (organiser) publishes an event, **Inês** (student) finds it and subscribes, Rui changes the time, and Inês gets an email and attends at the new time. The organiser and the student are separate pools that talk to the app only through message flows; the app pool shows which component does each step. It is also the main journey planned for Sprint 2.

| Step | Who | What happens | Detailed flow | Features |
|---|---|---|---|---|
| 1 | Organiser → Core API | Creates the event; the Core API validates and publishes it | BPMN 4 | F3 |
| 2 | Student → Core API | Browses and filters the feed, opens the event and sees the going count | BPMN 2 | F4, F5, F17 |
| 3 | Student → Core API | Taps "I'm going"; the subscription is saved and the going count increases | BPMN 2 | F6, F17 |
| 4 | Organiser → Core API | Changes the time; the Core API saves it and queues one outbox row per subscriber in the same transaction, and answers straight away | BPMN 9 | F3, F16 |
| 5 | `notify-subscribers` → Email service → Student | Every minute, the job takes the pending rows and sends the change email | BPMN 9 | F16 |
| 6 | Student | Receives the email and goes to the event at the new time | – | F16 |

Sign-up (BPMN 1) and organiser verification (BPMN 3) happen before this journey and are left out to keep it readable. The flows below detail each step.

#### BPMN 1 – Sign up with host-university email and log in

![BPMN 1](diagrams/bpmn/01-sign-up-and-log-in.svg)

Only email domains of registered host universities are accepted. The account stays pending until the student opens the verification link. After activation, the student enters their **arrival and departure dates** and picks interest categories, which also solves the cold-start problem for "For you" and "Surprise me". *(The mobility dates step still has to be added to the diagram.)*

#### BPMN 2 – Discover and subscribe to an event

![BPMN 2](diagrams/bpmn/02-discover-and-subscribe.svg)

The flow ends once the subscription is saved. If the event has a ticket link, the student follows it to the organiser's external site, outside the app. In-app ticket selling is out of scope for this release.

#### BPMN 3 – Become a verified organiser

![BPMN 3](diagrams/bpmn/03-become-verified-organiser.svg)

The ID card image is deleted once the moderator decides. Only the decision is kept (data minimisation).

#### BPMN 4 – Create and publish an event

![BPMN 4](diagrams/bpmn/04-create-and-publish-event.svg)

Only verified organisers see the *Create event* option, so the flow starts with an organiser and needs no role check. The Core API still refuses event creation from any other user (business rule 2 in [07-technical-design.md](07-technical-design.md#main-business-rules)). When an event is published it's also indexed for search. Its AI embedding is created later, on the next BPMN 6 run.

#### BPMN 5 – Report an event or user, and moderation

![BPMN 5](diagrams/bpmn/05-report-and-moderation.svg)

#### BPMN 6 – Generate "Surprise me" picks with AI (background job)

![BPMN 6](diagrams/bpmn/06-generate-ai-recommendations.svg)

A **timer start event** (pg_cron) runs the `surprise-me` Edge Function every 3 hours. Only "Surprise me" uses the AI: "For you" is a normal database query (see BPMN 7). The AI picks events from categories the student hasn't explored, or from the least explored ones if they have tried them all. Only events before the student's departure date are considered. Only anonymised data is sent to the AI provider.

#### BPMN 7 – View "For you" / "Surprise me"

![BPMN 7](diagrams/bpmn/07-view-recommendations.svg)

"For you" is a **database query** run when the student opens it: it ranks events by matching interests, then friends going, then students going, then soonest date, and skips events after the departure date. "Surprise me" is read from the picks stored by BPMN 6, so opening it never waits for the AI. Feedback ("Not interested", opens, subscriptions) is used by the next "For you" query and the next BPMN 6 run.

#### BPMN 8 – Ask the AI event assistant

![BPMN 8](diagrams/bpmn/08-ask-event-assistant.svg)

The Core API checks the student's rate limit and forwards the question to the `assistant` Edge Function. The function collects **all active events** (published and not ended) with their details and sends them to the AI together with the question. The AI filters those events by the question and writes the answer, and it can only mention events from that list. This is how the assistant avoids inventing events. If no event matches, the AI says so. If there is no answer within 10 s, the Core API shows the message *"It was not possible to retrieve the events"*.

#### BPMN 9 – Edit or cancel an event and notify subscribers

![BPMN 9](diagrams/bpmn/09-edit-or-cancel-event.svg)

Only the event's organiser can edit or cancel it. A cancelled event keeps its page but is hidden from the feeds. When the time or place changes, or the event is cancelled, the Core API adds one **outbox** row per subscriber and answers the organiser straight away. The `notify-subscribers` Edge Function (timer start event, every minute) sends the queued emails, so the organiser never waits for the email service (see [Asynchronous workflow](07-technical-design.md#asynchronous-workflow)).

#### BPMN 10 – Expire accounts after the mobility period

![BPMN 10](diagrams/bpmn/10-expire-accounts.svg)

A **timer start event** runs the `expire-accounts` Edge Function every night. First it queues a reminder email for students whose account expires in 7 days, which `notify-subscribers` sends (BPMN 9). Then it finds students whose departure date was more than 30 days ago and asks the Core API to expire each account. The Core API anonymises their name, email and mobility dates, deletes their personal data, queues the clean-up of their AI data, and cancels the events they organised, which notifies those events' subscribers (business rules 18 and 19 in [07-technical-design.md](07-technical-design.md#main-business-rules)).

#### BPMN 11 – Post a plan, join it, and move up from the waitlist

![BPMN 11](diagrams/bpmn/11-post-and-join-plan.svg)

A student who knows no one posts a plan, or taps a quick plan such as "Coffee or a drink" (F20, F25). Another student sees it in "Meet people this week" and taps "I'm in". Under a lock on the event row, the Core API either adds them as going, and they see who's going and the group chat (F22), or puts them on the waitlist when it's full (F21). When someone going leaves, the first student on the waitlist is moved up in the same transaction, and `notify-subscribers` emails them "A place opened up" through the outbox (rule 20 in [07-technical-design.md](07-technical-design.md#main-business-rules)).

---

## MVP definition

The MVP is the smallest product that lets the pilot association run a semester of events through the app, and lets incoming students find them and stay up to date.

**Included (all *Must* features in [05-product-backlog.md](05-product-backlog.md)):**

| Area | Features |
|---|---|
| Accounts | Sign-up with host-university email and mobility dates (F1), account expiry after departure (F18) |
| Organisers | Organiser verification (F2), create / edit / cancel events (F3) |
| Meeting people | Student plans (F20), places and waitlist (F21), who's going and group chat (F22), home country and languages (F23), "only during my stay" (F24), "Meet people this week" first screen (F25) |
| Discovery | Event feed by category (F4), search and filters by category, place, date and price (F5), subscribe (F6), going count (F17), "For you" feed with a reason for each event (F19) |
| Keeping up to date | Email notification on change or cancellation (F16), **asynchronous** |
| Trust | Reports and moderation (F7) |
| AI | "Surprise me" picks from categories the student hasn't explored (or explored least), each with a reason (AI1) |

**Not in the MVP:** the assistant (AI2), friends (F8, F9), suggested categories (F11) and support form (F12) are planned for later sprints (see the [release plan](05-product-backlog.md#initial-release-plan)). Paid promotion, group chat, ticket selling and scraping are out of scope for this release.

**The MVP is ready when** a newly arrived student can join a plan by another student, or post one that others join, and a verified organiser can publish an event, a student can find it in the feed, in "For you" or in "Surprise me" and subscribe, and a change to the event reaches that student by email without the organiser waiting for it.
