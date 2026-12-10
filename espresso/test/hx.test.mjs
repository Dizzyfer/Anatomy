import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { MC, makeMachine, scaleScreenBlock } = load(["steam.js", "machine.js"], ["MC", "makeMachine", "scaleScreenBlock"]);
const open = (P) => 1000 * P, dialled = (P) => (2 / 9) * Math.max(0, P);
const idle = (m, s) => { for (let t = 0; t < s; t += 0.1) m.step(0.1); };
// pull through a puck: returns the volume-weighted temperature of the first `ml` out
function pull(m, puckQ, ml) {
  m.lever = "brew"; let v = 0, vt = 0;
  for (let i = 0; i < 200000 && v < ml; i++) { m.stepHyd(0.005, puckQ); m.step(0.005); const q = m.flow.Qpuck * 0.005; v += q; vt += q * m.brewOutC; }
  m.lever = "rest"; return vt / v;
}
const ready = () => { const m = makeMachine(); idle(m, 2400); return m; };

test("a cold machine is ready (1 bar) in 8 to 15 minutes", () => {
  const m = makeMachine(); let t = 0;
  while (m.boiler.Pbarg < MC.BOILER.pstat[0] && t < 3600) { m.step(0.1); t += 0.1; }
  console.log("ready after " + (t / 60).toFixed(1) + " min");
  assert.ok(t > 8 * 60 && t < 15 * 60, String(t));
});
test("the group settles at 92 to 96 °C when idle", () => {
  const m = ready(); assert.ok(m.group.T > 92 && m.group.T < 96, String(m.group.T));
});
test("an idle heat exchanger overheats: the first 50 ml come out above 97 °C", () => {
  const m = ready(); const T = pull(m, dialled, 50); console.log("first 50 ml after idle: " + T.toFixed(1)); assert.ok(T > 97, String(T));
});
test("a 5 s cooling flush brings the shot to 91 to 96 °C", () => {
  const m = ready();
  m.lever = "brew"; for (let i = 0; i < 1000; i++) { m.stepHyd(0.005, open); m.step(0.005); } m.lever = "rest";
  for (let i = 0; i < 200; i++) { m.stepHyd(0.1, dialled); m.step(0.1); }
  const T = pull(m, dialled, 36); console.log("shot after a 5 s flush: " + T.toFixed(1)); assert.ok(T > 91 && T < 96, String(T));
});
test("two years of scale cools the shot by at least 2 °C", () => {
  const shot = (months) => { const m = ready(); m.scaleMonths = months; idle(m, 600);
    m.lever = "brew"; for (let i = 0; i < 1000; i++) { m.stepHyd(0.005, open); m.step(0.005); } m.lever = "rest";
    for (let i = 0; i < 200; i++) { m.stepHyd(0.1, dialled); m.step(0.1); } return pull(m, dialled, 36); };
  const a = shot(0), b = shot(24); console.log("clean " + a.toFixed(1) + ", 24 months " + b.toFixed(1));
  assert.ok(a - b >= 2, a + " vs " + b);
  assert.ok(scaleScreenBlock(0) === 0 && scaleScreenBlock(24) > 0.3 && scaleScreenBlock(24) < 0.6);
});
