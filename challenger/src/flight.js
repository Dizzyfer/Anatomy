// ===================== the climb: the stack from the pad to orbit =====================
// A point mass flying in the plane of its track over a round Earth. Real numbers (ESA, Shuttle technical facts): liftoff
// about 2,000 t; each booster 12.5 MN at liftoff, burning 124 s and dropping about 45 km up; three main engines,
// 1.752 MN each at sea level at 104 % power, about 480 s on the tank's 730 t of propellant; tank 756 t full, orbiter
// about 110 t. Fitted (to the checks in the tests: Mach 1.92 at 14 km at 73 s, separation near 124 s and 45 km, cutoff
// near 8.5 min in orbit): the booster thrust curve's shape, the main engines' throttle-down through the high-drag stretch,
// the drag area and the pitch program. The 1976 standard atmosphere, simplified.
const FL = {
  g0: 9.80665, mu: 3.986004418e14, RE: 6.371e6, spin: 409, // m/s: the ground at the launch site moving east
  srb: { n: 2, gross: 590e3, prop: 503e3, F0: 12.5e6, burn: 124, Ae: 11.4, // m2: the nozzle exit (3.8 m across), so thrust grows as the air thins
    curve: [[0, 1.0], [8, 1.02], [20, 0.98], [45, 0.74], [60, 0.7], [80, 0.76], [100, 0.7], [110, 0.5], [118, 0.22], [124, 0]] },
  ssme: { n: 3, Fsl: 1.752e6, Fvac: 2.09e6, isp: 452.3, min: 0.625 / 1.04,
    throttle: [[0, 1], [22, 1], [28, 0.625 / 1.04], [52, 0.625 / 1.04], [60, 1]] },
  tank: { gross: 756e3, prop: 729.5e3 }, orbiter: 110e3, gMax: 3, guide: { h: 120e3, k1: 0.05, k2: 0.02 },
  CdA: 20, cd: [[0, 0.5], [0.8, 0.55], [1.05, 0.95], [1.4, 0.8], [2, 0.6], [3, 0.45], [6, 0.35]],
  pitch: [[0, 0], [8, 0], [20, 8], [40, 27], [60, 40], [75, 42], [90, 39], [110, 39], [124, 40]],
  // the same program by speed through the air (the shuttle's first stage steered by a pitch-against-relative-velocity
  // table), read off the nominal run, so a heavier or punchier stack still pitches over at the right speed
  pitchV: [[0, 0], [44, 0], [122, 8], [248, 27], [400, 40], [589, 42], [830, 39], [1184, 39], [1311, 40]],
  payload: 22, // t: about what the real flight carried, inside the orbiter's 110 t
};
const lerpT = (tab, x) => { if (x <= tab[0][0]) return tab[0][1]; for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); } return tab[tab.length - 1][1]; };
function atmos(h) {
  h = Math.max(0, h); let T, p;
  if (h < 11000) { T = 288.15 - 0.0065 * h; p = 101325 * Math.pow(T / 288.15, 5.2559); }
  else if (h < 20000) { T = 216.65; p = 22632 * Math.exp(-(h - 11000) / 6341.6); }
  else if (h < 47000) { T = 216.65 + 0.001 * (h - 20000) + (h > 32000 ? 0.0018 * (h - 32000) : 0); p = 5474.9 * Math.exp(-(h - 20000) / 6900); }
  else { T = 270.65 - 0.002 * Math.min(h - 47000, 40000); p = 110.9 * Math.exp(-(h - 47000) / 7500); }
  return { rho: p / (287.05 * T), a: Math.sqrt(1.4 * 287.05 * T), p };
}
const SRB_FRAC_INT = (() => { let s = 0; for (let t = 0; t < FL.srb.burn; t += 0.01) s += lerpT(FL.srb.curve, t) * 0.01; return s; })();
// o: srbThrust and srbFuel (fractions of the real boosters'), tankFuel, payload (t), engineOut (s, or null).
// Live: f.throttleCap (fraction of 104 %), f.dropBoosters().
function makeFlight(o) {
  o = Object.assign({ srbThrust: 1, srbFuel: 1, tankFuel: 1, payload: FL.payload, engineOut: null }, o || {});
  const srbProp0 = FL.srb.prop * o.srbFuel, tankProp0 = FL.tank.prop * o.tankFuel;
  const f = { o, t: 0, x: 0, y: FL.RE, vx: FL.spin, vy: 0, phase: "pad", srbProp: srbProp0, tankProp: tankProp0, boosters: true, throttleCap: 1,
    srbBurn: (FL.srb.burn * o.srbFuel) / o.srbThrust, left: false, stuck: false, dryAt: null, dropAt: null, maxQ: 0, engines: FL.ssme.n };
  const mass = () => FL.orbiter + (o.payload - FL.payload) * 1000 + FL.tank.gross - FL.tank.prop + f.tankProp + (f.boosters ? FL.srb.n * (FL.srb.gross - FL.srb.prop + f.srbProp) : 0);
  Object.defineProperty(f, "mass", { get: mass });
  // the boosters' thrust curve, stretched in time by how much propellant there is and how hard it burns
  const srbFr = (t) => lerpT(FL.srb.curve, (t * FL.srb.burn) / f.srbBurn);
  const srbThrust = (t) => { if (!f.boosters || t >= f.srbBurn) return 0; const fr = srbFr(t); return fr > 0 ? FL.srb.n * (FL.srb.F0 * o.srbThrust * fr + (101325 - atmos(f.alt || 0).p) * FL.srb.Ae * Math.min(1, fr / 0.5)) : 0; };
  const ssmeThrust = (thr, p) => f.engines * thr * (FL.ssme.Fvac - ((FL.ssme.Fvac - FL.ssme.Fsl) * p) / 101325);
  f.thrust = (t) => srbThrust(t) + ssmeThrust(Math.min(1, f.throttleCap), atmos(f.alt || 0).p);
  f.dropBoosters = () => { if (f.boosters && f.left) { f.boosters = false; f.dropAt = f.t; if (f.phase === "boosters") f.phase = "core"; } };
  f.state = () => {
    const r = Math.hypot(f.x, f.y), alt = r - FL.RE, ux = f.x / r, uy = f.y / r;
    // the air turns with the Earth: speed through the air is the speed less the ground's
    const ax = f.vx - FL.spin * uy * (r / FL.RE), ay = f.vy + FL.spin * ux * (r / FL.RE), va = Math.hypot(ax, ay), at = atmos(alt);
    return { t: f.t, alt, x: (Math.atan2(f.x, f.y) - (FL.spin / FL.RE) * f.t) * FL.RE, v: Math.hypot(f.vx, f.vy), vAir: va, mach: va / at.a, q: 0.5 * at.rho * va * va, phase: f.phase, mass: mass(), r, ux, uy, ax, ay, at };
  };
  f.step = (dt) => {
    if (f.phase === "pad") f.phase = "boosters";
    if (o.engineOut !== null && f.t >= o.engineOut) f.engines = FL.ssme.n - 1;
    const s = f.state(); f.alt = s.alt; if (s.q > f.maxQ) f.maxQ = s.q;
    let Fx = 0, Fy = 0, m = mass(), th = f.th || 0;
    if (f.phase === "boosters" || f.phase === "core") {
      // with the boosters: thrust along the pitch program, measured from the local vertical towards downrange. After
      // them: steer for the target height, putting just enough thrust upwards to hold the climb the height error asks for
      // and the rest into speed (a simple stand-in for the real closed-loop guidance)
      const ex = s.uy, ey = -s.ux; th = (lerpT(FL.pitchV, s.vAir) * Math.PI) / 180;
      if (!f.boosters) {
        const vr = f.vx * s.ux + f.vy * s.uy, vh = f.vx * ex + f.vy * ey, gEff = FL.mu / (s.r * s.r) - (vh * vh) / s.r;
        const aUp = gEff + FL.guide.k1 * (FL.guide.h - s.alt) / 1000 - FL.guide.k2 * vr;
        const aT = (srbThrust(f.t) + ssmeThrust(lerpT(FL.ssme.throttle, f.t), s.at.p)) / m;
        th = Math.acos(Math.max(-0.2, Math.min(1, aUp / Math.max(1e-6, aT))));
      }
      const dx = Math.cos(th) * s.ux + Math.sin(th) * ex, dy = Math.cos(th) * s.uy + Math.sin(th) * ey;
      let thr = Math.min(lerpT(FL.ssme.throttle, f.t), f.throttleCap);
      const Fs = srbThrust(f.t);
      const Fe0 = ssmeThrust(1, s.at.p); if (!f.boosters) thr = Math.max(Math.min(FL.ssme.min, f.throttleCap), Math.min(f.throttleCap, (FL.gMax * FL.g0 * m) / Fe0));
      const Fe = f.tankProp > 0 ? ssmeThrust(thr, s.at.p) : 0, F = Fs + Fe;
      Fx += F * dx; Fy += F * dy;
      // burn the propellant
      if (f.boosters) f.srbProp = Math.max(0, f.srbProp - (srbProp0 * srbFr(f.t) * (FL.srb.burn / f.srbBurn) * dt) / SRB_FRAC_INT);
      if (Fe > 0) f.tankProp = Math.max(0, f.tankProp - (f.engines * thr * FL.ssme.Fvac * dt) / (FL.g0 * FL.ssme.isp));
      // drag against the air-relative velocity
      if (s.vAir > 0.1) { const D = s.q * FL.CdA * lerpT(FL.cd, s.mach); Fx -= (D * s.ax) / s.vAir; Fy -= (D * s.ay) / s.vAir; }
    } else if (f.phase === "coast" && !f.down && s.vAir > 0.1) { const D = s.q * FL.CdA * lerpT(FL.cd, s.mach); Fx -= (D * s.ax) / s.vAir; Fy -= (D * s.ay) / s.vAir; }
    f.th = th; // the pitch from the local vertical (rad), for drawing
    const g = FL.mu / (s.r * s.r);
    m = mass();
    f.vx += (Fx / m - g * s.ux) * dt; f.vy += (Fy / m - g * s.uy) * dt;
    f.x += f.vx * dt; f.y += f.vy * dt; f.t += dt;
    // held on the pad until thrust beats weight (the hold-down posts are let go at ignition; the ground holds it up)
    // the pad turns with the Earth: while held there the stack rides round with it
    if (!f.left) { if (Math.hypot(f.x, f.y) - FL.RE < 0) { const a = (FL.spin / FL.RE) * f.t; f.x = FL.RE * Math.sin(a); f.y = FL.RE * Math.cos(a); f.vx = FL.spin * Math.cos(a); f.vy = -FL.spin * Math.sin(a); } else if (Math.hypot(f.x, f.y) - FL.RE > 1) { f.left = true; f.liftAt = f.t; } }
    if (f.boosters && f.t >= f.srbBurn) { f.boosters = false; if (f.left) f.phase = "core"; else { f.stuck = true; f.phase = "stuck"; } }
    if (f.phase === "core") {
      const s2 = f.state(), vc = Math.sqrt(FL.mu / s2.r), radial = (f.vx * s2.ux + f.vy * s2.uy);
      if (s2.v >= vc && Math.abs(radial) < 60) f.phase = "orbit";
      else if (f.tankProp <= 0) { f.phase = "coast"; f.dryAt = f.t; }
    }
    // coasting back down: stop at the ground (or the sea)
    if (f.phase === "coast" && Math.hypot(f.x, f.y) - FL.RE < 0) { const r = Math.hypot(f.x, f.y); f.x *= FL.RE / r; f.y *= FL.RE / r; f.vx = 0; f.vy = 0; f.down = true; }
    return f.state();
  };
  return f;
}
