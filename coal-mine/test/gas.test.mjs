// Methane: made at the faces and along the coal ribs, carried by the air (vent.js), and read by the miner's monitor (ops.js).
// Every emission value is ours (labelled in ops.js and vent.js); these tests pin the behaviour those values were tuned for.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { buildNet, makeVent, makeOps, defaultSwitches } = load(["net.js", "vent.js", "ops.js"], ["buildNet", "makeVent", "makeOps", "defaultSwitches"]);
const NET = buildNet();
const pct = (v) => (v * 100).toFixed(3) + "%";
const segOf = (kind, x) => NET.segs.find((s) => s.kind === kind && NET.nodes[s.a].p[0] === x);
const cellsOf = (s) => { const a = []; for (let c = s.c0; c <= s.c1; c++) a.push(c); return a; };
const shaft = (s) => s.kind === "shaftW" || s.kind === "shaftF";
const coalCells = NET.segs.filter((s) => !shaft(s)).flatMap(cellsOf);
const inBounds = (V) => { for (let i = 0; i < V.ch4.length; i++) if (!(V.ch4[i] >= 0 && V.ch4[i] <= 1)) return "cell " + i + " = " + V.ch4[i]; return null; };
const balance = (V) => Math.abs(V.made - V.lost - V.total());

// a mine: ventilation solved for the switches, the shift, and the gas carried along
function mine(sw, p) {
  const S = Object.assign(defaultSwitches(), sw || {}), V = makeVent(NET, p), O = makeOps(NET);
  V.solve(S);
  return { V, O, sw: S, face: V.exchange[0].cells[V.exchange[0].cells.length - 1], drill: V.exchange[1].cells[V.exchange[1].cells.length - 1] };
}
// run the coupled mine for secs in steps of h, calling f(result, sensor reading, time) after each step
function run(M, secs, h, f) {
  let r = null;
  const gas = (c) => M.V.ch4[c];
  for (let t = h; t <= secs + 1e-9; t += h) {
    r = M.O.step(h, M.sw, gas); M.V.stepGas(h, r.emit);
    if (f && f(r, M.sw.monitor === "covered" ? 0 : M.V.ch4[r.miner.cell], t) === false) break;
  }
  return r;
}

// ---------------- the transport on its own (no rib make, no shift) ----------------
test("the gas field: a methane fraction per cell, empty at the start", () => {
  const V = makeVent(NET);
  assert.ok(V.ch4 instanceof Float32Array); assert.equal(V.ch4.length, NET.n);
  assert.equal(V.total(), 0); assert.equal(V.made, 0); assert.equal(V.lost, 0);
  for (const f of ["stepGas", "total", "pocket", "resetGas"]) assert.equal(typeof V[f], "function", f);
});

test("advection and junction mixing: steady gas from the miner face is E / Q in the return", () => {
  const M = mine(null, { rib: 0 }), V = M.V, E = 0.1;
  for (let t = 0; t < 3600; t++) V.stepGas(1, [{ cell: M.face, m3s: E }]);
  const ret = segOf("return", 300), Q = Math.abs(V.q[ret.id]);
  for (const c of cellsOf(ret)) assert.ok(Math.abs(V.ch4[c] - E / Q) < 0.03 * E / Q, "return cell " + c + " " + pct(V.ch4[c]) + " vs " + pct(E / Q));
  const q = V.exchange[0].q, sensorCell = V.exchange[0].cells[V.exchange[0].cells.length - 2];
  assert.ok(Math.abs(V.ch4[sensorCell] - E / q) < 0.03 * E / q, "beside the miner " + pct(V.ch4[sensorCell]) + " vs " + pct(E / q));
  for (const c of cellsOf(segOf("intake", 0))) assert.ok(V.ch4[c] < 1e-6, "fresh intake upwind of the faces");
  assert.ok(balance(V) < 1e-3 * V.made, "in = out + held");
});

test("in = out + held: methane leaves only up the shafts", () => {
  const M = mine(null, { rib: 0 }), V = M.V;
  for (let t = 0; t < 3600; t++) V.stepGas(1, [{ cell: M.face, m3s: 0.1 }, { cell: M.drill, m3s: 0.05 }]);
  for (let t = 0; t < 3600; t++) V.stepGas(1, []);
  assert.ok(Math.abs(V.made - 540) < 1e-6, "made " + V.made);
  assert.ok(V.lost > 500, "most of it has gone up the fan shaft: " + V.lost);
  assert.ok(balance(V) < 1e-3 * V.made, "balance " + balance(V));
});

test("substeps keep the Courant number under 0.9, and one big step matches many small ones", () => {
  const A = mine(null, { rib: 0 }), B = mine(null, { rib: 0 });
  for (let t = 0; t < 360; t++) A.V.stepGas(10, [{ cell: A.face, m3s: 0.1 }]);
  assert.ok(A.V.cfl > 0.3 && A.V.cfl < 0.9, "Courant " + A.V.cfl);
  for (let t = 0; t < 7200; t++) B.V.stepGas(0.5, [{ cell: B.face, m3s: 0.1 }]);
  const c = cellsOf(segOf("return", 0))[10];
  assert.ok(Math.abs(A.V.ch4[c] - B.V.ch4[c]) < 0.01 * B.V.ch4[c], pct(A.V.ch4[c]) + " vs " + pct(B.V.ch4[c]));
});

test("fan off: no air moves, gas only diffuses, and a big make never pushes a cell past 100%", () => {
  const M = mine({ fan: 0 }, { rib: 0 }), V = M.V;
  assert.equal(V.exchange[0].q, 0);
  for (let t = 0; t < 600; t++) V.stepGas(1, [{ cell: M.face, m3s: 5 }]);   // 3000 m3: far more than the dead end holds
  assert.equal(inBounds(V), null);
  assert.equal(V.ch4[M.face], 1, "the face is pure methane");
  assert.ok(balance(V) < 1e-3 * V.made, "balance " + balance(V));
  for (const c of cellsOf(segOf("return", 0))) assert.ok(V.ch4[c] < 1e-6, "nothing reaches the far return");
});

test("a pocket releases its methane at the miner face", () => {
  const M = mine(null, { rib: 0 }), V = M.V;
  V.pocket(200);
  V.stepGas(1, []);
  assert.ok(V.ch4[M.face] > 0.05, "face at once: " + pct(V.ch4[M.face]));
  for (let t = 0; t < 600; t++) V.stepGas(1, []);
  assert.ok(Math.abs(V.made - 200) < 1e-6, "all 200 m3 out of the coal: " + V.made);
  V.resetGas();
  assert.equal(V.total(), 0); assert.equal(V.made, 0); assert.equal(V.lost, 0);
});

// ---------------- the four scenarios: the shift and the gas together ----------------
test("defaults for 2 sim hours: the miner's sensor stays under 1.25% and the monitor never stops it", () => {
  const M = mine();
  let peak = 0, stopped = 0;
  const r = run(M, 7200, 1, (r, g) => { peak = Math.max(peak, g); if (r.miner.state === "gas") stopped++; });
  console.log("# defaults: sensor peak " + pct(peak) + ", face " + pct(M.V.ch4[M.face]) + ", tonnes " + r.tonnes);
  assert.ok(peak < 0.0125, "peak " + pct(peak)); assert.equal(stopped, 0);
  assert.ok(peak > 0.003, "but the cutting does show: " + pct(peak));
  assert.ok(r.tonnes > 0);
});

test("drainage off: the monitor trips again and again while the miner cuts", () => {
  const M = mine({ drainage: false });
  let trips = 0, was = false;
  const r = run(M, 7200, 1, (r) => { const g = r.miner.state === "gas"; if (g && !was) trips++; was = g; });
  console.log("# drainage off: " + trips + " trips in 2 h, " + r.tonnes + " t out");
  assert.ok(trips >= 10, "trips " + trips);
  const B = mine({ drainage: false, monitor: "bypassed" });
  let peak = 0;
  run(B, 7200, 1, (r, g) => { peak = Math.max(peak, g); });
  console.log("# drainage off, monitor bypassed: sensor peak " + pct(peak));
  assert.ok(peak > 0.0125 && peak < 0.05, "bypassed it cuts in gas over the trip line: " + pct(peak));
});

test("brattice down: the face goes over 5% within 30 sim minutes", () => {
  const M = mine({ brattice: false });
  let at = null;
  run(M, 1800, 1, (r, g, t) => { if (at === null && M.V.ch4[M.face] > 0.05) at = t; });
  console.log("# brattice down: miner face over 5% at " + at + " s; at 30 min face " + pct(M.V.ch4[M.face]) + ", drill face " + pct(M.V.ch4[M.drill]));
  assert.ok(at !== null && at <= 1800, "face at 30 min " + pct(M.V.ch4[M.face]));
  assert.ok(M.V.ch4[M.drill] > 0.05, "the blast face too");
});

test("fan off: methane rises in every coal roadway cell", () => {
  const M = mine();
  run(M, 3600, 2);
  const before = Float32Array.from(M.V.ch4), tot = M.V.total();
  M.sw.fan = 0; M.V.solve(M.sw);
  run(M, 3600, 2);
  const flat = coalCells.filter((c) => !(M.V.ch4[c] > before[c]));
  console.log("# fan off 1 h: total " + tot.toFixed(1) + " -> " + M.V.total().toFixed(1) + " m3, face " + pct(M.V.ch4[M.face]));
  assert.deepEqual(flat, [], "cells that did not rise");
  assert.ok(M.V.total() > tot);
});

test("a 200 m3 pocket at the face makes a flammable cloud (4.4 to 17%) along a stretch of roadway", () => {
  const M = mine();
  run(M, 1800, 1);
  M.V.pocket(200);
  let best = 0;
  run(M, 300, 1, () => {
    for (const s of NET.segs) { let n = 0; for (let c = s.c0; c <= s.c1; c++) { const v = M.V.ch4[c]; n = v >= 0.044 && v <= 0.17 ? n + 1 : 0; best = Math.max(best, n * s.len / (s.c1 - s.c0 + 1)); } }
  });
  console.log("# pocket: longest flammable stretch " + best + " m");
  assert.ok(best >= 20, "longest stretch " + best + " m");
});

test("x100 for 10 sim hours (10 s steps): every cell stays in 0..100% and in = out + held within 1%", () => {
  for (const sw of [{}, { fan: 0.3, brattice: false, drainage: false, monitor: "bypassed" }]) {
    const M = mine(sw);
    let bad = null;
    run(M, 36000, 10, (r, g, t) => { if (t % 3600 === 0) M.V.pocket(200); bad = bad || inBounds(M.V); if (bad) return false; });
    const V = M.V;
    console.log("# x100 10 h " + JSON.stringify(sw) + ": made " + V.made.toFixed(1) + ", lost " + V.lost.toFixed(1) + ", held " + V.total().toFixed(1) + " m3");
    assert.equal(bad, null);
    assert.ok(balance(V) <= 0.01 * V.made, "balance " + balance(V) + " of " + V.made);
  }
});

test("stepGas is cheap enough to run every frame", () => {
  const M = mine();
  run(M, 600, 1);
  const r = M.O.step(10, M.sw, (c) => M.V.ch4[c]), t0 = performance.now();
  for (let i = 0; i < 200; i++) M.V.stepGas(10, r.emit);
  const ms = (performance.now() - t0) / 200;
  console.log("# stepGas(10 s) at x100: " + ms.toFixed(3) + " ms");
  assert.ok(ms < 3, ms + " ms");
});
