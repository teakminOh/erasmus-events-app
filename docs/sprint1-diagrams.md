# Sprint 1 – Diagrams (UML, C4 and BPMN)

This document replaces the diagrams in [sprint1-presentation.md](sprint1-presentation.md) and the old SVGs in the repository root. The text content (vision, personas, features, Responsible AI, DoR/DoD, team process, business rules) stays in that document.

| Diagram type | Notation | Source files |
|---|---|---|
| Use cases, domain model | **UML** | [diagrams/uml](diagrams/uml) (`.puml`, PlantUML) |
| Architecture | **C4 levels drawn in UML**: component diagrams (logical view) and deployment diagrams (physical view) | [diagrams/uml](diagrams/uml) (`.puml`, PlantUML) |
| User flows | **BPMN 2.0** | [diagrams/bpmn](diagrams/bpmn) (`.bpmn`) |

## Corrections made

| Old diagram | Problem | Correction |
|---|---|---|
| [user_diagram.svg](../user_diagram.svg) (use cases) | Any student could create events. No Moderator. Group chat shown although it's out of scope. AI features, reports, friends and verification missing. | New UML use case diagram (section 1) with Organiser as a specialisation of Student, a Moderator actor, the AI features and the external systems as secondary actors. |
| [activity_diagram.svg](../activity_diagram.svg) | UML activity diagram instead of BPMN. Mixed several journeys in one diagram. Included group chat and event creation by any student. | Split into separate BPMN processes (section 2), one per user goal. |
| [event-publishing-activity-diagram.svg](../event-publishing-activity-diagram.svg) | UML activity diagram. Verification and publishing mixed together, with no Moderator doing the verification. | Split into BPMN 3 (become a verified organiser, with a Moderator lane) and BPMN 4 (create and publish an event). |
| Mermaid flowcharts in `sprint1-presentation.md` | Not BPMN (no pools, lanes, task types or message flows). | Redrawn as BPMN 2.0, with new flows for the AI features. |
| Mermaid architecture diagrams | Not UML and not split into C4 levels. | Redrawn as UML component and deployment diagrams at C4 Level 1 (System Context) and Level 2 (Containers). |
| Mermaid class diagram | Subscription and Friendship were modelled as plain classes. | UML class diagram with **association classes** for Subscription and Friendship, and the enumerations grouped separately. |

---

## 1. Use Case Diagram (UML)

![UML use case diagram](diagrams/uml/use-case.svg)

- **Organiser** inherits every use case of **Student** (generalisation) and can also create and promote events.
- **Moderator** reviews verification requests, handles reports and approves suggested categories.
- The **Email service**, **AI provider** and **Payment provider** are secondary actors (external systems).
- *Search / filter events* **extends** *Browse event feed*. *Promote event* **includes** *Pay for promotion*.
- Event group chat isn't shown because it's out of scope for this release (MoSCoW: Won't).

---

## 2. User Flows (BPMN 2.0)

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

### BPMN 1 – Sign up with school email and log in

![BPMN 1](diagrams/bpmn/01-sign-up-and-log-in.svg)

Only university email domains are accepted. The account stays pending until the student opens the verification link. After activation, the student picks interest categories, which also solves the cold-start problem for AI recommendations.

### BPMN 2 – Discover and subscribe to an event

![BPMN 2](diagrams/bpmn/02-discover-and-subscribe.svg)

Tickets are bought on the organiser's external site. In-app ticket selling is out of scope for this release.

### BPMN 3 – Become a verified organiser

![BPMN 3](diagrams/bpmn/03-become-verified-organiser.svg)

The ID card image is deleted once the moderator decides. Only the decision is kept (data minimisation).

### BPMN 4 – Create and publish an event

![BPMN 4](diagrams/bpmn/04-create-and-publish-event.svg)

Only verified organisers reach the event form. When an event is published it's also indexed for search and for the AI features.

### BPMN 5 – Report an event or user, and moderation

![BPMN 5](diagrams/bpmn/05-report-and-moderation.svg)

### BPMN 6 – Generate AI recommendations (background job)

![BPMN 6](diagrams/bpmn/06-generate-ai-recommendations.svg)

A **timer start event** runs the job every 3 hours. New students without history and AI failures both use the same **rule-based ranking**, the non-AI fallback from section 5.5 of the presentation document. Only anonymised data is sent to the AI provider.

### BPMN 7 – View "For you" / "Surprise me"

![BPMN 7](diagrams/bpmn/07-view-recommendations.svg)

Feeds are read from the cache filled by BPMN 6, so opening them never waits for the AI. Feedback ("Not interested", opens, subscriptions) is used in the next run.

### BPMN 8 – Ask the AI event assistant

![BPMN 8](diagrams/bpmn/08-ask-event-assistant.svg)

The system searches the app's own events **before** calling the AI, and the AI only receives those events. This is how the assistant avoids inventing events. If there are no matches, the AI isn't called. If the AI fails, the student is sent to the normal search.

---

## 3. Domain Model (UML Class Diagram)

![UML class diagram](diagrams/uml/domain-model.svg)

- **Subscription** (User ↔ Event) and **Friendship** (User ↔ User) are **association classes**, because the link itself has data.
- **Promotion** and **AssistantMessage** are parts of their owner (composition): deleting an event deletes its promotions, and deleting a conversation deletes its messages.
- The business rules are listed in section 9.1 of [sprint1-presentation.md](sprint1-presentation.md).

---

## 4. High-Level Architecture (C4 levels in UML)

The architecture follows the **C4 model** levels, drawn with **UML** notation:

| C4 level | Logical view (UML component diagram) | Physical view (UML deployment diagram) |
|---|---|---|
| **Level 1 – System Context** | The system as one component, with its actors and external systems | The system as one node, with the devices and external nodes it connects to |
| **Level 2 – Containers** | The system opened into its containers (Frontend, Backend, Database, File Storage) and their interfaces | Where each container is deployed |

UML component notation: a **lollipop** (circle) is an interface the component **provides**. A **socket** (half-circle) is an interface the component **requires**. A small square on the system border is a **port**.

### 4.1 Logical view – Level 1 (System Context)

![Logical view level 1](diagrams/uml/c4-l1-logical.svg)

### 4.2 Logical view – Level 2 (Containers)

![Logical view level 2](diagrams/uml/c4-l2-logical.svg)

- The **Frontend** only requires the backend's **Events REST API**. It never calls the AI, email or payment providers.
- The **Backend** is the only container that talks to external systems, through the system's ports. It holds all secrets and applies the Responsible AI controls (anonymisation, grounding, rate limiting, fallback).
- The Frontend uses the **Storage API** only through short-lived **signed URLs** issued by the backend.

### 4.3 Physical view – Level 1 (System Context)

![Physical view level 1](diagrams/uml/c4-l1-physical.svg)

### 4.4 Physical view – Level 2 (Containers)

![Physical view level 2](diagrams/uml/c4-l2-physical.svg)

| Node | Hosts |
|---|---|
| **Vercel** | Static build of the frontend |
| **Container host** (e.g. Render / Railway) | Backend Docker image: REST API, AI module and the recommendation job (BPMN 6) |
| **Supabase** | PostgreSQL + pgvector, and Storage buckets (`id-cards` private, `event-images` public) |
| **GitHub Actions** | CI/CD: builds, tests and deploys the frontend and backend on every merge into `main` |

---

## 5. Editing the diagrams

- **UML / C4:** edit the `.puml` files in [diagrams/uml](diagrams/uml), for example with the *PlantUML* extension for VS Code. To regenerate the SVGs with Docker, run this from `docs/diagrams/uml`:

  ```bash
  docker run --rm -v "$PWD:/data" -w /data plantuml/plantuml -tsvg -charset UTF-8 *.puml
  ```

- **BPMN:** open the `.bpmn` files in [demo.bpmn.io](https://demo.bpmn.io) or [Camunda Modeler](https://camunda.com/download/modeler/). After editing, export the diagram as SVG with the same file name.
