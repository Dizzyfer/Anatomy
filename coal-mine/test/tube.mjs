import assert from "node:assert/strict";
// Helpers for the explosion tests: a straight roadway shaped like a layout (for the calibration tubes), the distance along
// the network from a cell, a least-squares detonation speed, and a run loop.

// A straight roadway of our section (17.6 m2, 5.5 x 3.2 m), len metres of 1 m layout cells, from node a (x = 0) to node b.
// Its ends: "end" (a wall) or "collar" (open to the air).
export function tube(len, o = {}) {
  const A0 = o.A0 || 17.6, n = Math.round(len), cells = [];
  for (let k = 0; k < n; k++) cells.push({ x: k + 0.5, y: 0, z: 0, seg: 0, k, dx: 1, A0, area: "haulage" });
  const nodes = [{ id: 0, name: "a", kind: o.endA || "end", segs: [0] }, { id: 1, name: "b", kind: o.endB || "collar", segs: [0] }];
  const segs = [{ id: 0, name: "tube", kind: "intake", a: 0, b: 1, p0: [0, 0, 0], p1: [len, 0, 0], len, n, dx: 1, A0, cell0: 0, cells: cells.map((c, i) => i) }];
  const blk = new Float64Array(n);
  return { cells, segs, nodes, dims: { roadW: 5.5, roadH: 3.2 }, blockage: (i) => blk[i], setBlock: (i, f) => (blk[i] = f) };
}

// the distance along the roadways and shafts from cell c0 to every layout cell (Dijkstra; segments joined at their nodes)
export function pathFrom(L, c0) {
  const NC = L.cells.length, d = new Float64Array(NC).fill(Infinity), nb = Array.from({ length: NC }, () => []);
  const len = (a, b) => Math.hypot(L.cells[a].x - L.cells[b].x, L.cells[a].y - L.cells[b].y, L.cells[a].z - L.cells[b].z);
  for (const s of L.segs) for (let k = 0; k < s.n - 1; k++) { nb[s.cells[k]].push(s.cells[k + 1]); nb[s.cells[k + 1]].push(s.cells[k]); }
  for (const n of L.nodes) { const ends = n.segs.map((id) => { const s = L.segs[id]; return s.a === n.id ? s.cells[0] : s.cells[s.n - 1]; }); for (const a of ends) for (const b of ends) if (a !== b) nb[a].push(b); }
  d[c0] = 0; const q = [c0];
  while (q.length) {
    let k = 0; for (let j = 1; j < q.length; j++) if (d[q[j]] < d[q[k]]) k = j;
    const a = q.splice(k, 1)[0];
    for (const b of nb[a]) { const v = d[a] + len(a, b); if (v < d[b]) { if (d[b] === Infinity) q.push(b); d[b] = v; } }
  }
  return d;
}

// the detonation's speed along a tube: a least-squares line through (x, tDet) of the cells with x in [xa, xb]
export function detSpeed(B, L, xa, xb) {
  const P = L.cells.map((c, i) => [c.x, B.tDet[i], B.pMax[i]]).filter((a) => a[1] < Infinity && a[0] >= xa && a[0] <= xb);
  const n = P.length; if (n < 4) return { n, D: NaN, p: [] };
  const mx = P.reduce((s, a) => s + a[0], 0) / n, mt = P.reduce((s, a) => s + a[1], 0) / n;
  let sxt = 0, stt = 0; for (const a of P) { sxt += (a[0] - mx) * (a[1] - mt); stt += (a[1] - mt) ** 2; }
  return { n, D: sxt / stt, p: P.map((a) => a[2]) };
}

// step a blast until it is over or tmax, in frames of dt, breaking the stoppings at their failure figure (as the page does
// until the destruction stage takes that over)
export function runBlast(B, tmax, o = {}) {
  const dt = o.dt || 1 / 60, kPa = o.stopKPa === undefined ? 52 : o.stopKPa;
  // the stoppings go after the substep that takes them past their figure, as the page has it (B.onSub)
  // and a seal goes the moment the pressure across it reaches its rating (o.sealKPa overrides it; null: it never goes)
  const sk = o.sealKPa;
  B.onSub = kPa === null && !(B.seals || []).length && !o.sub ? null : (b) => {
    if (kPa !== null) for (let n = 1; n <= b.stopOpen.length; n++) if (!b.stopOpen[n - 1] && b.stopDp(n) >= kPa * 1000) b.openStopping(n);
    if (sk !== null) for (let k = 0; k < b.seals.length; k++) if (!b.sealOpen[k] && b.sealDp(k + 1) >= (sk === undefined ? b.seals[k].rating : sk) * 1000) b.openSeal(k + 1);
    if (o.sub) o.sub(b);
  };
  // the heat the run started with, in the gas and in the dust on the floor (for the clip check below)
  if (B.t === 0) { let dep = 0; for (let b = 0; b < B.N; b++) dep += B.cells.depC[b] * B.dxc[b]; const t = B.totals(); B._chem0 = t.chem + dep * B.qc; B._mass0 = t.mass; }
  while (B.active && B.t < tmax) {
    B.step(dt, Infinity);
    if (o.each) o.each(B);
  }
  // no species drawn below nought anywhere (the solver would clip it back to nought, making fuel or oxygen out of nothing)
  // (every species counted by the size of what was clipped, the oxygen included, never netted)
  if (B._chem0 > 0) assert.ok(B.bal.clip / B._chem0 < 1e-9 && B.bal.clipKg / B._mass0 < 1e-9, "species clipped: " + (B.bal.clip / B._chem0).toExponential(2) + " of the heat, " + (B.bal.clipKg / B._mass0).toExponential(2) + " of the mass");
  return B;
}

export const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
