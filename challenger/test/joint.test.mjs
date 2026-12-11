import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { JT, springback, gapAt, makeJoint } = load(["joint.js"], ["JT", "springback", "gapAt", "makeJoint"]);
const run = (o, T = 1) => { const j = makeJoint(o); let firstBlow = null; for (let t = 0; t < T; t += 0.002) { j.step(0.002, 0); if (j.blowby && firstBlow === null) firstBlow = j.t; } return { j, firstBlow }; };
const within = (x, a, b) => assert.ok(x >= a && x <= b, x + " not in [" + a + ", " + b + "]");

test("the rubber springs back as the commission's tests measured (0.036 in squeeze, 0.6 s)", () => {
  within(springback(75, 0.6), 0.018, 0.022); within(springback(30, 0.6), 0.008, 0.012); within(springback(22, 0.6), 0.0015, 0.0035);
  assert.ok(springback(75, 0.1) < springback(75, 0.6) && springback(10, 0.6) < springback(22, 0.6));
});
test("the gap opens to about 0.033 in at full pressure; the capture latch holds it to 0.005 in", () => {
  within(gapAt(0.6, false), 0.030, 0.036); assert.ok(gapAt(0.6, true) <= JT.captureGap + 1e-9); assert.equal(gapAt(0, false), 0);
});
test("a 75 °F joint seals: no blow-by", () => { const { j } = run({ jointF: 75 }); assert.equal(j.blowby, false); assert.equal(j.leak, 0); assert.equal(j.rings[0].seated, true); });
test("a 28 °F joint: the primary loses the gap and gas gets by before 0.7 s", () => { const { j, firstBlow } = run({ jointF: 28 }); assert.equal(j.blowby, true); assert.ok(firstBlow !== null && firstBlow < 0.7, String(firstBlow)); assert.ok(j.leak > 0); });
test("heaters (75 °F) with the capture latch: no blow-by", () => { const { j } = run({ jointF: 75, capture: true }); assert.equal(j.blowby, false); });
test("the third O-ring: a 28 °F joint still blows by the primary, but nothing leaks out", () => { const { j } = run({ jointF: 28, third: true }); assert.equal(j.blowby, true); assert.equal(j.leak, 0); });
