import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { PK, makePuck, muWater } = load(["steam.js", "puck.js"], ["PK", "makePuck", "muWater"]);
const dialled = (o) => Object.assign({ doseG: 18, grindUm: 300, tiltMm: 0, distribution: "good", basket: "precision18", screen: "precision", scaleMonths: 0, seed: 1 }, o || {});

test("water viscosity at 93 °C", () => assert.ok(Math.abs(muWater(93) - 3.0e-4) < 0.1e-4, String(muWater(93))));
test("a uniform bed matches Darcy's law within 2 %", () => {
  const p = makePuck(dialled({ ideal: true, noise: 0, rigid: true }));
  p.solve(9, 93);
  const K = p.K[0], A = Math.PI * PK.basketR * PK.basketR, L = p.heightMm[0] / 1000;
  const Q = ((K * A * 9e5) / (muWater(93) * L)) * 1e6;
  assert.ok(p.K.every((k) => Math.abs(k - K) / K < 1e-9), "uniform");
  assert.ok(Math.abs(p.Q - Q) / Q < 0.02, p.Q + " vs " + Q);
});
test("a fresh dialled bed passes 1.2 to 1.8 ml/s at 9 bar (it opens up as it extracts; the whole shot runs about 2 g/s)", () => {
  const p = makePuck(dialled()); p.solve(9, 93); console.log("dialled: " + p.Q.toFixed(2) + " ml/s, bed " + p.heightMm[20].toFixed(1) + " mm, K " + (p.K[400]).toExponential(2));
  assert.ok(p.Q > 1.2 && p.Q < 1.8, String(p.Q));
});
test("finer grind, lower flow", () => {
  let last = 0; for (const g of [200, 300, 400, 500, 600]) { const p = makePuck(dialled({ grindUm: g })); p.solve(9, 93); assert.ok(p.Q > last, g + ": " + p.Q); last = p.Q; }
});
test("a bigger dose makes a taller bed and less flow", () => {
  const a = makePuck(dialled({ doseG: 16, basket: "precision20" })), b = makePuck(dialled({ doseG: 20, basket: "precision20" }));
  a.solve(9, 93); b.solve(9, 93);
  assert.ok(b.heightMm[20] > a.heightMm[20] && b.Q < a.Q, a.Q + " vs " + b.Q);
});
test("a pressurised basket: over the pre-ground range, flow hardly depends on the grind", () => {
  const q = (g) => { const p = makePuck(dialled({ grindUm: g, basket: "pressurised" })); p.solve(9, 93); return p.Q; };
  const a = q(300), b = q(600); console.log("pressurised 300/600 um: " + a.toFixed(2) + " / " + b.toFixed(2)); assert.ok(Math.abs(a - b) / b < 0.25, a + " vs " + b);
  const plain = makePuck(dialled({ grindUm: 600 })); plain.solve(9, 93); assert.ok(b < plain.Q / 2, "the pinhole limits it");
});
test("one solve is fast (median under 4 ms, a quarter of a 60 fps frame)", () => {
  const p = makePuck(dialled()); const t = [];
  for (let i = 0; i < 200; i++) { const t0 = performance.now(); p.solve(9 + (i % 2) * 0.01, 93); t.push(performance.now() - t0); }
  t.sort((a, b) => a - b); assert.ok(t[100] < 4, "median " + t[100]);
});
test("cells and fields are the grid's size", () => {
  const p = makePuck(dialled()); p.solve(9, 93); const f = p.fields();
  assert.equal(p.cellCount, PK.NX * PK.NZ); for (const k of ["P", "speed", "extracted"]) assert.equal(f[k].length, p.cellCount);
});
