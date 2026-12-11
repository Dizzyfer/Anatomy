import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const L = load(["models.js"], ["DIM", "coreParts", "srbParts", "padParts", "bangParts", "plumeParts"]);
// a stand-in for the engine's part constructors, enough to measure what gets built
const TAU = Math.PI * 2;
const circle = (cu, cv, r, n = 24) => Array.from({ length: n }, (_, i) => [cu + r * Math.cos((i / n) * TAU), cv + r * Math.sin((i / n) * TAU)]);
const prism = (ring, axis, w0, w1, col, o = {}) => ({ ring, axis, w0, w1, col, ...o });
const E = { prism, circle, box: (x0, x1, y0, y1, z0, z1, col, o) => prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], "z", z0, z1, col, o), cyl: (cx, cy, r, z0, z1, col, n, o) => prism(circle(cx, cy, r, n), "z", z0, z1, col, o),
  lathe: (profile, col, o = {}) => ({ lathe: profile, col, ...o }), tube: (pts, r, col, o = {}) => ({ tube: pts, r, col, ...o }), sphere: (c, r, col, o = {}) => ({ sphere: c, r, col, ...o }), tris: (list, col, o = {}) => ({ tris: list, col, ...o }), loft: (rings, col, o = {}) => ({ loft: rings, col, ...o }) };
const zTop = (p) => p.axis === "z" ? p.w1 : p.lathe ? Math.max(...p.lathe.map((q) => q[1])) + ((p.c && p.c[2]) || 0) : p.sphere ? p.sphere[2] + p.r : p.tube ? Math.max(...p.tube.map((q) => q[2])) : p.tris ? Math.max(...p.tris.flat().map((q) => q[2])) : p.loft ? Math.max(...p.loft.flat().map((q) => q[2])) : -1e9;
test("the stack stands about 56 m: the tank's nose tops it", () => {
  const all = [...L.coreParts(E, "dark"), ...L.srbParts(E, 1, "dark"), ...L.srbParts(E, -1, "dark")].filter(Boolean);
  const top = Math.max(...all.map(zTop)); assert.ok(top >= 55 && top <= 57.5, String(top));
  assert.ok(Math.abs(L.DIM.tank.top - L.DIM.tank.bottom - 46.9) < 0.05); assert.ok(Math.abs(L.DIM.srb.len - 45.5) < 0.05);
});
test("each booster carries its three field joints at the heights in DIM", () => {
  const p = L.srbParts(E, 1, "dark").filter((q) => q && q.joint);
  assert.deepEqual(p.map((q) => q.joint).sort((a, b) => a - b), L.DIM.srb.joints);
});
test("the pad has a tower taller than the stack", () => { const top = Math.max(...L.padParts(E, "dark").filter(Boolean).map(zTop)); assert.ok(top > 60, String(top)); });
test("the fireball is drawn for 12 s and then gone", () => {
  assert.ok(L.bangParts(E, [0, 0, 0], 0.5).length > 0); assert.ok(L.bangParts(E, [0, 0, 0], 6).length > 0); assert.equal(L.bangParts(E, [0, 0, 0], 12.5).length, 0);
});
test("plumes: the boosters' long and bright, the main engines' faint", () => { const p = L.plumeParts(E, { boosters: 1, mains: 1, q: 0 }); assert.ok(p.length >= 5); assert.equal(L.plumeParts(E, { boosters: 0, mains: 0 }).length, 0); });
