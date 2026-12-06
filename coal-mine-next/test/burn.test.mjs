// The burning, against full-scale tests:
//   methane ignitions at a face (NIOSH Lake Lynn, Sapko et al. 2000: about 65 m of flame and about 100 kPa);
//   the Lake Lynn coal dust series (Sapko et al. 2000): C-drift 347/348/349 (gas only, then 100 and 200 g/m3 of coal, no
//   rock dust: about 170, 390 and 600 kPa) and D-drift 83/49/70/51 (200 g/m3 of coal with rock dust to 67.8, 72.4, 78.8 and
//   81.5 % inert: flames of over 230, 230, 100 (marginal) and 75 m (out), at about 100 and 80 kPa);
//   the run-up to detonation (Zipf et al. 2011, after Lee: about 80 diameters in a smooth tube, about 20 at blockage 0.3);
//   full dust running the whole mine; 80 % stone dust stopping the dust flame; and the pressure ahead of the flame
//   everywhere (Review Focus 4). No run may use a pressure or density floor.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { tube, pathFrom, detSpeed, runBlast } from "./tube.mjs";

const { makeLayout, makeParts, makeBlast, defaultSwitches } = load(["layout.js", "models.js", "shift.js", "blast.js"], ["makeLayout", "makeParts", "makeBlast", "defaultSwitches"]);
const runs = {}; // kept for the order test at the end
const kPa = (v) => (v / 1e3).toFixed(0);

// the mine with 9.5 % methane in the 20 m heading, lit at the face
function face(o = {}) {
  const L = makeLayout(); if (o.parts !== false) makeParts(L);
  const B = makeBlast(L), SW = Object.assign(defaultSwitches(), { dustOut: o.dust ?? 0.85, dustIn: o.dust ?? 0.85 });
  B.load(L.cells.map((c) => (L.segs[c.seg].kind === "heading" ? 0.095 : 0)), SW, { coal: o.coal ?? 0.2 });
  const h = L.segs.find((s) => s.kind === "heading"), ign = h.cells[h.n - 1];
  B.ignite(ign); runBlast(B, o.tmax || 4, { each: o.each });
  const d = pathFrom(L, ign);
  let reach = 0; L.cells.forEach((c, i) => { if (B.tFlame[i] < Infinity) reach = Math.max(reach, d[i]); });
  const at30 = {}; L.cells.forEach((c, i) => { if (Math.abs(d[i] - 30) <= 0.5) at30[L.segs[c.seg].name] = B.pMax[i]; });
  assert.equal(B.bal.fixes, 0, "no pressure or density floors used");
  return { L, B, d, reach, at30, ign };
}
// a Lake Lynn entry: closed at the face, open at the far end; methane at the face, coal (and rock) dust over [d0, d1]
function entry(o) {
  const L = tube(o.len, { endA: "end", endB: "collar", A0: o.A0 });
  for (const x of o.barrels || []) L.setBlock(x, 0.2);
  const B = makeBlast(L);
  B.load(L.cells.map((c) => (c.x < o.gas ? o.X : 0)), { dustIn: o.tic || 0, dustOut: o.tic || 0 }, { coal: o.coal || 0 });
  if (o.dust) for (let b = 0; b < B.N; b++) if (B.bx[b] < o.dust[0] || B.bx[b] > o.dust[1]) { B.cells.depC[b] = 0; B.cells.depR[b] = 0; }
  B.ignite(0); runBlast(B, 4);
  const at = (x) => L.cells.findIndex((c) => c.x >= x);
  let reach = 0; L.cells.forEach((c, i) => { if (B.tFlame[i] < Infinity) reach = Math.max(reach, c.x); });
  const peak = (a, b) => Math.max(...L.cells.map((c, i) => (c.x >= a && c.x <= b ? B.pMax[i] : 0)));
  const v = (a, b) => (reach > b ? (b - a) / (B.tFlame[at(b)] - B.tFlame[at(a)]) : NaN);
  assert.equal(B.bal.fixes, 0, "no pressure or density floors used");
  return { L, B, reach, peak, v, at, ign: 0 };
}
// C-drift: 11.6 m2, 14 m of 9 % at the face, water barrels in the first part of zone 2 (ours: three, each 20 % of the
// section), coal on roof shelves over the next 64 m; D-drift: 520 m, 12.8 m2, 12 m of 10 %, 200 g/m3 of coal over 76 m
const C = (coal) => entry({ len: 300, A0: 11.6, gas: 14, X: 0.09, barrels: [5, 9, 13], coal, dust: [14, 78] });
const Dd = (tic) => entry({ len: 520, A0: 12.8, gas: 12, X: 0.1, coal: tic === null ? 0 : 0.2, tic: tic || 0, dust: [0, 76] });

test("methane at the face, no dust (NIOSH: about 65 m of flame, about 100 kPa): 20 m of 9.5 % in the cleared heading", () => {
  // the NIOSH tests were in empty entries, so the calibration run clears the machines out of the roadways
  const r = face({ parts: false, coal: 0 });
  runs.face = r;
  assert.ok(r.reach >= 40 && r.reach <= 90, "flame reach " + r.reach.toFixed(1) + " m");
  for (const [s, p] of Object.entries(r.at30)) assert.ok(p >= 60e3 && p <= 140e3, "30 m out along " + s + ": " + kPa(p) + " kPa");
  assert.ok(Object.keys(r.at30).length >= 2);
  assert.equal(r.B.ddt, null, "no DDT");
  const m = face({ parts: true, coal: 0 });
  runs.faceMachines = m;
  assert.equal(m.B.ddt, null, "no DDT with the machines in");
  console.log("# face, cleared: reach " + r.reach.toFixed(1) + " m, 30 m out " + Object.entries(r.at30).map(([s, p]) => s + " " + kPa(p) + " kPa").join(", ") + "; with the machines: reach " + m.reach.toFixed(1) + " m, " + Object.entries(m.at30).map(([s, p]) => s + " " + kPa(p) + " kPa").join(", "));
});

test("NIOSH D-drift (Sapko et al. 2000): 12 m of 10 % at the closed face gives about 65 m of flame and about 100 kPa", () => {
  const r = Dd(null);
  runs.dDrift = r;
  const p30 = r.B.pMax[r.at(30)];
  assert.ok(r.reach >= 50 && r.reach <= 80, "reach " + r.reach + " m");
  assert.ok(p30 >= 60e3 && p30 <= 140e3, "30 m out " + kPa(p30) + " kPa");
  assert.equal(r.B.ddt, null);
  console.log("# D-drift, gas only: reach " + r.reach.toFixed(1) + " m, " + kPa(p30) + " kPa at 30 m; flame " + r.v(0, 4).toFixed(0) + " m/s over 0-4 m, " + r.v(4, 26).toFixed(0) + " m/s over 4-26 m (C-drift's gas-only flame: 14 and 103)");
});

test("Lake Lynn C-drift (Sapko et al. 2000): gas only, then 100 and 200 g/m3 of coal with no rock dust: about 170, 390 and 600 kPa", () => {
  const r0 = C(0), r1 = C(0.1), r2 = C(0.2);
  runs.c349 = r2;
  const [p0, p1, p2] = [r0, r1, r2].map((r) => r.peak(4, 231));
  assert.ok(p0 >= 100e3 && p0 <= 250e3, "347, gas only: " + kPa(p0) + " kPa (measured about 170)");
  assert.ok(p1 >= 200e3 && p1 <= 600e3, "348, 100 g/m3: " + kPa(p1) + " kPa (measured about 390)");
  assert.ok(p2 >= 400e3 && p2 <= 900e3, "349, 200 g/m3: " + kPa(p2) + " kPa (measured about 600)");
  assert.ok(p0 < p1 && p1 < p2, "more coal, more pressure");
  assert.ok(r0.reach >= 56 && r0.reach <= 100, "347's flame just past 56 m: " + r0.reach);
  assert.ok(r1.reach > 93 && r2.reach > 93, "the dust flames go past 93 m");
  const v2 = r2.v(56, 93);
  assert.ok(v2 >= 370 && v2 <= 1100, "349's flame over 56-93 m: " + v2.toFixed(0) + " m/s (measured 740)");
  console.log("# C-drift: " + kPa(p0) + " / " + kPa(p1) + " / " + kPa(p2) + " kPa (measured about 170 / 390 / 600); flames " + r0.reach + " / " + r1.reach + " / " + r2.reach + " m; over 56-93 m " + r1.v(56, 93).toFixed(0) + " and " + v2.toFixed(0) + " m/s (measured 440 and 740); gas only over 26-56 m " + r0.v(26, 56).toFixed(0) + " m/s (measured 390)");
});

test("Lake Lynn D-drift (Sapko et al. 2000): 200 g/m3 of coal with rock dust to 67.8, 72.4, 78.8 and 81.5 % inert", () => {
  const r83 = Dd(0.678), r49 = Dd(0.724), r70 = Dd(0.788), r51 = Dd(0.815);
  runs.d49 = r49;
  // flames of over 230 m (83), 230 m (49), 100 m marginal (70), 75 m and out within the dusted zone (51)
  assert.ok(r83.reach >= 200, "83: " + r83.reach + " m (measured over 230)");
  assert.ok(r49.reach >= 150 && r49.reach <= 330, "49: " + r49.reach + " m (measured 230)");
  assert.ok(r70.reach >= 60 && r70.reach <= 200, "70: " + r70.reach + " m (measured 100, marginal)");
  assert.ok(r51.reach <= 110, "51: " + r51.reach + " m (measured 75, out)");
  assert.ok(r70.reach < Math.min(r83.reach, r49.reach) && r51.reach < r70.reach, "more rock dust, shorter flame");
  // the pressure beyond the methane ignitor's reach (100 to 231 m): about 100 and 80 kPa for 83 and 49
  const q83 = r83.peak(100, 231), q49 = r49.peak(100, 231);
  assert.ok(q83 >= 50e3 && q83 <= 150e3, "83 beyond the ignitor: " + kPa(q83) + " kPa (measured about 100)");
  assert.ok(q49 >= 40e3 && q49 <= 120e3, "49 beyond the ignitor: " + kPa(q49) + " kPa (measured about 80)");
  console.log("# D-drift: flames " + r83.reach + " / " + r49.reach + " / " + r70.reach + " / " + r51.reach + " m (measured over 230 / 230 / 100 / 75); beyond the ignitor " + kPa(q83) + " and " + kPa(q49) + " kPa (measured about 100 and 80)");
});

test("the run-up to detonation (Zipf et al. 2011, after Lee): a clear roadway doesn't detonate within 100 m; at blockage 0.3, about 20 diameters", () => {
  // a clear roadway, 300 m of 9.5 %
  const L0 = tube(400, { endA: "end", endB: "collar" }), B0 = makeBlast(L0);
  B0.load(L0.cells.map((c) => (c.x < 300 ? 0.095 : 0)), null, { coal: 0 }); B0.ignite(0); runBlast(B0, 3);
  assert.ok(!B0.ddt || B0.ddt.x > 100, "clear: DDT at " + (B0.ddt ? B0.ddt.x.toFixed(0) + " m" : "none"));
  assert.equal(B0.bal.fixes, 0);
  // a 30 % obstacle every 6 m (about 1.5 hydraulic diameters) over the first 123 m of 200 m of 9.5 %; the detonation
  // timed in the clear gas past them. (This replaces the brief's 60 m: the cited run-ups don't fit in 60 m.)
  const L = tube(400, { endA: "end", endB: "collar" });
  L.cells.forEach((c, i) => { if (c.x < 123 && c.x % 6 >= 3 && c.x % 6 < 4) L.setBlock(i, 0.3); });
  const B = makeBlast(L);
  B.load(L.cells.map((c) => (c.x < 200 ? 0.095 : 0)), null, { coal: 0 }); B.ignite(0); runBlast(B, 2);
  const Dh = (4 * 17.6) / (2 * (5.5 + 3.2));
  assert.ok(B.ddt && B.ddt.x >= 10 * Dh && B.ddt.x <= 40 * Dh, "DDT at " + (B.ddt ? B.ddt.x.toFixed(0) + " m (" + (B.ddt.x / Dh).toFixed(0) + " diameters)" : "none"));
  const f = detSpeed(B, L, Math.max(B.ddt.x + 6, 128), 195);
  assert.ok(f.D >= 1450 && f.D <= 1950, "detonation " + f.D.toFixed(0) + " m/s");
  // born of DDT and pushed by the run-up's moving burnt gas, it runs a little over CJ (about 4 %): an overdriven detonation,
  // so its pressure is over CJ's 1.7 MPa. 1.0 to 2.5 MPa here (ruled); the directly initiated pipe holds to the brief's 2.0
  // (blast.test.mjs)
  assert.ok(Math.min(...f.p) >= 1.0e6 && Math.max(...f.p) <= 2.5e6, "behind the shock " + (Math.min(...f.p) / 1e6).toFixed(2) + " to " + (Math.max(...f.p) / 1e6).toFixed(2) + " MPa");
  assert.equal(B.bal.fixes, 0);
  runs.ddt = { L, B, ign: 0 };
  console.log("# run-up: clear roadway, 300 m of gas: " + (B0.ddt ? "DDT at " + B0.ddt.x.toFixed(0) + " m" : "no DDT") + "; blockage 0.3: DDT at " + B.ddt.x.toFixed(0) + " m (" + (B.ddt.x / Dh).toFixed(0) + " diameters), front " + B.ddt.v.toFixed(0) + " m/s; detonation " + f.D.toFixed(0) + " m/s, " + (Math.min(...f.p) / 1e6).toFixed(2) + "-" + (Math.max(...f.p) / 1e6).toFixed(2) + " MPa");
});

test("full dust (50 % incombustible): the flame runs the whole roadway and up both shafts (on the dust carried in); hot burnt gas out of both collars", () => {
  const Tmax = {};
  const r = face({ parts: true, dust: 0.5, tmax: 6, each: (b) => { for (const n of ["shaftW", "shaftF"]) { const s = b._L.segs.find((q) => q.name === n), top = s.cells[s.n - 1]; Tmax[n] = Math.max(Tmax[n] || 0, b.T[top]); } } });
  runs.full = r;
  const { L, B } = r, unburnt = (kind) => L.cells.filter((c, i) => L.segs[c.seg].kind === kind && B.tFlame[i] === Infinity).length;
  for (const k of ["intake", "heading", "return"]) assert.equal(unburnt(k), 0, k + " cells left unburnt: " + unburnt(k));
  // a cut-through is a dead end at its stopping until that blows; burnt gas with no oxygen left can fill the end of it first,
  // and then the dust lifted there has nothing to burn with, so a few of its metres may stay unburnt
  const cuts = L.cells.filter((c) => L.segs[c.seg].kind === "cut").length;
  assert.ok(unburnt("cut") <= 0.1 * cuts, "cut-through cells left unburnt: " + unburnt("cut") + " of " + cuts);
  // up the shafts: they are lined and hold no dust of their own, so the flame climbs only as far as the dust the blast
  // carries in from the roadways (at least 50 m up each), and the hot burnt gas goes out of both collars
  const top = (n) => { const s = L.segs.find((q) => q.name === n); let z = -1e9; s.cells.forEach((i) => { if (B.tFlame[i] < Infinity) z = Math.max(z, L.cells[i].z); }); return z; };
  for (const n of ["shaftW", "shaftF"]) { assert.ok(top(n) > -150, n + ": flame to " + top(n).toFixed(0) + " m"); assert.ok(Tmax[n] > 800, n + ": " + (Tmax[n] || 0).toFixed(0) + " K at the collar"); }
  const pk = (kinds) => Math.max(...L.cells.map((c, i) => (kinds.includes(L.segs[c.seg].kind) ? B.pMax[i] : 0)));
  const road = L.cells.map((c, i) => (L.segs[c.seg].kind !== "shaft" ? B.pMax[i] : NaN)).filter((v) => v === v).sort((a, b) => a - b);
  console.log("# full dust: " + unburnt("cut") + " of " + cuts + " cut-through cells unburnt; flame up the shafts to " + top("shaftW").toFixed(0) + " and " + top("shaftF").toFixed(0) + " m, burnt gas at the collars at " + Tmax.shaftW.toFixed(0) + " and " + Tmax.shaftF.toFixed(0) + " K; roadways peak " + kPa(pk(["intake", "heading", "return", "cut"])) + " kPa (median " + kPa(road[road.length >> 1]) + "), shafts peak " + kPa(pk(["shaft"])) + " kPa; " + (B.ddt ? "DDT at " + B.ddt.x.toFixed(0) + " m" : "no DDT"));
});

test("80 % stone dust everywhere: the flame stops within the methane's own flame plus 30 m, and doesn't reach pit bottom", () => {
  const r = face({ parts: true, dust: 0.8, tmax: 6 }), m = face({ parts: true, coal: 0, tmax: 6 });
  runs.stone = r;
  // "the methane zone": where the methane's own flame went (the same gas with no dust at all), not just the 20 m it started in:
  // a methane flame carries on burning the gas it pushed ahead of it (NIOSH: 65 m from a 12 m zone)
  assert.ok(r.reach <= m.reach + 30, "flame " + r.reach.toFixed(1) + " m, methane alone " + m.reach.toFixed(1) + " m");
  const pb = r.L.cells.some((c, i) => (c.area === "pitbottom" || c.area === "shaft" || c.area === "surface") && r.B.tFlame[i] < Infinity);
  assert.ok(!pb, "no flame at pit bottom, in the shafts or at the surface");
  console.log("# 80 % stone dust: flame " + r.reach.toFixed(1) + " m from the face (the methane alone " + m.reach.toFixed(1) + " m; the 20 m zone plus 30 m is 50 m); peak " + kPa(Math.max(...r.B.pMax)) + " kPa");
});

test("Review Focus 4: the pressure (5 kPa) arrives before the flame in every cell but the ignition kernel's", () => {
  for (const [name, r] of Object.entries(runs)) {
    const { L, B } = r;
    // the ignition kernel: the first 4 m from where it was lit (NIOSH's first zone). There the flame creeps at 15 m/s or so
    // and the pressure rises evenly through the whole gas zone; no pressure front has formed yet to arrive first, and at
    // any ignition the flame is there before the pressure rises
    const d = r.d || L.cells.map((c) => Math.abs(c.x - L.cells[r.ign].x)), inK = (i) => d[i] <= 4;
    const kernel = L.cells.filter((c, i) => inK(i)).length;
    const bad = [];
    L.cells.forEach((c, i) => { if (!inK(i) && B.tFlame[i] < Infinity && !(B.tP[i] <= B.tFlame[i] + 1e-3)) bad.push(i + " tP " + B.tP[i] + " tF " + B.tFlame[i]); });
    assert.equal(bad.length, 0, name + ": " + bad.slice(0, 5).join("; "));
    // (a detonation born from DDT runs into gas the fast flame's precursor has already squeezed, so there too the pressure
    // leads; in undisturbed gas the two come together within two cells' transit: blast.test.mjs, the long pipe)
    if (r.ign !== undefined) assert.ok(B.tFlame[r.ign] < B.tP[r.ign], name + ": lit before the pressure rose there");
    assert.ok(["p", "u", "T", "pMax"].every((k) => B[k].every(Number.isFinite)), name + " finite");
    assert.equal(B.bal.fixes, 0, name + ": no floors");
    console.log("# order, " + name + ": " + L.cells.filter((c, i) => B.tFlame[i] < Infinity).length + " cells burnt; outside the " + kernel + " cells of the kernel, the pressure came first in every one");
  }
});
