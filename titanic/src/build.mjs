import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 1200, H = 720;

// Truth: the ship. Dimensions, draught, displacement, the sixteen compartments and the deck each bulkhead stopped at are from the British
// Wreck Commissioner's report (1912). Crush strength of the bow is one number fitted to the builder's own evidence at that inquiry
// (Edward Wilding: a square hit at about 22 knots folds 80 to 100 ft of bow). Iceberg sizes and masses are the Canadian Ice Service classes.
// Toy: the hull shape (drawn by eye to hit the right displacement), deck sheer, how leaky a dented seam is, how freely water gets past a
// bulkhead top, where the hull snaps, how the helm answers, and where the berg sat relative to the bow. Depth of the sea is squashed.
const FT = 0.3048, KN = 0.514444;
const SHIP = {
  L: 269.1, LBP: 259.8, B: 28.19, T: 10.54, DISP: 52310 * 1016.05, DC: 19.74, DBOAT: 28.2, FUN: 53.3,
  E_WL: 11 * FT, D_WL: 20 * FT,                                   // E and D decks above the load waterline, amidships
  COMP_FT: [46, 45, 51, 51, 54, 57, 57, 57, 60, 35, 69, 57, 63, 54, 57],      // stem to A, A to B ... O to P; the afterpeak is whatever is left
  NAMES: ["Forepeak", "Hold 1", "Hold 2", "Hold 3", "Boiler room 6", "Boiler room 5", "Boiler room 4", "Boiler room 3", "Boiler room 2", "Boiler room 1", "Engine room", "Turbine room", "Electric engines", "Tunnel", "Tunnel", "Afterpeak"],
  BULK: "ABCDEFGHJKLMNOP", TOP: "DDEEEEEEEDDDDDD",                // which deck each of the fifteen bulkheads ran up to
  PERM: [0.6, 0.63, 0.63, 0.63, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.85, 0.7, 0.7, 0.6],      // how much of each space water can actually fill
  SHEER_F: 2.6, SHEER_A: 1.2,                                     // decks rise towards the ends (toy)
  K_STEEL: 52.6e6, S0: 3.57, SX: 24.4, SP: 0.39, SMAX: 6.0        // crush: force = K x steel area at the fold, area = S0 (x / SX)^SP up to SMAX
};
const NIGHT = { kn: 22.5, sea: 0, berg: 3, helm: 1 };
const BERG = { LEN: [5, 12, 40, 110, 170, 210], HGT: [1, 3.5, 10, 23, 55, 85], NAME: ["Growler", "Bergy bit", "Small berg", "Medium berg", "Large berg", "Very large berg"] };
const SEA = { HS: [0, 0.3, 0.9, 1.9, 3.3, 5.5, 8.5], NAME: ["Flat calm", "Ripples", "Slight", "Moderate", "Rough", "Very rough", "Storm"] };
const PHYS = { RHO: 1025, G: 9.81, CD_HOLE: 0.6, SEAM_GAP: 0.26, SEAM_D0: 0.02, TEAR: 1.6, SPILL_W: 0.019, DOWN_W: 0.03, M_ULT: 3.3e9, BOILER_G: 0.57, SIGHT: 460, AIM: 0.856, DEPTH: 100, ICE_SHARE: 0.1, ICE_T: 1.0e6, ICE_Q0: 7.0e7, ICE_QA: -0.45, ICE_QB: 2.1, ICE_QBE: 1.19, SKIN: 4, SLOP: 0.6, SPAWN: 140 };

const TANK = { x0: -128, x1: 128, y0: -40, y1: 70, ax: -30, ax0: -30 };
const TEXT = {
  idle: "Set the speed, the sea and the size of the ice, then Spawn iceberg to drop one right in front of her. Or press The real night for 14 April 1912 as near as anyone knows it.",
  spawn: "Iceberg dead ahead, #D m off. #H #T seconds.",
  sightHelm: "Iceberg right ahead, #D m off. Hard a-starboard: in 1912 that order put the tiller to starboard and swung her head to port. At #K knots that is #T seconds.",
  sightRam: "Iceberg right ahead, #D m off. Holding course. #T seconds.",
  miss: "She swings clear with about #M m to spare. The dullest possible outcome, and the best one.",
  graze: "Her head swings to port and the ice grinds down her starboard side. On deck, hardly a shudder. Ten feet above the keel the plates are being pushed in and the riveted seams are opening.",
  grazeHard: "Her head swings to port, not nearly far enough, and she takes the ice on the starboard bow at #K knots. That is not a graze.",
  ram: "Straight in. The bow is doing what a bow does when it meets something that will not move.",
  crush: "The bow has folded back #C m (#F ft), at up to #G g.",
  boilers: "Past #B g: more than the boiler seatings were good for. The boilers have torn loose and the funnels have gone with them.",
  bergbreak: "The ice comes apart before the ship does: #M tonnes is not much against 52,000 of steel.",
  dent: "Dented, not opened. Nothing is coming in.",
  ice: "The ice: a gouge #G m deep, and about #T tonnes of it broken away. That is #P of the berg.",
  iceNight: "The ice lost about #T tonnes off its face. On the real night some of it landed on her forward well deck: a couple of tons, two of the crew said.",
  open: "Open to the sea: #N. That is #Q of sixteen. The builders' promise was that she floats with any two flooded, or the first four.",
  open5: "Open to the sea: #N. That is #Q of sixteen, and she was only ever promised four.",
  spill: "Now watch the tray. Water is over the top of bulkhead #L and pouring into the #N. Nothing holed that space: the bow has sunk far enough for the sea to climb over a wall that stops at #E deck.",
  spill2: "Over bulkhead #L and into the #N. Same again: a wall that stops at #E deck.",
  spillLeak: "Now watch the tray. Water is over the top of bulkhead #L and pouring into the #N, which until now only had a trickle coming in through the hull. The bow has sunk far enough for the sea to climb over a wall that stops at #E deck.",
  brk: "Her back breaks #X m from the stem, #W. The stern is hanging in the air and the hull cannot carry it.",
  goneNight: "Gone at #C, #H after the hit. The real ship went at 02:20, 2 h 40 min after.",
  gone: "Gone at #C, #H after the hit.",
  rest: "On the bottom. The real one lies about 3,800 m down; this tank is #D m deep, or she would still be falling.",
  afloat: "She has stopped going down: #Q flooded, the bow #F m low, and the sea still short of the next bulkhead top. Not pretty, but she floats.",
  dry: "Nothing is coming in. She steams on.",
  cow: "Gertie is fine."
};

const PLATE = { x: -128, y: -40, w: 256, d: 110, r: 2 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.8, 0), [-128, 70, -54], [128, -40, -54], [-128, -40, -54], [-128, 70, 24], [128, -40, 8], [128, 70, 26], [-128, -40, 8]], W, H, { pad: 6, azimuth: -58, elevation: 19 });
const DATA = { W, H, P, PLATE };
Object.assign(DATA, { SHIP, PHYS, BERG, SEA, NIGHT, FT, KN, TANK, TEXT });
const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, -12], plate: null, shadowBox: [-128, -40, -56, 128, 70, 50] });
const { box, cyl, prism, circle, lathe, tube, sphere, loft, roundPoly, rrect, tris } = E;
E.bindTools(stage);
const xbtn = stage.querySelector('[data-mk="xray"]');
const setX = (on) => { E.setXray(on); if (xbtn) xbtn.setAttribute("aria-pressed", String(on)); };
const sceneG = stage.querySelector('[data-part="scene"]');
const iso = (p) => E.project(p), depthOf = (p) => E.depthOf(p);
const shakeEls = [stage.querySelector(".mk-gl"), stage.querySelector(".mk-over")];
// a tap on the stage that isn't a drag or a press on the toolbar
const onTap = (fn) => { let d0 = null; stage.addEventListener("pointerdown", (ev) => { d0 = ev.target.closest(".mk-tools,button,a") ? null : [ev.clientX, ev.clientY]; }); stage.addEventListener("pointerup", (ev) => { if (d0 && Math.hypot(ev.clientX - d0[0], ev.clientY - d0[1]) < 6) fn(ev); d0 = null; }); };
// 3x4 matrix for a cached object turning about a vertical axis through (cx, cy)
const rotZ = (cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, cx - c * cx + s * cy, cy - s * cx - c * cy, 0]; };
const mixHex = (a, b, t) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, "0")).join(""); };
const setShake = (x, y) => { const t = x || y ? "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)" : ""; for (const e of shakeEls) if (e.style.transform !== t) e.style.transform = t; };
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

// ===================== one voyage: sight the berg, turn or don't, hit or miss, flood, float or founder =====================
const seaHs = (s) => { const k = Math.min(5, Math.floor(s)), f = s - k; return lerp(D.SEA.HS[k], D.SEA.HS[k + 1], f); };
// how far off the berg is spotted: further for a tall berg, further again with a little sea breaking round its foot, shorter in spray
const sightDist = (cfg) => { const h = bergDims(cfg.berg).hgt, s = cfg.sea, seaF = s <= 3 ? 1 + 0.12 * s : Math.max(0.7, 1.36 - 0.22 * (s - 3)); return PH.SIGHT * Math.min(1.6, Math.max(0.3, Math.sqrt(h / 23))) * seaF * (cfg.berg < 1.5 && s > 3 ? 0.6 : 1); };
const BSEED = [11, 5, 19, 7, 23, 31];
function newSim(cfg) {
  for (const c of COMP) { c.V = 0; c.holes = []; c.w = -1e9; c.over = false; c.spill = 0; c.inflow = 0; } for (const k of BULK) k.gone = false;
  const body = makeBody(0, NS), sp = makeShipPlan(cfg.kn), bg = makeBerg(cfg.berg, BSEED[Math.round(cfg.berg)]), dm = newDamage();
  const [ylo, yhi] = bergHalfY(bg, 0); let rmin = 0; for (let k = 0; k < NK; k++) if (Math.abs(bg.sn[k]) < 0.2 && bg.cs[k] < 0) rmin = Math.max(rmin, bergR(bg, 0, k));
  const sight = cfg.spawn ? PH.SPAWN : sightDist(cfg);      // spawned: dropped in front of her, close enough to see at once
  bg.X = body.xcg + sight + rmin; bg.Y = cfg.helm && !cfg.spawn ? PH.AIM * (yhi - ylo) - yhi : -(ylo + yhi) / 2; sp.helm = cfg.helm ? 1 : 0;
  return { cfg, t: 0, phase: "run", sp, bg, dm, bodies: [body], sight, rmin, tHit: -1, tLast: 0, acc: 0, hs: seaHs(cfg.sea), events: [], tSunk: -1, tFloat: -1, tBreak: -1, breakXb: 0, breakAng: 0, peakG: 0, uHit: 0, stable: 0, assessT: 0, done: false, maxTrim: 0, floodT: 0, tMiss: -1, missBy: 0, dmin: 1e9, vLast: 0, vT: 0, spilled: {} };
}
const ev = (S, name, data) => S.events.push({ name, t: S.t, ...(data || {}) });
// advance the plan motion (the ship and the berg on the sea) by exactly h seconds
function planTick(S, h) {
  const sp = S.sp, bg = S.bg, xcg = S.bodies[0].xcg;
  steer(sp, h, S.t); const touched = collideStep(sp, bg, S.dm, h, xcg); planStep(sp, bg, h);
  if (touched) { S.tLast = S.t; if (S.tHit < 0) { S.tHit = S.t; S.uHit = sp.u; S.phase = "hit"; if (S.cfg.helm) sp.helm = -1; ev(S, "hit"); } }
  if (bg.broken && !bg.gone) { bg.gone = true; ev(S, "bergbreak"); }
  if (S.tHit >= 0) { sp.u -= 0.0016 * sp.u * Math.abs(sp.u) * h; if (sp.helm < 0 && S.t - S.tHit > 25) sp.helm = 0; }      // engines stopped: she coasts
  if (sp.g > S.peakG) S.peakG = sp.g;
}
function breakBody(S, b, xb) {
  const k = Math.max(b.s0 + 6, Math.min(b.s1 - 6, Math.round(xb / DXS))), A = makeBody(b.s0, k), B = makeBody(k, b.s1);
  for (const n of [A, B]) { n.th = b.th; n.zc = keelZ(b, n.xcg); n.vz = b.vz; n.om = b.om; n.X = b.X + (b.xcg - n.xcg) * Math.cos(b.th); n.vx = b.vx; n.piece = true; }
  for (const c of COMP) if (c.x0 < k * DXS + 6 && c.x1 > k * DXS - 6) c.holes.push({ xb: k * DXS, z: 2, a: 90 }, { xb: k * DXS, z: 12, a: 90 });
  for (const bk of BULK) if (Math.abs(bk.xb - k * DXS) < 34) bk.gone = true;      // the tear takes the nearest bulkheads with it
  for (const c of B.comps) c.holes.push({ xb: c.xm, z: 6, a: 3 });      // and everything behind the tear leaks: shaft tunnels, pipes, sprung decks
  A.aft = true; B.fore = true; return [A, B];
}
// the vertical life of the ship: flooding, sinking, trimming, breaking. dt in sim seconds; calm = time-lapse, so no wave-by-wave motion
function floatTick(S, dt, eta, calm) {
  const lap = 0.45 * S.hs, out = [];
  for (const b of S.bodies) {
    if (b.down) { out.push(b); continue; }
    if (b.sunk) {      // on her way to the bottom, then settling onto it
      const lowOf = () => Math.min(keelZ(b, b.s0 * DXS), keelZ(b, b.s1 * DXS));
      if (!b.land) {
        const vt = b.fore ? 7 : 10, tgt = b.fore ? 0.72 : 0.42; b.vz += ((-vt - b.vz) * 0.5) * dt; b.zc += b.vz * dt; b.th += (tgt - b.th) * Math.min(1, 0.35 * dt); b.X += (b.fore ? -1 : 2.5) * Math.sin(b.th) * dt * 2;
        if (lowOf() < -PH.DEPTH + 2) { b.land = S.t; b.vz = 0; ev(S, "bottom", { fore: !!b.fore, aft: !!b.aft, s0: b.s0 }); }
      } else {
        const tgt = b.fore ? -0.04 : 0.05; b.th += (tgt - b.th) * Math.min(1, 0.22 * dt); b.zc += -PH.DEPTH + 2 - lowOf();
        if (Math.abs(b.th - tgt) < 0.035) { b.down = S.t; ev(S, "settle", { s0: b.s0 }); }
      }
      out.push(b); continue;
    }
    floodStep(b, dt, (xb) => (eta && !calm ? eta(xb, b) : 0), lap);
    bodyStep(b, dt, eta && !calm ? (xb) => eta(xb, b) : null, calm);
    // is any of her still above water? (A broken piece standing on end counts as gone: nothing is left to hold the air in.)
    let top = -1e9; for (let i = b.s0; i < b.s1; i += 2) { const s = STRIP[i]; top = Math.max(top, keelZ(b, s.xb) + s.d * Math.cos(b.th)); }
    if (top < -3 || (b.th > 1.2 && top < 12) || b.zc < -75 || (b.piece && Math.abs(b.th) > 1.0)) { b.sunk = true; ev(S, "under", { fore: !!b.fore, aft: !!b.aft }); out.push(b); continue; }
    // does she break?
    if (!b.piece && Math.abs(b.th) > 0.03) { const bm = bending(b); b.bm = bm.M; if (Math.abs(bm.M) > PH.M_ULT) { S.tBreak = S.t; S.breakXb = bm.xb; S.breakAng = b.th; ev(S, "break", { xb: bm.xb }); const [A, B] = breakBody(S, b, bm.xb); out.push(A, B); continue; } }
    out.push(b);
  }
  S.bodies = out;
}
// everything for one small step. Returns nothing; read S.
function simTick(S, h, eta) {
  const sp = S.sp, moving = S.phase === "run" || S.phase === "hit";
  if (moving) planTick(S, h); else if (S.tHit >= 0 && Math.abs(sp.u) > 0.05) { sp.u -= 0.004 * sp.u * Math.abs(sp.u) * h + (sp.u < 0 ? 0.03 : 0.004) * sp.u * h; sp.r += ((-0.02 * sp.psi - sp.r) * Math.min(1, h * 0.5)); sp.v *= 1 - Math.min(1, h * 0.3); planStep(sp, S.bg, h); }      // she runs on for a while after the ice has gone astern
  if (S.tHit >= 0 && S.t - S.assessT > 0.1 && S.t - S.tLast < 0.3) { S.assessT = S.t; const holes = assess(S.dm, S.bg); for (const c of COMP) c.holes = holes[c.i].concat(c.holes.filter((q) => q.a === 90)); }
  S.t += h;
  if (S.phase === "run") {
    const dist = Math.hypot(S.bg.X - sp.X, S.bg.Y - sp.Y); if (dist < S.dmin) S.dmin = dist; if (sp.psi > 0.7) sp.helm = 0;      // far enough round: steady her
    const aft = (S.bg.X - sp.X) * Math.cos(sp.psi) + (S.bg.Y - sp.Y) * Math.sin(sp.psi) < -(LOA - S.bodies[0].xcg) - 15;      // the ice is behind the stern
    if (dist > S.dmin + 30 || aft) { S.phase = "miss"; S.tMiss = S.t; S.done = true; ev(S, "miss"); }
  } else if (S.phase === "hit") {
    if ((S.t - S.tLast > 3 && sp.g < 0.01) || S.bg.gone || S.t - S.tHit > 24 || (Math.abs(sp.u) < 0.6 && S.t - S.tHit > 5)) { if (S.dm.crush > 6 && !S.bg.gone && Math.abs(sp.u) < 1.5) sp.u = -1.1;      // what is left of the bow springs back off the ice
      S.phase = "flood"; const holes = assess(S.dm, S.bg); for (const c of COMP) c.holes = holes[c.i]; S.nOpen = COMP.filter((c) => c.holes.length).length; S.area = COMP.reduce((a, c) => a + c.holes.reduce((q, hh) => q + hh.a, 0), 0); ev(S, "assess"); if (!S.nOpen) { S.phase = "float"; S.tFloat = S.t; S.done = true; } }
  }
  if (S.tHit >= 0 && S.phase !== "miss") {
    const live = S.bodies.filter((b) => !b.down).length;
    if (live) floatTick(S, h, eta, S.phase !== "hit" && !S.realtime);
    const b0 = S.bodies[0]; S.maxTrim = Math.max(S.maxTrim, Math.abs(b0.th));
    for (const c of COMP) if (c.i >= 5 && c.spill > 0.4 && !S.spilled[c.i] && c.holes.reduce((q, hh) => q + hh.a, 0) < 0.2) { S.spilled[c.i] = true; ev(S, "spill", { into: c.i }); }      // only the ones nothing holed: those are the story
    if (S.phase === "flood") {
      if (S.bodies.every((b) => b.sunk || b.down)) { S.phase = "plunge"; S.tSunk = S.t; ev(S, "gone"); }
      else if (S.bodies.length === 1 && S.t - S.vT > 600) { let v = 0; for (const c of COMP) v += c.V; if (Math.abs(v - S.vLast) < 25 && S.t - S.tHit > 900) { S.phase = "float"; S.tFloat = S.t; S.done = true; ev(S, "afloat"); } S.vLast = v; S.vT = S.t; }      // nothing more coming in: she has found her level
    } else if (S.phase === "plunge") { if (S.bodies.every((b) => b.down)) { S.phase = "down"; S.done = true; ev(S, "rest"); } }
  }
}

// ===================== the stage: a block of the North Atlantic, and what is drawn in it =====================
const U = 0.5;                                              // one unit on the stage is two metres
const TK = D.TANK, ZF = -PH.DEPTH * U;
const cfg = { ...D.NIGHT };
let S = null, now = 0, simRate = 1, running = false, frame = [0, 0], seaT = 0, verdict = "", lastShot = "";
const say = (t) => { if (t !== lastShot) { lastShot = t; document.querySelector("#shot").textContent = t; } };
const rnd = mulberry(1912); const rn = () => rnd();
// ---- waves: a handful of swells, sized by the sea state. Heights in metres, used by the ship and (the same numbers) by the shader ----
let WAVES = [];
function setWaves(hs) {
  WAVES = []; if (hs <= 0.01) hs = 0.04;
  const tp = Math.max(2.2, 4 * Math.sqrt(hs)), lam = 1.56 * tp * tp, set = [[1.5, 0.55, 0.2], [1, 1, -0.25], [0.68, 0.7, 0.5], [0.46, 0.5, -0.6], [0.3, 0.36, 0.9], [0.2, 0.26, -0.1]];
  let sum = 0; for (const q of set) sum += q[1] * q[1]; const k0 = (hs / 4) / Math.sqrt(sum / 2);
  set.forEach((q, i) => { const L = lam * q[0], k = 6.2832 / L, a = Math.PI + q[2] * 0.7; WAVES.push({ dx: Math.cos(a), dy: Math.sin(a), k, amp: q[1] * k0, om: Math.sqrt(9.81 * k), ph: i * 1.7 }); });
}
const etaW = (X, Y, t) => { let z = 0; for (const w of WAVES) z += w.amp * Math.sin(w.k * (w.dx * X + w.dy * Y) - w.om * t + w.ph); return z; };
// world metres to stage units, with the stage riding along with the ship. The sums have +Y to port; the stage's own y runs the other way round, so Y is turned over here and port comes out on her left.
const toStage = (X, Y, Z) => [(X - frame[0]) * U + TK.ax, (frame[1] - Y) * U, Z * U];
const inTank = (p, m) => p[0] > TK.x0 + (m || 0) && p[0] < TK.x1 - (m || 0) && p[1] > TK.y0 + (m || 0) && p[1] < TK.y1 - (m || 0);
const PAL = lightTheme
  ? { Deep: [0.05, 0.25, 0.4], Shal: [0.16, 0.56, 0.68], SkyA: [0.62, 0.78, 0.93], SkyB: [0.86, 0.92, 0.97], Sun: [1.0, 0.95, 0.8], Abs: [0.03, 0.012, 0.009], FoamCol: [0.97, 0.99, 1] }
  : { Deep: [0.012, 0.055, 0.105], Shal: [0.05, 0.25, 0.34], SkyA: [0.05, 0.08, 0.15], SkyB: [0.22, 0.3, 0.42], Sun: [0.75, 0.82, 0.95], Abs: [0.032, 0.014, 0.01], FoamCol: [0.82, 0.9, 0.97] };
E.water = { on: true, x0: TK.x0, x1: TK.x1, y0: TK.y0, y1: TK.y1, floor: ZF, nx: 150, ny: 48, pal: PAL, waves: [], t: 0, off: [0, 0], rip: 0.2, crest: 0.6, holes: [] };
function waterUniforms() {
  E.water.waves = WAVES.map((w) => [w.dx, -w.dy, w.k / U, w.amp * U, w.om, w.ph - (w.k * w.dx * TK.ax) / U, 0.35]);
  E.water.off = [frame[0] * U, -frame[1] * U]; E.water.t = seaT; const hs = S ? S.hs : 0;
  E.water.rip = 0.1 + Math.min(0.5, hs * 0.09); E.water.crest = hs < 1.2 ? 9 : Math.max(0.28, 0.75 - hs * 0.06);
}
// the sea bed: sand, a few rocks that slide past while she is under way
const ROCKS = Array.from({ length: 46 }, () => ({ x: rn() * (TK.x1 - TK.x0), y: TK.y0 + 6 + rn() * (TK.y1 - TK.y0 - 12), r: 1.2 + rn() * 3.2, h: 0.5 + rn() * 1.4, c: rn() }));
const SAND = lightTheme ? "#c9b78f" : "#6f6654", SAND2 = lightTheme ? "#a8966f" : "#4b4538";
function seabed() {
  const o = [prism(rrect(TK.x0, TK.x1, TK.y0, TK.y1, 2, 4), "z", ZF - 5, ZF, SAND2, { cap: SAND, mat: "concrete", bevel: 0.5 })];
  const L = TK.x1 - TK.x0; for (const r of ROCKS) { let x = (((r.x - frame[0] * U) % L) + L) % L + TK.x0; if (x < TK.x0 + r.r + 1 || x > TK.x1 - r.r - 1) continue; let y = r.y - ((frame[1] * U) % 1) * 0; o.push(lathe([[r.r, 0], [r.r * 0.78, r.h * 0.62], [r.r * 0.3, r.h], [0, r.h]], r.c > 0.5 ? SAND2 : lightTheme ? "#8f8468" : "#3d3a33", { c: [x, y, ZF], seg: 7, mat: "concrete" })); }
  return o;
}

// ===================== the ship as something to look at =====================
const C_RED = "#8a2f27", C_BLK = "#17181b", C_WHT = lightTheme ? "#f2f0ea" : "#e9e6de", C_WOOD = "#b48d5c", C_BUFF = "#d8a15a", C_GUT = "#2b2622", C_LAMP = "#ffd58a";
const riseAt = (xb) => (xb < 46 || xb > 238 || (xb > 60 && xb < 207) ? 2.76 : 1.05);        // forecastle, poop and bridge deck stand a deck higher than the wells
const hash1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const RINGX = (() => { const a = [0.35, 1.4, 2.8]; for (let x = 4.5; x < LOA - 1; x += 2.5) a.push(x); a.push(LOA - 0.6); return a; })();
// one cross-section of the hull at xb, as [y, z] points in metres with a colour each. Starboard is positive y here (the stage's y runs to starboard).
function section(xb, dm, crush) {
  const k = keelH(xb), dC = deckH(xb), top = dC + riseAt(xb), lv = [], ib = Math.min(NB, Math.max(0, Math.round(xb)));
  [k + 0.5, k + 1.7, 3.6, 6, 8.4, TD - 0.25, TD + 0.75, 13.2, dC - 0.06, dC + 0.06, top].forEach((z0, i) => { const z = Math.min(top, Math.max(z0, k + 0.12 * (i + 1), lv.length ? lv[lv.length - 1][0] + 0.02 : 0)); lv.push([z, z <= TD - 0.2 ? C_RED : i < 9 ? C_BLK : C_WHT]); });      // always the same number of points, so the sections line up
  const pts = [[0, k, C_RED]], n = lv.length, side = (sg) => lv.map(([z, c]) => { let b = halfB(xb, Math.min(z, dC)); if (dm) { const s = sg > 0 ? 0 : 1, d0 = dm.d[0][s][ib], d1 = dm.d[1][s][ib]; b -= Math.min(b * 0.9, d0 * Math.exp(-Math.pow((z - ZLO) / 3.2, 2)) + d1 * Math.exp(-Math.pow((z - ZHI) / 4, 2))); } return [sg * b, z, c]; });
  const st = side(-1), pt = side(1), bt = Math.max(0.05, Math.abs(st[n - 1][0]));
  for (const q of st) pts.push(q); pts.push([-Math.max(0, bt - 0.3), top + 0.02, C_WOOD], [Math.max(0, bt - 0.3), top + 0.02, C_WOOD]); for (let i = n - 1; i >= 0; i--) pts.push(pt[i]);
  return pts;
}
// the hull between two stations, folded where the bow has been crushed
function hullLoft(xa, xb2, dm, crush, capA, capB, shell, coarse) {
  const xs = RINGX.filter((x, i) => x > xa + 0.4 && x < xb2 - 0.4 && (!coarse || i % 5 === 0 || x < crush * 1.4)); if (xa > 0.5) xs.unshift(xa); if (xb2 < LOA - 1) xs.push(xb2);
  const rings = [], vcol = [];
  xs.forEach((x, r) => {
    let sec = section(x, dm, crush), xd = x;
    if (crush > 0 && x < crush) {        // folded: pushed back against the fold line, mushroomed out past the width the hull has there, torn and wrinkled
      const f = section(crush, null, 0), h = hash1(r * 3.1), w = (0.9 + 0.9 * hash1(r * 7.7)) * (1 + Math.min(0.5, crush / 240)), n2 = f.length;
      xd = crush - (crush - x) * PH.ICE_SHARE * 0.85 - (h - 0.5) * 1.6;      // what is left of the bow is a wad of steel sitting in the hollow it punched in the ice sec = sec.map((q, i) => { const j2 = hash1(r * 1.3 + i * 0.7), edge = i > 1 && i < n2 - 2; return [f[i][0] * w * (0.7 + 0.7 * j2) + (edge ? (j2 - 0.5) * 3 : 0), Math.max(keelH(crush), q[1] * 0.55 + f[i][1] * 0.45 + (edge ? (hash1(r * 5.3 + i * 2.1) - 0.5) * 5.5 : 0) + (h - 0.5) * 1.6), hash1(r * 2.9 + i) > 0.6 ? "#5a4a40" : hash1(r + i * 4.1) > 0.5 ? "#2a2523" : q[2]]; });
    } else if (crush > 0 && x < crush * 1.34) { const a = 1 - (x - crush) / (crush * 0.34 + 0.01); sec = sec.map((q, i) => [q[0] * (1 + 0.07 * a * Math.sin(x * 1.7 + i)), q[1] + 0.35 * a * Math.sin(x * 2.3 + i * 1.3), q[2]]); }
    if ((capA && r === 0) || (capB && r === xs.length - 1)) sec = sec.map((q, i) => [q[0] * (0.9 + 0.12 * hash1(i * 3.3 + x)), q[1], q[2]]);
    rings.push(sec.map((q) => [-xd * U, q[0] * U, q[1] * U])); vcol.push(sec.map((q) => q[2]));
  });
  return loft(rings, C_BLK, { vcol, cap: C_GUT, crease: 0.55, mat: "paint", shell });
}
const FUNNELS = [75.3, 110, 145.7, 181.2];
// everything bolted on top, for the stretch of ship between xa and xb2
function topsides(xa, xb2, lightsOn, fallen) {
  const o = [], W = { mat: "paint", xhide: true }, seg = (x0, x1, fn) => { for (let x = Math.max(x0, xa); x < Math.min(x1, xb2) - 0.5; x += 11) { const e = Math.min(x + 11, x1, xb2); fn(x, e, (x + e) / 2); } };
  const dk = (x) => deckH(x) + 2.76;
  seg(58, 206, (x, e, m) => o.push(box(-e * U, -x * U, -(halfB(m, 20) - 0.5) * U, (halfB(m, 20) - 0.5) * U, dk(m) * U, (dk(m) + 2.8) * U, C_WHT, W)));
  seg(61, 200, (x, e, m) => o.push(box(-e * U, -x * U, -(BH2 - 1.6) * U, (BH2 - 1.6) * U, (dk(m) + 2.8) * U, (dk(m) + 5.6) * U, C_WHT, { ...W, cap: C_WOOD })));
  seg(64, 192, (x, e, m) => o.push(box(-e * U, -x * U, -(BH2 - 5.2) * U, (BH2 - 5.2) * U, (dk(m) + 5.6) * U, (dk(m) + 8.1) * U, C_WHT, W)));
  if (xa < 62 && xb2 > 62) o.push(box(-66 * U, -61.5 * U, -(BH2 + 0.6) * U, (BH2 + 0.6) * U, (dk(62) + 5.6) * U, (dk(62) + 8.4) * U, C_WHT, W));      // the bridge and its wings
  for (const [x0, x1] of [[70, 92], [166, 190]]) for (let x = x0; x < x1; x += 6) if (x > xa && x + 5 < xb2) for (const sg of [-1, 1]) o.push(box(-(x + 4.6) * U, -x * U, (sg * (BH2 - 1.4) - 0.7) * U, (sg * (BH2 - 1.4) + 0.7) * U, (dk(x) + 5.9) * U, (dk(x) + 6.9) * U, "#f4f1e8", { mat: "paint", bevel: 0.12, xhide: true }));      // boats
  for (const [x, h] of [[38, 62], [213, 60]]) if (x > xa && x < xb2) o.push(tube([[-x * U, 0, dk(x) * U], [-(x + 4.5) * U, 0, h * U]], [0.42, 0.16], "#8a6a3c", { seg: 7, mat: "satin", xhide: true }));
  FUNNELS.forEach((x, i) => { if (x > xa && x < xb2 && !fallen[i]) o.push(...funnelParts(x)); });
  if (lightsOn) for (const [z, x0, x1, inset] of [[TD + 3.6, 20, 250, 0], [TD + 6.3, 14, 255, 0], [23.9, 60, 204, 0.42], [26.8, 63, 198, 1.52]]) for (let x = Math.max(x0, xa + 1); x < Math.min(x1, xb2 - 4); x += 5.5) for (const sg of [-1, 1]) { const b = (z < 20 ? halfB(x + 1.5, z) : halfB(x + 1.5, 20)) - inset; o.push(box(-(x + 3.4) * U, -x * U, (sg * b - 0.06) * U + (sg > 0 ? 0 : -0.03), (sg * b + 0.06) * U + (sg > 0 ? 0.03 : 0), (z - 0.22) * U, (z + 0.22) * U, C_LAMP, { flat: true, bevel: 0, emit: [C_LAMP, lightTheme ? 0.15 : 0.9], xhide: true })); }
  return o;
}
function funnelParts(x, own) {
  const z0 = (deckH(x) + 2.76 + 7.6) * U, z1 = SH.FUN * U, rk = 4.2 * U, xb = own ? 0 : -x * U, sh = { shell: !own };
  return [tube([[xb, 0, z0], [xb - rk * 0.74, 0, z0 + (z1 - z0) * 0.74]], 3.3 * U, C_BUFF, { seg: 16, mat: "paint", ...sh }), tube([[xb - rk * 0.74, 0, z0 + (z1 - z0) * 0.74], [xb - rk, 0, z1]], 3.36 * U, "#141416", { seg: 16, mat: "paint", ...sh })];
}
// rudder and the three screws
function sternGear(xa, xb2) {
  const o = []; if (xb2 < LOA - 2) return o;
  o.push(prism([[-(LOA - 9) * U, 0.3 * U], [-(LOA - 2.5) * U, 0.3 * U], [-(LOA - 2.2) * U, 9.5 * U], [-(LOA - 8.4) * U, 9.5 * U]], "y", -0.35 * U, 0.35 * U, C_RED, { mat: "paint" }));
  for (const [x, y, z, r] of [[LOA - 11, 0, 2.6, 2.5], [LOA - 21, -5.4, 3.6, 3.5], [LOA - 21, 5.4, 3.6, 3.5]]) { o.push(lathe([[0, 0], [0.55 * U, 0.3 * U], [0.55 * U, 1.4 * U], [0, 1.7 * U]], "#b08d3c", { c: [-(x + 1.2) * U, y * U, z * U], axis: "x", seg: 8, mat: "gold" })); for (let b = 0; b < 3; b++) { const a = b * 2.094 + x; o.push(tris([[[-(x) * U, y * U, z * U], [-(x - 0.5) * U, (y + r * Math.cos(a - 0.35)) * U, (z + r * Math.sin(a - 0.35)) * U], [-(x + 0.5) * U, (y + r * Math.cos(a + 0.35)) * U, (z + r * Math.sin(a + 0.35)) * U]]], "#c9a24a", { mat: "gold" })); } }
  return o;
}
// inside, for the x-ray: the fifteen bulkheads, each to its own height, and the boilers
function innards(xa, xb2) {
  const o = [];
  for (const bk of BULK) if (bk.xb > xa + 1 && bk.xb < xb2 - 1 && !bk.gone) {
    const k = keelH(bk.xb), zs = [k + 0.5, k + 1.7, 3.6, 6, 8.4, 11, 13.5].filter((z) => z > k + 0.3 && z < bk.top - 0.4), ring = [[0, k * U]];
    for (const z of zs) ring.push([-halfB(bk.xb, z) * 0.98 * U, z * U]); ring.push([-halfB(bk.xb, bk.top) * 0.98 * U, bk.top * U], [halfB(bk.xb, bk.top) * 0.98 * U, bk.top * U]); for (let q = zs.length - 1; q >= 0; q--) ring.push([halfB(bk.xb, zs[q]) * 0.98 * U, zs[q] * U]);
    if (halfB(bk.xb, bk.top) > 0.5) o.push(prism(ring, "x", -(bk.xb + 0.22) * U, -(bk.xb - 0.22) * U, bk.deck === "E" ? "#e2b24c" : "#9aa3ad", { mat: "steel", bevel: 0 }));
  }
  for (let i = 4; i <= 9; i++) { const c = COMP[i]; if (c.xm < xa || c.xm > xb2) continue; const n = i === 9 ? 1 : 2; for (let r = 0; r < n; r++) for (const y of [-7.6, -2.6, 2.6, 7.6]) { const x = c.x0 + (c.x1 - c.x0) * ((r + 0.5) / n) + (S && S.boilersLoose ? -Math.min(6, S.boilerSlide || 0) : 0); o.push(lathe([[0, 0], [2.3 * U, 0.2 * U], [2.3 * U, 5.6 * U], [0, 5.8 * U]], "#4a4744", { c: [-(x + 2.9) * U, y * U, 4.4 * U], axis: "x", seg: 10, mat: "iron" })); } }
  for (const [x0, x1, col] of [[162, 175, "#5b6068"], [181, 190, "#6a6258"]]) if ((x0 + x1) / 2 > xa && (x0 + x1) / 2 < xb2) for (const y of [-5.5, 5.5]) o.push(box(-x1 * U, -x0 * U, (y - 3) * U, (y + 3) * U, 2.2 * U, 12.5 * U, col, { mat: "iron", bevel: 0.2 }));
  return o;
}
// 3x4 matrix that puts a body's local mesh (x = -xb, y to starboard, z above keel, all in stage units) into the tank. Positive roll puts the starboard rail down.
function bodyMatrix(b, sp, roll) {
  const th = b.th, ps = sp.psi + (b.yaw || 0), ph = roll + (b.rollX || 0), ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ps), sp2 = Math.sin(ps), cr = Math.cos(ph), sr = Math.sin(ph);
  // local (x, y, z) -> forward f = x, then roll about x, pitch (bow down), yaw
  const m = [ct * cp, sr * st * cp - cr * sp2, cr * st * cp + sr * sp2, ct * sp2, sr * st * sp2 + cr * cp, cr * st * sp2 - sr * cp, -st, sr * ct, cr * ct, 0, 0, 0];
  m[1] = -m[1]; m[3] = -m[3]; m[5] = -m[5]; m[7] = -m[7];      // the stage's y runs to starboard, the sums' Y to port: same turn, seen the right way round
  const cg = toStage(sp.X + b.X * Math.cos(sp.psi), sp.Y + b.X * Math.sin(sp.psi), b.zc), fx = b.xcg * U;
  m[9] = cg[0] + m[0] * fx; m[10] = cg[1] + m[3] * fx; m[11] = cg[2] + m[6] * fx;
  return m;
}
const applyM = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]];
// the iceberg: slices stacked from the keel of the ice up to its peaks. Rings in metres about its own centre.
// Where the hull has bitten in (bg.cr) or a slab has come away (bg.cal) the ice is cut back to that face, top to bottom: what was above a gouge falls.
const winMax = (a, k, w) => { let m = 0; for (let j = -w; j <= w; j++) m = Math.max(m, a[(k + j + NK) % NK]); return m; };
function bergParts(bg, tilt) {
  const NP = 90, rings = [], vcol = [], dd = Math.min(bg.draft, PH.DEPTH - 9), rn2 = mulberry(77 + Math.round(bg.size * 10)), peaks = [0, 1, 2].map(() => [rn2() * 6.283, 0.5 + rn2() * 0.5]);
  const lv = [[-dd, 0.35, 0], [-dd * 0.8, 0.72, 0], [-dd * 0.5, 0.98, 0], [-dd * 0.22, 1.02, 0], [-Math.min(dd * 0.1, 9), 1, 0], [-0.8, 1, 0], [0.9, 1, 1], [bg.hgt * 0.3, 0.86, 1], [bg.hgt * 0.62, 0.6, 1], [bg.hgt * 0.86, 0.33, 1], [bg.hgt, 0.1, 1]];
  const cb = Math.cos(bg.psi), sb = Math.sin(bg.psi), c0 = toStage(bg.X, bg.Y, bg.bob || 0), rU = bg.rmax * U, inside = Math.min(c0[0] - TK.x0, TK.x1 - c0[0]), lm = 0.2 + 0.8 * sstep(-0.7 * rU, 0.45 * rU, inside);      // it looms up out of the dark as it comes into the tank
  if (inside < -0.75 * rU) return [];
  const xr = E.xrayOn, cal = bg.cal, crk = new Set((bg.cracks || []).map((k) => Math.round((k / NK) * NP) % NP));
  const put = (lx, ly, z) => [Math.min(TK.x1 - 0.05, Math.max(TK.x0 + 0.05, c0[0] + (lx * cb - ly * sb) * U * lm + z * lm * U * tilt[0])), Math.min(TK.y1 - 0.05, Math.max(TK.y0 + 0.05, c0[1] - (lx * sb + ly * cb) * U * lm + z * lm * U * tilt[1])), Math.max(ZF + 0.3, c0[2] + z * lm * U)];
  lv.forEach(([z, f, up], li) => {
    const ring = [], cols = [];
    for (let p = 0; p < NP; p++) {
      const k = Math.round((p / NP) * NK) % NK, a = (k / NK) * 6.283, slab = cal ? cal[k] * (z < -dd * 0.6 ? 0.5 : 1) : 0;
      let ff = f; if (up && li > 6) { for (const [pa, ph2] of peaks) ff += 0.28 * ph2 * Math.max(0, Math.cos(a - pa)) * (li - 6) * 0.25; ff *= 0.9 + 0.25 * hash1(p * 3.7 + li * 1.9); } else if (!up) ff *= 0.92 + 0.16 * hash1(p * 2.3 + li * 5.1);
      const base = up ? bg.R[k] : bg.R[k] + bg.ext[k] * (z > -14 ? 1 : Math.max(0, 1 + (z + 14) / 30)), bite = (up ? winMax(bg.cr[1], k, 2) : z > -13 ? winMax(bg.cr[0], k, 2) : 0) + slab;
      let r = base * ff, cut = 0; if (bite > 0.25) { const face = base - bite; if (face < r) { cut = r - face; r = face - Math.min(2.2, cut * 0.35) * hash1(p * 5.9 + li * 3.3); } }
      const crack = crk.has(p) && li > 2; if (crack) r *= 0.955;
      r = Math.max(0.3, r); const q = put(r * Math.cos(a), r * Math.sin(a), z);
      ring.push(q); cols.push(crack ? (up ? "#7fb9d8" : "#4f93b8") : cut > 0.3 ? (up ? (hash1(p * 1.3 + li * 2.7) > 0.5 ? "#a8dcf4" : "#c2e9fa") : "#69b3d8") : up ? (hash1(p * 1.7 + li) > 0.5 ? "#eef6fb" : "#dcebf5") : "#8fc4dc");
    }
    rings.push(ring.reverse()); vcol.push(cols.reverse());
  });
  const out = [loft(rings, "#e8f2f8", { vcol, crease: 0.985, mat: "satin", rough: 0.5, cap: "#eef6fb", shell: true })];
  if (xr) {      // glass, with what the hit has done to the inside of it: the bruise where it was struck and the cracks running in from there
    const sheet = (k, depth, col, op) => { const a = (k / NK) * 6.283, ca = Math.cos(a), sa = Math.sin(a), R = bg.R[k], r1 = R * 0.97, r0 = Math.max(0.1, 1 - depth) * R, zt = bg.hgt * 0.55, zb = -Math.min(dd * 0.55, 60), A = put(r1 * ca, r1 * sa, 1), B = put(r1 * 0.75 * ca, r1 * 0.75 * sa, zt), C = put(r0 * ca, r0 * sa, zt * 0.7), Dd = put(r0 * ca, r0 * sa, zb), Ee = put(r1 * ca, r1 * sa, zb * 0.8); out.push(tris([[A, B, C], [A, C, Dd], [A, Dd, Ee]], col, { flat: true, opacity: op, emit: [col, 0.8], mat: "matte" })); };
    for (const k of bg.cracks || []) sheet(k, 0.35 + 0.5 * hash1(k * 0.37), "#8fe9ff", 0.42);
    let kc = -1, best = 0.3; for (let k = 0; k < NK; k++) { const v = Math.max(bg.cr[0][k], bg.cr[1][k]); if (v > best) { best = v; kc = k; } }
    if (kc >= 0) { const a = (kc / NK) * 6.283, R = bg.R[kc] - best, rr = Math.min(R * 0.6, 4 + best * 2.2), o = [(R - rr * 0.4) * Math.cos(a), (R - rr * 0.4) * Math.sin(a)], pts = [], n = 9; for (let i = 0; i < n; i++) { const t = (i / n) * 6.283, w = rr * (0.7 + 0.5 * hash1(i * 3.1 + kc)); pts.push([put(o[0] + Math.cos(t) * w * Math.cos(a + 1.5708), o[1] + Math.cos(t) * w * Math.sin(a + 1.5708), Math.sin(t) * w * 0.7 - 2), put(o[0] - rr * 1.3 * Math.cos(a), o[1] - rr * 1.3 * Math.sin(a), -2)]); }
      const fan = [], tip = put(o[0] + rr * 0.4 * Math.cos(a), o[1] + rr * 0.4 * Math.sin(a), -2); for (let i = 0; i < n; i++) { const q0 = pts[i][0], q1 = pts[(i + 1) % n][0]; fan.push([tip, q0, q1], [pts[i][1], q1, q0]); } out.push(tris(fan, "#ffffff", { flat: true, opacity: 0.5, emit: ["#dff6ff", bg.F > 0 ? 0.9 : 0.4], mat: "matte" })); }
  }
  return out;
}
// a lump of ice that has come away: a rough rounded block, most of it under the water
function lumpParts(seed, r) {
  const rings = [], vcol = [], NPL = 9, prof = [[-0.95, 0.3], [-0.6, 0.8], [-0.15, 1], [0.2, 0.9], [0.45, 0.55], [0.6, 0.15]];
  prof.forEach(([z, f], li) => { const ring = [], cols = []; for (let p = 0; p < NPL; p++) { const a = (p / NPL) * 6.283, rr = r * f * (0.72 + 0.5 * hash1(seed * 1.7 + p * 3.3 + li * 0.9)); ring.push([rr * Math.cos(a) * 1.25, rr * Math.sin(a), z * r * 0.8]); cols.push(z > 0.15 ? (hash1(seed + p + li * 2.1) > 0.5 ? "#eef6fb" : "#d4e9f5") : "#9fd0e6"); } rings.push(ring); vcol.push(cols); });
  return [loft(rings, "#e8f2f8", { vcol, crease: 0.985, mat: "satin", cap: "#eef6fb" })];
}

// ===================== Gertie: the same model as in every figure (gertie/src/gertie.js) =====================
// Outlines of Africa (with Madagascar) and Australia (with Tasmania), in degrees [lon, lat]: Natural Earth 1:50m, simplified
const D_AFRICA = [[[16.45,-28.62],[14.97,-26.32],[14.46,-22.45],[11.78,-18],[11.75,-15.83],[12.55,-13.44],[13.69,-12.12],[13.85,-11.05],[13,-9.05],[13.38,-8.37],[12.28,-6.12],[13.07,-5.87],[12.24,-5.81],[11.78,-4.57],[9.62,-2.37],[8.7,-0.59],[9.3,-0.35],[9.35,0.34],[10,0.2],[9.33,0.55],[9.95,3.08],[9.69,4.06],[9,4.09],[8.25,4.92],[8.29,4.56],[7.08,4.72],[6.92,4.39],[6.77,4.72],[6.86,4.37],[6.08,4.29],[5.49,4.84],[5.46,5.61],[3.72,6.6],[1.31,6.15],[-2,4.76],[-3.15,5.35],[-4.36,5.3],[-7.66,4.37],[-12.49,7.39],[-13.69,9.93],[-15.39,11.22],[-15.07,11.6],[-15.5,11.78],[-15.08,11.97],[-15.94,11.79],[-16.79,12.47],[-16.44,12.61],[-16.77,12.63],[-16.75,13.43],[-15.43,13.47],[-16.44,13.35],[-16.62,14.04],[-17.53,14.75],[-16.57,15.73],[-16.03,17.89],[-16.52,19.36],[-16.21,20.23],[-16.88,21.09],[-17.1,20.86],[-16.93,21.9],[-15.9,23.84],[-14.91,24.72],[-14.41,26.25],[-13.58,26.74],[-12.95,27.91],[-11.55,28.31],[-10.2,29.38],[-9.67,30.11],[-9.81,31.42],[-9.25,32.57],[-6.9,33.97],[-5.92,35.79],[-5.28,35.9],[-4.63,35.21],[-1.91,35.09],[1.26,36.52],[3.78,36.9],[5.29,36.65],[6.49,37.09],[7.91,36.86],[9.69,37.34],[10.41,36.73],[11.13,36.87],[10.49,36.26],[11.12,35.24],[10.06,34.21],[10.31,33.73],[12.28,32.86],[15.18,32.39],[15.71,31.43],[18.94,30.29],[20.01,30.8],[20.12,32.22],[21.63,32.94],[24.88,31.98],[25.23,31.53],[29.07,30.83],[31.08,31.6],[31.89,31.54],[32.1,31.09],[34.2,31.32],[34.9,29.48],[34.22,27.76],[33.25,28.57],[32.56,29.97],[32.4,29.53],[35.78,23.94],[35.7,22.95],[36.83,22.1],[37.47,18.82],[38.57,18.07],[39.5,15.53],[41.18,14.62],[43.3,12.46],[43.34,12.03],[42.54,11.51],[43.16,11.57],[44.28,10.47],[44.94,10.44],[51.26,11.83],[51.03,10.44],[51.39,10.39],[50.93,10.34],[50.82,9.43],[47.98,4.5],[40.22,-2.69],[39.23,-4.67],[38.8,-6.07],[39.54,-7.02],[39.3,-8.44],[39.72,-10],[40.61,-10.66],[40.43,-12.94],[40.83,-14.79],[39.84,-16.44],[37.51,-17.57],[36.41,-18.77],[34.65,-19.7],[35.54,-22.3],[35.49,-24.07],[32.79,-25.64],[32.54,-28.2],[30.29,-30.97],[26.61,-33.71],[24.83,-34.17],[22.55,-34.01],[19.64,-34.75],[18.35,-34.19],[17.85,-32.83],[18.33,-32.5],[18.21,-31.74]],[[49.54,-12.43],[50.41,-15.63],[50.19,-15.96],[49.66,-15.52],[49.36,-18.34],[47.18,-24.79],[45.11,-25.54],[44.03,-25],[43.26,-22.38],[44.4,-19.92],[43.98,-17.39],[44.48,-16.22],[46.4,-15.93],[47.35,-14.77],[47.97,-14.67],[47.94,-13.66],[48.8,-13.27],[49.21,-12.08]]];
const D_AUSTRALIA = [[[143.18,-11.96],[143.75,-14.35],[144.47,-14.23],[145.29,-14.94],[145.43,-16.41],[145.91,-16.91],[146.03,-18.27],[146.38,-18.98],[148.76,-20.29],[148.88,-20.48],[148.68,-20.58],[149.21,-21.12],[149.71,-22.44],[149.98,-22.55],[150.08,-22.16],[150.54,-22.56],[150.67,-22.42],[150.84,-23.46],[151.83,-24.12],[153.17,-25.96],[153.12,-27.19],[153.62,-28.67],[152.95,-31.43],[152.47,-32.44],[151.29,-33.58],[150.8,-35.01],[150.2,-35.83],[149.93,-37.53],[147.88,-37.93],[146.86,-38.66],[146.22,-38.73],[146.47,-38.84],[146.4,-39.15],[145.4,-38.54],[145.48,-38.24],[144.96,-38.5],[144.72,-38.34],[145.12,-38.09],[144.89,-37.9],[143.54,-38.82],[142.46,-38.39],[141.43,-38.36],[140.39,-37.9],[139.78,-37.25],[139.73,-36.37],[138.97,-35.58],[139.29,-35.61],[139.28,-35.38],[138.19,-35.61],[138.51,-35.02],[138.09,-34.17],[137.69,-35.14],[136.88,-35.24],[137.02,-34.92],[137.39,-34.91],[137.49,-34.16],[137.93,-33.58],[137.78,-32.58],[137.24,-33.63],[136.43,-34.03],[135.89,-34.66],[135.97,-34.98],[135.65,-34.94],[135.12,-34.59],[135.45,-34.58],[135.22,-33.96],[134.72,-33.26],[134.3,-33.17],[134.23,-32.55],[131.14,-31.5],[128.95,-31.7],[127.32,-32.26],[125.92,-32.3],[124.24,-33.01],[123.51,-33.92],[119.85,-33.97],[117.86,-35.05],[116.52,-34.99],[115.01,-34.26],[114.99,-33.51],[115.36,-33.64],[115.68,-33.19],[115.7,-31.7],[115.08,-30.56],[114.86,-29.14],[114.17,-28.08],[114.03,-27.35],[113.18,-26.18],[113.36,-26.08],[113.58,-26.56],[113.83,-26.5],[113.45,-25.6],[113.72,-26.13],[114.22,-26.29],[114.21,-25.85],[113.42,-24.44],[114.02,-21.88],[114.14,-22.48],[114.71,-21.82],[116.71,-20.65],[117.41,-20.72],[119.11,-19.99],[121,-19.6],[122.35,-18.11],[122.14,-17.43],[122.33,-17.06],[122.97,-16.44],[123.56,-17.52],[123.59,-17.03],[123.83,-17.12],[123.88,-16.92],[123.49,-16.49],[123.61,-16.22],[124.77,-16.4],[124.4,-16.3],[124.65,-15.87],[124.38,-15.76],[124.44,-15.49],[124.69,-15.27],[125.06,-15.44],[124.84,-15.16],[125.36,-15.12],[125.18,-14.72],[125.63,-14.26],[125.66,-14.53],[126.02,-14.5],[126.05,-13.98],[126.57,-14.16],[126.9,-13.74],[127.46,-14.03],[128.18,-14.71],[128.07,-15.33],[128.58,-14.77],[129.64,-15.14],[129.64,-14.85],[129.85,-14.83],[129.38,-14.39],[130.62,-12.43],[130.87,-12.56],[131.29,-12.07],[131.44,-12.28],[132.71,-12.12],[132.67,-11.65],[132.07,-11.47],[131.82,-11.3],[131.96,-11.18],[135.03,-12.19],[135.92,-11.83],[135.71,-12.21],[135.94,-12.15],[136.08,-12.42],[136.54,-11.96],[136.95,-12.35],[136.46,-13.23],[135.93,-13.3],[135.95,-13.93],[135.45,-14.92],[138.25,-16.72],[139.01,-16.9],[139.25,-17.33],[140.04,-17.7],[140.51,-17.63],[140.83,-17.41],[141.41,-16.07],[141.63,-15.06],[141.47,-13.8],[141.61,-12.94],[141.92,-12.8],[141.69,-12.35],[141.96,-12.05],[142.17,-10.95],[142.61,-10.75],[142.87,-11.82]],[[145.04,-40.79],[146.32,-41.16],[148.22,-40.85],[148.34,-42.22],[148.22,-41.97],[148.02,-42.26],[147.98,-43.16],[147.3,-42.79],[146.87,-43.61],[146.04,-43.55],[146.21,-43.32],[145.49,-42.93],[145.2,-42.23],[145.52,-42.35],[144.77,-41.39],[144.72,-40.67]]];
// ===================== Gertie: Dame Gertrude Brisket-Kilolitre III, Chief Safety Officer, GBKL =====================
// One model, the same in every figure, and built out of blocks. Everything is in metres in her own frame: x towards her nose,
// z up, and (the stage being left-handed) +y is her RIGHT side. The origin is on the ground between her four feet.
const GERTIE = {
  MASS: 680, WITHERS: 1.47,            // a mature Holstein: about 1,500 lb and 58 in at the shoulder (Oklahoma State University, Breeds of Livestock)
  LENGTH: 2.4,                         // nose to rump on this model: an estimate, not a measured Holstein
  HAT_MASS: 0.4,
};
const G_COL = { white: "#f3f0e8", black: "#1d1c20", pink: "#eea0aa", udder: "#f2b3b6", hoof: "#2b2622", hat: "#f8f8f3", vest: "#ff6a12", strip: "#e6ecef", tag: "#ffd31c", ink: "#16161a", eye: "#f6f4ee", lid: "#5a5563", mouth: "#9c5560", nostril: "#5a2e36" };
// her blocks when she is standing: [x0, x1, y0, y1, z0, z1]. Her back is the 1.47 m; the rest is drawn to suit
const G_B = { body: [-0.93, 0.76, -0.36, 0.36, 0.67, 1.47], head: [0.71, 1.27, -0.25, 0.25, 1.17, 1.72], snout: [1.22, 1.47, -0.19, 0.19, 1.19, 1.49], legX: [-0.7, 0.6], legY: 0.22, legW: 0.095 };
const G_POSE = {
  stand: { dz: 0, splay: 0, head: [0, 0] },
  brace: { dz: -0.05, splay: 0.26, head: [0.05, -0.14] },      // feet planted wide, head down
  lie: { dz: -0.67, splay: 0, head: [0, 0], lie: true },       // belly on the ground, front legs out ahead like a sphinx
  ball: { ball: true, R: 0.5455, zc: 0.5455 + 0.07 },          // the spherical cow: 680 kg at the density of water is a ball 1.09 m across
};
const gSgnPow = (c, e) => (c < 0 ? -Math.pow(-c, e) : Math.pow(c, e));
const gMix = (a, b, t) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, "0")).join(""); };
const gSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], gAdd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const gCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const gNorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
// a mesh from a grid of points fn(i, j): smooth normals from the neighbours, turned to face away from the middle of each row
function gGrid(nu, nv, fn, wrap, mid) {
  const P = [], N = [], I = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) P.push(fn(i, j));
  const at = (i, j) => P[Math.min(nu - 1, Math.max(0, i)) * nv + (wrap ? (j + nv) % nv : Math.min(nv - 1, Math.max(0, j)))];
  for (let i = 0; i < nu; i++) { const c = mid ? mid(i) : null; for (let j = 0; j < nv; j++) { if (!c) { N.push(gNorm(gCross(gSub(at(i + 1, j), at(i - 1, j)), gSub(at(i, j + 1), at(i, j - 1))))); continue; } const cr = gCross(gSub(at(i + 1, j), at(i - 1, j)), gSub(at(i, j + 1), at(i, j - 1))); let n = gNorm(cr); const p = P[i * nv + j], d = gSub(p, c); if (Math.hypot(d[0], d[1], d[2]) < 1e-6) n = gNorm(gSub(c, mid(i === 0 ? 1 : i - 1))); else if (Math.hypot(cr[0], cr[1], cr[2]) < 1e-12) n = gNorm(d); else if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = [-n[0], -n[1], -n[2]]; N.push(n); } }
  const jn = wrap ? nv : nv - 1;
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < jn; j++) { const a = i * nv + j, b = i * nv + ((j + 1) % nv), c = (i + 1) * nv + ((j + 1) % nv), d = (i + 1) * nv + j; I.push(a, b, c, a, c, d); }
  return { P, N, I };
}
// a limb: rings round a bent line, closed at both ends
function gLimb(pts, rad, seg) {
  const m = pts.length, F = []; let t0 = gNorm(gSub(pts[1], pts[0])), nn = Math.abs(t0[2]) < 0.9 ? gNorm(gCross(t0, [0, 0, 1])) : gNorm(gCross(t0, [1, 0, 0]));
  for (let i = 0; i < m; i++) { const t = gNorm(gSub(pts[Math.min(m - 1, i + 1)], pts[Math.max(0, i - 1)])), d = nn[0] * t[0] + nn[1] * t[1] + nn[2] * t[2]; nn = gNorm([nn[0] - t[0] * d, nn[1] - t[1] * d, nn[2] - t[2] * d]); F.push([nn, gCross(t, nn)]); }
  return gGrid(m + 2, seg, (i, j) => { const k = Math.min(m - 1, Math.max(0, i - 1)), r = i === 0 || i === m + 1 ? 0 : rad[k], a = (j / seg) * Math.PI * 2, f = F[k]; return gAdd(gAdd(pts[k], f[0], Math.cos(a) * r), f[1], Math.sin(a) * r); }, true, (i) => pts[Math.min(m - 1, Math.max(0, i - 1))]);
}
// ear clipping, then keep halving any edge longer than lmax so that the patch can follow a curved hide
function gPatchTris(poly, lmax) {
  const n = poly.length, cz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0, idx = poly.map((_, i) => i), tris = []; let guard = n * n;
  while (idx.length > 3 && guard-- > 0) {
    let found = false;
    for (let k = 0; k < idx.length; k++) {
      const m = idx.length, ia = idx[(k + m - 1) % m], ib = idx[k], ic = idx[(k + 1) % m], a = poly[ia], b = poly[ib], c = poly[ic], z = cz(a, b, c);
      if (ccw ? z <= 1e-12 : z >= -1e-12) continue;
      let inside = false;
      for (let j = 0; j < m && !inside; j++) { const q = idx[j]; if (q === ia || q === ib || q === ic) continue; const p = poly[q], d1 = cz(a, b, p), d2 = cz(b, c, p), d3 = cz(c, a, p); if (ccw ? d1 >= 0 && d2 >= 0 && d3 >= 0 : d1 <= 0 && d2 <= 0 && d3 <= 0) inside = true; }
      if (inside) continue;
      tris.push([a, b, c]); idx.splice(k, 1); found = true; break;
    }
    if (!found) { tris.push([poly[idx[0]], poly[idx[1]], poly[idx[2]]]); idx.splice(1, 1); }
  }
  if (idx.length === 3) tris.push([poly[idx[0]], poly[idx[1]], poly[idx[2]]]);
  const out = [], l2 = lmax * lmax, d2 = (a, b) => (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]);
  while (tris.length) { const t = tris.pop(), e = [d2(t[0], t[1]), d2(t[1], t[2]), d2(t[2], t[0])], k = e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2; if (e[k] <= l2) { out.push(t); continue; } const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; tris.push([a, mid, c], [mid, b, c]); }
  return out;
}
// flat 2D triangles laid on a surface: map(u, v) gives [point, normal]
function gDecal(tris, map, off) {
  const P = [], N = [], I = [];
  for (const t of tris) for (const q of t) { const r = map(q[0], q[1]); I.push(P.length); P.push(gAdd(r[0], r[1], off)); N.push(r[1]); }
  return { P, N, I };
}
const gJoin = (gs) => { const P = [], N = [], I = []; for (const g of gs) { const b = P.length; for (const p of g.P) P.push(p); for (const n of g.N) N.push(n); for (const i of g.I) I.push(i + b); } return { P, N, I }; };
// a block with its edges planed off, as a mesh. bv = how much is planed off; d = the longest any cell of a face may be (the
// pressure paint is done corner by corner, so a big face wants cutting up); m = lean: y moves by m for every metre above z0
function gBlock(x0, x1, y0, y1, z0, z1, bv, d, m) {
  const lo = [x0, y0, z0], hi = [x1, y1, z1], P = [], N = [], I = [];
  bv = Math.min(bv || 0, (x1 - x0) * 0.45, (y1 - y0) * 0.45, (z1 - z0) * 0.45); d = d || 99; m = m || 0;
  const put = (p, n) => { P.push(m ? [p[0], p[1] + m * (p[2] - z0), p[2]] : p); N.push(m ? gNorm([n[0], n[1], n[2] - m * n[1]]) : n); };
  const grid = (f, nu, nv, n) => { const b = P.length; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) put(f(i / nu, j / nv), n); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j; I.push(a, a + nv + 1, a + nv + 2, a, a + nv + 2, a + 1); } };
  const cells = (k) => Math.max(1, Math.ceil((hi[k] - lo[k] - 2 * bv) / d)), along = (k, f) => lo[k] + bv + (hi[k] - lo[k] - 2 * bv) * f;
  for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const s of [-1, 1]) { const n = [0, 0, 0]; n[a] = s; grid((fu, fv) => { const p = [0, 0, 0]; p[a] = s > 0 ? hi[a] : lo[a]; p[u] = along(u, fu); p[v] = along(v, fv); return p; }, cells(u), cells(v), n); } }
  if (bv > 0) {
    for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const su of [-1, 1]) for (const sv of [-1, 1]) { const n = [0, 0, 0]; n[u] = su * Math.SQRT1_2; n[v] = sv * Math.SQRT1_2; grid((fa, f) => { const p = [0, 0, 0]; p[a] = along(a, fa); p[u] = (su > 0 ? hi[u] : lo[u]) - (f > 0.5 ? su * bv : 0); p[v] = (sv > 0 ? hi[v] : lo[v]) - (f > 0.5 ? 0 : sv * bv); return p; }, cells(a), 1, n); } }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const s = [sx, sy, sz], n = gNorm(s), b = P.length; for (let k = 0; k < 3; k++) { const p = [0, 0, 0]; for (let q = 0; q < 3; q++) p[q] = (s[q] > 0 ? hi[q] : lo[q]) - (q === k ? 0 : s[q] * bv); put(p, n); } I.push(b, b + 1, b + 2); }
  }
  return { P, N, I };
}
// a square rope through a row of points (her tail), flat sided, kept the same way up all the way along
function gSquareTube(pts, hw) {
  const n = pts.length, F = [], P = [], N = [], I = []; let n1 = [1, 0, 0];
  for (let i = 0; i < n; i++) { const t = gNorm(gSub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), c = gCross([0, 1, 0], t); if (Math.hypot(c[0], c[1], c[2]) > 0.2) n1 = gNorm(c); else { const d = n1[0] * t[0] + n1[1] * t[1] + n1[2] * t[2]; n1 = gNorm([n1[0] - t[0] * d, n1[1] - t[1] * d, n1[2] - t[2] * d]); } F.push([n1, gCross(t, n1), t]); }
  const corner = (i, a, b) => gAdd(gAdd(pts[i], F[i][0], a * hw[i]), F[i][1], b * hw[i]), quad = (a, b, c, d, na, nb) => { const k = P.length; P.push(a, b, c, d); N.push(na, na, nb, nb); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const S4 = [[1, 0, [1, -1], [1, 1]], [0, 1, [1, 1], [-1, 1]], [-1, 0, [-1, 1], [-1, -1]], [0, -1, [-1, -1], [1, -1]]];
  for (let i = 0; i < n - 1; i++) for (const s of S4) { const nn = (k) => (s[0] ? [F[k][0][0] * s[0], F[k][0][1] * s[0], F[k][0][2] * s[0]] : [F[k][1][0] * s[1], F[k][1][1] * s[1], F[k][1][2] * s[1]]); quad(corner(i, s[2][0], s[2][1]), corner(i, s[3][0], s[3][1]), corner(i + 1, s[3][0], s[3][1]), corner(i + 1, s[2][0], s[2][1]), nn(i), nn(i + 1)); }
  for (const e of [0, n - 1]) { const t = F[e][2], nn = e ? t : [-t[0], -t[1], -t[2]]; quad(corner(e, 1, -1), corner(e, 1, 1), corner(e, -1, 1), corner(e, -1, -1), nn, nn); }
  return { P, N, I };
}
// a coastline as pixels: rings of [u, v] become squares px on a side. A square counts if most of it is land
function gPixels(rings, px) {
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const r of rings) for (const q of r) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); }
  u0 = Math.floor(u0 / px) * px; v0 = Math.floor(v0 / px) * px; const nu = Math.ceil((u1 - u0) / px), nv = Math.ceil((v1 - v0) / px), cells = new Uint8Array(nu * nv);
  const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { let hits = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const x = u0 + (i + (a + 0.5) / 3) * px, y = v0 + (j + (b + 0.5) / 3) * px; for (const r of rings) if (inside(r, x, y)) { hits++; break; } } if (hits >= 5) cells[j * nu + i] = 1; }
  const on = (i, j) => i >= 0 && j >= 0 && i < nu && j < nv && cells[j * nu + i] === 1;
  // the square nearest a place that has land on all four sides (for the towns: Perth is on the coast, and a white square on the edge would read as a bay)
  const near = (u, v) => { const ci = Math.floor((u - u0) / px), cj = Math.floor((v - v0) / px); let best = null, bd = 1e9; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (on(i, j) && on(i - 1, j) && on(i + 1, j) && on(i, j - 1) && on(i, j + 1)) { const d = (i - ci) * (i - ci) + (j - cj) * (j - cj); if (d < bd) { bd = d; best = [i, j]; } } return best; };
  return { px, u0, v0, nu, nv, on, near };
}
// those pixels as flat 2D triangles, in strips no more than cut squares long
function gPixelTris(px, cut) {
  const out = [], w = px.px;
  for (let j = 0; j < px.nv; j++) { let i = 0; while (i < px.nu) { if (!px.on(i, j)) { i++; continue; } let e = i; while (e < px.nu && px.on(e, j) && e - i < cut) e++; const a = px.u0 + i * w, b = px.u0 + e * w, c = px.v0 + j * w, d = c + w; out.push([[a, c], [b, c], [b, d]], [[a, c], [b, d], [a, d]]); i = e; } }
  return out;
}
// and as a raised slab on a flat face: at(u, v) is the point on the face, n the way out, eu and ev the ways u and v run, t how proud
function gPixelSlab(px, at, n, eu, ev, t, cut) {
  const P = [], N = [], I = [], w = px.px, neg = (q) => [-q[0], -q[1], -q[2]], top = (u, v) => gAdd(at(u, v), n, t);
  const quad = (a, b, c, d, nn) => { const k = P.length; P.push(a, b, c, d); N.push(nn, nn, nn, nn); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let j = 0; j < px.nv; j++) { let i = 0; while (i < px.nu) { if (!px.on(i, j)) { i++; continue; } let e = i; while (e < px.nu && px.on(e, j) && e - i < cut) e++; const a = px.u0 + i * w, b = px.u0 + e * w, c = px.v0 + j * w, d = c + w; quad(top(a, c), top(b, c), top(b, d), top(a, d), n); i = e; } }
  for (let j = 0; j < px.nv; j++) for (let i = 0; i < px.nu; i++) { if (!px.on(i, j)) continue; const a = px.u0 + i * w, b = a + w, c = px.v0 + j * w, d = c + w;
    if (!px.on(i - 1, j)) quad(at(a, c), at(a, d), top(a, d), top(a, c), neg(eu));
    if (!px.on(i + 1, j)) quad(at(b, c), at(b, d), top(b, d), top(b, c), eu);
    if (!px.on(i, j - 1)) quad(at(a, c), at(b, c), top(b, c), top(a, c), neg(ev));
    if (!px.on(i, j + 1)) quad(at(a, d), at(b, d), top(b, d), top(a, d), ev); }
  return { P, N, I };
}
const G_FONT = { G: ".###.#...##....#.####...##...#.###.", B: "####.#...##...#####.#...##...#####.", K: "#...##..#.#.#..##...#.#..#..#.#...#", L: "#....#....#....#....#....#....#####", C: ".###.#...##....#....#....#...#.###.", S: ".#####....#.....###.....#....#####.", O: ".###.#...##...##...##...##...#.###.", 0: ".###.#...##..###.#.###..##...#.###.", 3: "####.....#....#.###.....#....#####." };
// text as little squares, for the ear tag: returns 2D triangles with the text centred on (0, 0), px = size of one square
function gPixelText(str, px) {
  const out = [], w = str.length * 6 - 1; let x0 = (-w * px) / 2;
  for (const ch of str) { const g = G_FONT[ch]; if (g) for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r * 5 + c] === "#") { const x = x0 + c * px, y = (3.5 - r) * px; out.push([[x, y], [x + px, y], [x + px, y - px]], [[x, y], [x + px, y - px], [x, y - px]]); } x0 += 6 * px; }
  return out;
}


// everything about one pose: where the parts are, the meshes, and the same shape as a solid for the wind tunnel
function gertieKit(poseName, U) {
  const ps = G_POSE[poseName], kit = { pose: poseName, U }, S = (p) => [p[0] * U, p[1] * U, p[2] * U];
  const skin = [], extra = [], marks = [], vest = [];   // skin and marks take the pressure paint; extra and vest (eyes, hooves, her kit) keep their own colours
  const addSkin = (g, col, vcol, o) => skin.push({ g, col, vcol, o: o || {} });
  const part = (g, col, o) => Object.assign({ mesh: g.P.map(S), idx: g.I, norm: g.N, col }, o || {});
  const fix = (g, col, mat) => extra.push(part(g, col, mat ? { mat } : null));
  const boxes = [];              // the solid, for the blocks: [x0, x1, y0, y1, z0, z1, lean, is a leg]
  let torsoF = null, flank = null, back = null;
  if (ps.ball) {
    const R = ps.R, zc = ps.zc, C = [0, 0, zc];
    kit.ball = { R, c: C };
    const g = gGrid(33, 48, (i, j) => { const f = (i / 32) * Math.PI, a = (j / 48) * Math.PI * 2; return [-R * Math.cos(f), R * Math.sin(f) * Math.cos(a), zc + R * Math.sin(f) * Math.sin(a)]; }, true, () => C);
    addSkin(g, G_COL.white);
    torsoF = (x, y, z) => (x * x + y * y + (z - zc) * (z - zc)) / (R * R) - 1;
    flank = (x, z, side) => { const q = R * R - x * x - (z - zc) * (z - zc), y = side * Math.sqrt(Math.max(0.0004, q)), p = [x, y, z]; return [p, gNorm(gSub(p, C))]; };
    back = (x, y) => { const q = R * R - x * x - y * y, p = [x, y, zc + Math.sqrt(Math.max(0.0004, q))]; return [p, gNorm(gSub(p, C))]; };
    kit.front = (y, z) => { const q = R * R - y * y - (z - zc) * (z - zc), p = [Math.sqrt(Math.max(0.0004, q)), y, z]; return [p, gNorm(gSub(p, C))]; };
    kit.hatSeat = { o: [0.06, 0, zc + R - 0.005], ex: gNorm([1, 0, -0.11]), ey: [0, 1, 0], ez: gNorm([0.11, 0, 1]) };
    kit.tailRoot = [-R + 0.01, 0, zc + 0.12];
    kit.stance = { halfY: 0.3, xFront: 0.3, xRear: -0.3, comX: 0, comZ: zc };   // she sits in a ring 0.6 m across
    kit.top = zc + R;
  } else {
    const dz = ps.dz, B = G_B, hd = ps.head, w = B.legW;
    const body = [B.body[0], B.body[1], B.body[2], B.body[3], B.body[4] + dz, B.body[5] + dz], HW = body[3], top = body[5];
    const head = [B.head[0] + hd[0], B.head[1] + hd[0], B.head[2], B.head[3], B.head[4] + dz + hd[1], B.head[5] + dz + hd[1]];
    const snout = [B.snout[0] + hd[0], B.snout[1] + hd[0], B.snout[2], B.snout[3], B.snout[4] + dz + hd[1], B.snout[5] + dz + hd[1]];
    const blk = (b, bev, m) => gBlock(b[0], b[1], b[2], b[3], b[4], b[5], bev, 0.07, m), solidBox = (b, m, leg) => boxes.push([b[0], b[1], b[2], b[3], b[4], b[5], m || 0, leg ? 1 : 0]);
    addSkin(blk(body, 0.03), G_COL.white); solidBox(body);
    addSkin(blk(head, 0.026), G_COL.black); solidBox(head);
    addSkin(blk(snout, 0.02), G_COL.pink); solidBox(snout);
    flank = (x, z, side) => [[x, side * HW, z], [0, side, 0]];
    back = (x, y) => [[x, y, top], [0, 0, 1]];
    // a black saddle over her rump, and a patch on her back. Her flanks are kept for the continents
    addSkin(gBlock(body[0] - 0.012, body[0] + 0.27, -HW - 0.012, HW + 0.012, top - 0.2, top + 0.012, 0.012, 0.07), G_COL.black);
    addSkin(gJoin([gBlock(-0.44, -0.14, -0.24, 0.06, top - 0.02, top + 0.012, 0.008, 0.07), gBlock(-0.26, 0.04, -0.04, 0.2, top - 0.02, top + 0.012, 0.008, 0.07)]), G_COL.black);
    // her face: a white blaze, a flat mouth, and eyes with the lids half down, always
    const fx = head[1], hz = head[4];
    addSkin(gBlock(fx - 0.22, fx + 0.008, -0.07, 0.07, hz + 0.33, head[5] + 0.008, 0.006, 0.07), G_COL.white);
    fix(gBlock(snout[1] - 0.01, snout[1] + 0.004, -0.125, 0.125, snout[4] + 0.058, snout[4] + 0.074, 0.002), G_COL.mouth);
    for (const s of [-1, 1]) {
      const y0 = s > 0 ? 0.088 : -0.218, y1 = y0 + 0.13;
      fix(gBlock(fx - 0.01, fx + 0.006, y0, y1, hz + 0.355, hz + 0.47, 0.003), G_COL.eye, "gloss");
      fix(gBlock(fx - 0.01, fx + 0.009, y0 + 0.034, y1 - 0.034, hz + 0.363, hz + 0.428, 0.002), "#0c0c0e", "gloss");
      fix(gBlock(fx - 0.01, fx + 0.013, y0 - 0.007, y1 + 0.007, hz + 0.418, hz + 0.478, 0.003), G_COL.lid);
      (kit.eyes = kit.eyes || []).push({ lid: (b) => gBlock(fx - 0.01, fx + 0.0135, y0 - 0.007, y1 + 0.007, hz + 0.418 - 0.07 * b, hz + 0.478, 0.003) });
      fix(gBlock(snout[1] - 0.01, snout[1] + 0.004, s * 0.085 - 0.027, s * 0.085 + 0.027, snout[4] + 0.165, snout[4] + 0.215, 0.002), G_COL.nostril);
      const ear = [head[0] + 0.09, head[0] + 0.23, s > 0 ? 0.24 : -0.39, s > 0 ? 0.39 : -0.24, hz + 0.33, hz + 0.47];
      addSkin(blk(ear, 0.014), G_COL.black);
      fix(gBlock(ear[1] - 0.01, ear[1] + 0.004, s > 0 ? 0.275 : -0.365, s > 0 ? 0.365 : -0.275, ear[4] + 0.025, ear[5] - 0.025, 0.003), G_COL.pink);
      if (s < 0) kit.tagAt = { o: [ear[0] + 0.07, -0.32, ear[4] - 0.09], n: [1, 0, 0], top: [ear[0] + 0.07, -0.32, ear[4] + 0.03], k: 1.65 };
    }
    // legs and feet. The back left one is black
    const zt = body[4] + 0.03;
    if (ps.lie) {
      for (const s of [-1, 1]) {
        const f = [0.62, 1.1, s > 0 ? 0.07 : -0.26, s > 0 ? 0.26 : -0.07, 0, 0.19], h = [-0.8, -0.26, s > 0 ? 0.3 : -0.49, s > 0 ? 0.49 : -0.3, 0, 0.19];
        addSkin(blk(f, 0.016), G_COL.white); addSkin(blk(h, 0.016), s < 0 ? G_COL.black : G_COL.white); solidBox(f, 0, true); solidBox(h, 0, true);
        for (const q of [f, h]) fix(gBlock(q[1] - 0.085, q[1] + 0.005, q[2] - 0.005, q[3] + 0.005, 0, 0.195, 0.012), G_COL.hoof, "satin");
      }
    } else {
      for (const lx of B.legX) for (const s of [-1, 1]) {
        const yc = s * (B.legY + ps.splay), m = (-s * ps.splay) / zt;
        addSkin(gBlock(lx - w, lx + w, yc - w, yc + w, 0, zt, 0.016, 0.07, m), lx < 0 && s < 0 ? G_COL.black : G_COL.white); solidBox([lx - w, lx + w, yc - w, yc + w, 0, zt], m, true);
        fix(gBlock(lx - w - 0.005, lx + w + 0.005, yc - w - 0.005, yc + w + 0.005, 0, 0.09, 0.012, 0, m), G_COL.hoof, "satin");
      }
      const ud = [-0.5, -0.16, -0.17, 0.17, body[4] - 0.17, body[4] + 0.03];
      addSkin(blk(ud, 0.02), G_COL.udder); solidBox(ud);
      for (const sx of [-0.42, -0.24]) for (const sy of [-0.09, 0.09]) fix(gBlock(sx - 0.022, sx + 0.022, sy - 0.022, sy + 0.022, ud[4] - 0.05, ud[4] + 0.01, 0.006), G_COL.pink);
    }
    // her kit: an orange vest round her chest with two reflective strips, and CSO in squares on both sides
    const vb = (x0, x1, off) => gBlock(x0, x1, -HW - off, HW + off, Math.max(0.002, body[4] - off), top + off, 0.01);
    vest.push(part(vb(0.24, 0.774, 0.014), G_COL.vest, { mat: "matte" }), part(vb(0.265, 0.325, 0.018), G_COL.strip, { mat: "gloss" }), part(vb(0.655, 0.715, 0.018), G_COL.strip, { mat: "gloss" }));
    for (const s of [-1, 1]) vest.push(part(gDecal(gPixelText("CSO", 0.016), (u, v) => [[0.49 + s * u, s * HW, body[4] + 0.43 + v], [0, s, 0]], 0.0155), G_COL.ink, { mat: "matte" }));
    const hx = (head[0] + head[1]) / 2;
    kit.hatSeat = { o: [hx, 0, head[5]], ex: [1, 0, 0], ey: [0, 1, 0], ez: [0, 0, 1] };
    kit.chin = [hx, 0, head[4]];
    kit.tailRoot = [body[0] - 0.012, 0, top - 0.1];
    kit.pts = { nose: [snout[1], 0, snout[4] + 0.2], eye: [fx, 0.155, hz + 0.41], vest: [0.49, HW, body[4] + 0.64], afr: [-0.2, HW, body[4] + 0.4] };
    let vol = 0, mx = 0, mz = 0; for (const b of boxes) { const v = (b[1] - b[0]) * (b[3] - b[2]) * (b[5] - b[4]); vol += v; mx += (v * (b[0] + b[1])) / 2; mz += (v * (b[4] + b[5])) / 2; }
    // what she stands on, and where her weight is: every block at the one density. Not a measured cow
    kit.stance = { halfY: ps.lie ? 0.49 : B.legY + ps.splay + w, xFront: ps.lie ? 1.1 : B.legX[1] + w, xRear: ps.lie ? body[0] : B.legX[0] - w, comX: mx / vol, comZ: mz / vol };
    kit.top = head[5] + 0.22; kit.bounds = [body[0] - 0.05, snout[1] + 0.05, -0.62, 0.62];
    kit.hull = [];
    for (const b of boxes) for (const x of [b[0], b[1]]) for (const y of [b[2], b[3]]) for (const z of [b[4], b[5]]) kit.hull.push([x, y + b[6] * (z - b[4]), z]);
    for (const x of [hx - 0.2, hx + 0.2]) for (const y of [-0.18, 0.18]) kit.hull.push([x, y, head[5] + 0.14]);
    for (const s of [-1, 1]) kit.hull.push([head[0] + 0.16, s * 0.39, hz + 0.47]);
  }
  kit.flank = flank; kit.back = back;
  // ---- her markings: Africa on the right flank, Australia on the left, in squares ----
  const k1 = ps.ball ? 0.0079 : 0.0095, k2 = ps.ball ? 0.0166 : 0.02, cx = ps.ball ? -0.06 : -0.2, cz2 = ps.ball ? ps.zc : 1.07 + ps.dz, c27 = Math.cos((27 * Math.PI) / 180), PX = ps.ball ? 0.016 : 0.02;
  const afr = (lo, la) => [cx + (lo - 17) * k1, cz2 + (la - 1.3) * k1], aus = (lo, la) => [cx - (lo - 133.4) * c27 * k2, cz2 + (la + 26.4) * k2];
  const lands = [[gPixels(D_AFRICA.map((r) => r.map((q) => afr(q[0], q[1]))), PX), 1, afr(28.05, -26.2)], [gPixels(D_AUSTRALIA.map((r) => r.map((q) => aus(q[0], q[1]))), PX), -1, aus(115.86, -31.95)]];
  for (const L of lands) {
    const px = L[0], s = L[1], town = px.near(L[2][0], L[2][1]), tu = px.u0 + town[0] * PX, tv = px.v0 + town[1] * PX;   // Joburg and Perth: one white square each
    if (ps.ball) {
      marks.push({ g: gDecal(gPixelTris(px, 2), (u, v) => flank(u, v, s), 0.004), col: G_COL.black });
      marks.push({ g: gDecal([[[tu, tv], [tu + PX, tv], [tu + PX, tv + PX]], [[tu, tv], [tu + PX, tv + PX], [tu, tv + PX]]], (u, v) => flank(u, v, s), 0.0065), col: G_COL.white, fixed: true });
    } else {
      const at = (u, v) => flank(u, v, s)[0], n = [0, s, 0];
      marks.push({ g: gPixelSlab(px, at, n, [1, 0, 0], [0, 0, 1], 0.012, 4), col: G_COL.black });
      const y = flank(0, 0, s)[0][1]; marks.push({ g: gBlock(tu, tu + PX, Math.min(y + s * 0.006, y + s * 0.017), Math.max(y + s * 0.006, y + s * 0.017), tv, tv + PX, 0.002), col: G_COL.white, fixed: true });
    }
  }
  if (ps.ball) {
    // ---- the spherical cow keeps her kit and her face ----
    const R = ps.R, zc = ps.zc, band = (x0, x1, off, nx) => gGrid(nx, 48, (i, j) => { const x = x0 + ((x1 - x0) * i) / (nx - 1), a = (j / 48) * Math.PI * 2, r = Math.sqrt(R * R - x * x) + off; return [x, r * Math.cos(a), zc + r * Math.sin(a)]; }, true, (i) => [x0 + ((x1 - x0) * i) / (nx - 1), 0, zc]);
    vest.push(part(band(0.2, 0.42, 0.012, 8), G_COL.vest, { mat: "matte" }), part(band(0.215, 0.25, 0.016, 2), G_COL.strip, { mat: "gloss" }), part(band(0.37, 0.405, 0.016, 2), G_COL.strip, { mat: "gloss" }));
    for (const s of [-1, 1]) vest.push(part(gDecal(gPixelText("CSO", 0.0062), (u, v) => flank(0.31 + s * u, zc + 0.085 + v, s), 0.0175), G_COL.ink, { mat: "matte" }));
    const rect = (y0, y1, z0, z1) => gPatchTris([[y0, z0], [y1, z0], [y1, z1], [y0, z1]], 0.05), onFace = (tr, off) => gDecal(tr, (u, v) => kit.front(u, v), off);
    marks.push({ g: onFace(rect(-0.15, 0.15, zc - 0.22, zc - 0.04), 0.005), col: G_COL.pink, fixed: true });
    fix(onFace(rect(-0.1, 0.1, zc - 0.192, zc - 0.178), 0.0075), G_COL.mouth);
    for (const s of [-1, 1]) {
      const y0 = s > 0 ? 0.09 : -0.22, y1 = y0 + 0.13, zb = zc + 0.07;
      marks.push({ g: onFace(rect(y0 - 0.035, y1 + 0.035, zb - 0.03, zb + 0.155), 0.004), col: G_COL.black });
      fix(onFace(rect(y0, y1, zb, zb + 0.115), 0.006), G_COL.eye, "gloss");
      fix(onFace(rect(y0 + 0.034, y1 - 0.034, zb + 0.008, zb + 0.073), 0.008), "#0c0c0e", "gloss");
      fix(onFace(rect(y0 - 0.007, y1 + 0.007, zb + 0.063, zb + 0.123), 0.01), G_COL.lid);
      (kit.eyes = kit.eyes || []).push({ lid: (b) => onFace(rect(y0 - 0.007, y1 + 0.007, zb + 0.063 - 0.07 * b, zb + 0.123), 0.0105) });
      fix(onFace(rect(s * 0.06 - 0.022, s * 0.06 + 0.022, zc - 0.125, zc - 0.085), 0.0075), G_COL.nostril);
      const ear = [0.1, 0.24, s > 0 ? 0.33 : -0.6, s > 0 ? 0.6 : -0.33, zc + 0.3, zc + 0.44]; addSkin(gBlock(ear[0], ear[1], ear[2], ear[3], ear[4], ear[5], 0.014, 0.07), G_COL.black);
      if (s < 0) kit.tagAt = { o: [0.17, -0.53, ear[4] - 0.07], n: [1, 0, 0], top: [0.17, -0.53, ear[4] + 0.03], k: 1.2 };
    }
  }
  // the yellow ear tag: GBKL 003
  if (kit.tagAt) { const t = kit.tagAt, n = t.n, k = t.k, rt = [n[1], -n[0], 0], to3 = (u, v, off) => [t.o[0] + rt[0] * u + n[0] * off, t.o[1] + rt[1] * u + n[1] * off, t.o[2] + v + n[2] * off];
    const plate = [[-0.036, -0.047], [0.036, -0.047], [0.036, 0.03], [0.014, 0.047], [-0.014, 0.047], [-0.036, 0.03]].map((q) => [q[0] * k, q[1] * k]), face = gPatchTris(plate, 1), edge = [];
    for (const o of [0.004, -0.004]) vest.push(part(gDecal(face, (u, v) => [to3(u, v, 0), o > 0 ? n : [-n[0], -n[1], -n[2]]], Math.abs(o)), G_COL.tag, { mat: "plastic" }));
    for (let i = 0; i < plate.length; i++) { const a = plate[i], b = plate[(i + 1) % plate.length], e = gNorm([(b[1] - a[1]), -(b[0] - a[0]), 0]), nn = [rt[0] * e[0], rt[1] * e[0], e[1]], q = edge.length; edge.push([to3(a[0], a[1], 0.004), nn], [to3(b[0], b[1], 0.004), nn], [to3(b[0], b[1], -0.004), nn], [to3(a[0], a[1], -0.004), nn]); }
    { const P = edge.map((q) => q[0]), N = edge.map((q) => q[1]), I = []; for (let q = 0; q < P.length; q += 4) I.push(q, q + 1, q + 2, q, q + 2, q + 3); vest.push(part({ P, N, I }, G_COL.tag, { mat: "plastic" })); }
    vest.push(part(gLimb([gAdd(t.top, [0, 0, 1], -0.03), to3(0, 0.04 * k, 0)], [0.007 * k, 0.007 * k], 6), G_COL.tag));
    const txt = gPixelText("GBKL", 0.0026 * k).map((tr) => tr.map((q) => [q[0], q[1] + 0.012 * k])).concat(gPixelText("003", 0.0037 * k).map((tr) => tr.map((q) => [q[0], q[1] - 0.019 * k])));
    vest.push(part(gDecal(txt, (u, v) => [to3(u, v, 0), n], 0.0052), G_COL.ink, { mat: "matte", flat: true }));
  }
  // the parts to draw. paint(p, n) gives a step on the colour ramp (or -1) for a point of her hide (metres, her own frame); k says how strongly it shows
  const luts = {};
  kit.parts = (paint, k, ramp) => {
    const out = [], pk = paint ? Math.round((k || 0) * 20) / 20 : 0;
    const lut = (base, kk) => { const key = base + kk.toFixed(2); return luts[key] || (luts[key] = ramp.map((c) => gMix(base, c, kk))); };
    const tint = (g, base, col, kk) => g.P.map((p, i) => { const b = base ? base[i] : col, l = paint(p, g.N[i]); return l < 0 ? b : lut(b, kk)[l]; });
    for (const s of skin) out.push(Object.assign({ mesh: s.meshU || (s.meshU = s.g.P.map(S)), idx: s.g.I, norm: s.g.N, col: s.col, vcol: pk > 0 ? tint(s.g, s.vcol, s.col, pk) : s.vcol || undefined }, s.o));
    for (const m of marks) out.push({ mesh: m.meshU || (m.meshU = m.g.P.map(S)), idx: m.g.I, norm: m.g.N, col: m.col, vcol: pk > 0 && !m.fixed ? tint(m.g, null, m.col, pk * 0.8) : undefined });
    for (const e of extra) out.push(e);
    for (const v of vest) out.push(v);
    return out;
  };
  // the same shape as a solid, for the wind tunnel and for measuring her outline
  // fat: extra thickness for her legs, so that a coarse grid cannot miss them
  kit.solid = (x, y, z, fat) => {
    if (z < 0) return false;
    if (torsoF) return torsoF(x, y, z) < 0;
    for (const b of boxes) { const f = fat && b[7] ? fat : 0, yy = y - b[6] * (z - b[4]); if (x > b[0] - f && x < b[1] + f && yy > b[2] - f && yy < b[3] + f && z > b[4] && z < b[5]) return true; }
    return false;
  };
  kit.hatSolid = (x, y, z) => { const h = kit.hatSeat, d = [x - h.o[0], y - h.o[1], z - h.o[2]], u = d[0] * h.ex[0] + d[2] * h.ex[2], v = d[1], w = d[0] * h.ez[0] + d[2] * h.ez[2]; return w > -0.012 && w < 0.2 && u > -0.235 && u < (w < 0.02 ? 0.335 : 0.2) && Math.abs(v) < (w < 0.02 ? 0.215 : 0.175); };
  return kit;
}
// the hard hat, in its own frame: origin at the middle of the rim, x towards the peak, z up through the crown
function gertieHat(U, strap) {
  const S = (p) => [p[0] * U, p[1] * U, p[2] * U], part = (g, col, o) => Object.assign({ mesh: g.P.map(S), idx: g.I, norm: g.N, col }, o || {}), out = [];
  out.push(part(gJoin([gBlock(-0.235, 0.235, -0.215, 0.215, -0.012, 0.022, 0.008), gBlock(0.2, 0.335, -0.165, 0.165, -0.012, 0.016, 0.008), gBlock(-0.195, 0.195, -0.175, 0.175, 0.02, 0.145, 0.026), gBlock(-0.15, 0.15, -0.13, 0.13, 0.12, 0.205, 0.026), gBlock(-0.185, 0.185, -0.032, 0.032, 0.02, 0.228, 0.01)]), G_COL.hat, { mat: "plastic" }));
  if (strap !== false) out.push(part(gJoin([gBlock(-0.018, 0.018, 0.247, 0.263, -0.557, -0.01, 0.003), gBlock(-0.018, 0.018, -0.263, -0.247, -0.557, -0.01, 0.003), gBlock(-0.018, 0.018, -0.263, 0.263, -0.567, -0.551, 0.003)]), "#8d96a0", { mat: "matte" }));
  return out;
}
// the tail: white, square, with a black tuft; pts run from the root to the tip, in whatever frame the caller draws them
function gertieTail(pts, U) {
  const S = (p) => [p[0] * U, p[1] * U, p[2] * U], n = pts.length, cut = Math.max(1, n - 3), out = [];
  const a = gSquareTube(pts.slice(0, cut + 1), pts.slice(0, cut + 1).map(() => 0.026)), b = gSquareTube(pts.slice(cut), pts.slice(cut).map(() => 0.05));
  out.push({ mesh: a.P.map(S), idx: a.I, norm: a.N, col: G_COL.white }, { mesh: b.P.map(S), idx: b.I, norm: b.N, col: G_COL.black });
  return out;
}
// 3x4 matrix that puts the hat on her head (her frame, scaled), for a cached object
function gertieHatM(kit) { const h = kit.hatSeat, U = kit.U; return [h.ex[0], h.ey[0], h.ez[0], h.ex[1], h.ey[1], h.ez[1], h.ex[2], h.ey[2], h.ez[2], h.o[0] * U, h.o[1] * U, h.o[2] * U]; }
// where her tail hangs when nothing is blowing it about
function gertieTailRest(kit) { const r = kit.tailRoot, out = [], n = 10, len = kit.ball ? 0.5 : 1.0; for (let i = 0; i < n; i++) { const t = i / (n - 1); out.push([r[0] - 0.05 * Math.sin(t * 2.2) - 0.03 * t, 0, Math.max(0.03, r[2] - len * t * (0.25 + 0.75 * t) - 0.02)]); } return out; }
// all of her as one set of parts, for figures that just want to put her somewhere: her frame, scaled by kit.U.
// o.off moves her (metres); o.hat: true (on her head, the default), false (gone), or "flat" (squashed on the ground beside her)
function gertieAll(kit, o) {
  o = o || {}; const U = kit.U, d = o.off || [0, 0, 0], out = [];
  const move = (ps, f, nf) => { for (const p of ps) if (p.mesh) out.push(Object.assign({}, p, { mesh: p.mesh.map(f), norm: p.norm && nf ? p.norm.map(nf) : p.norm })); else out.push(p); };
  const at = (q) => [q[0] + d[0] * U, q[1] + d[1] * U, q[2] + d[2] * U];
  move(kit.parts(null, 0), at);
  move(gertieTail(gertieTailRest(kit), U), at);
  const h = kit.hatSeat;
  if (o.hat === undefined || o.hat === true) move(gertieHat(U), (q) => at([q[0] + h.o[0] * U, q[1] + h.o[1] * U, q[2] + h.o[2] * U]));
  else if (o.hat === "flat") { const fa = o.flatAt || [kit.ball ? 0.7 : 1.75, kit.ball ? 0 : 0.55, 0]; move(gertieHat(U, false), (q) => at([q[0] + fa[0] * U, q[1] + fa[1] * U, (q[2] + 0.012 * U) * 0.22 + fa[2] * U]), (n) => gNorm([n[0] * 0.22, n[1] * 0.22, n[2]])); }
  return out;
}

// ===================== spray, smoke, wreckage, Gertie, the tray diagram, the words =====================
let parts = [], debris = [], shakeA = 0, foamCv = null, foamCx = null, lastFrame = [0, 0], crushSeen = 0, cow = null, funnelBits = [], lightsT = 0, steamT = 0, story = { key: "", t: 0 };
const FW = 256, FH = 110;
function fxReset() {
  parts = []; debris = []; funnelBits = []; shakeA = 0; crushSeen = 0; lastFrame = [frame[0], frame[1]]; lastAx = TK.ax; cow = { mode: "aboard", p: [0, 0, 0], v: [0, 0, 0], floe: 0, face: 0 };
  if (!foamCv) { foamCv = document.createElement("canvas"); foamCv.width = FW; foamCv.height = FH; foamCx = foamCv.getContext("2d"); E.water.foam = foamCv; E.water.foamRev = 0; }
  foamCx.fillStyle = "#000"; foamCx.fillRect(0, 0, FW, FH);
}
let fdt = 0.033, lastAx = 0;
const foamAt = (x, y, r, a) => foamHit(x, y, r, a * fdt * 3.2);      // steady sources: a is how hard it foams, not how much per frame
const foamHit = (x, y, r, a) => { const px = ((x - TK.x0) / (TK.x1 - TK.x0)) * FW, py = ((y - TK.y0) / (TK.y1 - TK.y0)) * FH, rr = (r / (TK.x1 - TK.x0)) * FW; if (px < -rr || px > FW + rr || py < -rr || py > FH + rr) return; const g = foamCx.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, "rgba(255,255,255," + Math.min(1, a).toFixed(3) + ")"); g.addColorStop(1, "rgba(255,255,255,0)"); foamCx.fillStyle = g; foamCx.fillRect(px - rr, py - rr, rr * 2, rr * 2); };
const puff = (p, v, o) => { if (parts.length < 900) parts.push({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], life: 0, max: o.max || 1.5, r: o.r || 1, gr: o.gr ?? 0, drag: o.drag ?? 1, col: o.col || "#ffffff", a: o.a ?? 0.8, add: !!o.add, kind: o.kind || 0, grow: o.grow || 0, wet: !!o.wet }); };
const chunk = (p, v, size, col, o) => { if (debris.length < 170) debris.push({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], s: size, col, rot: [rn() * 6, rn() * 6], w: [(rn() - 0.5) * 5, (rn() - 0.5) * 5], rho: o.rho, mat: o.mat || "satin", life: 0, max: o.max || 60, rest: false, lump: o.lump ? lumpParts(Math.floor(rn() * 999), size[0]) : null }); if (o.lump) { const q = debris[debris.length - 1]; q.w = [(rn() - 0.5) * 0.8, (rn() - 0.5) * 0.7]; q.rot[1] = (rn() - 0.5) * 0.6; } };
const burst = (p, n, sp2, o) => { for (let i = 0; i < n; i++) { const a = rn() * 6.283, e = rn() * 1.3, s = sp2 * (0.3 + rn() * 0.9); puff([p[0] + (rn() - 0.5) * (o.spread || 2), p[1] + (rn() - 0.5) * (o.spread || 2), p[2] + rn() * 1.5], [Math.cos(a) * Math.cos(e) * s + (o.vx || 0), Math.sin(a) * Math.cos(e) * s, Math.sin(e) * s * (o.up || 1)], { max: (o.max || 1.6) * (0.6 + rn() * 0.8), r: (o.r || 1) * (0.6 + rn() * 0.9), gr: o.gr ?? -18, drag: o.drag ?? 0.6, col: o.col, a: o.a, grow: o.grow, wet: o.wet }); } };
const SPRAY = lightTheme ? "#ffffff" : "#dcecff", SMOKE = lightTheme ? "#3b3b3f" : "#6b6f78", STEAM = lightTheme ? "#ffffff" : "#c9d3de";
function fxEvent(e) {
  if (!S) return; const sp = S.sp, bg = S.bg;
  if (e.name === "hit") { shakeA = Math.min(14, 2 + sp.u * 0.5 * (S.cfg.helm ? 0.3 : 1)); }
  if (e.name === "bergbreak") { const c = toStage(bg.X, bg.Y, 0), n = Math.min(60, 10 + bg.len * 0.5); for (let i = 0; i < n; i++) { const a = rn() * 6.283, r = rn() * bg.len * 0.4 * U; chunk([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, (rn() - 0.3) * bg.hgt * U * 0.6], [Math.cos(a) * (2 + rn() * 7) + sp.u * U * 0.5, Math.sin(a) * (2 + rn() * 7), 3 + rn() * 9], [0.5 + rn() * bg.len * 0.07, 0.5 + rn() * bg.len * 0.06, 0.4 + rn() * bg.hgt * 0.12], rn() > 0.5 ? "#eaf4fb" : "#cfe6f3", { rho: 0.9, max: 200 }); } const req = Math.cbrt(bg.mass / 900 / 4.19) * U, nl = Math.round(5 + Math.min(9, req * 0.8)); for (let i = 0; i < nl; i++) { const a = rn() * 6.283, r = rn() * bg.len * 0.3 * U, s = req * (0.2 + 0.28 * rn()); chunk([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, -s * 0.3], [Math.cos(a) * (1 + rn() * 3) + sp.u * U * 0.35, Math.sin(a) * (1 + rn() * 3), 1 + rn() * 3], [s, s, s], "#eaf4fb", { rho: 0.9, max: 400, lump: true }); } burst(c, 70, 16, { col: SPRAY, r: 2.2, max: 2.2, spread: bg.len * U * 0.5 }); shakeA = Math.max(shakeA, 6); }
  if (e.name === "break") { lightsOn = false; dmgRev++; const b = S.bodies[0], m = b.mat || bodyMatrix(b, sp, 0), c = applyM(m, [-e.xb * U, 0, 14 * U]); burst(c, 60, 12, { col: SPRAY, r: 2, max: 2 }); for (let i = 0; i < 36; i++) chunk([c[0] + (rn() - 0.5) * 6, c[1] + (rn() - 0.5) * 12, c[2] + (rn() - 0.5) * 8], [(rn() - 0.5) * 10, (rn() - 0.5) * 12, 2 + rn() * 9], [0.6 + rn() * 2.4, 0.5 + rn() * 1.8, 0.12 + rn() * 0.3], rn() > 0.6 ? C_WHT : rn() > 0.5 ? C_RED : C_BLK, { rho: 7.8, mat: "paint", max: 300 }); shakeA = Math.max(shakeA, 8); FUNNELS.forEach((x, i) => { if (Math.abs(x - e.xb) < 28) dropFunnel(i, [(rn() - 0.5) * 3, (rn() > 0.5 ? 1 : -1) * (2 + rn() * 2), 1]); }); }
  if (e.name === "bottom" || e.name === "settle") { const b = S.bodies.find((q) => q.s0 === e.s0) || S.bodies[0], m = b.mat; if (m) for (let i = 0; i < 46; i++) { const x = b.s0 * DXS + rn() * (b.s1 - b.s0) * DXS, c = applyM(m, [-x * U, (rn() - 0.5) * 14, 0]); puff([c[0], c[1], ZF + 0.5], [(rn() - 0.5) * 6, (rn() - 0.5) * 6, 0.6 + rn() * 1.6], { max: 5 + rn() * 5, r: 3 + rn() * 4, drag: 0.5, col: lightTheme ? "#b7a37a" : "#8a7d63", a: 0.5, grow: 1.4, wet: true }); } shakeA = Math.max(shakeA, 5); }
  if (e.name === "under") { lightsOn = false; dmgRev++; }
  storyEvent(e);
}
function dropFunnel(i, v) { if (fallen[i] || !S) return; fallen[i] = true; dmgRev++; const b = S.bodies.find((q) => FUNNELS[i] >= q.s0 * DXS && FUNNELS[i] < q.s1 * DXS) || S.bodies[0], m = b.mat || bodyMatrix(b, S.sp, 0), base = applyM(m, [-FUNNELS[i] * U, 0, (deckH(FUNNELS[i]) + 10.3) * U]); funnelBits.push({ p: base, v, tilt: [0, 0], w: [v[0] * 0.25, v[1] * 0.25], yaw: -S.sp.psi, t: 0 }); burst(base, 10, 5, { col: SMOKE, r: 2, max: 2, gr: 2 }); }
function shiftAll(dx, dy) { for (const q of parts) { q.p[0] -= dx; q.p[1] -= dy; } for (const q of debris) { q.p[0] -= dx; q.p[1] -= dy; } for (const q of funnelBits) { q.p[0] -= dx; q.p[1] -= dy; } if (cow && cow.mode !== "aboard") { cow.p[0] -= dx; cow.p[1] -= dy; } }
const seaAt = (x, y) => etaW((x - TK.ax) / U + frame[0], frame[1] - y / U, seaT) * U;
function fxDraw(dt, sim, objs) {
  const sp = sim.sp, dxs = (frame[0] - lastFrame[0]) * U - (TK.ax - lastAx), dys = -(frame[1] - lastFrame[1]) * U; lastFrame = [frame[0], frame[1]]; lastAx = TK.ax;
  shiftAll(dxs, dys);
  // ---- foam on the water: slide it with the sea, let it fade, stamp new ----
  fdt = dt; const sx = (dxs / (TK.x1 - TK.x0)) * FW, sy = (dys / (TK.y1 - TK.y0)) * FH;
  foamCx.globalCompositeOperation = "copy"; foamCx.drawImage(foamCv, -sx, -sy); foamCx.globalCompositeOperation = "source-over"; foamCx.fillStyle = "rgba(0,0,0," + Math.min(1, dt * 0.45).toFixed(3) + ")"; foamCx.fillRect(0, 0, FW, FH); foamCx.globalCompositeOperation = "lighter";
  const hs = S ? S.hs : seaHs(cfg.sea), kn = sp.u / D.KN, rt = S ? Math.min(1, 4 / Math.max(1, simRate)) : 1;
  for (const b of sim.bodies || []) {
    const m = b.mat; if (!m || b.sunk) continue; const xa = b.s0 * DXS, xb2 = b.s1 * DXS;
    if (kn > 1.5 && !b.piece) { const k = Math.min(1, kn / 24) * rt, hot = Math.min(1.7, Math.max(0, kn - 26) / 24); if (hot > 0 && rt > 0.5) for (let i = 0; i < 4; i++) { const sg = rn() > 0.5 ? 1 : -1, q = applyM(m, [-(6 + rn() * 30) * U, sg * (2 + rn() * 5) * U, TD * U]); puff([q[0], q[1], 0.5], [(rn() - 0.3) * 6, sg * (4 + rn() * 9) * hot, 6 + rn() * 16 * hot], { max: 1.2 + rn(), r: 1.5 + rn() * 2.5 * hot, gr: -16, col: SPRAY, a: 0.75 }); const w = applyM(m, [-(LOA + rn() * 12) * U, (rn() - 0.5) * 8 * U, TD * U]); puff([w[0], w[1], 0.5], [-(4 + rn() * 8) * hot * Math.cos(sp.psi), (rn() - 0.5) * 4, 8 + rn() * 22 * hot], { max: 1.4 + rn(), r: 1.6 + rn() * 2.6 * hot, gr: -15, col: SPRAY, a: 0.8 }); foamAt(w[0], w[1], 9, 1); } for (const sg of [-1, 1]) { const q = applyM(m, [-(4 + rn() * 14) * U, sg * (1.5 + rn() * 3) * U, TD * U]); foamAt(q[0], q[1], 3 + k * 5, 0.25 + 0.5 * k); if (rn() < k * 0.9) puff([q[0], q[1], 0.3], [sp.u * U * 0.15 * Math.cos(sp.psi) + (rn() - 0.5) * 3, sg * (2 + rn() * 4) * k - (rn() - 0.5), 2 + rn() * 5 * k + kn * 0.06], { max: 0.9 + rn() * 0.6, r: 0.8 + k * 1.6 + kn * 0.02, gr: -16, col: SPRAY, a: 0.7 }); }
      for (let i = 0; i < 3; i++) { const q = applyM(m, [-(LOA - 4 + rn() * 10) * U, (rn() - 0.5) * 9 * U, TD * U]); foamAt(q[0], q[1], 4 + k * 4, 0.3 + 0.5 * k); } for (let i = 0; i < 2; i++) { const x = 20 + rn() * 230, sg = rn() > 0.5 ? 1 : -1, q = applyM(m, [-x * U, sg * halfB(x, TD) * U, TD * U]); foamAt(q[0], q[1], 2.5, 0.18 * k); } }
    // where a deck is going under, the sea boils
    if (S && S.tHit >= 0 && (S.phase === "plunge" || b.piece || b.th > 0.05) && rt > 0.2) for (let i = 0; i < 5; i++) { const x = xa + rn() * (xb2 - xa), top = applyM(m, [-x * U, (rn() - 0.5) * 2 * halfB(x, 18) * U, (deckH(x) + 2) * U]), sea = seaAt(top[0], top[1]); if (top[2] < sea + 1.2 && top[2] > sea - 9) { foamAt(top[0], top[1], 5, 0.5 * rt); if (rn() < 0.5 * rt) puff([top[0], top[1], sea + 0.2], [(rn() - 0.5) * 3, (rn() - 0.5) * 3, 2 + rn() * 5], { max: 0.8 + rn(), r: 1 + rn() * 1.6, gr: -14, col: SPRAY, a: 0.7 }); if (rn() < 0.6) puff([top[0], top[1], top[2]], [(rn() - 0.5), (rn() - 0.5), 3 + rn() * 3], { max: 2 + rn() * 2, r: 0.5 + rn() * 0.8, gr: 0, drag: 0.2, col: "#bfe4ff", a: 0.5, wet: true }); } }
  }
  if (S && !S.bg.gone) { const bg = S.bg, c = toStage(bg.X, bg.Y, 0); if (hs > 0.6 || kn > 2) for (let i = 0; i < 3; i++) { const k = Math.floor(rn() * NK), r = (bg.R[k] + 1) * U; foamAt(c[0] + r * (bg.cs[k] * Math.cos(bg.psi) - bg.sn[k] * Math.sin(bg.psi)), c[1] - r * (bg.cs[k] * Math.sin(bg.psi) + bg.sn[k] * Math.cos(bg.psi)), 3 + hs, 0.1 + hs * 0.06); } }
  // slabs of ice letting go: lumps in the water where each came away
  if (S && !S.bg.gone) { const bg = S.bg; bg.slabSeen = bg.slabSeen || 0; while (bg.slabSeen < bg.slabs.length) { const sl = bg.slabs[bg.slabSeen++], a = (sl.k / NK) * 6.283, R = Math.max(1, bg.R[sl.k] - bg.cal[sl.k] * 0.5), lx = R * Math.cos(a), ly = R * Math.sin(a), cb = Math.cos(bg.psi), sb = Math.sin(bg.psi), c = toStage(bg.X + lx * cb - ly * sb, bg.Y + lx * sb + ly * cb, 0), n = Math.max(1, Math.min(4, Math.round(sl.V / 500))), rl = Math.min(12, Math.max(1.2, Math.cbrt(sl.V / n / 2.1))) * U, ox = c[0] - toStage(bg.X, bg.Y, 0)[0], oy = c[1] - toStage(bg.X, bg.Y, 0)[1], ol = Math.hypot(ox, oy) || 1;
      if (debris.length < 150) for (let i = 0; i < n; i++) chunk([c[0] + (rn() - 0.5) * 3, c[1] + (rn() - 0.5) * 3, 0.5 + rn() * Math.min(8, bg.hgt * U * 0.5)], [(ox / ol) * (1 + rn() * 3) + (rn() - 0.5) * 2, (oy / ol) * (1 + rn() * 3) + (rn() - 0.5) * 2, rn() * 2], [rl * (0.7 + 0.5 * rn()), rl, rl], "#eaf4fb", { rho: 0.9, max: 400, lump: true });
      burst([c[0], c[1], 1], 8 + n * 5, 7 + rl, { col: SPRAY, r: 1 + rl * 0.5, max: 1.6, spread: 3 + rl }); foamHit(c[0], c[1], 5 + rl * 3, 0.8); shakeA = Math.max(shakeA, Math.min(5, 1 + rl)); } }
  // ---- the hit itself: ice and steel in the air while the two are grinding ----
  if (S && S.phase === "hit" && S.bg.F > 0) { const bg = S.bg, c = toStage(bg.cx, bg.cy, 0), pw = Math.min(1, bg.work / 3e8), n = Math.ceil(pw * 14 * Math.min(1, dt * 30)); foamAt(c[0], c[1], 5 + pw * 10, 0.6);
    for (let i = 0; i < n + 1; i++) puff([c[0] + (rn() - 0.5) * 4, c[1] + (rn() - 0.5) * 4, rn() * 6 * pw], [(rn() - 0.5) * 16 * pw + sp.u * U * 0.3 * Math.cos(sp.psi), (rn() - 0.5) * 16 * pw, 3 + rn() * 22 * pw], { max: 1 + rn() * 1.4, r: 0.8 + rn() * 2.4 * (0.4 + pw), gr: -18, col: SPRAY, a: 0.8 });
    const big = Math.min(1, bg.hgt / 40); for (let i = 0; i < 1 + Math.floor(pw * 3 * big); i++) if (rn() < 0.25 + pw * 0.75) chunk([c[0] + (rn() - 0.5) * 4, c[1] + (rn() - 0.5) * 4, 1 + rn() * 5], [(rn() - 0.5) * 14 * (0.3 + pw) + sp.u * U * 0.4 * Math.cos(sp.psi), (rn() - 0.5) * 14 * (0.3 + pw), 4 + rn() * 14 * (0.3 + pw)], [0.4 + rn() * (1 + pw * 3 + big * 4), 0.4 + rn() * (1 + pw * 2.5 + big * 3), 0.3 + rn() * (0.8 + pw * 2 + big * 2)], rn() > 0.4 ? "#eaf4fb" : "#cfe6f3", { rho: 0.9, max: 240 });
    // a tall berg sheds its face onto whatever is underneath it
    if (bg.hgt > 15 && pw > 0.35 && rn() < dt * 5 * pw) { const b = S.bodies[0], q = b.mat ? applyM(b.mat, [-(S.dm.crush + 6 + rn() * 34) * U, (rn() - 0.5) * 20 * U, 0]) : c; chunk([q[0], q[1], (10 + rn() * bg.hgt * 0.7) * U * 2 * 0.5 + 12], [(rn() - 0.5) * 2, (rn() - 0.5) * 2, -2], [3 + rn() * 7 * big, 2.5 + rn() * 6 * big, 2 + rn() * 4 * big], "#f1f8fc", { rho: 0.9, max: 300 }); }
    shakeA = Math.max(shakeA, Math.min(10, sp.g * 22)); }
  if (S && S.dm.crush > crushSeen + 1.5) { const b = S.bodies[0], m = b.mat; crushSeen = S.dm.crush; if (m) { const c = applyM(m, [-S.dm.crush * U, 0, 12 * U]); for (let i = 0; i < 5; i++) chunk([c[0] + (rn() - 0.5) * 5, c[1] + (rn() - 0.5) * 12, c[2] + (rn() - 0.5) * 8], [sp.u * U * 0.5 + (rn() - 0.3) * 8, (rn() - 0.5) * 16, 3 + rn() * 12], [0.8 + rn() * 2.6, 0.6 + rn() * 2, 0.12 + rn() * 0.25], rn() > 0.55 ? C_BLK : rn() > 0.4 ? C_RED : C_WHT, { rho: 7.8, mat: "paint", max: 400 }); } }
  if (S && sp.g > PH.BOILER_G && !S.boilersLoose) { S.boilersLoose = true; S.boilerSlide = 0; dmgRev++; FUNNELS.forEach((x, i) => dropFunnel(i, [6 + rn() * 5, (rn() - 0.5) * 5, 2])); storyEvent({ name: "boilers" }); }
  if (S && S.boilersLoose && S.boilerSlide < 6) { S.boilerSlide += dt * 5; if (S.boilerSlide >= 6) dmgRev++; }
  // funnels go when the sea reaches their feet
  if (S && S.tHit >= 0) FUNNELS.forEach((x, i) => { if (fallen[i]) return; const b = S.bodies.find((q) => x >= q.s0 * DXS && x < q.s1 * DXS); if (!b || !b.mat) return; const base = applyM(b.mat, [-x * U, 0, (deckH(x) + 8) * U]); if (base[2] < seaAt(base[0], base[1]) + 0.5 && !b.down) dropFunnel(i, [1 + rn() * 2, (rn() > 0.5 ? 1 : -1) * (1.5 + rn() * 2), 0.5]); });
  // ---- smoke while she is steaming, steam blowing off once she has stopped ----
  const steaming = !S || S.tHit < 0, venting = S && S.tHit >= 0 && S.t - S.tHit < 1500 && !S.bodies[0].sunk && S.bodies.length === 1;
  if ((steaming || venting) && rt > 0.15) for (let i = 0; i < 3; i++) if (!fallen[i] && rn() < (steaming ? 0.5 : 0.35)) { const b = sim.bodies[0], m = b.mat; if (!m) break; const q = applyM(m, [-(FUNNELS[i] + 4.2) * U, 0, SH.FUN * U]); puff(q, [-sp.u * U * 0.85 * Math.cos(sp.psi) + (rn() - 0.5), sp.u * U * 0.85 * Math.sin(sp.psi) + (rn() - 0.5), 2.2 + rn() * 1.5], { max: 3 + rn() * 2.5, r: 1.2 + rn(), gr: 0.6, drag: 0.25, col: steaming ? SMOKE : STEAM, a: steaming ? 0.45 : 0.28, grow: steaming ? 1.4 : 1 }); }
  // ---- move and draw the bits ----
  for (const q of parts) { q.life += dt; const k = Math.exp(-q.drag * dt); q.v[0] *= k; q.v[1] *= k; q.v[2] = q.v[2] * k + q.gr * dt; q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; q.r += q.grow * dt; if (!q.wet && q.gr < 0 && q.p[2] < seaAt(q.p[0], q.p[1]) && q.v[2] < 0) { foamHit(q.p[0], q.p[1], 1.5 + q.r, 0.25); q.life = q.max; } if (q.wet && q.p[2] > seaAt(q.p[0], q.p[1])) q.life = q.max; }
  parts = parts.filter((q) => q.life < q.max && inTank(q.p, -6));
  for (const q of parts) { const t = q.life / q.max; E.sprite(q.p, q.r, q.col, q.a * Math.min(1, t * 8) * (1 - t), q.add, q.kind); }
  for (const q of debris) {
    q.life += dt; if (q.rest) continue; const sea = seaAt(q.p[0], q.p[1]), under = q.p[2] < sea;
    if (under) { const up = (1 / q.rho - 1) * 9.8 * U * 2; q.v[2] += up * dt; const k = Math.exp(-(q.rho < 1 ? 2.2 : 1.1) * dt); q.v[0] *= k; q.v[1] *= k; q.v[2] *= k; if (q.rho < 1 && q.p[2] > sea - 0.4) { q.v[2] *= 0.8; q.w[0] *= 0.96; q.w[1] *= 0.96; } if (!q.wetted) { q.wetted = true; foamHit(q.p[0], q.p[1], 3 + q.s[0], 0.6); burst([q.p[0], q.p[1], sea], 4, 5, { col: SPRAY, r: 0.9, max: 0.9 }); } if (q.rho > 1) { q.v[0] += Math.sin(q.life * 2 + q.rot[0]) * 0.6 * dt; q.w[0] = Math.sin(q.life * 1.3) * 1.2; } }
    else q.v[2] -= 9.8 * U * 2.2 * dt;
    q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; q.rot[0] += q.w[0] * dt; q.rot[1] += q.w[1] * dt;
    if (q.p[2] < ZF + q.s[2] * 0.5) { q.p[2] = ZF + q.s[2] * 0.5; q.rest = true; q.rot[1] = 0; }
  }
  debris = debris.filter((q) => q.life < q.max && inTank(q.p, -3));
  for (const q of debris) { const c0 = Math.cos(q.rot[0]), s0 = Math.sin(q.rot[0]), c1 = Math.cos(q.rot[1]), s1 = Math.sin(q.rot[1]), p = q.p; objs.push({ xf: (v) => { const x = v[0] * c0 - v[1] * s0, y = v[0] * s0 + v[1] * c0, z = v[2]; return [p[0] + x, p[1] + y * c1 - z * s1, p[2] + y * s1 + z * c1]; }, parts: q.lump || [box(-q.s[0] / 2, q.s[0] / 2, -q.s[1] / 2, q.s[1] / 2, -q.s[2] / 2, q.s[2] / 2, q.col, { mat: q.mat, bevel: 0 })] }); }
  for (const f of funnelBits) {
    f.t += dt; const sea = seaAt(f.p[0], f.p[1]); f.tilt[0] += f.w[0] * dt; f.tilt[1] += f.w[1] * dt; f.w[0] += Math.sign(f.w[0] || 1) * dt * 1.2 * (Math.abs(f.tilt[0]) < 1.5 ? 1 : 0); f.w[1] += Math.sign(f.w[1] || 1) * dt * 1.2 * (Math.abs(f.tilt[1]) < 1.5 ? 1 : 0);
    if (Math.abs(f.tilt[0]) > 1.55) { f.tilt[0] = 1.55 * Math.sign(f.tilt[0]); f.w[0] = 0; } if (Math.abs(f.tilt[1]) > 1.55) { f.tilt[1] = 1.55 * Math.sign(f.tilt[1]); f.w[1] = 0; }
    if (f.p[2] > sea - 1) f.v[2] -= 9.8 * U * 1.6 * dt; else { f.v[2] += (-1.6 - f.v[2]) * Math.min(1, dt * 2); f.v[0] *= 1 - Math.min(1, dt * 1.5); f.v[1] *= 1 - Math.min(1, dt * 1.5); if (!f.wet) { f.wet = true; foamHit(f.p[0], f.p[1], 12, 0.9); burst([f.p[0], f.p[1], sea], 26, 9, { col: SPRAY, r: 1.8, max: 1.6 }); } }
    f.p[0] += f.v[0] * dt; f.p[1] += f.v[1] * dt; f.p[2] = Math.max(ZF + 1.6, f.p[2] + f.v[2] * dt);
    const cy = Math.cos(f.yaw), sy2 = Math.sin(f.yaw), a = f.tilt[0], bb = f.tilt[1], ca = Math.cos(a), sa = Math.sin(a), cb2 = Math.cos(bb), sb2 = Math.sin(bb), p = f.p, z0 = (deckH(100) + 10.36) * U;
    objs.push({ xf: (v) => { let x = v[0], y = v[1], z = v[2] - z0; const x1 = x * ca + z * sa, z1 = -x * sa + z * ca, y1 = y * cb2 - z1 * sb2, z2 = y * sb2 + z1 * cb2; return [p[0] + x1 * cy - y1 * sy2, p[1] + x1 * sy2 + y1 * cy, p[2] + z2]; }, parts: funnelParts(100, true) });
  }
  funnelBits = funnelBits.filter((f) => inTank(f.p, -8));
  drawCow(dt, sim, objs);
  if (shakeA > 0.2) { setShake((rn() - 0.5) * shakeA, (rn() - 0.5) * shakeA); shakeA *= Math.exp(-dt * 5); } else if (shakeA) { shakeA = 0; setShake(0, 0); }
  E.water.foamRev++;
}
// ---- Gertie, Chief Safety Officer. About six times life size so you can see her. She always comes through it. Her hat does not. ----
const COW_S = 1.5, G_KIT = gertieKit("stand", 1.95);
const cowParts = (hat) => gertieAll(G_KIT, { hat });
function drawCow(dt, sim, objs) {
  if (!cow) return; const sp = sim.sp, b = (sim.bodies || [])[0];
  if (cow.mode === "aboard" && b && b.mat) {
    const xb = 22, zd = (deckH(xb) + 2.78) * U, at = applyM(b.mat, [-xb * U, 0, zd]), sea = seaAt(at[0], at[1]);
    if (S && S.tHit >= 0 && (sp.g > 0.22 || S.dm.crush > 14)) { cow.mode = "fly"; cow.p = at; cow.v = [S.uHit * U * 0.55 * Math.cos(sp.psi), -S.uHit * U * 0.55 * Math.sin(sp.psi) - 4, 7 + S.uHit * U * 0.5]; cow.spin = 0; cow.face = -sp.psi; }
    else if (S && (at[2] < sea + 0.3 || b.sunk)) { cow.mode = "afloat"; cow.p = [at[0], at[1], sea]; cow.v = [0, -3, 0]; cow.face = -sp.psi; cow.floe = 0; }
    else { objs.push({ cache: "cow", rev: 0, m: (() => { const m = b.mat.map((v, i) => (i < 9 ? v * COW_S : v)); const o2 = applyM(b.mat, [-xb * U, 0, zd]); m[9] = o2[0]; m[10] = o2[1]; m[11] = o2[2]; return m; })(), parts: () => cowParts(true) }); return; }
  }
  if (cow.mode === "fly") { cow.v[2] -= 9.8 * U * 1.5 * dt; for (let i = 0; i < 3; i++) cow.p[i] += cow.v[i] * dt; cow.spin += dt * 5; const sea = seaAt(cow.p[0], cow.p[1]); if (cow.p[2] < sea && cow.v[2] < 0) { cow.mode = "afloat"; cow.floe = 0; cow.v = [cow.v[0] * 0.15, cow.v[1] * 0.15 - 1.5, 0]; foamHit(cow.p[0], cow.p[1], 9, 1); burst([cow.p[0], cow.p[1], sea], 30, 9, { col: SPRAY, r: 1.6, max: 1.5 }); } }
  if (cow.mode === "afloat") { cow.floe = Math.min(1, cow.floe + dt * 0.6); cow.v[0] *= 1 - Math.min(1, dt * 0.6); cow.v[1] += (-0.5 - cow.v[1]) * Math.min(1, dt * 0.5); cow.p[0] += cow.v[0] * dt; cow.p[1] = Math.max(TK.y0 + 8, cow.p[1] + cow.v[1] * dt); cow.p[0] = clamp(cow.p[0], TK.x0 + 8, TK.x1 - 8); cow.p[2] = seaAt(cow.p[0], cow.p[1]); cow.spin = 0; }
  const p = cow.p, cf = Math.cos(cow.face), sf = Math.sin(cow.face), sn2 = Math.sin(cow.spin || 0), cn2 = Math.cos(cow.spin || 0), lift = cow.mode === "afloat" ? 0.45 * cow.floe - 2.6 * (1 - cow.floe) : 0;
  if (cow.mode === "afloat") objs.push({ parts: [prism(roundPoly([[-5.6, -3.4], [4.8, -4.0], [6.0, 1.6], [1.6, 4.3], [-4.8, 3.2]], 0.9, 2).map((q) => [p[0] + q[0], p[1] + q[1]]), "z", p[2] - 1.4 + lift * 0.4, p[2] + lift, "#eaf4fb", { mat: "satin", bevel: 0.2 })] });
  { const C = COW_S; objs.push({ cache: "cow-off", rev: 0, m: [C * cf * cn2, -C * sf, C * cf * sn2, C * sf * cn2, C * cf, C * sf * sn2, -C * sn2, 0, C * cn2, p[0], p[1], p[2] + lift + (cow.mode === "fly" ? 2 : 0)], parts: () => cowParts(false) }); }   // off the ship: the hat has gone
}
// ---- the words ----
let storyQ = [], storyAt = -9, labels = [];
const clockOf = (S) => { const m = Math.floor(23 * 60 + 40 + (S.t - S.tHit) / 60), h = Math.floor(m / 60) % 24, mm = m % 60; return (h < 10 ? "0" : "") + h + ":" + (mm < 10 ? "0" : "") + mm; };
const durOf = (s) => { const m = Math.round(s / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60 < 10 ? "0" : "") + (m % 60) + " min"; };
const fill = (t, o) => { for (const k in o) t = t.split("#" + k).join(o[k]); return t; };
const tell = (t, now2) => { if (now2) { storyQ = []; storyAt = now; say(t); } else storyQ.push(t); };
const isNight = () => cfg.kn === D.NIGHT.kn && cfg.sea === D.NIGHT.sea && cfg.berg === D.NIGHT.berg && cfg.helm === D.NIGHT.helm;
function storyEvent(e) {
  const T = D.TEXT, sp = S.sp;
  if (e.name === "hit") tell(S.cfg.helm ? (S.cfg.kn > 32 ? fill(T.grazeHard, { K: S.cfg.kn }) : T.graze) : T.ram, true);
  if (e.name === "boilers") tell(fill(T.boilers, { B: PH.BOILER_G.toFixed(2) }));
  if (e.name === "bergbreak") tell(fill(T.bergbreak, { M: Math.round(S.bg.mass / 1000).toLocaleString("en-AU") }));
  if (e.name === "assess") { const open = COMP.filter((c) => c.holes.length), names = open.map((c) => c.name.toLowerCase()), n = open.length; if (S.dm.crush > 3) tell(fill(T.crush, { C: S.dm.crush.toFixed(0), F: Math.round(S.dm.crush / D.FT), G: S.peakG.toFixed(2) })); { const bg = S.bg; let g = 0; for (let k = 0; k < NK; k++) g = Math.max(g, bg.cr[0][k], bg.cr[1][k]); const sh = Math.min(0.5, 0.5 * bg.q), tons = (sh * bg.mass) / 1000; if (!bg.gone && (g >= 1 || tons >= 50)) tell(fill(isNight() ? T.iceNight : T.ice, { G: g.toFixed(g < 10 ? 1 : 0), T: (tons < 1000 ? Math.round(tons / 10) * 10 : Math.round(tons / 100) * 100).toLocaleString("en-AU"), P: sh < 0.001 ? "under a tenth of one per cent" : (sh * 100).toFixed(sh < 0.1 ? 1 : 0) + " per cent" })); }
    if (n) tell(fill(n >= 5 ? T.open5 : T.open, { N: names.length > 6 ? names.slice(0, 5).join(", ") + " and " + (names.length - 5) + " more" : names.join(", ").replace(/, ([^,]*)$/, " and $1"), Q: n })); else tell(T.dent); }
  if (e.name === "spill") { const bk = BULK[Math.min(14, e.into - 1 >= 0 && COMP[e.into].spillFrom !== undefined ? COMP[e.into].spillFrom : e.into - 1)], c = COMP[e.into]; if (bk) { tell(fill(c.holes.length ? T.spillLeak : S.nSpill ? T.spill2 : T.spill, { L: bk.letter, N: c.name.toLowerCase(), E: bk.deck })); S.nSpill = (S.nSpill || 0) + 1; S.slowUntil = now + 2.2; const b = S.bodies[0]; if (b.mat) labels.push({ p: [-bk.xb * U, 0, (bk.top + 6) * U], b, text: "over bulkhead " + bk.letter, t: now }); } }
  if (e.name === "break") { const f = FUNNELS.findIndex((x) => x > e.xb), where = f <= 0 ? "ahead of the first funnel" : f < 0 ? "abaft the fourth funnel" : "between funnels " + f + " and " + (f + 1); tell(fill(T.brk, { X: e.xb.toFixed(0), W: f < 0 ? "abaft the fourth funnel" : where }), true); }
  if (e.name === "gone") tell(fill(isNight() ? T.goneNight : T.gone, { C: clockOf(S), H: durOf(S.tSunk - S.tHit) }), true);
  if (e.name === "rest") tell(fill(T.rest, { D: PH.DEPTH }));
  if (e.name === "afloat") { const b = S.bodies[0], n = COMP.filter((c) => c.V > 0.03 * c.cap).length, bow = -(keelZ(b, 2) + TD); tell(fill(n ? T.afloat : T.dry, { Q: n, F: bow.toFixed(1) }), true); tell(T.cow); }
  if (e.name === "miss") { tell(fill(T.miss, { M: (Math.round(Math.max(5, S.dmin - S.bg.rmax * 0.85 - BH2) / 5) * 5).toFixed(0) }), true); }
}
function storyTick() { if (storyQ.length && now - storyAt > 4.2) { storyAt = now; say(storyQ.shift()); } }
function hud(sim) {
  let s = ""; labels = labels.filter((l) => now - l.t < 4.5);
  // a tag on the ice while it is still coming, pinned to the edge of the tank if it has not got there yet: small ice is easy to lose
  if (S && !S.bg.gone && (S.phase === "run" || S.phase === "miss")) { const bg = S.bg, c = toStage(bg.X, bg.Y, 0), out = Math.min(c[0] - TK.x0, TK.x1 - c[0], c[1] - TK.y0, TK.y1 - c[1]) < -0.7 * bg.rmax * U, q = [clamp(c[0], TK.x0 + 3, TK.x1 - 3), clamp(c[1], TK.y0 + 3, TK.y1 - 3), (out ? 2 : bg.hgt * U + 5)], p = iso(q), d = Math.max(0, Math.hypot(bg.X - S.sp.X, bg.Y - S.sp.Y) - bg.rmax * 0.8 - S.bodies[0].xcg);
    s += '<g><path class="lead ice" d="M' + p[0].toFixed(1) + " " + (p[1] - 4).toFixed(1) + "V" + (p[1] - 24).toFixed(1) + '"/><text class="tag ice" x="' + p[0].toFixed(1) + '" y="' + (p[1] - 30).toFixed(1) + '" text-anchor="middle">' + bg.name + (S.phase === "run" ? " " + d.toFixed(0) + " m" : "") + (out ? " (off the edge)" : "") + "</text></g>"; }
  for (const l of labels) { if (!l.b.mat) continue; const p = iso(applyM(l.b.mat, l.p)), a = Math.min(1, (4.5 - (now - l.t)) * 1.5); s += '<g opacity="' + a.toFixed(2) + '"><path class="lead" d="M' + p[0].toFixed(1) + " " + (p[1] + 26).toFixed(1) + "V" + (p[1] + 4).toFixed(1) + '"/><text class="tag" x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '" text-anchor="middle">' + l.text + "</text></g>"; }
  return s;
}
function readOut(sim) {
  const sp = sim.sp; let t;
  if (!S) t = cfg.kn.toFixed(1) + " kn · " + D.SEA.NAME[cfg.sea].toLowerCase() + " · " + D.BERG.NAME[cfg.berg].toLowerCase();
  else if (S.tHit < 0) { const gap = Math.max(0, Math.hypot(S.bg.X - sp.X, S.bg.Y - sp.Y) - S.bg.rmax * 0.8 - S.bodies[0].xcg); t = S.phase === "miss" ? "missed" : "iceberg " + gap.toFixed(0) + " m ahead · " + (sp.u / D.KN).toFixed(1) + " kn"; }
  else { const b = S.bodies[0]; t = clockOf(S) + " · " + durOf(S.t - S.tHit) + " after the hit" + (S.phase === "flood" && !b.piece ? " · bow down " + (b.th * 57.3).toFixed(1) + "°" : S.phase === "float" ? " · afloat" : S.phase === "plunge" || S.phase === "down" ? " · gone" : "") + (rateTxt() ? " · " + rateTxt() : ""); }
  if (readout.textContent !== t) readout.textContent = t; storyTick();
}
// ---- the tray: the ship from the side, sixteen compartments, fifteen walls, and the water finding its way over them ----
function drawTray(sim) {
  const cv = $("tray"); if (!cv) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
  const bodies = sim.bodies || [], b0 = bodies[0], sx = (W - 36) / LOA, maxTh = bodies.reduce((a, b) => Math.max(a, Math.abs(b.th)), 0), kz = lerp(1.25, 1, sstep(0.1, 0.35, maxTh)), y0 = H * 0.62, X0 = makeXcg();
  const P = (b, xb, zl) => { const cs = Math.cos(b.th), sn = Math.sin(b.th), hx = b.X + (b.xcg - xb) * cs + zl * sn, z = b.zc - (b.xcg - xb) * sn + zl * cs; return [W - 18 - (hx + (LOA - X0)) * sx, y0 - z * sx * kz]; };
  const INK = lightTheme ? "#1d2430" : "#dfe7f2", SEAc = lightTheme ? "rgba(40,120,190,0.16)" : "rgba(70,150,230,0.16)", WAT = lightTheme ? "#2a86d6" : "#3fa2f0";
  g.fillStyle = SEAc; g.fillRect(0, y0, W, H - y0); g.strokeStyle = lightTheme ? "rgba(30,100,170,0.6)" : "rgba(120,190,255,0.55)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, y0); g.lineTo(W, y0); g.stroke();
  for (const b of bodies) {
    const xa = b.s0 * DXS, xb2 = b.s1 * DXS, cs = Math.max(0.12, Math.cos(b.th));
    g.beginPath(); for (let x = xa; x <= xb2 + 0.1; x += 3) { const p = P(b, Math.min(x, xb2), keelH(Math.min(x, xb2))); if (x === xa) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } for (let x = xb2; x >= xa - 0.1; x -= 3) { const xx = Math.max(x, xa), p = P(b, xx, deckH(xx) + riseAt(xx)); g.lineTo(p[0], p[1]); } g.closePath(); g.fillStyle = lightTheme ? "#c9ced6" : "#23272e"; g.fill();
    for (const c of b.comps) { if (c.V < 1) continue; const xs = [Math.max(c.x0, xa), c.xm, Math.min(c.x1, xb2)]; g.beginPath(); xs.forEach((x, i) => { const p = P(b, x, keelH(x)); if (!i) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); }); for (let i = 2; i >= 0; i--) { const x = xs[i], zl = Math.min(deckH(x) + riseAt(x), Math.max(keelH(x), (c.w - keelZ(b, x)) / cs)), p = P(b, x, zl); g.lineTo(p[0], p[1]); } g.closePath(); g.fillStyle = WAT; g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1; }
    g.beginPath(); for (let x = xa; x <= xb2 + 0.1; x += 3) { const p = P(b, Math.min(x, xb2), keelH(Math.min(x, xb2))); if (x === xa) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } for (let x = xb2; x >= xa - 0.1; x -= 3) { const xx = Math.max(x, xa), p = P(b, xx, deckH(xx) + riseAt(xx)); g.lineTo(p[0], p[1]); } g.closePath(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    for (let x = Math.max(60, xa); x < Math.min(206, xb2); x += 8) { const a = P(b, x, deckH(x) + 2.76), c2 = P(b, Math.min(x + 8, 206, xb2), deckH(x) + 2.76), d = P(b, Math.min(x + 8, 206, xb2), deckH(x) + 8.3), e = P(b, x, deckH(x) + 8.3); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c2[0], c2[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.closePath(); g.fillStyle = lightTheme ? "#eef0f3" : "#4a505a"; g.fill(); }
    FUNNELS.forEach((x, i) => { if (fallen[i] || x < xa || x > xb2) return; const a = P(b, x - 3, deckH(x) + 8.3), c2 = P(b, x + 3, deckH(x) + 8.3), d = P(b, x + 7, SH.FUN), e = P(b, x + 1, SH.FUN); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c2[0], c2[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.closePath(); g.fillStyle = "#c9954f"; g.fill(); });
    for (const bk of BULK) { if (bk.gone || bk.xb <= xa + 0.5 || bk.xb >= xb2 - 0.5) continue; const a = P(b, bk.xb, keelH(bk.xb)), c2 = P(b, bk.xb, bk.top); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c2[0], c2[1]); g.strokeStyle = bk.deck === "E" ? "#f0b545" : lightTheme ? "#5d6672" : "#aab4c0"; g.lineWidth = 3; g.stroke(); }
    for (const c of b.comps) {
      if (c.holes.length) { const a = c.holes.reduce((q, h) => q + h.a, 0), p = P(b, c.xm, keelH(c.xm)), r = 4 + Math.min(9, Math.log10(1 + a * 20) * 3.2); g.fillStyle = "#ff5a3c"; g.beginPath(); g.moveTo(p[0], p[1] + 3); g.lineTo(p[0] - r * 0.7, p[1] + 3 + r * 1.4); g.lineTo(p[0] + r * 0.7, p[1] + 3 + r * 1.4); g.closePath(); g.fill(); }
      if (c.spill > 0.3 && c.i > 0) { const bk = BULK[c.i - 1], up = COMP[c.i - 1].w > c.w, bk2 = up ? bk : BULK[c.i]; if (bk2 && !bk2.gone) { const p = P(b, bk2.xb, bk2.top + 2.5), dir = up ? 1 : -1, ph = (now * 2) % 1; g.strokeStyle = "#7fe3ff"; g.lineWidth = 3; g.beginPath(); g.arc(p[0], p[1] + 4, 9, Math.PI, 0); g.stroke(); g.fillStyle = "#7fe3ff"; g.beginPath(); g.moveTo(p[0] + dir * 9 - 5, p[1] + 3); g.lineTo(p[0] + dir * 9 + 5, p[1] + 3); g.lineTo(p[0] + dir * 9, p[1] + 12 + ph * 4); g.closePath(); g.fill(); } }
    }
  }
  g.font = "600 34px ui-monospace, SFMono-Regular, Menlo, monospace"; g.fillStyle = INK; g.textAlign = "left"; g.fillText(S && S.tHit >= 0 ? clockOf(S) : "23:40", 14, 38);
  g.font = "500 24px ui-monospace, SFMono-Regular, Menlo, monospace"; g.globalAlpha = 0.75; g.fillText(S && S.tHit >= 0 ? "+" + durOf(S.t - S.tHit) + (rateTxt() ? "  " + rateTxt() : "") : "ship's time", 130, 36);
  g.textAlign = "right"; g.fillStyle = "#f0b545"; g.globalAlpha = 1; g.fillText("stops at E deck", W - 14, 30); g.fillStyle = lightTheme ? "#5d6672" : "#aab4c0"; g.fillText("stops at D deck", W - 14, 58);
  if (S && S.tHit >= 0) { const n = COMP.filter((c) => c.V > 0.03 * c.cap).length; g.textAlign = "left"; g.fillStyle = INK; g.globalAlpha = 0.8; g.fillText(n + " of 16 flooded", 14, H - 14); g.globalAlpha = 1; }
}
const makeXcg = () => XCG0; const XCG0 = makeBody(0, NS).xcg;

// ===================== running it =====================
const $ = (id) => document.getElementById(id);
// time: 0 on the dial is automatic (the toy picks a speed for each stretch); anything else is yours
const RATES = [null, 0, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600, 1200];
let rateIx = 0;
const manual = () => RATES[rateIx] !== null, slowK = () => (manual() && RATES[rateIx] < 1 ? RATES[rateIx] : 1);
const rateTxt = () => { if (manual()) { const r = RATES[rateIx]; return r === 0 ? "paused" : "×" + r; } return S && simRate > 1.5 && !S.done ? "×" + Math.round(simRate) : ""; };
let axGoal = 0, yLean = 0, idle = null, roll = 0, dmgRev = 0, lastAssess = -1, lightsOn = true, fallen = [false, false, false, false], last = performance.now(), hold = false;
function fresh() {      // back to steaming along with nothing in the way
  S = null; running = false; verdict = ""; simRate = 1; fallen = [false, false, false, false]; lightsOn = true; dmgRev++;
  for (const c of COMP) { c.V = 0; c.holes = []; c.w = -1e9; } for (const k of BULK) k.gone = false;
  idle = { body: makeBody(0, NS), sp: makeShipPlan(cfg.kn), dm: null }; idle.sp.X = frame[0]; idle.sp.Y = frame[1];
  setWaves(seaHs(cfg.sea)); fxReset(); storyQ = []; labels = []; say(D.TEXT.idle);
}
function go(spawn) {      // spawn: drop the berg right in front of her instead of where a lookout would first see it
  const was = !S && idle ? idle.body : null; if (S) fresh();
  S = newSim({ ...cfg, spawn: !!spawn }); S.sp.X = frame[0]; S.sp.Y = frame[1]; S.bg.X += frame[0]; S.bg.Y += frame[1]; if (was) { S.bodies[0].zc = was.zc; S.bodies[0].th = was.th; }
  running = true; idle = null; setWaves(S.hs); verdict = "";
  tell(fill(spawn ? D.TEXT.spawn : cfg.helm ? D.TEXT.sightHelm : D.TEXT.sightRam, { D: Math.round(S.sight), K: cfg.kn, T: Math.round(S.sight / (cfg.kn * D.KN)), H: cfg.helm ? "Helm hard over, for what it is worth." : "Holding course." }), true);
}
const stepSize = (S, budget) => { const sp = S.sp; if (S.phase === "hit" || (S.phase === "run" && Math.hypot(S.bg.X - sp.X, S.bg.Y - sp.Y) < S.bg.rmax + LOA * 0.62 + 5)) return 1 / 240; if (S.phase === "run") return 1 / 30; return budget >= 0.25 ? 0.25 : budget >= 0.05 ? 0.05 : 1 / 60; };
function advance(dt) {
  if (!S || hold) return;
  const sp = S.sp, b0 = S.bodies[0]; let rate = 1;
  const etaF = (xb, b) => etaW(sp.X + (b.X + (b.xcg - xb) * Math.cos(b.th)) * Math.cos(sp.psi), sp.Y + (b.X + (b.xcg - xb)) * Math.sin(sp.psi), seaT);
  const dk = dt * slowK();
  if (S.done) {      // the story is over, but the sea is not
    if (S.phase === "miss" && dk > 0) { sp.helm = 0; steer(sp, dk, S.t); sp.r += (-0.03 * sp.psi - sp.r) * Math.min(1, dk * 0.4); planStep(sp, S.bg, dk); S.t += dk; bodyStep(b0, Math.min(dk, 0.05), (xb) => etaF(xb, b0), false); }
    if (S.phase === "float" && dk > 0) { bodyStep(b0, Math.min(dk, 0.05), (xb) => etaF(xb, b0), false); }
    return;
  }
  if (S.phase === "run" && dk > 0) bodyStep(b0, Math.min(dk, 0.05), (xb) => etaF(xb, b0), false);
  if (S.phase === "run") { const gap = Math.hypot(S.bg.X - sp.X, S.bg.Y - sp.Y) - S.bg.rmax - b0.xcg, eta = gap / Math.max(1, sp.u); rate = clamp(eta / 8, 1, 12); if (S.t > S.sight / Math.max(1, sp.u0) + 4) rate = Math.max(rate, 3.5); }      // a long swing clear of it is not worth watching in real time
  else if (S.phase === "flood") { let om = 1e-9, vz = 1e-9; for (const b of S.bodies) if (!b.sunk) { om = Math.max(om, Math.abs(b.om)); vz = Math.max(vz, Math.abs(b.vz)); } rate = clamp(Math.min(0.02 / om, 1.6 / vz), 1, 900); if (S.tBreak > 0) rate = S.t - S.tBreak < 25 ? Math.min(rate, 3) : clamp(rate, 9, 40); }
  else if (S.phase === "plunge") rate = 1.6;
  if (S.slowUntil && now < S.slowUntil) rate = Math.min(rate, 30);
  if (S.phase === "flood" && S.slowBerg && now < S.slowBerg) rate = Math.min(rate, 5);      // let the berg slide astern at a speed you can watch
  if (manual()) simRate = RATES[rateIx]; else simRate += (rate - simRate) * Math.min(1, dt * (rate < simRate ? 6 : 1.2));
  S.realtime = simRate < 4;
  S.acc += dt * simRate; const eta = etaF;
  let n = 0, ne = S.events.length; while (n++ < 700 && !S.done) { const h = stepSize(S, dt * simRate); if (S.acc < h) break; simTick(S, h, eta); S.acc -= h; }
  if (S.acc > Math.max(2, dt * simRate * 1.5)) S.acc = Math.max(2, dt * simRate * 1.5);      // if the sums can't keep up with the dial, don't let the backlog build
  for (let i = ne; i < S.events.length; i++) onEvent(S.events[i]);
  if (S.tHit >= 0 && S.assessT !== lastAssess) { lastAssess = S.assessT; dmgRev++; }
}
function onEvent(e) { if (e.name === "assess") S.slowBerg = now + 4.5; fxEvent(e); }
// ---- the picture ----
function shipObjects(sim, out) {
  const sp = sim.sp, dm = sim.dm, crush = dm ? dm.crush : 0, xr = E.xrayOn;
  E.water.holes = [];
  for (const b of sim.bodies) {
    const xa = b.s0 * DXS, xb2 = b.s1 * DXS, lift = (!S || S.tHit < 0) ? Math.min(44, Math.max(0, sp.u / D.KN - 26)) : 0; b.th -= lift * 0.0022; b.zc += lift * 0.035; const m = bodyMatrix(b, sp, roll * (b.piece ? 0.4 : 1)); b.th += lift * 0.0022; b.zc -= lift * 0.035;      // past anything her engines could do she starts to plane. Don't ask.
    b.mat = m;
    out.push({ cache: "hull" + b.s0 + "_" + b.s1, rev: dmgRev * 4 + (lightsOn ? 1 : 0) + fallen.reduce((a, f, i) => a + (f ? 8 << i : 0), 0) * 1000, m, parts: () => [hullLoft(xa, xb2, dm, crush, b.s0 > 0, b.s1 < NS, true, E.xrayOn), ...topsides(Math.max(xa, crush > 3 ? crush + 1 : 0), xb2, lightsOn, fallen), ...sternGear(xa, xb2), ...innards(Math.max(xa, crush > 3 ? crush : 0), xb2)] });
    if (xr && !b.sunk) { const c = applyM(m, [-(xa + xb2) * 0.5 * U, 0, TD * U]); E.water.holes.push({ x: c[0], y: c[1], L: (xb2 - xa) * 0.5 * U * Math.cos(b.th), B: BH2 * U * 0.97, a: Math.atan2(m[3], m[0]) }); }
    if (xr) for (const c of b.comps) if (c.V > 1) out.push({ parts: [floodBox(b, c, m)] });
  }
}
// the water inside one compartment: level with the world, whatever the ship is doing
function floodBox(b, c, m) {
  const x0 = Math.max(c.x0, b.s0 * DXS) + 0.3, x1 = Math.min(c.x1, b.s1 * DXS) - 0.3, cs = Math.max(0.12, Math.cos(b.th)), P = [];
  for (const x of [x0, x1]) { const k = keelH(x), top = Math.min(deckH(x), Math.max(k + 0.05, (c.w - keelZ(b, x)) / cs)), bw = halfB(x, Math.max(k + 1, top * 0.6)) * 0.94; P.push([applyM(m, [-x * U, -bw * U, k * U]), applyM(m, [-x * U, bw * U, k * U]), applyM(m, [-x * U, bw * U, top * U]), applyM(m, [-x * U, -bw * U, top * U])]); }
  const [A, B] = P, q = (a, b2, c2, d) => [[a, b2, c2], [a, c2, d]];
  return tris([...q(A[0], A[1], A[2], A[3]), ...q(B[0], B[1], B[2], B[3]), ...q(A[0], B[0], B[3], A[3]), ...q(A[1], B[1], B[2], A[2]), ...q(A[3], A[2], B[2], B[3])], lightTheme ? "#2f8fd0" : "#3aa0e8", { mat: "water", opacity: 0.55, flat: true });
}
function drawFrame(dt) {
  const sim = S || idle, sp = sim.sp, b0 = sim.bodies ? sim.bodies[0] : sim.body;
  if (!S && dt > 0) { sp.u += (cfg.kn * D.KN - sp.u) * Math.min(1, dt); sp.X += sp.u * dt; bodyStep(idle.body, Math.min(dt, 0.05), (xb) => etaW(sp.X + (idle.body.xcg - xb), sp.Y, seaT), false); idle.bodies = [idle.body]; }
  // keep the ice in the picture: lean the view towards it while it is about
  let lean = 0; if (S && !S.bg.gone && (S.phase === "run" || S.phase === "hit" || S.phase === "miss") && Math.abs(S.bg.X - sp.X) < 330) { const edge = (sp.Y - S.bg.Y) * U + Math.sign(S.bg.Y - sp.Y) * S.bg.rmax * U * 0.5; lean = clamp(edge - (edge < 0 ? TK.y0 + 16 : TK.y1 - 16), -17, 17) * (edge < TK.y0 + 16 || edge > TK.y1 - 16 ? 1 : 0); }
  yLean += (lean - yLean) * Math.min(1, dt * 0.9);
  frame[0] = sp.X; frame[1] = sp.Y - yLean / U; axGoal = S && S.tHit >= 0 && S.phase !== "hit" ? (S.dm.crush > 8 && !S.cfg.helm ? 20 : 4) : D.TANK.ax0; TK.ax += (axGoal - TK.ax) * Math.min(1, dt * 0.5);
  const hs = S ? S.hs : seaHs(cfg.sea), wl = etaW(sp.X, sp.Y - 20, seaT) - etaW(sp.X, sp.Y + 20, seaT), heel = S && S.phase === "run" ? clamp(sp.r * sp.u * 0.55, -0.42, 0.42) : 0;      // she leans out of the turn
  roll += ((-wl * 0.02 + heel + (S ? listOf(S) : 0)) - roll) * Math.min(1, dt * 2);
  waterUniforms();
  const objs = [{ parts: seabed() }];
  if (S && !S.bg.gone) objs.push({ parts: bergParts(S.bg, [0, 0]) });
  shipObjects(sim, objs);
  fxDraw(dt, sim, objs);
  const svg = E.render(objs);
  sceneG.innerHTML = svg + hud(sim);
  drawTray(sim); readOut(sim);
}
const listOf = (S) => { if (S.tHit < 0 || !S.cfg.helm) return 0; const t = S.t - S.tHit; return 0.06 * Math.exp(-t / 2400) * Math.min(1, t / 30) * Math.min(1, (S.area || 1) / 1); };      // the starboard side fills first, so she leans that way for a while
function tick(t) {
  const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); last = t; now += dt; const dv = dt * slowK(); seaT += dv;      // slow motion and pause take the sea and the spray with them
  advance(dt); drawFrame(dv);
  requestAnimationFrame(tick);
}

function syncUI() {
  const bd = bergDims(cfg.berg), hs = seaHs(cfg.sea);
  $("kn").value = cfg.kn; $("kn-out").textContent = cfg.kn.toFixed(1) + " kn"; $("sea").value = cfg.sea; $("sea-out").textContent = D.SEA.NAME[cfg.sea] + (hs > 0 ? ", " + hs.toFixed(1) + " m" : ""); $("berg").value = cfg.berg; $("berg-out").textContent = D.BERG.NAME[cfg.berg] + ", " + bd.hgt.toFixed(0) + " m high";
  $("helm").setAttribute("aria-pressed", String(!!cfg.helm)); $("helm").textContent = cfg.helm ? "Hard over (what they did)" : "Hold course (ram it)";
  $("night").setAttribute("aria-pressed", String(isNight()));
  $("rate").value = rateIx; $("rate-out").textContent = !manual() ? "Auto" : RATES[rateIx] === 0 ? "Paused" : "×" + RATES[rateIx]; $("auto").setAttribute("aria-pressed", String(!manual()));
}
const setRate = (i) => { rateIx = clamp(i, 0, RATES.length - 1); if (S) S.acc = 0; syncUI(); };
const setCfg = (k, v) => { cfg[k] = v; syncUI(); if (!S || S.done) fresh(); };      // a dial moved mid-run waits for the next iceberg; otherwise it puts a new ship on the sea
$("kn").addEventListener("input", (e) => setCfg("kn", +e.target.value)); $("sea").addEventListener("input", (e) => setCfg("sea", +e.target.value)); $("berg").addEventListener("input", (e) => setCfg("berg", +e.target.value));
$("helm").addEventListener("click", () => setCfg("helm", cfg.helm ? 0 : 1));
$("night").addEventListener("click", () => { Object.assign(cfg, D.NIGHT); syncUI(); go(); });
$("rate").addEventListener("input", (e) => setRate(+e.target.value)); $("auto").addEventListener("click", () => setRate(manual() ? 0 : 4));
$("spawn").addEventListener("click", () => go(true)); $("go").addEventListener("click", () => go()); $("reset").addEventListener("click", () => fresh());
window.__fig = { E, x: setX, rate: (i) => setRate(i), get S() { return S; }, cfg, go, spawn: () => go(true), fresh, set: (o) => { Object.assign(cfg, o); syncUI(); fresh(); }, hold: (v) => { hold = v; }, state: () => (S ? { phase: S.phase, t: S.t, tHit: S.tHit, rate: simRate, crush: S.dm.crush, trim: S.bodies[0].th * 57.3, bodies: S.bodies.length, ev: S.events.map((e) => e.name).join(",") } : null) };
stage.addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase(), f = { " ": () => go(true), i: () => go(true), f: () => go(), n: () => { Object.assign(cfg, D.NIGHT); syncUI(); go(); }, h: () => setCfg("helm", cfg.helm ? 0 : 1), r: () => fresh(), x: () => setX(!E.xrayOn), arrowright: () => setCfg("kn", Math.min(100, cfg.kn + 0.5)), arrowleft: () => setCfg("kn", Math.max(2, cfg.kn - 0.5)), arrowup: () => setCfg("berg", Math.min(5, cfg.berg + 1)), arrowdown: () => setCfg("berg", Math.max(0, cfg.berg - 1)), s: () => setCfg("sea", (cfg.sea + 1) % 7), ".": () => setRate(Math.max(1, rateIx) + 1), ",": () => setRate(Math.max(1, rateIx - 1)), a: () => setRate(0), p: () => setRate(rateIx === 1 ? 0 : 1) }[k];
  if (f) { ev.preventDefault(); f(); }
});
syncUI(); fresh(); requestAnimationFrame(tick);


`;

const CSS = `.slide{position:relative}.slide .mark{position:absolute;top:-5px;width:2px;height:9px;margin-left:7px;background:var(--mk-warn);border-radius:1px;pointer-events:none}.slide .mark::after{content:'1912';position:absolute;left:5px;top:-4px;font:600 9px var(--anatomy-mono);color:var(--mk-warn);letter-spacing:.04em}
.ctl output{min-width:148px}
.mk-page{width:min(1280px,100% - 28px)}
.tray{position:absolute;left:12px;top:48px;width:min(450px,44%);padding:4px 6px 2px;border-radius:10px;background:color-mix(in srgb,var(--anatomy-page) 78%,transparent);border:1px solid var(--mk-line);pointer-events:none;backdrop-filter:blur(3px)}
.tray canvas{display:block;width:100%;height:auto}
.mk-over .tag{font:600 12px var(--anatomy-mono);fill:#7fe3ff;paint-order:stroke;stroke:#04121c;stroke-width:3px;letter-spacing:.04em;text-transform:uppercase}
.mk-over .lead{stroke:#7fe3ff;stroke-width:1.2;fill:none}
.mk-over .tag.ice{fill:#eaf6ff}.mk-over .lead.ice{stroke:#eaf6ff;opacity:.7}
body[data-theme=light] .mk-over .tag.ice{fill:#0b3a66;stroke:#fff}body[data-theme=light] .mk-over .lead.ice{stroke:#0b3a66}
@media (max-width:560px){.tray{width:72%;top:auto;bottom:52px;left:8px;right:auto}.mk-story{top:40px}.ctl output{min-width:86px;font-size:.9em}}`;

const stage = stageHtml({
  W, H, fig: "Fig 33", title: "Sinking the Titanic", xray: true,
  label: "An ocean liner with four funnels steaming through a block of sea cut out like a diorama, with the sea bed underneath and an iceberg ahead whose bulk below the water is far bigger than the ice above it. A side-on diagram shows her sixteen compartments and the fifteen bulkheads between them, filling with water from the bow and spilling over each bulkhead top in turn. Depending on the speed, the sea and the size of the ice she misses, scrapes, folds her bow, floats low, or breaks in two and goes to the bottom. A cow stands on the forecastle and ends up on an ice floe.",
  keysHelp: "Sinking the Titanic: drag to rotate, X to see inside; space or I spawns an iceberg right ahead, F sights one far off, N is the real night, H the helm, R a new ship; left and right change the speed, up and down the iceberg, S the sea; comma and full stop slow time down and speed it up, P pauses, A hands the clock back",
  extra: `<div class="tray" aria-hidden="true"><canvas id="tray" width="900" height="290"></canvas></div>`,
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Titanic controls">
  <div class="ctl-row"><span class="ctl-label">Speed</span><div class="slide"><input id="kn" type="range" min="2" max="100" step="0.5" value="22.5" aria-label="Ship speed in knots"><i class="mark" style="left:calc(20.9% - 2px)" title="The real night: about 22 knots"></i></div><output id="kn-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Sea</span><div class="slide"><input id="sea" type="range" min="0" max="6" step="1" value="0" aria-label="Sea state, from flat calm to storm"><i class="mark" style="left:0%" title="The real night: flat calm"></i></div><output id="sea-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Iceberg</span><div class="slide"><input id="berg" type="range" min="0" max="5" step="1" value="3" aria-label="Iceberg size"><i class="mark" style="left:calc(60% - 9px)" title="The real night: 15 to 30 m high, about 120 m long"></i></div><output id="berg-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Helm</span><button type="button" id="helm" aria-pressed="true">Hard over (what they did)</button></div>
  <div class="ctl-row"><span class="ctl-label">Time</span><div class="slide"><input id="rate" type="range" min="0" max="13" step="1" value="0" aria-label="Time-lapse: automatic at the left, then paused, slow motion, real time and up to 1200 times faster"></div><output id="rate-out">Auto</output><button type="button" id="auto" aria-pressed="true" title="Let the toy pick the speed for each stretch (A)">Auto</button></div>
  <div class="ctl-row"><span class="ctl-label">Run</span><button type="button" id="spawn" class="danger" title="Drop an iceberg right in front of her, now (Space)">Spawn iceberg</button><button type="button" id="go" title="Put the iceberg where a lookout would first see it for this sea and this size of ice. She may miss it. (F)">Sight it far off</button><button type="button" id="night" aria-pressed="true" title="14 April 1912: 22.5 knots, flat calm, medium berg, helm hard over (N)">The real night</button><button type="button" id="reset">New ship</button></div>
</div>`;

const foot = footHtml({
  theme, slug: "titanic",
  real: "her size, draught and 52,310 tons; the sixteen compartments and the deck each of the fifteen bulkheads stopped at (British inquiry report, 1912); the builders' rule that she floats with any two flooded or the first four; about 22 knots, a flat calm, an iceberg seen about 500 yards off, her head turned to port and the ice taken on the starboard bow, 37 seconds to turn two points; damage about ten feet above the keel; 2 h 40 min to sink; the break between the second and third funnels. Impact energy uses the reduced mass of ship and ice, and the strength of the bow is one number fitted to the builder's own inquiry evidence (a square hit at 22 knots folds 80 to 100 ft of it).",
  made: "the hull shape, how leaky a dented seam is, how freely water gets past a bulkhead top, where the berg sat relative to the bow, how the helm answers, when the hull snaps, how much sooner a berg is seen with a sea breaking round it, how much a rough sea slops over a bulkhead, how the ice breaks (the energy of the hit per kilogram of ice, against a published threshold for breaking ice of that size that was worked out for impacts far faster than any ship, so it flatters the ship), every splash, and Gertie, the Chief Safety Officer (Fig 35), who comes through every run though her hat does not. Those were set once so that the real night's settings give the real night; everything else is whatever the same model then does, so treat anything past her real 23 knots as an argument, not a fact, and anything near 100 as a cartoon. The sea here is 100 m deep (the wreck lies about 3,800 m down), Gertie is about six times life size, and no people are shown.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Sinking the Titanic", fig: "Fig 33", hint: "Space: spawn an iceberg", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "The iceberg opened six compartments along the bow, through gaps that added up to a little over a square metre. That alone does not sink a ship built as sixteen watertight boxes. What does is where the walls between the boxes stopped: the ones in the middle only ran up to E deck, about three metres above the waterline. Flood the first five and the bow sits low enough for water to climb over the next wall, which sinks the bow further, which puts the wall after that under. The diagram in the corner shows it happening. Change the speed, the sea or the ice and the same sums decide what happens instead: hit a growler and she shoves it aside, ram a big berg square at 22 knots and she folds her bow and floats, do it at 50 and there is not much ship left to argue about, and at 100 she folds past the third funnel and is gone in two or three minutes.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
