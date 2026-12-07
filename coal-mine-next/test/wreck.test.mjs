// The destruction (Task 5): machines moved by their loads, things breaking at their thresholds, debris, charring, the
// collars. The page's own cases are run once each (both grids where it matters) and shared by the tests.
// - A static obstacle's load is its share of the obstacle drag (Ruling 25); a movable body (the machines, the carrier, the
//   conveyances) is a drag sink on the gas, Cd A / (1 - beta)^2 with the gas's speed relative to its own, and gets exactly the
//   force the solver took from the gas (Ruling 28). A vehicle at 50 kPa shunts under 1 m.
// - At a detonation the drag on a vehicle is detonation-level but lasts milliseconds: it moves under a metre or two, more
//   where the gas keeps flowing past it (near pit bottom) than mid-roadway with the face shut behind it.
// - In the page's full-dust cases the face machines stay put; the supply vehicle (214 m out) is shunted or moved about a
//   metre; the personnel carrier parked at pit bottom (Ruling 26) goes over the lip into the shaft on both grids; the cage is
//   blown up the shaft and comes back down, onto its keeps or onto the carrier going by.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { runBlast } from "./tube.mjs";

const M = load(["layout.js", "models.js", "vent.js", "shift.js", "blast.js", "wreck.js"], ["makeLayout", "makeParts", "makeAlive", "makeVent", "makeShift", "makeBlast", "defaultSwitches", "makeWreck", "WRECK", "BODY_CD"]);
const FAN_OFF = [{ fan: 0, drainage: false, dustOut: 0.5, dustIn: 0.5 }, 3600], BRATTICE = [{ brattice: false, dustOut: 0.5, dustIn: 0.5 }, 1200], STONE = [{ brattice: false }, 1200];
const road = (L, i) => { const k = L.segs[L.cells[i].seg].kind; return k === "intake" || k === "heading"; };
const r1 = (v) => (Math.round(v * 10) / 10).toFixed(1);

// the page's mine: 10 min of shift, the sabotage for ff seconds, Light it; the blast run to its end with the wreck on its
// per-substep hook (it breaks the stoppings and the seal too), then the wreck let settle
function pageCase([sw, ff], o = {}) {
  const L = M.makeLayout(), P = M.makeParts(L), A = M.makeAlive(L, P), SW = M.defaultSwitches(), V = M.makeVent(L).solve(SW), SH = M.makeShift(L, P, A);
  for (let i = 0; i < 600; i++) SH.step(1, SW, V);
  SH.reset(); Object.assign(SW, sw, o.sw || {});
  for (let k = 0; k < ff; k++) if (SH.step(1, SW, V).some((e) => e.kind === "ignite")) break;
  const ig = SH.lightIt(V).find((e) => e.kind === "ignite");
  assert.ok(ig, "something to light");
  const block0 = L.cells.map((c, i) => L.blockage(i)), m0 = Object.fromEntries(P.items.map((it) => [it.id, it.m.slice()]));
  const B = M.makeBlast(L, { dx: o.dx }); B.load(V.ch4, SW); B.ignite(ig.cell);
  const W = M.makeWreck(L, P, { sealKPa: () => (SW.seal50 ? 345 : 827) });
  let wms = 0;
  runBlast(B, 60, { stopKPa: null, sealKPa: null, sub: (b) => { const t0 = performance.now(); W.onSub(b, b.t - (b._tw || 0)); b._tw = b.t; wms += performance.now() - t0; } });
  assert.equal(B.bal.fixes, 0, "no pressure or density floors used");
  let n = 0; while (W.moving() && n < 3000) { W.update(B, 0.05); n++; }
  return { L, P, B, W, SW, V, ig: ig.cell, block0, m0, wms, settle: n * 0.05 };
}
const CACHE = {};
const run = (name, c, o) => CACHE[name] || (CACHE[name] = pageCase(c, o));
// the earliest time the pressure (5 kPa) reached any cell within r metres of a point
function localTP(L, B, p, r) {
  let t = Infinity;
  for (let i = 0; i < L.cells.length; i++) { const c = L.cells[i]; if (Math.hypot(c.x - p[0], c.y - p[1], (c.z - p[2]) * 0.5) <= r && B.tP[i] < t) t = B.tP[i]; }
  return t;
}
// a mine with nothing lit: the gas at rest (inert), so the wreck can be driven by hand
function still() {
  const L = M.makeLayout(), P = M.makeParts(L), B = M.makeBlast(L, { inert: true });
  B.load(null, M.defaultSwitches(), { coal: 0 }); B.active = true; B.stage = "out"; B.hold = true;
  return { L, P, B };
}
const W_ok = (r) => { const f = r.f; return r.W.inBounds(f.pos) && f.pos.every(Number.isFinite) && f.R.every(Number.isFinite); };
const at = (P, id, x, y) => P.place(P.byId[id], [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, P.byId[id].m[11]]);

test("a vehicle at 50 kPa shunts under 1 m (the lightest machine, the 11 t supply vehicle, in a 50 kPa blast wave down the belt road)", () => {
  const { L, P, B } = still();
  // the driver: 2.6 bar of air over the inbye 160 m of the intake and heading, so the wave reaching the supply vehicle (214 m
  // out) peaks at about 50 kPa
  L.cells.forEach((c, i) => { if (road(L, i) && c.x > 240) B.setCell(i, { p: 2.6e5 }); });
  const W = M.makeWreck(L, P); B.onSub = (b, h) => W.onSub(b, h);
  const cells = P.byId.supply.cells.slice();
  while (B.t < 3) { B.step(0.01, Infinity); W.update(B, 0.01); }
  const pk = Math.max(...cells.map((i) => B.pMax[i])), s = W.byId.supply;
  assert.ok(pk >= 45e3 && pk <= 60e3, "the wave at the vehicle: " + (pk / 1e3).toFixed(0) + " kPa");
  assert.ok(s.disp < 1, "it moved " + s.disp.toFixed(2) + " m");
  for (const b of W.bodies) assert.ok(b.disp < 1, b.id + " moved " + b.disp.toFixed(2) + " m");
  console.log("# 50 kPa: the supply vehicle saw " + (pk / 1e3).toFixed(0) + " kPa (" + s.peakKPa.toFixed(0) + " kPa across it at most, " + s.peakG.toFixed(1) + " g against its 0.6 g of friction) and moved " + s.disp.toFixed(2) + " m");
});

test("at a detonation over a vehicle it is shunted under a metre or two (the drag lasts milliseconds): the vehicle near pit bottom, where the gas keeps flowing past it, moves further than one mid-roadway with the face shut behind it; the carrier at pit bottom goes over the lip", () => {
  const det = (x0, xv) => {
    const L = M.makeLayout(), P = M.makeParts(L), B = M.makeBlast(L);
    at(P, "supply", xv, 1.05);
    // 9.5 % methane from x0 to the face, lit there by a direct initiation (as the Lake Lynn tube's): a detonation from the start
    B.load(L.cells.map((c, i) => (road(L, i) && c.x >= x0 ? 0.095 : 0)), M.defaultSwitches(), { coal: 0 });
    const h = L.segs.find((s) => s.kind === "heading"); B.ignite(h.cells[h.n - 1], { det: true });
    const W = M.makeWreck(L, P); B.onSub = (b, hh) => W.onSub(b, hh);
    const cells = P.byId.supply.cells.slice();
    while (B.active && B.t < 3) B.step(0.01, Infinity);
    B.active = false; let n = 0; while (W.moving() && n < 2000) { W.update(B, 0.05); n++; }
    return { s: W.byId.supply, c: W.byId.carrier, W, L, det: cells.some((i) => B.tDet[i] < Infinity) };
  };
  const a = det(0, 25), b = det(150, 214.5);
  // (the detonation itself ran over the vehicle's cells; the shock's own diffraction load, its first 2 to 3 ms round the body,
  // is not in the model: README)
  for (const r of [a, b]) assert.ok(r.det, "a detonation over the vehicle");
  assert.ok(a.s.disp > b.s.disp && a.s.disp < 2, "shunted under a metre or two: vented " + a.s.disp.toFixed(2) + " m, mid-roadway " + b.s.disp.toFixed(2) + " m");
  assert.ok(a.W.events.some((e) => e.kind === "shaft" && e.id === "carrier"), "the carrier at pit bottom goes over the lip");
  console.log("# a detonation over the supply vehicle (11 t): gas from the face to pit bottom, vehicle 25 m from the shaft: " + a.s.peakKPa.toFixed(0) + " kPa over its blocked area at most (" + a.s.peakG.toFixed(0) + " g, force coefficient " + a.s.cf.toFixed(2) + "), " + a.W.fate(a.s) + " " + a.s.disp.toFixed(2) + " m at up to " + a.s.vmax.toFixed(1) + " m/s; gas from 150 m in, vehicle 214 m out: " + b.s.peakKPa.toFixed(0) + " kPa (" + b.s.peakG.toFixed(0) + " g), " + b.W.fate(b.s) + " " + b.s.disp.toFixed(2) + " m. The carrier at pit bottom: " + a.c.peakKPa.toFixed(0) + " kPa, " + a.c.disp.toFixed(1) + " m, " + a.W.fate(a.c));
});

test("each body's drag counts once on both grids (Rulings 25 and 28): a static obstacle's share of the solver's drag area sums to its frontal area, the belt structure by the metre; a movable body is no step in the flow area, a drag sink of Cd A / (1 - beta)^2 that still counts in the flame's blockage ratio", () => {
  for (const dx of [2, 1]) {
    const L = M.makeLayout(), P = M.makeParts(L), B = M.makeBlast(L, { dx }), CdA = B.cells.CdA, CdM = B.cells.CdM;
    // every cell's drag area is the roof falls' plus each static thing's share: its frontal area spread evenly over its cells,
    // the belt structure by the metre. The movable bodies' are in their own table, and not in the flow area
    const users = new Map();
    for (const o of P.items.concat(P.breakables)) if (o.blockA && o.cells) for (const i of o.cells) { if (!users.has(i)) users.set(i, []); users.get(i).push(o); }
    for (let i = 0; i < L.cells.length; i++) {
      const us = users.get(i) || [], st = us.filter((o) => !o.movable), mv = us.filter((o) => o.movable);
      const want = L.dragBase[i] + st.reduce((t, o) => t + (o.perM ? o.blockA * o.perM * L.cells[i].dx : o.blockA / o.cells.length), 0);
      assert.ok(Math.abs(L.dragArea(i) - want) < 1e-9, "cell " + i + ": static drag area");
      assert.ok(Math.abs(L.dragMovArea(i) - mv.reduce((t, o) => t + P.movDrag(o, i), 0)) < 1e-9, "cell " + i + ": movable drag area");
      const blk = (L.fallBase ? L.fallBase[i] : 0) + st.reduce((t, o) => t + o.blockA, 0) / L.cells[i].A0;
      assert.ok(Math.abs(L.blockage(i) - blk) < 1e-9, "cell " + i + ": the flow area holds the static blockage only");
      assert.ok(Math.abs(L.turbBlockage(i) - Math.min(0.99, blk + mv.reduce((t, o) => t + o.blockA, 0) / L.cells[i].A0)) < 1e-9, "cell " + i + ": the flame's blockage ratio holds both");
    }
    // a machine's own part of the solver's movable drag area over the blast cells it stands in is Cd A / (1 - beta)^2 once, on
    // either grid (any other movable body in those cells taken off)
    for (const id of ["supply", "carrier", "cage", "miner"]) {
      const it = P.byId[id], bs = [...new Set(it.cells.map((i) => B.map[i]))], beta = it.blockA / L.cells[it.cells[0]].A0;
      let s2 = 0; for (const b of bs) { s2 += CdM[b]; for (const i of B.members[b]) for (const o of users.get(i) || []) if (o !== it && o.movable) s2 -= P.movDrag(o, i); }
      const want = (M.BODY_CD * it.blockA) / ((1 - beta) * (1 - beta));
      assert.ok(Math.abs(s2 - want) < 1e-9, dx + " m: " + id + " " + s2.toFixed(3) + " m2 against " + want.toFixed(3));
      for (const b of bs) assert.ok(CdA[b] < 2 * it.blockA, dx + " m: " + id + " not in the static drag table");
    }
    // the belt road between the cut-throughs: 0.35 m2 of drag area per metre whatever the grid
    let a = 0, len = 0; for (let b = 0; b < B.N; b++) { const c = L.cells[B.members[b][0]]; if (L.segs[c.seg].name === "intake3" && c.x > 160 && c.x < 210) { a += CdA[b]; len += B.dxc[b]; } }
    assert.ok(Math.abs(a / len - 0.35) < 0.02, dx + " m: belt structure " + (a / len).toFixed(3) + " m2/m");
  }
});

test("a vehicle reaching pit bottom over the shaft opening falls into the shaft (no gas, sliding off the intake at 9 m/s, the cage out of its way); with the cage at its landing it stops against the cage, never inside it at any time (under 1 %)", () => {
  const go = (cageUp) => {
    const { L, P, B } = still();
    at(P, "carrier", 100, 1.05); at(P, "supply", 6, 0); // (the carrier moved out of its way)
    if (cageUp) { const c = P.byId.cage, m = c.m.slice(); m[11] = -120; P.place(c, m); }
    const W = M.makeWreck(L, P); W.arm(B);
    const s = W.byId.supply; s.v = -9; s.mode = "slide";
    // how much of it is inside the cage's box (a lattice of points through its volume), the worst over the whole run: as a
    // slider (its hull, standing on the floor) and as a free body
    const cm = () => P.byId.cage.m, cd = P.byId.cage.dims; let worst = 0;
    const overlap = () => {
      const m = cm(); let inside = 0, tot = 0;
      const pt = s.mode === "free" ? (x, y, z) => { const f = s.free, R = f.R; return [f.pos[0] + R[0] * x + R[1] * y + R[2] * z, f.pos[1] + R[3] * x + R[4] * y + R[5] * z, f.pos[2] + R[6] * x + R[7] * y + R[8] * z]; }
        : (x, y, z) => { const ox = s.c0[0] + s.ax[0] * (s.s + (s.hi + s.lo) / 2), oy = s.c0[1] + s.ax[1] * (s.s + (s.hi + s.lo) / 2); return [ox + s.ax[0] * x - s.ax[1] * y, oy + s.ax[1] * x + s.ax[0] * y, L.dims.floor + s.dims[2] / 2 + z]; };
      const h = s.mode === "free" ? s.free.h : [(s.hi - s.lo) / 2, s.dims[1] / 2, s.dims[2] / 2];
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) for (let k = 0; k <= 8; k++) { const p = pt((i / 4 - 1) * h[0], (j / 4 - 1) * h[1], (k / 4 - 1) * h[2]); tot++; if (Math.abs(p[0] - m[9]) < cd[0] / 2 && Math.abs(p[1] - m[10]) < cd[1] / 2 && p[2] > m[11] && p[2] < m[11] + cd[2]) inside++; }
      return inside / tot;
    };
    for (let k = 0; k < 1500 && s.mode !== "free"; k++) { W.onSub(B, 0.002); worst = Math.max(worst, overlap()); }
    let n = 0;
    if (s.mode === "free") {
      assert.ok(P.byId.supply.cells.length === 0, "out of the blockage table once over the lip");
      B.active = false; while (W.moving() && n < 2000) { W.update(B, 0.05); n++; worst = Math.max(worst, overlap()); }
    }
    return { f: s.free, L, W, s, n, worst };
  };
  const a = go(true), b = go(false);
  assert.equal(a.s.mode, "free", "the cage out of the way: it went over the lip");
  assert.ok(W_ok(a), "finite and in the shaft");
  assert.ok(Math.hypot(a.f.pos[0] - a.L.dims.shaftX, a.f.pos[1]) < a.L.dims.shaftR, "inside the shaft's circle");
  // (down the shaft, below pit bottom: on the sump floor, or on the skip standing in the loading pocket there)
  assert.ok(a.f.pos[2] < a.L.dims.floor - 2 && a.W.fate(a.s) === "shaft", "the cage out of the way: it fell, z " + a.f.pos[2].toFixed(1) + " (the sump floor is " + (a.L.dims.floor - a.L.dims.sump) + ")");
  assert.ok(a.worst < 0.01 && b.worst < 0.01, "never inside the cage: at worst " + (a.worst * 100).toFixed(1) + " % (cage up), " + (b.worst * 100).toFixed(1) + " % (cage at its landing)");
  const where = (r) => (r.s.mode === "free" ? "over the lip, its middle at z " + r.f.pos[2].toFixed(1) + " (" + r.W.fate(r.s) + ")" : "on the floor, " + r.W.fate(r.s) + " " + r.s.disp.toFixed(2) + " m, at " + Math.abs(r.s.v).toFixed(1) + " m/s");
  console.log("# off the end of the intake at 9 m/s: with the cage out of the way, down the shaft at z " + a.f.pos[2].toFixed(1) + " m after " + (a.n * 0.05).toFixed(1) + " s; with the cage at its landing, it stops against the cage: " + where(b) + "; at worst " + (a.worst * 100).toFixed(2) + " % and " + (b.worst * 100).toFixed(2) + " % of it inside the cage over the run");
});

test("a stopping fails above its threshold (52 kPa across it) and stands below it; so does every other breakable at its own", () => {
  const { L, P, B } = still();
  const W = M.makeWreck(L, P); W.arm(B);
  const st = P.breakables.find((b) => b.kind === "stopping" && b.n === 2), f = B.faces.stopFace[1], side = B.members[B.faces.fc1[f]][0];
  B.setCell(side, { p: B.consts.p0 + 51e3 }); W.onSub(B, 1e-4);
  assert.ok(!st.broken && !B.stopOpen[1], "51 kPa across it: it stands (" + (B.stopDp(2) / 1e3).toFixed(1) + " kPa)");
  B.setCell(side, { p: B.consts.p0 + 53e3 }); W.onSub(B, 1e-4);
  assert.ok(st.broken && B.stopOpen[1], "53 kPa: it goes and the solver opens it");
  const ev = W.events.find((e) => e.id === st.id);
  assert.ok(ev && ev.kind === "stopping" && Math.abs(ev.kPa - 53) < 0.5, JSON.stringify(ev));
  assert.ok(W.debris.filter((d) => d.src === st.id).length === 30, "it leaves its blocks");
  // the rest, one of each kind, against B.pMax (or B.qMax, once the blast has got there)
  const C = B.cells, out = [];
  for (const kind of ["beltBay", "rollers", "light", "cable", "ventTube", "mesh", "support"]) {
    const b = P.breakables.find((q) => q.kind === kind && !q.broken && q.cell >= 0), bc = B.map[b.cell], th = M.WRECK.brk[kind];
    const set = (v) => { if (th.p) C.bpMax[bc] = v; else { C.bqMax[bc] = v; C.btP[bc] = 0; } };
    set((th.p || th.q) * 0.98); W.onSub(B, 1e-4);
    assert.ok(!b.broken, kind + " stands under its threshold");
    set((th.p || th.q) * 1.0); W.onSub(B, 1e-4);
    assert.ok(b.broken, kind + " breaks at it");
    if (b.blockA) {
      // a belt bay goes on blocking the roadway while its piece is still where it stood, and comes out once the piece has moved off
      assert.ok(b.cells.length > 0, kind + " still blocks while its piece lies there");
      const f = W.debris.filter((d) => d.src === b.id)[0]; f.pos[0] += 5; f.sleep = true; W.onSub(B, 1e-4);
      assert.equal(b.cells.length, 0, kind + " is out of the blockage table once its piece has gone");
    }
    out.push(kind + " " + ((th.p || th.q) / 1e3).toFixed(1) + " kPa " + (th.p ? "static" : "dynamic"));
    C.bpMax[bc] = 0; C.bqMax[bc] = 0;
  }
  // and a dynamic pressure on its own, before the blast's pressure has reached the cell, breaks nothing
  const cb = P.breakables.find((q) => q.kind === "cable" && !q.broken), cc = B.map[cb.cell];
  C.bqMax[cc] = 1e5; C.btP[cc] = Infinity; C.btF[cc] = Infinity; W.onSub(B, 1e-4);
  assert.ok(!cb.broken, "no damage before the blast gets there");
  console.log("# thresholds: stopping 52 kPa across it; " + out.join(", "));
});

test("the page's cases on both grids: who moved, how far, and why (the bands hold on both grids, Ruling 20)", () => {
  const rows = [], fates = {};
  for (const [name, c, o] of [["fan off 1 h, 50 psi lapsed, full dust", FAN_OFF, { sw: { seal50: true } }], ["fan off 1 h, 50 psi lapsed, full dust", FAN_OFF, { sw: { seal50: true }, dx: 1 }], ["brattice down 20 min, full dust", BRATTICE, {}], ["brattice down 20 min, full dust", BRATTICE, { dx: 1 }], ["brattice down 20 min, 85 % stone dust", STONE, {}]]) {
    const key = name + " " + (o.dx || 2) + " m", r = run(key, c, o), W = r.W;
    const line = W.bodies.map((b) => b.id + " " + r1(b.peakKPa) + " kPa/" + r1(b.peakG) + " g, " + b.disp.toFixed(2) + " m, " + W.fate(b)).join("; ");
    const down = r.W.events.filter((e) => e.kind === "down").length, ej = W.events.filter((e) => e.kind === "ejecta").length, surf = W.debris.filter((f) => f.pos[2] > -0.5).length;
    rows.push(key + ": " + line + " | broken " + r.P.breakables.filter((b) => b.broken).length + ", pieces " + W.debris.length + " (" + down + " down a shaft, " + ej + " out of a collar, " + surf + " on the surface), doors " + W.doors.a.map((a) => Math.round((a * 180) / Math.PI)).join("/") + " deg, fan " + W.surf.fan + ", headframe " + W.surf.headframe + " (" + ((W.surf.qHead || 0) / 1e3).toFixed(0) + " kPa at the deck); area ledger " + ((W.ledger.dm / W.ledger.m0) * 100).toFixed(3) + " % mass, " + ((W.ledger.dE / W.ledger.E0) * 100).toFixed(3) + " % energy over " + W.ledger.n + " refreshes; wreck " + (r.wms / 1000).toFixed(2) + " s of compute");
    fates[key] = Object.fromEntries(W.bodies.map((b) => [b.id, W.fate(b)]));
  }
  for (const r of rows) console.log("# " + r);
  // nothing outside the old workings detonates with the brattice down, on either grid (the 1 m face once tripped DDT through a
  // loop in the front's path)
  for (const dx of [2, 1]) { const r = CACHE["brattice down 20 min, full dust " + dx + " m"], n = r.L.cells.filter((c, i) => c.area !== "sealed" && r.B.tDet[i] < Infinity).length; assert.equal(n, 0, dx + " m: " + n + " cells detonated outside the old workings"); }
  // the carrier (Ruling 26), both grids, the demo's case
  for (const dx of [2, 1]) { const r = CACHE["fan off 1 h, 50 psi lapsed, full dust " + dx + " m"], c = r.W.byId.carrier, e = r.W.events.find((q) => q.kind === "shaft" && q.id === "carrier"); console.log("# the carrier, fan off, " + dx + " m: " + c.peakKPa.toFixed(0) + " kPa over its blocked area (" + c.peakG.toFixed(0) + " g), up to " + c.vmax.toFixed(1) + " m/s, over the lip at " + (e ? e.t.toFixed(3) + " s" : "never") + ", ends " + r.W.fate(c) + (c.free ? " (its middle at z " + c.free.pos[2].toFixed(1) + ", tilted " + (Math.asin(Math.min(1, Math.abs(c.free.R[6]))) * 57.3).toFixed(0) + " deg)" : "")); }
  // the face's machines and the feeder: under 1 m in every case, on both grids (the loads last milliseconds)
  for (const k in fates) for (const id of ["miner", "car1", "car2", "bolter", "feeder"]) assert.ok(["still", "shunted"].includes(fates[k][id]), k + ": " + id + " " + fates[k][id]);
  for (const k in fates) {
    if (!/full dust/.test(k)) { for (const id in fates[k]) assert.equal(fates[k][id], "still", k + ": " + id); continue; }
    // the supply vehicle, 214 m out: shunted or moved, under 20 m (the drag of the gas past it, Ruling 28: the loads last
    // milliseconds); the carrier at pit bottom: over the lip, into the shaft (down it, or jammed across its mouth: it is 6.5 m
    // long in a 6 m shaft); the cage: blown up the shaft (it may land on the carrier going by) and back down, on its keeps or
    // through them; the skips lifted under 2 m
    assert.ok(["shunted", "moved"].includes(fates[k].supply), k + ": supply " + fates[k].supply);
    assert.ok(["shaft", "jammed in the shaft mouth"].includes(fates[k].carrier), k + ": carrier " + fates[k].carrier);
    assert.ok(/^(lifted|shaft|on a machine)/.test(fates[k].cage), k + ": cage " + fates[k].cage);
    for (const id of ["skipA", "skipB"]) assert.ok(/^(still|lifted (0|1)\.)/.test(fates[k][id]), k + ": " + id + " " + fates[k][id]);
  }
});

test("char: 0 where the hot gas never reached, over 0.8 where the detonation passed; coal dust in the flame cokes", () => {
  const flash = run("brattice down 20 min, 85 % stone dust 2 m", STONE, {}), det = run("fan off 1 h, 50 psi lapsed, full dust 2 m", FAN_OFF, { sw: { seal50: true } });
  // the methane flash: the flame stays in the face area; outside it every part and every cell is clean
  const { L, P, B, W } = flash;
  let n = 0;
  for (const b of P.breakables) if (b.area !== "face") { assert.equal(W.char(b.id), 0, b.id + " in " + b.area); n++; }
  for (const it of P.items) if (it.cell >= 0 && L.cells[it.cell].area !== "face") assert.equal(W.char(it.id), 0, it.id);
  for (let i = 0; i < L.cells.length; i++) if (!(B.tFlame[i] < Infinity) && L.cells[i].area !== "face") assert.equal(W.char(i), 0, "cell " + i);
  // the detonation: every cell it ran through
  const d = det.L.cells.map((c, i) => i).filter((i) => det.B.tDet[i] < Infinity), ch = d.map((i) => det.W.char(i)).sort((a, b) => a - b);
  assert.ok(d.length > 300 && ch[0] > 0.8, "least char where it detonated: " + ch[0].toFixed(3) + " over " + d.length + " cells");
  // (the seal's own pieces leave before the detonation comes back past the mouth: they char by where they land, logged)
  const sealBits = det.W.debris.filter((f) => f.kind === "seal").map((f) => det.W.char(f.id)).sort((a, b) => a - b);
  // coke: where the dust flame ran (the haulage), none where nothing burnt
  const haul = det.L.cells.map((c, i) => i).filter((i) => det.L.cells[i].area === "haulage" && det.L.segs[det.L.cells[i].seg].kind === "intake");
  const coked = haul.filter((i) => det.W.coke(i) > 0.5).length;
  assert.ok(coked > 0.8 * haul.length, "coked: " + coked + " of " + haul.length + " belt road cells");
  assert.ok(L.cells.every((c, i) => B.tFlame[i] < Infinity || W.coke(i) === 0), "no coke without a flame");
  const by = (r, area) => { const v = r.P.breakables.filter((b) => b.area === area).map((b) => r.W.char(b.id)).sort((a, b) => a - b); return v.length ? v[0].toFixed(2) + "-" + v[v.length - 1].toFixed(2) : "none"; };
  console.log("# char: methane flash, " + n + " parts outside the face all 0; fan off, 50 psi: detonated cells " + ch[0].toFixed(3) + "-" + ch[ch.length - 1].toFixed(3) + "; by area (parts): face " + by(det, "face") + ", haulage " + by(det, "haulage") + ", pit bottom " + by(det, "pitbottom") + "; machines " + det.W.bodies.map((b) => b.id + " " + det.W.char(b.id).toFixed(2)).join(", ") + "; the seal's pieces " + sealBits[0].toFixed(2) + "-" + sealBits[sealBits.length - 1].toFixed(2) + "; belt road coked " + coked + "/" + haul.length);
});

test("damage follows the pressure: nothing breaks or moves before the blast's own pressure (5 kPa) has reached it", () => {
  for (const key of ["fan off 1 h, 50 psi lapsed, full dust 2 m", "brattice down 20 min, 85 % stone dust 2 m"]) {
    const r = CACHE[key] || run(key, key.startsWith("fan") ? FAN_OFF : STONE, key.startsWith("fan") ? { sw: { seal50: true } } : {}), { L, P, B, W } = r;
    let n = 0;
    for (const e of W.events) {
      const b = P.breakables.find((q) => q.id === e.id);
      // (within 3.5 m: its own roadway's cells, as the rib items stand 2.6 m off the centreline)
      if (b) { const t = localTP(L, B, b.pos, 3.5); assert.ok(e.t >= t, e.kind + " " + e.id + " at " + e.t + " before its pressure " + t); n++; continue; }
      const bd = W.byId[e.id];
      // (a conveyance up in the headframe: the blast reaches it through the collar)
      if (bd) { const m = bd.m0, t = m[11] > 0 ? B.tP[L.segs.find((s) => s.name === "shaftW").cells.slice(-1)[0]] : localTP(L, B, [m[9], m[10], bd.item.axis === "z" ? m[11] + 2 : L.dims.zc], bd.dims[0] / 2 + 3.5); assert.ok(bd.tMove >= t && e.t >= t, e.kind + " " + e.id + " moved at " + bd.tMove + " before " + t); n++; }
    }
    const cU = L.segs.find((s) => s.name === "shaftF").cells.slice(-1)[0], cW = L.segs.find((s) => s.name === "shaftW").cells.slice(-1)[0];
    for (const e of W.events) if (e.kind === "doors" || e.kind === "fan") assert.ok(e.t >= B.tP[cU], e.kind); else if (e.kind === "headframe") assert.ok(e.t >= B.tP[cW], e.kind);
    console.log("# order (" + key + "): " + n + " breaks and movements, every one at or after its own pressure");
  }
});

test("every body and piece ends finite, in bounds and at rest; the blockage the solver sees moved with them", () => {
  for (const key of ["fan off 1 h, 50 psi lapsed, full dust 2 m", "fan off 1 h, 50 psi lapsed, full dust 1 m"]) {
    const r = CACHE[key] || run(key, FAN_OFF, { sw: { seal50: true }, dx: key.endsWith("1 m") ? 1 : 2 }), { L, P, W } = r;
    for (const f of W.debris) { assert.ok(f.pos.every(Number.isFinite) && f.vel.every(Number.isFinite) && f.R.every(Number.isFinite), f.id + " finite"); assert.ok(W.inBounds(f.pos), f.id + " (" + f.kind + ") in bounds at " + f.pos.map((v) => v.toFixed(1))); assert.ok(f.sleep, f.id + " at rest"); }
    for (const b of W.bodies) { const p = b.mode === "free" ? b.free.pos : [b.item.m[9], b.item.m[10], b.item.m[11] + 0.5]; assert.ok(p.every(Number.isFinite) && b.item.m.every(Number.isFinite), b.id); assert.ok(W.inBounds(p), b.id + " in bounds " + p.map((v) => v.toFixed(1))); }
    // what is broken blocks nothing; a machine that moved blocks where it is now
    for (const b of P.breakables) if (b.broken && b.blockA) assert.equal(b.cells.length, 0, b.id);
    const sup = P.byId.supply; assert.ok(sup.cells.length > 0 && sup.cells.every((c) => Math.abs(L.cells[c].x - sup.m[9]) < 4), "the supply vehicle's blockage is where it is");
    assert.ok(Math.abs(W.ledger.dm / W.ledger.m0) < 0.005 && Math.abs(W.ledger.dE / W.ledger.E0) < 0.005, "the area refreshes added " + ((W.ledger.dm / W.ledger.m0) * 100).toFixed(3) + " % mass, " + ((W.ledger.dE / W.ledger.E0) * 100).toFixed(3) + " % energy");
    assert.ok(W.debris.length <= M.WRECK.maxDebris);
  }
});

test("reset restores everything: nothing broken, every part where it was, the blockage table as it was, nothing burnt; a second run is identical", () => {
  const key = "fan off 1 h, 50 psi lapsed, full dust 2 m", r = CACHE[key] || run(key, FAN_OFF, { sw: { seal50: true } }), { L, P, W, B } = r;
  const ev1 = W.events.map((e) => e.kind + ":" + e.id + ":" + e.t.toFixed(6)).join("|");
  W.reset();
  assert.ok(P.breakables.every((b) => !b.broken), "nothing broken");
  for (const it of P.items) assert.deepEqual(it.m, r.m0[it.id], it.id + " back where it was");
  for (let i = 0; i < L.cells.length; i++) assert.equal(L.blockage(i), r.block0[i], "blockage at cell " + i);
  assert.ok(W.debris.length === 0 && W.events.length === 0 && W.update(B, 0).length === 0, "no debris, no events");
  assert.ok(L.cells.every((c, i) => W.char(i) === 0 && W.coke(i) === 0), "nothing burnt");
  assert.ok(!W.doors.open && W.doors.a[0] === 0 && !W.surf.fan && !W.surf.headframe && W.seal.kPa === 0, "doors shut, plant whole");
  // the same blast again in the same objects gives the same wreck
  B.load(r.V.ch4, r.SW); B.ignite(r.ig); W.start(B);
  runBlast(B, 60, { stopKPa: null, sealKPa: null, sub: (b) => { W.onSub(b, b.t - (b._tw2 || 0)); b._tw2 = b.t; } });
  let n = 0; while (W.moving() && n < 3000) { W.update(B, 0.05); n++; }
  assert.equal(W.events.map((e) => e.kind + ":" + e.id + ":" + e.t.toFixed(6)).join("|"), ev1, "the same events at the same times");
});
