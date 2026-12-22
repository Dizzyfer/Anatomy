// ===================== the run: getting to the test, the test, the button, and how it ends =====================
// The clock is seconds from 01:23:04, when the test started. The hours before it are stepped through as a string of steady
// states with the published power history, which is what leaves the xenon and the rods where they are at the start.
const NT = { dt: 0.005, fail: 963, button: 36, sub: 4, wTest: 1.18 }; // 963 J/g is 230 calories a gram: fuel that hot shatters
const HIST = [[0, 3200], [2.7, 1600], [22.07, 1600], [22.98, 720], [23.37, 500], [23.4, 30], [23.6, 60], [23.9, 200], [24.3, 200]]; // hours after 01:06 on the 25th, MW of heat
const PLANNED = [[0, 3200], [2.7, 1600], [12.0, 1600], [13.0, 700], [13.3, 700]]; // the plan: straight down to 700 MW and test that afternoon
const histAt = (H, t) => { for (let i = 1; i < H.length; i++) if (t <= H[i][0]) { const a = H[i - 1], b = H[i]; return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]); } return H[H.length - 1][1]; };
const clockAt = (h) => { const m = Math.round(66 + h * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
// the hours before, for a core: returns the margin along the way. The core is left at the last power, critical, regulators holding
function bringDown(S, plan) {
  const H = plan === "planned" ? PLANNED : HIST, end = H[H.length - 1][0], log = [], n = Math.round(end / 0.2), dh = end / n;
  for (let k = 0; k <= n; k++) {
    const t = k * dh, p = histAt(H, t), late = p < 250 && t > 23.8;
    S.flow = late ? NT.wTest : 1; S.hin = HSAT.hf - (late ? NT.sub : t > 22.1 && plan !== "planned" ? 30 : (78 * p) / 3200 + 10);
    const ok = S.balance(p / S.T.P0) >= 0; log.push({ h: t, mw: p, orm: S.orm(), xe: S.X.reduce((a, b) => a + b, 0) / S.T.NZ, ok }); if (!ok) break;
    if (k < n) S.xeStep(dh * 3600);
  }
  return log;
}
const TESTDEF = { kind: "rbmk", plan: "night", core: "1986", rods: "1986", fast: false, button: true, safety: false };
function makeNight(o) {
  o = Object.assign({}, TESTDEF, o || {});
  const pwr = o.kind === "pwr", fixedCore = o.core === "after", S = makeCore(o.kind, pwr ? {} : { void: fixedCore ? 0.7 : 4.7, rodFix: o.rods === "after", fast: o.fast, scramT: o.rods === "after" ? 12 : null });
  const N = { o, S, t: 0, started: false, hold: true, set: 1, coastAt: null, coast: 0, tau: 100, tripAt: null, events: [], outcome: null, failAt: null, log: [], peak: 0, F0: 1, button: null, frac: 0 };
  if (!pwr && o.plan !== "full") N.log = bringDown(S, o.plan);
  N.set = S.P; N.F0 = S.flow; S.t = 0;
  N.ev = (kind) => N.events.push({ t: +N.t.toFixed(2), kind });
  N.stuck = N.log.length > 0 && !N.log[N.log.length - 1].ok;
  // half the pumps run on the coasting turbine from the moment its steam is shut off: that was the test
  N.test = () => { if (N.started) return; N.started = true; N.t = 0; S.t = 0; N.coastAt = 0; N.coast = 4; N.tau = 100; N.ev("test"); };
  N.tripPumps = () => { N.coastAt = N.t; N.coast = 8; N.tau = 12; N.ev("pumps"); };
  N.press = (auto) => { if (S.scramAt !== null) return; S.scram(); N.button = N.t; N.hold = false; N.ev(auto ? "auto" : "button"); };
  N.mw = () => S.P * S.T.P0;
  N.step = (dt) => {
    if (N.outcome === "lost") { N.t += dt; return N; }
    N.t += dt;
    if (N.coastAt !== null) S.flow = N.F0 * (1 - N.coast / 8 + (N.coast / 8) * Math.max(0.05, 1 / (1 + (N.t - N.coastAt) / N.tau)));
    if (N.started && o.button && S.scramAt === null && N.t >= NT.button) N.press(false);
    if (o.safety && S.scramAt === null && (S.P > N.set * 1.15 + 0.01 || S.flow < 0.8 * N.F0)) N.press(true);
    // the automatic regulator nudges rods to hold the power it was set to, two rods' worth a second at most
    if (N.hold && S.scramAt === null) S.nin = cclamp(S.nin + cclamp((S.P / N.set - 1) * 60, -2, 2) * dt, 0, S.T.rods);
    S.moveRods(dt); S.step(dt); N.peak = Math.max(N.peak, S.P);
    if (!N.sur && S.P > 1.65 * N.set && S.P > 0.02) { N.sur = true; N.ev("surge"); }
    if (S.enth() > NT.fail) { N.outcome = pwr ? "fuel" : "lost"; N.failAt = N.t; N.ev("lost"); }
    else if (!N.outcome && S.scramAt !== null && S.inD >= 1 && S.P < 0.03) { N.outcome = "shut"; N.ev("shut"); }
    return N;
  };
  return N;
}
// ---------- a meltdown, for the PWR: no pumps, no emergency cooling, nothing but the heat the fission products go on making ----------
// Way and Wigner's rule for that heat; the water it has to boil off first; then bare fuel heating itself to melting.
const DRY = { warp: 900, water: 250e3, boil: 1800, core: 45, melt: 2800, latent: 60e3 }; // time x900; kg; kJ to heat and boil a kg; MJ per degree; degC; MJ to melt it all
function makeDry(S) {
  const d = { s: 0, water: 1, T: 330, melt: 0, bar: 1, h2: 0, burn: false, mw: 0 };
  d.step = (dt) => {
    const h = dt * DRY.warp; d.s += h; d.mw = 0.0622 * S.T.P0 * (Math.pow(d.s + 10, -0.2) - Math.pow(d.s + 10 + 3e7, -0.2)); const e = d.mw * h; // MJ
    if (d.water > 0) { d.water = Math.max(0, d.water - (e * 1000) / (DRY.water * DRY.boil)); d.bar += (1 + 2.2 * (1 - d.water) - d.bar) * Math.min(1, h / 600); }
    if (d.water < 0.45 && d.T < DRY.melt) d.T += (e / DRY.core) * (1 - d.water / 0.45); else if (d.T >= DRY.melt) d.melt = Math.min(1, d.melt + e / DRY.latent / 1.6);
    if (d.T > 1200) d.h2 = Math.min(1, d.h2 + h / 3600); if (d.h2 > 0.7 && !d.burn) { d.burn = true; d.bar += 1.1; } return d;
  };
  return d;
}
