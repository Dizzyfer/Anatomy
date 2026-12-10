// ===================== one shot: the machine and the puck together, lever to cup =====================
// The group pressure comes from the machine with the puck's own conductance as its load; the puck then takes that
// pressure and the water's temperature and says what came out. Cup mass is water plus dissolved coffee; TDS is the
// share of the cup that is dissolved coffee; extraction (EY) is the dissolved coffee as a share of the dry dose.
// The taste call is the usual rule of thumb (labelled as such on the page): under 18 % sour, 18 to 22 % balanced,
// over 22 % bitter. A channel is flagged on its own: in this model it barely changes the cup's extraction, so the page
// says "channelled" rather than claiming a taste for it.
const SHOT = { preS: 5, maxS: 60, channelAt: 1.5, dt: 0.025 }; // dt: the fixed physics step, page and tests alike
const tasteOf = (ey) => (ey < 18 ? "sour" : ey > 22 ? "bitter" : "balanced");
// Parts are locked while the lever is up (a real group will not let the portafilter go under pressure, and nobody
// swaps a pump mid-shot). With the lever down the relief valve vents the group; if it is jammed the pressure stays,
// and pulling the portafilter lets the expansion chamber's stored energy (half C P squared) out as a spray of wet
// grounds: the sneeze.
const PUCK_PARTS = ["doseG", "grindUm", "tiltMm", "distribution", "basket", "screen", "scaleMonths"];
function makeShot(m, p0, opts) {
  const o = Object.assign({ targetG: 36, preS: SHOT.preS, maxS: SHOT.maxS, auto: false }, opts || {});
  const s = { m, p: p0, o, t: 0, waterG: 0, solG: 0, peakBar: 0, firstDropS: null, chRatio: 1, chAt: 0, done: false, sneeze: null, portafilterIn: true };
  s.reset = () => { Object.assign(s, { t: 0, waterG: 0, solG: 0, peakBar: 0, firstDropS: null, chRatio: 1, chAt: 0, done: false }); };
  s.setPart = (kind, value) => {
    if (m.lever !== "rest") return false;
    if (PUCK_PARTS.includes(kind)) { s.p = makePuck(Object.assign({}, s.p.o, { [kind]: value })); s.reset(); }
    else if (kind === "pump") m.pump = value; else if (kind === "opvSet") m.opvSet = value; else return false;
    return true;
  };
  s.pullPortafilter = () => {
    if (m.lever !== "rest") return { ok: false, sneeze: null };
    const P = m.groupP, J = 0.5 * (MC.CHAMBER.mlPerBar * 1e-6 / 1e5) * Math.pow(P * 1e5, 2);
    s.sneeze = P > 0.5 ? { J, bar: P, grams: Math.min(s.p.o.doseG, 2 + P) } : null;
    m.groupP = 0; s.portafilterIn = false;
    return { ok: true, sneeze: s.sneeze };
  };
  s.cupG = () => s.waterG + s.solG;
  s.step = (dt) => {
    if (s.done) { m.stepHyd(dt, (P) => (s.portafilterIn ? s.p.flowAt(P) : 20 * P)); m.step(dt); return s; }
    if (o.auto) m.lever = s.t < o.preS ? "pre" : "brew";
    const p = s.p;
    m.stepHyd(dt, (P) => (s.portafilterIn ? p.flowAt(P) : 20 * P));
    const r = p.step(dt, m.groupP, m.brewOutC);
    m.step(dt);
    s.t += dt;
    s.waterG += r.Qml * dt; s.solG += r.solublesOutG; s.lastTds = r.tdsOut;
    s.peakBar = Math.max(s.peakBar, m.groupP);
    if (r.Qml > 0 && s.firstDropS === null) s.firstDropS = s.t;
    if (s.firstDropS !== null) { const c = p.channel(); if (c.ratio > s.chRatio) { s.chRatio = c.ratio; s.chAt = c.at; } }
    if (o.auto && (s.cupG() >= o.targetG || s.t >= o.maxS)) { s.done = true; m.lever = "rest"; }
    return s;
  };
  Object.defineProperty(s, "result", { get() {
    const p = s.p, cup = s.cupG(), ey = (100 * s.solG) / p.o.doseG, r2 = (x, n) => Math.round(x * 10 ** n) / 10 ** n;
    return { timeS: r2(s.t, 1), yieldG: r2(cup, 1), ratio: r2(cup / p.o.doseG, 2), tdsPct: r2(cup > 0 ? (100 * s.solG) / cup : 0, 2), eyPct: r2(ey, 1),
      taste: tasteOf(ey), channel: s.chRatio > SHOT.channelAt, channelRatio: r2(s.chRatio, 2), channelAt: s.chAt, peakBar: r2(s.peakBar, 2),
      firstDropS: s.firstDropS === null ? null : r2(s.firstDropS, 1) };
  } });
  return s;
}
// a machine switched on and left to settle (the gallery's machines start ready), then the usual cooling flush
function readyMachine(opts, idleS, flushS) {
  const m = makeMachine(opts);
  for (let t = 0; t < (idleS === undefined ? 2400 : idleS); t += 0.1) m.step(0.1);
  if (flushS) {
    const open = (P) => 3 * P; // an empty portafilter, near enough
    m.lever = "brew"; for (let t = 0; t < flushS; t += 0.01) { m.stepHyd(0.01, open); m.step(0.01); }
    m.lever = "rest"; for (let t = 0; t < 10; t += 0.05) { m.stepHyd(0.05, () => 0); m.step(0.05); }
  }
  return m;
}
