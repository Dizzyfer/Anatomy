// Gertie to orbit and back (Task 7). Supercow: the launch speed and everything after it is made up. What is not: whether she
// goes. The solver decides that, at her blast cell at pit bottom: the wind there (the dynamic pressure 0.5 rho u^2) reaching
// GFLY.launchQ, or a detonation, launches her; the pressure front reaching her makes her brace. Ruling 20: the threshold is in
// the dynamic band (under 0.05 MPa), so it holds on both grids. The page's cases, run once each and shared:
// - full dust (50 % stone dust): fan off an hour with the 50 psi seal lapsed (the demo) on both grids, brattice down on 2 m;
// - 80 % stone dust: brattice down, and fan off an hour, on 2 m (and fan off on 1 m, the strongest of them at her).
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { runBlast } from "./tube.mjs";

const M = load(["layout.js", "models.js", "vent.js", "shift.js", "blast.js", "wreck.js", "gertie.js", "gertie-orbit.js"], ["makeLayout", "makeParts", "makeAlive", "makeVent", "makeShift", "makeBlast", "defaultSwitches", "makeWreck", "makeOrbit", "GFLY", "gertieShaftPath"]);
const CASES = {
  demo: [{ fan: 0, drainage: false, dustOut: 0.5, dustIn: 0.5, seal50: true }, 3600],
  brattice: [{ brattice: false, dustOut: 0.5, dustIn: 0.5 }, 1200],
  stoneBrattice: [{ brattice: false, dustOut: 0.8, dustIn: 0.8 }, 1200],
  stoneFan: [{ fan: 0, drainage: false, dustOut: 0.8, dustIn: 0.8 }, 3600],
  // the demo tour's scenarios B and C (Ruling 40): the fan-off case with the monitor bypassed too; and that with the stone
  // dust left at 85 %
  tourB: [{ fan: 0, drainage: false, dustOut: 0.5, dustIn: 0.5, seal50: true, monitor: "bypassed" }, 3600],
  tourC: [{ fan: 0, drainage: false, seal50: true, monitor: "bypassed" }, 3600],
};
// the page's mine, its case set, lit, and the blast run to its end with the wreck on its substep hook (as the page has it),
// and Gertie watching her cell after every substep
function pageCase(name, dx) {
  const [sw, ff] = CASES[name];
  const L = M.makeLayout(), P = M.makeParts(L), A = M.makeAlive(L, P), SW = M.defaultSwitches(), V = M.makeVent(L).solve(SW), SH = M.makeShift(L, P, A);
  for (let i = 0; i < 600; i++) SH.step(1, SW, V);
  SH.reset(); Object.assign(SW, sw);
  for (let k = 0; k < ff; k++) if (SH.step(1, SW, V).some((e) => e.kind === "ignite")) break;
  const ig = SH.lightIt(V).find((e) => e.kind === "ignite");
  assert.ok(ig, "something to light");
  const B = M.makeBlast(L, { dx }); B.load(V.ch4, SW); B.ignite(ig.cell);
  const W = M.makeWreck(L, P, { sealKPa: () => (SW.seal50 ? 345 : 827) });
  const g = P.byId.gertie.m, bc = B.map[L.cellAt(g[9], g[10], L.dims.zc)], O = M.makeOrbit(), evs = [];
  runBlast(B, 60, { stopKPa: null, sealKPa: null, sub: (b) => { W.onSub(b, b.t - (b._tw || 0)); b._tw = b.t; const e = O.watch(b, bc); if (e) evs.push([e, b.t]); } });
  return { L, P, B, O, evs, bc, tF: B.cells.btF[bc], tP: B.cells.btP[bc] };
}
const CACHE = {};
const run = (name, dx = 2) => CACHE[name + dx] || (CACHE[name + dx] = pageCase(name, dx));
const k = (v) => (v / 1000).toFixed(1);

test("no launch without a blast at her: a mine at rest, her clock running, and nothing lit", () => {
  const L = M.makeLayout(), P = M.makeParts(L), B = M.makeBlast(L, { inert: true });
  B.load(null, M.defaultSwitches(), { coal: 0 }); B.active = true; B.stage = "out"; B.hold = true;
  const g = P.byId.gertie.m, bc = B.map[L.cellAt(g[9], g[10], L.dims.zc)], O = M.makeOrbit();
  for (let i = 0; i < 200; i++) { B.step(0.01, Infinity); assert.equal(O.watch(B, bc), null); }
  for (let i = 0; i < 600; i++) O.step(1 / 30);
  assert.ok(!O.launched && O.state.phase === "ground" && O.state.hat === "on" && !O.braced, JSON.stringify(O.state));
  assert.ok(O.qMax < 1 && O.pMax < 100, "the air at her is still: " + O.qMax + " Pa wind, " + O.pMax + " Pa");
});

test("full dust launches her, on the wind at her (both grids, the demo; and the brattice-down case on 2 m)", () => {
  const out = [];
  for (const [name, dx] of [["demo", 2], ["demo", 1], ["brattice", 2], ["tourB", 2], ["tourB", 1]]) {
    const r = run(name, dx), O = r.O;
    out.push(name + " " + dx + " m: launched at " + O.tL.toFixed(3) + " s by the " + O.how + " (" + k(O.qLaunch) + " kPa of wind; at most " + k(O.qMax) + " kPa wind and " + k(O.pMax) + " kPa static before she went), the pressure there at " + r.tP.toFixed(3) + " s, the flame at " + r.tF.toFixed(3) + " s");
    assert.ok(O.launched && O.how === "wind", name + " " + dx + ": launched by the wind");
    assert.ok(O.qLaunch >= M.GFLY.launchQ && M.GFLY.launchQ <= 50e3, "on the threshold, in the dynamic band (Ruling 20)");
    assert.ok(O.tL >= r.tP && O.tL < r.tP + 0.01, "within 10 ms of the pressure front reaching her: " + O.tL + " / " + r.tP);
    assert.ok(O.tL > 0.6 && O.tL < 1.0, "at " + O.tL);
    assert.deepEqual(r.evs.map((e) => e[0]), ["brace", "launch"], "she braces as the front reaches her, then goes");
  }
  console.log("# " + out.join("; "));
});

test("80 % stone dust: no launch; the pressure reaches her and she braces (no flame gets there)", () => {
  const out = [];
  for (const [name, dx] of [["stoneBrattice", 2], ["stoneFan", 2], ["stoneFan", 1], ["tourC", 2], ["tourC", 1]]) {
    const r = run(name, dx), O = r.O;
    out.push(name + " " + dx + " m: braced at " + O.tBrace.toFixed(3) + " s; at most " + k(O.qMax) + " kPa wind and " + k(O.pMax) + " kPa static at her; flame " + (r.tF < Infinity ? "at " + r.tF.toFixed(2) + " s" : "never"));
    assert.ok(!O.launched && O.state.phase === "ground" && O.state.hat === "on", name + " " + dx + ": she stays");
    assert.ok(O.braced && O.state.brace, "she braces");
    assert.equal(r.tF, Infinity, "no flame at her");
    assert.ok(O.qMax < M.GFLY.launchQ / 3, "the wind at her under a third of the threshold: " + k(O.qMax) + " kPa");
  }
  console.log("# " + out.join("; "));
});

test("a detonation reaching her launches her too", () => {
  const L = M.makeLayout(), P = M.makeParts(L), B = M.makeBlast(L, { inert: true });
  B.load(null, M.defaultSwitches(), { coal: 0 }); B.active = true; B.stage = "out"; B.hold = true;
  const g = P.byId.gertie.m, bc = B.map[L.cellAt(g[9], g[10], L.dims.zc)], O = M.makeOrbit();
  B.step(0.01, Infinity); assert.equal(O.watch(B, bc), null);
  B.cells.btD[bc] = B.t; // (a detonation's front, put there by hand: the gas at rest, no wind)
  assert.equal(O.watch(B, bc), "launch");
  assert.ok(O.launched && O.how === "detonation" && O.qLaunch < 1, JSON.stringify({ how: O.how, q: O.qLaunch }));
});

test("her flight: the phases in order, ending landed; the hat gone; the made-up speed; a real two-body arc; Fig 37's canopy", () => {
  const O = M.makeOrbit(), F = M.GFLY;
  assert.equal(F.v0, 8000);
  O.launch(0.9, F.v0, "wind");
  const seq = [], tt = []; let maxAlt = 0, maxHeat = 0, hat = new Set();
  for (let i = 0; i < 30 * 20; i++) {
    const st = O.step(1 / 30);
    if (seq[seq.length - 1] !== st.phase) { seq.push(st.phase); tt.push(+(O.now - O.tL).toFixed(2)); }
    maxAlt = Math.max(maxAlt, st.alt); maxHeat = Math.max(maxHeat, st.heat); hat.add(st.hat);
  }
  const fl = O.flight();
  console.log("# phases " + seq.map((p, i) => p + " " + tt[i] + " s").join(", ") + "; her own clock: space at " + fl.tk.toFixed(0) + " s, back in the air at " + fl.tre.toFixed(0) + " s, parachute at " + fl.tch.toFixed(0) + " s, down at " + fl.tland.toFixed(0) + " s; apogee " + (fl.hmax / 1e3).toFixed(0) + " km; the arc would put her down " + (Math.abs(fl.range) / 1e3).toFixed(0) + " km round; down at " + fl.vLand.toFixed(1) + " m/s");
  assert.deepEqual(seq, ["up", "orbit", "reentry", "chute", "landed"]);
  assert.equal(O.state.phase, "landed"); assert.equal(O.state.hat, "lost"); assert.deepEqual([...hat], ["lost"], "the hat is gone from the moment she goes");
  assert.ok(fl.hmax > 300e3 && fl.hmax < 2000e3, "low orbit, if eccentric: apogee " + fl.hmax);
  assert.ok(maxHeat > 0.9, "she glows on re-entry");
  // the arc is Kepler's while she is out of the air: her specific orbital energy holds to 1e-6 from leaving the air to
  // 250 km up on her way down (the exponential air is felt from there down: 1e-13 kg/m3 at 250 km, then thicker)
  const en = (i) => { const r = Math.hypot(fl.X[i], fl.Y[i]); return (fl.VX[i] ** 2 + fl.VY[i] ** 2) / 2 - F.MU / r; };
  const alt = (i) => Math.hypot(fl.X[i], fl.Y[i]) - F.RE, iA = fl.T.findIndex((t, i) => i > 0 && alt(i) < alt(i - 1));
  const i0 = fl.T.findIndex((t) => t >= fl.tk), i1 = fl.T.findIndex((t, i) => i > iA && alt(i) < 250e3) - 1;
  assert.ok(i1 > iA && iA > i0, "past her apogee");
  assert.ok(Math.abs(en(i1) / en(i0) - 1) < 1e-6, "energy " + en(i0) + " -> " + en(i1));
  // under Fig 37's canopy at the end: about sqrt(2 m g / (rho (Cd A + her 2 m2))) = 44 m/s
  const vd = Math.sqrt((2 * 680 * 9.81) / (1.225 * (0.8 * Math.PI * 1.44 + 2.0)));
  assert.ok(Math.abs(fl.vLand - vd) / vd < 0.05, fl.vLand + " against " + vd);
});

test("her flight is the same whatever the frames: a function of the time since the launch (the replay plays it back)", () => {
  const a = M.makeOrbit(), b = M.makeOrbit();
  a.launch(0.9, 8000, "wind"); b.launch(0, 8000, "tube");
  for (let i = 0; i < 400; i++) a.step(1 / 60);
  let t = 0; while (t < 400 / 60 - 1e-9) { const h = Math.min(0.037 + (t % 0.01), 400 / 60 - t); b.step(h); t += h; }
  for (const k2 of ["phase", "alt", "v", "theta", "heat", "open"]) assert.ok(a.state[k2] === b.state[k2] || Math.abs(a.state[k2] - b.state[k2]) < 1e-6 * Math.max(1, Math.abs(a.state[k2])), k2 + ": " + a.state[k2] + " / " + b.state[k2]);
  assert.deepEqual(a.sample(5.5), b.sample(5.5));
});

test("her way out of the mine: along the floor to the winding shaft, then up it and out of the collar", () => {
  const from = [14, 1.6], shaft = [-3, -1.2], F = -200;
  const a = M.gertieShaftPath(0, from, shaft, F), m = M.gertieShaftPath(M.GFLY.slide, from, shaft, F), e = M.gertieShaftPath(1, from, shaft, F);
  assert.deepEqual(a.p, [14, 1.6, -200]); assert.ok(!a.up);
  assert.ok(Math.hypot(m.p[0] - shaft[0], m.p[1] - shaft[1]) < 1e-9 && Math.abs(m.p[2] - (F + M.GFLY.hop)) < 1e-9, "over the shaft, off her feet");
  assert.ok(e.up && Math.abs(e.p[2]) < 1e-9, "at the collar");
});

test("reset: back on the ground at pit bottom, hat on, nothing braced, ready to go again", () => {
  const O = M.makeOrbit();
  O.launch(0, 8000, "tube"); for (let i = 0; i < 200; i++) O.step(0.1);
  assert.equal(O.state.phase, "landed");
  O.reset();
  assert.ok(!O.launched && O.state.phase === "ground" && O.state.hat === "on" && !O.braced && O.state.alt === 0, JSON.stringify(O.state));
  assert.ok(O.launch(0, 8000, "tube"), "and launched again");
});
