import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { MC, makeMachine, hf, tsatC, absMPa } = load(["steam.js", "machine.js"], ["MC", "makeMachine", "hf", "tsatC", "absMPa"]);
const run = (m, s, dt = 0.05, each) => { for (let t = 0; t < s; t += dt) { m.step(dt); if (each) each(m, t); } };
const warm = () => { const m = makeMachine(); m.boiler.T = 122; m.boiler.elementC = 125; return m; };

test("a cold start takes the time the energy balance says (boiler alone)", () => {
  const ua = MC.HX.UA; MC.HX.UA = 0; // the heat exchanger off, so this is the boiler alone
  const m = makeMachine(); let tReady = null;
  run(m, 1800, 0.1, (mm, t) => { if (tReady === null && mm.boiler.Pbarg >= MC.BOILER.pstat[0]) tReady = t; });
  const B = MC.BOILER, T1 = tsatC(absMPa(B.pstat[0])), kg = m.boiler.waterKg;
  const need = kg * (hf(T1) - hf(20)) * 1000 + B.cuKg * 385 * (T1 - 20), loss = B.lossWperK * (T1 - 20) / 2, hand = need / (B.W - loss);
  console.log("cold start to " + B.pstat[0] + " barg: " + (tReady / 60).toFixed(1) + " min (hand " + (hand / 60).toFixed(1) + ")");
  MC.HX.UA = ua;
  assert.ok(Math.abs(tReady - hand) / hand < 0.1, tReady + " vs " + hand);
});
test("the pressure switch holds 1.0 to 1.3 bar for 30 minutes", () => {
  const m = warm(); let lo = 9, hi = 0;
  run(m, 1800, 0.1, (mm, t) => { if (t > 120) { lo = Math.min(lo, mm.boiler.Pbarg); hi = Math.max(hi, mm.boiler.Pbarg); } });
  assert.ok(lo > 0.95 && hi < 1.35, lo + " to " + hi);
});
test("a jammed pressure switch: the safety valve lifts at 1.8 bar and holds it under 2.0", () => {
  const m = warm(); m.jam.pstat = true; let lift = null, hi = 0;
  run(m, 1200, 0.05, (mm) => { if (lift === null && mm.boiler.safetyOpen) lift = mm.boiler.Pbarg; hi = Math.max(hi, mm.boiler.Pbarg); });
  assert.ok(Math.abs(lift - MC.BOILER.safety) < 0.05, String(lift)); assert.ok(hi < 2.0, String(hi));
  assert.ok(m.boiler.waterKg < MC.BOILER.fillL * 0.95, "the valve is blowing steam: water falls");
});
test("with the pressure switch jammed and the safety valve plugged, the element's safety thermostat still stops it", () => {
  const m = warm(); m.jam.pstat = true; m.jam.safety = true; let hi = 0;
  run(m, 3600, 0.05, (mm) => { hi = Math.max(hi, mm.boiler.Pbarg); });
  assert.equal(m.boiler.burst, false); assert.ok(m.boiler.cutout, "cutout tripped");
  assert.ok(hi > 3 && hi < 5, "tops out at " + hi);
});
test("bridge the safety thermostat too: it bursts at its burst pressure, energy as the hand calculation", () => {
  const m = warm(); m.jam.pstat = true; m.jam.safety = true; m.jam.cutout = true; let at = null;
  run(m, 3600, 0.05, (mm) => { if (at === null && mm.boiler.burst) at = mm.boiler.burstAt; });
  assert.ok(m.boiler.burst, "burst");
  assert.ok(Math.abs(at - MC.BOILER.burst) < 0.1, String(at));
  const T = tsatC(absMPa(MC.BOILER.burst)), hand = m.boiler.burstKg * (hf(T) - hf(100)) * 1000;
  assert.ok(Math.abs(m.burstJ - hand) / hand < 0.05, m.burstJ + " vs " + hand);
  assert.equal(m.boiler.Pbarg, 0, "nothing left to hold pressure");
});
test("tank empty: no refill, the element is exposed, the cutout trips; bridged, the element fails", () => {
  const a = warm(); a.tankMl = 0; a.steamOpen = true; let cut = null, peak = 0;
  run(a, 1800, 0.05, (mm, t) => { peak = Math.max(peak, mm.boiler.elementC); if (cut === null && mm.boiler.cutout) cut = t; });
  assert.ok(a.boiler.exposed, "exposed"); assert.ok(cut !== null, "cutout tripped");
  assert.ok(peak >= MC.BOILER.cutoutC - 1 && peak < MC.BOILER.cutoutC + 15 && !a.boiler.elementBroken, "peak " + peak);
  const b = warm(); b.tankMl = 0; b.steamOpen = true; b.jam.cutout = true;
  run(b, 2400, 0.05);
  assert.ok(b.boiler.elementBroken, "element failed");
});
test("never NaN for steps up to 0.1 s", () => {
  for (const dt of [0.005, 0.05, 0.1]) {
    const m = makeMachine(); m.jam.pstat = true; m.jam.safety = true; m.jam.cutout = true;
    run(m, 4000, dt, (mm) => { for (const v of Object.values(mm.boiler)) if (typeof v === "number") assert.ok(Number.isFinite(v)); });
  }
});
