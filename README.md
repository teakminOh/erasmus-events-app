# Erasmus Events App

The Core API serves [Swagger UI](https://core-api-test-refs.onrender.com/swagger-ui/index.html) and the [OpenAPI JSON](https://core-api-test-refs.onrender.com/v3/api-docs) after the API documentation release reaches test. CI also saves the contract from the tested PostgreSQL container as the `core-api-openapi` artifact.

A free web and mobile events hub for **Erasmus and exchange students**: every event organised for them in their host city, in one place, instead of scattered WhatsApp groups and Instagram pages.

- Students sign up with their **host-university email** and mobility dates, browse a feed by **category**, filter by place, date and price, **subscribe** and see how many students are going.
- Only **verified organisers** (international student associations, international office, buddy programmes) can publish, with an optional ticket link.
- Subscribers are **emailed** when an event changes or is cancelled.
- **Moderators** handle organiser verification and reports of fake events or spam.
- A **"For you"** feed ranks events by interests; the AI **"Surprise me"** tab suggests events from categories the student hasn't explored yet. Every AI feature has a non-AI fallback.
- Accounts expire after the student's departure date, and their personal data is removed.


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

[Sprint 2 handoff and next tasks](docs/agent-handoff.md)

The walking skeleton is the **Core API** in [core-api/](core-api) (Java, Spring Boot, Docker), with data kept in memory for now. Run it with `cd core-api && ./mvnw spring-boot:run` (on Windows: `.\mvnw.cmd spring-boot:run`) and open http://localhost:8080/actuator/health. Endpoints, tests, CI/CD and deployment are described in [docs/10-walking-skeleton.md](docs/10-walking-skeleton.md).
