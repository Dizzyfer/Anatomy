// The dam without a page: the statics against hand sums, the water against exact answers, and how each case ends.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "../../mk2/test/kit.mjs";
const { hold, section, hammer, overspeed, makeValley, makeSite, HD, VG } = load("dam", ["hold.js", "valley.js", "site.js"], ["hold", "section", "hammer", "overspeed", "makeValley", "makeSite", "HD", "VG"]);
const base = { L: 96, z0: 0, phi: 45, drains: 1 }, near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, (m || "") + " " + a + " against " + b);
const run = (o, act, T = 200) => { const S = makeSite(o); if (act) act(S); for (let i = 0; i < T / 0.05 && !S.outcome; i++) S.step(0.05); return S; };

test("weight, push and uplift match the hand sums", () => {
  const c = hold(base); near(c.P, (0.5 * 9810 * (96 * 96 - 9)) / 1e6, 0.01, "push"); near(section(0, false).A, 1020 + 0.5 * 72 * 92, 25, "area"); near(c.W, (section(0, false).A * 2400 * 9.81) / 1e6, 0.01);
  const u = hold({ ...base, drains: 0 }); near(u.U, (9810 * 0.5 * (96 + 3) * 82) / 1e6, 0.2, "uplift with no drains is a straight line"); assert.ok(c.U < 0.5 * u.U); near(c.FS, c.grip / c.push, 1e-9);
});
test("blocked drains, a weak seam, a higher lake and a narrower foot each cost grip; a wider foot adds it", () => { const f = (o) => hold({ ...base, ...o }).FS, n = f({}); for (const o of [{ drains: 0 }, { phi: 35 }, { L: 101 }, { B0: 74 }, { kh: 0.2 }]) assert.ok(f(o) < n, JSON.stringify(o)); assert.ok(f({ B0: 100 }) > n); });
test("water hammer and overspeed: too quick doubles the pressure, too slow runs the machine away", () => { near(hammer(6), (2 * 180 * 7) / (9.81 * 6), 1e-9); near(hammer(0.01), (1000 * 7) / 9.81, 1e-9); assert.ok(overspeed(2.5) < 1.3 && overspeed(13) > 1.8); });
test("still water in an uneven valley stays still", () => { const V = makeValley(); V.lake = 60; for (let k = 0; k < V.h.length; k++) V.h[k] = Math.max(0, 60 - V.z[k]); for (let i = 0; i < 200; i++) V.step(0.1); let m = 0; for (let k = 0; k < V.h.length; k++) if (V.h[k] > 0.5) m = Math.max(m, Math.hypot(V.qx[k], V.qy[k]) / V.h[k]); assert.ok(m < 1e-6, "fastest " + m); });
test("a gap in the dam passes about what a broad weir under the same lake would (1.7 H to the 1.5 a metre)", () => { const S = run({ seam: 35, clog: true }, null, 90), H = S.L - 8, q = S.Q.breach / (24 * S.blocks.filter((b) => b.gone).length); assert.ok(q > 0.6 * 1.7 * Math.pow(H, 1.5) && q < 1.15 * 1.7 * Math.pow(H, 1.5), q + " against " + 1.7 * Math.pow(H, 1.5)); });
test("an everyday day and an ordinary flood: nothing moves, and the lake settles", () => { const a = run({}, null, 60); near(a.L, 96, 0.1); near(a.mw, 1007, 15); const b = run({ inflow: 6000 }, null, 150); assert.equal(b.breachAt, null); near(b.Q.turb + b.Q.spill, 6000, 60); assert.ok(b.L < 99); });
test("a seam and blocked drains take the spillway blocks; a wider foot keeps them", () => { const a = run({ seam: 35, clog: true }); assert.equal(a.outcome, "flood"); assert.deepEqual(a.blocks.filter((b) => b.gone).map((b) => b.b), [5, 6, 7]); assert.ok(a.lost > 60 && a.arrive > 10 && a.arrive < 40, a.lost + " " + a.arrive); const b = run({ seam: 35, clog: true, B0: 114 }, null, 60); assert.equal(b.breachAt, null); assert.equal(b.drains, 0); assert.ok(b.FS > 1); });
test("sound rock with every drain blocked still stands", () => { const s = run({ clog: true }, null, 40); assert.equal(s.breachAt, null); assert.ok(s.FS > 1 && s.FS < 1.3); });
test("the same flood with the gates jammed goes over the top and takes it", () => { const s = run({ inflow: 6000, jam: true }, null, 300); assert.ok(s.events.some((e) => e.kind === "over")); assert.equal(s.outcome, "flood"); });
test("an earthquake moves it centimetres on good rock, and finishes it on the seam by shearing the drains", () => { const a = run({}, (s) => s.shake(0.3), 40); assert.equal(a.breachAt, null); assert.ok(a.slipMax > 0 && a.slipMax < 0.1, a.slipMax); assert.notEqual(run({ seam: 35 }, (s) => s.shake(0.3), 60).breachAt, null); });
test("closing the turbine gates: 2.5 s bursts the pipe, 13 s wrecks the machine, 6 s is fine", () => { const f = (c) => run({ close: c }, (s) => s.tripGrid(), 40); assert.ok(f(2.5).burst); assert.ok(f(13).wreck); const s = f(6); assert.ok(!s.burst && !s.wreck && s.events.some((e) => e.kind === "stopped")); });
test("the same setup gives the same run, to the last digit", () => { const a = run({ seam: 35, clog: true }), b = run({ seam: 35, clog: true }); assert.equal(a.peakQ, b.peakQ); assert.equal(a.lost, b.lost); });
