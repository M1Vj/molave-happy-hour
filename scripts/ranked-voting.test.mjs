// Run with node --test scripts/ranked-voting.test.mjs (Node 22.18+).
import assert from "node:assert/strict";
import test from "node:test";
import { decodeDraft, encodeDraft, reconcile, toggleChoice, voteFor } from "../src/lib/ballot-utils.ts";
import { consistent, resultsCSV } from "../src/lib/results-utils.ts";

const data = {
  settings: { run_id: "run", rooms: ["1"], enable_second_choice: true },
  categories: [{ id: "award", is_active: true, voter_eligibility: "all", nominee_pool: "freshman" }],
  occupants: ["a", "b", "c"].map(id => ({ id, is_active: true, role: "freshman" })),
};
const pair = { first: "a", second: "b" };
const ballot = { room: "1", role: "freshman", step: "review", order: ["a", "b", "c"], answers: { award: pair } };

test("select, replace second, remove second, promote and clear", () => {
  const first = toggleChoice(undefined, "a");
  assert.deepEqual(first, { first: "a" });
  assert.deepEqual(toggleChoice(first, "b"), pair);
  assert.deepEqual(toggleChoice(pair, "c"), { first: "a", second: "c" });
  assert.deepEqual(toggleChoice(pair, "b"), first);
  assert.deepEqual(toggleChoice(pair, "a"), { first: "b" });
  assert.equal(toggleChoice(first, "a"), undefined);
});

test("drafts preserve ranks, upgrade old answers and reject invalid required choices", () => {
  const raw = encodeDraft(data, ballot);
  assert.deepEqual(decodeDraft(data, raw).ballot, ballot);
  const old = { ...JSON.parse(raw), version: 1, answers: { award: "a" } };
  assert.deepEqual(decodeDraft(data, JSON.stringify(old)).ballot.answers.award, { first: "a" });
  assert.equal(decodeDraft(data, JSON.stringify({ ...old, run: "old" })), null);
  const invalid = decodeDraft({ ...data, occupants: data.occupants.slice(1) }, raw);
  assert.deepEqual(invalid.ballot.answers, {});
  assert.equal(invalid.ballot.step, "award");
});

test("disabled, inactive, ineligible and duplicate second choices leave the first intact", () => {
  const raw = encodeDraft(data, ballot);
  for (const survey of [
    { ...data, settings: { ...data.settings, enable_second_choice: false } },
    ...[{ is_active: false }, { role: "bigbrod" }].map(change => ({
      ...data, occupants: data.occupants.map(p => p.id === "b" ? { ...p, ...change } : p),
    })),
  ]) {
    const draft = decodeDraft(survey, raw);
    assert.deepEqual(draft.ballot.answers.award, { first: "a" });
    assert.equal(draft.removedSeconds, 1);
  }
  const duplicate = { ...ballot, answers: { award: { first: "a", second: "a" } } };
  assert.deepEqual(reconcile(data, duplicate).answers.award, { first: "a" });
});

test("submission sends a nullable second ID and never sends it in single mode", () => {
  const single = { category_id: "award", occupant_id: "a", second_occupant_id: null };
  assert.deepEqual(voteFor("award", { first: "a" }, true), single);
  assert.deepEqual(voteFor("award", pair, false), single);
  assert.deepEqual(voteFor("award", pair, true), { ...single, second_occupant_id: "b" });
});

test("effective scores must match both tables and CSV exposes only the active scoring mode", () => {
  for (const weighted of [true, false]) {
    const votes = weighted ? 5 : 2;
    const row = { occupant_id: "a", full_name: "Test", first_choice_votes: 2, second_choice_votes: weighted ? 1 : 0,
      rank: 1, tied: false, votes };
    const result = { category: data.categories[0], total_votes: votes, ballot_count: 2, all_nominees: [row], breakdown: [row] };
    assert.equal(consistent(result), true);
    assert.equal(consistent({ ...result, breakdown: [] }), false);
    assert.equal(consistent({ ...result, total_votes: votes + 1 }), false);
    const csv = resultsCSV({ scoring_mode: weighted ? "weighted_2_1" : "first_choice_only", categories: [result] });
    if (weighted) {
      assert.match(csv, /"first_choice_votes","second_choice_votes","points","category_points"/);
      assert.match(csv, /"2","1","5","5","100.0"/);
    } else {
      assert.doesNotMatch(csv, /second_choice|points/);
      assert.match(csv, /"votes","category_votes","percent"/);
      assert.match(csv, /"2","2","100.0"/);
    }
  }
});
