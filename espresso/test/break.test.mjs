import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const L = load(["steam.js", "machine.js", "puck.js", "shot.js", "tour.js"], ["makeShot", "makePuck", "readyMachine", "PK", "HEADSPACE", "touchMm"]);
const { makeShot, makePuck, readyMachine } = L;
const base = { doseG: 18, grindUm: 300, distribution: "good", basket: "precision18", screen: "stock", seed: 1 };
const pull = (m, p, opts) => { const s = makeShot(m, p, Object.assign({ auto: true }, opts)); while (!s.done) s.step(0.05); return s; };
let warm; const ready = () => { if (!warm) warm = readyMachine({}, 2400, 5); return JSON.parse(JSON.stringify(warm, (k, v) => (typeof v === "function" ? undefined : v))); };
const machine = () => Object.assign(readyMachine({}, 0, 0), ready());

test("jammed over-pressure valve, vibration pump, 200 µm: the pump pushes to 13 to 15 bar but the flow barely rises", () => {
  const a = pull(machine(), makePuck(Object.assign({}, base, { grindUm: 200 }))).result;
  const m = machine(); m.jam.opv = true;
  const b = pull(m, makePuck(Object.assign({}, base, { grindUm: 200 }))).result;
  const flow = (r) => r.yieldG / (r.timeS - r.firstDropS);
  console.log("9 bar: " + JSON.stringify(a) + "\njammed: " + JSON.stringify(b));
  assert.ok(b.peakBar > 13 && b.peakBar < 15, String(b.peakBar));
  assert.ok(flow(b) < 1.35 * flow(a), flow(a) + " vs " + flow(b));
});
test("22 g in an 18 g basket touches the screen and channels; 18 g leaves headspace", () => {
  assert.ok(L.touchMm(makePuck(base)) <= 0); assert.ok(L.touchMm(makePuck(Object.assign({}, base, { doseG: 20 }))) <= 0);
  const p = makePuck(Object.assign({}, base, { doseG: 22 })); assert.ok(L.touchMm(p) > 0 && p.touching);
  const r = pull(machine(), p, { targetG: 44 }).result; console.log("22 g: " + JSON.stringify(r));
  assert.equal(r.channel, true);
});
test("scale after 24 months: 30 to 60 % of the screen's holes blocked, and it channels", () => {
  const p = makePuck(Object.assign({}, base, { scaleMonths: 24 }));
  assert.ok(p.screenBlocked >= 0.3 && p.screenBlocked <= 0.6, String(p.screenBlocked));
  const m = machine(); m.scaleMonths = 24;
  const r = pull(m, p).result; console.log("scaled: " + JSON.stringify(r)); assert.equal(r.channel, true);
});
test("a sneeze only with the relief valve jammed: pulling the portafilter after a shot", () => {
  for (const jam of [false, true]) {
    const m = machine(); m.jam.vent = jam;
    const s = pull(m, makePuck(base));
    for (let t = 0; t < 2; t += 0.05) s.step(0.05);
    const out = s.pullPortafilter(); console.log("vent jammed " + jam + ": " + JSON.stringify(out));
    assert.equal(out.ok, true);
    if (jam) { assert.ok(out.sneeze && out.sneeze.J > 1, JSON.stringify(out)); } else assert.equal(out.sneeze, null);
  }
});
test("parts locked while the lever is up", () => {
  const m = machine(); const s = makeShot(m, makePuck(base));
  m.lever = "brew"; s.step(0.05);
  assert.equal(s.setPart("grindUm", 600), false); assert.equal(s.p.o.grindUm, 300);
  assert.equal(s.setPart("pump", "rotary"), false); assert.equal(m.pump, "vibe");
  assert.equal(s.pullPortafilter().ok, false);
  m.lever = "rest"; for (let t = 0; t < 1; t += 0.05) s.step(0.05);
  assert.equal(s.setPart("grindUm", 600), true); assert.equal(s.p.o.grindUm, 600);
  assert.equal(s.setPart("pump", "rotary"), true); assert.equal(m.pump, "rotary");
});
