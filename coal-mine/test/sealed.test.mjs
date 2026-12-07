// The sealed old workings (Task 4b, Rulings 10, 11 and 21-24): a 344 m panel of old entries behind one seal at r5, holding
// 9.5 % methane (ours), no stone dust, roof falls of 0.3 and 0.6 every 12 m (ours).
// - The default seal is 120 psi (827 kPa, 30 CFR 75.335(a)(2)): it holds in every page case, on both grids.
// - The sabotage "Seal: 50 psi, inerting and monitoring lapsed" (345 kPa, 75.335(a)(1)(i)): the fan-off case breaches it on
//   both grids and the flame runs up to a detonation inside (the demo's detonation, Ruling 22); brattice down breaches it on
//   the canonical 2 m grid only (canonical-only, Ruling 20). A methane flash (85 % stone dust) never breaches it.
// - The detonation stays in the old workings (the air and dust outside aren't detonable); the DDT criterion and run-up
//   anchors are Task 4's, unchanged.
// - Until it fails the seal changes nothing: the mine is bit-identical to one without the old workings (stopping behaviour
//   included). Every side port has all four neighbour entries (the 2 NF bug, Ruling 23).
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { runBlast } from "./tube.mjs";

const M = load(["layout.js", "models.js", "vent.js", "shift.js", "blast.js"], ["makeLayout", "makeParts", "makeAlive", "makeVent", "makeShift", "makeBlast", "defaultSwitches"]);
const kPa = (v) => (v / 1e3).toFixed(0);
const FAN_OFF = [{ fan: 0, drainage: false, dustOut: 0.5, dustIn: 0.5 }, 3600], BRATTICE = [{ brattice: false, dustOut: 0.5, dustIn: 0.5 }, 1200];
const STONE = [{ brattice: false }, 1200], STONE_FAN_OFF = [{ fan: 0, drainage: false }, 3600];

// the page's mine: 10 min of shift to settle, then the sabotage for ff seconds of shift, then Light it; the blast run to its
// end with the stoppings at 52 kPa and the seal at its rating (827 kPa, or 345 with the lapse)
function pageCase([sw, ff], o = {}) {
  const L = M.makeLayout(o.layout), P = M.makeParts(L), A = M.makeAlive(L, P), SW = M.defaultSwitches(), V = M.makeVent(L).solve(SW), SH = M.makeShift(L, P, A);
  for (let i = 0; i < 600; i++) SH.step(1, SW, V);
  SH.reset();
  Object.assign(SW, sw, o.sw || {});
  for (let k = 0; k < ff; k++) if (SH.step(1, SW, V).some((e) => e.kind === "ignite")) break;
  const ig = SH.lightIt(V).find((e) => e.kind === "ignite");
  assert.ok(ig, "something to light");
  const B = M.makeBlast(L, { dx: o.dx });
  B.load(V.ch4, SW); B.ignite(ig.cell);
  const seal = L.seals.length ? (SW.seal50 ? 345 : 827) : null;
  let peak = 0;
  // (and the fresh gas's ignition integral in the old workings, before the flame got to each cell: the shock alone mustn't light it)
  let ind = 0; const sc = B.cells.sealed, C = B.cells;
  runBlast(B, 60, { sealKPa: seal, sub: (b) => { if (b.seals.length && !b.sealOpen[0]) peak = Math.max(peak, b.sealDp(1)); for (let k = 0; k < b.N; k++) if (sc[k] && C.btF[k] === Infinity && C.ind[k] > ind) ind = C.ind[k]; if (o.sub) o.sub(b); }, each: o.each });
  assert.equal(B.bal.fixes, 0, "no pressure or density floors used");
  return { L, B, V, SW, peak, ig: ig.cell, ind };
}
const oldCells = (L) => L.cells.map((c, i) => i).filter((i) => L.cells[i].area === "sealed");
// distance from the seal along the old workings (entry A, the cross-cut, entry B), per layout cell
function along(L) {
  const d = new Float64Array(L.cells.length).fill(NaN); let d0 = 0;
  for (const n of ["oldA", "oldX", "oldB"]) { const s = L.segs.find((q) => q.name === n); s.cells.forEach((i, k) => (d[i] = d0 + (k + 0.5) * s.dx)); d0 += s.len; }
  return { d, len: d0 };
}
// the pressure ahead of the flame (Review Focus 4) in every burnt cell outside the detonation and the ignition kernel
function orderHolds(L, B, ign) {
  const c0 = L.cells[ign]; let bad = 0, n = 0;
  L.cells.forEach((c, i) => { if (B.tFlame[i] === Infinity || B.tDet[i] < Infinity || Math.hypot(c.x - c0.x, c.y - c0.y) < 4.5) return; n++; if (!(B.tP[i] <= B.tFlame[i])) bad++; });
  return { bad, n };
}

test("until it fails the seal changes nothing: the mine is bit-identical to one without the old workings (full dust, stoppings at 52 kPa)", () => {
  const run = (layout) => {
    const L = M.makeLayout(layout); M.makeParts(L);
    const B = M.makeBlast(L), SW = Object.assign(M.defaultSwitches(), { dustOut: 0.5, dustIn: 0.5 });
    B.load(L.cells.map((c) => (L.segs[c.seg].kind === "heading" ? 0.095 : 0)), SW);
    const h = L.segs.find((s) => s.kind === "heading"); B.ignite(h.cells[h.n - 1]);
    runBlast(B, 60, { sealKPa: null });
    return B;
  };
  const a = run({ sealed: false }), b = run({});
  assert.equal(a.steps, b.steps, "the same steps");
  for (const k of ["pMax", "tFlame", "tP", "p"]) for (let i = 0; i < a[k].length; i++) assert.ok(a[k][i] === b[k][i], k + " at cell " + i);
  assert.ok(!b.sealOpen[0] && oldCells(b._L).every((i) => b.tFlame[i] === Infinity && b.pMax[i] === 0), "nothing reached the old workings");
  console.log("# held seal: " + b.steps + " steps, identical to the mine without the old workings in pMax, tFlame, tP and p");
});

test("every side port, and the seal, has all four neighbour entries (the flame can reach the cells by r5), on both grids", () => {
  for (const dx of [2, 1]) {
    const L = M.makeLayout(), B = M.makeBlast(L, { dx }), F = B.faces;
    let ports = 0;
    for (let f = 0; f < F.ft.length; f++) {
      if (F.ft[f] !== F.SIDE && F.ft[f] !== F.SEAL) continue;
      ports++;
      const has = (a, b) => B.neighbours(a).some(([o, ff]) => o === b && ff === f);
      for (const h of [F.fc1[f], F.fh2[f]]) assert.ok(has(h, F.fc2[f]) && has(F.fc2[f], h), "dx " + dx + ": port " + f + " between " + h + " and " + F.fc2[f]);
    }
    assert.equal(ports, 10, "nine tees and the seal");
    // and every cell joined by an in-segment face knows both its neighbours
    for (let b = 0; b < B.N; b++) assert.ok(B.neighbours(b).every(([o]) => o >= 0 && o < B.N), "cell " + b);
  }
});

test("the flame lights cut 5 right up to r5 in a full-dust page case (it couldn't before the neighbour fix)", () => {
  const ever = new Set();
  // (on the mine without the old workings: with them, the old 2 NF sizing happens to drop other entries than cut 5's, and
  // this test passes even with the bug back in; without them it fails with it, checked, so this is the run that catches a
  // revert of the fix)
  const L0 = M.makeLayout({ sealed: false }), cut5 = L0.segs.find((s) => s.name === "cut5");
  // (every substep: a cell can light and burn out within one frame)
  const r = pageCase(BRATTICE, { layout: { sealed: false }, sub: (b) => { for (const i of cut5.cells.slice(-12)) if (b.cells.lit[b.map[i]]) ever.add(b.map[i]); } });
  const ends = new Set(cut5.cells.slice(-12).map((i) => r.B.map[i]));
  assert.equal(ever.size, ends.size, "lit: " + ever.size + " of the last " + ends.size + " blast cells of cut 5");
});

test("the default seal, 120 psi (827 kPa), holds in every page case on both grids; the old workings never join in", () => {
  const out = [];
  for (const [name, c, dx] of [["brattice down 20 min, full dust", BRATTICE, 2], ["fan off 1 h, full dust", FAN_OFF, 2], ["fan off 1 h, full dust", FAN_OFF, 1], ["brattice down, 85 % stone dust", STONE, 2], ["fan off, 85 % stone dust", STONE_FAN_OFF, 2]]) {
    const r = pageCase(c, { dx });
    assert.ok(!r.B.sealOpen[0], name + ": the seal held");
    assert.ok(r.peak < 827e3, name + ": " + kPa(r.peak) + " kPa across it");
    assert.ok(oldCells(r.L).every((i) => r.B.tFlame[i] === Infinity && r.B.pMax[i] === 0), name + ": nothing in the old workings");
    assert.ok(r.L.cells.every((cc, i) => !(r.B.tDet[i] < Infinity)), name + ": no detonation anywhere");
    out.push(name + " (" + dx + " m) " + kPa(r.peak) + " kPa");
  }
  console.log("# 120 psi seal holds; most across it: " + out.join("; "));
});

test("a methane flash (85 % stone dust) never breaches even the 50 psi seal whose inerting has lapsed", () => {
  const out = [];
  for (const [name, c] of [["brattice down", STONE], ["fan off 1 h", STONE_FAN_OFF]]) {
    const r = pageCase(c, { sw: { seal50: true } });
    assert.ok(!r.B.sealOpen[0] && r.peak < 345e3, name + ": " + kPa(r.peak) + " kPa");
    assert.ok(oldCells(r.L).every((i) => r.B.tFlame[i] === Infinity), name + ": nothing burnt in the old workings");
    out.push(name + " " + kPa(r.peak) + " kPa");
  }
  console.log("# 50 psi seal, 85 % stone dust: " + out.join("; "));
});

// the chain with the lapse: the seal fails, the flame goes in, DDT inside, a detonation through the old workings that stays
// there, and a blast and burnt gas back out
function chain(r, label, canonical) {
  const { L, B } = r, { d, len } = along(L), old = oldCells(L);
  assert.ok(B.sealOpen[0], label + ": the seal failed (" + kPa(r.peak) + " kPa across it)");
  assert.ok(B.ddt && L.cells[B.ddt.cell].area === "sealed", label + ": DDT inside the old workings" + (B.ddt ? " (at x " + B.ddt.x + ")" : ""));
  // the detonation: where it ran, its speed (a least-squares line of distance against tDet, from 10 m past the DDT), and
  // the pressure behind its shock (not within 10 m of the dead end, where it reflects)
  const x0 = d[B.ddt.cell], det = old.filter((i) => B.tDet[i] < Infinity), P = det.filter((i) => d[i] > x0 + 10).map((i) => [d[i], B.tDet[i], B.pMax[i]]);
  const n = P.length, mx = P.reduce((s, a) => s + a[0], 0) / n, mt = P.reduce((s, a) => s + a[1], 0) / n;
  let sxt = 0, stt = 0; for (const a of P) { sxt += (a[0] - mx) * (a[1] - mt); stt += (a[1] - mt) ** 2; }
  const D = sxt / stt, behind = P.filter((a) => a[0] < len - 10).map((a) => a[2]).sort((a, b) => a - b), endP = Math.max(...P.map((a) => a[2]));
  assert.ok(D >= 1450 && D <= 1950, label + ": detonation " + D.toFixed(0) + " m/s");
  // Ruling 13's window, 1.0 to 2.5 MPa, on the canonical grid; on 1 m the partial reflections ahead of the 0.6 falls and at
  // the bend reach about 3 MPa (the spread, stated), so there only the median is held to it
  const pm = behind[behind.length >> 1];
  if (canonical) assert.ok(behind[0] >= 1.0e6 && behind[behind.length - 1] <= 2.5e6, label + ": behind the shock " + (behind[0] / 1e6).toFixed(2) + " to " + (behind[behind.length - 1] / 1e6).toFixed(2) + " MPa (Ruling 13)");
  else assert.ok(behind[0] >= 1.0e6 && pm <= 2.5e6, label + ": behind the shock " + (behind[0] / 1e6).toFixed(2) + " MPa at least, median " + (pm / 1e6).toFixed(2));
  // it ran the old workings from the DDT to the dead end, and nothing outside them detonated (the gas there isn't detonable)
  assert.ok(det.length >= 0.9 * old.length * ((len - x0) / len), label + ": " + det.length + " of " + old.length + " cells detonated");
  assert.ok(L.cells.every((c, i) => !(B.tDet[i] < Infinity) || c.area === "sealed"), label + ": no detonation outside the seal");
  assert.ok(old.every((i) => B.tFlame[i] < Infinity), label + ": all of the old workings burnt");
  // the shock alone didn't light it: the fresh gas's ignition integral stayed short of 1 until the flame got there (the
  // detonation came from the DDT criterion)
  const o = orderHolds(L, B, r.ig);
  assert.equal(o.bad, 0, label + ": the pressure came first in every burnt cell outside the detonation and the kernel (" + o.n + ")");
  assert.ok(r.ind < 1, label + ": the ignition integral before the flame reached " + r.ind.toFixed(4) + " at most in the old workings");
  return { D, x0, behind, endP, det: det.length, ind: r.ind };
}

test("the 50 psi seal with its inerting lapsed, fan off 1 h, full dust (the demo's detonation): it breaches on both grids and the old workings detonate", () => {
  const out = [];
  for (const dx of [2, 1]) {
    const r = pageCase(FAN_OFF, { dx, sw: { seal50: true } }), c = chain(r, dx + " m", dx === 2);
    out.push(dx + " m: seal failed at " + r.B.sealAt[0].toFixed(3) + " s (" + kPa(r.peak) + " kPa), DDT " + c.x0.toFixed(0) + " m in at " + r.B.ddt.t.toFixed(3) + " s, " + c.D.toFixed(0) + " m/s, " + (c.behind[0] / 1e6).toFixed(2) + "-" + (c.behind[c.behind.length - 1] / 1e6).toFixed(2) + " MPa behind the shock (median " + (c.behind[c.behind.length >> 1] / 1e6).toFixed(2) + "), " + (c.endP / 1e6).toFixed(2) + " MPa at the dead end, ignition integral before the flame " + c.ind.toFixed(4) + " at most");
  }
  console.log("# fan off, 50 psi lapsed: " + out.join("; "));
});

// the demo tour's own cases (Ruling 40): scenario B is the fan-off case above with the methane monitor bypassed as well (the
// miner cuts on, so the face's gas goes higher); scenario C is the same with the stone dust left at 85 %
const TOUR_B = [{ fan: 0, drainage: false, dustOut: 0.5, dustIn: 0.5, monitor: "bypassed", seal50: true }, 3600], TOUR_C = [{ fan: 0, drainage: false, monitor: "bypassed", seal50: true }, 3600];
test("the tour's scenario B (fan off 1 h, monitor bypassed, drainage off, full dust, 50 psi lapsed): it breaches on both grids and the old workings detonate", () => {
  const out = [];
  for (const dx of [2, 1]) {
    const r = pageCase(TOUR_B, { dx }), c = chain(r, "B, " + dx + " m", dx === 2), face = r.V.ch4[r.L.segs.find((s) => s.kind === "heading").cells.slice(-1)[0]];
    out.push(dx + " m: lit in " + (100 * r.V.ch4[r.ig]).toFixed(1) + " % (face " + (100 * face).toFixed(0) + " %), seal failed at " + r.B.sealAt[0].toFixed(3) + " s (" + kPa(r.peak) + " kPa), DDT " + c.x0.toFixed(0) + " m in at " + r.B.ddt.t.toFixed(3) + " s, " + c.D.toFixed(0) + " m/s, " + (c.behind[0] / 1e6).toFixed(2) + "-" + (c.behind[c.behind.length - 1] / 1e6).toFixed(2) + " MPa behind the shock (median " + (c.behind[c.behind.length >> 1] / 1e6).toFixed(2) + "), " + (c.endP / 1e6).toFixed(2) + " MPa at the dead end");
  }
  console.log("# tour B: " + out.join("; "));
});

test("the tour's scenario C (the same, stone dust at 85 %): a methane flash; the 50 psi seal holds on both grids and nothing burns behind it", () => {
  const out = [];
  for (const dx of [2, 1]) {
    const r = pageCase(TOUR_C, { dx });
    assert.ok(!r.B.sealOpen[0] && r.peak < 345e3, "C, " + dx + " m: " + kPa(r.peak) + " kPa across the seal");
    assert.ok(oldCells(r.L).every((i) => r.B.tFlame[i] === Infinity) && !r.B.ddt, "C, " + dx + " m: nothing burnt in the old workings, no DDT");
    const reach = r.L.cells.filter((c, i) => r.B.tFlame[i] < Infinity && c.area !== "face" && c.area !== "haulage").length;
    assert.equal(reach, 0, "C, " + dx + " m: no flame outside the face and the belt road's inbye end");
    out.push(dx + " m: " + kPa(r.peak) + " kPa across the seal, flame " + r.L.cells.filter((c, i) => r.B.tFlame[i] < Infinity).length + " cells");
  }
  console.log("# tour C: " + out.join("; "));
});

test("the 50 psi seal with its inerting lapsed, brattice down 20 min, full dust: it breaches on the canonical 2 m grid (canonical-only, Ruling 20)", () => {
  const r = pageCase(BRATTICE, { sw: { seal50: true } }), c = chain(r, "2 m", true);
  console.log("# brattice down, 50 psi lapsed, 2 m: seal failed at " + r.B.sealAt[0].toFixed(3) + " s (" + kPa(r.peak) + " kPa), DDT " + c.x0.toFixed(0) + " m in at " + r.B.ddt.t.toFixed(3) + " s, " + c.D.toFixed(0) + " m/s, " + (c.behind[0] / 1e6).toFixed(2) + "-" + (c.behind[c.behind.length - 1] / 1e6).toFixed(2) + " MPa behind the shock (median " + (c.behind[c.behind.length >> 1] / 1e6).toFixed(2) + "), " + (c.endP / 1e6).toFixed(2) + " MPa at the dead end, ignition integral before the flame " + c.ind.toFixed(4) + " at most");
});

test("reset restores the seal; a load after a failure keeps it open with air behind it; clone carries it", () => {
  const L = M.makeLayout(), B = M.makeBlast(L), old = oldCells(L), X = (i) => B.cells.Us[0][B.map[i]] / B.cells.U0[B.map[i]];
  B.load(null, null);
  assert.ok(!B.sealOpen[0] && old.every((i) => Math.abs(X(i) - 0.0550) < 0.001), "9.5 % methane (5.5 % by mass) behind the seal");
  assert.ok(B.openSeal("seal1") && !B.openSeal(1) && B.sealOpen[0]);
  const K = B.clone(); assert.ok(K.sealOpen[0], "the clone's seal is open too");
  B.reset();
  assert.ok(!B.sealOpen[0] && B.sealAt[0] === Infinity, "reset shuts it");
  B.load(null, null, { sealGone: true });
  assert.ok(B.sealOpen[0] && old.every((i) => X(i) === 0), "after a failure: open, air behind it");
  B.load(null, null);
  assert.ok(!B.sealOpen[0], "a plain load shuts it again");
  assert.equal(B.sealDp("nope"), 0); assert.equal(B.openSeal(7), false);
});

test("no air and no gas from the ventilation in the old workings, and Light it never lights them", () => {
  const L = M.makeLayout(), P = M.makeParts(L), A = M.makeAlive(L, P), SW = Object.assign(M.defaultSwitches(), { fan: 0, drainage: false }), V = M.makeVent(L).solve(SW), SH = M.makeShift(L, P, A);
  for (let k = 0; k < 3600; k++) SH.step(1, SW, V);
  const old = oldCells(L);
  assert.ok(old.every((i) => V.ch4[i] === 0 && V.q[i] === 0), "nothing in them");
  const ig = SH.lightIt(V).find((e) => e.kind === "ignite");
  assert.ok(ig && L.cells[ig.cell].area !== "sealed");
});
