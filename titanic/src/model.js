// ===================== the ship as numbers: hull shape, hydrostatics, the sixteen compartments =====================
const SH = D.SHIP, PH = D.PHYS, RHO = PH.RHO, GR = PH.G;
const LOA = SH.L, BH2 = SH.B / 2, TD = SH.T;
const lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// xb is metres aft of the stem. Decks rise a little towards the ends.
const sheer = (xb) => { const u = xb / LOA; return SH.SHEER_F * Math.pow(Math.max(0, 1 - u / 0.42), 2) + SH.SHEER_A * Math.pow(Math.max(0, (u - 0.62) / 0.38), 2); };
const deckH = (xb) => SH.DC + sheer(xb);                                           // top of the watertight hull (C deck) above the keel
const keelH = (xb) => { const a = (xb - (LOA - 30)) / 30; return a > 0 ? (TD + 1.2) * Math.pow(a, 1.7) : xb < 6 ? 1.5 * Math.pow(1 - xb / 6, 2) : 0; };      // counter stern, cut-away forefoot
const deckHalf = (xb) => { const le = 72, lr = 50; if (xb < le) return BH2 * (1 - Math.pow(1 - xb / le, 2.0)); if (xb > LOA - lr) { const a = (xb - (LOA - lr)) / lr; return BH2 * Math.sqrt(Math.max(0, 1 - Math.pow(a, 2.6))); } return BH2; };
const vee = (xb) => 0.07 + 0.5 * Math.pow(Math.max(0, 1 - xb / 78), 1.5) + 0.62 * Math.pow(Math.max(0, (xb - (LOA - 92)) / 92), 1.6);      // 0 = wall-sided, bigger = more V
const halfB = (xb, z) => { if (xb <= 0 || xb >= LOA) return 0; const k = keelH(xb), d = deckH(xb); if (z <= k) return 0; return deckHalf(xb) * Math.pow(Math.min(1, (z - k) / (d - k)), vee(xb)); };

const NS = 90, DXS = LOA / NS, NZ = 48;
const STRIP = [];
for (let i = 0; i < NS; i++) {
  const xb = (i + 0.5) * DXS, d = deckH(xb), A = new Float64Array(NZ + 1), dz = d / NZ;
  for (let k = 1; k <= NZ; k++) A[k] = A[k - 1] + (halfB(xb, (k - 1) * dz) + halfB(xb, k * dz)) * dz;        // area below height k dz
  STRIP.push({ xb, d, dz, A, full: A[NZ] });
}
const areaAt = (s, t) => { if (t <= 0) return 0; if (t >= s.d) return s.full; const f = t / s.dz, k = Math.floor(f); return s.A[k] + (s.A[k + 1] - s.A[k]) * (f - k); };
// weight is spread along the hull the way the buoyancy is at the load draught, so she sits level with nothing bending her
let VOL0 = 0; for (const s of STRIP) VOL0 += areaAt(s, TD) * DXS;
const WSCALE = SH.DISP / (RHO * VOL0);                 // drawn hull against real displacement: should be close to 1
for (const s of STRIP) s.w = RHO * areaAt(s, TD) * DXS * WSCALE;      // kg in this strip

// compartments: [x0, x1] in metres from the stem, the bulkhead at the aft end of each, and how high that bulkhead runs above the keel
const COMP = []; { let x = 0; SH.COMP_FT.forEach((ft, i) => { COMP.push({ i, x0: x, x1: x + ft * D.FT, name: SH.NAMES[i], perm: SH.PERM[i] }); x += ft * D.FT; }); COMP.push({ i: 15, x0: x, x1: LOA, name: SH.NAMES[15], perm: SH.PERM[15] }); }
const BULK = COMP.slice(0, 15).map((c, j) => ({ j, xb: c.x1, letter: SH.BULK[j], deck: SH.TOP[j], top: TD + (SH.TOP[j] === "D" ? SH.D_WL : SH.E_WL) + sheer(c.x1) }));
for (const c of COMP) { c.s0 = Math.max(0, Math.round(c.x0 / DXS)); c.s1 = Math.min(NS, Math.round(c.x1 / DXS)); if (c.s1 <= c.s0) c.s1 = c.s0 + 1; c.xm = (c.x0 + c.x1) / 2; c.wid = 2 * halfB(c.xm, TD + 3); }

// A body is a run of strips that floats (or doesn't) on its own: the whole ship, or one of the pieces once she has broken.
function makeBody(s0, s1) {
  let m = 0, mx = 0; for (let i = s0; i < s1; i++) { m += STRIP[i].w; mx += STRIP[i].w * STRIP[i].xb; }
  const xcg = mx / m; let I = 0; for (let i = s0; i < s1; i++) I += STRIP[i].w * Math.pow(STRIP[i].xb - xcg, 2);
  return { s0, s1, m, xcg, I: I * 1.6 + m * 40, zc: -TD, th: 0, vz: 0, om: 0, X: 0, vx: 0, comps: COMP.filter((c) => c.xm >= s0 * DXS && c.xm < s1 * DXS), sunk: false, down: 0 };
}
// height of the keel line at xb for a body's pose (world z, sea level 0, up positive). Pitch th is positive bow down.
const keelZ = (b, xb) => b.zc - (b.xcg - xb) * Math.sin(b.th);
const immersion = (b, s, eta) => (eta - keelZ(b, s.xb)) / Math.max(0.12, Math.cos(b.th)) + 0;
// water in a compartment below a level w (world z)
function volBelow(b, c, w) { let v = 0; const cs = Math.max(0.12, Math.cos(b.th)); for (let i = c.s0; i < c.s1; i++) { const s = STRIP[i]; v += areaAt(s, (w - keelZ(b, s.xb)) / cs); } return v * DXS * c.perm; }
function levelOf(b, c) { if (c.V <= 1e-6) return -1e9; let lo = keelZ(b, c.x0), hi = lo; lo = Math.min(lo, keelZ(b, c.x1)) - 2; hi = Math.max(keelZ(b, c.x0), keelZ(b, c.x1)) + 34; if (volBelow(b, c, hi) <= c.V) return hi; for (let k = 0; k < 18; k++) { const mid = 0.5 * (lo + hi); if (volBelow(b, c, mid) < c.V) lo = mid; else hi = mid; } return 0.5 * (lo + hi); }
const capOf = (c) => { let v = 0; for (let i = c.s0; i < c.s1; i++) v += STRIP[i].full; return v * DXS * c.perm; };
for (const c of COMP) { c.cap = capOf(c); c.V = 0; c.w = -1e9; c.holes = []; c.open = 0; c.spill = 0; c.inflow = 0; }

// forces on a body: buoyancy strip by strip against a sea surface eta(xb), its own weight, and the water it has shipped
function hydro(b, eta) {
  let F = 0, M = 0; const cs = Math.cos(b.th), g = GR;
  for (let i = b.s0; i < b.s1; i++) { const s = STRIP[i], buoy = RHO * g * areaAt(s, immersion(b, s, eta ? eta(s.xb) : 0)) * DXS, arm = (b.xcg - s.xb) * cs; s.net = buoy - s.w * g; F += s.net; M -= s.net * arm; }
  for (const c of b.comps) { const wt = RHO * g * c.V, arm = (b.xcg - c.xm) * cs; F -= wt; M += wt * arm; }
  return [F, M];
}
// sagging and hogging: the worst bending moment along the body and where it is
function bending(b) {
  const n = b.s1 - b.s0, load = new Float64Array(n); for (let i = b.s0; i < b.s1; i++) load[i - b.s0] = STRIP[i].net;
  for (const c of b.comps) { const wt = RHO * GR * c.V, k = Math.max(1, Math.min(b.s1, c.s1) - Math.max(b.s0, c.s0)); for (let i = Math.max(b.s0, c.s0); i < Math.min(b.s1, c.s1); i++) load[i - b.s0] -= wt / k; }
  let tot = 0, mom = 0; for (let i = 0; i < n; i++) { tot += load[i]; mom += load[i] * i; } const a = tot / n, sl = n > 1 ? (mom - tot * (n - 1) / 2) / ((n * (n * n - 1)) / 12) : 0;      // take out the unbalanced part: that goes into moving the body, not bending it
  let sh = 0, bm = 0, best = 0, at = 0; for (let i = 0; i < n; i++) { sh += load[i] - a - sl * (i - (n - 1) / 2); bm += sh * DXS; if (Math.abs(bm) > Math.abs(best)) { best = bm; at = i; } }
  return { M: best, xb: (b.s0 + at + 1) * DXS };
}

// one step of flooding for a body. sea(xb) is the sea level outside, lap is how much higher than that the waves reach.
function floodStep(b, dt, sea, lap) {
  const cs = Math.max(0.12, Math.cos(b.th)), cl = b.comps;
  for (const c of cl) { c.w = levelOf(b, c); c.q = 0; c.spill = 0; c.inflow = 0; c.A = Math.max(c.cap / 40, c.V > 1e-6 ? (volBelow(b, c, c.w + 0.15) - volBelow(b, c, c.w - 0.15)) / 0.3 : 0); }      // c.A: the area of the water's surface in there, so no flow can overshoot the level it is heading for
  for (const c of cl) {
    const eta = sea(c.xm);
    for (const h of c.holes) { const zh = keelZ(b, h.xb) + h.z * cs, out = Math.max(eta, zh), inn = Math.max(c.w, zh), dh = out - inn; if (Math.abs(dh) > 1e-4) { const q = Math.min(PH.CD_HOLE * h.a * Math.sqrt(2 * GR * Math.abs(dh)), (0.5 * Math.abs(dh) * c.A) / (c.holes.length * dt)) * Math.sign(dh); c.q += q; if (q > 0) c.inflow += q; } }
    // over the side: once the sea is above the weather deck it pours down the hatches and vents
    const zd = keelZ(b, c.xm) + deckH(c.xm) * cs, over = eta + lap - zd; if (over > 0 && c.w < eta) { const q = 1.7 * (c.x1 - c.x0) * PH.DOWN_W * Math.pow(over, 1.5); c.q += q; c.inflow += q; }
  }
  // over the bulkhead tops: the ice cube tray
  for (let k = 0; k < cl.length - 1; k++) {
    const a = cl[k], c = cl[k + 1], bk = BULK[a.i]; if (bk.gone) { const zb = keelZ(b, bk.xb), dv = Math.max(c.w, zb) - Math.max(a.w, zb); if (Math.abs(dv) > 0.01) { const don = dv > 0 ? c : a, rec = dv > 0 ? a : c, q = Math.min(30 * Math.sqrt(2 * GR * Math.abs(dv)), (0.3 * don.V) / dt, (0.5 * (rec.cap - rec.V)) / dt, (0.4 * Math.abs(dv) * a.A * c.A) / ((a.A + c.A) * dt)) * Math.sign(dv); a.q += q; c.q -= q; } continue; }      // no wall left: the two find one level, without the sums overshooting
    // in a seaway the water inside surges, so it starts slopping over a bulkhead top before it has properly reached it
    const zt = keelZ(b, bk.xb) + bk.top * cs, hi = Math.max(a.w, c.w), lo = Math.min(a.w, c.w), slop = hi > zt - 6 ? lap * PH.SLOP : 0, hu = hi + slop - zt; if (hu <= 0) continue;
    const hd = Math.max(0, lo - zt), q = 1.7 * a.wid * PH.SPILL_W * (b.piece ? 25 : 1) * (hi < zt ? 0.3 : 1) * Math.pow(hu, 1.5) * Math.sqrt(Math.max(0, 1 - hd / hu)), dir = a.w > c.w ? 1 : -1;
    a.q -= q * dir; c.q += q * dir; if (dir > 0) { c.spill += q; a.over = true; } else { a.spill += q; c.over = true; }
  }
  for (const c of cl) c.V = Math.min(c.cap, Math.max(0, c.V + c.q * dt));
}
// move a body one step: heave and pitch, heavily damped. Returns true while it still floats.
function bodyStep(b, dt, eta, calm) {
  const [F, M] = hydro(b, eta); let mf = 0; for (const c of b.comps) mf += RHO * c.V; const m = (b.m + mf) * 1.9, I = (b.I + mf * 900) * 1.7;
  const kz = RHO * GR * 5600 * ((b.s1 - b.s0) / NS), cz = (calm ? 1.6 : 0.5) * 2 * Math.sqrt(kz * m), kt = RHO * GR * 2.6e7 * Math.pow((b.s1 - b.s0) / NS, 3), ct = (calm ? 1.6 : 0.45) * 2 * Math.sqrt(kt * I);
  b.vz += ((F - cz * b.vz - 0.5 * RHO * 1.1 * 5200 * ((b.s1 - b.s0) / NS) * Math.abs(b.vz) * b.vz) / m) * dt; b.om += ((M - ct * b.om - 2.5e12 * ((b.s1 - b.s0) / NS) * Math.abs(b.om) * b.om) / I) * dt;
  b.zc += b.vz * dt; b.th += b.om * dt; b.th = Math.max(-1.45, Math.min(1.45, b.th));
  return F;
}
