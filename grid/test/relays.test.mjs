import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { GRIDC, makeRelays, makeGrid } = load(["fleet.js", "relays.js", "grid.js"], ["GRIDC", "makeRelays", "makeGrid"]);
const DT = 0.005;
// run a relay set through a frequency trace f(t) for T seconds; returns [[t, action]]
function drive(R, fOf, T) { const out = []; for (let t = DT; t <= T + 1e-9; t += DT) for (const a of R.update(fOf(t), DT)) out.push([+t.toFixed(3), a]); return out; }

test("stage 1 fires after 0.2 s below 49.2, once", () => {
  const ev = drive(makeRelays(GRIDC), () => 49.19, 2).filter((e) => e[1] === "ufls1");
  assert.equal(ev.length, 1);
  assert.ok(ev[0][0] >= 0.2 && ev[0][0] <= 0.21, "at " + ev[0][0]);
});

test("a dip shorter than 0.2 s does not fire", () => {
  const ev = drive(makeRelays(GRIDC), (t) => (t < 0.15 ? 49.1 : 49.9), 2);
  assert.deepEqual(ev.filter((e) => e[1].startsWith("ufls")), []);
});

test("all 13 settings, in order, at their frequencies", () => {
  const R = makeRelays(GRIDC), fOf = (t) => 50 - 0.1 * t; // 0.1 Hz/s down to 47.6
  const ev = drive(R, fOf, 24).filter((e) => e[1].startsWith("ufls"));
  assert.deepEqual(ev.map((e) => e[1]), GRIDC.UFLS.map((s, i) => "ufls" + (i + 1)));
  ev.forEach(([t, a], i) => { const fAt = fOf(t - 0.2); assert.ok(fAt <= GRIDC.UFLS[i].f + 0.001 && fAt > GRIDC.UFLS[i].f - 0.002, a + " crossed at " + fAt); });
});

test("tie 0.5 s at 49.0, pumps 10 s at 49.5, gas 20 s at 49.4", () => {
  const first = (R, f, a) => { const e = drive(R, () => f, 30).find((x) => x[1] === a); return e && e[0]; };
  assert.ok(Math.abs(first(makeRelays(GRIDC), 48.99, "tie") - 0.5) < 0.006);
  assert.ok(Math.abs(first(makeRelays(GRIDC), 49.49, "pumps") - 10) < 0.006);
  assert.ok(Math.abs(first(makeRelays(GRIDC), 49.39, "gt") - 20) < 0.006);
  assert.equal(first(makeRelays(GRIDC), 49.51, "pumps"), undefined);
});

test("disarmed UFLS fires nothing; re-armed mid-fall fires only what is below, after its delay", () => {
  const R = makeRelays(GRIDC);
  R.arm(false);
  assert.deepEqual(drive(R, () => 48.75, 3).filter((e) => e[1].startsWith("ufls")), []);
  R.arm(true);
  const ev = drive(R, () => 48.75, 3).filter((e) => e[1].startsWith("ufls"));
  assert.deepEqual(ev.map((e) => e[1]).sort(), ["ufls1", "ufls2", "ufls3", "ufls4", "ufls5", "ufls6"].sort());
  assert.ok(ev.every((e) => e[0] >= 0.2 && e[0] <= 0.21));
});

test("over-frequency trips after 0.2 s above 51.5", () => {
  const e = drive(makeRelays(GRIDC), () => 51.6, 1).find((x) => x[1] === "tripHi");
  assert.ok(e && e[0] >= 0.2 && e[0] <= 0.21);
});

// ---- the relays in the grid ----
test("UFLS sheds pre-event load", () => {
  const g = makeGrid("evening");
  g.tripBiggest(3); g.advance(60);
  assert.ok(g.stagesFired.length > 0, "something fired");
  const pct = g.stagesFired.reduce((s, n) => s + GRIDC.UFLS[n - 1].pct, 0);
  assert.ok(Math.abs(g.sheddedMW - (pct / 100) * 30000) < 1e-6, g.sheddedMW + " vs " + pct);
});

test("scheduled stage lowers demand by 1,000 MW per stage, clamped 0..8", () => {
  const g = makeGrid("evening"), b0 = g.base();
  g.setStage(3); assert.equal(g.scheduledMW, 3000); assert.equal(b0 - g.base(), 3000);
  g.setStage(12); assert.equal(g.scheduledMW, 8000);
  g.setStage(-2); assert.equal(g.scheduledMW, 0);
});

test("stage 8 plus UFLS does not run away", () => {
  const g = makeGrid("evening");
  g.setStage(8); g.tripBiggest(3);
  for (let i = 0; i < 24000; i++) { g.step(1); assert.ok(Number.isFinite(g.f)); if (!g.dark) assert.ok(g.f < 51.5, "f " + g.f); }
  assert.equal(g.dark, false, "set ahead of time, the margin is reserve: no blackout");
});

test("below 47.5 Hz everything trips", () => {
  const g = makeGrid("evening");
  g.setUfls(false); g.tripBiggest(4); g.advance(60);
  assert.equal(g.dark, true);
  assert.ok(g.log.some((e) => e.kind === "blackout"));
});

test("a scheduled stage is refused mid-event; hammering Shed now cannot shed more than was lost, and nothing runs away", () => {
  const g = makeGrid("evening");
  g.tripBiggest(1); g.advance(5); assert.equal(g.setStage(8), false);
  for (let k = 0; k < 20; k++) g.shedNow();
  let fmax = 0;
  for (let i = 0; i < 24000; i++) { g.step(1); assert.ok(Number.isFinite(g.f)); fmax = Math.max(fmax, g.f); }
  assert.ok(fmax < 53, "max " + fmax);
  assert.ok(g.dark || g.f < 51.5);
});

test("trips during a blackout are ignored", () => {
  const g = makeGrid("evening");
  g.setUfls(false); g.tripBiggest(4); g.advance(60);
  assert.equal(g.trip("C1-1"), false);
  g.tripBiggest(3); g.loseTie(); g.advance(1);
  assert.equal(g.dark, true); assert.ok(Number.isFinite(g.f));
});

test("batteries and the interconnector change the balance", () => {
  const a = makeGrid("evening"), b = makeGrid("evening");
  b.setBatteries(true);
  for (const g of [a, b]) { g.tripBiggest(3); g.advance(20); }
  assert.ok(b.sheddedMW < a.sheddedMW || b.f > a.f, "batteries help");
  const c = makeGrid("evening"); c.loseTie(); assert.equal(c.fleet.importMW, 0);
});
