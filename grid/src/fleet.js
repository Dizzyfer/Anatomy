// ===================== the grid's numbers, and who is running =====================
// Where a number comes from (the README has the full list):
// - the automatic under-frequency load shedding table, the tie trip, the pumps and the gas turbines: South African Grid
//   Code, System Operation Code v10.1, section 9.2, Table 1;
// - the instantaneous reserve (650 MW at peak, 850 MW off-peak, fully in within 10 s), the regulating reserve (545 MW,
//   in within 10 minutes) and the 722 MW unit: Ancillary Services Technical Requirements 2023/24 to 2027/28;
// - inertia constants: ERCOT, Inertia: Basic Concepts and Impacts on the ERCOT Grid (2018), fleet ranges;
// - 4 % droop: the usual setting ("typically 4 or 5 %").
// Assumptions, labelled on the page: load damping D, the trip limits 47.5 and 51.5 Hz, the batteries, the gas turbines'
// load-up time, and how far the governors back off above 50.15 Hz.
const GRIDC = {
  F0: 50, DT: 0.005, MAXSTEPS: 40,
  D: 1.5, DROOP: 0.04, DB_LO: 49.85, DB_HI: 50.15, TG: 10 / 3, BACKOFF: 0.3,
  RES_FAST: { evening: 650, midday: 850 },
  REG: { MW: 545, ramp: 545 / 600, delay: 10, band: 0.05 },
  UFLS: [[49.2, 2], [49.15, 2], [49.1, 2], [49.05, 2], [49.0, 2], [48.8, 5], [48.7, 5], [48.5, 5], [48.4, 5], [48.2, 5], [48.1, 5], [47.9, 5], [47.8, 5]].map(([f, pct]) => ({ f, pct })),
  UFLS_DELAY: 0.2,
  TIE: { f: 49.0, t: 0.5 },
  PUMPS: { f: 49.5, t: 10 },
  GT: { f: 49.4, t: 20, MW: 600, rampS: 300, syncS: 120 },
  CLOUD: { MW: 3000, s: 30 },
  TRIP_LO: 47.5, TRIP_HI: 51.5, TRIP_T: 0.2,
  BATT: { MW: 500, t: 0.5, f: 49.8, fOff: 49.95, MWh: 250 },
  STAGE_MW: 1000, SHED_STEP: 500, OVERF_WARN: 50.5,
  LOAD: { evening: 30000, midday: 26000 },
  HCONST: { coal: 3.5, nuclear: 4.0, pumped: 2.5, gas: 5 },
  SIZE: { coal: 722, nuclear: 920, pumped: 333, gas: 150 },
  LOADING: 0.92,
  WIND: 3000, SOLAR: { evening: 0, midday: 6000 }, IMPORT: 1000, PUMP: { evening: 0, midday: 1000 },
};

// The day the grid is set up for. Evening peak and midday are the two Mark I scenes; night is the trough. The fast
// reserve is the contracted figure for peak (650 MW) and off-peak (850 MW). The sliders move these within GRIDC.SLIDERS.
const DAYS = {
  evening: { loadMW: 30000, solarMW: 0, windMW: 3000, importMW: 1000, pumpMW: 0, fastMW: 650 },
  midday: { loadMW: 26000, solarMW: 6000, windMW: 3000, importMW: 1000, pumpMW: 1000, fastMW: 850 },
  night: { loadMW: 20000, solarMW: 0, windMW: 3000, importMW: 1000, pumpMW: 0, fastMW: 850 },
};
GRIDC.SLIDERS = { loadMW: [18000, 32000], solarMW: [0, 12000], windMW: [0, 6000], importMW: [0, 2000] };

// The units, committed to meet the day's demand: nuclear first, then pumped storage (generating unless it is pumping),
// then coal station by station. Every online unit runs at GRIDC.LOADING of its rating except the last coal unit
// committed, which takes what is left. If every unit at that loading still cannot meet demand, all of them are raised
// evenly towards full output (less headroom left for the governors); if even full output is not enough, short says by
// how much. Gas turbines stand by. Demand includes the pumps' own draw when they pump.
function makeFleet(scene, day) {
  const C = GRIDC, units = [];
  const D = Object.assign({}, DAYS[scene] || DAYS.evening, day || {});
  const add = (kind, station, id) => units.push({ id, kind, station, S: C.SIZE[kind], H: C.HCONST[kind], P: 0, online: false, black: kind === "pumped" });
  for (let i = 1; i <= 2; i++) add("nuclear", "N", "N-" + i);
  for (let i = 1; i <= 4; i++) add("pumped", "P", "P-" + i);
  for (let s = 1; s <= 6; s++) for (let i = 1; i <= 6; i++) add("coal", "C" + s, "C" + s + "-" + i);
  for (let i = 1; i <= 4; i++) add("gas", "G", "G-" + i);
  const F = { scene, day: D, units, loadMW: D.loadMW, pumpMW: D.pumpMW, windMW: D.windMW, solarMW: D.solarMW, importMW: D.importMW, short: 0 };
  let need = F.loadMW - F.windMW - F.solarMW - F.importMW;
  const run = (u, P) => { u.online = true; u.P = P; need -= P; };
  for (const u of units) {
    if (need <= 1e-9) break;
    if (u.kind === "gas" || (u.kind === "pumped" && F.pumpMW > 0)) continue;
    const full = C.LOADING * u.S;
    run(u, u.kind === "coal" && need < full ? need : full);
  }
  if (need > 1e-9) {
    // all committed: raise every unit evenly towards its rating
    const on = units.filter((u) => u.online), room = on.reduce((s, u) => s + (u.S - u.P), 0), k = Math.min(1, need / room);
    for (const u of on) { const d = (u.S - u.P) * k; u.P += d; need -= d; }
    if (need > 1e-6) F.short = need;
  }
  return F;
}
const fleetHeadroomMW = (F) => F.units.filter((u) => u.online).reduce((s, u) => s + Math.max(0, u.S - u.P), 0);
