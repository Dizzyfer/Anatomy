// The sums: the Earth Impact Effects Program as coded here gives the numbers the page and the README quote.
import test from "node:test";
import assert from "node:assert/strict";
import { loadD } from "./load.mjs";

const L = loadD(["impact.js", "water.js"], ["impact", "makeHole", "waveLaw"]);
const within = (x, a, b, what) => assert.ok(x >= a && x <= b, (what || "") + " " + x + " not in [" + a + ", " + b + "]");
const STONE = 3000, IRON = 7900, BIND = 2.49e32, C = 299792458;
const hit = (L0, v, ang, rho, land = true, depth = 0) => L.impact({ L: L0, v, ang, rho, land, depth });

test("a metre of stone bursts about 50 km up and nothing reaches the ground", () => {
  const o = hit(1, 17000, 45, STONE); assert.equal(o.airburst, true); within(o.zBurst, 45e3, 55e3, "burst height"); assert.equal(o.Eg, 0);
});
test("Tunguska (60 m of stone, 15.3 km/s, 30°): bursts about 10 km up with about 9.5 megatons and digs no crater", () => {
  const o = hit(60, 15300, 30, STONE); assert.equal(o.airburst, true); within(o.zBurst, 8e3, 12e3, "burst"); within(o.mt, 9, 10, "Mt");
  within(o.rTimber, 6e3, 10e3, "timber houses down to"); within(o.rTrees, 2e3, 5e3, "nine trees in ten down to"); assert.ok(!o.crater);
});
test("Meteor Crater (50 m of iron, 12.8 km/s): reaches the ground near 11 km/s and digs a hole 1.2 to 1.7 km across", () => {
  const o = hit(50, 12800, 45, IRON); assert.equal(o.airburst, false); within(o.vG, 10e3, 11.5e3, "speed at the ground"); within(o.crater.Dfr, 1.2e3, 1.7e3, "crater");
});
test("Chelyabinsk (19 m, 19.2 km/s, 18°): about 475 kilotons bursting about 33 km up, too weak at the ground to break a window (the known miss)", () => {
  const o = hit(19, 19200, 18, STONE); within(o.mt, 0.4, 0.55, "Mt"); within(o.zBurst, 28e3, 38e3, "burst"); assert.equal(o.rGlass, 0);
});
test("Chicxulub (10 km at 20 km/s): a crater about 130 km across, fires to about 1,200 km, windows to about 5,000 km", () => {
  const o = hit(10e3, 20000, 60, STONE); within(o.crater.Dfr, 120e3, 140e3, "crater"); within(o.rFire, 1.1e6, 1.4e6, "fire"); within(o.rGlass, 4.5e6, 5.5e6, "glass"); assert.equal(o.fate, "extinction");
});
test("300 m of stone into a 3.7 km deep sea: a hole about 6.5 km across, waves about 50 m at 100 km and 5 m at 1,000 km, at about 190 km/h", () => {
  const s = hit(300, 17000, 45, STONE, false, 3682).sea; within(s.Dw, 6e3, 7e3, "hole");
  const w = L.waveLaw(L.makeHole(s.Dw, s.dw, s.depth)); within(w.at(100e3), 45, 65, "at 100 km"); within(w.at(1000e3), 4.5, 6.5, "at 1,000 km"); within(w.speed * 3.6, 170, 210, "km/h");
});
test("the Earth is hard to kill: 2,000 km boils the oceans, Mars-sized at 15 km/s melts the surface with about a fifth of what pulling it apart takes, 10 km at 0.99 c pulls it apart three times over", () => {
  assert.equal(hit(700e3, 17000, 45, STONE).fate, "extinction"); assert.equal(hit(2000e3, 17000, 45, STONE).fate, "boiled");
  const m = hit(6779e3, 15000, 45, STONE); assert.equal(m.fate, "melted"); within(m.E0 / BIND, 0.18, 0.25, "share of binding energy");
  const c = hit(10e3, 0.99 * C, 45, STONE); assert.equal(c.fate, "gone"); within(c.E0 / BIND, 3, 4, "times the binding energy");
});
test("every setting at its ends gives finite numbers", () => {
  for (const L0 of [0.5, 50, 1e4, 6.4e6]) for (const v of [11000, 72000, 0.99 * C]) for (const ang of [10, 90]) for (const rho of [600, STONE, IRON, 1050]) for (const land of [true, false]) {
    const o = hit(L0, v, ang, rho, land, 3682);
    for (const k of ["E0", "mt", "rFire", "rGlass", "rTimber", "rTrees", "every"]) assert.ok(Number.isFinite(o[k]), k + " " + JSON.stringify({ L0, v, ang, rho, land }));
  }
});
