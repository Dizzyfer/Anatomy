import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { GRIDC, makeIsland, ISLAND } = load(["fleet.js", "relays.js", "grid.js", "island.js"], ["GRIDC", "makeIsland", "ISLAND"]);
const toTowns = (I) => { while (I.phase !== "towns") { I.next(); I.step(400); } return I; };
const settle = (I, s) => { for (let i = 0; i < s / GRIDC.DT; i++) I.step(1); };

test("phases go in order and the clock only moves forward", () => {
  const I = makeIsland(), seen = [I.phase];
  let c = I.clockH;
  while (I.phase !== "towns") { I.next(); I.step(400); seen.push(I.phase); assert.ok(I.clockH >= c); c = I.clockH; }
  assert.deepEqual(seen, ["dark", "crank", "hydro", "line", "aux", "coal", "towns"]);
});

test("pickup RoCoF matches the swing equation", () => {
  const I = toTowns(makeIsland());
  settle(I, 30);
  const HS = I.H_S;
  I.step(1); const before = I.rocof; // what the island was already doing (the reset is still easing in)
  I.pickup(ISLAND.BLOCKS[0]);
  I.step(1);
  const want = -(ISLAND.BLOCKS[0] * 50) / (2 * HS);
  assert.ok(Math.abs((I.rocof - before) / want - 1) < 0.01, I.rocof - before + " vs " + want);
});

test("a block trips the island if and only if it drives f below 47.5 Hz, and retry goes back to hydro", () => {
  let tripsSeen = 0;
  for (const b of ISLAND.BLOCKS) {
    const I = toTowns(makeIsland());
    settle(I, 30);
    I.pickup(b);
    let nadir = 99;
    for (let i = 0; i < 20 / GRIDC.DT && !I.tripped; i++) { I.step(1); nadir = Math.min(nadir, I.f); }
    assert.equal(I.tripped, nadir < GRIDC.TRIP_LO, b + " MW: nadir " + nadir.toFixed(3));
    if (I.tripped) { tripsSeen++; I.retry(); assert.equal(I.phase, "hydro"); assert.equal(I.loadMW, 0); }
  }
  assert.ok(tripsSeen >= 1, "the biggest block is too big for a fresh island");
  assert.ok(tripsSeen < ISLAND.BLOCKS.length, "and a small one is fine");
});

test("done when the first town is back", () => {
  const I = toTowns(makeIsland());
  let guard = 0;
  while (I.restoredMW < ISLAND.TOWN_MW && guard++ < 200) { settle(I, 10); I.pickup(ISLAND.BLOCKS[0]); }
  settle(I, 60);
  assert.equal(I.phase, "done");
  assert.ok(Math.abs(I.restoredMW - ISLAND.TOWN_MW) <= ISLAND.BLOCKS[0]);
  assert.ok(I.f > 49 && I.f < 51, "held in the black start band: " + I.f);
});

test("once the first town is back, further pickups are refused", () => {
  const I = toTowns(makeIsland());
  for (let k = 0; k < 9; k++) { settle(I, 10); I.pickup(100); }
  assert.equal(I.restoredMW, ISLAND.TOWN_MW);
  assert.equal(I.pickup(100), false);
  assert.equal(I.restoredMW, ISLAND.TOWN_MW);
});
