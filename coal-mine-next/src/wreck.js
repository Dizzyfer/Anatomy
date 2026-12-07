// Fig 38 Coal mine v2: the destruction. Plain script (no imports, no exports): the page inlines it after models.js and
// blast.js, and the tests load it with new Function. No DOM: everything here is a function of the blast's state (B) and the
// mine's parts (P), so it could run in a worker beside the solver; the page only draws from W's state.
//
// makeWreck(L, P, opt) returns W. W.onSub(B, h) is chained into the blast's per-substep hook (B.onSub), so no load is ever
// missed between frames; W.update(B, dt) hands back the events since the last call and, once the blast is over, lets what
// is still moving come to rest.
//
// 1. Machines (the miner, the shuttle cars, the bolter, the feeder, the supply vehicle, the carrier): rigid bodies that slide
//    along their own axis on the floor. They are no step in the solver's faces' flow area (Ruling 28), though they keep their
//    volume (Ruling 29: their cells' own area is less by their share, the gas squeezed or let out as they move; a machine over
//    the lip frees it, and stays in the drag table while it is in a cell): the solver takes a drag sink
//    from the gas for them,
//        F = 0.5 rho Cd (u - v)|u - v| blockA / (1 - beta)^2
//    (beta their share of the section, the duct-blockage correction; Cd 1.0 for a sharp-edged box, models.js BODY_CD), with
//    the gas's speed relative to theirs, and the body gets exactly that force: the gas's momentum lost to it, and the work
//    F v it does on it booked in the solver's ledger. Their blockage still counts in the blockage ratio that drives the flame.
//    Against Coulomb friction 0.6 (static and sliding); restitution 0.25 against walls and each other.
//    A machine that slides off the end of the roadway over a shaft becomes a free body (below) and falls down the shaft.
// 2. The conveyances (the skips and the cage): on their guides in the winding shaft, loaded the same way along the shaft
//    (the drag of the gas going past them), under gravity. The cage stands on its keeps at pit bottom and a skip hangs on its rope:
//    neither can go below where it was when the blast came (the keeps and the ropes are not modelled to fail); lifted, it
//    falls back onto them (restitution 0.25). Above the collar the collar jet loads it; the crash beams under the sheave
//    deck stop it at the top.
// 3. Debris: what the blast breaks (stoppings, the seal, belt structure, roller sets, lights, cables, vent tubing, mesh,
//    roof supports) breaks at a threshold on the peak static overpressure (B.pMax) or dynamic pressure (B.qMax) in its cell,
//    each cited or labelled ours (WRECK.brk). It comes out of the blockage table (P.breakItem) and leaves rigid pieces:
//    boxes that translate and rotate (never squash), driven by drag and gravity, colliding with the floor, roof, ribs,
//    shaft walls, the sump and the ground. A piece can be carried up a shaft and out of its collar if the wind holds it.
//    At most WRECK.maxDebris pieces; past that a broken thing leaves none.
// 4. Charring: every part's char is 1 - exp(-I / I0), I = the time integral of (T - 600 K)+ of the gas round it
//    (WRECK.charT, charI0). Coal dust caught in the flame cokes (coke per cell: the most dust seen while it burnt).
// 5. The collars: the upcast's explosion doors (two hinged leaves flung open by the collar jet once the solver lifts them),
//    the fan casing (damaged over a labelled overpressure at the upcast collar), the headframe (in the downcast collar's
//    jet: damaged over a labelled dynamic pressure at the sheave deck), and the pieces they throw.
// Damage follows the solver only: nothing breaks or moves until its own cell's pressure (or the flame) has got there.
// Units: SI; pressures in Pa (kPa in events), times in s of blast time (B.t).
const WRECK = {
  g: 9.81,
  mu: 0.6,          // Coulomb friction, machines and debris on the floor and walls (the brief's figure)
  e: 0.25,          // restitution (the brief's figure); below eMin m/s an impact doesn't bounce (ours: lets things come to rest)
  eMin: 0.5,
  Cd: 1.0,          // drag coefficient of a bluff body, as the solver's obstacle drag (BLAST.Cd, ours)
  charT: 600,       // K: surfaces darken by the time integral of the gas temperature above this (the brief)
  charI0: 1500,     // K s: char = 1 - exp(-I / charI0). Ours: about a second of burnt gas at 2,100 K. Exposed paint, rubber and
                    // cable sheaths under the 100-200 kW/m2 such gas gives would reach their pyrolysis temperatures within about
                    // a second (thermally thick surface, t ~ (pi/4) k rho c (dT)^2 / q^2); a scale, not a measured charring law
  cokeMec: 0.080,   // kg/m3: dust in the flame at the coal's minimum explosible concentration counts as fully coked (Cashdollar 1996)
  jetB: 6,          // the round free jet's centreline: U = U0 min(1, B D / z) (B about 5.8-6.1, Pope 2000, Turbulent Flows ch. 5)
  jetS: 0.1,        // its spreading: the jet's half-width grows 0.1 m per m (Pope 2000, about 0.094 to 0.1)
  hD: 0.008,        // s: debris and free bodies take steps of this much blast time (ours; walls are half-spaces: only a piece faster
                    // than 56 m/s could pass through a standing stopping, 0.45 m thick, in one step)
  maxDebris: 900,   // the most debris pieces at once (ours: the phone's budget; README)
  // the breakables, and what breaks them. Things that separate two volumes or close one off (stoppings, the seal, the explosion
  // doors, the fan's casing) fail by the static pressure across them. Everything else hangs or stands in the roadway with the
  // gas all round it, so the static overpressure nets to almost nothing on it: it fails by drag, keyed on the peak dynamic
  // pressure 0.5 rho u^2 in its cell (q, Pa), counted only once the blast's pressure or flame has got there. The fittings are
  // made for a coal mine (the lights are flameproof fittings with thick glass, type-tested far beyond these pressures; they are
  // torn off their brackets, not shattered). Every figure is ours, an estimate of the drag that pulls the thing off its
  // fixings; every one is under 0.05 MPa dynamic, the band that holds on both grids (Ruling 20).
  brk: {
    stopping: { kPa: 52, src: "NIOSH RI 9676 (Weiss et al. 2008): dry-stacked solid block, across it (B.stopDp)" },
    seal: { src: "its rating across it (B.sealDp): 827 kPa (120 psi) or 345 kPa (50 psi), 30 CFR 75.335; above the 0.3 MPa band" },
    ventTube: { q: 5000, src: "ours: flexible tubing on wire clips, at the cables' level (Ruling 27)" },
    cable: { q: 5000, src: "ours: lifted off its hooks" },
    light: { q: 10000, src: "ours: a flameproof fitting torn off its rib brackets (not shattered)" },
    beltBay: { q: 15000, src: "ours: belt stands and stringers pulled apart and off the floor" },
    rollers: { q: 15000, src: "ours: the idler sets go with the structure they sit in" },
    mesh: { q: 20000, src: "ours: rib mesh torn off its bolts" },
    support: { q: 40000, src: "ours: steel sets knocked out from their blocking" },
  },
  fanKPa: 13.8,     // the fan casing is damaged over this at the upcast collar (ours: sheet steel as Lees' metal panels, 6.9-13.8 kPa, the high end)
  headQ: 20700,     // Pa dynamic at the sheave deck: the headframe's bin and deck plating are torn off (ours: Lees' steel frames, 20.7 kPa, taken as the jet's dynamic pressure)
  doors: { mass: 1500, w: 3.6, len: 7.2 }, // the upcast's explosion doors: two leaves 7.2 x 3.6 m hinged on the collar's sides, 1.5 t each (ours)
  keepsV: 12,       // m/s: a conveyance coming back down onto its keeps (the cage) or its rope (a skip) faster than this goes through
                    // them and on down the shaft to the sump. Ours, from a rope snatch: a slack winding rope arresting a falling
                    // conveyance peaks at T = m g + v sqrt(k m), k = E A / L (steel wire rope E about 100 GPa, a 38 mm rope about
                    // 6.8 cm2 of steel, about 250 m of it): with a breaking load about 7 times the static (the factor of safety
                    // winding rules ask for) a 9 t cage parts it at about 10 to 15 m/s; 12 m/s stands for that and for the keeps
  roll: 3,          // 1/s: a piece touching the floor or a wall loses its spin at this rate (rolling resistance, ours)
};

function makeWreck(L, P, opt) {
  opt = opt || {};
  const C = Object.assign({}, WRECK, opt.consts || {});
  if (opt.maxDebris) C.maxDebris = opt.maxDebris; // (the page's lower cap on a phone)
  const D = L.dims, F = D.floor, TOP = F + D.roadH, HW = D.roadW / 2, SX = D.shaftX, SR = D.shaftR, FS = F - D.sump, ZC = D.zc, g = C.g;
  const NC = L.cells.length;
  // ---- the mine as solid geometry: roadways (boxes in plan between floor and roof), shaft columns, the ground ----
  const segDir = L.segs.map((s) => { const d = [s.p1[0] - s.p0[0], s.p1[1] - s.p0[1], s.p1[2] - s.p0[2]], n = Math.hypot(d[0], d[1], d[2]); return [d[0] / n, d[1] / n, d[2] / n]; });
  const RECTS = [];
  for (const s of L.segs) {
    if (s.kind === "shaft") continue;
    // (a roadway into a cross junction runs on through it; one into a shaft runs on until its ribs meet the shaft's round wall,
    // so the corners there are open roadway, as the sliding machines see them, not two horns of rock)
    const d = segDir[s.id], ext = (nid) => { const n = L.nodes[nid]; if (n.kind !== "junction") return 0; return n.segs.every((k) => L.segs[k].kind !== "shaft") ? HW : SR - Math.sqrt(Math.max(0, SR * SR - HW * HW)); };
    const ea = ext(s.a), eb = ext(s.b), x0 = s.p0[0] - d[0] * ea, y0 = s.p0[1] - d[1] * ea, x1 = s.p1[0] + d[0] * eb, y1 = s.p1[1] + d[1] * eb;
    const wx = Math.abs(d[1]) * HW, wy = Math.abs(d[0]) * HW;
    RECTS.push([Math.min(x0, x1) - wx, Math.min(y0, y1) - wy, Math.max(x0, x1) + wx, Math.max(y0, y1) + wy]);
  }
  RECTS.push([24, -10, 32, -HW]); // the refuge chamber's niche off the intake at pit bottom
  const DISCS = [[SX, D.yIntake], [SX, D.yReturn]];
  // the stoppings (across their cut-throughs, along x) and the seal (across the old entry, along y) are walls while they stand
  const WALLS = P.breakables.filter((b) => b.kind === "stopping" || b.kind === "seal").map((b) => b.kind === "stopping"
    ? { b, ax: "y", x0: b.pos[0] - HW, x1: b.pos[0] + HW, y0: b.pos[1] - 0.225, y1: b.pos[1] + 0.225 }
    : { b, ax: "x", x0: b.pos[0] - 0.6, x1: b.pos[0] + 0.6, y0: b.pos[1] - HW, y1: b.pos[1] + HW });
  const WALLIN = []; // per roadway box: whether a stopping or the seal stands in it
  RECTS.forEach((r, k) => { WALLIN[k] = WALLS.some((w) => w.x1 > r[0] && w.x0 < r[2] && w.y1 > r[1] && w.y0 < r[3]); });
  const inRect = (x, y) => { for (let k = 0; k < RECTS.length; k++) { const r = RECTS[k]; if (x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) return k; } return -1; };
  const nearDisc = (x, y) => DISCS.some((d) => Math.hypot(x - d[0], y - d[1]) <= SR + 0.5);
  const inDisc = (x, y) => { for (let k = 0; k < 2; k++) { const dx = x - DISCS[k][0], dy = y - DISCS[k][1]; if (dx * dx + dy * dy <= SR * SR) return k; } return -1; };
  // a point q against the solid mine, for a body whose centre is c: how deep it is in (0 if it isn't), the push-out normal in N
  const N = [0, 0, 0];
  let hitS = -1; // (which conveyance the last contact was with, in SOLID's order, which is gbod's; -1 for the mine)
  // (hot path: a corner inside the body's own roadway box, between floor and roof, with no standing wall in that box, is clear)
  // the conveyances in the winding shaft (the cage, the skips) are solid to anything free, where they are now: a point inside
  // one is pushed out through its nearest face
  const SOLID = [];
  function contact(q, c, home) {
    const x = q[0], y = q[1], z = q[2];
    hitS = -1;
    for (let k = 0; k < SOLID.length; k++) {
      const it = SOLID[k], m = it.m, hx = it.dims[0] / 2, hy = it.dims[1] / 2, z0 = m[11], z1 = m[11] + it.dims[2];
      if (z < z0 || z > z1 || x < m[9] - hx || x > m[9] + hx || y < m[10] - hy || y > m[10] + hy) continue;
      const o = [x - (m[9] - hx), m[9] + hx - x, y - (m[10] - hy), m[10] + hy - y, z - z0, z1 - z];
      // (out through its roof if the body's centre is above it, its floor if below, as the rock goes by the centre: a corner
      // deep in it is not flipped out through a side)
      let j = 0;
      if (c[2] >= z1) j = 5; else if (c[2] <= z0) j = 4; else for (let i = 1; i < 6; i++) if (o[i] < o[j]) j = i;
      N[0] = j === 0 ? -1 : j === 1 ? 1 : 0; N[1] = j === 2 ? -1 : j === 3 ? 1 : 0; N[2] = j === 4 ? -1 : j === 5 ? 1 : 0;
      hitS = k; return o[j];
    }
    if (home >= 0 && z >= F && z <= TOP && !WALLIN[home]) { const r = RECTS[home]; if (x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) return 0; }
    if (inDisc(x, y) >= 0) { if (z < FS) { N[0] = 0; N[1] = 0; N[2] = 1; return FS - z; } return 0; } // a shaft: open but for the sump floor
    if (z >= 0) return 0; // the open air over the ground
    const r = inRect(x, y);
    if (r >= 0) {
      if (z >= F && z <= TOP) {
        // an intact stopping or seal: a wall across its roadway, pushed out to the side the body is on
        for (let k = 0; k < WALLS.length; k++) {
          const w = WALLS[k]; if (w.b.broken || x < w.x0 || x > w.x1 || y < w.y0 || y > w.y1) continue;
          if (w.ax === "y") { const side = c[1] >= (w.y0 + w.y1) / 2 ? 1 : -1; N[0] = 0; N[1] = side; N[2] = 0; return side > 0 ? w.y1 - y : y - w.y0; }
          const side = c[0] >= (w.x0 + w.x1) / 2 ? 1 : -1; N[0] = side; N[1] = 0; N[2] = 0; return side > 0 ? w.x1 - x : x - w.x0;
        }
        return 0;
      }
      // under the floor or over the roof: out through the nearer of the two, the roadway's floor or roof, or (for a body whose
      // centre is over a shaft) the shaft's round wall: so a corner pushed into the brow over the shaft's mouth, or into the
      // lip's face under the floor, goes back into the shaft, not through metres of rock to the roadway
      const dv = z < F ? F - z : z - TOP, cd = inDisc(c[0], c[1]);
      if (cd >= 0) { const dx = x - DISCS[cd][0], dy = y - DISCS[cd][1], rr = Math.hypot(dx, dy) || 1; if (rr - SR < dv) { N[0] = -dx / rr; N[1] = -dy / rr; N[2] = 0; return rr - SR; } }
      if (z < F) { N[0] = 0; N[1] = 0; N[2] = 1; return dv; }
      N[0] = 0; N[1] = 0; N[2] = -1; return dv;
    }
    // in the rock: a rib, a shaft's wall, or the ground, by where the body's centre is
    const cd = inDisc(c[0], c[1]);
    if (cd >= 0 && (c[2] < F || c[2] > TOP || inRect(x, y) < 0)) {
      if (c[2] > 0 && z > -1) { N[0] = 0; N[1] = 0; N[2] = 1; return -z; }
      const dx = x - DISCS[cd][0], dy = y - DISCS[cd][1], rr = Math.hypot(dx, dy) || 1;
      N[0] = -dx / rr; N[1] = -dy / rr; N[2] = 0; return rr - SR;
    }
    if (c[2] > -0.5) { N[0] = 0; N[1] = 0; N[2] = 1; return -z; } // above the ground: the ground
    let h = inRect(c[0], c[1]);
    if (h < 0) { let bd = Infinity; for (let k = 0; k < RECTS.length; k++) { const R2 = RECTS[k], dd = Math.max(R2[0] - c[0], c[0] - R2[2], R2[1] - c[1], c[1] - R2[3]); if (dd < bd) { bd = dd; h = k; } } }
    const R1 = RECTS[h], o = [R1[0] - x, x - R1[2], R1[1] - y, y - R1[3]];
    let k = 0; for (let j = 1; j < 4; j++) if (o[j] > o[k]) k = j;
    if (!(o[k] > 0)) { if (z < F) { N[0] = 0; N[1] = 0; N[2] = 1; return F - z; } N[0] = 0; N[1] = 0; N[2] = -1; return Math.max(0, z - TOP); }
    N[0] = k === 0 ? 1 : k === 1 ? -1 : 0; N[1] = k === 2 ? 1 : k === 3 ? -1 : 0; N[2] = 0; return o[k];
  }
  // in bounds: underground in a roadway or shaft (with a metre's slack), or on or over the ground within 400 m of the shafts
  function inBounds(p) {
    if (!(Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]))) return false;
    if (inDisc(p[0], p[1]) >= 0) return p[2] >= FS - 1 && p[2] < 2000;
    if (p[2] >= -1) return Math.hypot(p[0] - SX, p[1]) < 400 && p[2] < 2000;
    return p[2] >= F - 1 && p[2] <= TOP + 1 && (inRect(p[0], p[1]) >= 0 || RECTS.some((r) => p[0] > r[0] - 1 && p[0] < r[2] + 1 && p[1] > r[1] - 1 && p[1] < r[3] + 1));
  }

  // ---- the gas at a point, from the blast cells (current state, between substeps) ----
  let B = null, Bc = null, map = null;
  const G = { u: [0, 0, 0], rho: 1.2, p: 101325, cell: -1, b: -1 };
  const pOf = (b) => { const A = Bc.A[b], m = Bc.U0[b]; return 0.25 * (Bc.U2[b] / A - (0.5 * Bc.U1[b] * Bc.U1[b]) / (m * A)); }; // gamma 1.25 (BLAST.gamma)
  const uOf = (b) => Bc.U1[b] / Bc.U0[b], rhoOf = (b) => Bc.U0[b] / Bc.A[b];
  const collarCell = [-1, -1]; // the top layout cell of each shaft
  {
    const sW = L.segs.find((s) => s.name === "shaftW"), sF = L.segs.find((s) => s.name === "shaftF");
    if (sW) collarCell[0] = sW.cells[sW.n - 1]; if (sF) collarCell[1] = sF.cells[sF.n - 1];
  }
  // the collar jet: up out of a collar while the gas there flows out; it keeps the exit's speed for B D (about 36 m), then
  // falls off as D / z; its half-width grows from the shaft's radius by jetS a metre. Outside it the air is still.
  function jet(x, y, z, out) {
    out.u[0] = 0; out.u[1] = 0; out.u[2] = 0; out.rho = 1.2; out.p = 101325; out.cell = -1; out.b = -1;
    if (!B) return;
    for (let k = 0; k < 2; k++) {
      const cc = collarCell[k]; if (cc < 0) continue;
      const b = map[cc], u0 = uOf(b); if (!(u0 > 0)) continue;
      const r = Math.hypot(x - DISCS[k][0], y - DISCS[k][1]), half = SR + C.jetS * Math.max(0, z);
      if (r > half) continue;
      const zz = Math.max(z, 0.01), U = u0 * Math.min(1, (C.jetB * 2 * SR) / zz) * Math.max(0, 1 - (r / half) * (r / half));
      out.u[2] = U; out.rho = rhoOf(b); return;
    }
  }
  // the layout cell a point is in, starting from a guess (cheap when it hasn't moved out of it)
  function cellNear(p, guess) {
    if (guess >= 0) {
      const c = L.cells[guess], s = L.segs[c.seg], d = segDir[s.id];
      const al = (p[0] - s.p0[0]) * d[0] + (p[1] - s.p0[1]) * d[1] + (p[2] - s.p0[2]) * d[2], k = Math.floor((al / s.len) * s.n);
      if (k >= 0 && k < s.n) {
        const lx = p[0] - (s.p0[0] + d[0] * al), ly = p[1] - (s.p0[1] + d[1] * al), lz = p[2] - (s.p0[2] + d[2] * al);
        const ok = s.kind === "shaft" ? lx * lx + ly * ly <= SR * SR : Math.hypot(lx, ly) <= HW && Math.abs(lz) <= D.roadH / 2;
        if (ok) return s.cell0 + k;
      }
    }
    return L.cellAt(p[0], p[1], p[2]);
  }
  // the gas at p: G.u (world vector), G.rho, G.p; body.cell is the cell hint, updated
  function gasAt(p, body) {
    if (p[2] > 0 && inDisc(p[0], p[1]) < 0 || p[2] > 0.5) { jet(p[0], p[1], p[2], G); body.cell = -1; return G; }
    const c = cellNear(p, body.cell); body.cell = c;
    if (c < 0 || !B) { G.u[0] = 0; G.u[1] = 0; G.u[2] = 0; G.rho = B ? rhoOf(map[shaftBottom(p)]) : 1.2; G.p = 101325; G.cell = -1; G.b = -1; return G; }
    const b = map[c], d = segDir[L.cells[c].seg], u = uOf(b);
    G.u[0] = u * d[0]; G.u[1] = u * d[1]; G.u[2] = u * d[2]; G.rho = rhoOf(b); G.p = pOf(b); G.cell = c; G.b = b; return G;
  }
  // the sump and anything else below the shafts' cells: the gas there is the bottom cell's, at rest
  const shaftBottom = (p) => { const s = L.segs.find((q) => q.kind === "shaft" && Math.hypot(p[0] - q.p0[0], p[1] - q.p0[1]) <= SR + 1); return s ? s.cells[0] : 0; };

  // ---- the parts: machines, conveyances, breakables ----
  const BODY_IDS = P.items.filter((it) => (it.vehicle || it.kind === "feeder") && it.mass > 0).map((it) => it.id);
  const bodies = [], byId = {}, debris = [], events = [], said = new Set();
  let queue = [];
  const say = (kind, id, t, kPa, extra) => { const key = kind + ":" + id; if (said.has(key)) return; said.add(key); const e = Object.assign({ kind, id, t, kPa: Math.round(kPa * 10) / 10 }, extra || {}); events.push(e); queue.push(e); };
  // a machine on the floor: its own axis (x of its frame, in plan), its hull along that axis
  function mkBody(it) {
    const m = it.m, guide = it.axis === "z";
    const b = { id: it.id, kind: it.kind, item: it, mass: it.mass, blockA: it.blockA, dims: it.dims.slice(), m0: m.slice(), mode: guide ? "guide" : "rest", s: 0, v: 0, cell: -1,
      peakF: 0, peakKPa: 0, peakG: 0, disp: 0, vmax: 0, fate: "still", tMove: Infinity, I: 0, free: null, lip: null, velOn: null, q: 0, cf: 0 };
    if (guide) { b.z0 = m[11]; b.z = m[11]; b.zMin = m[11]; b.zMax = 31 - it.dims[2]; } // 31 m: the crash beams under the sheave deck (surfacePlant H1)
    else { b.ax = [m[0], m[3]]; const n = Math.hypot(b.ax[0], b.ax[1]); b.ax[0] /= n; b.ax[1] /= n; b.ax3 = [b.ax[0], b.ax[1], 0]; b.lo = it.hull ? it.hull[0] : -it.dims[0] / 2; b.hi = it.hull ? it.hull[1] : it.dims[0] / 2; b.c0 = [m[9], m[10]]; }
    return b;
  }
  // how far a machine can go along its axis either way before its end meets a wall (a rib, the face) or the lip of a shaft:
  // cast from the middle of its hull, so an end already over a lip comes out negative
  function reach(bd) {
    const out = [], hc = (bd.hi + bd.lo) / 2, half = (bd.hi - bd.lo) / 2, x0 = bd.c0[0] + bd.ax[0] * (bd.s + hc), y0 = bd.c0[1] + bd.ax[1] * (bd.s + hc);
    for (const sgn of [1, -1]) {
      let d = 0, what = "wall";
      for (; d < 600; d += 0.25) {
        const x = x0 + bd.ax[0] * sgn * d, y = y0 + bd.ax[1] * sgn * d;
        if (inDisc(x, y) >= 0 || (inRect(x, y) < 0 && nearDisc(x, y))) { what = "shaft"; break; } // (the roadway meets the shaft's round wall: the sliver between counts as the lip)
        if (inRect(x, y) < 0) break;
      }
      out.push({ d: what === "shaft" ? d - half : Math.max(0, d - 0.05 - half), what });
    }
    bd.room = { fwd: out[0], back: out[1], at: bd.s };
  }
  const brks = P.breakables;
  let live = [], vbod = [], gbod = [], perCell = new Map(), walls = [], cellsP = [];
  const I = { N: 0, b: null, coke: null }; // per blast cell: the temperature integral and the coke
  let armed = false, accD = 0, areaDirty = 0, tNow = 0, charOn = true;
  const ledger = { dm: 0, dE: 0, n: 0, m0: 0, E0: 0 };
  const doors = { open: false, t: Infinity, a: [0, 0], w: [0, 0] }, surf = { fan: false, headframe: false, tFan: Infinity, tHead: Infinity };
  const sealPk = { kPa: 0 };
  const W = { consts: C, bodies, byId, debris, events, doors, surf, ledger, seal: sealPk, contact, inBounds, RECTS, DISCS };

  function arm(Bb) {
    bind(Bb); armed = true;
    for (const id of BODY_IDS) if (!byId[id]) { const b = mkBody(P.byId[id]); bodies.push(b); byId[id] = b; }
    // (and where its cells were last mapped: P.place re-maps an item only after it has moved 0.4 m, so a reset puts it back
    // there first, to give the solver exactly the blockage it had)
    for (const b of bodies) { const it = b.item; b.was = { cells: it.cells.slice(), key: it.cellKey, lastP: it.lastP && it.lastP.slice(), cell: it.cell }; }
    for (const b of bodies) { b.m0 = b.item.m.slice(); if (b.mode === "guide") { b.z0 = b.item.m[11]; b.z = b.z0; b.zMin = b.z0; } else { b.c0 = [b.item.m[9], b.item.m[10]]; reach(b); } }
    vbod = bodies.filter((b) => b.mode !== "guide"); gbod = bodies.filter((b) => b.mode === "guide");
    SOLID.length = 0; for (const b of gbod) SOLID.push(b.item);
    lists();
    const t = Bb.totals(); ledger.m0 = t.mass; ledger.E0 = t.en;
  }
  function lists() {
    live = brks.filter((b) => !b.broken);
    // the breakables by blast cell (all but the stoppings and the seal, checked across them every substep), with the lowest
    // static and dynamic thresholds among them, so a substep only looks at cells whose peak has passed one
    perCell = new Map(); walls = [];
    for (const b of live) {
      if (b.kind === "stopping" || b.kind === "seal") { walls.push(b); continue; }
      const th = C.brk[b.kind]; if (!th || b.cell < 0) continue;
      const bc = map[b.cell]; let e = perCell.get(bc); if (!e) { e = { list: [], p: Infinity, q: Infinity }; perCell.set(bc, e); }
      e.list.push(b); if (th.p) e.p = Math.min(e.p, th.p); if (th.q) e.q = Math.min(e.q, th.q);
    }
    cellsP = [...perCell.keys()];
  }
  function bind(Bb) {
    B = Bb; Bc = Bb.cells; map = Bb.map;
    if (I.N !== Bb.N) { I.N = Bb.N; I.b = new Float64Array(Bb.N); I.coke = new Float64Array(Bb.N); }
  }
  W.arm = (Bb) => { if (!armed) arm(Bb); return W; };
  // a blast starting (B loaded and lit): the first arms the wreck; a later one (before a reset) finds the mine as the last one
  // left it, so the stoppings that went stay open in the solver too
  W.start = function (Bb) {
    if (!armed) { arm(Bb); return W; }
    bind(Bb); accD = 0;
    for (const b of brks) if (b.broken && b.kind === "stopping") Bb.openStopping(b.n);
    lists(); // (from what is still standing; the bodies keep their state)
    return W;
  };

  // ---- the machines along the floor ----
  const lastB = { lo: -1, hi: -1 };
  // the load along a body's axis, exactly as the solver took it from the gas over the last substep (Ruling 28): in each cell it
  // stands in, its share (by drag area) of the movable drag there (B.cells.FM, along the segment), turned onto its own axis.
  // Nothing else: no end faces, no other drag. bd.q: the dynamic pressure of the gas's speed relative to its own over its
  // cells (for the force coefficient seen, F / (q blockA)). Null where it is in no cell (a skip in the sump or the loading
  // pocket, a conveyance up in the headframe)
  function loadAlong(bd, ax) {
    const it = bd.item, cs = it.cells, n = cs.length;
    if (!n) return null;
    let Fx = 0, Q = 0;
    for (let k = 0; k < n; k++) {
      const i = cs[k], b = map[i], d = segDir[L.cells[i].seg], c = d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2];
      if (Bc.CdM[b] > 0) Fx += (P.movDrag(it, i) / Bc.CdM[b]) * Bc.FM[b] * c;
      const ur = uOf(b) * c - bd.v; Q += (0.5 * rhoOf(b) * ur * Math.abs(ur)) / n;
    }
    bd.q = Q;
    return Fx;
  }
  // the bodies' speeds for the solver (per layout cell, along its segment), and its drag tables where they moved
  const velCells = [];
  function speeds() {
    if (!L.setVel) return;
    velCells.length = 0;
    for (const bd of bodies) {
      if (bd.mode === "free") {
        const on = bd.item.cells, fv = bd.free.vel;
        if (bd.velOn && bd.velOn !== on) for (const i of bd.velOn) { L.setVel(i, 0); velCells.push(i); }
        for (const i of on) { const d = segDir[L.cells[i].seg]; L.setVel(i, fv[0] * d[0] + fv[1] * d[1] + fv[2] * d[2]); velCells.push(i); }
        bd.velOn = on.length ? on : null; continue;
      }
      const v = bd.v, on = bd.item.cells;
      if (v === 0 && !bd.velOn) continue;
      if (bd.velOn && bd.velOn !== on) for (const i of bd.velOn) { L.setVel(i, 0); velCells.push(i); }
      const ax = bd.mode === "guide" ? AXZ : bd.ax3;
      for (const i of on) { const d = segDir[L.cells[i].seg]; L.setVel(i, v * (d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2])); velCells.push(i); }
      bd.velOn = v === 0 ? null : on;
    }
    if (velCells.length) B.refreshMov(velCells);
  }
  const AXZ = [0, 0, 1];
  function slide(bd, h) {
    if (bd.mode === "free") return;
    const Fa = loadAlong(bd, bd.ax3) || 0, fr = C.mu * bd.mass * g;
    peak(bd, Fa);
    if (bd.v === 0 && Math.abs(Fa) <= fr) return;
    if (bd.mode === "rest") { bd.mode = "slide"; if (bd.tMove === Infinity) bd.tMove = tNow; }
    const v0 = bd.v, a = (Fa - (v0 !== 0 ? Math.sign(v0) : Math.sign(Fa)) * fr) / bd.mass;
    let v = v0 + a * h;
    if (v0 !== 0 && Math.sign(v) !== Math.sign(v0) && Math.abs(Fa) <= fr) v = 0; // friction stops it; it sticks
    bd.v = v; bd.s += v * h;
    if (Math.abs(v) > bd.vmax) bd.vmax = Math.abs(v);
    // a conveyance standing in its way (the cage at its landing, at the end of the intake): solid, a wall on its guides
    for (const gb of gbod) {
      const gi = gb.item, gm = gi.m, z0 = gm[11], ax = bd.ax;
      if (z0 + gi.dims[2] <= F + 0.01 || z0 >= F + bd.dims[2]) continue;
      const ex = gi.dims[0] / 2, ey = gi.dims[1] / 2, ca = gm[9] * ax[0] + gm[10] * ax[1], ra = ex * Math.abs(ax[0]) + ey * Math.abs(ax[1]);
      const ox = bd.c0[0] + ax[0] * bd.s, oy = bd.c0[1] + ax[1] * bd.s;
      if (Math.abs(-ox * ax[1] + oy * ax[0] - (-gm[9] * ax[1] + gm[10] * ax[0])) >= ex * Math.abs(ax[1]) + ey * Math.abs(ax[0]) + bd.dims[1] / 2) continue;
      const ma = ox * ax[0] + oy * ax[1], ma0 = ma - v * h;
      if (!(ma + bd.hi > ca - ra && ma + bd.lo < ca + ra)) continue;
      let to = null;
      if (ma0 + bd.hi <= ca - ra + 1e-9) to = ca - ra - bd.hi; else if (ma0 + bd.lo >= ca + ra - 1e-9) to = ca + ra - bd.lo;
      if (to === null) continue;
      bd.s += to - ma; bd.v = Math.abs(bd.v) > C.eMin ? -C.e * bd.v : 0;
    }
    // the walls and lips either way
    if (!bd.room || Math.abs(bd.s - bd.room.at) > 4) reach(bd);
    const fw = bd.room.fwd, bk = bd.room.back, ds = bd.s - bd.room.at;
    for (const [rm, sg] of [[fw, 1], [bk, -1]]) {
      const over = sg * ds - rm.d;
      if (over <= 0) continue;
      if (rm.what === "shaft") { if (over > (bd.hi - bd.lo) / 2) { tip(bd); return; } continue; } // over the lip: once its middle is past the edge, it goes
      bd.s -= sg * over; if (sg * bd.v > 0) bd.v = Math.abs(bd.v) > C.eMin ? -C.e * bd.v : 0;
    }
  }
  // two machines on one line meet end to end (restitution e; momentum kept). Their gap is measured from where they started,
  // so a car loading under the miner's tail (overlapping in plan) doesn't count as a crash
  function pairs() {
    for (let i = 0; i < vbod.length; i++) for (let j = i + 1; j < vbod.length; j++) {
      const a = vbod[i], b = vbod[j];
      if (a.mode === "free" || b.mode === "free" || (a.v === 0 && b.v === 0)) continue;
      const dot = a.ax[0] * b.ax[0] + a.ax[1] * b.ax[1];
      if (Math.abs(dot) < 0.9) continue;
      const pa = [a.c0[0] + a.ax[0] * a.s, a.c0[1] + a.ax[1] * a.s], pb = [b.c0[0] + b.ax[0] * b.s, b.c0[1] + b.ax[1] * b.s];
      if (Math.abs((pb[0] - pa[0]) * a.ax[1] - (pb[1] - pa[1]) * a.ax[0]) > (a.dims[1] + b.dims[1]) / 2) continue; // side by side, not end to end
      // both along a's axis: a's hull, b's hull (turned round if b faces the other way), their speeds
      const sg = dot > 0 ? 1 : -1, cb = (pb[0] - pa[0]) * a.ax[0] + (pb[1] - pa[1]) * a.ax[1];
      const b0 = cb + (sg > 0 ? b.lo : -b.hi), b1 = cb + (sg > 0 ? b.hi : -b.lo), va = a.v, vb = sg * b.v;
      const front = cb > 0, gap = front ? b0 - a.hi : a.lo - b1, closing = front ? va - vb : vb - va;
      const key = a.id + "|" + b.id; if (!(key in gap0)) gap0[key] = Math.min(0, gap);
      if (gap >= gap0[key] || closing <= 0) continue;
      const M = a.mass + b.mass, Pm = a.mass * va + b.mass * vb, e = closing > C.eMin ? C.e : 0;
      a.v = (Pm - b.mass * e * (va - vb)) / M; b.v = sg * ((Pm + a.mass * e * (va - vb)) / M);
      if (a.mode === "rest") { a.mode = "slide"; if (a.tMove === Infinity) a.tMove = tNow; }
      if (b.mode === "rest") { b.mode = "slide"; if (b.tMove === Infinity) b.tMove = tNow; }
    }
  }
  const gap0 = {};
  function placeBody(bd) {
    const m = bd.item.m, it = bd.item;
    if (bd.mode === "guide") { const mm = bd.m0.slice(); mm[11] = bd.z; P.place(it, mm); }
    else { const mm = bd.m0.slice(); mm[9] = bd.c0[0] + bd.ax[0] * bd.s; mm[10] = bd.c0[1] + bd.ax[1] * bd.s; P.place(it, mm); }
    if (it.cellKey !== bd.key) { bd.key = it.cellKey; areaDirty |= bd.mode === "guide" ? 2 : 1; } // (a floor machine's volume moved with it, Ruling 29)
    return m;
  }
  // the most a body has felt (its force per blocked area, in g against its weight) and the force coefficient then, F / (q blockA)
  function peak(bd, F) {
    if (Math.abs(F) <= bd.peakF) return;
    bd.peakF = Math.abs(F); bd.peakKPa = bd.peakF / bd.blockA / 1000; bd.peakG = bd.peakF / (bd.mass * g);
    bd.cf = Math.abs(bd.q) > 1 ? F / (bd.q * bd.blockA) : 0;
  }
  // a machine over a shaft's lip: from here on a free body (it tips over the edge and falls; the floor still holds the end that is
  // still on it). It leaves the flow: out of the blockage table
  function tip(bd) {
    const it = bd.item, m = it.m, x = bd.c0[0] + bd.ax[0] * bd.s, y = bd.c0[1] + bd.ax[1] * bd.s;
    const hc = (bd.hi + bd.lo) / 2, cx = x + bd.ax[0] * hc, cy = y + bd.ax[1] * hc;
    const R = [m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]];
    bd.free = mkFree([cx, cy, F + bd.dims[2] / 2], [(bd.hi - bd.lo) / 2, bd.dims[1] / 2, bd.dims[2] / 2], bd.mass, R, [bd.ax[0] * bd.v, bd.ax[1] * bd.v, 0], { id: bd.id, kind: bd.kind, src: bd.id, I: bd.I, grid: true });
    bd.free.off = [-hc, 0, -bd.dims[2] / 2]; bd.free.cell = -1;
    bd.mode = "free"; P.unblock(it); areaDirty |= 1; // (its volume freed; from its first step on it is in the drag table as a free machine)
    say("shaft", bd.id, tNow, bd.peakKPa);
  }
  // a conveyance on its guides: loaded along the shaft from the cells below and above it
  function guide(bd, h) {
    const it = bd.item, x = it.m[9], y = it.m[10], z0 = bd.z;
    // in the shaft: from its cells, as a machine (the cage's lower end cell is the shaft's bottom cell, beside the junction with
    // the intake); wholly above the collar, the collar jet's drag on its plan area; wholly below pit bottom (the sump, the
    // loading pocket) there is no gas there to load it
    let Fz = loadAlong(bd, AXZ);
    if (Fz === null) {
      Fz = 0;
      if (z0 > 0) { jet(x, y, z0 + bd.dims[2] / 2, G); const ur = G.u[2] - bd.v, q = 0.5 * G.rho * ur * Math.abs(ur); Fz = C.Cd * q * bd.blockA; bd.q = q; }
    }
    const net = Fz - bd.mass * g;
    peak(bd, Fz);
    if (bd.z <= bd.zMin && net <= 0 && bd.v <= 0) { bd.v = 0; return; } // on its keeps or its rope
    if (bd.mode === "guide" && bd.tMove === Infinity) bd.tMove = tNow;
    bd.v += (net / bd.mass) * h; bd.z += bd.v * h;
    onBodies(bd, h, Fz);
    if (bd.z < bd.zMin) land(bd);
    if (bd.z > bd.zMax) { bd.z = bd.zMax; bd.v = bd.v > C.eMin ? -C.e * bd.v : 0; }
    if (Math.abs(bd.v) > bd.vmax) bd.vmax = Math.abs(bd.v);
  }
  // a conveyance coming down onto a free machine under it (the carrier jammed in the shaft's mouth): it lands on it, the two
  // exchanging an impulse (restitution e) at the highest point of the machine under its floor, the machine woken to take it
  const ZUP = [0, 0, 1], wp = [0, 0, 0], rr = [0, 0, 0];
  function onBodies(bd, h, Fz) {
    const it = bd.item, hx = it.dims[0] / 2, hy = it.dims[1] / 2, cx = it.m[9], cy = it.m[10];
    for (const vb of vbod) {
      if (vb.mode !== "free") continue;
      const f = vb.free, R = f.R; let top = -Infinity;
      for (const s of GRID) {
        const x = s[0] * f.h[0], y = s[1] * f.h[1], z = s[2] * f.h[2];
        wp[0] = f.pos[0] + R[0] * x + R[1] * y + R[2] * z; wp[1] = f.pos[1] + R[3] * x + R[4] * y + R[5] * z; wp[2] = f.pos[2] + R[6] * x + R[7] * y + R[8] * z;
        if (Math.abs(wp[0] - cx) > hx || Math.abs(wp[1] - cy) > hy || wp[2] > bd.z + 0.5 || wp[2] <= top) continue;
        top = wp[2]; rr[0] = wp[0] - f.pos[0]; rr[1] = wp[1] - f.pos[1]; rr[2] = wp[2] - f.pos[2];
      }
      if (!(top > bd.z)) continue;
      bd.z = top;
      velAt(f, rr, vc); const vn = bd.v - vc[2];
      if (vn >= 0) continue;
      // resting on it (slower than eMin): it rides on the machine's point; a machine at rest holds it without being woken
      // resting, its weight (less what the gas holds up) goes down onto the machine at that point, over this step; that wakes the
      // machine to take it (if it still holds, it is back asleep at its next step)
      if (-vn <= C.eMin) {
        const load = Math.max(0, bd.mass * g - (Fz || 0)) * h;
        if (load > 0) { impulse(f, rr, ZUP, -load); if (f.sleep) f.sleep = false; }
        bd.v = vc[2]; bd.resting = true; continue;
      }
      bd.resting = false;
      const j = (-(1 + C.e) * vn) / (1 / bd.mass + kOf(f, rr, ZUP));
      bd.v += j / bd.mass; impulse(f, rr, ZUP, -j); f.sleep = false; f.still = 0;
      if (!bd.onBody) { bd.onBody = true; say("landed", bd.id, tNow, 0, { on: vb.id, at: Math.round(-vn * 10) / 10 }); }
    }
  }
  // back down onto its keeps or rope: a bounce (restitution e), or, faster than keepsV, through them to the sump floor
  function land(bd) {
    if (bd.zMin > FS + 0.01 && bd.v < -C.keepsV) { bd.gone = true; bd.zMin = FS + 0.01; bd.vLand = -bd.v; say("shaft", bd.id, tNow, bd.peakKPa, { at: Math.round(-bd.v * 10) / 10 }); return; }
    bd.z = bd.zMin; bd.v = bd.v < -C.eMin ? -C.e * bd.v : 0;
  } // a conveyance wholly below pit bottom (in the sump or the loading pocket) sees no gas: there are no cells there

  // ---- free rigid bodies: debris, and machines over the lip ----
  // R: 3x3 rotation (body to world), w: angular velocity (world), h: half extents, Ib: the body's inverse inertia (diagonal)
  function mkFree(pos, h, m, R, vel, o) {
    const a = 2 * h[0], b = 2 * h[1], c = 2 * h[2];
    const S = 2 * (a * b + b * c + c * a);
    return Object.assign({ pos: pos.slice(), vel: vel ? vel.slice() : [0, 0, 0], R: R ? R.slice() : [1, 0, 0, 0, 1, 0, 0, 0, 1], w: [0, 0, 0], h: h.slice(), mass: m,
      Ib: [12 / (m * (b * b + c * c)), 12 / (m * (a * a + c * c)), 12 / (m * (a * a + b * b))], A: S / 4, // Cauchy: a tumbling convex body's mean projected area is a quarter of its surface
      cell: -1, sleep: false, still: 0, I: 0, out: false, n: 0, acc: 0, nap: 0 }, o || {});
  }
  const tmp = { r: [0, 0, 0], q: [0, 0, 0] };
  const CORN = [[-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]];
  // a free machine is touched not only at its corners: points over its whole surface (every one of a 5 x 5 x 5 lattice that lies on
  // a face, 98 of them), so an edge it rides over, the lip of the shaft under its belly, holds it there and it pivots on it
  const GRID = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 5; k++) if (i % 4 === 0 || j % 4 === 0 || k % 4 === 0) GRID.push([i / 2 - 1, j / 2 - 1, k / 2 - 1]);
  const cts = []; for (let k = 0; k < GRID.length; k++) cts.push({ r: [0, 0, 0], n: [0, 0, 0], d: 0, jn: 0 });
  function iwMul(f, v, out) { // out = R Ib R^T v
    const R = f.R, a = R[0] * v[0] + R[3] * v[1] + R[6] * v[2], b = R[1] * v[0] + R[4] * v[1] + R[7] * v[2], c = R[2] * v[0] + R[5] * v[1] + R[8] * v[2];
    const A2 = a * f.Ib[0], B2 = b * f.Ib[1], C2 = c * f.Ib[2];
    out[0] = R[0] * A2 + R[1] * B2 + R[2] * C2; out[1] = R[3] * A2 + R[4] * B2 + R[5] * C2; out[2] = R[6] * A2 + R[7] * B2 + R[8] * C2; return out;
  }
  const cr = (a, b, o) => { o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; return o; };
  const t1 = [0, 0, 0], t2 = [0, 0, 0], t3 = [0, 0, 0];
  function impulse(f, r, n, j) { // apply impulse j along n at r
    f.vel[0] += (j * n[0]) / f.mass; f.vel[1] += (j * n[1]) / f.mass; f.vel[2] += (j * n[2]) / f.mass;
    cr(r, n, t1); iwMul(f, t1, t2); f.w[0] += j * t2[0]; f.w[1] += j * t2[1]; f.w[2] += j * t2[2];
  }
  function kOf(f, r, n) { cr(r, n, t1); iwMul(f, t1, t2); cr(t2, r, t3); return 1 / f.mass + n[0] * t3[0] + n[1] * t3[1] + n[2] * t3[2]; }
  function velAt(f, r, o) { cr(f.w, r, o); o[0] += f.vel[0]; o[1] += f.vel[1]; o[2] += f.vel[2]; return o; }
  const vc = [0, 0, 0], tn = [0, 0, 0];
  function stepFree(f, dt) {
    // the gas on it: drag on its mean projected area, with the gas's speed relative to its own
    const gs = gasAt(f.pos, f), rx = gs.u[0] - f.vel[0], ry = gs.u[1] - f.vel[1], rz = gs.u[2] - f.vel[2], rm = Math.hypot(rx, ry, rz);
    const kq = (0.5 * C.Cd * gs.rho * rm * f.A) / f.mass;
    if (gs.b >= 0 && charOn) { const T = Bc.T[gs.b]; if (T > C.charT) f.I += (T - C.charT) * dt; } // (resting or not, the hot gas round it chars it; while the blast runs, as the cells' own)
    if (f.sleep) {
      if (kq * rm > C.mu * g * 1.05) { f.sleep = false; f.still = 0; } else { if (f.Jg) { f.Jg[0] = 0; f.Jg[1] = 0; f.Jg[2] = 0; } return; } // (asleep, its contacts take the gas's load)
    }
    // implicit in the drag (stable for light pieces in a fast flow), then gravity. A free machine in a cell takes the drag along
    // the roadway or shaft from the solver instead (f.Jg, the gas's own momentum given up for it: Ruling 29), and only the part
    // across it here (there is no gas momentum across a roadway to give up)
    const kk = kq * dt, fac = kk / (1 + kk);
    if (f.Jg && gs.cell >= 0) {
      const d = segDir[L.cells[gs.cell].seg], ra = rx * d[0] + ry * d[1] + rz * d[2];
      f.vel[0] += (rx - ra * d[0]) * fac + f.Jg[0] / f.mass; f.vel[1] += (ry - ra * d[1]) * fac + f.Jg[1] / f.mass; f.vel[2] += (rz - ra * d[2]) * fac + f.Jg[2] / f.mass - g * dt;
    } else { f.vel[0] += rx * fac; f.vel[1] += ry * fac; f.vel[2] += rz * fac - g * dt; }
    if (f.Jg) { f.Jg[0] = 0; f.Jg[1] = 0; f.Jg[2] = 0; }
    f.pos[0] += f.vel[0] * dt; f.pos[1] += f.vel[1] * dt; f.pos[2] += f.vel[2] * dt;
    const wm = Math.hypot(f.w[0], f.w[1], f.w[2]);
    if (wm > 1e-9) rot(f.R, f.w[0] / wm, f.w[1] / wm, f.w[2] / wm, wm * dt);
    // the contacts: every corner against the solid mine (from the roadway box its centre is in, if any)
    const hr = f.pos[2] >= F && f.pos[2] <= TOP ? inRect(f.pos[0], f.pos[1]) : -1;
    let nc = 0, deep = 0, dn = null;
    const PTS = f.grid ? GRID : CORN;
    for (let k = 0; k < PTS.length; k++) {
      const s = PTS[k], hx = s[0] * f.h[0], hy = s[1] * f.h[1], hz = s[2] * f.h[2], R = f.R;
      const r = cts[nc].r; r[0] = R[0] * hx + R[1] * hy + R[2] * hz; r[1] = R[3] * hx + R[4] * hy + R[5] * hz; r[2] = R[6] * hx + R[7] * hy + R[8] * hz;
      tmp.q[0] = f.pos[0] + r[0]; tmp.q[1] = f.pos[1] + r[1]; tmp.q[2] = f.pos[2] + r[2];
      const d = contact(tmp.q, f.pos, hr);
      if (d > 0) { const c = cts[nc]; c.n[0] = N[0]; c.n[1] = N[1]; c.n[2] = N[2]; c.d = d; c.jn = 0; c.s = hitS; if (d > deep) { deep = d; dn = c.n; } nc++; }
    }
    if (nc) {
      for (let it = 0; it < 3; it++) for (let k = 0; k < nc; k++) {
        // (against a conveyance: relative to its speed on its guides. A free machine's push goes back into it along them, unless
        // it is on its keeps or its rope and the push is down onto them, or it is the conveyance's own floor coming down on the
        // machine (onBodies takes that, from the conveyance's side). A piece of debris doesn't push it: the pieces' drag is not
        // taken from the gas, so what they carried into it would be momentum the solver never gave up)
        const c = cts[k], gb = c.s >= 0 ? gbod[c.s] : null, gv = gb ? gb.v : 0, held = !gb || !f.grid || c.n[2] < 0 || (gb.z <= gb.zMin + 1e-6 && c.n[2] > 0);
        velAt(f, c.r, vc); vc[2] -= gv;
        const vn = vc[0] * c.n[0] + vc[1] * c.n[1] + vc[2] * c.n[2];
        if (vn < 0) {
          const e = it === 0 && vn < -C.eMin ? C.e : 0, j = (-(1 + e) * vn) / (kOf(f, c.r, c.n) + (held ? 0 : (c.n[2] * c.n[2]) / gb.mass));
          impulse(f, c.r, c.n, j); c.jn += j; if (!held) gb.v -= (j * c.n[2]) / gb.mass;
          // friction: Coulomb, up to mu of the normal impulse this contact has taken
          velAt(f, c.r, vc); vc[2] -= gb ? gb.v : 0; const vn2 = vc[0] * c.n[0] + vc[1] * c.n[1] + vc[2] * c.n[2];
          tn[0] = vc[0] - vn2 * c.n[0]; tn[1] = vc[1] - vn2 * c.n[1]; tn[2] = vc[2] - vn2 * c.n[2];
          const vt = Math.hypot(tn[0], tn[1], tn[2]);
          if (vt > 1e-9) { tn[0] /= -vt; tn[1] /= -vt; tn[2] /= -vt; const jt = Math.min(vt / kOf(f, c.r, tn), C.mu * j); impulse(f, c.r, tn, jt); if (!held) gb.v -= (jt * tn[2]) / gb.mass; }
        }
      }
      const rk = Math.max(0, 1 - C.roll * dt); f.w[0] *= rk; f.w[1] *= rk; f.w[2] *= rk;
      // out of the rock (positions only): along each axis the most any contact pushes it one way plus the most any pushes it the
      // other, so a corner in floor and wall comes out of both, and a body pressed into two opposite walls (wedged across a shaft)
      // is held between them rather than thrown from one to the other every step
      for (let a = 0; a < 3; a++) { let up = 0, dw = 0; for (let k = 0; k < nc; k++) { const v = cts[k].n[a] * cts[k].d; if (v > up) up = v; else if (v < dw) dw = v; } f.pos[a] += up + dw; }
      // resting: slow, touching, and the gas can't shift it
      const sp = Math.hypot(f.vel[0], f.vel[1], f.vel[2]), ws = Math.hypot(f.w[0], f.w[1], f.w[2]);
      // (with some hysteresis: a piece leaning on a wall creeps a little while its contacts settle; but a machine only sleeps once
      // it has stayed put over the last 0.3 s, under a centimetre: one creeping off an edge, or sliding out of a wedge its
      // contacts can't hold, carries on)
      if (sp < 0.15 && ws < 0.3 && kq * rm < C.mu * g) {
        if (f.still === 0 && f.grid) { f.p0 = f.pos.slice(); f.z0 = [f.R[6], f.R[7], f.R[8]]; }
        f.still += dt;
        if (f.still > 0.3) {
          if (!f.grid || (Math.hypot(f.pos[0] - f.p0[0], f.pos[1] - f.p0[1], f.pos[2] - f.p0[2]) < 0.01 && Math.hypot(f.R[6] - f.z0[0], f.R[7] - f.z0[1], f.R[8] - f.z0[2]) < 0.01)) { f.sleep = true; f.vel[0] = 0; f.vel[1] = 0; f.vel[2] = 0; f.w[0] = 0; f.w[1] = 0; f.w[2] = 0; }
          else f.still = 0;
        }
      } else if (sp > 0.3 || ws > 0.6) f.still = 0;
    } else if (Math.hypot(f.vel[0], f.vel[1], f.vel[2]) > 0.3) f.still = 0; // (a step off its contacts, a short one or a push-out's lift, isn't a fall)
    if (++f.n % 50 === 0) ortho(f.R);
    if (!f.out && f.pos[2] > 0.5 && inDisc(f.pos[0], f.pos[1]) >= 0) { f.out = true; say("ejecta", f.id, tNow, 0, { collar: inDisc(f.pos[0], f.pos[1]) ? "upcast" : "downcast" }); }
    if (f.pos[2] < F - 0.5 && !f.down && inDisc(f.pos[0], f.pos[1]) >= 0) { f.down = true; say("down", f.id, tNow, 0); }
  }
  function rot(R, x, y, z, a) { // R = rot(axis, a) R
    const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    const m = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
    const o = R.slice();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = m[i * 3] * o[j] + m[i * 3 + 1] * o[3 + j] + m[i * 3 + 2] * o[6 + j];
  }
  function ortho(R) {
    let n = Math.hypot(R[0], R[3], R[6]); R[0] /= n; R[3] /= n; R[6] /= n;
    let d = R[0] * R[1] + R[3] * R[4] + R[6] * R[7]; R[1] -= d * R[0]; R[4] -= d * R[3]; R[7] -= d * R[6];
    n = Math.hypot(R[1], R[4], R[7]); R[1] /= n; R[4] /= n; R[7] /= n;
    R[2] = R[3] * R[7] - R[6] * R[4]; R[5] = R[6] * R[1] - R[0] * R[7]; R[8] = R[0] * R[4] - R[3] * R[1];
  }
  W.stepFree = stepFree; W.mkFree = mkFree;

  // ---- breaking things ----
  let seq = 0;
  const hsh = (i, j) => { let x = ((i * 374761393) ^ (j * 668265263)) >>> 0; x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0; return ((x ^ (x >>> 16)) >>> 0) / 4294967296 - 0.5; };
  // the pieces a broken thing leaves: boxes in world axes [centre, half extents, mass] (sizes from the models, masses ours)
  function piecesOf(b) {
    const o = [], [x, y, z] = b.pos, k = b.kind;
    const grid = (x0, x1, y0, y1, z0, z1, nx, ny, nz, mass) => { const dx = (x1 - x0) / nx, dy = (y1 - y0) / ny, dz = (z1 - z0) / nz, m = mass / (nx * ny * nz); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let l = 0; l < nz; l++) o.push([[x0 + (i + 0.5) * dx, y0 + (j + 0.5) * dy, z0 + (l + 0.5) * dz], [dx / 2, dy / 2, dz / 2], m]); };
    if (k === "stopping") { grid(x - HW, x + HW, y - 0.225, y + 0.225, F, TOP, 5, 1, 6, 15800); } // solid block wall, 5.5 x 0.45 x 3.2 m at 2,000 kg/m3, in clusters of blocks
    else if (k === "seal") { grid(x - 0.6, x + 0.6, y - HW, y + HW, F, TOP, 1, 4, 3, 50700); } // cast concrete, 1.2 x 5.5 x 3.2 m at 2,400 kg/m3
    else if (k === "beltBay") o.push([[(b.x0 + b.x1) / 2, P.beltY, F + 0.5], [(b.x1 - b.x0) / 2, 0.8, 0.45], b.mass || 420]);
    else if (k === "rollers") { if (Math.round((x - 0.75) / 1.5) % 2 === 0) o.push([[x, P.beltY, F + 0.8], [0.08, 0.6, 0.08], 30]); } // a troughing set, ~30 kg; every second one leaves a piece (the cap)
    else if (k === "light") o.push([[x, y, z], [0.6, 0.1, 0.075], 10]);
    else if (k === "cable") { const n = 4, L1 = (b.x1 - b.x0) / n; for (let i = 0; i < n; i++) o.push([[b.x0 + (i + 0.5) * L1, y, z - 0.1], [L1 / 2, 0.08, 0.08], L1 * 10]); } // three cables, about 10 kg/m together
    else if (k === "ventTube") { for (let i = 0; i < 2; i++) o.push([[b.x0 + 2.5 + 5 * i, y, z], [2.45, 0.25, 0.25], 7.5]); } // flexible tubing, about 1.5 kg/m
    else if (k === "mesh") o.push([[x, y + 0.1, F + 1.0 + 0.95], [1.18, 0.03, 0.9], 26]); // weld mesh, about 6 kg/m2
    else if (k === "support") { for (const s of [-1, 1]) o.push([[x, s * (HW - 0.12), F + 1.55], [0.09, 0.1, 1.55], 95]); o.push([[x, 0, TOP - 0.16], [0.1, HW - 0.05, 0.11], 165]); } // steel, about 30 kg/m
    return o;
  }
  function breakIt(b, t, kPa, why) {
    b.broken = true; b.tBreak = t; b.kPaBreak = kPa;
    let first = null;
    W.brokeChunks.add(b.chunk);
    const kind = b.kind === "stopping" ? "stopping" : b.kind === "seal" ? "seal" : "break";
    say(kind, b.id, t, kPa, { what: b.kind, why });
    const I0 = I.b[map[b.cell]] || 0;
    for (const [c, h, m] of piecesOf(b)) {
      if (debris.length >= C.maxDebris) { W.capped++; continue; }
      const s = seq++, f = mkFree(c, h, m, null, null, { id: "d" + s, kind: b.kind, src: b.id, I: I0, t0: t, n: 0, acc: (C.hD * (s % 8)) / 8 });
      f.w[0] = 2 * hsh(s, 1); f.w[1] = 2 * hsh(s, 2); f.w[2] = 2 * hsh(s, 3); // a slight spin as it comes away (ours)
      debris.push(f); if (!first) first = f;
    }
    // what blocked the roadway (a belt bay) goes on blocking it, and dragging on the gas, while its pieces are still where it
    // stood: it comes out of the blockage table when they have moved off (a piece's middle more than a metre past the bay's
    // ends or off its line), at once only if it left no piece
    if (b.blockA) { if (first) holding.push([b, first]); else unblockBroken(b); }
  }
  const holding = [];
  function unblockBroken(b) { P.breakItem(b); areaDirty |= 1; }
  function released() {
    for (let k = holding.length - 1; k >= 0; k--) {
      const [b, f] = holding[k], half = (b.x1 - b.x0) / 2 + 1;
      if (Math.abs(f.pos[0] - b.pos[0]) > half || Math.abs(f.pos[1] - P.beltY) > 1.5 || f.pos[2] > F + 2.5 || f.pos[2] < F - 0.5) { holding.splice(k, 1); unblockBroken(b); }
    }
  }
  W.brokeChunks = new Set(); W.capped = 0;
  // the seal's rating: opt.sealKPa() (the page's switch), else the breakable's own
  const sealRating = (b) => (opt.sealKPa ? opt.sealKPa(b) : b.kPa);

  // ---- the hook: after every blast substep ----
  W.onSub = function (Bb, h) {
    if (!armed) arm(Bb); else if (Bb !== B) bind(Bb);
    tNow = Bb.t; charOn = true;
    const NB = Bb.N, T = Bc.T, ib = I.b, ck = I.coke, burn = Bc.burnNow, U0 = Bc.U0, Us = Bc.Us[1], A = Bc.A;
    for (let b = 0; b < NB; b++) {
      const Tb = T[b]; if (Tb > C.charT) ib[b] += (Tb - C.charT) * h;
      if (burn[b]) { const dust = (Us[b] / U0[b]) * (U0[b] / A[b]); if (dust > ck[b]) ck[b] = dust; }
    }
    // the stoppings (across them) and the seal (across it)
    for (let k = walls.length - 1; k >= 0; k--) {
      const b = walls[k];
      let go = false, kPa = 0;
      if (b.kind === "stopping") { const dp = Bb.stopDp(b.n); if (dp >= b.kPa * 1000) { go = true; kPa = dp / 1000; Bb.openStopping(b.n); } }
      else { const dp = Bb.sealDp(b.sealId); if (dp / 1000 > sealPk.kPa) sealPk.kPa = dp / 1000; if (dp >= sealRating(b) * 1000) { go = true; kPa = dp / 1000; Bb.openSeal(b.sealId); } }
      if (go) { walls.splice(k, 1); breakIt(b, tNow, kPa); }
    }
    // everything else: by the peak static or dynamic pressure in its cell
    for (let k = cellsP.length - 1; k >= 0; k--) {
      const bc = cellsP[k], e = perCell.get(bc), pm = Bc.bpMax[bc], qm = Bc.bqMax[bc];
      if (pm < e.p && qm < e.q) continue;
      const there = Bc.btP[bc] <= tNow || Bc.btF[bc] <= tNow; // (dynamic: only once the blast itself has got there)
      for (let j = e.list.length - 1; j >= 0; j--) {
        const b = e.list[j], th = C.brk[b.kind];
        let kPa = -1;
        if (th.p && pm >= th.p) kPa = pm / 1000; else if (th.q && qm >= th.q && there) kPa = qm / 1000;
        if (kPa >= 0) { e.list.splice(j, 1); breakIt(b, tNow, kPa); }
      }
      if (!e.list.length) { perCell.delete(bc); cellsP.splice(k, 1); }
      else { e.p = Infinity; e.q = Infinity; for (const b of e.list) { const th = C.brk[b.kind]; if (th.p) e.p = Math.min(e.p, th.p); if (th.q) e.q = Math.min(e.q, th.q); } }
    }
    released();
    // what the machines and conveyances themselves have been through (their char), where each one is
    for (const bd of bodies) { if (bd.mode === "free") continue; const c = bd.item.cell; if (c >= 0) { const Tb = T[map[c]]; if (Tb > C.charT) bd.I += (Tb - C.charT) * h; } }
    // the machines and conveyances
    for (const bd of vbod) { if (bd.mode === "free") { freeLoad(bd, h); continue; } slide(bd, h); if (bd.mode !== "rest") track(bd); }
    pairs();
    for (const bd of gbod) { guide(bd, h); if (bd.v !== 0 || bd.z !== bd.z0) track(bd); }
    // the collars
    collars(h);
    // debris and free bodies, in steps of hD of blast time: each piece on its own clock, the pieces' clocks started apart so
    // that each substep steps a share of them (a resting piece looks round only every fourth step)
    for (let i = 0; i < debris.length; i++) {
      const f = debris[i]; f.acc += h;
      if (f.acc < C.hD) continue;
      if (f.sleep && (++f.nap & 3)) continue;
      const dt = f.acc; f.acc = 0; stepFree(f, dt);
    }
    accD += h;
    if (accD >= C.hD) { for (const bd of vbod) if (bd.mode === "free") { stepFree(bd.free, accD); freeToItem(bd); freeDrag(bd); } accD = 0; }
    speeds();
    if (areaDirty) refresh();
  };
  // a free machine in the movable drag table (Ruling 29): at the layout cell its middle is in, with its area projected along
  // that cell's roadway or shaft, A_p = 4 (h1 h2 |d.e0| + h0 h2 |d.e1| + h0 h1 |d.e2|), as Cd A_p / (1 - beta)^2; none where it
  // is in no cell (the sump, the open air)
  function freeDrag(bd) {
    const f = bd.free, c = f.cell, it = bd.item;
    if (!(c >= 0)) { if (it.cells.length) { P.setFree(it, -1, 0); areaDirty |= 2; } return; }
    const d = segDir[L.cells[c].seg], R = f.R, h = f.h;
    const Ap = 4 * (h[1] * h[2] * Math.abs(d[0] * R[0] + d[1] * R[3] + d[2] * R[6]) + h[0] * h[2] * Math.abs(d[0] * R[1] + d[1] * R[4] + d[2] * R[7]) + h[0] * h[1] * Math.abs(d[0] * R[2] + d[1] * R[5] + d[2] * R[8]));
    const beta = Math.min(0.8, Ap / L.cells[c].A0), dA = (BODY_CD * Ap) / ((1 - beta) * (1 - beta));
    const moved = !(it.cells.length === 1 && it.cells[0] === c);
    P.setFree(it, c, dA); if (moved) areaDirty |= 2;
    if (!f.Jg) f.Jg = [0, 0, 0];
  }
  // the solver's drag on a free machine over this substep, into its impulse for its next step (and booked as its load)
  function freeLoad(bd, h) {
    const f = bd.free, it = bd.item; if (!f.Jg || !it.cells.length) return;
    const i = it.cells[0], b = map[i]; if (!(Bc.CdM[b] > 0)) return;
    const Fx = (P.movDrag(it, i) / Bc.CdM[b]) * Bc.FM[b], d = segDir[L.cells[i].seg];
    f.Jg[0] += d[0] * Fx * h; f.Jg[1] += d[1] * Fx * h; f.Jg[2] += d[2] * Fx * h;
    bd.freeI = (bd.freeI || 0) + Math.abs(Fx) * h; if (Math.abs(Fx) > (bd.freeF || 0)) bd.freeF = Math.abs(Fx);
  }
  function track(bd) {
    if (bd.mode === "free") return;
    const d = bd.mode === "guide" ? Math.abs(bd.z - bd.z0) : Math.abs(bd.s);
    if (d > bd.disp) bd.disp = d;
    const tag = bd.mode === "guide" ? "lifted" : null;
    if (tag && d > 0.1) say("lifted", bd.id, tNow, bd.peakKPa);
    else if (!tag) { if (d > 0.1) say("shunted", bd.id, tNow, bd.peakKPa); if (d > 1) say("moved", bd.id, tNow, bd.peakKPa); if (d > 20) say("thrown", bd.id, tNow, bd.peakKPa); }
    if (!bd.lastPlace || Math.abs(d - bd.lastPlace) > 0.02) { placeBody(bd); bd.lastPlace = d; }
  }
  // a free machine's transform for the drawing (its own frame's origin is on the floor under its middle)
  function freeToItem(bd) {
    const f = bd.free, R = f.R, o = f.off, m = bd.item.m;
    m[0] = R[0]; m[1] = R[1]; m[2] = R[2]; m[3] = R[3]; m[4] = R[4]; m[5] = R[5]; m[6] = R[6]; m[7] = R[7]; m[8] = R[8];
    m[9] = f.pos[0] + R[0] * o[0] + R[1] * o[1] + R[2] * o[2]; m[10] = f.pos[1] + R[3] * o[0] + R[4] * o[1] + R[5] * o[2]; m[11] = f.pos[2] + R[6] * o[0] + R[7] * o[1] + R[8] * o[2];
    bd.disp = Math.max(bd.disp, Math.hypot(f.pos[0] - bd.m0[9], f.pos[1] - bd.m0[10], f.pos[2] - bd.m0[11]));
  }
  // the blockage changed: the solver's own area update, with every cell keeping its mass, momentum and energy. A blockage taken
  // away (something broke, a machine went over the lip) frees its volume and the gas expands into it; a floor machine that moved
  // takes volume ahead of it and frees it behind (Ruling 29), so the gas there is squeezed or let out; nothing is added or
  // taken away (W.ledger books it: nothing, to round-off). A conveyance that moved changes no area at all: only its drag and the
  // blockage ratio the flame sees (B.refreshMov)
  function refresh() {
    if (areaDirty & 1) {
      const a = B.totals();
      B.refreshArea(true);
      const b = B.totals(); ledger.dm += b.mass - a.mass; ledger.dE += b.en - a.en; ledger.n++;
    } else B.refreshMov();
    areaDirty = 0;
  }
  // the upcast's explosion doors (hinged leaves, flung by the jet), the fan, the headframe
  function collars(h) {
    if (!doors.open && B.doorsOpen) { doors.open = true; doors.t = tNow; say("doors", "explosionDoors", tNow, Bc.bpMax[map[collarCell[1]]] / 1000); }
    if (doors.open) {
      const b = map[collarCell[1]], u = uOf(b), q = u > 0 ? 0.5 * rhoOf(b) * u * u : 0, Dd = C.doors, Ih = (Dd.mass * Dd.w * Dd.w) / 3;
      for (let k = 0; k < 2; k++) {
        const a = doors.a[k], tq = q * Dd.len * Dd.w * Math.max(0, Math.cos(a)) * Math.cos(a) * (Dd.w / 2) - Dd.mass * g * (Dd.w / 2) * Math.cos(a);
        doors.w[k] += (tq / Ih) * h; doors.a[k] += doors.w[k] * h;
        if (doors.a[k] < 0) { doors.a[k] = 0; doors.w[k] = doors.w[k] < -1 ? -C.e * doors.w[k] : 0; }
        if (doors.a[k] > Math.PI) { doors.a[k] = Math.PI; doors.w[k] = doors.w[k] > 1 ? -C.e * doors.w[k] : 0; }
      }
    }
    if (!surf.fan) { const pk = Bc.bpMax[map[collarCell[1]]]; if (pk >= C.fanKPa * 1000) { surf.fan = true; surf.tFan = tNow; say("fan", "fan", tNow, pk / 1000); spawnSurf("fan"); } }
    if (!surf.headframe) {
      const b = map[collarCell[0]], u = uOf(b);
      if (u > 0) { const U = u * Math.min(1, (C.jetB * 2 * SR) / 31), q = 0.5 * rhoOf(b) * U * U; if (q > (surf.qHead || 0)) surf.qHead = q; if (q >= C.headQ && (Bc.btP[b] <= tNow)) { surf.headframe = true; surf.tHead = tNow; say("headframe", "headframe", tNow, q / 1000); spawnSurf("headframe"); } }
    }
  }
  // what the collar jets throw off the plant: the headframe's bin panels and deck plates, the fan casing's plates (ours: sizes
  // from the models, steel plate masses)
  function spawnSurf(which) {
    const add = (c, h, m, k) => { if (debris.length >= C.maxDebris) { W.capped++; return; } const s = seq++, f = mkFree(c, h, m, null, null, { id: "d" + s, kind: k, src: which, I: 0, t0: tNow, n: 0, acc: (C.hD * (s % 8)) / 8 }); f.w[0] = 2 * hsh(s, 1); f.w[1] = 2 * hsh(s, 2); f.w[2] = 2 * hsh(s, 3); debris.push(f); };
    if (which === "headframe") {
      for (let i = 0; i < 4; i++) add([SX + 2.2 + 1.2 * i, -1.6, 12 + 1.4 * (i % 2)], [0.6, 2.2, 0.03], 280, "binPlate");
      for (let i = 0; i < 6; i++) add([SX - 4 + 1.8 * i, (i % 2 ? 2.5 : -2.5), 31.5], [0.9, 2.5, 0.03], 350, "deckPlate");
    } else {
      for (let i = 0; i < 6; i++) add([SX - 19.5 + 1.3 * i, D.yReturn + (i % 2 ? 1.2 : -1.2), 3.5], [0.6, 1.0, 0.02], 120, "fanPlate");
    }
  }

  // ---- the frame's call ----
  // events since the last call; once the blast is over, steps what is still moving (with the gas at rest as the blast left it)
  W.update = function (Bb, dt) {
    if (Bb && !armed) return [];
    if (Bb && !Bb.active && dt > 0 && armed) {
      let left = Math.min(dt, 0.1);
      while (left > 1e-9) { const h = Math.min(C.hD, left); quiet(h); left -= h; }
    }
    const out = queue; queue = []; return out;
  };
  // after the blast: no gas loads; the machines still sliding slow down, the free things fall and settle
  function quiet(h) {
    tNow += h; charOn = false;
    for (const bd of vbod) if (bd.mode === "slide" && bd.v !== 0) { const fr = C.mu * g, v = bd.v - Math.sign(bd.v) * fr * h; bd.v = Math.sign(v) === Math.sign(bd.v) ? v : 0; bd.s += bd.v * h; track(bd); }
    for (const bd of gbod) if (bd.z > bd.zMin || bd.v !== 0) { bd.v -= g * h; bd.z += bd.v * h; onBodies(bd, h, 0); if (bd.z < bd.zMin) land(bd); track(bd); }
    for (const f of debris) if (!f.sleep) stepFree(f, h);
    for (const bd of vbod) if (bd.mode === "free" && !bd.free.sleep) { stepFree(bd.free, h); freeToItem(bd); }
  }
  W.moving = () => debris.some((f) => !f.sleep) || vbod.some((b) => (b.mode === "free" && !b.free.sleep) || (b.mode === "slide" && b.v !== 0)) || gbod.some((b) => (b.v !== 0 || b.z > b.zMin) && !b.resting);

  // ---- what the drawing and the tests read ----
  // char of a part (an item id, a breakable id, a debris id, or a layout cell number): 0 clean, towards 1 charred
  const charOf = (Iv) => 1 - Math.exp(-Iv / C.charI0);
  W.charI = function (id) {
    if (!I.b || !map) return 0;
    if (typeof id === "number") return I.b[map[id]] || 0;
    const bd = byId[id]; if (bd) return bd.mode === "free" ? bd.free.I : bd.I;
    const f = debris.find((q) => q.id === id); if (f) return f.I;
    const b = brks.find((q) => q.id === id) || P.byId[id]; if (b && b.cell >= 0) return I.b[map[b.cell]] || 0;
    return 0;
  };
  W.char = (id) => charOf(W.charI(id));
  // the coke a layout cell holds: the most coal dust its flame burnt through, against the coal's lean limit (0 to 1)
  W.coke = (cell) => (I.coke && map ? Math.min(1, I.coke[map[cell]] / C.cokeMec) : 0);
  // a free body's 3x4 transform (as the engine takes it)
  W.matrix = (f) => { const R = f.R; return [R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8], f.pos[0], f.pos[1], f.pos[2]]; };
  W.fate = (bd) => (bd.mode === "free" ? (bd.free.pos[2] < F - 0.5 ? "shaft" : inDisc(bd.free.pos[0], bd.free.pos[1]) >= 0 ? "jammed in the shaft mouth" : "at the lip") : bd.mode === "guide" ? (bd.gone ? "shaft" : bd.onBody && bd.z > bd.zMin + 0.05 ? "on a machine" : bd.disp > 0.1 ? "lifted " + bd.disp.toFixed(1) + " m" : "still") : bd.disp >= 20 ? "thrown" : bd.disp >= 1 ? "moved" : bd.disp >= 0.1 ? "shunted" : "still");
  // back to before the blast: everything where it was when the blast came, nothing broken, nothing burnt
  W.reset = function () {
    for (const b of brks) if (b.broken) { b.broken = false; delete b.tBreak; delete b.kPaBreak; W.brokeChunks.add(b.chunk); if (b.blockA && !b.cells.length) { b.cellKey = ""; b.lastP = null; P.place(b, b.m); } } // (one still held in the table stays as it is)
    for (const bd of bodies) {
      const it = bd.item, w = bd.was; P.unblock(it);
      if (w && w.lastP) { const mm = bd.m0.slice(); mm[9] = w.lastP[0]; mm[10] = w.lastP[1]; mm[11] = w.lastP[2]; P.place(it, mm); it.m = bd.m0.slice(); it.cell = w.cell; }
      else P.place(it, bd.m0.slice());
      Object.assign(bd, { mode: bd.mode === "guide" || bd.item.axis === "z" ? "guide" : "rest", s: 0, v: 0, peakF: 0, peakKPa: 0, peakG: 0, disp: 0, vmax: 0, fate: "still", tMove: Infinity, I: 0, free: null, room: null, lastPlace: 0, key: it.cellKey, onBody: false, resting: false, velOn: null, q: 0, cf: 0, freeI: 0, freeF: 0 });
      if (bd.mode === "guide") { bd.z = bd.z0; bd.zMin = bd.z0; bd.gone = false; bd.vLand = 0; }
    }
    if (L.setVel) for (let i = 0; i < L.cells.length; i++) L.setVel(i, 0);
    holding.length = 0;
    debris.length = 0; events.length = 0; queue = []; said.clear(); W.capped = 0; seq = 0;
    for (const k in gap0) delete gap0[k];
    if (I.b) { I.b.fill(0); I.coke.fill(0); }
    doors.open = false; doors.t = Infinity; doors.a[0] = doors.a[1] = 0; doors.w[0] = doors.w[1] = 0;
    surf.fan = false; surf.headframe = false; surf.tFan = surf.tHead = Infinity; surf.qHead = 0; sealPk.kPa = 0;
    ledger.dm = ledger.dE = 0; ledger.n = 0; accD = 0; areaDirty = 0; tNow = 0;
    armed = false; live = []; B = null; Bc = null; map = null;
    return W;
  };
  return W;
}
