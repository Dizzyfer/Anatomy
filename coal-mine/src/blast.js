// Coal mine explosion: pressure waves through the whole roadway network, and methane and coal dust burning in them.
//
// Gas: ideal-gas air, gamma 1.4, R 287 J/kg K, ambient 101325 Pa and 288 K, no gravity (the 2.4 kPa hydrostatic head of a
// 200 m shaft is left out so ambient at rest is an exact rest state). Quasi-1D Euler in each segment; the area is constant
// within a segment, so there is no area source term. Conserved per cell (B.U, Float64Array): r = rho, m = rho*u (u
// positive in the segment's a->b direction), e = E (total energy per m3), y = rho*Y for 6 scalars (interleaved,
// cell*6 + k): 0 methane as a MASS fraction (load converts the volume fraction it is given: Y = 16.04 X / (16.04 X +
// 28.96 (1 - X)); B.X gives the volume fraction back), 1 oxygen used or displaced (kg/kg; 0.233 kg/kg of air is oxygen,
// so fresh air is 0 and air drawn in at a collar needs no scalars), 2 gas flame progress, 3 dust flame progress (0..1),
// 4 lifted coal (its combustible part) and 5 lifted incombustible dust (kg per kg of gas). The gas is air throughout:
// methane's lower density and the dust's mass and heat capacity are left out.
//
// Fluxes: HLLC (Toro) with Davis wave speeds. HLLC rather than HLL because it keeps contact surfaces sharp, and the
// burnt/unburnt boundary and the scalars ride on contacts. Scalars take the HLLC upwind side (the sign of S*).
// Order: second order MUSCL-Hancock in primitive variables (rho, u, p, Y) with the van Leer limiter: one flux pass per
// substep (cheap), sharp enough for 2 m cells. A cell drops to first order where its reconstructed rho or p would not stay
// positive; cells at segment ends and beside a stopping are first order (junction and boundary fluxes use cell centres).
// Time: B.step(dt) takes substeps at Courant number P.cfl (0.7) and lands exactly on dt.
//
// Junctions (where segments meet):
// - Two segments of equal area (the x=400 joints): a plain interface between the two end cells, as inside a segment.
// - Otherwise (the T-junctions at the cut-throughs, and the pit bottoms where the 6 m shafts meet the roadways): a small
//   junction control volume (plenum) of V = sum over branches of area x cell length (about the real intersection volume,
//   103 m3 at a T), holding rho, E and rho*Y, its air at rest (p_j = 0.4 E_j). Each branch end cell exchanges an HLLC flux
//   with it through the branch area, against a ghost state with the plenum pressure p_j and the cell's own velocity
//   (density and scalars from the cell when air flows into the junction, from the plenum when it flows out). That is the
//   lumped junction of 1D duct networks: one pressure at the junction, mass and energy balanced by the plenum. Mass,
//   energy and scalars pass through exactly (the same area-weighted flux leaves the cell and enters the plenum), so they
//   are conserved to round-off. In steady through-flow the kinetic energy passes on through the fluxes; only while a
//   junction fills (a wave arriving) does the momentum of the air entering it turn into heat and pressure there.
//   At rest (u = 0 in the end cell) the higher-pressure side supplies the ghost density, so hot plenum gas leaves as itself.
//   (Riemann coupling to a plenum state at rest was tried first and halves the pressure an outgoing branch sees.)
//   Linear check (tested): a weak pulse splits by area as acoustics says, 2 A1 / sum A into each other branch.
// Boundaries:
// - Face ends: reflecting walls (HLL mirror state: no mass or energy flux, wall pressure p + rho un^2 + (|un| + c) rho un).
// - Winding shaft collar: open to atmosphere, a subsonic pressure boundary at 101325 Pa that reflects waves as an open
//   end should. Outflow: ghost = the cell's density, velocity and scalars at ambient pressure (the air leaves as a jet at
//   ambient static pressure; past sonic the cell state is simply carried out, so the exit chokes). Inflow: ghost = air
//   drawn isentropically from still atmosphere at the cell's velocity: total pressure p0, static p0 (1 + 0.2 M^2)^-3.5
//   with M = u / c0, density rho0 (p / p0)^(1/1.4), scalars 0 (steady inflow sits on Bernoulli, tested).
//   (Tried and dropped: an ambient-static ghost with the cell's velocity adds total pressure on every inflow and pumps
//   the mine; a still-air ghost at rest absorbs half of every returning wave.)
// - Fan shaft collar: the explosion door is a lid on a hinge, and the solver and the drawn lid are the same door. It is a
//   wall until the top cell first goes over P.doorsAt (5 kPa gauge, ours: the fan's suction and the latch hold it down),
//   B.doorsOpen, B.doorsT. From then on the collar is open like the winding collar but only over a share f of its area:
//   f = max(leak, sin a) while the lid angle a is under 90 deg (leak 0.05, ours, so the first lift has flow to work
//   with), 1 once it is past upright. The boundary flux is f x the open flux plus (1 - f) x the wall's (the lid holds the
//   pressure up until it lifts). The lid (B.lid: a, w, flung, liftP; B.lidF the share open) swings every substep: pushed
//   by the collar's static plus dynamic pressure, (p - p0) + 0.5 rho u^2 of gas coming out, over the shaft's area at the
//   shaft's centre 4.6 m from the hinge, times the share of the shaft the tilted lid still covers (all of it up to 34
//   deg, none past 80 deg), against its weight: 6 mm plate on a frame, 55 kg/m2, 9.2 m square, 4.7 t (ours), 1.6 kPa
//   under it. It lands on the fan drift roof at 174 deg or falls shut, restitution 0.25. P.lid false: the old instant
//   door (f = 1 once open).
// - Stoppings (cut-throughs with stopping true): a wall across the middle of the cut-through, intact from load. Damage
//   (Task 9) calls B.openStopping(segId) when one fails; it then stays open until the next load. P.stoppings false: none.
// - P.collars "closed" (tests): both collars are walls and the doors never open.
// Friction: wall friction from the same Atkinson factor as vent.js, k 0.012 N s2/m4 (ours, typical bolted coal roadway):
// du/dt = -k (perim / area) u |u| / 1.2, applied semi-implicitly per substep. Energy is not removed, so the lost kinetic
// energy heats the air. P.k 0 turns it off. Heat loss to the walls (rock at 288 K, in roadways and shafts): q = hw (T - T0)
// per m2 of wall with hw 100 W/m2 K (ours, a modest convective coefficient), so burnt gas cools as it travels (with
// a time constant of about a second at flame temperature); B.heatLost counts it (J). P.hw 0 turns it off. Junction
// plenums neither lose heat nor burn.
//
// Burning. Every value is real (source given) or ours (made up, set only to land the NIOSH ranges of the tests):
// - Methane burns between 4.4% and 17% by volume (IEC 60079-20-1) in the part of the cell not yet burnt (for a rich
//   cell that part's methane is read off its oxygen, as the burnt part keeps the methane it had no oxygen for).
// - Coal dust is lifted off the roadway where the dynamic pressure 0.5 rho u^2 passes qLift (500 Pa, ours): the layer
//   (load kg/m2 on the whole perimeter; the page uses dustLoad 0.3 kg/m2, ours) lifts at |u| / lLift per second (lLift
//   20 m, ours), split into coal and stone by its stretch's incombustible share. The shafts are lined: no deposit.
// - Rock dusting is specified for the roadway deposit, so the stretch rule decides: dust burns in a cell only if the
//   stone-dusted 50 m stretch the cell sits in is under 80% incombustible (NIOSH), whatever the make-up of the cloud
//   blown in from elsewhere. Stretch k covers x from 50 k to 50 k + 50, so the cut-throughs on the boundaries (x = 100,
//   200, 300) belong to the inbye stretch; the face stubs (x 400 to 410) to stretch 7. Shaft cells take stretch 0's
//   share (x 0 to 50 m, the stretch at pit bottom) when dustInc comes per stretch (as the page passes it) or as a
//   number; given per cell, they use their own value. It also
//   needs its coal concentration in the unburnt air (ambient air compressed isentropically) at least the minimum
//   explosible concentration mec (0.05 kg/m3, ours).
//   (Tried and dropped: judging the cloud's own make-up. A flame lit at the face pushes the air ahead of it out of the
//   mine and burns air from near the face, blown over the inbye dust, so outbye rock dust could never stop it.)
// - Burning velocity: laminar 0.37 m/s for methane-air (stoichiometric) and 0.2 m/s for a coal dust cloud (ours),
//   times a turbulence and obstacle factor: S_T = min(fMax S_L, S_L + kT |u|), kT 0.2 and fMax 100 (ours), |u| the
//   fastest air at the cell or its neighbours. The unburnt gas (density ru, isentropic from ambient) is burnt at
//   ru S_T per m2 of roadway: the progress rises at (ru / rho) 0.5 S_T / dx, so the flame is two cells thick.
// - A shot: B.shotLift(cell) throws the whole deposit within 6 m (ours) of the cell into the air, still; the page calls
//   it when quarry explosive fires (ops.js asks whether that would burn).
// - Lighting: a cell burns while it has something that burns and either has a kernel (B.ignite), was burning, has a
//   burning neighbour at least half burnt (never through an intact stopping), or is itself half burnt gas at 873 K or
//   more (methane's autoignition temperature, 600 C, IEC 60079-20-1). Nothing burns away from a flame.
// - Fuel is taken from the unburnt part, limited by its oxygen: CH4 + 2 O2 (4 kg of oxygen a kg of methane), and
//   2.4 kg of oxygen a kg of coal (ours). Heat: methane's lower heat of combustion 50.0 MJ/kg; coal's combustible part
//   32 MJ/kg (ours, typical bituminous); both times eta 0.70 (ours): a gamma 1.4 gas on the full heat would burn
//   stoichiometric methane to about 3,000 K at constant pressure, as it leaves out dissociation and the rise in heat
//   capacity; 0.70 gives the real adiabatic flame temperature of about 2,230 K. B.released counts the heat (J).
//
// API: makeBlast(NET, p?) -> B (B.NET is the network it was made on).
// - B.load({ ch4, dustInc, dustLoad }) copies the fields (B.ch4, B.dustInc, B.dustLoad: arrays copied to Float32Array,
//   numbers kept), resets the air to ambient at rest, peaks to 0, t to 0, doors shut, stoppings intact, active false.
//   Lengths: ch4 per cell (NET.n); dustInc and dustLoad per cell or per 50 m stretch (8), or a number; else it throws.
// - B.step(dt). B.p, B.u, B.rho, B.T, B.Y (Float32Array per cell, Y per cell*ns + k) are refreshed at the end of every
//   step. B.pMax (peak gauge static pressure, Pa) and B.qMax (peak dynamic pressure 0.5 rho u^2, Pa) per cell since
//   load, tracked every substep. B.t sim seconds since load; B.substeps substeps since load; B.floors how many times
//   a density or pressure floor was hit since load (0 in every test).
// - B.pocket(cells, dp, T?): a still pocket at ambient + dp gauge and temperature T (default 288 K) in the given cells.
//   Direct writes: change B.U.r/m/e/y (and B.U.jr/je/jy for junction plenums), then call B.sync().
// - B.active: set true by pocket(), or by sync() when any cell or plenum has departed ambient at rest (by more than
//   1 Pa, or 0.01 m/s in a cell). Set false once every cell is within P.quietP (1 kPa, 1% of atmospheric) of ambient
//   and slower than P.quietU (2 m/s, under the normal ventilation airspeed this solver does not carry) for P.quietT
//   (2 s) of sim time (ours, all three); at that moment the whole field is snapped to ambient at rest (scalar fractions
//   and peaks kept), so no residual field is left frozen. While inactive, step() only advances t. After a 100 kPa face
//   pocket that takes 118 s: the open collars reflect almost all of a long wave (as real open shaft tops do), so the
//   network sheds its wave energy slowly, through outflow at the collars and wall friction (B.waveEnergy falls
//   monotonically, 532 kJ at 5 s to 14 kJ at 115 s). The inbye loop (face stub + last 10 m of roadway = 20 m, x=390
//   cut-through 40 m) also holds a trapped 4.3 Hz mode with pressure nodes at both x=390 junctions. No damping is added
//   for either: made-up damping would also weaken the main blast wind.
// - B.waveEnergy(): kinetic plus acoustic energy, sum of (0.5 rho u^2 + (p - p0)^2 / (2 gamma p0)) x volume, J.
// - B.stopCells[k] = { seg, a, b }: the cells either side of stopping k (a on the segment's a side); B.stopDp(k) the
//   pressure difference p[a] - p[b] now (Pa); B.stopMax[k] the largest |difference| at any substep since load or the last
//   B.clearStopMax(); B.stopLimit (Pa, set by damage.js, 0 = never): a stopping opens by itself in the substep the
//   difference passes it, at B.stopT[k]. B.watch(list) / B.slide: sliding blocks (the machines) moved by the pressure and wind every substep
//   (see watch() below). B.openStopping(segId) opens one (damage.js calls it when one fails) and works the flame distances
//   out again from the first ignition, so a flame through it is measured the short way.
// - B.clone(): an independent deep copy that steps identically. B.mass(), B.energy(): totals over cells and junctions.
// - Burning: B.ignite(cell) lights a cell and returns true if something there burns (methane 4.4 to 17%, or lifted
//   dust over mec in a stretch under 80%; B.ignitable(cell) says so), false otherwise (nothing happens). A second
//   ignite while burning just adds a kernel. B.flame (Uint8Array, burning now), B.burnt (0..1, the larger of the gas
//   and dust progress), B.lifted (lifted dust, kg/m3), B.X (methane volume fraction), B.flameAt (sim time a cell first
//   burnt, -1 never). B.flameFront() -> { cell, s, speed } or null: the burning cell furthest from the first ignition
//   since load along open paths (s, m), and its arrival speed along its own path over the last 10 m (m/s). B.reach
//   the furthest s so far. B.active stays true while anything burns. B.reset(): back to the state just after the last
//   load (the same gas and dust, air at rest, nothing burning).
// Every number marked "ours" is chosen for this figure, not taken from a test or a site.
function makeBlast(NET, p) {
  var o = p || {};
  var segs = NET.segs, nodes = NET.nodes, n = NET.n;
  var GAM = 1.4, RGAS = 287, G1 = GAM - 1;
  // scalars: methane mass fraction, oxygen used or displaced (kg per kg of gas), gas and dust flame progress (0..1),
  // lifted coal (its combustible part) and lifted incombustible dust (kg per kg of gas)
  var NS = 6, F = 0, OX = 1, CG = 2, CD = 3, KC = 4, KI = 5;
  // the tuned factors (ours), set only to land the brief's NIOSH ranges (see the report and the README)
  var KT = 0.2, FMAX = 100, MEC = 0.05, QLIFT = 500, LLIFT = 20, DUSTLOAD = 0.3, HW = 100;
  var MCH4 = 16.04, MAIR = 28.96, O2AIR = 0.233;
  var P = {
    p0: 101325, T0: 288,
    cfl: Math.min(0.8, o.cfl || 0.7),                   // Courant number of a substep (never above 0.8)
    k: o.k === undefined ? 0.012 : o.k,                 // Atkinson friction factor, N s2/m4 (ours, as vent.js)
    doorsAt: o.doorsAt || 5000,                         // explosion doors open at this gauge pressure, Pa (ours)
    // the explosion door's lid (ours): kg/m2, side (m), shaft centre from the hinge (m), leak share once open, rest angle
    lid: o.lid === false ? null : { kgM2: 55, w: 9.2, rc: 4.6, leak: 0.05, aMax: Math.PI - 0.1, rest: 0.25 },
    collars: o.collars || "open",
    stoppings: o.stoppings === undefined ? true : !!o.stoppings,
    ns: NS,                                             // scalars carried with the air (see the header)
    quietP: o.quietP || 1000, quietU: o.quietU || 2, quietT: o.quietT || 2,   // when the field counts as relaxed (ours)
    rhoMin: 1e-3, pMin: 100,                            // floors, only reached if something has gone badly wrong
    // ---- burning (see the header): real values say where they come from, "ours" are made up for this figure
    lfl: 0.044, ufl: 0.17,                              // methane burns between 4.4% and 17% by volume (IEC 60079-20-1)
    sl: 0.37,                                           // laminar burning velocity of methane-air, m/s (stoichiometric)
    slDust: o.slDust || 0.2,                            // laminar burning velocity of a coal dust cloud, m/s (ours)
    kT: o.kT === undefined ? KT : o.kT,                 // turbulent flame speed: S_L + kT x local air speed (ours)
    fMax: o.fMax || FMAX,                               // capped at fMax x S_L (ours)
    hc: 50.0e6,                                         // methane's lower heat of combustion, J/kg
    hcCoal: 32e6,                                       // heat of combustion of coal's combustible part, J/kg (ours, typical bituminous)
    eta: 0.70,                                          // share of it that heats this gamma 1.4 gas (see the header)
    hw: o.hw === undefined ? HW : o.hw,                 // convective heat loss from the gas to the walls, W/m2 K (ours)
    o2Coal: 2.4,                                        // kg of oxygen burnt with a kg of coal's combustible part (ours)
    tAit: 873,                                          // methane's autoignition temperature, 600 C (IEC 60079-20-1), K
    incMax: 0.80,                                       // dust at this incombustible share or more does not burn (NIOSH)
    mec: o.mec || MEC,                                  // minimum explosible concentration of the coal in a dust cloud, kg/m3 (ours)
    qLift: o.qLift || QLIFT,                            // dynamic pressure that starts lifting roadway dust, Pa (ours)
    lLift: o.lLift || LLIFT,                            // the dust layer lifts at |u| / lLift per second once lifting (ours), 1/m
    dustLoad: DUSTLOAD,                                 // the page's dust on the roadway surfaces, kg/m2 (ours)
    shotZone: 6                                         // a shot throws up the deposit this far from its cell, m (ours)
  };
  var ns = P.ns, p0 = P.p0, rho0 = p0 / (RGAS * P.T0), e0 = p0 / G1, c02 = GAM * p0 / rho0;
  var j, k, g;

  // ---- geometry per cell
  var nseg = segs.length, sc0 = new Int32Array(nseg), sc1 = new Int32Array(nseg);
  var idx = new Float64Array(n), vol = new Float64Array(n), fa = new Float64Array(n);
  var pa = new Float64Array(n), str = new Int8Array(n), shaft = new Uint8Array(n);   // perimeter / area (1/m); 50 m stretch; shaft cell
  segs.forEach(function (s) {
    var m = s.c1 - s.c0 + 1, d = s.len / m, sh = s.kind === "shaftW" || s.kind === "shaftF";
    sc0[s.id] = s.c0; sc1[s.id] = s.c1;
    for (var c = s.c0; c <= s.c1; c++) {
      idx[c] = 1 / d; vol[c] = s.area * d; fa[c] = P.k * s.perim / (1.2 * s.area);
      pa[c] = s.perim / s.area; shaft[c] = sh ? 1 : 0;
      str[c] = sh ? 0 : Math.max(0, Math.min(7, Math.floor(NET.pos ? NET.pos(c)[0] / 50 : 0)));   // shafts: stretch 0's
    }
  });
  // stoppings: the interface in the middle of the cut-through (between cell stopIf and stopIf + 1)
  var stopIf = new Int32Array(nseg).fill(-1);
  segs.forEach(function (s) { if (s.stopping && s.c1 > s.c0) stopIf[s.id] = s.c0 + Math.floor((s.c1 - s.c0) / 2); });

  // ---- junctions and boundaries
  var dA = [], dB = [], dSA = [], dSB = [];                       // direct joints: end cells and their outward signs
  var lc = [], ls = [], lj = [], lw = [];                         // plenum links: cell, outward sign, plenum, A/V
  var bc = [], bs = [], bt = [];                                  // boundaries: cell, sign, type 0 wall / 1 open / 2 doors
  var jV = [], jA = [], jNode = [];
  nodes.forEach(function (nd) {
    var ends = nd.segs.map(function (id) {
      var s = segs[id], atB = s.b === nd.id;
      return { s: s, cell: atB ? s.c1 : s.c0, sign: atB ? 1 : -1 };
    });
    if (ends.length === 1) {
      var e1 = ends[0], type = 0;
      if (nd.kind === "collar" && P.collars !== "closed") type = e1.s.kind === "shaftF" ? 2 : 1;
      bc.push(e1.cell); bs.push(e1.sign); bt.push(type);
    } else if (ends.length === 2 && Math.abs(ends[0].s.area - ends[1].s.area) < 1e-9) {
      dA.push(ends[0].cell); dSA.push(ends[0].sign); dB.push(ends[1].cell); dSB.push(ends[1].sign);
    } else if (ends.length >= 2) {
      var J = jV.length, V = 0, A = 0;
      ends.forEach(function (e) {
        V += e.s.area * e.s.len / (e.s.c1 - e.s.c0 + 1); A += e.s.area;
        lc.push(e.cell); ls.push(e.sign); lj.push(J); lw.push(e.s.area);
      });
      jV.push(V); jA.push(A); jNode.push(nd.id);
    }
  });
  var nJ = jV.length, nD = dA.length, nL = lc.length, nB = bc.length;
  for (k = 0; k < nL; k++) lw[k] /= jV[lj[k]];
  var doorsCell = -1;
  for (k = 0; k < nB; k++) if (bt[k] === 2) doorsCell = bc[k];
  dA = Int32Array.from(dA); dB = Int32Array.from(dB); dSA = Float64Array.from(dSA); dSB = Float64Array.from(dSB);
  lc = Int32Array.from(lc); ls = Float64Array.from(ls); lj = Int32Array.from(lj); lw = Float64Array.from(lw);
  bc = Int32Array.from(bc); bs = Float64Array.from(bs); bt = Int32Array.from(bt);
  jV = Float64Array.from(jV); jA = Float64Array.from(jA);

  // neighbours of each cell for the flame (compressed lists): along the segment (through the interface c or c - 1, which
  // an intact stopping closes), across an equal-area joint, and every other branch end cell at a junction plenum
  var nbs = [];
  for (k = 0; k < n; k++) nbs.push([]);
  segs.forEach(function (s) { for (var c = s.c0; c < s.c1; c++) { nbs[c].push([c + 1, c]); nbs[c + 1].push([c, c]); } });
  for (k = 0; k < nD; k++) { nbs[dA[k]].push([dB[k], -1]); nbs[dB[k]].push([dA[k], -1]); }
  for (k = 0; k < nL; k++) for (g = 0; g < nL; g++) if (g !== k && lj[g] === lj[k]) nbs[lc[k]].push([lc[g], -1]);
  var nb0 = new Int32Array(n + 1), nbC = [], nbI = [];
  for (k = 0; k < n; k++) { nb0[k] = nbC.length; nbs[k].forEach(function (q) { nbC.push(q[0]); nbI.push(q[1]); }); }
  nb0[n] = nbC.length; nbC = Int32Array.from(nbC); nbI = Int32Array.from(nbI);
  // a cell's length along the network (m), for distances from the ignition
  var dlen = new Float64Array(n);
  for (k = 0; k < n; k++) dlen[k] = 1 / idx[k];

  // ---- state (everything clone() copies lives in S)
  var S = {
    r: new Float64Array(n), m: new Float64Array(n), e: new Float64Array(n), y: new Float64Array(n * ns),
    jr: new Float64Array(nJ), je: new Float64Array(nJ), jy: new Float64Array(nJ * ns),
    wall: new Uint8Array(n), stopShut: new Uint8Array(nseg),
    // burning: flame now, a lit kernel waiting, dust left on the roadway (kg/m2), incombustible share of that dust,
    // first flame time (s, -1 never), distance from the ignition (m)
    flame: new Uint8Array(n), kern: new Uint8Array(n), sig: new Float64Array(n), inc: new Float64Array(n),
    flameAt: new Float32Array(n), dist: new Float64Array(n)
  };
  var r = S.r, m = S.m, e = S.e, y = S.y, jr = S.jr, je = S.je, jy = S.jy, wall = S.wall;
  var flame = S.flame, kern = S.kern, sig = S.sig, inc = S.inc, flameAt = S.flameAt, dist = S.dist;
  var B = {
    P: P, U: S, n: n, junctions: jNode, NET: NET,
    p: new Float32Array(n), u: new Float32Array(n), rho: new Float32Array(n), T: new Float32Array(n),
    Y: new Float32Array(n * ns),
    pMax: new Float32Array(n), qMax: new Float32Array(n),
    t: 0, active: false, quiet: 0, doorsOpen: false, doorsT: null, substeps: 0, floors: 0,
    ch4: null, dustInc: null, dustLoad: null,
    flame: flame, flameAt: flameAt, burnt: new Float32Array(n), lifted: new Float32Array(n), X: new Float32Array(n),
    released: 0, heatLost: 0, reach: 0, origin: -1, ignT: null
  };
  var VIEWS = ["p", "u", "rho", "T", "Y", "pMax", "qMax", "burnt", "lifted", "X"];
  var SCAL = ["t", "active", "quiet", "doorsOpen", "doorsT", "substeps", "floors", "released", "heatLost", "reach", "origin", "ignT"];

  // ---- scratch (no allocation per step)
  var wr = new Float64Array(n), wu = new Float64Array(n), wp = new Float64Array(n), wy = new Float64Array(n * ns);
  var Lr = new Float64Array(n), Lu = new Float64Array(n), Lp = new Float64Array(n), Ly = new Float64Array(n * ns);
  var Rr = new Float64Array(n), Ru = new Float64Array(n), Rp = new Float64Array(n), Ry = new Float64Array(n * ns);
  var qr = new Float64Array(nJ), qp = new Float64Array(nJ), qy = new Float64Array(nJ * ns);

  // ---- HLLC flux; results in FM (mass), FP (momentum), FE (energy); FL true when the left state is upwind for scalars
  var FM = 0, FP = 0, FE = 0, FL = true;
  function hllc(rl, ul, pl, rr, ur, pr) {
    var cl = Math.sqrt(GAM * pl / rl), cr = Math.sqrt(GAM * pr / rr);
    var sl = Math.min(ul - cl, ur - cr), sr = Math.max(ul + cl, ur + cr);
    var el, er, ml, mr, ss, f;
    if (sl >= 0) { el = pl / G1 + 0.5 * rl * ul * ul; FM = rl * ul; FP = FM * ul + pl; FE = ul * (el + pl); FL = true; return; }
    if (sr <= 0) { er = pr / G1 + 0.5 * rr * ur * ur; FM = rr * ur; FP = FM * ur + pr; FE = ur * (er + pr); FL = false; return; }
    ml = rl * (sl - ul); mr = rr * (sr - ur);
    ss = (pr - pl + ml * ul - mr * ur) / (ml - mr);
    if (ss >= 0) {
      el = pl / G1 + 0.5 * rl * ul * ul; f = ml / (sl - ss);
      FM = rl * ul + sl * (f - rl);
      FP = rl * ul * ul + pl + sl * (f * ss - rl * ul);
      FE = ul * (el + pl) + sl * (f * (el / rl + (ss - ul) * (ss + pl / ml)) - el);
      FL = true;
    } else {
      er = pr / G1 + 0.5 * rr * ur * ur; f = mr / (sr - ss);
      FM = rr * ur + sr * (f - rr);
      FP = rr * ur * ur + pr + sr * (f * ss - rr * ur);
      FE = ur * (er + pr) + sr * (f * (er / rr + (ss - ur) * (ss + pr / mr)) - er);
      FL = false;
    }
  }
  // wall on the side of cell c with outward sign sg: momentum only (HLL with a mirror state)
  function wallFlux(c, sg, kk, rc, uc, pc) {
    var un = sg * uc, ps = pc + rc * un * (un + Math.abs(un) + Math.sqrt(GAM * pc / rc));
    m[c] -= sg * kk * (ps > 0 ? ps : 0);
  }
  // apply the last flux to cell c: side -1 if c is the left (upstream-sign) state, +1 if right; sg its outward sign;
  // ya/yo: the upwind scalar source array and offset
  function apply(c, side, sg, kk, ya, yo) {
    r[c] += side * kk * FM; m[c] -= sg * kk * FP; e[c] += side * kk * FE;
    for (var q = 0; q < ns; q++) y[c * ns + q] += side * kk * FM * ya[yo + q];
  }
  var ZERO = new Float64Array(ns);

  // primitives at the start of a substep; peaks; doors; returns the largest wave speed / cell length
  function prim(track) {
    var rate = 0, c, rc, uc, pc, a, q;
    for (c = 0; c < n; c++) {
      rc = r[c];
      if (!(rc > P.rhoMin)) { rc = r[c] = P.rhoMin; B.floors++; }
      uc = m[c] / rc; pc = G1 * (e[c] - 0.5 * m[c] * uc);
      if (!(pc > P.pMin)) { pc = P.pMin; e[c] = pc / G1 + 0.5 * m[c] * uc; B.floors++; }
      wr[c] = rc; wu[c] = uc; wp[c] = pc;
      a = (Math.abs(uc) + Math.sqrt(GAM * pc / rc)) * idx[c]; if (a > rate) rate = a;
      for (q = 0; q < ns; q++) wy[c * ns + q] = y[c * ns + q] / rc;
      if (track) {
        if (pc - p0 > B.pMax[c]) B.pMax[c] = pc - p0;
        a = 0.5 * rc * uc * uc; if (a > B.qMax[c]) B.qMax[c] = a;
      }
    }
    for (j = 0; j < nJ; j++) {
      rc = jr[j];
      if (!(rc > P.rhoMin)) { rc = jr[j] = P.rhoMin; B.floors++; }
      pc = G1 * je[j];
      if (!(pc > P.pMin)) { pc = P.pMin; je[j] = pc / G1; B.floors++; }
      qr[j] = rc; qp[j] = pc;
      a = Math.sqrt(GAM * pc / rc) * jA[j] / jV[j]; if (a > rate) rate = a;
      for (q = 0; q < ns; q++) qy[j * ns + q] = jy[j * ns + q] / rc;
    }
    if (!B.doorsOpen && doorsCell >= 0 && wp[doorsCell] - p0 > P.doorsAt) {
      B.doorsOpen = true; B.doorsT = B.t; B.lidF = P.lid ? lidShare(B.lid.a) : 1;
      if (P.lid && wp[doorsCell] - p0 > B.lid.liftP) B.lid.liftP = wp[doorsCell] - p0;
    }
    if (track) for (q = 0; q < nSt; q++) {
      a = Math.abs(wp[stA[q]] - wp[stA[q] + 1]); if (a > B.stopMax[q]) B.stopMax[q] = a;
      // a stopping gives way in the substep the difference across it passes B.stopLimit (set by damage.js; 0 = never)
      if (B.stopLimit > 0 && a > B.stopLimit && wall[stA[q]]) { B.stopT[q] = B.t; B.openStopping(B.stopCells[q].seg); }
    }
    return rate;
  }
  function vl(a, b) { var q = a * b; return q > 0 ? 2 * q / (a + b) : 0; }

  // MUSCL-Hancock face states (L = left face of the cell, R = right face), half a substep on
  function faces(h) {
    var s, c, c0, c1, q, kq, rc, uc, pc, dr, du, dp, hh, rh, uh, ph, a1, a2, a3, a4, dy, yh;
    for (s = 0; s < nseg; s++) {
      c0 = sc0[s]; c1 = sc1[s];
      for (c = c0; c <= c1; c++) {
        rc = wr[c]; uc = wu[c]; pc = wp[c];
        if (c === c0 || c === c1 || wall[c - 1] || wall[c]) { first(c); continue; }
        dr = vl(rc - wr[c - 1], wr[c + 1] - rc); du = vl(uc - wu[c - 1], wu[c + 1] - uc);
        dp = vl(pc - wp[c - 1], wp[c + 1] - pc);
        hh = 0.5 * h * idx[c];
        rh = rc - hh * (uc * dr + rc * du); uh = uc - hh * (uc * du + dp / rc); ph = pc - hh * (GAM * pc * du + uc * dp);
        a1 = rh - 0.5 * dr; a2 = rh + 0.5 * dr; a3 = ph - 0.5 * dp; a4 = ph + 0.5 * dp;
        if (!(a1 > 0 && a2 > 0 && a3 > 0 && a4 > 0)) { first(c); continue; }
        Lr[c] = a1; Rr[c] = a2; Lu[c] = uh - 0.5 * du; Ru[c] = uh + 0.5 * du; Lp[c] = a3; Rp[c] = a4;
        for (q = 0; q < ns; q++) {
          kq = c * ns + q; dy = vl(wy[kq] - wy[kq - ns], wy[kq + ns] - wy[kq]); yh = wy[kq] - hh * uc * dy;
          Ly[kq] = yh - 0.5 * dy; Ry[kq] = yh + 0.5 * dy;
        }
      }
    }
  }
  function first(c) {
    Lr[c] = Rr[c] = wr[c]; Lu[c] = Ru[c] = wu[c]; Lp[c] = Rp[c] = wp[c];
    for (var q = 0; q < ns; q++) Ly[c * ns + q] = Ry[c * ns + q] = wy[c * ns + q];
  }

  function sub(h) {
    var s, c, c0, c1, q, kl, kr, yf, l, jj, kk, sg, un, w, pg;
    faces(h);
    // interfaces inside segments
    for (s = 0; s < nseg; s++) {
      c0 = sc0[s]; c1 = sc1[s];
      for (c = c0; c < c1; c++) {
        kl = h * idx[c]; kr = h * idx[c + 1];
        if (wall[c]) {                                    // an intact stopping
          wallFlux(c, 1, kl, Rr[c], Ru[c], Rp[c]); wallFlux(c + 1, -1, kr, Lr[c + 1], Lu[c + 1], Lp[c + 1]); continue;
        }
        hllc(Rr[c], Ru[c], Rp[c], Lr[c + 1], Lu[c + 1], Lp[c + 1]);
        r[c] -= kl * FM; m[c] -= kl * FP; e[c] -= kl * FE;
        r[c + 1] += kr * FM; m[c + 1] += kr * FP; e[c + 1] += kr * FE;
        for (q = 0; q < ns; q++) {
          yf = FM * (FL ? Ry[c * ns + q] : Ly[(c + 1) * ns + q]);
          y[c * ns + q] -= kl * yf; y[(c + 1) * ns + q] += kr * yf;
        }
      }
    }
    // equal-area joints: the end cells meet directly (direction from the A end to the B end)
    for (l = 0; l < nD; l++) {
      var ca = dA[l], cb = dB[l], sa = dSA[l], sb = dSB[l];
      hllc(wr[ca], sa * wu[ca], wp[ca], wr[cb], -sb * wu[cb], wp[cb]);
      apply(ca, -1, sa, h * idx[ca], wy, (FL ? ca : cb) * ns);
      apply(cb, 1, sb, h * idx[cb], wy, (FL ? ca : cb) * ns);
    }
    // junction plenums: ghost = (cell or plenum density, the cell's velocity, plenum pressure)
    for (l = 0; l < nL; l++) {
      c = lc[l]; sg = ls[l]; jj = lj[l]; un = sg * wu[c];
      var up = un > 0 || (un === 0 && wp[c] >= qp[jj]);   // at rest: the higher pressure side supplies the air
      hllc(wr[c], un, wp[c], up ? wr[c] : qr[jj], un, qp[jj]);
      var ya = FL || up ? wy : qy, yo = FL || up ? c * ns : jj * ns;
      apply(c, -1, sg, h * idx[c], ya, yo);
      w = h * lw[l];
      jr[jj] += w * FM; je[jj] += w * FE;
      for (q = 0; q < ns; q++) jy[jj * ns + q] += w * FM * ya[yo + q];
    }
    // ends: walls, open collars, explosion doors
    for (l = 0; l < nB; l++) {
      c = bc[l]; sg = bs[l]; kk = h * idx[c];
      if (bt[l] === 0 || (bt[l] === 2 && !B.doorsOpen)) { wallFlux(c, sg, kk, wr[c], wu[c], wp[c]); continue; }
      un = sg * wu[c];
      if (un >= 0) hllc(wr[c], un, wp[c], wr[c], un, p0);
      else {                                              // drawn in from still air: total pressure p0, isentropic
        pg = p0 * Math.pow(1 + 0.2 * un * un / c02, -3.5);
        hllc(wr[c], un, wp[c], rho0 * Math.pow(pg / p0, 1 / GAM), un, pg);
      }
      if (bt[l] === 2 && B.lidF < 1) {
        // the door partly open: f of the open flux, the rest of the collar a wall
        pg = wp[c] + wr[c] * un * (un + Math.abs(un) + Math.sqrt(GAM * wp[c] / wr[c]));
        FM *= B.lidF; FE *= B.lidF; FP = B.lidF * FP + (1 - B.lidF) * (pg > 0 ? pg : 0);
      }
      if (FL || un >= 0) apply(c, -1, sg, kk, wy, c * ns); else apply(c, -1, sg, kk, ZERO, 0);
    }
    // wall friction, semi-implicit; the kinetic energy it takes stays in e as heat
    if (P.k > 0) for (c = 0; c < n; c++) { un = m[c] / r[c]; m[c] /= 1 + h * fa[c] * (un < 0 ? -un : un); }
    // heat loss to the walls (rock at T0): q = hw (T - T0) per m2 of wall, exact over the substep at fixed density
    if (P.hw > 0) for (c = 0; c < n; c++) {
      var ki = 0.5 * m[c] * m[c] / r[c], ei = e[c] - ki, tc = G1 * ei / (RGAS * r[c]), dT = tc - P.T0;
      if (dT > 1 || dT < -1) {
        w = ei * (1 - (P.T0 + dT * Math.exp(-P.hw * pa[c] * h * G1 / (RGAS * r[c]))) / tc);
        e[c] -= w; B.heatLost += w * vol[c];
      }
    }
    B.substeps++;
  }

  // ---- burning
  // methane volume fraction from a mass fraction
  function volX(f) { var a = f / MCH4; return f > 0 ? a / (a + (1 - f) / MAIR) : 0; }
  // what can burn in cell c now (conserved state): sets GU (methane per kg of the gas not yet burnt), DK (coal per kg of
  // the gas the dust flame has not yet passed), and returns 1 if the gas can burn, + 2 if the dust can
  var GU = 0, DK = 0;
  function can(c) {
    var rc = r[c], k0 = c * ns, cg = y[k0 + CG] / rc, cd = y[k0 + CD] / rc, o2 = O2AIR - y[k0 + OX] / rc, ug = 1 - cg, ud = 1 - cd;
    var res = 0, xu, ou, fo, yk;
    GU = 0; DK = 0;
    if (o2 <= 1e-4) return 0;
    if (ug > 1e-3) {
      // the unburnt part: lean, all the methane is in it; rich, the burnt part kept the methane it had no oxygen for,
      // so read the unburnt part's methane off its oxygen instead (it is methane and air)
      GU = y[k0 + F] / (rc * ug); ou = o2 / ug;
      if (GU > 0.0552) { fo = 1 - ou / O2AIR; if (fo < GU) GU = Math.max(0.0552, fo); }
      xu = volX(GU);
      if (xu >= P.lfl && xu <= P.ufl) res = 1;
    }
    if (ud > 1e-3) {
      yk = y[k0 + KC] / rc;
      DK = yk / ud;                                       // the coal is all in the part the dust flame has not passed
      // the stretch rule: dust burns where the cell's own stone-dusted stretch is under incMax (the deposit the flame
      // lifts there decides, as rock dusting is specified), whatever the make-up of the cloud blown in from elsewhere,
      // and where its coal in the unburnt air (compressed isentropically from ambient) is at least mec
      if (yk > 0 && inc[c] < P.incMax - 1e-6 && unburnt(c) * DK >= P.mec) res += 2;
    }
    return res;
  }
  // density of the unburnt air at cell c's pressure: ambient air compressed isentropically, kg/m3
  function unburnt(c) { var pc = G1 * (e[c] - 0.5 * m[c] * m[c] / r[c]); return pc / (RGAS * P.T0 * Math.pow(pc / p0, G1 / GAM)); }
  var prog = new Float64Array(n), fprev = new Uint8Array(n);
  var QG = 0, QC = 0;
  function react(h) {
    var c, k0, rc, uc, a, l, nb, lit, ok, ul, st, dc, df, o2, burning = 0, dl, ic, ru;
    QG = P.hc * P.eta; QC = P.hcCoal * P.eta;
    for (c = 0; c < n; c++) {
      k0 = c * ns; rc = r[c];
      a = y[k0 + CG] / rc; dc = y[k0 + CD] / rc; prog[c] = a > dc ? a : dc;
      fprev[c] = flame[c];
    }
    for (c = 0; c < n; c++) {
      k0 = c * ns; rc = r[c]; uc = wu[c];
      // dust lifted off the roadway where the wind's dynamic pressure is over qLift
      if (sig[c] > 0 && 0.5 * rc * uc * uc > P.qLift) {
        dl = sig[c] * Math.min(1, (uc < 0 ? -uc : uc) * h / P.lLift); sig[c] -= dl; dl *= pa[c]; ic = inc[c];
        y[k0 + KC] += dl * (1 - ic); y[k0 + KI] += dl * ic;
      }
      ok = can(c);
      if (!ok) { flame[c] = 0; kern[c] = 0; continue; }     // a kernel does not outlive its fuel
      // lit: a kernel, already burning, a burning neighbour more than half burnt, or hot burnt gas mixed in
      lit = kern[c] || fprev[c] || (prog[c] >= 0.5 && wp[c] / (RGAS * wr[c]) >= P.tAit);
      ul = uc < 0 ? -uc : uc;
      for (l = nb0[c]; l < nb0[c + 1]; l++) {
        nb = nbC[l];
        if (nbI[l] >= 0 && wall[nbI[l]]) continue;
        if (!lit && fprev[nb] && prog[nb] >= 0.5) lit = 1;
        a = wu[nb] < 0 ? -wu[nb] : wu[nb]; if (a > ul) ul = a;
      }
      if (!lit) { flame[c] = 0; continue; }
      flame[c] = 1; kern[c] = 0; burning++;
      if (flameAt[c] < 0) flameAt[c] = B.t + h;
      // the flame front crosses the cell at the turbulent burning velocity into the unburnt gas: unburnt gas (density
      // ru, compressed isentropically from ambient) is burnt at ru S_T per m2 of roadway, so the progress rises at
      // (ru / rho) 0.5 S_T / dx; the flame is two cells thick and each cell lights its neighbour when half burnt
      ru = unburnt(c) / rc;
      if (ok & 1) {
        st = Math.min(P.fMax * P.sl, P.sl + P.kT * ul);
        a = 1 - y[k0 + CG] / rc; dc = Math.min(a, ru * 0.5 * st * idx[c] * h);
        o2 = (O2AIR - y[k0 + OX] / rc) / a;
        df = Math.min(GU, o2 / 4) * dc;                   // CH4 + 2 O2: 4 kg of oxygen per kg of methane
        y[k0 + F] -= rc * df; y[k0 + OX] += 4 * rc * df; y[k0 + CG] += rc * dc;
        e[c] += rc * df * QG; B.released += rc * df * QG * vol[c];
      }
      if (ok & 2) {
        st = Math.min(P.fMax * P.slDust, P.slDust + P.kT * ul);
        a = 1 - y[k0 + CD] / rc; dc = Math.min(a, ru * 0.5 * st * idx[c] * h);
        o2 = O2AIR - y[k0 + OX] / rc; if (o2 < 0) o2 = 0;
        df = Math.min(DK, o2 / (P.o2Coal * a)) * dc;
        y[k0 + KC] -= rc * df; y[k0 + OX] += P.o2Coal * rc * df; y[k0 + CD] += rc * dc;
        e[c] += rc * df * QC; B.released += rc * df * QC * vol[c];
      }
    }
    return burning;
  }

  function refresh() {
    var c, q, rc, uc, pc, a, k0, b2;
    for (c = 0; c < n; c++) {
      rc = r[c]; uc = m[c] / rc; pc = G1 * (e[c] - 0.5 * m[c] * uc);
      B.rho[c] = rc; B.u[c] = uc; B.p[c] = pc; B.T[c] = pc / (RGAS * rc);
      for (q = 0; q < ns; q++) B.Y[c * ns + q] = y[c * ns + q] / rc;
      if (pc - p0 > B.pMax[c]) B.pMax[c] = pc - p0;
      a = 0.5 * rc * uc * uc; if (a > B.qMax[c]) B.qMax[c] = a;
      k0 = c * ns; a = y[k0 + CG] / rc; b2 = y[k0 + CD] / rc; if (b2 > a) a = b2;
      B.burnt[c] = a < 0 ? 0 : a > 1 ? 1 : a;
      B.lifted[c] = y[k0 + KC] + y[k0 + KI];
      B.X[c] = volX(y[k0 + F] / rc);
    }
  }
  function disturbed(dp, du) {
    for (var c = 0; c < n; c++) if (Math.abs(B.p[c] - p0) > dp || Math.abs(B.u[c]) > du) return true;
    return false;
  }

  B.step = function (dt) {
    if (!(dt > 0)) return;
    if (!B.active) { B.t += dt; return; }
    var left = dt, h, rate, guard = 0, burning = 0;
    while (left > 0 && guard++ < 1e6) {
      rate = prim(true);
      h = P.cfl / rate;
      if (!(h < left)) h = left; else if (left - h < 0.25 * h) h = 0.5 * left;
      if (nW) slide(h);
      if (P.lid && B.doorsOpen) lidStep(h);
      sub(h);
      burning = react(h);
      B.t += h; left -= h;
    }
    refresh();
    front();
    if (burning || disturbed(P.quietP, P.quietU)) B.quiet = 0;
    else { B.quiet += dt; if (B.quiet >= P.quietT) { B.active = false; settle(); } }
  };

  // ---- the flame front: the burning cell furthest from the ignition along the network
  function furthest() {
    var c, best = -1, bs = -1;
    for (c = 0; c < n; c++) if (flame[c] && dist[c] > bs && dist[c] < 1e30) { bs = dist[c]; best = c; }
    return best;
  }
  function front() {
    var c = furthest();
    if (c >= 0 && dist[c] > B.reach) B.reach = dist[c];
  }
  // { cell, s: metres from the ignition along the network, speed: m/s }, or null when nothing burns. The speed is the
  // front's arrival speed along its own path: distance over first-flame time back to the cell 5 cells (10 m) behind it
  // (so it does not jump when another branch's front becomes the furthest)
  B.flameFront = function () {
    var c = furthest(), b = c, k, l, nb, bd, best, sp = 0, dt;
    if (c < 0) return null;
    for (k = 0; k < 5; k++) {
      best = -1; bd = dist[b];
      for (l = nb0[b]; l < nb0[b + 1]; l++) { nb = nbC[l]; if (dist[nb] < bd && flameAt[nb] >= 0) { bd = dist[nb]; best = nb; } }
      if (best < 0) break;
      b = best;
    }
    if (b !== c) { dt = flameAt[c] - flameAt[b]; sp = (dist[c] - dist[b]) / (dt > 1e-4 ? dt : 1e-4); }
    return { cell: c, s: dist[c], speed: sp };
  };
  B.ignitable = function (c) { return c >= 0 && c < n && can(c) > 0; };
  // light cell c: true if there is something there that burns (it then burns from the next step), false otherwise.
  // The first ignition since load sets the origin that flameFront measures from (paths through intact stoppings closed).
  B.ignite = function (c) {
    if (!B.ignitable(c)) return false;
    if (B.origin < 0) { B.origin = c; B.ignT = B.t; distances(c); }
    kern[c] = 1; B.active = true; B.quiet = 0;
    return true;
  };
  function distances(c0) {
    var done = new Uint8Array(n), c, l, nb, best, bd, d;
    dist.fill(1e31); dist[c0] = 0;
    for (;;) {
      best = -1; bd = 1e30;
      for (c = 0; c < n; c++) if (!done[c] && dist[c] < bd) { bd = dist[c]; best = c; }
      if (best < 0) break;
      done[best] = 1;
      for (l = nb0[best]; l < nb0[best + 1]; l++) {
        nb = nbC[l];
        if (nbI[l] >= 0 && wall[nbI[l]]) continue;
        d = bd + 0.5 * (dlen[best] + dlen[nb]);
        if (d < dist[nb]) dist[nb] = d;
      }
    }
  }

  // relaxed: snap the whole field to ambient at rest, keeping each cell's scalar fractions (and the peaks)
  function settle() {
    var c, q;
    for (c = 0; c < n; c++) { for (q = 0; q < ns; q++) y[c * ns + q] *= rho0 / r[c]; r[c] = rho0; m[c] = 0; e[c] = e0; }
    for (c = 0; c < nJ; c++) { for (q = 0; q < ns; q++) jy[c * ns + q] *= rho0 / jr[c]; jr[c] = rho0; je[c] = e0; }
    refresh();
  }

  B.sync = function () {
    refresh();
    var hit = disturbed(1, 0.01);
    for (var c = 0; c < nJ && !hit; c++) hit = Math.abs(G1 * je[c] - p0) > 1;
    if (hit) { B.active = true; B.quiet = 0; }
  };

  function cp(v) { return v == null ? null : typeof v === "number" ? v : new Float32Array(v); }
  // ch4 per cell (n); dust fields per cell (n) or per 50 m stretch (8, as ops.js switches), or a number
  function field(name, v, lens) {
    if (v != null && typeof v !== "number" && lens.indexOf(v.length) < 0) {
      throw new Error("blast load: " + name + " has length " + v.length + ", want " + lens.join(" or "));
    }
    return cp(v);
  }
  B.load = function (f) {
    f = f || {};
    B.ch4 = field("ch4", f.ch4, [n]);
    B.dustInc = field("dustInc", f.dustInc, [n, 8]); B.dustLoad = field("dustLoad", f.dustLoad, [n, 8]);
    r.fill(rho0); m.fill(0); e.fill(e0); y.fill(0);
    jr.fill(rho0); je.fill(e0); jy.fill(0);
    var ch = B.ch4 == null ? null : B.ch4, l, q, c, xv, yf, cnt = new Float64Array(nJ);
    // methane comes in as a volume fraction and is carried as a mass fraction; it displaces its share of the air's oxygen
    if (ch !== null) for (c = 0; c < n; c++) {
      xv = typeof ch === "number" ? ch : ch[c]; xv = xv > 1 ? 1 : xv > 0 ? xv : 0;
      yf = xv * MCH4 / (xv * MCH4 + (1 - xv) * MAIR);
      y[c * ns + F] = rho0 * yf; y[c * ns + OX] = rho0 * O2AIR * yf;
    }
    for (l = 0; l < nL; l++) { for (q = 0; q < ns; q++) jy[lj[l] * ns + q] += y[lc[l] * ns + q]; cnt[lj[l]]++; }
    for (j = 0; j < nJ; j++) if (cnt[j] > 0) for (q = 0; q < ns; q++) jy[j * ns + q] /= cnt[j];
    // roadway dust: per cell, or per 50 m stretch by x (both roadways, their cut-throughs and face stubs); none in the shafts
    // the shafts are lined: no deposit there, and dust blown into them is judged by stretch 0's incombustible share
    var at = function (v, c) { return v == null ? 0 : typeof v === "number" ? v : v.length === n ? v[c] : v[str[c]]; };
    for (c = 0; c < n; c++) {
      inc[c] = Math.max(0, Math.min(1, at(B.dustInc, c)));
      sig[c] = shaft[c] ? 0 : Math.max(0, at(B.dustLoad, c));
    }
    flame.fill(0); kern.fill(0); flameAt.fill(-1); dist.fill(1e31);
    B.released = 0; B.heatLost = 0; B.reach = 0; B.origin = -1; B.ignT = null;
    wall.fill(0); S.stopShut.fill(0);
    if (P.stoppings) for (g = 0; g < nseg; g++) if (stopIf[g] >= 0) { wall[stopIf[g]] = 1; S.stopShut[g] = 1; }
    B.pMax.fill(0); B.qMax.fill(0); if (B.stopMax) B.stopMax.fill(0);
    if (B.slide) for (var sk in B.slide) B.slide[sk].fill(0);
    if (B.stopT) B.stopT.fill(-1);
    if (B.lid) { B.lid.a = 0; B.lid.w = 0; B.lid.flung = false; B.lid.liftP = 0; } B.lidF = 0;
    B.t = 0; B.active = false; B.quiet = 0; B.doorsOpen = false; B.doorsT = null; B.substeps = 0; B.floors = 0;
    refresh();
  };

  // stoppings for damage (Task 9): B.stopCells[k] = { seg, a, b }, the cells either side of stopping k (a on the
  // segment's a side); B.stopDp(k) = p[a] - p[b] now, Pa (refreshed every step)
  B.stopCells = [];
  for (g = 0; g < nseg; g++) if (stopIf[g] >= 0) B.stopCells.push({ seg: g, a: stopIf[g], b: stopIf[g] + 1 });
  B.stopDp = function (q) { var sc = B.stopCells[q]; return B.p[sc.a] - B.p[sc.b]; };
  // B.stopMax[k]: the largest |p[a] - p[b]| across stopping k at any substep since load or the last B.clearStopMax()
  // (damage reads it, so a peak between two of its looks is not missed)
  B.stopMax = new Float32Array(B.stopCells.length);
  var stA = Int32Array.from(B.stopCells.map(function (q) { return q.a; })), nSt = stA.length;
  B.clearStopMax = function () { B.stopMax.fill(0); };
  // B.stopLimit (Pa, 0 = never): a shut stopping opens by itself in the substep the difference across it passes this;
  // B.stopT[k] the sim time it did (-1 not yet)
  B.stopLimit = 0; B.stopT = new Float64Array(B.stopCells.length).fill(-1);

  // the explosion door's lid on its hinge (see the header); runs every substep once the doors have opened
  var LID = P.lid, lidM = LID ? LID.kgM2 * LID.w * LID.w : 0, lidI = lidM * (LID ? LID.w * LID.w : 0) / 3;
  var shaftA = 0;
  segs.forEach(function (s) { if (s.kind === "shaftF") shaftA = s.area; });
  var shaftR = Math.sqrt(shaftA / Math.PI);
  B.lid = { a: 0, w: 0, flung: false, liftP: 0, kg: lidM, weightP: LID ? lidM * 9.81 * (LID.w / 2) / (shaftA * LID.rc) : 0 };
  B.lidF = 0;
  function lidCover(a) { var f = (LID.w * Math.cos(a) - (LID.rc - shaftR)) / (2 * shaftR); return f < 0 ? 0 : f > 1 ? 1 : f; }
  function lidShare(a) { return a >= Math.PI / 2 ? 1 : Math.max(LID.leak, Math.sin(a)); }
  function lidStep(h) {
    var c = doorsCell, L2 = B.lid, a = L2.a, g = wp[c] - p0, u = wu[c];
    var push = (g > 0 ? g : 0) + (u > 0 ? 0.5 * wr[c] * u * u : 0);
    if (a === 0 && L2.w === 0 && g > L2.liftP) L2.liftP = g;            // the most it held while shut
    var tq = push * shaftA * LID.rc * lidCover(a) - lidM * 9.81 * LID.w / 2 * Math.cos(a);
    if (a === 0 && L2.w === 0 && tq <= 0) { B.lidF = lidShare(0); return; }
    L2.w += tq / lidI * h; L2.a += L2.w * h;
    if (L2.a > Math.PI / 2) L2.flung = true;
    if (L2.a < 0) { L2.a = 0; L2.w = L2.w < -0.05 ? -L2.w * LID.rest : 0; }
    if (L2.a > LID.aMax) { L2.a = LID.aMax; L2.w = L2.w > 0.05 ? -L2.w * LID.rest : 0; }
    B.lidF = lidShare(L2.a);
  }

  // sliding blocks for damage (Task 9: the machines). B.watch(list) takes one entry per block: { back, front: the cells just
  // outbye and just inbye of it, cells: the cells it covers, area (m2), cd, gap (1 - area / roadway area), mass (kg), mu,
  // lo, hi: how far it may slide either way (m) }. Every substep, from the state at its start, the force along the
  // roadway is F = area (p[back] - p[front]) + cd area mean(0.5 rho u |u|) / gap^2, and the block slides against friction
  // mu mass g (it starts only when |F| passes that). B.slide = { x (m from where it was watched), v (m/s), abs (time integral of |F|), imp (the time
  // integral of F, N s), fMax (N) }, refreshed every substep, so the answer does not depend on how B is stepped. Zeroed
  // by watch() and load(); copied by clone().
  var WL = [], nW = 0;
  B.slide = { x: new Float64Array(0), v: new Float64Array(0), imp: new Float64Array(0), abs: new Float64Array(0), fMax: new Float64Array(0) };
  B.watch = function (list) {
    WL = (list || []).map(function (w) {
      return { back: w.back, front: w.front, cells: Int32Array.from(w.cells), area: w.area, cd: w.cd, g2: w.gap * w.gap, mass: w.mass,
        fr: w.mu * w.mass * 9.81, lo: w.lo, hi: w.hi };
    });
    B.watchList = list || []; nW = WL.length;
    B.slide = { x: new Float64Array(nW), v: new Float64Array(nW), imp: new Float64Array(nW), abs: new Float64Array(nW), fMax: new Float64Array(nW) };
  };
  function slide(h) {
    var k, w, F, qs, i, c, a, v0, X = B.slide.x, V = B.slide.v;
    for (k = 0; k < nW; k++) {
      w = WL[k]; qs = 0;
      for (i = 0; i < w.cells.length; i++) { c = w.cells[i]; qs += 0.5 * wr[c] * wu[c] * Math.abs(wu[c]); }
      F = w.area * (wp[w.back] - wp[w.front]) + w.cd * w.area * qs / w.cells.length / w.g2;
      B.slide.imp[k] += F * h; B.slide.abs[k] += Math.abs(F) * h;
      if (Math.abs(F) > B.slide.fMax[k]) B.slide.fMax[k] = Math.abs(F);
      if (V[k] === 0 && Math.abs(F) <= w.fr) continue;
      v0 = V[k];
      a = (F - w.fr * (v0 !== 0 ? (v0 > 0 ? 1 : -1) : (F > 0 ? 1 : -1))) / w.mass;
      V[k] += a * h;
      if (v0 !== 0 && V[k] * v0 < 0) V[k] = 0;
      X[k] += V[k] * h;
      if (X[k] > w.hi) { X[k] = w.hi; V[k] = 0; }
      if (X[k] < w.lo) { X[k] = w.lo; V[k] = 0; }
    }
  }

  // a shot throws up the deposit over the shot zone: every cell within P.shotZone (6 m, ours) of cell c along the
  // roadway gets its whole deposit lifted into its air, still (whether it then burns is ignitable()'s call)
  B.shotLift = function (c) {
    var q = [c], seen = {}, d = {}, k0, a, l, nb, dl;
    seen[c] = 1; d[c] = 0;
    while (q.length) {
      a = q.shift();
      if (sig[a] > 0) { dl = sig[a] * pa[a]; k0 = a * ns; y[k0 + KC] += dl * (1 - inc[a]); y[k0 + KI] += dl * inc[a]; sig[a] = 0; }
      for (l = nb0[a]; l < nb0[a + 1]; l++) {
        nb = nbC[l];
        if (seen[nb] || (nbI[l] >= 0 && wall[nbI[l]])) continue;
        if (d[a] + 0.5 * (dlen[a] + dlen[nb]) <= P.shotZone) { seen[nb] = 1; d[nb] = d[a] + 0.5 * (dlen[a] + dlen[nb]); q.push(nb); }
      }
    }
    refresh();
  };

  // back to the state just after the last load: the same gas and dust, air at rest, nothing burning
  B.reset = function () { B.load({ ch4: B.ch4, dustInc: B.dustInc, dustLoad: B.dustLoad }); };

  // opening a stopping also works the flame distances out again (paths through it now count), so a flame that goes
  // through a blown stopping is measured the short way for flameFront() and reach
  B.openStopping = function (id) {
    if (stopIf[id] >= 0 && wall[stopIf[id]]) {
      wall[stopIf[id]] = 0; S.stopShut[id] = 0;
      if (B.origin >= 0) distances(B.origin);
    }
  };

  B.pocket = function (cells, dp, T) {
    var pp = p0 + dp, rr = pp / (RGAS * (T || P.T0));
    for (var a = 0; a < cells.length; a++) {
      var c = cells[a];
      for (var q = 0; q < ns; q++) y[c * ns + q] = rr * y[c * ns + q] / r[c];
      r[c] = rr; m[c] = 0; e[c] = pp / G1;
    }
    refresh();
    if (dp !== 0) { B.active = true; B.quiet = 0; }
  };

  function total(a, ja) {
    var t = 0, c;
    for (c = 0; c < n; c++) t += a[c] * vol[c];
    for (c = 0; c < nJ; c++) t += ja[c] * jV[c];
    return t;
  }
  B.mass = function () { return total(r, jr); };
  // wave energy (J): kinetic plus acoustic potential (p - p0)^2 / (2 rho0 c0^2), over cells and junction plenums
  B.waveEnergy = function () {
    var t = 0, c, d, k2 = 1 / (2 * GAM * p0);
    for (c = 0; c < n; c++) { d = B.p[c] - p0; t += (0.5 * B.rho[c] * B.u[c] * B.u[c] + d * d * k2) * vol[c]; }
    for (c = 0; c < nJ; c++) { d = G1 * je[c] - p0; t += d * d * k2 * jV[c]; }
    return t;
  };
  B.energy = function () { return total(e, je); };

  B.clone = function () {
    var C = makeBlast(NET, o), key;
    for (key in S) C.U[key].set(S[key]);
    VIEWS.forEach(function (v) { C[v].set(B[v]); });
    C.stopMax.set(B.stopMax); C.stopT.set(B.stopT); C.stopLimit = B.stopLimit;
    for (key in B.lid) C.lid[key] = B.lid[key]; C.lidF = B.lidF;
    C.watch(B.watchList); for (key in B.slide) C.slide[key].set(B.slide[key]);
    SCAL.forEach(function (v) { C[v] = B[v]; });
    C.ch4 = cp(B.ch4); C.dustInc = cp(B.dustInc); C.dustLoad = cp(B.dustLoad);
    return C;
  };

  B.load({});
  return B;
}
