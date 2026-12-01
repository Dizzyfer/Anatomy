// ===================== the hit: two bodies sliding on the sea, steel that folds, ice that mostly doesn't =====================
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ZLO = 3.05, ZHI = TD + 5, HREF = TD + 12;            // the two heights the hull is checked at: 10 ft above the keel (where the real damage was) and just above the waterline
const bLo = (xb) => halfB(xb, ZLO), bHi = (xb) => halfB(xb, ZHI);
const steelArea = (xb) => Math.min(SH.SMAX, SH.S0 * Math.pow(Math.max(0.05, xb) / SH.SX, SH.SP));
const crushP = (xb) => Math.min(6e6, (SH.K_STEEL * steelArea(xb)) / (2 * Math.max(0.6, 0.5 * (bLo(xb) + bHi(xb))) * HREF));      // pressure it takes to fold the hull in at xb
const bergDims = (s) => { const k = Math.min(4, Math.floor(s)), f = s - k, B = D.BERG, lg = (a) => a[k] * Math.pow(a[k + 1] / a[k], f); return { len: lg(B.LEN), hgt: lg(B.HGT), name: B.NAME[Math.round(s)] }; };
const NK = 360;
function makeBerg(size, seed) {
  const d = bergDims(size), rn = mulberry(seed), R = new Float64Array(NK), ext = new Float64Array(NK), a = d.len / 2, bb = a * (0.68 + 0.14 * rn()), rot = 1.5708 + (rn() - 0.5) * 0.5;      // long side across the ship's track
  const hs = []; for (let h = 2; h <= 7; h++) hs.push([h, (0.16 / h) * (0.5 + rn()), rn() * 6.283]);
  for (let k = 0; k < NK; k++) { const f = (k / NK) * 6.283, c = Math.cos(f - rot), s = Math.sin(f - rot); let r = (a * bb) / Math.hypot(bb * c, a * s); for (const [h, am, p] of hs) r *= 1 + am * Math.sin(h * f + p); R[k] = r; }
  // the underwater shelf sticks out past the ice you can see
  const shelf = Math.min(9, 1.2 + d.hgt * 0.22); for (let k = 0; k < NK; k++) { const f = (k / NK) * 6.283; ext[k] = shelf * (0.75 + 0.25 * Math.sin(3 * f + rot) + 0.2 * Math.sin(5 * f + 1.3)); }
  const draft = d.hgt * (size < 1.5 ? 4.2 : 4.6);
  // mass from the shape: plan area above and below the water times how tall each part is, and ice at 900 kg/m3
  let up = 0, dn = 0; for (let k = 0; k < NK; k++) { up += R[k] * R[k]; dn += (R[k] + ext[k]) * (R[k] + ext[k]); } up *= 3.1416 / NK; dn *= 3.1416 / NK;
  const mass = 900 * (up * d.hgt * 0.5 + dn * draft * 0.75), cs = [], sn = []; for (let k = 0; k < NK; k++) { cs.push(Math.cos((k / NK) * 6.283)); sn.push(Math.sin((k / NK) * 6.283)); }
  return { size, ...d, mass, R, ext, cs, sn, cr: [new Float64Array(NK), new Float64Array(NK)], draft, rmax: Math.max(...R) + shelf * 1.3, X: 0, Y: 0, psi: 0, vx: 0, vy: 0, r: 0, m: mass * 1.5, I: 0.5 * mass * 1.5 * a * bb, Hlo: Math.min(TD, draft), Hhi: Math.min(12, d.hgt), hit: 0, split: PH.ICE_T * d.len * 0.7 * (d.hgt + draft) * 0.6, broken: false, F: 0, E: 0, q: 0, qs: iceQstar(mass), cal: new Float64Array(NK), cracks: [], slabs: [], vCal: 0, rng: mulberry(seed + 1000) };
}
// how much energy per kilogram it takes to break a lump of ice this size in half: Benz & Asphaug (1999), their fit for ice, which works in cm, grams and ergs
const iceQstar = (mass) => { const rcm = Math.cbrt(mass / 900 / 4.19) * 100; return 1e-4 * (PH.ICE_Q0 * Math.pow(rcm, PH.ICE_QA) + PH.ICE_QB * 0.9 * Math.pow(rcm, PH.ICE_QBE)); };
const bergR = (bg, lev, k) => bg.R[k] + (lev === 0 ? bg.ext[k] : 0) - bg.cr[lev][k];
// what the hit does to the ice besides the gouge: cracks, then slabs letting go either side of where it was struck (the face she is pressed against stays; the slabs are for show and do not change the hit). By the threshold's own definition half of it has gone at q = 1; the straight line up to there is a guess.
function iceWear(bg) {
  const dx = bg.cx - bg.X, dy = bg.cy - bg.Y, cb = Math.cos(bg.psi), sb = Math.sin(bg.psi), ang = Math.atan2(-dx * sb + dy * cb, dx * cb + dy * sb), kc = ((Math.round((ang / 6.2832) * NK) % NK) + NK) % NK, rn = bg.rng;
  while (bg.cracks.length < Math.floor(Math.min(1, bg.q) * 14)) bg.cracks.push((((kc + Math.round((rn() - 0.5) * (40 + 200 * bg.q))) % NK) + NK) % NK);
  const sh = Math.min(0.5, 0.5 * bg.q), V = (sh * bg.mass) / 900, dV = V - bg.vCal; if (dV < Math.max(25, (0.004 * bg.mass) / 900)) return;
  bg.vCal = V; const sig = 8 + 60 * sh, kk = kc + (rn() > 0.5 ? 1 : -1) * Math.round(16 + sig * (1.3 + rn())), R = bg.R[kc], arc = 2.5 * ((sig / NK) * 6.2832) * R, H = (bg.hgt + bg.draft * 0.75) * 0.6, d = Math.min(0.25 * R, dV / (arc * H));
  for (let j = -Math.round(3 * sig); j <= 3 * sig; j++) { const k = (((kk + j) % NK) + NK) % NK; bg.cal[k] = Math.min(0.7 * bg.R[k], bg.cal[k] + d * Math.exp(-0.5 * (j / sig) * (j / sig))); }
  bg.slabs.push({ k: ((kk % NK) + NK) % NK, V: dV });
}
const bergHalfY = (bg, lev) => { let lo = 0, hi = 0; for (let k = 0; k < NK; k++) { const y = bergR(bg, lev, k) * bg.sn[k]; lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo, hi]; };

// the ship on the plane: CG at (X, Y), heading psi (0 = along +x, positive to port), u ahead, v to port, r turning
function makeShipPlan(kn) { const m = SH.DISP; return { X: 0, Y: 0, psi: 0, u: kn * D.KN, v: 0, r: 0, m, mx: m * 1.05, my: m * 1.9, Iz: 1.6 * m * Math.pow(0.24 * LOA, 2), xcg: 0, u0: kn * D.KN, helm: 0, tHelm: 0, peakG: 0, g: 0, work: 0 }; }
const NB = Math.ceil(LOA);
function newDamage() { return { d: [[new Float32Array(NB + 1), new Float32Array(NB + 1)], [new Float32Array(NB + 1), new Float32Array(NB + 1)]], crush: 0, first: -1, last: -1, energy: 0 }; }     // d[level][side][metre]: how far in the hull has been pushed. side 0 = starboard
// the helm: a first-order lag fitted to the Olympic trial in the inquiry report (two points in 37 s at this speed)
const R_TURN = 753, T_HELM0 = 12, PIVOT = 0.38, T_PORT = 0.25;
function steer(sp, dt, t) {
  const rss = sp.helm && t > 2 ? (sp.helm * sp.u) / R_TURN : 0, T = T_HELM0 * (11.57 / Math.max(3, sp.u0));      // two seconds for the order to reach the wheel
  sp.r += ((rss - sp.r) / (sp.helm < 0 ? T * T_PORT : T)) * dt; const vs = -sp.r * PIVOT * LOA; sp.v += ((vs - sp.v) / (T * 0.5)) * dt;      // she pivots about a point well forward, so the stern swings wide
}
// one step of the hit. Returns the force along the ship's axis (N, positive pushing her back).
function collideStep(sp, bg, dm, dt, xcg) {
  const c = Math.cos(sp.psi), s = Math.sin(sp.psi), cb = Math.cos(bg.psi), sb = Math.sin(bg.psi);
  let Fx = 0, Fy = 0, N = 0, touched = false, work = 0, Fabs = 0, cxs = 0, cys = 0;
  if (bg.broken || Math.hypot(bg.X - sp.X, bg.Y - sp.Y) > bg.rmax + LOA * 0.62) { sp.g = 0; return false; }
  for (let lev = 0; lev < 2; lev++) {
    const H = lev === 0 ? bg.Hlo : bg.Hhi, bf = lev === 0 ? bLo : bHi; if (H <= 0) continue;
    let px = 0, py = 0, have = false;
    for (let k = 0; k <= NK; k++) {
      const kk = k % NK, R = bergR(bg, lev, kk), lx = R * bg.cs[kk], ly = R * bg.sn[kk], wx = bg.X + lx * cb - ly * sb, wy = bg.Y + lx * sb + ly * cb;
      if (have) {
        const mx = 0.5 * (wx + px), my = 0.5 * (wy + py), ds = Math.hypot(wx - px, wy - py), dx = mx - sp.X, dy = my - sp.Y, fwd = dx * c + dy * s, lat = -dx * s + dy * c, xb = xcg - fwd;
        if (xb > 0 && xb < LOA) {
          const b = bf(xb), depth = b - Math.abs(lat);
          if (depth > 0) {
            const side = lat < 0 ? 0 : 1, ib = Math.min(NB, Math.round(xb)), dmap = dm.d[lev][side];
            let nx = (wy - py) / ds, ny = -(wx - px) / ds; if (nx * (mx - bg.X) + ny * (my - bg.Y) < 0) { nx = -nx; ny = -ny; }      // outward from the berg
            // ship velocity at this point against the berg's
            const svx = sp.u * c - sp.v * s - sp.r * dy, svy = sp.u * s + sp.v * c + sp.r * dx, bvx = bg.vx - bg.r * (my - bg.Y), bvy = bg.vy + bg.r * (mx - bg.X), cl = -((svx - bvx) * nx + (svy - bvy) * ny);
            if (cl > 0.02) {                    // the ice is still pushing into steel here. The first few decimetres of a dent are the stiffest: frames and plating before they give
              const nl = -nx * s + ny * c, dF = crushP(xb) * H * ds * (1 + PH.SKIN * nl * nl * Math.exp(-depth / 0.4)), fx = dF * nx, fy = dF * ny, tx = -ny, ty = nx, vt = (svx - bvx) * tx + (svy - bvy) * ty, mu = 0.1 * dF * Math.sign(vt);
              const gx = fx - mu * tx, gy = fy - mu * ty; Fx += gx; Fy += gy; Fabs += dF; cxs += mx * dF; cys += my * dF; N += dx * gy - dy * gx;
              bg.vx -= (gx / bg.m) * dt; bg.vy -= (gy / bg.m) * dt; bg.r -= (((mx - bg.X) * gy - (my - bg.Y) * gx) / bg.I) * dt;
              work += dF * cl * dt; touched = true; bg.cr[lev][kk] += cl * dt * PH.ICE_SHARE;
            }
            if (depth > dmap[ib]) { dmap[ib] = Math.min(b, depth); if (dm.first < 0 || xb < dm.first) dm.first = xb; if (xb > dm.last) dm.last = xb; }
          }
        }
      }
      px = wx; py = wy; have = true;
    }
  }
  // ship: forces into surge, sway and yaw
  const fu = Fx * c + Fy * s, fv = -Fx * s + Fy * c;
  sp.u += (fu / sp.mx) * dt; sp.v += (fv / sp.my) * dt; sp.r += (N / sp.Iz) * dt;
  if (sp.u < 0) sp.u = Math.max(sp.u, -0.5);
  bg.F = Fabs; if (Fabs > 0) { bg.cx = cxs / Fabs; bg.cy = cys / Fabs; bg.work = work / dt; } else bg.work = 0;
  bg.E += work; bg.q = bg.E / (bg.mass * bg.qs);        // energy of the hit per kilogram of ice, as a fraction of what breaks ice this size up
  if (Fabs > 0) iceWear(bg);
  if (Fabs > bg.split || bg.q >= 1) bg.broken = true;        // more push than the ice can hold together against: it comes apart
  dm.energy += work; sp.g = -fu / (sp.m * GR); if (sp.g > sp.peakG) sp.peakG = sp.g; if (touched) bg.hit += dt;
  return touched;
}
function planStep(sp, bg, dt) {
  const c = Math.cos(sp.psi), s = Math.sin(sp.psi);
  sp.X += (sp.u * c - sp.v * s) * dt; sp.Y += (sp.u * s + sp.v * c) * dt; sp.psi += sp.r * dt;
  bg.X += bg.vx * dt; bg.Y += bg.vy * dt; bg.psi += bg.r * dt;
  const kd = 1 - Math.min(1, dt * 0.05); bg.vx *= kd; bg.vy *= kd; bg.r *= 1 - Math.min(1, dt * 0.08);
}
// what the dents mean: how long the bow is folded, which bulkheads are gone, and how big a hole each compartment has
function assess(dm, bg) {
  let crush = 0; for (let x = 1; x <= NB; x++) { const bl = bLo(x), bh = bHi(x), t = (lev, b) => dm.d[lev][0][x] >= 0.6 * b && dm.d[lev][1][x] >= 0.6 * b; if ((bl > 0.3 && t(0, bl)) || (bh > 0.3 && t(1, bh))) crush = x; else if (x > crush + 12) break; }
  dm.crush = crush; const zone = crush * (4 / 3), out = COMP.map(() => []);
  for (const bk of BULK) if (bk.xb < crush) bk.gone = true;
  for (const cp of COMP) {
    for (let lev = 0; lev < 2; lev++) {
      let a = 0; const H = lev === 0 ? bg.Hlo : Math.min(9, bg.Hhi);
      for (let x = Math.ceil(cp.x0); x < cp.x1 && x <= NB; x++) for (let side = 0; side < 2; side++) {
        const dd = dm.d[lev][side][x], b = lev === 0 ? bLo(x) : bHi(x); if (dd <= 0) continue;
        if (x <= crush || (dd >= 0.8 * b && dd > 1)) a += 0.8 * H; else if (dd > PH.TEAR) a += H * 0.25 * Math.min(1, (dd - PH.TEAR) / 2) + PH.SEAM_GAP * (PH.TEAR - PH.SEAM_D0); else a += PH.SEAM_GAP * Math.max(0, dd - PH.SEAM_D0);
      }
      if (lev === 0) for (let x = Math.max(Math.ceil(cp.x0), crush + 1); x < Math.min(cp.x1, zone); x++) a += 0.012;        // buckled plating behind the fold weeps
      if (a > 1e-4) out[cp.i].push({ xb: cp.xm, z: lev === 0 ? ZLO : TD + 3, a: Math.min(a, 60) });
    }
  }
  return out;
}
