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
    stepHyd(dt, puckQ) { return stepHyd(this, dt, puckQ); },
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
