import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { PK, makePuck } = load(["steam.js", "puck.js"], ["PK", "makePuck"]);
const opt = (o) => Object.assign({ doseG: 18, grindUm: 300, tiltMm: 0, distribution: "good", basket: "precision18", screen: "precision", scaleMonths: 0, seed: 1 }, o || {});
// run a shot at a fixed pressure until 36 g are out (as a real shot stops) or s seconds; return the puck, what came out
// and the channel measure at the end
function shot(o, s = 30, P = 9, stopG = 36) {
  const p = makePuck(opt(o)); let out = 0, sol = 0; const tds = [];
  for (let t = 0; t < s && out < stopG; t += 0.05) { const r = p.step(0.05, P, 93); out += r.Qml * 0.05; sol += r.solublesOutG; if (r.Qml > 0 && r.tdsOut > 0) tds.push([t, r.tdsOut]); }
  return { p, out, sol, tds, ch: p.channel() };
}
test("flow levels off with pressure: Q at 12 bar under 1.25 x Q at 6 bar", () => {
  const q = (P) => { const p = makePuck(opt()); p.solve(P, 93); return p.Q; };
  const a = q(6), b = q(12), c = q(3); console.log("Q at 3/6/12 bar: " + [c, a, b].map((x) => x.toFixed(2)).join(" / "));
  assert.ok(b < 1.25 * a, a + " vs " + b); assert.ok(a > 1.4 * c, "rises at low pressure: " + c + " vs " + a);
});
test("a level tamp, good distribution and a precision screen: no channel", () => {
  const r = shot({}); console.log("level: max/mean " + r.ch.ratio.toFixed(2)); assert.ok(r.ch.ratio < 1.6, String(r.ch.ratio));
});
test("a 3 mm tilt opens a channel on the loose side (the same coffee in a thicker, looser layer)", () => {
  const r = shot({ tiltMm: 3 }); console.log("tilt 3 mm: max/mean " + r.ch.ratio.toFixed(2) + " at column " + r.ch.at);
  assert.ok(r.ch.ratio > 1.5, String(r.ch.ratio));
  assert.ok(r.ch.at > (2 * PK.NX) / 3, "the loose side is the high x side: " + r.ch.at);
});
test("a bent screen opens a channel under its jet", () => {
  const r = shot({ screen: "bent" }); console.log("bent: max/mean " + r.ch.ratio.toFixed(2) + " at column " + r.ch.at);
  assert.ok(r.ch.ratio > 2, String(r.ch.ratio)); assert.ok(r.ch.at > (2 * PK.NX) / 3, "jet side is high x: " + r.ch.at);
});
test("mass is conserved: dissolved out + left = what was there", () => {
  const p = makePuck(opt()); const m0 = p.solublesLeft(); let out = 0;
  for (let t = 0; t < 40; t += 0.05) out += p.step(0.05, 9, 93).solublesOutG;
  const left = p.solublesLeft() + p.dissolvedInPores();
  assert.ok(Math.abs(out + left - m0) / m0 < 0.005, (out + left) + " vs " + m0);
});
test("the first drops are strong and it thins out", () => {
  const r = shot({}, 40, 9, Infinity); const first = r.tds[0][1], late = r.tds[r.tds.length - 1][1];
  console.log("TDS first " + (first * 100).toFixed(1) + " %, last " + (late * 100).toFixed(1) + " % at " + r.tds[0][0].toFixed(1) + " s");
  assert.ok(first > 0.15 && first < 0.30, String(first)); assert.ok(late < first / 3);
});
test("no NaN over a grid of extreme settings", () => {
  for (const g of [200, 600]) for (const d of [14, 22]) for (const tilt of [0, 3]) for (const sc of ["scaled", "bent"]) for (const b of ["precision18", "pressurised"]) {
    const p = makePuck(opt({ grindUm: g, doseG: d, tiltMm: tilt, screen: sc, basket: b, scaleMonths: 36, distribution: "none" }));
    for (let t = 0; t < 20; t += 0.1) { const r = p.step(0.1, 15, 96); for (const v of [r.Qml, r.tdsOut, r.solublesOutG]) assert.ok(Number.isFinite(v), [g, d, tilt, sc, b].join(" ")); }
    for (const v of p.fields().P) assert.ok(Number.isFinite(v));
  }
});
