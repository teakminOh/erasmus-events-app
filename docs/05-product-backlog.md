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
| F20 | **Student plans**: any verified student can post a plan (a trip, a hike, a coffee) that others join. Organisers keep publishing **official** events, shown with a "Verified organiser" badge | Inês | **Must** |
| F21 | **Places and waitlist**: a plan or event can have 1–50 places or no limit. When it's full, students join a waitlist, and a freed place goes to the first one, who is emailed | Inês | **Must** |
| F22 | **Who's going and group chat**: the creator and the students going see each other's first names and an optional WhatsApp or Telegram group link | Inês | **Must** |
| F23 | **Home country and languages** on the profile, shown to the people going to the same plan | Inês | **Should** |
| F24 | **"Only during my stay"** filter: only plans and events that overlap the student's stay | Inês | **Should** |
| F25 | **"Meet people this week"**: the first screen shows plans to join with one tap and quick plans to ask others to meet ("coffee or a drink", "language exchange", "hike") | Inês | **Must** |
| F26 | **"Around the same time as you"**: an opt-in list of students who arrived around the same date, best matches first, with an optional profile photo | Inês | **Must** |
| F19 | **"For you" feed**: events ranked by a database query on the student's interests, subscription history, friends' activity and popularity, each with a short *"why you're seeing this"* reason | Inês, Rui | **Must** |
| AI1 | **"Surprise me" tab**: AI picks a few events *outside* the student's usual categories that still match their profile or history, to break the filter bubble | Inês | **Must** |
| AI2 | **Event assistant chatbot**: answers questions about events in natural language (*"what's on Friday night?"*, *"is there a ticket for the Douro trip?"*) and shows matching event cards | Inês | **Should** |
| F8 | **Friends**: say hi with a short message, accept or decline, remove; friends see each other's optional Instagram and WhatsApp | Inês | **Must** |
| F27 | **Invite to an event**: invite someone you say hi to, to your own plan or an event you are going to | Inês | **Should** |
| F28 | **Chat between friends**: write to a friend in the app, share an event as a card, see whose turn it is to answer | Inês | **Must** |
| F29 | **Prompts**: answer up to two short prompts, such as "Teach me…", so others have something to reply to | Inês | **Should** |
| F30 | **My events and reminders**: one list of what the student goes to, waits for or posted, and an email the day before | Inês | **Must** |
| F31 | **Getting back in**: stay signed in on your own device, and choose a new password by email | Inês | **Must** |
| F9 | **Friends-based feed**: see which friends are going to which event | Inês | **Should** |
| F11 | **Suggest a new category** | Inês, Rui | **Could** |
| F12 | **Support** contact form | All | **Could** |
| F10 | **Promoted events** (paid by the organiser, shown higher in the feed) | Rui | **Won't (this release)** |
| F13 | **In-app event group chat** (F22 links to an external WhatsApp or Telegram group instead) | Inês | **Won't (this release)** |
| F14 | Ticket selling inside the app | Rui | **Won't (this release)** |
| F15 | Scraping events from external sources | – | **Won't (this release)** |


## Acceptance criteria

Given / When / Then criteria for the *Must* features. Each story must also meet the [Definition of Done](team-process.md#definition-of-done-dod).

### F1 – Sign-up and log-in

- **Given** an email whose domain belongs to a registered host university, **when** the student signs up, **then** the account is created as `PENDING_EMAIL` and a verification email is sent.
- **Given** an email from any other domain, **when** the student signs up, **then** sign-up is refused with a message saying only host-university emails are accepted.
- **Given** a pending account, **when** the student opens the verification link, **then** the account becomes `ACTIVE` and the student is asked for their arrival and departure dates and interests.
- **Given** a departure date before the arrival date, a new departure date in the past, or a stay longer than 12 months, **when** the student saves, **then** the dates are rejected.
- **Given** an account that is not `ACTIVE`, **when** the student tries to log in, **then** access is refused.

### F2 – Organiser verification

- **Given** an active student, **when** they submit a photo of their ID card and, optionally, the name of the association or programme they represent, **then** a verification request is created as `PENDING` and appears in the moderator queue, with their name.
- **Given** a request whose photo never arrived, **then** the moderator sees that there is nothing to review yet, and the student is asked to send the photo again.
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
- **Given** a changed filter, **then** the events follow at once, and after a short pause while the student types. The cursor stays in the field.
- **Given** the quick filters "Today", "This weekend", "Free", "Friends going" and "Student plans", **then** one tap turns a filter on and a second tap turns it off. They combine with the other filters.
- **Given** no matching events, **then** an empty state with a "clear filters" action is shown.

### F6 – Subscribe / unsubscribe

- **Given** a published event that hasn't ended, **when** the student taps "I'm going", **then** a subscription is created and the going count increases by 1.
- **Given** the student is already subscribed, **then** "I'm going" is replaced by "Not going anymore", and a second subscription can't be created.
- **Given** a cancelled or ended event, **then** the student can't subscribe.

### F7 – Report and moderation

- **Given** an event or user, **when** a student reports it with a reason, **then** a report is created as `OPEN` and appears in the moderator queue.
- **Given** an open report, **when** a moderator takes action, **then** the event is `REMOVED` or the user `SUSPENDED`, and the report records the moderator and date.
- **Given** an event with an open report, **then** it is excluded from recommendations and from the assistant.

Proposed in #47, to confirm with Tomas: a user can have one open report per event or person (a second one returns `409 ALREADY_REPORTED`), and a decision closes every open report on the same target. Reporting your own event, or yourself, is refused, and the reported person never sees who reported them. Still open: the process diagram tells the reporter the outcome, but this version only thanks them on screen.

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
- **Given** a student who was not reminded in time, **then** the reminder is sent first and the account is deleted 7 days later at the earliest.

### F20 – Student plans

- **Given** an active student, **when** they post a plan with a title, start and end, place and category, **then** it is published as a `PLAN` with "Plan by <first name>". An organiser's event is published as `OFFICIAL` with the "Verified organiser" badge.
- **Given** a moderator, **when** they try to create a plan or event (including through the API), **then** it is refused with `403 CANNOT_CREATE_EVENTS`.
- **Given** the student who posted a plan, **then** they can edit and cancel it like an organiser's event (F3), and everyone going is emailed on a change or cancellation (F16).

### F21 – Places and waitlist

- **Given** a plan with N places and fewer than N going, **when** a student joins, **then** they are going and the plan shows "x/N going · y left".
- **Given** a full plan, **when** a student joins, **then** they are put on the waitlist and see their position.
- **Given** a student going leaves, **then** the first student on the waitlist is moved to going in the same transaction and is emailed "A place opened up".
- **Given** two students take the last place at the same time, **then** exactly one is going and the other is on the waitlist.
- **Given** the creator lowers the places below the number going, **then** the change is refused (`409 CAPACITY_BELOW_GOING`). Raising them moves waitlisted students up in order.

### F22 – Who's going and group chat

- **Given** the creator or a student going, **when** they open the plan, **then** they see the first names of everyone going and the "Open the group chat" link, if there is one.
- **Given** any other student, and in the feed, **then** the API returns neither the names nor the link.
- **Given** a chat link that is not `https://chat.whatsapp.com/…` or `https://t.me/…`, **then** it is refused (`400 INVALID_CHAT_LINK`).

### F25 – Meet people this week

- **Given** a student opens the site, **then** the first section shows up to 4 plans by other students in the next 7 days that still have places, each with "I'm in".
- **Given** the student taps "I'm in", **then** they are going and the plan opens with who's going and the group chat.
- **Given** the student taps a quick plan, **then** the new-plan form is filled in (title, category, time, 4 places) and only the place is left to enter.
- **Given** there are no plans this week, **then** the section invites the student to post the first one.

### F26 – Around the same time as you

- **Given** a signed-in student, **then** the site has three tabs: "Discover" (plans, "For you", "Surprise me" and all events), "People" (requests, this list and friends) and "Messages" (F28). The browser's back button and a reload keep the tab. Organisers and moderators have only the events page.
- **Given** a student who has not turned it on, **then** they see nobody, nobody sees them, and the section says exactly what others would see.
- **Given** two active students of the same university who both turned it on and arrived within 7 days of each other, **then** each sees the other. With fewer than 6 people that week, the list covers 30 days around the arrival date.
- **Given** people in the list, **then** those with the most interests in common come first, then those with a common language, then the closest arrival. Two or more interests in common show "Great match" with the reason (*"You both like Trips and Food"*). The AI is not called.
- **Given** a person in the list, **then** the API returns their first name, home country, languages, a range for the arrival and only the interests both have; never the surname, email or dates.
- **Given** more people than fit, **then** the list moves by itself to a full page of new people, and an arrow on each side does the same. It holds while the pointer or the keyboard is on it, stops once it is touched, and stays still for students who asked their device for less motion.
- **Given** a student reports someone in the list, **then** that person is no longer shown to them.
- **Given** a student adds a photo, **then** it is cropped and re-encoded in the browser, so the original and its location data are never sent.

### F8 – Friends

- **Given** a person in "Around the same time as you", **when** the student taps "Say hi", **then** the message is empty, with three ideas to start from (an answer of the person, an interest in common). It needs a text or an invite. After sending, the person leaves the list and is shown as waiting for an answer.
- **Given** someone said hi, **when** the other student opens the site, **then** the "People" tab shows how many wait for an answer, and "Waiting for you" is its first section, with the message and "Accept", "Decline" and "Report".
- **Given** a request is declined, **then** the sender is not told, still sees it as waiting, and can't send another one. The student who declined still finds them in "Around the same time as you" and can say hi later.
- **Given** a request is accepted, **then** both see each other under "Your friends", and can write to each other in the app (F28). The chat has links to the Instagram and WhatsApp each of them chose to add. Nobody else sees those.
- **Given** a friend is removed, **then** both stop seeing the other's contact links at once, and the removed person can't ask again.
- **Given** both say hi to each other, **then** they are friends at once, and both messages are in their chat.
- **Given** one of the two becomes an organiser, **then** the friendship and their contact links are no longer shown.
- **Given** one of the two reports the other, **then** they no longer see or reach each other.
- **Given** a student said hi to 20 people in a day, **then** the next request is refused until later.

New requests are shown in the app only, not sent by email.

### F28 – Chat between friends

- **Given** two friends, **then** each can write messages of up to 1000 characters to the other. Someone who is not an accepted friend can neither write nor read.
- **Given** an accepted request, **then** its message, with its invite, is the first message of the chat.
- **Given** a friend wrote last, **then** their chat comes first in "Messages" and says "Your turn". The tab shows how many chats have new messages. The sender is never told whether a message was read.
- **Given** an open chat, **then** a new message appears within about 4 seconds without reloading the page. A message that could not be sent stays on the screen and can be sent again; it is never saved twice.
- **Given** an empty chat, or one that was quiet for three days, **then** up to three ideas for a message are offered, from simple rules (an answer of the friend, an interest in common, an event soon). They fill in the message but don't send it. The AI is not called.
- **Given** a friend, **then** the student can share any upcoming event with them. It is a card that opens the event. Once the event is over, cancelled or reported, the card says so.
- **Given** an event's page, **then** "Send to a friend" puts it in a friend's chat with one tap.
- **Given** a message with a link, **then** the link is shown as plain text and can't be clicked, so it can't pretend to lead somewhere else.
- **Given** a student removes a friend, **then** the chat disappears for them. The other person can still read and report it, so nobody can send abuse and then erase it, but can't write.
- **Given** one of the two reports the other, **then** the chat closes for both. Moderators can't read chats: the reporter describes what happened.
- **Given** more than 30 messages in a minute, **then** the next one is refused until later.

New messages are shown in the app only, not sent by email.

### F29 – Prompts

- **Given** a student edits their stay, **then** they can answer up to two different prompts from a fixed list, with up to 120 characters each: "This weekend I want to…", "Teach me…", "Ask me about…", "Best food from home…", "I need company for…" and "My goal this semester…". Both are optional and can be removed.
- **Given** a person in "Around the same time as you" with answers, **then** their card shows them. Tapping one opens "Say hi" with that answer above the message.
- **Given** a request that replies to an answer, **then** the other student sees which answer it is about, and it stays above the first message of the chat, also after they change their profile.
- **Given** a report about a student, **then** the moderator sees their answers.

### F30 – My events and reminders

- **Given** a student, **when** they open "My events", **then** they see the upcoming events they are going to, wait for or posted, soonest first, each saying which of the three it is. An event they joined and later hid from the feed is still there.
- **Given** a student leaves an event, or it has ended, **then** it is no longer in the list.
- **Given** an event in the list is cancelled, **then** it stays there, marked "Cancelled", until it would have ended.
- **Given** a student who joined at least a day before the start, **when** the event is less than 24 hours away, **then** they get one email with its title, day, time and place, and how to give their place back. Someone who joined later gets none.
- **Given** an event that moved to another day, **then** the student is reminded again for the new day.
- **Given** 50 reminders in the last 24 hours, **then** the rest wait, soonest events first, so sign-up and change emails still fit in the provider's daily limit.

### F31 – Getting back in

- **Given** "Keep me signed in" is ticked, **when** the student comes back within 30 days, **then** they are still signed in. Without it, the login ends with the browser tab, and after 12 hours at the latest.
- **Given** a student signed in this way in several tabs, **when** they sign out in one, **then** they are signed out in all of them.
- **Given** a forgotten password, **when** the student asks for a link, **then** the page says the same whether or not there is an account, and a student with an account gets an email with a link that works once, for 30 minutes.
- **Given** a new password, **when** it is saved, **then** every existing login of the account stops working, on all devices.
- **Given** 10 wrong passwords for an account within 15 minutes, **then** signing in to it is refused until the 15 minutes are over, or the student chooses a new password by email.

### F9 – Friends going

- **Given** a friend is going to an event, **then** its card and page say so with first names only (*"Jonas is going"*, *"Ana, Ben and 2 more friends are going"*), and "For you" shows it right after the events that match the student's interests.
- **Given** friends going, **then** up to three of their photos (or initials) are next to their names.
- **Given** the filter "Friends going", **then** only events that a friend goes to, and plans that a friend posted, are shown.
- **Given** a request that is not accepted, a removed friend, or a report between the two, **then** neither sees where the other is going. A friend on the waitlist is not shown.
- **Given** a student says hi, answers a request or opens "Your friends", **then** the page says that friends see which events the other is going to.
- **Given** a request is accepted or a friend is removed, **then** the names change without reloading the page.

### F27 – Invite to an event

- **Given** a student says hi, **then** they can invite the person to an upcoming event that is their own or that they are going to. Friends share events in their chat (F28).
- **Given** an invite, **then** it is shown with the request under "Waiting for you" and opens the event, where the student joins as usual (places and waitlist apply).
- **Given** the student joins, joins the waitlist or hides the event, or the event starts, is cancelled or is reported, **then** the request no longer shows the invite.

### F19 – "For you" feed

- **Given** a student with interests, **when** they open "For you", **then** up to 20 upcoming events are shown, each with a reason (e.g. *"Because you like Trips"*), ranked by matching interests, then friends going, then students going, then soonest date. The AI is not called.
- **Given** an event after the student's departure date, cancelled, reported, or hidden by the student, **then** it is never recommended.
- **Given** the student turns personalisation off, **then** only their chosen interests, the friends going and popular events are used.

Built in #39, to confirm with Tomas: "For you" leaves out the student's own events and the ones they are already going to or waiting for. Personalisation is off until the student turns it on under "Edit my stay"; when on, the categories of events they joined rank after their interests and the friends going. Friends going (#61) counts with personalisation off too, because that setting is about the student's own history. A friend's own plan counts, as the host is always there.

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
| **Sprint 2** | A **verified organiser can publish events and students can find, filter and subscribe to them**, and changes reach subscribers through the asynchronous notification workflow. After the review on 3 December, extended so that **a newly arrived student can join plans by other students or post their own** (F20–F25), with the "Surprise me" AI (AI1). |
| **Sprint 3** | **Complete the MVP and add AI:** "For you", "Surprise me", going count and account expiry. Then, if time allows, the assistant and friends. Pilot with one international student association. |

## Initial release plan

| Release | End of | Contents | Who uses it |
|---|---|---|---|
| **0.1 – Walking skeleton** | Sprint 1 | Login, list seeded events from the database through the backend API, CI/CD to Vercel and the container host | Team |
| **0.2 – Core events and plans** | Sprint 2 | F1, F2, F3, F4, F5, F6, F16, F17, F20–F25, AI1 | Team and a test group of Erasmus students |
| **1.0 – MVP** | Sprint 3 | F7, F18, F19, a language for each plan and a language filter (moved from F23), F26 (an opt-in list of students who arrived around the same time), F8 (friends), F27 (invites), F28 (chat between friends), F29 (prompts), F30 (my events and reminders), F31 (getting back in), F9 (friends going), plus AI2 if time allows | Pilot: one host university, one international student association and its incoming students |
| Later | After the course | F11, F12 and anything not finished above | – |
