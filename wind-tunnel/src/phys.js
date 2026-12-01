// ===================== the forces on a cow in a wind =====================
// F = half x air density x speed squared x a coefficient x an area. Sources and guesses are marked.
const AIR = { RHO: 1.225, SOUND: 340.3, NU: 1.46e-5, G: 9.81 };   // sea level, 15 C: the standard atmosphere
const TUN = {
  CD: 1.0,                 // a cow is a bluff body: about 1. An estimate, not a measurement
  V_FLY: 1000 / 3.6,       // Siemens' FloEFD cow ("Can cows fly?", 2015): lift matches weight at about 1,000 km/h, facing the wind. Our lift is set to agree
  LIFT_TAIL: 0.5, LIFT_SIDE: 0.5, LIFT_LIE: 0.6,   // made up: Siemens say only that she lifts far less tail to wind
  HAND_PUSH: 3000,         // Lillie and Boechler (University of British Columbia, 2005): nearly 3,000 N to tip a cow by hand
  PERSON: 660, PERSON_LOW: 300,   // one person's push: 660 N (Lillie and Boechler), no more than 300 N at that height (Vogel)
  STRAP: 250,              // EN 397: a chin strap anchorage has to let go at between 150 and 250 N
  HAT_CDA: 0.0175,         // hat on her head: a dome about 0.035 m2 face-on, coefficient 0.5. Estimate
  HAT_CDA_OFF: 0.07,       // hat off and hanging by the strap, open side to the wind: about 0.05 m2 at 1.4. Estimate
  RE_CRIT: 3e5, CD_SUB: 0.5, CD_SUPER: 0.2,   // a smooth ball: drag coefficient about 0.5, falling to about 0.2 once the Reynolds number passes about 300,000
};
// drag coefficient of a smooth ball: the two levels are textbook, how quickly it steps from one to the other is not
const ballCd = (v, d) => { const re = (v * d) / AIR.NU, t = Math.min(1, Math.max(0, (Math.log(Math.max(re, 1)) - Math.log(2.2e5)) / (Math.log(3.8e5) - Math.log(2.2e5)))), s = t * t * (3 - 2 * t); return TUN.CD_SUB + (TUN.CD_SUPER - TUN.CD_SUB) * s; };
// how big she looks from each side: a cloud of points inside her, squashed flat along the wind and counted. Angles 0 (nose to the wind) to 90 (side on) in 5 degree steps
function outlineTable(kit, hat) {
  const h = 0.025, pts = [], top = (kit.top || 1.6) + 0.25, B = kit.bounds || [-1.2, 1.8, -0.8, 0.8];
  for (let x = B[0] - 0.05; x < B[1] + 0.05; x += h) for (let y = B[2] - 0.05; y < B[3] + 0.05; y += h) for (let z = h / 2; z < top; z += h) if (kit.solid(x, y, z) || (hat && kit.hatSolid(x, y, z))) pts.push(x, y, z);
  const A = [], H = [], c = 0.04, vol = (pts.length / 3) * h * h * h;
  for (let k = 0; k <= 18; k++) { const a = (k * 5 * Math.PI) / 180, sn = Math.sin(a), cs = Math.cos(a), seen = new Set(); let zs = 0; for (let i = 0; i < pts.length; i += 3) { const u = Math.floor((pts[i] * sn + pts[i + 1] * cs + 4) / c), w = Math.floor(pts[i + 2] / c), key = u * 512 + w; if (!seen.has(key)) { seen.add(key); zs += (w + 0.5) * c; } } A.push(seen.size * c * c); H.push(zs / seen.size); }
  return { A, H, vol };
}
const tabAt = (T, yaw) => { let a = Math.abs(((yaw % 360) + 540) % 360 - 180); if (a > 90) a = 180 - a; const k = Math.min(17.999, a / 5), i = Math.floor(k), f = k - i; return T[i] + (T[i + 1] - T[i]) * f; };
// everything the gauges show, for a speed in m/s. cfg: { pose, yaw (0 = nose to the wind, 90 = side on, 180 = tail to the wind), hat ("on", "off" = hanging by its strap, "gone", "none"), out: outlineTable, stance, ball }
function tunnelForces(cfg, v) {
  const q = 0.5 * AIR.RHO * v * v, W = (cfg.mass || GERTIE.MASS) * AIR.G, yaw = (cfg.yaw * Math.PI) / 180, sn = Math.abs(Math.sin(yaw)), cs = Math.cos(yaw), st = cfg.stance;
  const A = cfg.ball ? Math.PI * cfg.ball.R * cfg.ball.R : tabAt(cfg.out.A, cfg.yaw), h = tabAt(cfg.out.H, cfg.yaw), cd = cfg.ball ? ballCd(v, cfg.ball.R * 2) : cfg.cd ? (cs >= 0 ? cfg.cd.f : cfg.cd.t) * cs * cs + cfg.cd.s * sn * sn : TUN.CD;
  const cla0 = W / (0.5 * AIR.RHO * TUN.V_FLY * TUN.V_FLY);                    // lift area that makes lift = weight at 1,000 km/h, nose to the wind
  const cla = cfg.ball ? 0 : cfg.cla ? (cs >= 0 ? cfg.cla.f : cfg.cla.t) * cs * cs + cfg.cla.s * sn * sn : cla0 * (cs * cs * (cs >= 0 ? 1 : TUN.LIFT_TAIL) + sn * sn * TUN.LIFT_SIDE) * (cfg.pose === "lie" ? TUN.LIFT_LIE : 1);
  const hatF = cfg.hat === "on" ? q * TUN.HAT_CDA : cfg.hat === "off" ? q * TUN.HAT_CDA_OFF : 0;
  const drag = q * cd * A + (cfg.hat === "on" ? hatF : 0), lift = q * cla, side = drag * sn, along = drag * Math.abs(cs);
  const hold = Math.max(0, W - lift), rollM = side * h, rollR = hold * st.halfY, pitchArm = cs >= 0 ? st.comX - st.xRear : st.xFront - st.comX, pitchM = along * h, pitchR = hold * pitchArm;
  let rr = rollR > 0 ? rollM / rollR : rollM > 0 ? 9 : 0, pr = pitchR > 0 ? pitchM / pitchR : pitchM > 0 ? 9 : 0; if (cfg.ball) { rr = hold > 0 ? (drag * h) / (hold * st.halfY) : 9; pr = 0; }   // the ball sits in a round ring: one way over is as good as another
  const roll = rr >= pr;
  return { q, A, h, cd, drag, lift, side, W, hatF, mach: v / AIR.SOUND, re: cfg.ball ? (v * cfg.ball.R * 2) / AIR.NU : 0, over: cfg.ball ? drag * h : roll ? rollM : pitchM, restore: roll ? rollR : pitchR, ratio: Math.max(rr, pr), roll, back: cs >= 0, liftRatio: lift / W, hatLifts: cfg.hat === "on" && hatF >= GERTIE.HAT_MASS * AIR.G, strapGoes: cfg.hat === "off" && hatF >= TUN.STRAP };
}
// the speeds at which things happen for a given set-up (m/s, or Infinity if never below the top of the dial)
function tunnelMarks(cfg, vmax) {
  const find = (test) => { if (!test(vmax)) return Infinity; let a = 0, b = vmax; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (test(m)) b = m; else a = m; } return b; };
  const on = Object.assign({}, cfg, { hat: cfg.hat === "none" ? "none" : "on" }), off = Object.assign({}, cfg, { hat: "off" }), bare = Object.assign({}, cfg, { hat: "none" });
  const vHat = cfg.hat === "none" ? Infinity : find((v) => tunnelForces(on, v).hatLifts);
  // by the time she goes over the hat has usually left her head, so it has stopped adding to the push on her
  let tip = find((v) => tunnelForces(on, v).ratio >= 1); if (tip > vHat) tip = find((v) => tunnelForces(bare, v).ratio >= 1);
  return {
    hat: vHat, strap: cfg.hat === "none" ? Infinity : find((v) => tunnelForces(off, v).strapGoes),
    tip, fly: find((v) => tunnelForces(bare, v).liftRatio >= 1), press: find((v) => tunnelForces(bare, v).liftRatio <= -1),
    hand: find((v) => tunnelForces(Object.assign({}, bare, { yaw: 90 }), v).drag >= TUN.HAND_PUSH),
  };
}
