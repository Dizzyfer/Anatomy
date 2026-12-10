// ===================== the black start: one station, a growing island =====================
// After a blackout nothing turns until a station that can start on its own does: here one pumped storage unit (the grid
// code has at least two such facilities contracted, 2.1.1(6)). It energises a line to a coal station, carries that
// station's auxiliaries (fans, pumps, mills, each started once the island has settled from the last) so one coal unit can be brought back, which is
// synchronised to the island across a check-synchronising breaker, and then the two of them pick up the first town a
// block at a time. Every block is a step of load on a small island, through the same swing equation as the whole grid.
// The black start supply has to hold 49.0 to 51.0 Hz (ASTR 4.1). The island is run as one equivalent machine with the
// pumped storage unit as an isochronous leader, governed the way a hydro unit is for isolated operation: a temporary
// droop R_T and reset time T_R from Kundur's rule (Power System Stability and Control, 9.1.3),
//   R_T = [2.3 - 0.15 (Tw - 1)] Tw / T_M,   T_R = [5 - 0.5 (Tw - 1)] Tw,   T_M = 2H of what is spinning,
// with a water starting time Tw of 1 s and a 0.5 s gate servo (both assumptions, labelled). Take too big a block and the
// island falls below 47.5 Hz and trips. Times are compressed (the clock shows the hours it would take); the auxiliaries'
// 40 MW, the synchroniser's slip, and the town's 900 MW are made up.
const ISLAND = {
  AUX: [15, 15, 10], AUX_GAP: 0.8, AUX_MW: 40, TOWN_MW: 900, BLOCKS: [50, 100, 300], TW: 1.0, TGATE: 0.5,
  BOILER_S: 2.0,
  SYNC: { slip0: 0.3, floor: 0.08, tau: 1.0, angle0: 180, closeSlip: 0.1, closeDeg: 10 },
  READY: { df: 0.2, rocof: 0.05 },
  HOURS: { crank: 0.1, hydro: 0.3, line: 0.5, aux: 0.4, coal: 4.0, towns: 0.05 }, PHASES: ["dark", "crank", "hydro", "line", "aux", "coal", "towns", "done"],
};

function makeIsland() {
  const C = GRIDC;
  const hydro = { S: C.SIZE.pumped, H: C.HCONST.pumped }, coal = { S: C.SIZE.coal, H: C.HCONST.coal };
  const I = { phase: "dark", f: 0, rocof: 0, loadMW: 0, Pm: 0, Pref: 0, capMW: 0, H_S: 0, clockH: 0, tripped: false, restoredMW: 0, units: [], lowClock: 0, log: [],
    auxIdx: 0, auxClock: 0, auxDone: false, sync: null, boiler: 0 };
  const on = () => I.units.length > 0;
  const sum = () => { I.H_S = I.units.reduce((s, u) => s + u.H * u.S, 0); I.capMW = I.units.reduce((s, u) => s + u.S, 0); };
  const addLoad = (MW) => { I.loadMW += MW; };
  I.next = () => {
    if (I.tripped) return false;
    if (I.phase === "towns" || I.phase === "done") return false;
    if (I.phase === "aux" && !I.auxDone) return false;
    if (I.phase === "coal" && !(I.sync && I.sync.closed)) return false;
    const i = ISLAND.PHASES.indexOf(I.phase);
    I.phase = ISLAND.PHASES[i + 1];
    I.clockH += ISLAND.HOURS[I.phase] || 0;
    if (I.phase === "hydro") { I.units = [hydro]; I.f = C.F0; I.Pm = 0; I.Pref = 0; sum(); }
    if (I.phase === "aux") { I.auxIdx = 0; I.auxClock = ISLAND.AUX_GAP; I.auxDone = false; }
    if (I.phase === "coal") { I.sync = null; I.boiler = 0; }
    I.log.push({ h: I.clockH, phase: I.phase });
    return true;
  };
  I.ready = () => I.phase === "towns" && !I.tripped && I.restoredMW < ISLAND.TOWN_MW - 1e-9 && Math.abs(I.f - C.F0) < ISLAND.READY.df && Math.abs(I.rocof) < ISLAND.READY.rocof;
  I.offer = () => {
    const left = ISLAND.TOWN_MW - I.restoredMW, big = ISLAND.BLOCKS[ISLAND.BLOCKS.length - 1];
    return ISLAND.BLOCKS.filter((b, k) => b <= left + 1e-9 || (k === ISLAND.BLOCKS.length - 1 && left >= big));
  };
  I.pickup = (MW) => {
    if (!I.ready() || !I.offer().includes(MW)) return false;
    addLoad(MW); I.restoredMW += MW; I.clockH += ISLAND.HOURS.towns;
    return true;
  };
  I.retry = () => { I.tripped = false; I.phase = "crank"; I.loadMW = 0; I.restoredMW = 0; I.units = []; sum(); I.f = 0; I.sync = null; I.auxIdx = 0; I.auxDone = false; I.next(); };
  function one() {
    const dt = C.DT;
    if (!on() || I.tripped) return;
    // the auxiliaries start one after another
    if (I.phase === "aux" && !I.auxDone) {
      I.auxClock += dt;
      // each motor is started only once the island has settled from the last one, as operators do
      if (I.auxClock >= ISLAND.AUX_GAP && Math.abs(I.f - C.F0) < ISLAND.READY.df && Math.abs(I.rocof) < ISLAND.READY.rocof) { I.auxClock = 0; addLoad(ISLAND.AUX[I.auxIdx++]); if (I.auxIdx >= ISLAND.AUX.length) I.auxDone = true; }
    }
    // the coal unit runs up beside the island; the synchroniser closes its breaker when the slip is small and the
    // phase angle is near zero, and only then does it join (its inertia and its share of the governing)
    // first the boiler is fired (hours, compressed to BOILER_S here), then the synchroniser starts
    if (I.phase === "coal" && !I.sync) { I.boiler += dt; if (I.boiler >= ISLAND.BOILER_S) { const Y = ISLAND.SYNC; I.sync = { slipHz: Y.slip0, angle: Y.angle0, closed: false }; } }
    if (I.phase === "coal" && I.sync && !I.sync.closed) {
      const Y = ISLAND.SYNC, s = I.sync;
      s.slipHz = Y.floor + (s.slipHz - Y.floor) * Math.exp(-dt / Y.tau);
      s.angle = ((((s.angle + 360 * s.slipHz * dt) + 180) % 360) + 360) % 360 - 180;
      if (s.slipHz < Y.closeSlip && Math.abs(s.angle) < Y.closeDeg) { s.closed = true; I.units = [hydro, coal]; sum(); I.log.push({ h: I.clockH, phase: "synchronised" }); }
    }
    // the isochronous leader: temporary droop and reset from Kundur's rule, through the gate servo (all per unit on S)
    const S = I.capMW, TM = (2 * I.H_S) / S, Tw = ISLAND.TW;
    const RT = ((2.3 - 0.15 * (Tw - 1)) * Tw) / TM, TR = (5 - 0.5 * (Tw - 1)) * Tw;
    const w = (I.f - C.F0) / C.F0;
    I.Pref += (-w / (RT * TR)) * S * dt;
    const target = Math.max(0, Math.min(S, I.Pref + (-w / RT) * S));
    I.Pm += (target - I.Pm) * (dt / ISLAND.TGATE);
    const load = I.loadMW * (1 + (C.D * (I.f - C.F0)) / C.F0), f1 = swing(I.H_S, I.Pm - load, I.f, dt);
    I.rocof = (f1 - I.f) / dt; I.f = f1;
    if (I.f < C.TRIP_LO) { I.lowClock += dt; if (I.lowClock >= C.TRIP_T) { I.tripped = true; I.f = 0; if (I.phase === "done") I.phase = "towns"; I.log.push({ h: I.clockH, phase: "tripped" }); } } else I.lowClock = 0;
    if (I.phase === "towns" && !I.tripped && I.restoredMW >= ISLAND.TOWN_MW - 1e-9 && Math.abs(I.f - C.F0) < ISLAND.READY.df && Math.abs(I.rocof) < ISLAND.READY.rocof) I.phase = "done";
  }
  I.step = (n = 1) => { const k = Math.min(n, C.MAXSTEPS * 10); for (let i = 0; i < k; i++) one(); };
  // the rest of the first town, block by block, the same physics run fast: 100 MW (or what fits) whenever it has settled
  I.autoFinish = (maxS) => {
    const n = Math.round(maxS / C.DT);
    for (let i = 0; i < n && I.phase !== "done" && !I.tripped; i++) {
      if (I.ready()) { const b = I.offer().filter((x) => x <= 100).pop(); if (b) I.pickup(b); }
      one();
    }
    return I.phase === "done";
  };
  return I;
}
