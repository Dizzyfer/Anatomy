import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { GRIDC, makeFleet } = load(["fleet.js"], ["GRIDC", "makeFleet"]);
const gen = (F) => F.units.filter((u) => u.online).reduce((s, u) => s + u.P, 0);
const coalOn = (F) => F.units.filter((u) => u.online && u.kind === "coal").length;

test("evening dispatch balances", () => {
  const F = makeFleet("evening");
  assert.equal(F.loadMW, 30000);
  assert.equal(F.solarMW, 0);
  assert.ok(Math.abs(gen(F) + F.windMW + F.solarMW + F.importMW - F.loadMW) < 1);
});

test("midday dispatch balances and has less coal", () => {
  const F = makeFleet("midday"), Ev = makeFleet("evening");
  assert.equal(F.loadMW, 26000);
  assert.equal(F.pumpMW, 1000);
  assert.ok(Math.abs(gen(F) + F.windMW + F.solarMW + F.importMW - F.loadMW) < 1);
  assert.ok(coalOn(F) < coalOn(Ev), coalOn(F) + " < " + coalOn(Ev));
  assert.ok(F.units.filter((u) => u.kind === "pumped").every((u) => !u.online), "pumped storage is pumping, not generating");
});

test("every online thermal unit is at 92 %, bar the last committed", () => {
  for (const sc of ["evening", "midday"]) {
    const on = makeFleet(sc).units.filter((u) => u.online);
    const off = on.filter((u) => Math.abs(u.P - 0.92 * u.S) > 1e-6);
    assert.ok(off.length <= 1, sc);
    for (const u of off) assert.ok(u.P >= 0.4 * u.S && u.P <= 0.92 * u.S, sc + " " + u.id + " " + u.P);
  }
});

test("unit sizes and inertia constants", () => {
  const F = makeFleet("evening"), by = (k) => F.units.filter((u) => u.kind === k);
  assert.equal(by("coal").length, 36); assert.ok(by("coal").every((u) => u.S === 722 && u.H === 3.5));
  assert.equal(by("nuclear").length, 2); assert.ok(by("nuclear").every((u) => u.S === 920 && u.H === 4.0));
  assert.equal(by("pumped").length, 4); assert.ok(by("pumped").every((u) => u.S === 333 && u.H === 2.5 && u.black));
  assert.equal(by("gas").length, 4); assert.ok(by("gas").every((u) => u.S === 150 && u.H === 5 && !u.online));
  assert.equal(F.windMW, 3000); assert.equal(F.importMW, 1000);
  assert.equal(makeFleet("midday").solarMW, 6000);
});

test("the grid code numbers are as cited", () => {
  assert.deepEqual(GRIDC.UFLS.map((s) => s.f), [49.2, 49.15, 49.1, 49.05, 49.0, 48.8, 48.7, 48.5, 48.4, 48.2, 48.1, 47.9, 47.8]);
  assert.deepEqual(GRIDC.UFLS.map((s) => s.pct), [2, 2, 2, 2, 2, 5, 5, 5, 5, 5, 5, 5, 5]);
  assert.equal(GRIDC.UFLS_DELAY, 0.2);
  assert.deepEqual(GRIDC.TIE, { f: 49.0, t: 0.5 }); assert.deepEqual([GRIDC.PUMPS.f, GRIDC.PUMPS.t], [49.5, 10]); assert.deepEqual([GRIDC.GT.f, GRIDC.GT.t], [49.4, 20]);
  assert.deepEqual(GRIDC.RES_FAST, { evening: 650, midday: 850 });
  assert.equal(GRIDC.REG.MW, 545); assert.equal(GRIDC.DROOP, 0.04); assert.equal(GRIDC.DB_LO, 49.85); assert.equal(GRIDC.DB_HI, 50.15);
});

test("units are named by station only", () => {
  for (const u of makeFleet("evening").units) assert.match(u.id, /^(C[1-6]-[1-6]|N-[12]|P-[1-4]|G-[1-4])$/);
});

// ---- Mark II: day settings and commitment ----
const M2 = load(["fleet.js", "relays.js", "grid.js"], ["GRIDC", "makeFleet", "makeGrid", "DAYS", "fleetHeadroomMW"]);
const HS = (F) => F.units.filter((u) => u.online).reduce((s, u) => s + u.H * u.S, 0);
test("night commits fewer coal units than evening", () => {
  assert.equal(M2.DAYS.night.loadMW, 20000);
  assert.ok(coalOn(M2.makeFleet("night")) < 35, String(coalOn(M2.makeFleet("night"))));
  assert.equal(coalOn(M2.makeFleet("evening")), 35);
});
test("evening defaults unchanged", () => {
  const g = M2.makeGrid("evening");
  assert.ok(Math.abs(g.inertiaGWs - 99.1) < 0.1, String(g.inertiaGWs));
  assert.equal(g.fleet.day.fastMW, 650);
});
test("12 GW solar at midday commits fewer coal than 6 GW", () => {
  const a = M2.makeFleet("midday"), b = M2.makeFleet("midday", { solarMW: 12000 });
  assert.ok(coalOn(b) < coalOn(a), coalOn(b) + " < " + coalOn(a));
  assert.ok(HS(b) < HS(a));
  assert.ok(Math.abs(gen(b) + b.windMW + b.solarMW + b.importMW - b.loadMW - b.pumpMW + b.pumpMW) < 1);
});
test("demand 32 GW loads units above 92 % and headroom shrinks", () => {
  const F = M2.makeFleet("evening", { loadMW: 32000 }), E = M2.makeFleet("evening");
  assert.equal(F.short, 0);
  assert.ok(Math.max(...F.units.filter((u) => u.online).map((u) => u.P / u.S)) > 0.92 + 1e-9);
  assert.ok(M2.fleetHeadroomMW(F) < M2.fleetHeadroomMW(E));
  assert.ok(Math.abs(gen(F) + F.windMW + F.solarMW + F.importMW - F.loadMW) < 1);
});
test("demand beyond the fleet reports short > 0", () => {
  const F = M2.makeFleet("evening", { loadMW: 40000, windMW: 0, importMW: 0 });
  assert.ok(F.short > 0, String(F.short));
});
