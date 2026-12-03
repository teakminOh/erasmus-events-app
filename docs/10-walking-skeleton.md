# 10. Walking Skeleton

The walking skeleton is the first runnable version of the **Core API** ([07-technical-design.md](07-technical-design.md#backend-architecture)): login, the event feed, event creation and subscriptions, with the main business rules. It is built, tested, packaged as a Docker image and deployed automatically from the first sprint.

For now it keeps its data **in memory** and loads demo data at startup, so it needs no database. The frontend, the database and the AI & Jobs functions are added in the next sprints (see [Not in the skeleton yet](#not-in-the-skeleton-yet)).

## Minimal end-to-end implementation

```
HTTP client (curl, tests, later the frontend)
   │  HTTPS/JSON, Authorization: Bearer <JWT>
   ▼
Core API (Spring Boot, Docker on Render)
   web/        controllers: /api/v1/...  → request validation, one error shape
   service/    business rules            → AuthService, EventService, CategoryService
   store/      interfaces + in-memory    → replaced by PostgreSQL later, services unchanged
```

**Endpoints** (a subset of the [API outline](07-technical-design.md#api-outline))

| Endpoint | Who | Feature |
|---|---|---|
| `GET /actuator/health` | Anyone | Health check used by Render (ADR-018) |
| `POST /api/v1/auth/login` | Anyone | F1: returns a JWT with the user's role (ADR-010) |
| `GET /api/v1/me` | Logged in | F1: the logged-in user |
| `GET /api/v1/events?category=&place=&from=&to=&maxPrice=&cursor=&limit=` | Logged in | F4, F5: active events in date order, with filters and cursor pagination |
| `GET /api/v1/events/{id}` | Logged in | F17: event with its going count and whether I'm going |
| `POST /api/v1/events` | Organiser | F3: create an event |
| `PATCH /api/v1/events/{id}` | Organiser of the event | F3: change only the fields that are sent |
| `POST /api/v1/events/{id}/cancel` | Organiser of the event | F3: cancel the event |
| `PUT` / `DELETE /api/v1/events/{id}/subscription` | Logged in | F6: subscribe / unsubscribe |
| `GET /api/v1/categories` | Logged in | F11: approved categories (moderators also see suggestions) |
| `POST /api/v1/categories` | Logged in | F11: suggest a category |
| `POST /api/v1/categories/{id}/approve` | Moderator | F11: approve a suggestion |

**Business rules implemented** (numbers from [Main business rules](07-technical-design.md#main-business-rules))

| Rule | How it is enforced | Error |
|---|---|---|
| 2 – only students and organisers create events (students post plans) | Role from the JWT | `403 CANNOT_CREATE_EVENTS` |
| 5 – title, start and end (end after start), place, category, price ≥ 0 | Request validation and `EventService` (also: the start must be in the future, the category must be approved, the ticket link must be an `https://` URL) | `400 INVALID_INPUT` / `400 INVALID_EVENT` |
| Only the organiser of an event changes or cancels it; cancelled or ended events can't be changed | `EventService` | `403 NOT_EVENT_ORGANISER`, `409 EVENT_NOT_EDITABLE` |
| 6 – subscribe only once, only to published events that haven't ended | Atomic add in the subscription store | `409 ALREADY_SUBSCRIBED`, `409 EVENT_NOT_OPEN` |
| 9 – the going count is the number of subscriptions | Counted on each read | – |
| 10 – suggested categories are hidden until a moderator approves them | `CategoryService` | `403 FORBIDDEN`, `409 CATEGORY_EXISTS` |
| 11 (part) – the feed shows only published events that haven't ended | `Event.isActive` | – |
| F1 – only `ACTIVE` accounts can log in | `AuthService` | `401 INVALID_CREDENTIALS`, `403 ACCOUNT_NOT_ACTIVE` |

Every error uses the API's one shape, `{ "code": "...", "message": "..." }`, including `401`/`403` from Spring Security and `404`/`405` from Spring MVC.

**Demo data** ([`DemoData.java`](../core-api/src/main/java/pt/labdsof/events/coreapi/config/DemoData.java)), loaded at every start. All accounts use the password `skeleton-demo`.

| Account | Role |
|---|---|
| `demo.student@uni-demo.pt` | STUDENT |
| `demo.organiser@uni-demo.pt` | ORGANISER (Erasmus Student Network) |
| `demo.moderator@uni-demo.pt` | MODERATOR |

There are also 3 approved categories (Parties, Sports, Culture), 1 suggested category (Board games), and 3 events 7, 14 and 30 days after startup.

### Not in the skeleton yet

| Not yet | Next step | Where it is designed |
|---|---|---|
| PostgreSQL | Implement the four `store` interfaces with PostgreSQL; services and controllers stay the same | ADR-003, ADR-004, ADR-005 |
| Frontend | React app on Vercel calling these endpoints | ADR-001, ADR-015 |
| Sign-up and email verification | Replace the demo accounts | F1, ADR-010, ADR-017 |
| Notifying subscribers | Outbox rows written with each update or cancellation (marked `Later:` in `EventService`) | ADR-006 |
| Assistant, "For you", "Surprise me", friends, reports, organiser verification | Sprints 2 and 3 | AI1, AI2, F2, F7, F8, F19 |

## Source repository

The code is in the project repository, next to the documentation: <https://github.com/Tiago-Silva-1191938/LABDSOF_2026_2027>.

| Path | Contents |
|---|---|
| [`core-api/`](../core-api) | Core API: Java 17, Spring Boot 4, Maven wrapper, `Dockerfile` |
| `core-api/src/main/java/.../domain` | Domain model from the [class diagram](diagrams/uml/domain-model.svg): `User`, `Event`, `Category`, `Place`, enums |
| `core-api/src/main/java/.../service` | Business rules |
| `core-api/src/main/java/.../store` | Store interfaces and their in-memory implementations |
| `core-api/src/main/java/.../web` | REST controllers |
| [`scripts/smoke.sh`](../scripts/smoke.sh) | Smoke test against a running Core API |
| [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | CI/CD pipeline |
| [`render.yaml`](../render.yaml) | Render services (test and production) |

Work follows the Git workflow in [team-process.md](team-process.md#git-workflow): one branch per backlog item, a pull request with one approval and a passing CI build, and a protected `main`.

## Automated build

GitHub Actions runs [`ci.yml`](../.github/workflows/ci.yml).

| Job | Runs on | What it does |
|---|---|---|
| `core-api` | Every pull request and every merge into `main` | `./mvnw verify` (all tests), `docker build`, then starts the image and runs `smoke.sh` against the container |
| `deploy` | Merge into `main` (to **test**), or a manual run (to **test** or **production**) | Calls the Render deploy hook, waits until the new deploy is live, then runs `smoke.sh` against the deployed URL |

If an environment isn't configured yet, the deploy is skipped with a warning instead of failing the build. Test reports are uploaded as the `core-api-test-reports` artifact.

**Per GitHub environment (`test`, `production`)**

| Name | Type | Used for |
|---|---|---|
| `RENDER_DEPLOY_HOOK_URL` | secret | Starting the Render deploy |
| `RENDER_API_KEY` | secret | Optional: waiting until the deploy is live |
| `RENDER_SERVICE_ID` | variable | Optional: the Render service to wait for |
| `API_URL` | variable | The Core API URL for the smoke test |

## Initial test

| Test | Kind | What it checks |
|---|---|---|
| [`EventServiceTest`](../core-api/src/test/java/pt/labdsof/events/coreapi/service/EventServiceTest.java) (19 tests) | Unit, fixed clock | Rules 2, 5, 6 and 9: who can create, invalid dates, negative price, unapproved category, start in the past, ticket link; only the organiser changes an event; partial update; cancelling twice; going count; subscribing twice; subscribing to cancelled or ended events; idempotent unsubscribe; feed order, filters, pagination; removed events hidden |
| [`CategoryServiceTest`](../core-api/src/test/java/pt/labdsof/events/coreapi/service/CategoryServiceTest.java) (3 tests) | Unit | Rule 10: suggestions hidden until approved, only moderators approve, names unique ignoring case |
| [`ApiTest`](../core-api/src/test/java/pt/labdsof/events/coreapi/ApiTest.java) (12 tests) | Whole application over HTTP | Health; login and wrong password; `401` without a token; `/me`; feed order and category filter; organiser creates → student subscribes → `409` on the second subscription → cancel; `403` for a student creating; `400` on invalid input; `404` on an unknown event; moderator approval |
| [`smoke.sh`](../scripts/smoke.sh) (8 checks) | Running container or deployment | Health, `401` without a token, wrong password, login, feed, subscribe, `409` on subscribing twice, unsubscribe. It leaves no data behind, so it can be re-run |

**How to run them**

```bash
cd core-api && ./mvnw verify               # Windows: .\mvnw.cmd verify
scripts/smoke.sh http://localhost:8080     # against a running Core API
```

**Results on 28 October 2026 (local machine):** 34/34 tests passed (`EventServiceTest` 19, `ApiTest` 12, `CategoryServiceTest` 3). Then, against the packaged jar, `smoke.sh` passed 8/8 twice in a row, and an unknown path, a wrong method and an invalid id returned `404`, `405` and `400` in the API's error shape.

[CI/CD run #2](https://github.com/teakminOh/erasmus-events-app/actions/runs/46153070411) ran manually on `main` at `7e3c919`. GitHub Actions built and tested the Core API, triggered the Render test deployment, waited for it to go live, and passed all eight smoke checks against the deployed API.

## Containerized deployment

**Image.** [`core-api/Dockerfile`](../core-api/Dockerfile) is a two-stage build: Maven builds the jar on a JDK image, and the final image has only the JRE and the jar. It runs as a non-root user. JVM settings are set for the 512 MB of Render's free and entry plans (ADR-018). The app listens on `PORT`, which Render sets.

```bash
docker build -t core-api ./core-api
docker run --rm -p 8080:8080 -e JWT_SECRET=<at least 32 characters> core-api
scripts/smoke.sh http://localhost:8080
```

**Environments** ([`render.yaml`](../render.yaml))

| | Test | Production |
|---|---|---|
| Render service | `core-api-test`, **free** plan (sleeps after 15 min, so the first request can take about a minute) | `core-api-production`, **starter** plan (always on) |
| Deployed by | Every merge into `main` | Manual workflow run |
| Configuration | `SPRING_PROFILES_ACTIVE=prod` (JSON logs), `JWT_SECRET` generated by Render | Same, with its own `JWT_SECRET` |

Both services use `/actuator/health` as the health check, so Render only switches traffic to a new deploy once it is healthy. Auto-deploy is off: Render deploys only when CI calls the deploy hook after the tests pass. Because the data is in memory, **every deploy or restart resets it to the demo data.**

The [test Core API](https://core-api-test-refs.onrender.com) exposes a public [health check](https://core-api-test-refs.onrender.com/actuator/health).

**Rollback:** Render dashboard → *Deploys* → *Rollback* on the previous deploy, or revert the commit on `main`, which redeploys through CI.

**One-time setup**

1. **Render:** create the services from `render.yaml` (*New → Blueprint*), and copy each service's deploy hook URL.
2. **GitHub:** create the `test` and `production` environments with the secrets and variables listed in [Automated build](#automated-build), and protect `production` with a required reviewer.
