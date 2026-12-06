// The shift: a safe mine stays safe for hours (Review Focus 3), sabotage builds gas, the monitor trips the miner (and a
// covered or bypassed one doesn't), the ignition sources fire only in 4.4 to 17 % methane at the source, and the tonnes
// count only when a skip tips at the surface.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const M = load(["layout.js", "models.js", "vent.js", "shift.js"], ["makeLayout", "makeParts", "makeAlive", "makeVent", "makeShift", "defaultSwitches", "GAS", "VENT"]);
function rig(sw) {
  const L = M.makeLayout(), P = M.makeParts(L), A = M.makeAlive(L, P), V = M.makeVent(L), SW = Object.assign(M.defaultSwitches(), sw || {});
  V.solve(SW);
  return { L, P, A, V, SW, sh: M.makeShift(L, P, A) };
}
const X100 = 100 / 60; // one frame at x100
// run the shift for sec seconds in x100 frames; watch(r, events) is called after each frame
function run(r, sec, watch) { const all = []; for (let t = 0; t < sec - 1e-9; t += X100) { const e = r.sh.step(X100, r.SW, r.V); all.push(...e); if (watch) watch(r, e); } return all; }
const count = (evs, k) => evs.filter((e) => e.kind === k).length;
const pct = (v) => (100 * v).toFixed(2) + " %";

test("defaultSwitches", () => {
  assert.deepEqual(M.defaultSwitches(), { fan: 1, brattice: true, monitor: "ok", drainage: true, dustOut: 0.85, dustIn: 0.85, explosive: "P5", pocket: false, sandstone: false, enclosure: false });
});

test("a safe mine stays safe: 6 sim hours at x100, no ignition, no trip, under 1 % at the face, gas balanced within 0.1 %", () => {
  // the safe switches of Review Focus 3, with every hazard on that only bites in gas: sandstone, a damaged enclosure, quarry explosive
  const r = rig({ dustOut: 0.8, dustIn: 0.8, sandstone: true, enclosure: true, explosive: "quarry" });
  let maxFace = 0, maxMon = 0, minT = Infinity, cut = 0, frames = 0;
  const evs = run(r, 6 * 3600, (r) => {
    for (const c of r.V.heading.cells.slice(-4)) maxFace = Math.max(maxFace, r.V.ch4[c]);
    maxMon = Math.max(maxMon, r.V.ch4[r.sh.monitorCell()]);
    frames++; if (r.sh.cutting) cut++;
  });
  assert.equal(count(evs, "ignite"), 0, "no ignition");
  assert.equal(count(evs, "trip"), 0, "the monitor never trips");
  assert.ok(maxFace < 0.01, "face methane peaks at " + pct(maxFace));
  assert.ok(maxMon < 0.01, "the monitor peaks at " + pct(maxMon));
  assert.ok(count(evs, "shot") >= 30, "shots fired: " + count(evs, "shot"));
  assert.ok(cut / frames > 0.3, "the miner cut " + (100 * cut / frames).toFixed(0) + " % of the time");
  assert.ok(r.sh.tonnes > 5000, "tonnes hoisted " + r.sh.tonnes.toFixed(0));
  const b = r.V.bal, err = Math.abs(r.V.mass() - (b.emitted - b.out)) / b.emitted;
  assert.ok(err < 0.001, "gas balance error " + err);
  assert.ok(b.emitted > 1000, "it did emit: " + b.emitted.toFixed(0) + " m3");
  for (const v of r.V.ch4) assert.ok(Number.isFinite(v) && v >= 0 && v < 0.01);
  console.log("# safe 6 h: face peak " + pct(maxFace) + ", monitor peak " + pct(maxMon) + ", " + r.sh.tonnes.toFixed(0) + " t, " + b.emitted.toFixed(0) + " m3 emitted, balance error " + err.toExponential(1));
});

test("brattice down: the face climbs past 5 % within 30 sim min, and the monitor stops the miner on the way", () => {
  const r = rig();
  run(r, 1200);
  r.SW.brattice = false;
  let t5 = -1, t = 0;
  const evs = run(r, 1800, (r) => { t += X100; if (t5 < 0 && r.V.ch4[r.sh.faceCell] > 0.05) t5 = t; });
  assert.ok(t5 > 0 && t5 <= 1800, "past 5 % after " + (t5 / 60).toFixed(1) + " min");
  assert.ok(count(evs, "trip") >= 1 && !r.sh.power, "tripped, and the miner is off");
  assert.equal(r.A.st.miner.power, 0);
  assert.equal(r.sh.cutting, false);
  console.log("# brattice down: past 5 % at the face after " + (t5 / 60).toFixed(1) + " min");
});

test("the monitor latches: trips at 1.25 %, gives the power back only under 1.0 %", () => {
  const r = rig();
  run(r, 600);
  const mc = r.sh.monitorCell(), set = (v) => { r.V.ch4[mc] = v; };
  set(0.0124); let e = r.sh.step(0.01, r.SW, r.V); assert.equal(count(e, "trip"), 0, "1.24 %: no trip");
  set(0.0126); e = r.sh.step(0.01, r.SW, r.V); assert.equal(count(e, "trip"), 1, "1.26 %: trip"); assert.equal(r.sh.power, false);
  set(0.0105); e = r.sh.step(0.01, r.SW, r.V); assert.equal(r.sh.power, false, "1.05 %: still off (latched)");
  set(0.0095); e = r.sh.step(0.01, r.SW, r.V); assert.equal(count(e, "reset"), 1, "0.95 %: reset"); assert.equal(r.sh.power, true);
});

test("a covered monitor reads clean air and never trips, while the gas builds", () => {
  const r = rig();
  run(r, 600);
  r.SW.brattice = false; r.SW.monitor = "covered";
  const evs = run(r, 1800);
  assert.equal(count(evs, "trip"), 0);
  assert.equal(r.sh.reading, 0, "reads 0");
  assert.ok(r.V.ch4[r.sh.monitorCell()] > 0.0125, "with " + pct(r.V.ch4[r.sh.monitorCell()]) + " at its head");
  assert.equal(r.sh.power, true);
});

test("a bypassed monitor reads and alarms but keeps the miner cutting", () => {
  const r = rig();
  run(r, 600);
  r.SW.brattice = false; r.SW.monitor = "bypassed";
  let cutHigh = 0;
  const evs = run(r, 1800, (r) => { if (r.sh.cutting && r.V.ch4[r.sh.monitorCell()] > 0.02) cutHigh++; });
  assert.ok(count(evs, "trip") >= 1 && evs.find((e) => e.kind === "trip").bypassed, "it trips its alarm");
  assert.equal(count(evs, "nopower"), 0, "but never the power");
  assert.ok(r.sh.reading > 0.0125, "reading " + pct(r.sh.reading));
  assert.ok(cutHigh > 100, "the miner cut on in over 2 % methane (" + cutHigh + " frames)");
});

test("quarry explosive in gas over 4.4 % ignites at the shot; permitted explosive doesn't; nor does quarry in clean air", () => {
  const fill = (r, v) => { for (const c of r.V.heading.cells.slice(-4)) r.V.ch4[c] = v; };
  let r = rig({ explosive: "quarry" });
  run(r, 300); fill(r, 0.06);
  let e = r.sh.shot(r.SW, r.V);
  const ig = e.find((x) => x.kind === "ignite");
  assert.ok(ig, "lit");
  assert.equal(ig.source, "shot"); assert.equal(ig.cell, r.sh.faceCell, "at the shot, the face");
  assert.ok(Math.abs(ig.ch4 - 0.06) < 1e-12);
  assert.ok(r.sh.lit && r.sh.lit.cell === r.sh.faceCell);
  r = rig({ explosive: "P5" }); run(r, 300); fill(r, 0.06);
  assert.equal(count(r.sh.shot(r.SW, r.V), "ignite"), 0, "permitted explosive in 6 %: no ignition");
  r = rig({ explosive: "quarry" }); run(r, 300); fill(r, 0.02);
  assert.equal(count(r.sh.shot(r.SW, r.V), "ignite"), 0, "quarry in 2 %: too lean");
  fill(r, 0.25);
  assert.equal(count(r.sh.shot(r.SW, r.V), "ignite"), 0, "quarry in 25 %: too rich");
  // and on its own: brattice down, quarry explosive, monitor working; the shift's own shots light it within the hour
  r = rig({ explosive: "quarry" }); run(r, 600); r.SW.brattice = false;
  const evs = run(r, 3600);
  const lit = evs.find((x) => x.kind === "ignite");
  assert.ok(lit && lit.source === "shot" && lit.ch4 >= 0.044 && lit.ch4 <= 0.17, "the shift's shot lit it: " + JSON.stringify(lit));
});

test("sandstone and a damaged enclosure light gas only where the methane is in range and only with power on; light it needs fuel", () => {
  // sandstone, monitor working: the monitor stops the miner before the gas gets into range, so it never lights
  let r = rig({ sandstone: true, enclosure: true }); run(r, 600); r.SW.brattice = false;
  let evs = run(r, 1800);
  assert.equal(count(evs, "ignite"), 0, "a working monitor keeps the sparks out of the gas");
  assert.ok(r.V.ch4[r.sh.faceCell] > 0.05, "though the gas is there");
  // light it: there is fuel at the face, so it lights, where it is nearest 9.5 %
  evs = r.sh.lightIt(r.V);
  const lit = evs.find((e) => e.kind === "ignite");
  assert.ok(lit && lit.source === "light" && lit.ch4 >= 0.044 && lit.ch4 <= 0.17, JSON.stringify(lit));
  assert.equal(r.L.segs[r.L.cells[lit.cell].seg].kind, "heading");
  // sandstone with the monitor bypassed: lights at the drum
  r = rig({ sandstone: true, monitor: "bypassed" }); run(r, 600); r.SW.brattice = false;
  evs = run(r, 3600);
  let ig = evs.find((e) => e.kind === "ignite");
  assert.ok(ig && ig.source === "sandstone", "sandstone strike lights it: " + JSON.stringify(ig));
  assert.ok(ig.ch4 >= 0.044 && ig.ch4 <= 0.17);
  assert.equal(count(evs, "ignite"), 1, "one ignition, then the shift holds it until rearmed");
  // a damaged enclosure, monitor covered: lights at the miner's body
  r = rig({ enclosure: true, monitor: "covered" }); run(r, 600); r.SW.brattice = false;
  evs = run(r, 3600);
  ig = evs.find((e) => e.kind === "ignite");
  assert.ok(ig && ig.source === "enclosure", "the damaged enclosure lights it: " + JSON.stringify(ig));
  assert.ok(Math.abs(r.L.cells[ig.cell].x - (r.P.byId.miner.m[9] - 0.25)) < 1.01);
  // light it in a clean mine: nothing to burn
  r = rig(); run(r, 600);
  evs = r.sh.lightIt(r.V);
  assert.equal(count(evs, "ignite"), 0); assert.equal(count(evs, "nofuel"), 1);
});

test("tonnes rise only when a skip tips at the surface, by what it was loaded with at the bottom", () => {
  const r = rig();
  const W = r.A.st.winder;
  let last = 0, loaded = 0, rises = 0;
  run(r, 1200, (r, e) => {
    const t = r.sh.tonnes;
    if (t !== last) {
      rises++;
      // a dump: the winder has just rolled into a loading dwell, with a skip at the top
      const ph = r.A.phase(W);
      assert.ok((ph === "load" || ph === "load2") && W.t < X100 + 1e-6, "tonnes rose in " + ph + " at " + W.t);
      assert.equal(count(e, "dump"), 1);
      const top = ph === "load" ? W.zB : W.zA;
      assert.ok(top > -20, "the skip that tipped is at the top: z " + top);
      assert.ok(t > last && t - last <= 15.0001, "a skip carries up to 15 t: " + (t - last));
      last = t;
    }
  });
  assert.ok(rises > 20, rises + " dumps in 20 min");
  // everything tipped was loaded at the bottom first: hoisted (loaded) = tipped + what is in the skips now
  assert.ok(Math.abs(r.A.st.hoisted / 1000 - (r.sh.tonnes + (r.sh.S.inSkip[0] + r.sh.S.inSkip[1]) / 1000)) < 1e-9);
});

test("the shift drives the mine: a tripped miner stands with its drum stopped, a car waits under it, the fan follows its switch", () => {
  const r = rig({ pocket: true });
  run(r, 600);
  assert.equal(r.sh.power, false, "the pocket trips the monitor");
  const M0 = Object.assign({}, r.A.st.miner), x0 = r.P.byId.miner.m[9];
  run(r, 60);
  assert.equal(r.A.st.miner.drum, M0.drum, "drum stopped");
  assert.equal(r.P.byId.miner.m[9], x0, "miner where it stopped");
  const loading = r.A.st.cars.find((C) => r.A.phase(C) === "load");
  assert.ok(loading, "a car waits under the miner");
  const l0 = loading.load; run(r, 30); assert.equal(loading.load, l0, "and gets no more coal");
  assert.ok(!r.A.st.cars.some((C) => r.A.phase(C) === "go"), "the other car doesn't drive in on top of it");
  r.SW.fan = 0; run(r, 5); assert.equal(r.A.st.fan.rev, 0);
  r.SW.fan = 1; r.SW.pocket = false; run(r, 600);
  assert.equal(r.sh.power, true, "pocket off: the gas clears and the power comes back");
  assert.ok(r.A.st.miner.drum > M0.drum, "the drum turns again");
});
