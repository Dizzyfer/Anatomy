import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 1200, H = 720;

const TXT = {
  start: "Turn the wind up. The smoke shows where the air goes; the colours on her hide show where it pushes (red) and where it pulls (blue).",
  hatOff: "#V km/h. Her hat lifts off and hangs by its chin strap.",
  strap: "#V km/h. The pull on the strap reaches 250 N and it lets go, as the standard says it must. Hat number #N is through the net and into the fan. Gertie is fine.",
  newHat: "The wind drops. A new hat is issued.",
  tipRoll: "#V km/h. The push on her side now out-levers her weight on her downwind feet, and over she goes.",
  people: "That took #F N on a cow standing like a statue: #P people pushing by one estimate, #Q by another. A real cow leans into it. A 2005 study put that at nearly 3,000 N, five or six people. Cow tipping is a myth.",
  tipBack: "#V km/h, nose to the wind. The push on her front out-levers her weight on her back feet: over she goes, backwards. To see what it takes to fly, put her on the post.",
  tipNose: "#V km/h, tail to the wind. The push on her backside out-levers her weight on her front feet: over her nose she goes.",
  ballTip: "#V km/h. The spherical cow rolls out of her stand.",
  hand: "#V km/h. The wind is now pushing as hard as it takes to tip a cow by hand: nearly 3,000 N, by a 2005 study. That is more than four people at full shove. Cow tipping is a myth.",
  fly: "#V km/h. Lift now matches her weight. Gertie is flying, and looks mildly inconvenienced.",
  crisis: "Watch her drag coefficient. Past about 15 km/h the thin layer of air on the ball turns turbulent, clings on further round the back, and the wake shrinks: 0.5 falls to 0.2. More wind, less drag.",
  up: "The wind drops, and she gets up.",
  ball: "Assume a spherical cow: the same 680 kg, as a ball 1.09 m across. No legs to trip over, no top or bottom to make lift.",
  brace: "Legs wide. Her weight now has a longer lever to hold her down, so it takes more wind to tip her.",
  lie: "Lying down. Less of her for the wind to catch, and it catches her lower.",
  post: "She is on a post now, like a roundabout horse: she can go up, and nowhere else. This is the way to find out what it takes to fly.",
  free: "Off the post. She stands on her own four feet.",
  back: "Gertie is back in the tunnel. Somebody has to show them how it is done.",
  gTip: "#V km/h. Over it goes: the #NAME took a push of #F N.",
  gLift: "#V km/h. The wind gets under the #NAME and it is off.",
  gFly: "#V km/h. Lift now matches its weight, and the #NAME is flying.",
  gUp: "The wind drops, and it is stood back up.",
  g_car: "A small city car: about 900 kg, low and wide. Slippery nose on, a barn door side on.",
  g_tuk: "A tuk-tuk: 362 kg on three wheels, tall and narrow. One front wheel gives it less to stand on than it looks.",
  g_bike: "A naked middleweight on its side stand, about 200 kg. From this side the wind pushes it over the stand.",
  g_bin: "A 240 litre wheelie bin, empty, lid down. Bin day in a gale.",
  g_dunny: "A portable dunny, about 100 kg, unoccupied. Tall, flat-sided and light for its size.",
  g_ply: "A sheet of plywood on edge, 2.4 m by 1.2 m. Face on to the wind it is as bad as a shape gets: drag coefficient 1.28. Turn it side on and the wind barely notices.",
  g_f1: "A half-scale Formula 1 model in Gertie's colours. Real teams may test nothing bigger than 60 per cent, in no more than 180 km/h of wind. You have 1,200. Nose on, the harder it blows the harder it sticks.",
  press: "#V km/h. The wings are now pressing it down with more than its own weight: it could, in principle, drive along the ceiling. A full-size car gets there at about 150 km/h.",
  g_duck: "A giant inflatable duck. It weighs about as much as a large house cat.",
  g_drop: "A teardrop, the shape the air likes best. It weighs exactly what Gertie does, and nose on it has about a twenty-fifth of her drag.",
  q_car: "It is now parked on its side.", q_tuk: "Three wheels were never going to be enough.", q_bike: "Every rider has walked back to this.", q_bin: "Bin day.",
  q_dunny: "Nobody was in it.", q_ply: "Anyone who has carried one across a yard saw that coming.", q_f1: "Wings only work the right way round.", q_duck: "Quack.", q_drop: "Even the perfect shape has a bad side."
};

const PLATE = { x: -68, y: -30, w: 142, d: 60, r: 2 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.8, 0), [-68, -30, 0], [74, 30, 0], [-68, 30, 0], [74, -30, 0], [-68, -30, 50], [74, 30, 50], [74, -30, 50], [-68, 30, 50]], W, H, { pad: 18, azimuth: 100, elevation: 22 });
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
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 16], plate: null, shadowBox: [-80, -40, -4, 80, 40, 56] });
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

// ===================== a real, small, three-dimensional wind tunnel =====================
// The lattice Boltzmann method (D3Q19) with a Smagorinsky model for the eddies too small for the grid. The air in each
// cell is followed as 19 little streams; solid cells send them straight back. This block is generated by gen_lbm.js.
const LB_C = [[0,0,0],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[1,1,0],[-1,-1,0],[1,-1,0],[-1,1,0],[1,0,1],[-1,0,-1],[1,0,-1],[-1,0,1],[0,1,1],[0,-1,-1],[0,1,-1],[0,-1,1]];
const LB_OPP = [0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15,18,17];
function makeLBM(NX, NY, NZ) {
  const GX = NX + 2, GY = NY + 2, GZ = NZ + 2, N = GX * GY * GZ, SXY = GX * GY;
  let F = [], G = [];
  for (let q = 0; q < 19; q++) { F.push(new Float32Array(N)); G.push(new Float32Array(N)); }
  const solid = new Uint8Array(N), near = new Uint8Array(N), rho = new Float32Array(N), ux = new Float32Array(N), uy = new Float32Array(N), uz = new Float32Array(N);
  const pAvg = new Float32Array(N), uxA = new Float32Array(N), uyA = new Float32Array(N), uzA = new Float32Array(N);
  const OFF = LB_C.map((c) => c[0] + GX * (c[1] + GY * c[2]));
  const W = [1 / 3, 1 / 18, 1 / 18, 1 / 18, 1 / 18, 1 / 18, 1 / 18, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
  const L = { NX, NY, NZ, GX, GY, GZ, N, solid, near, rho, ux, uy, uz, pAvg, uxA, uyA, uzA, U: 0, tau: 0.52, cs: 0.17, steps: 0, force: [0, 0, 0], wantForce: false, avgK: 0.02, nearList: new Int32Array(0), gy: 0, gz: 0 };
  L.idx = (x, y, z) => x + GX * (y + GY * z);
  const eq = (q, r, x, y, z) => { const c = LB_C[q], cu = c[0] * x + c[1] * y + c[2] * z; return W[q] * r * (1 + 3 * cu + 4.5 * cu * cu - 1.5 * (x * x + y * y + z * z)); };
  L.reset = (U) => { L.U = U; for (let q = 0; q < 19; q++) { const e = eq(q, 1, U, 0, 0), e0 = eq(q, 1, 0, 0, 0), f = F[q], g = G[q]; for (let i = 0; i < N; i++) { f[i] = solid[i] ? e0 : e; g[i] = f[i]; } } for (let i = 0; i < N; i++) { rho[i] = 1; ux[i] = solid[i] ? 0 : U; uy[i] = 0; uz[i] = 0; pAvg[i] = 0; uxA[i] = ux[i]; uyA[i] = 0; uzA[i] = 0; } L.steps = 0; };
  // put a new shape in the tunnel. Cells that have just become air start as still air; cells next to something solid are listed for the slow pass
  L.setSolid = (fn) => {
    const was = solid.slice();
    for (let z = 1; z <= NZ; z++) for (let y = 1; y <= NY; y++) for (let x = 1; x <= NX; x++) solid[L.idx(x, y, z)] = fn(x - 1, y - 1, z - 1) ? 1 : 0;
    const e0 = []; for (let q = 0; q < 19; q++) e0.push(eq(q, 1, 0, 0, 0));
    let n = 0;
    for (let i = 0; i < N; i++) { near[i] = 0; if (solid[i]) { ux[i] = uy[i] = uz[i] = 0; uxA[i] = uyA[i] = uzA[i] = 0; if (!was[i]) for (let q = 0; q < 19; q++) F[q][i] = G[q][i] = e0[q]; } else if (was[i]) { for (let q = 0; q < 19; q++) F[q][i] = G[q][i] = e0[q]; rho[i] = 1; ux[i] = uy[i] = uz[i] = 0; uxA[i] = L.U; pAvg[i] = 0; } }
    for (let z = 1; z <= NZ; z++) for (let y = 1; y <= NY; y++) for (let x = 1; x <= NX; x++) { const i = L.idx(x, y, z); if (solid[i]) continue; for (let q = 1; q < 19; q++) if (solid[i - OFF[q]]) { near[i] = 1; n++; break; } }
    const nl = new Int32Array(n); n = 0; for (let i = 0; i < N; i++) if (near[i]) nl[n++] = i; L.nearList = nl;
  };
  // the cells next to something solid, redone the slow way after the main sweep: a stream that would have come out of the solid is the one that went in, turned round
  const g = new Float64Array(19), ee = new Float64Array(19);
  function nearPass(F, G, tau0, cs2, wantF) {
    let Fx = 0, Fy = 0, Fz = 0; const nl = L.nearList;
    for (let k = 0; k < nl.length; k++) { const i = nl[k]; let r = 0, mx = 0, my = 0, mz = 0;
      for (let q = 0; q < 19; q++) { const c = LB_C[q]; let v; if (q && solid[i - OFF[q]]) { v = F[LB_OPP[q]][i]; if (wantF) { Fx -= 2 * c[0] * v; Fy -= 2 * c[1] * v; Fz -= 2 * c[2] * v; } } else v = F[q][i - OFF[q]]; g[q] = v; r += v; mx += c[0] * v; my += c[1] * v; mz += c[2] * v; }
      const vx = mx / r, vy = my / r, vz = mz / r, u2 = 1.5 * (vx * vx + vy * vy + vz * vz); let pxx = 0, pyy = 0, pzz = 0, pxy = 0, pxz = 0, pyz = 0;
      for (let q = 0; q < 19; q++) { const c = LB_C[q], cu = c[0] * vx + c[1] * vy + c[2] * vz, e = W[q] * r * (1 + 3 * cu + 4.5 * cu * cu - u2), n = g[q] - e; ee[q] = e; pxx += c[0] * c[0] * n; pyy += c[1] * c[1] * n; pzz += c[2] * c[2] * n; pxy += c[0] * c[1] * n; pxz += c[0] * c[2] * n; pyz += c[1] * c[2] * n; }
      const Q = Math.sqrt(pxx * pxx + pyy * pyy + pzz * pzz + 2 * (pxy * pxy + pxz * pxz + pyz * pyz)), w = 1 / (0.5 * (tau0 + Math.sqrt(tau0 * tau0 + cs2 * Q / r)));
      for (let q = 0; q < 19; q++) G[q][i] = g[q] - w * (g[q] - ee[q]);
      rho[i] = r; ux[i] = vx; uy[i] = vy; uz[i] = vz;
    }
    if (wantF) { L.force[0] = Fx; L.force[1] = Fy; L.force[2] = Fz; }
  }
  L.step = () => {
    const U = L.U, tau0 = L.tau, cs2 = 18 * L.cs * L.cs;
    const F0 = F[0], G0 = G[0], o0 = OFF[0];
    const F1 = F[1], G1 = G[1], o1 = OFF[1];
    const F2 = F[2], G2 = G[2], o2 = OFF[2];
    const F3 = F[3], G3 = G[3], o3 = OFF[3];
    const F4 = F[4], G4 = G[4], o4 = OFF[4];
    const F5 = F[5], G5 = G[5], o5 = OFF[5];
    const F6 = F[6], G6 = G[6], o6 = OFF[6];
    const F7 = F[7], G7 = G[7], o7 = OFF[7];
    const F8 = F[8], G8 = G[8], o8 = OFF[8];
    const F9 = F[9], G9 = G[9], o9 = OFF[9];
    const F10 = F[10], G10 = G[10], o10 = OFF[10];
    const F11 = F[11], G11 = G[11], o11 = OFF[11];
    const F12 = F[12], G12 = G[12], o12 = OFF[12];
    const F13 = F[13], G13 = G[13], o13 = OFF[13];
    const F14 = F[14], G14 = G[14], o14 = OFF[14];
    const F15 = F[15], G15 = G[15], o15 = OFF[15];
    const F16 = F[16], G16 = G[16], o16 = OFF[16];
    const F17 = F[17], G17 = G[17], o17 = OFF[17];
    const F18 = F[18], G18 = G[18], o18 = OFF[18];
    // the edges: air comes in at the set speed, leaves at the pressure of the room, and slides along the floor, roof and side walls
    const e = new Float64Array(19); for (let q = 0; q < 19; q++) e[q] = eq(q, 1, U, L.gy, L.gz);   // gy, gz: a faint cross-draught, so that a perfectly even shape still sheds a wake
    for (let z = 0; z < GZ; z++) for (let y = 0; y < GY; y++) { const a = GX * (y + GY * z), b = a + GX - 1, k = 1 / rho[b - 1];
      F0[a] = e[0]; F0[b] = F0[b - 1] * k;
      F1[a] = e[1]; F1[b] = F1[b - 1] * k;
      F2[a] = e[2]; F2[b] = F2[b - 1] * k;
      F3[a] = e[3]; F3[b] = F3[b - 1] * k;
      F4[a] = e[4]; F4[b] = F4[b - 1] * k;
      F5[a] = e[5]; F5[b] = F5[b - 1] * k;
      F6[a] = e[6]; F6[b] = F6[b - 1] * k;
      F7[a] = e[7]; F7[b] = F7[b - 1] * k;
      F8[a] = e[8]; F8[b] = F8[b - 1] * k;
      F9[a] = e[9]; F9[b] = F9[b - 1] * k;
      F10[a] = e[10]; F10[b] = F10[b - 1] * k;
      F11[a] = e[11]; F11[b] = F11[b - 1] * k;
      F12[a] = e[12]; F12[b] = F12[b - 1] * k;
      F13[a] = e[13]; F13[b] = F13[b - 1] * k;
      F14[a] = e[14]; F14[b] = F14[b - 1] * k;
      F15[a] = e[15]; F15[b] = F15[b - 1] * k;
      F16[a] = e[16]; F16[b] = F16[b - 1] * k;
      F17[a] = e[17]; F17[b] = F17[b - 1] * k;
      F18[a] = e[18]; F18[b] = F18[b - 1] * k;
    }
    for (let z = 1; z <= NZ; z++) for (let x = 0; x < GX; x++) { const a = x + GX * (GY * z), b = a + GX, c = x + GX * (GY - 1 + GY * z), d = c - GX;
      F0[a] = F0[b]; F0[c] = F0[d];
      F1[a] = F1[b]; F1[c] = F1[d];
      F2[a] = F2[b]; F2[c] = F2[d];
      F3[a] = F4[b]; F3[c] = F4[d];
      F4[a] = F3[b]; F4[c] = F3[d];
      F5[a] = F5[b]; F5[c] = F5[d];
      F6[a] = F6[b]; F6[c] = F6[d];
      F7[a] = F9[b]; F7[c] = F9[d];
      F8[a] = F10[b]; F8[c] = F10[d];
      F9[a] = F7[b]; F9[c] = F7[d];
      F10[a] = F8[b]; F10[c] = F8[d];
      F11[a] = F11[b]; F11[c] = F11[d];
      F12[a] = F12[b]; F12[c] = F12[d];
      F13[a] = F13[b]; F13[c] = F13[d];
      F14[a] = F14[b]; F14[c] = F14[d];
      F15[a] = F18[b]; F15[c] = F18[d];
      F16[a] = F17[b]; F16[c] = F17[d];
      F17[a] = F16[b]; F17[c] = F16[d];
      F18[a] = F15[b]; F18[c] = F15[d];
    }
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const a = x + GX * y, b = a + SXY, c = x + GX * (y + GY * (GZ - 1)), d = c - SXY;
      F0[a] = F0[b]; F0[c] = F0[d];
      F1[a] = F1[b]; F1[c] = F1[d];
      F2[a] = F2[b]; F2[c] = F2[d];
      F3[a] = F3[b]; F3[c] = F3[d];
      F4[a] = F4[b]; F4[c] = F4[d];
      F5[a] = F6[b]; F5[c] = F6[d];
      F6[a] = F5[b]; F6[c] = F5[d];
      F7[a] = F7[b]; F7[c] = F7[d];
      F8[a] = F8[b]; F8[c] = F8[d];
      F9[a] = F9[b]; F9[c] = F9[d];
      F10[a] = F10[b]; F10[c] = F10[d];
      F11[a] = F13[b]; F11[c] = F13[d];
      F12[a] = F14[b]; F12[c] = F14[d];
      F13[a] = F11[b]; F13[c] = F11[d];
      F14[a] = F12[b]; F14[c] = F12[d];
      F15[a] = F17[b]; F15[c] = F17[d];
      F16[a] = F18[b]; F16[c] = F18[d];
      F17[a] = F15[b]; F17[c] = F15[d];
      F18[a] = F16[b]; F18[c] = F16[d];
    }
    const xs = NX - 7;
    for (let z = 1; z <= NZ; z++) for (let y = 1; y <= NY; y++) { const row = GX * (y + GY * z);
      for (let x = 1; x <= NX; x++) { const i = row + x; if (solid[i]) continue;
        const f0 = F0[i], f1 = F1[i - o1], f2 = F2[i - o2], f3 = F3[i - o3], f4 = F4[i - o4], f5 = F5[i - o5], f6 = F6[i - o6], f7 = F7[i - o7], f8 = F8[i - o8], f9 = F9[i - o9], f10 = F10[i - o10], f11 = F11[i - o11], f12 = F12[i - o12], f13 = F13[i - o13], f14 = F14[i - o14], f15 = F15[i - o15], f16 = F16[i - o16], f17 = F17[i - o17], f18 = F18[i - o18];
        const r = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8 + f9 + f10 + f11 + f12 + f13 + f14 + f15 + f16 + f17 + f18, ir = 1 / r;
        const vx = (f1 - f2 + f7 - f8 + f9 - f10 + f11 - f12 + f13 - f14) * ir, vy = (f3 - f4 + f7 - f8 - f9 + f10 + f15 - f16 + f17 - f18) * ir, vz = (f5 - f6 + f11 - f12 - f13 + f14 + f15 - f16 - f17 + f18) * ir;
        const u2 = 1.5 * (vx * vx + vy * vy + vz * vz);
        const e0 = r / 3 * (1 - u2);
        const c1 = vx, n1 = f1 - r / 18 * (1 + 3 * c1 + 4.5 * c1 * c1 - u2);
        const c2 = - vx, n2 = f2 - r / 18 * (1 + 3 * c2 + 4.5 * c2 * c2 - u2);
        const c3 = vy, n3 = f3 - r / 18 * (1 + 3 * c3 + 4.5 * c3 * c3 - u2);
        const c4 = - vy, n4 = f4 - r / 18 * (1 + 3 * c4 + 4.5 * c4 * c4 - u2);
        const c5 = vz, n5 = f5 - r / 18 * (1 + 3 * c5 + 4.5 * c5 * c5 - u2);
        const c6 = - vz, n6 = f6 - r / 18 * (1 + 3 * c6 + 4.5 * c6 * c6 - u2);
        const c7 = vx + vy, n7 = f7 - r / 36 * (1 + 3 * c7 + 4.5 * c7 * c7 - u2);
        const c8 = - vx - vy, n8 = f8 - r / 36 * (1 + 3 * c8 + 4.5 * c8 * c8 - u2);
        const c9 = vx - vy, n9 = f9 - r / 36 * (1 + 3 * c9 + 4.5 * c9 * c9 - u2);
        const c10 = - vx + vy, n10 = f10 - r / 36 * (1 + 3 * c10 + 4.5 * c10 * c10 - u2);
        const c11 = vx + vz, n11 = f11 - r / 36 * (1 + 3 * c11 + 4.5 * c11 * c11 - u2);
        const c12 = - vx - vz, n12 = f12 - r / 36 * (1 + 3 * c12 + 4.5 * c12 * c12 - u2);
        const c13 = vx - vz, n13 = f13 - r / 36 * (1 + 3 * c13 + 4.5 * c13 * c13 - u2);
        const c14 = - vx + vz, n14 = f14 - r / 36 * (1 + 3 * c14 + 4.5 * c14 * c14 - u2);
        const c15 = vy + vz, n15 = f15 - r / 36 * (1 + 3 * c15 + 4.5 * c15 * c15 - u2);
        const c16 = - vy - vz, n16 = f16 - r / 36 * (1 + 3 * c16 + 4.5 * c16 * c16 - u2);
        const c17 = vy - vz, n17 = f17 - r / 36 * (1 + 3 * c17 + 4.5 * c17 * c17 - u2);
        const c18 = - vy + vz, n18 = f18 - r / 36 * (1 + 3 * c18 + 4.5 * c18 * c18 - u2);
        const pxx = n1 + n2 + n7 + n8 + n9 + n10 + n11 + n12 + n13 + n14, pyy = n3 + n4 + n7 + n8 + n9 + n10 + n15 + n16 + n17 + n18, pzz = n5 + n6 + n11 + n12 + n13 + n14 + n15 + n16 + n17 + n18, pxy = n7 + n8 - n9 - n10, pxz = n11 + n12 - n13 - n14, pyz = n15 + n16 - n17 - n18;
        const Q = Math.sqrt(pxx * pxx + pyy * pyy + pzz * pzz + 2 * (pxy * pxy + pxz * pxz + pyz * pyz));
        const w = 1 / (0.5 * (tau0 + Math.sqrt(tau0 * tau0 + cs2 * Q * ir)) + (x > xs ? (x - xs) * 0.06 : 0));
        G0[i] = f0 + w * (e0 - f0);
        G1[i] = f1 - w * n1;
        G2[i] = f2 - w * n2;
        G3[i] = f3 - w * n3;
        G4[i] = f4 - w * n4;
        G5[i] = f5 - w * n5;
        G6[i] = f6 - w * n6;
        G7[i] = f7 - w * n7;
        G8[i] = f8 - w * n8;
        G9[i] = f9 - w * n9;
        G10[i] = f10 - w * n10;
        G11[i] = f11 - w * n11;
        G12[i] = f12 - w * n12;
        G13[i] = f13 - w * n13;
        G14[i] = f14 - w * n14;
        G15[i] = f15 - w * n15;
        G16[i] = f16 - w * n16;
        G17[i] = f17 - w * n17;
        G18[i] = f18 - w * n18;
        rho[i] = r; ux[i] = vx; uy[i] = vy; uz[i] = vz;
      }
    }
    nearPass(F, G, tau0, cs2, L.wantForce);
    const t = F; F = G; G = t; L.steps++;
    if (L.steps % 2 === 0) { const aK = L.avgK * 2; for (let i = 0; i < N; i++) { pAvg[i] += (rho[i] - 1 - pAvg[i]) * aK; uxA[i] += (ux[i] - uxA[i]) * aK; uyA[i] += (uy[i] - uyA[i]) * aK; uzA[i] += (uz[i] - uzA[i]) * aK; } }
  };
  // the speed of the air at a point given in cells (0..NX, 0..NY, 0..NZ), blended between the eight cells round it
  L.sample = (px, py, pz, out, avg) => {
    const X = avg ? uxA : ux, Y = avg ? uyA : uy, Z = avg ? uzA : uz;
    let x = px + 0.5, y = py + 0.5, z = pz + 0.5; if (x < 0.5) x = 0.5; else if (x > NX + 0.49) x = NX + 0.49; if (y < 1) y = 1; else if (y > NY) y = NY; if (z < 1) z = 1; else if (z > NZ) z = NZ;
    const x0 = x | 0, y0 = y | 0, z0 = z | 0, fx = x - x0, fy = y - y0, fz = z - z0, i = x0 + GX * (y0 + GY * z0), y1 = y0 < NY ? GX : 0, z1 = z0 < NZ ? SXY : 0;
    const w000 = (1 - fx) * (1 - fy) * (1 - fz), w100 = fx * (1 - fy) * (1 - fz), w010 = (1 - fx) * fy * (1 - fz), w110 = fx * fy * (1 - fz), w001 = (1 - fx) * (1 - fy) * fz, w101 = fx * (1 - fy) * fz, w011 = (1 - fx) * fy * fz, w111 = fx * fy * fz;
    const a = i, b = i + 1, c = i + y1, d = i + y1 + 1, e2 = i + z1, f = i + z1 + 1, g2 = i + z1 + y1, h = i + z1 + y1 + 1;
    out[0] = X[a] * w000 + X[b] * w100 + X[c] * w010 + X[d] * w110 + X[e2] * w001 + X[f] * w101 + X[g2] * w011 + X[h] * w111;
    out[1] = Y[a] * w000 + Y[b] * w100 + Y[c] * w010 + Y[d] * w110 + Y[e2] * w001 + Y[f] * w101 + Y[g2] * w011 + Y[h] * w111;
    out[2] = Z[a] * w000 + Z[b] * w100 + Z[c] * w010 + Z[d] * w110 + Z[e2] * w001 + Z[f] * w101 + Z[g2] * w011 + Z[h] * w111;
    return out;
  };
  L.isSolid = (px, py, pz) => { const x = Math.floor(px) + 1, y = Math.floor(py) + 1, z = Math.floor(pz) + 1; if (x < 1 || x > NX || y < 1 || y > NY || z < 1 || z > NZ) return false; return solid[x + GX * (y + GY * z)] === 1; };
  // pressure (as density above still air, smoothed over time) at a point just outside a surface: the average of the air cells round it
  L.pressureAt = (px, py, pz) => { const x0 = Math.round(px + 0.5), y0 = Math.round(py + 0.5), z0 = Math.round(pz + 0.5); let s = 0, n = 0; for (let dz = -1; dz <= 0; dz++) for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 0; dx++) { const x = x0 + dx, y = y0 + dy, z = z0 + dz; if (x < 1 || x > NX || y < 1 || y > NY || z < 1 || z > NZ) continue; const i = x + GX * (y + GY * z); if (solid[i]) continue; s += pAvg[i]; n++; } return n ? s / n : NaN; };
  L.reset(0);
  return L;
}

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

// ===================== guests in the wind tunnel =====================
// Things that are not Gertie. Same conventions as hers: metres, x towards the front, +y to the right, z up, origin on the floor.
// Each guest has a weight, a drag coefficient nose on (f), side on (s) and tail on (t), a lift area in m2 for each (negative
// presses it down), what it stands on, meshes to draw and the same shape as a solid for the air. Where a figure has a source it is given.
const GUESTS = {
  f1: { name: "F1 model", mass: 99, cd: { f: 1.0, s: 1.1, t: 1.0 }, cla: { f: -1.83, s: 0.5, t: 0.7 } },             // half scale. A full-size car makes its own weight (795 kg) in downforce at about 150 km/h (Mercedes-AMG F1): that fixes the nose-on figure. Weight scaled by volume. The rest are estimates
  car: { name: "city car", mass: 900, cd: { f: 0.35, s: 1.0, t: 0.4 }, cla: { f: 0.6, s: 0.7, t: 0.6 } },          // boxy vehicles run 0.35 to 0.45 (Wikipedia, Automobile drag coefficient); size and weight are a typical small car, not a particular one
  tuk: { name: "tuk-tuk", mass: 362, cd: { f: 0.6, s: 1.0, t: 0.7 }, cla: { f: 0.3, s: 0.3, t: 0.3 } },             // 2,635 x 1,300 x 1,700 mm, wheelbase 2,000 mm, kerb weight 362 kg: Bajaj RE petrol (Bajaj Auto)
  bike: { name: "motorbike", mass: 200, cd: { f: 0.9, s: 1.0, t: 0.9 }, cla: { f: 0.05, s: 0.05, t: 0.05 } },       // a naked middleweight, about 200 kg: estimate
  bin: { name: "wheelie bin", mass: 13, cd: { f: 1.1, s: 1.1, t: 1.1 }, cla: { f: 0, s: 0, t: 0 } },                // 240 litre: 1,100 max x 580 x 740 max mm (Test Valley Borough Council); empty weight is an estimate
  dunny: { name: "dunny", mass: 100, cd: { f: 1.2, s: 1.2, t: 1.2 }, cla: { f: 0.1, s: 0.1, t: 0.1 } },             // 88 to 92 in high, 43 to 47 in wide, 46 to 48 in deep, 200 to 250 lb empty (Satellite Industries)
  ply: { name: "sheet of ply", mass: 25, cd: { f: 1.28, s: 0.1, t: 1.28 }, cla: { f: 0, s: 0, t: 0 } },             // a flat plate face on to the wind: 1.28 (NASA Glenn, Shape effects on drag). 2.4 x 1.2 m; weight an estimate
  duck: { name: "duck", mass: 6, cd: { f: 0.5, s: 0.5, t: 0.5 }, cla: { f: 0.15, s: 0.15, t: 0.15 } },              // an inflatable. All estimates
  drop: { name: "teardrop", mass: 680, cd: { f: 0.045, s: 1.0, t: 0.12 }, cla: { f: 0, s: 0, t: 0 } },              // a streamlined section: 0.045 (NASA Glenn). Gertie's weight, on purpose
};
// ---- a small modelling kit: boxes, bodies, outlines pushed through like biscuit dough, and shapes turned on a lathe ----
function gSlab(x0, x1, y0, y1, z0, z1, d) {
  const P = [], N = [], I = [], lo = [x0, y0, z0], hi = [x1, y1, z1], dd = d || 0.2;
  for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, nu = Math.max(1, Math.ceil((hi[u] - lo[u]) / dd)), nv = Math.max(1, Math.ceil((hi[v] - lo[v]) / dd)), b = P.length, n = [0, 0, 0]; n[a] = s ? 1 : -1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = [0, 0, 0]; p[a] = s ? hi[a] : lo[a]; p[u] = lo[u] + ((hi[u] - lo[u]) * i) / nu; p[v] = lo[v] + ((hi[v] - lo[v]) * j) / nv; P.push(p); N.push(n); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = b + i * (nv + 1) + j; I.push(q, q + nv + 1, q + nv + 2, q, q + nv + 2, q + 1); }
  }
  const g = { P, N, I }; g.inside = (x, y, z) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1; return g;
}
const gLerpRow = (rows, x) => { const n = rows.length; if (x <= rows[0][0]) return rows[0]; if (x >= rows[n - 1][0]) return rows[n - 1]; let i = 0; while (rows[i + 1][0] < x) i++; const a = rows[i], b = rows[i + 1], t = (x - a[0]) / (b[0] - a[0] || 1), s = t * t * (3 - 2 * t) * 0.5 + t * 0.5; return a.map((v, k) => v + ((b[k] === undefined ? 0 : b[k]) - (v || 0)) * (k ? s : t)); };
// a body laid along x: rows of [x, half width, bottom, top, off-centre], each section a rounded box (pw = how square)
function gBodyX(rows, nu, nv, pw) {
  const R = rows.map((r) => [r[0], r[1], r[2], r[3], r[4] || 0]), x0 = R[0][0], x1 = R[R.length - 1][0], e = 2 / pw, xAt = (i) => x0 + ((x1 - x0) * Math.min(nu - 1, Math.max(0, i - 1))) / (nu - 1);
  const g = gGrid(nu + 2, nv, (i, j) => { const x = xAt(i), r = gLerpRow(R, x), end = i === 0 || i === nu + 1 ? 0 : 1, a = (j / nv) * Math.PI * 2, zm = (r[2] + r[3]) / 2; return [x, r[4] + r[1] * end * gSgnPow(Math.cos(a), e), zm + ((r[3] - r[2]) / 2) * end * gSgnPow(Math.sin(a), e)]; }, true, (i) => { const r = gLerpRow(R, xAt(i)); return [xAt(i), r[4], (r[2] + r[3]) / 2]; });
  g.inside = (x, y, z) => { if (x < x0 || x > x1) return false; const r = gLerpRow(R, x), zm = (r[2] + r[3]) / 2; return Math.pow(Math.abs((y - r[4]) / r[1]), pw) + Math.pow(Math.abs((z - zm) / ((r[3] - r[2]) / 2)), pw) < 1; };
  return g;
}
// a body standing up: rows of [z, half depth, half width]
function gBodyZ(rows, nu, nv, pw, cx) {
  const z0 = rows[0][0], z1 = rows[rows.length - 1][0], e = 2 / pw, zAt = (i) => z0 + ((z1 - z0) * Math.min(nu - 1, Math.max(0, i - 1))) / (nu - 1);
  const g = gGrid(nu + 2, nv, (i, j) => { const z = zAt(i), r = gLerpRow(rows, z), end = i === 0 || i === nu + 1 ? 0 : 1, a = (j / nv) * Math.PI * 2; return [cx + r[1] * end * gSgnPow(Math.cos(a), e), r[2] * end * gSgnPow(Math.sin(a), e), z]; }, true, (i) => [cx, 0, zAt(i)]);
  g.inside = (x, y, z) => { if (z < z0 || z > z1) return false; const r = gLerpRow(rows, z); return Math.abs(x - cx) < r[1] && Math.abs(y) < r[2]; };
  return g;
}
const gBlob = (c, rx, ry, rz, nu, nv, warp) => { const g = gGrid(nu, nv, (i, j) => { const f = (i / (nu - 1)) * Math.PI, a = (j / nv) * Math.PI * 2, p = [c[0] - rx * Math.cos(f), c[1] + ry * Math.sin(f) * Math.cos(a), c[2] + rz * Math.sin(f) * Math.sin(a)]; return warp ? warp(p) : p; }, true, () => c); g.inside = (x, y, z) => { const dx = (x - c[0]) / rx, dy = (y - c[1]) / ry, dz = (z - c[2]) / rz; return dx * dx + dy * dy + dz * dz < 1; }; return g; };
const gPolyArea = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const gInPoly = (poly, u, v) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > v !== b[1] > v && u < ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
// an outline with some of its corners rounded: points are [u, v] or [u, v, how far back along each side the curve starts]
function gRound(pts, k) {
  const out = [], n = pts.length, kk = k || 5;
  for (let i = 0; i < n; i++) { const p = pts[i], r = p[2] || 0, a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]; if (!r) { out.push([p[0], p[1]]); continue; }
    const l1 = Math.hypot(a[0] - p[0], a[1] - p[1]), l2 = Math.hypot(b[0] - p[0], b[1] - p[1]), r1 = Math.min(r, l1 * 0.48), r2 = Math.min(r, l2 * 0.48), s = [p[0] + ((a[0] - p[0]) / l1) * r1, p[1] + ((a[1] - p[1]) / l1) * r1], e = [p[0] + ((b[0] - p[0]) / l2) * r2, p[1] + ((b[1] - p[1]) / l2) * r2];
    for (let j = 0; j <= kk; j++) { const t = j / kk, m = 1 - t; out.push([m * m * s[0] + 2 * m * t * p[0] + t * t * e[0], m * m * s[1] + 2 * m * t * p[1] + t * t * e[1]]); } }
  return out;
}
const gArcPts = (cx, cy, r, a0, a1, n) => { const out = []; for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return out; };
const G_AX = { x: (u, v, w) => [w, u, v], y: (u, v, w) => [u, w, v], z: (u, v, w) => [u, v, w] }, G_UN = { x: (x, y, z) => [y, z, x], y: (x, y, z) => [x, z, y], z: (x, y, z) => [x, y, z] };
// push an outline along an axis. axis "y": the outline is a side view (x, z); "z": a plan (x, y); "x": an end view (y, z). bevel softens the two rims
function gExtrude(profile, w0, w1, axis, o) {
  const op = o || {}; let poly = profile.map((p) => [p[0], p[1]]); if (gPolyArea(poly) < 0) poly.reverse();
  const dd = op.d || 0.14, dense = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / dd)); for (let k = 0; k < m; k++) dense.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]); }
  poly = dense; const n = poly.length, map = G_AX[axis], un = G_UN[axis], bv = Math.min(op.bevel || 0, (w1 - w0) * 0.45), sm = Math.cos(((op.smooth || 40) * Math.PI) / 180), P = [], N = [], I = [];
  const en = poly.map((p, i) => { const q = poly[(i + 1) % n], du = q[0] - p[0], dv = q[1] - p[1], l = Math.hypot(du, dv) || 1; return [dv / l, -du / l]; });
  const vn = (i, edge) => { const a = en[(i + n - 1) % n], c = en[i % n]; if (a[0] * c[0] + a[1] * c[1] > sm) { const l = Math.hypot(a[0] + c[0], a[1] + c[1]) || 1; return [(a[0] + c[0]) / l, (a[1] + c[1]) / l]; } return en[edge]; };
  const ins = poly.map((p, i) => { const a = en[(i + n - 1) % n], c = en[i], mx = a[0] + c[0], my = a[1] + c[1], l = Math.hypot(mx, my) || 1, m = [mx / l, my / l], k = bv / Math.max(0.45, m[0] * a[0] + m[1] * a[1]); return [p[0] - m[0] * k, p[1] - m[1] * k]; });
  const nW = Math.max(1, Math.ceil((w1 - w0 - 2 * bv) / dd)), quad = (a, b, c, d) => I.push(a, b, c, a, c, d), V = (u, v, w, nu, nv, nw) => { P.push(map(u, v, w)); N.push(gNorm(map(nu, nv, nw))); return P.length - 1; };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = poly[i], q = poly[j], n0 = vn(i, i), n1 = vn(j, i); let prev = null;
    for (let k = 0; k <= nW; k++) { const w = w0 + bv + ((w1 - w0 - 2 * bv) * k) / nW, a = V(p[0], p[1], w, n0[0], n0[1], 0), b = V(q[0], q[1], w, n1[0], n1[1], 0); if (prev) quad(prev[0], prev[1], b, a); prev = [a, b]; }
    if (bv > 0) for (const s of [0, 1]) { const wS = s ? w1 - bv : w0 + bv, wC = s ? w1 : w0, nw = s ? 0.75 : -0.75, ip = ins[i], iq = ins[j]; quad(V(p[0], p[1], wS, n0[0], n0[1], nw * 0.5), V(q[0], q[1], wS, n1[0], n1[1], nw * 0.5), V(iq[0], iq[1], wC, n1[0] * 0.5, n1[1] * 0.5, nw), V(ip[0], ip[1], wC, n0[0] * 0.5, n0[1] * 0.5, nw)); } }
  const cap = gPatchTris(bv > 0 ? ins : poly, Math.max(dd, 0.1));
  for (const s of [0, 1]) for (const t of cap) I.push(V(t[0][0], t[0][1], s ? w1 : w0, 0, 0, s ? 1 : -1), V(t[1][0], t[1][1], s ? w1 : w0, 0, 0, s ? 1 : -1), V(t[2][0], t[2][1], s ? w1 : w0, 0, 0, s ? 1 : -1));
  const g = { P, N, I }; g.inside = (x, y, z) => { const q = un(x, y, z); return q[2] > w0 && q[2] < w1 && gInPoly(poly, q[0], q[1]); }; return g;
}
// turn an outline of [radius, y] round an axle that runs across the car at (cx, cz)
function gLathe(prof, cx, cz, seg) {
  const g = gGrid(prof.length, seg, (i, j) => { const a = (j / seg) * Math.PI * 2; return [cx + prof[i][0] * Math.cos(a), prof[i][1], cz + prof[i][0] * Math.sin(a)]; }, true, null);
  let im = 0; for (let i = 0; i < prof.length; i++) if (prof[i][0] > prof[im][0]) im = i; if (g.N[im * seg][0] < 0) g.N = g.N.map((n) => [-n[0], -n[1], -n[2]]);
  return g;
}
// a wheel: tyre, rim and hub in one piece, spokes painted on. Returns the mesh and its colours
function gWheelPro(x, y, R, w, o) {
  const op = o || {}, h = w / 2, rr = R * (op.rim || 0.62), tyre = "#1a1b1e", rim = op.rimCol || "#c3cad1", gap = op.gapCol || "#2a2d32", hub = op.hubCol || "#8f979f";
  const prof = [[0.001, -h + 0.03], [rr * 0.28, -h + 0.026], [rr * 0.9, -h + 0.04], [rr, -h + 0.012], [rr + 0.012, -h + 0.01], [R - 0.035, -h], [R - 0.008, -h + 0.02], [R, -h + 0.045], [R, h - 0.045], [R - 0.008, h - 0.02], [R - 0.035, h], [rr + 0.012, h - 0.01], [rr, h - 0.012], [rr * 0.9, h - 0.04], [rr * 0.28, h - 0.026], [0.001, h - 0.03]].map((p) => [p[0], p[1] + y]);
  const seg = 30, g = gLathe(prof, x, R, seg), role = [1, 1, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 1, 1];
  g.vcol = g.P.map((_, k) => { const i = Math.floor(k / seg), j = k % seg; return role[i] === 0 ? tyre : role[i] === 1 ? hub : op.band && (i === 3 || i === 12) ? op.band : op.cover ? op.cover : Math.floor(((j + 1) % seg) / 3) % 2 ? gap : rim; });
  g.inside = (px, py, pz) => Math.abs(py - y) < h && (px - x) * (px - x) + (pz - R) * (pz - R) < R * R;
  return g;
}

function guestKit(id, U) {
  const G = GUESTS[id], kit = { pose: id, U, guest: true, name: G.name, mass: G.mass, cd: G.cd, cla: G.cla, tip: { roll: Math.PI / 2, pitch: Math.PI / 2 } }, S = (p) => [p[0] * U, p[1] * U, p[2] * U];
  const skin = [], extra = [], tests = [];
  let move = null;   // set to lean a whole model over
  const prep = (g) => { if (move) { g.P = g.P.map(move); g.N = g.N.map(move); } return g; };
  const paintable = (g, col, vcol, o, solid) => { skin.push({ g: prep(g), col, vcol, o: o || {} }); if (g.inside && solid !== false && !move) tests.push(g.inside); return g; };
  const fixed = (g, col, o, solid) => { extra.push({ g: prep(g), col, o: Object.assign(g.vcol ? { vcol: g.vcol } : {}, o || {}) }); if (g.inside && solid && !move) tests.push(g.inside); return g; };
  const wheel = (x, y, R, w, o) => fixed(gWheelPro(x, y, R, w, o), "#1a1b1e", { mat: "satin" }, true);
  let B = [-1, 1, -0.5, 0.5, 1];   // the box it fits in: x0, x1, y0, y1, top
  if (id === "f1") {
    // a half-scale open-wheeler in the team's colours: Holstein, with hi-vis trim
    const W = "#f3f0e8", K = "#1d1c20", OR = "#ff6a12", carbon = "#1b1c1f";
    const spots = [[1.12, 0.03, 0.2, 0.13], [0.62, -0.1, 0.26, 0.17], [0.2, 0.26, 0.3, 0.2], [-0.25, -0.3, 0.22, 0.2], [-0.5, 0.06, 0.42, 0.17], [-0.88, 0.02, 0.26, 0.15], [0.3, -0.33, 0.2, 0.13], [-0.62, 0.3, 0.16, 0.14], [0.86, 0.1, 0.24, 0.09]];
    const cow = (p) => { let m = 9; for (const s of spots) { const dx = (p[0] - s[0]) / (s[3] * 1.5), dy = (p[1] - s[1]) / s[3], dz = (p[2] - s[2]) / s[3]; m = Math.min(m, dx * dx + dy * dy + dz * dz - 1 - 0.22 * Math.sin(p[0] * 21 + p[1] * 17 + p[2] * 27)); } return m < -0.12 ? K : m > 0.12 ? W : gMix(K, W, (m + 0.12) / 0.24); };   // soft-edged, so the patches do not show the mesh
    const hide = (g) => paintable(g, W, g.P.map(cow), { mat: "gloss" });
    fixed(gExtrude(gRound([[0.5, -0.16], [0.3, -0.42, 0.06], [-0.72, -0.44, 0.05], [-1.02, -0.26, 0.05], [-1.02, 0.26, 0.05], [-0.72, 0.44, 0.05], [0.3, 0.42, 0.06], [0.5, 0.16]], 3), 0.028, 0.052, "z", { d: 0.2 }), carbon, { mat: "satin" }, true);
    hide(gBodyX([[1.42, 0.03, 0.1, 0.13], [1.3, 0.06, 0.09, 0.165], [1.0, 0.09, 0.09, 0.215], [0.7, 0.13, 0.08, 0.265], [0.45, 0.17, 0.06, 0.31], [0.1, 0.2, 0.05, 0.33], [-0.15, 0.19, 0.05, 0.36], [-0.3, 0.15, 0.05, 0.47], [-0.6, 0.12, 0.05, 0.41], [-0.9, 0.08, 0.06, 0.31], [-1.14, 0.05, 0.08, 0.2], [-1.22, 0.02, 0.1, 0.16]].reverse(), 96, 40, 3));
    for (const s of [-1, 1]) hide(gBodyX([[0.3, 0.02, 0.16, 0.2, s * 0.3], [0.22, 0.11, 0.1, 0.3, s * 0.3], [-0.1, 0.13, 0.08, 0.31, s * 0.3], [-0.5, 0.11, 0.07, 0.25, s * 0.26], [-0.85, 0.06, 0.07, 0.16, s * 0.18], [-0.97, 0.015, 0.08, 0.12, s * 0.14]].reverse(), 64, 32, 3.2));
    for (const s of [-1, 1]) fixed(gBlob([0.265, s * 0.3, 0.2], 0.03, 0.085, 0.075, 6, 12), "#0b0b0d", { mat: "matte" });   // the mouths of the side pods
    fixed(gBlob([0.1, 0, 0.332], 0.2, 0.105, 0.03, 8, 14), "#0b0b0d", { mat: "matte" }); fixed(gBlob([-0.2, 0, 0.36], 0.07, 0.09, 0.05, 6, 12), "#26262b", { mat: "satin" });
    fixed(gBlob([-0.262, 0, 0.44], 0.03, 0.06, 0.035, 6, 12), "#0b0b0d", { mat: "matte" });
    // the halo
    fixed(gLimb([[0.4, 0, 0.31], [0.32, 0, 0.395]], [0.016, 0.014], 8), OR, { mat: "satin" });
    for (const s of [-1, 1]) fixed(gLimb([[0.32, 0, 0.395], [0.2, s * 0.1, 0.405], [0.02, s * 0.165, 0.4], [-0.16, s * 0.175, 0.385], [-0.24, s * 0.15, 0.37]], [0.014, 0.014, 0.014, 0.014, 0.014], 8), OR, { mat: "satin" });
    // wings: each element is a little aerofoil pushed across the car
    const foil = (xl, zl, c, th, deg) => { const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), pt = (u, w) => [xl - u * ca - w * sa, zl + u * sa - w * ca + 2 * w * ca]; const top = [0, 0.08, 0.3, 0.6, 1].map((t) => pt(t * c, th * 2.4 * Math.sqrt(t) * (1 - t) + 0.004)), bot = [1, 0.6, 0.3, 0.08].map((t) => pt(t * c, -th * 0.9 * Math.sqrt(t) * (1 - t) - 0.004)); return top.concat(bot); };
    const wing = (xl, zl, c, th, deg, y0, y1, col) => paintable(gExtrude(foil(xl, zl, c, th, deg), y0, y1, "y", { d: 0.12, smooth: 60 }), col, null, { mat: "gloss" });
    wing(1.41, 0.05, 0.17, 0.02, 3, -0.46, 0.46, K); wing(1.27, 0.066, 0.12, 0.016, 13, -0.46, 0.46, W); wing(1.17, 0.092, 0.1, 0.014, 24, -0.46, 0.46, K);
    for (const s of [-1, 1]) paintable(gExtrude(gRound([[1.43, 0.03], [1.08, 0.03], [1.06, 0.17, 0.03], [1.3, 0.13, 0.03]], 3), s * 0.466 - 0.006, s * 0.466 + 0.006, "y", { d: 0.12 }), OR, null, { mat: "gloss" });
    wing(-1.03, 0.4, 0.19, 0.022, 9, -0.25, 0.25, K); wing(-1.19, 0.452, 0.1, 0.016, 32, -0.25, 0.25, W); wing(-1.08, 0.2, 0.1, 0.014, 12, -0.25, 0.25, carbon);
    for (const s of [-1, 1]) paintable(gExtrude(gRound([[-1.0, 0.15], [-1.31, 0.15, 0.02], [-1.31, 0.51, 0.02], [-1.0, 0.47, 0.04]], 3), s * 0.256 - 0.006, s * 0.256 + 0.006, "y", { d: 0.12 }), OR, null, { mat: "gloss" });
    fixed(gLimb([[-0.98, 0, 0.3], [-1.07, 0, 0.36], [-1.1, 0, 0.41]], [0.016, 0.012, 0.01], 6), carbon, { mat: "satin" });
    fixed(gExtrude([[-0.98, 0.052], [-1.22, 0.052], [-1.22, 0.15], [-1.0, 0.09]], -0.27, 0.27, "y", { d: 0.2 }), carbon, { mat: "matte" }, true);
    // wheels and what holds them on
    const fx = 0.78, rx = -0.92, R = 0.18;
    for (const s of [-1, 1]) { wheel(fx, s * 0.405, R, 0.14, { rim: 0.6, cover: "#26272c", band: OR }); wheel(rx, s * 0.38, R, 0.19, { rim: 0.6, cover: "#26272c", band: OR });
      for (const [ax, x0, x1, zi, zo, yo] of [[fx, 0.93, 0.6, 0.235, 0.25, 0.33], [fx, 0.95, 0.6, 0.1, 0.115, 0.33], [rx, -0.72, -1.02, 0.25, 0.25, 0.28], [rx, -0.7, -1.04, 0.1, 0.115, 0.28]]) for (const xx of [x0, x1]) fixed(gLimb([[xx, s * (ax === fx ? 0.11 : 0.09), zi], [ax, s * yo, zo]], [0.008, 0.008], 5), carbon, { mat: "satin" });
      fixed(gLimb([[0.26, s * 0.2, 0.33], [0.27, s * 0.26, 0.365]], [0.006, 0.006], 5), carbon, { mat: "satin" }); fixed(gSlab(0.245, 0.285, s * 0.275 - 0.035, s * 0.275 + 0.035, 0.355, 0.385, 0.1), K, { mat: "gloss" }); }
    kit.stance = { halfY: 0.475, xFront: fx, xRear: rx, comX: -0.1, comZ: 0.15 }; B = [-1.31, 1.43, -0.48, 0.48, 0.51]; kit.tip = { roll: Math.PI, pitch: Math.PI };
  } else if (id === "car") {
    const paint = "#19a2a8", roof = "#f4f1ea", glass = "#131a22", trim = "#22252a", yw = 0.77, ar = 0.33, ax = 0.86, az = 0.29;
    const lower = gRound([[-1.33, 0.36, 0.05], [-1.36, 0.56, 0.05], [-1.33, 0.93, 0.06], [0.62, 0.93, 0.02], [1.05, 0.85, 0.1], [1.31, 0.74, 0.08], [1.36, 0.56, 0.06], [1.33, 0.32, 0.05], [1.2, 0.25]], 4).concat(gArcPts(ax, az, ar, -7, 187, 12), [[-0.53, 0.25]], gArcPts(-ax, az, ar, -7, 187, 12), [[-1.2, 0.27]]);
    paintable(gExtrude(lower, -yw, yw, "y", { bevel: 0.055, d: 0.13 }), paint, null, { mat: "gloss" });
    const gh = [[-1.24, 0.92], [-1.15, 1.4, 0.07], [-0.92, 1.5, 0.08], [0.12, 1.52, 0.1], [0.3, 1.46, 0.06], [0.68, 0.92]];
    fixed(gExtrude(gRound(gh, 4), -0.69, 0.69, "y", { bevel: 0.07, d: 0.13 }), glass, { mat: "gloss" }, true);
    paintable(gExtrude(gRound([[-1.13, 1.41, 0.05], [-0.92, 1.505, 0.08], [0.12, 1.525, 0.1], [0.3, 1.465, 0.04], [0.26, 1.43], [0.1, 1.475, 0.08], [-0.9, 1.455, 0.06], [-1.09, 1.375]], 3), -0.7, 0.7, "y", { bevel: 0.05, d: 0.13 }), roof, null, { mat: "gloss" }, false);
    for (const s of [-1, 1]) {   // pillars: body colour over the glass, at the sides only
      const side = (poly) => paintable(gExtrude(poly, s > 0 ? 0.6 : -0.705, s > 0 ? 0.705 : -0.6, "y", { bevel: 0.03, d: 0.13 }), paint, null, { mat: "gloss" }, false);
      side([[0.69, 0.92], [0.31, 1.465], [0.22, 1.45], [0.58, 0.92]]); side([[-1.25, 0.92], [-1.16, 1.4], [-0.98, 1.47], [-1.0, 0.92]]); side([[-0.24, 0.92], [-0.24, 1.47], [-0.16, 1.47], [-0.16, 0.92]]);
      fixed(gSlab(-0.205, -0.195, s * 0.772 - 0.004, s * 0.772 + 0.004, 0.36, 0.92, 0.3), "#0f6c70", { mat: "matte" }); fixed(gSlab(-0.36, -0.24, s * 0.775 - 0.008, s * 0.775 + 0.008, 0.8, 0.83, 0.3), "#c3cad1", { mat: "metal" });
      fixed(gBlob([0.56, s * 0.8, 0.97], 0.05, 0.035, 0.045, 6, 10), paint, { mat: "gloss" });
      fixed(gBlob([1.325, s * 0.52, 0.68], 0.045, 0.14, 0.07, 6, 12), "#fff6d8", { mat: "gloss" }); fixed(gSlab(-1.365, -1.345, s * 0.6 - 0.09, s * 0.6 + 0.09, 0.66, 0.84, 0.3), "#d3202a", { mat: "gloss" });
      wheel(ax, s * 0.675, az, 0.19); wheel(-ax, s * 0.675, az, 0.19);
    }
    fixed(gSlab(1.345, 1.365, -0.34, 0.34, 0.4, 0.52, 0.3), trim, { mat: "matte" }); fixed(gSlab(1.36, 1.37, -0.16, 0.16, 0.56, 0.63, 0.3), "#f4f1ea", { mat: "matte" }); fixed(gSlab(-1.37, -1.36, -0.16, 0.16, 0.5, 0.57, 0.3), "#f4f1ea", { mat: "matte" });
    fixed(gSlab(-1.2, 1.2, -0.72, 0.72, 0.2, 0.3, 0.4), trim, { mat: "matte" });
    kit.stance = { halfY: 0.77, xFront: ax, xRear: -ax, comX: 0.1, comZ: 0.55 }; B = [-1.36, 1.37, -0.8, 0.8, 1.53]; kit.tip = { roll: Math.PI / 2, pitch: Math.PI };
  } else if (id === "tuk") {
    const green = "#1f8a4c", yel = "#f4c20d", dark = "#22252a", canvas = "#2d3036";
    // the cab behind, the cowl in front, both pushed out from a side view
    const tub = gRound([[0.78, 0.3], [0.78, 0.5, 0.03], [-0.22, 0.5, 0.03], [-0.25, 0.72, 0.04], [-0.72, 0.72, 0.04], [-0.8, 1.06, 0.04], [-1.22, 1.06, 0.08], [-1.32, 0.9, 0.06], [-1.33, 0.36, 0.05], [-1.26, 0.3]], 3).concat(gArcPts(-1.0, 0.2, 0.27, 170, 10, 8));
    paintable(gExtrude(tub, -0.63, 0.63, "y", { bevel: 0.05, d: 0.13 }), green, null, { mat: "gloss" });
    paintable(gExtrude(gRound([[0.7, 0.32], [1.24, 0.3, 0.05], [1.32, 0.6, 0.12], [1.2, 0.88, 0.1], [1.02, 0.97, 0.05], [0.82, 0.97, 0.03], [0.76, 0.5]], 4), -0.36, 0.36, "y", { bevel: 0.13, d: 0.12 }), green, null, { mat: "gloss" });
    for (const s of [-1, 1]) fixed(gSlab(-1.29, 0.74, s * 0.634 - 0.005, s * 0.634 + 0.005, 0.4, 0.445, 0.3), yel, { mat: "gloss" });
    // roof, back and the corner posts
    const rp = []; for (let i = 0; i <= 12; i++) { const t = i / 12; rp.push([0.98 - 2.3 * t, 1.61 + 0.09 * Math.sin(t * Math.PI)]); } for (let i = 12; i >= 0; i--) { const t = i / 12; rp.push([0.98 - 2.3 * t, 1.55 + 0.085 * Math.sin(t * Math.PI)]); }
    paintable(gExtrude(rp, -0.66, 0.66, "y", { bevel: 0.035, d: 0.13, smooth: 60 }), yel, null, { mat: "satin" });
    paintable(gSlab(-1.33, -1.28, -0.62, 0.62, 1.04, 1.58, 0.16), canvas, null, { mat: "matte" }); fixed(gSlab(-1.336, -1.326, -0.3, 0.3, 1.2, 1.42, 0.3), "#8fa6b8", { mat: "gloss" });
    for (const s of [-1, 1]) { fixed(gSlab(-1.3, -0.8, s * 0.632 - 0.012, s * 0.632 + 0.012, 1.04, 1.58, 0.2), canvas, { mat: "matte" }, true); fixed(gLimb([[1.02, s * 0.33, 0.96], [0.9, s * 0.5, 1.58]], [0.02, 0.02], 6), dark, { mat: "satin" }); fixed(gLimb([[-0.25, s * 0.61, 0.72], [-0.2, s * 0.62, 1.58]], [0.018, 0.018], 6), dark, { mat: "satin" }); }
    fixed(gLimb([[0.9, -0.5, 1.56], [0.9, 0.5, 1.56]], [0.02, 0.02], 6), dark, { mat: "satin" });
    fixed({ P: [[1.02, -0.33, 0.97], [1.02, 0.33, 0.97], [0.9, 0.5, 1.56], [0.9, -0.5, 1.56]], N: [[0.98, 0, 0.2], [0.98, 0, 0.2], [0.98, 0, 0.2], [0.98, 0, 0.2]], I: [0, 1, 2, 0, 2, 3] }, "#9fd0ea", { opacity: 0.32, mat: "glass" });
    tests.push((x, y, z) => z > 0.96 && z < 1.58 && Math.abs(y) < 0.5 && Math.abs(x - (1.02 - (z - 0.96) * 0.19)) < 0.07);
    // seats, handlebar, lamp, wheels
    fixed(gSlab(-0.78, -0.3, -0.56, 0.56, 0.72, 0.8, 0.3), "#7a3b2a", { mat: "matte" }); fixed(gSlab(-0.84, -0.76, -0.56, 0.56, 0.8, 1.2, 0.3), "#7a3b2a", { mat: "matte" }); fixed(gSlab(0.2, 0.5, -0.2, 0.2, 0.5, 0.72, 0.3), "#7a3b2a", { mat: "matte" });
    fixed(gLimb([[0.86, -0.28, 1.04], [0.92, 0, 1.0], [0.86, 0.28, 1.04]], [0.014, 0.014, 0.014], 6), dark, { mat: "satin" });
    fixed(gBlob([1.3, 0, 0.74], 0.04, 0.085, 0.085, 6, 12), "#fff6d8", { mat: "gloss" }); fixed(gBlob([1.285, 0, 0.74], 0.05, 0.1, 0.1, 6, 12), "#c3cad1", { mat: "metal" });
    fixed(gExtrude(gArcPts(1.0, 0.2, 0.25, 20, 165, 10).concat(gArcPts(1.0, 0.2, 0.225, 165, 20, 10)), -0.075, 0.075, "y", { d: 0.2, smooth: 60 }), green, { mat: "gloss" });
    wheel(1.0, 0, 0.2, 0.1); wheel(-1.0, -0.56, 0.2, 0.11); wheel(-1.0, 0.56, 0.2, 0.11);
    kit.stance = { halfY: 0.36, xFront: 1.0, xRear: -1.0, comX: -0.3, comZ: 0.6 }; B = [-1.34, 1.33, -0.66, 0.66, 1.7];   // three wheels: the line it tips about runs from the front wheel to a back one, 0.36 m from its centre of mass
  } else if (id === "bike") {
    // built upright, then leant ten degrees onto its side stand
    const red = "#c8102e", dark = "#26282d", blk = "#141518", th = (10 * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th), unlean = (x, y, z) => [x, y * cs + z * sn, -y * sn + z * cs];
    move = (p) => [p[0], p[1] * cs - p[2] * sn, p[1] * sn + p[2] * cs];
    const fw = 0.72, rw = -0.7, R = 0.3;
    wheel(fw, 0, R, 0.11, { rim: 0.7, rimCol: "#2b2d32", gapCol: "#0e0f11" }); wheel(rw, 0, R, 0.16, { rim: 0.7, rimCol: "#2b2d32", gapCol: "#0e0f11" });
    for (const s of [-1, 1]) fixed(gLathe([[0.05, s * 0.062], [0.15, s * 0.062], [0.15, s * 0.068], [0.05, s * 0.068]], fw, R, 20), "#c9d0d6", { mat: "metal" });
    // engine: crankcase and a bank of cylinders leaning forward
    paintable(gExtrude(gRound([[-0.22, 0.3, 0.04], [0.26, 0.28, 0.05], [0.34, 0.42, 0.03], [0.4, 0.7, 0.03], [0.18, 0.76, 0.03], [0.08, 0.56], [-0.2, 0.58, 0.04]], 3), -0.19, 0.19, "y", { bevel: 0.03, d: 0.14 }), dark, null, { mat: "iron" });
    fixed(gLathe([[0.001, 0.2], [0.09, 0.2], [0.1, 0.19], [0.1, 0.17]], -0.02, 0.4, 16), "#8f979f", { mat: "metal" });
    fixed(gSlab(0.4, 0.44, -0.17, 0.17, 0.4, 0.74, 0.3), blk, { mat: "matte" });
    // tank, seat, tail
    paintable(gExtrude(gRound([[0.44, 0.84, 0.05], [0.4, 0.97, 0.06], [0.2, 1.02, 0.1], [-0.04, 0.99, 0.08], [-0.14, 0.9, 0.05], [-0.14, 0.8, 0.03], [0.14, 0.76, 0.06]], 5), -0.165, 0.165, "y", { bevel: 0.07, d: 0.12 }), red, null, { mat: "gloss" });
    fixed(gExtrude(gRound([[-0.14, 0.8], [-0.14, 0.9, 0.03], [-0.42, 0.87, 0.06], [-0.6, 0.93, 0.03], [-0.7, 0.92, 0.03], [-0.62, 0.84, 0.03], [-0.3, 0.79, 0.04]], 3), -0.13, 0.13, "y", { bevel: 0.04, d: 0.14 }), blk, { mat: "matte" });
    fixed(gExtrude(gRound([[-0.3, 0.78], [-0.62, 0.83, 0.02], [-0.74, 0.9, 0.02], [-0.76, 0.86], [-0.6, 0.76, 0.04], [-0.3, 0.72]], 3), -0.1, 0.1, "y", { bevel: 0.03, d: 0.14 }), red, { mat: "gloss" });
    fixed(gSlab(-0.78, -0.755, -0.06, 0.06, 0.84, 0.88, 0.3), "#d3202a", { mat: "gloss" });
    // frame, swingarm, forks, bars, lamp
    for (const s of [-1, 1]) { fixed(gLimb([[0.5, s * 0.07, 0.98], [0.1, s * 0.15, 0.74], [-0.14, s * 0.15, 0.74], [-0.22, s * 0.14, 0.42]], [0.024, 0.024, 0.024, 0.024], 6), dark, { mat: "satin" }); fixed(gLimb([[-0.14, s * 0.15, 0.74], [-0.56, s * 0.1, 0.84]], [0.018, 0.016], 6), dark, { mat: "satin" });
      fixed(gLimb([[-0.2, s * 0.13, 0.42], [rw, s * 0.125, R]], [0.034, 0.028], 6), "#aab2ba", { mat: "metal" });
      fixed(gLimb([[fw, s * 0.095, R], [0.6, s * 0.095, 0.66]], [0.03, 0.03], 8), "#3a3d43", { mat: "metal" }); fixed(gLimb([[0.6, s * 0.095, 0.66], [0.5, s * 0.095, 1.04]], [0.024, 0.024], 8), "#c9a24a", { mat: "metal" });
      fixed(gLimb([[0.5, s * 0.06, 1.05], [0.47, s * 0.3, 1.09], [0.43, s * 0.36, 1.07]], [0.013, 0.013, 0.015], 6), blk, { mat: "satin" }); }
    fixed(gSlab(0.46, 0.54, -0.12, 0.12, 1.02, 1.06, 0.3), "#3a3d43", { mat: "metal" });
    fixed(gLathe([[0.001, 0], [0.095, 0], [0.105, 0.03], [0.105, 0.1], [0.06, 0.15], [0.001, 0.16]].map((p) => [p[0], p[1]]), 0, 0, 18), "#fff6d8", { mat: "gloss" });
    { const g = extra[extra.length - 1].g, v = g.P.length / 18; g.vcol = g.P.map((_, k) => (Math.floor(k / 18) < 2 ? "#fff6d8" : blk)); extra[extra.length - 1].o.vcol = g.vcol; const cx = 0.69, cz = 0.93; for (let k = 0; k < g.P.length; k++) { const q = unlean(g.P[k][0], g.P[k][1], g.P[k][2]), n = unlean(g.N[k][0], g.N[k][1], g.N[k][2]); g.P[k] = move([cx - q[1], q[0], cz + q[2]]); g.N[k] = move([-n[1], n[0], n[2]]); } }   // a round lamp, turned to face forward
    fixed(gExtrude(gArcPts(fw, R, 0.335, 25, 115, 8).concat(gArcPts(fw, R, 0.315, 115, 25, 8)), -0.065, 0.065, "y", { d: 0.2, smooth: 60 }), blk, { mat: "satin" });
    // four pipes into one: an inline four
    for (let k = 0; k < 4; k++) { const y = (k - 1.5) * 0.085; fixed(gLimb([[0.38, y, 0.66], [0.47, y, 0.52], [0.42, y * 0.8, 0.3], [0.14, y * 0.4 + 0.07, 0.2], [-0.16, 0.12, 0.2]], [0.018, 0.018, 0.018, 0.018, 0.018], 6), "#b9b3a6", { mat: "metal" }); }
    fixed(gLimb([[-0.16, 0.14, 0.2], [-0.3, 0.17, 0.24], [-0.52, 0.19, 0.33]], [0.03, 0.055, 0.06], 12), "#33363b", { mat: "metal" });
    fixed(gLimb([[-0.04, -0.13, 0.3], [-0.12, -0.36, 0.064]], [0.012, 0.012], 6), blk, { mat: "satin" });
    move = null;
    const upright = [(x, y, z) => Math.abs(y) < 0.1 && ((x - fw) * (x - fw) + (z - R) * (z - R) < R * R || (x - rw) * (x - rw) + (z - R) * (z - R) < R * R), (x, y, z) => x > -0.72 && x < 0.62 && Math.abs(y) < 0.2 && z > 0.26 && z < 1.02, (x, y, z) => x > 0.4 && x < 0.52 && Math.abs(y) < 0.37 && z > 1.0 && z < 1.1];
    tests.push((x, y, z) => { const q = unlean(x, y, z); return upright.some((t) => t(q[0], q[1], q[2])); });
    kit.stance = { halfY: 0.21, xFront: fw, xRear: rw, comX: 0, comZ: 0.5 }; B = [-1.0, 1.02, -0.62, 0.3, 1.12];   // 0.21 m: from its centre of mass to the line between the stand and a tyre
  } else if (id === "bin") {
    const green = "#236b43", lid = "#f2c21a", dk = "#184a2f";
    paintable(gBodyZ([[0.1, 0.25, 0.2], [0.5, 0.3, 0.245], [0.93, 0.34, 0.28]], 14, 36, 8, 0.02), green, null, { mat: "plastic" });
    paintable(gBodyZ([[0.9, 0.355, 0.295], [0.97, 0.362, 0.3]], 3, 36, 9, 0.02), green, null, { mat: "plastic" });   // the rim
    paintable(gExtrude(gRound([[0.44, 0.955], [0.45, 0.99, 0.02], [0.2, 1.045, 0.06], [-0.3, 1.045, 0.04], [-0.37, 1.0, 0.02], [-0.37, 0.97]], 3), -0.315, 0.315, "y", { bevel: 0.03, d: 0.13 }), lid, null, { mat: "plastic" });
    fixed(gLimb([[-0.39, -0.24, 0.99], [-0.39, 0.24, 0.99]], [0.022, 0.022], 8), dk, { mat: "plastic" });
    for (const s of [-1, 1]) { fixed(gLimb([[-0.36, s * 0.2, 0.93], [-0.45, s * 0.2, 0.95], [-0.45, s * 0.2, 0.98]], [0.016, 0.016, 0.016], 6), dk, { mat: "plastic" }); fixed(gSlab(-0.2, -0.17, s * 0.262, s * 0.262 + s * 0.012, 0.2, 0.86, 0.3), dk, { mat: "plastic" }); fixed(gSlab(0.1, 0.13, s * 0.27, s * 0.27 + s * 0.012, 0.2, 0.86, 0.3), dk, { mat: "plastic" }); wheel(-0.3, s * 0.265, 0.1, 0.05, { rim: 0.5, rimCol: "#4a4f55", gapCol: "#4a4f55", hubCol: "#6a7078" }); }
    fixed(gLimb([[-0.45, -0.22, 0.98], [-0.45, 0.22, 0.98]], [0.016, 0.016], 8), dk, { mat: "plastic" }); fixed(gLimb([[-0.3, -0.26, 0.1], [-0.3, 0.26, 0.1]], [0.012, 0.012], 6), "#6a7078", { mat: "metal" });
    fixed(gSlab(0.345, 0.352, -0.13, 0.13, 0.62, 0.8, 0.3), "#2f8456", { mat: "plastic" });
    kit.stance = { halfY: 0.27, xFront: 0.27, xRear: -0.38, comX: 0, comZ: 0.5 }; B = [-0.46, 0.45, -0.32, 0.32, 1.05];
  } else if (id === "dunny") {
    const blue = "#2f7fc4", lt = "#58a2de", dk = "#215f96", wht = "#eef2f4";
    paintable(gSlab(-0.58, 0.58, -0.555, 0.555, 0.08, 2.14, 0.18), blue, null, { mat: "plastic" });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) fixed(gSlab(sx * 0.6 - 0.035, sx * 0.6 + 0.035, sy * 0.575 - 0.035, sy * 0.575 + 0.035, 0.06, 2.16, 0.4), dk, { mat: "plastic" });
    const arch = []; for (let i = 0; i <= 10; i++) { const t = i / 10; arch.push([-0.63 + 1.26 * t, 2.14 + 0.13 * Math.sin(t * Math.PI)]); } arch.push([0.63, 2.1], [-0.63, 2.1]);
    paintable(gExtrude(arch.map((p) => [p[0], p[1]]), -0.66, 0.66, "x", { bevel: 0.02, d: 0.16, smooth: 60 }), wht, null, { mat: "plastic" });
    fixed(gSlab(0.58, 0.6, -0.4, 0.4, 0.12, 2.02, 0.3), lt, { mat: "plastic" });
    for (const z of [0.4, 1.7]) fixed(gSlab(0.6, 0.625, -0.44, -0.38, z, z + 0.14, 0.3), "#3a3f45", { mat: "metal" });
    fixed(gSlab(0.6, 0.63, 0.24, 0.31, 1.0, 1.2, 0.3), "#dfe5ea", { mat: "metal" });
    fixed(gLathe([[0.001, 0.602], [0.05, 0.602], [0.05, 0.612], [0.001, 0.612]], 0, 0, 14), "#3fbf5a", { mat: "gloss" });
    { const g = extra[extra.length - 1].g; for (let k = 0; k < g.P.length; k++) { const p = g.P[k], n = g.N[k]; g.P[k] = [p[1], 0.275 + p[0], 1.34 + p[2]]; g.N[k] = [n[1], n[0], n[2]]; } }   // the vacant sign
    for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) fixed(gSlab(-0.34, 0.34, s * 0.557, s * 0.557 + s * 0.004, 1.78 + k * 0.06, 1.81 + k * 0.06, 0.4), "#16324a", { mat: "matte" }); fixed(gSlab(-0.66, 0.66, s * 0.4 - 0.07, s * 0.4 + 0.07, 0, 0.08, 0.4), "#3b3f45", { mat: "matte" }, true); }
    fixed(gLimb([[-0.46, 0.42, 1.9], [-0.46, 0.42, 2.52]], [0.04, 0.04], 10), wht, { mat: "plastic" }); fixed(gLimb([[-0.46, 0.42, 2.5], [-0.46, 0.42, 2.56]], [0.055, 0.055], 10), wht, { mat: "plastic" });
    tests.push((x, y, z) => Math.abs(x) < 0.63 && Math.abs(y) < 0.61 && z < 2.26);
    kit.stance = { halfY: 0.575, xFront: 0.6, xRear: -0.6, comX: 0, comZ: 1.0 }; B = [-0.64, 0.64, -0.61, 0.61, 2.27];
  } else if (id === "ply") {
    const g = gSlab(-0.009, 0.009, -1.2, 1.2, 0.09, 1.29, 0.12), face = "#dcb988";
    paintable(g, face, g.P.map((p, i) => (Math.abs(g.N[i][0]) < 0.5 ? (Math.floor((p[0] + 0.009) / 0.0036) % 2 ? "#8a6a43" : "#e3c79c") : (Math.sin(p[1] * 9 + Math.sin(p[2] * 3.1) * 2.2) > 0.72 ? "#cda671" : face))), { mat: "matte" }, false);
    tests.push((x, y, z) => Math.abs(x) < 0.04 && Math.abs(y) < 1.2 && z > 0.09 && z < 1.29);
    for (const s of [-1, 1]) { fixed(gExtrude([[-0.24, 0], [0.24, 0], [0.24, 0.05], [0.05, 0.16], [0.012, 0.16], [0.012, 0.09], [-0.012, 0.09], [-0.012, 0.16], [-0.05, 0.16], [-0.24, 0.05]], s * 0.85 - 0.05, s * 0.85 + 0.05, "y", { bevel: 0.006, d: 0.3 }), "#b98e56", { mat: "matte" }, true); }
    kit.stance = { halfY: 0.9, xFront: 0.24, xRear: -0.24, comX: 0, comZ: 0.62 }; B = [-0.24, 0.24, -1.2, 1.2, 1.29];
  } else if (id === "duck") {
    const yel = "#ffd21f", org = "#f47b20";
    paintable(gBlob([0, 0, 0.5], 0.74, 0.54, 0.48, 26, 32, (p) => { const t = Math.max(0, (-p[0] - 0.2) / 0.54), u = Math.max(0, (p[0] - 0.1) / 0.64); return [p[0] - 0.06 * t * t, p[1] * (1 - 0.45 * t * t) * (1 - 0.12 * u * u), Math.max(0.03, p[2] + 0.42 * t * t * t + 0.05 * u)]; }), yel, null, { mat: "gloss" });
    paintable(gBlob([0.36, 0, 1.1], 0.35, 0.35, 0.34, 18, 26), yel, null, { mat: "gloss" });
    paintable(gBlob([0.72, 0, 1.045], 0.2, 0.16, 0.055, 10, 16, (p) => [p[0], p[1] * (1 + 0.25 * Math.max(0, (p[0] - 0.72) / 0.2)), p[2] + 0.03 * Math.max(0, (p[0] - 0.7) / 0.2)]), org, null, { mat: "gloss" });
    fixed(gBlob([0.68, 0, 0.995], 0.15, 0.12, 0.035, 8, 14), "#e06a12", { mat: "gloss" });
    for (const s of [-1, 1]) { fixed(gBlob([-0.08, s * 0.5, 0.58], 0.36, 0.1, 0.2, 12, 14, (p) => [p[0], p[1], p[2] + 0.12 * Math.max(0, (-p[0] - 0.1) / 0.34)]), "#f6c20c", { mat: "gloss" }); fixed(gBlob([0.61, s * 0.2, 1.22], 0.05, 0.045, 0.06, 8, 12), "#101013", { mat: "gloss" }); fixed(gBlob([0.645, s * 0.21, 1.245], 0.016, 0.016, 0.02, 5, 8), "#ffffff", { mat: "gloss" }); }
    kit.stance = { halfY: 0.4, xFront: 0.5, xRear: -0.5, comX: 0, comZ: 0.5 }; B = [-0.8, 0.94, -0.6, 0.6, 1.45];
  } else if (id === "drop") {
    const th = (c) => 0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c; let tm = 0; for (let c = 0; c <= 1; c += 0.01) tm = Math.max(tm, th(c));
    const rad = (x) => { const c = Math.min(1, Math.max(0, (1.3 - x) / 2.6)); return (0.4 * Math.max(0, th(c))) / tm; }, zc = 0.78, xu = (u) => 1.3 - 2.6 * (u * u * (3 - 2 * u) * 0.5 + u * 0.5);
    const g = gGrid(46, 32, (i, j) => { const x = xu(i / 45), r = rad(x), a = (j / 32) * Math.PI * 2; return [x, r * Math.cos(a), zc + r * Math.sin(a)]; }, true, (i) => [xu(i / 45), 0, zc]);
    g.inside = (x, y, z) => { if (x < -1.3 || x > 1.3) return false; const r = rad(x); return y * y + (z - zc) * (z - zc) < r * r; };
    paintable(g, "#cfd6dc", null, { mat: "chrome" });
    for (const sx of [-0.35, 0.75]) { const r = rad(sx), top = zc - r * 0.72, cr = []; for (let i = 0; i <= 8; i++) { const a = ((-136 + 92 * (i / 8)) * Math.PI) / 180; cr.push([(r + 0.012) * Math.cos(a), zc + (r + 0.012) * Math.sin(a)]); } fixed(gExtrude([[-0.3, 0], [0.3, 0], [0.3, 0.05], [0.12, 0.05]].concat([[cr[8][0], top]], cr.slice().reverse(), [[cr[0][0], top], [-0.12, 0.05], [-0.3, 0.05]]), sx - 0.04, sx + 0.04, "x", { bevel: 0.008, d: 0.3 }), "#4a5058", { mat: "steel" }, true); }
    kit.stance = { halfY: 0.3, xFront: 0.79, xRear: -0.39, comX: 0.25, comZ: zc }; B = [-1.3, 1.3, -0.4, 0.4, zc + 0.4];
  }
  kit.bounds = B; kit.top = B[4]; kit.mid = [(B[0] + B[1]) / 2, (B[2] + B[3]) / 2, B[4] / 2]; kit.rad = Math.hypot(B[1] - B[0], B[3] - B[2], B[4]) / 2 + 0.2;
  kit.hull = []; for (const x of [B[0], B[1]]) for (const y of [B[2], B[3]]) for (const z of [0, B[4]]) kit.hull.push([x, y, z]);
  const luts = {};
  kit.parts = (paint, k, ramp) => {
    const out = [], pk = paint ? Math.round((k || 0) * 20) / 20 : 0;
    // a guest keeps its own colours where the air is doing nothing much, and is tinted blue or red only as far as the air pulls or pushes
    const lut = (base, kk) => { const key = base + kk.toFixed(2); return luts[key] || (luts[key] = ramp.map((c, i) => { const cp = -1.5 + (2.5 * i) / 63; return gMix(base, cp < 0 ? "#2a6fe0" : "#e0382c", kk * 0.85 * Math.pow(Math.min(1, Math.abs(cp) / 1.3), 0.9)); })); };
    for (const s of skin) out.push(Object.assign({ mesh: s.meshU || (s.meshU = s.g.P.map(S)), idx: s.g.I, norm: s.g.N, col: s.col, vcol: pk > 0 ? s.g.P.map((p, i) => { const b = s.vcol ? s.vcol[i] : s.col, l = paint(p, s.g.N[i]); return l < 0 ? b : lut(b, pk)[l]; }) : s.vcol || undefined }, s.o));
    for (const e of extra) out.push(Object.assign({ mesh: e.meshU || (e.meshU = e.g.P.map(S)), idx: e.g.I, norm: e.g.N, col: e.col }, e.o));
    return out;
  };
  kit.solid = (x, y, z) => { if (z < 0) return false; for (const t of tests) if (t(x, y, z)) return true; return false; };
  kit.hatSolid = () => false;
  return kit;
}

// ===================== the wind tunnel: set-up =====================
// The tunnel is worked in metres: x down the tunnel from the inlet, y across, z up. U stage units to the metre.
const U = 16, CELL = 0.12, NX = 62, NY = 30, NZ = 25, LX = NX * CELL, LY = NY * CELL, LZ = NZ * CELL, OX = 3.6, CX = 2.7, NET = LX - 0.45;
const ST = (p) => [(p[0] - OX) * U, p[1] * U, p[2] * U];
const TXT = D.TXT, VMAX = 1200;
const lb = makeLBM(NX, NY, NZ);
const kits = {}, outs = {};
const kitOf = (pose) => kits[pose] || (kits[pose] = GUESTS[pose] ? guestKit(pose, U) : gertieKit(pose, U));
const midOf = (kit) => kit.mid || (kit.ball ? kit.ball.c : [0.25, 0, 0.9 + (G_POSE[kit.pose].dz || 0)]), radOf = (kit) => kit.rad || (kit.ball ? 0.8 : 1.75);
const outOf = (pose, hat) => { const k = pose + (hat ? "h" : ""); return outs[k] || (outs[k] = outlineTable(kitOf(pose), hat)); };
// what the tunnel is doing. v is what the dial asks for (km/h), vNow what the fan has got to
const S = { v: 30, vNow: 30, yaw: 90, pose: "stand", hat: "on", post: false, smoke: true, paint: true, wake: true, phase: "up", tipA: 0, tipW: 0, tipKind: "roll", slide: 0, slideV: 0, hover: 0, vTip: 0, hats: 0, t: 0, flew: false, handSaid: false, crisisSaid: false };
try { S.hats = +(localStorage.getItem("gertie-hats") || 0) || 0; } catch (e) { S.hats = 0; }
const saveHats = () => { try { localStorage.setItem("gertie-hats", String(S.hats)); } catch (e) { /* private window: the count just does not carry over */ } };
const fmtN = (n) => { const s = String(Math.round(n)); let out = ""; for (let i = 0; i < s.length; i++) { if (i && (s.length - i) % 3 === 0) out += ","; out += s[i]; } return out; };
const cfgNow = (hat) => { const kit = kitOf(S.pose), down = S.phase === "down" && !kit.ball && !kit.guest; if (kit.guest) return { pose: S.pose, yaw: S.yaw, hat: "none", out: outOf(S.pose, false), stance: kit.stance, mass: kit.mass, cd: kit.cd, cla: kit.cla }; return { pose: down ? "lie" : S.pose, yaw: S.yaw, hat: hat || S.hat, out: outOf(down ? "lie" : S.pose, false), stance: kitOf(down ? "lie" : S.pose).stance, ball: kit.ball }; };
let marks = null;
const marksNow = () => marks || (marks = tunnelMarks(Object.assign(cfgNow(S.hat === "none" ? "none" : "on"), { pose: S.pose, out: outOf(S.pose, false), stance: kitOf(S.pose).stance }), VMAX / 3.6));

// ---- where she is: a turn on the turntable, then (if she has gone over) a turn about her downwind feet, a slide to the net, or a rise up the post ----
const rodrigues = (a, t) => { const c = Math.cos(t), s = Math.sin(t), k = 1 - c, x = a[0], y = a[1], z = a[2]; return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k]; };
const mul3 = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
const app3 = (R, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
function bodyXf() {
  const kit = kitOf(S.pose), ph = Math.PI - (S.yaw * Math.PI) / 180, c = Math.cos(ph), s = Math.sin(ph), st = kit.stance;
  let R = [c, -s, 0, s, c, 0, 0, 0, 1], t = [CX, 0, S.hover];
  if (kit.ball) { if (S.tipA > 0) { const roll = S.tipA, R2 = kit.ball.R; R = mul3(rodrigues([0, 1, 0], roll), R); const zc = kit.ball.c[2], drop = Math.min(0.07, roll * R2 * 0.25), cw = [CX + roll * R2, 0, zc - drop], rc = app3(R, [0, 0, zc]); t = [cw[0] - rc[0], cw[1] - rc[1], cw[2] - rc[2]]; } return { R, t }; }
  const tipA = S.tipA > 0 ? S.tipA : S.rock || 0;
  if (tipA > 0) {
    let ax, pv;
    if (S.tipKind === "roll") { ax = [c, s, 0]; pv = [0, (-s > 0 ? 1 : -1) * st.halfY, 0]; } else { ax = [-s, c, 0]; pv = [c > 0 ? st.xFront : st.xRear, 0, 0]; }
    if (ax[1] < 0) ax = [-ax[0], -ax[1], 0];
    const P = app3(R, pv); P[0] += t[0]; P[1] += t[1];
    const Q = rodrigues(ax, tipA), R1 = mul3(Q, R), d = app3(Q, [t[0] - P[0], t[1] - P[1], t[2] - P[2]]);
    R = R1; t = [d[0] + P[0] + S.slide, d[1] + P[1], d[2] + P[2]];
    let lo = 0; for (const h of kit.hull) { const w = app3(R, h); if (w[2] + t[2] < lo) lo = w[2] + t[2]; }
    t[2] -= lo;
  }
  return { R, t };
}
const toWorld = (X, p) => { const w = app3(X.R, p); return [w[0] + X.t[0], w[1] + X.t[1], w[2] + X.t[2]]; };
const stageM = (X) => { const R = X.R, t = ST(X.t); return [R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8], t[0], t[1], t[2]]; };
// the furthest downstream any part of her has got
const reachX = (X) => { const kit = kitOf(S.pose); if (kit.ball) return toWorld(X, kit.ball.c)[0] + kit.ball.R; let hi = -9; for (const h of kit.hull) hi = Math.max(hi, toWorld(X, h)[0]); return hi; };

// ===================== the wind tunnel: the building =====================
const PALT = lightTheme
  ? { floor: "#c9cdd0", floor2: "#b9bec2", table: "#d9dcde", tick: "#7f878e", steel: "#9aa3aa", dark: "#5d666e", glass: "#9fc4dd", net: "#59626a", fan: "#6a747c", smoke: "#2f3a47", wake: "#5b3fb5", pipe: "#aeb6bc" }
  : { floor: "#30343b", floor2: "#262a30", table: "#3c414a", tick: "#8a94a0", steel: "#5b636d", dark: "#1f2227", glass: "#7fb6e0", net: "#8f99a4", fan: "#6d7783", smoke: "#eaf2f8", wake: "#8f7bff", pipe: "#7f8893" };
const bx = (x0, x1, y0, y1, z0, z1, col, o) => { const a = ST([x0, y0, z0]), b = ST([x1, y1, z1]); return box(a[0], b[0], a[1], b[1], a[2], b[2], col, o); };
function buildingParts() {
  const p = [], hy = LY / 2, T = 0.05;
  p.push(bx(-1.15, LX + 1.05, -hy - 0.3, hy + 0.3, -0.16, 0, PALT.floor2, { mat: "concrete" }));
  p.push(bx(0, LX, -hy, hy, 0, 0.006, PALT.floor, { mat: "satin" }));
  // the frame of the working section, with glass down both sides
  for (const x of [0, LX - T]) for (const y of [-hy, hy - T]) p.push(bx(x, x + T, y, y + T, 0, LZ, PALT.steel, { mat: "steel" }));
  for (const y of [-hy, hy - T]) p.push(bx(0, LX, y, y + T, LZ, LZ + T, PALT.steel, { mat: "steel" }));
  for (const x of [0, LX - T]) p.push(bx(x, x + T, -hy, hy, LZ, LZ + T, PALT.steel, { mat: "steel" }));
  for (const y of [-hy + 0.02, hy - 0.02]) p.push(bx(T, LX - T, y - 0.004, y + 0.004, 0.006, LZ, PALT.glass, { opacity: 0.055, mat: "glass" }));
  // the mouth: a flare that gathers the air, and a honeycomb that straightens it
  const fl = 0.28, x0 = -0.5, q = (x, y, z) => ST([x, y, z]);
  p.push(tris([[q(0, -hy, 0), q(x0, -hy - fl, 0), q(x0, -hy - fl, LZ + fl)], [q(0, -hy, 0), q(x0, -hy - fl, LZ + fl), q(0, -hy, LZ)], [q(0, hy, 0), q(x0, hy + fl, LZ + fl), q(x0, hy + fl, 0)], [q(0, hy, 0), q(0, hy, LZ), q(x0, hy + fl, LZ + fl)], [q(0, -hy, LZ), q(x0, -hy - fl, LZ + fl), q(x0, hy + fl, LZ + fl)], [q(0, -hy, LZ), q(x0, hy + fl, LZ + fl), q(0, hy, LZ)]], PALT.steel, { mat: "steel" }));
  for (let y = -hy + 0.2; y < hy - 0.05; y += 0.2) p.push(bx(-0.05, 0, y - 0.006, y + 0.006, 0, LZ, PALT.net, { mat: "matte", opacity: 0.3 }));
  for (let z = 0.2; z < LZ - 0.05; z += 0.2) p.push(bx(-0.05, 0, -hy, hy, z - 0.006, z + 0.006, PALT.net, { mat: "matte", opacity: 0.3 }));
  // the catch net: mesh 300 mm. It stops cows. It does not stop hats.
  for (let y = -hy + 0.3; y < hy - 0.05; y += 0.3) p.push(bx(NET, NET + 0.012, y - 0.006, y + 0.006, 0, LZ, PALT.net, { mat: "matte" }));
  for (let z = 0.3; z < LZ - 0.05; z += 0.3) p.push(bx(NET, NET + 0.012, -hy, hy, z - 0.006, z + 0.006, PALT.net, { mat: "matte" }));
  // the fan housing
  const c = ST([LX + 0.55, 0, 1.5]), ro = 1.5 * U, ri = 1.38 * U;
  p.push(lathe([[ri, -0.42 * U], [ro, -0.42 * U], [ro, 0.42 * U], [ri, 0.42 * U], [ri, -0.42 * U]], PALT.steel, { c, axis: "x", seg: 40, mat: "steel", closed: true }));
  p.push(bx(LX + 0.2, LX + 0.9, -0.5, 0.5, 0, 0.1, PALT.dark, { mat: "matte" }));
  return p;
}
function fanParts() { // about its own middle, facing along x
  const p = [lathe([[0, -0.3 * U], [0.2 * U, -0.22 * U], [0.24 * U, 0.1 * U], [0.24 * U, 0.3 * U], [0, 0.3 * U]], PALT.dark, { axis: "x", seg: 20, mat: "satin" })];
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r0 = 0.22 * U, r1 = 1.32 * U, w0 = 0.2 * U, w1 = 0.34 * U, t = 0.16 * U; const P = (r, w, x) => [x, ca * r - sa * w, sa * r + ca * w]; p.push(tris([[P(r0, -w0, -t), P(r1, -w1, -t * 0.4), P(r1, w1, t * 0.4)], [P(r0, -w0, -t), P(r1, w1, t * 0.4), P(r0, w0, t)]], PALT.fan, { mat: "metal" })); }
  return p;
}
function tableParts() { // the turntable she stands on: about its own middle
  const R = 1.55 * U, p = [cyl(0, 0, R, 0.006 * U, 0.02 * U, PALT.table, 56, { mat: "satin" })];
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, long = k % 6 === 0, r0 = R - (long ? 0.3 : 0.16) * U, w = (long ? 0.02 : 0.012) * U, ca = Math.cos(a), sa = Math.sin(a), z = 0.0215 * U, P = (r, s) => [ca * r - sa * s, sa * r + ca * s, z]; p.push(tris([[P(r0, -w), P(R - 0.04 * U, -w), P(R - 0.04 * U, w)], [P(r0, -w), P(R - 0.04 * U, w), P(r0, w)]], PALT.tick, { mat: "matte" })); }
  const a = [-(R - 0.5 * U), 0, 0.0215 * U]; p.push(tris([[[a[0] - 0.22 * U, 0, a[2]], [a[0] + 0.1 * U, -0.09 * U, a[2]], [a[0] + 0.1 * U, 0.09 * U, a[2]]]], PALT.tick, { mat: "matte" }));   // an arrow that says which way she faces
  return p;
}
// the smoke rake: one pipe up the middle and one across at flank height, a nozzle for every thread of smoke
const NOZ = [];
for (let k = 0; k < 9; k++) NOZ.push([0.16, 0, 0.2 + k * 0.245]);
for (const y of [-1.35, -1.05, -0.78, -0.52, -0.26, 0.26, 0.52, 0.78, 1.05, 1.35]) NOZ.push([0.16, y, 0.98]);
function rakeParts() {
  const p = [cyl(ST([0.1, 0, 0])[0], 0, 0.022 * U, 0, LZ * U, PALT.pipe, 10, { mat: "metal" })];
  p.push(tube([ST([0.1, -LY / 2, 0.98]), ST([0.1, LY / 2, 0.98])], 0.02 * U, PALT.pipe, { seg: 8, mat: "metal" }));
  for (const n of NOZ) p.push(tube([ST([0.1, n[1], n[2]]), ST([0.17, n[1], n[2]])], 0.014 * U, PALT.pipe, { seg: 6, mat: "metal" }));
  return p;
}
const postParts = () => [cyl(ST([CX, 0, 0])[0], 0, 0.035 * U, 0, LZ * U, "#c9d2da", 16, { mat: "chrome" }), cyl(ST([CX, 0, 0])[0], 0, 0.12 * U, 0, 0.05 * U, PALT.steel, 20, { mat: "steel" }), cyl(ST([CX, 0, 0])[0], 0, 0.12 * U, (LZ - 0.05) * U, LZ * U, PALT.steel, 20, { mat: "steel" })];
const ringParts = () => [lathe([[0.26 * U, 0], [0.34 * U, 0], [0.34 * U, 0.05 * U], [0.31 * U, 0.075 * U], [0.27 * U, 0.075 * U], [0.26 * U, 0]], PALT.steel, { c: ST([CX, 0, 0.02]), axis: "z", seg: 32, mat: "steel", closed: true })];

// ===================== the wind tunnel: the air =====================
// Everything drawn about the air comes out of the solver: the smoke is carried by its velocities, the colours on her hide
// are its pressures, the haze behind her is where its air has slowed, and her tail is pushed by the air it finds there.
let voxDirty = true, voxAt = 0, uEff = 0, stepMs = 5, stepsPer = 2, frameNo = 0;
const w2c = (w, o) => { o[0] = w[0] / CELL; o[1] = (w[1] + LY / 2) / CELL; o[2] = w[2] / CELL; return o; };
function voxelise() {
  const kit = kitOf(S.pose), X = bodyXf(), R = X.R, t = X.t, hat = S.hat === "on", mid = toWorld(X, midOf(kit)), rr = radOf(kit);
  lb.setSolid((i, j, k) => {
    const wx = (i + 0.5) * CELL, wy = -LY / 2 + (j + 0.5) * CELL, wz = (k + 0.5) * CELL, ax = wx - mid[0], ay = wy - mid[1], az = wz - mid[2];
    if (ax * ax + ay * ay + az * az > rr * rr) return false;
    const dx = wx - t[0], dy = wy - t[1], dz = wz - t[2], x = R[0] * dx + R[3] * dy + R[6] * dz, y = R[1] * dx + R[4] * dy + R[7] * dz, z = R[2] * dx + R[5] * dy + R[8] * dz;
    return kit.solid(x, y, z, 0.035) || (hat && kit.hatSolid(x, y, z));
  });
  voxDirty = false; voxAt = frameNo;
}
// how fast the toy air moves for a given dial speed: slow enough to watch at a breeze, as fast as the method allows in a gale
const latticeU = (kmh) => (kmh < 0.5 ? 0 : 0.035 + 0.095 * Math.sqrt(Math.min(1, kmh / VMAX)));

// ---- smoke: a thread from each nozzle, made of beads let go one after another and carried along by the air ----
// How fast the smoke and dust cross the screen: slowed down so that you can follow it, but always quicker for more wind.
// In cells per sixtieth of a second: a breeze drifts, a gale streaks, and flat out it crosses the tunnel in under half a second.
const visSpeed = (kmh) => (kmh < 0.3 ? 0 : 0.06 + 2.4 * Math.pow(kmh / VMAX, 0.6));
const slowMo = (kmh) => { const v = visSpeed(kmh) * CELL * 60; return v > 0 ? kmh / 3.6 / v : 1; };
const BEADS = 130, GAP = 0.6, NN = NOZ.length, sm = { p: new Float32Array(NN * BEADS * 3), age: new Float32Array(NN * BEADS).fill(-1), sp: new Float32Array(NN * BEADS), head: 0, still: 0, gap: 0, run: 0 }, vv = [0, 0, 0];
// dust: flecks let in all over the mouth of the tunnel and carried by the same air. Each is drawn as the streak it made this frame
const DUST = 170, du = { p: new Float32Array(DUST * 3), d: new Float32Array(DUST * 3), sp: new Float32Array(DUST), on: 0 };
let dseed = 7; const drand = () => { dseed = (dseed * 16807) % 2147483647; return dseed / 2147483647; };
const dustSpawn = (i, anywhere) => { const j = i * 3; du.p[j] = anywhere ? 1 + drand() * (NX - 3) : 0.6 + drand(); du.p[j + 1] = 0.6 + drand() * (NY - 1.2); du.p[j + 2] = 0.4 + Math.pow(drand(), 1.25) * (NZ - 1); du.d[j] = du.d[j + 1] = du.d[j + 2] = 0; };
for (let i = 0; i < DUST; i++) dustSpawn(i, true);
function smokeStep(dt) {
  const P = sm.p, A = sm.age, SP = sm.sp, n = NN * BEADS, vis = visSpeed(S.vNow) * dt * 60, ur = 1 / Math.max(lb.U, 0.012);
  if (vis <= 0) { sm.still += dt; if (sm.still > 2.5) A.fill(-1); du.on = 0; return; }
  sm.still = 0;
  const N = Math.max(1, Math.ceil(vis / GAP)), h = (vis / N) * ur; sm.run += vis;
  for (let s = 0; s < N; s++) {
    for (let i = 0; i < n; i++) { if (A[i] < 0) continue; const j = i * 3; lb.sample(P[j], P[j + 1], P[j + 2], vv, false); P[j] += vv[0] * h; P[j + 1] += vv[1] * h; P[j + 2] += vv[2] * h; A[i]++; SP[i] = Math.sqrt(vv[0] * vv[0] + vv[1] * vv[1] + vv[2] * vv[2]) * ur; if (P[j] > NX - 0.6 || P[j] < 0 || lb.isSolid(P[j], P[j + 1], P[j + 2])) A[i] = -1; }
    sm.gap += vis / N; if (sm.gap < GAP) continue; sm.gap -= GAP;   // a new bead from each nozzle every 0.6 of a cell of travel
    sm.head = (sm.head + 1) % BEADS;
    for (let k = 0; k < NN; k++) { const i = k * BEADS + sm.head, j = i * 3, c = NOZ[k]; P[j] = c[0] / CELL + 0.4; P[j + 1] = (c[1] + LY / 2) / CELL; P[j + 2] = c[2] / CELL; A[i] = 0; SP[i] = 1; }
  }
  // the dust: more of it the harder it blows
  const D = du.p, DD = du.d; du.on = Math.round(Math.min(DUST, 40 + 130 * Math.min(1, S.vNow / 300)));
  for (let i = 0; i < du.on; i++) {
    const j = i * 3, x0 = D[j], y0 = D[j + 1], z0 = D[j + 2]; let sp = 0;
    for (let s = 0; s < N; s++) { lb.sample(D[j], D[j + 1], D[j + 2], vv, false); D[j] += vv[0] * h; D[j + 1] += vv[1] * h; D[j + 2] += vv[2] * h; sp = Math.sqrt(vv[0] * vv[0] + vv[1] * vv[1] + vv[2] * vv[2]) * ur; }
    DD[j] = D[j] - x0; DD[j + 1] = D[j + 1] - y0; DD[j + 2] = D[j + 2] - z0; du.sp[i] = sp;
    if (D[j] > NX - 0.8 || D[j] < 0.3 || lb.isSolid(D[j], D[j + 1], D[j + 2]) || (sp < 0.06 && drand() < 0.02)) dustSpawn(i, false);
  }
}
// smoke colours by how fast the air it is in is going, against the air coming down the tunnel: wake, ordinary, squeezed and speeding
const SMK = []; for (let i = 0; i < 24; i++) { const r = (i / 23) * 1.8; SMK.push(lightTheme ? (r < 1.25 ? gMix("#6a44c9", "#2c3744", Math.min(1, r / 0.8)) : gMix("#2c3744", "#c2410c", Math.min(1, (r - 1.25) / 0.45))) : (r < 1.25 ? gMix("#8d74ff", "#eef5fa", Math.min(1, r / 0.8)) : gMix("#eef5fa", "#ffb651", Math.min(1, (r - 1.25) / 0.45)))); }
const smkCol = (r) => SMK[Math.max(0, Math.min(23, Math.round((r / 1.8) * 23)))];
function smokeDraw(alpha) {
  if (alpha < 0.02) return;
  const P = sm.p, A = sm.age, s = CELL * U, ox = -OX * U, oy = (-LY / 2) * U, a = [0, 0, 0], b = [0, 0, 0], al = alpha * Math.max(0, 1 - sm.still / 2.5), wide = 1.9 + 1.1 * Math.min(1, S.vNow / 500);
  for (let k = 0; k < NN; k++) {
    for (let m = 0; m < BEADS - 1; m++) {
      const i0 = k * BEADS + ((sm.head - m + BEADS * 2) % BEADS), i1 = k * BEADS + ((sm.head - m - 1 + BEADS * 2) % BEADS);
      if (A[i0] < 0 || A[i1] < 0) continue;
      const j0 = i0 * 3, j1 = i1 * 3, dx = P[j0] - P[j1], dy = P[j0 + 1] - P[j1 + 1], dz = P[j0 + 2] - P[j1 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > 4) continue;
      const fade = Math.min(1, (BEADS - m) / 30) * Math.min(1, (m + 2) / 6) * (1 - Math.min(0.7, Math.max(0, d - 0.7) / 3.4)), col = smkCol(sm.sp[i0]);
      a[0] = ox + P[j0] * s; a[1] = oy + P[j0 + 1] * s; a[2] = P[j0 + 2] * s; b[0] = ox + P[j1] * s; b[1] = oy + P[j1 + 1] * s; b[2] = P[j1 + 2] * s;
      E.line(a, b, wide, col, al * fade * (lightTheme ? 0.72 : 0.78), false);
      E.line(a, b, wide * 3.2, col, al * fade * (lightTheme ? 0.07 : 0.085), !lightTheme);   // a soft edge, so that it reads as smoke and not as wire
    }
  }
}
function dustDraw(alpha) {
  if (alpha < 0.02 || !du.on) return;
  const D = du.p, DD = du.d, s = CELL * U, ox = -OX * U, oy = (-LY / 2) * U, a = [0, 0, 0], b = [0, 0, 0], col = lightTheme ? "#5b4a2c" : "#ffe9bf", trail = 1.9;
  for (let i = 0; i < du.on; i++) {
    const j = i * 3; let dx = DD[j] * trail, dy = DD[j + 1] * trail, dz = DD[j + 2] * trail; const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 0.18) { const k = 0.18 / (l || 1); if (l < 1e-4) { dx = 0.18; dy = dz = 0; } else { dx *= k; dy *= k; dz *= k; } }
    const edge = Math.min(1, D[j] / 3, (NX - D[j]) / 3);
    a[0] = ox + D[j] * s; a[1] = oy + D[j + 1] * s; a[2] = D[j + 2] * s; b[0] = a[0] - dx * s; b[1] = a[1] - dy * s; b[2] = a[2] - dz * s;
    E.line(a, b, 1.1 + (i % 3) * 0.3, col, alpha * edge * (lightTheme ? 0.42 : 0.4) * (0.45 + 0.55 * ((i * 7) % 10) / 10), !lightTheme);
  }
}
// ---- near the speed of sound: mist where the pressure on her has dropped furthest (moist air turns to cloud when it is stretched) ----
let mistPts = [];
function mistFind() {
  mistPts = []; const mach = S.vNow / 3.6 / AIR.SOUND; if (mach < 0.7 || uEff < 0.03) return;
  const X = bodyXf(), kit = kitOf(S.pose), c = toWorld(X, midOf(kit)), i0 = Math.round(c[0] / CELL), j0 = Math.round((c[1] + LY / 2) / CELL), k0 = Math.round(c[2] / CELL), q2 = 1.5 * uEff * uEff, ref = lb.pressureAt(2.5, 2.5, NZ - 2.5) || 0;
  let lo = 0; const hit = [];
  for (let k = Math.max(1, k0 - 9); k <= Math.min(NZ, k0 + 10); k++) for (let j = Math.max(1, j0 - 12); j <= Math.min(NY, j0 + 12); j++) for (let i = Math.max(1, i0 - 13); i <= Math.min(NX, i0 + 15); i++) {
    if ((i + j + k) % 2) continue; const q = lb.idx(i, j, k); if (lb.solid[q]) continue; const cp = (lb.pAvg[q] - ref) / q2; if (cp < -1) { hit.push(i, j, k, cp); if (cp < lo) lo = cp; }
  }
  const cut = Math.min(-1.1, lo * 0.8);   // only the deepest of the low pressure: the edges the air is whipping round
  for (let n = 0; n < hit.length && mistPts.length < 260; n += 4) if (hit[n + 3] < cut) mistPts.push([(hit[n] - 0.5) * CELL, -LY / 2 + (hit[n + 1] - 0.5) * CELL, (hit[n + 2] - 0.5) * CELL, Math.min(1, (cut - hit[n + 3]) / (cut - lo + 1e-6) + 0.25)]);
}
function mistDraw() { const mach = S.vNow / 3.6 / AIR.SOUND, k = Math.min(1, Math.max(0, (mach - 0.7) / 0.2)); if (k < 0.02) return; for (const w of mistPts) E.sprite(ST(w), 0.17 * U, lightTheme ? "#ffffff" : "#eaf4ff", k * w[3] * (lightTheme ? 0.45 : 0.09), !lightTheme, 0); }
// ---- puffs of floor dust kicked up when something lands, whisked off down the tunnel ----
let puffs = [];
function puffAt(w, n, big) { for (let i = 0; i < n; i++) puffs.push({ p: [w[0] + (drand() - 0.5) * 0.9 * big, w[1] + (drand() - 0.5) * 0.9 * big, 0.08 + drand() * 0.25], v: [(drand() - 0.3) * 2.5, (drand() - 0.5) * 3, 0.6 + drand() * 1.8], r: (0.16 + drand() * 0.2) * big, a: 0.75 + drand() * 0.25 }); }
function puffStep(dt) { const blow = visSpeed(S.vNow) * CELL * 60 * 0.7; for (const q of puffs) { q.v[0] += (blow - q.v[0]) * Math.min(1, dt * 2.5); q.v[2] -= q.v[2] * dt * 1.5; for (let k = 0; k < 3; k++) q.p[k] += q.v[k] * dt; q.r += dt * 0.35; q.a -= dt * (0.55 + blow * 0.12); } puffs = puffs.filter((q) => q.a > 0 && q.p[0] < LX + 1); }
function puffDraw() { for (const q of puffs) E.sprite(ST(q.p), q.r * U, lightTheme ? "#a39a88" : "#cbbfa6", q.a * (lightTheme ? 0.4 : 0.3), false, 0); }
// ---- the wake: wherever the air (averaged over a little while) has lost more than half its speed ----
let wakePts = [];
function wakeFind() {
  wakePts = []; if (lb.U < 0.02) return;
  const X = bodyXf(), xc = Math.max(4, Math.floor((X.t[0] - 1.6) / CELL));
  for (let i = xc; i < NX - 2; i += 2) {
    const free = Math.max(lb.uxA[lb.idx(i + 1, 2, NZ - 1)], lb.uxA[lb.idx(i + 1, NY - 1, NZ - 1)]); if (free < 0.012) continue;   // the air well clear of her at this point along the tunnel
    for (let k = 1; k < NZ; k += 2) for (let j = 1; j < NY; j += 2) { const q = lb.idx(i + 1, j + 1, k + 1); if (lb.solid[q]) continue; const d = 1 - lb.uxA[q] / free; if (d > 0.55) wakePts.push([(i + 0.5) * CELL, -LY / 2 + (j + 0.5) * CELL, (k + 0.5) * CELL, Math.min(1, (d - 0.55) / 0.6)]); }
  }
  if (wakePts.length > 900) wakePts = [];   // the whole tunnel is not a wake: the air is still getting going
}
function wakeDraw(alpha) { if (alpha < 0.02) return; for (const w of wakePts) E.sprite(ST(w), 0.22 * U, PALT.wake, alpha * w[3] * (lightTheme ? 0.11 : 0.07), !lightTheme, 0); }

// ---- pressure paint: blue where the air pulls (suction), red where it pushes ----
const RAMP = []; for (let i = 0; i < 64; i++) { const cp = -1.5 + (2.5 * i) / 63; RAMP.push(cp < 0 ? gMix("#f2efe9", "#1f5fbf", Math.pow(-cp / 1.5, 0.8)) : gMix("#f2efe9", "#d1261f", Math.pow(cp, 0.8))); }
let paintX = null, pRef = 0; const pc = [0, 0, 0];
const paintFn = (p, n) => {
  const X = paintX, R = X.R, t = X.t, o = 0.11, x = p[0] + n[0] * o, y = p[1] + n[1] * o, z = p[2] + n[2] * o;
  const wx = R[0] * x + R[1] * y + R[2] * z + t[0], wy = R[3] * x + R[4] * y + R[5] * z + t[1], wz = R[6] * x + R[7] * y + R[8] * z + t[2];
  const v = lb.pressureAt(wx / CELL, (wy + LY / 2) / CELL, Math.max(0.3, wz / CELL));
  if (!(v === v)) return -1;
  const cp = ((v - pRef) * 2) / (3 * uEff * uEff), l = Math.round(((cp + 1.5) / 2.5) * 63);
  return l < 0 ? 0 : l > 63 ? 63 : l;
};
function paintStart() { paintX = bodyXf(); pRef = lb.pressureAt(2.5, 2.5, NZ - 2.5); if (!(pRef === pRef)) pRef = 0; }

// ---- her tail, and her hat when it is hanging by its strap: beads on a string, pushed by the air they are in ----
const TAILN = 10; let tail = null, tailV = null, bob = null, bobV = [0, 0, 0];
function tailReset() { const kit = kitOf(S.pose), X = bodyXf(); if (!kit.tailRoot) { tail = null; return; } tail = gertieTailRest(kit).map((p) => toWorld(X, p)); tailV = tail.map(() => [0, 0, 0]); }
const windAt = (w, out) => { lb.sample(w[0] / CELL, (w[1] + LY / 2) / CELL, w[2] / CELL, out, false); const k = lb.U > 0.004 ? S.vNow / 3.6 / lb.U : 0; out[0] *= k; out[1] *= k; out[2] *= k; return out; };
function stringStep(pts, vel, root, seg, kd, dt, X, kit) {
  const w = [0, 0, 0], n = pts.length;
  pts[0][0] = root[0]; pts[0][1] = root[1]; pts[0][2] = root[2];
  for (let i = 1; i < n; i++) {
    const p = pts[i], v = vel[i]; windAt(p, w);
    const rx = w[0] - v[0], ry = w[1] - v[1], rz = w[2] - v[2], sp = Math.sqrt(rx * rx + ry * ry + rz * rz); let ax = kd * sp * rx, ay = kd * sp * ry, az = kd * sp * rz - 9.81;
    const am = Math.sqrt(ax * ax + ay * ay + az * az), lim = 420; if (am > lim) { ax *= lim / am; ay *= lim / am; az *= lim / am; }
    v[0] = (v[0] + ax * dt) * 0.93; v[1] = (v[1] + ay * dt) * 0.93; v[2] = (v[2] + az * dt) * 0.93;
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
  }
  for (let it = 0; it < 6; it++) for (let i = 1; i < n; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = seg / d; b[0] = a[0] + dx * k; b[1] = a[1] + dy * k; b[2] = a[2] + dz * k; if (b[2] < 0.035) b[2] = 0.035; if (b[0] > NET - 0.03) b[0] = NET - 0.03; }
  // keep it out of her: if a bead has ended up inside, put it back on the outside along the way it came
  if (kit) for (let i = 1; i < n; i++) { const b = pts[i], dx = b[0] - X.t[0], dy = b[1] - X.t[1], dz = b[2] - X.t[2], R = X.R, x = R[0] * dx + R[3] * dy + R[6] * dz, y = R[1] * dx + R[4] * dy + R[7] * dz, z = R[2] * dx + R[5] * dy + R[8] * dz; if (kit.solid(x, y, z, 0.03)) { const c = toWorld(X, kit.ball ? kit.ball.c : [x, 0, Math.min(1.25, Math.max(0.75, z)) + (G_POSE[S.pose].dz || 0)]), ox = b[0] - c[0], oy = b[1] - c[1], oz = b[2] - c[2], ol = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1e-6; b[0] += (ox / ol) * 0.03; b[1] += (oy / ol) * 0.03; b[2] += (oz / ol) * 0.03; vel[i][0] *= 0.5; vel[i][1] *= 0.5; vel[i][2] *= 0.5; } }
  for (let i = 1; i < n; i++) { const v = vel[i]; for (let k = 0; k < 3; k++) if (!(Math.abs(v[k]) < 80)) v[k] = Math.sign(v[k] || 0) * 80; }
}
function tailStep(dt) {
  const kit = kitOf(S.pose), X = bodyXf(); if (!kit.tailRoot) { tail = null; return; }
  const root = toWorld(X, kit.tailRoot);
  if (!tail || !(tail[TAILN - 1][0] === tail[TAILN - 1][0])) tailReset();
  const seg = (kit.ball ? 0.5 : 1.0) / (TAILN - 1), h = dt / 3;
  for (let s = 0; s < 3; s++) stringStep(tail, tailV, root, seg, 0.027, h, X, kit);
}
// where the strap is fixed: under her chin
const chinAt = (X) => { const kit = kitOf(S.pose), h = kit.hatSeat; return toWorld(X, kit.chin || [h.o[0] + h.ex[0] * 0.035 - h.ez[0] * 0.25, 0, h.o[2] + h.ex[2] * 0.035 - h.ez[2] * 0.25]); };
function bobStep(dt) {
  const X = bodyXf(), chin = chinAt(X);
  if (!bob) { bob = [chin.slice(), [chin[0] + 0.05, chin[1], chin[2] - 0.3]]; bobV = [[0, 0, 0], [1.5, 0, 1]]; }
  for (let s = 0; s < 3; s++) stringStep(bob, bobV, chin, 0.32, 0.107, dt / 3, X, null);
}
// one frame of air: as many solver steps as the machine can spare
function flowStep(dt) {
  frameNo++;
  if (voxDirty && frameNo - voxAt >= 2) voxelise();
  const target = latticeU(S.vNow);
  const n = window.__mk2fixed ? 2 : stepsPer >= 1 ? stepsPer : frameNo % 2, t0 = performance.now();   // on a slow machine: one step every other frame, and the smoke just moves more slowly
  for (let s = 0; s < n; s++) { lb.U += Math.max(-0.0012, Math.min(0.0009, target - lb.U)); lb.gy = lb.U * 0.03 * Math.sin(lb.steps * 0.011); lb.gz = lb.U * 0.02 * Math.sin(lb.steps * 0.0077 + 1); lb.step(); uEff += (lb.U - uEff) * 0.03; }
  if (n > 0) { const ms = (performance.now() - t0) / n; stepMs += (ms - stepMs) * 0.08; }
  if (frameNo % 30 === 0) stepsPer = stepMs > 15 ? 0.5 : stepMs > 8 ? 1 : stepMs < 3.2 ? 3 : 2;
  if (S.wake && frameNo % 6 === 0) wakeFind();
  if (frameNo % 6 === 3) mistFind();
}

// ===================== the wind tunnel: what happens, and drawing it =====================
const storyEl = document.getElementById("shot"), cardEl = document.getElementById("card");
let storyQ = [], storyAt = -9, lastStory = "";
const say = (t) => { if (t !== lastStory) { lastStory = t; storyEl.textContent = t; } };
const tell = (t, first) => { if (first) { storyQ = []; storyAt = S.t; say(t); } else storyQ.push(t); };
function storyTick() { if (storyQ.length && S.t - storyAt > 4.2) { storyAt = S.t; say(storyQ.shift()); } }
const fill = (s, o) => { let out = s; for (const k in o) out = out.split("#" + k).join(o[k]); return out; };
const kmh = (ms) => fmtN(ms * 3.6);
const PAINT_K = 0.72;
let shakeImp = 0; const bump = (a) => { if (a > shakeImp) shakeImp = a; };
let flyBits = [], hatFly = null, gRev = 0, paintK = 0, lastPaint = -99, fanA = 0, tableYaw = 90;

function reissueHat() { if (S.hat === "gone" || S.hat === "off") { S.hat = "on"; bob = null; hatFly = null; voxDirty = true; } }
function standUp(quiet) { S.phase = "up"; S.tipA = 0; S.tipW = 0; S.slide = 0; S.slideV = 0; S.hover = 0; S.flew = false; voxDirty = true; tail = null; if (!quiet) tell(kitOf(S.pose).guest ? TXT.gUp : TXT.up, true); }
// anything that changes the set-up puts her back on her feet with her hat on
function newSetup() { marks = null; S.phase = "up"; S.tipA = 0; S.tipW = 0; S.slide = 0; S.slideV = 0; S.hover = 0; S.flew = false; S.handSaid = false; S.crisisSaid = false; S.pressSaid = false; if (S.hat !== "none") { S.hat = "on"; bob = null; hatFly = null; } voxDirty = true; tail = null; gRev++; lastPaint = -99; }

function events(dt) {
  const kit = kitOf(S.pose), v = S.vNow / 3.6, f = tunnelForces(cfgNow(), v), m = marksNow();
  // the hat: off her head first, then the strap
  if (S.hat === "on" && f.hatLifts) { S.hat = "off"; bob = null; voxDirty = true; bump(1.5); tell(fill(TXT.hatOff, { V: fmtN(S.vNow) }), true); }
  else if (S.hat === "off" && f.strapGoes) { S.hat = "gone"; S.hats++; saveHats(); const X = bodyXf(); hatFly = { p: bob ? bob[1].slice() : chinAt(X), v: [8, (Math.sin(S.t * 7) * 1.5), 2.5], spin: 0, dead: 0 }; tell(fill(TXT.strap, { V: fmtN(S.vNow), N: fmtN(S.hats) }), true); }
  else if ((S.hat === "off" || S.hat === "gone") && S.phase === "up" && S.vNow < Math.min(40, m.hat * 3.6 * 0.5)) { reissueHat(); tell(TXT.newHat, true); }
  S.rock = 0;
  if (S.phase === "up" && !S.pressSaid && f.liftRatio <= -1) { S.pressSaid = true; tell(fill(TXT.press, { V: fmtN(S.vNow) }), true); }
  if (S.phase === "up" && !S.post && !kit.ball && f.ratio > 0.6 && f.ratio < 1) { S.tipKind = f.roll ? "roll" : "pitch"; const k = (f.ratio - 0.6) / 0.4; S.rock = k * k * 0.03 * Math.max(0, 0.5 + 0.5 * Math.sin(S.t * 6.1) * Math.sin(S.t * 2.3 + 1)); }   // the gusts start to rock her before they tip her
  if (S.phase === "up") {
    if (S.post) { const want = f.liftRatio >= 1 ? Math.min(1.15, 0.45 + (f.liftRatio - 1) * 2.2) : 0; if (want > 0 && !S.flew) { S.flew = true; bump(5); puffAt([CX, 0, 0], 14, 1.3); tell(fill(kit.guest ? TXT.gFly : TXT.fly, { V: fmtN(S.vNow), NAME: kit.name }), true); } if (want === 0 && S.flew && S.hover < 0.05) S.flew = false; const tgt = want > 0 ? want + 0.05 * Math.sin(S.t * 2.3) : 0; S.hover += (tgt - S.hover) * Math.min(1, dt * 2.2); if (Math.abs(S.hover - (S.hoverVox || 0)) > 0.05) { S.hoverVox = S.hover; voxDirty = true; } }
    else if (f.ratio >= 1) { S.phase = "tipping"; S.tipKind = f.roll ? "roll" : "pitch"; S.vTip = S.vNow; S.tipW = 0.5; const P = { V: fmtN(S.vNow), P: (f.drag / TUN.PERSON).toFixed(1), Q: fmtN(Math.ceil(f.drag / TUN.PERSON_LOW)), F: fmtN(f.drag), NAME: kit.name }; tell(fill(kit.guest ? (f.liftRatio > 0.8 ? TXT.gLift : TXT.gTip) + " " + TXT["q_" + S.pose] : kit.ball ? TXT.ballTip : f.roll ? TXT.tipRoll : f.back ? TXT.tipBack : TXT.tipNose, P), true); if (!kit.ball && !kit.guest && f.roll) tell(fill(TXT.people, P)); }
    else { if ((S.pose === "stand" || S.pose === "brace") && !S.handSaid && S.yaw > 60 && S.yaw < 120 && f.side >= TUN.HAND_PUSH) { S.handSaid = true; tell(fill(TXT.hand, { V: fmtN(S.vNow) }), true); } if (kit.ball && !S.crisisSaid && f.re > 3.6e5 && S.vNow < 60) { S.crisisSaid = true; tell(TXT.crisis, true); } }
  } else if (S.phase === "tipping") {
    const goal = kit.ball ? 99 : kit.tip ? kit.tip[S.tipKind] : S.tipKind === "roll" ? Math.PI / 2 : Math.PI;
    if (S.tipA < goal && !kit.ball) { S.tipW += (3 + 6 * Math.sin(Math.min(Math.PI / 2, S.tipA + 0.2))) * dt; S.tipA = Math.min(goal, S.tipA + S.tipW * dt); if (S.tipA >= goal) { const X = bodyXf(); bump(9); puffAt(toWorld(X, [0.1, 0, 0.9]), 22, 1.5); } }   // 680 kg meets the floor
    else { S.slideV = Math.min(4.5, S.slideV + 7 * dt); if (kit.ball) S.tipA += (S.slideV * dt) / kit.ball.R; else S.slide += S.slideV * dt; }
    if (reachX(bodyXf()) >= NET - 0.02) { S.phase = "down"; bump(4 + S.slideV); puffAt([NET - 0.5, bodyXf().t[1], 0], 10, 1.2); S.slideV = 0; }
    if (frameNo % 3 === 0) voxDirty = true;
  } else if (S.phase === "down") { if (S.vNow < Math.max(8, S.vTip * 0.4)) { standUp(false); if (S.hat !== "none") reissueHat(); } }
  // a hat that has let go: down the tunnel, through the net (mesh 300 mm) and into the fan
  if (hatFly) { const h = hatFly, w = [0, 0, 0]; windAt(h.p, w); const sp = Math.max(6, Math.min(60, w[0] * 0.5 + 10)); h.v[0] += (sp - h.v[0]) * dt * 3; h.v[2] += (1.5 - h.p[2]) * dt * 4 - h.v[2] * dt; h.v[1] -= h.p[1] * dt * 3 + h.v[1] * dt; for (let k = 0; k < 3; k++) h.p[k] += h.v[k] * dt; h.spin += dt * 14; if (h.p[0] > LX + 0.4) { for (let k = 0; k < 16; k++) flyBits.push({ p: [LX + 0.45, h.p[1] + (k % 4 - 1.5) * 0.08, h.p[2] + (Math.floor(k / 4) - 1.5) * 0.08], v: [3 + (k % 5), Math.cos(k * 2.4) * 5, Math.sin(k * 2.4) * 5 + 2], a: 1 }); hatFly = null; bump(6); } }
  for (const b of flyBits) { b.v[2] -= 9.81 * dt; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; b.a -= dt * 0.9; }
  flyBits = flyBits.filter((b) => b.a > 0 && b.p[2] > 0);
  return f;
}

function hud(f) {
  const kit = kitOf(S.pose), m = marksNow(), pct = (x) => Math.round(Math.min(9.99, x) * 100), down = S.phase === "down" || S.phase === "tipping";
  const rows = [["Wind", fmtN(S.vNow) + " km/h" + (S.vNow > 120 ? " · Mach " + f.mach.toFixed(2) : "")]];
  rows.push(["Drag", fmtN(f.drag) + " N" + (f.drag >= 300 ? " · " + (f.drag / TUN.PERSON).toFixed(1) + " people" : "")]);
  rows.push([f.lift < -0.5 ? "Downforce" : "Lift", kit.ball ? "none: a ball has no top or bottom" : fmtN(Math.abs(f.lift)) + " N · " + pct(Math.abs(f.liftRatio)) + "% of " + (kit.guest ? "its" : "her") + " weight"]);
  rows.push([kit.ball ? "Rolling her off" : down ? "Over" : f.roll ? "Tipping sideways" : f.back ? "Tipping backwards" : "Tipping forwards", S.post ? "held by the post" : down ? (kit.guest ? "it is down" : "she is down") : fmtN(f.over) + " of " + fmtN(f.restore) + " N·m"]);
  rows.push(["Face to the wind", f.A.toFixed(2) + " m² × Cd " + f.cd.toFixed(2) + ""]);
  if (kit.ball) rows.push(["Reynolds number", f.re < 1e6 ? fmtN(Math.round(f.re / 1000) * 1000) : (f.re / 1e6).toFixed(1) + " million"]);
  if (S.hat !== "none") rows.push(["Hat", S.hat === "on" ? "on" : S.hat === "off" ? "off, on its strap: " + fmtN(f.hatF) + " of " + TUN.STRAP + " N" : "gone"]);
  if (S.vNow > 0.5) rows.push(["What you see", "slowed " + (slowMo(S.vNow) < 1.5 ? "hardly at all" : Math.round(slowMo(S.vNow)) + " times")]);
  rows.push(["Hats lost", fmtN(S.hats)]);
  const bar = (r, cls) => '<i class="bar"><b class="' + cls + '" style="width:' + Math.min(100, r * 100).toFixed(0) + '%"></b></i>';
  let h = ""; rows.forEach((r, i) => { h += "<div" + (i === 0 || i >= 4 && r[0] !== "Hats lost" ? ' class="opt"' : "") + "><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>" + (i === 2 && !kit.ball ? bar(Math.abs(f.liftRatio), f.liftRatio >= 1 ? "bad" : "ok") : i === 3 && !S.post && !down ? bar(f.ratio, f.ratio > 0.8 ? "bad" : f.ratio > 0.5 ? "warn" : "ok") : ""); });
  if (cardEl.dataset.h !== h) { cardEl.dataset.h = h; cardEl.innerHTML = h; }
  const rd = fmtN(S.vNow) + " km/h · drag " + fmtN(f.drag) + (f.lift < -0.5 ? " N · downforce " : " N · lift ") + fmtN(Math.abs(f.lift)) + " N · " + (S.post ? (f.lift < -0.5 ? "pressed down" : "lift " + pct(f.liftRatio) + "% of weight") : down ? "over" : "tipping " + pct(f.ratio) + "%");
  if (readout.textContent !== rd) readout.textContent = rd;
}
// the key to the colours, bottom left of the stage
function legend(alpha) {
  if (alpha < 0.05) return "";
  let s = '<g class="mk-lab" opacity="' + alpha.toFixed(2) + '" transform="translate(18 ' + (D.H - 40) + ')">';
  for (let i = 0; i < 32; i++) s += '<rect x="' + i * 5 + '" y="0" width="5.4" height="8" fill="' + RAMP[i * 2] + '"/>';
  return s + '<text class="lg" x="0" y="22">suction</text><text class="lg" x="160" y="22" text-anchor="end">pressure</text><text class="lg" x="80" y="-6" text-anchor="middle">air on her hide</text></g>';
}
let last = 0;
function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000 || 0.016)); last = now; S.t += dt;
  const rate = 230 * dt; S.vNow += Math.max(-rate * 1.6, Math.min(rate, S.v - S.vNow)); if (Math.abs(S.v - S.vNow) < 0.3) S.vNow = S.v;
  const f = events(dt);
  flowStep(dt); smokeStep(dt); puffStep(dt); tailStep(dt); if (S.hat === "off") bobStep(dt);
  const kit = kitOf(S.pose), X = bodyXf(), M = stageM(X), objs = [];
  objs.push({ cache: "bld", rev: 0, parts: buildingParts });
  objs.push({ cache: "rake", rev: 0, parts: rakeParts });
  tableYaw += (S.yaw - tableYaw) * 0.3; const ta = Math.PI - (tableYaw * Math.PI) / 180, tc = ST([CX, 0, 0]);
  objs.push({ cache: "table", rev: 0, m: [Math.cos(ta), -Math.sin(ta), 0, Math.sin(ta), Math.cos(ta), 0, 0, 0, 1, tc[0], tc[1], tc[2]], parts: tableParts });
  fanA += dt * (S.vNow > 0.5 ? 2 + S.vNow * 0.05 : 0); const fc = ST([LX + 0.55, 0, 1.5]), ca = Math.cos(fanA), sa = Math.sin(fanA);
  objs.push({ cache: "fan", rev: 0, m: [1, 0, 0, 0, ca, -sa, 0, sa, ca, fc[0], fc[1], fc[2]], parts: fanParts });
  if (S.post) objs.push({ cache: "post", rev: 0, parts: postParts });
  if (kit.ball) objs.push({ cache: "ring", rev: 0, parts: ringParts });
  // Gertie, repainted every so often with the pressures the air is putting on her
  const wantK = S.paint ? Math.min(1, Math.max(0, (S.vNow - 4) / 30)) * PAINT_K : 0; paintK += (wantK - paintK) * 0.2; if (Math.abs(wantK - paintK) < 0.01) paintK = wantK;
  const pk = Math.round(paintK * 20) / 20;
  if (pk > 0 ? frameNo - lastPaint >= 9 : S.paintWas !== 0) { lastPaint = frameNo; gRev++; S.paintWas = pk; }
  if (pk > 0 && lastPaint === frameNo) paintStart();
  objs.push({ cache: "gertie", rev: S.pose + gRev, m: M, parts: () => kit.parts(pk > 0 ? paintFn : null, pk, RAMP) });
  if (tail) objs.push({ parts: gertieTail(tail.map((p) => [p[0] - OX, p[1], p[2]]), U) });
  if (S.hat === "on") { const h = gertieHatM(kit), R = X.R, hr = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], h[8]], RR = mul3(R, hr), o = ST(toWorld(X, kit.hatSeat.o)); objs.push({ cache: "hat", rev: 0, m: [RR[0], RR[1], RR[2], RR[3], RR[4], RR[5], RR[6], RR[7], RR[8], o[0], o[1], o[2]], parts: () => gertieHat(U) }); }
  const hatAt = (p, ez, spin) => { const z = gNorm(ez), x0 = gNorm(gCross([Math.sin(spin), Math.cos(spin), 0.01], z)), y0 = gCross(z, x0), o = ST(p); objs.push({ cache: "hat2", rev: 0, m: [x0[0], y0[0], z[0], x0[1], y0[1], z[1], x0[2], y0[2], z[2], o[0], o[1], o[2]], parts: () => gertieHat(U, false) }); };
  if (S.hat === "off" && bob) { const chin = chinAt(X), d = gSub(bob[1], chin); hatAt(bob[1], d, 0.3); for (const s of [-1, 1]) E.line(ST(chin), ST(gAdd(bob[1], [0, s, 0], 0.09)), 1.6, "#26262b", 0.95, false); }
  if (hatFly) hatAt(hatFly.p, [Math.sin(hatFly.spin), 0.3, Math.cos(hatFly.spin)], hatFly.spin);
  for (const b of flyBits) E.sprite(ST(b.p), 0.07 * U, "#f8f8f3", b.a, false, 0);
  const wind = Math.min(1, S.vNow / 6);
  if (S.smoke) { smokeDraw(1); dustDraw(1); }
  if (S.wake) wakeDraw(wind);
  mistDraw(); puffDraw();
  const rum = still.matches ? 0 : (S.vNow > 320 ? Math.pow((S.vNow - 320) / 880, 1.3) * 2.4 : 0) + shakeImp; shakeImp *= 0.86; if (shakeImp < 0.1) shakeImp = 0;
  setShake(rum > 0.12 ? Math.sin(S.t * 71) * rum : 0, rum > 0.12 ? Math.cos(S.t * 93) * rum * 0.8 : 0);   // the building shakes when the fan is flat out, and when she lands
  sceneG.innerHTML = E.render(objs) + legend(paintK / PAINT_K);
  hud(f); storyTick(); syncMarks();
  requestAnimationFrame(tick);
}

// ===================== the wind tunnel: the controls =====================
const $ = (id) => document.getElementById(id);
const windEl = $("wind"), yawEl = $("yaw");
const s2v = (s) => VMAX * Math.pow(s / 1000, 1.6), v2s = (v) => 1000 * Math.pow(Math.max(0, v) / VMAX, 1 / 1.6);
let marksShown = null;
function syncMarks() {
  const m = marksNow(); if (marksShown === m) return; marksShown = m;
  const put = (id, v, on) => { const e = $(id), ok = on && isFinite(v) && v * 3.6 <= VMAX; e.hidden = !ok; if (ok) { e.style.left = "calc(8px + (100% - 16px) * " + (v2s(v * 3.6) / 1000).toFixed(4) + ")"; e.title = e.dataset.t + ": " + kmh(v) + " km/h"; } };
  put("mk-hat", m.hat, S.hat !== "none"); put("mk-tip", m.tip, !S.post); put("mk-hand", m.hand, !S.post && (S.pose === "stand" || S.pose === "brace") && S.yaw > 60 && S.yaw < 120); put("mk-fly", m.fly, S.post); put("mk-press", m.press, true);
}
function syncUI() {
  windEl.value = String(Math.round(v2s(S.v))); $("wind-out").textContent = fmtN(S.v) + " km/h";
  yawEl.value = String(S.yaw); $("yaw-out").textContent = S.yaw === 0 ? "nose to the wind" : S.yaw === 90 ? "side on" : S.yaw === 180 ? "tail to the wind" : S.yaw + "° off the wind";
  for (const a of [0, 90, 180]) $("o" + a).setAttribute("aria-pressed", String(S.yaw === a));
  for (const b of document.querySelectorAll("[data-pose]")) b.setAttribute("aria-pressed", String(b.dataset.pose === S.pose));
  $("hat").setAttribute("aria-pressed", String(S.hat !== "none")); $("hat").disabled = !!GUESTS[S.pose]; $("post").setAttribute("aria-pressed", String(S.post));
  $("smoke").setAttribute("aria-pressed", String(S.smoke)); $("paint").setAttribute("aria-pressed", String(S.paint)); $("wake").setAttribute("aria-pressed", String(S.wake));
}
const setWind = (v) => { S.v = Math.round(clamp(v, 0, VMAX)); syncUI(); };
const setYaw = (a) => { a = Math.round(clamp(a, 0, 180)); if (a === S.yaw) return; S.yaw = a; newSetup(); syncUI(); };
const setPose = (p) => {
  if (p === S.pose) return; const g = !!GUESTS[p], was = !!GUESTS[S.pose];
  if (g && !was) S.hatWas = S.hat !== "none";   // a guest goes in bare-headed; Gertie gets her hat back afterwards if she had one
  S.pose = p; if (g) S.hat = "none"; else if (was) S.hat = S.hatWas === false ? "none" : "on";
  newSetup();
  { const m = marksNow(), lim = Math.min(m.tip, S.post ? m.fly : Infinity) * 3.6; if (isFinite(lim) && Math.max(S.v, S.vNow) > lim * 0.95) { S.v = Math.floor(lim * 0.5); S.vNow = Math.min(S.vNow, S.v); } }   // if this wind would take it at once, ease off and let it stand there first
  syncUI(); tell(g ? TXT["g_" + p] : p === "ball" ? TXT.ball : p === "brace" ? TXT.brace : p === "lie" ? TXT.lie : TXT.back, true);
};
const setHat = (on) => { if (GUESTS[S.pose]) return; S.hat = on ? "on" : "none"; bob = null; hatFly = null; marks = null; voxDirty = true; syncUI(); };
const setPost = (on) => { S.post = on; newSetup(); syncUI(); tell(on ? TXT.post : TXT.free, true); };
windEl.addEventListener("input", () => setWind(s2v(+windEl.value)));
yawEl.addEventListener("input", () => setYaw(+yawEl.value));
for (const a of [0, 90, 180]) $("o" + a).addEventListener("click", () => setYaw(a));
for (const b of document.querySelectorAll("[data-pose]")) b.addEventListener("click", () => setPose(b.dataset.pose));
$("hat").addEventListener("click", () => setHat(S.hat === "none"));
$("post").addEventListener("click", () => setPost(!S.post));
for (const k of ["smoke", "paint", "wake"]) $(k).addEventListener("click", () => { S[k] = !S[k]; syncUI(); });
$("stop").addEventListener("click", () => setWind(0));
$("gale").addEventListener("click", () => setWind(VMAX));
stage.addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase(); let used = true;
  if (k === "arrowright" || k === "arrowup") setWind(S.v + (ev.shiftKey ? 50 : 10)); else if (k === "arrowleft" || k === "arrowdown") setWind(S.v - (ev.shiftKey ? 50 : 10));
  else if (k === "1") setYaw(0); else if (k === "2") setYaw(90); else if (k === "3") setYaw(180); else if (k === "[") setYaw(S.yaw - 5); else if (k === "]") setYaw(S.yaw + 5);
  else if (k === "g") { const P = ["stand", "lie", "brace", "ball"]; setPose(P[(P.indexOf(S.pose) + 1) % 4]); } else if (k === "n") { const P = Object.keys(GUESTS); setPose(P[(P.indexOf(S.pose) + 1) % P.length]); } else if (k === "h") setHat(S.hat === "none"); else if (k === "p") setPost(!S.post);
  else if (k === "s") { S.smoke = !S.smoke; syncUI(); } else if (k === "c") { S.paint = !S.paint; syncUI(); } else if (k === "w") { S.wake = !S.wake; syncUI(); } else if (k === "0" || k === " ") setWind(0); else used = false;
  if (used) ev.preventDefault();
});
window.__fig = { E, S, lb, set: (o) => { if (o.pose !== undefined) setPose(o.pose); if (o.yaw !== undefined) setYaw(o.yaw); if (o.hat !== undefined) setHat(o.hat); if (o.post !== undefined) setPost(o.post); if (o.v !== undefined) setWind(o.v); for (const k of ["smoke", "paint", "wake"]) if (o[k] !== undefined) S[k] = o[k]; syncUI(); }, jump: (v) => { S.v = v; S.vNow = v; syncUI(); }, marks: () => { const m = marksNow(), o = {}; for (const k in m) o[k] = isFinite(m[k]) ? Math.round(m[k] * 3.6) : null; return o; }, forces: () => tunnelForces(cfgNow(), S.vNow / 3.6), perf: () => ({ stepMs, stepsPer, wake: wakePts.length }) };
if (stage.clientWidth < 560) { E.goal.zoom = 1.75; E.view.zoom = 1.75; }   // on a phone, come in close on her and let the ends of the tunnel run off the screen
syncUI(); voxelise(); tailReset(); tell(TXT.start, true); requestAnimationFrame(tick);


`;

const CSS = `.slide{position:relative;flex:1 1 150px;min-width:120px;display:flex}.slide input{width:100%}
.slide .mark{position:absolute;top:-7px;width:2px;height:11px;margin-left:-1px;background:var(--mk-warn);border-radius:1px;pointer-events:none}.slide .mark::after{content:attr(data-t);position:absolute;left:5px;top:-5px;font:600 9px var(--anatomy-mono);color:var(--mk-warn);letter-spacing:.04em;white-space:nowrap}
.slide .mark.lo{top:auto;bottom:-7px}.slide .mark.lo::after{top:auto;bottom:-6px}
.slide .mark.hi::after{top:-14px;left:-2px}
.slide .mark[hidden]{display:none}
.ctl output{min-width:118px}
.mk-page{width:min(1280px,100% - 28px)}
.card{position:absolute;left:12px;top:42px;width:min(310px,44%);margin:0;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--anatomy-page) 78%,transparent);border:1px solid var(--mk-line);pointer-events:none;backdrop-filter:blur(3px);font:500 11.5px/1.35 var(--anatomy-mono)}
.card div{display:flex;gap:8px;justify-content:space-between;padding:1px 0}.card dt{opacity:.62;text-transform:uppercase;letter-spacing:.05em;font-size:10px;white-space:nowrap}.card dd{margin:0;text-align:right}
.card .bar{display:block;height:4px;border-radius:2px;background:var(--mk-line);margin:1px 0 4px;overflow:hidden}.card .bar b{display:block;height:100%;border-radius:2px;background:var(--mk-good)}.card .bar b.warn{background:var(--mk-warn)}.card .bar b.bad{background:var(--mk-danger)}
.mk-over .lg{font:600 9.5px var(--anatomy-mono);fill:#dfe7ee;letter-spacing:.05em;paint-order:stroke;stroke:#0b0d10;stroke-width:3px}body[data-theme=light] .mk-over .lg{fill:#27323d;stroke:#f4f3ee}
@media (max-width:560px){.card{width:56%;top:auto;bottom:8px;left:8px;font-size:9.5px;padding:5px 7px}.card dt{font-size:8px}.card .opt{display:none}.mk-read{display:none}.mk-hint{display:none}.mk-story{top:34px}.ctl output{min-width:84px;font-size:.9em}.mk-over .lg{display:none}}`;

const stage = stageHtml({
  W, H, fig: "Fig 36", title: "Wind Tunnel", xray: false,
  label: "A cow built out of blocks, in a hard hat and an orange hi-vis vest stands on a turntable in a glass-sided wind tunnel, with a honeycomb and a rake of smoke nozzles upstream and a catch net and a fan downstream. Threads of smoke bend round her, her hide is tinted red where the air presses and blue where it pulls, and a haze marks the wake behind her. As the wind rises her hat blows off and hangs by its strap, then she tips over and slides to the net, or, held on a post, lifts off the floor.",
  keysHelp: "Wind tunnel: left and right change the wind (hold shift for bigger steps), 0 or space stops the fan; 1, 2 and 3 turn her head on, side on and tail on, and the square brackets turn her five degrees at a time; G changes the cow, N brings in the next guest, H takes her hat off, P puts her on the post; S, C and W show or hide the smoke, the pressure colours and the wake; drag to look round",
  extra: `<dl class="card" id="card"></dl>`,
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Wind tunnel controls">
  <div class="ctl-row wide"><span class="ctl-label">Wind</span><div class="slide"><input id="wind" type="range" min="0" max="1000" step="1" value="0" aria-label="Wind speed, from still air to 1,200 kilometres an hour"><i class="mark" id="mk-hat" data-t="hat" hidden></i><i class="mark lo" id="mk-tip" data-t="goes over" hidden></i><i class="mark hi" id="mk-hand" data-t="3,000 N" hidden></i><i class="mark" id="mk-fly" data-t="flies" hidden></i><i class="mark lo" id="mk-press" data-t="own weight in downforce" hidden></i></div><output id="wind-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Facing</span><button type="button" id="o0" aria-pressed="false" title="Nose to the wind (1)">Head on</button><button type="button" id="o90" aria-pressed="true" title="Side to the wind (2)">Side on</button><button type="button" id="o180" aria-pressed="false" title="Tail to the wind (3)">Tail on</button></div>
  <div class="ctl-row"><span class="ctl-label">Turn her</span><div class="slide"><input id="yaw" type="range" min="0" max="180" step="1" value="90" aria-label="How far she is turned from facing the wind, in degrees"></div><output id="yaw-out"></output></div>
  <div class="ctl-row wide"><span class="ctl-label">Cow</span><button type="button" data-pose="stand" aria-pressed="true">Gertie<small>standing</small></button><button type="button" data-pose="lie" aria-pressed="false">Lying down<small>low profile</small></button><button type="button" data-pose="brace" aria-pressed="false">Braced<small>legs wide</small></button><button type="button" data-pose="ball" aria-pressed="false">Spherical cow<small>as in physics</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Guests</span><button type="button" data-pose="f1" aria-pressed="false">F1 car<small>half-scale model</small></button><button type="button" data-pose="car" aria-pressed="false">City car<small>900 kg</small></button><button type="button" data-pose="tuk" aria-pressed="false">Tuk-tuk<small>three wheels</small></button><button type="button" data-pose="bike" aria-pressed="false">Motorbike<small>on its stand</small></button><button type="button" data-pose="bin" aria-pressed="false">Wheelie bin<small>empty</small></button><button type="button" data-pose="dunny" aria-pressed="false">Dunny<small>unoccupied</small></button><button type="button" data-pose="ply" aria-pressed="false">Sheet of ply<small>2.4 × 1.2 m</small></button><button type="button" data-pose="duck" aria-pressed="false">Giant duck<small>inflatable</small></button><button type="button" data-pose="drop" aria-pressed="false">Teardrop<small>680 kg</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Kit</span><button type="button" id="hat" aria-pressed="true" title="Hard hat on or off (H)">Hard hat</button><button type="button" id="post" aria-pressed="false" title="Put her on a post so she can only go up (P)">On a post</button></div>
  <div class="ctl-row"><span class="ctl-label">Show</span><button type="button" id="smoke" aria-pressed="true" title="Smoke (S)">Smoke</button><button type="button" id="paint" aria-pressed="true" title="Pressure colours (C)">Pressure</button><button type="button" id="wake" aria-pressed="true" title="The wake (W)">Wake</button></div>
  <div class="ctl-row"><span class="ctl-label">Fan</span><button type="button" id="stop" title="Stop the fan (0)">Stop</button><button type="button" id="gale" class="danger" title="Everything it has">Flat out</button></div>
</div>`;

const foot = footHtml({
  theme, slug: "wind-tunnel",
  real: "her size and weight (a mature Holstein is about 680 kg and 1.47 m at the shoulder: Oklahoma State University); drag and lift as half the density of the air times speed squared times a coefficient times an area, in sea-level air; the area she shows the wind, measured off this model from every angle; tipping as a balance of turning forces about her downwind feet; nearly 3,000 N to tip a cow by hand and 660 N for one person's push (Lillie and Boechler, University of British Columbia, 2005), against no more than 300 N a person (the biologist Steven Vogel); lift matching her weight at about 1,000 km/h nose to the wind (Siemens, Can cows fly?, 2015: the lift here is set to agree with it); a chin strap that has to let go at between 150 and 250 N (EN 397); a smooth ball's drag coefficient falling from about 0.5 to about 0.2 once its Reynolds number passes about 300,000. The guests: a Formula 1 car that makes its own weight of 795 kg in downforce at about 150 km/h (Mercedes-AMG F1), tested as the teams must test, as a scale model (theirs may be no more than 60 per cent, in no more than 50 m/s of wind: The Race); a tuk-tuk of 2,635 by 1,300 by 1,700 mm and 362 kg (Bajaj RE); a 240 litre wheelie bin of up to 1,100 by 580 by 740 mm (Test Valley Borough Council); a portable toilet about 2.3 m high and 90 to 115 kg empty (Satellite Industries); a flat plate's drag coefficient of 1.28 for the plywood and a streamlined section's 0.045 for the teardrop (NASA Glenn); boxy vehicles at 0.35 to 0.45 for the car (Wikipedia). The air is real too, in miniature: a three-dimensional lattice Boltzmann solver with her shape in it, which is where the smoke, the pressure colours, the wake and the swing of her tail come from.",
  made: "the drag coefficient of 1, which is a guess for a blunt body (we found no measured figure for a cow); how much less she lifts side on, tail on and lying down; her blocky shape (a real cow is rounder), where her weight sits and how wide she stands; the speed at which the hat leaves her head, and how hard the wind pulls on it once it is hanging; the density of a cow, taken as that of water to size the ball; how sharply the ball's drag steps down; for the guests, every drag coefficient not listed as real, all of their lift, and the weights of the car, the motorbike, the bin, the plywood and the duck; the racing car's drag, its weight as a model, and what its wings do side on and backwards. Sliding is left out: on a real floor she would skid before she tipped. The formula takes no notice of the speed of sound, so above about 400 km/h the forces are a rough guide. The air you see is thick toy air on a 12 cm grid, right in its shapes and not in its numbers, which is why the forces come from the formula and not from the smoke. The smoke and the dust are shown in slow motion, more slowed the harder it blows (the panel says by how much); the way she rocks before she goes, the shaking of the building and the mist that gathers on her near the speed of sound are for effect. No cows were harmed. Several hats were.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Wind Tunnel", fig: "Fig 36", hint: "Turn the wind up and see what goes first", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "Dame Gertrude Brisket-Kilolitre III, Chief Safety Officer, stands in a wind tunnel so that you do not have to. Turn the fan up and things go in order. Her hard hat lifts off at about 70 km/h and hangs by its chin strap; the strap lets go a couple of hundred km/h later. Side on to the wind she goes over at about 145. Spread her legs and it takes more; lie her down and it takes more again. Nose to the wind she lasts to about 340 before going over backwards. Put her on the post, where all she can do is go up, and at about 1,000 km/h the lift on her matches her weight and she flies: that figure comes from a real simulation, and it is four fifths of the speed of sound. Then there is the spherical cow of the physics joke, which gets easier to push through the air just as the breeze picks up. The smoke, the colours on her hide and the wake behind her all come from a small fluid solver running in your browser with her shape sitting in it. And when she steps out there are guests to put in her place: a half-scale Formula 1 car, a city car, a tuk-tuk, a motorbike, a wheelie bin, a dunny, a sheet of ply, a giant duck and a teardrop, each with its own weight and its own way of losing to the wind. The racing car is the odd one out: nose on, the wind holds it down.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
