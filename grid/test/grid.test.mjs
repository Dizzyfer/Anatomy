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

// ---- Mark II: bookkeeping, cloud, manual tie, battery, gas turbines ----
const run = (g, s) => g.advance(s);
const TRIP3 = (g) => g.tripMany(["C2-1", "C2-2", "C2-3"]);
test("contrib sums to the deficit once settled", () => {
  const g = makeGrid("evening"); run(g, 1); TRIP3(g); run(g, 60);
  const c = g.contrib();
  assert.ok(Math.abs(c.lostMW - 1993) < 1, String(c.lostMW));
  const cover = c.dampMW + c.govMW + c.regMW + c.battMW + c.shedMW;
  assert.ok(Math.abs(c.lostMW - cover) < 30, c.lostMW + " vs " + cover);
});
test("cloud ramps solar by 3 GW over 30 s at midday", () => {
  const g = makeGrid("midday"); run(g, 1);
  assert.equal(g.cloud(), true);
  run(g, 15); assert.ok(Math.abs(g.fleet.solarMW - 4500) < 2, String(g.fleet.solarMW));
  run(g, 15.1); assert.ok(Math.abs(g.fleet.solarMW - 3000) < 1e-6, String(g.fleet.solarMW));
  assert.ok(Math.abs(g.lostMW - 3000) < 1e-6);
  assert.ok(g.log.some((e) => e.kind === "cloud"));
  assert.equal(makeGrid("evening").cloud(), false);
});
test("manual tie logs tieManual, relay tie logs tie", () => {
  const g = makeGrid("evening"); g.loseTie();
  assert.ok(g.log.some((e) => e.kind === "tieManual") && !g.log.some((e) => e.kind === "tie"));
  assert.equal(g.lostMW, 1000);
  const h = makeGrid("evening"); h.setUfls(false); run(h, 1); h.tripMany(["C2-1", "C2-2", "C2-3"]); run(h, 8);
  assert.ok(h.log.some((e) => e.kind === "tie") && !h.log.some((e) => e.kind === "tieManual"));
});
test("battery output follows its taper and lets go as frequency recovers", () => {
  const g = makeGrid("evening"); g.setBatteries(true); run(g, 1); g.trip("C3-2"); run(g, 4);
  const C = GRIDC.BATT, want = () => C.MW * Math.max(0, Math.min(1, (C.fOff - g.f) / (C.fOff - C.f)));
  assert.ok(Math.abs(g.battMW - want()) < 25, g.battMW + " vs " + want() + " at " + g.f);
  run(g, 120);
  assert.ok(Math.abs(g.battMW - want()) < 25, g.battMW + " vs " + want() + " at " + g.f);
  assert.ok(g.battMW < C.MW - 50, "not stuck at full: " + g.battMW);
  assert.ok(g.battMWh < C.MWh);
  const h = makeGrid("evening"); h.setBatteries(true); h.battActive = true; h.battMW = 500; h.advance(1);
  assert.ok(h.battMW < 1e-6 && h.f > C.fOff, "nothing above 49.95 Hz: " + h.battMW);
});
test("battery stops when empty", () => {
  const g = makeGrid("evening"); g.setBatteries(true); run(g, 1); g.trip("C3-2"); run(g, 2);
  g.battMWh = 0.01; run(g, 1);
  assert.ok(g.battMW < 1e-6, String(g.battMW));
  assert.ok(g.log.some((e) => e.kind === "battEmpty"));
});
test("gas turbines add inertia only once synchronised", () => {
  const g = makeGrid("evening"); g.setUfls(false); run(g, 1); g.tripMany(["C2-1", "C2-2"]);
  let tg = null; for (let i = 0; i < 20000 && tg === null; i++) { g.step(1); const e = g.log.find((x) => x.kind === "gt"); if (e) tg = e.t; }
  assert.ok(tg !== null, "gas turbines started");
  const hs0 = g.inertiaGWs;
  run(g, GRIDC.GT.syncS - 5); assert.ok(Math.abs(g.inertiaGWs - hs0) < 1e-9, "no inertia before sync");
  run(g, 10); assert.ok(g.inertiaGWs > hs0 + 2.9, String(g.inertiaGWs - hs0));
});
test("tripMany reports 1,993 MW for three units", () => {
  const g = makeGrid("evening"); const mw = TRIP3(g);
  assert.ok(Math.abs(mw - 3 * 0.92 * 722) < 1e-6, String(mw));
  const e = g.log[g.log.length - 1]; assert.equal(e.kind, "tripMany"); assert.ok(Math.abs(e.mw - mw) < 1e-9);
  assert.equal(g.log.filter((x) => x.kind === "trip").length, 3);
});

// ---- Mark II: scheduled stage only while calm; Shed now ----
test("setStage refused after a trip", () => {
  const g = makeGrid("evening"); run(g, 1); g.trip("C3-2"); run(g, 5);
  assert.equal(g.calm(), false);
  assert.equal(g.setStage(8), false);
  assert.equal(g.scheduledMW, 0);
  let fmax = 0; for (let i = 0; i < 30; i++) { run(g, 1); fmax = Math.max(fmax, g.f); }
  assert.ok(fmax < 50.2, String(fmax));
  const h = makeGrid("evening"); assert.equal(h.calm(), true); assert.equal(h.setStage(2), true); assert.equal(h.scheduledMW, 2000);
});
test("shedNow capped at the MW lost", () => {
  const g = makeGrid("evening"); run(g, 1); g.trip("C3-2");
  let tot = 0; for (let i = 0; i < 10; i++) tot += g.shedNow();
  assert.ok(Math.abs(tot - 0.92 * 722) < 1, String(tot));
  assert.ok(Math.abs(g.manualShedMW - tot) < 1e-9);
  assert.equal(g.log.filter((e) => e.kind === "shed").length, 2);
  assert.equal(GRIDC.SHED_STEP, 500); assert.equal(GRIDC.OVERF_WARN, 50.5);
});
test("shed now early saves relays-off case D", () => {
  const g = makeGrid("evening"); g.setUfls(false); run(g, 3); g.tripMany(["C2-1", "C2-2", "C2-3"]); run(g, 1);
  g.shedNow(); g.shedNow(); g.shedNow();
  run(g, 60);
  assert.equal(g.dark, false); assert.ok(g.f > 49.5, String(g.f));
});
test("shed now does nothing in calm", () => {
  const g = makeGrid("evening"); assert.equal(g.shedNow(), 0); assert.equal(g.calm(), true);
});
