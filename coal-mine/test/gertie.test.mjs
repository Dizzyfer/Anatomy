// Gertie: what the wind up the winding shaft does to her (gertie-fate.js on blast.js). Her fate comes from the solver's
// own numbers, never from a fixed answer: the look-ahead (a clone of the solver) must agree with what the live solver
// then does, stepped a different way.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./load.mjs";

const L = load(["net.js", "blast.js", "damage.js", "gertie-fate.js"],
  ["buildNet", "makeBlast", "makeDamage", "hoverSpeed", "rideShaft", "gertieFate", "fateJob", "gertieStart", "gertieStep", "shaftField", "pitArrived", "flyStep", "GFATE", "GCANOPY"]);
const NET = L.buildNet();
const xOf = (c) => NET.pos(c)[0];
const minerFace = NET.segs.find((s) => s.kind === "face" && NET.nodes[s.a].p[1] === 0);
const fmt = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? +v.toFixed(2) : v));

// methane X over the miner face stub and the last len m of the intake (len 10: the 20 m of burn.test and damage.test)
function faceGas(X, len) {
  const ch4 = new Float32Array(NET.n);
  for (let c = 0; c < NET.n; c++) { const s = NET.segs[NET.seg[c]]; if (s === minerFace || (s.kind === "intake" && xOf(c) > 400 - len)) ch4[c] = X; }
  return ch4;
}
// lit at the miner face with the damage model attached (the page's way: DM sets the stoppings' limit), stepped until the
// pressure front reaches pit bottom; that is when the page asks for her fate
function toPit(B) {
  const DM = L.makeDamage(NET); DM.reset({}, B);
  while (!L.pitArrived(B) && B.t < 20) { B.step(0.01); DM.update(B); }
  assert.ok(L.pitArrived(B), "the pressure front reached pit bottom");
  return B;
}
function litRun(ch4, inc, load) {
  const B = L.makeBlast(NET); B.load({ ch4, dustInc: inc, dustLoad: load });
  assert.ok(B.ignite(minerFace.c1), "it lights");
  return toPit(B);
}
// the live solver itself carried on, in steps of 0.005 s (the look-ahead takes 0.01 s), with her riding it 1 ms at a time
// and the look-ahead's own end rules: an independent check that the fate is the solver's and not the stepping's
function liveRide(B) {
  const f = L.shaftField(B), g = L.gertieStart(), t0 = B.t, sw = NET.segs.find((s) => s.kind === "shaftW");
  let quiet = 0, reach0 = B.reach, still = 0;
  if (f(0).burning) return { fate: "refuge", g };
  for (;;) {
    B.step(0.005);
    for (let k = 0; k < 5 && !g.out && !g.caught; k++) L.gertieStep(g, f(g.z), 0.001, sw.len);
    if (g.caught) return { fate: "refuge", g };
    if (g.out) return { fate: "fly", g };
    let burning = false; for (let c = 0; c < B.n; c++) if (B.flame[c]) { burning = true; break; }
    if (B.reach > reach0 + 0.5) { reach0 = B.reach; still = 0; } else still += 0.005;
    const a = f(g.z);
    if ((!burning || still >= 2) && g.z === 0 && g.v === 0 && Math.abs(a.u) < 0.5 * L.hoverSpeed(a.rho)) quiet += 0.005; else quiet = 0;
    if (quiet >= 2 || !B.active || B.t - t0 >= 30) return { fate: "knocked", g };
  }
}
const stretch = (s0, rest) => { const v = new Float32Array(8).fill(rest); v[0] = s0; return v; };

test("gertie-fate.js is LIVE-safe (no backticks, dollar-brace, backslashes, import or export)", () => {
  const src = readFileSync(new URL("../src/gertie-fate.js", import.meta.url), "utf8");
  assert.ok(!src.includes(String.fromCharCode(96)), "backtick");
  assert.ok(!src.includes("$" + "{"), "dollar-brace");
  assert.ok(!src.includes(String.fromCharCode(92)), "backslash");
  assert.ok(!/^\s*(import|export)\b/m.test(src), "import/export");
});

test("her numbers: 680 kg, Cd x A 1.6 m2, a 200 m shaft; she hovers in 80 to 86 m/s of air at 1.2 kg/m3, 69 to 75 at 1.6", () => {
  assert.equal(L.GFATE.m, 680); assert.equal(L.GFATE.CdA, 1.6); assert.equal(L.GFATE.depth, 200);
  const a = L.hoverSpeed(1.2), b = L.hoverSpeed(1.6);
  console.log("  hover: " + a.toFixed(1) + " m/s at 1.2 kg/m3, " + b.toFixed(1) + " m/s at 1.6 kg/m3");
  assert.ok(a >= 80 && a <= 86, "rho 1.2: " + a); assert.ok(b >= 69 && b <= 75, "rho 1.6: " + b);
  assert.ok(Math.abs(L.hoverSpeed(1.2, 3.2, 680) - a / Math.SQRT2) < 1e-9, "CdA and m are arguments");
});

// the air pushed ahead of a flame is compressed: these winds are taken at 1.5 kg/m3 (as the design's rough check was)
const RHO = 1.5;
test("rideShaft: 150 m/s held 4 s then dying away over 1 s gets her out at 40 to 60 m/s; 120 m/s for 4 s gets her 120 to 170 m up", () => {
  const gust = (u0, T) => (z, t) => ({ u: t < T ? u0 : u0 * Math.exp(-(t - T)), rho: RHO, burning: false });
  const a = L.rideShaft(gust(150, 4)), b = L.rideShaft(gust(120, 4));
  console.log("  150 m/s for 4 s: " + fmt(a) + "\n  120 m/s for 4 s: " + fmt(b));
  assert.equal(a.out, true); assert.ok(a.vOut >= 40 && a.vOut <= 60, "vOut " + a.vOut); assert.equal(a.caught, false);
  assert.ok(a.zMax >= 200);
  assert.equal(b.out, false); assert.ok(b.zMax >= 120 && b.zMax <= 170, "zMax " + b.zMax);
});

test("rideShaft: 200 m/s with the flame overtaking her at 1 s: caught, before she is out", () => {
  const r = L.rideShaft((z, t) => ({ u: 200, rho: RHO, burning: t >= 1 }));
  console.log("  " + fmt(r));
  assert.equal(r.caught, true); assert.equal(r.out, false);
  assert.ok(Math.abs(r.tCaught - 1) < 0.002, "caught at " + r.tCaught);
  // still air: she stays on the floor
  const s = L.rideShaft(() => ({ u: 0, rho: 1.2, burning: false }), 200, { tMax: 2 });
  assert.equal(s.zMax, 0);
});

test("full dust (50% everywhere): the fate is the solver's, the look-ahead leaves the live solver alone, and the live solver agrees", () => {
  const B = litRun(faceGas(0.095, 10), 0.5, 0.3);
  const t = B.t, p = Float32Array.from(B.p), sub = B.substeps;
  const J = L.fateJob(B); J.run();
  console.log("  pressure front at pit bottom " + t.toFixed(2) + " s; look-ahead " + fmt(J.info));
  assert.equal(B.t, t); assert.equal(B.substeps, sub); assert.deepEqual(Float32Array.from(B.p), p, "the live B did not move");
  const live = liveRide(B);
  console.log("  live: " + live.fate + " " + fmt(live.g));
  assert.equal(live.fate, J.fate, "the live solver agrees with the look-ahead");
  // what the physics gives (the brief predicted refuge): the flame reaches pit bottom first
  assert.equal(J.fate, "refuge");
  assert.equal(L.gertieFate(toPit(litRun(faceGas(0.095, 10), 0.5, 0.3))), J.fate, "gertieFate(B) is the same run in one go");
});

test("a small pocket with no dust: knocked or fly, as the look-ahead computes it, and the live solver agrees", () => {
  const B = litRun(faceGas(0.095, 0), 0.85, 0);
  const J = L.fateJob(B); J.run();
  const live = liveRide(B);
  console.log("  look-ahead " + fmt(J.info) + "\n  live " + live.fate + " zMax " + live.g.zMax.toFixed(2));
  assert.ok(J.fate === "knocked" || J.fate === "fly", J.fate);
  assert.equal(live.fate, J.fate);
  assert.ok(Math.abs(live.g.zMax - J.info.zMax) < 0.5, "zMax live " + live.g.zMax + " vs " + J.info.zMax);
});

test("stretch 0 (outbye, x 0 to 50 m) decides: under 80% the flame reaches her (refuge); over 80% it cannot, and she is not", () => {
  const lo = litRun(faceGas(0.095, 10), stretch(0.75, 0.5), 0.3), hi = litRun(faceGas(0.095, 10), stretch(0.85, 0.5), 0.3);
  const Jl = L.fateJob(lo), Jh = L.fateJob(hi); Jl.run(); Jh.run();
  console.log("  stretch 0 at 75%: " + fmt(Jl.info) + "\n  stretch 0 at 85%: " + fmt(Jh.info));
  assert.equal(Jl.fate, "refuge");
  assert.notEqual(Jh.fate, "refuge");
  assert.equal(liveRide(hi).fate, Jh.fate, "the live solver agrees at 85%");
});

test("the look-ahead in slices of a few ms gives the same answer as in one go; its cost", () => {
  const B = litRun(faceGas(0.095, 10), stretch(0.85, 0.5), 0.3);
  const one = L.fateJob(B); one.run();
  const J = L.fateJob(B); let slices = 0;
  while (!J.run(4)) slices++;
  console.log("  one go: " + one.info.ms.toFixed(0) + " ms for " + one.info.steps + " steps (" + (one.info.tEnd - one.info.t0).toFixed(2) + " s ahead); " + (slices + 1) + " slices of 4 ms: " + J.info.ms.toFixed(0) + " ms");
  assert.equal(J.fate, one.fate); assert.equal(J.info.steps, one.info.steps); assert.equal(J.info.zMax, one.info.zMax);
  assert.ok(slices > 3, "it did take several slices");
  // the track: J.at reads her ride back at any time in it
  const mid = (J.info.t0 + J.info.tEnd) / 2, a = J.at(mid);
  assert.ok(a.z >= 0 && a.z <= J.info.zMax + 1e-9);
  assert.deepEqual(J.at(J.info.t0 - 1), { z: 0, v: 0 });
});

test("only an absurd pocket gets her out: 1 MPa over the whole section, cold; out the collar, and the live solver agrees", () => {
  const B = L.makeBlast(NET); B.load({ dustInc: 0.85, dustLoad: 0 });
  const cells = []; for (let c = 0; c < NET.n; c++) if (NET.segs[NET.seg[c]].kind !== "shaftW" && NET.segs[NET.seg[c]].kind !== "shaftF") cells.push(c);
  B.pocket(cells, 1e6, 288);
  toPit(B);
  const J = L.fateJob(B); J.run();
  const live = liveRide(B);
  console.log("  look-ahead " + fmt(J.info) + "\n  live " + live.fate + " out " + (live.g.vOut || 0).toFixed(1) + " m/s");
  assert.equal(J.fate, "fly"); assert.equal(live.fate, "fly");
  assert.ok(Math.abs(live.g.vOut - J.info.vOut) < 0.05 * J.info.vOut, "exit speed live vs look-ahead");
});

test("flyStep: under the 2.4 m canopy (Cd 0.8) she still comes down at about 45 m/s; with it shut, faster", () => {
  const fall = (open) => { const F = { p: [0, 0, 2000], v: [0, 0, 0], open }; for (let i = 0; i < 20000; i++) L.flyStep(F, [0, 0, 0], 0.005); return -F.v[2]; };
  const a = fall(1), b = fall(0), want = Math.sqrt(2 * 680 * 9.81 / (1.2 * (1.6 + 0.8 * L.GCANOPY.A)));
  console.log("  canopy open: " + a.toFixed(1) + " m/s (" + want.toFixed(1) + " by hand); shut: " + b.toFixed(1) + " m/s");
  assert.ok(Math.abs(a - want) < 0.1); assert.ok(b > a + 30);
  assert.equal(L.GCANOPY.D, 2.4);
  // a side wind carries her along with it
  const F = { p: [0, 0, 0], v: [0, 0, 0], open: 1 }; for (let i = 0; i < 6000; i++) { L.flyStep(F, [5, 0, 0], 0.05); F.p[2] = F.v[2] = 0; }
  assert.ok(F.v[0] > 4 && F.v[0] <= 5.0001, "drifts with the wind " + F.v[0]);
});

// the page takes the copy when it lights (o.wait): the copy runs itself on to the front at pit bottom, then her ride starts
// there with the same rules. It must give the same fate as a copy taken at the front, and leave the live B alone.
function lit(ch4, inc, load) {
  const B = L.makeBlast(NET); B.load({ ch4, dustInc: inc, dustLoad: load });
  const DM = L.makeDamage(NET); DM.reset({}, B);
  assert.ok(B.ignite(minerFace.c1), "it lights");
  return B;
}
test("a look-ahead taken when it lights runs on to the front at pit bottom first, and gives the fate a look-ahead taken there gives", () => {
  for (const [what, ch4, inc, load] of [["full dust", faceGas(0.095, 10), 0.5, 0.3], ["outbye stone dust", faceGas(0.095, 10), stretch(0.85, 0.5), 0.3], ["methane only", faceGas(0.095, 0), 0.85, 0]]) {
    const B = lit(ch4, inc, load), t = B.t, p = Float32Array.from(B.p);
    const W = L.fateJob(B, NET, { wait: true });
    assert.equal(W.arrived, false, "not at pit bottom yet");
    let slices = 0; while (!W.run(4)) slices++;
    assert.equal(B.t, t); assert.deepEqual(Float32Array.from(B.p), p, "the live B did not move");
    const A = L.fateJob(toPit(B)); A.run();
    console.log("  " + what + ": from ignition " + W.fate + " (front at " + W.info.t0.toFixed(2) + " s, " + slices + " slices, " + W.info.ms.toFixed(0) + " ms); from the front " + A.fate + " (front at " + A.info.t0.toFixed(2) + " s, " + A.info.ms.toFixed(0) + " ms)");
    assert.equal(W.arrived, true); assert.equal(W.none, false);
    assert.equal(W.fate, A.fate, what + ": the same fate");
    assert.ok(Math.abs(W.info.t0 - A.info.t0) < 0.02, what + ": her ride starts when the front gets there");
    assert.deepEqual(W.at(W.info.t0 - 0.5), { z: 0, v: 0 }, "she is on the floor before it");
  }
});
test("a look-ahead taken when it lights, for an explosion whose front never reaches pit bottom, ends with no fate", () => {
  const B = L.makeBlast(NET); B.load({ dustInc: 0.85, dustLoad: 0 });
  B.pocket([minerFace.c1, minerFace.c1 - 1], 1500, 288);
  const J = L.fateJob(B, NET, { wait: true }); J.run();
  console.log("  a 1.5 kPa pocket at the face: none " + J.none + ", copy ran to " + J.info.tEnd.toFixed(2) + " s");
  assert.equal(J.done, true); assert.equal(J.none, true); assert.equal(J.fate, null); assert.equal(J.arrived, false);
});
