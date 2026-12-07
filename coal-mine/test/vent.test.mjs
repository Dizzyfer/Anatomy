// The air and the gas: Hardy Cross on the layout network (continuity, loop balance, the fan's operating point), the
// stoppings leaking a little and short-circuiting the face when blown, the brattice to the face, and methane carried
// with the air, conserved to round-off.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { makeLayout, makeParts, makeVent, VENT, defaultSwitches } = load(["layout.js", "models.js", "vent.js", "shift.js"], ["makeLayout", "makeParts", "makeVent", "VENT", "defaultSwitches"]);
const fresh = (withParts) => { const L = makeLayout(); if (withParts) makeParts(L); const V = makeVent(L); return { L, V }; };
const segQ = (L, V, name) => V.qSeg(L.segs.find((s) => s.name === name));

test("Hardy Cross: continuity at every junction and zero pressure round every loop, at the fan's operating point", () => {
  for (const withParts of [false, true]) {
    const { L, V } = fresh(withParts), SW = defaultSwitches();
    V.solve(SW);
    const net = new Float64Array(L.nodes.length);
    V.br.forEach((b, j) => { net[b.a] -= V.Q[j]; net[b.b] += V.Q[j]; });
    for (let n = 0; n < net.length; n++) assert.ok(Math.abs(net[n]) < 1e-9, L.nodes[n].name + " imbalance " + net[n]);
    // one loop per chord: the face node and the sealed old workings' nodes are off the network
    const onNet = new Set(V.br.flatMap((b) => [b.a, b.b]));
    assert.equal(onNet.size, L.nodes.length - 1 - L.nodes.filter((n) => n.name.startsWith("old")).length);
    assert.equal(V.loops.length, V.br.length - (onNet.size - 1), "one loop per chord");
    // no air through the old workings: they are not in the network at all
    assert.ok(V.br.every((b) => !b.seg || !b.seg.sealed));
    for (const lp of V.loops) {
      let p = 0;
      for (const [j, s] of lp) { const b = V.br[j], Q = V.Q[j]; p += s * ((b.R + (b.fan ? VENT.fanA : 0)) * Q * Math.abs(Q) - (b.fan ? VENT.fanP0 : 0)); }
      assert.ok(Math.abs(p) < 1e-6, "loop residual " + p + " Pa");
    }
    // the fan: on its curve and on the mine's; 20 to 40 m3/s (about 1.1 to 2.3 m/s in the roadways)
    const Qf = V.Qfan;
    assert.ok(Qf > 20 && Qf < 40, "fan " + Qf.toFixed(2) + " m3/s");
    // air goes down the winding shaft, in along the intake, across the last cut-through, back along the return, up the fan shaft
    assert.ok(segQ(L, V, "shaftW") < 0 && segQ(L, V, "shaftF") > 0, "down the downcast, up the upcast");
    assert.ok(segQ(L, V, "intake3") > 0 && segQ(L, V, "return3") < 0 && segQ(L, V, "cut5") > 0);
    // the closed stoppings leak a little: each under 1 % of the fan's air, but not nothing
    for (const n of [1, 2, 3, 4]) { const q = segQ(L, V, "cut" + n); assert.ok(q > 0 && q < 0.01 * Qf, "stopping " + n + " leaks " + q); }
    assert.ok(segQ(L, V, "cut5") > 0.97 * Qf, "nearly all the air reaches the face's cut-through");
    // the brattice carries its share of the air reaching the last junction into the heading
    assert.ok(Math.abs(V.Qb - VENT.fb * V.Qface) < 1e-9 && V.Qb > 5, "brattice " + V.Qb.toFixed(2) + " m3/s");
  }
});

test("a blown stopping drops to an open cut-through and short-circuits the face; the fan off stops the air", () => {
  const { L, V } = fresh(false), SW = defaultSwitches();
  V.solve(SW);
  const face0 = V.Qface, R0 = V.br.find((b) => b.seg && b.seg.name === "cut1").R;
  assert.ok(V.converged && V.resid < 1e-6, "converged before: residual " + V.resid + " Pa");
  assert.equal(V.blowStopping(1), true);
  assert.ok(V.converged && V.resid < 1e-6, "and after the stopping blows: residual " + V.resid + " Pa");
  assert.equal(V.blowStopping(1), false, "only once");
  const R1 = V.br.find((b) => b.seg && b.seg.name === "cut1").R;
  assert.ok(R0 > 4000 && R1 < 0.01, "cut-through 1 resistance " + R0 + " -> " + R1);
  // the open cut-through's 25 m against 300 m of intake and return: about five sixths of the air takes the short cut
  assert.ok(segQ(L, V, "cut1") > 0.75 * V.Qfan, "most of the air goes straight across the first cut-through: " + (segQ(L, V, "cut1") / V.Qfan).toFixed(2));
  assert.ok(V.Qface < 0.25 * face0, "the face's air falls from " + face0.toFixed(1) + " to " + V.Qface.toFixed(2) + " m3/s");
  assert.ok(V.Qb < 0.25 * VENT.fb * face0, "and so does the brattice's");
  assert.equal(V.blowStopping("cut3"), true, "by name");
  V.reset();
  assert.deepEqual(V.stopped(), [true, true, true, true, false], "reset closes them again");
  V.solve(Object.assign(defaultSwitches(), { fan: 0 }));
  assert.ok(Math.abs(V.Qfan) < 1e-6, "fan off: no air " + V.Qfan);
  assert.equal(V.Qb, 0);
});

test("methane goes with the air: a puff at the face comes out of the fan shaft, and the gas is conserved to round-off", () => {
  const { L, V } = fresh(true), SW = defaultSwitches();
  V.solve(SW);
  const NC = L.cells.length, emit = new Float64Array(NC), face = V.heading.cells[V.heading.n - 1];
  // 60 s of 0.5 m3/s at the face, then 30 min of nothing
  emit[face] = 0.5;
  V.step(60, SW, emit);
  const shaftF = L.segs.find((s) => s.name === "shaftF"), top = shaftF.cells[shaftF.n - 5], bottom = shaftF.cells[4];
  let seenBottom = 0, seenTop = 0, tBottom = -1;
  for (let t = 0; t < 1800; t += 1) {
    V.step(1, SW, null);
    if (V.ch4[bottom] > seenBottom) { seenBottom = V.ch4[bottom]; tBottom = t; }
    seenTop = Math.max(seenTop, V.ch4[top]);
  }
  assert.ok(seenBottom > 1e-4 && seenTop > 1e-4, "the puff reaches the fan shaft " + seenBottom + " " + seenTop);
  // 400 m of return at about 1.7 m/s, give or take the mixing: a few minutes
  assert.ok(tBottom > 120 && tBottom < 600, "it arrives at the shaft bottom after " + tBottom + " s");
  const b = V.bal;
  assert.ok(Math.abs(b.emitted - 30) < 1e-9, "30 m3 emitted");
  assert.ok(b.out > 29, "nearly all of it has gone up the fan shaft in 30 min: " + b.out.toFixed(3));
  assert.ok(Math.abs(V.mass() - (b.emitted - b.displaced - b.out)) < 1e-9 * b.emitted, "balance " + (V.mass() - (b.emitted - b.displaced - b.out)));
  for (let i = 0; i < NC; i++) assert.ok(V.ch4[i] >= -1e-15 && V.ch4[i] < 1, "cell " + i + " " + V.ch4[i]);
});

test("with the fan off the gas only spreads, it doesn't flow, and it still balances", () => {
  const { L, V } = fresh(true), SW = Object.assign(defaultSwitches(), { fan: 0 });
  V.solve(SW);
  const emit = new Float64Array(L.cells.length), face = V.heading.cells[V.heading.n - 1];
  emit[face] = 0.02;
  V.step(3600, SW, emit);
  assert.ok(V.ch4[face] > 0.05, "a still heading fills: " + V.ch4[face]);
  const shaftF = L.segs.find((s) => s.name === "shaftF");
  assert.ok(V.ch4[shaftF.cells[50]] < 1e-6, "nothing reaches the fan shaft");
  assert.ok(Math.abs(V.mass() - (V.bal.emitted - V.bal.displaced - V.bal.out)) < 1e-9 * V.bal.emitted);
});

test("a big source at the face stays stable: the substep follows the face's gas flow", () => {
  const { L, V } = fresh(true), SW = Object.assign(defaultSwitches(), { brattice: false });
  V.solve(SW);
  const emit = new Float64Array(L.cells.length);
  for (const c of V.heading.cells.slice(-4)) emit[c] = 1.0; // 4 m3/s of methane, far past anything the shift makes
  for (let t = 0; t < 1800; t += 1) V.step(1, SW, emit);
  for (let i = 0; i < L.cells.length; i++) assert.ok(V.ch4[i] >= -1e-12 && V.ch4[i] <= 1 + 1e-12, "cell " + i + " " + V.ch4[i]);
  assert.ok(V.ch4[V.heading.cells[V.heading.n - 1]] > 0.9, "the face fills with it");
  const b = V.bal; assert.ok(Math.abs(V.mass() - (b.emitted - b.displaced - b.out)) < 1e-9 * b.emitted);
});
