// Fig 38 Coal mine v2: the mine's layout. Plain script (no imports, no exports): the page inlines it and the tests load it
// with new Function. Everything is in metres. x runs inbye from the shafts to the face, y is across (the intake is at y = 0
// and the return is behind it at y = -30.5), z is up with the surface at z = 0.
//
// The network: two shafts (a downcast that carries the winding and an upcast that the fan pulls on), an intake roadway (the
// belt road) and a return roadway running side by side from pit bottom to the face, with cut-throughs between them. The
// cut-throughs are closed by stoppings except the last one, which carries the air across the face. Beyond the last
// cut-through the intake goes on as a dead-end heading to the face, where the miner cuts (ventilated by the brattice).
//
// Each segment is cut into cells for the gas dynamics: 1 m in the roadways, 2 m in the shafts. A cell knows its segment,
// its area (for the camera) and its gross area A0. The blockage table holds how much of A0 a machine, a stopping or the
// belt structure takes up; the flow area is A0 (1 - blockage).
//
// The old workings (o.sealed === false leaves them out): a worked-out panel beyond the inbye end of the return, sealed off.
// Two old entries joined at their far end (a U, 344 m of roadway), roof falls along them, and one seal across the mouth of
// the first entry where it opens off the return at r5. Its segments are kind "sealed"; the mouth segment carries port: true,
// so at r5 the return and the last cut-through stay the straight-through line and the old entry is the side port. The
// ventilation leaves them out (no air goes through a sealed area); the explosion sees them behind the seal.
function makeLayout(o) {
  o = o || {};
  const F = -200, RH = 3.2, RW = 5.5, ZC = F + RH / 2; // pit bottom floor level, roadway height and width, centreline height
  const SD = 6, SR = SD / 2, SX = -3, SUMP = 15; // shaft diameter, its radius, shaft axis x (the roadways start at its wall), sump depth
  const YI = 0, YR = -30.5; // intake and return centrelines: 25 m pillars between 5.5 m roadways
  const CT = [76, 152, 228, 304, 380], FACE = 400; // cut-throughs every 76 m; the face is 400 m from the shaft wall
  const DXR = 1, DXS = 2; // cell sizes: roadway, shaft
  const PB = 40, FZ = 330, FOOT = 10, COLLAR = 10; // area bounds: pit bottom is the first 40 m, the face area starts 330 m in, the bottom and top 10 m of each shaft go with pit bottom and the surface
  const A0R = RW * RH, A0S = Math.PI * SR * SR;

  const nodes = [], segs = [], cells = [];
  const node = (name, x, y, z, kind) => { const n = { id: nodes.length, name, x, y, z, kind, segs: [] }; nodes.push(n); return n.id; };
  // a segment from node a to node b; its cells run from the point p0 to p1 (the clear length, rib to rib or floor to collar)
  function seg(name, kind, a, b, p0, p1, dx, A0) {
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), n = Math.max(1, Math.round(len / dx));
    const s = { id: segs.length, name, kind, a, b, p0, p1, len, n, dx: len / n, A0, cell0: cells.length, cells: [] };
    segs.push(s); nodes[a].segs.push(s.id); nodes[b].segs.push(s.id);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, i = cells.length;
      cells.push({ x: p0[0] + (p1[0] - p0[0]) * t, y: p0[1] + (p1[1] - p0[1]) * t, z: p0[2] + (p1[2] - p0[2]) * t, seg: s.id, k, dx: s.dx, area: "", A0 });
      s.cells.push(i);
    }
    return s.id;
  }

  // nodes: the collars are open to the air, the end of the heading is the coal face (closed), the rest are junctions
  // convention: underground nodes sit at the roadway centreline height ZC (-198.4), so a shaft foot node is not at its bottom
  // cell's centre (-199); a node is a junction point for the network, not a cell, and the solvers take positions from the cells
  const collarW = node("collarW", SX, YI, 0, "collar"), footW = node("footW", SX, YI, ZC, "junction");
  const collarF = node("collarF", SX, YR, 0, "collar"), footF = node("footF", SX, YR, ZC, "junction");
  const iN = CT.map((x, k) => node("i" + (k + 1), x, YI, ZC, "junction")), rN = CT.map((x, k) => node("r" + (k + 1), x, YR, ZC, "junction"));
  const faceEnd = node("face", FACE, YI, ZC, "end");

  // segments: the downcast (winding) shaft, the intake and its heading, the upcast (fan) shaft, the return, the cut-throughs
  seg("shaftW", "shaft", footW, collarW, [SX, YI, F], [SX, YI, 0], DXS, A0S);
  let prev = footW, x0 = 0;
  CT.forEach((x, k) => { seg("intake" + (k + 1), "intake", prev, iN[k], [x0, YI, ZC], [x, YI, ZC], DXR, A0R); prev = iN[k]; x0 = x; });
  seg("heading", "heading", prev, faceEnd, [x0, YI, ZC], [FACE, YI, ZC], DXR, A0R);
  seg("shaftF", "shaft", footF, collarF, [SX, YR, F], [SX, YR, 0], DXS, A0S);
  prev = footF; x0 = 0;
  CT.forEach((x, k) => { seg("return" + (k + 1), "return", prev, rN[k], [x0, YR, ZC], [x, YR, ZC], DXR, A0R); prev = rN[k]; x0 = x; });
  CT.forEach((x, k) => seg("cut" + (k + 1), "cut", iN[k], rN[k], [x, YI - RW / 2, ZC], [x, YR + RW / 2, ZC], DXR, A0R));
  // the old workings: entry A from the seal at r5 inbye along the return's line, a cross-cut at the far end, entry B back
  // outbye to a dead end beside the seal (every length a whole number of 2 m blast cells, so no short cell sets the step)
  const OW = { x0: 382, x1: 542, yB: 2 * YR, len: 0 }, seals = [], sealedSegs = [];
  if (o.sealed !== false) {
    const pA = node("old1", OW.x1, YR, ZC, "junction"), pB = node("old2", OW.x1, OW.yB, ZC, "junction"), pEnd = node("oldEnd", OW.x0, OW.yB, ZC, "end");
    const sA = seg("oldA", "sealed", rN[CT.length - 1], pA, [OW.x0, YR, ZC], [OW.x1, YR, ZC], DXR, A0R);
    const sX = seg("oldX", "sealed", pA, pB, [OW.x1, YR - 3, ZC], [OW.x1, OW.yB + 3.5, ZC], DXR, A0R);
    const sB = seg("oldB", "sealed", pB, pEnd, [OW.x1, OW.yB, ZC], [OW.x0, OW.yB, ZC], DXR, A0R);
    for (const id of [sA, sX, sB]) { segs[id].sealed = true; sealedSegs.push(id); OW.len += segs[id].len; }
    segs[sA].port = true; // the side port at r5 (the return and cut 5 run straight through there)
    // the seal: across the mouth of entry A, where it opens off the return. Its rating (kPa) is the US rule for a seal whose
    // sealed atmosphere is not monitored and kept inert: 120 psi, 827 kPa (30 CFR 75.335(a)(2)); README
    seals.push({ id: "seal1", node: rN[CT.length - 1], seg: sA, face: "a", rating: o.sealKPa || 827, pos: [OW.x0, YR, F + RH / 2] });
  }

  // areas: which camera a cell belongs to
  const AREA = {
    surface: { label: "Surface", camera: { target: [-10, -4, 7], dist: 118, yaw: 40, pitch: 26 } },
    shaft: { label: "Shaft", camera: { target: [SX + 2, -1, -95], dist: 44, yaw: 72, pitch: 14 } },
    pitbottom: { label: "Pit bottom", camera: { target: [11, -1.5, F - 1.5], dist: 40, yaw: 62, pitch: 32, phone: 1.05 } }, // phone: its own zoom factor there (default 1.4)
    haulage: { label: "Haulage", camera: { target: [222, -2.5, F + 0.5], dist: 30, yaw: 58, pitch: 34, phone: 1.2 } },
    face: { label: "Face", camera: { target: [381, -6, F + 1], dist: 48, yaw: 128, pitch: 36, phone: 1.25 } },
  };
  const order = ["surface", "shaft", "pitbottom", "haulage", "face"];
  if (seals.length) AREA.sealed = { label: "Old workings", camera: { target: [OW.x0 + 12, YR - 9, F + 0.5], dist: 46, yaw: 128, pitch: 38, phone: 1.2 } };
  for (const a of Object.keys(AREA)) { AREA[a].name = a; AREA[a].cells = []; }
  cells.forEach((c, i) => {
    const kind = segs[c.seg].kind;
    c.area = kind === "sealed" ? "sealed" : kind === "shaft" ? (c.z >= -COLLAR ? "surface" : c.z < F + FOOT ? "pitbottom" : "shaft") : c.x < PB ? "pitbottom" : c.x >= FZ ? "face" : "haulage";
    AREA[c.area].cells.push(i);
  });

  // named spots for the later stages (floor level for things that stand on the floor)
  const points = {
    collarW: [SX, YI, 0], collarF: [SX, YR, 0], footW: [SX, YI, F], footF: [SX, YR, F], sumpW: [SX, YI, F - SUMP], sumpF: [SX, YR, F - SUMP],
    pocket: [SX, YI, F - 8], // the skip loading pocket, below pit bottom beside the winding shaft
    gertie: [14, 1.6, F], // Gertie's spot: pit bottom, on the intake's near side, a few metres from the winding shaft
    refuge: [28, -6.4, F], // the refuge chamber, a niche cut into the pillar off the intake
    feeder: [358, YI, F], // the feeder-breaker at the inbye end of the belt: shuttle cars run the last 42 m from the face to here
    face: [FACE, YI, F], // the coal face, at the end of the heading
  };

  // blockage: the share of a cell's A0 taken up by things in it (0 = clear). Held below 1 so the flow area never reaches zero.
  // The old workings' roof falls are the floor of it (base): clearBlock goes back to them, not to nought.
  const block = new Float64Array(cells.length), base = new Float64Array(cells.length);
  // drag area: the frontal area (m2) of the obstacles a cell holds, as the gas's drag on them is to be counted (Ruling 25): a
  // body's drag 0.5 rho Cd A u|u| once, spread over the cells along its length, whatever the grid. Kept beside the blockage
  // (which sets the flow area). dragBase: the old workings' roof falls, each a 2 m body
  const drag = new Float64Array(cells.length), dragBase = new Float64Array(cells.length);
  // movable bodies (the machines, the conveyances: Ruling 28) are not a step in the flow area: they are a drag sink on the gas,
  // 0.5 rho Cd A u|u| / (1 - beta)^2 with the gas's speed relative to theirs. Per cell: the share of their frontal area they
  // block (it still drives the flame's turbulence), their drag area (Cd and the duct-blockage correction in it), and their
  // speed along the cell's segment (weighted by drag area). And the share the floor machines take out of the cell's volume
  // (Ruling 29: they keep their volume, though not a step in the faces' flow area)
  const moveBlk = new Float64Array(cells.length), dragMov = new Float64Array(cells.length), velMov = new Float64Array(cells.length), moveVol = new Float64Array(cells.length);
  // roof falls in the old workings: rubble a blast cell (2 m) long every FALL.every metres, alternately taking FALL.br[0]
  // and FALL.br[1] of the section (ours: old workings are left unsupported and the roof comes in, in the 0.3 to 0.6 range
  // the brief gives; spacing and sizes are not from a survey)
  const FALL = { every: o.fallEvery || 12, br: o.fallBR || [0.3, 0.6] };
  for (const id of sealedSegs) {
    const s = segs[id]; let k = 0;
    for (let x = FALL.every / 2; x + 2 <= s.len; x += FALL.every, k++) { const c0 = s.cell0 + Math.floor(x / s.dx); for (let j = 0; j < 2; j++) { base[c0 + j] = FALL.br[k % FALL.br.length]; dragBase[c0 + j] = (FALL.br[k % FALL.br.length] * cells[c0 + j].A0) / 2; } }
  }
  block.set(base); drag.set(dragBase);
  const blockage = (i) => block[i];
  const setBlock = (i, frac) => { block[i] = Number.isFinite(frac) ? Math.min(0.99, Math.max(0, frac)) : 0; };
  const clearBlock = () => { block.set(base); drag.set(dragBase); moveBlk.fill(0); dragMov.fill(0); velMov.fill(0); moveVol.fill(0); };
  const fin = (v) => (Number.isFinite(v) ? Math.max(0, v) : 0);
  const moveBlockage = (i) => moveBlk[i], setMove = (i, frac, dA, vol) => { moveBlk[i] = fin(frac); dragMov[i] = fin(dA); moveVol[i] = fin(vol); };
  const volBlockage = (i) => Math.min(0.99, block[i] + moveVol[i]); // (what the cell's volume holds: static plus the floor machines)
  const dragMovArea = (i) => dragMov[i], vel = (i) => velMov[i], setVel = (i, v) => { velMov[i] = Number.isFinite(v) ? v : 0; };
  const turbBlockage = (i) => Math.min(0.99, block[i] + moveBlk[i]);
  const dragArea = (i) => drag[i];
  const setDrag = (i, a) => { drag[i] = Number.isFinite(a) ? Math.max(0, a) : 0; };

  // the cell a world point is in, or -1 if it isn't inside a roadway or shaft (with half a metre to spare at the walls)
  function cellAt(x, y, z) {
    let best = -1, bestD = Infinity;
    for (const s of segs) {
      const d = [s.p1[0] - s.p0[0], s.p1[1] - s.p0[1], s.p1[2] - s.p0[2]], q = [x - s.p0[0], y - s.p0[1], z - s.p0[2]];
      const along = (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / s.len;
      if (along < -0.5 || along > s.len + 0.5) continue;
      let nd;
      if (s.kind === "shaft") { const r = Math.hypot(q[0], q[1]); if (r > SR + 0.5) continue; nd = r / SR; }
      else {
        const lat = Math.abs(q[0] * d[1] - q[1] * d[0]) / s.len, up = Math.abs(z - ZC);
        if (lat > RW / 2 + 0.5 || up > RH / 2 + 0.5) continue;
        nd = Math.max(lat / (RW / 2), up / (RH / 2));
      }
      nd += Math.max(0, -along, along - s.len); // past a segment's end counts against it, so a junction goes to the segment it's in
      if (nd < bestD) { bestD = nd; best = s.cell0 + Math.min(s.n - 1, Math.max(0, Math.floor((along / s.len) * s.n))); }
    }
    return best;
  }

  const dims = { floor: F, roadH: RH, roadW: RW, zc: ZC, shaftD: SD, shaftR: SR, shaftX: SX, shaftDepth: -F, sump: SUMP, yIntake: YI, yReturn: YR, cuts: CT, faceX: FACE, pbEnd: PB, faceStart: FZ, A0road: A0R, A0shaft: A0S };
  if (seals.length) { points.seal = seals[0].pos; dims.old = { x0: OW.x0, x1: OW.x1, yA: YR, yB: OW.yB, len: OW.len, falls: FALL }; }
  return { cells, segs, nodes, areas: AREA, order, points, dims, blockage, setBlock, clearBlock, dragArea, setDrag, moveBlockage, setMove, dragMovArea, vel, setVel, turbBlockage, volBlockage, cellAt, seals, fallBase: base, dragBase };
}
