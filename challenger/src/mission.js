// ===================== the mission: the joint, the climb, the cold and the wind =====================
// The right booster's aft joint sat colder than the air: the morning was 36 °F (2.2 °C) at launch, and the commission's
// thermal work put that joint near 28 °F (here: air less a fitted 8 °F; with the joint heaters fitted, 75 °F).
// If gas gets past both O-rings, smoke comes out of the joint (from 0.678 s on the real morning). Burnt propellant
// (aluminium oxide) can glaze the gap shut while it is narrow enough; on the real morning the smoke stopped by 2.733 s.
// The wind shear from 37 to 64 s bent the booster and the joint opened past what the glaze could hold: a flame from
// 58.788 s, playing on the external tank from about 60 s, and the tank failed at 73.124 s.
// Fitted to that timeline: the joint's offset below the air, the smoke delay, how wide a gap the glaze can bridge, how
// much flex breaks it, and how fast the flame eats into the tank. Made up: that a wider gap burns through faster in the
// same proportion (the pad case, which never happened).
const MS = {
  dt: 0.02, offsetF: 8, smokeDelay: 0.438, plugAfter: 2.055, plugGap: 0.025,
  shear: [37, 62, 64], flexMax: 0.01, plugHold: 0.008715, // in: the flex at the shear's peak, and what the glaze holds
  // the shear layer by height (where the real flight met it: 4.1 km at 37 s, strongest at 10.4 km at 62 s, through by
  // 11.0 km at 64 s), and the bending scaled by the air load (fitted so the real flight's glaze still cracks at 58.8 s)
  shearAlt: [4058, 10428, 11032], qRef: 32300,
  burn: 14.34, gapRef: 0.0195, padAlt: 1000,
  qLimit: 48000, // Pa: made up, the stack breaks up above this air load (the real flights peaked near 32 kPa)
};
const toF = (c) => (c * 9) / 5 + 32;
// the wind shear's bending of the booster, 0 to 1 (rises from 37 s to its peak at 62 s, gone by 64 s)
function shearShape(t) { const [a, p, b] = MS.shear; return t < a || t > b ? 0 : t <= p ? (t - a) / (p - a) : (b - t) / (b - p); }
function shearAt(h) { const [a, p, b] = MS.shearAlt; return h < a || h > b ? 0 : h <= p ? (h - a) / (p - a) : (b - h) / (b - p); }
function makeMission(opts) {
  const o = Object.assign({ airC: 15, shear: 1, heaters: false, capture: false, third: false, srbThrust: 1, srbFuel: 1, tankFuel: 1, payload: FL.payload, engineOut: null }, opts || {});
  const jointF = o.heaters ? 75 : toF(o.airC) - MS.offsetF;
  const m = { o, jointF, t: 0, joint: makeJoint({ jointF, capture: o.capture, third: o.third, pressure: o.srbThrust }), flight: makeFlight({ srbThrust: o.srbThrust, srbFuel: o.srbFuel, tankFuel: o.tankFuel, payload: o.payload, engineOut: o.engineOut }),
    plug: "none", leakAt: null, smokeFrom: null, smokeTo: null, flameAt: null, burn: 0, burnTime: MS.burn, outcome: null, failAt: null, failAlt: null, failMach: null, events: [], last: null };
  const ev = (kind) => m.events.push({ t: Math.round(m.t * 1000) / 1000, kind });
  m.flex = () => (o.capture || !m.last ? 0 : o.shear * shearAt(m.last.alt) * (m.last.q / MS.qRef) * MS.flexMax);
  m.openGap = () => Math.max(0, m.joint.gap - springback(jointF, m.t));
  m.smoking = () => m.smokeFrom !== null && m.t >= m.smokeFrom && m.plug === "none" && m.flameAt === null;
  m.step = (dt) => {
    if (m.outcome === "flight" || m.outcome === "pad" || m.outcome === "maxq") { m.t += dt; return m; }
    m.t += dt;
    const was = m.was || { left: false, boosters: true, engines: m.flight.engines };
    const fs = m.flight.step(dt); m.last = fs;
    if (m.outcome === "short") return m; // the empty stack coasting down: only the flight goes on
    if (!was.left && m.flight.left) ev("lift");
    if (was.boosters && !m.flight.boosters) ev(m.flight.dropAt !== null ? "drop" : "sep");
    if (was.engines > m.flight.engines) ev("engine-out");
    m.was = { left: m.flight.left, boosters: m.flight.boosters, engines: m.flight.engines };
    if (m.t <= 2 * JT.pRise || m.flameAt === null) m.joint.step(dt, 0); else m.joint.t += dt;
    if (m.joint.leak > 0 && m.leakAt === null) { m.leakAt = m.t; m.smokeFrom = m.t + MS.smokeDelay; }
    if (m.smokeFrom !== null && m.plug === "none" && m.flameAt === null && m.t >= m.smokeFrom) {
      if (m.events.every((e) => e.kind !== "smoke")) ev("smoke");
      if (m.t >= m.smokeFrom + MS.plugAfter) {
        m.smokeTo = m.t;
        if (m.openGap() <= MS.plugGap) { m.plug = "sealed"; ev("sealed"); }
        else { m.flameAt = m.t; m.burnTime = MS.burn * Math.min(1, MS.gapRef / m.openGap()); ev("flame"); }
      }
    }
    if (m.plug === "sealed" && m.flex() >= MS.plugHold) { m.plug = "broken"; m.flameAt = m.t; ev("flame"); }
    if (m.flameAt !== null && m.outcome === null) {
      m.burn = Math.min(1, (m.t - m.flameAt) / m.burnTime);
      if (m.burn >= 1) { m.failAt = m.t; m.failAlt = fs.alt; m.failMach = fs.mach; m.outcome = fs.alt < MS.padAlt ? "pad" : "flight"; ev(m.outcome); }
    }
    if (m.outcome === null && fs.q > MS.qLimit) { m.failAt = m.t; m.failAlt = fs.alt; m.failMach = fs.mach; m.outcome = "maxq"; ev("maxq"); }
    if (m.outcome === null && fs.phase === "coast") { m.failAt = m.t; m.failAlt = fs.alt; m.failMach = fs.mach; m.outcome = "short"; ev("dry"); }
    if (m.outcome === null && fs.phase === "orbit") { m.outcome = "orbit"; ev("orbit"); }
    return m;
  };
  return m;
}
function runMission(opts) {
  const m = makeMission(opts), r = (x, n) => (x === null ? null : Math.round(x * 10 ** n) / 10 ** n);
  for (let i = 0; i < 700 / MS.dt && m.outcome === null; i++) m.step(MS.dt);
  return { outcome: m.outcome, jointF: r(m.jointF, 1), smokeFrom: r(m.smokeFrom, 3), smokeTo: r(m.smokeTo, 3), flameAt: r(m.flameAt, 3), failAt: r(m.failAt, 3), failAlt: r(m.failAlt, 0), failMach: r(m.failMach, 2), orbitAt: m.outcome === "orbit" ? r(m.t, 1) : null };
}
