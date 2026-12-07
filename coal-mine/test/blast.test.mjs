// The explosion's gas dynamics: conservation in a closed box, a gas at rest staying at rest over any blockage, shock and
// detonation reflections, the CJ speed (theory and the solver's own detonation), the mine's stoppings and explosion doors,
// no NaN anywhere, and reset() and clone().
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { tube, detSpeed, runBlast, med } from "./tube.mjs";

const { makeLayout, makeParts, makeBlast, BLAST, defaultSwitches } = load(["layout.js", "models.js", "shift.js", "blast.js"], ["makeLayout", "makeParts", "makeBlast", "BLAST", "defaultSwitches"]);
const fill = (L, f) => L.cells.map((c, i) => f(c, i));

test("a closed box: mass, momentum and energy (heat in the gas plus the fuel's) conserved to round-off while it burns", () => {
  const L = tube(100, { endA: "end", endB: "end" });
  const B = makeBlast(L, { inviscid: true, consts: { Kh: 0, eps: 0 } });
  B.load(fill(L, (c) => (c.x < 40 ? 0.095 : 0)), null, { coal: 0 });
  B.ignite(0);
  const t0 = B.totals();
  runBlast(B, 3, { dt: 0.01, stopKPa: null });
  // (nothing booked for clipping: no species may be drawn below nought, so there is nothing to clip)
  const t1 = B.totals(), E0 = t0.en + t0.chem, E1 = t1.en + t1.chem + B.bal.wall + B.bal.rock + B.bal.char;
  assert.ok(B.bal.clip / t0.chem < 1e-9 && B.bal.clipKg / t0.mass < 1e-9, "clipped " + (B.bal.clip / t0.chem).toExponential(2) + " of the fuel's heat, " + (B.bal.clipKg / t0.mass).toExponential(2) + " of the mass");
  const burnt = 1 - t1.chem / t0.chem;
  assert.ok(burnt > 0.5, "it burnt " + (burnt * 100).toFixed(0) + " % of the methane");
  assert.ok(Math.abs(t1.mass - t0.mass) / t0.mass < 1e-12, "mass " + (t1.mass - t0.mass) / t0.mass);
  assert.ok(Math.abs(E1 - E0) / E0 < 1e-12, "energy " + (E1 - E0) / E0);
  // momentum: what the gas has equals what the end walls gave it
  assert.ok(Math.abs(t1.mom - t0.mom - B.bal.imp) < 1e-9 * Math.abs(B.bal.imp) + 1e-6, "momentum " + (t1.mom - t0.mom - B.bal.imp) + " against the walls' " + B.bal.imp);
  assert.equal(B.bal.fixes, 0, "no pressure or density floors used");
  console.log("# box: burnt " + (burnt * 100).toFixed(1) + " %, mass " + ((t1.mass - t0.mass) / t0.mass).toExponential(1) + ", energy " + ((E1 - E0) / E0).toExponential(1) + ", momentum " + (t1.mom - t0.mom - B.bal.imp).toExponential(1) + " kg m/s against " + B.bal.imp.toFixed(0) + ", clipped " + (B.bal.clip / t0.chem).toExponential(1));
});

test("a gas at rest stays at rest over any blockage (the area source is balanced face by face)", () => {
  const L = tube(80, { endA: "end", endB: "collar" });
  for (let i = 0; i < 80; i++) L.setBlock(i, (Math.sin(i * 1.7) * 0.5 + 0.5) * 0.7);
  const B = makeBlast(L, { inert: true });
  // hold: keep stepping (a quiet gas would otherwise end the blast after its first step, and the test would see nothing)
  B.load(null, null, { coal: 0 }); B.active = true; B.stage = "out"; B.hold = true;
  for (let k = 0; k < 100; k++) B.step(0.02, Infinity);
  assert.ok(B.t > 1.9, "it ran " + B.t.toFixed(2) + " s");
  const umax = Math.max(...B.u.map(Math.abs)), dp = Math.max(...B.p.map((p) => Math.abs(p - BLAST.p0)));
  assert.ok(umax < 1e-9 && dp < 1e-6, "u " + umax + " m/s, p off by " + dp + " Pa");
});

test("a shock in air reflects off a closed end at over three times its incident overpressure (and as ideal theory says)", () => {
  // a shock tube: 10 bar of air in the first 30 m drives a shock down 70 m of still air to a wall
  const L = tube(100, { endA: "end", endB: "end" });
  const B = makeBlast(L, { inviscid: true, inert: true });
  B.load(null, null, { coal: 0 }); B.active = true; B.stage = "out"; B.hold = true;
  L.cells.forEach((c, i) => { if (c.x < 30) B.setCell(i, { p: 10 * BLAST.p0 }); });
  const probe = L.cells.findIndex((c) => c.x >= 90), end = L.cells.length - 1;
  let inc = 0;
  for (let k = 0; k < 400 && B.t < 0.15; k++) { B.step(0.0005, Infinity); if (B.tP[end] === Infinity) inc = B.p[probe] - BLAST.p0; }
  const refl = B.pMax[end], k = refl / inc, g = BLAST.gamma, r = (inc + BLAST.p0) / BLAST.p0;
  // reflection of a step shock off a rigid wall: p5 / p2 = ((3 g - 1) r - (g - 1)) / ((g - 1) r + (g + 1))
  const p5 = (((3 * g - 1) * r - (g - 1)) / ((g - 1) * r + (g + 1))) * (inc + BLAST.p0) - BLAST.p0;
  assert.ok(inc > 100e3, "incident " + (inc / 1e3).toFixed(0) + " kPa");
  assert.ok(k > 3, "reflected " + (refl / 1e3).toFixed(0) + " kPa against incident " + (inc / 1e3).toFixed(0) + " kPa: " + k.toFixed(2) + "x");
  assert.ok(Math.abs(refl - p5) / p5 < 0.05, "reflected " + (refl / 1e3).toFixed(0) + " kPa against theory " + (p5 / 1e3).toFixed(0));
  console.log("# shock in air: incident " + (inc / 1e3).toFixed(0) + " kPa, reflected " + (refl / 1e3).toFixed(0) + " kPa (" + k.toFixed(2) + "x; ideal theory " + (p5 / 1e3).toFixed(0) + " kPa)");
});

test("a long pipe of 9.5 %: the CJ speed (theory, 1,750-1,900 m/s), the solver's own detonation, and its reflection at the closed end", () => {
  const cj = makeBlast(tube(10)).cjOf(0.095);
  assert.ok(cj.D >= 1750 && cj.D <= 1900, "CJ " + cj.D.toFixed(0) + " m/s");
  // Zipf et al. 2011: 1,512 to 1,863 m/s measured, 1.2 to 1.7 MPa behind the first shock
  const L = tube(300, { endA: "end", endB: "end" });
  const B = makeBlast(L, {});
  B.load(fill(L, () => 0.095), null, { coal: 0 });
  B.ignite(0, { det: true });
  const end = L.cells.length - 1;
  // the incident wave, before anything comes back off the end: its peak along the pipe, and the peak 10 to 30 m short of the end
  let inc = 0; const pInc = new Float64Array(L.cells.length);
  runBlast(B, 0.4, { dt: 0.0005, stopKPa: null, each: (b) => { if (b.tP[end] === Infinity) for (let i = 0; i < end; i++) { const op = b.p[i] - BLAST.p0; if (op > pInc[i]) pInc[i] = op; if (i >= end - 30 && i < end - 10) inc = Math.max(inc, op); } } });
  // inside the detonation the pressure and the flame arrive together, within two cells' transit (2 m at about 1,500 m/s each)
  const gap = Math.max(...L.cells.map((c, i) => (c.x > 10 && B.tDet[i] < Infinity ? Math.abs(B.tFlame[i] - B.tP[i]) : 0)));
  assert.ok(gap < (2 * 2) / 1500, "pressure and flame " + (gap * 1000).toFixed(2) + " ms apart (two cells' transit is 2.7 ms)");
  const f = detSpeed(B, L, 40, 280);
  f.p = L.cells.map((c, i) => [c.x, pInc[i]]).filter((a) => a[0] >= 40 && a[0] <= 280).map((a) => a[1]);
  const pm = med(f.p);
  assert.ok(f.D >= 1512 && f.D <= 1863 && f.D >= 0.9 * cj.D, "detonation " + f.D.toFixed(0) + " m/s against CJ " + cj.D.toFixed(0));
  // CJ is 1.71 MPa over ambient (Zipf et al. measured 1.2 to 1.7 MPa); the window is 1.0 to 2.1 MPa at the canonical CFL,
  // the top of it the von Neumann spike as 2 m cells catch it (Ruling 17)
  assert.ok(Math.min(...f.p) >= 1.0e6 && Math.max(...f.p) <= 2.1e6, "behind the shock " + (Math.min(...f.p) / 1e6).toFixed(2) + " to " + (Math.max(...f.p) / 1e6).toFixed(2) + " MPa");
  // the reflection: theory for a CJ detonation off a rigid wall is about 2.5 x p_CJ; Zipf et al. give about 2.54 x, 4.4 MPa
  const refl = B.pMax[end], k = refl / inc;
  assert.ok(k >= 2.2 && k <= 3.0 && refl > 3.5e6 && refl < 6e6, "reflected " + (refl / 1e6).toFixed(2) + " MPa, " + k.toFixed(2) + " x incident " + (inc / 1e6).toFixed(2));
  console.log("# pipe: CJ " + cj.D.toFixed(0) + " m/s, p_CJ " + (cj.p / 1e6).toFixed(2) + " MPa (abs); solver " + f.D.toFixed(0) + " m/s, " + (Math.min(...f.p) / 1e6).toFixed(2) + "-" + (Math.max(...f.p) / 1e6).toFixed(2) + " MPa (median " + (pm / 1e6).toFixed(2) + "); reflected " + (refl / 1e6).toFixed(2) + " MPa = " + k.toFixed(2) + " x incident " + (inc / 1e6).toFixed(2) + " MPa; pressure and flame within " + (gap * 1000).toFixed(2) + " ms in every detonated cell");
  // the same pipe without wall losses: the solver's speed meets the CJ speed
  const B2 = makeBlast(L, { consts: { Kh: 0, eps: 0, kRoad: 0 } });
  B2.load(fill(L, () => 0.095), null, { coal: 0 }); B2.ignite(0, { det: true }); runBlast(B2, 0.25, { dt: 0.0005, stopKPa: null });
  const f2 = detSpeed(B2, L, 40, 280);
  assert.ok(Math.abs(f2.D - cj.D) / cj.D < 0.06, "lossless " + f2.D.toFixed(0) + " against CJ " + cj.D.toFixed(0));
  console.log("# pipe without wall losses: " + f2.D.toFixed(0) + " m/s against CJ " + cj.D.toFixed(0));
});

// the mine itself, full dust, lit in 9.5 % in the heading
function mineBlast(o = {}) {
  const L = makeLayout(); makeParts(L);
  const B = makeBlast(L), SW = Object.assign(defaultSwitches(), { dustOut: o.dust ?? 0.5, dustIn: o.dust ?? 0.5 });
  const ch4 = L.cells.map((c) => (L.segs[c.seg].kind === "heading" ? 0.095 : 0));
  B.load(ch4, SW);
  const face = L.segs.find((s) => s.kind === "heading");
  B.ignite(face.cells[face.n - 1]);
  return { L, B, SW, ch4, ign: face.cells[face.n - 1] };
}
const finite = (B) => ["p", "u", "rho", "T", "Y", "dust", "pMax", "qMax"].every((k) => B[k].every(Number.isFinite));

test("the mine: stoppings hold as walls until opened, the upcast's doors lift at 5 kPa, and nothing goes NaN", () => {
  const { B } = mineBlast();
  let dpMax = 0, doorsAt = -1;
  runBlast(B, 2.5, { stopKPa: null, each: (b) => { dpMax = Math.max(dpMax, b.stopDp(2)); if (b.doorsOpen && doorsAt < 0) doorsAt = b.t; } });
  assert.ok(finite(B), "all finite");
  assert.equal(B.bal.fixes, 0, "no pressure or density floors used");
  assert.ok(dpMax > 52e3, "stopping 2 sees " + (dpMax / 1e3).toFixed(0) + " kPa across it while it stands");
  assert.ok(!B.stopOpen.some((v) => v), "none opened by themselves");
  assert.ok(B.doorsOpen && doorsAt > 0, "the doors lifted at " + doorsAt.toFixed(2) + " s");
  assert.ok(B.openStopping(2) && !B.openStopping(2), "opens once");
  assert.equal(B.stopDp("cut9"), 0);
  console.log("# mine: stopping 2 saw " + (dpMax / 1e3).toFixed(0) + " kPa; upcast doors lifted at " + doorsAt.toFixed(2) + " s");
});

test("reset() mid-burn gives a clean state, and the blast runs the same again; clone() carries on identically; no NaN", () => {
  const a = mineBlast(), B = a.B;
  runBlast(B, 0.6);
  assert.ok(B.active && finite(B));
  const C = B.clone();
  runBlast(B, 0.8); runBlast(C, 0.8);
  assert.ok(B.p.every((v, i) => v === C.p[i]) && B.tFlame.every((v, i) => v === C.tFlame[i]), "the clone carries on identically");
  B.reset();
  assert.ok(!B.active && B.t === 0 && B.stage === "out" && B.ddt === null);
  assert.ok(B.p.every((v) => Math.abs(v - BLAST.p0) < 1e-6) && B.u.every((v) => v === 0), "still air");
  assert.ok(B.flame.every((v) => v === 0) && B.det.every((v) => v === 0) && B.tP.every((v) => v === Infinity) && B.tFlame.every((v) => v === Infinity) && B.pMax.every((v) => v === 0));
  assert.ok(!B.stopOpen.some((v) => v) && !B.doorsOpen);
  // again from the same gas: the same blast as a fresh solver gives
  B.load(a.ch4, a.SW); B.ignite(a.ign); runBlast(B, 0.5);
  const F = mineBlast().B; runBlast(F, 0.5);
  assert.ok(B.p.every((v, i) => v === F.p[i]), "the same as a fresh one");
  assert.ok(finite(B));
  assert.equal(B.bal.fixes + C.bal.fixes, 0, "no pressure or density floors used");
});

test("an open collar with hot gas still inside it stays quiet (inflow is outside air at the atmosphere's total pressure)", () => {
  // a still column at 900 K and 100 Pa under ambient beside an open end: what comes in is outside air, and gently
  const L = tube(40, { endA: "end", endB: "collar" });
  const B = makeBlast(L, { inert: true });
  B.load(null, null, { coal: 0 }); B.active = true; B.stage = "out"; B.hold = true;
  L.cells.forEach((c, i) => B.setCell(i, { p: BLAST.p0 - 100, T: 900 }));
  let pm = 0, um = 0;
  for (let k = 0; k < 400; k++) { B.step(0.005, Infinity); pm = Math.max(pm, ...B.p.map((v) => Math.abs(v - BLAST.p0))); um = Math.max(um, ...B.u.map(Math.abs)); }
  assert.ok(B.t > 1.9, "it ran " + B.t.toFixed(2) + " s");
  // the column starts 100 Pa under: nothing should ever stray further than that, or move faster than a few m/s
  assert.ok(pm < 200 && um < 2, "pressure off by up to " + pm.toFixed(0) + " Pa, speeds up to " + um.toFixed(1) + " m/s");
  assert.equal(B.bal.fixes, 0);
  console.log("# hot column at an open collar: pressure within " + pm.toFixed(0) + " Pa of ambient, speeds under " + um.toFixed(1) + " m/s");
});

// One-dimensional references for a shock meeting a tee (all three legs of the same section). Derived here, stated in the
// README; no published data for this geometry is used.
// - Along the main line into the branch: the incident shock's gas driving a shock into the branch's still air from its
//   static pressure (none of its speed recovered at the corner: the lower bound) and from its stagnation pressure (all of
//   it: the upper bound). A branched duct's flow settles between them (Igra et al. 1998).
// - Any leg into the other two: "equal pressure", the static pressure the same on all three legs at the junction and the
//   mass conserved (the lower bound for the legs it leaves by), and "plenum", a reference: the junction a chamber at rest,
//   the incoming gas discharging into it at its static pressure (a jet whose kinetic energy is lost to heat there) and the
//   other legs drawing from its total state. It is not an upper bound: a lossless turn, all of the jet's energy kept,
//   would give the legs 107, 298 and 479 kPa for 117, 290 and 488 kPa incident, against the plenum's 71, 182 and 321.
//   Coming out of the branch, the two main legs should sit between equal pressure and (within 10 %) the plenum; along the
//   main line, the straight-on leg keeps its momentum and should do at least as well as the plenum's legs.
const JR = (() => {
  const g = BLAST.gamma, p1 = BLAST.p0, Rg = BLAST.R, T0 = BLAST.T0, r1 = p1 / (Rg * T0), cp = (g * Rg) / (g - 1);
  const post = (p2) => { const y = p2 / p1; return { p2, r2: (r1 * ((g + 1) * y + (g - 1))) / ((g - 1) * y + (g + 1)), u2: (p2 - p1) / Math.sqrt((r1 * ((g + 1) * p2 + (g - 1) * p1)) / 2) }; };
  // the incoming leg's state at pressure p, reached from the incident shock's gas by the reflected wave (a shock or a fan)
  const incoming = (s, p) => {
    const c2 = Math.sqrt((g * s.p2) / s.r2);
    if (p <= s.p2) return { u: s.u2 + ((2 * c2) / (g - 1)) * (1 - Math.pow(p / s.p2, (g - 1) / (2 * g))), r: s.r2 * Math.pow(p / s.p2, 1 / g) };
    const y = p / s.p2; return { u: s.u2 - (p - s.p2) * Math.sqrt(2 / ((g + 1) * s.r2) / (p + ((g - 1) / (g + 1)) * s.p2)), r: (s.r2 * ((g + 1) * y + (g - 1))) / ((g - 1) * y + (g + 1)) };
  };
  const bis = (lo, hi, f) => { for (let k = 0; k < 200; k++) { const m = 0.5 * (lo + hi); if (f(m) > 0) lo = m; else hi = m; } return 0.5 * (lo + hi); };
  return {
    // a shock driven into still air by gas at (p2, r2) at rest: its overpressure
    driven(dp, stag) {
      let { p2, r2, u2 } = post(p1 + dp);
      if (stag) { const M2 = u2 / Math.sqrt((g * p2) / r2), k = 1 + ((g - 1) / 2) * M2 * M2; r2 *= Math.pow(k, 1 / (g - 1)); p2 *= Math.pow(k, g / (g - 1)); }
      const fK = (pp, rk, pk) => (pp > pk ? (pp - pk) * Math.sqrt(2 / ((g + 1) * rk) / (pp + ((g - 1) / (g + 1)) * pk)) : ((2 * Math.sqrt((g * pk) / rk)) / (g - 1)) * (Math.pow(pp / pk, (g - 1) / (2 * g)) - 1));
      return bis(p1, p2, (m) => -(fK(m, r2, p2) + fK(m, r1, p1))) - p1;
    },
    equalP(dp) { const s = post(p1 + dp); return bis(p1 * 1.0001, s.p2 * 3, (m) => { const a = incoming(s, m), t = post(m); return a.r * a.u - 2 * t.r2 * t.u2; }) - p1; },
    plenum(dp) {
      const s = post(p1 + dp);
      const leg = (pJ, Tt) => { const pt = bis(p1 * 1.000001, pJ, (m) => Math.sqrt(Math.max(0, 2 * cp * Tt * (1 - Math.pow(m / pJ, (g - 1) / g)))) - post(m).u2); return { pt, m: (pJ / (Rg * Tt)) * Math.pow(pt / pJ, 1 / g) * post(pt).u2 }; };
      const tt = (pJ) => { const a = incoming(s, pJ); return { a, Tt: pJ / (a.r * Rg) + (a.u * a.u) / (2 * cp) }; };
      const pJ = bis(p1 * 1.0001, s.p2 * 4, (q) => { const { a, Tt } = tt(q); return a.r * a.u - 2 * leg(q, Tt).m; });
      return leg(pJ, tt(pJ).Tt).pt - p1;
    },
  };
})();
function teeNet(fromBranch, branchAtA) {
  const cells = [], segs = [], nodes = [];
  const node = (name, kind) => { nodes.push({ id: nodes.length, name, kind, segs: [] }); return nodes.length - 1; };
  const seg = (name, kind, a, b, x0, x1, y) => { const n = Math.abs(x1 - x0), sg = { id: segs.length, name, kind, a, b, n, dx: 1, A0: 17.6, cell0: cells.length, cells: [] }; for (let k = 0; k < n; k++) { cells.push({ x: x0 + ((x1 - x0) * (k + 0.5)) / n, y, z: 0, seg: sg.id, k, dx: 1, A0: 17.6, area: "haulage" }); sg.cells.push(cells.length - 1); } segs.push(sg); nodes[a].segs.push(sg.id); nodes[b].segs.push(sg.id); };
  const e1 = node("e1", fromBranch ? "collar" : "end"), j = node("j", "junction"), e2 = node("e2", "collar"), e3 = node("e3", fromBranch ? "end" : "collar");
  seg("in", "intake", e1, j, 0, 300, 0); seg("out", "intake", j, e2, 300, 600, 0);
  if (branchAtA) seg("cut1", "cut", j, e3, 0, 300, 1); else seg("cut1", "cut", e3, j, 0, 300, 1);
  const L = { cells, segs, nodes, dims: { roadW: 5.5, roadH: 3.2 }, blockage: () => 0 };
  // k counted from the junction along each leg
  const at = (n, k) => { const q = segs.find((x) => x.name === n), fromA = (n === "out") || (n === "cut1" && branchAtA); return q.cells[fromA ? k : q.n - 1 - k]; };
  return { L, at };
}
function teeRun(fromBranch, branchAtA, bar) {
  const { L, at } = teeNet(fromBranch, branchAtA);
  const B = makeBlast(L, { inert: true, inviscid: true, stoppings: 0, consts: { Kh: 0, eps: 0 } });
  B.load(null, null, { coal: 0 }); B.active = true; B.stage = "out"; B.hold = true;
  // the driver: the 40 m of the incoming leg furthest from the junction
  const leg = fromBranch ? "cut1" : "in";
  for (let k = 260; k < 300; k++) B.setCell(at(leg, k), { p: bar * BLAST.p0 });
  // 1.2 s: the shock is through the junction and 40 m on, and nothing has come back off the legs' far ends yet
  for (let k = 0; k < 2400; k++) B.step(0.0005, Infinity);
  return { inc: B.pMax[at(leg, 100)], near: B.pMax[at(leg, 1)], legs: fromBranch ? [B.pMax[at("in", 40)], B.pMax[at("out", 40)]] : [B.pMax[at("out", 40)], B.pMax[at("cut1", 40)]], B };
}

test("a shock at a cut-through junction, along the main line: the main line carries on, the branch gets what the junction's gas drives into it", () => {
  const out = [];
  for (const bar of [2, 5, 20, 60]) {
    const { inc, legs: [main, side], B } = teeRun(false, true, bar), r = JR.driven(inc, false), rs = JR.driven(inc, true), pl = JR.plenum(inc);
    assert.ok(main >= 0.95 * pl && main <= 1.05 * inc, "main " + (main / 1e3).toFixed(0) + " of " + (inc / 1e3).toFixed(0) + " kPa (the plenum's legs " + (pl / 1e3).toFixed(0) + ")");
    assert.ok(side >= 0.7 * r && side <= 1.1 * rs, "branch " + (side / 1e3).toFixed(0) + " kPa against the references " + (r / 1e3).toFixed(0) + " (static) and " + (rs / 1e3).toFixed(0) + " (stagnation)");
    assert.equal(B.bal.fixes, 0);
    out.push((inc / 1e3).toFixed(0) + " kPa: main " + (main / 1e3).toFixed(0) + " (plenum " + (pl / 1e3).toFixed(0) + "), branch " + (side / 1e3).toFixed(0) + " (static " + (r / 1e3).toFixed(0) + ", stagnation " + (rs / 1e3).toFixed(0) + ")");
  }
  console.log("# junction, along the main line: " + out.join("; "));
});

test("a shock at a cut-through junction, out of the branch: both main legs get what the junction passes on, and the junction is no wall (either way round)", () => {
  const out = [];
  for (const atA of [true, false]) for (const bar of [5, 20, 60]) {
    const { inc, near, legs: [a, b], B } = teeRun(true, atA, bar), eq = JR.equalP(inc), pl = JR.plenum(inc);
    for (const v of [a, b]) assert.ok(v >= 0.9 * eq && v <= 1.1 * pl, "a main leg " + (v / 1e3).toFixed(0) + " kPa against " + (eq / 1e3).toFixed(0) + " (equal pressure) to " + (pl / 1e3).toFixed(0) + " (plenum)");
    assert.ok(Math.abs(a - b) <= 0.02 * a, "the two legs alike: " + (a / 1e3).toFixed(0) + " and " + (b / 1e3).toFixed(0));
    // a wall would reflect it at 2.9 to 4.9 times: the branch beside the junction stays near the incident shock
    assert.ok(near <= 1.3 * inc, "the branch beside the junction " + (near / 1e3).toFixed(0) + " kPa against an incident " + (inc / 1e3).toFixed(0));
    assert.equal(B.bal.fixes, 0);
    if (atA) out.push((inc / 1e3).toFixed(0) + " kPa: legs " + (a / 1e3).toFixed(0) + " / " + (b / 1e3).toFixed(0) + " (equal pressure " + (eq / 1e3).toFixed(0) + ", plenum " + (pl / 1e3).toFixed(0) + "), the branch beside the junction " + (near / inc).toFixed(2) + " x incident");
  }
  console.log("# junction, out of the branch: " + out.join("; "));
});

test("a tee conserves mass and energy to round-off while a shock goes through it", () => {
  const { L, at } = teeNet(true, false);
  {
    const B = makeBlast(L, { inert: true, inviscid: true, stoppings: 0, consts: { Kh: 0, eps: 0 } });
    B.load(null, null, { coal: 0 }); B.active = true; B.stage = "out"; B.hold = true;
    for (let k = 260; k < 300; k++) B.setCell(at("cut1", k), { p: 20 * BLAST.p0 });
    const t0 = B.totals();
    for (let k = 0; k < 1200; k++) B.step(0.0005, Infinity); // 0.6 s: through the port (the shock reaches it at 0.42 s), before anything reaches the collars
    const t1 = B.totals();
    assert.ok(Math.abs(t1.mass - t0.mass) / t0.mass < 1e-12, "mass " + (t1.mass - t0.mass) / t0.mass);
    assert.ok(Math.abs(t1.en - t0.en) / t0.en < 1e-12, "energy " + (t1.en - t0.en) / t0.en);
  }
});

test("one clock: the same blast takes the same steps whatever the frames, the slow motion or the work cap (Ruling 15)", () => {
  const run = (frame, cap, ms) => {
    const L = tube(120, { endA: "end", endB: "collar" });
    const B = makeBlast(L, {});
    B.load(fill(L, (c) => (c.x < 20 ? 0.095 : 0)), null, { coal: 0 });
    B.ignite(0);
    let k = 0; while (B.active && k < 1e6) B.step(frame(k++), cap, ms);
    assert.ok(!B.active, "it ended by itself");
    return B;
  };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ref = run(() => 1 / 60, Infinity);
  for (const [name, frame, cap, ms] of [["144 Hz", () => 1 / 144, Infinity], ["uneven frames", () => 0.004 + 0.04 * rnd(), Infinity], ["slow motion", () => 1 / 600, Infinity], ["work cap", () => 1 / 30, 400], ["wall-clock budget", () => 1 / 30, Infinity, 0.05]]) {
    const B = run(frame, cap, ms);
    assert.equal(B.steps, ref.steps, name + ": steps");
    assert.ok(B.pMax.every((v, i) => v === ref.pMax[i]) && B.tFlame.every((v, i) => v === ref.tFlame[i]) && B.p.every((v, i) => v === ref.p[i]), name + ": the same numbers");
    if (name === "work cap" || name === "wall-clock budget") assert.ok(B.lagged > 0, "the cap dropped time");
  }
  console.log("# one clock: " + ref.steps + " steps to " + ref.t.toFixed(2) + " s, identical at 60 and 144 Hz, uneven frames, slow motion, a work cap and a wall-clock budget");
});
