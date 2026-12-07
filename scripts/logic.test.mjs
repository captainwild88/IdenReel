import assert from "node:assert/strict";
import { buildQueue, startIndex } from "../js/queue.js";
import { FREE_DAILY } from "../js/config.js";

const ideas = Array.from({ length: 25 }, (_, i) => ({
  id: `i${i}`,
  topic: ["habits", "mindset", "focus"][i % 3],
}));

const fresh = buildQueue({
  ideas,
  seen: {},
  todayIds: [],
  filter: "foryou",
  scores: {},
  seed: "2026-12-07",
  freeDaily: FREE_DAILY,
});
assert.equal(fresh.filter((item) => item.kind === "idea").length, 10);
assert.equal(fresh.at(-1).kind, "limit");
assert.equal(startIndex(fresh, {}), 0);

const seen = Object.fromEntries(fresh.filter((item) => item.kind === "idea").map((item) => [item.id, 1]));
const todayIds = fresh.filter((item) => item.kind === "idea").map((item) => item.id);
const capped = buildQueue({
  ideas,
  seen,
  todayIds,
  filter: "foryou",
  scores: { habits: 5 },
  seed: "2026-12-07",
  freeDaily: FREE_DAILY,
});
assert.equal(capped.filter((item) => item.kind === "idea").length, 10);
assert.ok(capped.every((item) => item.kind !== "idea" || seen[item.id]));
assert.equal(capped.at(-1).kind, "limit");
assert.equal(startIndex(capped, seen), capped.length - 1);

const allSeen = Object.fromEntries(ideas.map((idea) => [idea.id, 1]));
const done = buildQueue({
  ideas,
  seen: allSeen,
  todayIds: [],
  filter: "all",
  scores: {},
  seed: "2026-12-07",
  freeDaily: FREE_DAILY,
});
assert.equal(done.at(-1).kind, "end");
assert.equal(done.filter((item) => item.kind === "limit").length, 0);

const habitsOnly = buildQueue({
  ideas,
  seen: {},
  todayIds: [],
  filter: "habits",
  scores: {},
  seed: "2026-12-07",
  freeDaily: FREE_DAILY,
});
assert.ok(habitsOnly.filter((item) => item.kind === "idea").every((item) => ideas.find((idea) => idea.id === item.id).topic === "habits"));

console.log("queue logic ok");
