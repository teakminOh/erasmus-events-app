# Team Process

## Definition of Ready (DoR)

A backlog item can enter a sprint only when **all** of the following are true:

- [ ] Written as a user story: *As a \<persona\>, I want \<goal\> so that \<benefit\>.*
- [ ] Has clear, testable **acceptance criteria** (Given / When / Then).
- [ ] Small enough to finish within one sprint; otherwise split.
- [ ] **Dependencies** are identified and do not block the start of work.
- [ ] Any change to the domain model or API has been discussed by the team.
- [ ] Prioritised by the Product Owner and understood by the whole team.

## Definition of Done (DoD)

A backlog item is done only when **all** of the following are true:

- [ ] All acceptance criteria are met and demonstrated.
- [ ] Code is on a feature branch, reviewed and approved by **at least one other team member** through a pull request, and merged into `main`.
- [ ] The automated build passes in CI.
- [ ] Unit tests are written for the new logic, and all tests pass.
- [ ] No known critical bugs remain.
- [ ] Input validation and access control are applied.
- [ ] No personal data is logged or exposed unnecessarily.
- [ ] Documentation is updated (README, API outline, diagrams) when behaviour changes.
- [ ] Accepted by the Product Owner.


## Team Roles and Work Process

### Roles

| Role | Member                                              | Responsibilities |
|---|-----------------------------------------------------|---|
| **Product Owner** | *Filipa Cardoso*                                    | Owns and prioritises the backlog, writes and clarifies user stories, accepts finished work, represents students and organisers. |
| **Tech Lead / Architect** | *Tiago Silva*                                       | Owns the architecture and ADRs, reviews technical decisions, sets coding standards. |
| **Developers** | *Tiago Silva, Filipa Cardoso, Tomas Knepp, Teak Oh* | Design, implement, test and review backlog items. Everyone, including the roles above, also develops. |


### Methodology

We use **Scrum** with **three sprints**, matching the project milestones.

| Ceremony | When | Duration | Output |
|---|---|---|---|
| **Sprint Planning** | First day of the sprint | ~1 h | Sprint goal and sprint backlog |
| **Daily stand-up** | Every working day (async on chat when not in class) | 15 min | What I did, what I'll do, blockers |
| **Backlog Refinement** | Mid-sprint | ~45 min | Stories that meet the DoR |
| **Sprint Review** | Last day of the sprint | ~1 h | Demo to stakeholders/teachers, feedback |
| **Sprint Retrospective** | After the review | ~30 min | 1–3 improvement actions for the next sprint |

### Tools

| Purpose | Tool |
|---|---|
| Source code and pull requests | GitHub |
| Backlog and task board | GitHub Projects (columns: Backlog → Ready → In Progress → In Review → Done) |
| CI | GitHub Actions |
| Communication | Discord / WhatsApp group |
| Diagrams | PlantUML (UML / C4) and BPMN 2.0, with SVG exports committed to the repository |

### Git workflow

- `main` is always deployable and is protected (no direct pushes).
- One branch per backlog item: `feature/<issue-number>-short-name` or `fix/<issue-number>-short-name`.
- Commit messages reference the issue (e.g. `Add event filter #12`).
- Merging requires a pull request with at least one approval and a passing CI build.

### Editing the diagrams

- **UML / C4:** edit the `.puml` files in [diagrams/uml](diagrams/uml), for example with the *PlantUML* extension for VS Code. To regenerate the SVGs with Docker, run this from `docs/diagrams/uml`:

  ```bash
  docker run --rm -v "$PWD:/data" -w /data plantuml/plantuml -tsvg -charset UTF-8 *.puml
  ```

- **BPMN:** open the `.bpmn` files in [demo.bpmn.io](https://demo.bpmn.io) or [Camunda Modeler](https://camunda.com/download/modeler/). After editing, export the diagram as SVG with the same file name.
