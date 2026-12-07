// The recording for the replay (Task 6, replay.js): taken on the blast's own clock after every substep, so it is the same
// whatever the frames; what it plays back matches the blast as it was, to the bytes it is kept in; its memory is capped.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";
import { runBlast } from "./tube.mjs";

const M = load(["layout.js", "models.js", "vent.js", "shift.js", "blast.js", "wreck.js", "replay.js"], ["makeLayout", "makeParts", "makeAlive", "makeVent", "makeShift", "makeBlast", "defaultSwitches", "makeWreck", "makeRecorder", "gasState", "liveGas", "RECORD"]);

// the demo's case (fan off 1 h, 50 psi seal lapsed, full dust), lit and run for tmax s of blast time in frames of dt, the
// wreck and the recorder on the per-substep hook; checks(B, W, R) runs after every substep the recorder took a gas snapshot in
function demo(dt, tmax, checks) {
  const L = M.makeLayout(), P = M.makeParts(L), A = M.makeAlive(L, P), SW = M.defaultSwitches(), V = M.makeVent(L).solve(SW), SH = M.makeShift(L, P, A);
  for (let i = 0; i < 600; i++) SH.step(1, SW, V);
  SH.reset(); Object.assign(SW, { fan: 0, drainage: false, dustOut: 0.5, dustIn: 0.5, seal50: true });
  for (let k = 0; k < 3600; k++) SH.step(1, SW, V);
  const ig = SH.lightIt(V).find((e) => e.kind === "ignite");
  const B = M.makeBlast(L); B.load(V.ch4, SW); B.ignite(ig.cell);
  const W = M.makeWreck(L, P, { sealKPa: () => 345 });
  W.start(B);
  const R = M.makeRecorder(B, W, P); R.start();
  let nG = R.n().gas, nB = R.n().body;
  runBlast(B, tmax, { dt, stopKPa: null, sealKPa: null, sub: (b) => { W.onSub(b, b.t - (b._tw || 0)); b._tw = b.t; R.onSub(); const n = R.n(), gas = n.gas > nG, bod = n.body > nB; nG = n.gas; nB = n.body; if (checks && (gas || bod)) checks(B, W, R, gas, bod); } });
  return { L, P, B, W, R };
}

test("what the recording plays back is the blast as it was, to the bytes it is kept in; its memory stays under its cap", () => {
  const G = M.gasState(0), live = { n: 0, worst: { dp: 0, T: 0, burnt: 0, X: 0, u: 0, flags: 0, char: 0 } }, body = { n: 0, worst: 0 };
  let G1 = null, G2 = null;
  const r = demo(1 / 60, 3, (B, W, R, gas, bod) => {
    if (!G1) { G1 = M.gasState(B.N); G2 = M.gasState(B.N); }
    // the bodies at the moment they were recorded
    if (bod) { const m = new Array(12); for (const bd of W.bodies) { R.bodyAt(bd.id, B.t, m); for (let q = 0; q < 12; q++) body.worst = Math.max(body.worst, Math.abs(m[q] - Math.fround(bd.item.m[q]))); body.n++; } }
    if (!gas || R.n().gas % 7) return; // (every seventh gas snapshot)
    M.liveGas(B, W, G1, true); R.gasAt(B.t, G2);
    const w = live.worst;
    for (let b = 0; b < B.N; b++) {
      const dp = Math.max(0, G1.dp[b]);
      w.dp = Math.max(w.dp, Math.abs(G2.dp[b] - dp) / Math.max(2000, dp));
      w.T = Math.max(w.T, Math.abs(G2.T[b] - Math.min(3310, Math.max(250, G1.T[b]))));
      w.burnt = Math.max(w.burnt, Math.abs(G2.burnt[b] - G1.burnt[b])); w.X = Math.max(w.X, Math.abs(G2.X[b] - Math.min(0.255, G1.X[b])));
      w.u = Math.max(w.u, Math.abs(G2.u[b] - Math.max(-1024, Math.min(1016, G1.u[b]))));
      w.flags = Math.max(w.flags, Math.abs(G2.flame[b] - G1.flame[b]) + Math.abs(G2.det[b] - G1.det[b])); w.char = Math.max(w.char, Math.abs(G2.char[b] - G1.char[b]));
    }
    live.n++;
  });
  const w = live.worst;
  console.log("# recorder: " + live.n + " snapshots checked; worst: overpressure " + (100 * w.dp).toFixed(1) + " %, T " + w.T.toFixed(1) + " K, burnt " + w.burnt.toFixed(4) + ", methane " + w.X.toFixed(4) + ", speed " + w.u.toFixed(1) + " m/s, flags " + w.flags + ", char " + w.char.toFixed(4) + "; bodies " + body.worst.toExponential(1) + " (" + body.n + "); " + JSON.stringify(r.R.n()) + ", " + (r.R.bytes() / 1e6).toFixed(1) + " MB");
  assert.ok(live.n > 20);
  assert.ok(w.dp < 0.06, "overpressure within its log step (5.9 %)");
  assert.ok(w.T <= 6.01 && w.burnt <= 0.002 && w.X <= 0.0006 && w.u <= 4.01 && w.flags === 0 && w.char <= 0.002, JSON.stringify(w));
  assert.ok(body.worst < 1e-3, "bodies to float precision: " + body.worst);
  // the debris: every piece has a track from when it came away; poses in bounds
  const R = r.R, o = { pos: [0, 0, 0], R: new Array(9), I: 0 };
  assert.ok(R.nDebrisAt(3) === r.W.debris.length && R.nDebrisAt(0) === 0, R.nDebrisAt(3) + " of " + r.W.debris.length);
  for (let k = 0; k < r.W.debris.length; k++) { assert.ok(R.debrisAt(k, 3, o), "piece " + k); assert.ok(o.pos.every(Number.isFinite) && r.W.inBounds(o.pos), "piece " + k + " in bounds"); }
  assert.ok(!R.full.gas && !R.full.body && !R.full.deb, "nothing hit its cap in 3 s");
  assert.ok(R.bytes() < 20e6, (R.bytes() / 1e6).toFixed(1) + " MB");
});

test("the recording is taken on the blast's clock: the same snapshots at 60 and 144 frames a second", () => {
  const times = (dt) => { const out = []; demo(dt, 1.25, (B, W, R, gas) => { if (gas && B.t <= 1.2) out.push(B.t); }); return out; };
  const a = times(1 / 60), b = times(1 / 144);
  assert.equal(a.length, b.length);
  assert.ok(a.every((t, i) => t === b[i]), "identical snapshot times");
});
