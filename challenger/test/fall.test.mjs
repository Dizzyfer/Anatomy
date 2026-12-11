import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const L = load(["flight.js", "gertie.js", "fall.js"], ["FALL", "makeFall"]);
const drop = (o) => { const g = L.makeFall(o); let canopyAt = null, top = g.pos[2]; for (let i = 0; i < 2000 / 0.02 && !g.landed; i++) { g.step(0.02); top = Math.max(top, g.pos[2]); if (g.canopy && canopyAt === null) canopyAt = g.pos[2]; } return { g, canopyAt, top }; };
test("from 14 km at Mach 1.9 she comes down under her canopy, opened at or below 3 km, landing at 7 m/s or less", () => {
  const { g, canopyAt } = drop({ from: [0, 0, 14000], v0: [560, 0, 180] });
  console.log(JSON.stringify({ t: g.t, canopyAt, vLand: g.vLand, hat: g.hatOff }));
  assert.equal(g.landed, true); assert.ok(canopyAt <= 3000 + 1, String(canopyAt)); assert.ok(g.vLand <= 7, String(g.vLand)); assert.equal(g.hatOff, true);
});
test("from the pad's fireball she goes up first, then down", () => {
  const { g, top } = drop({ from: [0, 0, 400], v0: [0, 0, 30], kick: 60 });
  assert.ok(top > 500, String(top)); assert.equal(g.landed, true); assert.ok(g.vLand <= 7, String(g.vLand));
});
test("deterministic", () => { const a = drop({ from: [0, 0, 14000], v0: [560, 0, 180] }).g, b = drop({ from: [0, 0, 14000], v0: [560, 0, 180] }).g; assert.deepEqual([a.t, a.pos], [b.t, b.pos]); });
