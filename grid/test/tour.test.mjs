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
  assert.match(TOUR[3].say.join(" "), /Blackout/);
});
