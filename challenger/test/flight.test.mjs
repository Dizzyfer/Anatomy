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
