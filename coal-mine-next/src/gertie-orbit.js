// Fig 38 Coal mine v2: Gertie to orbit and back (Task 7). Plain script (no imports, no exports): the page inlines it after
// gertie.js and the tests load it with new Function.
//
// Supercow. The only made-up part. Everything before her launch is the solver's: she is launched when the blast's wind at
// her (the dynamic pressure 0.5 rho u^2 in her blast cell) reaches GFLY.launchQ, or when a detonation reaches her; short of
// that she braces when the blast's pressure front gets to her. From the launch on it is made up: she goes up the winding
// shaft and out of the collar at GFLY.v0 (orbit needs about 7.8 km/s; the blast gives her about 100 m/s at most), round a
// two-body arc over the planet (gravity from Earth's mass alone: no air on the way up, because she is a supercow), back
// into the air, which she does feel on the way down (her own drag area in an exponential atmosphere: the glow is that
// heating), then the tiny parachute from Fig 37, and down beside the headframe. Her hat does not make it.
//
// makeOrbit(o): { launch(t, v0, how), step(dt), at(t), sample(s), watch(B, bc), reset(), state, ... }
//   state: { phase: "ground" | "up" | "orbit" | "reentry" | "chute" | "landed", alt (m), v (m/s), hat: "on" | "lost", ... }
//   Her clock: launch(t) takes the time on whatever clock the caller keeps (the blast's, B.t, for a launch by the blast;
//   0 for the launch tube), step(dt) moves it on, at(t) sets it. state is sample(now - tLaunch), a pure function of the page
//   seconds since the launch, so the live page, the replay and the tests all see the same flight.
//   sample(s): her state s page seconds after the launch. The page plays her flight on a schedule of its own (GFLY.page):
//   the shaft in 0.85 s, the climb in 1.5, the orbit in 6 (about 500 times real time: it is shown speeded up, and says
//   so), the re-entry in 3.5 and the parachute in 4. Her own clock (tau, real seconds of flight) runs under it.
const GFLY = {
  launchQ: 20e3,    // Pa of wind (dynamic pressure) at her that launches her: ours, set between what the solver gives at her in
                    // the full-dust runs (934 to 1,533 kPa peak, past 20 kPa at 0.71 to 0.96 s, both grids) and the 80 % stone
                    // dust runs (0.6 to 5.5 kPa peak); in the dynamic band (under 0.05 MPa), so it holds on both grids. README.
  v0: 8000,         // m/s out of the collar: MADE UP (a supercow)
  gamma: 8,         // degrees above the horizontal once out of the shaft: MADE UP (she leans into it)
  MU: 3.986004418e14, RE: 6.371e6, // Earth's gravitational parameter (m3/s2) and mean radius (m)
  edge: 100e3,      // m: where space starts (the Karman line): up -> orbit, orbit -> reentry
  rho0: 1.225, H: 8500, // the air on the way down: 1.225 kg/m3 at sea level, falling off over an 8.5 km scale height (ours)
  mass: 680, cda: 2.0,  // her mass (kg, a mature Holstein) and her own drag area (m2, as Fig 37 has it)
  chute: { D0: 2.4, CD: 0.8, h: 500, open: 0.6 }, // Fig 37's canopy: 2.4 m across, Cd 0.8, opened 500 m up over 0.6 s
  page: { shaft: 0.85, up: 1.5, orbit: 6.0, hot: 2.0, fall: 1.5, chute: 4.0 }, // page seconds for each leg (ours)
  hatS: 0.7,        // page s her hat flies before it lands at pit bottom
  slide: 0.6,       // the share of her way out of the mine spent thrown across pit bottom to the shaft (ours)
  hop: 4.5,         // m: how high over the floor she is by the time she reaches the shaft (ours)
};
function makeOrbit(o) {
  o = o || {};
  const C = Object.assign({}, GFLY, o), PG = C.page;
  const S1 = PG.shaft, S2 = S1 + PG.up, S3 = S2 + PG.orbit, S3b = S3 + PG.hot, S4 = S3b + PG.fall, S5 = S4 + PG.chute;
  const O = { C, launched: false, how: "", tL: 0, now: 0, v0: C.v0, braced: false, tBrace: Infinity, qMax: 0, pMax: 0, tP: Infinity, fl: null, sched: { S1, S2, S3, S3b, S4, S5 } };
  O.state = { phase: "ground", alt: 0, v: 0, hat: "on", s: -1, tau: 0, leg: "", f: 0, x: 0, y: C.RE, vx: 0, vy: 0, theta: 0, heat: 0, open: 0, rate: 0, brace: false };
  const cache = {};
  // her whole flight from the collar, on her own clock: RK4 in the plane of the orbit, x along the ground at the launch and y up
  // through it, the planet's centre at the origin. Gravity throughout; her drag only once she is coming down; the canopy's from
  // GFLY.chute.h up. Samples every step, so any moment of it can be looked up
  function fly(v0) {
    const key = v0 + ":" + C.gamma; if (cache[key]) return cache[key];
    const g = (C.gamma * Math.PI) / 180, T = [], X = [], Y = [], VX = [], VY = [];
    let x = 0, y = C.RE, vx = v0 * Math.cos(g), vy = v0 * Math.sin(g), t = 0, down = false, tk = -1, tre = -1, tslow = -1, tch = -1, tland = -1, qmax = 0, hmax = 0;
    const Ach = Math.PI * (C.chute.D0 / 2) * (C.chute.D0 / 2);
    const acc = (x, y, vx, vy, t) => {
      const r = Math.hypot(x, y), k = -C.MU / (r * r * r); let ax = k * x, ay = k * y;
      if (down) {
        const h = r - C.RE, rho = C.rho0 * Math.exp(-Math.max(0, h) / C.H), sp = Math.hypot(vx, vy);
        let cda = C.cda; if (tch >= 0) { const op = Math.min(1, (t - tch) / C.chute.open); cda += C.chute.CD * Ach * op * op; }
        const kd = (0.5 * rho * cda * sp) / C.mass; ax -= kd * vx; ay -= kd * vy;
      }
      return [ax, ay];
    };
    const push = () => { T.push(t); X.push(x); Y.push(y); VX.push(vx); VY.push(vy); };
    push();
    for (let n = 0; n < 400000; n++) {
      const r = Math.hypot(x, y), h = r - C.RE, vr = (x * vx + y * vy) / r;
      if (!down && vr < 0) down = true;
      const dt = h > 120e3 ? 1 : tch >= 0 ? 0.01 : h > 3000 ? 0.05 : 0.02;
      const k1 = acc(x, y, vx, vy, t), k2 = acc(x + vx * dt / 2, y + vy * dt / 2, vx + k1[0] * dt / 2, vy + k1[1] * dt / 2, t + dt / 2);
      const k3 = acc(x + (vx + k1[0] * dt / 2) * dt / 2, y + (vy + k1[1] * dt / 2) * dt / 2, vx + k2[0] * dt / 2, vy + k2[1] * dt / 2, t + dt / 2);
      const k4 = acc(x + (vx + k2[0] * dt / 2) * dt, y + (vy + k2[1] * dt / 2) * dt, vx + k3[0] * dt, vy + k3[1] * dt, t + dt);
      x += (dt / 6) * (vx + 2 * (vx + k1[0] * dt / 2) + 2 * (vx + k2[0] * dt / 2) + (vx + k3[0] * dt));
      y += (dt / 6) * (vy + 2 * (vy + k1[1] * dt / 2) + 2 * (vy + k2[1] * dt / 2) + (vy + k3[1] * dt));
      vx += (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); vy += (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      t += dt; push();
      const h2 = Math.hypot(x, y) - C.RE, sp = Math.hypot(vx, vy);
      hmax = Math.max(hmax, h2);
      if (tk < 0 && h2 >= C.edge) tk = t;
      if (tk >= 0 && tre < 0 && down && h2 < C.edge) tre = t;
      if (down) { const q = 0.5 * C.rho0 * Math.exp(-Math.max(0, h2) / C.H) * sp * sp * sp; if (q > qmax) qmax = q; }
      if (tre >= 0 && tslow < 0 && (sp < 1000 || h2 < 25e3)) tslow = t;
      if (tch < 0 && tre >= 0 && h2 <= C.chute.h) tch = t;
      if (h2 <= 0 && tre >= 0) { tland = t; break; }
    }
    const ang = Math.atan2(x, y);
    return (cache[key] = { T, X, Y, VX, VY, tk, tre, tslow: tslow < 0 ? tre : tslow, tch, tland, qmax, hmax, range: ang * C.RE, vLand: Math.hypot(vx, vy) });
  }
  O.flight = () => fly(O.v0);
  // look a moment of her flight up (her own clock tau), into st
  function lookup(fl, tau, st) {
    const T = fl.T; let lo = 0, hi = T.length - 1;
    if (tau <= T[0]) hi = 0; else if (tau >= T[hi]) lo = hi; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= tau) lo = m; else hi = m; }
    const w = hi === lo ? 0 : (tau - T[lo]) / (T[hi] - T[lo]), v = 1 - w, L = (A) => v * A[lo] + w * A[hi];
    st.x = L(fl.X); st.y = L(fl.Y); st.vx = L(fl.VX); st.vy = L(fl.VY);
    const r = Math.hypot(st.x, st.y); st.alt = Math.max(0, r - C.RE); st.v = Math.hypot(st.vx, st.vy); st.theta = Math.atan2(st.x, st.y);
    st.heat = tau > fl.tre && tau < fl.tch ? Math.min(1, (0.5 * C.rho0 * Math.exp(-st.alt / C.H) * st.v * st.v * st.v) / fl.qmax) : 0;
    st.open = fl.tch >= 0 && tau > fl.tch ? Math.min(1, (tau - fl.tch) / C.chute.open) : 0;
  }
  const lin = (s, a, b, ta, tb) => ta + ((s - a) / (b - a)) * (tb - ta);
  // her state s page seconds after the launch (s < 0 or no launch: on the ground at pit bottom)
  O.sample = function (s, out) {
    const st = out || {};
    st.s = s; st.hat = O.launched && s >= 0 ? "lost" : "on"; st.brace = O.braced; st.leg = ""; st.f = 0; st.heat = 0; st.open = 0; st.rate = 0; st.tau = 0;
    if (!O.launched || !(s >= 0)) { st.phase = "ground"; st.alt = 0; st.v = 0; st.x = 0; st.y = C.RE; st.vx = 0; st.vy = 0; st.theta = 0; return st; }
    const fl = fly(O.v0);
    if (s < S1) { st.phase = "up"; st.leg = "shaft"; st.f = s / S1; lookup(fl, 0, st); st.alt = 0; st.v = O.v0 * st.f; st.rate = 0; return st; }
    let tau, rate;
    if (s < S2) { st.phase = "up"; tau = lin(s, S1, S2, 0, fl.tk); rate = fl.tk / PG.up; st.leg = "sky"; }
    else if (s < S3) { st.phase = "orbit"; tau = lin(s, S2, S3, fl.tk, fl.tre); rate = (fl.tre - fl.tk) / PG.orbit; }
    else if (s < S3b) { st.phase = "reentry"; tau = lin(s, S3, S3b, fl.tre, fl.tslow); rate = (fl.tslow - fl.tre) / PG.hot; }
    else if (s < S4) { st.phase = "reentry"; tau = lin(s, S3b, S4, fl.tslow, fl.tch); rate = (fl.tch - fl.tslow) / PG.fall; }
    else if (s < S5) { st.phase = "chute"; tau = lin(s, S4, S5, fl.tch, fl.tland); rate = (fl.tland - fl.tch) / PG.chute; }
    else { st.phase = "landed"; tau = fl.tland; rate = 0; }
    lookup(fl, tau, st); st.tau = tau; st.rate = rate;
    if (st.phase === "landed") { st.alt = 0; st.v = 0; }
    return st;
  };
  const refresh = () => { O.sample(O.launched ? O.now - O.tL : -1, O.state); return O.state; };
  // launched at time t on the caller's clock, at v0 (made up), by "wind", "detonation" or "tube"
  O.launch = function (t, v0, how) {
    if (O.launched) return false;
    O.launched = true; O.tL = t; O.now = t; O.v0 = v0 || C.v0; O.how = how || "tube"; fly(O.v0); refresh();
    return true;
  };
  O.step = function (dt) { O.now += dt; return refresh(); };
  O.at = function (t) { O.now = t; return refresh(); };
  // the page seconds after the launch when each phase starts, and the times on the caller's clock
  O.phaseAt = (ph) => ({ up: 0, orbit: S2, reentry: S3, chute: S4, landed: S5 })[ph];
  O.flying = () => O.launched && O.state.phase !== "landed";
  // from the blast, after each substep: her blast cell bc. She braces when the pressure front reaches her; she goes when the
  // wind there reaches launchQ or a detonation reaches her. Returns "brace", "launch" or null
  O.watch = function (B, bc) {
    if (O.launched || bc < 0) return null;
    const c = B.cells, u = c.u[bc], q = 0.5 * c.r[bc] * u * u, ps = c.p[bc] - B.consts.p0;
    if (q > O.qMax) O.qMax = q; if (ps > O.pMax) O.pMax = ps;
    let ev = null;
    if (!O.braced && c.btP[bc] <= B.t) { O.braced = true; O.tBrace = B.t; O.tP = c.btP[bc]; ev = "brace"; refresh(); }
    const det = c.btD[bc] <= B.t;
    if (q >= C.launchQ || det) { O.launch(B.t, C.v0, det ? "detonation" : "wind"); O.qLaunch = q; return "launch"; }
    return ev;
  };
  O.reset = function () { O.launched = false; O.how = ""; O.tL = 0; O.now = 0; O.v0 = C.v0; O.braced = false; O.tBrace = Infinity; O.tP = Infinity; O.qMax = 0; O.pMax = 0; O.qLaunch = 0; refresh(); };
  refresh();
  return O;
}
// where she is in the mine on her way out (f, 0 to 1, over GFLY.page.shaft): thrown from her spot to the middle of the
// winding shaft, rising GFLY.hop over the floor on the way in the first GFLY.slide of it (gathering speed, to about 70 m/s), then straight up the shaft and out of
// the collar, faster all the way. Slow off the mark, so the pit bottom camera, which the blast chase brings there a few
// tenths of a second after she goes, still sees her go. from: her spot [x, y]; shaft: [x, y] of its axis; floor: pit bottom's
// floor z. Returns { p, up, dir } (up: true once she is in the shaft)
function gertieShaftPath(f, from, shaft, floor) {
  const a = [from[0], from[1], floor], b = [shaft[0], shaft[1], floor + 0.3], k0 = GFLY.slide;
  const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1, 0];
  // (blown off her feet: up in an arc to GFLY.hop over the floor at the shaft, clear of what stands in pit bottom)
  if (f < k0) { const k = (f / k0) * (f / k0), dk = (2 * f) / (k0 * k0), z = floor + GFLY.hop * Math.sin((Math.PI / 2) * k), dz = GFLY.hop * (Math.PI / 2) * Math.cos((Math.PI / 2) * k) * dk, dh = l1 * dk, n = Math.hypot(dh, dz) || 1;
    return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, z], up: false, dir: [(dir[0] * dh) / n, (dir[1] * dh) / n, dz / n] }; }
  const u = (f - k0) / (1 - k0), z0 = floor + GFLY.hop;
  return { p: [b[0], b[1], z0 + (0 - z0) * u * u], up: true, dir: [0, 0, 1] };
}
// her canopy (Fig 37's, copied: hindenburg/ is never touched): white with Holstein patches and her face on one side, in squares
// like the rest of her. open 0 (a bundle) to 1; D0 across, opened
const G_CAN_FACE = ["BBBBBBWBBBBBB", "BBBBBWWWBBBBB", "BLLLBWWWBLLLB", "BEKEBWWWBEKEB", "BEEEBWWWBEEEB", "BBBBBWWWBBBBB", "BBBBBBWBBBBBB", "PPPPPPPPPPPPP", "PPNNPPPPPNNPP", "PPPPPPPPPPPPP", "PPPMMMMMMMPPP", "PPPPPPPPPPPPP"];
const G_CAN_COL = { B: G_COL.black, W: G_COL.white, P: G_COL.pink, E: G_COL.eye, K: "#0c0c0e", L: G_COL.lid, N: G_COL.nostril, M: G_COL.mouth };
const gHash = (a, b) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function gertieCanopy(open, D0) {
  const NA = 48, NR = 16, D = D0 || GFLY.chute.D0, R = (D / 2) * (0.18 + 0.82 * open), Hh = (D / 2) * (1.3 - 0.42 * open), P = [], N = [], Cc = [], I = [];
  const at = (u, a) => { const ang = Math.pow(u, 0.6) * Math.PI * 0.5, sc = 1 + 0.05 * Math.cos(12 * a) * Math.sin(Math.PI * u), rr = R * Math.sin(ang) * (1 + 0.06 * Math.sin(Math.PI * u)) * sc; return [rr * Math.cos(a), rr * Math.sin(a), Hh * Math.cos(ang)]; };
  for (let i = 0; i < NR; i++) for (let g = 0; g < NA; g++) {
    const d = ((g + NA / 2) % NA) - NA / 2, col0 = d + 6, row = i - 3;
    let col = gHash(g >> 2, i >> 2) > 0.7 || gHash((g + 9) >> 3, (i + 3) >> 3) > 0.8 ? G_COL.black : G_COL.white;
    if (col0 >= 0 && col0 < 13 && row >= 0 && row < G_CAN_FACE.length) col = G_CAN_COL[G_CAN_FACE[row][col0]];
    else if (i < 2) col = G_COL.white;
    const a0 = (g / NA) * Math.PI * 2, a1 = ((g + 1) / NA) * Math.PI * 2, u0 = i / NR, u1 = (i + 1) / NR;
    const am = (a0 + a1) / 2, um2 = Math.pow((u0 + u1) / 2, 0.6) * 1.5708, nn = [Math.cos(am) * Math.sin(um2), Math.sin(am) * Math.sin(um2), Math.cos(um2)], b = P.length;
    P.push(at(u0, a0), at(u1, a0), at(u1, a1), at(u0, a1)); N.push(nn, nn, nn, nn); Cc.push(col, col, col, col); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { mesh: P, idx: I, norm: N, vcol: Cc, col: G_COL.white, mat: "satin", skirt: R * 1.03, h: Hh };
}
// the planet for the space view: a sphere of radius R (drawn units) in vertex colours, oriented so the launch point (lat, lon,
// degrees) is on top (+z) with east along +x. Africa and Australia from Gertie's own outlines (gertie.js), the ice round the
// south pole, sea elsewhere. (Only those two continents are drawn; the view keeps to the southern hemisphere round her arc.)
function gertieEarth(R, lat0, lon0, nLat, nLon) {
  const d2r = Math.PI / 180, nl = nLat || 48, nm = nLon || 96, P = [], N = [], Cc = [], I = [];
  const la0 = lat0 * d2r, lo0 = lon0 * d2r;
  const U = [Math.cos(la0) * Math.cos(lo0), Math.cos(la0) * Math.sin(lo0), Math.sin(la0)], Ea = [-Math.sin(lo0), Math.cos(lo0), 0], Na = [-Math.sin(la0) * Math.cos(lo0), -Math.sin(la0) * Math.sin(lo0), Math.cos(la0)];
  const inPoly = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const land = (lon, lat) => { for (const set of [D_AFRICA, D_AUSTRALIA]) for (const p of set) if (inPoly(p, lon, lat)) return true; return false; };
  for (let i = 0; i <= nl; i++) for (let j = 0; j <= nm; j++) {
    const lat = -90 + (180 * i) / nl, lon = -180 + (360 * j) / nm, la = lat * d2r, lo = lon * d2r;
    const e = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    const n = [e[0] * Ea[0] + e[1] * Ea[1] + e[2] * Ea[2], e[0] * Na[0] + e[1] * Na[1] + e[2] * Na[2], e[0] * U[0] + e[1] * U[1] + e[2] * U[2]];
    P.push([n[0] * R, n[1] * R, n[2] * R]); N.push(n);
    Cc.push(lat < -68 ? "#e6edf2" : land(lon, lat) ? (lat > -15 && lat < 12 && lon < 30 ? "#4f6b33" : "#8f7d52") : lat < -55 ? "#2a5c93" : "#1c4b8a");
  }
  for (let i = 0; i < nl; i++) for (let j = 0; j < nm; j++) { const a = i * (nm + 1) + j, b = a + 1, c = a + nm + 2, d = a + nm + 1; I.push(a, b, c, a, c, d); }
  return { mesh: P, idx: I, norm: N, vcol: Cc, col: "#1c4b8a", mat: "satin" };
}
