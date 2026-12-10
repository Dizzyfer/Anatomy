import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { MC, pumpFlow, makeMachine, hydraulics, solveHydraulics } = load(["steam.js", "machine.js"], ["MC", "pumpFlow", "makeMachine", "hydraulics", "solveHydraulics"]);
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || "") + " " + a + " vs " + b);
const mlmin = (mls) => mls * 60;
// a puck as a plain resistance: 2 ml/s at 9 bar (a dialled shot)
const dialled = (P) => (2 / 9) * Math.max(0, P);
const blocked = () => 0;

test("the vibration pump hits the maker's curve", () => {
  for (const [P, q] of [[0, 650], [2, 520], [4, 420], [6, 350], [8, 300], [10, 210], [12, 140], [15, 0]]) near(mlmin(pumpFlow("vibe", P)), q, 1, P + " bar");
  assert.equal(pumpFlow("vibe", 16), 0);
});
test("the OPV caps a blocked group at its setting + 0.3 bar", () => {
  const m = makeMachine({ lever: "brew" });
  const r = solveHydraulics(m, blocked);
  assert.ok(r.Pbar > MC.OPV.set - 0.05 && r.Pbar < MC.OPV.set + 0.3, String(r.Pbar));
  m.opvSet = 6; assert.ok(solveHydraulics(m, blocked).Pbar < 6.3);
});
test("a jammed OPV and a blocked group: 15 bar on the vibration pump, 9 on the rotary", () => {
  const v = makeMachine({ lever: "brew" }); v.jam.opv = true;
  near(solveHydraulics(v, blocked).Pbar, 15, 0.1, "vibe");
  const r = makeMachine({ lever: "brew", pump: "rotary" }); r.jam.opv = true;
  near(solveHydraulics(r, blocked).Pbar, 9, 0.2, "rotary");
});
test("an open group with no puck stays under 1 bar", () => {
  const m = makeMachine({ lever: "brew" });
  assert.ok(solveHydraulics(m, (P) => 1000 * P).Pbar < 1);
});
test("the pre-infusion position stays under 3 bar for a dialled puck, the pump is off", () => {
  const m = makeMachine({ lever: "pre" });
  const r = solveHydraulics(m, dialled);
  assert.ok(r.Pbar < 3, String(r.Pbar)); assert.equal(r.Qpump, 0);
});
test("at rest nothing flows to the puck and the group vents", () => {
  const m = makeMachine({ lever: "brew" });
  for (let i = 0; i < 600; i++) m.stepHyd(0.005, dialled);
  assert.ok(m.groupP > 8, "pressure built: " + m.groupP);
  m.lever = "rest";
  for (let i = 0; i < 400; i++) m.stepHyd(0.005, dialled);
  assert.ok(m.groupP < 0.1, "vented: " + m.groupP); assert.equal(m.flow.Qin, 0);
});
test("the expansion chamber makes pressure ramp rather than step", () => {
  const m = makeMachine({ lever: "brew" }); const seen = [];
  for (let i = 0; i < 1000; i++) { m.stepHyd(0.005, dialled); if (i % 100 === 99) seen.push(m.groupP); }
  assert.ok(seen[0] < 7, "not there at 0.5 s: " + seen[0]);
  assert.ok(seen[9] > 8.5, "there by 5 s: " + seen[9]);
});
