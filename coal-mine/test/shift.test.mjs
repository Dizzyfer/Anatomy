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
  assert.deepEqual(M.defaultSwitches(), { fan: 1, brattice: true, monitor: "ok", drainage: true, dustOut: 0.85, dustIn: 0.85, explosive: "P5", pocket: false, sandstone: false, enclosure: false, seal50: false });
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
  assert.equal(count(evs, "shot"), 3, "shots fired at 1, 3 and 5 h, quarry explosive, no gas test: " + count(evs, "shot"));
  assert.ok(cut / frames > 0.15, "the miner cut " + (100 * cut / frames).toFixed(0) + " % of the time");
  assert.ok(r.sh.tonnes > 900, "tonnes hoisted " + r.sh.tonnes.toFixed(0));
  const b = r.V.bal, err = Math.abs(r.V.mass() - (b.emitted - b.displaced - b.out)) / b.emitted;
  assert.ok(err < 0.001, "gas balance error " + err);
  assert.ok(b.displaced < 0.01 * b.emitted, "the methane pushed out by the ribs' and belt's new gas is a sliver in a safe mine: " + (b.displaced / b.emitted).toExponential(1));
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

test("the monitor (machine-mounted, 30 CFR 75.342): warns at 1.0 %, cuts the power at 2.0 %, gives it back only under 1.0 %", () => {
  const r = rig();
  run(r, 600);
  const mc = r.sh.monitorCell(), set = (v) => { r.V.ch4[mc] = v; };
  set(0.0099); let e = r.sh.step(0.01, r.SW, r.V); assert.equal(count(e, "warn") + count(e, "trip"), 0, "0.99 %: nothing");
  set(0.0101); e = r.sh.step(0.01, r.SW, r.V); assert.equal(count(e, "warn"), 1, "1.01 %: warning"); assert.equal(r.sh.power, true, "but the power stays on");
  set(0.0199); e = r.sh.step(0.01, r.SW, r.V); assert.equal(count(e, "trip"), 0, "1.99 %: no trip");
  set(0.0201); e = r.sh.step(0.01, r.SW, r.V); assert.equal(count(e, "trip"), 1, "2.01 %: trip"); assert.equal(r.sh.power, false);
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
  assert.ok(r.V.ch4[r.sh.monitorCell()] > 0.02, "with " + pct(r.V.ch4[r.sh.monitorCell()]) + " at its head");
  assert.equal(r.sh.power, true);
});

test("a bypassed monitor reads and alarms but keeps the miner cutting", () => {
  const r = rig();
  run(r, 600);
  r.SW.brattice = false; r.SW.monitor = "bypassed";
  let cutHigh = 0;
  const evs = run(r, 1800, (r) => { if (r.sh.cutting && r.V.ch4[r.sh.monitorCell()] > 0.025) cutHigh++; });
  assert.ok(count(evs, "trip") >= 1 && evs.find((e) => e.kind === "trip").bypassed, "it trips its alarm");
  assert.equal(count(evs, "nopower"), 0, "but never the power");
  assert.ok(r.sh.reading > 0.02, "reading " + pct(r.sh.reading));
  assert.ok(cutHigh > 50, "the miner cut on in over 2.5 % methane (" + cutHigh + " frames)");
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
  // permitted explosive: the shotfirer tests first, and holds the shot at 1.0 % or more (30 CFR 75.1324)
  r = rig({ explosive: "P5" }); run(r, 300); fill(r, 0.06);
  e = r.sh.shot(r.SW, r.V);
  assert.equal(count(e, "ignite") + count(e, "shot"), 0, "permitted explosive in 6 %: the shot is held");
  assert.equal(count(e, "shotheld"), 1);
  fill(r, 0.0099);
  e = r.sh.shot(r.SW, r.V);
  assert.ok(count(e, "shot") === 1 && e[0].tested && e[0].ch4 < 0.01, "in 0.99 %: tested, fired");
  r = rig({ explosive: "quarry" }); run(r, 300); fill(r, 0.02);
  assert.equal(count(r.sh.shot(r.SW, r.V), "ignite"), 0, "quarry in 2 %: too lean");
  fill(r, 0.25);
  assert.equal(count(r.sh.shot(r.SW, r.V), "ignite"), 0, "quarry in 25 %: too rich");
  // and on its own: brattice down, quarry explosive, monitor working; the shift's own shots light it within the hour
  r = rig({ explosive: "quarry" }); run(r, 600); r.SW.brattice = false;
  const evs = run(r, 3600); // the first shot of the shift is an hour in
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
  // light it while it is already alight
  assert.equal(r.sh.lightIt(r.V)[0].kind, "burning");
  // light it in a clean mine: nothing to burn
  r = rig(); run(r, 600);
  evs = r.sh.lightIt(r.V);
  assert.equal(count(evs, "ignite"), 0); assert.equal(count(evs, "nofuel"), 1);
});

test("tonnes rise only when a skip tips at the surface, by what it was loaded with at the bottom", () => {
  const r = rig();
  const W = r.A.st.winder;
  let last = 0, loaded = 0, rises = 0;
  run(r, 3600, (r, e) => {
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
  assert.ok(rises >= 8, rises + " dumps in an hour");
  // everything tipped was loaded at the bottom first: hoisted (loaded) = tipped + what is in the skips now
  assert.ok(Math.abs(r.A.st.hoisted / 1000 - (r.sh.tonnes + (r.sh.S.inSkip[0] + r.sh.S.inSkip[1]) / 1000)) < 1e-9);
});

test("the shift drives the mine: a tripped miner stands with its drum stopped, a car waits under it, the fan follows its switch", () => {
  const r = rig({ pocket: true });
  run(r, 900);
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

test("one honest clock: the hoisted rate over 2 sim hours is inside the cited band for a development section", () => {
  // a wide band: a 1979 shuttle car section's average of 234 t a shift (about 29 t/h over 8 h, NIOSH) up to ACARP's target
  // for a future development system, 10 m of heading an operating hour (about 238 t/h in our 5.5 x 3.2 m heading at our
  // 1.35 t/m3). Where in it we land is set by our 4.5 min bolting stand.
  const r = rig();
  run(r, 1200);
  const t0 = r.sh.tonnes;
  run(r, 7200);
  const rate = (r.sh.tonnes - t0) / 2;
  assert.ok(rate >= 29 && rate <= 238, "hoisted " + rate.toFixed(0) + " t/h");
  assert.ok(rate > 150, "and near our design rate of about 200 t/h: " + rate.toFixed(0));
  console.log("# hoisted " + rate.toFixed(0) + " t/h over 2 h");
});

test("the gas never passes 100 %: the worst sabotage for hours, and the fan off for 8 h", () => {
  for (const [sw, sec, what] of [[{ brattice: false, drainage: false, pocket: true, monitor: "bypassed" }, 4 * 3600, "brattice down, drainage off, a pocket, monitor bypassed, 4 h"], [{ fan: 0, drainage: false, pocket: true }, 8 * 3600, "fan off, drainage off, a pocket, 8 h"]]) {
    const r = rig(sw);
    let top = 0;
    run(r, sec, (r) => { for (const v of r.V.ch4) if (v > top) top = v; });
    assert.ok(top <= 1 + 1e-12, what + ": peak " + pct(top));
    const b = r.V.bal, err = Math.abs(r.V.mass() - (b.emitted - b.displaced - b.out)) / b.emitted;
    assert.ok(err < 1e-6, what + ": balance " + err);
    console.log("# " + what + ": peak " + pct(top) + ", displaced " + (100 * b.displaced / b.emitted).toFixed(1) + " % of the gas emitted");
  }
});
