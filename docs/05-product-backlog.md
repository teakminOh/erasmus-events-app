# 5. Product Backlog

## Main features

Prioritised using **MoSCoW**. *Must* features form the MVP (see [MVP definition](04-product-vision.md#mvp-definition)).

| # | Feature | Persona | Priority |
|---|---|---|---|
| F1 | Sign-up and log-in with **host-university email** (email verification) and **arrival and departure dates** | Inês | **Must** |
| F2 | **Organiser verification** with ID card, reviewed by a moderator; the organiser can add the name of the association or programme they represent | Rui, Marta | **Must** |
| F3 | **Create / edit / cancel event** (title, description, date, place, category, price – 0 if free, optional ticket link) | Rui | **Must** |
| F4 | **Event feed** with events organised by **category** | Inês | **Must** |
| F5 | **Search and filter** by category, place, date and price | Inês | **Must** |
| F6 | **Subscribe / unsubscribe** to an event ("I'm going") | Inês | **Must** |
| F7 | **Report** events and users; moderator review | Inês, Marta | **Must** |
| F16 | **Notify subscribers** (by email, asynchronously) when an event they subscribed to changes time or place, or is cancelled | Inês, Rui | **Must** |
| F17 | **Going count**: each event shows how many students are going | Inês | **Must** |
| F18 | **Account expiry**: the account is anonymised and personal data deleted 30 days after the departure date, with a reminder 7 days before | Inês | **Must** |
| F19 | **"For you" feed**: events ranked by a database query on the student's interests, subscription history, friends' activity and popularity, each with a short *"why you're seeing this"* reason | Inês, Rui | **Must** |
| AI1 | **"Surprise me" tab**: AI picks a few events *outside* the student's usual categories that still match their profile or history, to break the filter bubble | Inês | **Must** |
| AI2 | **Event assistant chatbot**: answers questions about events in natural language (*"what's on Friday night?"*, *"is there a ticket for the Douro trip?"*) and shows matching event cards | Inês | **Should** |
| F8 | **Friends**: send/accept/remove friend requests | Inês | **Should** |
| F9 | **Friends-based feed**: see which friends are going to which event | Inês | **Should** |
| F11 | **Suggest a new category** | Inês, Rui | **Could** |
| F12 | **Support** contact form | All | **Could** |
| F10 | **Promoted events** (paid by the organiser, shown higher in the feed) | Rui | **Won't (this release)** |
| F13 | **Event group chat** | Inês | **Won't (this release)** |
| F14 | Ticket selling inside the app | Rui | **Won't (this release)** |
| F15 | Scraping events from external sources | – | **Won't (this release)** |


## Acceptance criteria

Given / When / Then criteria for the *Must* features. Each story must also meet the [Definition of Done](team-process.md#definition-of-done-dod).

### F1 – Sign-up and log-in

- **Given** an email whose domain belongs to a registered host university, **when** the student signs up, **then** the account is created as `PENDING_EMAIL` and a verification email is sent.
- **Given** an email from any other domain, **when** the student signs up, **then** sign-up is refused with a message saying only host-university emails are accepted.
- **Given** a pending account, **when** the student opens the verification link, **then** the account becomes `ACTIVE` and the student is asked for their arrival and departure dates and interests.
- **Given** a departure date before the arrival date, or a stay longer than 12 months, **when** the student saves, **then** the dates are rejected.
- **Given** an account that is not `ACTIVE`, **when** the student tries to log in, **then** access is refused.

### F2 – Organiser verification

- **Given** an active student, **when** they submit a photo of their ID card and, optionally, the name of the association or programme they represent, **then** a verification request is created as `PENDING` and appears in the moderator queue.
- **Given** a pending request, **when** a moderator approves it, **then** the user's role becomes `ORGANISER` and the ID card image is deleted.
- **Given** a moderator rejects a request, **then** a reason is required and is shown to the requester, and the ID card image is deleted.
- **Given** a pending request, **then** only the reviewing moderator can see the ID card image.
- **Given** a user who is not a moderator, **when** they try to approve a request (including through the API), **then** the action is refused.

### F3 – Create / edit / cancel event

- **Given** a verified organiser, **when** they submit an event with a title, start and end date, place, category and price ≥ 0, **then** it is published, showing the organiser's association or programme name if they gave one.
- **Given** a missing required field, a negative price or an end date before the start date, **when** the organiser submits, **then** the event is not saved and the invalid fields are shown.
- **Given** a user who is not the event's organiser, **when** they try to create, edit or cancel an event (including through the API), **then** the action is refused.
- **Given** a published event, **when** an organiser cancels it, **then** its status becomes `CANCELLED`, its page stays visible with a "Cancelled" label and it disappears from the feeds.

### F4 – Event feed

- **Given** published events that haven't ended, **when** the student opens the feed, **then** they are shown grouped by category, soonest first.
- **Given** a cancelled, removed or ended event, **then** it is not shown in the feed.

### F5 – Search and filter

- **Given** the feed, **when** the student selects one or more categories, a place, a date range or "free only", **then** only matching events are shown, and the filters can be combined.
- **Given** a text search, **then** events whose title or description contains the text are shown.
- **Given** no matching events, **then** an empty state with a "clear filters" action is shown.

### F6 – Subscribe / unsubscribe

- **Given** a published event that hasn't ended, **when** the student taps "I'm going", **then** a subscription is created and the going count increases by 1.
- **Given** the student is already subscribed, **then** "I'm going" is replaced by "Not going anymore", and a second subscription can't be created.
- **Given** a cancelled or ended event, **then** the student can't subscribe.

### F7 – Report and moderation

- **Given** an event or user, **when** a student reports it with a reason, **then** a report is created as `OPEN` and appears in the moderator queue.
- **Given** an open report, **when** a moderator takes action, **then** the event is `REMOVED` or the user `SUSPENDED`, and the report records the moderator and date.
- **Given** an event with an open report, **then** it is excluded from recommendations and from the assistant.

### F16 – Notify subscribers

- **Given** an event with subscribers, **when** an organiser changes its time or place, or cancels it, **then** one notification per subscriber is queued in the same transaction, and the organiser gets an answer without waiting for the emails.
- **Given** queued notifications, **then** each subscriber receives one email within 5 minutes, saying what changed.
- **Given** the email service is down, **then** the notification is retried on the next run, and after 3 failed attempts it is marked `FAILED` and logged.
- **Given** a change only to the title or description, **then** no notification is sent.

### F17 – Going count

- **Given** an event, **then** its card and page show the number of subscribed students.
- **Given** a student unsubscribes, **then** the count decreases by 1. The names of other students are not shown (except friends, F9).

### F18 – Account expiry

- **Given** a student whose account expires in 7 days (departure date + 30 days), **when** the nightly job runs, **then** a reminder email is sent saying when the account will be deleted.
- **Given** a student whose departure date was more than 30 days ago, **when** the nightly job runs, **then** the account is anonymised and the student's personal data is deleted as in business rule 19 of [07-technical-design.md](07-technical-design.md#main-business-rules).
- **Given** a student updates their departure date (e.g. extends the stay), **then** the expiry date moves with it.

### F19 – "For you" feed

- **Given** a student with interests, **when** they open "For you", **then** up to 20 upcoming events are shown, each with a reason (e.g. *"Because you like Trips"*), ranked by matching interests, then friends going, then students going, then soonest date. The AI is not called.
- **Given** an event after the student's departure date, cancelled, reported, or hidden by the student, **then** it is never recommended.
- **Given** the student turns personalisation off, **then** only their chosen interests and popular events are used.

### AI1 – "Surprise me" tab

- **Given** a student, **when** they open "Surprise me", **then** 3–5 upcoming events are shown, each with a reason, read from the picks stored by the background job without waiting for the AI.
- **Given** a picked event, **then** it is from a category the student is not interested in and has never subscribed to or, if there is none, from the categories they have subscribed to least (business rule 13 in [07-technical-design.md](07-technical-design.md#main-business-rules)).
- **Given** an event after the student's departure date, cancelled, reported, or hidden by the student, **then** it is never picked.
- **Given** the background job runs, **then** only anonymised data is sent to the AI provider.

## Sprint objectives

The course has **three sprints** (see [team-process.md](team-process.md#methodology)).

| Sprint | Objective |
|---|---|
| **Sprint 1** | Understand the problem and design the product: research, vision, backlog, Responsible AI, architecture and ADRs. Deliver a **walking skeleton** that goes from the deployed frontend through the containerised backend to the database. |
| **Sprint 2** | A **verified organiser can publish events and students can find, filter and subscribe to them**, and changes reach subscribers through the asynchronous notification workflow. |
| **Sprint 3** | **Complete the MVP and add AI:** "For you", "Surprise me", going count and account expiry. Then, if time allows, the assistant and friends. Pilot with one international student association. |

## Initial release plan

| Release | End of | Contents | Who uses it |
|---|---|---|---|
| **0.1 – Walking skeleton** | Sprint 1 | Login, list seeded events from the database through the backend API, CI/CD to Vercel and the container host | Team |
| **0.2 – Core events** | Sprint 2 | F1, F2, F3, F4, F5, F6, F7, F16 | Team and a test group of Erasmus students |
| **1.0 – MVP** | Sprint 3 | F17, F18, F19, AI1, plus AI2, F8, F9 if time allows | Pilot: one host university, one international student association and its incoming students |
| Later | After the course | F11, F12 and anything not finished above | – |
