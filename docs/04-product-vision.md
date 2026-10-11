# 4. Product Vision

## Vision statement

> **For** university students **who** miss events because they are scattered across group chats, **our app** is a free, cross-platform events hub **that** shows every campus event in one feed, tells you which of your friends are going, and uses AI to recommend events you'll like and answer your questions about them. **Unlike** Meetup (paid to create groups), Fizz (iOS only) or CORQ (the university must enrol first), **our product** only needs a school email to join and is built around what your friends are attending.

## Value proposition

| For | Value |
|---|---|
| **Students** | One place to discover campus events, filtered by category and place, with a feed that highlights events friends are attending. An AI assistant answers questions like *"What's on this Friday night?"*, and AI recommendations (including a "Surprise me" tab) surface events they wouldn't have searched for. |
| **Organisers** | A free channel to reach students beyond their own group chats, with a verified badge that builds trust. Paid promotion is available to increase reach. |
| **University community** | Fewer fake or spam events, thanks to school-email sign-up, organiser verification and a report system. |

## Success criteria (MVP)

| Criterion | Target |
|---|---|
| Registered students in the pilot university | ≥ 100 in the first month |
| Published events | ≥ 20 in the first month |
| Students who subscribe to at least one event | ≥ 40 % of registered students |
| Fake/spam events reported and removed | 100 % reviewed within 48 h |
| Organiser verification turnaround | ≤ 48 h |
| Subscriptions coming from AI recommendations ("For you" + "Surprise me") | ≥ 25 % of all subscriptions |
| Chatbot answers rated helpful (thumbs up) | ≥ 70 % |
| Chatbot answers that mention a non-existent event or wrong date/place | 0 % on the evaluation test set |

---

## Personas

### Inês – the newcomer student (primary persona)

| | |
|---|---|
| **Age / course** | 19, 1st year of Informatics Engineering |
| **Context** | Moved to a new city for university. Is in a dozen WhatsApp/Discord groups and has them muted because of the noise. |
| **Goals** | Make friends, find out about parties, workshops and sports events, and not miss things her classmates talk about later. |
| **Pain points** | Event messages get lost in group chats. She often finds out about an event the day after. She doesn't know if anyone she knows is going, so she doesn't go alone. |
| **How the app helps** | A single feed of campus events, filters by category and place, and she can see which friends are going before deciding. She asks the AI assistant *"anything free and outdoors this weekend?"* instead of scrolling, and opens "Surprise me" when she's bored and wants to try something new. |
| **Quote** | *"I only find out about events when someone posts the photos."* |

### Rui – the student association organiser (secondary persona)

| | |
|---|---|
| **Age / role** | 22, 3rd year, events coordinator of the student association |
| **Context** | Organises 2–4 events per month (talks, workshops, parties). Sells tickets through an external link. |
| **Goals** | Reach students outside the association's own groups and increase attendance. |
| **Pain points** | Posting the same message in many group chats. No idea how many people are interested. Fake event posts confuse students. |
| **How the app helps** | Verified-organiser badge, one place to publish with a ticket link, a subscriber count, and optional paid promotion for important events. AI recommendations show his events to students who are likely to be interested, even if they don't follow the association. |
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

- **Organiser** inherits every use case of **Student** (generalisation) and can also create and promote events.
- **Moderator** reviews verification requests, handles reports and approves suggested categories.
- The **Email service**, **AI provider** and **Payment provider** are secondary actors (external systems).
- *Search / filter events* **extends** *Browse event feed*. *Promote event* **includes** *Pay for promotion*.
- Event group chat isn't shown because it's out of scope for this release (MoSCoW: Won't).

### User flows (BPMN 2.0)

**Notation used**

| Symbol | Meaning |
|---|---|
| Pool *Student Events App* with lanes | The process, and who performs each step (Student, Organiser, Moderator, System). |
| Grey collapsed pool | An external participant (Email service, AI provider). |
| Thin circle / circle with a clock | Start event / timer start event. |
| Thick circle | End event. |
| Rounded rectangle with a person icon | **User task** (done by a person in the app). |
| Rounded rectangle with a gear icon | **Service task** (done automatically by the system). |
| Rounded rectangle with an envelope | **Send task** (sends a message to an external participant). |
| Diamond with an X | **Exclusive gateway** (one path only). An unlabelled one merges paths. |
| Solid arrow | Sequence flow. |
| Dashed arrow with a small circle | **Message flow** between pools. |

#### BPMN 1 – Sign up with school email and log in

![BPMN 1](diagrams/bpmn/01-sign-up-and-log-in.svg)

Only university email domains are accepted. The account stays pending until the student opens the verification link. After activation, the student picks interest categories, which also solves the cold-start problem for AI recommendations.

#### BPMN 2 – Discover and subscribe to an event

![BPMN 2](diagrams/bpmn/02-discover-and-subscribe.svg)

Tickets are bought on the organiser's external site. In-app ticket selling is out of scope for this release.

#### BPMN 3 – Become a verified organiser

![BPMN 3](diagrams/bpmn/03-become-verified-organiser.svg)

The ID card image is deleted once the moderator decides. Only the decision is kept (data minimisation).

#### BPMN 4 – Create and publish an event

![BPMN 4](diagrams/bpmn/04-create-and-publish-event.svg)

Only verified organisers reach the event form. When an event is published it's also indexed for search and for the AI features.

#### BPMN 5 – Report an event or user, and moderation

![BPMN 5](diagrams/bpmn/05-report-and-moderation.svg)

#### BPMN 6 – Generate AI recommendations (background job)

![BPMN 6](diagrams/bpmn/06-generate-ai-recommendations.svg)

A **timer start event** runs the job every 3 hours. New students without history and AI failures both use the same **rule-based ranking**, the non-AI fallback described in [06-responsible-ai.md](06-responsible-ai.md#baseline-and-fallback-strategy). Only anonymised data is sent to the AI provider.

#### BPMN 7 – View "For you" / "Surprise me"

![BPMN 7](diagrams/bpmn/07-view-recommendations.svg)

Feeds are read from the cache filled by BPMN 6, so opening them never waits for the AI. Feedback ("Not interested", opens, subscriptions) is used in the next run.

#### BPMN 8 – Ask the AI event assistant

![BPMN 8](diagrams/bpmn/08-ask-event-assistant.svg)

The system searches the app's own events **before** calling the AI, and the AI only receives those events. This is how the assistant avoids inventing events. If there are no matches, the AI isn't called. If the AI fails, the student is sent to the normal search.

#### BPMN 9 – Edit or cancel an event and notify subscribers

![BPMN 9](diagrams/bpmn/09-edit-or-cancel-event.svg)

Only the event's organiser can edit or cancel it. A cancelled event keeps its page but is hidden from the feeds. When the time or place changes, or the event is cancelled, the system **queues** one notification per subscriber and answers the organiser straight away. A **background job** (timer start event) sends the queued emails, so the organiser never waits for the email service (see [Asynchronous workflow](07-technical-design.md#asynchronous-workflow)).

---

## MVP definition

*TBD*
