import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { GRIDC, makeIsland, ISLAND } = load(["fleet.js", "relays.js", "grid.js", "island.js"], ["GRIDC", "makeIsland", "ISLAND"]);
const toTowns = (I) => { let g = 0; while (I.phase !== "towns" && g++ < 500) { I.next(); I.step(400); } return I; };
const settle = (I, s) => { for (let i = 0; i < s / GRIDC.DT; i++) I.step(1); };

test("phases go in order and the clock only moves forward", () => {
  const I = makeIsland(), seen = [I.phase];
  let c = I.clockH;
  let g = 0;
  while (I.phase !== "towns" && g++ < 500) { I.next(); I.step(400); if (seen[seen.length - 1] !== I.phase) seen.push(I.phase); assert.ok(I.clockH >= c); c = I.clockH; }
  assert.deepEqual(seen, ["dark", "crank", "hydro", "line", "aux", "coal", "towns"]);
});

test("pickup RoCoF matches the swing equation", () => {
  const I = toTowns(makeIsland());
  settle(I, 30);
  const HS = I.H_S;
  I.step(1); const before = I.rocof; // what the island was already doing (the reset is still easing in)
  assert.equal(I.pickup(ISLAND.BLOCKS[0]), true);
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
  for (let k = 0; k < 9; k++) { settle(I, 30); I.pickup(100); }
  assert.equal(I.restoredMW, ISLAND.TOWN_MW);
  assert.equal(I.pickup(100), false);
  assert.equal(I.restoredMW, ISLAND.TOWN_MW);
});

// ---- Mark II: a damped leader, 50/100/300 blocks, gating, synchroniser, autoFinish ----
const pick = (MW) => { const I = toTowns(makeIsland()); settle(I, 30); assert.equal(I.pickup(MW), true, "offered and ready"); let lo = 99, hi = 0;
  for (let i = 0; i < 60 / GRIDC.DT && !I.tripped; i++) { I.step(1); lo = Math.min(lo, I.f); hi = Math.max(hi, I.f); } return { I, lo, hi }; };
test("blocks are 50, 100 and 300 MW", () => assert.deepEqual(ISLAND.BLOCKS, [50, 100, 300]));
test("50 MW holds 49 to 51", () => { const r = pick(50); assert.ok(r.lo > 49.0 && r.hi < 51.0, r.lo + " / " + r.hi); });
test("100 MW survives without overshooting past 50.2", () => { const r = pick(100); assert.equal(r.I.tripped, false); assert.ok(r.hi < 50.2, String(r.hi)); });
test("300 MW trips the island", () => assert.equal(pick(300).I.tripped, true));
test("no second pickup until settled", () => {
  const I = toTowns(makeIsland()); settle(I, 30);
  assert.equal(I.pickup(100), true); I.step(1); assert.equal(I.ready(), false); assert.equal(I.pickup(100), false);
  let g = 0; while (!I.ready() && g++ < 60 / GRIDC.DT) I.step(1);
  assert.equal(I.pickup(100), true);
});
test("offer hides blocks bigger than what is left, keeps 300 while 300 remains", () => {
  const I = toTowns(makeIsland());
  I.restoredMW = 850; assert.deepEqual(I.offer(), [50]);
  I.restoredMW = 600; assert.deepEqual(I.offer(), [50, 100, 300]);
  I.restoredMW = 650; assert.deepEqual(I.offer(), [50, 100]);
});
test("autoFinish reaches done without tripping", () => { const I = toTowns(makeIsland()); assert.equal(I.autoFinish(600), true); assert.equal(I.tripped, false); assert.equal(I.restoredMW, ISLAND.TOWN_MW); });
test("a tripped island never reads done", () => {
  const I = toTowns(makeIsland()); settle(I, 30); I.restoredMW = 600; I.pickup(300); settle(I, 30);
  assert.equal(I.tripped, true); assert.notEqual(I.phase, "done");
});
test("aux loads start one after another, each once settled, inside the band", () => {
  const I = makeIsland(); let g = 0; while (I.phase !== "aux" && g++ < 50) { I.next(); if (I.phase !== "aux") I.step(400); }
  I.step(1); assert.equal(I.next(), false, "cannot leave aux until all are in");
  const steps = [I.loadMW]; let last = I.loadMW, lo = 99; for (let i = 0; i < 90 / GRIDC.DT && !I.auxDone; i++) { I.step(1); lo = Math.min(lo, I.f); if (I.loadMW !== last) { assert.ok(Math.abs(I.f - 50) < ISLAND.READY.df, "only once settled"); steps.push(I.loadMW - last); last = I.loadMW; } }
  for (let i = 0; i < 30 / GRIDC.DT; i++) { I.step(1); lo = Math.min(lo, I.f); }
  assert.deepEqual(steps, ISLAND.AUX); assert.equal(I.auxDone, true);
  assert.ok(lo > 49.0, "the auxiliaries keep the island in the 49 to 51 Hz band: " + lo);
});
test("breaker closes only near zero slip and angle, and the coal unit joins only then", () => {
  const I = makeIsland(); let g = 0; while (I.phase !== "coal" && g++ < 50) { I.next(); I.step(400); }
  assert.equal(I.units.length, 1); assert.equal(I.next(), false);
  let s = null; for (let i = 0; i < 30 / GRIDC.DT && !(I.sync && I.sync.closed); i++) { I.step(1); if (I.sync) s = { ...I.sync }; }
  assert.ok(I.boiler >= ISLAND.BOILER_S, "the boiler is fired first");
  assert.equal(I.sync.closed, true); assert.ok(s.slipHz < 0.1 && Math.abs(s.angle) < 10, JSON.stringify(s));
  assert.equal(I.units.length, 2); assert.equal(I.next(), true); assert.equal(I.phase, "towns");
});
