import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const L = load(["joint.js", "flight.js", "mission.js"], ["MS", "makeMission", "runMission"]);
const within = (x, a, b, what) => assert.ok(x >= a && x <= b, (what || "") + " " + x + " not in [" + a + ", " + b + "]");
const real = L.runMission({ airC: 2.2, shear: 1 });
test("the real morning: smoke from 0.68 s to about 2.7 s, flame near 58.8 s, the tank goes near 73.1 s at about Mach 1.9", () => {
  console.log("real: " + JSON.stringify(real));
  assert.ok(real.smokeFrom <= 0.7, String(real.smokeFrom)); within(real.smokeTo, 2.4, 3.1, "smokeTo"); within(real.flameAt, 58, 60, "flame");
  within(real.failAt, 72, 74.5, "fail"); within(real.failMach, 1.75, 2.1, "mach"); assert.equal(real.outcome, "flight");
});
test("a warm morning: no smoke, orbit", () => { const r = L.runMission({ airC: 20, shear: 1 }); assert.equal(r.outcome, "orbit"); assert.equal(r.smokeFrom, null); });
test("the real cold with the joint heaters: orbit", () => assert.equal(L.runMission({ airC: 2.2, shear: 1, heaters: true }).outcome, "orbit"));
test("the real cold with the capture latch and the third O-ring: orbit", () => assert.equal(L.runMission({ airC: 2.2, shear: 1, capture: true, third: true }).outcome, "orbit"));
test("colder still, -8 °C: it goes on the pad", () => { const r = L.runMission({ airC: -8, shear: 1 }); console.log("pad: " + JSON.stringify(r)); assert.equal(r.outcome, "pad"); assert.ok(r.failAlt < 1000); });
test("the same cold on a calm morning (recorded, whichever way it goes)", () => { const r = L.runMission({ airC: 2.2, shear: 0 }); console.log("calm: " + JSON.stringify(r)); assert.ok(["orbit", "flight", "pad"].includes(r.outcome)); });
test("every setting at its ends gives finite numbers and an outcome", () => {
  for (const airC of [-10, -3, 0, 2.2, 5, 12, 30]) for (const shear of [0, 1, 2]) for (const heaters of [false, true]) for (const capture of [false, true]) for (const third of [false, true]) {
    const r = L.runMission({ airC, shear, heaters, capture, third });
    assert.ok(["orbit", "flight", "pad"].includes(r.outcome), JSON.stringify(r));
    for (const v of Object.values(r)) if (typeof v === "number") assert.ok(Number.isFinite(v), JSON.stringify(r));
  }
});
test("deterministic", () => assert.deepEqual(L.runMission({ airC: 2.2, shear: 1 }), real));
