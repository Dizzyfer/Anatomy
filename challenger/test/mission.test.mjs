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
// ---- the toy's settings ----
const run2 = (o) => { const m = L.makeMission(o); for (let i = 0; i < 2000 / L.MS.dt && m.outcome === null; i++) m.step(L.MS.dt); return m; };
test("booster thrust works the joint: 50 % on the real morning seals (no smoke); 80 % smokes but the glaze holds to orbit; 120 % goes on the pad", () => {
  const a = run2({ airC: 2.2, shear: 1, srbThrust: 0.5 }); assert.equal(a.smokeFrom, null);
  const b = run2({ airC: 2.2, shear: 1, srbThrust: 0.8 }); assert.ok(b.smokeFrom !== null); assert.equal(b.outcome, "orbit");
  const c = run2({ airC: 2.2, shear: 1, srbThrust: 1.2 }); assert.equal(c.outcome, "pad");
});
test("a warm day with 120 % boosters gets close to the air-load limit but holds; half the booster propellant breaks it up", () => {
  const a = run2({ airC: 20, srbThrust: 1.2 }); assert.equal(a.outcome, "orbit"); assert.ok(a.flight.maxQ > 42000 && a.flight.maxQ < L.MS.qLimit, String(a.flight.maxQ));
  const b = run2({ airC: 20, srbFuel: 0.5 }); assert.equal(b.outcome, "maxq"); assert.ok(b.events.some((e) => e.kind === "maxq"));
});
test("70 % of the tank: it runs dry short of orbit", () => { const m = run2({ airC: 20, tankFuel: 0.7 }); assert.equal(m.outcome, "short"); assert.ok(m.failAt > 300 && m.failAt < 450, String(m.failAt)); });
test("a main engine out at 60 s: short of orbit; at 300 s: orbit, late", () => {
  assert.equal(run2({ airC: 20, engineOut: 60 }).outcome, "short");
  const m = run2({ airC: 20, engineOut: 300 }); assert.equal(m.outcome, "orbit"); assert.ok(m.events.some((e) => e.kind === "engine-out"));
});
test("too heavy: it sits on the pad, lifts late, and the events say so", () => {
  const m = L.makeMission({ airC: 20, srbThrust: 0.7, srbFuel: 1.3, tankFuel: 1.3 }); for (let i = 0; i < 90 / L.MS.dt; i++) m.step(L.MS.dt);
  const lift = m.events.find((e) => e.kind === "lift"); assert.ok(lift && lift.t > 30, JSON.stringify(m.events));
});
test("the real morning's events in order: lift, smoke, sealed, flame, flight", () => {
  const m = run2({ airC: 2.2, shear: 1 }); assert.deepEqual(m.events.map((e) => e.kind), ["lift", "smoke", "sealed", "flame", "flight"]);
});
test("every toy setting at its ends gives finite numbers and an outcome", () => {
  for (const srbThrust of [0.5, 1.2]) for (const srbFuel of [0.5, 1.3]) for (const tankFuel of [0.5, 1.3]) for (const payload of [0, 30]) for (const engineOut of [null, 60]) {
    const m = run2({ airC: -10, shear: 2, srbThrust, srbFuel, tankFuel, payload, engineOut });
    assert.ok(m.outcome !== null, JSON.stringify({ srbThrust, srbFuel, tankFuel, payload, engineOut }));
    for (const k of ["alt", "v", "q", "mach"]) assert.ok(Number.isFinite(m.last[k]), k);
  }
});
