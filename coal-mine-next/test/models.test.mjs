// The working mine's parts and duty cycle: masses and blocked areas, the blockage table following the machines as they
// move, the coal flow, and the hooks the shift (Task 3) and the wreckage (Task 5) will use.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { makeLayout, makeParts, makeAlive, MINE_SPEC, MINE_RUN, mineModels, mineDressing, surfacePlant } = load(["layout.js", "models.js"], ["makeLayout", "makeParts", "makeAlive", "MINE_SPEC", "MINE_RUN", "mineModels", "mineDressing", "surfacePlant"]);
const fresh = () => { const L = makeLayout(), P = makeParts(L), A = makeAlive(L, P); return { L, P, A }; };
// blockage the table should hold at cell i: every item standing in it, by its frontal area, over the cell's A0
// (on top of the old workings' roof falls, which are part of the rock)
// The flame's blockage ratio (L.turbBlockage) holds all of them; the flow area (L.blockage) only the static ones: a movable
// body (a machine, the carrier, a conveyance) is a drag sink, not a step in the flow area (Ruling 28)
const expected = (L, P, i, onlyStatic) => { let a = 0; for (const it of P.items.concat(P.breakables)) if (it.blockA && it.cells && it.cells.includes(i) && !(onlyStatic && it.movable)) a += it.blockA; return L.fallBase[i] + a / L.cells[i].A0; };
const both = (L, P, i) => Math.abs(L.turbBlockage(i) - expected(L, P, i)) < 1e-9 && Math.abs(L.blockage(i) - expected(L, P, i, true)) < 1e-9;

test("every vehicle has a mass, a cell, a world transform and a frontal area under 0.8 A0", () => {
  const { L, P } = fresh();
  const kinds = P.vehicles.map((v) => v.kind).sort();
  assert.deepEqual(kinds, ["bolter", "cage", "carrier", "miner", "shuttle", "shuttle", "skip", "skip", "supply"]);
  for (const v of P.vehicles) {
    assert.ok(v.mass > 0, v.id + " mass");
    assert.ok(v.cell >= 0, v.id + " cell " + v.cell);
    assert.equal(v.m.length, 12, v.id + " transform");
    assert.ok(v.m.every(Number.isFinite));
    assert.ok(typeof v.group === "string" && v.group.length, v.id + " group");
    const A0 = L.cells[v.cell].A0;
    assert.ok(v.blockA > 0 && v.blockA < 0.8 * A0, v.id + " blockA " + v.blockA + " of " + A0);
  }
  // the masses are the cited ones (README): miner 61.2 t, shuttle car 24.9 t, bolter 27.2 t
  assert.equal(P.byId.miner.mass, 61200); assert.equal(P.byId.car1.mass, 24900); assert.equal(P.byId.bolter.mass, 27200);
  assert.equal(MINE_SPEC.miner.mass, 61200);
});

test("blockage at a vehicle's cells is its blockA / A0 (plus whatever else stands there) in the flame's blockage ratio, none of it in the flow area (Ruling 28), and never reaches 0.8", () => {
  const { L, P, A } = fresh();
  let alone = 0;
  const check = () => {
    for (const v of P.vehicles) for (const i of v.cells) {
      assert.ok(both(L, P, i), v.id + " cell " + i + ": " + L.turbBlockage(i) + " vs " + expected(L, P, i) + ", flow area " + L.blockage(i) + " vs " + expected(L, P, i, true));
      const others = P.items.concat(P.breakables).filter((o) => o !== v && o.blockA && o.cells && o.cells.includes(i));
      if (!others.length) { assert.ok(Math.abs(L.turbBlockage(i) - v.blockA / L.cells[i].A0) < 1e-9 && L.blockage(i) === L.fallBase[i]); alone++; }
    }
    for (let i = 0; i < L.cells.length; i++) assert.ok(L.turbBlockage(i) < 0.8, "cell " + i + " blockage " + L.turbBlockage(i));
  };
  check();
  // run the duty cycle for three minutes: the cars, the miner, the bolter and the skips move, and the table follows
  const seenCells = new Set();
  for (let k = 0; k < 180 * 10; k++) { A.step(0.1); if (k % 25 === 0) { check(); for (const i of P.byId.car1.cells) seenCells.add(i); } }
  assert.ok(alone > 50, "plenty of cells hold a vehicle on its own (" + alone + ")");
  assert.ok(seenCells.size > 30, "car 1 has been through many cells (" + seenCells.size + ")");
  // cells a vehicle has left are cleared: everything the table holds is accounted for
  for (let i = 0; i < L.cells.length; i++) assert.ok(both(L, P, i), "cell " + i);
});

test("the belt structure blocks its share too, and applyBlock rebuilds the same table", () => {
  const { L, P } = fresh();
  const bay = P.breakables.find((b) => b.kind === "beltBay" && b.pos[0] > 100);
  for (const i of bay.cells) assert.ok(Math.abs(L.blockage(i) - bay.blockA / L.cells[i].A0) < 1e-9);
  const before = L.cells.map((_, i) => L.blockage(i));
  L.clearBlock(); P.applyBlock();
  L.cells.forEach((_, i) => assert.ok(Math.abs(L.blockage(i) - before[i]) < 1e-12));
});

test("the breakables: every kind, each with a place, a cell or an area, and a chunk", () => {
  const { L, P } = fresh();
  const kinds = new Set(P.breakables.map((b) => b.kind));
  for (const k of ["stopping", "beltBay", "rollers", "light", "cable", "ventTube", "mesh", "support", "seal"]) assert.ok(kinds.has(k), k);
  assert.equal(P.breakables.filter((b) => b.kind === "stopping").length, 4);
  // the seal: one, at the mouth of the old workings, rated 120 psi (827 kPa), 50 psi (345 kPa) when its inerting has lapsed
  const seals = P.breakables.filter((b) => b.kind === "seal");
  assert.equal(seals.length, 1); assert.equal(seals[0].kPa, 827); assert.equal(seals[0].lapsedKPa, 345); assert.equal(seals[0].sealId, L.seals[0].id);
  assert.equal(L.segs[L.cells[seals[0].cell].seg].name, "oldA");
  for (const b of P.breakables) { assert.ok(b.pos.every(Number.isFinite), b.id); assert.ok(b.area, b.id); assert.ok(b.chunk, b.id); assert.equal(b.broken, false); }
});

test("the duty cycle: the drum turns and the miner sumps, cars run face to feeder, the bolter's mast cycles, coal reaches the skip", () => {
  const { P, A } = fresh(), st = A.st;
  const x0 = P.byId.miner.m[9], drum0 = st.miner.drum;
  let sumpMax = 0, carX = [1e9, -1e9], mast = [1, 0], zA = [1e9, -1e9], fan0 = st.fan.ang, dumped = 0, loads = 0;
  const pocket0 = st.pocket, hoist0 = st.hoisted;
  for (let k = 0; k < 400 * 30; k++) { // 400 s on the real clock: the first full skip needs a car's coal metered out and belted
    A.step(1 / 30);
    sumpMax = Math.max(sumpMax, P.byId.miner.m[9] - x0);
    const cx = P.byId.car1.m[9]; carX = [Math.min(carX[0], cx), Math.max(carX[1], cx)];
    mast = [Math.min(mast[0], st.bolter.mast), Math.max(mast[1], st.bolter.mast)];
    zA = [Math.min(zA[0], st.winder.zA), Math.max(zA[1], st.winder.zA)];
    if (A.phase(st.cars[0]) === "dump") dumped++;
    if (A.phase(st.cars[0]) === "load") loads++;
  }
  assert.ok(st.miner.drum - drum0 > 2 * Math.PI * 50, "the drum turns");
  assert.ok(sumpMax > 0.6 && sumpMax < 0.8, "the miner sumps " + sumpMax.toFixed(2) + " m into the face");
  assert.ok(carX[1] > 385 && carX[0] < 371, "car 1 runs from the miner (" + carX[1].toFixed(1) + ") to the feeder (" + carX[0].toFixed(1) + ")");
  assert.ok(dumped > 0 && loads > 0);
  assert.ok(mast[0] < 0.01 && mast[1] > 0.99, "the bolter's mast goes up and down");
  assert.ok(zA[0] < P.zLoad + 0.01 && zA[1] > P.zDump - 0.01, "skip A winds the whole shaft");
  assert.ok(st.fan.ang > fan0 + 100, "the fan turns");
  assert.ok(st.hoisted > hoist0, "skips have carried coal up");
  assert.ok(st.belt.load.some((v) => v > 0), "coal on the belt");
  assert.ok(Number.isFinite(st.pocket) && st.pocket >= 0 && pocket0 >= 0);
});

test("setPhase holds a machine where the shift puts it; free hands it back to the local cycle", () => {
  const { P, A } = fresh(), st = A.st;
  assert.equal(A.setPhase("miner", "shear"), true);
  for (let k = 0; k < 900; k++) A.step(1 / 30); // 30 s: the shear takes 25 s on the real clock
  assert.equal(A.phase(st.miner), "shear", "held");
  assert.ok(Math.abs(st.miner.a - (-0.33)) < 1e-6, "sheared to the floor and held there");
  A.free("miner");
  for (let k = 0; k < 60; k++) A.step(1 / 30);
  assert.notEqual(A.phase(st.miner), "shear");
  assert.equal(A.setPhase("car2", "wait"), true);
  for (let k = 0; k < 900; k++) A.step(1 / 30);
  assert.equal(A.phase(st.cars[1]), "wait");
  assert.ok(Math.abs(P.byId.car2.m[9] - 380) < 1e-6 && P.byId.car2.m[10] < -5, "waiting in the last cut-through");
  assert.equal(A.setPhase("miner", "nonsense"), false);
});

test("the mesh builders run and give parts for every model and the whole dressing", () => {
  const { L, P } = fresh();
  const K = { box: (x0, x1, y0, y1, z0, z1, col, o) => ({ ring: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], axis: "z", w0: z0, w1: z1, col, ...o }), prism: (ring, axis, w0, w1, col, o) => ({ ring, axis, w0, w1, col, ...o }), circle: (u, v, r, n) => Array.from({ length: n || 24 }, (_, i) => [u + r * Math.cos(i), v + r * Math.sin(i)]), lathe: (p, col, o) => ({ lathe: p, col, ...o }), tube: (p, r, col, o) => ({ tube: p, r, col, ...o }), sphere: (c, r, col, o) => ({ sphere: c, r, col, ...o }), mesh: (p, idx, col, o) => ({ mesh: p, idx, col, ...o }) };
  K.cyl = (x, y, r, z0, z1, col, n, o) => K.prism(K.circle(x, y, r, n), "z", z0, z1, col, o);
  const M = mineModels(K);
  for (const k of ["miner", "minerBoom", "minerDrum", "gatherArm", "shuttle", "carHub", "carReel", "heap", "bolter", "drillHead", "drillSteel", "supply", "feeder", "feederDrum", "skip", "cage", "beltMark", "fanRotor"]) assert.ok(M[k]().length > 0, k);
  assert.ok(M.lump(0).length && M.sheave(2.4).length && M.beacon(true).length);
  const d = mineDressing(K, L, P);
  assert.ok(d.length > 2000 && d.every((p) => p.chunk && p.bb.every(Number.isFinite)));
  assert.ok(surfacePlant(K, L, P).length > 50);
});

test("release: after A.release a car and a skip stay wherever P.place puts them; reclaim hands them back", () => {
  const { L, P, A } = fresh();
  for (const id of ["car1", "skipA"]) assert.equal(A.release(id), true, id);
  const car = P.byId.car1, skip = P.byId.skipA;
  P.place(car, [1, 0, 0, 0, 1, 0, 0, 0, 1, 300, 0, L.dims.floor]);
  P.place(skip, [1, 0, 0, 0, 1, 0, 0, 0, 1, P.skipX[0], P.skipY, -120]);
  A.setPhase("car1", "load");
  for (let k = 0; k < 300; k++) A.step(1 / 30);
  assert.equal(car.m[9], 300, "the car stays at x = 300");
  assert.equal(skip.m[11], -120, "the skip stays at z = -120");
  // and the blockage table follows the released car to where it was put (and has left its old cells)
  for (const i of car.cells) assert.ok(Math.abs(L.cells[i].x - 300) < 5);
  assert.ok(car.cells.length >= 8);
  for (const i of car.cells) assert.ok(both(L, P, i));
  assert.ok(skip.cells.every((i) => Math.abs(L.cells[i].z + 115.5) < 5));
  A.reclaim("car1"); A.free("car1");
  for (let k = 0; k < 60; k++) A.step(1 / 30);
  assert.ok(car.m[9] > 360, "back in the duty cycle");
});

test("a broken breakable stops blocking, and applyBlock doesn't bring it back", () => {
  const { L, P } = fresh();
  const bay = P.breakables.find((b) => b.kind === "beltBay" && b.pos[0] > 100 && b.pos[0] < 150), cells = bay.cells.slice();
  assert.ok(cells.length === 3 && cells.every((i) => L.blockage(i) > 0));
  P.breakItem(bay);
  assert.equal(bay.broken, true);
  for (const i of cells) assert.equal(L.blockage(i), 0);
  P.applyBlock();
  for (const i of cells) assert.equal(L.blockage(i), 0);
  P.place(bay, bay.m); // moving a broken thing doesn't put it back in the table either
  for (const i of cells) assert.equal(L.blockage(i), 0);
});

test("the miner's blocked cells follow its hull, back of the tail boom to the front of the apron", () => {
  const { L, P } = fresh();
  const mn = P.byId.miner, x = mn.m[9], xs = mn.cells.map((i) => L.cells[i].x);
  assert.ok(Math.min(...xs) >= x - 6.8 - 1e-9 && Math.min(...xs) < x - 6.8 + 1, "back " + Math.min(...xs) + " vs " + (x - 6.8));
  assert.ok(Math.max(...xs) < x + 5.3 && Math.max(...xs) > x + 5.3 - 1, "front " + Math.max(...xs) + " vs " + (x + 5.3));
});

test("cue takes the same machine names as setPhase, and leaves a driven machine alone; hoisted counts what was loaded", () => {
  const { A } = fresh(), st = A.st;
  for (const n of ["miner", "car1", "car2", "bolter", "winder", "supply"]) assert.equal(A.cue(n, A.machine(n).cyc[1][0], 0.5), true, n);
  assert.equal(A.phase(st.cars[0]), "out");
  A.setPhase("winder", "wind");
  assert.equal(A.cue("winder", "load", 0), false, "driven: left alone");
  A.free("winder");
  // an empty pocket: the skips go up with nothing in them, and the count doesn't move
  const { A: A2 } = fresh();
  A2.st.pocket = 0; A2.st.belt.running = false;
  for (let k = 0; k < 120 * 30; k++) A2.step(1 / 30);
  assert.equal(A2.st.hoisted, 0);
});

test("the supply vehicle runs up the belt road and back now and then", () => {
  const { P, A } = fresh();
  let lo = 1e9, hi = -1e9;
  for (let k = 0; k < 90 * 30; k++) { A.step(1 / 30); const x = P.byId.supply.m[9]; lo = Math.min(lo, x); hi = Math.max(hi, x); }
  assert.ok(hi - lo > 20, "it moved " + (hi - lo).toFixed(1) + " m");
});

test("the real clock: a car fills at the miner's loading rate, the miner waits for cars and stands to bolt, the winder waits for a full skip", () => {
  const { A } = fresh(), st = A.st, R = MINE_RUN;
  // a 13.6 t car at 10.9 t/min: 75 s of loading, after 8 s spotting
  const C = st.cars[0];
  let t = 0; while (A.phase(C) === "load" && t < 300) { A.step(0.1); t += 0.1; }
  assert.ok(Math.abs(t - (R.spot + MINE_SPEC.shuttle.payload / R.loadRate)) < 1, "car 1 filled in " + t.toFixed(1) + " s");
  // the miner doesn't work without a car under it
  let idleNoCar = 0, workNoCar = 0, stood = 0, windsShort = 0;
  for (let k = 0; k < 3600 * 10; k++) {
    const under = st.cars.some((c) => A.phase(c) === "load" && c.t >= R.spot && c.load < 1); // as the step will find it
    A.step(0.1);
    if (!under && st.miner.working) workNoCar++;
    if (!under) idleNoCar++;
    if (st.miner.stand > 0) stood++;
    const W = st.winder; if ((A.phase(W) === "wind" || A.phase(W) === "wind2") && W.t < 0.11 && st.pocket < 0) windsShort++;
  }
  assert.equal(workNoCar, 0, "never works without a car");
  assert.ok(idleNoCar > 0 && stood > 0, "it waits for cars and stands to bolt");
  assert.ok(st.pocket >= 0 && windsShort === 0);
  // the hour's coal: the feeder only ever runs on what the cars dumped, the skips only wind full
  assert.ok(st.hoisted % MINE_SPEC.skip.payload < 1e-6 || st.hoisted % MINE_SPEC.skip.payload > MINE_SPEC.skip.payload - 1e-6, "whole skips only: " + st.hoisted);
});
