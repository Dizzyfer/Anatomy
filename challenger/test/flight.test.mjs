import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { FL, atmos, makeFlight } = load(["flight.js"], ["FL", "atmos", "makeFlight"]);
const within = (x, a, b, what) => assert.ok(x >= a && x <= b, (what || "") + " " + x + " not in [" + a + ", " + b + "]");
function fly(until) {
  const f = makeFlight(); const marks = { sep: null, meco: null, at73: null };
  for (let i = 0; i < 700 / 0.02 && f.t < until; i++) {
    const s = f.step(0.02);
    if (marks.at73 === null && s.t >= 73) marks.at73 = { ...s };
    if (marks.sep === null && s.phase === "core") marks.sep = { ...s };
    if (marks.meco === null && s.phase === "orbit") { marks.meco = { ...s }; break; }
  }
  return marks;
}
const M = fly(700);
test("the sky: sea-level air 1.225 kg/m3, thinner up high", () => { within(atmos(0).rho, 1.2, 1.25); within(atmos(14000).rho, 0.2, 0.25); within(atmos(0).a, 338, 342); });
test("liftoff: thrust to weight 1.4 to 1.6", () => { const f = makeFlight(); within(f.thrust(0) / (f.mass * 9.81), 1.4, 1.6); });
test("at 73 s: Mach 1.92 at 46,000 ft on the real flight (the model within a band)", () => { console.log("73 s: " + JSON.stringify(M.at73)); within(M.at73.mach, 1.75, 2.1, "mach"); within(M.at73.alt / 1000, 12.5, 15.5, "km"); });
test("the boosters burn out and drop at about 124 s, about 45 km up", () => { console.log("sep: " + JSON.stringify(M.sep)); within(M.sep.t, 120, 128, "t"); within(M.sep.alt / 1000, 40, 50, "km"); });
test("main-engine cutoff in orbit: about 8.5 min, 7.6 km/s or more, 100 to 130 km", () => { console.log("meco: " + JSON.stringify(M.meco)); within(M.meco.t, 490, 540, "t"); assert.ok(M.meco.v >= 7600, String(M.meco.v)); within(M.meco.alt / 1000, 100, 130, "km"); });
test("deterministic", () => { assert.deepEqual(fly(80).at73, M.at73); });
// ---- the toy's settings ----
function flyO(o, until = 900, during) {
  const f = makeFlight(o); let s = f.state(), maxAlt = 0;
  for (let i = 0; i < until / 0.02; i++) { if (during) during(f); s = f.step(0.02); maxAlt = Math.max(maxAlt, s.alt); if (s.phase === "orbit" || (s.phase === "coast" && s.alt <= 0)) break; }
  return { f, s, maxAlt };
}
test("default settings fly the same as no settings", () => { const a = flyO({}, 80).s, b = flyO({ srbThrust: 1, srbFuel: 1, tankFuel: 1, payload: 22 }, 80).s; assert.equal(a.alt, b.alt); });
test("70 % booster thrust with 130 % propellant everywhere: too heavy to lift, it sits on the pad roaring until it has burnt off enough", () => {
  const f = makeFlight({ srbThrust: 0.7, srbFuel: 1.3, tankFuel: 1.3 }); within(f.thrust(0) / (f.mass * 9.81), 0, 0.99, "T/W");
  const r = flyO({ srbThrust: 0.7, srbFuel: 1.3, tankFuel: 1.3 }, 90); within(r.f.liftAt, 30, 90, "lift-off at"); assert.equal(makeFlight().thrust(0) > 0, true);
  const n = flyO({}, 2); within(n.f.liftAt, 0, 1.5, "nominal lift-off");
});
test("half a tank: the main engines run dry short of orbit and it coasts back down", () => {
  const r = flyO({ tankFuel: 0.5 }); assert.equal(r.s.phase, "coast"); assert.ok(r.f.dryAt > 124 && r.f.dryAt < 500, String(r.f.dryAt)); assert.ok(r.s.v < Math.sqrt(FL.mu / r.s.r));
});
test("a main engine out at T+300 s: it still makes orbit, later", () => { const r = flyO({ engineOut: 300 }); assert.equal(r.s.phase, "orbit"); assert.ok(r.s.t > M.meco.t, r.s.t + " vs " + M.meco.t); });
test("more booster thrust burns out sooner and pushes the air load up", () => {
  const a = flyO({}, 130), b = flyO({ srbThrust: 1.2 }, 130);
  assert.ok(b.f.srbBurn < a.f.srbBurn - 15, b.f.srbBurn + " vs " + a.f.srbBurn); assert.ok(b.f.maxQ > a.f.maxQ, b.f.maxQ + " vs " + a.f.maxQ);
});
test("the throttle cap slows the climb; dropping the boosters at 60 s leaves the main engines alone", () => {
  const a = flyO({}, 40).s, b = flyO({}, 40, (f) => { f.throttleCap = 0.65 / 1.04; }).s; assert.ok(b.alt < a.alt);
  const r = flyO({}, 61, (f) => { if (f.t >= 60 && f.boosters) f.dropBoosters(); }); assert.equal(r.f.boosters, false); assert.equal(r.s.phase, "core");
});
test("downrange is measured over the turning ground: the stack goes straight up off the pad, not sideways at the Earth's spin", () => {
  const f = makeFlight(); let s; for (let i = 0; i < 250; i++) s = f.step(0.02);
  within(s.t, 4.99, 5.01); within(Math.abs(s.x), 0, 5, "downrange at 5 s (m)"); within(s.alt, 40, 100, "height at 5 s");
  const g = makeFlight({ srbThrust: 0.7, srbFuel: 1.3, tankFuel: 1.3 }); let h; for (let i = 0; i < 1000; i++) h = g.step(0.02);
  within(Math.abs(h.x), 0, 0.01, "held on the pad: downrange"); within(h.alt, -0.01, 0.01, "held on the pad: height");
  const m = flyO({}, 130).s; within(m.x, 30e3, 90e3, "downrange at separation (m)");
});
