// The mine's layout: lengths, sections, areas, connectivity, and the lookups the later stages lean on.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { makeLayout } = load(["layout.js"], ["makeLayout"]);
const L = makeLayout();
const kindLen = (kind) => L.segs.filter((s) => s.kind === kind).reduce((t, s) => t + s.len, 0);

test("the intake runs 400 m (within 20 m) from pit bottom to the face, and the return about as far", () => {
  const intake = kindLen("intake") + kindLen("heading"), ret = kindLen("return");
  assert.ok(Math.abs(intake - 400) <= 20, "intake " + intake);
  assert.ok(Math.abs(ret - 400) <= 20, "return " + ret);
  const face = L.cells[L.areas.face.cells.find((i) => L.segs[L.cells[i].seg].kind === "heading")];
  assert.ok(face, "the heading is in the face area");
});

test("both shafts are 200 m deep, 6 m across, in 2 m cells", () => {
  const shafts = L.segs.filter((s) => s.kind === "shaft");
  assert.equal(shafts.length, 2);
  for (const s of shafts) {
    assert.equal(s.len, 200, s.name);
    assert.equal(s.dx, 2, s.name);
    assert.ok(Math.abs(s.A0 - Math.PI * 9) < 1e-9, s.name + " A0 " + s.A0);
    assert.equal(Math.min(s.p0[2], s.p1[2]), -200);
    assert.equal(Math.max(s.p0[2], s.p1[2]), 0);
  }
  assert.deepEqual(shafts.map((s) => L.nodes[s.b].kind), ["collar", "collar"]);
});

test("roadway cells are 1 m with A0 = 5.5 x 3.2 = 17.6 m2", () => {
  const road = L.cells.filter((c) => L.segs[c.seg].kind !== "shaft");
  assert.ok(road.length > 900);
  for (const c of road) { assert.ok(Math.abs(c.A0 - 17.6) < 1e-9, "A0 " + c.A0); assert.ok(Math.abs(c.dx - 1) < 0.05, "dx " + c.dx); }
});

test("cut-throughs join the intake and return every 60 to 100 m", () => {
  const cuts = L.segs.filter((s) => s.kind === "cut").map((s) => s.p0[0]).sort((a, b) => a - b);
  assert.ok(cuts.length >= 4);
  for (let i = 1; i < cuts.length; i++) assert.ok(cuts[i] - cuts[i - 1] >= 60 && cuts[i] - cuts[i - 1] <= 100);
  for (const s of L.segs.filter((s) => s.kind === "cut")) assert.deepEqual([L.nodes[s.a].name[0], L.nodes[s.b].name[0]], ["i", "r"]);
});

test("every cell is in exactly one area, and the areas are the six cameras (the tour visits the first five)", () => {
  assert.deepEqual(Object.keys(L.areas).sort(), ["face", "haulage", "pitbottom", "sealed", "shaft", "surface"]);
  assert.deepEqual(L.order, ["surface", "shaft", "pitbottom", "haulage", "face"]);
  const seen = new Array(L.cells.length).fill(0);
  for (const [name, a] of Object.entries(L.areas)) {
    assert.ok(a.cells.length > 0, name + " has cells");
    for (const i of a.cells) { seen[i]++; assert.equal(L.cells[i].area, name); }
    const c = a.camera;
    assert.equal(c.target.length, 3); for (const v of [...c.target, c.dist, c.yaw, c.pitch]) assert.ok(Number.isFinite(v));
  }
  assert.ok(seen.every((n) => n === 1), "each cell counted once");
});

test("the network is connected, and each segment's cells run in order", () => {
  const reach = new Set([0]), stack = [0];
  while (stack.length) { const n = stack.pop(); for (const si of L.nodes[n].segs) { const s = L.segs[si]; for (const m of [s.a, s.b]) if (!reach.has(m)) { reach.add(m); stack.push(m); } } }
  assert.equal(reach.size, L.nodes.length);
  let next = 0;
  for (const s of L.segs) { assert.equal(s.cell0, next); assert.equal(s.cells.length, s.n); s.cells.forEach((i, k) => { assert.equal(i, s.cell0 + k); assert.equal(L.cells[i].seg, s.id); }); next += s.n; }
  assert.equal(next, L.cells.length);
});

test("cellAt finds every cell from its own centre, and nothing out in the rock", () => {
  L.cells.forEach((c, i) => assert.equal(L.cellAt(c.x, c.y, c.z), i, "cell " + i));
  assert.equal(L.cellAt(200, -15, -198.4), -1, "inside a pillar");
  assert.equal(L.cellAt(200, 0, -150), -1, "50 m up in the rock");
  assert.equal(L.cellAt(60, 40, 0), -1, "on the surface away from the collars");
  assert.ok(L.cellAt(L.points.face[0] - 0.5, 0, -199) >= 0, "just off the face");
});

test("named points, all inside the mine where they should be", () => {
  for (const k of ["gertie", "collarW", "collarF", "face", "feeder", "refuge"]) assert.equal(L.points[k].length, 3, k);
  const at = (k, dz = 1) => { const p = L.points[k]; return L.cellAt(p[0], p[1], p[2] + dz); };
  assert.equal(L.cells[at("gertie")].area, "pitbottom");
  assert.equal(L.cells[at("feeder")].area, "face");
  assert.equal(L.segs[L.cells[at("face")].seg].kind, "heading");
  assert.equal(L.cells[at("collarW", -1)].area, "surface");
});

test("blockage starts clear (but for the old workings' roof falls), takes a share of A0 and is held below 1", () => {
  assert.ok(L.cells.every((c, i) => L.blockage(i) === (c.area === "sealed" ? L.fallBase[i] : 0)));
  L.setBlock(10, 0.4); assert.equal(L.blockage(10), 0.4);
  L.setBlock(11, 1.5); assert.ok(L.blockage(11) < 1);
  L.setBlock(12, -1); assert.equal(L.blockage(12), 0);
  for (const bad of [NaN, Infinity, -Infinity, undefined, "x"]) { L.setBlock(13, bad); assert.equal(L.blockage(13), 0, "setBlock(" + String(bad) + ")"); }
  L.clearBlock(); assert.equal(L.blockage(10), 0);
  assert.ok(L.cells.every((c, i) => L.blockage(i) === L.fallBase[i]), "clearBlock goes back to the roof falls");
});

test("the old workings: a U of old entries off the inbye end of the return, 300-500 m, behind one seal at r5", () => {
  const old = L.segs.filter((s) => s.kind === "sealed"), len = old.reduce((t, s) => t + s.len, 0);
  assert.deepEqual(old.map((s) => s.name), ["oldA", "oldX", "oldB"]);
  assert.ok(len >= 300 && len <= 500, "length " + len);
  // every one a whole number of 2 m blast cells, so none sets a shorter time step
  for (const s of old) { assert.equal(s.len % 2, 0, s.name + " " + s.len); assert.ok(s.sealed); assert.ok(s.cells.every((i) => L.cells[i].area === "sealed")); }
  // they come after every other segment and cell (the rest of the mine keeps its numbering)
  assert.ok(old.every((s) => s.id >= L.segs.length - 3) && old[0].cell0 === 1105);
  // one seal, at r5, across the mouth of entry A, which is the side port there (the return and cut 5 run straight through)
  assert.equal(L.seals.length, 1);
  const sl = L.seals[0], r5 = L.nodes[sl.node];
  assert.equal(r5.name, "r5"); assert.equal(sl.rating, 827); assert.equal(L.segs[sl.seg].name, "oldA"); assert.ok(L.segs[sl.seg].port);
  assert.deepEqual(r5.segs.map((i) => L.segs[i].name), ["return5", "cut5", "oldA"]);
  // roof falls: in the old workings only, 0.3 to 0.6 of the section, 2 m long every 12 m
  const falls = L.cells.map((c, i) => i).filter((i) => L.fallBase[i] > 0);
  assert.ok(falls.length >= 40 && falls.every((i) => L.cells[i].area === "sealed" && L.fallBase[i] >= 0.3 && L.fallBase[i] <= 0.6), falls.length + " fall cells");
  // and without them the rest of the mine is the same, cell for cell
  const L0 = makeLayout({ sealed: false });
  assert.equal(L0.cells.length, 1105); assert.equal(L0.seals.length, 0); assert.ok(!L0.areas.sealed);
  L0.cells.forEach((c, i) => assert.deepEqual(c, L.cells[i]));
});
