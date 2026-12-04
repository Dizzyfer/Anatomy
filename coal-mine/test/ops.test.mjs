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

// ---- methane made by the shift (Task 5); every value is ours, labelled in ops.js ----
const total = (r, dt) => r.emit.reduce((a, e) => a + e.m3s * dt, 0);
const faceCell = (s) => NET.cellAt(s.id, s.len - 0.01);

test("cutting is reported if any substep cut, so it does not flicker at x100", () => {
  const O = makeOps(NET);
  const r = O.step(40, defaultSwitches(), none);   // the shuttle is full at 36 s, then the miner waits
  assert.equal(r.miner.state, "wait"); assert.equal(r.cutting, true);
  assert.equal(O.step(1, defaultSwitches(), none).cutting, false);
});

test("emissions: background at both faces, the cutting make at the drum, a burst at the shot", () => {
  const O = makeOps(NET), sw = defaultSwitches();
  let r = O.step(10, sw, none);
  const cells = new Map(r.emit.map((e) => [e.cell, e.m3s]));
  assert.ok(cells.get(faceCell(intakeFace)) > 0, "the miner face makes gas"); assert.ok(cells.get(faceCell(returnFace)) > 0, "the blast face too");
  for (const e of r.emit) assert.ok(e.m3s > 0 && Number.isInteger(e.cell));
  const bg = O.P.faceGas * 2;
  assert.ok(total(r, 10) > bg * 10 + 1e-9, "cutting adds to the background");
  // a quiet step (bolting) is background only
  let quiet = null;
  run(O, 3600, 1, sw, none, (r) => { if (r.miner.state === "bolt" && r.drill.phase === "drill") { quiet = r; return false; } });
  near(total(quiet, 1), bg, 1e-9, "background only while bolting and drilling");
  // the shot: more gas from the blast face for a while
  const B = makeOps(NET); let after = null;
  run(B, 960, 1, sw, none, (r, t) => { if (t === 930) after = r; });
  const rf = after.emit.find((e) => e.cell === faceCell(returnFace));
  assert.ok(rf.m3s > O.P.faceGas + 1e-9, "burst after the shot: " + rf.m3s);
  assert.deepEqual(O.step(0, sw, none).emit, [], "no time, no gas");
});

test("the gas made does not depend on the time speed, and drainage takes its share of the cutting make", () => {
  const sum = (sw, h) => { const O = makeOps(NET); let m = 0, r = null; for (let t = 0; t < 7200; t += h) { r = O.step(h, sw, none); m += total(r, h); } return { m, cut: r.cut, blasts: r.blasts }; };
  const on = sum(defaultSwitches(), 0.25), on100 = sum(defaultSwitches(), 10);
  near(on100.m, on.m, 1e-6 * on.m, "x100 steps make the same gas");
  const off = defaultSwitches(); off.drainage = false;
  const o = sum(off, 10), P = makeOps(NET).P;
  near(o.m - on.m, on.cut * P.cutGas * P.drain, 1e-6 * o.m, "drainage on captures drain x the cutting make");
});

test("belt parcels come back as a copy: changing them does not touch the shift", () => {
  const O = makeOps(NET), sw = defaultSwitches();
  let r = run(O, 600, 1, sw, none, (r) => r.belt.parcels.length <= 10);
  const keep = r.belt.parcels.map((q) => q.x);
  const r2 = O.step(1, sw, none);
  assert.deepEqual(r.belt.parcels.map((q) => q.x), keep, "an old result does not move");
  r2.belt.parcels[0].x = -999; r2.belt.parcels.length = 0;
  const r3 = O.step(1, sw, none);
  assert.ok(r3.belt.parcels.length > 10 && r3.belt.parcels.every((q) => q.x > 0));
});

// ---- ignition sources (Task 7): OPS.step returns sources [{ cell, kind }] when a real source meets gas in range ----
const kinds = (r) => r.sources.map((s) => s.kind);
test("sandstone: the picks strike sparks only while the miner cuts, and they light gas only between 4.4% and 17%", () => {
  for (const [g, want] of [[0.03, false], [0.05, true], [0.16, true], [0.18, false]]) {
    const O = makeOps(NET), sw = defaultSwitches(); sw.sandstone = true; sw.monitor = "bypassed";
    const r = O.step(5, sw, () => g);
    assert.equal(r.cutting, true);
    assert.equal(kinds(r).includes("sandstone"), want, "at " + g);
    if (want) assert.equal(r.sources.find((s) => s.kind === "sandstone").cell, NET.cellAt(intakeFace.id, intakeFace.len - 0.01), "at the drum");
  }
  const O = makeOps(NET), sw = defaultSwitches(); sw.sandstone = false; sw.monitor = "bypassed";
  assert.deepEqual(O.step(5, sw, () => 0.095).sources, [], "no sandstone, no sparks");
  // bolting (not cutting): no sparks
  const O2 = makeOps(NET), sw2 = defaultSwitches(); sw2.sandstone = true;
  let r = null; run(O2, 3600, 1, sw2, none, (x) => { if (x.miner.state === "bolt") { r = x; return false; } });
  assert.deepEqual(O2.step(1, sw2, () => 0.095).sources.filter((s) => s.kind === "sandstone"), [], "bolting does not spark");
  void r;
});

test("damaged enclosure: lights gas in range at the miner; quarry explosive lights gas in range or lifted dust at the shot", () => {
  const O = makeOps(NET), sw = defaultSwitches(); sw.enclosure = true; sw.monitor = "bypassed";   // (a working one would have tripped)
  assert.deepEqual(O.step(1, sw, () => 0.02).sources, [], "2% does not burn");
  const r = O.step(1, sw, (c) => (c === O.minerCell() ? 0.08 : 0));
  assert.deepEqual(r.sources, [{ cell: O.minerCell(), kind: "enclosure" }]);
  // the shot
  const shot = (explosive, gas, dust) => { const Q = makeOps(NET), s = defaultSwitches(); s.explosive = explosive; let out = null; for (let t = 0; t < 1000 && !out; t++) { const x = Q.step(1, s, gas, dust); if (x.blast) out = x; } return kinds(out); };
  assert.ok(shot("quarry", () => 0.07).includes("shot"));
  assert.ok(!shot("quarry", () => 0.01).includes("shot"), "lean: no");
  assert.ok(shot("quarry", () => 0, () => true).includes("shot"), "lifted dust at the shot");
  assert.ok(!shot("P5", () => 0.07, () => true).includes("shot"), "P5: tested not to ignite");
});

test("a monitor trip latches: the miner stays stopped at least 60 s of sim time, even if the gas clears at once", () => {
  const O = makeOps(NET), sw = defaultSwitches();
  let g = 0;
  const gas = (c) => (c === O.minerCell() ? g : 0);
  run(O, 10, 0.25, sw, gas);
  g = 0.02; let r = O.step(0.25, sw, gas); assert.equal(r.miner.state, "gas");
  g = 0; let first = null;
  run(O, 120, 0.25, sw, gas, (x, t) => { if (first === null && x.miner.state !== "gas") first = t; });
  assert.ok(first !== null && first >= 59.5 && first <= 61, "back to work after " + first + " s");
  assert.equal(O.P.latch, 60);
});

test("a working monitor protects the miner: its trip cuts the power, so a slow build-up never reaches the damaged enclosure; covered or bypassed, it sparks", () => {
  for (const [monitor, want] of [["ok", 0], ["covered", 1], ["bypassed", 1]]) {
    const O = makeOps(NET), sw = defaultSwitches(); sw.enclosure = true; sw.monitor = monitor;
    let g = 0, n = 0, stoppedAtSpark = false;
    for (let t = 0; t < 600; t++) {
      g = Math.min(0.08, t * 0.0002);                  // 0.02% a second up to 8%: slow
      const r = O.step(1, sw, (c) => (c === O.minerCell() ? g : 0));
      for (const s of r.sources) if (s.kind === "enclosure") { n++; if (r.miner.state === "gas") stoppedAtSpark = true; }
      if (n) break;
    }
    assert.equal(n, want, monitor);
    assert.equal(stoppedAtSpark, false, "never sparks while the trip holds it stopped");
  }
  // gas jumping into range faster than the trip acts (one substep) still sparks: the monitor's response time
  const O = makeOps(NET), sw = defaultSwitches(); sw.enclosure = true;
  O.step(5, sw, () => 0.005);
  assert.deepEqual(O.step(1, sw, (c) => (c === O.minerCell() ? 0.08 : 0)).sources.map((s) => s.kind), ["enclosure"]);
});
