// The core and the night, without a page: the recorded margins, the run that is lost, and every change that saves it.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "../../mk2/test/kit.mjs";
const { makeCore, makeNight, makeDry, rodSlices, CORES } = load("reactor", ["core.js", "night.js"], ["makeCore", "makeNight", "makeDry", "rodSlices", "CORES"]);
const run = (o, act, T = 90) => { const N = makeNight(o); (act || ((n) => n.test()))(N); let p3 = null; for (let i = 0; i < T / 0.005; i++) { N.step(0.005); if (N.button !== null && p3 === null && N.t >= N.button + 3) p3 = N.mw(); if (N.outcome) break; } return { N, p3, out: N.outcome }; };

test("full power settles critical, with steam about where the design has it and the normal rod margin", () => {
  const S = makeCore("rbmk"), top = S.a[S.a.length - 1]; assert.ok(Math.abs(S.eigen(20)) < 0.02); assert.ok(Math.abs(S.orm() - 29) < 0.5); assert.ok(top > 0.65 && top < 0.75, "steam at the top " + top);
  const N = makeNight({ plan: "full", button: false }); for (let i = 0; i < 12000; i++) N.step(0.005); assert.ok(Math.abs(N.S.P - 1) < 0.01, "a minute later " + N.S.P);
});
test("a pulled rod has 1.25 m of water at each end of its graphite; the redesigned one has none at the bottom", () => {
  const T = CORES.rbmk, dz = T.H / T.NZ, a = rodSlices(T, 0, false), b = rodSlices(T, 0, true), sum = (v) => [...v].reduce((x, y) => x + y, 0) * dz;
  assert.ok(Math.abs(sum(a.wa) - 2.5) < 1e-9); assert.equal(a.wa[0], 1); assert.equal(b.wa[0], 0); assert.ok(sum(b.wa) < 1e-9); assert.ok(Math.abs(sum(rodSlices(T, 1, false).ab) - 7) < 1e-9);
});
test("the day before: the margin follows the recorded 13.2, 26 and 8 rods to within about five", () => {
  const N = makeNight({}), at = (h) => N.log.reduce((b, l) => (Math.abs(l.h - h) < Math.abs(b.h - h) ? l : b)).orm;
  assert.ok(Math.abs(at(6.07) - 13.2) < 5, at(6.07)); assert.ok(Math.abs(at(22.07) - 26) < 5.5, at(22.07)); assert.ok(Math.abs(at(24.27) - 8) < 3, at(24.27)); assert.ok(Math.abs(N.mw() - 200) < 1);
});
test("the real night: steady until the button, past 530 MW about three seconds after it, lost within ten", () => {
  const { N, p3, out } = run({}); assert.equal(out, "lost"); assert.ok(Math.abs(N.button - 36) < 0.01); assert.ok(p3 > 480 && p3 < 750, "at 3 s " + p3); assert.ok(N.failAt - 36 > 5 && N.failAt - 36 < 10); assert.ok(N.peak > 10 && N.peak < 60);
});
test("nobody presses it: the regulator holds 200 MW for five minutes", () => { const { N, out } = run({ button: false }, null, 300); assert.equal(out, null); assert.ok(Math.abs(N.mw() - 200) < 4, N.mw()); });
test("each fix on its own saves it; new rods and fast rods never let the power rise", () => {
  for (const o of [{ rods: "after" }, { fast: true }]) { const { N, out } = run(o); assert.equal(out, "shut"); assert.ok(N.peak < 0.066, JSON.stringify(o) + N.peak); }
  for (const o of [{ core: "after" }, { plan: "planned" }]) { const { N, out } = run(o); assert.equal(out, "shut"); assert.ok(N.peak > N.set * 1.5); }
});
test("full power: tripping every pump runs away with the trips off and shuts down with them on", () => {
  assert.equal(run({ plan: "full", button: false }, (n) => { n.hold = false; n.tripPumps(); }, 30).out, "lost"); assert.equal(run({ plan: "full", button: false, safety: true }, (n) => n.tripPumps(), 60).out, "shut");
});
test("the PWR: the button only lowers it, and losing every pump turns it down by itself", () => {
  const a = run({ kind: "pwr" }, (n) => n.press()); assert.equal(a.out, "shut"); assert.ok(a.N.peak < 1.03);
  const b = run({ kind: "pwr", button: false }, (n) => { n.hold = false; n.tripPumps(); }, 60); assert.equal(b.out, null); assert.ok(b.N.S.P < 0.5, b.N.S.P);
});
test("no cooling at all: bare fuel in one to three hours, melted within a day, containment under 5 bar", () => {
  const d = makeDry(makeCore("pwr")); let bare = null; for (let i = 0; i < 200000 && d.melt < 1; i++) { d.step(0.005); if (bare === null && d.water <= 0.45) bare = d.s / 3600; } assert.ok(bare > 0.7 && bare < 3, "bare " + bare); assert.ok(d.melt >= 1 && d.s / 3600 < 24, d.s / 3600); assert.ok(d.bar < 5);
});
test("the same setup gives the same run, to the last digit", () => { assert.equal(run({}).N.peak, run({}).N.peak); });
