// ===================== the machine: pump, over-pressure valve, E61 group, boiler, heat exchanger =====================
// Flows in ml/s, pressures in bar gauge, temperatures in °C. Sources and assumptions:
// - vibration pump: the maker's E5 curve (650 ml/min at 0 bar falling to 0 at 15 bar);
// - rotary pump: near-constant flow held to 9 bar by its own bypass (made up, labelled);
// - OPV: bleeds back to the tank above its setting (9 bar), linearly (the bleed rate is made up);
// - E61 group: at rest the inlet is shut and the relief valve vents the group; in the middle the inlet cracks open
//   with the pump off (only the small head from the tank and the heat exchanger, made up at 0.5 bar); at the top the
//   pump runs, but full pressure reaches the puck only once the 8 to 10 ml expansion chamber has filled, modelled as
//   a compliance of 1 ml per bar; a restrictor (gicleur) in the line drops 2 bar at 10 ml/s (made up).
const MC = {
  PUMP: {
    vibe: [[0, 650], [2, 520], [4, 420], [6, 350], [8, 300], [10, 210], [12, 140], [15, 0]].map(([P, q]) => [P, q / 60]),
    rotary: { q: 25, bypass: 9.0, band: 0.2 },
  },
  OPV: { set: 9, range: [6, 12], k: 20 },
  TANK: { ml: 2000 },
  // the boiler: 1.8 L copper, 1.2 L of water, a 1,400 W element, a pressure switch holding 1.0 to 1.3 bar, a safety
  // valve at 1.8 bar (parts listings) reseating at 1.6 (made up), a 165 °C manual-reset safety thermostat on the
  // element (parts listings). Burst at 10 bar is made up (four times an assumed 2.5 bar design pressure). The element
  // is uncovered below 0.45 L (made up); it fails at 650 °C (made up). Heat loss 0.8 W/K (made up).
  BOILER: { L: 1.8, fillL: 1.2, W: 1400, pstat: [1.0, 1.3], safety: 1.8, reseat: 1.6, svKgPerBarS: 0.01, burst: 10, cutoutC: 165, failC: 650,
    exposedBelowL: 0.45, lossWperK: 0.8, cuKg: 1.6, elemJperK: 250, hWater: 120, hDry: 1.5, wandKgPerBarS: 0.001, ambient: 20 },
  // the heat exchanger and the group: a 0.3 L tube of brew water inside the boiler (boiler to tube UA_hx), a
  // thermosiphon loop carrying heat from it to a 4 kg brass E61 group (UA_ts), the group losing heat to the room
  // (UA_g), and brew water passing through the group's mass on its way to the puck (UA_gw). The UA values are fitted
  // to typical published heat-exchanger behaviour: idle group 92 to 96 °C, the first water after idle too hot, a
  // 4 to 6 s cooling flush. Scale on the tube halves its UA after about two years of hard water (made up).
  HX: { ml: 300, UA: 14, UAts: 5.5, groupKg: 4.0, UAg: 1.5, UAgw: 10 },
  GIC: 0.02, PRE: { head: 0.5, R: 0.2 }, CHAMBER: { mlPerBar: 1.0 }, VENT: { R: 0.05 },
};
function pumpFlow(kind, P) {
  if (kind === "rotary") { const R = MC.PUMP.rotary; return P <= R.bypass - R.band ? R.q : P >= R.bypass ? 0 : (R.q * (R.bypass - P)) / R.band; }
  const c = MC.PUMP.vibe;
  if (P <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) if (P <= c[i][0]) { const [p0, q0] = c[i - 1], [p1, q1] = c[i]; return q0 + ((q1 - q0) * (P - p0)) / (p1 - p0); }
  return 0;
}
function makeMachine(opts) {
  const o = opts || {};
  return {
    pump: o.pump || "vibe", opvSet: o.opvSet || MC.OPV.set, lever: o.lever || "rest", tankMl: o.tankMl === undefined ? MC.TANK.ml : o.tankMl,
    jam: { opv: false, pstat: false, safety: false, cutout: false, vent: false }, scaleMonths: o.scaleMonths || 0,
    groupP: 0, flow: { Qin: 0, Qpump: 0, Qopv: 0, Ppump: 0 },
    boiler: { T: MC.BOILER.ambient, Pbarg: 0, waterKg: MC.BOILER.fillL * 0.998, elementC: MC.BOILER.ambient, on: false, safetyOpen: false, cutout: false,
      burst: false, burstAt: 0, burstKg: 0, exposed: false, elementBroken: false, refilling: false, steamKgps: 0 },
    burstJ: 0, steamOpen: false, boilerLoadW: 0,
    hx: { T: MC.BOILER.ambient }, group: { T: MC.BOILER.ambient }, brewOutC: MC.BOILER.ambient, inletC: MC.BOILER.ambient,
    stepHyd(dt, puckQ) { return stepHyd(this, dt, puckQ); },
    step(dt) { return stepBoiler(this, dt); },
  };
}
const opvFlow = (m, P) => (m.jam.opv || P <= m.opvSet ? 0 : MC.OPV.k * (P - m.opvSet));
// what flows into the group at group pressure Pg: through the gicleur from the pump (brew), from the small head (pre),
// or nothing (rest). Returns the pump's own pressure and flows too.
function hydraulics(m, Pg) {
  if (m.lever === "rest") return { Qin: 0, Qpump: 0, Qopv: 0, Ppump: 0 };
  if (m.lever === "pre") { const Qin = Math.max(0, MC.PRE.head - Pg) / MC.PRE.R; return { Qin, Qpump: 0, Qopv: 0, Ppump: 0 }; }
  const dry = m.tankMl <= 0;
  const net = (Q) => { const Pp = Pg + MC.GIC * Q * Q; return (dry ? 0 : pumpFlow(m.pump, Pp)) - opvFlow(m, Pp) - Q; };
  let lo = 0, hi = 40;
  if (net(0) <= 0) return { Qin: 0, Qpump: dry ? 0 : pumpFlow(m.pump, Pg), Qopv: opvFlow(m, Pg), Ppump: Pg };
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (net(mid) > 0) lo = mid; else hi = mid; }
  const Q = lo, Pp = Pg + MC.GIC * Q * Q;
  return { Qin: Q, Qpump: dry ? 0 : pumpFlow(m.pump, Pp), Qopv: opvFlow(m, Pp), Ppump: Pp };
}
// the steady group pressure for a puck that passes puckQ(P) ml/s at P bar
function solveHydraulics(m, puckQ) {
  let lo = 0, hi = 16;
  const f = (P) => hydraulics(m, P).Qin - puckQ(P);
  if (f(0) <= 0) { const h = hydraulics(m, 0); return { Pbar: 0, Qpuck: puckQ(0), Qopv: h.Qopv, Qpump: h.Qpump, Ppump: h.Ppump }; }
  if (f(hi) > 0) lo = hi;
  else for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
  const h = hydraulics(m, lo);
  return { Pbar: lo, Qpuck: puckQ(lo), Qopv: h.Qopv, Qpump: h.Qpump, Ppump: h.Ppump };
}
// one step of the group: the expansion chamber fills or empties by what comes in less what the puck passes; at rest
// the relief valve vents it to the drip tray (unless jammed)
function stepHyd(m, dt, puckQ) {
  const h = hydraulics(m, m.groupP), Qp = puckQ(m.groupP), vent = m.lever === "rest" && !m.jam.vent ? m.groupP / MC.VENT.R : 0;
  const C = MC.CHAMBER.mlPerBar, dP = ((h.Qin - Qp - vent) / C) * dt;
  // never step past where the flows balance (stiff when the puck is open)
  m.groupP = Math.max(0, m.groupP + dP);
  if (m.lever !== "rest") { const s = solveHydraulics(m, puckQ); if ((dP > 0 && m.groupP > s.Pbar) || (dP < 0 && m.groupP < s.Pbar)) m.groupP = s.Pbar; }
  else if (vent && m.groupP < 1e-4) m.groupP = 0;
  m.flow = { Qin: h.Qin, Qpump: h.Qpump, Qopv: h.Qopv, Ppump: h.Ppump, Qpuck: puckQ(m.groupP), Qvent: vent };
  if (h.Qpump > 0) m.tankMl = Math.max(0, m.tankMl - (h.Qpump - h.Qopv) * dt);
  return m.flow;
}

// one step of the boiler: the element (switched by the pressure switch unless it is jammed, cut by the safety
// thermostat unless that is bridged) heats the water through the element sheath; heat leaves to the room, to whatever
// draws on the boiler (the heat exchanger and group, boilerLoadW) and as steam (the wand, the safety valve), which
// boils water off. Pressure is the saturation pressure of the water's temperature. Autofill tops it up from the tank.
// how much scale has blocked: a share of the shower screen's holes (made up: none new, half after two years, 70 % at most)
const scaleScreenBlock = (months) => Math.min(0.7, Math.max(0, months) / 48);
const hxUA = (m) => MC.HX.UA / (1 + Math.max(0, m.scaleMonths) / 24);
// the heat exchanger, the thermosiphon and the group, for brew water flowing at Qml ml/s
function stepHeat(m, dt) {
  const X = MC.HX, b = m.boiler, h = m.hx, g = m.group, amb = MC.BOILER.ambient;
  const Q = m.lever === "rest" ? 0 : Math.max(0, m.flow.Qin || 0), mcp = (Q / 1000) * cpw(h.T) * 1000;
  const Qb = hxUA(m) * (b.T - h.T), Qts = X.UAts * (h.T - g.T), Qgl = X.UAg * (g.T - amb);
  const out = g.T + (h.T - g.T) * Math.exp(-X.UAgw / Math.max(1e-9, mcp));
  const Ch = (X.ml / 1000) * cpw(h.T) * 1000, Cg = X.groupKg * 380;
  h.T += ((Qb - Qts + mcp * (m.inletC - h.T)) / Ch) * dt;
  g.T += ((Qts - Qgl + mcp * (h.T - out)) / Cg) * dt;
  m.brewOutC = Q > 0 ? out : g.T;
  m.boilerLoadW = Qb;
}
function stepBoiler(m, dt) {
  stepHeat(m, dt);
  const B = MC.BOILER, b = m.boiler;
  if (b.burst) { b.Pbarg = 0; b.steamKgps = 0; b.on = false; return b; }
  const Pnow = Math.max(0, gauge(psatMPa(b.T)));
  if (m.jam.pstat) b.on = true; else if (Pnow < B.pstat[0]) b.on = true; else if (Pnow > B.pstat[1]) b.on = false;
  const heat = b.on && !b.cutout && !b.elementBroken ? B.W : 0;
  const waterL = b.waterKg / (rhof(b.T) / 1000);
  b.exposed = waterL < B.exposedBelowL;
  const G = b.exposed ? B.hDry : B.hWater * Math.min(1, waterL / B.exposedBelowL + 0.2);
  b.elementC += ((heat - G * (b.elementC - b.T)) / B.elemJperK) * dt;
  if (!m.jam.cutout && b.elementC >= B.cutoutC) b.cutout = true;
  if (b.elementC >= B.failC) b.elementBroken = true;
  // steam out: the wand when open, the safety valve when it has lifted (it reseats lower)
  let mdot = 0;
  if (Pnow > 0) {
    if (m.steamOpen) mdot += B.wandKgPerBarS * Pnow;
    if (!m.jam.safety) { if (Pnow >= B.safety) b.safetyOpen = true; else if (Pnow <= B.reseat) b.safetyOpen = false; } else b.safetyOpen = false;
    if (b.safetyOpen) mdot += B.svKgPerBarS * Math.max(0, Pnow - B.reseat);
  } else b.safetyOpen = false;
  mdot = Math.min(mdot, b.waterKg / dt);
  b.steamKgps = mdot;
  const hfg = (hg(b.T) - hf(b.T)) * 1000;
  // autofill from the tank with the pump, cold water mixed in
  let fillKg = 0;
  b.refilling = false;
  if (waterL < B.fillL - 0.03 && m.lever === "rest" && m.tankMl > 0) {
    const ml = Math.min(m.tankMl, pumpFlow(m.pump, Pnow) * dt);
    fillKg = ml / 1000; m.tankMl -= ml; b.refilling = ml > 0;
  }
  const C = b.waterKg * cpw(b.T) * 1000 + B.cuKg * 385;
  const Q = G * (b.elementC - b.T) - B.lossWperK * (b.T - B.ambient) - m.boilerLoadW - mdot * hfg + fillKg / dt * cpw(b.T) * 1000 * (B.ambient - b.T);
  b.T += (Q / (C + fillKg * cpw(b.T) * 1000)) * dt;
  b.waterKg = Math.max(0, b.waterKg - mdot * dt + fillKg);
  b.Pbarg = Math.max(0, gauge(psatMPa(b.T)));
  if (b.Pbarg >= B.burst) {
    // the vessel lets go: the superheated water flashes; the energy is what it gives up falling to 100 °C
    b.burst = true; b.burstAt = b.Pbarg; b.burstKg = b.waterKg; m.burstJ = b.waterKg * (hf(b.T) - hf(100)) * 1000;
    b.waterKg = 0; b.T = 100; b.Pbarg = 0; b.on = false;
  }
  return b;
}
