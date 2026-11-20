import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 640;

// Truth: the convection numbers. TAB holds the heat (in watts, at a 40 K rise) carried off the fins, the glass and the rim in separate
// airflow simulations of this fitting (OpenFOAM, laminar buoyant flow, checked against the Bar-Cohen and Rohsenow channel relation and
// the Churchill and Chu flat plate relation). Radiation, the glass front and the 3 kg of aluminium are added as a simple network.
// Toy: the moving air on screen. It is a coarse live solve of the same side section, good for showing where the air goes and where it
// stalls, not for numbers. Also made up: the LED limits and the life rule of thumb, which belong to the real LED's datasheet.
const GEO = { NX: 96, NZ: 208, Z0: 30, W: 96, HF: 16, TB: 2, BODY: 14, WALLT: 7, WALLW: 124, WALLH: 150, DX: 0.0025 };
const NET = { Q: 65, n: 1.25, nChim: 1.5, nDead: 1.2, eta: 0.98, eMetal: 0.85, ePack: 0.88, eGlass: 0.9, eGuard: 0.3, hInt: 9.3, Rsp: 0.03, dSp: 5, dJ: 8, tjMax: 125, C: 2700 };
const TAB = {"v0": [67.4, 11.48, 5.27], "v10": [76.99, 11.76, 5.42], "v25": [77.72, 11.23, 5.16], "v50": [76.52, 11.26, 5.04], "v25t": [5.0, 10.47, 5.77], "v25b": [9.92, 11.03, 4.45], "v0t": [4.63, 10.56, 5.54], "v0b": [5.03, 11.0, 4.77], "h0": [1.96, 10.59, 4.71], "h10": [12.98, 11.15, 5.11], "h25": [12.53, 11.11, 5.4], "h50": [11.99, 11.08, 5.34], "h25t": [2.04, 10.52, 5.4], "h25b": [2.92, 10.97, 4.7], "h3_0": [6.17, 12.38, 4.95], "h3_25": [20.4, 12.66, 6.02], "v3_25t": [55.45, 12.89, 6.24]};
const START = { orient: 0, gap: 10, top: false, bot: false, side: false, amb: 40 };
const SPEED = 400;
const TOUR = [
  { c: { orient: 0, gap: 10, top: false, bot: false, side: false, amb: 40 }, hold: 11 },
  { c: { orient: 0, gap: 0, top: false, bot: false, side: false, amb: 40 }, hold: 10 },
  { c: { orient: 0, gap: 10, top: true, bot: false, side: false, amb: 40 }, hold: 11 },
  { c: { orient: 0, gap: 10, top: true, bot: false, side: true, amb: 40 }, hold: 12 },
  { c: { orient: 1, gap: 10, top: false, bot: false, side: false, amb: 40 }, hold: 12 },
  { c: { orient: 1, gap: 0, top: false, bot: false, side: true, amb: 40 }, hold: 14 },
  { c: { orient: 1, gap: 0, top: true, bot: true, side: true, amb: 50 }, hold: 16 }
];
const PLATE = { x: -22, y: -70, w: 142, d: 140, r: 8 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.8, 0), [-22, -70, 0], [120, 70, 0], [-7, -62, 156], [0, 62, 156]], W, H, { pad: 12, azimuth: 80, elevation: 18 });
const DATA = { W, H, P, PLATE };
Object.assign(DATA, { GEO, NET, TAB, TOUR, SPEED, start: START });
const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [36, 0, 76], plate: { ...D.PLATE, h: 12, foot: 5 }, shadowBox: [-32, -80, -18, 130, 80, 165] });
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
const G3 = D.GEO, NP = D.NET, TAB = D.TAB, TAU = Math.PI * 2, rn = () => Math.random();
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const q = (s) => document.querySelector(s), SIG = 5.67e-8;
const NX = G3.NX, NZ = G3.NZ, Z0 = G3.Z0, WF = G3.W, HF = G3.HF, TB = G3.TB, BODY = G3.BODY, HW = WF / 2;

// ---------------- the numbers: a thermal network fed by the airflow runs ----------------
// Convection off the fins comes from the simulated arrangements (TAB, watts at a 40 K rise). Radiation and the glass front are added here.
const lerp = (xs, ys, x) => { if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]); return ys[ys.length - 1]; };
function viewSquares(a, d) {
  if (d <= 0) return 1;
  const X = a / d, x2 = 1 + X * X;
  return (2 / (Math.PI * X * X)) * (Math.log(Math.sqrt((x2 * x2) / (1 + 2 * X * X))) + 2 * X * Math.sqrt(x2) * Math.atan(X / Math.sqrt(x2)) - 2 * X * Math.atan(X));
}
const END_FINS = 2 * 0.24 * 0.04 * 4.7 * 40;
function conv40(c) {
  const g = c.gap * 2.5, t = (k) => TAB[k][0];
  if (c.orient === 0) {
    let base = lerp([0, 10, 25, 50], [t("v0"), t("v10"), t("v25"), t("v50")], g), how = g === 0 || g === 10 || g === 25 || g === 50 ? "simulated" : "between simulated runs";
    if (c.top && c.bot) return { q: c.side ? 0 : END_FINS, how: "no through-flow" };
    if (c.top && !c.side) return { q: Math.max(base * lerp([0, 25], [t("v0t") / t("v0"), t("v3_25t") / t("v25")], g), 0), how: g === 0 || g === 25 ? "simulated" : "scaled from simulated runs" };
    if (c.top) { base *= lerp([0, 25], [t("v0t") / t("v0"), t("v25t") / t("v25")], g); how = g === 0 || g === 25 ? "simulated" : "scaled from simulated runs"; }
    else if (c.bot) { base *= lerp([0, 25], [t("v0b") / t("v0"), t("v25b") / t("v25")], g); how = g === 0 || g === 25 ? "simulated" : "scaled from simulated runs"; }
    if (c.side) base -= END_FINS * (g > 0 ? 0.6 : 1);
    return { q: Math.max(base, 0), how };
  }
  const closed = lerp([0, 10, 25, 50], [t("h0"), t("h10"), t("h25"), t("h50")], g), ends = Math.max(0, lerp([0, 25], [t("h3_0") - t("h0"), t("h3_25") - t("h25")], g));
  let qq, how = g === 0 || g === 10 || g === 25 || g === 50 ? "simulated" : "between simulated runs";
  if (c.top && c.bot) { qq = 0; how = "no through-flow"; }
  else if (c.top) { qq = closed * lerp([0, 25], [0.5, t("h25t") / t("h25")], g); how = g === 25 ? "simulated" : "scaled from simulated runs"; }
  else if (c.bot) { qq = closed * lerp([0, 25], [0.5, t("h25b") / t("h25")], g); how = g === 25 ? "simulated" : "scaled from simulated runs"; }
  else qq = closed;
  if (!c.side) qq += ends;
  return { q: Math.max(qq, 0), how };
}
function network(c) {
  const Ta = c.amb + 273.15, n = NP.n, cv = conv40(c), ref = c.orient === 0 ? TAB.v25 : TAB.h25, gl40 = ref[1], rim40 = ref[2];
  const W = 0.24, A = W * W, Arim = 4 * W * 0.04, Aface = W * 0.04, g = c.gap * 0.0025, F = viewSquares(W, g), guards = [c.top, c.bot, c.side, c.side];
  const rad = (e, a, T1, T2) => e * SIG * a * (T1 * T1 * T1 * T1 - T2 * T2 * T2 * T2);
  const flows = (Ts) => {
    const dT = Math.max(Ts - Ta, 0), fins = NP.eta * cv.q * Math.pow(dT / 40, c.orient === 0 && !c.bot && (!c.top || (!c.side && c.gap > 0)) ? NP.nChim : NP.nDead), rim = rim40 * Math.pow(dT / 40, n) + rad(NP.eMetal, Arim, Ts, Ta);
    let lo = Ta, hi = Ts, Tg = Ta;
    for (let i = 0; i < 26; i++) { Tg = 0.5 * (lo + hi); if (NP.hInt * A * (Ts - Tg) > (gl40 * Math.pow(Math.max(Tg - Ta, 0), n)) / Math.pow(40, n) + rad(NP.eGlass, A, Tg, Ta)) lo = Tg; else hi = Tg; }
    const front = NP.hInt * A * (Ts - Tg), esc = ((1 - F) * rad(NP.ePack, A, Ts, Ta)) / 4;
    let pack = 0, gd = 0;
    for (const on of guards) {
      if (!on) { pack += rad(NP.ePack, Aface, Ts, Ta) + esc; continue; }
      const Ag = W * (0.04 + g), ee = 1 / (1 / NP.ePack + 1 / NP.eGuard - 1); let a = Ta, b = Ts, Tq = Ta, qin = 0;
      for (let i = 0; i < 26; i++) { Tq = 0.5 * (a + b); qin = ee * SIG * (Aface + ((1 - F) * A) / 4) * (Math.pow(Ts, 4) - Math.pow(Tq, 4)); if (qin > 4 * Ag * (Tq - Ta) + rad(NP.eGuard, Ag, Tq, Ta)) a = Tq; else b = Tq; }
      gd += qin;
    }
    return { fins, rim, front, pack, gd, Tg, total: fins + rim + front + pack + gd };
  };
  let lo = Ta, hi = Ta + 400, Ts = Ta;
  for (let i = 0; i < 40; i++) { Ts = 0.5 * (lo + hi); if (flows(Ts).total < NP.Q) lo = Ts; else hi = Ts; }
  return { flows, Ta, steady: Ts, how: cv.how, q40: cv.q };
}
const spOf = (TsK) => TsK - 273.15 + NP.Rsp * NP.Q + NP.dSp, tjOf = (TsK) => spOf(TsK) + NP.dJ;

// ---------------- state ----------------
const cfg = { ...D.start };
let now = 0, last = 0, frame = 0, visible = true, touring = !still.matches, tourStep = -1, tourWait = 0, frameN = 0;
let net = network(cfg), Ts = net.Ta, simMin = 0, cooked = false, cookAt = -1, dead = 0, lit = 1, lastText = "", geoRev = 0, fl = net.flows(Ts), settleLeft = 0;
const ui = { orient: [...document.querySelectorAll("[data-orient]")], gap: q("#gap"), gapOut: q("#gap-out"), top: q("#g-top"), bot: q("#g-bot"), side: q("#g-side"), amb: q("#amb"), ambOut: q("#amb-out"),
  spFill: q("#sp-fill"), spOut: q("#sp-out"), tj: q("#tj"), heat: q("#heat"), settle: q("#settle"), board: q("#board"), tour: q("#tour"), shot: q("#shot"), cv: q("#thermo") };
const sliding = { gap: false, amb: false };
let lastShot = "";
const say = (t) => { if (t !== lastShot) { ui.shot.textContent = t; lastShot = t; } };
function syncUi() {
  if (!sliding.gap) ui.gap.value = String(cfg.gap); if (!sliding.amb) ui.amb.value = String(cfg.amb);
  ui.gapOut.textContent = cfg.gap === 0 ? "hard against" : (cfg.gap * 2.5).toFixed(cfg.gap % 2 ? 1 : 0) + " mm"; ui.ambOut.textContent = cfg.amb + " °C";
  ui.orient.forEach((b, i) => b.setAttribute("aria-pressed", String(i === cfg.orient)));
  ui.top.setAttribute("aria-pressed", String(cfg.top)); ui.bot.setAttribute("aria-pressed", String(cfg.bot)); ui.side.setAttribute("aria-pressed", String(cfg.side));
  const sp = spOf(Ts), tj = tjOf(Ts);
  ui.spFill.style.width = clamp(((sp - 20) / 140) * 100, 0, 100).toFixed(1) + "%"; ui.spFill.dataset.state = sp > 105 ? "bad" : sp > 85 ? "warn" : "ok"; ui.spOut.textContent = sp.toFixed(0) + " °C";
  const life = Math.pow(2, -(sp - 85) / 10);
  ui.tj.textContent = cooked ? "cooked at " + NP.tjMax + " °C" : tj.toFixed(0) + " °C · life ×" + (life >= 10 ? ">10" : life.toFixed(life < 1 ? 2 : 1)) + " vs 85 °C";
  ui.heat.textContent = cooked ? "LEDs dead: no heat going in" : "fins " + fl.fins.toFixed(0) + " W · front and rim " + (fl.front + fl.rim).toFixed(0) + " W · radiation off the fins " + (fl.pack + fl.gd).toFixed(0) + " W";
  ui.board.hidden = !cooked; ui.tour.setAttribute("aria-pressed", String(touring));
}

// ---------------- the picture: a live 2D airflow solve on the side section (wall on the left) ----------------
// Staggered grid, 2.5 mm cells. Buoyancy, semi-Lagrangian advection, Gauss-Seidel projection. Right behaviour, rough speeds.
const NC = NX * NZ, U = new Float32Array(NC), Wv = new Float32Array(NC), U2 = new Float32Array(NC), W2 = new Float32Array(NC), T = new Float32Array(NC), T2 = new Float32Array(NC), S = new Uint8Array(NC), KIND = new Uint8Array(NC), LEAK = new Float32Array(NC), PHI = new Float32Array(NC);
// KIND: 0 air, 1 hot metal, 2 glass, 3 wall or guard (no heat through it), 4 air between vertical fins (drag and heating)
const BUOY = (9.81 / 323 / G3.DX), DRAG = 3.56, KEX = 3.0, ALPHA = 2.7e-5 / (G3.DX * G3.DX);
function buildGrid() {
  const G = cfg.gap, xf0 = G + 1, xb0 = xf0 + HF, xh0 = xb0 + TB, xh1 = xh0 + BODY;
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const id = i + k * NX, inZ = k >= Z0 && k < Z0 + WF; let kind = 0;
    if (i === 0) kind = 3;
    else if (inZ && i >= xb0 && i < xh1 - 1) kind = 1;
    else if (inZ && i === xh1 - 1) kind = 2;
    else if (inZ && i >= xf0 && i < xb0) kind = cfg.orient === 0 ? 4 : (k - Z0) % 4 === 1 ? 1 : 0;
    if (cfg.top && k === Z0 + WF && i >= 1 && i < xh0) kind = 3;
    if (cfg.bot && k === Z0 - 1 && i >= 1 && i < xh0) kind = 3;
    KIND[id] = kind; S[id] = kind === 0 || kind === 4 ? 1 : 0;
    // with no side guards, the gap behind the fins is open to the room at both sides: a way out of this slice
    LEAK[id] = !cfg.side && G > 0 && kind === 0 && inZ && i >= 1 && i <= G ? 0.012 : 0;
    if (!S[id]) { U[id] = 0; Wv[id] = 0; }
  }
  PHI.fill(0); geoRev++;
}
function sample(F, x, z, ox, oz) {       // bilinear, field stored with offsets ox, oz inside the cell
  x = clamp(x - ox, 0, NX - 1.001); z = clamp(z - oz, 0, NZ - 1.001);
  const i = x | 0, k = z | 0, fx = x - i, fz = z - k, id = i + k * NX;
  return (1 - fx) * (1 - fz) * F[id] + fx * (1 - fz) * F[id + 1] + (1 - fx) * fz * F[id + NX] + fx * fz * F[id + NX + 1];
}
function flowStep(dt) {
  const TaC = cfg.amb, TsC = Ts - 273.15, TgC = fl.Tg - 273.15, sealH = cfg.orient === 1 && !cfg.side ? 0.12 : 0;
  // 1. buoyancy and the drag of the fin walls
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const id = i + k * NX; if (!S[id]) continue;
    if (S[id - NX]) Wv[id] += dt * BUOY * (0.5 * (T[id] + T[id - NX]) - TaC);
    if (KIND[id] === 4) { const d = 1 / (1 + dt * DRAG); Wv[id] *= d; U[id] *= d; }
    if (!S[id - 1]) U[id] = 0; if (!S[id - NX]) Wv[id] = 0;
  }
  // 2. projection. Last frame's pressure is applied first, so a column of trapped hot air stays balanced instead of creeping.
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const id = i + k * NX; if (!S[id]) continue; const p = PHI[id];
    U[id] -= S[id - 1] * p; U[id + 1] += S[id + 1] * p; Wv[id] -= S[id - NX] * p; Wv[id + NX] += S[id + NX] * p;
  }
  for (let it = 0; it < 22; it++) for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const id = i + k * NX; if (!S[id]) continue;
    const a = S[id - 1], b = S[id + 1], c = S[id - NX], d = S[id + NX], s4 = a + b + c + d; if (!s4) continue;
    const p = (-(U[id + 1] - U[id] + Wv[id + NX] - Wv[id] + LEAK[id] * PHI[id]) / (s4 + LEAK[id])) * 1.88;
    U[id] -= a * p; U[id + 1] += b * p; Wv[id] -= c * p; Wv[id + NX] += d * p; PHI[id] += p;
  }
  // open edges: let the flow through
  for (let k = 0; k < NZ; k++) { U[NX - 1 + k * NX] = U[NX - 2 + k * NX]; Wv[NX - 1 + k * NX] = Wv[NX - 2 + k * NX]; }
  for (let i = 1; i < NX; i++) { U[i] = U[i + NX]; Wv[i] = Wv[i + NX]; U[i + (NZ - 1) * NX] = U[i + (NZ - 2) * NX]; Wv[i + (NZ - 1) * NX] = Wv[i + (NZ - 2) * NX]; }
  // 3. carry velocity and temperature along
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const id = i + k * NX;
    if (S[id] && S[id - 1]) { const wAvg = 0.25 * (Wv[id] + Wv[id - 1] + Wv[id + NX] + Wv[id + NX - 1]); U2[id] = sample(U, i - dt * U[id], k + 0.5 - dt * wAvg, 0, 0.5); } else U2[id] = 0;
    if (S[id] && S[id - NX]) { const uAvg = 0.25 * (U[id] + U[id + 1] + U[id - NX] + U[id - NX + 1]); W2[id] = sample(Wv, i + 0.5 - dt * uAvg, k - dt * Wv[id], 0.5, 0); } else W2[id] = 0;
    if (S[id]) { const uc = 0.5 * (U[id] + U[id + 1]), wc = 0.5 * (Wv[id] + Wv[id + NX]); T2[id] = sample(T, i + 0.5 - dt * uc, k + 0.5 - dt * wc, 0.5, 0.5); }
  }
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const id = i + k * NX; U[id] = U2[id]; Wv[id] = W2[id]; if (S[id]) T[id] = T2[id]; }
  // 4. heat: solids hold their temperature, air conducts, fins warm the air between them
  const a = Math.min(0.2, ALPHA * dt);
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const id = i + k * NX, kd = KIND[id];
    if (kd === 1) { T[id] = TsC; continue; } if (kd === 2) { T[id] = TgC; continue; } if (kd === 3) continue;
    let acc = 0; const t0 = T[id];
    if (KIND[id - 1] !== 3) acc += T[id - 1] - t0; if (KIND[id + 1] !== 3) acc += T[id + 1] - t0; if (KIND[id - NX] !== 3) acc += T[id - NX] - t0; if (KIND[id + NX] !== 3) acc += T[id + NX] - t0;
    let tn = t0 + a * acc;
    if (kd === 4) tn += (TsC - tn) * (1 - Math.exp(-KEX * dt));
    else if (sealH && i <= cfg.gap + HF && k >= Z0 && k < Z0 + WF) tn += (TaC - tn) * sealH * dt;
    T2[id] = tn;
  }
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const id = i + k * NX; if (S[id]) T[id] = T2[id]; }
  for (let k = 0; k < NZ; k++) T[NX - 1 + k * NX] = TaC;
  for (let i = 0; i < NX; i++) { T[i] = TaC; T[i + (NZ - 1) * NX] = Wv[i + (NZ - 1) * NX] > 0 ? T[i + (NZ - 2) * NX] : TaC; }
}
function resetAir() { T.fill(cfg.amb); U.fill(0); Wv.fill(0); PHI.fill(0); }
// thermal-camera palette, 0 to 80 K above ambient
const PAL = new Uint8Array(256 * 3);
{ const st = [[0, 12, 16, 34], [0.18, 46, 34, 110], [0.4, 150, 40, 110], [0.62, 228, 84, 50], [0.82, 250, 170, 50], [1, 255, 246, 200]];
  for (let n = 0; n < 256; n++) { const t = n / 255; let j = 1; while (j < st.length - 1 && t > st[j][0]) j++; const a = st[j - 1], b = st[j], f = (t - a[0]) / (b[0] - a[0]); for (let c = 0; c < 3; c++) PAL[n * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f; } }
const hexOf = (rise) => { const n = clamp(Math.round((rise / 80) * 255), 0, 255) * 3, h = (v) => (v < 16 ? "0" : "") + v.toString(16); return "#" + h(PAL[n]) + h(PAL[n + 1]) + h(PAL[n + 2]); };
const CW = 64, CK0 = Z0 - 22, CH = 170, ctx2 = ui.cv.getContext("2d"), img = ctx2.createImageData(CW, CH);
function paint() {
  const d = img.data, TaC = cfg.amb;
  for (let kk = 0; kk < CH; kk++) for (let i = 0; i < CW; i++) {
    const id = i + (kk + CK0) * NX, o = (i + (CH - 1 - kk) * CW) * 4, kd = KIND[id];
    if (kd === 3) { d[o] = 96; d[o + 1] = 100; d[o + 2] = 108; }
    else { const n = clamp(Math.round(((T[id] - TaC) / 80) * 255), 0, 255) * 3; d[o] = PAL[n]; d[o + 1] = PAL[n + 1]; d[o + 2] = PAL[n + 2]; if (kd === 1 || kd === 2) { d[o] = Math.min(255, d[o] + 26); d[o + 1] = Math.min(255, d[o + 1] + 26); d[o + 2] = Math.min(255, d[o + 2] + 26); } }
    d[o + 3] = 255;
  }
  ctx2.putImageData(img, 0, 0);
}

// ---------------- tracers ----------------
const NPART = 440, parts = [], ORDER = Array.from({ length: 64 }, (_, i) => (i * 37 + 11) % 64);
function spawn(p) {
  const G = cfg.gap, r = rn();
  if (r < 0.55) { p.x = 1 + rn() * (G + HF); p.z = Z0 - 14 + rn() * (WF + 30); }
  else if (r < 0.8) { p.x = G + HF + TB + BODY + 1 + rn() * 10; p.z = Z0 - 8 + rn() * (WF + 30); }
  else { p.x = 1 + rn() * (G + HF + TB + BODY + 8); p.z = Z0 + WF + rn() * 40; }
  p.life = 0; p.max = 1.6 + rn() * 2.6; p.y = rn() < 0.5 ? -0.2 - rn() * 1.3 : -HW + 1 + rn() * (HW - 1.5); p.yFull = -HW + 1 + rn() * (WF - 2);
}
for (let i = 0; i < NPART; i++) { const p = {}; spawn(p); p.life = rn() * p.max; parts.push(p); }

// ---------------- geometry ----------------
const PAINT = "#474c54", ALU = "#aeb4bb", WALLC = "#b9b3a8";
const metalCol = () => (E.xrayOn ? hexOf(9 + (Ts - net.Ta) * 0.92) : PAINT);
function wallParts() {
  const o = [], t = G3.WALLT, h = G3.WALLH, w = G3.WALLW / 2;
  o.push(box(-t, 0, -w, 0, 0, h, WALLC, { mat: "concrete", bevel: 0.6 }), box(-t, 0, 0, w, 0, h, WALLC, { mat: "concrete", bevel: 0.6, xhide: true }));
  for (let z = 26; z < h; z += 26) o.push(box(-0.05, 0.12, -w, 0, z - 0.25, z + 0.25, "#9a9488", { bevel: 0, flat: true }), box(-0.05, 0.12, 0, w, z - 0.25, z + 0.25, "#9a9488", { bevel: 0, flat: true, xhide: true }));
  return o;
}
function sinkParts() {
  const o = [], G = cfg.gap, x0 = G, x1 = G + HF, xb = x1 + TB, col = metalCol(), M = { mat: E.xrayOn ? "matte" : "paint", bevel: 0.25 }, emit = E.xrayOn ? { emit: [col, 0.05] } : {};
  o.push(box(x1, xb, -HW, 0, Z0, Z0 + WF, col, { ...M, ...emit }), box(x1, xb, 0, HW, Z0, Z0 + WF, col, { ...M, ...emit, xhide: true }));
  if (cfg.orient === 0) for (let i = 0; i < 24; i++) { const y = -46 + 4 * i; o.push(box(x0, x1, y - 0.4, y + 0.4, Z0, Z0 + WF, col, { ...M, bevel: 0.1, ...emit, ...(y > 0 ? { xhide: true } : {}) })); }
  else for (let j = 0; j < 24; j++) { const z = Z0 + 1.5 + 4 * j; o.push(box(x0, x1, -HW, 0, z - 0.4, z + 0.4, col, { ...M, bevel: 0.1, ...emit }), box(x0, x1, 0, HW, z - 0.4, z + 0.4, col, { ...M, bevel: 0.1, ...emit, xhide: true })); }
  // mounting lugs and standoff bolts
  for (const sy of [-1, 1]) for (const z of [Z0 + 8, Z0 + WF - 8]) o.push(box(x1, xb, sy > 0 ? HW : -HW - 7, sy > 0 ? HW + 7 : -HW, z - 4, z + 4, E.xrayOn ? col : PAINT, { ...M, ...(sy > 0 ? { xhide: true } : {}) }), tube([[0, sy * (HW + 3.5), z], [xb + 1.2, sy * (HW + 3.5), z]], 1.1, "#c9ced3", { seg: 8, mat: "steel", ...(sy > 0 ? { xhide: true } : {}) }));
  return o;
}
function bodyParts() {
  const o = [], xb = cfg.gap + HF + TB, xf = xb + BODY, col = metalCol(), M = { mat: E.xrayOn ? "matte" : "paint", bevel: 0.3 }, w = 1.4;
  const half = (y0, y1, hide) => { const X = hide ? { xhide: true } : {}, ys = hide ? y1 : y0;
    o.push(box(xb, xf, y0, y1, Z0 + WF - w, Z0 + WF, col, { ...M, ...X }), box(xb, xf, y0, y1, Z0, Z0 + w, col, { ...M, ...X }), box(xb, xf, ys - (hide ? w : 0), ys + (hide ? 0 : w), Z0 + w, Z0 + WF - w, col, { ...M, ...X }));
    o.push(box(xb, xb + 0.7, y0 + (hide ? 0 : w), y1 - (hide ? w : 0), Z0 + w, Z0 + WF - w, "#e9ece6", { mat: "matte", bevel: 0, ...X }));
    o.push(box(xf - 1, xf, y0 + (hide ? 0 : w), y1 - (hide ? w : 0), Z0 + w, Z0 + WF - w, "#cfe6f2", { mat: "glass", opacity: 0.22, bevel: 0, ...X })); };
  half(-HW, 0, false); half(0, HW, true);
  return o;
}
function ledParts() {
  const o = [], xb = cfg.gap + HF + TB + 0.7, n = 8;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const y = -HW + 9 + (a * (WF - 18)) / (n - 1), z = Z0 + 9 + (b * (WF - 18)) / (n - 1), id = a * n + b, off = cooked && ORDER[id] / 64 < dead;
    o.push(box(xb, xb + 0.5, y - 1.6, y + 1.6, z - 1.6, z + 1.6, off ? "#3a2a1c" : "#fff3c4", { bevel: 0, flat: true, ...(off ? {} : { emit: ["#fff0b8", 1.4 * lit] }), ...(y > 0 ? { xhide: true } : {}) })); }
  return o;
}
function guardParts() {
  const o = [], xb = cfg.gap + HF + TB, c = "#cfd4d9", M = { mat: "steel", bevel: 0.15 };
  if (cfg.top) o.push(box(0, xb, -HW - 1, 0, Z0 + WF, Z0 + WF + 1, c, M), box(0, xb, 0, HW + 1, Z0 + WF, Z0 + WF + 1, c, { ...M, xhide: true }));
  if (cfg.bot) o.push(box(0, xb, -HW - 1, 0, Z0 - 1, Z0, c, M), box(0, xb, 0, HW + 1, Z0 - 1, Z0, c, { ...M, xhide: true }));
  if (cfg.side) o.push(box(0, xb, -HW - 1, -HW, Z0, Z0 + WF, c, M), box(0, xb, HW, HW + 1, Z0, Z0 + WF, c, { ...M, xhide: true }));
  return o;
}
function poolParts() { const x0 = cfg.gap + HF + TB + BODY, ring = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; ring.push([x0 + 40 + 30 * Math.cos(a), 44 * Math.sin(a)]); } return [prism(ring, "z", 0.02, 0.12, "#fff1c9", { flat: true, bevel: 0, opacity: 0.05 + 0.13 * lit, emit: ["#fff1c9", 0.012 * lit] })]; }
let fx = [];
function draw(dt = 0) {
  const G = cfg.gap, xf = G + HF + TB + BODY, tb = Math.round(Ts - net.Ta), X = E.xrayOn ? 1 : 0, PL = D.PLATE;
  const key = cfg.orient * 1e6 + G * 1e4 + (cfg.top ? 4 : 0) * 100 + (cfg.bot ? 2 : 0) * 100 + (cfg.side ? 1 : 0) * 100 + X;
  const objs = [{ cache: "wall", rev: 0, parts: wallParts }, { cache: "sink", rev: key * 200 + (X ? tb : 0), parts: sinkParts }, { cache: "body", rev: key * 200 + (X ? tb : 0), parts: bodyParts },
    { cache: "leds", rev: G * 1e5 + Math.round(lit * 30) * 100 + (cooked ? Math.round(dead * 64) + 1 : 0), parts: ledParts }, { cache: "guards", rev: key, parts: guardParts }];
  if (lit > 0.03) objs.push({ cache: "pool", rev: G * 100 + Math.round(lit * 20), parts: poolParts });
  let svg = E.render(objs);
  // the beam
  if (lit > 0.02) for (const s of [[5, 24, 0.1], [22, 38, 0.06], [48, 54, 0.04], [84, 72, 0.025]]) E.sprite([xf + s[0], E.xrayOn ? -HW / 2 : 0, Z0 + WF / 2 - s[0] * 0.25], s[1], "#fff1c9", s[2] * lit * (lightTheme ? 0.6 : 1), true, 1);
  // tracers: carried by the live airflow on the side section
  const cut = E.xray > 0.5, TaC = cfg.amb;
  for (const p of parts) {
    if (dt > 0) { const u = sample(U, p.x, p.z, 0, 0.5), w = sample(Wv, p.x, p.z, 0.5, 0); p.x += u * dt; p.z += w * dt; p.life += dt;
      const i = p.x | 0, k = p.z | 0; if (p.life > p.max || i < 1 || i >= NX - 1 || k < 1 || k >= NZ - 1 || !S[i + k * NX]) { spawn(p); continue; } }
    const t = p.life / p.max, a = Math.min(1, t * 6) * Math.min(1, (1 - t) * 4), rise = sample(T, p.x, p.z, 0.5, 0.5) - TaC, inFin = cfg.orient === 0 && p.x > G + 1 && p.x < G + 1 + HF && p.z > Z0 && p.z < Z0 + WF;
    let y = cut ? p.y : p.yFull;
    if (inFin && !(cut && y > -1.7)) y = -44 + 4 * Math.round((y + 44) / 4);      // sits between two fins
    if (cut && y > -0.2) y = -0.2;
    E.sprite([p.x - 1, y, p.z], lightTheme ? 1.45 : 1.25, rise < 4 ? (lightTheme ? "#1f5fc0" : "#8ec2ff") : hexOf((lightTheme ? 26 : 18) + rise * 0.85), a, !lightTheme, 1);
  }
  // smoke when the board cooks
  if (cooked && dt > 0 && now - cookAt < 5 && rn() < 0.6) fx.push({ p: [xf - 4 + rn() * 6, -HW + rn() * WF * (cut ? 0.5 : 1), Z0 + WF - 4], v: [(rn() - 0.3) * 14, (rn() - 0.5) * 10, 26 + rn() * 26], life: 0, max: 1.6 + rn() * 1.4 });
  fx = fx.filter((p) => { p.life += dt; if (p.life > p.max) return false; const t = p.life / p.max; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt; E.sprite(p.p, 5 + 18 * t, lightTheme ? "#70757d" : "#c9ced6", (lightTheme ? 0.4 : 0.26) * (1 - t)); return true; });
  // lettering
  const lab = (p, cls, txt) => { const s = E.project(p); svg += '<text class="mk-lab ' + cls + '" text-anchor="middle" x="' + s[0].toFixed(1) + '" y="' + s[1].toFixed(1) + '">' + txt + "</text>"; };
  lab([G + HF / 2, -HW - 1, Z0 + WF + (cfg.top ? 16 : 11)], "gl", cooked ? "cooked" : spOf(Ts).toFixed(0) + " °C");
  const m2 = E.faceMatrix([PL.x + PL.w - 70, PL.y + PL.d - 13, 0.05], [1, 0, 0], [0, 1, 0]);
  if (m2) svg += '<g transform="' + m2 + '"><text class="pt bench" x="0" y="5" font-size="5">THERMAL TEST WALL</text></g>';
  if (sceneG.innerHTML !== svg) sceneG.innerHTML = svg;
  if (cooked && now - cookAt < 0.5) { const A = 4 * Math.exp(-(now - cookAt) / 0.15); setShake(A * Math.sin(now * 90), A * Math.cos(now * 71)); } else setShake(0, 0);
  const hh = Math.floor(simMin / 60), mm = Math.floor(simMin % 60), text = cooked ? "LED board cooked · junction passed " + NP.tjMax + " °C" : "solder point " + spOf(Ts).toFixed(0) + " °C · " + hh + " h " + (mm < 10 ? "0" : "") + mm + " min";
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuetext", text);
}

// ---------------- what to say about it ----------------
function describe() {
  const g0 = cfg.gap === 0, sp = spOf(net.steady), tj = tjOf(net.steady); let s;
  if (cfg.orient === 0) {
    if (cfg.top && cfg.bot) s = "Vertical fins, boxed in top and bottom: every chimney has a lid and no inlet. Nothing flows through.";
    else if (cfg.top && !cfg.side && !g0) s = "Top guard, but the sides are open and there is a gap behind: the air runs up the channels, turns under the lid and squeezes out sideways. Most of the cooling survives.";
    else if (cfg.top) s = "The top guard has put a lid on every chimney" + (cfg.side ? " and the side guards have shut the only other way out" : ", and hard against the wall there is no way round it") + ". The channels fill with hot air and stall.";
    else if (cfg.bot) s = "Bottom guard: the chimneys have lost their inlet. Cool air has to come down the same channel the hot air is leaving by, and mostly it doesn't.";
    else s = "Vertical fins: every channel is a chimney. Cool air comes in at the bottom, runs up between the fins and out of the top" + (g0 ? ". Hard against the wall, the wall just becomes the fourth side of each chimney." : ".");
  } else {
    if (g0 && cfg.side) s = "Horizontal fins, hard against the wall, ends covered: every slot is a sealed pocket of still air. The fins might as well not be there.";
    else if (g0) s = "Horizontal fins hard against the wall: each slot is a dead-end tunnel. Air can only swap in and out of the open ends, and barely does.";
    else if (cfg.top && cfg.bot) s = "Horizontal fins with the gap closed top and bottom: nothing gets through.";
    else s = "Horizontal fins: every fin is a shelf across the way the hot air wants to go. A draught runs up the gap behind them and only touches the tips" + (cfg.top ? ", and the top guard has blocked even that." : cfg.side ? "." : ". A little more leaks out of the open ends.");
  }
  s += " Settles at " + sp.toFixed(0) + " °C at the solder point, about " + tj.toFixed(0) + " °C at the junction";
  s += tj >= NP.tjMax ? ": past the " + NP.tjMax + " °C limit. Cooked." : sp > 105 ? ": more than 20 K over the usual 85 °C design point. Life is going fast." : sp > 85 ? ": over the usual 85 °C design point, and paying for it in life." : ": comfortable.";
  return s + " (" + net.how + ")";
}
function reconfig(resetT) { net = network(cfg); buildGrid(); if (resetT) { Ts = net.Ta; simMin = 0; resetAir(); } fl = net.flows(Ts); if (!cooked) say(describe()); }
function step(dt) {
  // the metal: 3 kg of aluminium, on a clock running 400 times fast
  const fast = settleLeft > 0 ? 6 : 1; settleLeft = Math.max(0, settleLeft - dt);
  let left = dt * D.SPEED * fast; const Qin = cooked ? 0 : NP.Q;
  while (left > 0) { const h = Math.min(left, 20); fl = net.flows(Ts); Ts += ((Qin - fl.total) / NP.C) * h; left -= h; }
  Ts = Math.max(Ts, net.Ta); simMin += (dt * D.SPEED * fast) / 60;
  if (!cooked && tjOf(Ts) >= NP.tjMax) { cooked = true; cookAt = now; dead = 0; say("Cooked. The junction went past " + NP.tjMax + " °C and the LEDs have started dropping out. No airflow, no light. Fit a new board, then give the fins some air."); }
  if (cooked) { dead = Math.min(1, dead + dt * 0.35); lit = Math.max(0, 1 - dead * 1.15); } else lit = Math.min(1, lit + dt);
  flowStep(Math.min(dt, 1 / 30));
}

// ---------------- running it ----------------
const TOUR = D.TOUR;
function tick(t) {
  const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60;
  last = t; now += dt; frameN++;
  if (touring) {
    tourWait -= dt;
    const st = TOUR[Math.max(0, tourStep)], settled = Math.abs(NP.Q - fl.total) < 1.2;
    if (tourStep < 0 || tourWait <= 0 || (cooked && now - cookAt > 5.5) || (settled && tourWait < st.hold - 7)) {
      tourStep = (tourStep + 1) % TOUR.length; const s = TOUR[tourStep]; Object.assign(cfg, s.c); cooked = false; tourWait = s.hold; reconfig(tourStep === 0); settleLeft = s.hold;
    }
  }
  step(dt);
  draw(dt); if (frameN % 2 === 0) paint(); syncUi();
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const takeOver = () => { touring = false; };
const set = (k, v) => { takeOver(); cfg[k] = v; reconfig(false); run(); };
const turn = () => set("orient", 1 - cfg.orient);
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
for (const k of ["gap", "amb"]) {
  ui[k].addEventListener("input", () => { sliding[k] = true; set(k, +ui[k].value); });
  ui[k].addEventListener("change", () => { sliding[k] = false; run(); });
}
ui.orient.forEach((b, i) => b.addEventListener("click", () => set("orient", i)));
ui.top.addEventListener("click", () => set("top", !cfg.top)); ui.bot.addEventListener("click", () => set("bot", !cfg.bot)); ui.side.addEventListener("click", () => set("side", !cfg.side));
ui.settle.addEventListener("click", () => { takeOver(); settleLeft = 12; run(); });
ui.board.addEventListener("click", () => { takeOver(); cooked = false; dead = 0; Ts = net.Ta; simMin = 0; resetAir(); say("New LED board fitted, everything back to ambient. " + describe()); run(); });
ui.tour.addEventListener("click", () => { touring = !touring; if (touring) { tourStep = -1; tourWait = 0; } run(); });
onTap(turn);
stage.addEventListener("keydown", (ev) => {
  const map = { x: () => { setX(!E.xrayOn); geoRev++; run(); }, X: () => { setX(!E.xrayOn); run(); }, o: turn, O: turn, ArrowRight: () => set("gap", clamp(cfg.gap + 1, 0, 20)), ArrowLeft: () => set("gap", clamp(cfg.gap - 1, 0, 20)), ArrowUp: () => set("amb", clamp(cfg.amb + 1, 20, 55)), ArrowDown: () => set("amb", clamp(cfg.amb - 1, 20, 55)),
    t: () => set("top", !cfg.top), b: () => set("bot", !cfg.bot), s: () => set("side", !cfg.side), " ": () => ui.settle.click(), Enter: () => ui.settle.click() };
  if (map[ev.key]) { ev.preventDefault(); map[ev.key](); }
});
window.__fig = { E, x: setX, freeze: () => { visible = false; cancelAnimationFrame(frame); frame = 0; }, set: (o) => { takeOver(); Object.assign(cfg, o); cooked = false; reconfig(false); }, settle: () => { Ts = net.steady; fl = net.flows(Ts); }, net: () => ({ steady: net.steady - 273.15, sp: spOf(net.steady), tj: tjOf(net.steady), how: net.how, q40: net.q40, f: net.flows(net.steady) }),
  air: () => { let m = 0, wsum = 0, n = 0; for (let k = Z0; k < Z0 + WF; k++) for (let i = 1; i <= cfg.gap + HF; i++) { const id = i + k * NX; if (S[id]) { wsum += Wv[id]; n++; m = Math.max(m, Math.abs(Wv[id])); } } return { meanW: +((wsum / Math.max(1, n)) * G3.DX).toFixed(3), maxW: +(m * G3.DX).toFixed(3) }; } };
setX(true); buildGrid(); resetAir(); say(describe()); syncUi(); draw(); paint();

`;

const CSS = `.pt{font-family:var(--anatomy-mono);fill:#23262b;font-weight:700}.pt.bench{fill:var(--anatomy-muted);font-weight:600;letter-spacing:.08em;opacity:.8}
.gl{font-size:calc(13px*var(--mk-ts,1))}
@media (min-width:561px){.mk-hint{top:46px}}
.thermo{position:absolute;left:14px;top:48px;width:112px;padding:6px 6px 4px;border-radius:10px;background:#0b0d12;border:1px solid rgba(255,255,255,.12);pointer-events:none;box-shadow:0 6px 18px rgba(0,0,0,.25)}
.thermo canvas{display:block;width:100%;height:auto;border-radius:5px}
.thermo span{display:block;margin-top:4px;font:500 9.5px/1.25 var(--anatomy-mono);letter-spacing:.04em;text-transform:uppercase;color:#aab2bf;text-align:center}
.thermo i{display:block;height:5px;margin-top:4px;border-radius:3px;background:linear-gradient(90deg,#0c1022,#2e226e,#96286e,#e45432,#faaa32,#fff6c8)}
.thermo b{display:flex;justify-content:space-between;font:500 8.5px/1.4 var(--anatomy-mono);color:#8b93a1}
@media (max-width:560px){.thermo{width:62px;top:auto;bottom:58px;left:10px;padding:4px}.thermo span{font-size:7.5px}.thermo b{display:none}}
.ctl .res{min-width:0;flex:1;text-align:left;font-weight:600;color:var(--anatomy-strong)}.ctl .res.small{font-weight:500;font-size:.86em}
.fill[data-state="warn"]{background:#e2a03a}`;

const stage = stageHtml({
  W, H, fig: "Fig 31", title: "LED floodlight heatsink on a wall", xray: true,
  label: "A square LED floodlight bolted to a test wall, fins on its back facing the wall and its lit glass front facing the room. A cutaway view slices the fitting and the wall in half to show the fins, coloured by temperature, with tracer dots carried by the air: rising between vertical fins, or stuck between horizontal ones. A small thermal picture shows the same side section. Guards can be fitted over the top, bottom and sides of the fin pack, and with the airflow cut off the fitting heats up until the LEDs fail.",
  keysHelp: "LED floodlight on a wall: drag to rotate, X for the cutaway and thermal view, tap or O turns the fitting 90 degrees; left and right change the wall gap, up and down the ambient, T, B and S fit the top, bottom and side guards, space skips ahead",
  extra: `<div class="thermo" aria-hidden="true"><canvas id="thermo" width="64" height="170"></canvas><i></i><b><em>ambient</em><em>+80 K</em></b><span>air, side section</span></div>`,
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Floodlight mounting controls">
  <div class="ctl-row"><span class="ctl-label">Fins</span><button type="button" data-orient="0" aria-pressed="true">Vertical</button><button type="button" data-orient="1" aria-pressed="false">Horizontal</button></div>
  <div class="ctl-row"><span class="ctl-label">Wall gap</span><div class="slide"><input id="gap" type="range" min="0" max="20" step="1" value="${START.gap}" aria-label="Gap between the fin tips and the wall, in steps of 2.5 millimetres"></div><output id="gap-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Guards</span><button type="button" id="g-top" aria-pressed="false">Top</button><button type="button" id="g-bot" aria-pressed="false">Bottom</button><button type="button" id="g-side" aria-pressed="false">Sides</button></div>
  <div class="ctl-row"><span class="ctl-label">Ambient</span><div class="slide"><input id="amb" type="range" min="20" max="55" step="1" value="${START.amb}" aria-label="Ambient air temperature in degrees Celsius"></div><output id="amb-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Solder point</span><div class="meter" aria-hidden="true"><span id="sp-fill" class="fill"></span><span class="mark" style="left:46.4%" data-label="85"></span><span class="mark" style="left:60.7%" data-label="105"></span></div><output id="sp-out">0 °C</output></div>
  <div class="ctl-row"><span class="ctl-label">Junction</span><output id="tj" class="res"></output></div>
  <div class="ctl-row"><span class="ctl-label">65 W out by</span><output id="heat" class="res small"></output></div>
  <div class="ctl-row"><span class="ctl-label">Run</span><button type="button" id="settle">Skip ahead</button><button type="button" id="board" class="danger" hidden>Fit new board</button><button type="button" id="tour" aria-pressed="true">Demo tour</button></div>
</div>`;

const foot = footHtml({
  theme, slug: "led-heatsink",
  real: "the temperatures. The heat carried off the fins in each arrangement comes from separate airflow simulations of this exact fitting (laminar buoyant flow, checked against the standard channel and flat-plate relations), with radiation, the glass front and the weight of the aluminium added on top. The tag after each verdict says whether that arrangement was simulated or scaled from ones that were.",
  made: "the moving air and the limits. The tracers and the thermal picture are a coarse live solve of the side section: right about where the air goes and where it stalls, rough on speed. The 125 °C junction limit, the 13 K from heatsink to junction and the life rule (halves every 10 K over 85 °C) are placeholders for the real LED's datasheet. The metal's clock runs 400 times fast. A generic fitting, so check a real one with thermocouples.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "LED floodlight heatsink on a wall", fig: "Fig 31", hint: "Tap: turn it 90°", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "A 100 W LED floodlight turns roughly two thirds of its power into heat, and the only thing between the LEDs and an early death is the air moving over the fins on its back. Hot air wants to go straight up. Fins that run vertically give it 24 little chimneys to do that in, even with the fitting hard against a wall. Turn the same fitting 90 degrees and every fin becomes a shelf across the way out: the air between the fins sits still and the fins stop working. Spray guards are the other trap. A cover over the top of vertical fins puts a lid on every chimney, which only works if the hot air can still squeeze out sideways through a gap behind. Covers over the ends of horizontal fins against a wall seal the heatsink in a box of still air. The fitting on screen is a generic one, so the temperatures are for it, not for yours.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
