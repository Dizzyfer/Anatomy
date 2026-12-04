import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./load.mjs";

const { buildNet } = load(["net.js"], ["buildNet"]);
const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, a + " vs " + b);

test("source is LIVE-safe (no backticks, dollar-brace, backslashes)", () => {
  const t = readFileSync(new URL("../src/net.js", import.meta.url), "utf8");
  assert.ok(!t.includes("`") && !t.includes("${") && !t.includes(String.fromCharCode(92)));
});

test("roadways: two of 400 m to x=400, plus face stubs", () => {
  const N = buildNet();
  for (const [kind, y] of [["intake", 0], ["return", 40]]) {
    const ss = N.segs.filter((s) => s.kind === kind);
    near(ss.reduce((t, s) => t + s.len, 0), 400);
    for (const s of ss) { near(s.area, 17.16); near(s.perim, 17); assert.equal(s.stopping, false); }
    const stub = N.segs.filter((s) => s.kind === "face" && N.nodes[s.b].kind === "face" && N.pos(s.c1)[1] === y);
    assert.equal(stub.length, 1);
    near(stub[0].len, 10);
    near(N.pos(stub[0].c1)[0], 410 - 1, 1e-6);
  }
});

test("cut-throughs at 100/200/300 stopping, 390 open", () => {
  const N = buildNet();
  const xs = N.segs.filter((s) => s.kind === "xcut").map((s) => [N.pos(s.c0)[0], s.stopping, s.len, s.area]);
  assert.deepEqual(xs.map((x) => x[0]).sort((a, b) => a - b).map((v) => Math.round(v)), [100, 200, 300, 390]);
  for (const [x, st, len, area] of xs) { assert.equal(st, Math.round(x) !== 390); near(len, 40); near(area, 17.16); }
});

test("two 200 m shafts, winding on intake, fan on return", () => {
  const N = buildNet();
  const w = N.segs.filter((s) => s.kind === "shaftW"), f = N.segs.filter((s) => s.kind === "shaftF");
  assert.equal(w.length, 1); assert.equal(f.length, 1);
  near(w[0].len, 200); near(f[0].len, 200);
  near(w[0].area, Math.PI * 9, 1e-9); near(w[0].perim, Math.PI * 6, 1e-9);
  assert.equal(N.nodes.filter((n) => n.kind === "collar").length, 2);
  assert.equal(N.nodes.filter((n) => n.kind === "face").length, 2);
  assert.equal(N.pos(w[0].c0)[2] < N.pos(w[0].c1)[2], true);
  near(N.pos(w[0].c1)[2], 199);
});

test("cell count and indexing", () => {
  const N = buildNet();
  const total = N.segs.reduce((t, s) => t + s.len, 0);
  assert.ok(Math.abs(N.n - total / N.dx) <= 1);
  assert.equal(N.dx, 2);
  assert.equal(N.seg.length, N.n); assert.equal(N.s.length, N.n);
  let next = 0;
  N.segs.forEach((s, k) => {
    assert.equal(s.id, k); assert.equal(s.c0, next); assert.ok(s.c1 >= s.c0); next = s.c1 + 1;
    for (let i = s.c0; i <= s.c1; i++) assert.equal(N.seg[i], k);
  });
  assert.equal(next, N.n);
});

test("every segment end connects to a node that lists it", () => {
  const N = buildNet();
  for (const s of N.segs) for (const id of [s.a, s.b]) {
    assert.ok(N.nodes[id]); assert.ok(N.nodes[id].segs.includes(s.id));
  }
  for (const n of N.nodes) assert.ok(n.segs.length >= 1);
});

test("cellAt and pos round-trip within 1 m", () => {
  const N = buildNet();
  for (const s of N.segs) for (let i = s.c0; i <= s.c1; i++) {
    const j = N.cellAt(s.id, N.s[i]);
    assert.equal(j, i);
    const p = N.pos(i), q = N.pos(j);
    assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= 1);
  }
  assert.equal(N.cellAt(0, -5), N.segs[0].c0);
  assert.equal(N.cellAt(0, 1e9), N.segs[0].c1);
});
