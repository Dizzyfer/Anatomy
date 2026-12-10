import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { TOUR, runCase } = load(["fleet.js", "relays.js", "grid.js", "island.js", "tour.js"], ["TOUR", "runCase"]);

for (const c of TOUR) {
  test("case " + c.id + " matches its measured expectations", () => {
    const r = runCase(c, 120), e = c.expect;
    assert.ok(r.nadir >= e.nadirMin && r.nadir <= e.nadirMax, "nadir " + r.nadir);
    assert.ok(r.stages.length >= e.stagesMin && r.stages.length <= e.stagesMax, "stages " + r.stages);
    assert.equal(r.dark, e.dark);
  });
}

test("the tour words have no em dash and say what the cases do", () => {
  for (const c of TOUR) for (const s of c.say) assert.ok(!s.includes(String.fromCharCode(0x2014)), c.id + ": " + s);
  assert.match(TOUR.find((c) => c.id === "D").say.join(" "), /Blackout/);
});

test("the tour runs A, B, C, E, D; E is midday with 12 GW of solar", () => {
  assert.deepEqual(TOUR.map((c) => c.id), ["A", "B", "C", "E", "D"]);
  const e = TOUR.find((c) => c.id === "E");
  assert.equal(e.scene, "midday"); assert.equal(e.set.solarMW, 12000);
  const c = runCase(TOUR.find((x) => x.id === "C"), 60), r = runCase(e, 60);
  assert.ok(r.g.inertiaGWs < c.g.inertiaGWs, "less inertia with more sun");
  assert.ok(r.tNadir < c.tNadir, "falls faster");
});
test("the opening line is in the future tense and the numbers are what runs", () => {
  assert.match(TOUR[0].say[0], /about to trip/);
  assert.match(TOUR[0].say[0], /664 MW/);
  assert.match(TOUR[1].say[0], /1,993 MW/);
  for (const c of TOUR) for (const s0 of c.say) assert.doesNotMatch(s0, /2,166|722 MW unit trips/);
});
