import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { makeFleet, makeLayout, makeParts } = load(["fleet.js", "layout.js", "models.js"], ["makeFleet", "makeLayout", "makeParts"]);
const L = makeLayout();

test("every fleet unit has a place", () => {
  const ids = new Set(L.stations.flatMap((s) => s.units.map((u) => u.id)));
  for (const u of makeFleet("evening").units) assert.ok(ids.has(u.id), u.id);
});

test("13 UFLS suburb groups and 8 scheduled groups exist", () => {
  const subs = L.towns.flatMap((t) => t.suburbs);
  for (let n = 1; n <= 13; n++) assert.ok(subs.some((s) => s.stage === n), "ufls " + n);
  for (let n = 1; n <= 8; n++) assert.ok(subs.some((s) => s.stage === "sched" + n), "sched " + n);
  assert.ok(subs.every((s) => s.blocks.length > 0));
});

test("station and town footprints do not overlap and sit on the plinth", () => {
  const P = L.plinth, boxes = [...L.stations.map((s) => [s.id, s.bb]), ...L.towns.map((t) => [t.id, t.bb])];
  for (const [id, b] of boxes) assert.ok(b[0] >= P[0] && b[1] <= P[1] && b[2] >= P[2] && b[3] <= P[3], id + " on the plinth");
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i][1], b = boxes[j][1];
    assert.ok(a[1] <= b[0] || b[1] <= a[0] || a[3] <= b[2] || b[3] <= a[2], boxes[i][0] + " overlaps " + boxes[j][0]);
  }
});

test("no part has NaN coordinates", () => {
  const stub = (name) => (...a) => ({ kind: name, a }), K = { box: stub("box"), cyl: stub("cyl"), prism: stub("prism"), lathe: stub("lathe"), tube: stub("tube"), sphere: stub("sphere"), circle: stub("circle"), tris: stub("tris") };
  const M = makeParts(L, K, "dark");
  const all = [...M.static(), ...L.stations.flatMap((s) => s.units.flatMap((u) => M.unitParts(u.id, true))), ...L.towns.flatMap((t) => t.suburbs.flatMap((s) => M.suburbParts(s.id, true)))];
  assert.ok(all.length > 100, "a scene: " + all.length);
  const bad = (v) => (Array.isArray(v) ? v.some(bad) : typeof v === "number" && !Number.isFinite(v));
  for (const p of all) assert.ok(!bad(p.a.filter((x) => typeof x !== "object" || Array.isArray(x))), p.kind + " " + JSON.stringify(p.a).slice(0, 120));
});
