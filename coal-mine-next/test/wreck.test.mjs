// The destruction (Task 5): machines moved by their loads, things breaking at their thresholds, debris, charring, the
// collars. The page's own cases are run once each (both grids where it matters) and shared by the tests.
// - A vehicle at 50 kPa shunts under 1 m. At a detonation it is thrown over 20 m where the detonation's gas keeps flowing
//   past it (here: towards the shafts, near pit bottom, where it goes over the lip into the shaft); with the face closed
//   behind it and air ahead, a detonation passing it mid-roadway moves it only a few metres (logged and held).
// - In the page's cases no machine gets anywhere near the shafts (the supply vehicle, 214 m out, is thrown about 31 m in
//   the fan-off case and 11 m with the brattice down); the cage at pit bottom is blown up the shaft and comes back down
//   through its keeps into the sump, on both grids.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { runBlast } from "./tube.mjs";

const M = load(["layout.js", "models.js", "vent.js", "shift.js", "blast.js", "wreck.js"], ["makeLayout", "makeParts", "makeAlive", "makeVent", "makeShift", "makeBlast", "defaultSwitches", "makeWreck", "WRECK"]);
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

test("at a detonation a vehicle is thrown over 20 m where the detonation's gas keeps flowing past it (near pit bottom: over the lip, into the shaft); mid-roadway with the face shut behind it, only metres", () => {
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
    const s = W.byId.supply;
    return { s, W, L, det: cells.some((i) => B.tDet[i] < Infinity), pk: Math.max(...cells.map((i) => B.pMax[i])) };
  };
  const a = det(0, 25), b = det(150, 214.5);
  assert.ok(a.det && a.s.disp > 20, "vented: " + a.s.disp.toFixed(1) + " m");
  assert.equal(a.W.fate(a.s), "shaft", "and over the lip into the shaft");
  // (down the shaft: it is 6.2 m long in a 6 m shaft, so it may wedge on the way down, nose first)
  assert.ok(a.s.free.pos[2] < a.L.dims.floor - 1 && a.W.inBounds(a.s.free.pos), "down the shaft: z " + a.s.free.pos[2].toFixed(1));
  assert.equal(a.W.events.filter((e) => e.kind === "shaft" && e.id === "supply").length, 1, "one event");
  assert.ok(b.det && b.s.disp < 20, "mid-roadway: " + b.s.disp.toFixed(1) + " m");
  console.log("# a detonation over the supply vehicle (11 t): gas all the way from the face to pit bottom, vehicle 25 m from the shaft: " + a.s.peakKPa.toFixed(0) + " kPa across it at most (" + a.s.peakG.toFixed(0) + " g), thrown " + a.s.disp.toFixed(1) + " m at up to " + a.s.vmax.toFixed(1) + " m/s, over the lip and down the shaft to z " + a.s.free.pos[2].toFixed(1) + "; gas from 150 m in, vehicle 214 m out (the face shut behind the gas): " + b.s.peakKPa.toFixed(0) + " kPa (" + b.s.peakG.toFixed(0) + " g) for a few ms, moved " + b.s.disp.toFixed(1) + " m");
});

test("a vehicle reaching pit bottom over the shaft opening falls into the shaft (no gas: sliding off the end of the intake at 9 m/s)", () => {
  const { L, P, B } = still();
  at(P, "supply", 6, 0);
  const W = M.makeWreck(L, P); W.arm(B);
  const s = W.byId.supply; s.v = -9; s.mode = "slide";
  for (let k = 0; k < 1500 && s.mode !== "free"; k++) W.onSub(B, 0.002);
  assert.equal(s.mode, "free", "it went over the lip");
  assert.ok(P.byId.supply.cells.length === 0, "and out of the blockage table");
  B.active = false; let n = 0; while (W.moving() && n < 2000) { W.update(B, 0.05); n++; }
  const f = s.free;
  assert.ok(f.pos[2] < L.dims.floor - 5, "it fell: z " + f.pos[2].toFixed(1) + " (the sump floor is " + (L.dims.floor - L.dims.sump) + ")");
  assert.ok(W.inBounds(f.pos) && f.pos.every(Number.isFinite) && f.R.every(Number.isFinite), "finite and in the shaft");
  assert.ok(Math.hypot(f.pos[0] - L.dims.shaftX, f.pos[1]) < L.dims.shaftR, "inside the shaft's circle");
  // the drawing's transform follows it
  assert.ok(Math.abs(P.byId.supply.m[11] - (f.pos[2] - L.dims.floor) - L.dims.floor) < 3, "the item's transform is down there too");
  console.log("# off the end of the intake at 9 m/s: in the sump at z " + f.pos[2].toFixed(1) + " m after " + (n * 0.05).toFixed(1) + " s, " + W.fate(s));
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
    if (b.blockA) assert.equal(b.cells.length, 0, kind + " is out of the blockage table");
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
  // the face's machines and the feeder: under 1 m in every case, on both grids (the loads last milliseconds)
  for (const k in fates) for (const id of ["miner", "car1", "car2", "bolter", "feeder"]) assert.ok(["still", "shunted"].includes(fates[k][id]), k + ": " + id + " " + fates[k][id]);
  // the supply vehicle, 214 m out: thrown (over 20 m) with the fan off and moved (1 to 20 m) with the brattice down, both grids
  for (const dx of [2, 1]) { assert.equal(fates["fan off 1 h, 50 psi lapsed, full dust " + dx + " m"].supply, "thrown"); assert.equal(fates["brattice down 20 min, full dust " + dx + " m"].supply, "moved"); }
  // the cage at pit bottom: blown up the shaft and back down through its keeps, in both full-dust cases on both grids
  for (const k in fates) if (/full dust/.test(k)) assert.equal(fates[k].cage, "shaft", k);
  assert.equal(fates["brattice down 20 min, 85 % stone dust 2 m"].cage, "still");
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
