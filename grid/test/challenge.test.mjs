import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { ROUNDS, CH, makeRound, scoreOf, GRIDC } = load(["fleet.js", "relays.js", "grid.js", "challenge.js"], ["ROUNDS", "CH", "makeRound", "scoreOf", "GRIDC"]);
const DT = 1 / 60;
// play a round with a policy(r, state) called every frame; returns the result
function play(i, policy) {
  const r = makeRound(i), st = { last: -9, batt: false };
  while (r.phase !== "done") { r.step(DT); if (r.phase === "run") policy(r, st); }
  return r.result;
}
const nothing = () => {};
// shed early: as soon as it is falling below 49.4 Hz, a block every quarter second (four presses a second); the battery at the first event
const early = (r, st) => {
  if (!st.batt) { r.batt(); st.batt = true; }
  if (r.g.f < 49.4 && r.g.rocof < 0 && r.t - st.last >= 0.25) { r.shed(); st.last = r.t; }
};
// shed late: wait for 48.6 Hz, then a block every half second
const late = (r, st) => { if (r.g.f < 48.6 && r.t - st.last >= 0.5) { r.shed(); st.last = r.t; } };

test("five fixed rounds, relays off in every one", () => {
  assert.equal(ROUNDS.length, 5);
  for (let i = 0; i < 5; i++) assert.equal(makeRound(i).g.relays.armed, false);
  assert.equal(CH.WARN_S, 5); assert.equal(CH.RUN_S, 60); assert.equal(CH.PASS_HZ, 49.5);
});
test("doing nothing fails rounds 2 to 5", () => {
  for (let i = 1; i < 5; i++) { const res = play(i, nothing); assert.equal(res.survived, false, "round " + (i + 1) + ": " + JSON.stringify(res)); }
});
test("a shed-early policy survives every round", () => {
  for (let i = 0; i < 5; i++) { const res = play(i, early); assert.equal(res.survived, true, "round " + (i + 1) + ": " + JSON.stringify(res)); }
});
test("shedding late scores worse than early on round 3", () => {
  const a = play(2, early), b = play(2, late);
  assert.ok(scoreOf([b]) < scoreOf([a]), scoreOf([b]) + " < " + scoreOf([a]));
});
test("results are deterministic", () => {
  assert.deepEqual(play(3, early), play(3, early));
});
test("the round clock keeps time at 60 frames a second", () => {
  const r = makeRound(0); for (let i = 0; i < 600; i++) r.step(1 / 60);
  assert.ok(Math.abs(r.t - 10) < 0.006, String(r.t));
});
test("the battery can be used once per round", () => {
  const r = makeRound(1); assert.equal(r.batt(), true); assert.equal(r.batt(), false);
});
