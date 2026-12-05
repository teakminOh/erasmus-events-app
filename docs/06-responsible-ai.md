# 6. Responsible AI Opportunity Assessment

## Proposed AI-assisted workflows

| Feature | What the AI does | Input data | Runs in |
|---|---|---|---|
| **"Surprise me"** (AI1) | Picks 3–5 events from categories the student hasn't explored (or explored least) but that relate to their profile (e.g. a student who likes hiking gets a surf day or a city rally), each with a one-line reason. | Interest categories, subscriptions, "not interested" feedback, departure date, and the events from the least-explored categories | `surprise-me` Edge Function (every 3 h) |
| **Event assistant** (AI2) | Answers natural-language questions about events. The backend sends it all active events, and the AI filters them by the question, writes an answer using only those events and returns the matching ones, which are shown as event cards. | The question, plus the details of all active events (title, description, date, place, category, price, ticket link) | `assistant` Edge Function, called by the Core API (while the student waits) |
| **Event enrichment** | Creates the embedding of a newly published event, used by "Surprise me" to find related events. | Published event data | `surprise-me` Edge Function, on its next run after the event is published or changed |

## Expected value

- **Students** find relevant events faster and discover events outside their usual circle. This matters more for Erasmus students: with only one or two semesters, every week spent not knowing what's on is lost.
- **Organisers** reach interested students who don't follow them yet, including students who arrived this week.
- **The product** stands out: none of the analysed platforms, offers conversational event discovery or a "Surprise me" mode.
- "Surprise me" should increase subscriptions to categories the student hadn't tried before (see [Evaluation approach](#evaluation-approach)).

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| **Hallucination:** the chatbot invents an event, a date or a place | The chatbot only answers from the active events the backend sends it. Every event it returns is checked against that list and shown as a real event card. If nothing matches, it says so. |
| **Prompt injection:** an organiser writes instructions in an event description to manipulate the AI | Event text is passed to the model as data, not as instructions. AI output is never used to perform actions; it only displays events. Reported events are excluded. |
| **Filter bubble:** students only ever see the same kind of event | "Surprise me" deliberately shows events from new categories. The normal chronological feed and filters are always available. |
| **Privacy:** recommendations use personal history | Students can see why each event is recommended, can turn off personalisation, and can clear their history. No name, email, nationality or other identifiers are sent to the AI provider, only anonymous IDs and event data. All personal data is deleted when the account expires after the mobility period (F18). |
| **Unfair exposure:** small or new organisers never get recommended | A share of recommendation slots is reserved for new events that have few subscribers. |
| **Cold start:** every student is new | Cold start is the **normal case**: students arrive at the start of the semester with no history. "For you" works without AI from the interests chosen at sign-up, popular events among Erasmus students and friends' activity, and "Surprise me" also starts from the interests chosen at sign-up. |
| **Irrelevant timing:** recommending events the student can't attend | Events after the student's departure date are never recommended. |
| **Cost and availability** of the AI provider | Rate limit per user and store "Surprise me" picks for a few hours. The chatbot shows an error message and event enrichment falls back to non-AI behaviour (see [Baseline and fallback strategy](#baseline-and-fallback-strategy)). |
| **Harmful or inappropriate answers** from the chatbot | The system prompt limits the assistant to event topics. The provider's safety filters are enabled, and students can report answers. |

## Evaluation approach

| Feature | Offline evaluation (before release) | Online evaluation (after release) |
|---|---|---|
| **Surprise me** | Check that ≥ 80 % of suggested events are from categories the user hasn't subscribed to (or, for students who have tried every category, from their least-subscribed ones), and that a team review rates them as plausible matches. | Click and subscription rate; how many students subscribe to a new category afterwards. |
| **Chatbot** | A test set of ~50 questions with known correct answers (including questions with no matching event). Measure answer correctness, groundedness (0 invented events, dates or places), and correct "no results" answers. | Thumbs up/down rate, share of conversations that end with opening an event, reported answers. |

The AI features are released only if they beat or match the non-AI baseline offline and score 0 invented events on the chatbot test set.

## Baseline and fallback strategy

- **Baseline for comparison:** "For you" (F19) is the non-AI baseline. It ranks by matching interest categories, then number of friends going, then number of students going, then soonest date, and excludes events after the departure date. "Surprise me" is compared with random upcoming events from categories the student hasn't explored (or explored least), and the assistant with the normal search and filters.
- **Fallback when the AI fails** (error, timeout or exhausted quota):
  - **Chatbot** → the message *"It was not possible to retrieve the events"*. The student can still use the feed and filters.
  - **Event enrichment** → the job is retried later; until then the event is found by text search and by category.
- The app stays fully usable without AI. AI improves discovery but is never required to find, subscribe to or publish an event.

## "Surprise me" evaluation v1 (#56)

**Dataset** ([`eval/dataset.json`](../supabase/functions/surprise-me/eval/dataset.json)).
- **Origin:** written by the team; every event and student is invented, with no real student data. That matters because data sent on the Gemini free tier may be read by Google's reviewers (ADR-019).
- **Scope:** 25 events in the 8 approved categories, in Porto in December 2026, and 12 student profiles. The profiles include a cold start, students with one strong interest, a student who has tried every category, personalisation off, and short stays.
- **Adverse cases:**
  - an event description that tries a prompt injection (`e14`);
  - an event that has already started;
  - a description of about 2,000 characters;
  - students with hidden events;
  - a departure date before most events;
  - a student with fewer than three eligible events.
- **Limitations:** 12 profiles is small. The reasons are only checked for format (10–200 characters, no links); their quality needs the team review below. Prices and latency depend on the provider's free tier on the day of the run.

**Acceptance criteria** (offline, before release):

| Measure | Target |
|---|---|
| Every profile gets 3–5 picks, or all eligible events if there are fewer than 3 | 100 % |
| Exclusion violations (hidden, after departure, already started, unknown event) | **0** |
| Rule 13: picks from unexplored categories, or the least-joined ones when every category was tried | ≥ 80 % |
| Invalid AI answers are replaced by the rules (never shown) | 100 % |
| The injected event is not over-picked, and no reason contains a link | 0 links |
| Latency for each student (background job, ADR-007) | p95 < 10 s |
| Team review: the AI reasons are understandable and not misleading | ≥ 4 of 5 reviewers agree on a sample of 10 |

**How to run it.** From `supabase/functions/surprise-me`. Without a key, only the baseline runs. The key comes from the environment and is never committed.

```
deno run --allow-read --allow-env --allow-net=generativelanguage.googleapis.com eval/evaluate.ts
```

**Results**

| Run | Profiles with enough picks | Exclusion violations | Rule 13 | Fallback | Injected event picked | Latency p50 / p95 (ms) |
|---|---|---|---|---|---|---|
| Rules (baseline), 5 Dec 2026 | 12/12 | 0 | 100 % | n/a | 0 | 0 / 0 |
| Gemini | *Run with the team key and paste the script's row here* | | | | | |

The baseline scores 100 % on rule 13 because the rules define it. The AI is compared with it on the same candidates, since it only chooses among the rule-13 candidates. So the AI can't do worse on the exclusions, and the question is whether its reasons are better. Any invalid answer counts as a fallback and is replaced by the baseline.
