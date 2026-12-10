// ===================== the black start: one station, a growing island =====================
// After a blackout nothing turns until a station that can start on its own does: here one pumped storage unit (the grid
// code has at least two such facilities contracted, 2.1.1(6)). It energises a line to a coal station, carries that
// station's auxiliaries (fans, pumps, mills) so one coal unit can be brought back and synchronised, and then the two of
// them pick up the first town a block at a time. Every block is a step of load on a small island, through the same swing
// equation as the whole grid. The black start supply has to hold 49.0 to 51.0 Hz (ASTR 4.1); here it runs isochronous
// (droop plus reset, so it comes back to 50 Hz). Take too big a block and the island falls below 47.5 Hz and trips.
// Times are compressed (the clock shows the hours it would take); the auxiliaries' 40 MW and the town's 900 MW are made up.
const ISLAND = { AUX_MW: 40, TOWN_MW: 900, BLOCKS: [100, 200, 400], KI: 2.0, HOURS: { crank: 0.1, hydro: 0.3, line: 0.5, aux: 0.4, coal: 4.0, towns: 0.05 }, PHASES: ["dark", "crank", "hydro", "line", "aux", "coal", "towns", "done"] };

function makeIsland() {
  const C = GRIDC;
  const hydro = { S: C.SIZE.pumped, H: C.HCONST.pumped }, coal = { S: C.SIZE.coal, H: C.HCONST.coal };
  const I = { phase: "dark", f: 0, rocof: 0, loadMW: 0, Pm: 0, Pref: 0, capMW: 0, H_S: 0, clockH: 0, tripped: false, restoredMW: 0, units: [], lowClock: 0, log: [] };
  const on = () => I.units.length > 0;
  const sum = () => { I.H_S = I.units.reduce((s, u) => s + u.H * u.S, 0); I.capMW = I.units.reduce((s, u) => s + u.S, 0); };
  I.next = () => {
    if (I.tripped) return;
    const i = ISLAND.PHASES.indexOf(I.phase);
    if (I.phase === "towns" || I.phase === "done") return;
    I.phase = ISLAND.PHASES[i + 1];
    I.clockH += ISLAND.HOURS[I.phase] || 0;
    if (I.phase === "hydro") { I.units = [hydro]; I.f = C.F0; I.Pm = 0; I.Pref = 0; sum(); }
    if (I.phase === "aux") { I.loadMW += ISLAND.AUX_MW; }
    if (I.phase === "coal") { I.units = [hydro, coal]; sum(); }
    I.log.push({ h: I.clockH, phase: I.phase });
  };
  I.pickup = (MW) => {
    if (I.phase !== "towns" || I.tripped || I.restoredMW >= ISLAND.TOWN_MW - 1e-9) return false;
    I.loadMW += MW; I.restoredMW += MW; I.clockH += ISLAND.HOURS.towns;
    return true;
  };
  I.retry = () => { I.tripped = false; I.phase = "crank"; I.loadMW = 0; I.restoredMW = 0; I.units = []; sum(); I.f = 0; I.next(); };
  function one() {
    const dt = C.DT;
    if (!on() || I.tripped) return;
    // isochronous governor: droop towards the setpoint, the setpoint reset until frequency is back at 50 Hz
    const S = I.capMW, err = (C.F0 - I.f) / C.F0;
    I.Pref += ISLAND.KI * err * S * dt;
    const target = Math.max(0, Math.min(S, I.Pref + (err / C.DROOP) * S));
    I.Pm += (target - I.Pm) * (dt / C.TG);
    const load = I.loadMW * (1 + (C.D * (I.f - C.F0)) / C.F0), f1 = swing(I.H_S, I.Pm - load, I.f, dt);
    I.rocof = (f1 - I.f) / dt; I.f = f1;
    if (I.f < C.TRIP_LO) { I.lowClock += dt; if (I.lowClock >= C.TRIP_T) { I.tripped = true; I.f = 0; I.log.push({ h: I.clockH, phase: "tripped" }); } } else I.lowClock = 0;
    if (I.phase === "towns" && I.restoredMW >= ISLAND.TOWN_MW - 1e-9 && Math.abs(I.f - C.F0) < 0.2) I.phase = "done";
  }
  I.step = (n = 1) => { const k = Math.min(n, C.MAXSTEPS * 10); for (let i = 0; i < k; i++) one(); };
  return I;
}
