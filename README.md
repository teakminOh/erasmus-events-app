# University Events App

A free, cross-platform app where university students discover campus events in one place instead of scattered group chats.

- Students sign up with their **school email**, browse a feed of events by **category**, filter by place and date, subscribe to events and see which **friends** are going.
- Only **verified organisers** (ID card reviewed by a moderator) can publish events, with an optional **ticket link** and paid **promotion**.
- A **report system** and **moderators** keep fake events and spam out.
- **AI features**: a personalised "For you" feed, a "Surprise me" tab and an event assistant that only answers from events in the app. Every AI feature has a non-AI fallback.

Out of scope for this release: event group chat, in-app ticket selling and scraping events from external sources.

---

## Sprint 1 Deliverables

Follows the order of section 7.1.2 of the assignment.

| # | Deliverable | Document |
|---|---|---|
| 1 | Problem and Opportunity Report | [docs/01-problem-opportunity.md](docs/01-problem-opportunity.md) |
| 2 | Market and Competitor Analysis | [docs/02-market-analysis.md](docs/02-market-analysis.md) |
| 3 | User Research | [docs/03-user-research.md](docs/03-user-research.md) |
| 4 | Product Vision | [docs/04-product-vision.md](docs/04-product-vision.md) |
| 5 | Product Backlog | [docs/05-product-backlog.md](docs/05-product-backlog.md) |
| 6 | Responsible AI Opportunity Assessment | [docs/06-responsible-ai.md](docs/06-responsible-ai.md) |
| 7 | Technical Design | [docs/07-technical-design.md](docs/07-technical-design.md) |
| 8 | Architecture Decision Records | [docs/08-adrs.md](docs/08-adrs.md) |
| 9 | Security and Privacy Assessment | [docs/09-security-privacy.md](docs/09-security-privacy.md) |
| 10 | Walking Skeleton | [docs/10-walking-skeleton.md](docs/10-walking-skeleton.md) |

Team roles, Definition of Ready / Done, tools and the Git workflow are in [docs/team-process.md](docs/team-process.md).

---

## Code

The walking skeleton is the **Core API** in [core-api/](core-api) (Java, Spring Boot, Docker), with data kept in memory for now. Run it with `cd core-api && ./mvnw spring-boot:run` (on Windows: `.\mvnw.cmd spring-boot:run`) and open http://localhost:8080/actuator/health. Endpoints, tests, CI/CD and deployment are described in [docs/10-walking-skeleton.md](docs/10-walking-skeleton.md).
