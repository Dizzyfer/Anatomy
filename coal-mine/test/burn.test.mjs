// Burning: methane and coal dust burn inside the explosion solver (blast.js), lit by real ignition sources (ops.js).
// The calibration ranges are NIOSH's (see the brief): a methane ignition zone alone carries flame about 65 m at about
// 100 kPa; a coal dust explosion runs while there is dust to burn; dust at 80% incombustible or more stops the flame.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { buildNet, makeBlast, makeVent, makeOps, defaultSwitches } = load(["net.js", "blast.js", "vent.js", "ops.js"], ["buildNet", "makeBlast", "makeVent", "makeOps", "defaultSwitches"]);
const NET = buildNet();
const P0 = 101325;
const seg = (kind, y) => NET.segs.find((s) => s.kind === kind && (y === undefined || NET.nodes[s.a].p[1] === y));
const minerFace = seg("face", 0), drillFace = seg("face", 40), shaftW = seg("shaftW"), shaftF = seg("shaftF");
const FACE = minerFace.c1;                                      // the miner's face cell (the closed end)
const xOf = (c) => NET.pos(c)[0];
const roadway = (c) => { const k = NET.segs[NET.seg[c]].kind; return k === "intake" || k === "return" || k === "face"; };
const intakeAt = (x) => { const s = NET.segs.find((g) => g.kind === "intake" && NET.nodes[g.a].p[0] <= x && NET.nodes[g.b].p[0] > x); return NET.cellAt(s.id, x - NET.nodes[s.a].p[0]); };
const returnAt = (x) => { const s = NET.segs.find((g) => g.kind === "return" && NET.nodes[g.a].p[0] <= x && NET.nodes[g.b].p[0] > x); return NET.cellAt(s.id, x - NET.nodes[s.a].p[0]); };
const pitW = intakeAt(1), pitF = returnAt(1);                  // the roadway cells at each shaft bottom
const topW = shaftW.c1, topF = shaftF.c1;

// 20 m of 9.5% methane at the miner's face: the 10 m face stub and the last 10 m of the intake
function faceGas(X) {
  const ch4 = new Float32Array(NET.n);
  for (let c = 0; c < NET.n; c++) {
    const s = NET.segs[NET.seg[c]];
    if (s === minerFace || (s.kind === "intake" && xOf(c) > 390)) ch4[c] = X;
  }
  return ch4;
}
function finite(B) {
  for (let i = 0; i < NET.n; i++) {
    if (!(Number.isFinite(B.p[i]) && Number.isFinite(B.u[i]) && Number.isFinite(B.T[i]) && Number.isFinite(B.burnt[i]) && Number.isFinite(B.lifted[i]))) return "cell " + i;
    if (!(B.burnt[i] >= 0 && B.burnt[i] <= 1)) return "burnt " + i + " = " + B.burnt[i];
  }
  for (let i = 0; i < B.Y.length; i++) if (!Number.isFinite(B.Y[i])) return "Y " + i;
  return null;
}
// run B for T sim seconds in steps of h; track the furthest flame (m from the ignition), the lowest x it reached on the
// roadways, the first flame time at each cell, and the peak wind at each collar
function burn(B, T, h = 0.002) {
  const out = { reach: 0, minX: Infinity, hotX: Infinity, maxSpeed: 0, steps: 0, sh: [shaftW, shaftF].map(() => ({ uMax: 0, uTop: 0, over72: 0 })) };
  for (let t = 0; t < T - 1e-9; t += h) {
    const dt = Math.min(h, T - t);
    B.step(dt); out.steps++;
    [shaftW, shaftF].forEach((s, k) => {
      const o = out.sh[k];
      for (let c = s.c0; c <= s.c1; c++) o.uMax = Math.max(o.uMax, Math.abs(B.u[c]));
      o.uTop = Math.max(o.uTop, Math.abs(B.u[s.c1]));
      if (B.u[s.c0 + 5] > 72) o.over72 += dt;          // up the shaft 10 m above pit bottom faster than 72 m/s
    });
    const f = B.flameFront();
    if (f) { if (f.s > out.reach) out.reach = f.s; if (f.speed > out.maxSpeed) out.maxSpeed = f.speed; }
    for (let c = 0; c < NET.n; c++) {
      if (B.flame[c] && roadway(c) && xOf(c) < out.minX) out.minX = xOf(c);
      if (B.T[c] > 873 && roadway(c) && xOf(c) < out.hotX) out.hotX = xOf(c);
    }
  }
  return out;
}
const mine = (o) => { const B = makeBlast(NET); B.load(o); return B; };
// what reaches each shaft (Task 10 decides Gertie's fate from these): peak gauge at the shaft bottom, peak wind up the
// shaft and at the collar, time the wind 10 m up runs over 72 m/s, flame arrival at the pit bottom, how far it went up
function shafts(B, r) {
  return [["winding", shaftW, pitW], ["fan", shaftF, pitF]].map(([name, s, pit], k) => {
    let up = -1; for (let c = s.c0; c <= s.c1; c++) if (B.flameAt[c] >= 0) up = Math.max(up, NET.s[c]);
    return name + " shaft: bottom peak " + (B.pMax[s.c0] / 1e3).toFixed(0) + " kPa, wind up to " + r.sh[k].uMax.toFixed(0) + " m/s (collar " + r.sh[k].uTop.toFixed(0) + " m/s, over 72 m/s for " + r.sh[k].over72.toFixed(2) + " s), flame at pit bottom " + (B.flameAt[pit] >= 0 ? B.flameAt[pit].toFixed(3) + " s" : "never") + ", up the shaft " + (up < 0 ? "none" : up.toFixed(0) + " m" + (B.flameAt[s.c0] >= 0 ? " from " + B.flameAt[s.c0].toFixed(3) + " s" : ""));
  });
}

test("the combustion interface: flame, burnt, lifted, flameFront, ignitable, ignite", () => {
  const B = mine({ ch4: faceGas(0.095), dustLoad: 0 });
  for (const k of ["flame"]) { assert.ok(B[k] instanceof Uint8Array, k); assert.equal(B[k].length, NET.n); }
  for (const k of ["burnt", "lifted", "flameAt"]) { assert.ok(B[k] instanceof Float32Array, k); assert.equal(B[k].length, NET.n); }
  for (const k of ["ignite", "ignitable", "flameFront", "reset"]) assert.equal(typeof B[k], "function", k);
  assert.equal(B.flameFront(), null, "nothing burning");
  assert.equal(B.ignitable(FACE), true, "9.5% methane is ignitable");
  assert.equal(B.ignitable(intakeAt(300)), false, "fresh air is not");
  assert.equal(B.ignite(intakeAt(300)), false, "lighting fresh air does nothing");
  assert.equal(B.active, false);
  assert.equal(B.ignite(FACE), true);
  assert.equal(B.active, true);
  B.step(0.01);
  assert.equal(B.flame[FACE], 1, "the face cell burns");
  assert.equal(B.floors, 0);
  const f = B.flameFront();
  assert.ok(f && Number.isInteger(f.cell) && f.s >= 0 && Number.isFinite(f.speed), JSON.stringify(f));
  assert.ok(B.flameAt[FACE] >= 0 && B.flameAt[intakeAt(300)] < 0, "flameAt: first flame time, -1 where it never burnt");
});

test("NIOSH methane zone: 20 m of 9.5% methane at the face, no dust: flame stops 40 to 100 m out, 50 to 200 kPa at 30 m", () => {
  const B = mine({ ch4: faceGas(0.095), dustLoad: 0 });
  B.ignite(FACE);
  const r = burn(B, 3);
  const p30 = B.pMax[intakeAt(380)];
  console.log("  methane only: flame reach " + r.reach.toFixed(1) + " m, fastest " + r.maxSpeed.toFixed(0) + " m/s; peak at 30 m " + (p30 / 1e3).toFixed(1) + " kPa; at the face " + (B.pMax[FACE] / 1e3).toFixed(1) + " kPa; pit bottom " + (B.pMax[pitW] / 1e3).toFixed(1) + " kPa; floors " + B.floors);
  assert.ok(r.reach >= 40 && r.reach <= 100, "flame reach " + r.reach);
  assert.ok(p30 >= 50e3 && p30 <= 200e3, "peak at 30 m " + p30);
  assert.equal(B.flameFront(), null, "the flame is out by 3 s");
  assert.equal(B.floors, 0); assert.equal(finite(B), null);
});

test("coal dust at 50% incombustible everywhere: the flame runs on the dust to both shaft bottoms", () => {
  const B = mine({ ch4: faceGas(0.095), dustInc: 0.5, dustLoad: makeBlast(NET).P.dustLoad });
  B.ignite(FACE);
  const r = burn(B, 5);
  console.log("  dust 50%: flame reach " + r.reach.toFixed(1) + " m, fastest " + r.maxSpeed.toFixed(0) + " m/s; most anywhere " + (Math.max(...B.pMax) / 1e3).toFixed(0) + " kPa; doors " + B.doorsT + " s; floors " + B.floors);
  for (const l of shafts(B, r)) console.log("    " + l);
  assert.ok(B.flameAt[pitW] > 0, "flame at the winding shaft bottom");
  assert.ok(B.flameAt[pitF] > 0, "flame at the fan shaft bottom");
  assert.equal(B.floors, 0); assert.equal(finite(B), null);
});

test("coal dust at 80% incombustible everywhere: the flame stops before 100 m", () => {
  const B = mine({ ch4: faceGas(0.095), dustInc: 0.8, dustLoad: makeBlast(NET).P.dustLoad });
  B.ignite(FACE);
  const r = burn(B, 3);
  console.log("  dust 80%: flame reach " + r.reach.toFixed(1) + " m; most lifted " + (Math.max(...B.lifted) * 1e3).toFixed(0) + " g/m3");
  assert.ok(r.reach < 100, "flame reach " + r.reach);
  assert.ok(Math.max(...B.lifted) > 0.02, "dust was lifted (it just does not burn)");
  assert.equal(B.floors, 0); assert.equal(finite(B), null);
});

// controller ruling: the front must stop at x in [150, 205]: at the x = 200 stretch boundary, or up to 50 m into the
// dusted stretch (with the stretch rule it stops at the boundary)
test("dust 50% inbye of x = 200 and 80% outbye: the flame stops at x 150 to 205, the pressure reaches both collars", () => {
  const inc = new Float32Array([0.8, 0.8, 0.8, 0.8, 0.5, 0.5, 0.5, 0.5]);
  const B = mine({ ch4: faceGas(0.095), dustInc: inc, dustLoad: makeBlast(NET).P.dustLoad });
  B.ignite(FACE);
  const r = burn(B, 4);
  // how far outbye the burnt gas stayed hot enough to relight (over 873 K): the lowest roadway x ever that hot
  console.log("  mixed: flame got down to x = " + r.minX.toFixed(1) + " m; peak at the winding collar " + (B.pMax[topW] / 1e3).toFixed(1) + " kPa, fan collar " + (B.pMax[topF] / 1e3).toFixed(1) + " kPa; doors " + B.doorsT + " s; hot gas (over 873 K) got down to x = " + r.hotX.toFixed(0) + " m");
  for (const l of shafts(B, r)) console.log("    " + l);
  assert.ok(r.minX >= 150 && r.minX <= 205, "lowest flame x " + r.minX);
  assert.ok(B.flameAt[shaftW.c0] < 0 && B.flameAt[shaftF.c0] < 0, "no flame in the shafts (stretch 0 is dusted)");
  assert.ok(B.pMax[topW] > 5000, "winding collar " + B.pMax[topW]);
  assert.ok(B.pMax[topF] > 5000, "fan collar " + B.pMax[topF]);
  assert.equal(B.floors, 0); assert.equal(finite(B), null);
});

test("too rich: lighting 20% methane does nothing; lighting the cloud's edge where it is near 10% does", () => {
  const ch4 = new Float32Array(NET.n);
  for (let c = 0; c < NET.n; c++) {
    const s = NET.segs[NET.seg[c]];
    if (s === minerFace) ch4[c] = 0.2;
    else if (s.kind === "intake") { const x = xOf(c); ch4[c] = x > 370 ? 0.2 : x > 330 ? 0.2 * (x - 330) / 40 : 0; }
  }
  const B = mine({ ch4, dustLoad: 0 });
  assert.equal(B.ignitable(FACE), false, "20% is over the upper limit");
  assert.equal(B.ignite(FACE), false);
  B.step(0.5);
  assert.equal(B.active, false); assert.equal(B.flame.reduce((a, b) => a + b, 0), 0, "no flame");
  const edge = intakeAt(350);                    // 10% here
  assert.ok(Math.abs(ch4[edge] - 0.1) < 0.01);
  assert.equal(B.ignite(edge), true);
  const r = burn(B, 4);
  console.log("  rich cloud lit at its edge: flame reach " + r.reach.toFixed(1) + " m, peak there " + (B.pMax[edge] / 1e3).toFixed(1) + " kPa; burnt at 20% cells " + B.burnt[FACE].toFixed(2));
  assert.ok(r.reach > 4, "the edge burns");
  assert.ok(B.burnt[FACE] < 0.5, "the too-rich core does not burn through");
  assert.equal(B.floors, 0); assert.equal(finite(B), null);
});

// the mine run hard for 6 sim hours, then lit: the field must stay finite and under 2 MPa
function worstGas(sw) {
  const S = Object.assign(defaultSwitches(), sw), V = makeVent(NET), O = makeOps(NET);
  V.solve(S);
  const gas = (c) => V.ch4[c];
  for (let t = 0; t < 6 * 3600; t += 10) {
    const r = O.step(10, S, gas); V.stepGas(10, r.emit);
    if (t % 3600 === 0) V.pocket(200);
  }
  return V.ch4;
}
test("everything at its worst for 6 sim hours, then lit: every field finite, under 2 MPa gauge", { timeout: 300000 }, () => {
  const worst = { brattice: false, monitor: "bypassed", drainage: false, explosive: "quarry", sandstone: true, enclosure: true, dust: new Float32Array(8) };
  for (const fan of [0, 0.3]) {
    const ch4 = worstGas(Object.assign({ fan }, worst));
    const B = mine({ ch4, dustInc: 0, dustLoad: makeBlast(NET).P.dustLoad });
    // light the ignitable cell nearest a face (the most confined place)
    let lit = -1, n = 0;
    for (let c = 0; c < NET.n; c++) if (B.ignitable(c)) { n++; if (lit < 0 || xOf(c) > xOf(lit)) lit = c; }
    assert.ok(lit >= 0, "something to light with the fan at " + fan);
    B.ignite(lit);
    const r = burn(B, 8, 0.005);
    const pm = Math.max(...B.pMax);
    console.log("  worst, fan " + fan + ": " + n + " ignitable cells, lit cell " + lit + "; flame reach " + r.reach.toFixed(0) + " m; peak gauge " + (pm / 1e3).toFixed(0) + " kPa; floors " + B.floors);
    assert.equal(finite(B), null);
    assert.ok(pm < 2e6, "peak " + pm);
    assert.equal(B.floors, 0);
  }
  // and the most fuel: the 20 m face zone with no stone dust anywhere and three times the page's dust load
  const B = mine({ ch4: faceGas(0.095), dustInc: 0, dustLoad: 3 * makeBlast(NET).P.dustLoad });
  B.ignite(FACE);
  burn(B, 6, 0.005);
  const pm = Math.max(...B.pMax);
  console.log("  no stone dust, 0.9 kg/m2: peak gauge " + (pm / 1e3).toFixed(0) + " kPa; floors " + B.floors);
  assert.equal(finite(B), null); assert.ok(pm < 2e6, "peak " + pm); assert.equal(B.floors, 0);
});

test("reset() mid-burn, and a second ignite while burning: clean state, no NaN", () => {
  const B = mine({ ch4: faceGas(0.095), dustInc: 0.5, dustLoad: makeBlast(NET).P.dustLoad });
  assert.equal(B.ignite(FACE), true);
  burn(B, 0.3);
  assert.ok(B.flameFront(), "burning");
  B.ignite(FACE); B.ignite(intakeAt(395)); B.ignite(intakeAt(100));     // again while burning: the burnt face, the front, fresh air
  burn(B, 0.3);
  assert.equal(finite(B), null);
  B.reset();
  assert.equal(B.active, false); assert.equal(B.t, 0); assert.equal(B.flameFront(), null); assert.equal(B.doorsOpen, false);
  for (let i = 0; i < NET.n; i++) {
    assert.ok(Math.abs(B.p[i] - P0) < 0.5 && B.u[i] === 0, "air at rest, cell " + i);
    assert.equal(B.flame[i], 0); assert.equal(B.burnt[i], 0); assert.equal(B.lifted[i], 0); assert.equal(B.pMax[i], 0); assert.ok(B.flameAt[i] < 0);
  }
  assert.equal(finite(B), null);
  assert.equal(B.ignitable(FACE), true, "reset goes back to the loaded gas");
  assert.equal(B.ignite(FACE), true);
  burn(B, 0.2);
  assert.ok(B.flameFront()); assert.equal(finite(B), null);
});

test("closed collars: the energy added is exactly the heat released, and mass is conserved", () => {
  const B = makeBlast(NET, { collars: "closed" });
  B.load({ ch4: faceGas(0.095), dustInc: 0.5, dustLoad: B.P.dustLoad });
  const m0 = B.mass(), e0 = B.energy();
  B.ignite(FACE); burn(B, 2, 0.005);
  const de = B.energy() - e0;
  console.log("  heat released " + (B.released / 1e6).toFixed(2) + " MJ, lost to the walls " + (B.heatLost / 1e6).toFixed(2) + " MJ, energy rise " + (de / 1e6).toFixed(2) + " MJ");
  assert.ok(B.released > 1e6, "it burnt");
  assert.ok(B.heatLost > 0, "the walls took some");
  assert.ok(Math.abs(de - (B.released - B.heatLost)) < 1e-6 * B.released, "energy " + de + " vs released less lost " + (B.released - B.heatLost));
  assert.equal(B.floors, 0);
  assert.ok(Math.abs(B.mass() - m0) < 1e-9 * m0);
});

test("budget: one sim second of a full dust explosion on the full network under 300 ms", () => {
  const go = () => { const B = mine({ ch4: faceGas(0.095), dustInc: 0.5, dustLoad: makeBlast(NET).P.dustLoad }); B.ignite(FACE); return B; };
  let B = go(); for (let k = 0; k < 30; k++) B.step(1 / 60);        // warm up the JIT
  B = go(); for (let k = 0; k < 60; k++) B.step(1 / 60);            // the flame is up to speed after the first second
  const t0 = performance.now();
  for (let k = 0; k < 60; k++) B.step(1 / 60);
  const ms = performance.now() - t0;
  const burning = B.flame.reduce((a, b) => a + b, 0);
  console.log("  hot sim second: " + ms.toFixed(1) + " ms, " + B.substeps + " substeps so far, " + burning + " cells burning at the end");
  assert.ok(burning > 0, "it was burning");
  assert.ok(ms < 300, ms + " ms");
  assert.equal(B.floors, 0);
});

test("P5 is tested not to ignite: firing it into gas in range gives no source; quarry explosive does", () => {
  for (const explosive of ["P5", "quarry"]) {
    const O = makeOps(NET), sw = defaultSwitches(); sw.explosive = explosive;
    const src = [];
    for (let t = 0; t < 1000; t += 1) { const r = O.step(1, sw, () => 0.095); if (r.blast) src.push(...r.sources.filter((s) => s.kind === "shot")); if (r.blast) break; }
    if (explosive === "P5") assert.deepEqual(src, []);
    else assert.equal(src.length, 1);
  }
});

test("B.shotLift(cell): a shot throws up the deposit over the shot zone, and the stretch rule decides if it burns", () => {
  const drillEnd = drillFace.c1;
  for (const [inc, want] of [[0.5, true], [0.85, false]]) {
    const B = mine({ dustInc: inc, dustLoad: makeBlast(NET).P.dustLoad });
    assert.equal(B.ignitable(drillEnd), false, "nothing lifted yet");
    B.shotLift(drillEnd);
    assert.ok(B.lifted[drillEnd] > 0.1, "dust in the air: " + B.lifted[drillEnd]);
    assert.equal(B.ignitable(drillEnd), want, "stone dust " + inc);
    if (want) { assert.equal(B.ignite(drillEnd), true); burn(B, 1); assert.equal(finite(B), null); assert.equal(B.floors, 0); }
  }
});
