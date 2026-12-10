import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { makeLayout, makeRestore, ISLAND } = load(["fleet.js", "relays.js", "grid.js", "island.js", "layout.js", "restore.js"], ["makeLayout", "makeRestore", "ISLAND"]);
const L = makeLayout(), R = makeRestore(L);
const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
const S = (id) => L.stations.find((s) => s.id === id), T = (id) => L.towns.find((t) => t.id === id);

test("path starts at P, passes T4 and ends at C4", () => {
  const P = R.pathSegs;
  assert.ok(P.length >= 3, String(P.length));
  assert.ok(near(P[0][0], [S("P").x, S("P").y]));
  assert.ok(near(P[P.length - 1][1], [S("C4").x, S("C4").y]));
  assert.ok(P.some((s) => near(s[1], [T("T4").x, T("T4").y])));
  for (let i = 1; i < P.length; i++) assert.ok(near(P[i - 1][1], P[i][0]), "joined at " + i);
  assert.equal(R.pathLit(0), 0); assert.equal(R.pathLit(1), P.length); assert.ok(R.pathLit(0.5) > 0 && R.pathLit(0.5) < P.length);
});
test("t4Order covers every T4 house once, centre suburb first", () => {
  const t4 = T("T4"), all = t4.suburbs.reduce((s, sb) => s + sb.blocks.length, 0);
  assert.equal(R.t4Order.length, all);
  assert.equal(new Set(R.t4Order.map(([id, k]) => id + "/" + k)).size, all);
  const centre = t4.suburbs.find((sb) => sb.stage === 0);
  assert.ok(R.t4Order.slice(0, centre.blocks.length).every(([id]) => id === centre.id));
});
test("housesLit maps 0 and 900 MW to none and all", () => {
  assert.equal(R.housesLit(0), 0); assert.equal(R.housesLit(ISLAND.TOWN_MW), R.t4Order.length);
  assert.ok(R.housesLit(450) > 0 && R.housesLit(450) < R.t4Order.length);
});
test("wave lights P first and everything by u = 1", () => {
  assert.equal(R.waveOrder[0].id, "P");
  const all = L.stations.length + L.towns.length;
  assert.equal(R.waveOrder.length, all);
  assert.equal(R.waveAt(1).size, all);
  assert.ok(R.waveAt(0).has("P"));
  assert.ok(R.waveAt(0.01).size < all);
});
test("wave order is monotone in d", () => {
  for (let i = 1; i < R.waveOrder.length; i++) assert.ok(R.waveOrder[i].d >= R.waveOrder[i - 1].d);
});
