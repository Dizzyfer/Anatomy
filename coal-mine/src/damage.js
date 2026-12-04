// Coal mine damage: what the explosion breaks, from the pressure and wind the solver (blast.js) worked out at each point.
//
// makeDamage(NET, thr?) -> DM. thr overrides any value in DM.T. Call DM.reset(place?) before a blast, then DM.update(B)
// after every B.step: it returns the new events [{ kind, id, cell, dp, q, t }] (each item fires once, ever, until reset)
// and moves everything that is loose on by B.t - DM.t. DM.reset(place) puts every item back, clears the debris, and puts
// the machines where place says ({ miner, shuttle, drill: x along the roadway; skipZ: the skip's floor; brattice: up? }).
//
// What breaks, and when. Every value is real (source given) or ours (made up for this figure):
// - Stoppings (concrete block walls across the closed cut-throughs): fail when the largest pressure difference across
//   them since load (B.stopMax, every substep) passes stopP 52 kPa: NIOSH RI 9676 (Weiss et al. 2008, Explosion effects
//   on mine ventilation stoppings) measured a dry-stacked, coated solid concrete block stopping destroyed at a total
//   explosion pressure of about 52 kPa (7.6 psi) at Lake Lynn (hollow-core block 25 to 36 kPa; wet-laid solid block
//   172 kPa). DM sets B.stopLimit to it, so the solver opens the stopping in the substep the difference passes it (and
//   the gas flows through from then on, however often DM looks); DM then fires the event and the wall breaks into 60
//   pieces (two 0.3 m leaves, each a 6 x 5 grid of chunks of blockwork with jittered cuts, ours; concrete 2000 kg/m3).
// - Brattice (the curtain to the face): each of its 5 panels tears where the peak dynamic pressure 0.5 rho u^2 at its
//   cell passes bratticeQ 1 kPa (ours: cloth on a wire), into 6 scraps. Only if the curtain is up.
// - Belt: 12 m sections (stands, stringers, the belt both ways) are thrown where the peak dynamic pressure passes beltQ
//   10 kPa (ours: about a 130 m/s wind on structure pinned to the floor), into 6 pieces (each half's belt, return belt
//   and frame). Rollers: a section's idler sets and return rolls lift out of their drop-in brackets once the belt over
//   them has gone and the dynamic pressure there passes rollerQ 3 kPa (ours: a 10 kg roll with 0.055 m2 face at Cd 1.2
//   sees its weight at about 1.5 kPa; twice that to clear the slot).
// - Machines (continuous miner, shuttle car, drill rig) slide along the floor. Force along the roadway (Morison style):
//   the pressure-gradient force, frontal area x (gauge pressure just outbye of it - just inbye of it), plus drag,
//   Cd 1.0 (ours, a blunt body) x frontal area x the mean dynamic pressure 0.5 rho u |u| over the cells it covers, taken
//   at the speed of the air through the gap round it, u / (1 - A / roadway area) (the usual blockage correction).
//   It moves only when that beats sliding friction 0.6 x its weight, and then slides against it. The solver does this
//   every substep (B.watch, B.slide), so it does not depend on how often DM looks. The event fires once it has slid
//   shoved 50 mm (ours: what you would see as a shove); less than that is no event. Masses ours: miner
//   60 t, shuttle car 25 t, drill rig 20 t (in the range of real machines of the kind); frontal areas from the drawn
//   shapes: 6.5, 5.6, 6.0 m2. The wind in a roadway is level, so nothing lifts them: they do not fly (DM.mach[m].gMax
//   says how close the largest force came to the weight). Machines do not collide with each other.
// - Explosion doors: open when blast.js opens them (B.doorsOpen, 5 kPa gauge at the fan collar, ours: the fan's suction
//   and the latch hold the lid down until then). From then on the lid swings on its hinge, lifted by the gas coming out
//   under it: (gauge pressure + 0.5 rho u^2 of the outflow) over the shaft's area, at the shaft's centre 4.6 m from the
//   hinge, times the share of the jet the tilted lid still covers (all of it up to 34 deg, none past 80 deg), against
//   its weight. The lid is ours: 6 mm plate on a frame, 55 kg/m2, 4.7 t, so its weight equals 1.6 kPa under it. It
//   hangs open while the gas comes out, falls back when it stops, or is flung right over onto the fan drift roof (174
//   deg) if the jet throws it past upright; restitution 0.25.
// - Fan housing: blown off its plinth once the peak gauge pressure at the fan shaft collar passes fanP 7 kPa (ours: a
//   sheet-steel casing and evase, set above the 5 kPa that opens the doors, so the doors spare the fan in a small blast), in
//   3 pieces (casing, bend and evase, motor) given a kick of that pressure x the fan's 21 m2 x 0.1 s (ours) / their mass
//   (6, 4, 2.5 t, ours), away from the shaft.
// - Skip: disturbed once the peak dynamic pressure at it passes skipQ 1 kPa (ours). The wind up the shaft pushes it,
//   Cd 1.0 x 3.6 m2 (ours), against its 10 t (ours, empty): it rises on slack rope if that beats its weight, and sways in
//   its guides (at most 0.1 m) with 15% of the push (ours).
//
// Debris: every piece is a rigid body (it never squashes) with its own mass, drag area (Cd x mean projected area,
// ours) and volume. Each substep: drag from the air at its point (B.u along the passage, B.rho), taken implicitly so
// light pieces follow the air without blowing up; the pressure-gradient force (minus dp/ds x volume); gravity. It
// collides with the roadway floor, walls and roof, the shaft walls, the face, standing stoppings, the surface and the
// fan collar while the lid is shut, the edges of the drawn surface: restitution 0.25, Coulomb friction 0.6 (ours).
// Pieces carried up
// a shaft come out into the open air over the collar, where a jet (the collar's wind, spreading 1 m in 15 m and
// slowing as its area grows, ours) carries them up until they fall back to the ground or down the shaft. Long pieces
// (belt and frame, 6 m) stay lined up with the passage they are in (they cannot turn in a 5 m roadway) and only roll;
// short pieces tumble. A piece at rest in contact with no wind that could move it sleeps until one comes.
// Air at a point: in a roadway or cut-through the cell under it; in a shaft the cell at its height; at a pit bottom a
// blend of the roadway's wind and the shaft's (half the shaft's at the floor, all of it at the roof, ours); in the
// winding shaft's sump 30% of the shaft's bottom cell (ours).
// Cap: at most DM.T.cap (600) bodies; an item that would take more breaks (its event fires) but is not split and stays
// drawn whole (item.spawned false). The whole mine is 557 pieces (180 of stoppings, 30 of brattice, 344 of belt and
// rollers, 3 of the fan), so a full dust run stays under it.
// The wreck stays until reset. Units: m, s, kg, Pa. Every number marked "ours" is chosen for this figure.
function makeDamage(NET, thr) {
  var o = thr || {};
  var T = {
    stopP: 52000, bratticeQ: 1000, beltQ: 10000, rollerQ: 3000, fanP: 7000, skipQ: 1000, doorsAt: 5000,
    mu: 0.6, rest: 0.25, g: 9.81, cd: 1.0,
    mass: { miner: 60000, shuttle: 25000, drill: 20000 }, area: { miner: 6.5, shuttle: 5.6, drill: 6.0 }, cap: 600,
    skipKg: 10000, skipA: 3.6, fanKick: 0.1, lidKgM2: 55, shoved: 0.05, concrete: 2000, cloth: 0.5, beltKgM: 20, frameKgM: 35, seed: 38
  };
  var key;
  for (key in o) T[key] = o[key];
  var g = T.g, P0 = 101325, RHO0 = 1.2258;
  var segs = NET.segs, nodes = NET.nodes, n = NET.n, dx = NET.dx;
  var RH = T.RH || 3.3, SUMP = T.sump === undefined ? -12 : T.sump;

  // ---- the network's shape: two lanes (intake, return) along x, cut-throughs along y, two shafts along z
  function kind(k) { return segs.filter(function (s) { return s.kind === k; }); }
  var inS = kind("intake"), reS = kind("return");
  var Y_IN = nodes[inS[0].a].p[1], Y_RET = nodes[reS[0].a].p[1], RW = inS[0].area / RH, HW = RW / 2;
  var X_FACE = 0;
  nodes.forEach(function (nd) { if (nd.kind === "face" && nd.p[0] > X_FACE) X_FACE = nd.p[0]; });
  var YM = (Y_IN + Y_RET) / 2;
  var cuts = kind("xcut").map(function (s) { return { seg: s, x: nodes[s.a].p[0], stopping: s.stopping }; });
  function shaftOf(s, sump) {
    var a = nodes[s.a].p, b = nodes[s.b].p;
    return { seg: s, cx: a[0], cy: a[1], R: Math.sqrt(s.area / Math.PI), z0: a[2], top: b[2], floor: sump };
  }
  var SHW = shaftOf(kind("shaftW")[0], SUMP), SHF = shaftOf(kind("shaftF")[0], nodes[kind("shaftF")[0].a].p[2]);
  var TOP = SHW.top;
  // nearest cell on each lane for every metre of x (the face stubs included)
  function laneTable(y) {
    var list = [], c, t = [], ix, best, bd, k, d;
    for (c = 0; c < n; c++) {
      var s = segs[NET.seg[c]];
      if ((s.kind === "intake" || s.kind === "return" || s.kind === "face") && nodes[s.a].p[1] === y) list.push(c);
    }
    var xs = list.map(function (q) { return NET.pos(q)[0]; });
    for (ix = 0; ix <= Math.ceil(X_FACE); ix++) {
      best = list[0]; bd = 1e9;
      for (k = 0; k < list.length; k++) { d = Math.abs(xs[k] - ix); if (d < bd) { bd = d; best = list[k]; } }
      t.push(best);
    }
    return t;
  }
  var LANE_IN = laneTable(Y_IN), LANE_RET = laneTable(Y_RET);
  function laneCell(y, x) {
    var t = Math.abs(y - Y_IN) <= Math.abs(y - Y_RET) ? LANE_IN : LANE_RET, i = Math.round(x);
    return t[i < 0 ? 0 : i >= t.length ? t.length - 1 : i];
  }
  function segCell(s, d) { return NET.cellAt(s.id, d < 0 ? 0 : d > s.len ? s.len : d); }

  // ---- the layout of everything that can break (the page draws its meshes from this, so they match the pieces)
  var L = {
    RH: RH, RW: RW, YM: YM, stopT: 0.3, top: TOP,
    belt: { y: Y_IN - 1.45, x0: T.beltX0 || 4.6, x1: T.beltX1 || 344, sec: 12, zc: 1.05, sections: [] },
    brattice: { pts: T.bratPts || [[386.2, Y_IN + HW], [388.2, Y_IN + 1.85], [X_FACE - 6.5, Y_IN + 1.85]], panels: [] },
    door: { hinge: [SHF.cx - 4.6, SHF.cy, TOP + 4], w: 9.2, rc: 4.6, aMax: Math.PI - 0.1 },
    fan: [
      { shape: "fanCase", c0: [SHF.cx - 19, SHF.cy, TOP + 2.8], r: 2.6, m: 6000, area: 21.2 },
      { shape: "fanEvase", c0: [SHF.cx - 24, SHF.cy, TOP + 3.2], r: 3.0, m: 4000, area: 21.2 },
      { shape: "fanMotor", c0: [SHF.cx - 20.4, SHF.cy + 3.1, TOP + 1.1], r: 0.9, m: 2500, area: 3 }],
    skip: { x: SHW.cx + 0.8, y: SHW.cy - 1.1, z: T.skipZ === undefined ? SUMP + 0.4 : T.skipZ, h: 8.5, maxZ: TOP + 3 },
    mach: {
      miner: { y: Y_IN, s0: X_FACE - 0.15, back: 12.4, front: 0.15 },
      shuttle: { y: Y_IN, s0: 385, back: 4.4, front: 4.4 },
      drill: { y: Y_RET, s0: X_FACE - 0.25, back: 8.2, front: 0 }
    }
  };
  var BL = L.belt;
  for (var xa = BL.x0; xa < BL.x1 - 1e-6; xa += BL.sec) {
    var xb = Math.min(BL.x1, xa + BL.sec), st = [];
    for (var xs = BL.x0 + 1.5, j = 0; xs < BL.x1; xs += 3, j++) if (xs >= xa && xs < xb) st.push({ x: xs, ret: j % 2 === 0 });
    BL.sections.push({ x0: xa, x1: xb, xm: (xa + xb) / 2, stations: st });
  }
  var BP = L.brattice.pts, bx0 = BP[0][0], bx1 = BP[BP.length - 1][0];
  for (var pk = 0; pk < 5; pk++) L.brattice.panels.push({ x0: bx0 + (bx1 - bx0) * pk / 5, x1: bx0 + (bx1 - bx0) * (pk + 1) / 5 });
  // the curtain's y at x (on its polyline)
  function bratY(x) {
    for (var i = 0; i + 1 < BP.length; i++) if (x <= BP[i + 1][0] || i + 2 === BP.length) {
      var f = (x - BP[i][0]) / (BP[i + 1][0] - BP[i][0]); f = f < 0 ? 0 : f > 1 ? 1 : f;
      return BP[i][1] + (BP[i + 1][1] - BP[i][1]) * f;
    }
    return BP[0][1];
  }
  L.bratY = bratY;

  // ---- items: everything that fires an event, once
  var items = [], byKind = {};
  function item(k, it) { it.kind = k; it.id = (byKind[k] = byKind[k] || []).length; it.gone = false; it.t = null; it.spawned = false; byKind[k].push(it); items.push(it); return it; }
  function cellsAlong(y, x0, x1) { var cs = [], x; for (x = x0; x <= x1 + 1e-6; x += 1) { var c = laneCell(y, x); if (cs.indexOf(c) < 0) cs.push(c); } return cs; }
  cuts.forEach(function (c) { if (c.stopping) item("stopping", { x: c.x, seg: c.seg.id, cell: segCell(c.seg, c.seg.len / 2), cells: [] }); });
  L.brattice.panels.forEach(function (p) { var cs = cellsAlong(Y_IN, p.x0, p.x1); item("brattice", { x: (p.x0 + p.x1) / 2, cells: cs, cell: cs[0] }); });
  BL.sections.forEach(function (s) { var cs = cellsAlong(Y_IN, s.x0, s.x1); item("belt", { x: s.xm, cells: cs, cell: cs[0] }); });
  BL.sections.forEach(function (s, i) { item("roller", { x: s.xm, cells: byKind.belt[i].cells, cell: byKind.belt[i].cell, qSince: 0 }); });
  ["miner", "shuttle", "drill"].forEach(function (m) { item(m, { cell: laneCell(L.mach[m].y, L.mach[m].s0), cells: [] }); });
  item("doors", { cell: SHF.seg.c1, cells: [] });
  item("fanHousing", { cell: SHF.seg.c1, cells: [] });
  item("skip", { cell: SHW.seg.c0, cells: [] });

  var DM = { T: T, L: L, items: items, events: [], bodies: [], t: 0, mach: {}, lid: { a: 0, w: 0 }, fan: { off: false },
    skip: { dz: 0, v: 0, sx: 0, sv: 0 }, brattice: true, regions: null };

  // ---- seeded random numbers, so every run of the same blast breaks the same way
  var seed = 1;
  function rnd() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function rs(a) { return (rnd() * 2 - 1) * a; }

  // ---- the space a piece can be in: boxes (lanes, cut-throughs), cylinders (shafts), the open air over the surface
  var REG = { box: [], cyl: [] };
  function rebuild() {
    var bx = [];
    bx.push([0, X_FACE, Y_IN - HW, Y_IN + HW, 0, RH], [0, X_FACE, Y_RET - HW, Y_RET + HW, 0, RH]);
    cuts.forEach(function (c) {
      var st = c.stopping && !DM.stopGone[c.seg.id], t = L.stopT;
      if (st) bx.push([c.x - HW, c.x + HW, Y_IN, YM - t, 0, RH], [c.x - HW, c.x + HW, YM + t, Y_RET, 0, RH]);
      else bx.push([c.x - HW, c.x + HW, Y_IN, Y_RET, 0, RH]);
    });
    var open = DM.lid.a > 0.15;
    REG.box = bx;
    // [cx, cy, R, z bottom, z top, top open]; the fan collar is closed by the lid up to 4 m over the surface until it opens
    REG.cyl = [[SHW.cx, SHW.cy, SHW.R, SHW.floor, TOP + 1, 1], [SHF.cx, SHF.cy, SHF.R, SHF.floor, open ? TOP + 6 : TOP + 4, open ? 1 : 0]];
    REG.lidShut = !open;
  }
  // the open air over the surface: as far as the drawn ground goes (a shelf round the collars, ours), 1.5 km up
  var SKY = (T.sky || [-34, 24, -14, 62]).concat([1500]), HOUSE = 4.6;
  function inSky(x, y, z, r) {
    if (z < TOP + r || z > TOP + SKY[4] - r || x < SKY[0] + r || x > SKY[1] - r || y < SKY[2] + r || y > SKY[3] - r) return false;
    if (Math.abs(x - SHF.cx) < HOUSE + r && Math.abs(y - SHF.cy) < HOUSE + r && z < TOP + HOUSE + r) return false;   // the collar housing
    return true;
  }
  function inside(x, y, z, r) {
    var k, b, c, d2, rr, zt;
    for (k = 0; k < REG.box.length; k++) {
      b = REG.box[k];
      if (x >= b[0] + r && x <= b[1] - r && y >= b[2] + r && y <= b[3] - r && z >= b[4] + r && z <= b[5] - r) return true;
    }
    for (k = 0; k < REG.cyl.length; k++) {
      c = REG.cyl[k]; rr = c[2] - r; zt = c[5] ? c[4] : c[4] - r;
      d2 = (x - c[0]) * (x - c[0]) + (y - c[1]) * (y - c[1]);
      if (d2 <= rr * rr && z >= c[3] + r && z <= zt) return true;
    }
    return inSky(x, y, z, r);
  }
  DM.inside = function (p, r) { return inside(p[0], p[1], p[2], r || 0); };
  // the nearest point to (x, y, z) where a piece of radius r fits: PX, PY, PZ
  var PX = 0, PY = 0, PZ = 0;
  function cl(v, a, b) { return a > b ? (a + b) / 2 : v < a ? a : v > b ? b : v; }
  function project(x, y, z, r) {
    var best = 1e30, k, b, c, qx, qy, qz, d, dxr, dyr, rho, rr, zt;
    function take() { d = (qx - x) * (qx - x) + (qy - y) * (qy - y) + (qz - z) * (qz - z); if (d < best) { best = d; PX = qx; PY = qy; PZ = qz; } }
    for (k = 0; k < REG.box.length; k++) {
      b = REG.box[k];
      qx = cl(x, b[0] + r, b[1] - r); qy = cl(y, b[2] + r, b[3] - r); qz = cl(z, b[4] + r, b[5] - r); take();
    }
    for (k = 0; k < REG.cyl.length; k++) {
      c = REG.cyl[k]; rr = Math.max(0.01, c[2] - r); zt = c[5] ? c[4] : c[4] - r;
      dxr = x - c[0]; dyr = y - c[1]; rho = Math.sqrt(dxr * dxr + dyr * dyr);
      if (rho > rr) { qx = c[0] + dxr * rr / rho; qy = c[1] + dyr * rr / rho; } else { qx = x; qy = y; }
      qz = cl(z, c[3] + r, zt); take();
    }
    qx = cl(x, SKY[0] + r, SKY[1] - r); qy = cl(y, SKY[2] + r, SKY[3] - r); qz = cl(z, TOP + r, TOP + SKY[4] - r);
    if (Math.abs(qx - SHF.cx) < HOUSE + r && Math.abs(qy - SHF.cy) < HOUSE + r && qz < TOP + HOUSE + r) qz = TOP + HOUSE + r;
    take();
  }

  // ---- the air at a point: velocity (AX, AY, AZ), density AR, pressure gradient (GX, GY, GZ), the passage's axis
  // (DXa, DYa, DZa) and cell AC
  var AX = 0, AY = 0, AZ = 0, AR = RHO0, GX = 0, GY = 0, GZ = 0, DXa = 1, DYa = 0, DZa = 0, AC = -1, Bf = null;
  function dpds(c) {
    var s = NET.seg[c], lo = c > 0 && NET.seg[c - 1] === s ? c - 1 : c, hi = c + 1 < n && NET.seg[c + 1] === s ? c + 1 : c;
    return hi === lo ? 0 : (Bf.p[hi] - Bf.p[lo]) / ((hi - lo) * dx);
  }
  function along(c, ax, ay, az, f) {
    var u = Bf.u[c] * f, gp = dpds(c) * f;
    AX = u * ax; AY = u * ay; AZ = u * az; GX = gp * ax; GY = gp * ay; GZ = gp * az; AR = Bf.rho[c]; AC = c; DXa = ax; DYa = ay; DZa = az;
  }
  function airAt(x, y, z) {
    var k, sh, d2, c, h, rj, w, ut;
    if (z > TOP) {
      AX = AY = AZ = GX = GY = GZ = 0; AR = RHO0; AC = -1; DXa = 1; DYa = 0; DZa = 0;
      for (k = 0; k < 2; k++) {
        sh = k ? SHF : SHW;
        if (k && !Bf.doorsOpen) continue;
        h = z - TOP; rj = sh.R * (1 + h / 15);
        d2 = (x - sh.cx) * (x - sh.cx) + (y - sh.cy) * (y - sh.cy);
        if (d2 < rj * rj) { c = sh.seg.c1; ut = Bf.u[c]; if (ut > 0) { AZ = ut * (sh.R * sh.R) / (rj * rj); AR = Bf.rho[c]; AC = c; } }
      }
      return;
    }
    for (k = 0; k < 2; k++) {
      sh = k ? SHF : SHW;
      d2 = (x - sh.cx) * (x - sh.cx) + (y - sh.cy) * (y - sh.cy);
      if (d2 > sh.R * sh.R) continue;
      if (z > RH) { along(segCell(sh.seg, z - sh.z0), 0, 0, 1, 1); return; }
      if (z < sh.z0) { along(sh.seg.c0, 0, 0, 1, 0.3); return; }                       // the sump: 30% of the bottom cell (ours)
      // pit bottom: the roadway's wind along x and the shaft's up it, blended by height (ours)
      w = 0.5 + 0.5 * (z - sh.z0) / RH;
      c = laneCell(sh.cy, x < 0 ? 0 : x);
      var uL = Bf.u[c] * (1 - w), uS = Bf.u[sh.seg.c0] * w;
      AX = uL; AY = 0; AZ = uS; GX = dpds(c) * (1 - w); GY = 0; GZ = dpds(sh.seg.c0) * w; AR = Bf.rho[sh.seg.c0]; AC = sh.seg.c0;
      DXa = 1; DYa = 0; DZa = 0;                       // long pieces stay level until they are above the roadway roof
      return;
    }
    for (k = 0; k < cuts.length; k++) {
      var cu = cuts[k];
      if (Math.abs(x - cu.x) <= HW + 0.5 && y > Y_IN + HW && y < Y_RET - HW) { along(segCell(cu.seg, y - Y_IN), 0, 1, 0, 1); return; }
    }
    along(laneCell(y, x < 0 ? 0 : x > X_FACE ? X_FACE : x), 1, 0, 0, 1);
  }

  // ---- bodies
  var nextId = 0;
  function body(o2) {
    var b = { id: nextId++, kind: o2.kind, item: o2.item, shape: o2.shape, dims: o2.dims || null, c0: o2.c0.slice(), p: o2.c0.slice(),
      v: o2.v || [0, 0, 0], w: o2.w || [rs(2), rs(2), rs(2)], q: [1, 0, 0, 0], m: o2.m, cda: o2.cda, vol: o2.vol || 0, r: o2.r,
      long: !!o2.long, upright: !!o2.upright, ax: [1, 0, 0], roll: 0, rollW: o2.long ? rs(1.5) : 0, contact: false, sleep: false, zMax: o2.c0[2], hits: 0 };
    DM.bodies.push(b);
    return b;
  }
  function boxMetrics(a, b2, c2, rho, cd) {
    var A = (a * b2 + b2 * c2 + a * c2) / 3, s = [a, b2, c2].sort(function (p, q) { return p - q; });
    return { m: a * b2 * c2 * rho, cda: (cd || 1) * A, vol: a * b2 * c2, r: 0.45 * s[1] };
  }
  function spawnStopping(it, dp) {
    var X = it.x, t = L.stopT, cx = [X - HW], cz = [0], i, k, l, sg = dp >= 0 ? 1 : -1, NX = 6, NZ = 5;
    for (i = 1; i < NX; i++) cx.push(X - HW + RW * i / NX + rs(0.12));
    cx.push(X + HW);
    for (i = 1; i < NZ; i++) cz.push(RH * i / NZ + rs(0.1));
    cz.push(RH);
    var out = [];
    // two leaves of blockwork, each 0.3 m thick: the leaf facing the pressure goes first and fastest
    for (l = 0; l < 2; l++) for (i = 0; i < NX; i++) for (k = 0; k < NZ; k++) {
      var w = cx[i + 1] - cx[i], h = cz[k + 1] - cz[k], mm = boxMetrics(w, t, h, T.concrete, 1.0), y0 = YM + (l - 0.5) * t;
      // the pressure across it as it gives way kicks each piece for 5 ms (ours), plus a little scatter
      var v0 = sg * Math.abs(dp) * 0.005 / (2 * t * T.concrete);
      out.push({ kind: "stopping", item: it.id, shape: "block", dims: [w, t, h], c0: [(cx[i] + cx[i + 1]) / 2, y0, (cz[k] + cz[k + 1]) / 2],
        m: mm.m, cda: mm.cda, vol: mm.vol, r: mm.r, v: [rs(0.4), v0 + rs(0.3), rs(0.3)] });
    }
    return out;
  }
  function spawnBrattice(it) {
    var p = L.brattice.panels[it.id], len = p.x1 - p.x0, out = [], i, k, h = (RH - 0.1) / 2;
    for (i = 0; i < 3; i++) for (k = 0; k < 2; k++) {
      var xm = p.x0 + len * (i + 0.5) / 3, w = len / 3, A = w * h;
      out.push({ kind: "brattice", item: it.id, shape: "scrap", dims: [w, h], c0: [xm, bratY(xm), 0.05 + h * (k + 0.5)], m: T.cloth * A, cda: 0.6 * A, vol: 0, r: 0.08 });
    }
    return out;
  }
  function spawnBelt(it) {
    var s = BL.sections[it.id], out = [], hlf;
    [[s.x0, s.xm], [s.xm, s.x1]].forEach(function (hx, i) {
      var ln = hx[1] - hx[0], xm = (hx[0] + hx[1]) / 2;
      if (ln < 0.5) return;
      hlf = i;
      out.push({ kind: "belt", item: it.id, shape: "belt", dims: hx, c0: [xm, BL.y, BL.zc + 0.32], m: T.beltKgM * ln, cda: 0.1 * ln, vol: 0.012 * ln, r: 0.3, long: true });
      out.push({ kind: "belt", item: it.id, shape: "ret", dims: hx, c0: [xm, BL.y, 0.41], m: T.beltKgM * ln, cda: 0.07 * ln, vol: 0.012 * ln, r: 0.1, long: true });
      out.push({ kind: "belt", item: it.id, shape: "frame", dims: hx, c0: [xm, BL.y, 0.55], m: T.frameKgM * ln, cda: 0.1 * ln, vol: 0.005 * ln, r: 0.4, long: true });
    });
    return out;
  }
  function spawnRollers(it) {
    var s = BL.sections[it.id], out = [];
    s.stations.forEach(function (q) {
      out.push({ kind: "roller", item: it.id, shape: "idler", dims: [q.x], c0: [q.x, BL.y, BL.zc + 0.27], m: 45, cda: 0.25, vol: 0.02, r: 0.3 });
      if (q.ret) out.push({ kind: "roller", item: it.id, shape: "rroll", dims: [q.x], c0: [q.x, BL.y, 0.32], m: 18, cda: 0.19, vol: 0.016, r: 0.15 });
    });
    return out;
  }
  function spawnFan(dp) {
    return L.fan.map(function (f) {
      var k = Math.abs(dp) * f.area * T.fanKick / f.m;
      // heavy and tall: they slide and hop upright on their bases (no tumbling, ours)
      return { kind: "fanHousing", item: 0, shape: f.shape, c0: f.c0, m: f.m, cda: 1.0 * f.area, vol: f.m / 600, r: f.r, v: [-k, rs(0.3 * k), 0.5 * k], w: [0, 0, 0], upright: true };
    });
  }
  // spawn an item's pieces if the cap allows; otherwise it stays whole (spawned false)
  function spawn(it, list) {
    if (DM.bodies.length + list.length > T.cap) return;
    it.spawned = true;
    list.forEach(body);
  }

  // ---- reset
  DM.reset = function (place, B) {
    var pl = place || {};
    seed = T.seed; nextId = 0;
    DM.t = 0; DM.events = []; DM.bodies = []; DM.stopGone = {};
    DM.brattice = pl.brattice === undefined ? true : !!pl.brattice;
    items.forEach(function (it) { it.gone = false; it.t = null; it.spawned = false; if (it.qSince !== undefined) it.qSince = 0; });
    ["miner", "shuttle", "drill"].forEach(function (m) {
      var s0 = pl[m] === undefined ? L.mach[m].s0 : pl[m];
      DM.mach[m] = { s: s0, s0: s0, base: s0, v: 0, fMax: 0, gMax: 0, imp: 0, imp0: 0, abs: 0, abs0: 0 };
      byKind[m][0].cell = laneCell(L.mach[m].y, s0);
    });
    DM.lid = { a: 0, w: 0 }; DM.fan = { off: false };
    DM.skip = { z0: pl.skipZ === undefined ? L.skip.z : pl.skipZ, dz: 0, v: 0, sx: 0, sv: 0 };
    DM.watching = null;
    rebuild();
    if (B) attach(B);
  };

  // ---- the checks: each item fires once when the solver's own field at it passes its threshold
  function ev(it, cell, dp, q, t) {
    it.gone = true; it.t = t;
    var e = { kind: it.kind, id: it.id, cell: cell, dp: dp, q: q, t: t };
    DM.events.push(e); return e;
  }
  function peakQ(it) { var c, best = it.cells[0], q = -1; for (var k = 0; k < it.cells.length; k++) { c = it.cells[k]; if (Bf.qMax[c] > q) { q = Bf.qMax[c]; best = c; } } return best; }
  function qNow(c) { return 0.5 * Bf.rho[c] * Bf.u[c] * Bf.u[c]; }
  function checks(B, out) {
    var k, it, c, q, list, e;
    list = byKind.stopping;
    for (k = 0; k < list.length; k++) {
      it = list[k]; if (it.gone) continue;
      var si = B.stopCells.findIndex ? B.stopCells.findIndex(function (s) { return s.seg === it.seg; }) : -1;
      if (si < 0 || !(B.stopMax[si] > T.stopP)) continue;
      var dpNow = B.stopDp(si), sgn = dpNow !== 0 ? (dpNow > 0 ? 1 : -1) : 1, sc = B.stopCells[si];
      // the solver opened it in the substep the difference passed stopP (B.stopLimit); opening it here as well covers a
      // solver without that limit
      out.push(ev(it, sgn > 0 ? sc.a : sc.b, B.stopMax[si], qNow(sc.a), B.stopT && B.stopT[si] >= 0 ? B.stopT[si] : B.t));
      B.openStopping(it.seg); DM.stopGone[it.seg] = true; rebuild();
      spawn(it, spawnStopping(it, sgn * B.stopMax[si]));
    }
    if (DM.brattice) for (k = 0; k < byKind.brattice.length; k++) {
      it = byKind.brattice[k]; if (it.gone) continue;
      c = peakQ(it); q = B.qMax[c];
      if (q > T.bratticeQ) { out.push(ev(it, c, B.pMax[c], q, B.t)); spawn(it, spawnBrattice(it)); }
    }
    for (k = 0; k < byKind.belt.length; k++) {
      it = byKind.belt[k];
      if (!it.gone) { c = peakQ(it); q = B.qMax[c]; if (q > T.beltQ) { out.push(ev(it, c, B.pMax[c], q, B.t)); spawn(it, spawnBelt(it)); } }
      var ro = byKind.roller[k];
      if (it.gone && !ro.gone) {
        // the rollers go once the belt over them has gone and the wind since then passes rollerQ
        var cb = ro.cells[0], qb = 0;
        for (var j = 0; j < ro.cells.length; j++) { q = qNow(ro.cells[j]); if (q > qb) { qb = q; cb = ro.cells[j]; } }
        if (qb > ro.qSince) ro.qSince = qb;
        if (ro.qSince > T.rollerQ) { out.push(ev(ro, cb, B.pMax[cb], ro.qSince, B.t)); spawn(ro, spawnRollers(ro)); }
      }
    }
    it = byKind.doors[0];
    if (!it.gone && B.doorsOpen) out.push(ev(it, it.cell, B.pMax[it.cell], B.qMax[it.cell], B.doorsT === null ? B.t : B.doorsT));
    it = byKind.fanHousing[0];
    if (!it.gone && B.pMax[it.cell] > T.fanP) { e = ev(it, it.cell, B.pMax[it.cell], B.qMax[it.cell], B.t); out.push(e); DM.fan.off = true; spawn(it, spawnFan(B.pMax[it.cell])); }
    it = byKind.skip[0];
    c = skipCell(); it.cell = c;
    if (!it.gone && B.qMax[c] > T.skipQ) out.push(ev(it, c, B.pMax[c], B.qMax[c], B.t));
  }
  function skipCell() { var z = DM.skip.z0 + DM.skip.dz + L.skip.h / 2; return z < SHW.z0 ? SHW.seg.c0 : segCell(SHW.seg, z - SHW.z0); }

  // ---- machines: the solver slides them every substep (B.watch / B.slide); DM tells it where they are and reads them back
  var MACH = ["miner", "shuttle", "drill"];
  function watchList() {
    return MACH.map(function (m) {
      var M = DM.mach[m], G = L.mach[m], A = T.area[m], back = M.s - G.back, front = M.s + G.front, cs = [], x, c;
      for (x = back; x <= front + 1e-6; x += dx) { c = laneCell(G.y, x); if (cs.indexOf(c) < 0) cs.push(c); }
      // the face stops the miner and the drill rig; the miner's tail stops the shuttle car; nothing goes past the shafts
      var hi = m === "shuttle" ? DM.mach.miner.s - L.mach.miner.back - G.front - 0.3 - M.s : G.s0 - M.s;
      return { back: laneCell(G.y, back - 1), front: laneCell(G.y, Math.min(X_FACE - 0.5, front + 1)), cells: cs, area: A, cd: T.cd,
        gap: 1 - A / (RW * RH), mass: T.mass[m], mu: T.mu, lo: G.back + 0.5 - M.s, hi: Math.max(0, hi) };
    });
  }
  // (re)attach to B: the solver's slides start from zero, so what has slid so far is kept in M.base
  function attach(B) {
    MACH.forEach(function (m) { var M = DM.mach[m]; M.base = M.s; M.imp0 = M.imp; M.abs0 = M.abs; });
    B.watch(watchList()); B.stopLimit = T.stopP; DM.watching = B;
  }
  function machRead(B, out) {
    MACH.forEach(function (m, k) {
      var M = DM.mach[m], it = byKind[m][0];
      M.s = M.base + B.slide.x[k]; M.v = B.slide.v[k]; M.imp = M.imp0 + B.slide.imp[k]; M.abs = M.abs0 + B.slide.abs[k];
      if (B.slide.fMax[k] > M.fMax) { M.fMax = B.slide.fMax[k]; M.gMax = M.fMax / (T.mass[m] * g); }
      if (!it.gone && Math.abs(M.s - M.s0) >= T.shoved) {
        var c = laneCell(L.mach[m].y, M.s);
        out.push(ev(it, c, M.fMax / T.area[m], 0.5 * Bf.rho[c] * Bf.u[c] * Bf.u[c], Bf.t));
      }
    });
  }

  // ---- the lid on its hinge, and the skip on its rope
  var LID_M = T.lidKgM2 * L.door.w * L.door.w, LID_I = LID_M * L.door.w * L.door.w / 3, SA = Math.PI * SHF.R * SHF.R;
  DM.T.lidKg = LID_M;
  // the share of the jet out of the collar the lid still covers, tilted by a: it reaches w cos(a) from the hinge, and the
  // jet spans rc - R to rc + R
  function cover(a) { var f = (L.door.w * Math.cos(a) - (L.door.rc - SHF.R)) / (2 * SHF.R); return f < 0 ? 0 : f > 1 ? 1 : f; }
  function lidStep(h) {
    if (!Bf.doorsOpen) return;
    var D = L.door, c = SHF.seg.c1, a = DM.lid.a;
    var push = Math.max(0, Bf.p[c] - P0) + (Bf.u[c] > 0 ? 0.5 * Bf.rho[c] * Bf.u[c] * Bf.u[c] : 0);
    var tq = push * SA * D.rc * cover(a) - LID_M * g * D.w / 2 * Math.cos(a);
    DM.lid.w += tq / LID_I * h; DM.lid.a += DM.lid.w * h;
    if (DM.lid.a > Math.PI / 2) DM.lid.flung = true;
    if (DM.lid.a < 0) { DM.lid.a = 0; DM.lid.w = DM.lid.w < -0.05 ? -DM.lid.w * T.rest : 0; }
    if (DM.lid.a > D.aMax) { DM.lid.a = D.aMax; DM.lid.w = DM.lid.w > 0.05 ? -DM.lid.w * T.rest : 0; }
    var wasShut = REG.lidShut; if (wasShut === DM.lid.a <= 0.15) return;
    rebuild();
  }
  function skipStep(h) {
    var S = DM.skip, c = skipCell(), f = S.z0 + S.dz < SHW.z0 ? 0.3 : 1, u = Bf.u[c] * f;
    var F = T.cd * T.skipA * 0.5 * Bf.rho[c] * u * Math.abs(u), W = T.skipKg * g;
    if (S.dz > 0 || F > W) { S.v += (F - W) / T.skipKg * h; S.dz += S.v * h; }
    if (S.dz < 0) { S.dz = 0; S.v = 0; }
    var zMax = L.skip.maxZ - L.skip.h - S.z0; if (S.dz > zMax) { S.dz = zMax; S.v = 0; }
    // sway in the guides: a damped 1.5 Hz oscillator pushed by 15% of the wind's push (ours), within 0.1 m
    var om = 2 * Math.PI * 1.5;
    S.sv += (0.15 * F / T.skipKg - om * om * S.sx - 2 * 0.3 * om * S.sv) * h; S.sx += S.sv * h;
    if (S.sx > 0.1) { S.sx = 0.1; S.sv = -S.sv * T.rest; } else if (S.sx < -0.1) { S.sx = -0.1; S.sv = -S.sv * T.rest; }
  }

  // ---- one substep of a body
  // quaternions [w, x, y, z], written into the target in place (no allocation per substep)
  function qNorm(q) { var l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; return q; }
  // the turn taking x to the unit vector d, then the roll about x, into q
  function qLong(q, d, roll) {
    var w = 1 + d[0], a0, a1, a2, a3, l, c = Math.cos(roll / 2), sn = Math.sin(roll / 2);
    if (w < 1e-6) { a0 = 0; a1 = 0; a2 = 0; a3 = 1; }
    else { l = Math.sqrt(w * w + d[2] * d[2] + d[1] * d[1]); a0 = w / l; a1 = 0; a2 = -d[2] / l; a3 = d[1] / l; }
    // (a0, a1, a2, a3) times (c, sn, 0, 0)
    q[0] = a0 * c - a1 * sn; q[1] = a0 * sn + a1 * c; q[2] = a2 * c + a3 * sn; q[3] = a3 * c - a2 * sn;
  }
  function stepBody(b, h) {
    var p = b.p, v = b.v, k, rx, ry, rz, rel, f, gm;
    airAt(p[0], p[1], p[2]);
    k = 0.5 * AR * b.cda / b.m;
    rx = AX - v[0]; ry = AY - v[1]; rz = AZ - v[2]; rel = Math.sqrt(rx * rx + ry * ry + rz * rz);
    f = k * rel * h; f = f / (1 + f);
    v[0] += rx * f; v[1] += ry * f; v[2] += rz * f;
    gm = b.vol / b.m;
    v[0] -= GX * gm * h; v[1] -= GY * gm * h; v[2] -= (GZ * gm + g) * h;
    p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h;
    if (p[2] > b.zMax) b.zMax = p[2];
    b.contact = collide(b);
    if (b.long) {
      // lined up with the passage (level in the open air), rolling
      var ax = b.ax, t = Math.min(1, h / 0.15), dX = DXa, dY = DYa, dZ = DZa, sg;
      if (AC < 0) { dX = Math.abs(v[0]) + 1e-3 > Math.abs(v[1]) ? 1 : 0; dY = 1 - dX; dZ = 0; }
      sg = ax[0] * dX + ax[1] * dY + ax[2] * dZ < 0 ? -1 : 1;
      ax[0] += (sg * dX - ax[0]) * t; ax[1] += (sg * dY - ax[1]) * t; ax[2] += (sg * dZ - ax[2]) * t;
      var la = Math.hypot(ax[0], ax[1], ax[2]) || 1; ax[0] /= la; ax[1] /= la; ax[2] /= la;
      if (b.contact) b.rollW *= Math.exp(-6 * h);
      b.roll += b.rollW * h;
      qLong(b.q, ax, b.roll);
    } else if (!b.upright) {
      var w = b.w;
      if (b.contact) { var dmp = Math.exp(-4 * h); w[0] *= dmp; w[1] *= dmp; w[2] *= dmp; }
      // dq/dt = 0.5 (0, w) q
      var q = b.q, q0 = q[0], q1 = q[1], q2 = q[2], q3 = q[3], hh = 0.5 * h;
      q[0] += hh * (-w[0] * q1 - w[1] * q2 - w[2] * q3); q[1] += hh * (w[0] * q0 + w[1] * q3 - w[2] * q2);
      q[2] += hh * (-w[0] * q3 + w[1] * q0 + w[2] * q1); q[3] += hh * (w[0] * q2 - w[1] * q1 + w[2] * q0);
      qNorm(q);
    }
  }
  function collide(b) {
    var p = b.p, v = b.v, r = b.r, nx, ny, nz, d, vn, jn, tx, ty, tz, vt, dv;
    if (inside(p[0], p[1], p[2], r)) return false;
    project(p[0], p[1], p[2], r);
    nx = PX - p[0]; ny = PY - p[1]; nz = PZ - p[2]; d = Math.sqrt(nx * nx + ny * ny + nz * nz);
    p[0] = PX; p[1] = PY; p[2] = PZ;
    if (d < 1e-12) return true;
    nx /= d; ny /= d; nz /= d;
    vn = v[0] * nx + v[1] * ny + v[2] * nz;
    if (vn < 0) {
      jn = -(1 + T.rest) * vn;
      v[0] += jn * nx; v[1] += jn * ny; v[2] += jn * nz;
      vn = v[0] * nx + v[1] * ny + v[2] * nz;
      tx = v[0] - vn * nx; ty = v[1] - vn * ny; tz = v[2] - vn * nz; vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (vt > 1e-9) { dv = Math.min(vt, T.mu * jn) / vt; v[0] -= tx * dv; v[1] -= ty * dv; v[2] -= tz * dv; }
      if (!b.long && !b.upright && vt > 1e-9) {
        // a hit sets it rolling the way it slides: w towards (v_t x n) / r
        var wx = (ty * nz - tz * ny) / r, wy = (tz * nx - tx * nz) / r, wz = (tx * ny - ty * nx) / r, w = b.w;
        w[0] += (wx - w[0]) * 0.3; w[1] += (wy - w[1]) * 0.3; w[2] += (wz - w[2]) * 0.3;
      }
      if (jn > 1) b.hits++;
    }
    return true;
  }
  // can the air here move a resting piece? (drag plus pressure gradient against friction)
  function canMove(b) {
    airAt(b.p[0], b.p[1], b.p[2]);
    var u2 = AX * AX + AY * AY + AZ * AZ, a = 0.5 * AR * b.cda / b.m * u2 + Math.hypot(GX, GY, GZ) * b.vol / b.m;
    return a > T.mu * g || AZ * Math.abs(AZ) * 0.5 * AR * b.cda / b.m > g;
  }

  // ---- the update: checks, then everything loose moves on to B.t
  DM.update = function (B) {
    Bf = B;
    var out = [];
    if (B.t < DM.t - 1e-9) { DM.t = B.t; DM.watching = null; }   // B was loaded again: the wreck stays, the clock follows
    if (DM.watching !== B) attach(B);
    var dt = B.t - DM.t;
    checks(B, out);
    machRead(B, out);
    if (dt > 0) {
      var k, b, ns, h, s;
      // the lid and the skip in substeps of at most 5 ms (the machines move inside the solver)
      ns = Math.min(400, Math.max(1, Math.ceil(dt / 0.005))); h = dt / ns;
      for (s = 0; s < ns; s++) { lidStep(h); skipStep(h); }
      // each piece in its own substeps: at most 10 ms, and short enough that it moves no more than 0.25 m in one
      // (the air it reads is B's at B.t throughout, so pieces do not need to step together)
      for (k = 0; k < DM.bodies.length; k++) {
        b = DM.bodies[k];
        if (b.sleep) { if (canMove(b)) b.sleep = false; else continue; }
        ns = Math.min(200, Math.max(1, Math.ceil(dt / 0.01), Math.ceil(Math.hypot(b.v[0], b.v[1], b.v[2]) * dt / 0.25))); h = dt / ns;
        for (s = 0; s < ns; s++) stepBody(b, h);
      }
      for (k = 0; k < DM.bodies.length; k++) {
        b = DM.bodies[k];
        if (!b.sleep && b.contact && Math.hypot(b.v[0], b.v[1], b.v[2]) < 0.05 && !canMove(b)) { b.sleep = true; b.v[0] = b.v[1] = b.v[2] = 0; b.w[0] = b.w[1] = b.w[2] = 0; b.rollW = 0; }
      }
      DM.t = B.t;
    }
    return out;
  };

  // the 3x4 matrix [r00 r01 r02 r10 r11 r12 r20 r21 r22 tx ty tz] that moves a piece from where it was made (around c0)
  // to where it is now
  DM.matrix = function (b) {
    var q = b.q, w = q[0], x = q[1], y = q[2], z = q[3];
    var R = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
      2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)], c = b.c0;
    return [R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8],
      b.p[0] - (R[0] * c[0] + R[1] * c[1] + R[2] * c[2]), b.p[1] - (R[3] * c[0] + R[4] * c[1] + R[5] * c[2]), b.p[2] - (R[6] * c[0] + R[7] * c[1] + R[8] * c[2])];
  };
  DM.reset();
  return DM;
}
