import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { makeLayout, pick } = load(["layout.js", "picking.js"], ["makeLayout", "pick"]);
const L = makeLayout();
const project = (p) => [400 + 10 * p[0], 300 - 10 * p[1] - 3 * (p[2] || 0)];
const at = (x, y, z = 0) => project([x, y, z]);

test("hits a coal unit lamp", () => {
  const u = L.stations.find((s) => s.id === "C2").units[3];
  const [sx, sy] = at(u.lamp[0], u.lamp[1], 0.3);
  assert.deepEqual(pick(L, project, sx + 3, sy - 2), { kind: "unit", id: "C2-4" });
});
test("hits a station off its lamps", () => {
  const s = L.stations.find((q) => q.id === "N");
  const [sx, sy] = at(s.x + 4, s.y + 3.5);
  assert.deepEqual(pick(L, project, sx, sy), { kind: "station", id: "N" });
});
test("hits a T1 suburb", () => {
  const t = L.towns.find((q) => q.id === "T1"), sb = t.suburbs.find((q) => q.stage === 6), b = sb.blocks[0];
  const [sx, sy] = at((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4]);
  assert.deepEqual(pick(L, project, sx, sy), { kind: "suburb", id: sb.id });
});
test("empty sea returns null", () => {
  const [sx, sy] = at(0, -27);
  assert.equal(pick(L, project, sx, sy), null);
});
