// Ventilation: where the air goes. Values are ours (labelled in vent.js), not site data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./load.mjs";

const { buildNet, makeVent } = load(["net.js", "vent.js"], ["buildNet", "makeVent"]);
const NET = buildNet();
const sw = (o) => Object.assign({ fan: 1, brattice: true }, o || {});
const find = (kind, x) => NET.segs.find((s) => s.kind === kind && (x === undefined || NET.nodes[s.a].p[0] === x));
const stopped = NET.segs.filter((s) => s.kind === "xcut" && s.stopping);
const open = NET.segs.filter((s) => s.kind === "xcut" && !s.stopping)[0];

test("vent.js is LIVE-safe (no backticks, dollar-brace, backslashes, import or export)", () => {
  const t = readFileSync(new URL("../src/vent.js", import.meta.url), "utf8");
  assert.ok(!t.includes("`")); assert.ok(!t.includes("${")); assert.ok(!t.includes(String.fromCharCode(92)));
  assert.ok(!/^\s*(import|export)\b/m.test(t));
});

test("fan on: conservation at every junction within 1% of throughflow", () => {
  const V = makeVent(NET); const q = V.solve(sw());
  assert.ok(q instanceof Float32Array); assert.equal(q.length, NET.segs.length); assert.equal(V.q, q);
  const total = Math.abs(q[find("shaftF").id]);
  assert.ok(total > 10 && total < 100, "total " + total);
  NET.nodes.forEach((n) => {
    if (n.kind === "collar") return;
    let sum = 0;
    n.segs.forEach((id) => { sum += NET.segs[id].a === n.id ? -q[id] : q[id]; });
    assert.ok(Math.abs(sum) <= 0.01 * total, "node " + n.id + " imbalance " + sum);
  });
});

test("air path directions: down the winding shaft, along intake, back the return, up the fan shaft", () => {
  const V = makeVent(NET); const q = V.solve(sw());
  assert.ok(q[find("shaftW").id] < -10);
  assert.ok(q[find("shaftF").id] > 10);
  assert.ok(q[find("intake", 0).id] > 10);
  assert.ok(q[find("return", 0).id] < -10, "return flows towards the shafts (negative a->b)");
  assert.ok(q[open.id] > 1, "the open x=390 cut-through carries the air across");
  assert.ok(Math.abs(q[find("shaftW").id] + q[find("shaftF").id]) < 0.01 * q[find("shaftF").id]);
});

test("stoppings leak a few m3/s, and much less than the open cut-through", () => {
  const V = makeVent(NET); const q = V.solve(sw());
  stopped.forEach((s) => { assert.ok(q[s.id] > 0.2 && q[s.id] < 8, "leak " + q[s.id]); assert.ok(q[s.id] < 0.2 * q[open.id]); });
});

test("dead ends: no net flow in face stubs or beyond the x=390 junction", () => {
  const V = makeVent(NET); const q = V.solve(sw());
  NET.segs.forEach((s) => {
    const dead = s.kind === "face" || ((s.kind === "intake" || s.kind === "return") && NET.nodes[s.a].p[0] >= 390);
    if (dead) assert.equal(q[s.id], 0, s.kind + " " + s.id);
  });
});

test("brattice up: more than 5 m3/s at the miner face; down: under 0.5", () => {
  const V = makeVent(NET); V.solve(sw());
  assert.ok(V.faceQ.miner > 5, "miner " + V.faceQ.miner);
  assert.ok(V.faceQ.drill > 0);
  V.solve(sw({ brattice: false }));
  assert.ok(V.faceQ.miner < 0.5 && V.faceQ.miner >= 0, "miner " + V.faceQ.miner);
  assert.ok(V.faceQ.drill < 0.5 && V.faceQ.drill >= 0);
});

test("fan off: all q are about 0 (natural ventilation ignored)", () => {
  const V = makeVent(NET); const q = V.solve(sw({ fan: 0 }));
  for (let i = 0; i < q.length; i++) assert.ok(Math.abs(q[i]) < 0.01, "seg " + i + " " + q[i]);
  assert.ok(V.faceQ.miner < 0.5);
});

test("fan speed halved roughly halves the flow", () => {
  const V = makeVent(NET); const full = V.solve(sw())[find("shaftF").id];
  const half = V.solve(sw({ fan: 0.5 }))[find("shaftF").id];
  assert.ok(Math.abs(half / full - 0.5) < 0.05, "ratio " + half / full);
});

test("solve is fast (well under 10 ms) and deterministic", () => {
  const V = makeVent(NET); V.solve(sw());
  const t0 = performance.now(); let q;
  for (let i = 0; i < 50; i++) q = V.solve(sw());
  const ms = (performance.now() - t0) / 50;
  assert.ok(ms < 3, "ms " + ms);
  const a = Array.from(q), b = Array.from(makeVent(NET).solve(sw()));
  assert.deepEqual(a, b);
});

test("tiny fan: positive flow, about 0.02 x full", () => {
  const V = makeVent(NET); const full = V.solve(sw())[find("shaftF").id];
  const tiny = V.solve(sw({ fan: 0.02 }))[find("shaftF").id];
  assert.ok(tiny > 0 && Math.abs(tiny / full - 0.02) < 0.005, "ratio " + tiny / full);
});

test("pressure closure: fan pressure equals the sum of R q|q| along the main path", () => {
  const V = makeVent(NET); const q = V.solve(sw()); const P = V.P;
  const path = [find("shaftW"), find("intake", 0), find("intake", 100), find("intake", 200), find("intake", 300), open,
    find("return", 300), find("return", 200), find("return", 100), find("return", 0), find("shaftF")];
  let drop = 0;
  path.forEach((s) => { drop += P.k * s.len * s.perim / s.area ** 3 * q[s.id] * q[s.id]; });
  const Q = q[find("shaftF").id], fan = P.p0 - P.p0 * Q * Q / (P.qMax * P.qMax);
  assert.ok(Math.abs(Math.abs(drop) - fan) <= 0.01 * fan, "drop " + drop + " fan " + fan);
});

test("convergence is reported", () => {
  const V = makeVent(NET); V.solve(sw());
  assert.ok(V.iters > 0 && V.iters < 300 && V.resid < 1e-3);
});

test("V.exchange: dead-end cells, nodes and q for both faces", () => {
  const V = makeVent(NET); V.solve(sw());
  const ex = V.exchange, m = ex.find((e) => e.face === "miner"), d = ex.find((e) => e.face === "drill");
  const xc = open;
  assert.equal(m.from, xc.a); assert.equal(m.to, xc.b); assert.equal(d.from, xc.b); assert.equal(d.to, xc.b);
  assert.equal(m.q, V.faceQ.miner); assert.equal(d.q, V.faceQ.drill);
  assert.ok(Math.abs(m.q - 0.3 * V.q[open.id]) < 1e-4);
  [m, d].forEach((e) => {
    assert.ok(e.cells.length >= 10);
    for (let i = 1; i < e.cells.length; i++) assert.equal(e.cells[i], e.cells[i - 1] + 1 + (NET.seg[e.cells[i]] !== NET.seg[e.cells[i - 1]] ? 0 : 0));
  });
  const xAt = (c) => NET.pos(c)[0];
  [m, d].forEach((e) => { assert.ok(xAt(e.cells[0]) < 392 && xAt(e.cells[e.cells.length - 1]) > 405); });
  assert.ok(NET.pos(m.cells[0])[1] === 0 && NET.pos(d.cells[0])[1] !== 0);
  V.solve(sw({ brattice: false }));
  assert.equal(V.exchange[0].q, 0.2); assert.equal(V.exchange[1].q, 0.2);
});
