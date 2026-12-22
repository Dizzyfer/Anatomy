// The plant without a page: the gas sums against exact answers, where the second explosion starts, and what stops it.
import test from "node:test";
import assert from "node:assert/strict";
import { load } from "../../mk2/test/kit.mjs";
const { makeBlast, makeBearing, orifice, ROOMS, RI, DUSTS, GD, BR, STIR } = load("silo", ["blast.js"], ["makeBlast", "makeBearing", "orifice", "ROOMS", "RI", "DUSTS", "GD", "BR", "STIR"]);
const run = (o) => { const B = makeBlast(o); B.lights = B.ignite(); for (let k = 0; k < 65000 && !B.over; k++) B.step(); return B; };
const rooms = (B) => B.R.filter((r) => r.lit !== null).map((r) => r.c.id), near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, a + " against " + b);

test("gas through a hole: small differences follow Bernoulli, big ones choke at the speed of sound", () => {
  const f = orifice(GD.P0 * 1.01, 293, GD.P0, 1), rho = (GD.P0 * 1.01) / (287 * 293); near(f.v, Math.sqrt((2 * GD.P0 * 0.01) / rho), 0.6);
  const c = orifice(5 * GD.P0, 293, GD.P0, 1); near(c.v, Math.sqrt((2 * 1.4 * 287 * 293) / 2.4), 1.5); near(orifice(9 * GD.P0, 293, GD.P0, 1).v, c.v, 0.01);
});
test("nothing lit, nothing moves: the plant sits at one atmosphere", () => { const B = makeBlast({}); for (let i = 0; i < 2000; i++) B.step(); for (const r of B.R) near(r.P, GD.P0, 1); });
test("the standard 1 m3 dust test: each dust comes out near its own Kst, and between 7 and 10 bar", () => {
  for (const dust of ["corn", "wheat", "sugar"]) {
    const B = makeBlast({ layer: 0, dust }), r = B.R[RI.tun1]; B.doors.length = 0; r.c = Object.assign({}, r.c, { V: 1, leak: 0, open: 0 }); r.M = GD.P0 / (GD.R * GD.T0); r.U = GD.P0 / (GD.g - 1); r.D = 0.5; r.lit = B.lit = 0; r.y = 0.0005; let last = 0, kst = 0;
    for (let k = 0; k < 20000 && !r.dead; k++) { r.wind = 0.65 / STIR; B.step(); kst = Math.max(kst, (r.over - last) / GD.dt); last = r.over; } near(kst, DUSTS[dust].kst, DUSTS[dust].kst * 0.12); assert.ok(r.peak > 7 && r.peak < 10, "peak " + r.peak);
  }
});
test("swept: one elevator, and nothing else loses a wall", () => { const B = run({ layer: 0.2 }); assert.deepEqual(rooms(B).sort(), ["leg1", "leg2"]); assert.equal(B.lost, 0); });
test("two millimetres takes everything, in a second or two", () => { const B = run({ layer: 2 }); assert.equal(rooms(B).length, ROOMS.length); assert.equal(B.lost, 10); assert.ok(B.t < 2.5, B.t); assert.ok(B.R[RI.leg1].lit < B.R[RI.gal2].lit && B.R[RI.head3].lit < B.R[RI.silo4].lit); });
test("somewhere between 0.6 and 0.8 mm the second explosion starts happening", () => { assert.equal(run({ layer: 0.6 }).lost, 0); assert.ok(run({ layer: 0.8 }).lost >= 6); });
test("vents or valves keep it in the elevator; sweeping only the headhouse sends it underground", () => { for (const o of [{ vents: true }, { isolate: true }, { vents: true, isolate: true }]) assert.equal(run(o).lost, 0, JSON.stringify(o)); const B = run({ swept: { head: 1 } }), id = rooms(B); assert.ok(id.includes("pit") && id.includes("tun2") && id.includes("shed")); assert.ok(!id.includes("head1") && !id.includes("head2")); });
test("limestone never lights, and neither does a room with too little in the air", () => { assert.equal(makeBlast({ dust: "stone" }).ignite(), false); assert.equal(makeBlast({ start: "gal1" }).ignite(), false); });
test("dust is only burnt if it was there", () => { const B = makeBlast({ layer: 2 }), had = B.R.reduce((s, r) => s + r.D + r.L, 0); B.ignite(); for (let k = 0; k < 65000 && !B.over; k++) B.step(); const now = B.R.reduce((s, r) => s + r.D + r.L + r.fuel, 0); assert.ok(now <= had * 1.0001, now + " of " + had); });
test("the bearing passes the sensor's 80 degrees long before it lights corn dust", () => { const b = makeBearing(DUSTS.corn.tl); let at = null; for (let i = 0; i < 20000 && !b.lit; i++) { b.step(0.02); if (at === null && b.T >= BR.trip) at = b.s; } assert.ok(b.lit); assert.ok(b.s - at > 180, (b.s - at) + " s of warning"); });
test("the same setup gives the same run, to the last digit", () => { const a = run({}), b = run({}); assert.deepEqual(a.R.map((r) => r.peak), b.R.map((r) => r.peak)); });
