// Fig 38 Coal mine v2: the working mine. Plain script (no imports, no exports): the page inlines it after layout.js and the
// tests load it with new Function. Three things live here:
//   1. MINE_SPEC and makeParts(L): every named item in the mine (machines, the feeder, the skips and cage, Gertie) with its
//      mass, its frontal blocked area and the cells it stands in, plus the list of breakable things (stoppings, belt bays,
//      roller sets, lights, cables, vent tubing, mesh panels, roof supports). Pure numbers, no drawing.
//   2. makeAlive(L, P): the mine's local duty cycle (miner, shuttle cars, bolter, feeder, belt, skips, fan). Each machine has
//      phases; the local clock steps through them until something else (the shift, later) drives a machine with setPhase.
//   3. mineModels(K) and mineDressing(K, L, P): the meshes, built from the engine's part constructors K (box, prism, cyl,
//      lathe, tube, sphere, mesh, circle). Machines are built in their own frame (x forward, y left, z up, origin on the
//      floor under the middle of the machine) and drawn with a 3x4 world matrix; fixed things are built in place.
// Units: metres, kilograms, seconds. World axes as in layout.js.

// ---------------- the machines: masses and sizes (sources in the README; "ours" where we could not find a figure) ----------------
// blockA is the frontal area the item takes out of the roadway's cross-section (m2): width x height of the body, a little
// less than the bounding box for the gaps under and around it (ours). For the shaft conveyances it is their plan area.
const MINE_SPEC = {
  miner: { mass: 61200, L: 12.1, W: 3.3, H: 2.0, blockA: 6.3 },   // typical continuous miner: 61 t, 3.3 m cutting width, 1.12 m drum
  shuttle: { mass: 24900, L: 9.0, W: 3.43, H: 1.55, blockA: 4.9, payload: 13600 }, // typical shuttle car: 55,000 lb, 29 ft 6 in, 135 in, 15 short tons
  bolter: { mass: 27200, L: 7.6, W: 3.0, H: 1.9, blockA: 5.4 },   // typical dual-boom roof bolter: 60,000 lb, 7.5 to 8.2 m long, 2.6 to 3.35 m wide
  supply: { mass: 11000, L: 6.2, W: 2.2, H: 1.9, blockA: 3.8 },   // ours: a diesel supply vehicle
  carrier: { mass: 9000, L: 6.5, W: 2.2, H: 2.05, blockA: 4.5 },  // ours: a diesel personnel carrier for about 12, of the size such machines come in (Ruling 26)
  feeder: { mass: 38000, L: 10.5, W: 3.3, H: 1.6, blockA: 4.6 },  // ours: a feeder-breaker
  skip: { mass: 12000, payload: 15000, L: 1.5, W: 1.7, H: 9.0, blockA: 2.6 }, // ours: a 15 t bottom-dump skip
  cage: { mass: 9000, L: 3.2, W: 1.8, H: 3.6, blockA: 5.8 },       // ours
  gertie: { mass: 680, blockA: 0.75 },                             // her own block: 680 kg, 1.47 m at the shoulder, about 0.72 m wide
  beltBay: { mass: 420, len: 3, blockA: 0.7 },                     // ours: 3 m of belt structure, belt and coal
};
// the duty cycle, on the real clock (the page's x10 and x100 do the fast-forwarding):
//   loadRate: the miner loads a shuttle car at 10.9 t/min (182 kg/s), ours: of the order of one 1979 haulage system's
//     10.9 t/min carrying capacity (NIOSH; not a measured miner loading rate); a 13.6 t car fills in 75 s
//   spot: a car takes 8 s to spot under the miner before it loads; with its 12 s run in, a car change costs the miner about
//     a fifth of its time (NIOSH: nearly 25 % of a miner's cycle is lost waiting for shuttle cars)
//   cutCars, stand: after every 2 cars (27 t, about 1.1 m of heading at 1.35 t/m3, ours) the miner stands 4.5 min while the
//     roof over it is bolted from its two on-board rigs and the cable, curtain and vent tubing are brought up (ours). The
//     stand is what sets the section's average, about 218 t/h, near the top of a wide band (README)
//   feederRate: the feeder-breaker meters the shuttle cars' surges onto the belt at 125 kg/s while it has coal (ours), so the
//     belt carries coal most of the time; beltSpeed, skips and fan as before (ours)
const MINE_RUN = { beltSpeed: 3.5, feederRate: 125, skipVmax: 12, skipAcc: 1.2, windDwell: 8, fanRev: 1.6, loadRate: 10900 / 60, spot: 8, cutCars: 2, stand: 270 };

// 3x4 matrices: [r00 r01 r02 r10 r11 r12 r20 r21 r22 tx ty tz], the engine's cached-object transform
const xMul = (a, b) => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  a[0] * b[9] + a[1] * b[10] + a[2] * b[11] + a[9], a[3] * b[9] + a[4] * b[10] + a[5] * b[11] + a[10], a[6] * b[9] + a[7] * b[10] + a[8] * b[11] + a[11]];
const xT = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const xRz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0]; };
const xRy = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c, 0, 0, 0]; };
const xRx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0]; };
const xS = (a, b, c) => [a, 0, 0, 0, b, 0, 0, 0, c, 0, 0, 0];
const xApply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]];
// a pose: at (x, y, z), turned by yaw about z (0 = facing +x)
const xPose = (x, y, z, yaw) => xMul(xT(x, y, z), xRz(yaw || 0));
const ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const hashN = (i, j) => { let h = ((i * 374761393) ^ (j * 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// a movable body's drag coefficient: a sharp-edged box (a cube face on is 1.05 in Hoerner 1965, Fluid-Dynamic Drag; ours to
// take 1.0 for these), with the duct-blockage correction 1 / (1 - beta)^2 for the gas speeding up through the gap beside it
// (continuity: 1 / (1 - beta) times the approach speed; Ruling 28)
const BODY_CD = 1.0;
// the miner's own geometry, shared by the model and the duty cycle
const MINER_G = { tail: -6.8, pivot: [2.6, 0, 1.25], boom: 2.05, drumR: 0.56, pickR: 0.68, drumW: 3.3, aTop: 0.733, aLow: -0.33, x0: 394.03, sump: 0.7, front: 5.3 };
// (x0: the miner stands so that, sumped in and sheared to the floor, its picks stop 5 cm short of the coal; the face never moves)
// where the shuttle cars stop: loading under the miner's tail, dumping into the feeder, waiting in the last cut-through
const CAR_G = { load: [386.1, 0], feed: [369.6, 0], bay: [380, -10.5] };

// ---------------- 1. the parts ----------------
function makeParts(L) {
  const S = MINE_SPEC, D = L.dims, F = D.floor, ZC = D.zc, items = [], byId = {}, breakables = [];
  const cellUsers = new Map(); // cell -> the items standing in it
  // a cell's blockage (its flow area) and its drag area (Ruling 25): a body's frontal area counts once for the drag, spread
  // evenly over the cells along it; the belt structure is a lattice along the roadway, so its drag goes by the metre: one bay's
  // frontal area per 2 m (DRAG_PER_M; fixed at what the canonical 2 m grid gave it before, so the canonical runs barely move)
  // A movable body (Ruling 28) is no step in the flow area: its frontal area goes to the movable table, with its drag area
  // Cd A / (1 - beta)^2 (beta its own share of the section) spread evenly over its cells
  function refresh(i) {
    const set = cellUsers.get(i), A0 = L.cells[i].A0; let a = 0, d = 0, am = 0, dm = 0, av = 0;
    if (set) for (const it of set) {
      if (it.movable && L.setMove) {
        dm += movDrag(it, i);
        if (it.freeDrag === undefined) { am += it.blockA; if (it.axis !== "z") av += it.blockA; } // (a free machine: its drag only; a conveyance: no volume, Ruling 29)
        continue;
      }
      a += it.blockA; d += it.perM ? it.blockA * it.perM * L.cells[i].dx : it.blockA / Math.max(1, it.cells.length);
    }
    L.setBlock(i, (L.fallBase ? L.fallBase[i] : 0) + a / A0); // on top of the old workings' roof falls, if any
    if (L.setDrag) L.setDrag(i, (L.dragBase ? L.dragBase[i] : 0) + d);
    if (L.setMove) L.setMove(i, am / A0, dm, av / A0);
  }
  // the cells an item stands in: sample along its length (roadway items) or its height (shaft items)
  // (a cell counts when its centre lies within the item's hull along its length, from the back end up to but not including
  // the front, so two items end to end, like belt bays, never both claim the cell on their boundary. it.hull = [back, front]
  // in the item's own frame when the hull isn't centred on its origin, as the miner's isn't; otherwise -L/2 to +L/2)
  function cellsOf(it) {
    const out = new Set(), m = it.m, d = it.dims, ax = it.axis === "z" ? [m[2], m[5], m[8]] : [m[0], m[3], m[6]];
    const lo = it.axis === "z" ? 0 : it.hull ? it.hull[0] : -d[0] / 2, hi = it.axis === "z" ? d[2] : it.hull ? it.hull[1] : d[0] / 2;
    const o = it.axis === "z" ? [m[9], m[10], m[11]] : [m[9], m[10], ZC];
    for (let u = lo - 0.5; u <= hi + 0.5; u += 0.25) {
      const p = [o[0] + ax[0] * u, o[1] + ax[1] * u, o[2] + ax[2] * u], c = L.cellAt(p[0], p[1], p[2]);
      if (c < 0 || out.has(c)) continue;
      const q = L.cells[c], du = (q.x - o[0]) * ax[0] + (q.y - o[1]) * ax[1] + (q.z - o[2]) * ax[2];
      if (du >= lo - 1e-9 && du < hi - 1e-9) out.add(c);
    }
    return [...out];
  }
  // take an item out of the blockage table (it has broken, or been blown away): the cells it stood in are refreshed
  // a movable body's drag area in one of its cells (its share of Cd A / (1 - beta)^2)
  function movDrag(it, i) { if (it.freeDrag !== undefined) return it.freeDrag; const beta = Math.min(0.8, it.blockA / L.cells[i].A0); return (BODY_CD * it.blockA) / ((1 - beta) * (1 - beta)) / Math.max(1, it.cells.length); }
  // a machine gone free (over the lip): in the movable drag table at one cell (-1 for none), with its drag area there, so the
  // gas pays for the drag on it (Ruling 29); no volume, no turbulence. setFree(it, null) takes it back out of that
  function setFree(it, cell, dA) {
    const was = it.cells || [];
    if (cell === null) { delete it.freeDrag; for (const c of was) { const q = cellUsers.get(c); if (q) q.delete(it); refresh(c); } it.cells = []; it.cellKey = ""; it.lastP = null; return; }
    it.freeDrag = dA;
    if (was.length === 1 && was[0] === cell) { refresh(cell); return; }
    for (const c of was) { const q = cellUsers.get(c); if (q) q.delete(it); refresh(c); }
    it.cells = cell >= 0 ? [cell] : []; it.cellKey = "free"; it.lastP = null;
    if (cell >= 0) { let q = cellUsers.get(cell); if (!q) { q = new Set(); cellUsers.set(cell, q); } q.add(it); refresh(cell); }
  }
  function unblock(it) {
    delete it.freeDrag;
    for (const c of it.cells || []) { const s = cellUsers.get(c); if (s) s.delete(it); refresh(c); }
    it.cells = []; it.cellKey = ""; it.lastP = null;
  }
  // a breakable (or any item) breaks: it no longer blocks anything, and the dressing leaves it out when its chunk is rebuilt
  function breakItem(it) { it.broken = true; unblock(it); }
  // move an item: new transform, and if the cells it covers changed, the blockage table follows (only then: cheap)
  function place(it, m) {
    it.m = m;
    it.cell = cellAtItem(it);
    if (!it.blockA || it.broken) return;
    const lp = it.lastP; // only look for new cells when the item has moved a fair way (cheap: most frames it hasn't)
    if (lp && Math.hypot(m[9] - lp[0], m[10] - lp[1], m[11] - lp[2]) < 0.4 && Math.abs(m[0] - lp[3]) < 0.05) return;
    it.lastP = [m[9], m[10], m[11], m[0]];
    const cs = cellsOf(it), key = cs.join(",");
    if (key === it.cellKey) return;
    for (const c of it.cells) { const s = cellUsers.get(c); if (s) s.delete(it); refresh(c); }
    it.cells = cs; it.cellKey = key;
    for (const c of cs) { let s = cellUsers.get(c); if (!s) { s = new Set(); cellUsers.set(c, s); } s.add(it); refresh(c); }
  }
  // the cell an item is in: for a shaft conveyance beyond the shaft's cells (in the sump, or up in the headframe), the nearest end cell
  function cellAtItem(it) { const m = it.m, z = it.axis === "z" ? Math.min(-1, Math.max(F + 1, m[11] + it.dims[2] / 2)) : ZC; return L.cellAt(m[9], m[10], z); }
  // add an item. dims = [length, width, height] of its hull, in its own frame (for the solver's blockage and T5's bodies)
  function add(o) {
    const it = Object.assign({ cell: -1, cells: [], cellKey: "", mass: 0, blockA: 0, axis: "x", moving: false }, o);
    it.group = o.group || it.id;
    items.push(it); byId[it.id] = it; place(it, o.m);
    return it;
  }
  const area = (p) => { const c = L.cellAt(p[0], p[1], p[2] > F - 1 && p[2] < F + 4 ? ZC : p[2]); return c >= 0 ? L.cells[c].area : p[2] > -12 ? "surface" : p[2] > F + 10 ? "shaft" : "pitbottom"; };
  const veh = (id, kind, spec, m, extra) => add(Object.assign({ id, kind, mass: spec.mass, blockA: spec.blockA, dims: [spec.L, spec.W, spec.H], m, vehicle: true, movable: true }, extra || {}));

  // the face: the miner cutting, two shuttle cars, the bolter in the last cut-through
  veh("miner", "miner", S.miner, xPose(MINER_G.x0, 0, F, 0), { moving: true, area: "face", hull: [MINER_G.tail, MINER_G.front] });
  veh("car1", "shuttle", S.shuttle, xPose(CAR_G.load[0], CAR_G.load[1], F, 0), { moving: true, area: "face" });
  veh("car2", "shuttle", S.shuttle, xPose(CAR_G.feed[0], CAR_G.feed[1], F, Math.PI), { moving: true, area: "face" });
  veh("bolter", "bolter", S.bolter, xPose(D.cuts[4], -18, F, -Math.PI / 2), { moving: true, area: "face" });
  // the feeder-breaker at the inbye end of the belt (it is fixed, but it blocks the roadway like a machine)
  add({ id: "feeder", kind: "feeder", movable: true, mass: S.feeder.mass, blockA: S.feeder.blockA, dims: [S.feeder.L, S.feeder.W, S.feeder.H], m: xPose(L.points.feeder[0] + 3.2, -0.6, F, 0), area: "face" });
  // the haulage: a supply vehicle parked in the travelling road beside the belt
  veh("supply", "supply", S.supply, xPose(214.5, 1.05, F, 0), { moving: true, area: "haulage" });
  // pit bottom: a personnel carrier parked in the bay on the intake's travelling side, nose to the shaft, its near end 5 m
  // from the lip, waiting for the shift (Ruling 26); its lights on
  veh("carrier", "carrier", S.carrier, xPose(5 + S.carrier.L / 2, 1.05, F, Math.PI), { area: "pitbottom" });
  // the winding shaft: two skips in balance, and the cage parked at pit bottom
  const SX = D.shaftX, skipX = [SX - 1.05, SX + 1.05], skipY = -1.45;
  const zLoad = F - 14.8, zDump = 17;
  // the head sheaves: one per skip rope (the rope comes up on the shaft side and leaves over the top for the winder), one for the cage
  const sheaves = [{ x: skipX[0] - 2.4, y: skipY, z: 33.4, r: 2.4 }, { x: skipX[1] - 2.4, y: skipY, z: 38.8, r: 2.4 }, { x: SX - 2.4, y: 1.4, z: 36.0, r: 2.4 }];
  add({ id: "skipA", kind: "skip", mass: S.skip.mass, blockA: S.skip.blockA, dims: [S.skip.L, S.skip.W, S.skip.H], m: xT(skipX[0], skipY, zLoad), axis: "z", moving: true, vehicle: true, movable: true, area: "shaft" });
  add({ id: "skipB", kind: "skip", mass: S.skip.mass, blockA: S.skip.blockA, dims: [S.skip.L, S.skip.W, S.skip.H], m: xT(skipX[1], skipY, zDump), axis: "z", moving: true, vehicle: true, movable: true, area: "shaft" });
  add({ id: "cage", kind: "cage", mass: S.cage.mass, blockA: S.cage.blockA, dims: [S.cage.L, S.cage.W, S.cage.H], m: xT(SX, 1.4, F), axis: "z", vehicle: true, movable: true, area: "pitbottom" });
  // Gertie, at pit bottom near the loading point, facing the shaft
  add({ id: "gertie", kind: "gertie", mass: S.gertie.mass, blockA: S.gertie.blockA, dims: [2.4, 0.72, 1.72], m: xPose(L.points.gertie[0], L.points.gertie[1], F, 2.55), area: "pitbottom" });
  // fixed furniture that later stages refer to by name (no blockage: they stand off the flow path or are part of the walls)
  const fixed = (id, kind, p, yaw, dims, ar) => add({ id, kind, dims, m: xPose(p[0], p[1], p[2], yaw), area: ar || area(p) });
  fixed("refuge", "refuge", L.points.refuge, 0, [6, 2.4, 2.3], "pitbottom");
  fixed("pocket", "pocket", [2.6, -1.6, F - 4], 0, [4.4, 2.2, 8], "pitbottom");
  fixed("brattice", "brattice", [388.5, -2.1, F], 0, [15, 0.05, 3.2], "face");
  fixed("monitor", "monitor", [397, -2.62, F + 2.6], 0, [0.3, 0.12, 0.4], "face");
  fixed("headframe", "headframe", [SX, 0, 0], 0, [12, 10, 41], "surface");
  fixed("winder", "winder", [-50, 0, 0], 0, [24, 20, 19], "surface");
  fixed("fan", "fan", [-16, D.yReturn, 0], 0, [14, 6, 16], "surface");
  fixed("stockpile", "stockpile", [30, -9, 0], 0, [30, 30, 11], "surface");

  // ---- breakables: everything the blast can strip out of the roadways, by kind and place ----
  const brk = (kind, pos, size, extra) => { const c = L.cellAt(pos[0], pos[1], pos[2] < F + 3.6 && pos[2] > F - 0.5 ? ZC : pos[2]); const b = Object.assign({ id: kind + breakables.length, kind, pos, size, cell: c, area: c >= 0 ? L.cells[c].area : area(pos), broken: false }, extra || {}); b.chunk = chunkOf(b); breakables.push(b); return b; };
  const chunkOf = (b) => "d" + b.area + ":" + Math.floor(b.pos[0] / 24) + ":" + Math.floor(b.pos[1] / 24);
  const BY = -1.65, X0 = 5.5, X1 = L.points.feeder[0] - 2.5; // the belt: on the far rib side of the intake, from pit bottom to the feeder
  const cutGap = (x, half) => D.cuts.some((c) => Math.abs(x - c) < D.roadW / 2 + (half || 0)) || (x > 23.5 && x < 32.5);
  // belt structure in 3 m bays, troughing sets every 1.5 m (the bays block the roadway; the rollers ride on them)
  for (let x = X0; x < X1 - 0.1; x += S.beltBay.len) {
    const b = brk("beltBay", [x + S.beltBay.len / 2, BY, F + 0.5], [S.beltBay.len, 1.6, 1.0], { x0: x, x1: Math.min(X1, x + S.beltBay.len) });
    b.blockA = S.beltBay.blockA; b.mass = S.beltBay.mass; b.perM = 1 / 2; /* (drag by the metre, above) */ b.dims = [b.x1 - b.x0, 1.6, 1.0]; b.m = xT(b.pos[0], BY, F); b.axis = "x"; b.cells = []; b.cellKey = "";
    place(b, b.m);
  }
  for (let x = X0 + 0.75; x < X1; x += 1.5) brk("rollers", [x, BY, F + 0.8], [0.3, 1.5, 0.9]);
  // lights: on the far rib, every 15 m along the belt road, every 4 m at pit bottom, and round the feeder and the face
  const lightAt = (x, y, side) => brk("light", [x, y, F + 2.35], [1.2, 0.2, 0.15], { side });
  for (let x = 3; x < 40; x += 4) lightAt(x, -2.62, 1);
  for (let x = 46; x < 350; x += 15) if (!cutGap(x, 0.6)) lightAt(x, -2.62, 1);
  for (const x of [352, 361, 370, 389, 394]) lightAt(x, -2.62, 1);
  // cables on hooks along the far rib, in 20 m runs; vent tubing near the roof in 10 m lengths
  for (let x = 0; x < 396; x += 20) brk("cable", [x + 10, -2.6, F + 1.98], [Math.min(20, 396 - x), 0.2, 0.3], { x0: x, x1: Math.min(396, x + 20) });
  for (let x = 40; x < 380; x += 10) brk("ventTube", [x + 5, -2.3, F + 2.85], [10, 0.6, 0.6], { x0: x, x1: x + 10 });
  // mesh panels on the far rib, 2.4 m wide, with their rib bolts (stone dusted, so the mesh shows grey on grey)
  for (let x = 0.2; x < 399; x += 2.4) if (!cutGap(x + 1.2, 1.1)) brk("mesh", [x + 1.2, -2.74, F + 2.0], [2.4, 0.05, 1.8], { x0: x, x1: x + 2.4, side: -1 });
  // roof supports: steel sets every 2 m through pit bottom (legs on the ribs, a girder across the roof)
  for (let x = 1.2; x < 40; x += 2) if (!(x > 23 && x < 33)) brk("support", [x, 0, F + 1.6], [0.2, D.roadW, D.roadH]);
  // stoppings: block walls closing the first four cut-throughs, halfway between intake and return, each with a man door
  D.cuts.slice(0, 4).forEach((x, k) => brk("stopping", [x, (D.yIntake + D.yReturn) / 2, F + D.roadH / 2], [D.roadW, 0.45, D.roadH], { kPa: 52, n: k + 1 }));
  // the seal across the mouth of the old workings: a solid concrete plug with a sampling pipe and a water trap through it.
  // kPa: its rating, 120 psi (827 kPa) for a sealed area not monitored and kept inert (30 CFR 75.335(a)(2)); lapsedKPa:
  // the 50 psi (345 kPa) seal allowed only where the area is monitored and kept inert (75.335(a)(1)(i)), used when that has
  // lapsed (the sabotage switch). It is a face, not a blockage: the solver holds it as a wall until it fails.
  for (const sl of L.seals || []) { const b = brk("seal", [sl.pos[0] + 0.8, sl.pos[1], F + D.roadH / 2], [1.2, D.roadW, D.roadH], { kPa: sl.rating, lapsedKPa: 345, sealId: sl.id }); b.area = "sealed"; b.chunk = "dsealed:seal"; }

  // fixtures: fixed things that are not parts or breakables, named so the views can be checked and labelled
  const fixtures = [];
  const fx = (kind, pos, area2) => fixtures.push({ kind, pos, area: area2 });
  for (let z = F - 12.5; z < -1; z += 4.5) fx("bunton", [SX - 1.5, -0.2, z], "shaft");
  for (let z = F + 2; z < -1; z += 6) { fx("guide", [SX - 1.05, -0.4, z], "shaft"); fx("rope", [skipX[0], skipY, z], "shaft"); fx("shaftCable", [SX - 2.65, -1.14, z], "shaft"); }
  fx("headframe", [SX, 0, 20], "surface"); fx("sheave", [sheaves[1].x, sheaves[1].y, sheaves[1].z], "surface"); fx("winderHouse", [-50, 0, 8], "surface");
  fx("fan", [SX - 16, D.yReturn, 2.3], "surface"); fx("evase", [SX - 24.5, D.yReturn, 12], "surface"); fx("stockpile", [30, -9, 5], "surface"); fx("conveyor", [14, -4.5, 11.5], "surface");
  fx("bin", [SX + 4, -1.6, 12], "surface"); fx("explosionDoors", [SX, D.yReturn, 1.6], "surface");
  fx("shaftOpening", [SX, 0, F + 1], "pitbottom"); fx("skipPocket", [2.6, -1.6, F - 3], "pitbottom"); fx("beltDrive", [7.5, -1.65, F + 0.7], "pitbottom");
  fx("coalFace", [400, 0, F + 1.6], "face");
  // everything's world position and blockage, for the solver and the later stages
  function applyBlock() { L.clearBlock(); for (const [c] of cellUsers) refresh(c); }
  const vehicles = items.filter((it) => it.vehicle);
  return { items, byId, vehicles, breakables, fixtures, place, unblock, breakItem, applyBlock, cellsOf, movDrag, setFree, beltY: BY, beltX: [X0, X1], skipX, skipY, zLoad, zDump, sheaves, area };
}

// ---------------- 2. the alive mine: the local duty cycle ----------------
// Each machine has a list of phases [name, seconds]. Locally they loop on their own clocks. setPhase(machine, name) jumps a
// machine to a phase and holds it there (driven); free(machine) hands it back to the local loop. Everything that moves keeps
// its Part's transform (and so the blockage table) up to date as it goes.
function makeAlive(L, P) {
  const D = L.dims, F = D.floor, R = MINE_RUN;
  const CYC = {
    // the miner sumps and shears "in well under a minute" (Penn State course notes, cited): 45 s a cycle
    miner: [["sump", 10], ["shear", 25], ["back", 4], ["raise", 6]],
    // a car loads until it is full (the time here is only nominal), runs 16.5 m to the feeder at 1.5 m/s, dumps in 40 s,
    // runs round to the cut-through, waits there for the other car to leave the miner, and runs in (ours)
    car: [["load", 1e9], ["out", 11], ["dump", 40], ["in", 12], ["wait", 1], ["go", 12]],
    // a row of bolts: drill, set the bolt, lower, tram a metre (ours, about 1.5 min a row)
    bolter: [["drill", 40], ["bolt", 20], ["lower", 10], ["tram", 15]],
    winder: [["load", R.windDwell], ["wind", 0], ["load2", R.windDwell], ["wind2", 0]],
    supply: [["park", 40], ["out", 12], ["stop", 15], ["back", 12]],
  };
  // the wind: trapezoidal speed, vmax and acceleration from MINE_RUN, over the skip's whole travel
  const travel = P.zDump - P.zLoad, tAcc = R.skipVmax / R.skipAcc, dAcc = 0.5 * R.skipAcc * tAcc * tAcc;
  const tWind = dAcc * 2 < travel ? 2 * tAcc + (travel - 2 * dAcc) / R.skipVmax : 2 * Math.sqrt(travel / R.skipAcc);
  CYC.winder[1][1] = tWind; CYC.winder[3][1] = tWind;
  const windDist = (t) => { if (dAcc * 2 >= travel) { const th = tWind / 2; return t < th ? 0.5 * R.skipAcc * t * t : travel - 0.5 * R.skipAcc * (tWind - t) * (tWind - t); } if (t < tAcc) return 0.5 * R.skipAcc * t * t; if (t > tWind - tAcc) { const r = tWind - t; return travel - 0.5 * R.skipAcc * r * r; } return dAcc + R.skipVmax * (t - tAcc); };
  const windSpeed = (t) => (t <= 0 || t >= tWind ? 0 : Math.min(R.skipVmax, R.skipAcc * t, R.skipAcc * (tWind - t)));
  const mk = (cyc, k, t0) => ({ cyc, k, t: t0 || 0, driven: false });
  const st = {
    t: 0,
    miner: Object.assign(mk(CYC.miner, 0), { drum: 0, gather: 0, sump: 0, a: MINER_G.aTop, cutting: 1, conv: 0, power: 1 }),
    cars: [Object.assign(mk(CYC.car, 0), { id: "car1", load: 0, wheel: 0, reel: 0, h: 0 }), Object.assign(mk(CYC.car, 2, 5), { id: "car2", load: 1, wheel: 0, reel: 0, h: 0 })],
    bolter: Object.assign(mk(CYC.bolter, 0), { y0: -18, step: 0, head: 0, mast: 0 }),
    winder: Object.assign(mk(CYC.winder, 0), { d: 0, v: 0, sheave: 0, zA: P.zLoad, zB: P.zDump }),
    feeder: { store: 0, drum: 0, on: true, chain: 0 },
    belt: { speed: R.beltSpeed, off: 0, running: true },
    supply: Object.assign(mk(CYC.supply, 0, 20), { x0: 214.5, run: 25 }),
    fan: { rev: R.fanRev, ang: 0 },
    pocket: 9000, hoisted: 0, lit: true, beacon: 0,
  };
  // car 2 starts half a cycle on (it is dumping while car 1 loads)
  st.cars[1].k = 2; st.cars[1].t = 1;
  // the belt's coal: kg per slot of belt, slots fixed to the belt, 0.25 m apart, the top run from tail (s = 0) to head
  const DU = 0.25, BL = P.beltX[1] - P.beltX[0], NS = Math.ceil(BL / DU);
  st.belt.load = new Float32Array(NS); st.belt.du = DU; st.belt.len = BL;
  // the belt starts empty: what goes on it comes off the feeder, which runs only on what the shuttle cars bring it

  // the car paths: polylines with arcs, sampled into points; a car's pose is found by distance along them
  const arc = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
  const line = (p) => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, s, len: s[s.length - 1] }; };
  const G = CAR_G, cx5 = D.cuts[4];
  const PATH = {
    out: line([G.load, G.feed]),
    in: line([G.feed, [373.5, 0]].concat(arc(373.5, -6.5, 6.5, Math.PI / 2, 0, 10).slice(1), [[cx5, G.bay[1]]])),
    go: line([[cx5, G.bay[1]], [cx5, -6]].concat(arc(386, -6, 6, Math.PI, Math.PI / 2, 10).slice(1), [G.load])),
  };
  function along(path, s) {
    s = Math.min(path.len, Math.max(0, s));
    let i = 1; while (i < path.p.length - 1 && path.s[i] < s) i++;
    const a = path.p[i - 1], b = path.p[i], f = (s - path.s[i - 1]) / Math.max(1e-9, path.s[i] - path.s[i - 1]);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0])];
  }
  // a machine's phase clock: advance, and roll on to the next phase unless driven
  function tick(m, dt) {
    if (m.hold) return false; // held by the shift: its clock stands still where it is
    m.t += dt;
    const dur = m.cyc[m.k][1];
    if (m.t >= dur && !m.driven) { m.t -= dur; m.k = (m.k + 1) % m.cyc.length; return true; }
    return false;
  }
  const phase = (m) => m.cyc[m.k][0], prog = (m) => Math.min(1, m.t / m.cyc[m.k][1]);
  // the machines by name: miner, car1, car2, bolter, winder, supply
  const machine = (name) => { const m = name === "car1" ? st.cars[0] : name === "car2" ? st.cars[1] : st[name]; return m && m.cyc ? m : null; };
  function setPhase(name, ph) {
    const m = machine(name); if (!m) return false;
    const k = m.cyc.findIndex((c) => c[0] === ph); if (k < 0) return false;
    m.k = k; m.t = 0; m.driven = true; return true;
  }
  // cue: move a machine's clock without taking it over (the demo uses it to time a shot); a driven machine is left alone
  // the skip at the bottom takes its load from the pocket as it sets off (a full one, unless a cue sends it early)
  function skipTake() { const take = Math.min(MINE_SPEC.skip.payload, st.pocket); st.pocket -= take; st.hoisted += take; return take; }
  function cue(name, ph, t) {
    const m = machine(name); if (!m || m.driven) return false; const k = m.cyc.findIndex((c) => c[0] === ph); if (k < 0) return false;
    // cueing the winder into a wind: the skip setting off from the bottom takes what the pocket has, as it would anyway
    if (m === st.winder && (ph === "wind" || ph === "wind2") && phase(m) !== ph) skipTake();
    m.k = k; m.t = t || 0; return true;
  }
  function free(name) { const m = machine(name); if (m) { m.driven = false; m.t = Math.min(m.t, m.cyc[m.k][1]); } }
  // hold: the shift stops a machine's clock where it is (power off, or waiting its turn) without moving it; hold(name, false) lets it go on
  function hold(name, on) { const m = machine(name); if (!m) return false; m.hold = !!on; return true; }
  // release: a later stage takes over an item's transform (a vehicle thrown by the blast). The duty cycle stops placing it, so
  // it stays wherever P.place puts it; reclaim gives it back. Ids as in P.byId: miner, car1, car2, bolter, supply, skipA, skipB
  function release(id) { const it = P.byId[id]; if (!it) return false; it.free = true; return true; }
  function reclaim(id) { const it = P.byId[id]; if (!it) return false; it.free = false; return true; }
  const put = (id, m) => { const it = P.byId[id]; if (!it.free) P.place(it, m); };

  function step(dt) {
    st.t += dt;
    // ---- the miner: sump in at the roof, shear down, back off, raise the boom. It works only with a car spotted under it
    // to load (it waits for the car change), with power, and not while it stands for the cut to be bolted ----
    const M = st.miner, under = st.cars.find((C) => phase(C) === "load" && C.t >= R.spot && C.load < 1);
    if (M.stand > 0) M.stand = Math.max(0, M.stand - dt);
    // the on-board bolting rigs: during a stand they drill (30 s), set the bolt (10 s), lower (10 s) and move along (10 s), two
    // bolts a minute; otherwise they fold down (ours, as on a bolter miner)
    if (M.stand > 0 && M.power > 0) {
      M.rigT = ((M.rigT || 0) + dt) % 60; const rt = M.rigT;
      M.rig = rt < 30 ? rt / 30 : rt < 40 ? 1 : rt < 50 ? 1 - (rt - 40) / 10 : 0;
      M.rigSpin = (M.rigSpin || 0) + (rt < 30 ? dt * 2 * Math.PI * 3 : 0);
    } else { M.rig = Math.max(0, (M.rig || 0) - dt / 3); M.rigT = 0; }
    M.working = !!under && M.power > 0 && !M.hold && !M.stand && !M.driven;
    if (M.working || M.driven) tick(M, dt);
    const u = ease(prog(M)), ph = phase(M), G2 = MINER_G;
    if (ph === "sump") { M.sump = G2.sump * u; M.a = G2.aTop; }
    else if (ph === "shear") { M.sump = G2.sump; M.a = G2.aTop + (G2.aLow - G2.aTop) * u; }
    else if (ph === "back") { M.sump = G2.sump * (1 - u); M.a = G2.aLow; }
    else { M.sump = 0; M.a = G2.aLow + (G2.aTop - G2.aLow) * u; }
    // power: 1 while the miner is energised; the shift cuts it when the methane monitor trips (drum, arms and conveyor stop)
    // cutting: 1 while it cuts (sump and shear), 0.25 while it repositions, 0 while it waits or has no power
    const run = M.working ? 1 : 0;
    M.cutting = (ph === "sump" || ph === "shear" ? 1 : 0.25) * run;
    M.drum += dt * 2 * Math.PI * 0.9 * (st.lit ? 1 : 0) * run; M.gather += dt * 2 * Math.PI * 0.5 * run; M.conv += dt * 2.2 * M.cutting;
    // the miner's conveyor fills the car under it at the loading rate while it works; a full car leaves, and after every few
    // cars the miner stands while the cut is bolted
    if (under && M.working) {
      under.load = Math.min(1, under.load + (dt * R.loadRate) / MINE_SPEC.shuttle.payload);
      if (under.load >= 1) { under.k = 1; under.t = 0; M.cars = (M.cars || 0) + 1; if (M.cars % R.cutCars === 0) M.stand = R.stand; }
    }
    put("miner", xPose(G2.x0 + M.sump, 0, F, 0));
    // ---- the shuttle cars ----
    for (const C of st.cars) {
      // a car waits in the cut-through until the other one has left the miner (they never meet at the loading point)
      const o = st.cars[0] === C ? st.cars[1] : st.cars[0], op = phase(o);
      if (phase(C) === "load") C.t += C.hold ? 0 : dt; // loading: the clock only counts the spotting; the load ends it
      else if (!(phase(C) === "wait" && (op === "load" || op === "go") && C.t + dt >= C.cyc[C.k][1])) tick(C, dt);
      const cp = phase(C), cu = prog(C);
      let pose, moving = 0;
      // a shuttle car drives either way (it never turns round), so its heading is whichever of the path's two directions is nearer the last one
      if (cp === "load") { pose = [G.load[0], G.load[1], C.h]; }
      else if (cp === "out") { pose = along(PATH.out, PATH.out.len * ease(cu)); moving = 1; C.load = 1; }
      else if (cp === "dump") { pose = [G.feed[0], G.feed[1], C.h]; const was = C.load; C.load = Math.max(0, 1 - cu); st.feeder.store += (was - C.load) * MINE_SPEC.shuttle.payload; }
      else if (cp === "in") { pose = along(PATH.in, PATH.in.len * ease(cu)); moving = 1; C.load = 0; }
      else if (cp === "wait") { pose = [G.bay[0], G.bay[1], C.h]; }
      else { pose = along(PATH.go, PATH.go.len * ease(cu)); moving = 1; }
      if (moving) { let h = pose[2]; const d = (a) => Math.abs(Math.atan2(Math.sin(a - C.h), Math.cos(a - C.h))); if (d(h + Math.PI) < d(h)) h += Math.PI; pose[2] = h; C.h = h; }
      if (moving) { const sp = (cp === "out" ? PATH.out.len : cp === "in" ? PATH.in.len : PATH.go.len) / C.cyc[C.k][1]; C.wheel += dt * sp * 1.5 / 0.6; C.reel += dt * sp * 0.5; }
      C.pose = pose;
      put(C.id, xPose(pose[0], pose[1], F, pose[2]));
    }
    // ---- the bolter: drill, set the bolt, lower, tram a metre, four rows then back ----
    const B = st.bolter;
    if (tick(B, dt) && B.k === 0) { B.step = (B.step + 1) % 4; }
    const bp = phase(B), bu = prog(B);
    B.mast = bp === "drill" ? ease(bu) : bp === "bolt" ? 1 : bp === "lower" ? 1 - ease(bu) : 0;
    B.head += dt * (bp === "drill" ? 2 * Math.PI * 3 : 0);
    const by = B.y0 - B.step - (bp === "tram" ? (B.step === 3 ? -3 * ease(bu) : ease(bu)) : 0);
    put("bolter", xPose(D.cuts[4], by, F, -Math.PI / 2));
    // ---- the supply vehicle: parked, then runs 25 m inbye, stops, and backs down to its spot again ----
    const Sv = st.supply; tick(Sv, dt);
    const sp2 = phase(Sv), su = ease(prog(Sv)), sx = Sv.x0 + Sv.run * (sp2 === "out" ? su : sp2 === "stop" ? 1 : sp2 === "back" ? 1 - su : 0);
    put("supply", xPose(sx, 1.05, F, 0));
    // ---- the feeder meters coal onto the belt; the belt carries it to pit bottom ----
    const Fd = st.feeder, Bt = st.belt;
    const rate = Bt.running && Fd.store > 0 ? R.feederRate : 0; // kg/s
    Fd.on = rate > 0; Fd.drum += dt * (Fd.on ? 2 * Math.PI * 1.1 : 0); Fd.chain += dt * (Fd.on ? 0.6 : 0);
    const ds = Bt.running ? Bt.speed * dt : 0;
    if (ds > 0) {
      const NSl = Bt.load.length, before = Bt.off;
      Bt.off += ds;
      // slots that passed the head drop into the pocket; slots that came round to the tail are loaded by the feeder
      const k0 = Math.floor(before / DU), k1 = Math.floor(Bt.off / DU);
      for (let k = k0; k < k1; k++) {
        const j = (((-k - 1) % NSl) + NSl) % NSl; // the slot that has just gone over the head drum and come round to the tail
        st.pocket += Bt.load[j];
        const add = Math.min(Fd.store, (rate * DU) / Bt.speed);
        Bt.load[j] = add; Fd.store -= add;
      }
    }
    // ---- the winder: two skips in balance. The one at the top tips as it arrives; the one at the bottom waits until the
    // pocket holds a full skip's load, takes it, and then they wind ----
    const W = st.winder, wp0 = phase(W), loading = wp0 === "load" || wp0 === "load2";
    const waitCoal = loading && !W.driven && W.t + dt >= W.cyc[W.k][1] && st.pocket < MINE_SPEC.skip.payload;
    const rolled = waitCoal ? false : tick(W, dt), wp = phase(W);
    if (rolled && (wp === "wind" || wp === "wind2")) skipTake();
    const up = wp === "wind" ? windDist(W.t) : wp === "load2" ? travel : wp === "wind2" ? travel - windDist(W.t) : 0;
    W.v = wp === "wind" ? windSpeed(W.t) : wp === "wind2" ? -windSpeed(W.t) : 0;
    W.sheave += (W.v * dt) / 2.4; W.d = up;
    W.zA = P.zLoad + up; W.zB = P.zDump - up;
    put("skipA", xT(P.skipX[0], P.skipY, W.zA)); put("skipB", xT(P.skipX[1], P.skipY, W.zB));
    // ---- the fan and the beacons ----
    st.fan.ang += dt * 2 * Math.PI * st.fan.rev;
    st.beacon += dt * 2 * Math.PI * 1.2;
  }
  step(0);
  return { st, step, setPhase, free, hold, cue, release, reclaim, machine, phase, prog, CYC, PATH, tWind, travel };
}

// ---------------- 3. the meshes ----------------
// colours: machines in distinct paints so they read apart; nothing branded
const MC = {
  miner: "#d6a12a", minerDark: "#8c6a1e", steel: "#7d848b", dark: "#2c2d31", rubber: "#1b1c1f", picks: "#3a3b40", track: "#26272a",
  car: "#b9462b", carIn: "#3a3634", bolter: "#2f6aa8", mast: "#c3c6c9", canopy: "#e2b52a", supply: "#4f7a55", stripe: "#e06a1c",
  feeder: "#6b7178", guard: "#e0b329", galv: "#a4aaa9", belt: "#18181b", coal: "#202024", coalHi: "#34343a",
  lamp: "#fff1d8", carrier: "#2d6f8f", lampBody: "#3b3e42", cable: "#121214", cableHV: "#c8641e", vent: "#c49f2c", mesh: "#7f8689",
  block: "#aaa497", door: "#4f5d68", refuge: "#2f7a4b", skip: "#d6cfb8", rope: "#33353a", cage: "#b9bec2", glass: "#8a7550",
};
const LIT = (k) => ({ mat: "plastic", bevel: 0, emit: ["#ffe2b0", k || 0.9] });
function mineModels(K) {
  const { box, prism, cyl, circle, lathe, tube, sphere, mesh } = K;
  const P0 = { mat: "paint" }, ST = { mat: "steel", bevel: 0 }, B0 = { bevel: 0 };
  const rollY = (x, z, r, y0, y1, col, n, o) => prism(circle(x, z, r, n || 10), "y", y0, y1, col, Object.assign({ mat: "steel", bevel: 0 }, o || {}));
  const rollX = (y, z, r, x0, x1, col, n, o) => prism(circle(y, z, r, n || 10), "x", x0, x1, col, Object.assign({ mat: "steel", bevel: 0 }, o || {}));
  const wheel = (x, y, r, w) => [rollY(x, r, r, y - w / 2, y + w / 2, MC.rubber, 14, { mat: "rubber" }), rollY(x, r, r * 0.55, y - w / 2 - 0.02, y + w / 2 + 0.02, MC.steel, 10)];
  const lamp = (x, y, z, s) => box(Math.min(x - 0.08 * s, x + 0.02 * s), Math.max(x - 0.08 * s, x + 0.02 * s), y - 0.12, y + 0.12, z - 0.08, z + 0.08, MC.lamp, LIT(0.55));

  // ---- continuous miner (the body; the boom and drum, the gathering arms and the conveyor coal move separately) ----
  function miner() {
    const o = [], G = MINER_G;
    for (const s of [-1, 1]) {
      o.push(box(-3.3, 2.5, s * 0.95, s * 1.62, 0.02, 0.72, MC.track, { mat: "rubber", bevel: 0.08 }));
      for (let x = -3.1; x < 2.4; x += 0.55) o.push(box(x, x + 0.3, s > 0 ? 1.6 : -1.66, s > 0 ? 1.66 : -1.6, 0.05, 0.69, MC.dark, B0));
    }
    o.push(box(-3.6, 2.9, -1.5, 1.5, 0.35, 1.5, MC.miner, P0));
    o.push(box(-3.6, -1.2, -0.62, 0.62, 1.5, 1.62, MC.dark, B0)); // the conveyor trough through the body
    o.push(box(-2.0, 1.6, -1.5, -0.62, 1.5, 2.0, MC.miner, P0)); // dust scrubber
    o.push(tube([[1.4, -1.06, 2.0], [1.4, -1.06, 2.35], [2.3, -1.06, 2.35]], 0.18, MC.minerDark, { seg: 8 }));
    o.push(box(-3.45, -2.1, 0.62, 1.5, 1.5, 2.3, MC.minerDark, P0)); // the control station
    o.push(box(-3.48, -3.43, 0.75, 1.4, 1.65, 2.15, MC.glass, LIT(0.85)));
    o.push(box(-2.2, -2.14, 0.75, 1.4, 1.65, 2.15, MC.glass, LIT(0.6)));
    o.push(box(-0.6, 0.1, 0.62, 1.5, 1.5, 1.85, MC.dark, B0)); // pump and motor housing
    o.push(box(2.3, 2.9, -1.45, -0.95, 1.5, 1.7, MC.steel, ST), box(2.3, 2.9, 0.95, 1.45, 1.5, 1.7, MC.steel, ST));
    // the gathering apron: a wedge on the floor in front, under the drum
    o.push(prism([[2.6, 0.02], [5.05, 0.02], [5.05, 0.08], [2.6, 0.42]], "y", -1.65, 1.65, MC.miner, P0));
    // the tail conveyor boom, rising to drop coal into the shuttle car behind
    const tz0 = 1.5, tz1 = 2.15;
    o.push(prism([[-3.6, tz0 - 0.25], [G.tail, tz1 - 0.25], [G.tail, tz1], [-3.6, tz0]], "y", -0.6, 0.6, MC.minerDark, P0));
    for (const s of [-1, 1]) o.push(prism([[-3.6, tz0], [G.tail, tz1], [G.tail, tz1 + 0.22], [-3.6, tz0 + 0.22]], "y", s * 0.6 - (s > 0 ? 0.06 : 0), s * 0.6 + (s > 0 ? 0 : 0.06), MC.miner, P0));
    o.push(box(-3.6, G.tail, -0.5, 0.5, 0, 0.02, MC.dark, B0)); // shadow pad, so the boom doesn't float
    o.push(lamp(-3.62, 1.3, 1.25, 1), lamp(-3.62, -1.3, 1.25, 1), lamp(2.95, 1.3, 1.3, 1), lamp(2.95, -1.3, 1.3, 1));
    // a methane monitor head on the machine, with its green light
    o.push(box(1.7, 1.95, 1.1, 1.35, 1.6, 1.85, "#e8e4da", P0), box(1.94, 1.97, 1.17, 1.28, 1.7, 1.78, "#41d36a", LIT(1)));
    return o;
  }
  // the boom with the drum, drawn in a frame with its origin on the pivot and x along the boom
  function minerBoom() {
    const G = MINER_G, o = [];
    for (const s of [-1, 1]) o.push(box(-0.3, G.boom, s * 0.7 - 0.22, s * 0.7 + 0.22, -0.3, 0.3, MC.miner, P0));
    o.push(box(-0.2, 0.6, -0.92, 0.92, -0.38, 0.38, MC.minerDark, P0));
    return o;
  }
  function minerDrum() {
    const G = MINER_G, o = [];
    o.push(rollY(0, 0, G.drumR, -G.drumW / 2, -0.55, MC.steel, 18), rollY(0, 0, G.drumR, 0.55, G.drumW / 2, MC.steel, 18), rollY(0, 0, G.drumR * 0.8, -0.55, 0.55, MC.dark, 14));
    // picks in two helices (they show the drum turning)
    for (const s of [-1, 1]) for (let k = 0; k < 14; k++) {
      const y = s * (0.62 + k * 0.075), a = k * 0.62 + (s > 0 ? 0 : Math.PI), c = Math.cos(a), sn = Math.sin(a);
      o.push(tube([[c * G.drumR * 0.95, y, sn * G.drumR * 0.95], [c * G.pickR, y, sn * G.pickR]], 0.045, MC.picks, { seg: 4 }));
      const a2 = a + Math.PI;
      o.push(tube([[Math.cos(a2) * G.drumR * 0.95, y, Math.sin(a2) * G.drumR * 0.95], [Math.cos(a2) * G.pickR, y, Math.sin(a2) * G.pickR]], 0.045, MC.picks, { seg: 4 }));
    }
    for (const y of [-G.drumW / 2, G.drumW / 2]) o.push(rollY(0, 0, G.drumR + 0.05, y - (y > 0 ? 0.06 : 0), y + (y > 0 ? 0 : 0.06), MC.minerDark, 18));
    return o;
  }
  // one gathering arm (a crab arm on a turning disc), origin at its disc centre
  function gatherArm() { return [cyl(0, 0, 0.42, 0, 0.06, MC.minerDark, 12, B0), box(-0.06, 0.62, -0.08, 0.08, 0.05, 0.16, MC.steel, ST)]; }

  // ---- shuttle car: a tub on four wheels with a chain conveyor floor, a cab on the side and a cable reel ----
  function shuttle() {
    const o = [], S = MINE_SPEC.shuttle, hl = S.L / 2, hw = S.W / 2;
    for (const x of [-hl + 1.1, hl - 1.1]) for (const s of [-1, 1]) o.push(...wheelSet(x, s * (hw - 0.3)));
    o.push(box(-hl + 0.3, hl - 0.3, -hw + 0.62, hw - 0.62, 0.35, 0.9, MC.dark, B0)); // chassis
    // the tub: low sides along the middle, open over the conveyor; the ends dip to the discharge and loading lips
    const rim = 1.45;
    for (const s of [-1, 1]) o.push(prism([[-hl, 0.6], [hl, 0.6], [hl, 1.05], [hl - 1.8, rim], [-hl + 1.8, rim], [-hl, 1.05]], "y", s > 0 ? hw - 0.12 : -hw, s > 0 ? hw : -hw + 0.12, MC.car, P0));
    o.push(box(-hl, hl, -hw + 0.12, hw - 0.12, 0.6, 0.72, MC.carIn, B0));
    for (let x = -hl + 0.4; x < hl - 0.2; x += 0.6) o.push(box(x, x + 0.08, -hw + 0.2, hw - 0.2, 0.72, 0.76, MC.steel, ST)); // conveyor flights
    // the operator's cab on the side, low, with its lit window
    o.push(box(-1.0, 1.0, hw, hw + 0.05, 0.6, 1.4, MC.car, P0));
    o.push(box(-0.9, 0.9, hw - 0.9, hw - 0.12, 1.3, 1.55, MC.carIn, P0), box(-0.8, 0.8, hw - 0.14, hw - 0.1, 1.05, 1.3, MC.glass, LIT(0.8)));
    o.push(box(-1.1, 1.1, hw - 1.0, hw - 0.05, 1.55, 1.62, MC.canopy, P0));
    // the cable reel's cradle on the other side (the reel turns: drawn by the page)
    o.push(box(-0.8, 0.8, -hw + 0.12, -hw + 0.95, 0.9, 1.0, MC.dark, B0));
    o.push(lamp(hl + 0.02, hw - 0.4, 1.1, 1), lamp(hl + 0.02, -hw + 0.4, 1.1, 1), lamp(-hl - 0.02 + 0.1, hw - 0.4, 1.1, -1), lamp(-hl + 0.08, -hw + 0.4, 1.1, -1));
    return o;
  }
  function wheelSet(x, y) { return [rollY(x, 0.6, 0.6, y - 0.28, y + 0.28, MC.rubber, 14, { mat: "rubber" })]; }
  // a wheel's hub cross (it shows the wheel turning), centred on the axle, for either side
  function carHub() { return [box(-0.36, 0.36, -0.03, 0.03, -0.04, 0.04, MC.steel, ST), box(-0.04, 0.04, -0.03, 0.03, -0.36, 0.36, MC.steel, ST)]; }
  const CAR_WHEELS = (() => { const S = MINE_SPEC.shuttle, hl = S.L / 2, hw = S.W / 2, o = []; for (const x of [-hl + 1.1, hl - 1.1]) for (const s of [-1, 1]) o.push([x, s * (hw - 0.3) + s * 0.3, 0.6]); return o; })();
  // the cable reel: a drum on a y axis, centred on the axle, with a band of cable so it shows turning
  function carReel() { return [rollY(0, 0, 0.62, -0.35, 0.35, "#c9c9c4", 16), rollY(0, 0, 0.66, -0.39, -0.33, MC.dark, 16), rollY(0, 0, 0.66, 0.33, 0.39, MC.dark, 16), box(-0.06, 0.06, -0.33, 0.33, 0.55, 0.66, MC.rope, B0)]; }
  // the coal heap in the tub, height 1 (scaled by the load)
  function heap() {
    const hl = MINE_SPEC.shuttle.L / 2 - 0.3, hw = MINE_SPEC.shuttle.W / 2 - 0.15;
    const o = [prism([[-hl, 0], [-hl + 1.4, 0.75], [hl - 1.4, 0.75], [hl, 0], [hl, -0.01], [-hl, -0.01]], "y", -hw, hw, MC.coal, { mat: "satin", bevel: 0 })];
    for (let k = 0; k < 22; k++) { const x = -hl + 1.2 + hashN(k, 1) * (2 * hl - 2.4), y = (hashN(k, 2) - 0.5) * 2 * (hw - 0.3); o.push(box(x - 0.16, x + 0.16, y - 0.14, y + 0.14, 0.62, 0.86 + hashN(k, 3) * 0.12, k % 3 ? MC.coal : MC.coalHi, { mat: "satin", bevel: 0 })); }
    return o;
  }

  // ---- roof bolter: crawler chassis, a canopy that presses the roof, two drill masts at the front ----
  function bolter() {
    const o = [], S = MINE_SPEC.bolter, hl = S.L / 2, hw = S.W / 2;
    for (const s of [-1, 1]) o.push(box(-hl + 0.4, hl - 1.2, s * (hw - 0.55), s * hw, 0.02, 0.62, MC.track, { mat: "rubber", bevel: 0.08 }));
    o.push(box(-hl, hl - 1.0, -hw + 0.3, hw - 0.3, 0.4, 1.25, MC.bolter, P0));
    o.push(box(-hl - 0.05, -hl + 1.6, -hw + 0.4, hw - 0.4, 1.25, 1.7, MC.bolter, P0)); // power pack
    o.push(box(-hl + 0.3, -hl + 1.4, -0.5, 0.5, 1.7, 1.85, MC.dark, B0));
    // the two operator decks at the front corners, each with a lit control panel
    for (const s of [-1, 1]) {
      o.push(box(hl - 1.6, hl, s > 0 ? hw - 1.05 : -hw, s > 0 ? hw : -hw + 1.05, 0.55, 0.65, MC.steel, ST));
      o.push(box(hl - 1.55, hl - 1.25, s > 0 ? hw - 0.95 : -hw + 0.1, s > 0 ? hw - 0.1 : -hw + 0.95, 0.65, 1.55, MC.bolter, P0));
      o.push(box(hl - 1.27, hl - 1.22, s > 0 ? hw - 0.85 : -hw + 0.2, s > 0 ? hw - 0.2 : -hw + 0.85, 1.15, 1.45, MC.glass, LIT(0.75)));
      // mast frame: two posts from the deck to the canopy
      for (const dy of [-0.18, 0.18]) o.push(box(hl - 0.5, hl - 0.38, s * 1.0 + dy - 0.06, s * 1.0 + dy + 0.06, 0.65, 2.95, MC.mast, ST));
    }
    // the temporary roof support: a canopy beam pressed to the roof on two rams
    o.push(box(hl - 0.95, hl - 0.15, -hw + 0.1, hw - 0.1, 3.0, 3.17, MC.canopy, P0));
    for (const s of [-1, 1]) o.push(cyl(hl - 0.55, s * 0.45, 0.09, 1.25, 3.0, MC.mast, 8, ST));
    o.push(lamp(hl + 0.02, 0.2, 1.0, 1), lamp(hl + 0.02, -0.2, 1.0, 1), lamp(-hl - 0.02 + 0.1, 0.9, 1.4, -1));
    return o;
  }
  // a drill head with its steel (in the mast's frame: origin at the deck, z up; the steel is drawn from the head up)
  function drillHead() { return [box(-0.2, 0.2, -0.24, 0.24, 0, 0.32, MC.dark, B0), cyl(0, 0, 0.12, 0.32, 0.44, MC.steel, 8, ST)]; }
  function drillSteel() { return [cyl(0, 0, 0.025, 0, 1, "#cfd3d6", 6, ST)]; }

  // ---- supply vehicle: a low diesel carrier with a cab and a deck of roof bolts, mesh and stone dust bags ----
  function supply() {
    const o = [], S = MINE_SPEC.supply, hl = S.L / 2, hw = S.W / 2;
    for (const x of [-hl + 0.9, hl - 0.9]) for (const s of [-1, 1]) o.push(rollY(x, 0.45, 0.45, s * (hw - 0.25) - 0.18, s * (hw - 0.25) + 0.18, MC.rubber, 12, { mat: "rubber" }));
    o.push(box(-hl, hl, -hw + 0.1, hw - 0.1, 0.4, 0.85, MC.supply, P0));
    o.push(box(-hl, hl, -hw + 0.1, hw - 0.1, 0.62, 0.7, MC.stripe, { mat: "paint", bevel: 0 }));
    o.push(box(hl - 1.7, hl - 0.1, -hw + 0.15, hw - 0.15, 0.85, 1.75, MC.supply, P0)); // cab
    o.push(box(hl - 0.12, hl - 0.08, -hw + 0.3, hw - 0.3, 1.15, 1.6, MC.glass, LIT(0.4)));
    o.push(box(hl - 1.6, hl - 0.3, hw - 0.17, hw - 0.13, 1.15, 1.6, MC.glass, LIT(0.35)));
    // the load: a pallet of stone dust bags, a stack of mesh sheets, a bundle of bolts
    o.push(box(-hl + 0.2, -hl + 1.5, -hw + 0.2, hw - 0.2, 0.85, 0.95, "#8a6a44", { mat: "matte", bevel: 0 }));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) o.push(box(-hl + 0.25 + i * 0.42, -hl + 0.62 + i * 0.42, -hw + 0.25 + j * 0.85, -hw + 1.0 + j * 0.85, 0.95, 1.35, "#e9e5dc", { mat: "matte", bevel: 0.04 }));
    o.push(box(-hl + 1.7, hl - 1.9, -hw + 0.2, hw - 0.2, 0.85, 1.05, MC.mesh, { mat: "steel", bevel: 0 }));
    o.push(box(-hl + 1.9, hl - 2.1, -0.4, 0.4, 1.05, 1.25, "#5d6166", ST));
    o.push(cyl(hl - 0.9, 0, 0.1, 1.75, 1.83, MC.dark, 8, B0));
    o.push(box(hl - 0.02, hl + 0.02, 0.55, 0.85, 0.72, 0.84, "#d8d2c4", { mat: "plastic", bevel: 0 }), box(hl - 0.02, hl + 0.02, -0.85, -0.55, 0.72, 0.84, "#d8d2c4", { mat: "plastic", bevel: 0 }));
    return o;
  }
  function carrier() { // a personnel carrier: a long low chassis, a crew cab with seats under a canopy, headlights at both ends
    const o = [], S = MINE_SPEC.carrier, hl = S.L / 2, hw = S.W / 2;
    for (const x of [-hl + 1.0, hl - 1.0]) for (const s of [-1, 1]) o.push(rollY(x, 0.48, 0.48, s * (hw - 0.25) - 0.19, s * (hw - 0.25) + 0.19, MC.rubber, 12, { mat: "rubber" }));
    o.push(box(-hl, hl, -hw + 0.1, hw - 0.1, 0.42, 0.9, MC.carrier, P0));
    o.push(box(-hl, hl, -hw + 0.1, hw - 0.1, 0.66, 0.74, MC.stripe, { mat: "paint", bevel: 0 }));
    o.push(box(hl - 1.5, hl - 0.1, -hw + 0.15, hw - 0.15, 0.9, 1.9, MC.carrier, P0)); // driver's cab, at the front
    o.push(box(hl - 0.12, hl - 0.08, -hw + 0.3, hw - 0.3, 1.25, 1.75, MC.glass, LIT(0.4)));
    // the crew compartment: bench seats facing out, under a steel canopy on posts
    for (const s of [-1, 1]) o.push(box(-hl + 0.4, hl - 1.8, s * 0.15 - 0.25, s * 0.15 + 0.25, 0.9, 1.35, "#3c4248", { mat: "matte", bevel: 0.03 }));
    for (const x of [-hl + 0.3, 0, hl - 1.7]) for (const s of [-1, 1]) o.push(box(x - 0.05, x + 0.05, s * (hw - 0.2) - 0.05, s * (hw - 0.2) + 0.05, 0.9, 1.95, "#3f454b", ST));
    o.push(box(-hl + 0.2, hl - 1.6, -hw + 0.1, hw - 0.1, 1.95, 2.05, MC.carrier, P0));
    // headlights, lit (it is parked with them on), and tail lights
    for (const y of [0.55, -0.55]) { o.push(box(hl - 0.02, hl + 0.03, y - 0.15, y + 0.15, 0.72, 0.86, "#fff3d6", LIT(1.4))); o.push(box(-hl - 0.03, -hl + 0.02, y - 0.12, y + 0.12, 0.72, 0.84, "#ff3b2a", { mat: "plastic", bevel: 0, emit: ["#ff2a1a", 1.0] })); }
    return o;
  }
  function beacon(on) { return [cyl(0, 0, 0.09, 0, 0.16, on ? "#ffb02a" : "#7a4a10", 10, on ? { mat: "plastic", bevel: 0, emit: ["#ffa21a", 1.4] } : { mat: "plastic", bevel: 0 })]; }

  // ---- feeder-breaker: a long steel hopper with a chain conveyor, the breaker drum across it, and a discharge boom ----
  function feeder() {
    const o = [], S = MINE_SPEC.feeder, hl = S.L / 2, hw = S.W / 2;
    for (const s of [-1, 1]) o.push(box(-hl + 1.5, hl - 0.2, s * (hw - 0.6), s * hw, 0.02, 0.55, MC.track, { mat: "rubber", bevel: 0.06 }));
    // the hopper at the inbye end (+x): flared sides the shuttle cars dump into
    for (const s of [-1, 1]) o.push(prism([[0.2, 0.5], [hl, 0.5], [hl, 1.55], [0.2, 1.1]], "y", s > 0 ? hw - 0.12 : -hw, s > 0 ? hw : -hw + 0.12, MC.feeder, P0));
    o.push(box(-hl + 1.4, hl, -hw + 0.12, hw - 0.12, 0.5, 0.62, MC.dark, B0));
    for (let x = -hl + 1.6; x < hl - 0.2; x += 0.55) o.push(box(x, x + 0.08, -hw + 0.3, hw - 0.3, 0.62, 0.66, MC.steel, ST));
    // the breaker housing over the middle
    for (const s of [-1, 1]) o.push(box(-1.6, 0.2, s > 0 ? hw - 0.15 : -hw, s > 0 ? hw : -hw + 0.15, 0.5, 1.85, MC.feeder, P0));
    o.push(box(-1.6, -1.35, -hw, hw, 1.6, 1.85, MC.guard, { mat: "paint", bevel: 0 }), box(-0.05, 0.2, -hw, hw, 1.6, 1.85, MC.guard, { mat: "paint", bevel: 0 }));
    // the discharge boom at the outbye end, over the belt tail (the feeder's frame is offset so this lands on the belt)
    o.push(prism([[-hl - 0.6, 1.05], [-1.6, 0.6], [-1.6, 0.9], [-hl - 0.6, 1.3]], "y", -1.05 - 0.55, -1.05 + 0.55, MC.feeder, P0));
    o.push(box(-hl + 0.6, -hl + 1.4, -hw + 0.3, hw - 0.3, 0.5, 1.05, MC.dark, B0)); // motor
    o.push(lamp(hl + 0.02, hw - 0.3, 1.2, 1), lamp(hl + 0.02, -hw + 0.3, 1.2, 1));
    return o;
  }
  function feederDrum() { const o = [rollY(0, 0, 0.42, -1.5, 1.5, MC.steel, 14)]; for (let k = 0; k < 16; k++) { const a = k * 1.3, y = -1.4 + (k * 2.8) / 15, c = Math.cos(a), s = Math.sin(a); o.push(tube([[c * 0.4, y, s * 0.4], [c * 0.6, y, s * 0.6]], 0.05, MC.picks, { seg: 4 })); } return o; }

  // ---- shaft conveyances ----
  function skip() {
    const S = MINE_SPEC.skip, hl = S.L / 2, hw = S.W / 2, o = [];
    o.push(box(-hl, hl, -hw, hw, 0.6, S.H - 1.2, MC.skip, { mat: "paint", bevel: 0.03 }));
    for (const z of [1.2, 3.6, 6.0, 7.6]) o.push(box(-hl - 0.04, hl + 0.04, -hw - 0.04, hw + 0.04, z, z + 0.18, "#6c6b66", ST));
    o.push(box(-hl + 0.1, hl - 0.1, -hw + 0.1, hw - 0.1, 0, 0.6, "#5e5d58", ST)); // the bottom door
    // the bridle: side straps up to the rope cappel
    for (const s of [-1, 1]) o.push(box(-hl - 0.06, hl + 0.06, s * hw - 0.05, s * hw + 0.05, S.H - 1.2, S.H - 0.35, "#6c6b66", ST));
    o.push(box(-hl, hl, -0.12, 0.12, S.H - 0.45, S.H - 0.3, "#6c6b66", ST), cyl(0, 0, 0.1, S.H - 0.3, S.H, MC.rope, 8, ST));
    return o;
  }
  function cage() {
    const S = MINE_SPEC.cage, hl = S.L / 2, hw = S.W / 2, o = [];
    o.push(box(-hl, hl, -hw, hw, 0, 0.15, "#6c7378", ST), box(-hl, hl, -hw, hw, S.H - 0.15, S.H, "#6c7378", ST));
    for (const x of [-hl, hl - 0.08]) for (const y of [-hw, hw - 0.08]) o.push(box(x, x + 0.08, y, y + 0.08, 0.15, S.H - 0.15, "#6c7378", ST));
    // mesh sides (the back and the far side; the landing ends open)
    const grid = (x0, x1, y0, y1) => { const out = []; for (let z = 0.4; z < S.H - 0.2; z += 0.3) out.push(box(x0, x1, y0, y1, z, z + 0.03, MC.cage, B0)); return out; };
    o.push(...grid(-hl, hl, -hw, -hw + 0.03), ...grid(-hl, hl, hw - 0.03, hw));
    for (let x = -hl + 0.3; x < hl; x += 0.3) for (const y of [-hw, hw - 0.03]) o.push(box(x, x + 0.03, y, y + 0.03, 0.15, S.H - 0.15, MC.cage, B0));
    o.push(box(-0.3, 0.3, -0.12, 0.12, S.H, S.H + 0.6, "#6c7378", ST), box(-0.2, 0.2, -0.2, 0.2, S.H - 0.25, S.H - 0.15, MC.lamp, LIT(0.9)));
    return o;
  }
  // ---- small moving things ----
  function lump(k) { // an irregular lump of coal, about 0.2 m across
    const pts = [], n = 6;
    const rr = (i) => 0.08 + 0.05 * hashN(k * 13 + i, 5);
    pts.push([0, 0, 0.11 + 0.03 * hashN(k, 9)], [0, 0, 0]);
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI + hashN(k, i) * 0.4, r = rr(i); pts.push([Math.cos(a) * r, Math.sin(a) * r, 0.04 + 0.03 * hashN(k, i + 20)]); }
    const idx = [];
    for (let i = 0; i < n; i++) { const a = 2 + i, b = 2 + ((i + 1) % n); idx.push(0, a, b, 1, b, a); }
    return [mesh(pts, idx, k % 4 ? MC.coal : MC.coalHi, { mat: "satin" })];
  }
  function beltMark() { return [box(-0.04, 0.04, -0.5, 0.5, 0, 0.012, "#5d5d62", B0)]; }
  function fanRotor() {
    const o = [lathe([[0, -0.9], [0.55, -0.7], [0.6, 0.3], [0, 0.45]], MC.dark, { axis: "x", seg: 16, mat: "steel" })];
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); o.push(mesh([[-0.25, c * 0.5 - s * 0.16, s * 0.5 + c * 0.16], [0.25, c * 0.5 + s * 0.16, s * 0.5 - c * 0.16], [0.2, c * 1.75 + s * 0.3, s * 1.75 - c * 0.3], [-0.2, c * 1.75 - s * 0.3, s * 1.75 + c * 0.3]], [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2], "#b8bdc1", { mat: "steel" })); }
    return o;
  }
  function sheave(r) {
    const o = [lathe([[r - 0.18, -0.12], [r, -0.16], [r, 0.16], [r - 0.18, 0.12], [r - 0.18, -0.12]], "#9aa2a8", { axis: "y", seg: 26, mat: "steel", closed: true })];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 2 * Math.PI; o.push(tube([[0, 0, 0], [Math.cos(a) * (r - 0.15), 0, Math.sin(a) * (r - 0.15)]], 0.07, "#7d848b", { seg: 5 })); }
    o.push(rollY(0, 0, 0.3, -0.25, 0.25, MC.dark, 10));
    return o;
  }
  return { miner, minerBoom, minerDrum, gatherArm, shuttle, carHub, CAR_WHEELS, carReel, heap, bolter, drillHead, drillSteel, supply, carrier, beacon, feeder, feederDrum, skip, cage, lump, beltMark, fanRotor, sheave };
}

// ---------------- the fixed dressing: the belt road, pit bottom, the face, the shaft furniture and the surface plant ----------------
// Returns pieces { bb, part, chunk }: the page groups them by chunk and caches each chunk's mesh. Breakables are built from
// P.breakables (skipping broken ones), so a later stage can mark one broken and rebuild its chunk: with only (a set of chunk
// names), just the breakables in those chunks (their chunks hold nothing else).
function mineDressing(K, L, P, only) {
  const { box, prism, cyl, circle, lathe, tube, mesh } = K;
  const D = L.dims, F = D.floor, TOP = F + D.roadH, HW = D.roadW / 2, SX = D.shaftX, SR = D.shaftR, YI = D.yIntake, YR = D.yReturn;
  const out = [], ST = { mat: "steel", bevel: 0 }, B0 = { bevel: 0 }, BY = P.beltY;
  const put = (chunk, parts) => { for (const part of [].concat(parts)) if (part) out.push({ chunk, part, bb: bbOf(part) }); };
  // a rough bounding box per part, for culling (generous: chunks are culled, not parts)
  function bbOf(p) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], g = (q) => { for (let i = 0; i < 3; i++) { if (q[i] < lo[i]) lo[i] = q[i]; if (q[i] > hi[i]) hi[i] = q[i]; } };
    if (p.ring) { for (const q of p.ring) for (const w of [p.w0, p.w1]) g(p.axis === "z" ? [q[0], q[1], w] : p.axis === "y" ? [q[0], w, q[1]] : [w, q[0], q[1]]); }
    else if (p.tube) for (const q of p.tube) g(q);
    else if (p.mesh) for (const q of p.mesh) g(q);
    else if (p.blob) for (const t of p.blob) for (let k = 0; k < 3; k++) g(t[k]);
    else if (p.lathe) { const c = p.c || [0, 0, 0], r = Math.max(...p.lathe.map((q) => q[0])), h0 = Math.min(...p.lathe.map((q) => q[1])), h1 = Math.max(...p.lathe.map((q) => q[1])); const ax = p.axis || "z"; g(ax === "z" ? [c[0] - r, c[1] - r, c[2] + h0] : ax === "x" ? [c[0] + h0, c[1] - r, c[2] - r] : [c[0] - r, c[1] + h0, c[2] - r]); g(ax === "z" ? [c[0] + r, c[1] + r, c[2] + h1] : ax === "x" ? [c[0] + h1, c[1] + r, c[2] + r] : [c[0] + r, c[1] + h1, c[2] + r]); }
    else if (p.sphere) { g([p.sphere[0] - p.r, p.sphere[1] - p.r, p.sphere[2] - p.r]); g([p.sphere[0] + p.r, p.sphere[1] + p.r, p.sphere[2] + p.r]); }
    return [lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]];
  }
  // a soft pool of light on the floor (alpha falls to nothing at the rim)
  const pool = (x, y, z, rx, ry, a) => { const t = [], n = 14; for (let i = 0; i < n; i++) { const a0 = (i / n) * 2 * Math.PI, a1 = ((i + 1) / n) * 2 * Math.PI; t.push([[x, y, z], [x + rx * Math.cos(a0), y + ry * Math.sin(a0), z], [x + rx * Math.cos(a1), y + ry * Math.sin(a1), z], a, 0, 0]); } return { blob: t, col: "#fff0d2" }; };
  // flat wire mesh on a vertical plane y = y0 (facing ±y), as thin strips: cheap, and it reads as weld mesh at this distance
  function wireMesh(x0, x1, y0, z0, z1, side, col) {
    const pts = [], idx = [], N = [], w = 0.022, q = (a, b, c, d) => { const k = pts.length; pts.push(a, b, c, d); for (let i = 0; i < 4; i++) N.push([0, side, 0]); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const y = y0 + side * 0.03;
    for (let x = x0 + 0.05; x <= x1; x += 0.2) q([x - w, y, z0], [x + w, y, z0], [x + w, y, z1], [x - w, y, z1]);
    for (let z = z0 + 0.05; z <= z1; z += 0.2) q([x0, y, z - w], [x1, y, z - w], [x1, y, z + w], [x0, y, z + w]);
    return mesh(pts, idx, col, { norm: N, mat: "steel" });
  }
  // ---- the breakables, each drawn from one builder per kind ----
  const BUILD = {
    beltBay(b) { // the stands and stringers for one 3 m bay, the belt itself, the return run
      const o = [], x0 = b.x0, x1 = b.x1, y0 = BY - 0.78, y1 = BY + 0.78;
      for (const y of [y0, y1]) { o.push(box(x0, x1, y - 0.05, y + 0.05, F + 0.55, F + 0.68, MC.galv, ST)); o.push(box(x0 + 0.05, x0 + 0.15, y - 0.05, y + 0.05, F, F + 0.68, MC.galv, ST)); }
      o.push(box(x0 + 0.05, x0 + 0.15, y0, y1, F + 0.08, F + 0.16, MC.galv, ST));
      // the belt's top run: a troughed strip (centre flat, wings at 35 degrees), and the flat return run underneath
      const c = 0.19, wy = 0.311, wz = 0.218, z0 = F + 0.92, t = 0.022;
      const ring = [[BY - c - wy, z0 + wz], [BY - c, z0], [BY + c, z0], [BY + c + wy, z0 + wz], [BY + c + wy, z0 + wz + t], [BY + c, z0 + t], [BY - c, z0 + t], [BY - c - wy, z0 + wz + t]];
      o.push(prism(ring, "x", x0, x1, MC.belt, { mat: "rubber", bevel: 0 }));
      o.push(box(x0, x1, BY - 0.52, BY + 0.52, F + 0.28, F + 0.3, MC.belt, { mat: "rubber", bevel: 0 }));
      return o;
    },
    rollers(b) { // a troughing set: centre roll, two wing rolls on a bent frame, and a return roll below
      const x = b.pos[0], o = [], z0 = F + 0.84, r = 0.065;
      o.push(prism(circle(x, z0, r, 8), "y", BY - 0.19, BY + 0.19, MC.galv, ST));
      for (const s of [-1, 1]) o.push(tube([[x, BY + s * 0.21, z0 + 0.012], [x, BY + s * 0.5, z0 + 0.215]], r, MC.galv, { seg: 6 }));
      o.push(box(x - 0.04, x + 0.04, BY - 0.62, BY + 0.62, F + 0.68, F + 0.76, "#7f8584", ST));
      o.push(prism(circle(x, F + 0.22, 0.055, 8), "y", BY - 0.55, BY + 0.55, MC.galv, ST));
      return o;
    },
    light(b) { // a rib-mounted LED fitting, its lens lit, a soft pool on the floor below
      const [x, y, z] = b.pos, s = y < 0 ? 1 : -1, o = [];
      o.push(box(x - 0.6, x + 0.6, y - 0.12 * s, y + 0.06 * s, z - 0.07, z + 0.07, MC.lampBody, { mat: "plastic", bevel: 0 }));
      o.push(box(x - 0.55, x + 0.55, y + 0.06 * s, y + 0.08 * s, z - 0.05, z + 0.04, MC.lamp, LIT(1.25)));
      o.push(pool(x, y + s * 2.0, F + 0.02, 3.2, 2.3, 0.2));
      return o;
    },
    cable(b) { // three cables sagging between hooks every 2 m, and the hooks
      const o = [], [, y] = b.pos, z = b.pos[2];
      for (let k = 0; k < 3; k++) {
        const pts = [], yy = y + 0.06 * k, zz = z - 0.12 * k;
        for (let x = b.x0; x <= b.x1 + 1e-6; x += 0.5) { const f = ((x - b.x0) % 2) / 2; pts.push([x, yy + 0.02, zz - 0.09 * 4 * f * (1 - f)]); }
        o.push(tube(pts, k === 0 ? 0.045 : 0.03, k === 0 ? MC.cableHV : MC.cable, { seg: 5, mat: "rubber" }));
      }
      for (let x = b.x0; x <= b.x1 + 1e-6; x += 2) o.push(box(x - 0.02, x + 0.02, y - 0.16, y + 0.16, z - 0.32, z + 0.05, "#55595d", ST));
      return o;
    },
    ventTube(b) { // flexible vent tubing in 10 m lengths, hung near the roof, with darker rings at the joints
      const [, y, z] = b.pos, o = [];
      o.push(prism(circle(y, z, 0.25, 12), "x", b.x0 + 0.05, b.x1 - 0.05, MC.vent, { mat: "plastic", bevel: 0 }));
      for (const x of [b.x0 + 0.05, b.x1 - 0.15]) o.push(prism(circle(y, z, 0.27, 12), "x", x, x + 0.1, "#9a7a1c", { mat: "plastic", bevel: 0 }));
      for (let x = b.x0 + 2.5; x < b.x1; x += 2.5) o.push(box(x - 0.02, x + 0.02, y - 0.05, y + 0.05, z + 0.28, TOP, "#55595d", ST));
      return o;
    },
    mesh(b) { // a weld mesh panel on the rib with its bolt plates
      const o = [], side = b.side < 0 ? 1 : -1, y = b.pos[1], z0 = F + 1.1, z1 = TOP - 0.02;
      o.push(wireMesh(b.x0 + 0.02, b.x1 - 0.02, y, z0, z1, side, MC.mesh));
      for (const x of [b.x0 + 0.6, b.x0 + 1.8]) for (const z of [z0 + 0.4, z1 - 0.5]) o.push(box(x - 0.08, x + 0.08, y + side * 0.03, y + side * 0.06, z - 0.08, z + 0.08, "#5f666b", ST), box(x - 0.02, x + 0.02, y + side * 0.06, y + side * 0.14, z - 0.02, z + 0.02, "#3c4044", ST));
      return o;
    },
    support(b) { // a steel set: two legs against the ribs and a girder across under the roof
      const x = b.pos[0], o = [], c = "#5d6d78";
      for (const s of [-1, 1]) o.push(box(x - 0.09, x + 0.09, s * HW - (s > 0 ? 0.2 : 0), s * HW + (s > 0 ? 0 : 0.2), F, TOP - 0.05, c, { mat: "paint", bevel: 0 }));
      o.push(box(x - 0.1, x + 0.1, -HW, HW, TOP - 0.26, TOP - 0.04, c, { mat: "paint", bevel: 0 }));
      return o;
    },
    seal(b) { // a cast concrete plug across the old entry, with a sampling pipe and a water trap through it, valves on this side
      const [x, y] = b.pos, o = [], t = b.size[0] / 2, c = "#9c968a";
      o.push(box(x - t, x + t, y - HW, y + HW, F, TOP, c, { mat: "concrete", bevel: 0.04, cap: "#87827a" }));
      // the form's tie lines on the face
      for (let z = F + 0.6; z < TOP; z += 0.8) o.push(box(x - t - 0.02, x - t, y - HW + 0.1, y + HW - 0.1, z - 0.02, z + 0.02, "#7d786f", B0));
      o.push(prism(circle(y - 1.6, F + 0.35, 0.09, 10), "x", x - t - 0.5, x + t + 0.1, "#5b6166", ST)); // the water trap, low down
      o.push(prism(circle(y + 1.4, TOP - 0.6, 0.05, 8), "x", x - t - 0.45, x + t + 0.1, "#5b6166", ST)); // the sampling pipe, high up
      o.push(box(x - t - 0.5, x - t - 0.36, y + 1.32, y + 1.48, TOP - 0.72, TOP - 0.48, "#c33a24", { mat: "paint", bevel: 0 }));
      o.push(box(x - t - 0.56, x - t - 0.4, y - 1.7, y - 1.5, F + 0.24, F + 0.46, "#c33a24", { mat: "paint", bevel: 0 }));
      return o;
    },
    stopping(b) { // a dry-stacked block wall across the cut-through, with a steel man door and its frame
      const [x, y] = b.pos, o = [], t = 0.225;
      const pts = [], idx = [], N = [];
      o.push(box(x - HW, x + HW, y - t, y + t, F, TOP, MC.block, { mat: "concrete", bevel: 0, cap: "#8d887c" }));
      // mortar courses on the faces the camera can see
      for (const s of [-1, 1]) for (let z = F + 0.2; z < TOP; z += 0.2) { const k = pts.length, yy = y + s * (t + 0.006); pts.push([x - HW, yy, z - 0.012], [x + HW, yy, z - 0.012], [x + HW, yy, z + 0.012], [x - HW, yy, z + 0.012]); for (let i = 0; i < 4; i++) N.push([0, s, 0]); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
      o.push(mesh(pts, idx, "#7e796e", { norm: N, mat: "matte" }));
      o.push(box(x + 0.6, x + 1.6, y - t - 0.06, y + t + 0.06, F, F + 1.9, MC.door, { mat: "paint", bevel: 0 }));
      o.push(box(x + 0.5, x + 1.7, y - t - 0.04, y + t + 0.04, F + 1.9, F + 2.0, "#3f474e", ST));
      return o;
    },
  };
  for (const b of P.breakables) if (!b.broken && BUILD[b.kind] && (!only || only.has(b.chunk))) put(b.chunk, BUILD[b.kind](b));
  if (only) return out; // (a rebuild of the named breakables' chunks only: nothing else in them)

  // ---- the belt's ends: the drive head at pit bottom over the pocket, the tail under the feeder ----
  const X0 = P.beltX[0], X1 = P.beltX[1];
  put("pb-belt", [
    prism(circle(X0, F + 0.95, 0.32, 14), "y", BY - 0.6, BY + 0.6, MC.galv, ST), // head drum
    prism(circle(X0 + 1.2, F + 0.45, 0.3, 14), "y", BY - 0.6, BY + 0.6, MC.galv, ST), // snub drum
    box(X0 - 0.3, X0 + 3.0, BY - 0.95, BY - 0.75, F, F + 1.2, "#5d6d78", { mat: "paint", bevel: 0 }),
    box(X0 - 0.3, X0 + 3.0, BY + 0.75, BY + 0.95, F, F + 1.2, "#5d6d78", { mat: "paint", bevel: 0 }),
    box(X0 + 1.4, X0 + 3.4, BY + 0.95, BY + 1.8, F, F + 0.9, "#2f5f8a", { mat: "paint", bevel: 0 }), // drive motor
    box(X0 + 0.5, X0 + 1.4, BY + 0.95, BY + 1.5, F + 0.3, F + 1.0, "#4b4f55", ST), // gearbox
    box(X0 - 0.3, X0 + 0.8, BY - 0.7, BY + 0.7, F + 1.2, F + 1.5, "#5d6d78", { mat: "paint", bevel: 0 }), // the head chute hood
    prism([[X0 - 0.6, F + 1.2], [X0 - 1.0, F], [X0 + 0.1, F], [X0 + 0.3, F + 1.2]], "y", BY - 0.75, BY + 0.75, "#6a6f74", ST), // chute into the pocket
  ]);
  put("face-belt", [prism(circle(X1, F + 0.9, 0.28, 14), "y", BY - 0.6, BY + 0.6, MC.galv, ST), box(X1 - 0.5, X1 + 0.6, BY - 0.85, BY + 0.85, F, F + 0.75, "#5d6d78", { mat: "paint", bevel: 0 })]);

  // ---- pit bottom: the skip loading pocket (a bin under the floor, a measuring flask; the loading chute slides out over
  // the skip at the bottom and back while the skips wind, so it is drawn by the page) ----
  const PK = [0.8, 4.7, -2.65, -0.6];
  put("pb-pocket", [
    box(PK[0], PK[1], PK[2], PK[3], F - 3.4, F - 1.5, "#6f757b", { mat: "steel", bevel: 0 }),
    prism([[PK[0], F - 3.4], [PK[1], F - 3.4], [3.0, F - 4.1], [1.5, F - 4.1]], "y", PK[2] + 0.1, PK[3] - 0.1, "#5f656b", ST),
    box(PK[0] + 0.05, PK[1] - 0.05, PK[3] - 0.08, PK[3] - 0.04, F - 3.3, F - 2.0, MC.coal, { mat: "satin", bevel: 0 }),
    box(1.3, 3.2, PK[2] + 0.3, PK[3] - 0.3, F - 5.15, F - 4.1, "#8a6d3b", { mat: "paint", bevel: 0 }),
    box(1.35, 3.15, PK[3] - 0.32, PK[3] - 0.28, F - 4.8, F - 4.5, "#e0b329", { mat: "paint", bevel: 0 }),
    box(PK[0] + 0.1, PK[1] - 0.1, PK[2] + 0.1, PK[3] - 0.1, F - 0.06, F + 0.02, "#4b5156", ST), // the grizzly over the bin
    box(0.4, 7.2, -2.7, -0.55, F - 6.1, F - 5.9, "#4b5156", ST), // the chute's runway
  ]);
  for (let x = PK[0] + 0.2; x < PK[1] - 0.1; x += 0.3) put("pb-pocket", box(x, x + 0.05, PK[2] + 0.1, PK[3] - 0.1, F + 0.02, F + 0.1, "#2f3336", ST));
  // the steel deck in front of the pocket (pit bottom's cut: the rock under it is cut away to show the pocket)
  put("pb-deck", [box(0, 9, -0.5, HW, F - 0.25, F, "#6c7176", { mat: "steel", bevel: 0 })]);
  for (let x = 0.3; x < 9; x += 0.6) put("pb-deck", box(x, x + 0.05, -0.5, HW, F + 0.0, F + 0.01, "#565b60", ST));
  // the cage landing: gates and a light at the shaft
  put("pb-landing", [box(-0.15, 0.05, 0.45, 2.35, F, F + 1.2, "#e0b329", { mat: "paint", bevel: 0 }), box(-0.2, 0.1, 0.4, 2.4, F + 1.2, F + 1.3, "#e0b329", { mat: "paint", bevel: 0 })]);
  // the refuge chamber in its niche: a steel chamber with a door, a green light, and an air line
  {
    const [rx, ry] = L.points.refuge, o = [];
    o.push(box(rx - 3, rx + 3, ry - 1.1, ry + 1.1, F, F + 2.2, MC.refuge, { mat: "paint", bevel: 0.05 }));
    o.push(box(rx - 3.05, rx + 3.05, ry - 1.15, ry + 1.15, F + 2.2, F + 2.3, "#24603a", { mat: "paint", bevel: 0 }));
    o.push(box(rx + 1.2, rx + 2.2, ry + 1.1, ry + 1.16, F + 0.2, F + 1.95, "#d9ddd8", { mat: "paint", bevel: 0 }));
    o.push(box(rx - 2.2, rx - 0.6, ry + 1.1, ry + 1.15, F + 1.2, F + 1.7, "#e8ece6", { mat: "paint", bevel: 0 }), box(rx - 2.05, rx - 0.75, ry + 1.15, ry + 1.17, F + 1.3, F + 1.6, "#2fbf62", LIT(1.2)));
    o.push(box(rx - 0.3, rx + 0.3, ry + 0.8, ry + 1.2, F + 2.3, F + 2.55, "#2fbf62", LIT(1.4)));
    o.push(tube([[rx - 3, ry + 0.9, F + 2.0], [rx - 4.2, ry + 0.9, F + 2.0], [rx - 4.2, -2.5, F + 2.0]], 0.05, "#3f6fb2", { seg: 6 }));
    put("pb-refuge", o);
  }
  // ---- the face: the brattice line, the fixed methane monitor, the coal face itself ----
  {
    const o = [], x0 = 381, x1 = 396, y = -2.1, pts = [], idx = [], N = [], n = 60;
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, w = 0.06 * Math.sin(i * 1.7) + 0.04 * Math.sin(i * 0.53); pts.push([x, y + w, F + 0.05], [x, y + w * 0.6, TOP - 0.05]); N.push([0, 1, 0], [0, 1, 0]); if (i < n) { const k = 2 * i; idx.push(k, k + 2, k + 3, k, k + 3, k + 1); } }
    o.push(mesh(pts, idx, "#d8c37a", { norm: N, mat: "matte" }));
    for (let x = x0; x <= x1; x += 1.5) o.push(box(x - 0.04, x + 0.04, y - 0.04, y + 0.04, F, TOP, "#6e5a3a", { mat: "matte", bevel: 0 }));
    // the monitor on the rib by the face, with its head and a green status light
    o.push(box(396.7, 397.3, -2.75, -2.6, F + 2.3, F + 2.8, "#e8e4da", { mat: "paint", bevel: 0 }), box(396.8, 397.0, -2.6, -2.55, F + 2.55, F + 2.7, "#41d36a", LIT(1.2)), cyl(397.15, -2.55, 0.06, F + 2.15, F + 2.3, "#3c4044", 8, ST));
    // the face: cut coal with pick marks, a little proud of the block, and a heap of cut coal at its foot
    for (let k = 0; k < 9; k++) { const z = F + 0.2 + k * 0.34; o.push(box(399.96, 400.02, -HW, HW, z, z + 0.05, "#3a3a40", B0)); }
    o.push(prism([[399.2, F], [400, F], [400, F + 0.55]], "y", -HW + 0.1, HW - 0.1, MC.coal, { mat: "satin", bevel: 0 }));
    put("face-dress", o);
  }
  // roof bolts at the heading and the belt road: bolt heads, plates and W-straps along the rib tops (the roof is cut away, so
  // they show at the rib line: each row of bolts across the roof ends in a bolt at each rib)
  for (let x = 0.6; x < 399; x += 1.5) {
    if (x > 23.5 && x < 32.5) continue;
    if (D.cuts.some((c) => Math.abs(x - c) < HW + 0.2)) continue;
    const o = [], heading = x > D.cuts[4] + HW;
    for (const s of heading ? [-1, 1] : [-1]) { const y = s * (HW - 0.02); o.push(box(x - 0.1, x + 0.1, y - 0.14, y + 0.14, TOP - 0.02, TOP + 0.02, "#5f666b", ST), cyl(x, y - s * 0.1, 0.022, TOP, TOP + 0.35, "#3c4044", 6, ST)); }
    put("d" + (x < 40 ? "pitbottom" : x < 330 ? "haulage" : "face") + ":bolts:" + Math.floor(x / 24), o);
  }

  // ---- the winding shaft's furniture: buntons and guides, cables and a pipe column, ropes from the conveyances ----
  {
    const z0 = F - 14.5, z1 = -0.5, o = [], c = "#5b6670";
    for (let z = z0 + 2; z < z1; z += 4.5) {
      const ch = Math.sqrt(SR * SR - 0.2 * 0.2) - 0.05;
      put("sh:" + Math.floor(z / 30), [box(SX - ch, SX + ch, -0.32, -0.08, z, z + 0.3, c, ST), box(SX - 0.12, SX + 0.12, -SR + 0.08, -0.32, z, z + 0.3, c, ST)]);
    }
    // the guides: steel rails on the buntons, one each side of each conveyance, top to bottom
    for (const [gx, gy] of [[P.skipX[0], -0.4], [P.skipX[1], -0.4], [SX - 0.19, P.skipY], [SX + 0.19, P.skipY], [SX - 1.2, 0.0], [SX + 1.2, 0.0]]) for (let z = z0; z < z1; z += 25) put("sh:" + Math.floor(z / 30), box(gx - 0.07, gx + 0.07, gy - 0.07, gy + 0.07, z, Math.min(z1, z + 25), "#8e979e", ST));
    // cables and the pipe column on the far wall (pinned to the lining every 6 m)
    for (let z = z0 + 3; z < z1; z += 25) {
      const zz = Math.min(z1, z + 25), p = [];
      for (const [a, r, col] of [[3.55, 0.07, MC.cableHV], [3.7, 0.05, MC.cable], [3.8, 0.05, MC.cable]]) { const x = SX + Math.cos(a) * (SR - 0.12), y = Math.sin(a) * (SR - 0.12); p.push(box(x - r, x + r, y - r, y + r, z, zz, col, { mat: "rubber", bevel: 0 })); }
      p.push(cyl(SX + Math.cos(2.7) * (SR - 0.25), Math.sin(2.7) * (SR - 0.25), 0.16, z, zz, "#3f6fb2", 10, { mat: "paint", bevel: 0 }));
      put("sh:" + Math.floor(z / 30), p);
    }
  }
  // the fan shaft: a pipe column only (the fan pulls the air up it)
  for (let z = F + 4; z < -0.5; z += 25) put("shf:" + Math.floor(z / 30), cyl(SX + Math.cos(2.4) * (SR - 0.25), YR + Math.sin(2.4) * (SR - 0.25), 0.14, z, Math.min(-0.5, z + 25), "#3f6fb2", 10, { mat: "paint", bevel: 0 }));
  // the lining's ring joints, every 5 m in both shafts: they give the walls their round shape and the depth its scale
  for (const cy of [YI, YR]) for (let z = F - 14; z < -9; z += 5) put((cy === YI ? "shr:" : "shrf:") + Math.floor(z / 30), lathe([[SR - 0.02, z], [SR + 0.02, z], [SR + 0.02, z + 0.14], [SR - 0.02, z + 0.14], [SR - 0.02, z]], "#7c786f", { c: [SX, cy, 0], a0: Math.PI / 2, a1: 1.5 * Math.PI, seg: 20, closed: true, mat: "concrete" }));
  return out;
}

// ---------------- the surface plant ----------------
// The headframe over the winding shaft, the winder house behind it, the fan and its evasé on the upcast, the bin, the
// conveyor and the stockpile. Built in place; the sheaves and the fan rotor turn, so they are drawn by the page, and so are
// the explosion doors' two leaves (they are flung open). P.damage (the destruction stage's W.surf): a damaged headframe has
// lost its bin's panels and its sheave deck's plating, a damaged fan its casing (the pieces are debris, drawn by the page).
function surfacePlant(K, L, P) {
  const dmg = P.damage || {};
  const { box, prism, cyl, circle, lathe, tube } = K;
  const D = L.dims, SX = D.shaftX, YI = D.yIntake, YR = D.yReturn, o = [], RED = "#a8452f", PT = { mat: "paint" }, ST = { mat: "steel", bevel: 0 };
  const beam = (a, b, r, col) => tube([a, b], r || 0.22, col || RED, { seg: 6, mat: "paint" });
  // the headframe: four legs to the sheave deck, X-braced on every face, two back legs leaning to the winder
  const lx = [SX - 4.5, SX + 4.5], ly = [YI - 4.5, YI + 4.5], H1 = 31;
  for (const x of lx) for (const y of ly) o.push(box(x - 0.45, x + 0.45, y - 0.45, y + 0.45, 0.8, H1, RED, PT));
  for (let z = 1; z < H1 - 1; z += 7.5) {
    const z2 = Math.min(H1, z + 7.5);
    for (const y of ly) { o.push(beam([lx[0], y, z], [lx[1], y, z2]), beam([lx[1], y, z], [lx[0], y, z2]), beam([lx[0], y, z2], [lx[1], y, z2], 0.25)); }
    for (const x of lx) { o.push(beam([x, ly[0], z], [x, ly[1], z2]), beam([x, ly[1], z], [x, ly[0], z2]), beam([x, ly[0], z2], [x, ly[1], z2], 0.25)); }
  }
  if (!dmg.headframe) o.push(box(SX - 5.4, SX + 5.4, YI - 5.4, YI + 5.4, H1, H1 + 1, RED, PT));
  else for (const y of ly) o.push(box(SX - 5.4, SX + 5.4, y - 0.4, y + 0.4, H1, H1 + 1, RED, PT)); // the deck's girders are left
  for (const y of ly) o.push(tube([[SX - 4.5, y, H1 - 1], [SX - 26, y, 1]], 0.55, RED, { seg: 8, mat: "paint" }));
  for (const y of ly) for (const f of [0.3, 0.6]) { const x = SX - 4.5 - 21.5 * f, z = H1 - 1 - (H1 - 2) * f; o.push(beam([x, y, z], [x, y, 0.5], 0.25)); }
  // sheave supports on the deck (the sheaves themselves turn: drawn by the page)
  for (const sv of P.sheaves) for (const s of [-1, 1]) o.push(box(sv.x - 0.3, sv.x + 0.3, sv.y + s * 0.45 - 0.1, sv.y + s * 0.45 + 0.1, H1 + 1, sv.z, "#7d848b", ST));
  if (!dmg.headframe) o.push(box(SX - 5.2, SX + 5.2, YI - 2.6, YI - 0.3, H1 + 1, H1 + 1.25, "#6c7378", ST));
  // floodlights on the deck and a lit control cabin at the collar
  for (const y of ly) o.push(box(SX + 5.4, SX + 5.6, y - 0.4, y + 0.4, H1 + 0.2, H1 + 0.8, MC.lamp, LIT(1.3)));
  o.push(box(SX + 4.2, SX + 8.4, YI + 5.2, YI + 8.2, 0, 3.2, "#cfc8bb", PT), box(SX + 4.15, SX + 8.45, YI + 5.15, YI + 8.25, 3.2, 3.4, "#5c6670", PT), box(SX + 8.42, SX + 8.46, YI + 5.6, YI + 7.8, 1.3, 2.5, MC.glass, LIT(0.7)));
  // the headframe bin the skips dump into, on legs over the conveyor's tail
  if (!dmg.headframe) o.push(box(SX + 1.6, SX + 6.4, YI - 3.8, YI + 0.6, 9, 15, "#6f757b", { mat: "steel", bevel: 0 }));
  else o.push(box(SX + 1.6, SX + 6.4, YI - 3.8, YI + 0.6, 9, 9.4, "#4f5459", { mat: "steel", bevel: 0 })); // only its floor is left
  o.push(prism([[SX + 1.6, 9], [SX + 6.4, 9], [SX + 4.6, 7.2], [SX + 3.4, 7.2]], "y", YI - 3.4, YI + 0.2, "#5f656b", ST));
  for (const x of [SX + 1.9, SX + 6.1]) for (const y of [YI - 3.5, YI + 0.3]) o.push(box(x - 0.15, x + 0.15, y - 0.15, y + 0.15, 0, 9, "#5f656b", ST));
  o.push(prism([[SX + 0.5, 16.9], [SX + 2.0, 15.0], [SX + 2.0, 15.5], [SX + 0.5, 17.4]], "y", YI - 2.3, YI - 0.6, "#6a6f74", ST)); // the dump chute under the skip at the top
  // the conveyor gallery from the bin to the top of the stockpile
  const sp = P.byId.stockpile.m, sx = sp[9], sy = sp[10], c0 = [SX + 4, YI - 1.6, 7.6], c1 = [sx - 3, sy + 1.5, 15.5];
  o.push(tube([c0, c1], 0.75, "#b9b4a8", { seg: 4, mat: "paint" }));
  for (let f = 0.15; f < 1; f += 0.2) { const p = [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f]; o.push(box(p[0] - 0.2, p[0] + 0.2, p[1] - 0.2, p[1] + 0.2, 0, p[2] - 0.6, "#8e8a80", ST)); }
  o.push(box(c1[0] - 1.2, c1[0] + 1.6, c1[1] - 1.4, c1[1] + 1.4, c1[2] - 1, c1[2] + 1.6, "#b9b4a8", PT));
  // the stockpile: a cone of coal with a few lumps standing out
  o.push(lathe([[0, 11], [3, 10.2], [8, 6.8], [13.5, 1.2], [15, 0], [0, 0]], MC.coal, { c: [sx, sy, 0], seg: 28, mat: "satin", closed: true }));
  // the winder house: the ropes come in through slots in its front gable; lit windows along the side
  o.push(box(-62, -38, -10, 10, 0, 14, "#c6bfb2", PT), prism([[-10.5, 14], [0, 19], [10.5, 14]], "x", -62.5, -37.5, "#56616b", PT));
  for (let x = -60; x < -40; x += 4) o.push(box(x, x + 2.4, 10, 10.05, 7, 11, "#4a4236", LIT(0.06)), box(x, x + 2.4, -10.05, -10, 7, 11, "#4a4236", LIT(0.06)));
  o.push(box(-37.6, -37.4, -3, 3, 8, 12.5, "#2c2d31", { bevel: 0 }));
  // the ropes from the sheaves to the winder house
  for (const sv of P.sheaves) o.push(tube([[sv.x - 0.2, sv.y, sv.z + sv.r - 0.02], [-37.5, sv.y * 0.8, 10.5]], 0.045, MC.rope, { seg: 4 }));
  // the fan: a drift from the upcast collar to the fan casing, the fan, a bend and the evasé; explosion doors on the collar
  o.push(box(SX - 12, SX - 3.2, YR - 2, YR + 2, 0, 4.2, "#b8b1a4", PT));
  // (the doors' two leaves, hinged on the posts, are drawn by the page: DOOR_LEAF)
  for (const s of [-1, 1]) o.push(box(SX - 0.5, SX + 0.5, YR + s * 3.4 - 0.2, YR + s * 3.4 + 0.2, 1.5, 2.6, "#e0b329", { mat: "paint", bevel: 0 }));
  // the fan casing along x, with a window cut in the near side so the rotor shows (the rotor is drawn by the page)
  const fx0 = SX - 20.5, fx1 = SX - 12, fz = 2.3, fr = 2.0;
  if (!dmg.fan) o.push(lathe([[fr, 0], [fr + 0.12, 0], [fr + 0.12, fx1 - fx0], [fr, fx1 - fx0], [fr, 0]], "#8e959b", { c: [fx0, YR, fz], axis: "x", seg: 28, a0: 1.35, a1: 6.13, closed: true, mat: "steel" }));
  else o.push(lathe([[fr, 0], [fr + 0.12, 0], [fr + 0.12, fx1 - fx0], [fr, fx1 - fx0], [fr, 0]], "#5a5e62", { c: [fx0, YR, fz], axis: "x", seg: 28, a0: 3.6, a1: 6.13, closed: true, mat: "steel" })); // torn open
  for (const x of [fx0, fx1 - 0.3]) o.push(lathe([[fr + 0.12, 0], [fr + 0.35, 0], [fr + 0.35, 0.3], [fr + 0.12, 0.3], [fr + 0.12, 0]], "#6c7378", { c: [x, YR, fz], axis: "x", seg: 28, closed: true, mat: "steel" }));
  o.push(lathe([[0, 0], [0.9, 0], [0.9, 2.8], [0, 2.8]], "#3f6fb2", { c: [fx0 - 2.8, YR, fz], axis: "x", seg: 18, mat: "paint" })); // motor
  o.push(box(fx0 - 3.2, fx1, YR - 1.6, YR + 1.6, 0, 0.3, "#8e8a80", { mat: "concrete", bevel: 0 }));
  // the bend up and the evasé (a widening stack that slows the air and gets back some of its pressure)
  const ex = SX - 24.5;
  o.push(tube([[fx0, YR, fz], [ex + 1.2, YR, fz], [ex, YR, fz + 1.2], [ex, YR, 5]], fr, "#8e959b", { seg: 18, mat: "steel" }));
  o.push(lathe([[fr, 0], [fr + 0.12, 0], [4.6, 12], [4.48, 12], [fr, 0]], "#8e959b", { c: [ex, YR, 5], seg: 28, closed: true, mat: "steel" }));
  return o;
}
