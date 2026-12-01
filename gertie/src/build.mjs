import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 1200, H = 720;

const TXT = {
  all: "Dame Gertrude Brisket-Kilolitre III. Gertie for short. Her initials spell G, B, kL: she is the Chief Safety Officer of GBKL, and she turns up wherever these figures get dangerous.",
  hat: "A white hard hat, chin strap done up. It is the only thing about her that ever gets hurt, and it gets hurt every time.",
  vest: "Orange hi-vis with two reflective strips and CSO on both sides, so that whatever is about to hit her can read who it is hitting.",
  tag: "Ear tag, yellow: GBKL 003. She is the third. Nobody talks about the first two.",
  aus: "Her left flank is Australia, Tasmania and all. The white spot is Perth.",
  afr: "Her right flank is Africa, with Madagascar alongside. The white spot is Johannesburg.",
  tail: "A long tail with a black tuft. In the wind tunnel it doubles as a flow indicator: streaming in clean air, flapping about in a wake.",
  size: "A mature Holstein: about 680 kg, and 1.47 m at the shoulder. That is the real animal. Gertie is built to it.",
  pose_stand: "Standing. Her usual state, and her usual expression.",
  pose_lie: "Lying down. A lower profile, for windy days.",
  pose_brace: "Braced: legs wide, head down. Harder to push over.",
  pose_ball: "The spherical cow. Physicists assume one whenever a real cow is too much work, so she keeps one in stock.",
  drop_block: "Incoming: one block of castle wall.",
  drop_berg: "Incoming: one lump of iceberg.",
  drop_anvil: "Incoming: one anvil. Nobody knows whose.",
  drop_spanner: "Incoming: one spanner, dropped from height. This is what the hat is for.",
  hit_block: "Hat number #N: flat. Gertie: mildly inconvenienced.",
  hit_berg: "Hat number #N: finished. Gertie: slightly damp.",
  hit_anvil: "Hat number #N: gone. Gertie blinks, once.",
  hit_spanner: "Hat number #N did its job, which was to be the thing that broke. Gertie carries on.",
  newHat: "A new hat is issued. The paperwork is already done."
};

const PLATE = { x: -70, y: -70, w: 140, d: 140, r: 2 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.8, 0), [-60, -34, -6], [72, 34, -6], [-60, 34, -6], [72, -34, -6], [-60, -34, 74], [72, 34, 74], [72, -34, 74], [-60, 34, 74]], W, H, { pad: 34, azimuth: 38, elevation: 18 });
const DATA = { W, H, P, PLATE };
Object.assign(DATA, { TXT });
const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 30], plate: null, shadowBox: [-80, -80, -10, 80, 80, 100] });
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
// Outlines of Africa (with Madagascar) and Australia (with Tasmania), in degrees [lon, lat]: Natural Earth 1:50m, simplified
const D_AFRICA = [[[16.45,-28.62],[14.97,-26.32],[14.46,-22.45],[11.78,-18],[11.75,-15.83],[12.55,-13.44],[13.69,-12.12],[13.85,-11.05],[13,-9.05],[13.38,-8.37],[12.28,-6.12],[13.07,-5.87],[12.24,-5.81],[11.78,-4.57],[9.62,-2.37],[8.7,-0.59],[9.3,-0.35],[9.35,0.34],[10,0.2],[9.33,0.55],[9.95,3.08],[9.69,4.06],[9,4.09],[8.25,4.92],[8.29,4.56],[7.08,4.72],[6.92,4.39],[6.77,4.72],[6.86,4.37],[6.08,4.29],[5.49,4.84],[5.46,5.61],[3.72,6.6],[1.31,6.15],[-2,4.76],[-3.15,5.35],[-4.36,5.3],[-7.66,4.37],[-12.49,7.39],[-13.69,9.93],[-15.39,11.22],[-15.07,11.6],[-15.5,11.78],[-15.08,11.97],[-15.94,11.79],[-16.79,12.47],[-16.44,12.61],[-16.77,12.63],[-16.75,13.43],[-15.43,13.47],[-16.44,13.35],[-16.62,14.04],[-17.53,14.75],[-16.57,15.73],[-16.03,17.89],[-16.52,19.36],[-16.21,20.23],[-16.88,21.09],[-17.1,20.86],[-16.93,21.9],[-15.9,23.84],[-14.91,24.72],[-14.41,26.25],[-13.58,26.74],[-12.95,27.91],[-11.55,28.31],[-10.2,29.38],[-9.67,30.11],[-9.81,31.42],[-9.25,32.57],[-6.9,33.97],[-5.92,35.79],[-5.28,35.9],[-4.63,35.21],[-1.91,35.09],[1.26,36.52],[3.78,36.9],[5.29,36.65],[6.49,37.09],[7.91,36.86],[9.69,37.34],[10.41,36.73],[11.13,36.87],[10.49,36.26],[11.12,35.24],[10.06,34.21],[10.31,33.73],[12.28,32.86],[15.18,32.39],[15.71,31.43],[18.94,30.29],[20.01,30.8],[20.12,32.22],[21.63,32.94],[24.88,31.98],[25.23,31.53],[29.07,30.83],[31.08,31.6],[31.89,31.54],[32.1,31.09],[34.2,31.32],[34.9,29.48],[34.22,27.76],[33.25,28.57],[32.56,29.97],[32.4,29.53],[35.78,23.94],[35.7,22.95],[36.83,22.1],[37.47,18.82],[38.57,18.07],[39.5,15.53],[41.18,14.62],[43.3,12.46],[43.34,12.03],[42.54,11.51],[43.16,11.57],[44.28,10.47],[44.94,10.44],[51.26,11.83],[51.03,10.44],[51.39,10.39],[50.93,10.34],[50.82,9.43],[47.98,4.5],[40.22,-2.69],[39.23,-4.67],[38.8,-6.07],[39.54,-7.02],[39.3,-8.44],[39.72,-10],[40.61,-10.66],[40.43,-12.94],[40.83,-14.79],[39.84,-16.44],[37.51,-17.57],[36.41,-18.77],[34.65,-19.7],[35.54,-22.3],[35.49,-24.07],[32.79,-25.64],[32.54,-28.2],[30.29,-30.97],[26.61,-33.71],[24.83,-34.17],[22.55,-34.01],[19.64,-34.75],[18.35,-34.19],[17.85,-32.83],[18.33,-32.5],[18.21,-31.74]],[[49.54,-12.43],[50.41,-15.63],[50.19,-15.96],[49.66,-15.52],[49.36,-18.34],[47.18,-24.79],[45.11,-25.54],[44.03,-25],[43.26,-22.38],[44.4,-19.92],[43.98,-17.39],[44.48,-16.22],[46.4,-15.93],[47.35,-14.77],[47.97,-14.67],[47.94,-13.66],[48.8,-13.27],[49.21,-12.08]]];
const D_AUSTRALIA = [[[143.18,-11.96],[143.75,-14.35],[144.47,-14.23],[145.29,-14.94],[145.43,-16.41],[145.91,-16.91],[146.03,-18.27],[146.38,-18.98],[148.76,-20.29],[148.88,-20.48],[148.68,-20.58],[149.21,-21.12],[149.71,-22.44],[149.98,-22.55],[150.08,-22.16],[150.54,-22.56],[150.67,-22.42],[150.84,-23.46],[151.83,-24.12],[153.17,-25.96],[153.12,-27.19],[153.62,-28.67],[152.95,-31.43],[152.47,-32.44],[151.29,-33.58],[150.8,-35.01],[150.2,-35.83],[149.93,-37.53],[147.88,-37.93],[146.86,-38.66],[146.22,-38.73],[146.47,-38.84],[146.4,-39.15],[145.4,-38.54],[145.48,-38.24],[144.96,-38.5],[144.72,-38.34],[145.12,-38.09],[144.89,-37.9],[143.54,-38.82],[142.46,-38.39],[141.43,-38.36],[140.39,-37.9],[139.78,-37.25],[139.73,-36.37],[138.97,-35.58],[139.29,-35.61],[139.28,-35.38],[138.19,-35.61],[138.51,-35.02],[138.09,-34.17],[137.69,-35.14],[136.88,-35.24],[137.02,-34.92],[137.39,-34.91],[137.49,-34.16],[137.93,-33.58],[137.78,-32.58],[137.24,-33.63],[136.43,-34.03],[135.89,-34.66],[135.97,-34.98],[135.65,-34.94],[135.12,-34.59],[135.45,-34.58],[135.22,-33.96],[134.72,-33.26],[134.3,-33.17],[134.23,-32.55],[131.14,-31.5],[128.95,-31.7],[127.32,-32.26],[125.92,-32.3],[124.24,-33.01],[123.51,-33.92],[119.85,-33.97],[117.86,-35.05],[116.52,-34.99],[115.01,-34.26],[114.99,-33.51],[115.36,-33.64],[115.68,-33.19],[115.7,-31.7],[115.08,-30.56],[114.86,-29.14],[114.17,-28.08],[114.03,-27.35],[113.18,-26.18],[113.36,-26.08],[113.58,-26.56],[113.83,-26.5],[113.45,-25.6],[113.72,-26.13],[114.22,-26.29],[114.21,-25.85],[113.42,-24.44],[114.02,-21.88],[114.14,-22.48],[114.71,-21.82],[116.71,-20.65],[117.41,-20.72],[119.11,-19.99],[121,-19.6],[122.35,-18.11],[122.14,-17.43],[122.33,-17.06],[122.97,-16.44],[123.56,-17.52],[123.59,-17.03],[123.83,-17.12],[123.88,-16.92],[123.49,-16.49],[123.61,-16.22],[124.77,-16.4],[124.4,-16.3],[124.65,-15.87],[124.38,-15.76],[124.44,-15.49],[124.69,-15.27],[125.06,-15.44],[124.84,-15.16],[125.36,-15.12],[125.18,-14.72],[125.63,-14.26],[125.66,-14.53],[126.02,-14.5],[126.05,-13.98],[126.57,-14.16],[126.9,-13.74],[127.46,-14.03],[128.18,-14.71],[128.07,-15.33],[128.58,-14.77],[129.64,-15.14],[129.64,-14.85],[129.85,-14.83],[129.38,-14.39],[130.62,-12.43],[130.87,-12.56],[131.29,-12.07],[131.44,-12.28],[132.71,-12.12],[132.67,-11.65],[132.07,-11.47],[131.82,-11.3],[131.96,-11.18],[135.03,-12.19],[135.92,-11.83],[135.71,-12.21],[135.94,-12.15],[136.08,-12.42],[136.54,-11.96],[136.95,-12.35],[136.46,-13.23],[135.93,-13.3],[135.95,-13.93],[135.45,-14.92],[138.25,-16.72],[139.01,-16.9],[139.25,-17.33],[140.04,-17.7],[140.51,-17.63],[140.83,-17.41],[141.41,-16.07],[141.63,-15.06],[141.47,-13.8],[141.61,-12.94],[141.92,-12.8],[141.69,-12.35],[141.96,-12.05],[142.17,-10.95],[142.61,-10.75],[142.87,-11.82]],[[145.04,-40.79],[146.32,-41.16],[148.22,-40.85],[148.34,-42.22],[148.22,-41.97],[148.02,-42.26],[147.98,-43.16],[147.3,-42.79],[146.87,-43.61],[146.04,-43.55],[146.21,-43.32],[145.49,-42.93],[145.2,-42.23],[145.52,-42.35],[144.77,-41.39],[144.72,-40.67]]];
// ===================== Gertie: Dame Gertrude Brisket-Kilolitre III, Chief Safety Officer, GBKL =====================
// One model, the same in every figure. Everything is in metres in her own frame: x towards her nose, z up, and (the stage
// being left-handed) +y is her RIGHT side. The origin is on the ground between her four feet.
const GERTIE = {
  MASS: 680, WITHERS: 1.47,            // a mature Holstein: about 1,500 lb and 58 in at the shoulder (Oklahoma State University, Breeds of Livestock)
  LENGTH: 2.43,                        // nose to rump on this model: an estimate, not a measured Holstein
  COM: [0.04, 0, 0.95],                // centre of mass: a little ahead of the middle (cattle carry more on the front feet) and below mid-barrel. Estimate.
  HOOF_R: 0.065, HAT_MASS: 0.4,
};
const G_COL = { white: "#f3f0e8", black: "#1d1c20", pink: "#eea0aa", udder: "#f2b3b6", hoof: "#2b2622", hat: "#f8f8f3", vest: "#ff6a12", strip: "#e6ecef", tag: "#ffd31c", ink: "#16161a", eye: "#f6f4ee", lid: "#4b4753" };
const G_N = 2.3; // how square her cross-section is (2 would be an ellipse)
// the barrel, tail end to chest: x, height of the centre, half width, half height
const G_TORSO = [[-0.93, 1.23, 0.04, 0.06], [-0.905, 1.21, 0.12, 0.16], [-0.84, 1.17, 0.2, 0.26], [-0.74, 1.12, 0.255, 0.335], [-0.57, 1.08, 0.29, 0.385], [-0.32, 1.04, 0.34, 0.42], [-0.05, 1.03, 0.36, 0.42], [0.23, 1.04, 0.335, 0.41], [0.46, 1.07, 0.275, 0.4], [0.64, 1.09, 0.24, 0.375], [0.76, 1.11, 0.18, 0.29], [0.82, 1.13, 0.1, 0.17], [0.845, 1.14, 0.035, 0.06]];
const G_NECK = [[0, 0.16, 0.27], [0.35, 0.145, 0.22], [0.7, 0.125, 0.165], [1, 0.11, 0.125]];           // along the neck: how far, half width, half height
const G_HEAD = [[0, 0.03, 0.03], [0.05, 0.1, 0.09], [0.14, 0.125, 0.115], [0.3, 0.13, 0.125], [0.52, 0.108, 0.108], [0.74, 0.088, 0.088], [0.9, 0.092, 0.082], [0.975, 0.075, 0.066], [1, 0.03, 0.028]];
const G_POSE = {
  stand: { dz: 0, low: 1, hoofY: 0.2, poll: [1.06, 1.4], muz: [1.5, 1.12] },
  brace: { dz: -0.065, low: 1, hoofY: 0.5, poll: [1.1, 1.27], muz: [1.56, 1.03] },
  lie: { dz: -0.673, low: 0.85, hoofY: 0.3, poll: [1.02, 1.02], muz: [1.46, 0.76], lie: true },
  ball: { ball: true, R: 0.5455, zc: 0.5455 + 0.07 },   // the spherical cow: 680 kg at the density of water is a ball 1.09 m across
};
const gSgnPow = (c, e) => (c < 0 ? -Math.pow(-c, e) : Math.pow(c, e));
const gMix = (a, b, t) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, "0")).join(""); };
const gSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], gAdd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const gCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const gNorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
// smooth interpolation down a table of rows whose first entry is the thing looked up
function gRow(T, x) {
  const n = T.length; if (x <= T[0][0]) return T[0]; if (x >= T[n - 1][0]) return T[n - 1];
  let i = 0; while (T[i + 1][0] < x) i++;
  const p0 = T[Math.max(0, i - 1)], p1 = T[i], p2 = T[i + 1], p3 = T[Math.min(n - 1, i + 2)], h = p2[0] - p1[0], t = (x - p1[0]) / h, t2 = t * t, t3 = t2 * t, out = [x];
  for (let k = 1; k < p1.length; k++) { const m1 = ((p2[k] - p0[k]) / (p2[0] - p0[0])) * h, m2 = ((p3[k] - p1[k]) / (p3[0] - p1[0])) * h; out.push(Math.max(0.01, (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2)); }
  return out;
}
// a mesh from a grid of points fn(i, j): smooth normals from the neighbours, turned to face away from the middle of each row
function gGrid(nu, nv, fn, wrap, mid) {
  const P = [], N = [], I = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) P.push(fn(i, j));
  const at = (i, j) => P[Math.min(nu - 1, Math.max(0, i)) * nv + (wrap ? (j + nv) % nv : Math.min(nv - 1, Math.max(0, j)))];
  for (let i = 0; i < nu; i++) { const c = mid(i); for (let j = 0; j < nv; j++) { const cr = gCross(gSub(at(i + 1, j), at(i - 1, j)), gSub(at(i, j + 1), at(i, j - 1))); let n = gNorm(cr); const p = P[i * nv + j], d = gSub(p, c); if (Math.hypot(d[0], d[1], d[2]) < 1e-6) n = gNorm(gSub(c, mid(i === 0 ? 1 : i - 1))); else if (Math.hypot(cr[0], cr[1], cr[2]) < 1e-12) n = gNorm(d); else if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = [-n[0], -n[1], -n[2]]; N.push(n); } }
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
// a line of a given width as 2D triangles (for the lettering)
function gStroke(pts, hw) { const out = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * hw, ny = (dx / l) * hw, ex = (dx / l) * hw * 0.5, ey = (dy / l) * hw * 0.5; const p0 = [a[0] - ex + nx, a[1] - ey + ny], p1 = [a[0] - ex - nx, a[1] - ey - ny], p2 = [b[0] + ex - nx, b[1] + ey - ny], p3 = [b[0] + ex + nx, b[1] + ey + ny]; out.push([p0, p1, p2], [p0, p2, p3]); } return out; }
const gArc = (cx, cy, rx, ry, a0, a1, step) => { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step)), out = []; for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return out; };
// "CSO" as strokes in a box 1 wide and 1.5 high per letter
const G_CSO = [[gArc(0.5, 0.75, 0.46, 0.7, 48, 312, 14)], [gArc(0.5, 1.1, 0.4, 0.36, 15, 270, 14), gArc(0.5, 0.39, 0.42, 0.36, 90, -168, 14)], [gArc(0.5, 0.75, 0.46, 0.7, 0, 360, 14)]];
const G_FONT = { G: ".###.#...##....#.####...##...#.###.", B: "####.#...##...#####.#...##...#####.", K: "#...##..#.#.#..##...#.#..#..#.#...#", L: "#....#....#....#....#....#....#####", 0: ".###.#...##..###.#.###..##...#.###.", 3: "####.....#....#.###.....#....#####." };
// text as little squares, for the ear tag: returns 2D triangles with the text centred on (0, 0), px = size of one square
function gPixelText(str, px) {
  const out = [], w = str.length * 6 - 1; let x0 = (-w * px) / 2;
  for (const ch of str) { const g = G_FONT[ch]; if (g) for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r * 5 + c] === "#") { const x = x0 + c * px, y = (3.5 - r) * px; out.push([[x, y], [x + px, y], [x + px, y - px]], [[x, y], [x + px, y - px], [x, y - px]]); } x0 += 6 * px; }
  return out;
}

// everything about one pose: where the parts are, the meshes, and the same shape as a solid for the wind tunnel
function gertieKit(poseName, U) {
  const ps = G_POSE[poseName], kit = { pose: poseName, U }, S = (p) => [p[0] * U, p[1] * U, p[2] * U];
  const skin = [], extra = [];   // skin takes the pressure paint; extra (kit, eyes, hooves) keeps its own colours
  const addSkin = (g, col, vcol, o) => skin.push({ g, col, vcol, o: o || {} });
  const part = (g, col, o) => Object.assign({ mesh: g.P.map(S), idx: g.I, norm: g.N, col }, o || {});
  const prims = [];              // capsules [a, b, ra, rb] and ellipsoids [c, rx, ry, rz] for the solid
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
    const dz = ps.dz, low = ps.low;
    const tor = (x) => { const r = gRow(G_TORSO, x); return [r[1] + dz, r[2], r[3]]; };
    const X0 = G_TORSO[0][0], X1 = G_TORSO[G_TORSO.length - 1][0];
    torsoF = (x, y, z) => { if (x < X0 || x > X1) return 1; const t = tor(x), b = z < t[0] ? t[2] * low : t[2]; return Math.pow(Math.abs(y / t[1]), G_N) + Math.pow(Math.abs((z - t[0]) / b), G_N) - 1; };
    const grad = (p) => { const h = 0.002, f = torsoF; return gNorm([f(p[0] + h, p[1], p[2]) - f(p[0] - h, p[1], p[2]), f(p[0], p[1] + h, p[2]) - f(p[0], p[1] - h, p[2]), f(p[0], p[1], p[2] + h) - f(p[0], p[1], p[2] - h)]); };
    flank = (x, z, side) => { const xx = Math.min(X1 - 0.02, Math.max(X0 + 0.02, x)), t = tor(xx), b = z < t[0] ? t[2] * low : t[2], q = Math.min(0.97, Math.abs((z - t[0]) / b)), p = [x, side * t[1] * Math.pow(1 - Math.pow(q, G_N), 1 / G_N), t[0] + (z < t[0] ? -1 : 1) * q * b]; return [p, grad(p)]; };
    back = (x, y) => { const xx = Math.min(X1 - 0.02, Math.max(X0 + 0.02, x)), t = tor(xx), q = Math.min(0.97, Math.abs(y / t[1])), p = [x, (y < 0 ? -1 : 1) * q * t[1], t[0] + t[2] * Math.pow(1 - Math.pow(q, G_N), 1 / G_N)]; return [p, grad(p)]; };
    const torsoPt = (x, a) => { const t = tor(x), c = Math.cos(a), s = Math.sin(a); return [x, t[1] * gSgnPow(c, 2 / G_N), t[0] + (s < 0 ? t[2] * low : t[2]) * gSgnPow(s, 2 / G_N)]; };
    kit.torsoPt = torsoPt;
    const NU = 46, xs = []; for (let i = 0; i < NU; i++) { const u = i / (NU - 1), e = 0.5 - 0.5 * Math.cos(u * Math.PI); xs.push(X0 + (X1 - X0) * (0.55 * u + 0.45 * e)); }
    addSkin(gGrid(NU, 44, (i, j) => torsoPt(xs[i], (j / 44) * Math.PI * 2), true, (i) => [xs[i], 0, tor(xs[i])[0]]), G_COL.white);
    // neck and head
    const A = [0.7, 0, 1.16 + dz], P0 = [ps.poll[0], 0, ps.poll[1]], P1 = [ps.muz[0], 0, ps.muz[1]];
    const axisMesh = (a, b, T, nu, nv, upSign) => { const d = gSub(b, a), len = Math.hypot(d[0], d[1], d[2]), e = gNorm(d), up = [-e[2] * upSign, 0, e[0] * upSign]; return { len, e, up, g: gGrid(nu, nv, (i, j) => { const t = T[0][0] + ((T[T.length - 1][0] - T[0][0]) * i) / (nu - 1), r = gRow(T, t), f = (j / nv) * Math.PI * 2, c = gAdd(a, e, t * len); return gAdd(gAdd(c, [0, 1, 0], r[1] * gSgnPow(Math.cos(f), 0.9)), up, r[2] * gSgnPow(Math.sin(f), 0.9)); }, true, (i) => gAdd(a, e, ((T[0][0] + ((T[T.length - 1][0] - T[0][0]) * i) / (nu - 1)) * len))) }; };
    const neck = axisMesh(A, P0, G_NECK, 8, 22, 1); addSkin(neck.g, G_COL.black);
    const head = axisMesh(P0, P1, G_HEAD, 22, 26, 1), hNU = 22, hNV = 26, hcol = [];
    for (let i = 0; i < hNU; i++) for (let j = 0; j < hNV; j++) { const t = i / (hNU - 1), f = (j / hNV) * 360, off = Math.abs(f - 90), w = t < 0.12 ? 0 : 13 + 34 * Math.min(1, Math.max(0, (t - 0.12) / 0.6)); hcol.push(t > 0.86 ? G_COL.pink : off < w ? G_COL.white : G_COL.black); }
    addSkin(head.g, G_COL.black, hcol);
    const hp = (t, f, out) => { const r = gRow(G_HEAD, t), a = (f * Math.PI) / 180, c = gAdd(P0, head.e, t * head.len), p = gAdd(gAdd(c, [0, 1, 0], r[1] * gSgnPow(Math.cos(a), 0.9)), head.up, r[2] * gSgnPow(Math.sin(a), 0.9)); return gAdd(p, gNorm(gSub(p, c)), out || 0); };
    kit.headPt = hp;
    prims.push({ cap: [A, P0, 0.2, 0.12] }, { cap: [gAdd(P0, head.e, 0.1), gAdd(P0, head.e, head.len - 0.09), 0.125, 0.085] });
    // eyes with heavy lids, nostrils, ears
    for (const s of [-1, 1]) {
      const f = s > 0 ? 36 : 144, eye = hp(0.37, f, -0.012), outw = gNorm(gSub(hp(0.37, f, 0.05), eye));
      extra.push({ sphere: S(eye), r: 0.04 * U, col: G_COL.eye, lat: 10, lon: 14, mat: "gloss" });
      (kit.eyes = kit.eyes || []).push({ c: eye, up: head.up, r: 0.0445 });
      extra.push({ sphere: S(gAdd(gAdd(eye, outw, 0.019), head.e, 0.005)), r: 0.024 * U, col: "#0c0c0e", lat: 8, lon: 12, mat: "gloss" });
      extra.push({ sphere: S(gAdd(eye, head.up, 0.03)), r: 0.0445 * U, col: G_COL.lid, lat: 10, lon: 14 });           // the lid: well down, always
      extra.push({ sphere: S(hp(0.985, s > 0 ? 35 : 145, -0.012)), r: 0.016 * U, col: "#5a2e36", lat: 5, lon: 8 });
      const er = hp(0.07, s > 0 ? 18 : 162, -0.02), tip = gAdd(gAdd(er, [0, s, 0], 0.17), [-0.5, 0, 0.12], 0.14), mid = gAdd(gAdd(er, [0, s, 0], 0.1), [-0.5, 0, 0.12], 0.07);
      const ear = gLimb([er, mid, tip], [0.045, 0.06, 0.02], 10); for (const p of ear.P) { const d = gSub(p, mid), k = d[0] * 0.82 + d[1] * s * 0.57; p[0] -= 0.82 * k * 0.55; p[1] -= s * 0.57 * k * 0.55; }
      addSkin(ear, G_COL.black);
      if (s < 0) kit.tagAt = { o: gAdd(mid, [0, 0, 1], -0.085), n: gNorm([0.82, -0.57, 0]), top: mid };
    }
    // legs and feet
    const hy = ps.hoofY, legs = [];
    for (const s of [-1, 1]) {
      if (ps.lie) { legs.push([[0.58, s * 0.2, 0.3], [0.98, s * 0.25, 0.1], [0.66, s * 0.31, 0.07], [0.58, s * 0.32, 0.06]], [[-0.5, s * 0.3, 0.3], [-0.12, s * 0.43, 0.11], [-0.5, s * 0.47, 0.07], [-0.58, s * 0.47, 0.06]]); continue; }
      const sh = [0.6, s * 0.17, 0.82 + dz], hf = [0.6, s * hy, 0];
      legs.push([sh, gAdd(sh, gSub(hf, sh), 0.5), gAdd(sh, gSub(hf, sh), 0.84), gAdd(hf, [0, 0, 1], 0.09)]);
      const hip = [-0.55, s * 0.2, 0.9 + dz], hh = [-0.64, s * hy, 0];
      legs.push([hip, [-0.75, s * (0.2 + (hy - 0.2) * 0.45), 0.52 + dz * 0.5], [-0.665, s * (0.2 + (hy - 0.2) * 0.86), 0.15], gAdd(hh, [0, 0, 1], 0.09)]);
    }
    legs.forEach((L, k) => { const hind = k % 2 === 1, rad = hind ? [0.105, 0.062, 0.05, 0.058] : [0.095, 0.06, 0.048, 0.058]; addSkin(gLimb(L, rad, 12), G_COL.white); for (let i = 0; i < 3; i++) prims.push({ cap: [L[i], L[i + 1], rad[i], rad[i + 1]], limb: 1 }); const f = L[3], g = ps.lie ? gAdd(f, gNorm(gSub(L[3], L[2])), 0.09) : [f[0], f[1], 0]; extra.push(part(gLimb([f, g], [0.062, 0.07], 12), G_COL.hoof, { mat: "satin" })); prims.push({ cap: [f, g, 0.066, 0.07], limb: 1 }); });
    // udder
    const ud = [-0.4, 0, 0.6 + dz + (ps.lie ? 0.1 : 0)];
    if (!ps.lie) { addSkin(gGrid(11, 16, (i, j) => { const f = (i / 10) * Math.PI, a = (j / 16) * Math.PI * 2; return [ud[0] - 0.24 * Math.cos(f), ud[1] + 0.19 * Math.sin(f) * Math.cos(a), ud[2] + 0.17 * Math.sin(f) * Math.sin(a)]; }, true, () => ud), G_COL.udder); for (const sx of [-0.09, 0.09]) for (const sy of [-0.08, 0.08]) extra.push(part(gLimb([[ud[0] + sx, sy, ud[2] - 0.13], [ud[0] + sx, sy, ud[2] - 0.215]], [0.022, 0.017], 8), G_COL.pink)); prims.push({ ell: [ud, 0.24, 0.19, 0.17] }); }
    { const t = 0.05, o = gAdd(gAdd(P0, head.e, t * head.len), head.up, 0.092), ex = gNorm([head.e[0] + (1 - head.e[0]) * 0.65, 0, head.e[2] * 0.35]); kit.hatSeat = { o, ex, ey: [0, 1, 0], ez: [-ex[2], 0, ex[0]] }; }   // on her poll, tipped a third as far forward as her face
    kit.tailRoot = [-0.915, 0, 1.36 + dz];
    kit.stance = { halfY: hy + GERTIE.HOOF_R, xFront: 0.6 + GERTIE.HOOF_R, xRear: -0.64 - GERTIE.HOOF_R, comX: GERTIE.COM[0], comZ: GERTIE.COM[2] + dz * (ps.lie ? 0.86 : 1) };
    kit.top = ps.poll[1] + 0.1;
    kit.head = { P0, P1, e: head.e, up: head.up, len: head.len };
  }
  kit.flank = flank; kit.back = back; kit.torsoF = torsoF;
  kit.hull = ps.ball ? [] : [[-0.9, 0, 1.45 + ps.dz], [-0.3, 0, 1.46 + ps.dz], [0.5, 0, 1.47 + ps.dz], [ps.poll[0], 0, ps.poll[1] + 0.13], [ps.muz[0] + 0.02, 0, ps.muz[1]], [-0.05, 0.36, 1.03 + ps.dz], [-0.05, -0.36, 1.03 + ps.dz], [0.5, 0.28, 1.07 + ps.dz], [0.5, -0.28, 1.07 + ps.dz], [-0.6, 0.29, 1.08 + ps.dz], [-0.6, -0.29, 1.08 + ps.dz], [0.66, ps.hoofY + 0.07, 0], [0.66, -ps.hoofY - 0.07, 0], [-0.7, ps.hoofY + 0.07, 0], [-0.7, -ps.hoofY - 0.07, 0], [-0.93, 0, 1.2 + ps.dz]];
  // ---- her markings: Africa on the right flank, Australia on the left, and a black saddle over the rump ----
  const marks = [];
  const k1 = ps.ball ? 0.0079 : 0.0097, k2 = ps.ball ? 0.0166 : 0.0205, cx = ps.ball ? -0.06 : -0.26, cz2 = ps.ball ? ps.zc : 1.04 + ps.dz * (ps.lie ? 0.86 : 1), c27 = Math.cos((27 * Math.PI) / 180), zk = ps.lie ? 0.9 : 1;
  const afr = (lo, la) => [cx + (lo - 17) * k1, cz2 + (la - 1.3) * k1 * zk], aus = (lo, la) => [cx - (lo - 133.4) * c27 * k2, cz2 + (la + 26.4) * k2 * zk];
  for (const r of D_AFRICA) marks.push({ g: gDecal(gPatchTris(r.map((q) => afr(q[0], q[1])), 0.055), (u, v) => flank(u, v, 1), 0.004), col: G_COL.black });
  for (const r of D_AUSTRALIA) marks.push({ g: gDecal(gPatchTris(r.map((q) => aus(q[0], q[1])), 0.055), (u, v) => flank(u, v, -1), 0.004), col: G_COL.black });
  const dot = (c, side, col) => { const pts = []; for (let i = 0; i < 10; i++) pts.push([c[0] + 0.011 * Math.cos(i * 0.628), c[1] + 0.011 * Math.sin(i * 0.628)]); return { g: gDecal(gPatchTris(pts, 0.05), (u, v) => flank(u, v, side), 0.0065), col, fixed: true }; };
  marks.push(dot(afr(28.05, -26.2), 1, G_COL.white), dot(aus(115.86, -31.95), -1, G_COL.white));    // Joburg and Perth
  if (!ps.ball) { const blob = []; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, r = 0.2 + 0.035 * Math.sin(3 * a + 0.6) + 0.025 * Math.sin(5 * a); blob.push([-0.7 + r * 0.95 * Math.cos(a), r * 0.98 * Math.sin(a)]); } marks.push({ g: gDecal(gPatchTris(blob, 0.05), back, 0.004), col: G_COL.black }); }
  // ---- her kit: the hi-vis vest with two reflective strips and CSO on each side, and the yellow ear tag ----
  const vest = [];
  if (!ps.ball) {
    const band = (x0, x1, off, nx) => gGrid(nx, 40, (i, j) => { const x = x0 + ((x1 - x0) * i) / (nx - 1), a = ((-52 + (284 * j) / 39) * Math.PI) / 180, p = kit.torsoPt(x, a), t = gRow(G_TORSO, x); return gAdd(p, gNorm([0, p[1] / (t[2] * t[2]), (p[2] - t[1] - ps.dz) / (t[3] * t[3])]), off); }, false, (i) => { const x = x0 + ((x1 - x0) * i) / (nx - 1); return [x, 0, gRow(G_TORSO, x)[1] + ps.dz]; });
    vest.push(part(band(0.265, 0.775, 0.013, 14), G_COL.vest, { mat: "matte" }), part(band(0.3, 0.352, 0.017, 3), G_COL.strip, { mat: "gloss" }), part(band(0.675, 0.727, 0.017, 3), G_COL.strip, { mat: "gloss" }));
    for (const s of [-1, 1]) { const lw = 0.072, lh = 0.108, gap = 0.024, x0 = 0.513 - s * (1.5 * lw + gap), zb = 1.07 + ps.dz * (ps.lie ? 0.86 : 1) - lh / 2; let tr = []; G_CSO.forEach((strokes, k) => { for (const st of strokes) tr = tr.concat(gStroke(st.map((q) => [x0 + s * (k * (lw + gap) + q[0] * lw), zb + (q[1] * lh) / 1.5 * (ps.lie ? 0.9 : 1)]), 0.0095)); }); vest.push(part(gDecal(tr, (u, v) => flank(u, v, s), 0.0185), G_COL.ink, { mat: "matte" })); }
  } else {
    const R = ps.R, zc = ps.zc, band = (x0, x1, off, nx) => gGrid(nx, 48, (i, j) => { const x = x0 + ((x1 - x0) * i) / (nx - 1), a = (j / 48) * Math.PI * 2, r = Math.sqrt(R * R - x * x) + off; return [x, r * Math.cos(a), zc + r * Math.sin(a)]; }, true, (i) => [x0 + ((x1 - x0) * i) / (nx - 1), 0, zc]);
    vest.push(part(band(0.2, 0.42, 0.012, 8), G_COL.vest, { mat: "matte" }), part(band(0.215, 0.25, 0.016, 2), G_COL.strip, { mat: "gloss" }), part(band(0.37, 0.405, 0.016, 2), G_COL.strip, { mat: "gloss" }));
    for (const s of [-1, 1]) { const lw = 0.03, lh = 0.05, gap = 0.012, x0 = 0.31 - s * (1.5 * lw + gap), zb = zc + 0.06; let tr = []; G_CSO.forEach((strokes, k) => { for (const st of strokes) tr = tr.concat(gStroke(st.map((q) => [x0 + s * (k * (lw + gap) + q[0] * lw), zb + (q[1] * lh) / 1.5]), 0.0045)); }); vest.push(part(gDecal(tr, (u, v) => flank(u, v, s), 0.0175), G_COL.ink, { mat: "matte" })); }
    // the spherical cow keeps her face: eyes, lids, a pink nose
    const R2 = ps.R, nose = []; for (let i = 0; i < 22; i++) nose.push([0.15 * Math.cos(i * 0.2856), ps.zc - 0.13 + 0.085 * Math.sin(i * 0.2856)]);
    marks.push({ g: gDecal(gPatchTris(nose, 0.05), (u, v) => kit.front(u, v), 0.005), col: G_COL.pink, fixed: true });
    for (const s of [-1, 1]) { const e = kit.front(s * 0.16, ps.zc + 0.13)[0]; (kit.eyes = kit.eyes || []).push({ c: gAdd(e, [-1, 0, 0], 0.008), up: [0, 0, 1], r: 0.0405 }); extra.push({ sphere: S(gAdd(e, [-1, 0, 0], 0.008)), r: 0.036 * U, col: G_COL.eye, lat: 8, lon: 12, mat: "gloss" }, { sphere: S(gAdd(e, [1, 0, 0], 0.008)), r: 0.022 * U, col: "#0c0c0e", lat: 6, lon: 10, mat: "gloss" }, { sphere: S(gAdd(gAdd(e, [-1, 0, 0], 0.008), [0, 0, 1], 0.028)), r: 0.04 * U, col: G_COL.lid, lat: 8, lon: 12 }, { sphere: S(kit.front(s * 0.055, ps.zc - 0.125)[0]), r: 0.017 * U, col: "#5a2e36", lat: 5, lon: 8 });
      const er = [0.18, s * (R2 - 0.14), ps.zc + R2 - 0.2], mid = gAdd(er, [-0.1, s * 0.75, 0.45], 0.13), tip = gAdd(er, [-0.1, s * 0.75, 0.45], 0.25); addSkin(gLimb([er, mid, tip], [0.045, 0.06, 0.02], 10), G_COL.black); if (s < 0) kit.tagAt = { o: gAdd(mid, [0, 0, 1], -0.09), n: gNorm([0.82, -0.57, 0]), top: mid }; }
  }
  if (kit.tagAt) { const t = kit.tagAt, n = t.n, rt = [n[1], -n[0], 0], to3 = (u, v, off) => [t.o[0] + rt[0] * u + n[0] * off, t.o[1] + rt[1] * u + n[1] * off, t.o[2] + v + n[2] * off];
    const plate = [[-0.036, -0.047], [0.036, -0.047], [0.036, 0.03], [0.014, 0.047], [-0.014, 0.047], [-0.036, 0.03]], face = gPatchTris(plate, 1);
    for (const o of [0.003, -0.003]) vest.push(part(gDecal(face, (u, v) => [to3(u, v, 0), o > 0 ? n : [-n[0], -n[1], -n[2]]], Math.abs(o)), G_COL.tag, { mat: "plastic" }));
    vest.push(part(gLimb([gAdd(t.top, [0, 0, 1], -0.03), to3(0, 0.04, 0)], [0.007, 0.007], 6), G_COL.tag));
    const txt = gPixelText("GBKL", 0.0026).map((tr) => tr.map((q) => [q[0], q[1] + 0.012])).concat(gPixelText("003", 0.0037).map((tr) => tr.map((q) => [q[0], q[1] - 0.019])));
    vest.push(part(gDecal(txt, (u, v) => [to3(u, v, 0), n], 0.0042), G_COL.ink, { mat: "matte", flat: true }));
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
    if (torsoF(x, y, z) < 0) return true;
    for (const q of prims) {
      if (q.ell) { const c = q.ell[0], dx = (x - c[0]) / q.ell[1], dy = (y - c[1]) / q.ell[2], dzz = (z - c[2]) / q.ell[3]; if (dx * dx + dy * dy + dzz * dzz < 1) return true; continue; }
      const a = q.cap[0], b = q.cap[1], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], l2 = ex * ex + ey * ey + ez * ez; let t = ((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - a[0] - ex * t, dy = y - a[1] - ey * t, dzz = z - a[2] - ez * t, r = q.cap[2] + (q.cap[3] - q.cap[2]) * t + (fat && q.limb ? fat : 0); if (dx * dx + dy * dy + dzz * dzz < r * r) return true;
    }
    return false;
  };
  kit.hatSolid = (x, y, z) => { const h = kit.hatSeat, d = [x - h.o[0], y - h.o[1], z - h.o[2]], u = d[0] * h.ex[0] + d[2] * h.ex[2], v = d[1], w = d[0] * h.ez[0] + d[2] * h.ez[2]; return w > -0.02 && (u * u) / 0.0256 + (v * v) / 0.0196 + (w * w) / 0.0169 < 1; };
  return kit;
}
// the hard hat, in its own frame: origin at the middle of the rim, x towards the peak, z up through the crown
function gertieHat(U, strap) {
  const S = (p) => [p[0] * U, p[1] * U, p[2] * U], part = (g, col, o) => Object.assign({ mesh: g.P.map(S), idx: g.I, norm: g.N, col }, o || {}), out = [];
  out.push(part(gGrid(9, 28, (i, j) => { const el = (i / 8) * Math.PI * 0.5, a = (j / 28) * Math.PI * 2; return [0.142 * Math.cos(el) * Math.cos(a) + 0.006, 0.118 * Math.cos(el) * Math.sin(a), 0.118 * Math.sin(el)]; }, true, () => [0, 0, 0.02]), G_COL.hat, { mat: "plastic" }));
  out.push(part(gGrid(4, 28, (i, j) => { const a = (j / 28) * Math.PI * 2, c = Math.cos(a), ext = [0, 0.018 + 0.04 * Math.pow(Math.max(0, c), 3), 0.018 + 0.04 * Math.pow(Math.max(0, c), 3), 0][i], z = [0.006, 0.001, -0.006, -0.006][i]; return [(0.142 + ext) * c + 0.006, (0.118 + ext * 0.8) * Math.sin(a), z]; }, true, () => [0, 0, 0]), G_COL.hat, { mat: "plastic" }));
  const ridge = []; for (let i = 0; i <= 10; i++) { const el = ((22 + 136 * (i / 10)) * Math.PI) / 180; ridge.push([-0.146 * Math.cos(el) + 0.006, 0, 0.121 * Math.sin(el)]); }
  out.push(part(gLimb(ridge, ridge.map(() => 0.011), 8), G_COL.hat, { mat: "plastic" }));
  if (strap !== false) for (const s of [-1, 1]) out.push(part(gLimb([[0.0, s * 0.114, 0.0], [0.012, s * 0.127, -0.1], [0.028, s * 0.1, -0.2], [0.034, s * 0.045, -0.255], [0.035, 0, -0.266]], [0.0065, 0.0065, 0.0065, 0.0065, 0.0065], 6), "#26262b", { mat: "rubber" }));
  return out;
}
// the tail: white, with a black tuft; pts run from the root to the tip, in whatever frame the caller draws them
function gertieTail(pts, U) {
  const S = (p) => [p[0] * U, p[1] * U, p[2] * U], n = pts.length, cut = Math.max(1, n - 4), out = [];
  const a = gLimb(pts.slice(0, cut + 1), pts.slice(0, cut + 1).map((_, i) => 0.032 - 0.016 * (i / cut)), 8), b = gLimb(pts.slice(cut), [0.02, 0.04, 0.036, 0.018].slice(0, n - cut), 8);
  out.push({ mesh: a.P.map(S), idx: a.I, norm: a.N, col: G_COL.white }, { mesh: b.P.map(S), idx: b.I, norm: b.N, col: G_COL.black });
  return out;
}
// 3x4 matrix that puts the hat on her head (her frame, scaled), for a cached object
function gertieHatM(kit) { const h = kit.hatSeat, U = kit.U; return [h.ex[0], h.ey[0], h.ez[0], h.ex[1], h.ey[1], h.ez[1], h.ex[2], h.ey[2], h.ez[2], h.o[0] * U, h.o[1] * U, h.o[2] * U]; }
// where her tail hangs when nothing is blowing it about
function gertieTailRest(kit) { const r = kit.tailRoot, out = [], n = 10, len = kit.ball ? 0.5 : 1.0; for (let i = 0; i < n; i++) { const t = i / (n - 1); out.push([r[0] - 0.05 * Math.sin(t * 2.2) - 0.03 * t, 0, Math.max(0.03, r[2] - len * t * (0.25 + 0.75 * t) - 0.02)]); } return out; }
// ===================== Meet Gertie =====================
const U = 40, PIV = [0, 0, 30], TXT = D.TXT, $ = (id) => document.getElementById(id);
const storyEl = $("shot"), cardEl = $("card");
const kits = {}, kitOf = (p) => kits[p] || (kits[p] = gertieKit(p, U));
const S = { pose: "stand", stop: "all", t: 0, hats: 0, hat: "on", hatT: 0, drop: null, junk: [], blink: 0, blinkAt: 3, nth: 0 };
try { S.hats = +(localStorage.getItem("gertie-hats") || 0) || 0; } catch (e) { S.hats = 0; }
const saveHats = () => { try { localStorage.setItem("gertie-hats", String(S.hats)); } catch (e) { /* private window: the count just does not carry over */ } };
const fmtN = (n) => { const s = String(Math.round(n)); let out = ""; for (let i = 0; i < s.length; i++) { if (i && (s.length - i) % 3 === 0) out += ","; out += s[i]; } return out; };
const say = (t) => { if (storyEl.textContent !== t) storyEl.textContent = t; };
// the places to look: what to centre on (metres, her own frame), from where, and how close
const STOPS = {
  all: { f: () => [0.25, 0, 0.78], az: 38, el: 18, zoom: 1 },
  hat: { f: (k) => gAdd(k.hatSeat.o, k.hatSeat.ez, 0.03), az: 28, el: 12, zoom: 3 },
  vest: { f: (k) => (k.ball ? [0.3, 0.3, k.ball.c[2] + 0.1] : [0.5, 0.25, 1.08 + G_POSE[S.pose].dz]), az: 64, el: 12, zoom: 2.3 },
  tag: { f: (k) => k.tagAt.o, az: -34, el: 8, zoom: 5.2 },
  aus: { f: (k) => (k.ball ? [-0.06, -0.4, k.ball.c[2]] : [-0.26, -0.3, 1.02 + G_POSE[S.pose].dz * 0.86]), az: -96, el: 10, zoom: 2 },
  afr: { f: (k) => (k.ball ? [-0.06, 0.4, k.ball.c[2]] : [-0.26, 0.3, 1.02 + G_POSE[S.pose].dz * 0.86]), az: 96, el: 10, zoom: 2 },
  tail: { f: (k) => gAdd(k.tailRoot, [0, 0, 1], k.ball ? -0.25 : -0.5), az: 158, el: 14, zoom: 2 },
  size: { f: () => [0.28, 0, 0.74], az: 90, el: 7, zoom: 0.95 },
};
let off = [0, 0, 0];
const goStop = (name) => { S.stop = name; const s = STOPS[name], near = Math.round((E.view.az - s.az) / 360) * 360; E.goal.az = s.az + near; E.goal.el = s.el; E.goal.zoom = s.zoom * (stage.clientWidth < 560 && name === "all" ? 1.15 : 1); say(TXT[name]); for (const b of document.querySelectorAll("[data-stop]")) b.setAttribute("aria-pressed", String(b.dataset.stop === name)); };
const setPose = (p) => { S.pose = p; S.rev = (S.rev || 0) + 1; for (const b of document.querySelectorAll("[data-pose]")) b.setAttribute("aria-pressed", String(b.dataset.pose === p)); say(TXT["pose_" + p]); if (S.stop === "size" && p !== "stand") goStop("all"); };

// ---- the hat test: something lands on it. The hat never survives. She always does. ----
const THINGS = ["block", "berg", "anvil", "spanner"];
function thingParts(kind) {
  const u = U;
  if (kind === "block") return [box(-0.2 * u, 0.2 * u, -0.14 * u, 0.14 * u, -0.12 * u, 0.12 * u, lightTheme ? "#a39c8f" : "#8b8478", { mat: "concrete", bevel: 0.5 })];
  if (kind === "berg") { const g = gGrid(7, 9, (i, j) => { const f = (i / 6) * Math.PI, a = (j / 9) * Math.PI * 2, r = 0.19 + 0.06 * Math.sin(3 * a + i) + 0.04 * Math.cos(5 * f + j); return [r * Math.sin(f) * Math.cos(a), r * Math.sin(f) * Math.sin(a) * 0.85, r * Math.cos(f) * 0.9]; }, true, () => [0, 0, 0]); return [{ mesh: g.P.map((p) => [p[0] * u, p[1] * u, p[2] * u]), idx: g.I, col: "#cfeaf6", mat: "gloss" }]; }
  if (kind === "anvil") return [box(-0.2 * u, 0.2 * u, -0.07 * u, 0.07 * u, 0.03 * u, 0.11 * u, "#3a3d42", { mat: "iron", bevel: 0.4 }), box(-0.07 * u, 0.07 * u, -0.05 * u, 0.05 * u, -0.05 * u, 0.03 * u, "#34373c", { mat: "iron" }), box(-0.13 * u, 0.13 * u, -0.08 * u, 0.08 * u, -0.11 * u, -0.05 * u, "#3a3d42", { mat: "iron", bevel: 0.4 }), tube([[0.2 * u, 0, 0.08 * u], [0.3 * u, 0, 0.09 * u]], [0.035 * u, 0.008 * u], "#3a3d42", { seg: 8, mat: "iron" })];
  return [box(-0.19 * u, 0.19 * u, -0.022 * u, 0.022 * u, -0.009 * u, 0.009 * u, "#aab3bb", { mat: "steel", bevel: 0.2 }), cyl(-0.2 * u, 0, 0.045 * u, -0.01 * u, 0.01 * u, "#aab3bb", 12, { mat: "steel" }), cyl(0.2 * u, 0, 0.04 * u, -0.01 * u, 0.01 * u, "#aab3bb", 12, { mat: "steel" })];
}
function testHat() {
  if (S.drop || S.hat !== "on") return;
  const kit = kitOf(S.pose), seat = gAdd(kit.hatSeat.o, kit.hatSeat.ez, 0.12), kind = THINGS[S.nth % THINGS.length]; S.nth++;
  S.drop = { kind, p: [seat[0], seat[1], seat[2] + 3.4], v: [0, 0, 0], hit: false, spin: 0, seat };
  say(TXT["drop_" + kind]);
}
function hatStep(dt) {
  const d = S.drop, kit = kitOf(S.pose);
  if (d) {
    d.v[2] -= 9.81 * dt; for (let k = 0; k < 3; k++) d.p[k] += d.v[k] * dt; if (d.hit) d.spin += dt * 6;
    if (!d.hit && d.p[2] <= d.seat[2] + 0.1) { d.hit = true; d.p[2] = d.seat[2] + 0.1; d.v = [-0.9, (S.nth % 2 ? 1 : -1) * 1.5, 2.6]; S.hat = "flat"; S.hatT = 0; S.hats++; saveHats(); S.blink = 1.1; setShake(4, 3); say(TXT["hit_" + d.kind].split("#N").join(fmtN(S.hats))); card(); }
    if (d.hit && d.p[2] < 0.12 && d.v[2] < 0) { d.p[2] = 0.12; d.v = [d.v[0] * 0.5, d.v[1] * 0.5, -d.v[2] * 0.3]; if (Math.abs(d.v[2]) < 0.4) { S.junk.push({ kind: d.kind, p: d.p.slice(), spin: d.spin, a: 3.5 }); S.drop = null; } }
  }
  if (S.hat === "flat") { S.hatT += dt; if (S.hatT > 0.12) setShake(0, 0); if (S.hatT > 2.2) { S.hat = "new"; S.hatT = 0; } }
  else if (S.hat === "new") { S.hatT += dt; if (S.hatT > 1.1) { S.hat = "on"; say(TXT.newHat); } }
  for (const j of S.junk) j.a -= dt; S.junk = S.junk.filter((j) => j.a > 0);
  S.blinkAt -= dt; if (S.blinkAt < 0 && S.blink <= 0) { S.blink = 0.9; S.blinkAt = 4 + ((S.t * 7.3) % 5); }
  if (S.blink > 0) S.blink -= dt;
}
function card() {
  const rows = [["Name", "Dame Gertrude Brisket-Kilolitre III"], ["Known as", "Gertie"], ["Post", "Chief Safety Officer, GBKL"], ["Breed", "Holstein"], ["Weight", "680 kg"], ["At the shoulder", "1.47 m"], ["Ear tag", "GBKL 003"], ["Hats lost", fmtN(S.hats)], ["Injuries", "none"]];
  cardEl.innerHTML = rows.map((r, i) => "<div" + (i === 3 || i === 4 || i === 5 ? ' class="opt"' : "") + "><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>").join("");
}
const mAt = (R, o) => [R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8], o[0], o[1], o[2]];
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
let last = 0, coA = 1;
function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000 || 0.016)); last = now; S.t += dt; hatStep(dt);
  const kit = kitOf(S.pose), f = STOPS[S.stop].f(kit), want = [PIV[0] - f[0] * U, PIV[1] - f[1] * U, PIV[2] - f[2] * U];
  for (let k = 0; k < 3; k++) off[k] += (want[k] - off[k]) * 0.16;
  const at = (p) => [p[0] * U + off[0], p[1] * U + off[1], p[2] * U + off[2]], objs = [];
  objs.push({ cache: "plinth", rev: 0, m: mAt(I3, off), parts: () => [cyl(0, 0, 70, -6, 0, lightTheme ? "#d8d6cf" : "#2b2e34", 72, { mat: "satin", bevel: 0.8 }), cyl(0, 0, 73, -9, -6, lightTheme ? "#c4c2bb" : "#1f2226", 72, { mat: "satin" })] });
  objs.push({ cache: "gertie", rev: S.pose + (S.rev || 0), m: mAt(I3, off), parts: () => kit.parts(null, 0) });
  // her tail swishes; nothing else about her moves much
  const rest = gertieTailRest(kit), sw = Math.sin(S.t * 1.7) * 0.5 + Math.sin(S.t * 0.9 + 1) * 0.5;
  objs.push({ parts: gertieTail(rest.map((p, i) => { const q = (i / (rest.length - 1)); return [p[0] + off[0] / U, p[1] + off[1] / U + sw * 0.16 * q * q, p[2] + off[2] / U + Math.abs(sw) * 0.03 * q * q]; }), U) });
  // a slow blink: the lids come the rest of the way down and go back
  if (S.blink > 0 && kit.eyes) { const b = Math.sin(Math.min(1, S.blink / 0.9) * Math.PI); for (const e of kit.eyes) objs.push({ parts: [sphere(at(gAdd(e.c, e.up, 0.03 * (1 - b))), e.r * 1.012 * U, G_COL.lid, { lat: 10, lon: 14 })] }); }
  const hs = kit.hatSeat, HR = [hs.ex[0], hs.ey[0], hs.ez[0], hs.ex[1], hs.ey[1], hs.ez[1], hs.ex[2], hs.ey[2], hs.ez[2]];
  if (S.hat === "on") objs.push({ cache: "hat", rev: 0, m: mAt(HR, at(hs.o)), parts: () => gertieHat(U) });
  else if (S.hat === "flat") { const q = Math.min(1, S.hatT / 0.08), sq = 1 - 0.86 * q, sl = Math.max(0, S.hatT - 0.35), o = gAdd(gAdd(hs.o, [0, 1, 0], sl * 0.9), [0, 0, 1], -Math.min(hs.o[2] - 0.02, 4.9 * sl * sl)); objs.push({ cache: "hatflat", rev: 0, m: mAt([HR[0], HR[1], HR[2] * sq, HR[3], HR[4], HR[5] * sq, HR[6], HR[7], HR[8] * sq], at(o)), parts: () => gertieHat(U, false) }); }
  else if (S.hat === "new") { const q = Math.min(1, S.hatT / 0.9), e = 1 - (1 - q) * (1 - q), o = gAdd(hs.o, [0, 0, 1], (1 - e) * 1.6), top = gAdd(o, hs.ez, 0.118); objs.push({ cache: "hat", rev: 0, m: mAt(HR, at(o)), parts: () => gertieHat(U) }); if (q < 1) E.line(at(top), at([top[0], top[1], top[2] + 3]), 1.3, lightTheme ? "#4a5560" : "#c8d2dc", 0.8, false); }
  if (S.drop) { const d = S.drop, c = Math.cos(d.spin), s = Math.sin(d.spin); objs.push({ cache: "thing-" + d.kind, rev: 0, m: mAt([c, 0, s, 0, 1, 0, -s, 0, c], at(d.p)), parts: () => thingParts(d.kind) }); }
  for (const j of S.junk) { const c = Math.cos(j.spin), s = Math.sin(j.spin), k = Math.min(1, j.a); objs.push({ cache: "thing-" + j.kind, rev: 0, m: mAt([c * k, 0, s * k, 0, k, 0, -s * k, 0, c * k], at(j.p)), parts: () => thingParts(j.kind) }); }
  // labels on the whole view, and a tape measure on the size view
  let svg = "";
  const wantCo = S.stop === "all" && !S.drop && S.hat === "on" ? 1 : 0; coA += (wantCo - coA) * 0.18;
  if (coA > 0.03 && !kit.ball) { const items = [{ p: at(gAdd(hs.o, hs.ez, 0.1)), text: "Hard hat", sub: "white, chin strap done up" }, { p: at(kit.flank(0.5, 1.12 + G_POSE[S.pose].dz, 1)[0]), text: "Hi-vis vest", sub: "CSO: Chief Safety Officer" }, { p: at(kit.flank(-0.3, 1.0 + G_POSE[S.pose].dz * 0.86, 1)[0]), text: "Africa", sub: "right flank. Australia is on the left" }, { p: at(kit.headPt(0.93, 90, 0)), text: "Pink nose", sub: "no horns" }, { p: at(rest[7]), text: "Tail", sub: "black tuft" }, { p: at(kit.headPt(0.37, 36, 0.03)), text: "Deadpan", sub: "she never panics" }]; svg += E.callouts(items, coA, { topL: 150, topR: 70 }); }
  if (S.stop === "size" && S.pose === "stand") { const P = (p) => E.project(at(p)), ln = (a, b) => '<path class="dim" d="M' + a[0].toFixed(1) + " " + a[1].toFixed(1) + "L" + b[0].toFixed(1) + " " + b[1].toFixed(1) + '"/>', tx = (p, t, anc) => '<text class="dimt" x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '" text-anchor="' + (anc || "middle") + '">' + t + "</text>";
    const a = P([-1.12, 0.6, 0]), b = P([-1.12, 0.6, 1.47]), w = P([0.46, 0.6, 1.47]), c = P([-0.93, 0.6, -0.12]), d = P([1.5, 0.6, -0.12]);
    svg += '<g opacity="' + Math.min(1, Math.max(0, 1 - Math.abs(E.view.az - E.goal.az) / 30)).toFixed(2) + '">' + ln(a, b) + ln([a[0] - 6, a[1]], [a[0] + 6, a[1]]) + ln([b[0] - 6, b[1]], [b[0] + 6, b[1]]) + '<path class="dim" stroke-dasharray="3 4" opacity="0.6" d="M' + b[0].toFixed(1) + " " + b[1].toFixed(1) + "L" + w[0].toFixed(1) + " " + w[1].toFixed(1) + '"/>' + tx([b[0] - 10, (a[1] + b[1]) / 2], "1.47 m", "end") + tx([b[0] - 10, (a[1] + b[1]) / 2 + 16], "at the shoulder", "end") + ln(c, d) + ln([c[0], c[1] - 6], [c[0], c[1] + 6]) + ln([d[0], d[1] - 6], [d[0], d[1] + 6]) + tx([(c[0] + d[0]) / 2, c[1] + 18], "2.4 m nose to rump on this model") + tx([(c[0] + d[0]) / 2, c[1] + 36], "680 kg") + "</g>"; }
  sceneG.innerHTML = E.render(objs) + svg;
  const rd = "Hats lost " + fmtN(S.hats) + " · injuries none"; if (readout.textContent !== rd) readout.textContent = rd;
  requestAnimationFrame(tick);
}
for (const b of document.querySelectorAll("[data-stop]")) b.addEventListener("click", () => goStop(b.dataset.stop));
for (const b of document.querySelectorAll("[data-pose]")) b.addEventListener("click", () => setPose(b.dataset.pose));
$("test").addEventListener("click", testHat);
stage.addEventListener("keydown", (ev) => { const k = ev.key.toLowerCase(), order = Object.keys(STOPS); let used = true; if (k === " " || k === "t") testHat(); else if (k === "arrowright") goStop(order[(order.indexOf(S.stop) + 1) % order.length]); else if (k === "arrowleft") goStop(order[(order.indexOf(S.stop) + order.length - 1) % order.length]); else if (k === "g") { const P = ["stand", "lie", "brace", "ball"]; setPose(P[(P.indexOf(S.pose) + 1) % 4]); } else used = false; if (used) ev.preventDefault(); });
window.__fig = { E, S, go: goStop, set: setPose, test: testHat };
card(); goStop("all"); E.view.az = E.goal.az; E.view.el = E.goal.el; E.view.zoom = E.goal.zoom; { const f = STOPS.all.f(kitOf("stand")); off = [PIV[0] - f[0] * U, PIV[1] - f[1] * U, PIV[2] - f[2] * U]; }
requestAnimationFrame(tick);

`;

const CSS = `.card{position:absolute;left:12px;top:42px;width:min(330px,46%);margin:0;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--anatomy-page) 78%,transparent);border:1px solid var(--mk-line);pointer-events:none;backdrop-filter:blur(3px);font:500 11.5px/1.35 var(--anatomy-mono)}
.card div{display:flex;gap:8px;justify-content:space-between;padding:1px 0}.card dt{opacity:.62;text-transform:uppercase;letter-spacing:.05em;font-size:10px;white-space:nowrap}.card dd{margin:0;text-align:right}
.mk-over .dim{stroke:#e8eef4;stroke-width:1.4;fill:none}.mk-over .dimt{font:600 12.5px var(--anatomy-mono);fill:#e8eef4;paint-order:stroke;stroke:#0b0d10;stroke-width:3px;letter-spacing:.03em}
body[data-theme=light] .mk-over .dim{stroke:#1d2731}body[data-theme=light] .mk-over .dimt{fill:#1d2731;stroke:#f4f3ee}
@media (max-width:560px){.card{width:66%;top:auto;bottom:8px;left:8px;font-size:9.5px;padding:5px 7px}.card dt{font-size:8px}.card .opt{display:none}.mk-read{display:none}.mk-hint{display:none}.mk-story{top:34px}}`;

const stage = stageHtml({
  W, H, fig: "Fig 35", title: "Meet Gertie", xray: false,
  label: "A black and white Holstein cow standing on a round plinth, wearing a white hard hat with a chin strap and an orange hi-vis vest marked CSO, with a yellow tag in her left ear. The black patch on her right flank is the shape of Africa and the one on her left is Australia. Her eyelids are half closed. Pressing the test button drops something on her hat, which is flattened; she blinks, and a new hat is lowered into place.",
  keysHelp: "Meet Gertie: left and right step round the things to look at, space or T drops something on her hat, G changes her pose, drag to walk round her",
  extra: `<dl class="card" id="card"></dl>`,
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Gertie controls">
  <div class="ctl-row wide"><span class="ctl-label">Look at</span><button type="button" data-stop="all" aria-pressed="true">All of her</button><button type="button" data-stop="hat" aria-pressed="false">Hard hat</button><button type="button" data-stop="vest" aria-pressed="false">Vest</button><button type="button" data-stop="tag" aria-pressed="false">Ear tag</button><button type="button" data-stop="aus" aria-pressed="false">Left flank</button><button type="button" data-stop="afr" aria-pressed="false">Right flank</button><button type="button" data-stop="tail" aria-pressed="false">Tail</button><button type="button" data-stop="size" aria-pressed="false">How big</button></div>
  <div class="ctl-row"><span class="ctl-label">Pose</span><button type="button" data-pose="stand" aria-pressed="true">Standing</button><button type="button" data-pose="lie" aria-pressed="false">Lying down</button><button type="button" data-pose="brace" aria-pressed="false">Braced</button><button type="button" data-pose="ball" aria-pressed="false">Spherical</button></div>
  <div class="ctl-row"><span class="ctl-label">Safety</span><button type="button" id="test" class="danger" title="Drop something on her hat (Space)">Test the hat</button></div>
</div>`;

const foot = footHtml({
  theme, slug: "gertie",
  real: "the size she is built to: a mature Holstein weighs about 680 kg (1,500 lb) and stands about 1.47 m (58 in) at the shoulder (Oklahoma State University, Breeds of Livestock). The outlines on her flanks are the real coastlines of Africa and Australia (Natural Earth), and the two white spots are where Johannesburg and Perth are.",
  made: "Gertie, her title, her tag number and everything that lands on her. Her length (about 2.4 m), her width and where her legs go are our own estimates, not measurements of a real cow. No hat in this figure meets any standard after the test.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Meet Gertie", fig: "Fig 35", hint: "The Chief Safety Officer. Walk round her, then test the hat", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "Every workshop that drops, launches, floods or blows things over needs someone to stand where it lands. Here that is Dame Gertrude Brisket-Kilolitre III, Gertie for short, Chief Safety Officer of GBKL: a Holstein in a hard hat and a hi-vis vest, with Australia on her left flank and Africa on her right. She has been launched off an iceberg and over a castle wall, and she comes down every time looking mildly inconvenienced. Her hat does not: press Test the hat and see. Walk round her with the buttons or by dragging, and try her other poses, which are the ones she takes up in the wind tunnel next door.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
