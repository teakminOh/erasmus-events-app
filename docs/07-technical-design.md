# 7. Technical Design

## Architecture (C4 levels in UML)

The architecture follows the **C4 model** levels, drawn with **UML** notation:

| C4 level | Logical view (UML component diagram) | Physical view (UML deployment diagram) |
|---|---|---|
| **Level 1 – System Context** | The system as one component, with its actors and external systems | The system as one node, with the devices and external nodes it connects to |
| **Level 2 – Containers** | The system opened into its containers (Frontend, Backend, Database, File Storage) and their interfaces | Where each container is deployed |

UML component notation: a **lollipop** (circle) is an interface the component **provides**. A **socket** (half-circle) is an interface the component **requires**. A small square on the system border is a **port**.

### Logical view – Level 1 (System Context)

![Logical view level 1](diagrams/uml/c4-l1-logical.svg)

### Logical view – Level 2 (Containers)

![Logical view level 2](diagrams/uml/c4-l2-logical.svg)

- The **Frontend** only requires the backend's **Events REST API**. It never calls the AI, email or payment providers.
- The **Backend** is the only container that talks to external systems, through the system's ports. It applies the Responsible AI controls (anonymisation, grounding, rate limiting, fallback).

**Responsibilities**

| Component | Responsibilities |
|---|---|
| **Frontend** | Screens for the three feeds, event details, the assistant chat, profile/friends, event creation, and the moderator queues. Talks only to the backend. |
| **Backend** | Authentication and roles, business rules (see [Main business rules](#main-business-rules)), event CRUD, subscriptions, friends, reports and verification. Builds the three feeds. The **AI module** searches events, calls the AI provider, removes personal data before each call, rate-limits requests and falls back to non-AI behaviour when the provider fails. Sends emails. |
| **Database** | All domain data (see [Data model](#data-model-uml-class-diagram)). The `pgvector` extension stores event embeddings for recommendations and chatbot search. |
| **File Storage** | ID card images (private, deleted after the decision) and event images (public). |

### Physical view – Level 1 (System Context)

![Physical view level 1](diagrams/uml/c4-l1-physical.svg)

### Physical view – Level 2 (Containers)

![Physical view level 2](diagrams/uml/c4-l2-physical.svg)

| Node | Hosts |
|---|---|
| **Vercel** | Static build of the frontend |
| **Container host** (e.g. Render / Railway) | Backend Docker image: REST API, AI module, the recommendation job (BPMN 6) and the notification job (BPMN 9) in [04-product-vision.md](04-product-vision.md) |
| **Supabase** | PostgreSQL + pgvector, and Storage buckets (`id-cards` private, `event-images` public) |
| **GitHub Actions** | CI/CD: builds, tests and deploys the frontend and backend on every merge into `main` |

**Deployment notes**

- **Only the backend holds secrets** (database credentials, AI key, email key), as environment variables on the container host.
- The browser uploads and downloads files **directly** from Supabase Storage, but only with a **short-lived signed URL** issued by the backend after it checks permissions.
- **"For you" and "Surprise me"** are computed by the backend in a **background job** (e.g. every few hours, and when a new event is published) and cached in the database. Opening a feed therefore doesn't wait for the AI. The chatbot is the only feature that calls the AI provider while the student waits.
- Every connection uses HTTPS/TLS.

---

## Data model (UML class diagram)

![UML class diagram](diagrams/uml/domain-model.svg)

- **Subscription** (User ↔ Event) and **Friendship** (User ↔ User) are **association classes**, because the link itself has data.
- **Promotion** and **AssistantMessage** are parts of their owner (composition): deleting an event deletes its promotions, and deleting a conversation deletes its messages.

### Main business rules

1. A user can only register with an email whose domain belongs to a registered **University**.
2. Only users with role **ORGANISER** can create events. A student becomes an organiser when a **VerificationRequest** is **APPROVED** by a moderator.
3. The ID card image is deleted after the request is decided; only the decision is kept.
4. A student association is not a separate account: a member is verified as an organiser and the association's name is stored in **organisationName**, which the moderator checks during verification and which is shown on that organiser's events.
5. An event must have a title, a start and end date, a place, a category and a price in euros (**0** means free; it can't be negative). The ticket link and image are optional.
6. A user can subscribe to an event only once, and only while the event is **PUBLISHED** and has not ended.
7. A friendship is created as **PENDING** by the *requester* and becomes **ACCEPTED** only when the *addressee* accepts.
8. A report targets **either** an event **or** a user, never both. When it is decided, the reviewing moderator and the date are recorded.
9. Only events whose **Promotion** period is active are shown as promoted.
10. A suggested **Category** is not visible in filters until a moderator approves it.
11. Only **PUBLISHED** events that haven't ended can be recommended or mentioned by the assistant. Events with an **OPEN** report are excluded.
12. Every **Recommendation** has a human-readable **reason** that is shown to the student.
13. A **SURPRISE_ME** recommendation must be for an event in a category the student is not interested in and has never subscribed to.
14. An event a student **hides** ("Not interested") is never recommended to them again. This is stored even when personalisation is off.
15. If **personalisationEnabled** is false, no Interactions are recorded, and "For you" uses only the student's chosen interests and popular events.
16. An **ASSISTANT** message can only reference events that exist. Every event it mentions is linked through *references*.
17. Interactions and assistant conversations are deleted after **6 months**, or right away when the student clears their history.
18. When a user deletes their account, its status becomes **DELETED**, the name and school email are replaced with anonymous values, and their subscriptions, friendships, interactions, recommendations and assistant conversations are deleted. Events they organised are cancelled.

---

## API outline

*TBD*

## Asynchronous workflow

**Notify subscribers when an event changes or is cancelled** (F16, BPMN 9 in [04-product-vision.md](04-product-vision.md)).

An event can have many subscribers, and sending one email each would make the organiser wait and fail if the email service is down. The work is therefore split in two:

1. **Request (synchronous).** When the organiser saves a change to the time or place, or cancels the event, the backend saves the event and, **in the same database transaction**, adds one row per subscriber to a `notification_outbox` table (status `PENDING`). It then answers the organiser straight away.
2. **Background job (asynchronous).** Every minute, a job in the backend container takes a batch of `PENDING` rows, sends each email through the email service and marks the row `SENT`.

- **Retries:** if sending fails, the row stays `PENDING` and is retried on the next run. After 3 failed attempts it is marked `FAILED` and logged.
- **No lost or duplicate emails:** because the event change and the outbox rows are saved in one transaction, a change is never saved without its notifications. A row is marked `SENT` only after the email service accepts it.
- **No extra infrastructure:** the queue is a table in the existing PostgreSQL database, so no message broker is needed for the MVP.
- **Privacy:** an outbox row only stores the user id, event id and type of change. The email address is read when the email is sent, and sent rows are deleted after 30 days.

## External integration

*TBD*

---

## Changes from the original sketch

| Sketch | Change | Why |
|---|---|---|
| The frontend calls the **AI API** directly. | **Only the backend calls the AI API.** | The AI key would otherwise be visible in the browser. The backend must also search the database first so the chatbot answers only from real events, remove personal data before calling the AI, rate-limit requests and switch to the non-AI fallback (see [06-responsible-ai.md](06-responsible-ai.md)). None of this can be done safely in the frontend. |
| The frontend accesses **Cloud Storage** directly. | **Storage goes through the backend.** The backend gives the frontend short-lived upload/download links. | ID card images are sensitive. Only the moderator who reviews a request should be able to see the image, and it must be deleted after the decision. |
| **MongoDB** for the database, but the backend is hosted on **Supabase**. | **PostgreSQL**, the database Supabase provides. | Supabase does not offer MongoDB. The domain model is relational (subscriptions, friendships, reports and many-to-many links), which fits SQL well. The `pgvector` extension also stores AI embeddings for recommendations and chatbot search in the same database. |
| Backend deployed on **Supabase**. | **Backend runs as a Docker container**. Supabase hosts only the database and file storage. | Supabase does not run a general backend service. The Sprint 1 walking skeleton also requires a containerised deployment. |
| Only the **AI API** as an external system. | Adds an **email service**, plus a **payment provider** after the MVP. | Sign-up sends a verification email (BPMN 1 in [04-product-vision.md](04-product-vision.md)). Paid promotions (F10 in [05-product-backlog.md](05-product-backlog.md)) need a payment provider. |
| "3 feeds" (note in the sketch) | Kept: **Events** (chronological + filters), **For you** and **Surprise me**. All three are served by the backend. | Matches features F4, AI1 and AI2. |
