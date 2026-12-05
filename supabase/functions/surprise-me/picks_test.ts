import assert from "node:assert/strict";
import { candidatesFor, eligible, type Candidate, type Profile, rankCategories, rulePicks } from "./picks.ts";

const now = new Date("2026-12-01T12:00:00Z");
const day = (n: number) => new Date(now.getTime() + n * 86_400_000);

function event(id: string, categoryId: string, inDays: number): Candidate {
  const startsAt = day(inDays);
  return { id, title: id, description: "", categoryId, categoryName: categoryId, startsAt,
    localDate: startsAt.toISOString().slice(0, 10) };
}

const student: Profile = {
  studentId: "s1", departureDate: "2027-06-30", interests: ["Parties"], hiddenEventIds: [],
  subscribedCategoryCounts: { Parties: 4, Sports: 1 },
};

Deno.test("prefers categories the student is not interested in and never joined (rule 13)", () => {
  const { unexplored, rest } = rankCategories(student, ["Parties", "Sports", "Culture", "Trips"]);
  assert.deepEqual(unexplored, ["Culture", "Trips"]);
  assert.deepEqual(rest, ["Sports", "Parties"]);
});

Deno.test("falls back to the least-joined categories when every category was tried", () => {
  const tried: Profile = { ...student, interests: [], subscribedCategoryCounts: { Parties: 5, Sports: 1, Culture: 2 } };
  const picks = rulePicks(tried, [event("p", "Parties", 1), event("s", "Sports", 2), event("c", "Culture", 3)], now);
  assert.deepEqual(picks.map((p) => p.eventId), ["s", "c", "p"]);
  assert.match(picks[0].reason, /rarely go to Sports/);
});

Deno.test("picks unexplored categories first, spread over categories, soonest first", () => {
  const events = [event("party", "Parties", 1), event("museum", "Culture", 5), event("concert", "Culture", 2),
    event("hike", "Trips", 3), event("futsal", "Sports", 4)];
  const picks = rulePicks(student, events, now);
  assert.deepEqual(picks.map((p) => p.eventId), ["concert", "hike", "museum", "futsal", "party"]);
  assert.match(picks[0].reason, /haven't tried a Culture event/);
});

Deno.test("never picks an event that is hidden, after departure or already started", () => {
  const profile: Profile = { ...student, hiddenEventIds: ["hidden"], departureDate: "2026-12-20" };
  const events = [event("hidden", "Culture", 2), event("after-departure", "Culture", 30),
    event("started", "Culture", -1), event("ok", "Culture", 3)];
  assert.deepEqual(eligible(profile, events, now).map((e) => e.id), ["ok"]);
});

Deno.test("returns at most five picks and nothing when there is nothing to pick", () => {
  const many = Array.from({ length: 12 }, (_, i) => event(`e${i}`, `Cat${i % 4}`, i + 1));
  assert.equal(rulePicks(student, many, now).length, 5);
  assert.deepEqual(rulePicks(student, [], now), []);
});

Deno.test("works for a new student with no history (cold start) or personalisation off", () => {
  const newcomer: Profile = { ...student, interests: ["Sports"], subscribedCategoryCounts: {} };
  const picks = candidatesFor(newcomer, [event("futsal", "Sports", 1), event("museum", "Culture", 2)], now);
  assert.deepEqual(picks.map((e) => e.id), ["museum", "futsal"]);
});
