import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;

// Truth: an F1 car is grip-limited, and most of the grip in a fast corner comes from downforce, which grows with speed
// squared and costs drag. The 2026 cars move their front and rear wing flaps between a high-downforce Corner Mode and a
// low-drag Straight Mode (DRS is gone), run about 400 kW of engine and 350 kW of MGU-K, and weigh at least 768 kg.
// The battery only has what the car harvested, so the electric push runs out on long straights. Carbon brakes live at
// several hundred to over 1,000 °C. Following closely costs front downforce in corners.
// Toy: a quasi-steady lap simulation on a made-up circuit with round-number aero, tyre and energy figures.
const PLATE = { x: -5.7, y: -2.55, w: 11.4, d: 5.1, r: 0.5 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.7, 0), [-4.6, -2, 1.5], [4.6, 2, 1.5], [4.6, -2, 1.5]], W, H, { pad: 30, azimuth: 45 });
const DATA = { W, H, P, PLATE };

const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (a, lo, hi) => Math.min(hi, Math.max(lo, a));
const CX = -0.7; // where the car sits on the plate
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [CX, 0, 0.3], plate: { ...D.PLATE, h: 0.45, foot: 0.25, col: "#2c2e33", side: "#17181b" }, shadowBox: [-6.2, -3.2, -1, 6.2, 3.2, 3] });
const { box, prism, circle, lathe, tube, sphere, loft, roundPoly } = E;
const lightTheme = document.body.dataset.theme === "light";
if (lightTheme) { E.plate.col = "#6a6d74"; E.plate.side = "#c9c9c4"; }
E.bindTools(stage);
const mcv = stage.querySelector(".m-cv"), mctx = mcv.getContext("2d");
const sceneG = stage.querySelector('[data-part="scene"]');
const fx1 = (v) => v.toFixed(1);
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ---------------- the circuit: straights and corners (radius m, turn in degrees, + is left) ----------------
const TRACK = [["S", 820, "Main straight"], ["C", 17, 150, "Hairpin"], ["S", 260], ["C", 130, 75, "Fast sweeper"], ["S", 240], ["C", 45, 55, "Esses"], ["C", 45, -55], ["S", 680, "Back straight"], ["C", 24, 45, "Chicane"], ["C", 24, -45], ["S", 210], ["C", 75, 135, "Last corner"], ["S", 140]];
const DS = 2, G = 9.81, RHO = 1.2;
let pts = [];
(function () { let x = 0, y = 0, h = 0, s = 0, seg = 0; for (const t of TRACK) { const len = t[0] === "S" ? t[1] : t[1] * Math.abs(t[2]) * Math.PI / 180; const kap = t[0] === "S" ? 0 : Math.sign(t[2]) / t[1]; const n = Math.round(len / DS); for (let i = 0; i < n; i++) { pts.push({ s, x, y, kap, seg, straight: t[0] === "S" && t[1] > 200 }); h += kap * DS; x += Math.cos(h) * DS; y += Math.sin(h) * DS; s += DS; } seg++; }
  const ex = x, ey = y, N = pts.length; pts.forEach((p, i) => { p.mx = p.x - ex * i / N; p.my = p.y - ey * i / N; }); })();
const N = pts.length, LAP = N * DS;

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
  ball: { ball: true, R: 0.5455, zc: 0.5455 + 0.07 },
  walk: { dz: 0, splay: 0, head: [0, 0], noLegs: true },
  cab: { dz: 0, splay: 0, head: [0, 0], headOnly: true },     // F1: her head, ears and a neck, and nothing else; the front legs are drawn separately             // standing, with her legs left off so that they can be drawn swinging          // the spherical cow: 680 kg at the density of water is a ball 1.09 m across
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
    if (ps.headOnly) { const nk = [head[0] - 0.05, head[0] + 0.24, -0.19, 0.19, head[4] - 0.42, head[4] + 0.2]; addSkin(blk(nk, 0.02), G_COL.white); solidBox(nk); } else { addSkin(blk(body, 0.03), G_COL.white); solidBox(body); }
    addSkin(blk(head, 0.026), G_COL.black); solidBox(head);
    addSkin(blk(snout, 0.02), G_COL.pink); solidBox(snout);
    flank = (x, z, side) => [[x, side * HW, z], [0, side, 0]];
    back = (x, y) => [[x, y, top], [0, 0, 1]];
    if (!ps.headOnly) {
    // a black saddle over her rump, and a patch on her back. Her flanks are kept for the continents
    addSkin(gBlock(body[0] - 0.012, body[0] + 0.27, -HW - 0.012, HW + 0.012, top - 0.2, top + 0.012, 0.012, 0.07), G_COL.black);
    addSkin(gJoin([gBlock(-0.44, -0.14, -0.24, 0.06, top - 0.02, top + 0.012, 0.008, 0.07), gBlock(-0.26, 0.04, -0.04, 0.2, top - 0.02, top + 0.012, 0.008, 0.07)]), G_COL.black);
    }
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
    if (ps.headOnly) { /* no legs here */ } else if (ps.lie) {
      for (const s of [-1, 1]) {
        const f = [0.62, 1.1, s > 0 ? 0.07 : -0.26, s > 0 ? 0.26 : -0.07, 0, 0.19], h = [-0.8, -0.26, s > 0 ? 0.3 : -0.49, s > 0 ? 0.49 : -0.3, 0, 0.19];
        addSkin(blk(f, 0.016), G_COL.white); addSkin(blk(h, 0.016), s < 0 ? G_COL.black : G_COL.white); solidBox(f, 0, true); solidBox(h, 0, true);
        for (const q of [f, h]) fix(gBlock(q[1] - 0.085, q[1] + 0.005, q[2] - 0.005, q[3] + 0.005, 0, 0.195, 0.012), G_COL.hoof, "satin");
      }
    } else {
      for (const lx of B.legX) for (const s of [-1, 1]) {
        const yc = s * (B.legY + ps.splay), m = (-s * ps.splay) / zt;
        if (!ps.noLegs) { addSkin(gBlock(lx - w, lx + w, yc - w, yc + w, 0, zt, 0.016, 0.07, m), lx < 0 && s < 0 ? G_COL.black : G_COL.white); fix(gBlock(lx - w - 0.005, lx + w + 0.005, yc - w - 0.005, yc + w + 0.005, 0, 0.09, 0.012, 0, m), G_COL.hoof, "satin"); }
        solidBox([lx - w, lx + w, yc - w, yc + w, 0, zt], m, true);
      }
      const ud = [-0.5, -0.16, -0.17, 0.17, body[4] - 0.17, body[4] + 0.03];
      addSkin(blk(ud, 0.02), G_COL.udder); solidBox(ud);
      for (const sx of [-0.42, -0.24]) for (const sy of [-0.09, 0.09]) fix(gBlock(sx - 0.022, sx + 0.022, sy - 0.022, sy + 0.022, ud[4] - 0.05, ud[4] + 0.01, 0.006), G_COL.pink);
    }
    // her kit: an orange vest round her chest with two reflective strips, and CSO in squares on both sides
    const vb = (x0, x1, off) => gBlock(x0, x1, -HW - off, HW + off, Math.max(0.002, body[4] - off), top + off, 0.01);
    if (!ps.headOnly) vest.push(part(vb(0.24, 0.774, 0.014), G_COL.vest, { mat: "matte" }), part(vb(0.265, 0.325, 0.018), G_COL.strip, { mat: "gloss" }), part(vb(0.655, 0.715, 0.018), G_COL.strip, { mat: "gloss" }));
    if (!ps.headOnly) for (const s of [-1, 1]) vest.push(part(gDecal(gPixelText("CSO", 0.016), (u, v) => [[0.49 + s * u, s * HW, body[4] + 0.43 + v], [0, s, 0]], 0.0155), G_COL.ink, { mat: "matte" }));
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
  for (const L of (ps.headOnly ? [] : lands)) {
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


// one leg on its own, for walking: hung from its hip (the top of the leg), in her frame. zt is where the leg meets her body
function gertieLeg(lx, side) {
  const w = G_B.legW, zt = G_B.body[4] + 0.03, yc = side * G_B.legY, out = [];
  const p = (g, col, mat) => ({ mesh: g.P, idx: g.I, norm: g.N, col, mat });
  out.push(p(gBlock(lx - w, lx + w, yc - w, yc + w, 0, zt + 0.04, 0.016, 0.07), lx < 0 && side < 0 ? G_COL.black : G_COL.white, "satin"));
  out.push(p(gBlock(lx - w - 0.005, lx + w + 0.005, yc - w - 0.005, yc + w + 0.005, 0, 0.09, 0.012, 0), G_COL.hoof, "satin"));
  return { parts: out, hip: [lx, yc, zt] };
}
// a cargo harness: two black bands round her and a ring on her back where the risers meet
function gertieHarness() {
  const B = G_B.body, HW = B[3], out = [], p = (g, col, mat) => ({ mesh: g.P, idx: g.I, norm: g.N, col, mat });
  for (const x of [-0.55, 0.12]) out.push(p(gBlock(x - 0.045, x + 0.045, -HW - 0.022, HW + 0.022, B[4] - 0.022, B[5] + 0.022, 0.008), "#1b1b1e", "matte"));
  out.push(p(gBlock(-0.6, 0.17, -0.03, 0.03, B[5] + 0.015, B[5] + 0.04, 0.006), "#1b1b1e", "matte"));
  out.push(p(gBlock(-0.25, -0.15, -0.05, 0.05, B[5] + 0.03, B[5] + 0.09, 0.01), "#9aa3ad", "steel"));
  return { parts: out, ring: [-0.2, 0, B[5] + 0.08] };
}

// ---------------- the car's numbers ----------------
// 768 kg is the 2026 minimum with the driver on board and no fuel; the driver counts as at least 82 kg (2025 on).
// Gertie replaces the driver: 768 - 82 + 680, all of her, though only her head and front legs show. The extra drag of a cow's head
// sticking up through the halo, over a helmet's, is our estimate: about 0.25 m2 of CdA.
const MINW = 768, DRV = 82, FUEL = 32, COW_CDA = 0.25;
let gertie = false, WEIGHT = MINW, MASS = MINW + FUEL;
let wing = 0.5, aeroAuto = true, follow = 0, ducts = true, slow = false;
const aero = (straightMode) => { const cla = 2.4 + 1.8 * wing, cda = 0.95 + 0.4 * wing, cow = gertie ? COW_CDA : 0; return straightMode ? { cla: cla * 0.5, cda: cda * 0.62 + cow } : { cla, cda: cda + cow }; };
const MU = 1.7;
const dirtyLoss = () => (follow === 0 ? 0 : follow === 1 ? 0.18 : 0.38);
// MGU-K: full 350 kW up to 290 km/h, tapering to nothing by 340 (Overtake Mode: full to 337). vCut is where the battery budget runs out.
function kPower(v, overtake, vCut) { const kmh = v * 3.6; if (v >= vCut) return 0; const top = overtake ? 337 : 290, end = overtake ? 345 : 340; return 350e3 * (kmh < top ? 1 : clamp((end - kmh) / (end - top), 0, 1)); }
let prof = null;
function runLap(vCut) {
  const loss = dirtyLoss(), tow = follow === 0 ? 0 : follow === 1 ? 0.06 : 0.14, ot = follow > 0;
  const vmax = new Float64Array(N), v = new Float64Array(N), mode = new Uint8Array(N), dP = new Float64Array(N), hP = new Float64Array(N);
  for (let i = 0; i < N; i++) { const p = pts[i]; mode[i] = aeroAuto && p.straight ? 1 : 0; const a = aero(false), cla = a.cla * (p.kap ? 1 - loss * 0.7 : 1); const kk = Math.abs(p.kap); if (!kk) { vmax[i] = 120; continue; } const den = kk - MU * RHO * cla / (2 * MASS); vmax[i] = den <= 0 ? 120 : Math.min(120, Math.sqrt(MU * G / den)); }
  const latFrac = (i, vv) => { const kk = Math.abs(pts[i].kap); if (!kk) return 0; const a = aero(false); const amax = MU * (G + RHO * a.cla * (1 - loss * 0.7) * vv * vv / (2 * MASS)); return clamp(vv * vv * kk / amax, 0, 1); };
  let vv = 40;
  for (let lap = 0; lap < 2; lap++) for (let i = 0; i < N; i++) {
    vv = Math.min(vv, vmax[i]); v[i] = vv;
    const a = aero(mode[i] === 1), cda = a.cda * (1 - (pts[i].straight ? tow : 0));
    const drag = 0.5 * RHO * cda * vv * vv + 0.015 * MASS * G;
    const trac = MU * 0.75 * (G + 0.5 * RHO * a.cla * vv * vv / MASS) * Math.sqrt(1 - latFrac(i, vv) ** 2);
    const kAvail = kPower(vv, ot && pts[i].straight, vCut), accP = (400e3 + kAvail) / Math.max(vv, 5) - drag;
    const acc = Math.min(trac, accP / MASS);
    // how much of the electric power this bit of track actually used
    const need = (acc * MASS + drag) * Math.max(vv, 5); dP[i] = vv >= vmax[i] - 0.01 ? 0 : clamp(need - 400e3, 0, kAvail);
    hP[i] = vv >= vmax[i] - 0.01 && pts[i].kap ? Math.min(ot ? 150e3 : 110e3, Math.max(0, 400e3 - drag * vv)) : 0;
    vv = Math.sqrt(Math.max(1, vv * vv + 2 * acc * DS));
  }
  vv = v[0];
  for (let lap = 0; lap < 2; lap++) for (let i = N - 1; i >= 0; i--) {
    const a = aero(false), drag = 0.5 * RHO * a.cda * vv * vv;
    const dec = (0.88 * MU * (MASS * G + 0.5 * RHO * a.cla * vv * vv) * Math.sqrt(1 - latFrac(i, vv) ** 2) + drag) / MASS;
    const vb = Math.sqrt(vv * vv + 2 * dec * DS);
    if (vb < v[i]) { v[i] = vb; mode[i] = 0; dP[i] = 0; }
    vv = v[i];
  }
  const brake = new Float64Array(N);
  let dep = 0, har = 0;
  for (let i = 0; i < N; i++) {
    const a2 = v[i], b2 = v[(i + 1) % N]; brake[i] = a2 > b2 + 0.01 ? (a2 * a2 - b2 * b2) / (2 * DS) : 0; if (brake[i] > 0.5 * G) mode[i] = 0;
    if (brake[i] > 0.3 * G) { const a = aero(false); hP[i] = Math.min(350e3, Math.max(0, (MASS * brake[i] - 0.5 * RHO * a.cda * a2 * a2) * a2)); dP[i] = 0; }
    const dt = DS / Math.max(5, a2); dep += dP[i] * dt; har += hP[i] * dt;
  }
  return { v, mode, brake, dP, hP, dep, har };
}
let lapPerson = 0;
function simulate() {
  // the lap has to be energy neutral: the MGU-K can only spend what was harvested. Find the speed where it has to stop pushing.
  let lo = 40, hi = 100, r = runLap(hi);
  if (r.dep > r.har) { for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; r = runLap(mid); if (r.dep > r.har) hi = mid; else lo = mid; } r = runLap(lo); r.vCut = lo; } else r.vCut = 999;
  const { v, brake } = r;
  const tm = new Float64Array(N + 1), soc = new Float64Array(N); let cum = 0, cmin = 0;
  for (let i = 0; i < N; i++) { tm[i + 1] = tm[i] + DS / Math.max(1, (v[i] + v[(i + 1) % N]) / 2); cum += (r.hP[i] - r.dP[i]) * DS / Math.max(5, v[i]); soc[i] = cum; cmin = Math.min(cmin, cum); }
  for (let i = 0; i < N; i++) soc[i] = (soc[i] - cmin) / 1e6 + 0.5;
  let top = 0, low = 999, latPk = 0, brPk = 0; for (let i = 0; i < N; i++) { top = Math.max(top, v[i]); low = Math.min(low, v[i]); latPk = Math.max(latPk, v[i] * v[i] * Math.abs(pts[i].kap) / G); brPk = Math.max(brPk, brake[i] / G); }
  prof = { ...r, tm, soc, lap: tm[N], top, low, latPk, brPk, loss: dirtyLoss() };
  if (!gertie) lapPerson = prof.lap; else if (!simulate.inner) { const keep = prof; simulate.inner = true; gertie = false; WEIGHT = MINW; MASS = MINW + FUEL; simulate(); lapPerson = prof.lap; gertie = true; WEIGHT = MINW - DRV + GERTIE.MASS; MASS = WEIGHT + FUEL; prof = keep; simulate.inner = false; }
}
// ---------------- state ----------------
let sPos = 0, vNow = 40, now = 0, last = 0, frame = 0, visible = false, touring = true, tourClock = 0, tourStep = -1, actions = [], lastShot = "", lastEvent = "", lastEventAt = -10;
let hatOn = true, hatFly = null, cowTail = null;
let discT = 450, discWear = 0, discGone = false, tyreT = 95, wingGone = false, wingArmed = false, lapCount = 0, lapStart = 0;
let bulletUntil = -1, crash = null, flying = [], parts = [], debris = [], air = [], scroll = 0, steer = 0, pitch = 0, roll = 0, latG = 0, lonG = 0, df = 0, dfF = 0, dfR = 0, modeNow = 0, flapF = 0.42, flapR = 0.62, socNow = 2, depNow = 0, harNow = 0, clipNow = false;
const event = (tx) => { lastEvent = tx; lastEventAt = now; };
function reset() { sPos = 0; vNow = prof.v[0]; discT = 450; discWear = 0; discGone = false; tyreT = 95; wingGone = false; wingArmed = false; crash = null; flying = []; parts = []; debris = []; lapCount = 0; lapStart = now; lastEvent = ""; hatOn = true; hatFly = null; }
const idx = (s) => ((Math.floor(s / DS) % N) + N) % N;
function physics(dt) {
  if (crash) return crashStep(dt);
  const i = idx(sPos), j = (i + 1) % N, f = (sPos / DS) % 1;
  const v = prof.v[i] + (prof.v[j] - prof.v[i]) * f, brk = prof.brake[i];
  if (wingArmed && v > 80) { wingArmed = false; wingGone = true; launchWing(); event("The rear wing's let go at " + Math.round(v * 3.6) + " km/h. Most of the rear downforce just left the building, and there's a braking zone coming."); }
  if (wingGone && brk > 1.5 * G) return startCrash("spin", v);
  if (discGone && brk > 1.5 * G) return startCrash("straight", v);
  const old = vNow; vNow = v;
  lonG = dt > 0 ? clamp((v - old) / dt / G, -6, 3) : 0;
  sPos += v * dt; if (sPos >= LAP) { sPos -= LAP; lapCount++; lapStart = now; hatOn = true; }
  if (gertie && hatOn && !crash && v * 3.6 > 275) { hatOn = false; const h = cowHatW(); hatFly = { p: h, v: [-1.5, (rnd() - 0.5) * 1.2, 3.2], rot: 0, w: 5 + rnd() * 3, life: 0 }; bulletUntil = now + 1.3; event("There goes the hard hat at " + Math.round(v * 3.6) + " km/h: the strap's had enough. The wind tunnel figure has the strap letting go at about 275. She gets a new one every lap."); }
  const p = pts[i]; latG = v * v * p.kap / G; steer += (clamp(Math.atan(3.4 * p.kap) * 1.8, -0.35, 0.35) - steer) * Math.min(1, dt * 8);
  modeNow = prof.mode[i]; socNow = prof.soc[i]; depNow = prof.dP[i]; harNow = prof.hP[i]; clipNow = p.straight && brk === 0 && v >= prof.vCut - 0.5 && prof.vCut < 200;
  flapF += ((modeNow ? 0.1 : 0.42) - flapF) * Math.min(1, dt * 14); flapR += ((modeNow ? 0.06 : 0.62) - flapR) * Math.min(1, dt * 14);
  const a = aero(modeNow === 1), q2 = 0.5 * RHO * v * v, loss = p.kap ? prof.loss * 0.7 : 0;
  dfF = q2 * a.cla * 0.42 * (1 - loss * 1.6) / G; dfR = q2 * a.cla * 0.58 * (wingGone ? 0.35 : 1) / G; df = dfF + dfR;
  pitch += (clamp(-lonG * 0.007, -0.03, 0.02) - pitch) * Math.min(1, dt * 6); roll += (clamp(-latG * 0.006, -0.03, 0.03) - roll) * Math.min(1, dt * 6);
  // brakes: the front discs take a bit over half the braking that the MGU-K doesn't harvest
  const Pb = brk > 0 ? Math.max(0, (MASS * brk - 0.5 * RHO * a.cda * v * v) * v - 350e3) : 0;
  const heat = Pb * 0.56 / 2, cool = (0.12 + 0.016 * v) * (ducts ? 1 : 0.12);
  discT += (heat / 300 - cool * (discT - 120)) * dt;
  if (discT > 1100) discWear += (discT - 1100) / 100 * dt * 0.5;
  if (!discGone && discWear > 1) { discGone = true; event("The front discs have cooked past 1,100 °C for too long and oxidised away. The next big stop is going to be a problem."); }
  const target = 82 + 7 * Math.abs(latG) * (1 + prof.loss * 4.5);
  tyreT += (target - tyreT) * dt / 5;
  if (brk > 3 * G && rnd() < 0.5) for (const yy of [-0.72, 0.72]) parts.push({ k: "dust", p: [CX + 1.7, yy, 0.3], v: [-6 - rnd() * 4, (rnd() - 0.5) * 0.6, 0.3 + rnd() * 0.4], r: 0.1, life: 0, max: 0.5 + rnd() * 0.4 });
  if (brk > 2.5 * G && rnd() < 0.12) parts.push({ k: "flame", p: [CX - 2.32, 0, 0.5], v: [-3 - rnd() * 2, 0, 0.2], r: 0.16 + rnd() * 0.1, life: 0, max: 0.18 });
  if (v > 75 && rnd() < 0.1 * (df / 1500)) spawnSpark();
}
function startCrash(kind, v) {
  const runoff = kind === "spin" ? 200 : 170, a = kind === "spin" ? 1.6 * G : 2.2 * G;
  const vi = Math.sqrt(Math.max(0, v * v - 2 * a * runoff)), gpk = vi * vi / (2 * G * 2.1);
  crash = { kind, t: 0, v0: v, vi, gpk, y: 0, yaw: 0, ws: 7.5, wallX: 8.6, wall0: 8.6, hit: false, noHit: vi < 8, pop: 0 };
  event(kind === "spin" ? "No rear wing, so the moment the brakes bite the rear goes light and it swaps ends at " + Math.round(v * 3.6) + " km/h." : "Brake pedal to the floor at " + Math.round(v * 3.6) + " km/h and nothing much happens. Straight on.");
}
const leadOf = (yaw) => { const ca = Math.cos(yaw), sa = Math.sin(yaw); let lead = -9; for (const [lx, ly] of [[2.95, 0.95], [2.95, -0.95], [-2.7, 0.55], [-2.7, -0.55]]) lead = Math.max(lead, lx * ca - ly * sa); return lead; };
function crashStep(dt) {
  const c = crash; c.t += dt;
  if (c.hit) { c.pop = Math.min(1, c.pop + dt * 3); if (c.t - c.hitAt > 7 && !touring) reset(); return; }
  const stopAt = CX + leadOf(c.yaw) + 0.05, total = c.wall0 - stopAt, left = c.wallX - stopAt;
  vNow = c.vi + (c.v0 - c.vi) * clamp(left / total, 0, 1);
  if (c.noHit) c.ws = Math.max(0, c.ws - dt * 7.5 * 7.5 / (2 * (total - 1.6))); else c.ws = Math.max(2.8, c.ws - dt * 1.7);
  c.wallX -= c.ws * dt; scroll += c.ws * dt;
  if (c.kind === "spin") { c.yaw += dt * (2.0 + c.t * 1.1); c.y = Math.min(0.9, c.y + dt * 0.5); if (rnd() < 0.9) spawnSmoke(1); } else if (rnd() < 0.4) spawnSmoke(0.5);
  if (rnd() < 0.5) spawnSpark();
  const inGravel = c.wallX - 5 < CX;
  if (inGravel && rnd() < 0.7) parts.push({ k: "grit", p: [CX + (rnd() - 0.5) * 3, c.y + (rnd() - 0.5) * 1.8, 0.05], v: [-c.ws * 0.6 - rnd() * 2, (rnd() - 0.5) * 3, 1 + rnd() * 2.5], life: 0, max: 1.1, s: 0.03 + rnd() * 0.03 });
  if (c.noHit && c.ws === 0) { c.hit = true; c.hitAt = c.t; vNow = 0; event("Beached in the gravel trap, short of the wall. Lucky: it was a slow corner."); return; }
  if (c.wallX <= stopAt) {
    c.hit = true; c.hitAt = c.t; vNow = 0;
    for (let n = 0; n < 46; n++) { const s = 0.04 + rnd() * 0.09; debris.push({ p: [c.wallX - 0.2, c.y + (rnd() - 0.5) * 1.6, 0.2 + rnd() * 0.6], v: [-1 - rnd() * 5, (rnd() - 0.5) * 7, 1.5 + rnd() * 5], rot: rnd() * 6, w: (rnd() - 0.5) * 20, s, c: ["#1b1d22", "#1f4e8c", "#f2c230", "#2a2c30", "#e5e7ea"][Math.floor(rnd() * 5)], life: 0 }); }
    for (let n = 0; n < 12; n++) spawnSmoke(0.6, c.wallX - 0.3);
    event("Into the tyres at about " + Math.round(c.vi * 3.6) + " km/h: " + (c.gpk > 50 ? "a big one" : "a hard one") + ", around " + Math.round(c.gpk) + " g. The survival cell and the halo did their job (Grosjean walked away from 67 g at 192 km/h in 2020).");
  }
}
// ---------------- particles ----------------
function launchWing() { flying.push({ p: [CX - 2.4, 0, 0.9], v: [-2.6, 0.9, 4.2], rot: 0, w: 3.5, life: 0 }); bulletUntil = now + 1.2; for (let n = 0; n < 16; n++) { const s = 0.03 + rnd() * 0.05; debris.push({ p: [CX - 2.4, (rnd() - 0.5) * 1, 0.9], v: [-4 - rnd() * 5, (rnd() - 0.5) * 4, rnd() * 4], rot: 0, w: (rnd() - 0.5) * 20, s, c: rnd() < 0.5 ? "#1b1d22" : "#f2c230", life: 0 }); } }
function spawnSpark() { const cy = crash ? crash.y : 0; parts.push({ k: "spark", p: [CX - 0.5 + rnd() * 1.5, cy + (rnd() - 0.5) * 0.6, 0.04], v: [-9 - rnd() * 6, (rnd() - 0.5) * 2, 0.5 + rnd() * 1.5], life: 0, max: 0.25 + rnd() * 0.25 }); }
function spawnSmoke(a = 1, at) { const c = crash, cy = c ? c.y : 0; parts.push({ k: "smoke", p: [(at ?? CX - 1.4) + (rnd() - 0.5), cy + (rnd() - 0.5) * 1.2, 0.2], v: [-(c ? c.ws : 0) * 0.55 + rnd() * 0.4, (rnd() - 0.5) * 0.6, 0.3 + rnd() * 0.5], r: 0.3, life: 0, max: 2.2 + rnd() * 1.8, a }); }

// ---------------- the car (local: x forward, y left, z up) ----------------
const LIV = "#1f4e8c", LIV2 = "#f2c230", CARB = "#1b1d22";
const sec = (x, hw0, hw1, zb, zt, r) => roundPoly([[-hw0, zb], [hw0, zb], [hw1, zt], [-hw1, zt]], [r * 0.45, r * 0.45, r, r], 3).map(([y, z]) => [x, y, z]);
const sec6 = (x, hw0, hwS, zS, hw1, zb, zt, r) => roundPoly([[-hw0, zb], [hw0, zb], [hwS, zS], [hw1, zt], [-hw1, zt], [-hwS, zS]], [r * 0.45, r * 0.45, r * 1.6, r, r, r * 1.6], 3).map(([y, z]) => [x, y, z]);
const podSec = (x, sg, yi, yo, zb, zt, r) => roundPoly([[yi, zb], [yo, zb], [yo, zt], [yi, zt]], [0.02, r * 0.6, r, r * 0.5], 3).map(([y, z]) => [x, y * sg, z]);
// an aerofoil section in the x-z plane: leading edge at le, chord pointing backwards and tilted up by ang
function foil(le, chord, thick, ang) { const ca = Math.cos(ang), sa = Math.sin(ang); return [[0, 0], [0.06, 0.55], [0.28, 1], [0.6, 0.75], [1, 0.12], [1, -0.12], [0.6, -0.3], [0.28, -0.4], [0.06, -0.3]].map(([u, w]) => [le[0] - u * chord * ca + w * thick * 0.5 * sa, le[1] + u * chord * sa + w * thick * 0.5 * ca]); }
// local to plate: crash yaw and drift, plus a little pitch and roll
let yawVis = 0;
function Wc(p) { const c = crash, yaw = c ? c.yaw : yawVis, oy = c ? c.y : 0; const z = p[2] + p[0] * pitch + p[1] * roll, cs = Math.cos(yaw), sn = Math.sin(yaw); return [CX + p[0] * cs - p[1] * sn, oy + p[1] * cs + p[0] * sn, z]; }
const TYRE = (ww) => [[0.235, -ww / 2 + 0.012], [0.3, -ww / 2], [0.345, -ww / 2 + 0.026], [0.36, -ww / 2 + 0.075], [0.36, ww / 2 - 0.075], [0.345, ww / 2 - 0.026], [0.3, ww / 2], [0.235, ww / 2 - 0.012]];
// the same thing as a matrix, for the cached parts
const mul = (A, B) => [A[0] * B[0] + A[1] * B[3] + A[2] * B[6], A[0] * B[1] + A[1] * B[4] + A[2] * B[7], A[0] * B[2] + A[1] * B[5] + A[2] * B[8], A[3] * B[0] + A[4] * B[3] + A[5] * B[6], A[3] * B[1] + A[4] * B[4] + A[5] * B[7], A[3] * B[2] + A[4] * B[5] + A[5] * B[8], A[6] * B[0] + A[7] * B[3] + A[8] * B[6], A[6] * B[1] + A[7] * B[4] + A[8] * B[7], A[6] * B[2] + A[7] * B[5] + A[8] * B[8], A[0] * B[9] + A[1] * B[10] + A[2] * B[11] + A[9], A[3] * B[9] + A[4] * B[10] + A[5] * B[11] + A[10], A[6] * B[9] + A[7] * B[10] + A[8] * B[11] + A[11]];
function Wm() { const c = crash, yaw = c ? c.yaw : yawVis, cs = Math.cos(yaw), sn = Math.sin(yaw); return [cs, -sn, 0, sn, cs, 0, pitch, roll, 1, CX, c ? c.y : 0, 0]; }
const WHEELS = [[1.7, 0.3, true, 1], [1.7, 0.3, true, -1], [-1.7, 0.38, false, 1], [-1.7, 0.38, false, -1]].map(([wx, ww, front, sg]) => ({ wx, ww, front, sg, yc: sg * (0.95 - ww / 2), out: sg * (ww / 2 - 0.02) }));
const rimOf = (w, emit) => lathe([[0, w.out - w.sg * 0.05], [0.07, w.out - w.sg * 0.05], [0.09, w.out - w.sg * 0.035], [0.21, w.out - w.sg * 0.02], [0.236, w.out]], "#2a2d32", { c: [w.wx, w.yc, 0.36], axis: "y", mat: "metal", seg: 30, emit, shell: true });
// everything on the car that never changes shape or colour: meshed once, then just moved
function bodyParts(hitFront, noWing, cow) {
  const S = { shell: true }, Pn = { mat: "paint" }, Cb = { mat: "carbon" }, out = [];
  // floor and diffuser
  out.push(prism([[1.25, -0.3], [1.25, 0.3], [0.8, 0.88], [-1.3, 0.88], [-1.95, 0.55], [-2.3, 0.5], [-2.3, -0.5], [-1.95, -0.55], [-1.3, -0.88], [0.8, -0.88]], "z", 0.04, 0.085, CARB, Cb), prism([[-1.9, 0.085], [-2.35, 0.32], [-2.35, 0.085]], "y", -0.5, 0.5, CARB, Cb));
  // nose and survival cell: one skin over a row of sections
  const tub = [[0.25, 0.34, 0.3, 0.09, 0.66, 0.09], [-0.38, 0.34, 0.3, 0.09, 0.66, 0.09]];
  const nose = [[2.82, 0.06, 0.05, 0.16, 0.22, 0.03], [2.4, 0.11, 0.1, 0.14, 0.28, 0.045], [1.8, 0.19, 0.17, 0.12, 0.41, 0.06], [1.25, 0.27, 0.24, 0.1, 0.55, 0.08], [0.75, 0.32, 0.28, 0.09, 0.63, 0.09]];
  out.push(loft((hitFront ? [[1.25, 0.2, 0.17, 0.14, 0.4, 0.05], nose[3], nose[4]] : nose).concat(tub).map((s) => sec(...s)), LIV, { ...Pn, ...S }));
  // cockpit opening and headrest
  out.push(prism(E.rrect(-0.32, 0.42, -0.2, 0.2, 0.12), "z", 0.655, 0.668, "#0b0c0e", { mat: "matte", bevel: 0 }), prism(roundPoly([[-0.36, -0.22], [-0.2, -0.24], [-0.2, 0.24], [-0.36, 0.22]], 0.04, 2), "z", 0.66, 0.8, "#15171a", { mat: "rubber" }));
  // engine cover and airbox, with its stripe and intake
  out.push(loft([[-0.38, 0.33, 0.3, 0.6, 0.14, 0.09, 0.98, 0.1], [-0.6, 0.33, 0.3, 0.58, 0.13, 0.09, 1.0, 0.1], [-1.0, 0.31, 0.28, 0.52, 0.1, 0.09, 0.86, 0.09], [-1.5, 0.26, 0.2, 0.44, 0.07, 0.09, 0.64, 0.06], [-1.95, 0.16, 0.11, 0.36, 0.05, 0.12, 0.46, 0.04], [-2.12, 0.1, 0.07, 0.3, 0.04, 0.16, 0.36, 0.03]].map((s) => sec6(...s)), LIV, { ...Pn, ...S }));
  out.push(prism(roundPoly([[-0.1, 0.84], [0.1, 0.84], [0.07, 0.96], [-0.07, 0.96]], 0.03, 2), "x", -0.375, -0.368, "#08090a", { mat: "matte", bevel: 0 }));
  out.push(loft([[-0.5, 1.005], [-0.9, 0.9], [-1.5, 0.66], [-1.95, 0.48]].map(([x, z]) => roundPoly([[-0.035, z - 0.01], [0.035, z - 0.01], [0.03, z + 0.022], [-0.03, z + 0.022]], 0.008, 1).map(([y, zz]) => [x, y, zz])), LIV2, Pn));
  // sidepods with their inlets, and the radiators inside them
  for (const sg of [-1, 1]) {
    out.push(loft([[0.55, 0.33, 0.8, 0.1, 0.52, 0.1], [0.2, 0.33, 0.85, 0.09, 0.55, 0.12], [-0.4, 0.33, 0.85, 0.09, 0.5, 0.12], [-1.0, 0.3, 0.68, 0.09, 0.37, 0.1], [-1.5, 0.26, 0.5, 0.09, 0.25, 0.07], [-1.95, 0.2, 0.36, 0.09, 0.16, 0.04]].map(([x, yi, yo, zb, zt, r]) => podSec(x, sg, yi, yo, zb, zt, r)), LIV, { ...Pn, ...S }));
    out.push(prism(roundPoly([[sg * 0.4, 0.22], [sg * 0.74, 0.22], [sg * 0.74, 0.46], [sg * 0.4, 0.46]], 0.05, 2), "x", 0.548, 0.556, "#08090a", { mat: "matte", bevel: 0 }));
    out.push(prism([[0.36, 0.13], [0.42, 0.14], [0.1, 0.5], [0.04, 0.49]], "y", sg > 0 ? 0.4 : -0.78, sg > 0 ? 0.78 : -0.4, "#7d848c", { mat: "steel" }));
  }
  // front wing main plane, endplates and pylons (the flaps move, so they are drawn live)
  if (!hitFront) {
    out.push(prism(foil([2.99, 0.09], 0.56, 0.05, 0.07), "y", -0.95, 0.95, CARB, Cb));
    for (const yy of [-0.97, 0.95]) out.push(prism([[2.3, 0.06], [3.0, 0.06], [3.0, 0.2], [2.45, 0.35], [2.3, 0.3]], "y", yy, yy + 0.02, LIV, Pn));
    for (const yy of [-0.09, 0.07]) out.push(prism([[2.5, 0.11], [2.72, 0.11], [2.66, 0.18], [2.48, 0.2]], "y", yy, yy + 0.02, CARB, Cb));
  }
  // rear wing endplates and main plane; beam wing, pylon and crash structure
  if (!noWing) { for (const yy of [-0.53, 0.51]) out.push(prism([[-1.98, 0.38], [-2.68, 0.38], [-2.68, 1.02], [-2.08, 1.0], [-1.98, 0.8]], "y", yy, yy + 0.02, LIV, Pn)); out.push(prism(foil([-2.2, 0.86], 0.4, 0.05, 0.1), "y", -0.51, 0.51, CARB, Cb)); }
  out.push(prism(foil([-2.2, 0.42], 0.28, 0.035, 0.12), "y", -0.45, 0.45, CARB, Cb), prism([[-2.05, 0.3], [-2.3, 0.3], [-2.42, 0.86], [-2.3, 0.86]], "y", -0.025, 0.025, CARB, Cb), box(-2.36, -2.12, -0.07, 0.07, 0.24, 0.36, CARB, Cb));
  // suspension, driveshafts, calipers
  for (const w of WHEELS) {
    if (hitFront && w.front && w.sg > 0) continue;
    const { wx, ww, front, sg } = w, ox = front ? 1.0 : -1.45, oy = sg * (front ? 0.27 : 0.2), hy = sg * (0.95 - ww) + sg * 0.02, R = 0.014;
    out.push(tube([[ox + (front ? 0.3 : 0.25), oy, 0.5], [wx, hy, 0.47]], R, CARB, Cb), tube([[ox + (front ? 0.95 : -0.5), oy * 0.8, 0.44], [wx, hy, 0.47]], R, CARB, Cb), tube([[ox + (front ? 0.3 : 0.25), oy, 0.16], [wx, hy, 0.22]], R, CARB, Cb), tube([[ox + (front ? 0.95 : -0.5), oy * 0.7, 0.17], [wx, hy, 0.22]], R, CARB, Cb), tube([[wx, hy, 0.24], [wx - (front ? 0.1 : -0.1), oy, 0.5]], R * 0.9, CARB, Cb));
    if (!front) out.push(tube([[wx, sg * 0.14, 0.36], [wx, hy, 0.36]], 0.024, "#8d939b", { mat: "steel" }));
  }
  // halo
  const hp = [[-0.34, -0.3, 0.66]]; for (let i = 0; i <= 14; i++) { const t = -Math.PI / 2 + (Math.PI * i) / 14; hp.push([-0.28 + 0.58 * Math.cos(t), 0.3 * Math.sin(t), 0.82 + 0.06 * Math.cos(t)]); } hp.push([-0.34, 0.3, 0.66]);
  out.push(tube(hp, 0.027, "#1a1b1e", { mat: "gloss", seg: 8 }), tube([[0.44, 0, 0.64], [0.31, 0, 0.87]], 0.026, "#1a1b1e", { mat: "gloss", seg: 8 }));
  // the driver: helmet and visor above the tub, the rest inside it. Not when Gertie is driving
  if (!cow) {
  const suit = "#e9eef5", Mt = { mat: "matte" };
  out.push(sphere([-0.1, 0, 0.79], 0.125, LIV2, { mat: "gloss", lat: 10, lon: 16 }), tube(Array.from({ length: 9 }, (_, i) => { const a = -1.05 + (2.1 * i) / 8; return [-0.1 + 0.118 * Math.cos(a), 0.118 * Math.sin(a), 0.805]; }), 0.026, "#0d0e10", { mat: "chrome", seg: 6 }));
  out.push(tube([[0.08, 0, 0.22], [-0.14, 0, 0.6]], [0.13, 0.15], suit, Mt), sphere([-0.13, 0, 0.62], 0.16, suit, { mat: "matte", squash: [0.8, 1.25, 0.7] }));
  for (const sg of [-1, 1]) out.push(tube([[0.1, sg * 0.09, 0.22], [0.62, sg * 0.1, 0.36], [1.12, sg * 0.08, 0.26]], [0.075, 0.06, 0.045], suit, Mt), tube([[-0.12, sg * 0.2, 0.58], [0.12, sg * 0.22, 0.46], [0.33, sg * 0.11, 0.56]], 0.042, suit, Mt));
  out.push(prism(roundPoly([[-0.13, 0.5], [0.13, 0.5], [0.13, 0.62], [-0.13, 0.62]], 0.03, 2), "x", 0.34, 0.36, "#15171a", Cb), tube([[0.36, 0, 0.56], [0.75, 0, 0.5]], 0.014, "#8d939b", { mat: "steel" }));
  }
  // what the bodywork hides: fuel cell, the V6 and its turbo, gearbox (the bits that glow are drawn live)
  const bank = (sg) => { const dx = Math.SQRT1_2 * sg, dz = Math.SQRT1_2, px = dz, pz = -dx; return [[0.02 * sg + px * 0.065, 0.22 + pz * 0.065], [0.02 * sg + px * 0.065 + dx * 0.19, 0.22 + pz * 0.065 + dz * 0.19], [0.02 * sg - px * 0.065 + dx * 0.19, 0.22 - pz * 0.065 + dz * 0.19], [0.02 * sg - px * 0.065, 0.22 - pz * 0.065]]; };
  const head = (sg) => { const b = bank(sg), dx = Math.SQRT1_2 * sg * 0.035, dz = Math.SQRT1_2 * 0.035; return [b[1], [b[1][0] + dx, b[1][1] + dz], [b[2][0] + dx, b[2][1] + dz], b[2]]; };
  out.push(prism(E.rrect(-0.82, -0.44, -0.27, 0.27, 0.07), "z", 0.27, 0.62, "#3a3f47", { mat: "plastic" }), box(-1.4, -0.88, -0.12, 0.12, 0.11, 0.26, "#9aa1a9", { mat: "metal" }));
  for (const sg of [-1, 1]) out.push(prism(bank(sg), "x", -1.38, -0.9, "#b4bac1", { mat: "metal" }), prism(head(sg), "x", -1.37, -0.91, "#c7272b", Pn));
  out.push(prism(roundPoly([[-0.09, 0.4], [0.09, 0.4], [0.07, 0.49], [-0.07, 0.49]], 0.03, 2), "x", -1.34, -0.92, "#15171a", Cb), lathe([[0, -0.1], [0.07, -0.1], [0.11, -0.05], [0.11, 0.04], [0.06, 0.1], [0, 0.1]], "#aeb4bb", { c: [-1.6, 0, 0.42], axis: "x", mat: "metal", seg: 18 }), prism([[-1.42, -0.15], [-1.42, 0.15], [-2.1, 0.07], [-2.1, -0.07]], "z", 0.13, 0.4, "#5b6068", { mat: "metal" }));
  return out;
}
// where she sits: in the cockpit, head up through the halo where the helmet would be (her frame moved so the head clears the halo)
const GK = gertieKit("cab", 1), COW_P = 0, COW_O = [-1.08, 0, -0.27];
const COW_M = [Math.cos(COW_P), 0, -Math.sin(COW_P), 0, 1, 0, Math.sin(COW_P), 0, Math.cos(COW_P), COW_O[0], COW_O[1], COW_O[2]];
const cowL = (q) => [COW_M[0] * q[0] + COW_M[2] * q[2] + COW_O[0], q[1], COW_M[6] * q[0] + COW_M[8] * q[2] + COW_O[2]];
const cowHatW = () => { const h = GK.hatSeat.o; return Wc(cowL(h)); };
// her front legs, square, white: from her shoulders in the tub, out under the halo and over the cockpit sides, hooves on the sidepods
function cowArms() {
  const out = [], w = 0.08;
  for (const sg of [-1, 1]) {
    const hoof = [0.05, sg * 0.62, 0.57], sh = [-0.2, sg * 0.12, 0.8], d = gSub(sh, hoof), L = Math.hypot(d[0], d[1], d[2]) + 0.06, up = gNorm(d), ex = gNorm(gCross([0, 0, 1], up)), ey = gCross(up, ex);
    const map = (q) => [hoof[0] + ex[0] * q[0] + ey[0] * q[1] + up[0] * q[2], hoof[1] + ex[1] * q[0] + ey[1] * q[1] + up[1] * q[2], hoof[2] + ex[2] * q[0] + ey[2] * q[1] + up[2] * q[2]];
    for (const [g, col] of [[gBlock(-w, w, -w, w, 0.02, L, 0.016, 0.07), G_COL.white], [gBlock(-w - 0.005, w + 0.005, -w - 0.005, w + 0.005, 0, 0.1, 0.012, 0), G_COL.hoof]]) out.push({ mesh: g.P.map(map), idx: g.I, norm: g.N.map((n) => gNorm(map(n).map((v, i) => v - hoof[i]))), col, mat: "satin" });
  }
  return out;
}
function carObjects() {
  const O = [], c = crash, hitFront = !!(c && c.hit && !c.noHit && c.kind === "straight"), M = Wm();
  O.push({ cache: "body", rev: (hitFront ? 1 : 0) + (wingGone ? 2 : 0) + (gertie ? 4 : 0), m: M, parts: () => bodyParts(hitFront, wingGone, gertie) });
  // Gertie in the cockpit: life-size head up through the halo, front legs on it, hard hat on until the strap goes
  if (gertie) {
    const GM = mul(M, COW_M);
    O.push({ cache: "cow", rev: 0, m: GM, parts: () => GK.parts(null, 0) }, { cache: "cowarms", rev: 0, m: M, parts: cowArms });
    if (hatOn) O.push({ cache: "cowhat", rev: 0, m: mul(GM, gertieHatM(GK)), parts: () => gertieHat(1) });

  }
  // wheels: tyre, stripe and nut cached; rims and discs glow with the brakes, so they are live
  const glowT = clamp((discT - 650) / 550, 0, 1), cs = Math.cos(steer), sn = Math.sin(steer);
  WHEELS.forEach((w, n) => {
    if (hitFront && w.front && w.sg > 0) return;
    const hub = [w.wx, w.yc, 0.36], mW = w.front ? mul(M, [cs, -sn, 0, sn, cs, 0, 0, 0, 1, w.wx - (w.wx * cs - w.yc * sn), w.yc - (w.yc * cs + w.wx * sn), 0]) : M;
    O.push({ cache: "wheel" + n, rev: 0, m: mW, parts: () => [lathe(TYRE(w.ww), "#131416", { c: hub, axis: "y", mat: "rubber", seg: 30, shell: true }), lathe([[0, w.out - w.sg * 0.065], [0.045, w.out - w.sg * 0.065], [0.045, w.out - w.sg * 0.03], [0, w.out - w.sg * 0.03]], LIV2, { c: hub, axis: "y", mat: "paint", seg: 12, shell: true }), lathe([[0.302, w.sg * (w.ww / 2 + 0.003)], [0.34, w.sg * (w.ww / 2 - 0.02)]], "#e8c22a", { c: hub, axis: "y", mat: "paint", seg: 30, shell: true }), prism([[w.wx - 0.09, 0.47], [w.wx + 0.09, 0.47], [w.wx + 0.11, 0.56], [w.wx - 0.11, 0.56]], "y", w.yc - w.sg * 0.06 - 0.045, w.yc - w.sg * 0.06 + 0.045, "#c7272b", { mat: "paint" })].concat(w.front ? [] : [rimOf(w)]) });
    const xf = w.front ? (p) => { const dx = p[0] - w.wx, dy = p[1] - w.yc; return Wc([w.wx + dx * cs - dy * sn, w.yc + dy * cs + dx * sn, p[2]]); } : Wc, din = -w.sg * 0.06;
    O.push({ xf, parts: [w.front ? rimOf(w, ["#ff5a14", glowT * 0.55]) : null, lathe([[0.05, din - 0.016], [0.175, din - 0.016], [0.175, din + 0.016], [0.05, din + 0.016]], "#3b3d42", { c: hub, axis: "y", mat: "carbon", seg: 24, emit: ["#ff6a1a", w.front ? glowT : glowT * 0.4], emitK: 2.6 })] });
  });
  const live = [];
  // flaps, front and rear
  if (!hitFront) live.push(prism(foil([2.66, 0.135], 0.3, 0.035, flapF), "y", -0.93, -0.2, LIV2, { mat: "paint" }), prism(foil([2.66, 0.135], 0.3, 0.035, flapF), "y", 0.2, 0.93, LIV2, { mat: "paint" }), prism(foil([2.45, 0.2], 0.26, 0.03, flapF * 1.25), "y", -0.93, -0.22, LIV2, { mat: "paint" }), prism(foil([2.45, 0.2], 0.26, 0.03, flapF * 1.25), "y", 0.22, 0.93, LIV2, { mat: "paint" }));
  if (!wingGone) live.push(prism(foil([-2.43, 0.93], 0.25, 0.03, flapR), "y", -0.51, 0.51, LIV2, { mat: "paint" }));
  // rain light: flashes when the car is harvesting or has run out of electric boost
  const blink = (clipNow || harNow > 50e3) && Math.floor(now * 8) % 2 === 0;
  live.push(box(-2.375, -2.36, -0.05, 0.05, 0.26, 0.34, "#3a0a0a", { emit: ["#ff2a1a", blink ? 1 : 0.12], emitK: 2.4, bevel: 0 }));
  // battery and MGU-K: blue when spending, green when harvesting. Exhausts glow on the throttle.
  const kFlow = depNow > 1e3 ? ["#4fb3ff", clamp(depNow / 350e3, 0.25, 1)] : harNow > 1e3 ? ["#3ddc84", clamp(harNow / 350e3, 0.3, 1)] : ["#3ddc84", 0.06];
  const thr = (!crash && prof.brake[idx(sPos)] === 0 ? 1 : 0) * clamp(vNow / 60, 0.3, 1), hotEx = ["#ff7a1a", 0.15 + 0.6 * thr];
  live.push(prism(E.rrect(-0.82, -0.44, -0.26, 0.26, 0.04), "z", 0.105, 0.25, "#1d6b4a", { mat: "plastic", emit: kFlow, emitK: 1.4 }), lathe([[0, -0.11], [0.075, -0.11], [0.075, 0.11], [0, 0.11]], "#c98a3b", { c: [-1.02, -0.215, 0.2], axis: "x", mat: "copper", seg: 16, emit: kFlow, emitK: 1.2 }),
    tube([[-1.68, 0, 0.42], [-2.0, 0, 0.43], [-2.26, 0, 0.5]], [0.045, 0.045, 0.052], "#6f5a48", { mat: "steel", emit: hotEx, emitK: 1.2 }));
  for (const sg of [-1, 1]) for (let n = 0; n < 3; n++) live.push(tube([[-0.98 - n * 0.15, sg * 0.17, 0.33], [-1.04 - n * 0.15, sg * 0.215, 0.27], [-1.44, sg * 0.17, 0.3], [-1.56, sg * 0.08, 0.42]], 0.02, "#8a5a3a", { mat: "copper", emit: hotEx, emitK: 1.8, seg: 6 }));
  O.push({ xf: Wc, parts: live });
  return O;
}
const LABELS = [
  { p: [-1.14, 0.08, 0.4], text: "1.6 L V6 turbo", sub: "about 400 kW, sustainable fuel" }, { p: [-1.02, -0.215, 0.2], text: "MGU-K", sub: "350 kW motor and generator" }, { p: [-0.63, 0, 0.16], text: "Battery", sub: "harvest it, then spend it" },
  { p: [-0.63, 0.15, 0.55], text: "Fuel cell", sub: "behind the driver" }, { p: [-1.8, 0, 0.3], text: "Gearbox", sub: "8 speeds, carries the rear suspension" }, { p: [0.2, 0.6, 0.35], text: "Radiator", sub: "one in each sidepod" },
  { p: [1.7, 0.72, 0.36], text: "Carbon brake disc", sub: "happy past 1,000 °C" }, { p: [0.6, -0.2, 0.4], text: "Survival cell", sub: "carbon tub round the driver" }, { p: [-1.6, 0, 0.46], text: "Turbocharger", sub: "" },
];
const TYRE_WALL = [[0.15, 0], [0.27, 0], [0.3, 0.05], [0.3, 0.21], [0.27, 0.26], [0.15, 0.26]];
function draw(dt) {
  const kap = pts[idx(sPos)].kap, objs = [], X0 = -5.5, X1 = 5.5;
  yawVis += ((crash ? 0 : steer * 0.3) - yawVis) * Math.min(1, dt * 6);
  if (!crash) scroll += vNow * dt * 0.16;
  // track furniture scrolling under the car: edge lines, seams, kerbs on the inside of corners
  const deco = [box(X0, X1, -2.11, -2.05, 0.004, 0.004, "#e9e9e6", { mat: "matte" }), box(X0, X1, 2.05, 2.11, 0.004, 0.004, "#e9e9e6", { mat: "matte" })];
  const ph = scroll % 3.2;
  for (let x = X0 - ph + 3.2; x < X1; x += 3.2) { const a = Math.max(X0, x), b = Math.min(X1, x + 0.05); if (b > a) deco.push(box(a, b, -2.05, 2.05, 0.003, 0.003, lightTheme ? "#585b61" : "#232529", { flat: true })); }
  for (let x = X0 - (scroll % 1.6) + 1.6; x < X1; x += 1.6) { const a = Math.max(X0, x), b = Math.min(X1, x + 0.7); if (b > a) deco.push(box(a, b, -0.03, 0.03, 0.004, 0.004, lightTheme ? "#9a9da3" : "#5c5f66", { flat: true })); }
  if (kap && !crash) { const side = kap > 0 ? 1 : -1; let n = Math.floor(scroll / 0.5); for (let x = X0 - (scroll % 0.5); x < X1; x += 0.5, n--) { const a = Math.max(X0, x), b = Math.min(X1, x + 0.5); if (b <= a) continue; deco.push(box(a, b, side > 0 ? 2.11 : -2.45, side > 0 ? 2.45 : -2.11, 0, 0.035, ((n % 2) + 2) % 2 ? "#d8302c" : "#ededea", { mat: "paint", bevel: 0 })); } }
  // run-off: gravel, then the tyre wall coming to meet the car
  if (crash) {
    const c = crash, g0 = Math.max(X0, c.wallX - 5), g1 = Math.min(X1, c.wallX);
    if (g1 > g0) { deco.push(box(g0, g1, -2.5, 2.5, 0.006, 0.006, "#b39b6e", { mat: "matte" })); for (let n = 0; n < 110; n++) { const gx = c.wallX - 5 + ((n * 0.6180339) % 1) * 5, gy = -2.4 + ((n * 0.7548777) % 1) * 4.8, gs = 0.012 + ((n * 0.37) % 1) * 0.022; if (gx > g0 + 0.1 && gx < g1 - 0.1) deco.push(box(gx - gs, gx + gs, gy - gs, gy + gs, 0, gs * 0.9, n % 3 ? "#a18a5f" : "#c7b189", { mat: "matte", bevel: 0 })); } }
    if (c.wallX < 5.35) {
      const wall = [];
      for (let yy = -2.1, n = 0; yy <= 2.11; yy += 0.6, n++) for (let zz = 0; zz < 3; zz++) { const near = c.hit && Math.abs(yy - c.y) < 1.3, f = near ? c.pop : 0; wall.push(lathe(TYRE_WALL, "#17181a", { c: [c.wallX + 0.32 + f * (0.25 + 0.1 * zz + 0.1 * ((n * 7) % 3)), yy + f * 0.1 * (((n + zz) % 3) - 1), zz * 0.26 + f * 0.05 * zz], mat: "rubber", seg: 14 })); }
      for (let yy = -2.4, n = 0; yy < 2.39; yy += 0.6, n++) { const push = c.hit && Math.abs(yy + 0.3 - c.y) < 1.2 ? c.pop * 0.2 : 0; wall.push(box(c.wallX - 0.03 + push, c.wallX + push, yy, yy + 0.6, 0.04, 0.7, n % 2 ? "#c7272b" : "#ededea", { mat: "plastic", bevel: 0 })); }
      // debris fence behind the tyres: posts, and wire you can see through
      const fx = c.wallX + 0.74;
      if (fx < 5.5) { for (let yy = -2.4; yy <= 2.41; yy += 1.2) wall.push(tube([[fx, yy, 0], [fx, yy, 1.5], [fx - 0.18, yy, 1.72]], 0.025, "#8d939b", { mat: "steel", seg: 6 })); for (let zz = 0.15; zz < 1.5; zz += 0.15) E.line([fx, -2.4, zz], [fx, 2.4, zz], 0.8, lightTheme ? "#5a5f66" : "#aab0b8", 0.35); for (let yy = -2.4; yy <= 2.41; yy += 0.2) E.line([fx, yy, 0], [fx, yy, 1.5], 0.8, lightTheme ? "#5a5f66" : "#aab0b8", 0.3); }
      objs.push({ parts: wall });
    }
  }
  objs.push({ parts: deco });
  for (const o of carObjects()) objs.push(o);
  // downforce arrows: one over each axle, as long as the load
  if (!crash) for (const [x, kg] of [[1.7, dfF], [-1.75, dfR]]) { const l = clamp(kg / 900, 0, 1.6); if (l < 0.06) continue; objs.push({ xf: Wc, parts: [lathe([[0, 0], [0.085, 0.16], [0.03, 0.16], [0.03, 0.16 + l], [0, 0.16 + l]], "#3ddc84", { c: [x, 0, 1.18], flat: true, emit: ["#3ddc84", 0.5], seg: 12 })] }); }
  // the hard hat leaving
  if (hatFly) {
    const hf = hatFly, ca = Math.cos(hf.rot), sa = Math.sin(hf.rot);
    objs.push({ xf: (q) => [hf.p[0] + q[0] * ca - q[2] * sa, hf.p[1] + q[1], hf.p[2] + q[0] * sa + q[2] * ca], parts: gertieHat(1, false) });
    hf.life += dt; hf.v[0] -= ((3 + vNow * 0.09) * 1.2 + hf.v[0]) * dt * 1.5; hf.v[2] -= 9.8 * dt * 0.35; for (let i = 0; i < 3; i++) hf.p[i] += hf.v[i] * dt; hf.rot += hf.w * dt;
    if (hf.p[0] < -7 || hf.life > 3 || hf.p[2] < -0.5) hatFly = null;
  }
  // the rear wing flying off, and the bits
  for (const fl of flying) {
    const ca = Math.cos(fl.rot), sa = Math.sin(fl.rot);
    const xf = (p) => { const dx = p[0] + 2.4, dz = p[2] - 0.9; return [fl.p[0] + dx * ca - dz * sa, fl.p[1] + p[1], fl.p[2] + dx * sa + dz * ca]; };
    objs.push({ xf, parts: [prism(foil([-2.2, 0.86], 0.4, 0.05, 0.1), "y", -0.51, 0.51, CARB, { mat: "carbon" }), prism(foil([-2.43, 0.93], 0.25, 0.03, 0.5), "y", -0.51, 0.51, LIV2, { mat: "paint" }), ...[-0.53, 0.51].map((yy) => prism([[-1.98, 0.6], [-2.68, 0.6], [-2.68, 1.02], [-2.08, 1.0]], "y", yy, yy + 0.02, LIV, { mat: "paint" }))] });
    fl.life += dt; fl.v[2] -= 9.8 * dt * 0.35; for (let i = 0; i < 3; i++) fl.p[i] += fl.v[i] * dt; fl.rot += fl.w * dt;
  }
  flying = flying.filter((fl) => fl.p[0] > -8 && fl.life < 4 && fl.p[2] > -0.5);
  for (const d of debris) {
    d.life += dt; d.v[2] -= 9.8 * dt; for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * dt; d.rot += d.w * dt;
    if (d.p[2] < d.s * 0.3) { d.p[2] = d.s * 0.3; d.v = [d.v[0] * 0.5, d.v[1] * 0.5, -d.v[2] * 0.3]; d.w *= 0.6; }
    const cs = Math.cos(d.rot), sn = Math.sin(d.rot);
    objs.push({ xf: (p) => [d.p[0] + p[0] * cs - p[2] * sn, d.p[1] + p[1], d.p[2] + p[0] * sn + p[2] * cs], parts: [box(-d.s, d.s, -d.s * 0.7, d.s * 0.7, -d.s * 0.25, d.s * 0.25, d.c, { mat: "carbon", bevel: 0 })] });
  }
  debris = debris.filter((d) => d.life < 6 && Math.abs(d.p[0]) < 5.6 && Math.abs(d.p[1]) < 2.5);
  let svg = E.render(objs);
  // the air: streaks flowing over the car, pushed up by the wings
  const U = crash ? 0 : 3 + vNow * 0.09, dirty = follow > 0;
  if (U > 0) { const fill = air.length === 0; while (air.length < 90) air.push({ p: [5.5 - rnd() * (fill ? 11 : 0.4), (rnd() - 0.5) * 2.6, 0.06 + rnd() * 1.3], tr: [] }); }
  const airCol = dirty ? (lightTheme ? "#c2571a" : "#ffa05a") : lightTheme ? "#1f6fc0" : "#a8d6ff";
  air = air.filter((a) => {
    if (!U) return false;
    const f = flowAt(a.p), jit = dirty ? (follow === 2 ? 1.6 : 0.8) : 0;
    a.p[0] += f[0] * U * dt; a.p[1] += (f[1] * U + (rnd() - 0.5) * jit * 3) * dt; a.p[2] = Math.max(0.03, a.p[2] + (f[2] * U + (rnd() - 0.5) * jit * 2) * dt);
    a.tr.push([a.p[0], a.p[1], a.p[2]]); if (a.tr.length > 9) a.tr.shift();
    if (a.p[0] < -5.6) return false;
    for (let i = 1; i < a.tr.length; i++) E.line(a.tr[i - 1], a.tr[i], 1.1, airCol, (lightTheme ? 0.45 : 0.26) * (i / a.tr.length), !lightTheme);
    return true;
  });
  // glows and particles
  if (discT > 600 && !(crash && crash.hit && crash.kind === "straight")) for (const sg of [1, -1]) E.sprite(Wc([1.7, sg * 0.8, 0.36]), 0.55, "#ff7a2a", clamp((discT - 600) / 600, 0, 1) * 0.5, true, 1);
  parts = parts.filter((p) => {
    p.life += dt; if (p.life > p.max) return false;
    const u = p.life / p.max;
    if (p.k === "smoke") { p.r += dt * 0.7; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt; E.sprite(p.p, p.r, lightTheme ? "#8f8f8f" : "#d8d8d8", 0.34 * (p.a || 1) * (1 - u)); return true; }
    if (p.k === "dust") { p.r += dt * 0.5; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt; E.sprite(p.p, p.r, "#2a2523", 0.4 * (1 - u)); return true; }
    if (p.k === "flame") { p.r += dt * 0.6; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt; E.sprite(p.p, p.r, u < 0.4 ? "#ffd27a" : "#ff6a1a", 0.9 * (1 - u), true, 1); return true; }
    const o = [p.p[0], p.p[1], p.p[2]]; p.v[2] -= 9.8 * dt; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt; if (p.p[2] < 0.01) { p.p[2] = 0.01; p.v = [p.v[0] * 0.5, p.v[1] * 0.5, -p.v[2] * 0.3]; }
    if (p.k === "spark") { E.line(o, p.p, 1.6, u < 0.5 ? "#ffd9a0" : "#ff8a3a", 1 - u, true); return true; }
    E.sprite(p.p, p.s, "#b39b6e", 1 - u * 0.5); return true;
  });
  // labels: downforce numbers, and the callouts when the x-ray is on
  if (!crash) for (const [x, kg] of [[1.7, dfF], [-1.75, dfR]]) { const l = clamp(kg / 900, 0, 1.6); if (l < 0.06) continue; const q = E.project(Wc([x, 0, 1.4 + l])); svg += '<text class="mk-lab dfl" x="' + fx1(q[0] + 8) + '" y="' + fx1(q[1] + 4) + '">' + Math.round(kg) + " kg</text>"; }
  if (E.xray > 0.02) svg += E.callouts(LABELS.map((l) => ({ ...l, p: Wc(l.p) })), E.xray, E.fs < 0.62 ? {} : { topL: 196 });
  sceneG.innerHTML = svg;
  drawMap();
  const text = crash ? (crash.hit ? "RED FLAG" : Math.round(vNow * 3.6) + " km/h · OFF") : Math.round(vNow * 3.6) + " km/h · " + (modeNow ? "STRAIGHT MODE" : "CORNER MODE") + " · " + Math.abs(latG).toFixed(1) + " g";
  if (readout.textContent !== text) readout.textContent = text;
}
function flowAt(p) {
  const v = [-1, 0, 0], x = p[0] - CX, y = p[1], z = p[2];
  const s = clamp(df / 1500, 0.2, 1.6), fl = modeNow ? 0.4 : 1;
  if (Math.abs(y) < 1 && z < 0.5 && x > 2.2 && x < 3.2) v[2] += 0.35 * s * fl;
  if (Math.abs(y) < 0.5 && z > 0.6 && z < 1.25 && x < -2.2 && x > -3.4) v[2] += 0.55 * s * fl * (wingGone ? 0.1 : 1);
  if (Math.abs(y) < 0.5 && z < 0.35 && x < -1.9 && x > -2.9) v[2] += 0.25 * s;
  if (x < 0.8 && x > -2.3 && Math.abs(y) < 0.9 && z < 1.05) v[2] += 0.18 * (x > -0.4 ? 1 : -0.6);
  if (gertie && Math.abs(y) < 0.4 && x > -0.5 && x < 0.7 && z > 0.7 && z < 1.7) v[2] += (x > -0.1 ? 0.45 : -0.2);
  if (!wingGone) for (const sg of [-1, 1]) { const dy = y - sg * 0.52, dz = z - 0.98; if (x < -2.4 && dy * dy + dz * dz < 0.12) { v[1] += -dz * 1.6 * sg * s; v[2] += dy * 1.6 * sg * s; } }
  return v;
}
// inset: track map coloured by speed, with the car on it, and the lap's speed trace
function drawMap() {
  const r = mcv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr)); if (mcv.width !== w || mcv.height !== h) { mcv.width = w; mcv.height = h; }
  mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, w, h);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.mx); x1 = Math.max(x1, p.mx); y0 = Math.min(y0, p.my); y1 = Math.max(y1, p.my); }
  const box2 = h - 12 * dpr, sc = Math.min(box2 / (x1 - x0), box2 / (y1 - y0)), ox = 6 * dpr + (box2 - (x1 - x0) * sc) / 2, oy = 6 * dpr + (box2 - (y1 - y0) * sc) / 2;
  const M = (p) => [ox + (p.mx - x0) * sc, oy + (y1 - p.my) * sc];
  mctx.lineWidth = 2.6 * dpr; mctx.lineCap = "round";
  for (let i = 0; i < N; i += 3) { const a = M(pts[i]), b = M(pts[(i + 3) % N]); const t = clamp((prof.v[i] - 18) / 75, 0, 1); mctx.strokeStyle = "hsl(" + Math.round(10 + 190 * t) + ",75%," + (lightTheme ? 45 : 58) + "%)"; mctx.beginPath(); mctx.moveTo(a[0], a[1]); mctx.lineTo(b[0], b[1]); mctx.stroke(); }
  const c = M(pts[idx(sPos)]); mctx.fillStyle = lightTheme ? "#111" : "#fff"; mctx.beginPath(); mctx.arc(c[0], c[1], 3.5 * dpr, 0, 7); mctx.fill();
  const gx = h + 4 * dpr, gw = w - gx - 8 * dpr, gy = 16 * dpr, gh = h - gy - 8 * dpr;
  mctx.font = Math.round(9 * dpr) + "px ui-monospace,monospace"; mctx.fillStyle = lightTheme ? "#3a4048" : "#aab3bc"; mctx.fillText("SPEED ROUND THE LAP", gx, 11 * dpr);
  mctx.strokeStyle = lightTheme ? "#1769d6" : "#8cc8ff"; mctx.lineWidth = 1.4 * dpr; mctx.beginPath();
  for (let i = 0; i < N; i += 4) { const X = gx + gw * i / N, Y = gy + gh * (1 - prof.v[i] / 100); i ? mctx.lineTo(X, Y) : mctx.moveTo(X, Y); } mctx.stroke();
  mctx.strokeStyle = lightTheme ? "#111" : "#fff"; mctx.lineWidth = dpr; const cx2 = gx + gw * idx(sPos) / N; mctx.beginPath(); mctx.moveTo(cx2, gy); mctx.lineTo(cx2, gy + gh); mctx.stroke();
}

// ---------------- UI ----------------
const $ = (s) => document.querySelector(s);
const ui = {
  wing: $("#wing"), wingOut: $("#wing-out"), aero: $("#aero"), fol: [...document.querySelectorAll("[data-follow]")], ducts: $("#ducts"), snap: $("#snap"), reset: $("#reset"), slow: $("#slow"), tour: $("#tour"), drv: $("#drv"), dMark: $("#d-mark"), shot: $("#shot"), stats: $("#stats"),
  sF: $("#s-fill"), sO: $("#s-out"), dF: $("#d-fill"), dO: $("#d-out"), bF: $("#b-fill"), bO: $("#b-out"), tF: $("#t-fill"), tO: $("#t-out"), eF: $("#e-fill"), eO: $("#e-out"),
};
const say = (tx) => { if (tx !== lastShot) { ui.shot.textContent = tx; lastShot = tx; } };
const lapStr = (t) => Math.floor(t / 60) + ":" + (t % 60).toFixed(1).padStart(4, "0");
const setBar = (el, pct, state) => { const w = clamp(pct, 0, 100).toFixed(1) + "%"; if (el.style.width !== w) el.style.width = w; if (el.dataset.state !== state) el.dataset.state = state; };
const setTx = (el, tx) => { if (el.textContent !== tx) el.textContent = tx; };
let lastStats = "";
function syncUi() {
  if (document.activeElement !== ui.wing) ui.wing.value = String(Math.round(wing * 100));
  setTx(ui.wingOut, wing < 0.25 ? "Monza (low)" : wing > 0.75 ? "Monaco (high)" : "Medium");
  ui.aero.setAttribute("aria-pressed", String(aeroAuto)); setTx(ui.aero.firstChild, aeroAuto ? "Active aero on" : "Stuck in Corner Mode");
  ui.fol.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.follow === follow)));
  ui.ducts.setAttribute("aria-pressed", String(!ducts)); setTx(ui.ducts.firstChild, ducts ? "Tape the brake ducts" : "Brake ducts taped");
  ui.snap.disabled = wingGone || !!crash; setTx(ui.snap.firstChild, wingArmed ? "Waiting for 290 km/h" : wingGone ? "Rear wing: gone" : "Snap the rear wing");
  const kmh = vNow * 3.6; setBar(ui.sF, kmh / 360 * 100, "lit"); setTx(ui.sO, Math.round(kmh) + " km/h");
  setBar(ui.dF, df / 2200 * 100, df > WEIGHT ? "lit" : "ok"); const mk = (WEIGHT / 2200 * 100).toFixed(1) + "%"; if (ui.dMark.style.left !== mk) ui.dMark.style.left = mk;
  ui.drv.setAttribute("aria-pressed", String(gertie)); setTx(ui.drv.firstChild, gertie ? "Gertie is driving" : "Gertie drives"); setTx(ui.dO, Math.round(df).toLocaleString("en-AU") + " kg");
  setBar(ui.bF, discT / 1300 * 100, discT > 1100 ? "bad" : discT > 950 ? "warn" : "ok"); setTx(ui.bO, discGone ? "gone" : Math.round(discT) + " °C");
  setBar(ui.tF, tyreT - 50, tyreT > 120 ? "bad" : tyreT > 110 ? "warn" : "ok"); setTx(ui.tO, Math.round(tyreT) + " °C");
  setBar(ui.eF, socNow / 4 * 100, depNow > 1e3 ? "lit" : harNow > 1e3 ? "ok" : "warn"); setTx(ui.eO, depNow > 1e3 ? "boost " + Math.round(depNow / 1000) + " kW" : harNow > 1e3 ? "harvest " + Math.round(harNow / 1000) + " kW" : clipNow ? "spent" : socNow.toFixed(1) + " MJ");
  const v250 = 250 / 3.6, dfk = 0.5 * RHO * aero(false).cla * v250 * v250 / G;
  const st = (gertie ? "Gertie driving, " + Math.round(WEIGHT).toLocaleString("en-AU") + " kg: " : "") + "Lap <b>" + lapStr(prof.lap) + "</b> · top <b>" + Math.round(prof.top * 3.6) + " km/h</b> · slowest " + Math.round(prof.low * 3.6) + " km/h · " + prof.latPk.toFixed(1) + " g cornering, " + prof.brPk.toFixed(1) + " g braking · " + Math.round(dfk).toLocaleString("en-AU") + " kg downforce at 250 km/h · harvests " + (prof.har / 1e6).toFixed(1) + " MJ a lap" + (prof.vCut < 200 ? ", so the electric push stops at <b>" + Math.round(prof.vCut * 3.6) + " km/h</b>" : "");
  if (st !== lastStats) { ui.stats.innerHTML = st; lastStats = st; }
  ui.slow.setAttribute("aria-pressed", String(slow)); ui.tour.setAttribute("aria-pressed", String(touring));
}
function story() {
  if (now - lastEventAt < 7 && lastEvent) return say(lastEvent);
  if (touring && tourStep >= 0 && TOUR[tourStep].say) return say(TOUR[tourStep].say);
  const kmh = vNow * 3.6, i = idx(sPos), seg = TRACK[pts[i].seg], nm = seg[seg.length - 1];
  if (crash) return say("Red flag. Press Reset.");
  if (prof.brake[i] > 2 * G) return say("Braking: " + (prof.brake[i] / G).toFixed(1) + " g. The flaps snap shut into Corner Mode for the grip, the MGU-K harvests up to 350 kW into the battery, and the carbon discs take the rest and glow.");
  if (gertie && (modeNow || clipNow)) return say("Straight Mode: the flaps flatten, but nobody can flatten Gertie. Her head through the halo adds " + Math.round(COW_CDA / (aero(modeNow === 1).cda - COW_CDA) * 100) + "% to the drag here, and the rest of her is " + (GERTIE.MASS - DRV) + " kg over a driver, so this lap is " + (prof.lap - lapPerson).toFixed(1) + " s slower and tops out at " + Math.round(prof.top * 3.6) + " km/h." + (prof.top * 3.6 < 275 ? " Upside: her hard hat's safe. The strap goes at about 275, and with her on board the car can't get there." : ""));
  if (clipNow) return say("Out of electric boost: the battery only has what the car harvested, so from here it's the engine alone (and the rain light flashes to warn the car behind).");
  if (modeNow) return say("Straight Mode: front and rear flaps flatten out to dump drag" + (follow ? ", and being within a second of the car ahead gives Overtake Mode: the MGU-K keeps pushing to 337 km/h." : ". The MGU-K's 350 kW tapers off from about 290 km/h."));
  if (follow && pts[i].kap) return say("Dirty air: the wake of the car ahead robs the front wing, so the front washes wide and the front tyres slide and cook.");
  if (typeof nm === "string" && pts[i].kap) return say(nm + ": " + Math.round(kmh) + " km/h, " + Math.abs(latG).toFixed(1) + " g sideways. " + (df > WEIGHT ? "It's making more downforce than it weighs" + (gertie ? ", even with Gertie on board." : ".") : "Slow enough that most grip here is mechanical, not aero."));
  return say("Downforce grows with speed squared: at 250 km/h this car is pushed into the track with about twice its own weight. It costs drag, which is why the wings open up on the straights.");
}
const xbtn = stage.querySelector('[data-mk="xray"]');
const setX = (on) => { E.setXray(on); xbtn.setAttribute("aria-pressed", String(on)); };
const TOUR = [
  { say: "A lap in clean air, medium wing. Watch the flaps flatten on the straights (Straight Mode) and snap shut for the corners.", acts: [[0, () => { setX(false); set({ wing: 0.5, aeroAuto: true, follow: 0, ducts: true }); }], [20, null]] },
  { say: "X-ray on. Blue is the MGU-K spending the battery, green is harvesting it back under braking. The exhausts glow on throttle and the discs glow on the brakes.", acts: [[0, () => setX(true)], [18, null]] },
  { say: "Active aero switched off: stuck in Corner Mode. Same grip in the corners, but all that drag on the straights costs top speed and lap time.", acts: [[0, () => { setX(false); set({ aeroAuto: false }); }], [14, null]] },
  { say: "Now 0.4 s behind another car. The front wing is eating dirty air: less front grip, slower corners, cooking front tyres. Overtake Mode gives a bit back on the straights.", acts: [[0, () => set({ aeroAuto: true, follow: 2 })], [18, null]] },
  { say: "Clean air again, but someone's taped over the brake ducts. Watch the front discs.", acts: [[0, () => set({ follow: 0, ducts: false })], [32, null]] },
  { say: "Fixed the ducts. Now let's see what happens when the rear wing lets go at the end of the main straight.", acts: [[0, () => { set({ ducts: true }); }], [6, () => { wingArmed = true; }], [26, null]] },
  { say: "Gertie's turn. 680 kg of Holstein where 82 kg of driver should be. Only her head and front legs show; where the rest of her went is between her and the scrutineers, but the sums carry all of her.", acts: [[0, () => { reset(); set({ gertie: true }); }], [34, () => set({ gertie: false })], [35, null]] },
];
function set(o) { if ("gertie" in o && o.gertie !== gertie) { gertie = o.gertie; WEIGHT = gertie ? MINW - DRV + GERTIE.MASS : MINW; MASS = WEIGHT + FUEL; hatOn = true; hatFly = null; } if ("wing" in o) wing = o.wing; if ("aeroAuto" in o) aeroAuto = o.aeroAuto; if ("follow" in o) follow = o.follow; if ("ducts" in o) ducts = o.ducts; simulate(); if (crash || discGone || wingGone) reset(); }
function tourTick() {
  if (tourStep < 0 || !actions.length) { tourStep = (tourStep + 1) % TOUR.length; actions = TOUR[tourStep].acts.map(([w2, fn]) => [tourClock + w2, fn]); }
  while (actions.length && tourClock >= actions[0][0]) { const fn = actions.shift()[1]; if (fn) fn(); else actions = []; }
}
function tick(tm) {
  const dt = last ? Math.min((tm - last) / 1000, 1 / 30) : 1 / 60;
  last = tm;
  const sdt = dt * (slow ? 0.25 : 1) * (crash && !crash.hit ? 0.5 : 1) * (now < bulletUntil ? 0.3 : 1);
  now += sdt;
  if (touring) { tourClock += sdt; tourTick(); }
  physics(sdt); draw(sdt); syncUi(); story();
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const takeOver = () => { if (touring) { touring = false; actions = []; tourStep = -1; } };
const act = (fn) => (...a) => { takeOver(); fn(...a); syncUi(); run(); };
ui.wing.addEventListener("input", act(() => set({ wing: +ui.wing.value / 100 })));
ui.aero.addEventListener("click", act(() => set({ aeroAuto: !aeroAuto })));
ui.fol.forEach((b) => b.addEventListener("click", act(() => set({ follow: +b.dataset.follow }))));
ui.ducts.addEventListener("click", act(() => set({ ducts: !ducts })));
ui.snap.addEventListener("click", act(() => { if (!wingGone && !crash) wingArmed = true; }));
ui.reset.addEventListener("click", act(() => reset()));
ui.drv.addEventListener("click", act(() => set({ gertie: !gertie })));
ui.slow.addEventListener("click", () => { slow = !slow; run(); });
ui.tour.addEventListener("click", () => { touring = !touring; if (touring) { tourStep = -1; actions = []; } syncUi(); run(); });
stage.addEventListener("keydown", (ev) => {
  const map = { g: () => set({ gertie: !gertie }), a: () => set({ aeroAuto: !aeroAuto }), d: () => set({ ducts: !ducts }), w: () => { if (!wingGone && !crash) wingArmed = true; }, f: () => set({ follow: (follow + 1) % 3 }), r: () => reset(), x: () => setX(!E.xrayOn), ArrowUp: () => set({ wing: clamp(wing + 0.1, 0, 1) }), ArrowDown: () => set({ wing: clamp(wing - 0.1, 0, 1) }) };
  if (map[ev.key]) { ev.preventDefault(); act(map[ev.key])(); }
});
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) touring = false;
window.__fig = { E, set: (o) => { takeOver(); set(o); }, state: () => ({ gertie, MASS, lap: prof.lap, lapPerson, top: prof.top * 3.6, hatOn, v: vNow * 3.6 }), freeze: () => { visible = false; cancelAnimationFrame(frame); frame = 0; } };
simulate(); reset(); draw(0); syncUi(); story();
`;

const CSS = `.m-wrap{width:31%;aspect-ratio:2.4/1}
.dfl{fill:#3ddc84}body[data-theme="light"] .dfl{fill:#13985a}
@media (max-width:560px){.m-wrap{width:50%}}`;

const stage = stageHtml({
  W, H, fig: "Fig 27", title: "F1 car",
  label: "A 2026-style Formula 1 car on a strip of track, with air streaming over its wings, downforce arrows on the axles and glowing front brakes. An x-ray mode shows the engine, battery and brakes inside. A track map is inset.",
  keysHelp: "F1 car: drag to rotate, X for x-ray, A toggles active aero, F the car ahead, D the brake ducts, W snaps the rear wing, G puts Gertie in charge, R resets, up and down change the wing level",
  extra: `<div class="mk-inset m-wrap" aria-hidden="true"><canvas class="m-cv"></canvas></div>`,
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Controls">
  <div class="ctl-row"><span class="ctl-label">Wing</span><div class="slide"><input id="wing" type="range" min="0" max="100" step="5" value="50" aria-label="Wing level, low to high downforce"></div><output id="wing-out">Medium</output></div>
  <div class="ctl-row"><span class="ctl-label">Speed</span><div class="meter"><span id="s-fill" class="fill"></span></div><output id="s-out">0 km/h</output></div>
  <div class="ctl-row"><span class="ctl-label">Aero</span><button type="button" id="aero" aria-pressed="true">Active aero on<small>Straight Mode on the straights</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Downforce</span><div class="meter"><span id="d-fill" class="fill"></span><span id="d-mark" class="mark" style="left:${(768 / 2200 * 100).toFixed(1)}%" data-label="its weight"></span></div><output id="d-out">0 kg</output></div>
  <div class="ctl-row"><span class="ctl-label">Traffic</span><button type="button" data-follow="0" aria-pressed="true">Clean air</button><button type="button" data-follow="1">1 s behind</button><button type="button" data-follow="2">0.4 s behind<small>dirty air</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Battery</span><div class="meter"><span id="e-fill" class="fill"></span></div><output id="e-out">0 MJ</output></div>
  <div class="ctl-row"><span class="ctl-label">Break it</span><button type="button" id="ducts" class="danger" aria-pressed="false">Tape the brake ducts<small>D</small></button><button type="button" id="snap" class="danger">Snap the rear wing<small>W</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Brakes</span><div class="meter"><span id="b-fill" class="fill"></span><span class="mark" style="left:${(1000 / 1300 * 100).toFixed(1)}%" data-label="1,000 °C"></span></div><output id="b-out">0 °C</output></div>
  <div class="ctl-row"><span class="ctl-label">Run</span><button type="button" id="reset">Reset<small>R</small></button><button type="button" id="slow" aria-pressed="false">Slow-mo</button><button type="button" id="tour" aria-pressed="true">Demo tour</button></div>
  <div class="ctl-row"><span class="ctl-label">Driver</span><button type="button" id="drv" aria-pressed="false">Gertie drives<small>G</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Tyres</span><div class="meter"><span id="t-fill" class="fill"></span><span class="mark" style="left:70%" data-label="too hot"></span></div><output id="t-out">0 °C</output></div>
  <div class="ctl-row wide"><span class="ctl-label">Lap</span><span id="stats"></span></div>
</div>`;

const foot = footHtml({
  theme, slug: "f1",
  real: "downforce and drag growing with speed squared, the 2026 rules (Straight Mode and Corner Mode active aero instead of DRS, about 400 kW of engine and 350 kW of MGU-K that tapers off at high speed, a battery that can only spend what the car harvested, Overtake Mode within a second of the car ahead, a 768 kg minimum weight with the driver, who counts as at least 82 kg), carbon brakes running past 1,000 °C, braking at around 5 g, dirty air, the rain light flashing when the car stops deploying, the survival cell and halo, and Grosjean's 67 g impact at 192 km/h in Bahrain in 2020 (FIA).",
  made: "the circuit, the car, its livery and what's where inside it, the aero, tyre and energy numbers, the brake and tyre heat models, the failures and the crash. Gertie fitting in the cockpit, the extra drag of her head (an estimate), and her being allowed to drive, which is not in the rules. The track scrolls slower than real so you can see it.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "F1 car", fig: "Fig 27", hint: "Grip you buy with drag", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "An F1 car is limited by grip, and in a fast corner most of that grip is downforce: the wings and floor push the car into the track with a force that grows with speed squared. It costs drag, so the 2026 cars flatten their front and rear wing flaps on the straights (Straight Mode) and snap them shut for the corners (Corner Mode); DRS is gone. Half the power is electric, and the battery only holds what the car harvested under braking, so on a long straight the push runs out. Stopping from over 300 km/h takes the brakes past 1,000 °C. Following close behind another car robs the front wing of clean air, which is why it's hard to pass.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
