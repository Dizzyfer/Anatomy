// Explosion solver core: pressure waves through the roadway network (no burning yet).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./load.mjs";

const { buildNet, makeBlast } = load(["net.js", "blast.js"], ["buildNet", "makeBlast"]);
const NET = buildNet();
const P0 = 101325, G = 1.4, R = 287;
const seg = (kind, y) => NET.segs.find((s) => s.kind === kind && (y === undefined || NET.nodes[s.a].p[1] === y));
const cellsOf = (s) => { const c = []; for (let i = s.c0; i <= s.c1; i++) c.push(i); return c; };
const minerFace = seg("face", 0);            // intake face stub (the miner), a = x=400 junction, b = face
const shaftW = seg("shaftW"), shaftF = seg("shaftF");
const pitW = shaftW.c0;                       // winding shaft bottom cell (a = pit bottom)
const topW = shaftW.c1, topF = shaftF.c1;      // collar cells
const intakeAt = (x) => { const s = NET.segs.find((g) => g.kind === "intake" && NET.nodes[g.a].p[0] <= x && NET.nodes[g.b].p[0] > x); return NET.cellAt(s.id, x - NET.nodes[s.a].p[0]); };

// One straight segment, walls at both ends (face nodes), for the shock tube.
function tube(len, dx) {
  const m = Math.round(len / dx);
  const nodes = [{ id: 0, kind: "face", segs: [0], p: [0, 0, 0] }, { id: 1, kind: "face", segs: [0], p: [len, 0, 0] }];
  const segs = [{ id: 0, kind: "intake", a: 0, b: 1, len, area: 17.16, perim: 17, c0: 0, c1: m - 1, stopping: false }];
  return { dx, n: m, segs, nodes, seg: new Int16Array(m), s: Float32Array.from({ length: m }, (_, i) => (i + 0.5) * dx) };
}

// One 200 m shaft (28.27 m2), face wall at the bottom (a), open collar at the top (b).
function shaft(len, dx) {
  const m = Math.round(len / dx);
  const nodes = [{ id: 0, kind: "face", segs: [0], p: [0, 0, 0] }, { id: 1, kind: "collar", segs: [0], p: [0, 0, len] }];
  const segs = [{ id: 0, kind: "shaftW", a: 0, b: 1, len, area: Math.PI * 9, perim: Math.PI * 6, c0: 0, c1: m - 1, stopping: false }];
  return { dx, n: m, segs, nodes };
}
const bisect = (f, lo, hi) => { for (let i = 0; i < 200; i++) { const mid = 0.5 * (lo + hi); if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid; } return 0.5 * (lo + hi); };

// Exact Riemann problem (Toro ch. 4): star pressure by bisection on f(p) = fL + fR + du, then the right shock speed.
function exactShock(rl, ul, pl, rr, ur, pr) {
  const cl = Math.sqrt(G * pl / rl), cr = Math.sqrt(G * pr / rr);
  const fk = (p, rk, pk, ck) => p > pk
    ? (p - pk) * Math.sqrt((2 / ((G + 1) * rk)) / (p + (G - 1) / (G + 1) * pk))
    : 2 * ck / (G - 1) * (Math.pow(p / pk, (G - 1) / (2 * G)) - 1);
  let lo = 1e-6, hi = 1e8;
  for (let i = 0; i < 200; i++) { const mid = 0.5 * (lo + hi); if (fk(mid, rl, pl, cl) + fk(mid, rr, pr, cr) + ur - ul > 0) hi = mid; else lo = mid; }
  const ps = 0.5 * (lo + hi);
  return { ps, S: ur + cr * Math.sqrt((G + 1) / (2 * G) * ps / pr + (G - 1) / (2 * G)) };
}

const run = (B, T, h = 0.01) => { for (let t = 0; t < T - 1e-9; t += h) B.step(Math.min(h, T - t)); };

test("blast.js is LIVE-safe (no backticks, dollar-brace, backslashes, import or export)", () => {
  const t = readFileSync(new URL("../src/blast.js", import.meta.url), "utf8");
  assert.ok(!t.includes("`")); assert.ok(!t.includes("${")); assert.ok(!t.includes(String.fromCharCode(92)));
  assert.ok(!/^\s*(import|export)\b/m.test(t));
});

test("load: ambient air at rest, fields stored, peaks zeroed, idle", () => {
  const B = makeBlast(NET);
  const ch4 = new Float32Array(NET.n).fill(0.02);
  B.load({ ch4, dustInc: new Float32Array(8).fill(0.85), dustLoad: 0.5 });
  for (const f of ["p", "u", "rho", "T", "pMax", "qMax"]) { assert.ok(B[f] instanceof Float32Array, f); assert.equal(B[f].length, NET.n, f); }
  for (let i = 0; i < NET.n; i++) {
    assert.ok(Math.abs(B.p[i] - P0) < 0.5); assert.equal(B.u[i], 0); assert.ok(Math.abs(B.T[i] - 288) < 1e-3);
    assert.equal(B.pMax[i], 0); assert.equal(B.qMax[i], 0);
  }
  assert.ok(Math.abs(B.rho[0] - P0 / (R * 288)) < 1e-4);
  assert.equal(B.t, 0); assert.equal(B.active, false); assert.equal(B.doorsOpen, false); assert.equal(B.doorsT, null);
  assert.ok(Math.abs(B.ch4[5] - 0.02) < 1e-7); assert.notEqual(B.ch4, ch4, "copied, not aliased");
  assert.equal(B.dustInc.length, 8); assert.equal(B.dustLoad, 0.5);
  // methane is carried as a mass fraction (scalar 0 of 6), converted from the volume fraction; B.X gives it back
  const Ym = 0.02 * 16.04 / (0.02 * 16.04 + 0.98 * 28.96);
  assert.ok(Math.abs(B.Y[5 * B.P.ns] - Ym) < 1e-6, "scalar 0 is the methane mass fraction: " + B.Y[5 * B.P.ns] + " vs " + Ym);
  assert.ok(Math.abs(B.X[5] - 0.02) < 1e-6, "B.X is the volume fraction");
  // a quiet mine stays exactly quiet
  B.step(0.5); assert.equal(B.active, false); assert.ok(Math.abs(B.p[100] - P0) < 0.5); assert.equal(B.u[100], 0);
});

test("Sod shock tube (400 m, 2 m cells): shock position at 0.3 s within 3% of the exact solution", () => {
  const T = tube(400, 2), B = makeBlast(T, { k: 0 });
  B.load({});
  const half = T.n / 2;
  const rl = 1.225, pl = 1.0e5, rr = 0.1225, pr = 1.0e4;
  for (let i = 0; i < T.n; i++) {
    const L = i < half; B.U.r[i] = L ? rl : rr; B.U.m[i] = 0; B.U.e[i] = (L ? pl : pr) / (G - 1); B.U.y[i] = 0;
  }
  B.sync(); assert.equal(B.active, true);
  run(B, 0.3);
  const ex = exactShock(rl, 0, pl, rr, 0, pr);
  const xs = 200 + ex.S * 0.3, mid = 0.5 * (ex.ps + pr);
  let i = T.n - 1; while (i > 0 && B.p[i] < mid) i--;
  const xn = T.s[i] + (B.p[i] - mid) / (B.p[i] - B.p[i + 1]) * 2;    // interpolate the crossing between cell centres
  const err = Math.abs(xn - xs) / (ex.S * 0.3);
  console.log("  Sod: exact shock speed " + ex.S.toFixed(2) + " m/s, p* " + ex.ps.toFixed(0) + " Pa, shock at " + xs.toFixed(2) + " m; solver " + xn.toFixed(2) + " m; error " + (100 * err).toFixed(2) + "% of travel");
  assert.ok(err < 0.03, "shock error " + err);
  // the plateau behind the shock sits at p* within 3%
  const pPlat = B.p[T.n / 2 + Math.round(0.5 * (xs - 200) / 2)];
  assert.ok(Math.abs(pPlat - ex.ps) / ex.ps < 0.03, "plateau " + pPlat + " vs " + ex.ps);
});

test("closed mine (collars shut), 100 kPa face pocket: mass and energy conserved within 1e-6 over 2 s, through the junctions", () => {
  const B = makeBlast(NET, { collars: "closed" });
  B.load({});
  B.pocket(cellsOf(minerFace), 100e3);
  const m0 = B.mass(), e0 = B.energy();
  run(B, 2);
  // the energy the walls took (heat loss to the rock) is counted in B.heatLost
  const dm = Math.abs(B.mass() - m0) / m0, de = Math.abs(B.energy() + B.heatLost - e0) / e0;
  console.log("  conservation over 2 s: mass " + dm.toExponential(2) + ", energy (with " + (B.heatLost / 1e3).toFixed(1) + " kJ lost to the walls) " + de.toExponential(2));
  assert.ok(dm < 1e-6, "mass " + dm); assert.ok(de < 1e-6, "energy " + de);
  // the wave really crossed the x=390 and x=0 junctions (plenums) and the x=400 joint
  assert.ok(B.pMax[pitW] > 1000, "pit bottom saw " + B.pMax[pitW]);
  assert.ok(B.pMax[NET.segs.find((s) => s.kind === "xcut" && !s.stopping).c1] > 1000, "x=390 cut-through");
  assert.ok(B.pMax[shaftF.c0] > 500, "fan shaft bottom " + B.pMax[shaftF.c0]);
  assert.equal(B.doorsOpen, false);
});

test("acoustic junction coupling: a weak pulse splits by area as linear acoustics says", () => {
  // Small left-running pulse along the intake towards the pit bottom (intake 17.16 m2 -> shaft 28.27 m2): T = 2 A1 / (A1 + A2).
  const B = makeBlast(NET, { k: 0, collars: "closed" });
  B.load({});
  const r0 = P0 / (R * 288), c0 = Math.sqrt(G * P0 / r0), amp = 500;
  const put = (x0, w, dir) => {           // raised-cosine pulse on the intake, x0 centre, w width, dir -1 = running to low x
    for (let x = x0 - w / 2 + 1; x < x0 + w / 2; x += 2) {
      const i = intakeAt(x), dp = amp * 0.5 * (1 + Math.cos(2 * Math.PI * (x - x0) / w));
      const r = r0 + dp / (c0 * c0), u = dir * dp / (r0 * c0), p = P0 + dp;
      B.U.r[i] = r; B.U.m[i] = r * u; B.U.e[i] = p / (G - 1) + 0.5 * r * u * u;
    }
  };
  put(60, 40, -1); B.sync();
  run(B, 0.45, 0.005);              // the pulse centre reaches 30 m up the shaft at about 0.26 s
  const inc = B.pMax[intakeAt(30)], tr = B.pMax[NET.cellAt(shaftW.id, 30)];
  const A1 = 17.16, A2 = Math.PI * 9, Texp = 2 * A1 / (A1 + A2);
  console.log("  pit bottom: incident " + inc.toFixed(1) + " Pa, into the shaft " + tr.toFixed(1) + " Pa, ratio " + (tr / inc).toFixed(3) + " (acoustics " + Texp.toFixed(3) + ")");
  assert.ok(Math.abs(tr / inc - Texp) < 0.1 * Texp);

  // T-junction at x=200 on the intake: a pulse from x=260 running to low x splits into the outbye intake and the cut-through.
  const C = makeBlast(NET, { k: 0, collars: "closed", stoppings: false });
  C.load({});
  const putC = (x0, w) => {
    for (let x = x0 - w / 2 + 1; x < x0 + w / 2; x += 2) {
      const i = intakeAt(x), dp = amp * 0.5 * (1 + Math.cos(2 * Math.PI * (x - x0) / w));
      const r = r0 + dp / (c0 * c0), u = -dp / (r0 * c0), p = P0 + dp;
      C.U.r[i] = r; C.U.m[i] = r * u; C.U.e[i] = p / (G - 1) + 0.5 * r * u * u;
    }
  };
  putC(260, 40); C.sync();
  run(C, 0.35, 0.005);
  const x2 = NET.segs.find((s) => s.kind === "xcut" && NET.nodes[s.a].p[0] === 200);
  const incT = C.pMax[intakeAt(230)], thru = C.pMax[intakeAt(170)], side = C.pMax[NET.cellAt(x2.id, 30)];
  console.log("  T at x=200: incident " + incT.toFixed(1) + ", straight on " + thru.toFixed(1) + " (" + (thru / incT).toFixed(3) + "), into the cut-through " + side.toFixed(1) + " (" + (side / incT).toFixed(3) + "), acoustics 0.667 each");
  assert.ok(Math.abs(thru / incT - 2 / 3) < 0.15 * 2 / 3);
  assert.ok(Math.abs(side / incT - 2 / 3) < 0.15 * 2 / 3);
});

test("100 kPa pocket at the miner face reaches both collars, peaks falling away from the face", () => {
  const B = makeBlast(NET);
  B.load({});
  B.pocket(cellsOf(minerFace), 100e3);
  let tW = null, tF = null, t = 0;
  while (t < 5) {
    B.step(0.002); t += 0.002;
    if (tW === null && B.p[topW] - P0 > 300) tW = t;
    if (tF === null && B.p[topF] - P0 > 300) tF = t;
  }
  console.log("  arrivals: winding collar " + tW.toFixed(3) + " s, fan collar " + tF.toFixed(3) + " s; doors " + B.doorsOpen + " at " + B.doorsT + " s; peak gauge at pit bottom " + B.pMax[pitW].toFixed(0) + " Pa, x=200 " + B.pMax[intakeAt(200)].toFixed(0) + " Pa, winding collar " + B.pMax[topW].toFixed(0) + " Pa, fan collar " + B.pMax[topF].toFixed(0) + " Pa; peak wind at the winding collar " + Math.sqrt(2 * B.qMax[topW] / 1.2).toFixed(1) + " m/s");
  assert.ok(tW !== null && tW > 1.2 && tW < 2.5, "winding collar arrival " + tW);
  assert.ok(tF !== null && tF > 1.2 && tF < 2.8, "fan collar arrival " + tF);
  assert.ok(B.pMax[pitW] < B.pMax[intakeAt(200)] && B.pMax[intakeAt(200)] < B.pMax[minerFace.c1], "peaks fall away from the face");
  for (let i = 0; i < NET.n; i++) assert.ok(Number.isFinite(B.p[i]) && Number.isFinite(B.u[i]));
});

test("explosion doors: shut below 5 kPa gauge at the fan collar, open above it and stay open", () => {
  const lo = makeBlast(NET); lo.load({});
  const below = []; for (let z = 140; z < 160; z += 2) below.push(NET.cellAt(shaftF.id, z));
  lo.pocket(below, 2000);                       // 1 kPa each way, about 2 kPa reflected off the doors
  run(lo, 1);
  assert.equal(lo.doorsOpen, false); assert.ok(lo.pMax[topF] > 1000 && lo.pMax[topF] < 5000, "doors saw " + lo.pMax[topF]);
  const hi = makeBlast(NET); hi.load({});
  hi.pocket(below, 30000);
  run(hi, 0.05, 0.005); assert.equal(hi.doorsOpen, false);
  const m = hi.mass();
  run(hi, 0.6, 0.005);                          // the winding collar is seconds away, so the doors are the only way out
  assert.equal(hi.doorsOpen, true); assert.ok(hi.doorsT > 0.05 && hi.doorsT < 0.3, "doors at " + hi.doorsT);
  assert.ok(hi.mass() < m, "air leaves through the open doors");
  run(hi, 1); assert.equal(hi.doorsOpen, true, "stay open");
  hi.load({}); assert.equal(hi.doorsOpen, false); assert.equal(hi.doorsT, null);
});

test("stoppings are walls until opened", () => {
  const x2 = NET.segs.find((s) => s.kind === "xcut" && s.stopping && NET.nodes[s.a].p[0] === 200);
  const near = NET.cellAt(x2.id, 5), far = NET.cellAt(x2.id, 35);
  for (const open of [false, true]) {
    const B = makeBlast(NET); B.load({});
    if (open) B.openStopping(x2.id);
    B.pocket([near, near + 1, near + 2], 50e3);
    run(B, 0.12, 0.005);
    if (open) assert.ok(B.pMax[far] > 5000, "open: " + B.pMax[far]);
    else assert.ok(B.pMax[far] < 100, "shut: " + B.pMax[far]);
  }
});

const QUIET_BY = 150;   // s; measured 118 s (see the report)
// adiabatic walls here (hw 0): with heat loss the walls warm the cold expanded pocket gas back up, which can add a
// little acoustic energy (0.05% at 78 s), so "never rises" is a check of the solver itself, without wall heat
test("active: wave energy never rises after a 100 kPa face pocket, quiet by a measured time, then snapped to ambient", () => {
  const B = makeBlast(NET, { hw: 0 }); B.load({});
  B.pocket(cellsOf(minerFace), 100e3);
  assert.equal(B.active, true);
  const E = [];
  let t = 0; while (B.active && t < 180) { for (let k = 0; k < 20; k++) B.step(0.05); t += 1; E.push(B.waveEnergy()); }
  console.log("  wave energy (kJ) each 5 s: " + E.filter((_, k) => k % 5 === 4).map((v) => (v / 1e3).toFixed(1)).join(" ") + "; relaxed (active false) after " + t + " s");
  for (let k = 1; k < E.length; k++) assert.ok(E[k] <= E[k - 1] || !B.active && k === E.length - 1, "wave energy rose at " + (k + 1) + " s: " + E[k - 1] + " -> " + E[k]);
  assert.equal(B.active, false);
  assert.ok(t <= QUIET_BY, "quiet after " + t + " s");
  // snapped to ambient at rest: no frozen residual field
  for (let i = 0; i < NET.n; i++) { assert.equal(B.p[i], Math.fround(P0)); assert.equal(B.u[i], 0); }
  assert.equal(B.waveEnergy(), 0);
  const snap = Float32Array.from(B.p);
  B.step(1); assert.deepEqual(B.p, snap);
});

test("clone() steps identically and independently", () => {
  const A = makeBlast(NET); A.load({ ch4: new Float32Array(NET.n).fill(0.01) });
  A.pocket(cellsOf(minerFace), 100e3);
  run(A, 0.5, 0.02);
  const C = A.clone();
  run(A, 0.4, 0.02); run(C, 0.4, 0.02);
  for (const f of ["p", "u", "rho", "T", "pMax", "qMax", "Y"]) assert.deepEqual(C[f], A[f], f);
  assert.equal(C.t, A.t); assert.equal(C.active, A.active); assert.equal(C.mass(), A.mass());
  C.pocket([pitW], 50e3); assert.notEqual(C.p[pitW], A.p[pitW], "independent");
});

test("budget: one sim second on the full network with a 100 kPa face pocket under 150 ms", () => {
  const B = makeBlast(NET); B.load({});
  B.pocket(cellsOf(minerFace), 100e3); run(B, 0.2, 1 / 60);     // warm up the JIT
  B.load({}); B.pocket(cellsOf(minerFace), 100e3);
  const t0 = performance.now();
  for (let k = 0; k < 60; k++) B.step(1 / 60);
  const ms = performance.now() - t0;
  console.log("  one sim second: " + ms.toFixed(1) + " ms, " + B.substeps + " substeps");
  assert.ok(ms < 150, ms + " ms");
});

test("open collar, inflow: interior 6 kPa under ambient, the collar cell follows Bernoulli from still air within 10%", () => {
  const T = shaft(200, 2), B = makeBlast(T, { k: 0 }); B.load({});
  B.pocket(Array.from({ length: T.n }, (_, i) => i), -6000);
  run(B, 0.3, 0.005);
  // exact: still atmosphere -> collar isentropically (c^2 + 0.2 u^2 = c0^2, p = p0 (c/c0)^7); a shock runs into the
  // interior (rho1, p1 at rest), so the inflow speed u = f_shock(p_collar)
  const r0 = P0 / (R * 288), c0 = Math.sqrt(G * P0 / r0), p1 = P0 - 6000, r1 = p1 / (R * 288);
  const pc = (u) => P0 * Math.pow((c0 * c0 - 0.2 * u * u) / (c0 * c0), 3.5);
  const fs = (p) => (p - p1) * Math.sqrt((2 / ((G + 1) * r1)) / (p + (G - 1) / (G + 1) * p1));
  const u = bisect((v) => fs(pc(v)) - v, 0, 100), dp = pc(u) - P0;
  const top = T.n - 1;
  console.log("  inflow: collar cell " + (B.p[top] - P0).toFixed(0) + " Pa / " + (-B.u[top]).toFixed(2) + " m/s in; Bernoulli " + dp.toFixed(0) + " Pa / " + u.toFixed(2) + " m/s");
  assert.ok(Math.abs((B.p[top] - P0) - dp) < 0.1 * Math.abs(dp), "collar gauge " + (B.p[top] - P0));
  assert.ok(Math.abs(-B.u[top] - u) < 0.1 * u, "collar inflow " + B.u[top]);
});

test("open collar, outflow: interior over ambient leaves at ambient pressure (subsonic) and at the sonic speed (choked)", () => {
  const r1 = P0 / (R * 288);
  for (const dpi of [6000, 300e3]) {
    const T = shaft(200, 2), B = makeBlast(T, { k: 0 }); B.load({});
    B.pocket(Array.from({ length: T.n }, (_, i) => i), dpi);
    run(B, 0.3, 0.005);
    const p1 = P0 + dpi, rr = p1 / (R * 288), c1 = Math.sqrt(G * p1 / rr), top = T.n - 1;
    // centred rarefaction from rest: u = 5 (c1 - c); at ambient pressure, or sonic (u = c = 2 c1 / (G + 1)) if that is faster
    const uAmb = 5 * c1 * (1 - Math.pow(P0 / p1, 1 / 7)), uSon = 2 * c1 / (G + 1), choked = uAmb > uSon;
    const uEx = choked ? uSon : uAmb;
    console.log("  outflow from +" + (dpi / 1e3) + " kPa: collar cell " + (B.p[top] - P0).toFixed(0) + " Pa / " + B.u[top].toFixed(1) + " m/s out; exact " + (choked ? "choked " : "") + uEx.toFixed(1) + " m/s");
    assert.ok(Math.abs(B.u[top] - uEx) < 0.1 * uEx, "outflow " + B.u[top] + " vs " + uEx);
    if (!choked) assert.ok(Math.abs(B.p[top] - P0) < 0.1 * dpi, "collar gauge " + (B.p[top] - P0));
    void r1;
  }
});

test("load rejects fields of the wrong length; floors are counted", () => {
  const B = makeBlast(NET);
  assert.throws(() => B.load({ ch4: new Float32Array(NET.n - 1) }));
  assert.throws(() => B.load({ dustInc: new Float32Array(5) }));
  assert.throws(() => B.load({ dustLoad: [1, 2, 3] }));
  B.load({ ch4: new Float32Array(NET.n), dustInc: new Float32Array(8), dustLoad: new Float32Array(NET.n) });
  B.load({ dustInc: new Float32Array(NET.n), dustLoad: 0.3 });
  assert.equal(B.floors, 0);
  B.pocket(cellsOf(minerFace), 100e3); run(B, 0.5, 0.05);
  assert.equal(B.floors, 0, "a 100 kPa pocket never needs a floor");
  B.U.e[10] = -1; B.sync(); B.step(0.001);
  assert.ok(B.floors > 0, "a negative energy is caught and counted");
  B.load({}); assert.equal(B.floors, 0);
});

test("stopping helpers: B.stopCells and B.stopDp(k) give the cells and the pressure across each stopping", () => {
  const B = makeBlast(NET); B.load({});
  const stops = NET.segs.filter((s) => s.stopping);
  assert.equal(B.stopCells.length, stops.length);
  B.stopCells.forEach((sc) => {
    const s = NET.segs[sc.seg]; assert.ok(s.stopping);
    assert.equal(sc.b, sc.a + 1); assert.ok(sc.a >= s.c0 && sc.b <= s.c1);
    assert.ok(Math.abs(NET.s[sc.a] + NET.s[sc.b] - s.len) < 1e-6, "either side of the middle");
  });
  const k = B.stopCells.findIndex((sc) => NET.nodes[NET.segs[sc.seg].a].p[0] === 200);
  assert.equal(B.stopDp(k), 0);
  const side = []; for (let i = B.stopCells[k].a - 5; i <= B.stopCells[k].a; i++) side.push(i);   // 12 m against it
  B.pocket(side, 20e3);
  assert.ok(Math.abs(B.stopDp(k) - 20e3) < 1, "a side minus b side: " + B.stopDp(k));
  const O = B.clone(); O.openStopping(B.stopCells[k].seg);
  run(B, 0.02, 0.005); run(O, 0.02, 0.005);
  console.log("  across the x=200 stopping after 0.02 s: shut " + B.stopDp(k).toFixed(0) + " Pa, opened " + O.stopDp(k).toFixed(0) + " Pa");
  assert.ok(B.stopDp(k) > 5000, "the shut stopping holds the difference: " + B.stopDp(k));
  assert.ok(Math.abs(O.stopDp(k)) < 0.2 * B.stopDp(k), "opened, the difference goes: " + O.stopDp(k));
});

test("junction plenum: with the end cells at rest, hot plenum air flows out as itself (the plenum expands, it does not heat)", () => {
  const B = makeBlast(NET, { k: 0 }); B.load({});
  const j = 0, Tj = 1500, pj = P0 + 50e3;
  B.U.jr[j] = pj / (R * Tj); B.U.je[j] = pj / (G - 1); B.sync();
  assert.equal(B.active, true, "a write to a plenum wakes the solver");
  B.step(0.001);
  const p1 = (G - 1) * B.U.je[j], T1 = p1 / (R * B.U.jr[j]), Tis = Tj * Math.pow(p1 / pj, (G - 1) / G);
  console.log("  hot plenum after 1 ms: " + T1.toFixed(1) + " K, isentropic " + Tis.toFixed(1) + " K");
  assert.ok(p1 < pj && Math.abs(T1 - Tis) < 0.005 * Tis, "plenum " + T1 + " K vs isentropic " + Tis);
  const node = NET.nodes[B.junctions[j]];
  node.segs.forEach((id) => { const s = NET.segs[id], c = s.a === node.id ? s.c0 : s.c1; assert.ok(B.T[c] > 290, "end cell " + B.T[c]); });
});

// Task 7 leftover: flame distances were worked out once, at ignition, with the stoppings shut. Opening one must work them out
// again, so cells reached through it count for flameFront() and reach by the short way, not the way round by x = 390.
test("openStopping recomputes the flame distances: a flame through a blown stopping is measured the short way", () => {
  const B = makeBlast(NET);
  const k = B.stopCells.findIndex((sc) => NET.nodes[NET.segs[sc.seg].a].p[0] === 200), sc = B.stopCells[k], xs = NET.segs[sc.seg];
  const ch4 = new Float32Array(NET.n);
  for (let c = xs.c0; c <= xs.c1; c++) ch4[c] = 0.095;                // methane in range all through the x = 200 cut-through
  B.load({ ch4, dustLoad: 0 });
  const lit = sc.a - 3;                                                // 6 m short of the stopping, on the intake side
  assert.equal(B.ignite(lit), true);
  const far = xs.c1;                                                   // the cell at the return end, beyond the stopping
  const before = B.U.dist[far];
  B.openStopping(sc.seg);
  const after = B.U.dist[far];
  console.log("  distance from the ignition to the far end of the cut-through: shut " + before.toFixed(1) + " m, blown " + after.toFixed(1) + " m");
  assert.ok(before > 300, "the way round by x = 390 while it stands: " + before);
  assert.ok(Math.abs(after - (NET.s[far] - NET.s[lit])) < 0.01, "straight through once it is blown: " + after);
  // burn on until the flame reaches the far end: the front and the reach then read about 30 m, not the 400 m way round
  let s = 0, at = -1;
  for (let t = 0; t < 4 && at < 0; t += 0.002) { B.step(0.002); const f = B.flameFront(); if (f) s = Math.max(s, f.s); if (B.flameAt[far] >= 0) at = B.reach; }
  console.log("  the flame reached the far end at " + B.flameAt[far].toFixed(2) + " s, reach then " + at.toFixed(1) + " m");
  assert.ok(at >= 0, "the flame went through");
  assert.ok(at < 40 && s < 40, "reach " + at + ", front " + s);
});

// damage reads the worst pressure across each stopping since the last time it looked, caught every substep
test("B.stopMax[k]: the largest |pressure difference| across stopping k, every substep, since load or the last clearStopMax", () => {
  const B = makeBlast(NET); B.load({});
  assert.equal(B.stopMax.length, B.stopCells.length);
  const k = B.stopCells.findIndex((sc) => NET.nodes[NET.segs[sc.seg].a].p[0] === 200);
  const side = []; for (let i = B.stopCells[k].a - 5; i <= B.stopCells[k].a; i++) side.push(i);
  B.pocket(side, 20e3);
  B.step(0.0001);
  assert.ok(Math.abs(B.stopMax[k] - 20e3) < 200, "caught at the first substep: " + B.stopMax[k]);
  B.step(0.2);
  assert.ok(B.stopMax[k] >= Math.abs(B.stopDp(k)) && B.stopMax[k] > 15e3, "kept: " + B.stopMax[k]);
  B.clearStopMax();
  assert.equal(B.stopMax[k], 0);
  B.load({}); assert.equal(B.stopMax[k], 0);
});

// sliding blocks (the machines, for damage.js): moved every substep, so the stepping does not matter; zeroed by load, cloned
test("B.watch: a block in the roadway is pushed by the pressure every substep, the same at 4 ms and 100 ms steps", () => {
  const go = (h) => {
    const B = makeBlast(NET); B.load({});
    const x0 = 300, cells = []; for (let x = x0 - 8; x <= x0; x += 2) cells.push(intakeAt(x));
    B.watch([{ back: intakeAt(x0 - 9), front: intakeAt(x0 + 1), cells, area: 6, cd: 1, gap: 0.65, mass: 20000, mu: 0.6, lo: -5, hi: 5 }]);
    const side = []; for (let x = x0 + 2; x <= x0 + 40; x += 2) side.push(intakeAt(x));
    B.pocket(side, 100e3);                                         // pushes it outbye (towards -x)
    for (let t = 0; t < 0.4 - 1e-9; t += h) B.step(h);
    return B;
  };
  // 4 ms and 100 ms both let the solver take its own CFL substeps; forced below them (1 to 2 ms) the solver's own peak
  // drops a few percent (200 against 214 kN here), and the slide, which is only the force beyond friction, more
  const a = go(0.004), b = go(0.1);
  console.log("  block pushed by a 100 kPa pocket: 4 ms steps " + (a.slide.x[0] * 1000).toFixed(1) + " mm, 100 ms steps " + (b.slide.x[0] * 1000).toFixed(1) + " mm; impulse " + (a.slide.imp[0] / 1e3).toFixed(1) + " / " + (b.slide.imp[0] / 1e3).toFixed(1) + " kN s; peak " + (a.slide.fMax[0] / 1e3).toFixed(0) + " kN");
  assert.ok(a.slide.x[0] < -1e-3, "it slid outbye: " + a.slide.x[0]);
  assert.ok(Math.abs(a.slide.x[0] - b.slide.x[0]) < 0.05 * Math.abs(a.slide.x[0]), "same either way");
  const C = a.clone(); assert.equal(C.slide.x[0], a.slide.x[0]); assert.equal(C.watchList.length, 1);
  a.load({}); assert.equal(a.slide.x[0], 0); assert.equal(a.slide.imp[0], 0);
});
