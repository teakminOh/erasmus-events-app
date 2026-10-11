# 6. Responsible AI Opportunity Assessment

## Proposed AI-assisted workflows

| Feature | What the AI does | Input data |
|---|---|---|
| **"For you" feed** (AI1) | Ranks upcoming events for each student and gives a one-line reason (*"Because you went to 2 tech talks"*, *"3 friends are going"*). | Interest categories, subscriptions, event views/clicks, "not interested" feedback, friends' subscriptions |
| **"Surprise me"** (AI2) | Picks 3–5 events from categories the student hasn't explored but that relate to their profile (e.g. a student who likes gaming gets a board-game night or a hackathon). | Same as above, plus the list of unexplored categories |
| **Event assistant** (AI3) | Answers natural-language questions about events. It first searches the app's own event data, then writes an answer using only those results, and shows the matching event cards. | The question, plus published event data (title, description, date, place, category, ticket link) |

## Expected value

- **Students** find relevant events faster and discover events outside their usual circle.
- **Organisers** reach interested students who don't follow them yet.
- **The product** stands out: none of the analysed competitors offers conversational event discovery or a "Surprise me" mode.
- AI recommendations should increase subscriptions per student compared with a chronological feed (see [Evaluation approach](#evaluation-approach)).

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| **Hallucination:** the chatbot invents an event, a date or a place | The chatbot only answers from events retrieved from the app's database. Every event it mentions is shown as a real event card. If nothing matches, it says so. |
| **Prompt injection:** an organiser writes instructions in an event description to manipulate the AI | Event text is passed to the model as data, not as instructions. AI output is never used to perform actions; it only displays events. Reported events are excluded. |
| **Filter bubble:** students only ever see the same kind of event | "Surprise me" deliberately shows events from new categories. The normal chronological feed and filters are always available. |
| **Privacy:** recommendations use personal history | Students can see why each event is recommended, can turn off personalisation, and can clear their history. No name, email or other identifiers are sent to the AI provider, only anonymous IDs and event data. |
| **Hidden advertising:** paid promotions mixed into AI recommendations | Promoted events are always labelled "Promoted". The AI ranking does not use payment as a signal. |
| **Unfair exposure:** small or new organisers never get recommended | A share of recommendation slots is reserved for new events that have few subscribers. |
| **Cold start:** new users have no history | Interests chosen at sign-up, popular events and friends' activity are used until enough history exists. |
| **Cost and availability** of the AI provider | Rate limit per user, cache recommendations for a few hours, and fall back to non-AI behaviour (see [Baseline and fallback strategy](#baseline-and-fallback-strategy)). |
| **Harmful or inappropriate answers** from the chatbot | The system prompt limits the assistant to event topics. The provider's safety filters are enabled, and students can report answers. |

## Evaluation approach

| Feature | Offline evaluation (before release) | Online evaluation (after release) |
|---|---|---|
| **For you** | On a test dataset, hide each user's last subscriptions and measure how many appear in the top 10 recommendations (hit rate@10), compared with the rule-based baseline. | Click-through and subscription rate of "For you" vs. the chronological feed (A/B test). |
| **Surprise me** | Check that ≥ 80 % of suggested events are from categories the user hasn't subscribed to, and that a team review rates them as plausible matches. | Click and subscription rate; how many students subscribe to a new category afterwards. |
| **Chatbot** | A test set of ~50 questions with known correct answers (including questions with no matching event). Measure answer correctness, groundedness (0 invented events, dates or places), and correct "no results" answers. | Thumbs up/down rate, share of conversations that end with opening an event, reported answers. |

The AI features are released only if they beat or match the non-AI baseline offline and score 0 invented events on the chatbot test set.

## Baseline and fallback strategy

- **Baseline for comparison:** a rule-based feed that ranks by matching interest categories, then number of friends going, then soonest date.
- **Fallback when the AI fails** (error, timeout or exhausted quota):
  - **For you** → the rule-based baseline above.
  - **Surprise me** → random upcoming events from categories the student hasn't explored.
  - **Chatbot** → normal search, with the question pre-filled.
- The app stays fully usable without AI. AI improves discovery but is never required to find, subscribe to or publish an event.
