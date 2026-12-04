// The shift: the continuous miner, shuttle car, feeder, belt, skip and blast face, run as a plain-script state machine.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./load.mjs";

const { buildNet, makeOps, defaultSwitches } = load(["net.js", "ops.js"], ["buildNet", "makeOps", "defaultSwitches"]);
const near = (a, b, t, what) => assert.ok(Math.abs(a - b) <= t, (what || "") + " " + a + " vs " + b);
const NET = buildNet();
const none = () => 0;
// step n times by h, calling f(result, time) after each
function run(O, secs, h, sw, gas, f) {
  let r = null;
  for (let t = h; t <= secs + 1e-9; t += h) { r = O.step(h, sw || defaultSwitches(), gas || none); if (f && f(r, t) === false) break; }
  return r;
}
const intakeFace = NET.segs.find((s) => s.kind === "face" && NET.nodes[s.b].kind === "face" && NET.nodes[s.b].p[1] === 0);
const returnFace = NET.segs.find((s) => s.kind === "face" && NET.nodes[s.b].kind === "face" && NET.nodes[s.b].p[1] !== 0);
const FACE_X = NET.nodes[intakeFace.b].p[0];

test("ops.js is LIVE-safe (no backticks, dollar-brace, backslashes)", () => {
  const t = readFileSync(new URL("../src/ops.js", import.meta.url), "utf8");
  assert.ok(!t.includes("`"), "backtick"); assert.ok(!t.includes("${"), "dollar-brace"); assert.ok(!t.includes(String.fromCharCode(92)), "backslash");
  assert.ok(!/^\s*(import|export)\b/m.test(t), "no import or export");
});

test("defaultSwitches: every switch at its safe value", () => {
  const sw = defaultSwitches();
  assert.equal(sw.fan, 1); assert.equal(sw.brattice, true); assert.equal(sw.monitor, "ok"); assert.equal(sw.drainage, true);
  assert.ok(sw.dust instanceof Float32Array); assert.equal(sw.dust.length, 8);
  for (const d of sw.dust) near(d, 0.85, 1e-6, "dust");
  assert.equal(sw.explosive, "P5"); assert.equal(sw.sandstone, false); assert.equal(sw.enclosure, false);
  assert.notEqual(defaultSwitches().dust, sw.dust, "a fresh array each time");
});

test("step returns the full shape, with emit and sources as arrays", () => {
  const O = makeOps(NET), r = O.step(0.1, defaultSwitches(), none);
  for (const k of ["tonnes", "cutting", "bolting"]) assert.ok(k in r, k);
  assert.equal(typeof r.miner.s, "number"); assert.equal(typeof r.shuttle.s, "number"); assert.equal(typeof r.shuttle.load, "number");
  assert.equal(r.blast, null);
  assert.ok(Array.isArray(r.emit)); assert.ok(Array.isArray(r.sources));
  assert.equal(O.tonnes, 0);
});

test("one cut yields 5.2 x 3.3 x 1.0 x 1.35 = 23.2 t", () => {
  const O = makeOps(NET);
  near(O.cutTonnes, 5.2 * 3.3 * 1.0 * 1.35, 1e-6, "cutTonnes");
  let r = run(O, 3600, 0.5, null, null, (r) => r.metres < 1);
  assert.equal(r.metres, 1, "the first cut finished within the hour");
  near(r.cut, 23.166, 0.01, "tonnes cut in the first cut");
});

test("the shuttle fills to 12 t in 36 s of cutting at 20 t/min, then trams out", () => {
  const O = makeOps(NET);
  let r = run(O, 35, 0.25);
  assert.equal(r.cutting, true); assert.equal(r.shuttle.phase, "load"); near(r.shuttle.load, 35 / 3, 0.01, "load at 35 s");
  r = run(O, 2, 0.25);
  assert.equal(r.shuttle.load, 12); assert.equal(r.shuttle.phase, "out"); assert.equal(r.cutting, false); assert.equal(r.miner.state, "wait");
});

test("in one sim hour with no gas the miner advances, coal reaches the top, and tonnes come in whole skips", () => {
  const O = makeOps(NET);
  const s0 = O.step(0, defaultSwitches(), none).miner.s;
  near(s0, FACE_X - 0.15, 1e-6, "miner starts with its drum at the face");
  let sMax = s0, states = new Set();
  const r = run(O, 3600, 1, null, null, (r) => { sMax = Math.max(sMax, r.miner.s); states.add(r.miner.state); });
  assert.ok(r.tonnes > 0, "tonnes out: " + r.tonnes);
  near(sMax, s0 + 1, 1e-6, "the miner sumps 1 m into the face");
  assert.ok(r.metres >= 2, "metres advanced: " + r.metres);
  assert.equal(r.tonnes % 12, 0, "skip loads of 12 t");
  for (const s of ["cut", "wait", "tram", "bolt"]) assert.ok(states.has(s), "saw the miner " + s);
  assert.equal(O.tonnes, r.tonnes);
});

test("nothing is lost: cut plus blasted equals hoisted plus everything on the way", () => {
  const O = makeOps(NET);
  run(O, 7200, 2, null, null, (r) => {
    const way = r.shuttle.load + r.feeder.bin + r.belt.tonnes + r.pocket + r.skip.load + r.drill.left;
    near(r.cut + r.blasted, r.tonnes + way, 1e-6, "balance");
  });
});

test("the belt carries coal at belt speed towards the shaft", () => {
  const O = makeOps(NET), v = O.P.beltV;
  let r = run(O, 600, 1, null, null, (r) => r.belt.parcels.length <= 10);
  assert.equal(r.belt.running, true);
  assert.ok(r.belt.parcels.length > 10, "lumps on the belt: " + r.belt.parcels.length);
  for (const q of r.belt.parcels) assert.ok(q.x <= O.P.tailX && q.x > O.P.headX && q.t > 0, "parcel on the belt");
  const before = new Map(r.belt.parcels.map((q) => [q.id, q.x]));
  r = O.step(1, defaultSwitches(), none);
  let matched = 0;
  for (const q of r.belt.parcels) if (before.has(q.id)) { near(before.get(q.id) - q.x, v, 1e-6, "parcel moved"); matched++; }
  assert.ok(matched > 10, "the same lumps, moved: " + matched);
});

test("a working monitor stops the miner at 1.25 % methane and lets it go below 1.0 %", () => {
  const O = makeOps(NET), sw = defaultSwitches();
  let g = 0;
  const gas = (c) => (c === O.minerCell() ? g : 0);
  let r = run(O, 10, 0.25, sw, gas);
  assert.equal(r.cutting, true);
  g = 0.0125; r = O.step(0.25, sw, gas);
  assert.equal(r.cutting, false); assert.equal(r.miner.state, "gas");
  const s = r.miner.s, load = r.shuttle.load;
  g = 0.011; r = run(O, 600, 0.25, sw, gas, (r) => { assert.equal(r.cutting, false); assert.equal(r.miner.state, "gas"); });
  assert.equal(r.miner.s, s, "the miner does not move while stopped"); assert.equal(r.shuttle.load, load);
  g = 0.0101; r = O.step(0.25, sw, gas); assert.equal(r.cutting, false);
  g = 0.0099; r = O.step(0.25, sw, gas); assert.equal(r.cutting, true, "cuts again below 1.0 %");
  assert.ok(r.miner.s > s);
});

test("methane somewhere else does not stop the miner", () => {
  const O = makeOps(NET), far = NET.cellAt(returnFace.id, 5);
  const r = run(O, 10, 0.25, null, (c) => (c === far ? 0.05 : 0));
  assert.equal(r.cutting, true);
});

test("with the monitor bypassed or its sensor covered, the miner keeps cutting in gas", () => {
  for (const m of ["bypassed", "covered"]) {
    const O = makeOps(NET), sw = defaultSwitches(); sw.monitor = m;
    let r = run(O, 10, 0.25, sw, () => 0.03);
    assert.equal(r.cutting, true, m);
    const s = r.miner.s; r = run(O, 5, 0.25, sw, () => 0.03);
    assert.equal(r.cutting, true, m); assert.ok(r.miner.s > s, m + ": still sumping");
  }
});

test("the blast face: drill 10, charge 5, fire, clear 15 min, 1.5 m a pull", () => {
  const O = makeOps(NET), sw = defaultSwitches();
  const fires = [];
  let r = run(O, 7200, 1, sw, null, (r, t) => { if (r.blast) fires.push([t, r.blast]); });
  assert.deepEqual(fires.map((f) => f[0]), [900, 2700, 4500, 6300]);
  assert.equal(fires[0][1].cell, NET.cellAt(returnFace.id, returnFace.len - 0.01), "fired at the return face");
  assert.equal(fires[0][1].explosive, "P5");
  assert.equal(r.blasts, 4); near(r.blastMetres, 6, 1e-9);
  near(r.blasted, 4 * 5.2 * 3.3 * 1.5 * 1.35, 1e-6, "blasted tonnes");
  const O2 = makeOps(NET), sw2 = defaultSwitches(); sw2.explosive = "quarry";
  r = run(O2, 900, 1, sw2); assert.deepEqual(r.blast, { cell: fires[0][1].cell, explosive: "quarry" });
  // the rig drills at the face and backs out before the shot
  const O3 = makeOps(NET); let atFire = null, drilling = null;
  run(O3, 900, 1, null, null, (r, t) => { if (t === 300) drilling = r.drill; if (r.blast) atFire = r.drill; });
  assert.equal(drilling.phase, "drill"); near(drilling.s, NET.nodes[returnFace.b].p[0] - 0.25, 1e-9, "rig at the face");
  assert.ok(atFire.s < drilling.s - 10, "rig backed off for the shot");
});

test("one big step is the same as many small ones", () => {
  const A = makeOps(NET), B = makeOps(NET), sw = defaultSwitches();
  A.step(3600, sw, none);
  for (let i = 0; i < 3600; i++) B.step(1, sw, none);
  const a = A.step(0, sw, none), b = B.step(0, sw, none);
  assert.equal(a.tonnes, b.tonnes); near(a.cut, b.cut, 1e-6); near(a.miner.s, b.miner.s, 1e-6); near(a.shuttle.s, b.shuttle.s, 1e-6);
});

test("reset zeroes tonnes and puts every machine back home", () => {
  const O = makeOps(NET), sw = defaultSwitches();
  const home = JSON.stringify(O.step(0, sw, none));
  run(O, 3000, 1);
  assert.ok(O.tonnes > 0);
  O.reset();
  assert.equal(O.tonnes, 0);
  assert.equal(JSON.stringify(O.step(0, sw, none)), home);
});
