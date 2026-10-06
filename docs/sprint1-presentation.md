# Sprint 1 – Presentation Content

This document collects the content for the first presentation: product vision, personas, main features (including the AI features), main user workflows, the Responsible AI assessment, Definition of Ready / Definition of Done, team roles and work process, and the domain model.

> **Decisions made in this document** (they resolve inconsistencies between the existing diagrams and the README – update the diagrams to match):
> 1. **Only verified organisers can publish events.** Any student can request organiser status by submitting an ID card.
> 2. **Event group chat is post-MVP**, as stated in the README.
> 3. A **Moderator** actor exists. Moderators review organiser verification requests and handle reports.
> 4. **Promoting an event is the paid feature.** Everything else is free for students and organisers.
> 5. **AI features:** an **event assistant chatbot**, a personalised **"For you"** feed, and a **"Surprise me"** tab. The AI only uses event data that exists in the app and never invents events. Every AI feature has a non-AI fallback (see section 5).

---

## 1. Product Vision

### 1.1 Problem

University events are not in a centralised place. They are mostly shared in group chats, where the event message gets buried under unrelated messages. This makes it hard to know **what** is happening, **where** and **when**, so students miss events they would have enjoyed. Organisers, in turn, struggle to reach students outside their own group chats.

### 1.2 Vision statement

> **For** university students **who** miss events because they are scattered across group chats, **our app** is a free, cross-platform events hub **that** shows every campus event in one feed, tells you which of your friends are going, and uses AI to recommend events you'll like and answer your questions about them. **Unlike** Meetup (paid to create groups), Fizz (iOS only) or CORQ (the university must enrol first), **our product** only needs a school email to join and is built around what your friends are attending.

### 1.3 Value proposition

| For | Value |
|---|---|
| **Students** | One place to discover campus events, filtered by category and place, with a feed that highlights events friends are attending. An AI assistant answers questions like *"What's on this Friday night?"*, and AI recommendations (including a "Surprise me" tab) surface events they wouldn't have searched for. |
| **Organisers** | A free channel to reach students beyond their own group chats, with a verified badge that builds trust. Paid promotion is available to increase reach. |
| **University community** | Fewer fake or spam events, thanks to school-email sign-up, organiser verification and a report system. |

### 1.4 Differentiation (from the market analysis)

- **Student-only:** sign-up requires a school email.
- **No institution enrolment needed**, unlike CORQ.
- **Cross-platform** (web and mobile), unlike Fizz.
- **Free core features**, unlike Meetup.
- **Social discovery:** the feed is driven by what friends are attending.
- **AI-powered discovery:** none of the analysed competitors offers a conversational assistant for finding events or a "Surprise me" recommendation mode. Meetup's AI only helps with creating groups.

### 1.5 Success criteria (MVP)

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

## 2. Personas

### 2.1 Inês – the newcomer student (primary persona)

| | |
|---|---|
| **Age / course** | 19, 1st year of Informatics Engineering |
| **Context** | Moved to a new city for university. Is in a dozen WhatsApp/Discord groups and has them muted because of the noise. |
| **Goals** | Make friends, find out about parties, workshops and sports events, and not miss things her classmates talk about later. |
| **Pain points** | Event messages get lost in group chats. She often finds out about an event the day after. She doesn't know if anyone she knows is going, so she doesn't go alone. |
| **How the app helps** | A single feed of campus events, filters by category and place, and she can see which friends are going before deciding. She asks the AI assistant *"anything free and outdoors this weekend?"* instead of scrolling, and opens "Surprise me" when she's bored and wants to try something new. |
| **Quote** | *"I only find out about events when someone posts the photos."* |

### 2.2 Rui – the student association organiser (secondary persona)

| | |
|---|---|
| **Age / role** | 22, 3rd year, events coordinator of the student association |
| **Context** | Organises 2–4 events per month (talks, workshops, parties). Sells tickets through an external link. |
| **Goals** | Reach students outside the association's own groups and increase attendance. |
| **Pain points** | Posting the same message in many group chats. No idea how many people are interested. Fake event posts confuse students. |
| **How the app helps** | Verified-organiser badge, one place to publish with a ticket link, a subscriber count, and optional paid promotion for important events. AI recommendations show his events to students who are likely to be interested, even if they don't follow the association. |
| **Quote** | *"We spend more time spamming group chats than organising the event."* |

### 2.3 Marta – the moderator (supporting persona)

| | |
|---|---|
| **Age / role** | 24, master's student and platform moderator (team member or university staff) |
| **Context** | Responsible for keeping the platform trustworthy. |
| **Goals** | Approve real organisers quickly and remove fake events, spam and abusive users. |
| **Pain points** | Needs clear evidence to decide, and a queue so nothing is forgotten. |
| **How the app helps** | A verification queue with the submitted ID, and a report queue with the reported content and reason. |

---

## 3. Main Features

Prioritised using **MoSCoW**. *Must* features form the MVP.

| # | Feature | Persona | Priority |
|---|---|---|---|
| F1 | Sign-up and log-in with **school email** (email verification) | Inês, Rui | **Must** |
| F2 | **Organiser verification** with ID card, reviewed by a moderator | Rui, Marta | **Must** |
| F3 | **Create / edit / cancel event** (title, description, date, place, category, optional ticket link) | Rui | **Must** |
| F4 | **Event feed** with events organised by **category** | Inês | **Must** |
| F5 | **Search and filter** by category, place and date | Inês | **Must** |
| F6 | **Subscribe / unsubscribe** to an event ("I'm going") | Inês | **Must** |
| F7 | **Report** events and users; moderator review | Inês, Marta | **Must** |
| AI1 | **"For you" feed**: AI-ranked events based on the student's interests, subscription history and friends' activity, each with a short *"why you're seeing this"* reason | Inês, Rui | **Must** |
| AI2 | **"Surprise me" tab**: AI picks a few events *outside* the student's usual categories that still match their profile or history, to break the filter bubble | Inês | **Should** |
| AI3 | **Event assistant chatbot**: answers questions about events in natural language (*"what's on Friday night near campus?"*, *"is there a ticket for the hackathon?"*) and shows matching event cards | Inês | **Should** |
| F8 | **Friends**: send/accept/remove friend requests | Inês | **Should** |
| F9 | **Friends-based feed**: see which friends are going to which event | Inês | **Should** |
| F10 | **Promoted events** (paid by the organiser, shown higher in the feed) | Rui | **Should** |
| F11 | **Suggest a new category** | Inês, Rui | **Could** |
| F12 | **Support** contact form | All | **Could** |
| F13 | **Event group chat** | Inês | **Won't (this release)** |
| F14 | Ticket selling inside the app | Rui | **Won't (this release)** |
| F15 | Scraping events from external sources | – | **Won't (this release)** |

---

## 4. Main User Workflows

Existing diagrams:

- **Student journey** (browse, subscribe, profile, friends): [activity_diagram.svg](../activity_diagram.svg)
- **Organiser creates and publishes an event** (with ID verification): [event-publishing-activity-diagram.svg](../event-publishing-activity-diagram.svg)
- **Use cases**: [user_diagram.svg](../user_diagram.svg)

> ⚠️ The student activity diagram and the use case diagram still show any student creating events and joining a group chat. Update them to match the decisions at the top of this document.

The workflows below cover the flows that had no diagram yet.

### 4.1 Sign-up with school email

```mermaid
flowchart TD
    A([Start]) --> B[Open app]
    B --> C{Has account?}
    C -- Yes --> L[Log in]
    C -- No --> D[Enter name, school email and password]
    D --> E{Email domain is a<br/>university domain?}
    E -- No --> F[Show error:<br/>a school email is required] --> D
    E -- Yes --> G[Send verification email]
    G --> H[Student clicks verification link]
    H --> I{Link valid and<br/>not expired?}
    I -- No --> J[Offer to resend link] --> G
    I -- Yes --> K[Account activated]
    K --> M[Choose interest categories]
    M --> N[Show personalised feed]
    L --> N
    N --> Z([End])
```

### 4.2 Discover and subscribe to an event

```mermaid
flowchart TD
    A([Start]) --> B[Open feed]
    B --> C{Narrow down?}
    C -- Yes --> D[Search / filter by category, place, date] --> E
    C -- No --> E[Select event]
    E --> F[View details:<br/>date, place, organiser,<br/>friends going, ticket link]
    F --> G{Interested?}
    G -- No --> B
    G -- Yes --> H[Subscribe]
    H --> I[Event added to My Events]
    I --> J{Has ticket link?}
    J -- Yes --> K[Open external ticket page]
    J -- No --> Z([End])
    K --> Z
```

### 4.3 Report and moderation

```mermaid
flowchart TD
    A([Start]) --> B[Student opens event or user profile]
    B --> C[Select Report]
    C --> D[Choose reason:<br/>fake, spam, offensive, other<br/>+ optional comment]
    D --> E[Submit report]
    E --> F[Report added to moderation queue]
    F --> G[Moderator reviews report]
    G --> H{Valid?}
    H -- No --> I[Dismiss report] --> Z([End])
    H -- Yes --> J{Target}
    J -- Event --> K[Remove event and<br/>notify organiser]
    J -- User --> L[Warn or suspend user]
    K --> M[Notify reporter of outcome]
    L --> M
    M --> Z
```

### 4.4 Organiser verification (moderator side)

```mermaid
flowchart TD
    A([Start]) --> B[Moderator opens verification queue]
    B --> C[Open request: ID card image + student data]
    C --> D{ID matches account<br/>and is legible?}
    D -- Yes --> E[Approve: user becomes Organiser]
    D -- No --> F[Reject with reason]
    E --> G[Notify user]
    F --> G
    G --> H[Delete ID image after decision]
    H --> Z([End])
```

> Deleting the ID image after the decision follows data minimisation (only the decision and date are kept).

### 4.5 AI recommendations: "For you" and "Surprise me"

```mermaid
flowchart TD
    A([Start]) --> B[Student opens Discover]
    B --> C{Tab}
    C -- For you --> D[Collect signals:<br/>interests, subscriptions,<br/>clicks, friends' subscriptions]
    C -- Surprise me --> E[Collect same signals +<br/>categories the student<br/>has NOT explored]
    D --> F{Enough history?}
    F -- No: cold start --> G[Use interests chosen at sign-up<br/>+ popular events]
    F -- Yes --> H[AI ranks upcoming<br/>published events]
    E --> I[AI picks 3–5 events from new<br/>categories that still relate to<br/>the student's profile]
    G --> J
    H --> J[Show events with a<br/>'why you're seeing this' reason]
    I --> J
    J --> K{Student reaction}
    K -- Subscribe / open --> L[Record positive feedback]
    K -- Not interested --> M[Record negative feedback<br/>and hide event]
    L --> Z([End])
    M --> Z
```

> **Fallback:** if the AI service fails or times out, "For you" shows a rule-based ranking (matching categories, then events with most friends going, then soonest date). "Surprise me" shows random upcoming events from categories the student hasn't explored.

### 4.6 Event assistant chatbot

```mermaid
flowchart TD
    A([Start]) --> B[Student opens assistant]
    B --> C[Types a question<br/>e.g. 'free events this Friday night?']
    C --> D[Search the app's published events<br/>that match the question]
    D --> E{Matching events found?}
    E -- No --> F[Assistant says no matching events<br/>and suggests a broader search]
    E -- Yes --> G[AI writes an answer using<br/>ONLY the retrieved events]
    G --> H[Show answer + clickable event cards]
    H --> I{Next action}
    I -- Open event card --> J[Event details / subscribe]
    I -- Follow-up question --> C
    I -- Rate answer --> K[Store thumbs up/down]
    F --> Z([End])
    J --> Z
    K --> Z
```

> **Fallback:** if the AI service is unavailable, the assistant hides itself and the student is sent to the normal search with the question pre-filled.

---

## 5. AI Features – Responsible AI Assessment

### 5.1 Proposed AI-assisted workflows

| Feature | What the AI does | Input data |
|---|---|---|
| **"For you" feed** (AI1) | Ranks upcoming events for each student and gives a one-line reason (*"Because you went to 2 tech talks"*, *"3 friends are going"*). | Interest categories, subscriptions, event views/clicks, "not interested" feedback, friends' subscriptions |
| **"Surprise me"** (AI2) | Picks 3–5 events from categories the student hasn't explored but that relate to their profile (e.g. a student who likes gaming gets a board-game night or a hackathon). | Same as above, plus the list of unexplored categories |
| **Event assistant** (AI3) | Answers natural-language questions about events. It first searches the app's own event data, then writes an answer using only those results, and shows the matching event cards. | The question, plus published event data (title, description, date, place, category, ticket link) |

### 5.2 Expected value

- **Students** find relevant events faster and discover events outside their usual circle.
- **Organisers** reach interested students who don't follow them yet.
- **The product** stands out: none of the analysed competitors offers conversational event discovery or a "Surprise me" mode.
- AI recommendations should increase subscriptions per student compared with a chronological feed (measured in 5.4).

### 5.3 Risks and mitigations

| Risk | Mitigation |
|---|---|
| **Hallucination:** the chatbot invents an event, a date or a place | The chatbot only answers from events retrieved from the app's database. Every event it mentions is shown as a real event card. If nothing matches, it says so. |
| **Prompt injection:** an organiser writes instructions in an event description to manipulate the AI | Event text is passed to the model as data, not as instructions. AI output is never used to perform actions; it only displays events. Reported events are excluded. |
| **Filter bubble:** students only ever see the same kind of event | "Surprise me" deliberately shows events from new categories. The normal chronological feed and filters are always available. |
| **Privacy:** recommendations use personal history | Students can see why each event is recommended, can turn off personalisation, and can clear their history. No name, email or other identifiers are sent to the AI provider, only anonymous IDs and event data. |
| **Hidden advertising:** paid promotions mixed into AI recommendations | Promoted events are always labelled "Promoted". The AI ranking does not use payment as a signal. |
| **Unfair exposure:** small or new organisers never get recommended | A share of recommendation slots is reserved for new events that have few subscribers. |
| **Cold start:** new users have no history | Interests chosen at sign-up, popular events and friends' activity are used until enough history exists. |
| **Cost and availability** of the AI provider | Rate limit per user, cache recommendations for a few hours, and fall back to non-AI behaviour (see 5.5). |
| **Harmful or inappropriate answers** from the chatbot | The system prompt limits the assistant to event topics. The provider's safety filters are enabled, and students can report answers. |

### 5.4 Evaluation approach

| Feature | Offline evaluation (before release) | Online evaluation (after release) |
|---|---|---|
| **For you** | On a test dataset, hide each user's last subscriptions and measure how many appear in the top 10 recommendations (hit rate@10), compared with the rule-based baseline. | Click-through and subscription rate of "For you" vs. the chronological feed (A/B test). |
| **Surprise me** | Check that ≥ 80 % of suggested events are from categories the user hasn't subscribed to, and that a team review rates them as plausible matches. | Click and subscription rate; how many students subscribe to a new category afterwards. |
| **Chatbot** | A test set of ~50 questions with known correct answers (including questions with no matching event). Measure answer correctness, groundedness (0 invented events, dates or places), and correct "no results" answers. | Thumbs up/down rate, share of conversations that end with opening an event, reported answers. |

The AI features are released only if they beat or match the non-AI baseline offline and score 0 invented events on the chatbot test set.

### 5.5 Baseline and fallback strategy

- **Baseline for comparison:** a rule-based feed that ranks by matching interest categories, then number of friends going, then soonest date.
- **Fallback when the AI fails** (error, timeout or exhausted quota):
  - **For you** → the rule-based baseline above.
  - **Surprise me** → random upcoming events from categories the student hasn't explored.
  - **Chatbot** → normal search, with the question pre-filled.
- The app stays fully usable without AI. AI improves discovery but is never required to find, subscribe to or publish an event.

---

## 6. Definition of Ready (DoR)

A backlog item can enter a sprint only when **all** of the following are true:

- [ ] Written as a user story: *As a \<persona\>, I want \<goal\> so that \<benefit\>.*
- [ ] Has clear, testable **acceptance criteria** (Given / When / Then).
- [ ] **Estimated** by the team (story points).
- [ ] Small enough to finish within one sprint; otherwise split.
- [ ] **Dependencies** are identified and do not block the start of work.
- [ ] UI mock-up or flow attached, if the story has a user interface.
- [ ] Any change to the domain model or API has been discussed by the team.
- [ ] Prioritised by the Product Owner and understood by the whole team.
- [ ] **AI stories only:** the data the AI will use, the expected output, the evaluation metric and the non-AI fallback are defined.

## 7. Definition of Done (DoD)

A backlog item is done only when **all** of the following are true:

- [ ] All acceptance criteria are met and demonstrated.
- [ ] Code is on a feature branch, reviewed and approved by **at least one other team member** through a pull request, and merged into `main`.
- [ ] The automated build passes in CI.
- [ ] Unit tests are written for the new logic, and all tests pass.
- [ ] No known critical bugs remain.
- [ ] Input validation and access control are applied (e.g. only organisers can publish, only moderators can review).
- [ ] No personal data is logged or exposed unnecessarily.
- [ ] Documentation is updated (README, API outline, diagrams) when behaviour changes.
- [ ] **AI stories only:** the evaluation in section 5.4 was run and meets its target, the fallback was tested with the AI service turned off, and no personal identifiers are sent to the AI provider.
- [ ] Deployed and working in the shared test environment (container).
- [ ] Accepted by the Product Owner.

---

## 8. Team Roles and Work Process

### 8.1 Roles

| Role | Member | Responsibilities |
|---|---|---|
| **Product Owner** | *\<name\>* | Owns and prioritises the backlog, writes and clarifies user stories, accepts finished work, represents students and organisers. |
| **Scrum Master** | *\<name\>* | Facilitates ceremonies, removes blockers, makes sure DoR/DoD are followed, tracks the board. |
| **Tech Lead / Architect** | *\<name\>* | Owns the architecture and ADRs, reviews technical decisions, sets coding standards. |
| **Developers** | *\<names\>* | Design, implement, test and review backlog items. Everyone, including the roles above, also develops. |
| **QA / Security champion** | *\<name\>* (rotating) | Checks tests and acceptance criteria, keeps the security and privacy assessment up to date. |

> Fill in the team members. Roles can be combined in a small team, but the Product Owner and Scrum Master should be different people.

### 8.2 Methodology

We use **Scrum** with **three sprints**, matching the project milestones.

| Ceremony | When | Duration | Output |
|---|---|---|---|
| **Sprint Planning** | First day of the sprint | ~1 h | Sprint goal and sprint backlog |
| **Daily stand-up** | Every working day (async on chat when not in class) | 15 min | What I did, what I'll do, blockers |
| **Backlog Refinement** | Mid-sprint | ~45 min | Stories that meet the DoR |
| **Sprint Review** | Last day of the sprint | ~1 h | Demo to stakeholders/teachers, feedback |
| **Sprint Retrospective** | After the review | ~30 min | 1–3 improvement actions for the next sprint |

### 8.3 Tools

| Purpose | Tool |
|---|---|
| Source code and pull requests | GitHub |
| Backlog and task board | GitHub Projects (columns: Backlog → Ready → In Progress → In Review → Done) |
| CI | GitHub Actions |
| Communication | Discord / WhatsApp group |
| Diagrams | Mermaid / SVG committed to the repository |

### 8.4 Git workflow

- `main` is always deployable and is protected (no direct pushes).
- One branch per backlog item: `feature/<issue-number>-short-name` or `fix/<issue-number>-short-name`.
- Commit messages reference the issue (e.g. `Add event filter #12`).
- Merging requires a pull request with at least one approval and a passing CI build.

---

## 9. Domain Model

```mermaid
classDiagram
    direction LR

    class User {
        +UUID id
        +String name
        +String schoolEmail
        +String passwordHash
        +Role role
        +AccountStatus status
        +Boolean personalisationEnabled
        +DateTime createdAt
    }

    class Role {
        <<enumeration>>
        STUDENT
        ORGANISER
        MODERATOR
    }

    class AccountStatus {
        <<enumeration>>
        PENDING_EMAIL
        ACTIVE
        SUSPENDED
    }

    class University {
        +UUID id
        +String name
        +String emailDomain
    }

    class VerificationRequest {
        +UUID id
        +String idCardImageRef
        +RequestStatus status
        +String rejectionReason
        +DateTime submittedAt
        +DateTime decidedAt
    }

    class RequestStatus {
        <<enumeration>>
        PENDING
        APPROVED
        REJECTED
    }

    class Event {
        +UUID id
        +String title
        +String description
        +DateTime startsAt
        +DateTime endsAt
        +String ticketLink
        +EventStatus status
    }

    class EventStatus {
        <<enumeration>>
        PUBLISHED
        CANCELLED
        REMOVED
    }

    class Place {
        +UUID id
        +String name
        +String address
        +Double latitude
        +Double longitude
    }

    class Category {
        +UUID id
        +String name
        +Boolean approved
    }

    class Subscription {
        +DateTime subscribedAt
    }

    class Friendship {
        +FriendshipStatus status
        +DateTime requestedAt
        +DateTime acceptedAt
    }

    class FriendshipStatus {
        <<enumeration>>
        PENDING
        ACCEPTED
    }

    class Promotion {
        +UUID id
        +DateTime startsAt
        +DateTime endsAt
        +Decimal amountPaid
    }

    class Report {
        +UUID id
        +ReportReason reason
        +String comment
        +ReportStatus status
        +DateTime createdAt
    }

    class ReportReason {
        <<enumeration>>
        FAKE
        SPAM
        OFFENSIVE
        OTHER
    }

    class ReportStatus {
        <<enumeration>>
        OPEN
        DISMISSED
        ACTION_TAKEN
    }

    class Interaction {
        +UUID id
        +InteractionType type
        +DateTime occurredAt
    }

    class InteractionType {
        <<enumeration>>
        VIEW
        CLICK
        NOT_INTERESTED
    }

    class Recommendation {
        +UUID id
        +RecommendationSource source
        +Double score
        +String reason
        +DateTime generatedAt
        +Boolean generatedByFallback
    }

    class RecommendationSource {
        <<enumeration>>
        FOR_YOU
        SURPRISE_ME
    }

    class AssistantConversation {
        +UUID id
        +DateTime startedAt
    }

    class AssistantMessage {
        +UUID id
        +MessageAuthor author
        +String text
        +Rating rating
        +DateTime sentAt
    }

    class MessageAuthor {
        <<enumeration>>
        STUDENT
        ASSISTANT
    }

    class Rating {
        <<enumeration>>
        NONE
        HELPFUL
        NOT_HELPFUL
    }

    University "1" -- "*" User : studies at
    User "1" -- "0..*" VerificationRequest : submits
    User "0..1" -- "*" VerificationRequest : reviews (moderator)
    User "1" -- "*" Event : organises
    Event "*" -- "1" Category : belongs to
    Event "*" -- "1" Place : takes place at
    User "1" -- "*" Subscription : has
    Subscription "*" -- "1" Event : to
    User "1" -- "*" Friendship : requests
    Friendship "*" -- "1" User : addressed to
    Event "1" -- "0..*" Promotion : promoted by
    User "1" -- "*" Report : files
    Report "*" -- "0..1" Event : targets event
    Report "*" -- "0..1" User : targets user
    User "0..1" -- "*" Report : resolves (moderator)
    User "0..1" -- "*" Category : suggests
    User "*" -- "*" Category : interested in
    User "1" -- "*" Interaction : performs
    Interaction "*" -- "1" Event : on
    User "1" -- "*" Recommendation : receives
    Recommendation "*" -- "1" Event : recommends
    User "1" -- "*" AssistantConversation : has
    AssistantConversation "1" *-- "*" AssistantMessage : contains
    AssistantMessage "*" -- "*" Event : references
```

### 9.1 Main business rules

1. A user can only register with an email whose domain belongs to a registered **University**.
2. Only users with role **ORGANISER** can create events. A student becomes an organiser when a **VerificationRequest** is **APPROVED** by a moderator.
3. The ID card image is deleted after the request is decided; only the decision is kept.
4. An event must have a title, a start date, a place and a category. The ticket link is optional.
5. A user can subscribe to an event only once, and only while the event is **PUBLISHED** and has not ended.
6. A friendship is created as **PENDING** and becomes **ACCEPTED** only when the other user accepts.
7. A report targets **either** an event **or** a user, never both.
8. Only events whose **Promotion** period is active are shown as promoted.
9. A suggested **Category** is not visible in filters until a moderator approves it.
10. Only **PUBLISHED** events that haven't ended can be recommended or mentioned by the assistant. Events with an **OPEN** report are excluded.
11. Every **Recommendation** has a human-readable **reason** that is shown to the student.
12. A **SURPRISE_ME** recommendation must be for an event in a category the student is not interested in and has never subscribed to.
13. A student marked **NOT_INTERESTED** in an event is never recommended that event again.
14. If **personalisationEnabled** is false, no Interactions are recorded, and "For you" uses only the student's chosen interests and popular events.
15. An **ASSISTANT** message can only reference events that exist. Every event it mentions is linked through *references*.
16. Interactions and assistant conversations are deleted after **6 months**, or right away when the student clears their history.
