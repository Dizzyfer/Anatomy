// The burning, against its calibration anchors: a methane ignition at the face (NIOSH: about 65 m of flame and about
// 100 kPa), deflagration to detonation in 60 m of 9.5 % with obstacles (Zipf et al. 2011: 1,512 to 1,863 m/s, 1.2 to 1.7 MPa),
// full dust running the whole mine, 80 % stone dust stopping the dust flame, and the pressure ahead of the flame everywhere
// (Review Focus 4).
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { tube, pathFrom, detSpeed, runBlast } from "./tube.mjs";

const { makeLayout, makeParts, makeBlast, defaultSwitches } = load(["layout.js", "models.js", "shift.js", "blast.js"], ["makeLayout", "makeParts", "makeBlast", "defaultSwitches"]);
const runs = {}; // kept for the order test at the end

// the mine with 9.5 % methane in the 20 m heading, lit at the face. o.parts: the machines in place; o.dust: the
// incombustible share in and out; o.coal: the coal dust lying in the roadways (kg/m3, 0 for none)
function face(o = {}) {
  const L = makeLayout(); if (o.parts !== false) makeParts(L);
  const B = makeBlast(L), SW = Object.assign(defaultSwitches(), { dustOut: o.dust ?? 0.85, dustIn: o.dust ?? 0.85 });
  B.load(L.cells.map((c) => (L.segs[c.seg].kind === "heading" ? 0.095 : 0)), SW, { coal: o.coal ?? 0.2 });
  const h = L.segs.find((s) => s.kind === "heading"), ign = h.cells[h.n - 1];
  B.ignite(ign); runBlast(B, o.tmax || 4);
  const d = pathFrom(L, ign);
  let reach = 0; L.cells.forEach((c, i) => { if (B.tFlame[i] < Infinity) reach = Math.max(reach, d[i]); });
  // the peak overpressure 30 m out from the face, along each way out (the intake, and across the last cut-through)
  const at30 = {}; L.cells.forEach((c, i) => { if (Math.abs(d[i] - 30) <= 0.5) at30[L.segs[c.seg].name] = B.pMax[i]; });
  return { L, B, d, reach, at30, ign };
}
const kPa = (v) => (v / 1e3).toFixed(0);

test("methane at the face, no dust (NIOSH: about 65 m of flame, about 100 kPa): 20 m of 9.5 % in the cleared heading", () => {
  // the NIOSH tests were in empty entries, so the calibration run clears the machines out of the roadways
  const r = face({ parts: false, coal: 0 });
  runs.face = r;
  assert.ok(r.reach >= 40 && r.reach <= 90, "flame reach " + r.reach.toFixed(1) + " m");
  for (const [s, p] of Object.entries(r.at30)) assert.ok(p >= 60e3 && p <= 140e3, "30 m out along " + s + ": " + kPa(p) + " kPa");
  assert.ok(Object.keys(r.at30).length >= 2);
  assert.equal(r.B.ddt, null, "no DDT");
  // with the machines in place: obstacles push the pressure up, and still no DDT (no window: logged)
  const m = face({ parts: true, coal: 0 });
  runs.faceMachines = m;
  assert.equal(m.B.ddt, null, "no DDT with the machines in");
  console.log("# face, cleared: reach " + r.reach.toFixed(1) + " m, 30 m out " + Object.entries(r.at30).map(([s, p]) => s + " " + kPa(p) + " kPa").join(", ") + "; with the machines: reach " + m.reach.toFixed(1) + " m, " + Object.entries(m.at30).map(([s, p]) => s + " " + kPa(p) + " kPa").join(", "));
});

test("NIOSH's own test (Sapko et al. 2000): 12 m of 10 % at a closed face in a straight entry gives about 65 m of flame and about 100 kPa", () => {
  const L = tube(400, { endA: "end", endB: "collar" }), B = makeBlast(L);
  B.load(L.cells.map((c) => (c.x < 12 ? 0.1 : 0)), null, { coal: 0 }); B.ignite(0); runBlast(B, 4);
  let reach = 0; L.cells.forEach((c, i) => { if (B.tFlame[i] < Infinity) reach = Math.max(reach, c.x); });
  const at = (x) => L.cells.findIndex((c) => c.x >= x), p30 = B.pMax[at(30)];
  // NIOSH's flame speeds (C-drift, gas only): 14 m/s over the first 4 m, 103 m/s from 4 to 26 m
  const v = (a, b) => (b - a) / (B.tFlame[at(b)] - B.tFlame[at(a)]);
  assert.ok(reach >= 50 && reach <= 80, "reach " + reach + " m");
  assert.ok(p30 >= 60e3 && p30 <= 140e3, "30 m out " + kPa(p30) + " kPa");
  assert.equal(B.ddt, null);
  runs.dDrift = { L, B, ign: 0 };
  console.log("# NIOSH D-drift: reach " + reach.toFixed(1) + " m, " + kPa(p30) + " kPa at 30 m; flame " + v(0, 4).toFixed(0) + " m/s over 0-4 m, " + v(4, 26).toFixed(0) + " m/s over 4-26 m");
});

test("9.5 % filling 60 m with obstacles: DDT; the detonation 1,450-1,950 m/s with 1.0-2.0 MPa behind its shock", () => {
  // a straight roadway closed at the face, open 400 m out; an obstacle taking 30 % of the section every 6 m over the first
  // 40 m of the gas, where the flame runs up (ours: about a shuttle car's or a bolter's share of the roadway, about 1.5
  // hydraulic diameters apart); the detonation is timed in the clear gas past them
  const L = tube(400, { endA: "end", endB: "collar" });
  for (let i = 0; i < 40; i++) if (i % 6 === 3) L.setBlock(i, 0.3);
  const B = makeBlast(L);
  B.load(L.cells.map((c) => (c.x < 60 ? 0.095 : 0)), null, { coal: 0 }); B.ignite(0); runBlast(B, 1.5);
  assert.ok(B.ddt, "DDT");
  const f = detSpeed(B, L, Math.max(B.ddt.x + 6, 42), 58);
  assert.ok(f.n >= 4, "detonated cells past DDT: " + f.n);
  assert.ok(f.D >= 1450 && f.D <= 1950, "detonation " + f.D.toFixed(0) + " m/s");
  assert.ok(Math.min(...f.p) >= 1.0e6 && Math.max(...f.p) <= 2.0e6, "behind the shock " + (Math.min(...f.p) / 1e6).toFixed(2) + " to " + (Math.max(...f.p) / 1e6).toFixed(2) + " MPa");
  runs.ddt = { L, B, ign: 0 };
  console.log("# DDT at " + B.ddt.x.toFixed(0) + " m, " + (B.ddt.t * 1000).toFixed(0) + " ms, front at " + B.ddt.v.toFixed(0) + " m/s (half CJ " + (B.ddt.D / 2).toFixed(0) + "); detonation " + f.D.toFixed(0) + " m/s over " + f.n + " cells, " + (Math.min(...f.p) / 1e6).toFixed(2) + "-" + (Math.max(...f.p) / 1e6).toFixed(2) + " MPa; " + B.ddts.length + " transition(s)");
});

test("full dust (50 % incombustible): the flame runs the whole roadway and up both shafts", () => {
  const r = face({ parts: true, dust: 0.5, tmax: 6 });
  runs.full = r;
  const { L, B } = r, unburnt = (kind) => L.cells.filter((c, i) => L.segs[c.seg].kind === kind && B.tFlame[i] === Infinity).length;
  for (const k of ["intake", "heading", "return"]) assert.equal(unburnt(k), 0, k + " cells left unburnt: " + unburnt(k));
  // a cut-through is a dead end at its stopping until that blows; burnt gas with no oxygen left can fill the end of it first,
  // and then the dust lifted there has nothing to burn with, so a few of its metres may stay unburnt
  const cuts = L.cells.filter((c) => L.segs[c.seg].kind === "cut").length;
  assert.ok(unburnt("cut") <= 0.1 * cuts, "cut-through cells left unburnt: " + unburnt("cut") + " of " + cuts);
  for (const n of ["shaftW", "shaftF"]) { const s = L.segs.find((q) => q.name === n), top = s.cells[s.n - 1]; assert.ok(B.tFlame[top] < Infinity, n + " flame at the collar"); assert.ok(s.cells.every((i) => B.tFlame[i] < Infinity), n + " all the way up"); }
  const tTop = (n) => { const s = L.segs.find((q) => q.name === n); return B.tFlame[s.cells[s.n - 1]]; };
  console.log("# full dust: " + unburnt("cut") + " of " + cuts + " cut-through cells unburnt; flame at the downcast collar " + tTop("shaftW").toFixed(2) + " s, the upcast collar " + tTop("shaftF").toFixed(2) + " s; peak " + kPa(Math.max(...B.pMax)) + " kPa; " + (B.ddt ? "DDT at " + B.ddt.x.toFixed(0) + " m" : "no DDT") + "; doors lifted at " + (B.doorsAt || 0).toFixed(2) + " s");
});

test("80 % stone dust everywhere: the flame stops within the methane's own flame plus 30 m, and doesn't reach pit bottom", () => {
  const r = face({ parts: true, dust: 0.8, tmax: 6 }), m = face({ parts: true, coal: 0, tmax: 6 });
  runs.stone = r;
  // "the methane zone": where the methane's own flame went (the same gas with no dust at all), not just the 20 m it started in:
  // a methane flame carries on burning the gas it pushed ahead of it (NIOSH: 65 m from a 12 m zone)
  assert.ok(r.reach <= m.reach + 30, "flame " + r.reach.toFixed(1) + " m, methane alone " + m.reach.toFixed(1) + " m");
  const pb = r.L.cells.filter((c, i) => c.area === "pitbottom" || c.area === "shaft" || c.area === "surface").some((c) => r.B.tFlame[r.L.cells.indexOf(c)] < Infinity);
  assert.ok(!pb, "no flame at pit bottom, in the shafts or at the surface");
  console.log("# 80 % stone dust: flame " + r.reach.toFixed(1) + " m from the face (the methane alone " + m.reach.toFixed(1) + " m; the 20 m zone plus 30 m is 50 m); peak " + kPa(Math.max(...r.B.pMax)) + " kPa");
});

test("Review Focus 4: the pressure (5 kPa) arrives before the flame in every cell but the ignition kernel's", () => {
  for (const [name, r] of Object.entries(runs)) {
    const { L, B } = r;
    // the ignition kernel: the first 4 m from where it was lit (NIOSH's first zone). There the flame creeps at 20 m/s or so
    // and the pressure rises evenly through the whole gas zone; no pressure front has formed yet to arrive first, and at
    // any ignition the flame is there before the pressure rises
    const d = r.d || L.cells.map((c) => Math.abs(c.x - L.cells[r.ign].x)), inK = (i) => d[i] <= 4;
    const kernel = L.cells.filter((c, i) => inK(i)).length;
    const bad = [];
    L.cells.forEach((c, i) => { if (!inK(i) && B.tFlame[i] < Infinity && !(B.tP[i] <= B.tFlame[i] + 1e-3)) bad.push(i + " tP " + B.tP[i] + " tF " + B.tFlame[i]); });
    assert.equal(bad.length, 0, name + ": " + bad.slice(0, 5).join("; "));
    // (a detonation born from DDT runs into gas the fast flame's precursor has already squeezed, so there too the pressure
    // leads; in undisturbed gas the two come together within a cell's transit: blast.test.mjs, the long pipe)
    // and where it was lit, the flame came first (as at any ignition)
    if (r.ign !== undefined) assert.ok(B.tFlame[r.ign] < B.tP[r.ign], name + ": lit before the pressure rose there");
    assert.ok(["p", "u", "T", "pMax"].every((k) => B[k].every(Number.isFinite)), name + " finite");
    console.log("# order, " + name + ": " + L.cells.filter((c, i) => B.tFlame[i] < Infinity).length + " cells burnt; outside the " + kernel + " cells of the kernel, the pressure came first in every one");
  }
});
