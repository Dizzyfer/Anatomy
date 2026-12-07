// Fig 38 Coal mine v2: the explosion. Plain script (no imports, no exports): the page inlines it after layout.js and the
// tests load it with new Function. Needs a layout from makeLayout (or anything shaped like one: cells, segs, nodes,
// blockage(i)).
//
// 1. The gas dynamics: the quasi-1D Euler equations along every roadway and shaft, with the flow area A = A0 (1 - blockage)
//    cell by cell (the static obstacles' blockage: the movable bodies, the machines and conveyances, are a drag sink on the
//    gas instead, with the gas's speed relative to theirs, and only count in the blockage ratio the flame sees: Ruling 28):
//                    d(rho A)/dt + d(rho u A)/dx = 0
//                    d(rho u A)/dt + d((rho u^2 + p) A)/dx = p dA/dx - (wall friction + obstacle drag + movable drag)
//                    d(E A)/dt + d(u (E + p) A)/dx = heat released - heat lost to the walls
//    solved with finite volumes: an HLLC Riemann solver at every face, MUSCL-Hancock (minmod slopes) for second order along
//    each segment, and the area source written face by face so a gas at rest stays at rest whatever the blockage. One
//    effective ratio of specific heats for everything (gamma 1.25, see BLAST.gamma). The carried species move as fluxes
//    that no cell may overdraw (applyEdges), so none is ever made from nothing. The blast keeps one clock: step() takes
//    whole steps of its own size against the time it is owed, so the same blast gives the same numbers whatever the
//    frames (the canonical settings: cfl 0.8 on the 2 m grid).
// 2. The network: segments meet at nodes. A bend (two segments) is an ordinary face. A tee (three) carries the main line
//    straight through as an ordinary face, and the side branch (the cut-through) opens off the junction cell as a side
//    port: the side branch sees the junction's pressure with no velocity across it (a Riemann problem against the junction
//    gas at rest across the port); the mass and energy it takes or gives are the junction cell's, and the momentum the
//    leaving gas had along the main line goes to the wall. The coal face is a wall. The collars are open ends: out, to the
//    atmosphere's static pressure; in, outside air from its total pressure, meeting the gas inside where the two agree on
//    pressure and speed; choking at Mach 1 either way. The upcast collar is shut by
//    explosion doors until 5 kPa lifts them. A closed stopping is a wall on each side until openStopping() is called (the
//    destruction stage decides that from stopDp()).
// 3. The burning: three fuels in each cell's gas, carried with the flow: methane, coal dust lifted off the floor and ribs,
//    and the oxygen that limits them both. A cell's fresh (unburnt) share burns at a rate set by the flame speed:
//    - a deflagration: the front is a cell thick. A flammable cell lights when a neighbour's burnt gas fills 95 % of it,
//      and eats its fresh gas at rho_u S_T A (S_T relative to the fresh gas) until it is gone; what leaves it towards the
//      fresh side is fresh gas and towards the burnt side burnt gas (the interface is known in one dimension). The gas's
//      own expansion pushes the fresh gas ahead, so the flame's speed along the roadway is u + S_T, E S_T off a closed end:
//      E is not put in, it comes out of the solver.
//      S_T = S_L x F. F starts at F0 for the ignition kernel and relaxes, cell by cell along the flame's own path, towards
//      F0 + 0.62 (u' / S_L)^0.5 Re_t^0.25: Gulder's form (1990), whose leading term is 1 (the laminar flame); ours is
//      F0 = 5, tuned, and we use the form far outside the range it was fitted on (here u' / S_L reaches about 400 and Re_t
//      about 1e7), so it is a shape, not a validated law. u' = I |u| is the turbulence of the flow ahead: I grows
//      with the blockage the flame has just passed and with the dust lifted into it. So S_T goes with S_L^0.5 u'^0.75: the
//      faster the flame pushes the gas over obstacles the faster it burns (the run-up), and a weaker mixture (stone dust,
//      lean gas) burns slower. Lifted dust raises S_L too (it burns like the methane it is worth in heat).
//      The only cap is physical: S_T is held under the CJ deflagration's c_b rho_b / rho_u (the burnt gas leaving the
//      flame at its own speed of sound); a faster flame along the roadway has to come from the gas it pushes ahead.
//    - DDT: when a deflagration front's own speed along the roadway (time of flight over its last 10 m) reaches half the
//      local CJ detonation speed (the CJ deflagration, or choked flame, regime) in a detonable cell, the flame brush (every
//      burning cell within 6 m of the front) explodes at once: the explosion in the explosion.
//    - a detonation spreads by its own shock: a fresh detonable cell reacts, in a reaction zone a couple of cells thick,
//      once the shock has tripled its pressure (against its own of a moment before) and lifted it to 0.3 of a neighbour's
//      that detonated in the last few milliseconds; or once shock-heated fresh gas's ignition delay has run out. Nothing paints the
//      speed or the pressure: the shock lights the gas, the heat released drives the shock, and the speed and the
//      pressures behind it come out of the gas dynamics (in a long pipe without wall losses, 1,786 m/s against the CJ
//      formula's 1,816). It fails where the mixture is not detonable: the shock decays and the flame carries on as a
//      deflagration, or dies.
//    - coal dust is lifted by the flow over a threshold speed, at an entrainment rate. The methane takes the oxygen first,
//      the coal what is left (up to the share that gives coal's Pmax); each kg of coal the flame takes releases qc over a
//      burnout time behind the front; the rock dust lifted with it soaks up hr per kg as it heats, against the coal's heat
//      only. A rich burn's leftover fuel rides on in the
//      burnt gas and burns as it meets oxygen (the afterburn).
//    - the gas loses heat to the walls (convection by Reynolds' analogy from the same friction factor as the ventilation,
//      and radiation).
// Units: SI, pressures in Pa absolute (pMax is the peak overpressure above p0), temperatures in K, times in s from ignition.
const BLAST = {
  gamma: 1.25,       // one effective gamma for air, mixture and products (ours). With methane's full heat it gives 9.5 %
                     // methane a CJ speed of 1,816 m/s, a CJ pressure of 1.81 MPa and a constant-volume explosion of 9.1 bar,
                     // against 1,828 m/s and 1.76 MPa (CHEETAH, 10.2 %) and 1.66 MPa (stoichiometric) in Zipf et al. 2011
  R: 287,            // J/kg K, air's gas constant, used for T (methane's lower molar mass, 4 % at 9.5 %, is ignored)
  p0: 101325, T0: 293, Tw: 293, // ambient pressure and temperature underground and at the collars, wall temperature (ours)
  Mch4: 16.04, Mair: 28.96,
  LHV: 50.0e6,       // methane's lower heating value, J/kg
  thornton: 13.1e6,  // heat released per kg of oxygen consumed, J/kg (Thornton's rule, as in Huggett 1980)
  yO2: 0.232,        // oxygen's mass share in air
  lel: 0.044, uel: 0.17,      // methane's flammable range in air (IEC 60079-20-1)
  detLo: 0.053, detHi: 0.155, // detonable range (Zipf et al. 2011, NIOSH Lake Lynn 1.05 m tube)
  hybMin: 0.03,      // a hybrid (methane and coal dust) is detonable with at least 3 % methane if the dust brings it up to the heat of 5.3 % (ours)
  SL0: 0.37,         // laminar burning velocity of stoichiometric methane-air, m/s
  gulder: { eta: 0.15, xi: 5.18, phiPk: 1.075, aT: 2, bP: -0.5 }, // S_L's shape against equivalence ratio, temperature and pressure (Gulder 1984), scaled to SL0
  coalHV: 32.3e6,    // Pittsburgh coal's heating value, 7,720 cal/g (Cashdollar 1996)
  mec: 0.080,        // kg/m3, Pittsburgh coal's minimum explosible concentration (Cashdollar 1996). The share of each kg of coal that
                     // burns in the flame is set so that this much coal in air holds the heat of 4.4 % methane (the lean limit)
  coal: 0.2,         // coal dust lying on the floor and ribs, kg per m3 of roadway, in the roadways and the shafts (the most violent
                     // loading in Sapko et al. 2000); the rock dust is added on top of it to make the switch's incombustible share
  shaftDust: 0,      // the shafts are lined and concrete: no dust deposit of their own; only what the blast carries in from the roadways
  coalPmax: 6.6e5,   // Pa (absolute): Pittsburgh coal's maximum explosion pressure (about 6.6 bar, Cashdollar 1996); a coal flame uses
                     // at most the share of the oxygen that gives this at constant volume (the char it leaves)
  ticCrit: 0.78,     // the rock dust's heat sink is set so that a fully lifted deposit at this incombustible share holds just the lean
                     // limit's heat (Sapko et al. 2000: 79 % rock dust propagated marginally, 80 % put the flame out) (tuned, README)
  tauCoal: 0.015,     // s: coal's heat comes out over this behind the front (devolatilisation and burning of fine coal; ours, fitted to the Lake Lynn series with Id and liftL, README)
  liftU: 10,         // m/s: the flow lifts no dust below this (ours)
  liftL: 3,          // m: entrainment: the layer lifts at a rate (u - liftU) / liftL (ours, fitted to the Lake Lynn series)
  F0: 5,             // the ignition kernel's flame area against the roadway's section (ours; tuned, README)
  I0: 0.08,          // turbulence intensity u' / |u| of the flow in a clear roadway (ours; tuned, README)
  I1: 0.35,           // added per unit of blockage ratio the flame has just passed (ours; tuned, README)
  Id: 0.55,             // added per unit of the lifted dust's worth in stoichiometric methane (dust in the flame thickens and wrinkles it; ours, fitted to the Lake Lynn series)
  lt: 0.1,           // the turbulence's integral scale, as a share of the hydraulic diameter (ours)
  nu: 1.6e-5,        // m2/s: air's kinematic viscosity at 293 K and 1 atm (it goes with T^1.7 / p)
  Lt: 4,             // m: F relaxes towards its target over this run (about one hydraulic diameter, ours; tuned, README)
  wake: 10,          // m: an obstacle's turbulence lasts this far downstream (ours)
  mix: 0.2,          // the afterburn's mixing rate, as a share of (|u| + 10 m/s) per cell length (ours)
  alphaLight: 0.95,  // the front moves on into a neighbour once its burnt gas fills this share of its cell (ours: a front about a cell thick)
  Tcontact: 1000,    // K: products hotter than this light a flammable neighbour (ours)
  flameW: 1e6,       // W/kg: heat released faster than this (coal burning out, the afterburn) counts as flame (ours)
  detTrig: 0.3,      // the share of its detonating neighbour's pressure a fresh cell's must reach for the shock to light it (ours)
  detMem: 0.005,     // s: a cell that reacted in detonation this recently still drives its shock on (ours)
  detJump: 3, tLag: 0.01, // ... and the jump over the cell's own pressure of a moment before, lagged 10 ms (ours)
  qInit: 10.0e6,     // J/kg: a direct initiation's charge, as stoichiometric methane-oxygen (the Lake Lynn tube's initiator)
  brush: 6,          // m: at DDT the fresh gas left in the flame brush this far either way of the front explodes at once (ours)
  nz: 2,             // the detonation's reaction zone is about this many cells thick (ours: numerical, the real one is millimetres)
  kRoad: 0.012, kShaft: 0.025, // Atkinson friction factors, kg/m3, as in the ventilation (VENT): wall shear = k u|u|
  portStag: 0.2,     // a cut-through's port sees the junction's pressure raised this share of the way to the main flow's stagnation pressure (ours, tested)
  Cd: 1.0,           // drag coefficient of an obstacle's frontal area (a bluff body, ours); each body's drag counts once, spread
                     // along it (the layout's drag table, Ruling 25), not once per cell it spans
  Kh: 0.1,           // convective heat loss as a multiple of Reynolds' analogy, h = Kh k cp |u| (ours; tuned, README)
  eps: 0.1,          // wall radiation: emissivity of the hot gas and soot against the rock (ours)
  doorsKPa: 5,       // the upcast collar's explosion doors lift at this overpressure, kPa (ours)
  sealCH4: 0.095,    // the sealed area's methane, a volume share (ours): most sealed areas enter the explosive range at some time
                     // after sealing, and NIOSH's seal design criteria take a stoichiometric mixture (about 9.5 to 10 %) for a
                     // detonation in a sealed area (Zipf, Sapko and Brune 2007, IC 9500); 9.5 % is that mixture, not a measured one
  sealTic: 0,        // the sealed area's stone dust: none (ours: old workings are not stone-dusted once they are sealed off; the
                     // coal dust lying there is the roadways' C.coal)
  dx: 2,             // m: the blast grid's cell in the roadways (2 layout cells); the shafts' cells are already 2 m
  cfl: 0.8,          // MUSCL-Hancock is stable to 1 in one dimension. 0.8 on the 2 m grid is the canonical setting: every
                     // figure in the README is measured at it; at 0.45 or on a 1 m grid the answers move (README, the spread)
  maxWork: 40000,    // cell updates a step() may do; beyond that the blast falls behind the clock (slow motion) rather than stall a frame
  pTrip: 5000,       // Pa: tP is when the overpressure first passes this
  tEnd: 60,          // s: the blast ends by then at the latest
};

function makeBlast(L, opt) {
  opt = opt || {};
  const C = Object.assign({}, BLAST, opt.consts || {});
  const g = C.gamma, gm1 = g - 1, cv = C.R / gm1, cp = g * cv, NC = L.cells.length, segs = L.segs, nodes = L.nodes;
  const DXB = opt.dx || C.dx;
  const lnum = (n) => (n.match(/[0-9]+$/) ? +n.match(/[0-9]+$/)[0] : 0);
  // ---- methane and its heat ----
  const yOf = (X) => (X * C.Mch4) / (X * C.Mch4 + (1 - X) * C.Mair); // volume share -> mass share
  const xOf = (Y) => { const a = Y / C.Mch4, b = (1 - Y) / C.Mair; return a / (a + b); };
  const oxAir = (Y) => C.thornton * C.yO2 * (1 - Y); // the heat the oxygen in a kg of mixture can release
  const heatOf = (X) => { const Y = yOf(X); return Math.min(Y * C.LHV, oxAir(Y)); }; // J per kg of mixture, burnt out
  const Xst = 1 / (1 + 2 * 4.762), rst = Xst / (1 - Xst);
  const phiOf = (X) => X / (1 - X) / rst;
  const qLean = heatOf(C.lel), qSt = heatOf(Xst);
  const rho0 = C.p0 / (C.R * C.T0), c0 = Math.sqrt(g * C.p0 / rho0);
  // the coal: the share of each kg that burns in the flame, from the lean limit; the rock dust's heat sink, from ticCrit
  const qc = qLean / (C.mec / rho0);
  // a coal flame uses at most this share of the air's oxygen in its time (char left unburnt): set so that a rich coal cloud
  // burnt at constant volume reaches Cashdollar's Pmax
  const kox = (C.coalPmax - C.p0) / (gm1 * rho0) / oxAir(0);
  const cg = C.coal / rho0, rr = C.ticCrit / (1 - C.ticCrit);
  const hr = (Math.min(cg * qc, kox * oxAir(0)) - qLean) / (cg * rr);
  const GU = C.gulder, Wg = C.SL0 / Math.exp(-GU.xi * (1 - GU.phiPk) * (1 - GU.phiPk));
  const SLphi = (phi) => (phi <= 0 ? 0 : Wg * Math.pow(phi, GU.eta) * Math.exp(-GU.xi * (phi - GU.phiPk) * (phi - GU.phiPk)));
  // CJ detonation speed of a gas whose heat release is q (J/kg) and sound speed c: D = c (sqrt(1 + H) + sqrt(H)), with
  // H = (gamma^2 - 1) q / (2 c^2) (one gamma; Fickett and Davis, Lee). Its pressure p_CJ = p (1 + gamma M^2) / (gamma + 1).
  const cjD = (q, c) => { const H = ((g * g - 1) * q) / (2 * c * c); return c * (Math.sqrt(1 + H) + Math.sqrt(H)); };
  const cjOf = (X) => { const q = heatOf(X), D = cjD(q, c0), M = D / c0; return { D, p: (C.p0 * (1 + g * M * M)) / (g + 1), q, E: 1 + q / (cp * C.T0), Tb: C.T0 + q / cp }; };

  // ---- the blast grid: each segment cut into cells of about DXB, each covering whole layout cells ----
  const bSeg = [], bK = [], bDx = [], bA0 = [], bPer = [], bKf = [], bX = [], bY = [], bZ = [], segB0 = [], segNb = [], map = new Int32Array(NC), members = [];
  const dims = L.dims || {};
  for (const s of segs) {
    const per = s.kind === "shaft" ? Math.PI * (dims.shaftD || 2 * Math.sqrt(s.A0 / Math.PI)) : 2 * ((dims.roadW || 5.5) + (dims.roadH || s.A0 / (dims.roadW || 5.5)));
    const gper = Math.max(1, Math.round(DXB / s.dx)), nb = Math.max(1, Math.round(s.n / gper));
    segB0[s.id] = bSeg.length; segNb[s.id] = nb;
    for (let kb = 0; kb < nb; kb++) { bSeg.push(s.id); bK.push(kb); bDx.push(0); bA0.push(s.A0); bPer.push(per); bKf.push(s.kind === "shaft" ? C.kShaft : C.kRoad); bX.push(0); bY.push(0); bZ.push(0); members.push([]); }
    for (let k = 0; k < s.n; k++) {
      const b = segB0[s.id] + Math.min(nb - 1, Math.floor((k * nb) / s.n)), i = s.cells ? s.cells[k] : s.cell0 + k, c = L.cells[i];
      map[i] = b; members[b].push(i); bDx[b] += c.dx || s.dx; bX[b] += c.x; bY[b] += c.y; bZ[b] += c.z;
    }
  }
  const N = bSeg.length;
  for (let b = 0; b < N; b++) { const n = members[b].length; bX[b] /= n; bY[b] /= n; bZ[b] /= n; }
  const dh = Float64Array.from(bA0.map((a, b) => (4 * a) / bPer[b])); // hydraulic diameters
  const dxc = Float64Array.from(bDx), A = new Float64Array(N), Ablk = new Float64Array(N), CdA = new Float64Array(N), BR = new Float64Array(N), CdM = new Float64Array(N), VM = new Float64Array(N), FM = new Float64Array(N), Asf = new Float64Array(N), rA = new Float64Array(N).fill(1), per = Float64Array.from(bPer), kf = Float64Array.from(bKf);
  // in-segment neighbours for the slopes
  const prevS = new Int32Array(N).fill(-1), nextS = new Int32Array(N).fill(-1);
  for (let b = 0; b < N; b++) { if (bK[b] > 0) prevS[b] = b - 1; if (bK[b] < segNb[bSeg[b]] - 1) nextS[b] = b + 1; }

  // ---- faces ----
  const LINK = 0, WALL = 1, OPEN = 2, DOORS = 3, STOP = 4, SIDE = 5, SEAL = 6;
  const F1 = [], F2 = [], S1 = [], S2 = [], FT = [], H2 = [], SB = [];
  const face = (c1, s1, c2, s2, t) => { F1.push(c1); S1.push(s1); F2.push(c2); S2.push(s2); FT.push(t); return F1.length - 1; };
  for (const s of segs) for (let kb = 0; kb < segNb[s.id] - 1; kb++) face(segB0[s.id] + kb, 1, segB0[s.id] + kb + 1, 1, LINK);
  const endOf = (s, n) => (s.a === n ? { s, c: segB0[s.id], atA: true } : { s, c: segB0[s.id] + segNb[s.id] - 1, atA: false });
  let upcastCollar = -1;
  const host = []; // junction cells with a side port (for the record)
  for (const n of nodes) {
    const ends = (n.segs || segs.filter((s) => s.a === n.id || s.b === n.id).map((s) => s.id)).map((id) => endOf(segs[id], n.id));
    if (n.kind === "collar") { const f = face(ends[0].c, ends[0].atA ? -1 : 1, -1, 0, n.name === "collarF" ? DOORS : OPEN); if (n.name === "collarF") upcastCollar = f; continue; }
    if (n.kind === "end" || ends.length === 1) { face(ends[0].c, ends[0].atA ? -1 : 1, -1, 0, WALL); continue; }
    if (ends.length === 2) { face(ends[0].c, ends[0].atA ? -1 : 1, ends[1].c, ends[1].atA ? 1 : -1, LINK); continue; }
    if (ends.length === 3) {
      // the side branch: a segment marked as a port (the old workings' mouth), else the cut-through, else the third
      let side = ends.findIndex((e) => e.s.port);
      if (side < 0) side = ends.findIndex((e) => e.s.kind === "cut");
      if (side < 0) side = 2;
      const main = ends.filter((e, k) => k !== side), inE = main.find((e) => !e.atA) || main[0], outE = main.find((e) => e !== inE);
      face(inE.c, inE.atA ? -1 : 1, outE.c, outE.atA ? 1 : -1, LINK);
      // the side port opens off the junction: the main line's cells on both sides of it share it
      const sd = ends[side], H = outE.c;
      const fp = face(H, 0, sd.c, sd.atA ? 1 : -1, SIDE); host.push(H); H2[fp] = inE.c; S1[fp] = inE.atA ? -1 : 1; SB[fp] = outE.atA ? 1 : -1;
      continue;
    }
    throw new Error("blast: node " + n.name + " joins " + ends.length + " segments");
  }
  // stoppings: walls across the middle of every cut-through but the last (as the ventilation has them)
  const cutSegs = segs.filter((s) => s.kind === "cut").sort((p, q) => lnum(p.name) - lnum(q.name));
  const stopFace = [], stopOpen = [];
  const nStop = opt.stoppings !== undefined ? opt.stoppings : Math.max(0, cutSegs.length - 1);
  cutSegs.slice(0, nStop).forEach((s) => {
    const nb = segNb[s.id], kb = Math.max(0, Math.min(nb - 2, Math.floor(nb / 2) - 1)), b = segB0[s.id] + kb;
    const f = F1.findIndex((c, j) => c === b && F2[j] === b + 1 && FT[j] === LINK);
    FT[f] = STOP; stopFace.push(f); stopOpen.push(false);
  });
  // seals: a closed side port where a sealed area opens off the mine (a wall on the sealed side; the junction's gas runs
  // past it as if it were not there) until openSeal(), when it becomes the open side port
  const sealList = (L.seals || []).map((sl) => {
    const s = segs[sl.seg], c = sl.face === "b" ? segB0[s.id] + segNb[s.id] - 1 : segB0[s.id];
    const f = FT.findIndex((t, j) => t === SIDE && F2[j] === c);
    if (f < 0) throw new Error("blast: seal " + sl.id + " is not at a side port");
    FT[f] = SEAL; return { id: sl.id, f, rating: sl.rating, seg: s.id };
  });
  const sealOpen = sealList.map(() => false), sealAt = sealList.map(() => Infinity);
  const sealedB = new Uint8Array(bSeg.length); for (let b = 0; b < bSeg.length; b++) sealedB[b] = segs[bSeg[b]].sealed ? 1 : 0;
  const NF = F1.length;
  const fh2 = Int32Array.from(F1.map((c, f) => (H2[f] === undefined ? -1 : H2[f]))), fsb = Float64Array.from(F1.map((c, f) => SB[f] || 0));
  const fc1 = Int32Array.from(F1), fc2 = Int32Array.from(F2), fs1 = Float64Array.from(S1), fs2 = Float64Array.from(S2), ft = Uint8Array.from(FT), fA = new Float64Array(NF);
  // neighbours for the flame (both ways across every face but walls and closed stoppings, which are checked as it runs)
  const adjL = Array.from({ length: N }, () => []);
  for (let f = 0; f < NF; f++) if (fc2[f] >= 0) { adjL[fc1[f]].push([fc2[f], f]); adjL[fc2[f]].push([fc1[f], f]); if (fh2[f] >= 0) { adjL[fh2[f]].push([fc2[f], f]); adjL[fc2[f]].push([fh2[f], f]); } }
  // the same, flat: cell b's neighbours are aN[a0[b] .. a0[b + 1]), across the faces aF[...]
  // (sized from the lists: a side port gives four entries, so 2 NF is not enough; a typed array would drop the rest unseen)
  const nAdj = adjL.reduce((t, l) => t + l.length, 0), a0 = new Int32Array(N + 1), aN = new Int32Array(nAdj), aF = new Int32Array(nAdj);
  for (let b = 0, k = 0; b < N; b++) { a0[b] = k; for (const [o, f] of adjL[b]) { aN[k] = o; aF[k] = f; k++; } a0[b + 1] = k; }
  const adj = adjL;

  // ---- state: conserved per unit length (multiplied by the flow area) ----
  const U0 = new Float64Array(N), U1 = new Float64Array(N), U2 = new Float64Array(N); // rho A, rho u A, E A
  // rho A x: the fresh share's methane, coal and rock (kg/kg) and the heat its oxygen can still release (J/kg); the burnt
  // share (kg/kg); and in the burnt share, the fuel left over from a rich burn and the oxygen left over from a lean one (J/kg)
  // and the coal's heat still to come in the burnt gas (coal burns out over C.tauCoal behind the front), with what the rock
  // dust lifted with it will soak up of it (J/kg)
  const NS = 9, Us = Array.from({ length: NS }, () => new Float64Array(N));
  const IFM = 0, ISC = 1, ISR = 2, IOX = 3, IPR = 4, IFB = 5, IOB = 6, IPH = 7, IPS = 8;
  const dU0 = new Float64Array(N), dU1 = new Float64Array(N), dU2 = new Float64Array(N), dUs = Array.from({ length: NS }, () => new Float64Array(N));
  const r = new Float64Array(N), u = new Float64Array(N), p = new Float64Array(N), cs = new Float64Array(N), ph = Array.from({ length: NS }, () => new Float64Array(N));
  const rL = new Float64Array(N), uL = new Float64Array(N), pL = new Float64Array(N), rR = new Float64Array(N), uR = new Float64Array(N), pR = new Float64Array(N);
  const phL = Array.from({ length: NS }, () => new Float64Array(N)), phR = Array.from({ length: NS }, () => new Float64Array(N));
  const depC = new Float64Array(N), depR = new Float64Array(N), tic = new Float64Array(N), X0 = new Float64Array(N);
  const lit = new Uint8Array(N), detm = new Uint8Array(N), burnNow = new Uint8Array(N), detNow = new Uint8Array(N), Fc = new Float64Array(N), BRrun = new Float64Array(N);
  const fside = new Int8Array(N), tuA = new Float64Array(N), ind = new Float64Array(N), plag = new Float64Array(N).fill(BLAST.p0), t1 = new Float64Array(N), vf = new Float64Array(N), alpha = new Float64Array(N), tl = new Float64Array(N), par = new Int32Array(N), hop = new Float64Array(N);
  const bpMax = new Float64Array(N), bqMax = new Float64Array(N), btP = new Float64Array(N), btF = new Float64Array(N), btD = new Float64Array(N), bT = new Float64Array(N);
  const B = {
    // per layout cell, for the stages that draw and break things
    p: new Float64Array(NC), u: new Float64Array(NC), rho: new Float64Array(NC), T: new Float64Array(NC), Y: new Float64Array(NC), dust: new Float64Array(NC),
    flame: new Uint8Array(NC), det: new Uint8Array(NC), pMax: new Float64Array(NC), qMax: new Float64Array(NC), tFlame: new Float64Array(NC), tP: new Float64Array(NC), tDet: new Float64Array(NC),
    onSub: null, // a function (B, dt) called after every substep: Task 5 checks what has failed there
    t: 0, active: false, stage: "out", cj: 0, doorsOpen: false, ignited: -1, ddt: null, frontV: 0, steps: 0, lagged: 0, owed: 0,
    bal: { out: 0, outE: 0, wall: 0, rock: 0, char: 0, imp: 0, body: 0, fixes: 0, clip: 0, clipKg: 0 },
    N, map, members, bx: bX, by: bY, bz: bZ, dxc, consts: C, cjOf, qc, hr, qLean, faces: { fc1, fc2, ft, stopFace }, host,
  };
  const U = () => [U0, U1, U2].concat(Us);

  // the areas: each face's flow area from the static obstacles alone (Asf), each cell's own area A (its volume per metre, the
  // area its state is held over) from those and the floor machines (Ruling 29: a machine keeps its volume, but it is no step in
  // the faces' area, so no momentum contraction; the per-face area source still keeps a gas at rest at rest). The conveyances
  // are left out of the volume (no fuel in the shafts, and a 2 m volume step would jump the pressure there)
  function areas() {
    for (let b = 0; b < N; b++) {
      let blk = 0; for (const i of members[b]) blk += L.blockage(i);
      blk /= members[b].length; BR[b] = blk; Asf[b] = bA0[b] * (1 - blk); Ablk[b] = bA0[b] * blk;
      if (L.volBlockage) { let vb = 0; for (const i of members[b]) vb += L.volBlockage(i); A[b] = bA0[b] * (1 - vb / members[b].length); } else A[b] = Asf[b];
      // the obstacles' drag area: from the layout's drag table where it has one (each body's frontal area once, spread along
      // it, Ruling 25); a layout without one (the test tubes, whose obstacles are cells) takes the blocked area per cell
      if (L.dragArea) { let d = 0; for (const i of members[b]) d += L.dragArea(i); CdA[b] = d; } else CdA[b] = Ablk[b];
    }
    movers();
    for (let f = 0; f < NF; f++) fA[f] = ft[f] === SIDE ? Math.min(Asf[fc1[f]], Asf[fc2[f]]) : fc2[f] >= 0 ? Math.min(Asf[fc1[f]], Asf[fc2[f]]) : Asf[fc1[f]];
    // (a cell whose faces are wider than its own area, a machine's, turns over its gas that much faster: its step is that much
    // shorter, rA = the widest face over its area, at least 1; never above 1 where nothing keeps a volume, as in the test tubes)
    rA.fill(1);
    for (let f = 0; f < NF; f++) for (const c of [fc1[f], fc2[f], fh2[f]]) if (c >= 0 && fA[f] > A[c]) rA[c] = Math.max(rA[c], fA[f] / A[c]);
  }
  // the movable bodies (Ruling 28): no step in the flow area; their blockage counts in the blockage ratio that drives the
  // flame's turbulence (BR), and they take drag from the gas (CdM, their drag area, and VM, their speed along the segment,
  // weighted by drag area). Only where the layout has the movable tables (the test tubes have none: nothing changes there)
  function movers(only) {
    if (!L.moveBlockage) return;
    const one = (b) => {
      let mb = 0, sb = 0, dm = 0, dv = 0;
      for (const i of members[b]) { mb += L.moveBlockage(i); sb += L.blockage(i); const a = L.dragMovArea(i); dm += a; dv += a * L.vel(i); }
      const n = members[b].length; BR[b] = Math.min(0.99, (sb + mb) / n); CdM[b] = dm; VM[b] = dm > 0 ? dv / dm : 0;
    };
    if (only) for (const b of only) one(b); else for (let b = 0; b < N; b++) one(b);
  }
  // ambient air, still, no fuel, no dust lifted; the deposits and the switches' stone dust stay as loaded
  function ambient() {
    areas();
    const oxA = oxAir(0);
    for (let b = 0; b < N; b++) {
      const m = rho0 * A[b];
      U0[b] = m; U1[b] = 0; U2[b] = (C.p0 / gm1) * A[b];
      Us[IFM][b] = 0; Us[ISC][b] = 0; Us[ISR][b] = 0; Us[IOX][b] = m * oxA; Us[IPR][b] = 0; Us[IFB][b] = 0; Us[IOB][b] = 0; Us[IPH][b] = 0; Us[IPS][b] = 0;
    }
  }
  function clearRecords() {
    tuA.fill(0); ind.fill(0); plag.fill(C.p0); t1.fill(Infinity); vf.fill(0); alpha.fill(0); lit.fill(0); detm.fill(0); burnNow.fill(0); detNow.fill(0); Fc.fill(0); BRrun.fill(0); tl.fill(Infinity); par.fill(-1); hop.fill(0);
    bpMax.fill(0); bqMax.fill(0); btP.fill(Infinity); btF.fill(Infinity); btD.fill(Infinity);
    for (let f = 0; f < stopFace.length; f++) { ft[stopFace[f]] = STOP; stopOpen[f] = false; }
    for (let k = 0; k < sealList.length; k++) { ft[sealList[k].f] = SEAL; sealOpen[k] = false; sealAt[k] = Infinity; }
    if (upcastCollar >= 0) ft[upcastCollar] = DOORS;
    B.t = 0; B.active = false; B.stage = "out"; B.cj = 0; B.doorsOpen = false; B.ignited = -1; B.ddt = null; B.ddts = []; B.frontV = 0; B.tLastFlame = 0; B.doorsAt = undefined; B.steps = 0; B.lagged = 0; B.owed = 0;
    B.bal = { out: 0, outE: 0, wall: 0, rock: 0, char: 0, imp: 0, body: 0, fixes: 0, clip: 0, clipKg: 0 }; FM.fill(0);
  }

  // load the mine as it is: the methane per layout cell (volume share, as V.ch4) and the stone dust from the switches
  // (dustIn in the face area, dustOut everywhere else, as dustAt in shift.js). o.coal overrides the coal deposit (kg/m3; 0 for
  // none). Everything else is still air at p0 and T0 (the ventilation's 2 m/s is ignored).
  // The sealed area (cells of sealed segments) is not in ch4 (the ventilation leaves it out): it holds C.sealCH4 methane
  // (o.sealCH4 overrides) and its own stone dust, C.sealTic; o.sealGone: a seal that failed in an earlier blast stays open
  // and the area holds air.
  B.load = function (ch4, SW, o) {
    o = o || {};
    clearRecords(); ambient();
    const coal = o.coal !== undefined ? o.coal : C.coal, sw = SW || { dustOut: 0.85, dustIn: 0.85 };
    const sX = o.sealGone ? 0 : o.sealCH4 !== undefined ? o.sealCH4 : C.sealCH4;
    if (o.sealGone) for (let k = 0; k < sealList.length; k++) B.openSeal(k + 1);
    for (let b = 0; b < N; b++) {
      let X = 0, t = 0;
      if (sealedB[b]) { X = sX; t = C.sealTic; }
      else for (const i of members[b]) { X += ch4 ? Math.min(1, Math.max(0, ch4[i] || 0)) : 0; t += L.cells[i].area === "face" ? sw.dustIn : sw.dustOut; }
      if (!sealedB[b]) X /= members[b].length, t /= members[b].length;
      t = Math.min(0.98, Math.max(0, t));
      X0[b] = X; tic[b] = t;
      const Y = yOf(X), m = U0[b];
      Us[IFM][b] = m * Y; Us[IOX][b] = m * oxAir(Y);
      depC[b] = coal * bA0[b] * (segs[bSeg[b]].kind === "shaft" ? C.shaftDust : 1); depR[b] = depC[b] * (t / (1 - t)); // kg per m of roadway
    }
    return B;
  };
  B.reset = function () { clearRecords(); ambient(); depC.fill(0); depR.fill(0); X0.fill(0); tic.fill(0); sync(); return B; };
  // light it at a layout cell
  // o.det: a direct initiation (as the Lake Lynn tube's bag of methane-oxygen and blasting cap): the gas within o.len
  // metres (default 4) of the cell explodes at once and reacts in detonation
  B.ignite = function (cell, o) {
    const b = map[cell];
    B.t = 0; B.active = true; B.stage = "deflagration"; B.ignited = cell;
    light(b, -1, C.F0, 0);
    if (o && o.det) {
      B.stage = "ddt"; B.ddt = { t: 0, cell, v: 0, D: 0, x: bX[b], y: bY[b], z: bZ[b], direct: true }; B.ddts.push(B.ddt);
      const near = [[b, 0]];
      for (let k = 0; k < near.length; k++) { const [c, d] = near[k]; detm[c] = 1; lit[c] = 1; burnSet.push(c); for (const [n] of adj[c]) if (!near.some((q) => q[0] === n) && d + dxc[n] <= (o.len || 4)) near.push([n, d + dxc[n]]); }
      // the initiator: as if those metres held stoichiometric methane-oxygen, 10.0 MJ/kg (50 MJ/kg x 16 / 80), released at once
      for (const [c] of near) U2[c] += U0[c] * C.qInit;
    }
    B.cj = cjD(heatOf(X0[b]), c0);
    sync();
    return B;
  };

  // ---- the physics helpers ----
  let hm = 0, hmo = 0, he = 0, hup = true;
  // HLLC flux between left (a) and right (b) states along the face's normal (Toro, ch. 10), Davis wave speeds
  function hllc(ra, ua, pa, rb, ub, pb) {
    const ca = Math.sqrt((g * pa) / ra), cb = Math.sqrt((g * pb) / rb);
    const Sa = Math.min(ua - ca, ub - cb), Sb = Math.max(ua + ca, ub + cb);
    const Ea = pa / gm1 + 0.5 * ra * ua * ua, Eb = pb / gm1 + 0.5 * rb * ub * ub;
    if (Sa >= 0) { hm = ra * ua; hmo = ra * ua * ua + pa; he = ua * (Ea + pa); hup = true; return; }
    if (Sb <= 0) { hm = rb * ub; hmo = rb * ub * ub + pb; he = ub * (Eb + pb); hup = false; return; }
    const Ss = (pb - pa + ra * ua * (Sa - ua) - rb * ub * (Sb - ub)) / (ra * (Sa - ua) - rb * (Sb - ub));
    if (Ss >= 0) {
      const k = (ra * (Sa - ua)) / (Sa - Ss), es = k * (Ea / ra + (Ss - ua) * (Ss + pa / (ra * (Sa - ua))));
      hm = ra * ua + Sa * (k - ra); hmo = ra * ua * ua + pa + Sa * (k * Ss - ra * ua); he = ua * (Ea + pa) + Sa * (es - Ea); hup = true;
    } else {
      const k = (rb * (Sb - ub)) / (Sb - Ss), es = k * (Eb / rb + (Ss - ub) * (Ss + pb / (rb * (Sb - ub))));
      hm = rb * ub + Sb * (k - rb); hmo = rb * ub * ub + pb + Sb * (k * Ss - rb * ub); he = ub * (Eb + pb) + Sb * (es - Eb); hup = false;
    }
  }
  // an open end: the state at the exit plane from the gas inside (density, velocity outwards, pressure), against a
  // reservoir: at a collar the atmosphere, at a junction's side port the junction's gas. Out: the inside gas expands along
  // its outgoing characteristic to the reservoir's static pressure pOut, or chokes at Mach 1. In: the reservoir's gas at its
  // total pressure pT and temperature TT expands isentropically into the opening, and chokes at Mach 1.
  let br_ = 0, bu_ = 0, bp_ = 0;
  const k1 = gm1 / (2 * g), k2 = gm1 / g;
  // the inside gas's speed outwards at pressure q, along its outgoing characteristic, less the reservoir gas's (negative)
  // speed in, having fallen from its total state (pT, TT) to q
  function inGap(q, ui, ci, pi, pT, TT) { return ui + ((2 * ci) / gm1) * (1 - Math.pow(q / pi, k1)) + Math.sqrt(Math.max(0, 2 * cp * TT * (1 - Math.pow(q / pT, k2)))); }
  function opening(ri, ui, pi, pOut, pT, TT) {
    const ci = Math.sqrt((g * pi) / ri), Rp = ui + (2 * ci) / gm1, pa = pOut;
    if (ui >= ci) { br_ = ri; bu_ = ui; bp_ = pi; return; }
    let rb = ri * Math.pow(pa / pi, 1 / g), cb = Math.sqrt((g * pa) / rb), ub = Rp - (2 * cb) / gm1;
    if (ub >= 0) {
      if (ub > cb) { cb = (Rp * gm1) / (g + 1); ub = cb; rb = ri * Math.pow(cb / ci, 2 / gm1); br_ = rb; bu_ = ub; bp_ = pi * Math.pow(rb / ri, g); return; }
      br_ = rb; bu_ = ub; bp_ = pa; return;
    }
    // in: where the reservoir's gas meets the gas inside (a contact: the same pressure and speed on both sides, not the
    // same temperature) the pressure p is the one at which the inside gas, reached along its outgoing characteristic, moves
    // at the speed the reservoir's gas gains in falling from its total pressure to p. That speed is u = ui + 2 ci / (g - 1)
    // (1 - (p / pi)^((g - 1) / 2 g)) on the inside and -(2 cp TT (1 - (p / pT)^((g - 1) / g)))^0.5 on the outside; the
    // difference falls as p rises, so a bisection finds it. (Taking p as the inside face's pressure instead makes the speed
    // swing with the square root of a tiny pressure difference, and a still column then rocks itself.)
    const pStar = pT * Math.pow(2 / (g + 1), 1 / k2);
    let lo = pStar, hi = pT;
    if (inGap(lo, ui, ci, pi, pT, TT) <= 0) hi = lo; // choked: the gas comes in at Mach 1 whatever the inside does
    else for (let it = 0; it < 48; it++) { const mid = 0.5 * (lo + hi); if (inGap(mid, ui, ci, pi, pT, TT) > 0) lo = mid; else hi = mid; }
    const pe = hi, rt = pT / (C.R * TT), rb2 = rt * Math.pow(pe / pT, 1 / g), Te = TT * Math.pow(pe / pT, k2);
    br_ = rb2; bp_ = pe; bu_ = -Math.sqrt(Math.max(0, 2 * cp * (TT - Te)));
  }
  const minmod = (a, b) => (a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b);
  // superbee for the carried fuels and the burnt share: it keeps the edge of a gas zone and of the burnt gas sharp (minmod
  // smears a contact over tens of metres in a few hundred metres of travel, diluting a zone's edge below its lean limit)
  const superbee = (a, b) => { if (a * b <= 0) return 0; const s = a > 0 ? 1 : -1, x = Math.abs(a), y = Math.abs(b); return s * Math.max(Math.min(2 * x, y), Math.min(x, 2 * y)); };
  const AIR = [0, 0, 0, oxAir(0), 0, 0, 0, 0, 0];
  const SLOPE = opt.minmodScalars ? minmod : superbee;

  function prims() {
    let smax = 0;
    for (let b = 0; b < N; b++) {
      const m = U0[b], Ab = A[b];
      let rho = m / Ab, uu = U1[b] / m, pp = gm1 * (U2[b] / Ab - 0.5 * rho * uu * uu);
      if (!(pp > 10)) { pp = 10; U2[b] = Ab * (pp / gm1 + 0.5 * rho * uu * uu); B.bal.fixes++; B.bal.fixAt = b; B.bal.fixT = B.t; }
      r[b] = rho; u[b] = uu; p[b] = pp; const c = Math.sqrt((g * pp) / rho); cs[b] = c;
      for (let k = 0; k < NS; k++) ph[k][b] = Us[k][b] / m;
      const s = ((Math.abs(uu) + c) / dxc[b]) * rA[b]; if (s > smax) smax = s;
    }
    return smax;
  }
  // MUSCL-Hancock: limited slopes of the primitives along the segment, each face's state evolved half a step
  function predict(dt) {
    for (let b = 0; b < N; b++) {
      const a = prevS[b], c = nextS[b];
      let dr = 0, du = 0, dp = 0;
      if (a >= 0 && c >= 0) { dr = minmod(r[b] - r[a], r[c] - r[b]); du = minmod(u[b] - u[a], u[c] - u[b]); dp = minmod(p[b] - p[a], p[c] - p[b]); }
      const rb = r[b], ub = u[b], pb = p[b], h = (0.5 * dt) / dxc[b];
      const tr = -h * (ub * dr + rb * du), tu = -h * (ub * du + dp / rb), tp = -h * (g * pb * du + ub * dp);
      let rl = rb - 0.5 * dr + tr, rr = rb + 0.5 * dr + tr, pl = pb - 0.5 * dp + tp, pr = pb + 0.5 * dp + tp;
      if (!(rl > 0 && rr > 0 && pl > 0 && pr > 0)) { rL[b] = rR[b] = rb; uL[b] = uR[b] = ub; pL[b] = pR[b] = pb; for (let k = 0; k < NS; k++) phL[k][b] = phR[k][b] = ph[k][b]; continue; }
      rL[b] = rl; rR[b] = rr; uL[b] = ub - 0.5 * du + tu; uR[b] = ub + 0.5 * du + tu; pL[b] = pl; pR[b] = pr;
      for (let k = 0; k < NS; k++) {
        const q = ph[k], d = a >= 0 && c >= 0 && k !== ISR && k < IFB ? SLOPE(q[b] - q[a], q[c] - q[b]) : 0, tq = -h * ub * d;
        phL[k][b] = q[b] - 0.5 * d + tq; phR[k][b] = q[b] + 0.5 * d + tq;
      }
      // a cell the flame front is crossing: its burnt gas lies on the burnt side and its fresh gas on the other, so what
      // leaves by the face towards the fresh side is fresh gas, and by the other face burnt gas (one-dimensional, the
      // interface is known: up to what the face can take of that share in this step). Without it the burnt gas leaks
      // ahead of the flame at the fresh gas's speed and the front runs ahead of itself.
      const pb2 = ph[IPR][b];
      fside[b] = 0;
      if (lit[b] && pb2 > 0.01 && pb2 < 0.99 && a >= 0 && c >= 0 && ph[IPR][a] !== ph[IPR][c]) {
        const burntLeft = ph[IPR][a] > ph[IPR][c], fr = 1 - pb2, cfl = (Math.abs(ub) * dt) / dxc[b] + 1e-9;
        const bf = Math.min(1, fr / cfl), bb = Math.min(1, pb2 / cfl);
        fside[b] = burntLeft ? 1 : -1; // the fresh gas is on this side (+1: the right face, -1: the left); see faceQ
        for (let k = 0; k < NS; k++) phL[k][b] = phR[k][b] = ph[k][b];
        // and at the fresh gas's density (cold) on its side, the burnt gas's (hot) on the other, at the cell's pressure
        // (the fresh gas's temperature: the cell's estimate, but never colder than the fresh gas next door brought to this
        // cell's pressure along its isentrope. The estimate takes the burnt gas as the fresh plus its heat, and burnt gas
        // that has since expanded is cooler than that, which would make the fresh face too cold and too dense)
        const nf = burntLeft ? c : a, Tn = (p[nf] / (r[nf] * C.R)) * Math.pow(pb / p[nf], gm1 / g);
        const Tc = pb / (rb * C.R), Tu0 = Math.min(Tc, Math.max(Tn, tuA[b] > 0 ? tuA[b] : Tc));
        const ru = pb / (C.R * Tu0), Tb0 = (Tc - fr * Tu0) / pb2, rbn = pb / (C.R * Math.max(Tb0, Tu0));
        // (the denser fresh gas only as far as the face can draw on the cell's fresh mass in this step)
        const bfr = Math.min(bf, (0.5 * fr * rb) / (ru * cfl));
        if (burntLeft) { rR[b] = (1 - bfr) * rR[b] + bfr * ru; rL[b] = (1 - bb) * rL[b] + bb * rbn; }
        else { rL[b] = (1 - bfr) * rL[b] + bfr * ru; rR[b] = (1 - bb) * rR[b] + bb * rbn; }
      }
    }
  }
  // The carried species move along edges (from a cell to its neighbour, or out of a collar), gathered first; then no cell
  // may send more of a species in a step than it holds: each donor's outflow of it is scaled down to its content, at both
  // ends, so it stays conservative. Without this the flame front's one-cell faces could draw a species below nought.
  const ME = 3 * NF, eD = Array.from({ length: NS }, () => new Int32Array(ME)), eR = Array.from({ length: NS }, () => new Int32Array(ME));
  const eA = Array.from({ length: NS }, () => new Float64Array(ME)), nE = new Int32Array(NS), outK = new Float64Array(N);
  // amt kg/s of species k from cell a0 to cell b0 (negative: from b0 to a0); -1 is outside (no limit on what comes in)
  function edge(k, a0, b0, amt) {
    const n = nE[k]++;
    if (amt >= 0) { eD[k][n] = a0; eR[k][n] = b0; eA[k][n] = amt; } else { eD[k][n] = b0; eR[k][n] = a0; eA[k][n] = -amt; }
  }
  function applyEdges(dt) {
    for (let k = 0; k < NS; k++) {
      const D = eD[k], R = eR[k], Am = eA[k], n = nE[k], dU = dUs[k], Uk = Us[k];
      outK.fill(0);
      for (let e = 0; e < n; e++) if (D[e] >= 0) outK[D[e]] += Am[e];
      // the share each donor can give: what it holds over what it would send this step
      for (let b = 0; b < N; b++) { const o = outK[b] * dt, h = Math.max(0, Uk[b] * dxc[b]); outK[b] = o > h ? h / o : 1; }
      for (let e = 0; e < n; e++) {
        const d = D[e], r = R[e], a = Am[e] * (d >= 0 ? outK[d] : 1);
        if (d >= 0) dU[d] -= a; if (r >= 0) dU[r] += a;
        if (r < 0 && k === IFM) B.bal.outF = (B.bal.outF || 0) + a * dt;
      }
      nE[k] = 0;
    }
  }
  // what a front cell sends through a face, per kg: by its fresh-side face, its fresh gas first, as far as it has fresh
  // gas for the mass leaving this step, then burnt gas; by the other face the other way round (in one dimension the
  // interface is known). For any other cell, its reconstructed face value q0.
  function faceQ(k, c, right, Fm, dt, q0) {
    const sd = fside[c]; if (!sd) return q0;
    const pr = ph[IPR][c], fr = 1 - pr, mOut = Math.abs(Fm) * dt + 1e-30, mc = U0[c] * dxc[c];
    const fresh = k === IPR || k >= IFB ? 0 : ph[k][c] / fr, burnt = k === IPR ? 1 : k >= IFB ? ph[k][c] / pr : 0;
    if ((sd > 0) === right) { const be = Math.min(1, (fr * mc) / mOut); return be * fresh + (1 - be) * burnt; }
    const bb = Math.min(1, (pr * mc) / mOut); return bb * burnt + (1 - bb) * fresh;
  }
  const sv = [0, 0, 0, 0, 0];
  function fluxes(dt) {
    for (let f = 0; f < NF; f++) {
      const t = ft[f], c1 = fc1[f], c2 = fc2[f], s1 = fs1[f], s2 = fs2[f], Af = fA[f];
      if (t === SIDE) {
        // the side branch's opening into the junction: the two main-line cells either side of it are the junction's gas,
        // a reservoir at rest across the port (the main line's flow runs past it). Gas leaving the branch expands along its
        // own characteristic to the junction's static pressure and is let go there, as a jet into a chamber; gas entering
        // the branch comes from the junction's total state, its pressure raised towards the main flow's stagnation pressure
        // by C.portStag (ours), matched to the branch gas along its characteristic. The same opening as a collar's, with
        // the junction for the atmosphere. (A Riemann problem against junction gas held at rest instead stagnates the
        // branch's own flow at the port, and reflects a shock coming out of the branch almost as a wall would.)
        const Ha = c1, Hb = fh2[f], Hm = p[Ha] >= p[Hb] ? Ha : Hb, ra = r[Hm], pa = p[Hm], um = Hm === Ha ? fsb[f] * u[Ha] : s1 * u[Hb];
        const M2 = (um * um * ra) / (g * pa), ps = pa * Math.pow(1 + 0.5 * gm1 * M2, g / gm1), pg = pa + C.portStag * (ps - pa), rg = ra * Math.pow(pg / pa, 1 / g);
        const rb = s2 > 0 ? rL[c2] : rR[c2], ub = s2 > 0 ? uL[c2] : -uR[c2], pb = s2 > 0 ? pL[c2] : pR[c2];
        opening(rb, -ub, pb, pa, pg, pg / (rg * C.R));
        const un = -bu_, Fm = br_ * un * Af, Fmo = (br_ * un * un + bp_) * Af, Fe = un * (bp_ / gm1 + 0.5 * br_ * un * un + bp_) * Af;
        dU0[Ha] -= 0.5 * Fm; dU2[Ha] -= 0.5 * Fe; if (Fm > 0) dU1[Ha] -= 0.5 * Fm * u[Ha];
        dU0[Hb] -= 0.5 * Fm; dU2[Hb] -= 0.5 * Fe; if (Fm > 0) dU1[Hb] -= 0.5 * Fm * u[Hb];
        dU0[c2] += Fm; dU1[c2] += s2 * (Fmo - p[c2] * Af); dU2[c2] += Fe;
        // what goes through: out of the junction, each junction cell's own mix (the port is at neither end of a front
        // there); out of the branch, its face's, fresh gas first if it is a front cell with its fresh side here
        for (let k = 0; k < NS; k++) {
          if (Fm >= 0) { edge(k, Ha, c2, 0.5 * Fm * ph[k][Ha]); edge(k, Hb, c2, 0.5 * Fm * ph[k][Hb]); }
          else { const q = faceQ(k, c2, s2 < 0, Fm, dt, s2 > 0 ? phL[k][c2] : phR[k][c2]); edge(k, Ha, c2, 0.5 * Fm * q); edge(k, Hb, c2, 0.5 * Fm * q); }
        }
        continue;
      }
      // c1's state at this face, with its velocity along the face's normal
      const ra = s1 > 0 ? rR[c1] : rL[c1], ua = s1 > 0 ? uR[c1] : -uL[c1], pa = s1 > 0 ? pR[c1] : pL[c1];
      if (t === LINK) {
        const rb = s2 > 0 ? rL[c2] : rR[c2], ub = s2 > 0 ? uL[c2] : -uR[c2], pb = s2 > 0 ? pL[c2] : pR[c2];
        hllc(ra, ua, pa, rb, ub, pb);
        const Fm = hm * Af, Fmo = hmo * Af, Fe = he * Af;
        dU0[c1] -= Fm; dU1[c1] -= s1 * (Fmo - p[c1] * Af); dU2[c1] -= Fe;
        dU0[c2] += Fm; dU1[c2] += s2 * (Fmo - p[c2] * Af); dU2[c2] += Fe;
        for (let k = 0; k < NS; k++) { const q = Fm >= 0 ? faceQ(k, c1, s1 > 0, Fm, dt, s1 > 0 ? phR[k][c1] : phL[k][c1]) : faceQ(k, c2, s2 < 0, Fm, dt, s2 > 0 ? phL[k][c2] : phR[k][c2]); edge(k, c1, c2, Fm * q); }
        continue;
      }
      if (t === SEAL) {
        // a closed seal: a wall on the sealed side; on the mine's side the junction's gas runs past it (the main line's
        // own face carries it), so nothing is added there
        const rb = s2 > 0 ? rL[c2] : rR[c2], ub = s2 > 0 ? -uL[c2] : uR[c2], pb = s2 > 0 ? pL[c2] : pR[c2];
        hllc(rb, ub, pb, rb, -ub, pb); dU1[c2] += s2 * (hmo * Af - p[c2] * Af);
        continue;
      }
      if (t === STOP) {
        // a closed stopping: a wall on each side
        hllc(ra, ua, pa, ra, -ua, pa); dU1[c1] -= s1 * (hmo * Af - p[c1] * Af);
        const rb = s2 > 0 ? rL[c2] : rR[c2], ub = s2 > 0 ? -uL[c2] : uR[c2], pb = s2 > 0 ? pL[c2] : pR[c2];
        hllc(rb, ub, pb, rb, -ub, pb); dU1[c2] += s2 * (hmo * Af - p[c2] * Af);
        continue;
      }
      if (t === WALL || t === DOORS) {
        hllc(ra, ua, pa, ra, -ua, pa);
        dU1[c1] -= s1 * (hmo * Af - p[c1] * Af); B.bal.imp -= s1 * hmo * Af * dt;
        continue;
      }
      // OPEN: a collar
      opening(ra, ua, pa, C.p0, C.p0, C.T0);
      const Fm = br_ * bu_ * Af, Fmo = (br_ * bu_ * bu_ + bp_) * Af, Fe = bu_ * (bp_ / gm1 + 0.5 * br_ * bu_ * bu_ + bp_) * Af;
      dU0[c1] -= Fm; dU1[c1] -= s1 * (Fmo - p[c1] * Af); dU2[c1] -= Fe;
      B.bal.out += Fm * dt; B.bal.outE += Fe * dt; B.bal.imp -= s1 * Fmo * dt;
      for (let k = 0; k < NS; k++) { const q = Fm >= 0 ? faceQ(k, c1, s1 > 0, Fm, dt, s1 > 0 ? phR[k][c1] : phL[k][c1]) : AIR[k]; edge(k, c1, -1, Fm * q); }
    }
  }

  // light a blast cell: b lit from b0 (or the ignition, b0 = -1)
  function light(b, b0, F, d) {
    lit[b] = 1; tl[b] = B.t; Fc[b] = F;
    if (t1[b] === Infinity) { t1[b] = B.t; par[b] = b0; hop[b] = d; } // the front's own path: first lightings only
  }
  // A burn (per kg): the methane takes the oxygen first (gas burns before the coal can give off its volatiles), the coal
  // what is left; the rock dust soaks up heat only up to what the coal gave (ours). Sets bM, bD, bSink.
  let bM = 0, bD = 0, bSink = 0;
  function burnOf(fm, sc, sr, ox) { bM = Math.min(fm * C.LHV, ox); bD = Math.min(sc * qc, kox * (ox - bM)); bSink = Math.min(sr * hr, bD); return bM + bD - bSink; }
  // nothing to burn in the fresh gas (no methane, no coal lifted): skip the mixture's sums
  function quiet(b) { if (Us[IFM][b] > 0 || Us[ISC][b] > 0) return false; fFlam = fDet = false; fGross = fNet = fFuel = 0; fX = 0; fPhi = 0; fPhiD = 0; return true; }
  // the fresh gas of a cell: its fuels per kg of fresh gas, and what they are worth
  let fPhiD = 0, fX = 0, fGross = 0, fNet = 0, fPhi = 0, fFlam = false, fDet = false, fFuel = 0;
  function freshOf(b) {
    const m = U0[b], fresh = 1 - Us[IPR][b] / m;
    if (fresh < 1e-3) { fFlam = fDet = false; fGross = fNet = fFuel = 0; fPhiD = 0; return fresh; }
    const fmF = Us[IFM][b] / m / fresh, scF = Us[ISC][b] / m / fresh, srF = Us[ISR][b] / m / fresh, oxF = Us[IOX][b] / m / fresh;
    fX = xOf(Math.min(1, Math.max(0, fmF)));
    fFuel = fmF * C.LHV + scF * qc; fGross = Math.min(fFuel, oxF); fNet = burnOf(fmF, scF, srF, oxF);
    const phiM = phiOf(fX), phiD = (bD - bSink) / qSt; fPhiD = phiD;
    fPhi = phiM <= GU.phiPk ? Math.min(phiM + phiD, GU.phiPk) : phiM;
    fFlam = fNet >= qLean && fX <= C.uel;
    fDet = fFlam && fX <= C.detHi && (fX >= C.detLo || (fX >= C.hybMin && fNet >= heatOf(C.detLo)));
    return fresh;
  }
  // the fresh gas's temperature in a part-burnt cell: the cell's temperature is the mass average of the fresh gas (Tu) and
  // the burnt (Tu + Q, Q the fresh mixture's heat over cp), so Tu = T - pr Q. It counts shock heating as the fresh gas's own.
  // (with the coal's heat still to come, pend, the burnt gas is that much cooler)
  const relOf = (pr, pend) => Math.max(0, pr * Math.max(0, fNet) - pend) / cp;
  const alphaOf = (T, pr, Tu, pend) => Math.min(1, Math.max(0, (pr * Tu + relOf(pr, pend)) / T));
  const tuOf = (T, pr, pend) => Math.max(150, T - relOf(pr, pend));
  // methane's ignition delay (s) at temperature T and pressure p, X its share of the fresh gas: Seery and Bowman (1970),
  // tau = 7.65e-18 exp(46,000 / R T) [CH4]^0.4 [O2]^-1.6, concentrations in mol/cm3, R in cal/mol K
  function tauIgn(T, pp, X) {
    const n = pp / (8.314 * T) * 1e-6, ch4 = Math.max(1e-12, X * n), o2 = 0.21 * (1 - X) * n;
    return 7.65e-18 * Math.exp(46000 / (1.987 * T)) * Math.pow(ch4, 0.4) * Math.pow(o2, -1.6);
  }
  // the most a deflagration can burn into its fresh gas: the CJ deflagration, where the burnt gas leaves the flame at its own
  // speed of sound c_b, so the fresh gas enters at c_b rho_b / rho_u = c_b / E (E the expansion at constant pressure). Uses
  // the fresh gas found by the last freshOf().
  function stMax(Tu) { const Tb = Tu + fNet / cp; return Math.sqrt(g * C.R * Tb) * (Tu / Tb); }
  function open(f) { const t = ft[f]; return t === LINK || t === SIDE || t === OPEN; }

  // the burning, the dust and the wall heat loss for one step (after the gas dynamics)
  function react(dt) {
    let anyDet = false, anyFlame = false, vmax = 0;
    burnNow.fill(0); detNow.fill(0);
    for (let b = 0; b < N; b++) {
      const m = U0[b], Ab = A[b], rho = m / Ab, uu = U1[b] / m;
      let pp = gm1 * (U2[b] / Ab - 0.5 * rho * uu * uu), T = pp / (rho * C.R);
      // the dust: lifted by the dynamic pressure of the flow over it
      // (entrainment: the layer goes up at a rate of the flow's speed over its threshold, per C.liftL metres of flow)
      const q = 0.5 * rho * uu * uu;
      if (q > 0.5 * rho0 * C.liftU * C.liftU && depC[b] + depR[b] > 0) {
        const lam = (Math.sqrt((2 * q) / rho0) - C.liftU) / C.liftL, fr = 1 - Math.exp(-lam * dt);
        const dc = depC[b] * fr, dr = depR[b] * fr; depC[b] -= dc; depR[b] -= dr; Us[ISC][b] += dc; Us[ISR][b] += dr;
      }
      const fresh = quiet(b) ? 1 - Us[IPR][b] / m : freshOf(b), net0 = fNet, pend = (Us[IPH][b] - Us[IPS][b]) / m;
      if (!fFlam && burnSet.indexOf(b) < 0) { lit[b] = 0; detm[b] = 0; }
      else {
        const pr = 1 - fresh, Tu = tuOf(T, pr, pend);
        tuA[b] = Tu;
        // a detonation: the reacting gas behind a detonation's shock drives that shock into the next cell; once the shock
        // has lifted a fresh detonable cell to 0.3 of its detonating neighbour's pressure, and at least tripled the pressure
        // the cell had a moment before (so it is the shock that did it, not gas already squeezed by a fast flame), its
        // fresh gas reacts too. And fresh detonable gas a shock has heated autoignites once its ignition delay has run out:
        // the Livengood-Wu integral of dt / tau over methane's delay (Seery and Bowman 1970) reaching 1
        if (!detm[b] && fDet && pr < 0.95) {
          if (pr < 0.5 && Tu > 700) { ind[b] += dt / tauIgn(Tu, pp, fX); } 
          let go = ind[b] >= 1;
          if (!go && pp >= C.detJump * plag[b]) for (let k = a0[b]; k < a0[b + 1]; k++) { const o = aN[k]; if (btD[o] < Infinity && B.t - btD[o] < C.detMem && open(aF[k]) && pp >= C.detTrig * p[o]) { go = true; break; } }
          if (go) { detm[b] = 1; if (!lit[b]) light(b, -1, Fc[b] || C.F0, 0); }
        }
        // a deflagration: lit by a burning or freshly burnt hot neighbour
        if (!lit[b]) {
          let src = -1, best = -1, sf = -1;
          for (let k = a0[b]; k < a0[b + 1]; k++) {
            const o = aN[k], f = aF[k];
            if (!open(f)) continue;
            // a neighbour lit before this step whose burnt gas fills half of it, or hot products
            if (alpha[o] >= C.alphaLight && ((lit[o] && tl[o] < B.t) || (!lit[o] && bT[o] >= C.Tcontact))) { if (tl[o] > best || src < 0) { best = tl[o]; src = o; sf = f; } }
          }
          if (src >= 0) {
            const d = 0.5 * (dxc[b] + dxc[src]);
            const SL = SLphi(fPhi) * Math.pow(Tu / 298, GU.aT) * Math.pow(pp / C.p0, GU.bP);
            BRrun[b] = Math.max(BR[b], BRrun[src] * Math.exp(-d / C.wake));
            // the turbulent burning velocity: Gulder's form (1990) with our F0 = 5 in place of his 1 (tuned) and far outside
            // its fitted range, S_T / S_L = F0 + 0.62 (u' / S_L)^0.5 Re_t^0.25, with u' = I |u| the turbulence of the flow
            // ahead, Re_t = u' l / nu and l = C.lt hydraulic diameters
            const I = C.I0 + C.I1 * BRrun[b] + C.Id * fPhiD, up = I * Math.abs(uu), nu = C.nu * Math.pow(Tu / 293, 1.7) * (C.p0 / pp);
            const Ft = C.F0 + 0.62 * Math.sqrt(up / Math.max(SL, 1e-3)) * Math.pow((up * C.lt * dh[b]) / nu, 0.25), F = Fc[src] + (Ft - Fc[src]) * Math.min(1, d / C.Lt);
            light(b, src, F, d);
            // the front's speed along the roadway: time of flight over the last 10 m or more of its path (at least three
            // hops, so a cell lit by burnt gas pushed into it in the same step doesn't count as infinitely fast); near the
            // ignition, the fresh gas's own speed away from the flame plus the burning velocity
            // (a cell lit again, by unburnt gas sloshing back into hot products, is not a front: no DDT from it)
            let v = 0, dd = 0, kk = b, nh = 0;
            const first = t1[b] === B.t;
            // (only back through parents lit earlier: a cell lit by hot products that are not yet lit themselves, which that cell
            // then lights, makes a two-cell loop in the path, and walking round it adds distance with no time)
            while (par[kk] >= 0 && t1[par[kk]] < t1[kk] && (dd < 10 || nh < 3)) { dd += hop[kk]; kk = par[kk]; nh++; }
            if (!first) v = 0;
            else if (nh >= 3 && B.t > t1[kk]) v = dd / (B.t - t1[kk]);
            else { const un = ft[sf] === SIDE ? (b === fc2[sf] ? fs2[sf] * uu : 0) : b === fc2[sf] ? fs2[sf] * uu : -fs1[sf] * uu; v = Math.max(0, un) + Math.min(SL * F, stMax(Tu)); }
            vf[b] = v; if (v > vmax) vmax = v;
            const Dl = cjD(fGross, c0);
            // DDT: the fresh gas left in the flame brush (every burning cell within C.brush metres of this one, either way)
            // explodes at once, as hot spots in shock-squeezed, turbulent gas do at the onset of detonation
            if (fDet && !anyDet && B.stage === "deflagration" && v >= 0.5 * Dl) {
              B.stage = "ddt"; const ev = { t: B.t, cell: members[b][0], v, D: Dl, x: bX[b], y: bY[b], z: bZ[b] };
              if (!B.ddt) B.ddt = ev; B.ddts.push(ev);
              burnNext.length = 0; burnNext.push(b); detm[b] = 1;
              const dist = [0];
              for (let k = 0; k < burnNext.length; k++) for (const [o, f] of adj[burnNext[k]]) {
                const d = dist[k] + 0.5 * (dxc[o] + dxc[burnNext[k]]);
                if (lit[o] && open(f) && d <= C.brush && burnNext.indexOf(o) < 0) { burnNext.push(o); dist.push(d); detm[o] = 1; }
              }
            }
          }
        }
        if (lit[b]) {
          let f;
          if (burnSet.indexOf(b) >= 0) f = 1;
          else if (detm[b]) f = 1 - Math.exp((-cjD(fGross, c0) / (C.nz * dxc[b])) * dt);
          else {
            // the front eats the fresh gas at rho_u S_T over the section while it is in the cell (until the burnt gas fills
            // half the cell, then tapering as the cell fills)
            const SL = SLphi(fPhi) * Math.pow(Tu / 298, GU.aT) * Math.pow(pp / C.p0, GU.bP);
            // ... while the front is in it: a cell next to one the front has crossed (its burnt gas filling C.alphaLight of
            // it), or the ignition kernel's own cell. The front moves on when this cell is that full; what fresh gas it has
            // left then (a percent or two of its mass) burns out at the same rate
            const ST = Math.min(SL * Fc[b], stMax(Tu));
            let w = b === map[B.ignited] ? 1 : 0;
            for (let k = a0[b]; k < a0[b + 1] && !w; k++) if (open(aF[k]) && alpha[aN[k]] >= C.alphaLight) w = 1;
            f = Math.min(1, ((pp / (C.R * Tu)) * ST * w * dt) / (rho * fresh * dxc[b]));
          }
          // the share f of the fresh gas burns: its fuel against its oxygen; what one of them leaves over goes on in the
          // burnt gas; the rock dust in it soaks up its heat
          const db = f * fresh;
          const dfm = (f * Us[IFM][b]) / m, dsc = (f * Us[ISC][b]) / m, dsr = (f * Us[ISR][b]) / m, dox = (f * Us[IOX][b]) / m;
          // the methane's heat comes at once; the coal's (what it can burn of it) goes into the burnt gas to come out over
          // C.tauCoal, with the rock dust's share of it; the coal it can't burn in its time is char, left
          const heat = burnOf(dfm, dsc, dsr, dox) - bD + bSink;
          Us[IFM][b] -= m * dfm; Us[ISC][b] -= m * dsc; Us[ISR][b] -= m * dsr; Us[IOX][b] -= m * dox; Us[IPR][b] += m * db;
          Us[IFB][b] += m * (dfm * C.LHV - bM); Us[IOB][b] += m * (dox - bM - bD);
          Us[IPH][b] += m * bD; Us[IPS][b] += m * bSink; B.bal.char += m * (dsc * qc - bD) * dxc[b];
          U2[b] += m * heat;
          pp += gm1 * (m * heat) / Ab; T = pp / (rho * C.R);
          if (db > 1e-5) { burnNow[b] = 1; anyFlame = true; if (btF[b] === Infinity) btF[b] = B.t; if (detm[b]) { detNow[b] = 1; anyDet = true; if (btD[b] === Infinity) btD[b] = B.t; } }
        }
      }
      // the coal burning out behind the front
      if (Us[IPH][b] > 0) {
        const fr = 1 - Math.exp(-dt / C.tauCoal), r = Us[IPH][b] * fr, sk = Us[IPS][b] * fr;
        Us[IPH][b] -= r; Us[IPS][b] -= sk; U2[b] += r - sk; B.bal.rock += sk * dxc[b];
        pp += (gm1 * (r - sk)) / Ab; T = pp / (rho * C.R);
        if ((r - sk) / m / dt > C.flameW) { burnNow[b] = 1; anyFlame = true; if (btF[b] === Infinity) btF[b] = B.t; }
      }
      // the afterburn: fuel left over in hot burnt gas burns as it mixes with oxygen, the burnt gas's own left over from a
      // lean burn or the fresh air in the cell (if that isn't a flammable mixture with a flame of its own), at a mixing
      // rate C.mix (|u| + 10 m/s) / dx (ours)
      if (Us[IFB][b] > 0 && T >= C.Tcontact) {
        const fr3 = 1 - Us[IPR][b] / m;
        const air = fFlam || fr3 < 1e-6 ? 0 : 1 - Math.exp(-((C.mix * (Math.abs(uu) + 10)) / dxc[b]) * dt);
        if (air > 0) {
          // entrain that share of the fresh gas into the burnt gas: its fuel and oxygen join the burnt gas's pools
          const dfm = air * Us[IFM][b], dsc = air * Us[ISC][b], dsr = air * Us[ISR][b], dox = air * Us[IOX][b];
          Us[IFM][b] -= dfm; Us[ISC][b] -= dsc; Us[ISR][b] -= dsr; Us[IOX][b] -= dox; Us[IPR][b] += air * fr3 * m;
          // the coal entrained can burn only as far as the main burn lets it: with the share kox of the oxygen the methane
          // leaves (Pmax, as there); the rest of it is char. Rock entrained with air soaks up nothing here (ours)
          const hm = dfm * C.LHV, hc = Math.min(dsc * qc, kox * Math.max(0, dox - hm));
          Us[IFB][b] += hm + hc; Us[IOB][b] += dox; B.bal.char += (dsc * qc - hc) * dxc[b];
        }
        const ab = Math.min(Us[IFB][b], Us[IOB][b]);
        if (ab > 0) {
          Us[IFB][b] -= ab; Us[IOB][b] -= ab; U2[b] += ab;
          const dT = (gm1 * ab) / Ab / (rho * C.R); T += dT; pp += (gm1 * ab) / Ab;
          if (ab / m / dt > C.flameW) { burnNow[b] = 1; anyFlame = true; if (btF[b] === Infinity) btF[b] = B.t; }
        }
      }
      // the walls: convection by Reynolds' analogy (h = Kh k cp |u|) and radiation, never below the wall's temperature
      if (T > C.Tw) {
        const qw = per[b] * (C.Kh * kf[b] * cp * Math.abs(uu) * (T - C.Tw) + C.eps * 5.67e-8 * (T * T * T * T - C.Tw * C.Tw * C.Tw * C.Tw));
        const room = (m * cv * (T - C.Tw)), lose = Math.min(room * 0.5, qw * dt);
        U2[b] -= lose; B.bal.wall += lose * dxc[b]; T -= lose / (m * cv);
      }
      bT[b] = T;
      // the burnt gas's share of the cell's volume (at one pressure, volume goes with mass x temperature)
      // (where the flame front is: the volume the burnt share fills once its heat is all out, the coal's still to come
      // included, so a coal flame's front isn't held back by its own burnout behind it)
      { const pr2 = Us[IPR][b] / U0[b], pd = (Us[IPH][b] - Us[IPS][b]) / U0[b]; fNet = net0; const Tu2 = tuOf(T, pr2, pd); alpha[b] = alphaOf(Tu2 + relOf(pr2, 0), pr2, Tu2, 0); }
    }
    burnSet.length = 0; for (const k of burnNext) burnSet.push(k); burnNext.length = 0; // the brush explodes on the next step, every cell of it
    if (vmax > 0) B.frontV = vmax;
    if (anyFlame) B.tLastFlame = B.t;
    // a flame that has released no real heat for half a second is out (a creeping, near-limit cell doesn't count)
    if (!anyFlame && B.t - B.tLastFlame > 0.5 && anyLit()) lit.fill(0);
    if (anyDet) B.stage = "detonation";
    else if (B.stage === "ddt" && B.t - B.ddt.t > 0.01) B.stage = anyFlame ? "deflagration" : "out";
    else if (B.stage === "detonation") B.stage = anyFlame ? "deflagration" : "out";
    else if (B.stage === "deflagration" && !anyFlame && !anyLit()) B.stage = "out";
    else if (B.stage === "out" && anyFlame) B.stage = "deflagration"; // dust or leftover fuel still burning
    return anyFlame;
  }
  const burnSet = [], burnNext = [];
  function anyLit() { for (let b = 0; b < N; b++) if (lit[b]) return true; return false; }

  // wall friction and obstacle drag: momentum to the walls, its kinetic energy to heat (implicit, so it can't reverse the flow)
  // Then the movable bodies' drag (Ruling 28), with the gas's speed relative to theirs, F = 0.5 rho (Cd A / (1 - beta)^2)
  // (u - v)|u - v| (the drag area from the layout's table): the gas loses that momentum (booked with the walls' in bal.imp)
  // and the work F v it does on them (bal.body, J); the rest of its kinetic energy lost goes to heat. FM: the force on the
  // bodies in each cell over this substep (N, along the segment), for the destruction stage to hand to them
  function drag(dt) {
    for (let b = 0; b < N; b++) {
      const m = U0[b]; let uu = U1[b] / m;
      if (uu !== 0) {
        const rho = m / A[b], K = kf[b] * per[b] + (0.5 * rho * C.Cd * CdA[b]) / dxc[b];
        const un = uu / (1 + (dt * K * Math.abs(uu)) / m);
        B.bal.imp += (un - uu) * m * dxc[b]; U1[b] = m * un; uu = un;
      }
      if (CdM[b] > 0) {
        const vb = VM[b], w = uu - vb; if (w === 0) { FM[b] = 0; continue; }
        const Km = (0.5 * (m / A[b]) * CdM[b]) / dxc[b], un = vb + w / (1 + (dt * Km * Math.abs(w)) / m), dI = (un - uu) * m * dxc[b];
        B.bal.imp += dI; B.bal.body -= dI * vb; U2[b] += (un - uu) * m * vb; U1[b] = m * un; FM[b] = -dI / dt;
      } else FM[b] = 0;
    }
  }

  function substep(dt) {
    predict(dt);
    dU0.fill(0); dU1.fill(0); dU2.fill(0); for (let k = 0; k < NS; k++) dUs[k].fill(0);
    fluxes(dt); applyEdges(dt);
    for (let b = 0; b < N; b++) {
      const h = dt / dxc[b];
      U0[b] += h * dU0[b]; U1[b] += h * dU1[b]; U2[b] += h * dU2[b];
      for (let k = 0; k < NS; k++) {
        Us[k][b] += h * dUs[k][b];
        // nothing should ever go below nought (the edge limiter): if it did, it is set to nought and booked, every species by
        // the size of what was made, never netted: in heat for the fuels, the oxygen and the pending heat and sink
        // (B.bal.clip, J), in kg for the burnt share (B.bal.clipKg)
        if (Us[k][b] < 0) { const w = k === IFM ? C.LHV : k === ISC ? qc : k === ISR ? hr : k === IPR ? 0 : 1; if (w) B.bal.clip -= w * Us[k][b] * dxc[b]; else B.bal.clipKg -= Us[k][b] * dxc[b]; Us[k][b] = 0; }
      }
      if (!(U0[b] > 1e-6 * A[b])) { U0[b] = 1e-6 * A[b]; B.bal.fixes++; B.bal.fixAt = b; B.bal.fixT = B.t; B.bal.fixRho = true; }
      if (Us[IPR][b] > U0[b]) Us[IPR][b] = U0[b];
    }
    if (!opt.inviscid) drag(dt);
    B.t += dt;
    if (!opt.inert) react(dt);
    // the records: overpressure, dynamic pressure, when the overpressure passed 5 kPa
    for (let b = 0; b < N; b++) {
      const m = U0[b], rho = m / A[b], uu = U1[b] / m, pp = gm1 * (U2[b] / A[b] - 0.5 * rho * uu * uu), op = pp - C.p0, q = 0.5 * rho * uu * uu;
      if (op > bpMax[b]) bpMax[b] = op;
      if (q > bqMax[b]) bqMax[b] = q;
      if (op > C.pTrip && btP[b] === Infinity) btP[b] = B.t;
      plag[b] += (pp - plag[b]) * Math.min(1, dt / C.tLag);
    }
    // the explosion doors on the upcast collar
    if (upcastCollar >= 0 && ft[upcastCollar] === DOORS) { const c = fc1[upcastCollar]; if (gm1 * (U2[c] / A[c] - 0.5 * U1[c] * U1[c] / (U0[c] * A[c])) - C.p0 > C.doorsKPa * 1000) { ft[upcastCollar] = OPEN; B.doorsOpen = true; B.doorsAt = B.t; } }
    B.steps++;
    if (B.onSub) B.onSub(B, dt); // the destruction stage's hook: after every substep (a stopping fails the moment it should)
  }

  // step the blast by dt seconds of its own time, in whole steps of its own size, doing at most maxWork cell updates (or
  // work, if given) and spending at most budgetMs of wall-clock time (if given). Returns the time it
  // actually advanced (less than dt by what is still owed to the next call, or by what the cap dropped: the blast then
  // runs behind the clock).
  B.step = function (dt, work, budgetMs) {
    if (!B.active) return 0;
    // One clock for every caller: the time asked for is added to what is owed, and the solver takes whole steps of its
    // own size (cfl over the fastest signal on the 2 m grid) while the next step fits in what is owed. The steps are
    // never cut to fit a frame, so the same scenario takes the same steps whatever the frame rate, the slow motion or
    // the test's dt; the work cap only drops owed time (counted in lagged), never changes a step.
    const cap = work === undefined ? C.maxWork : work, t0 = B.t, w0 = budgetMs ? performance.now() : 0;
    let done = 0;
    B.owed += dt;
    for (;;) {
      const h = C.cfl / prims();
      if (h > B.owed) break;
      // past the work cap, or the wall-clock budget (budgetMs, if given), the rest of what is owed is dropped
      if (done + N > cap || (budgetMs && done > 0 && performance.now() - w0 > budgetMs)) { B.lagged += B.owed; B.owed = 0; break; }
      substep(h); B.owed -= h; done += N;
      // the end, checked after every step so it too falls on the same step whatever the frames: no flame, and the air
      // nearly settled
      if (!B.hold && (B.stage === "out" || B.t > C.tEnd)) {
        prims();
        let pm = 0, um = 0; for (let b = 0; b < N; b++) { pm = Math.max(pm, Math.abs(p[b] - C.p0)); um = Math.max(um, Math.abs(u[b])); }
        if ((pm < 2000 && um < 5) || B.t > C.tEnd) { B.active = false; B.owed = 0; break; }
      }
    }
    sync();
    return B.t - t0;
  };

  // ---- the layout-cell view ----
  function sync() {
    prims();
    let fb = -1;
    for (let b = 0; b < N; b++) {
      const m = U0[b], T = p[b] / (r[b] * C.R), Y = 1 - Us[IPR][b] / m, dust = (Us[ISC][b] / m) * r[b];
      for (const i of members[b]) {
        B.p[i] = p[b]; B.u[i] = u[b]; B.rho[i] = r[b]; B.T[i] = T; B.Y[i] = Y; B.dust[i] = dust; B.flame[i] = burnNow[b]; B.det[i] = detNow[b];
        B.pMax[i] = bpMax[b]; B.qMax[i] = bqMax[b]; B.tFlame[i] = btF[b]; B.tP[i] = btP[b]; B.tDet[i] = btD[b];
      }
      if (burnNow[b] && (fb < 0 || tl[b] > tl[fb])) fb = b;
    }
    if (fb >= 0) { freshOf(fb); if (fGross > 0) B.cj = cjD(fGross, c0); B.front = members[fb][0]; }
  }

  // the stoppings: number 1 to 4 (as the ventilation), "cutN", or a breakable with .n
  const stopIdx = (id) => { const n = typeof id === "number" ? id : typeof id === "string" ? +id.replace(/[^0-9]/g, "") : id && id.n; return n >= 1 && n <= stopFace.length ? n - 1 : -1; };
  // the pressure difference across a stopping, Pa (its magnitude)
  // a cell's pressure now, from its conserved state (good between substeps, unlike the start-of-substep p[])
  const pNow = (b) => gm1 * (U2[b] / A[b] - (0.5 * U1[b] * U1[b]) / (U0[b] * A[b]));
  B.stopDp = function (id) { const k = stopIdx(id); if (k < 0) return 0; const f = stopFace[k]; return Math.abs(pNow(fc1[f]) - pNow(fc2[f])); };
  B.openStopping = function (id) { const k = stopIdx(id); if (k < 0 || stopOpen[k]) return false; stopOpen[k] = true; ft[stopFace[k]] = LINK; return true; };
  B.stopOpen = stopOpen;
  // the seals: "seal1", a number from 1, or anything with .id; the pressure across one (Pa, its magnitude): the junction's
  // gas (the higher of the two main-line cells either side of the port, as the port itself is driven) against the sealed
  // side's first cell
  const sealIdx = (id) => { const k = typeof id === "number" ? id - 1 : sealList.findIndex((q) => q.id === (typeof id === "string" ? id : id && id.id)); return k >= 0 && k < sealList.length ? k : -1; };
  B.sealDp = function (id) { const k = sealIdx(id); if (k < 0) return 0; const f = sealList[k].f; return Math.abs(Math.max(pNow(fc1[f]), pNow(fh2[f])) - pNow(fc2[f])); };
  B.openSeal = function (id) { const k = sealIdx(id); if (k < 0 || sealOpen[k]) return false; sealOpen[k] = true; sealAt[k] = B.t; ft[sealList[k].f] = SIDE; return true; };
  B.sealOpen = sealOpen; B.sealAt = sealAt; B.seals = sealList.map((q) => ({ id: q.id, rating: q.rating, cell: members[fc2[q.f]][0], host: [members[fc1[q.f]][0], members[fh2[q.f]][0]] }));
  // set a cell's gas (for tests: a shock tube's driver): pressure, temperature, velocity along its segment
  B.setCell = function (cell, o) {
    const b = map[cell], rho = o.p / (C.R * (o.T || C.T0)), uu = o.u || 0, m = rho * A[b];
    for (let k = 0; k < NS; k++) Us[k][b] *= m / U0[b];
    U0[b] = m; U1[b] = m * uu; U2[b] = A[b] * (o.p / gm1 + 0.5 * rho * uu * uu); plag[b] = o.p;
  };
  // the methane left unburnt, as a volume share per layout cell (as V.ch4), for the ventilation to carry on with afterwards
  B.methaneLeft = function (out) {
    out = out || new Float64Array(NC);
    // (not the sealed area: the ventilation leaves it out)
    for (let b = 0; b < N; b++) { if (sealedB[b]) continue; const X = xOf(Math.min(1, Us[IFM][b] / U0[b])); for (const i of members[b]) out[i] = X; }
    return out;
  };
  // the blockage changed (a machine thrown, a stopping gone): new flow areas, the gas's state kept. With keep, the cells keep
  // their mass, momentum and energy instead (conservative: where a blockage is only taken away, the gas expands into the
  // volume it freed, as a free expansion: the same temperature, a lower pressure)
  // keep: true for every cell, or a list of layout cells (their blast cells keep their totals, the rest their state)
  // the movable bodies moved (their cells or their speeds): their blast cells' drag and blockage ratio again (no area changes);
  // cells: the layout cells (all, if none given)
  B.refreshMov = function (cells) { if (!cells) return movers(); const bs = new Set(); for (const i of cells) bs.add(map[i]); movers(bs); };
  B.refreshArea = function (keep) {
    const old = Float64Array.from(A); areas();
    if (keep === true) return;
    const kept = keep && keep.length ? new Set(keep.map((i) => map[i])) : null;
    for (let b = 0; b < N; b++) { const k = A[b] / old[b]; if (k === 1 || (kept && kept.has(b))) continue; U0[b] *= k; U1[b] *= k; U2[b] *= k; for (let j = 0; j < NS; j++) Us[j][b] *= k; }
  };
  // what is in the mine, for the balances: mass, momentum (along each segment), energy and the fuel's heat
  B.totals = function () {
    let mass = 0, mom = 0, en = 0, chem = 0;
    for (let b = 0; b < N; b++) { mass += U0[b] * dxc[b]; mom += U1[b] * dxc[b]; en += U2[b] * dxc[b]; chem += (Us[IFM][b] * C.LHV + Us[ISC][b] * qc + Us[IFB][b] + Us[IPH][b] - Us[IPS][b]) * dxc[b]; }
    return { mass, mom, en, chem };
  };
  // a copy of the blast as it is now (for a replay)
  const STATE = () => [U0, U1, U2, depC, depR, tic, X0, lit, detm, burnNow, detNow, Fc, BRrun, tuA, ind, plag, tl, t1, par, hop, vf, alpha, bpMax, bqMax, btP, btF, btD, bT].concat(Us);
  B.clone = function () {
    const K = makeBlast(L, opt), a = STATE(), b = K._state();
    for (let j = 0; j < a.length; j++) b[j].set(a[j]);
    for (let f = 0; f < NF; f++) K._ft[f] = ft[f];
    for (const k of ["t", "active", "stage", "cj", "doorsOpen", "doorsAt", "ignited", "frontV", "steps", "lagged", "owed", "tLastFlame"]) K[k] = B[k];
    K.ddt = B.ddt && Object.assign({}, B.ddt); K.ddts = B.ddts.map((e) => Object.assign({}, e)); K.bal = Object.assign({}, B.bal);
    stopOpen.forEach((v, k) => (K.stopOpen[k] = v));
    sealOpen.forEach((v, k) => { K.sealOpen[k] = v; K.sealAt[k] = sealAt[k]; });
    K._sync();
    return K;
  };
  B._state = STATE; B._ft = ft; B._sync = sync; B._L = L;
  // the faces' second host (a side port's other main-line cell, -1 elsewhere) and each cell's neighbours as the burning
  // sees them (the flat lists), for the tests
  B.faces.fh2 = fh2; B.faces.SIDE = SIDE; B.faces.SEAL = SEAL;
  B.neighbours = (b) => { const o = []; for (let k = a0[b]; k < a0[b + 1]; k++) o.push([aN[k], aF[k]]); return o; };
  // debug: the blast cells' own arrays
  B.cells = { vf, alpha, r, u, p, T: bT, A, BR, lit, detm, Fc, U0, Us, depC, depR, tic, X0, btF, btP, btD, bpMax, ind, sealed: sealedB,
    // (read only, for the destruction stage between substeps: the conserved state, the peak dynamic pressure, burning now)
    U1, U2, bqMax, burnNow, detNow, CdA, CdM, VM, FM, Asf, seg: Int32Array.from(bSeg) };
  ambient(); clearRecords(); sync();
  return B;
}
