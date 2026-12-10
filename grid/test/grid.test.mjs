import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { GRIDC, makeGrid, swing } = load(["fleet.js", "relays.js", "grid.js"], ["GRIDC", "makeGrid", "swing"]);
const coal = (g) => g.fleet.units.find((u) => u.online && u.kind === "coal" && Math.abs(u.P - 0.92 * u.S) < 1e-6);

test("initial RoCoF matches the swing equation", () => {
  const g = makeGrid("evening");
  g.advance(1);
  assert.ok(Math.abs(g.f - 50) < 1e-9, "flat before the trip");
  const u = coal(g), P = u.P;
  g.trip(u.id);
  const H = g.inertiaGWs * 1000; // what is left spinning after the trip
  g.step(1);
  const want = (-P * 50) / (2 * H);
  assert.ok(Math.abs(g.rocof / want - 1) < 0.01, g.rocof + " vs " + want);
});

test("swing is the textbook step", () => {
  assert.ok(Math.abs(swing(100000, -1000, 50, 0.005) - (50 - (1000 * 50 * 0.005) / 200000)) < 1e-12);
});

test("steady state balances", () => {
  const g = makeGrid("evening");
  g.trip(coal(g).id);
  g.advance(120);
  assert.ok(Math.abs(g.genMW - g.loadMW) < 1, g.genMW + " vs " + g.loadMW);
  assert.ok(g.f < 50 && g.f > 49, "settled below 50: " + g.f);
});

test("governor saturates at the instantaneous reserve", () => {
  const g = makeGrid("evening");
  g.tripBiggest(3);
  let max = 0;
  for (let i = 0; i < 6000; i++) { g.step(1); max = Math.max(max, g.govMW); }
  assert.ok(max <= 650 + 1e-6, "gov " + max);
  assert.ok(max > 600, "and it gets there: " + max);
});

test("tripping everything is a clean blackout", () => {
  const g = makeGrid("evening");
  for (const u of g.fleet.units) g.trip(u.id);
  g.advance(5);
  assert.equal(g.dark, true);
  for (const k of ["f", "rocof", "inertiaGWs", "genMW", "loadMW"]) assert.ok(Number.isFinite(g[k]), k + " " + g[k]);
});

test("a long frame is capped", () => {
  const g = makeGrid("evening");
  const t0 = g.t;
  g.step(10000);
  assert.ok(Math.abs(g.t - t0 - GRIDC.MAXSTEPS * GRIDC.DT) < 1e-9, "ran " + (g.t - t0) / GRIDC.DT + " steps");
});

test("snapshot and restore replay exactly", () => {
  const g = makeGrid("evening");
  g.advance(2);
  const snap = g.snapshot();
  const run = () => { g.tripBiggest(2); const fs = []; for (let i = 0; i < 2000; i++) { g.step(1); fs.push(g.f); } return fs; };
  const a = run();
  g.restore(snap);
  const b = run();
  assert.deepEqual(a, b);
});
