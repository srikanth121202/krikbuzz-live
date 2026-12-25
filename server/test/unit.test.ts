import test from "node:test";
import assert from "node:assert/strict";
import { bucketOf, pointsFor, openOver } from "../src/predictions";
import { underLimit } from "../src/chat";
import { numbersOk } from "../src/ai";
import { buildFacts } from "../src/stats";

test("run buckets", () => {
  assert.deepEqual([5, 6, 10, 11].map(bucketOf), ["0-5", "6-10", "6-10", "11+"]);
});

test("10 points for the right bucket, 3 for the next one", () => {
  assert.equal(pointsFor("6-10", "6-10"), 10);
  assert.equal(pointsFor("0-5", "6-10"), 3);
  assert.equal(pointsFor("0-5", "11+"), 0);
});

test("only the next over is open", () => {
  const match = { matchNo: 1, innings: 1 };
  assert.equal(openOver(match, { ...match, over: 4 }).over, 5);
  assert.deepEqual(openOver(match, { ...match, over: 19 }), { matchNo: 1, innings: 2, over: 0 });
});

test("chat allows 5 messages per 10 seconds", () => {
  for (let i = 0; i < 5; i++) assert.equal(underLimit(1, 1000), true);
  assert.equal(underLimit(1, 2000), false);
  assert.equal(underLimit(1, 12000), true);
});

test("AI text with an invented number is rejected", () => {
  assert.equal(numbersOk("Kohli has 34 runs", { runs: 34 }), true);
  assert.equal(numbersOk("Kohli has 50 runs", { runs: 34 }), false);
});

test("stats: a wide is not a ball faced", () => {
  const ball = { matchNo: 1, innings: 1, batter: "Kohli", bowler: "Starc", batRuns: 4, extras: 0, wicket: false, score: {} };
  const facts = buildFacts([ball, { ...ball, batRuns: 0, extras: 1 }]);
  assert.equal(facts.topScorer.runs, 4);
  assert.equal(facts.topScorer.balls, 1);
});
