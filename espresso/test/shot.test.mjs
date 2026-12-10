import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const L = load(["steam.js", "machine.js", "puck.js", "shot.js", "tour.js"], ["TOUR", "runCase", "makeShot", "makeMachine", "makePuck", "tasteOf"]);
const { TOUR, runCase, tasteOf } = L;
const byId = (id) => runCase(TOUR.find((c) => c.id === id));
const log = (id, r) => console.log(id + ": " + JSON.stringify(r));

test("the taste rule of thumb", () => {
  assert.equal(tasteOf(17.9), "sour"); assert.equal(tasteOf(18), "balanced"); assert.equal(tasteOf(22), "balanced"); assert.equal(tasteOf(22.1), "bitter");
});
test("A, dialled: 36 g in 25 to 32 s, extraction 18 to 22 %, balanced", () => {
  const r = byId("A"); log("A", r);
  assert.ok(r.yieldG >= 35.9 && r.timeS > 25 && r.timeS < 32, String(r.timeS));
  assert.ok(r.eyPct >= 18 && r.eyPct <= 22, String(r.eyPct)); assert.equal(r.taste, "balanced"); assert.equal(r.channel, false);
  assert.ok(r.peakBar > 8.5 && r.peakBar < 9.5, String(r.peakBar));
  const gps = r.yieldG / (r.timeS - r.firstDropS); assert.ok(gps > 1.5 && gps < 2.5, "flow once dripping " + gps);
  assert.ok(r.firstDropS > 5 && r.firstDropS < 12, "first drops " + r.firstDropS);
});
test("B, too coarse: a gusher under 15 s, sour", () => { const r = byId("B"); log("B", r); assert.ok(r.timeS < 15, String(r.timeS)); assert.equal(r.taste, "sour"); });
test("C, too fine: a choke, bitter", () => {
  const r = byId("C"); log("C", r);
  assert.ok(r.timeS > 45 || r.yieldG < 20, r.timeS + " s, " + r.yieldG + " g"); assert.equal(r.taste, "bitter");
});
test("D, a tilted tamp with the bottomless portafilter: channelled", () => { const r = byId("D"); log("D", r); assert.equal(r.channel, true); assert.ok(r.channelRatio > 1.5); });
test("E, the boiler: the safety valve lifts at 1.8 bar, then with it plugged and the cutout bridged, it bursts", () => {
  const r = byId("E"); log("E", r);
  assert.ok(Math.abs(r.liftBar - 1.8) < 0.05, String(r.liftBar)); assert.ok(r.burst && Math.abs(r.burstBar - 10) < 0.1, String(r.burstBar)); assert.ok(r.burstJ > 1e5);
});
test("deterministic", () => { assert.deepEqual(byId("D"), byId("D")); });
