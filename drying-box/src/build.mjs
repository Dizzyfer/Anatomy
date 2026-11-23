import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 640;

// Truth: how meat dries. Water leaves the surface at a rate set by how much drier the passing air is than the meat's skin, and water from
// the middle has to creep out to replace it. A study drying biltong at 22 to 25 degC and 55 % humidity with a fan lost up to 60 % of the
// weight in up to 8 days (Karolenko et al., 2020), which is what the good settings here are tuned to. Moulds need a water activity of
// about 0.80 and ordinary bacteria about 0.91 (FAO).
// Toy: every coefficient. The moisture curve of the meat, how fast water creeps through it, how much a dried skin blocks it, the mould and
// spoilage clocks, and the flies. The air is a coarse live solve of a slice through the box. Do not cure meat off this.
const GEO = { NX: 96, NZ: 120, I0: 8, K0: 10, BW: 80, BH: 100, HD: 30, NS: 6, DX: 0.005, SZ0: 43, SZ1: 86, VENT: 12, SHZ: 16, SHW: 10, RACK: 0.2, BAFZ: 92, BAFW: 20, VFAN: 200, AREF: 14, DEPTH: 0.3, UW: 3, ROOM_T: 22 };
const MEAT = { X0: 3.0, A: 0.22, B: 0.75, D0: 4e-9, a: 1.5, XC: 0.5, PW: 2.5, rhoD: 265, H0: 4.5, HC: 7, HR: 5, mouldRH: 0.8, mouldDays: 2, offAw: 0.91, offDays: 5, cookDays: 0.4 };
const START = { fan: 60, vent: 60, lamp: 25, th: 20, rh: 55, net: true };
const SPEED = 14400;
const TOUR = [
  { fan: 60, vent: 60, lamp: 25, th: 20, rh: 55, net: true },
  { fan: 0, vent: 10, lamp: 0, th: 20, rh: 80, net: true },
  { fan: 40, vent: 100, lamp: 250, th: 30, rh: 25, net: true },
  { fan: 60, vent: 60, lamp: 25, th: 40, rh: 55, net: true },
  { fan: 60, vent: 60, lamp: 25, th: 20, rh: 55, net: false }
];
const VERDICT = {
  ready: { tag: "ready", say: "Ready on day #D: #L % of the weight gone, dark and firm outside, still a little soft in the middle (#M % water). Take it down now, or leave it hanging and it dries into sticks." },
  sticks: { tag: "dry as a stick", say: "Day #D and #L % gone: dry right through. It snaps instead of bending. Some people want exactly that." },
  mould: { tag: "mouldy", say: "Mould, day #D. The air against the meat sat above 80 % humidity for too long and something furry moved in. It needs more air through the box, or drier air." },
  off: { tag: "gone off", say: "Gone off, day #D. The middle was still #M % water, wet enough for bacteria, and it stayed that way too long. Cut it thinner, or get the water out faster." },
  hard: { tag: "case-hardened", say: "Case-hardened, day #D. The outside dried into a skin that hardly lets water through, so the middle is still #M % water and has gone off behind it. Less heat, and let the middle keep up." },
  flies: { tag: "fly-blown", say: "Fly-blown, day #D. No net on the vents, so the flies got to it first. That batch is theirs now." },
  cooked: { tag: "cooked", say: "Cooked, day #D. It is #T °C in there. That is not drying, that is a very slow oven: grey outside, and the fat is running." },
  slow: { tag: "going nowhere", say: "Two weeks and only #L % gone. It is not drying, it is just hanging there. More air, drier air, or thinner meat." }
};
const PLATE = { x: -24, y: -50, w: 130, d: 100, r: 8 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.8, 0), [-24, -50, 0], [106, 50, 0], [-2, -32, 122], [82, 32, 122]], W, H, { pad: 14, azimuth: 76, elevation: 15 });
const DATA = { W, H, P, PLATE };
Object.assign(DATA, { GEO, MEAT, TOUR, SPEED, VERDICT, start: START });
const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [40, 0, 56], plate: { ...D.PLATE, h: 12, foot: 5 }, shadowBox: [-34, -60, -18, 116, 60, 130] });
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
const G3 = D.GEO, M = D.MEAT, TAU = Math.PI * 2, rn = () => Math.random();
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const q = (s) => document.querySelector(s);
const NX = G3.NX, NZ = G3.NZ, I0 = G3.I0, K0 = G3.K0, BW = G3.BW, BH = G3.BH, HD = G3.HD, NS = G3.NS, DX = G3.DX;

// ---------------- the meat: water leaving the surface, and water creeping out from the middle ----------------
// X is kilograms of water per kilogram of dry meat. Raw lean beef is about 3 (75 % water).
const psat = (T) => 610.94 * Math.exp((17.625 * T) / (T + 243.04));
const wsat = (T, aw) => { const p = Math.min((aw === undefined ? 1 : aw) * psat(T), 60000); return (622 * p) / (101325 - p); };      // grams of vapour per kg of dry air
const awOf = (X) => 1 / (1 + Math.pow(M.A / Math.max(X, 1e-4), 1 / M.B));                                            // how "wet" the meat looks to the air (and to microbes)
const diff = (X, T) => M.D0 * Math.exp(-M.a * (1 - X / M.X0)) * Math.pow(X / (X + M.XC), M.PW) * Math.exp(0.04 * (T - 22));   // a dried skin lets very little through
const NN = 10, wet = (X) => (100 * X) / (1 + X);
function newStrip(j) { return { j, X: new Float64Array(NN).fill(M.X0), mould: 0, off: 0, cook: 0, J: 0, rh: 0.5, v: 0, T: 22 }; }
function dryStrip(s, th, simDt) {
  // explicit diffusion across the half thickness; node NN-1 is the skin
  const dx = th / 2 / NN, Dm = M.D0 * Math.exp(0.04 * (s.T - 22)), n = Math.max(1, Math.ceil(simDt / ((0.4 * dx * dx) / Dm))), h = simDt / n, X = s.X, Dn = new Float64Array(NN);
  const hc = M.H0 + M.HC * Math.pow(s.v, 0.6), km = hc / 1200, wa = s.rh * wsat(s.T);
  for (let it = 0; it < n; it++) {
    // the skin sits colder than the air because evaporating costs heat: find the temperature where the two balance
    let lo = s.T - 30, hi = s.T, J = 0; const aws = awOf(X[NN - 1]);
    for (let r = 0; r < 9; r++) { const Ts = 0.5 * (lo + hi); J = Math.max(0, (km * 1.2 * (wsat(Ts, aws) - wa)) / 1000); if (Ts - s.T + (J * 2.45e6) / (hc + M.HR) > 0) hi = Ts; else lo = Ts; }      // damp air stops the drying; it never puts water back
    s.J = J;
    for (let i = 0; i < NN; i++) Dn[i] = diff(X[i], s.T);
    let fl = 0;
    for (let i = 0; i < NN; i++) {
      const fr = i === NN - 1 ? -J / M.rhoD : ((2 * Dn[i] * Dn[i + 1]) / (Dn[i] + Dn[i + 1])) * ((X[i + 1] - X[i]) / dx), xi = X[i];
      X[i] = clamp(xi + (h * (fl + fr)) / dx, 0.02, M.X0); fl = -fr;
    }
  }
}
const lossOf = (s) => { let a = 0; for (let i = 0; i < NN; i++) a += s.X[i]; return 1 - 0.25 * (1 + a / NN); };

// ---------------- state ----------------
const cfg = { ...D.start };
let now = 0, last = 0, frame = 0, visible = true, touring = !still.matches, tourStep = -1, tourWait = 0, frameN = 0;
let strips = [], day = 0, verdict = "", verdictAt = -1, fast = false, flyIdx = 0, boxT = 22, boxRH = 0.5, geoRev = 0, fanAng = 0, flowUp = 0;
const ui = { fan: q("#fan"), fanOut: q("#fan-out"), vent: q("#vent"), ventOut: q("#vent-out"), lamp: q("#lamp"), lampOut: q("#lamp-out"), th: q("#th"), thOut: q("#th-out"), rh: q("#rh"), rhOut: q("#rh-out"), net: q("#net"),
  lFill: q("#l-fill"), lOut: q("#l-out"), mFill: q("#m-fill"), mOut: q("#m-out"), skin: q("#skin"), air: q("#air"), fresh: q("#fresh"), skip: q("#skip"), tour: q("#tour"), shot: q("#shot"), cv: q("#humid") };
const sliding = { fan: false, vent: false, lamp: false, th: false, rh: false };
let lastShot = "";
const say = (t) => { if (t !== lastShot) { ui.shot.textContent = t; lastShot = t; } };
const meanLoss = () => strips.reduce((a, s) => a + lossOf(s), 0) / NS, worst = (k) => strips.reduce((a, s) => Math.max(a, s[k]), 0);
function syncUi() {
  for (const k of ["fan", "vent", "lamp", "th", "rh"]) if (!sliding[k]) ui[k].value = String(cfg[k]);
  ui.fanOut.textContent = cfg.fan === 0 ? "off" : cfg.fan + " %"; ui.ventOut.textContent = cfg.vent === 0 ? "shut" : cfg.vent + " %"; ui.lampOut.textContent = cfg.lamp === 0 ? "off" : cfg.lamp + " W";
  ui.thOut.textContent = cfg.th + " mm"; ui.rhOut.textContent = cfg.rh + " %"; ui.net.setAttribute("aria-pressed", String(cfg.net)); ui.net.textContent = cfg.net ? "Fitted" : "Left off";
  const L = meanLoss() * 100, mo = worst("mould"), mid = strips[2];
  ui.lFill.style.width = clamp((L / 75) * 100, 0, 100).toFixed(1) + "%"; ui.lFill.dataset.state = L > 66 ? "warn" : "ok"; ui.lOut.textContent = L.toFixed(0) + " %";
  ui.mFill.style.width = clamp(mo * 100, 0, 100).toFixed(1) + "%"; ui.mFill.dataset.state = mo > 0.6 ? "bad" : mo > 0.3 ? "warn" : "ok"; ui.mOut.textContent = mo >= 1 ? "mouldy" : (mo * 100).toFixed(0) + " %";
  ui.skin.textContent = "skin " + wet(mid.X[NN - 1]).toFixed(0) + " % water · middle " + wet(mid.X[0]).toFixed(0) + " %";
  ui.air.textContent = boxT.toFixed(0) + " °C · " + (boxRH * 100).toFixed(0) + " % humidity · " + (flowUp < 0.02 ? "air barely moving" : (flowUp * 100).toFixed(0) + " cm/s past the meat");
  ui.skip.setAttribute("aria-pressed", String(fast)); ui.tour.setAttribute("aria-pressed", String(touring));
}

// ---------------- the air: a live 2D solve of a slice through the box ----------------
// Staggered grid, 5 mm cells. Fan push, lamp heat and buoyancy, humidity picked up off the meat. Right behaviour, rough speeds.
const NC = NX * NZ, U = new Float32Array(NC), Wv = new Float32Array(NC), U2 = new Float32Array(NC), W2 = new Float32Array(NC), T = new Float32Array(NC), T2 = new Float32Array(NC), Wq = new Float32Array(NC), Wq2 = new Float32Array(NC),
  S = new Uint8Array(NC), SP = new Uint8Array(NC), KIND = new Uint8Array(NC), PHI = new Float32Array(NC), CW = new Float32Array(NC), LOSS = new Float32Array(NC), HEAT = new Float32Array(NC), SRC = new Float32Array(NC);
// KIND: 0 air, 1 box wall, 2 meat, 3 lamp, 4 fan opening, 5 slatted rack
const BUOY = 9.81 / 295 / DX, ALPHA = 2.4e-5 / (DX * DX), STRIP_K0 = K0 + G3.SZ0, STRIP_K1 = K0 + G3.SZ1;
let stripI = [], fanCells = [];
function buildGrid() {
  const nv = Math.round((cfg.vent / 100) * G3.VENT), thc = Math.round(cfg.th / 5); stripI = [];
  for (let j = 0; j < NS; j++) { const c = I0 + (BW * (j + 0.5)) / NS, a = Math.round(c - thc / 2); stripI.push([a, a + thc - 1]); }
  let nh = 0; HEAT.fill(0);
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
    const id = i + k * NX, x = i - I0, z = k - K0, inX = x >= 0 && x < BW, inZ = z >= 0 && z < BH; let kind = 0;
    if (k < K0 - 1) kind = 1;                                                                        // the bench it stands on
    else if ((x === -1 || x === BW) && z >= -1 && z <= BH) kind = z >= 2 && z < 2 + nv ? 0 : 1;      // side walls, with a vent slot low down
    else if (z === -1 && x >= -1 && x <= BW) kind = 1;
    else if (z === BH && x >= -1 && x <= BW) kind = Math.abs(x - BW / 2 + 0.5) < 14 ? 4 : 1;         // lid with the fan hole
    else if (inX && inZ) {
      if (Math.hypot(x - BW / 2 + 0.5, z - 6) < 2.3) kind = 3;
      else if (z === G3.BAFZ && Math.abs(x - BW / 2 + 0.5) < G3.BAFW) kind = 1;                    // baffle under the fan, so it cannot just pull air up the middle
      else if (z === G3.SHZ) kind = 5;                                                               // slatted rack over the lamp: air gets through, but it has to push                               // heat shield over the lamp
      else if (k >= STRIP_K0 && k <= STRIP_K1) for (const r of stripI) if (i >= r[0] && i <= r[1]) kind = 2;
    }
    KIND[id] = kind; S[id] = kind === 0 || kind === 4 || kind === 5 ? 1 : 0;
    if (!S[id]) { U[id] = 0; Wv[id] = 0; }
  }
  // the lamp warms everything under the rack, mostly by shining on it, so its heat goes into all the air down there
  for (let k = K0; k < K0 + G3.SHZ; k++) for (let i = I0; i < I0 + BW; i++) { const id = i + k * NX; if (S[id]) { const w = 1 / (1 + Math.hypot(i - I0 - BW / 2 + 0.5, k - K0 - 6) / 14); HEAT[id] = w; nh += w; } }
  for (let id = 0; id < NC; id++) HEAT[id] /= Math.max(1e-6, nh);
  fanCells = []; for (let id = 0; id < NC; id++) if (KIND[id] === 4) fanCells.push(id);
  // heat leaks out through the wood: through the door and the back everywhere, and faster in the air that touches a wall
  LOSS.fill(0);
  for (let k = K0; k < K0 + BH; k++) for (let i = I0; i < I0 + BW; i++) { const id = i + k * NX; if (!S[id]) continue; let n = 0; for (const o of [-1, 1, -NX, NX]) if (KIND[id + o] === 1) n++; LOSS[id] = (2 * G3.UW) / (1200 * G3.DEPTH) + (n * G3.UW) / (1200 * DX); }
  PHI.fill(0); geoRev++;
}
function sample(F, x, z, ox, oz) {
  x = clamp(x - ox, 0, NX - 1.001); z = clamp(z - oz, 0, NZ - 1.001);
  const i = x | 0, k = z | 0, fx = x - i, fz = z - k, id = i + k * NX;
  return (1 - fx) * (1 - fz) * F[id] + fx * (1 - fz) * F[id + 1] + (1 - fx) * fz * F[id + NX] + fx * fz * F[id + NX + 1];
}
const boxMean = () => { let t = 0, w = 0, n = 0; for (let k = K0; k < K0 + BH; k++) for (let i = I0; i < I0 + BW; i++) { const id = i + k * NX; if (S[id]) { t += T[id]; w += Wq[id]; n++; } } return [t / n, w / n]; };
function flowStep(dt, acc) {
  const m0 = boxMean();
  const Ta = G3.ROOM_T, wa = (cfg.rh / 100) * wsat(Ta), heat = (cfg.lamp / G3.DEPTH / (1200 * DX * DX)) * dt;
  // the fan moves a set amount of air, less when the vents choke it: with the vents shut it can pull nothing through at all
  const nv = Math.round((cfg.vent / 100) * G3.VENT), fanOn = cfg.fan > 0, qf = fanOn ? (cfg.fan / 100) * G3.VFAN * Math.min(1, Math.pow((2 * nv) / G3.AREF, 1.5)) : 0;
  SP.set(S); if (fanOn) for (const id of fanCells) SP[id] = 0;
  const fan = () => { if (fanOn) for (const id of fanCells) { Wv[id] = qf; Wv[id + NX] = qf; U[id] = 0; U[id + 1] = 0; } };
  // 1. lamp heat and buoyancy
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const id = i + k * NX; if (!S[id]) continue;
    if (HEAT[id]) T[id] = Math.min(Ta + 70, T[id] + heat * HEAT[id]);
    if (S[id - NX]) Wv[id] += dt * BUOY * (0.5 * (T[id] + T[id - NX]) - Ta);
    if (KIND[id] === 5) Wv[id] = 0;                    // the rack soaks up the air's momentum: what gets through is whatever the pressure pushes through
    if (!S[id - 1]) U[id] = 0; if (!S[id - NX]) Wv[id] = 0;
  }
  fan();
  // 2. projection, starting from last frame's pressure. CW is how easily air crosses the bottom face of each cell: 1 in the open, small through the rack
  for (let id = NX; id < NC; id++) CW[id] = SP[id] && SP[id - NX] ? (KIND[id] === 5 ? G3.RACK : 1) : 0;
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const id = i + k * NX; if (!SP[id]) continue; const p = PHI[id]; U[id] -= SP[id - 1] * p; U[id + 1] += SP[id + 1] * p; Wv[id] -= CW[id] * p; Wv[id + NX] += CW[id + NX] * p; }
  for (let it = 0; it < 24; it++) for (let k = 1; k < NZ - 1; k++) for (let ii = 1; ii < NX - 1; ii++) {
    const i = it & 1 ? NX - 1 - ii : ii, id = i + k * NX; if (!SP[id]) continue;
    const a = SP[id - 1], b = SP[id + 1], c = CW[id], d = CW[id + NX], s4 = a + b + c + d; if (!s4) continue;
    const p = (-(U[id + 1] - U[id] + Wv[id + NX] - Wv[id]) / s4) * 1.88;
    U[id] -= a * p; U[id + 1] += b * p; Wv[id] -= c * p; Wv[id + NX] += d * p; PHI[id] += p;
  }
  for (let k = 0; k < NZ; k++) { U[NX - 1 + k * NX] = U[NX - 2 + k * NX]; Wv[NX - 1 + k * NX] = Wv[NX - 2 + k * NX]; U[k * NX] = U[1 + k * NX]; Wv[k * NX] = Wv[1 + k * NX]; }
  for (let i = 0; i < NX; i++) { U[i + (NZ - 1) * NX] = U[i + (NZ - 2) * NX]; Wv[i + (NZ - 1) * NX] = Wv[i + (NZ - 2) * NX]; }
  // 3. carry velocity, temperature and humidity along
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const id = i + k * NX;
    if (S[id] && S[id - 1]) { const wAvg = 0.25 * (Wv[id] + Wv[id - 1] + Wv[id + NX] + Wv[id + NX - 1]); U2[id] = sample(U, i - dt * U[id], k + 0.5 - dt * wAvg, 0, 0.5) * 0.999; } else U2[id] = 0;
    if (S[id] && S[id - NX]) { const uAvg = 0.25 * (U[id] + U[id + 1] + U[id - NX] + U[id - NX + 1]); W2[id] = sample(Wv, i + 0.5 - dt * uAvg, k - dt * Wv[id], 0.5, 0) * 0.999; } else W2[id] = 0;
    if (S[id]) { const x = i + 0.5 - dt * 0.5 * (U[id] + U[id + 1]), z = k + 0.5 - dt * 0.5 * (Wv[id] + Wv[id + NX]); T2[id] = sample(T, x, z, 0.5, 0.5); Wq2[id] = sample(Wq, x, z, 0.5, 0.5); }
  }
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const id = i + k * NX; U[id] = U2[id]; Wv[id] = W2[id]; if (S[id]) { T[id] = T2[id]; Wq[id] = Wq2[id]; } }
  fan();
  // 4. a little diffusion, and the meat giving up its water
  const a = Math.min(0.2, ALPHA * dt);
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) {
    const id = i + k * NX;
    if (!S[id]) {      // solid: borrow the air next door, so nothing leaks into or out of the walls and the meat
      let n = 0, t = 0, w = 0; if (S[id - 1]) { n++; t += T[id - 1]; w += Wq[id - 1]; } if (S[id + 1]) { n++; t += T[id + 1]; w += Wq[id + 1]; } if (S[id - NX]) { n++; t += T[id - NX]; w += Wq[id - NX]; } if (S[id + NX]) { n++; t += T[id + NX]; w += Wq[id + NX]; }
      if (n) { T[id] = t / n; Wq[id] = w / n; } else { T[id] = Ta; Wq[id] = wa; }
      continue;
    }
    let aT = 0, aW = 0; const t0 = T[id], w0 = Wq[id];
    if (S[id - 1]) { aT += T[id - 1] - t0; aW += Wq[id - 1] - w0; } if (S[id + 1]) { aT += T[id + 1] - t0; aW += Wq[id + 1] - w0; } if (S[id - NX]) { aT += T[id - NX] - t0; aW += Wq[id - NX] - w0; } if (S[id + NX]) { aT += T[id + NX] - t0; aW += Wq[id + NX] - w0; }
    T2[id] = Ta + (t0 + a * aT - Ta) / (1 + dt * LOSS[id]); Wq2[id] = Math.min(wsat(t0), w0 + a * aW + SRC[id] * dt);
  }
  for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const id = i + k * NX; if (S[id]) { T[id] = T2[id]; Wq[id] = Wq2[id]; } }
  // The air in a real box settles in minutes, which is nothing next to days of drying. The solve runs in real seconds, so push the box's
  // average heat and humidity along faster in whichever direction it is already heading. Where it settles is unchanged; it just gets there sooner.
  const m1 = boxMean(), dT = clamp((acc - 1) * (m1[0] - m0[0]), -0.4, 0.4), dW = clamp((acc - 1) * (m1[1] - m0[1]), -0.3, 0.3);
  for (let k = K0; k < K0 + BH; k++) for (let i = I0; i < I0 + BW; i++) { const id = i + k * NX; if (!S[id]) continue; T[id] = clamp(T[id] + dT, Ta - 2, Ta + 70); Wq[id] = clamp(Wq[id] + dW, 0, wsat(T[id])); }
  // the box is the same left and right, so hold the air to that too: it stops the lamp's plume picking a side
  for (let k = 0; k < NZ; k++) for (let i = 0; i < NX / 2; i++) {
    const id = i + k * NX, im = NX - 1 - i + k * NX; let v = 0.5 * (T[id] + T[im]); T[id] = v; T[im] = v; v = 0.5 * (Wq[id] + Wq[im]); Wq[id] = v; Wq[im] = v; v = 0.5 * (Wv[id] + Wv[im]); Wv[id] = v; Wv[im] = v;
    if (i > 0) { const jm = NX - i + k * NX; v = 0.5 * (U[id] - U[jm]); U[id] = v; U[jm] = -v; }
  }
  for (let k = 0; k < NZ; k++) U[NX / 2 + k * NX] = 0;
  // the room outside the slice
  for (let k = 0; k < NZ; k++) for (const i of [0, 1, NX - 2, NX - 1]) { const id = i + k * NX; if (S[id]) { T[id] = Ta; Wq[id] = wa; } }
  for (let i = 0; i < NX; i++) { const id = i + (NZ - 1) * NX; if (Wv[id] <= 0) { T[id] = Ta; Wq[id] = wa; } else { T[id] = T[id - NX]; Wq[id] = Wq[id - NX]; } }
}
function resetAir() { const wa = (cfg.rh / 100) * wsat(G3.ROOM_T); T.fill(G3.ROOM_T); Wq.fill(wa); U.fill(0); Wv.fill(0); PHI.fill(0); }
// what the air is like against each strip, and the water each strip hands back to the air
function couple() {
  SRC.fill(0); let sT = 0, sR = 0, sV = 0, n = 0;
  for (let j = 0; j < NS; j++) {
    const s = strips[j], r = stripI[j]; let t = 0, w = 0, v = 0, c = 0;
    for (const i of [r[0] - 2, r[1] + 2]) for (let k = STRIP_K0; k <= STRIP_K1; k++) { const id = i + k * NX; if (!S[id]) continue; t += T[id]; w += Wq[id]; v += Math.hypot(0.5 * (U[id] + U[id + 1]), 0.5 * (Wv[id] + Wv[id + NX])); c++; }
    if (!c) continue;
    s.T = t / c; s.rh = clamp(w / c / wsat(s.T), 0.02, 1); s.v = (v / c) * DX; sT += s.T; sR += s.rh; sV += s.v; n++;
    const add = (Math.max(s.J, 0) * 1000) / (1.2 * DX);                // grams per kg of air per second, into the cells against the meat
    for (const i of [r[0] - 1, r[1] + 1]) for (let k = STRIP_K0; k <= STRIP_K1; k++) { const id = i + k * NX; if (S[id]) SRC[id] = add; }
  }
  if (n) { boxT += (sT / n - boxT) * 0.1; boxRH += (sR / n - boxRH) * 0.1; flowUp += (sV / n - flowUp) * 0.1; }
}
// humidity picture: dry air dark, saturated air pale blue
const PAL = new Uint8Array(256 * 3);
{ const st = [[0, 22, 18, 14], [0.35, 70, 52, 30], [0.55, 40, 80, 110], [0.8, 70, 150, 220], [1, 225, 245, 255]];
  for (let n = 0; n < 256; n++) { const t = n / 255; let j = 1; while (j < st.length - 1 && t > st[j][0]) j++; const a = st[j - 1], b = st[j], f = (t - a[0]) / (b[0] - a[0]); for (let c = 0; c < 3; c++) PAL[n * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f; } }
const hexRH = (rh) => { const n = clamp(Math.round(rh * 255), 0, 255) * 3, h = (v) => (v < 16 ? "0" : "") + v.toString(16); return "#" + h(PAL[n]) + h(PAL[n + 1]) + h(PAL[n + 2]); };
const ctx2 = ui.cv.getContext("2d"), img = ctx2.createImageData(NX, NZ - (K0 - 3));
function paint() {
  const d = img.data, H = NZ - (K0 - 3);
  for (let kk = 0; kk < H; kk++) for (let i = 0; i < NX; i++) {
    const id = i + (kk + K0 - 3) * NX, o = (i + (H - 1 - kk) * NX) * 4, kd = KIND[id];
    if (kd === 1) { d[o] = 150; d[o + 1] = 118; d[o + 2] = 78; } else if (kd === 2) { d[o] = 150; d[o + 1] = 50; d[o + 2] = 46; } else if (kd === 3) { d[o] = 255; d[o + 1] = 220; d[o + 2] = 130; }
    else { const n = clamp(Math.round((Wq[id] / wsat(T[id])) * 255), 0, 255) * 3; d[o] = PAL[n]; d[o + 1] = PAL[n + 1]; d[o + 2] = PAL[n + 2]; }
    d[o + 3] = 255;
  }
  ctx2.putImageData(img, 0, 0);
}

// ---------------- tracers and flies ----------------
const NPART = 420, parts = [], flies = [];
function spawn(p) {
  const r = rn();
  if (r < 0.7) { p.x = I0 + rn() * BW; p.z = K0 + rn() * BH; } else if (r < 0.85) { p.x = I0 - 5 + rn() * 4 + (rn() < 0.5 ? 0 : BW + 6); p.z = K0 + rn() * 22; } else { p.x = I0 + BW / 2 - 16 + rn() * 32; p.z = K0 + BH + rn() * 8; }
  p.tx = p.x; p.tz = p.z; p.life = 0; p.max = 1.8 + rn() * 3; p.y = rn() < 0.45 ? -0.3 - rn() * 2 : -HD + 2 + rn() * (HD - 3); p.yFull = -HD + 2 + rn() * (2 * HD - 4);
}
for (let i = 0; i < NPART; i++) { const p = {}; spawn(p); p.life = rn() * p.max; parts.push(p); }

// ---------------- geometry (one unit is 5 mm) ----------------
const LIFT = 5, MV = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, LIFT], WOOD = "#c9a56b", WOOD2 = "#a8854f", STEEL = "#c9ced3";
const RAMP = [[0.05, "#24130d"], [0.3, "#3a1a12"], [0.8, "#6e2420"], [1.5, "#a3303a"], [2.3, "#c9454e"], [3, "#d95a62"]];
const meatCol = (X, off, mould) => { let k = 1; while (k < RAMP.length - 1 && X > RAMP[k][0]) k++; let c = mixHex(RAMP[k - 1][1], RAMP[k][1], clamp((X - RAMP[k - 1][0]) / (RAMP[k][0] - RAMP[k - 1][0]), 0, 1)); if (off > 0.4) c = mixHex(c, "#6f7a4a", clamp((off - 0.4) / 0.6, 0, 1) * 0.7); if (mould > 0.5) c = mixHex(c, "#cfd8c4", clamp((mould - 0.5) / 0.5, 0, 1) * 0.35); return c; };
function boxParts() {
  const o = [], t = 1.5, nv = Math.round((cfg.vent / 100) * G3.VENT), W = { mat: "matte", bevel: 0.3 };
  const split = (x0, x1, y0, y1, z0, z1, col, opt) => { if (y1 <= 0 || y0 >= 0) o.push(box(x0, x1, y0, y1, z0, z1, col, { ...opt, ...(y0 >= 0 ? { xhide: true } : {}) })); else o.push(box(x0, x1, y0, 0, z0, z1, col, opt), box(x0, x1, 0, y1, z0, z1, col, { ...opt, xhide: true })); };
  split(-t, BW + t, -HD - t, HD + t, -t, 0, WOOD2, W);                                                    // floor
  o.push(box(-t, BW + t, -HD - t, -HD, 0, BH + t, WOOD, W));                                             // back
  for (const x of [-t, BW]) { split(x, x + t, -HD, HD, 0, 2, WOOD, W); split(x, x + t, -HD, HD, 2 + nv, BH, WOOD, W); if (nv > 0) split(x + 0.5, x + 1, -HD + 4, HD - 4, 2, 2 + nv, cfg.net ? "#3a3f46" : "#15171a", { bevel: 0, flat: true, opacity: cfg.net ? 0.55 : 0.12 }); if (nv > 0) { split(x, x + t, -HD, -HD + 4, 2, 2 + nv, WOOD, W); split(x, x + t, HD - 4, HD, 2, 2 + nv, WOOD, W); } }
  const fx0 = BW / 2 - 14, fx1 = BW / 2 + 14;
  split(-t, fx0, -HD - t, HD + t, BH, BH + t, WOOD, W); split(fx1, BW + t, -HD - t, HD + t, BH, BH + t, WOOD, W); o.push(box(fx0, fx1, -HD - t, -14, BH, BH + t, WOOD, W), box(fx0, fx1, 14, HD + t, BH, BH + t, WOOD, { ...W, xhide: true }));
  o.push(box(-t, BW + t, HD, HD + 1, 0, BH + t, "#cfe6f2", { mat: "glass", opacity: 0.08, bevel: 0.2, xhide: true }));                 // clear door
  for (const [x0, x1, z0, z1] of [[-t, BW + t, 0, 2.5], [-t, BW + t, BH - 1, BH + t], [-t, 1, 2.5, BH - 1], [BW - 1, BW + t, 2.5, BH - 1]]) o.push(box(x0, x1, HD, HD + 1.2, z0, z1, WOOD2, { ...W, xhide: true }));
  o.push(cyl(BW - 4, HD + 1.2, 0.8, BH / 2 - 4, BH / 2 + 4, "#2f3338", 10, { mat: "plastic", xhide: true }));
  for (const x of [2, BW - 5]) for (const y of [-HD + 2, HD - 5]) o.push(box(x, x + 3, y, y + 3, -t - 3, -t, "#2f3338", { mat: "plastic", bevel: 0.3, ...(y > 0 ? { xhide: true } : {}) }));
  // rails, the slatted rack over the lamp, and the baffle that hangs under the fan
  for (const y of [-10, 10]) o.push(tube([[0, y, G3.SZ1 + 4], [BW, y, G3.SZ1 + 4]], 0.7, WOOD2, { seg: 8, mat: "matte", ...(y > 0 ? { xhide: true } : {}) }));
  for (let n = 0; n < 20; n++) split(n * 4 + 1.2, n * 4 + 2.8, -HD + 0.5, HD - 0.5, G3.SHZ, G3.SHZ + 0.7, "#8d949c", { mat: "steel", bevel: 0.1 });
  for (const y of [-HD + 0.5, HD - 1.5]) o.push(box(0, BW, y, y + 1, G3.SHZ - 0.5, G3.SHZ, "#7d848c", { mat: "steel", bevel: 0.1, ...(y > 0 ? { xhide: true } : {}) }));
  split(BW / 2 - G3.BAFW, BW / 2 + G3.BAFW, -17, 17, G3.BAFZ, G3.BAFZ + 0.7, STEEL, { mat: "steel", bevel: 0.15 });
  for (const x of [BW / 2 - G3.BAFW + 2, BW / 2 + G3.BAFW - 2]) for (const y of [-15, 15]) o.push(tube([[x, y, G3.BAFZ], [x, y, BH]], 0.3, STEEL, { seg: 6, mat: "steel", ...(y > 0 ? { xhide: true } : {}) }));
  o.push(cyl(BW / 2, 0, 1.6, 0, 3.6, "#e9ece6", 14, { mat: "plastic" }), box(0.2, BW - 0.2, -HD + 1, 0, 0, 0.3, "#2a2d31", { bevel: 0, flat: true }), box(0.2, BW - 0.2, 0, HD - 1, 0, 0.3, "#2a2d31", { bevel: 0, flat: true, xhide: true }));
  return o;
}
function fanFrame() { const o = [], c = BW / 2, z0 = BH + 1.5, B = { mat: "plastic", bevel: 0.3 }; for (const s of [-1, 1]) o.push(box(c - 15, c + 15, s * 15 - (s > 0 ? 1.4 : 0), s * 15 + (s > 0 ? 0 : 1.4), z0, z0 + 5, "#23262b", B), box(s * 15 + c - (s > 0 ? 1.4 : 0), s * 15 + c + (s > 0 ? 0 : 1.4), -15, 15, z0, z0 + 5, "#23262b", B)); for (let a = 0; a < 4; a++) o.push(tube([[c, 0, z0 + 4.6], [c + 14 * Math.cos(a * TAU / 4 + 0.6), 14 * Math.sin(a * TAU / 4 + 0.6), z0 + 4.6]], 0.45, "#23262b", { seg: 6, mat: "plastic" })); return o; }
function fanBlades() { const o = [cyl(0, 0, 4.2, 0.6, 4, "#2f3338", 20, { mat: "plastic" })]; for (let b = 0; b < 7; b++) { const a = (b / 7) * TAU, ring = []; for (const [r, da] of [[4, -0.1], [13, -0.32], [13.4, 0.1], [4, 0.34]]) ring.push([r * Math.cos(a + da), r * Math.sin(a + da)]); o.push(prism(ring, "z", 1.4, 2.4, "#3a3f46", { mat: "plastic", bevel: 0.1 })); } return o; }
function stripParts() {
  const o = [], th = cfg.th / 5, y0 = -HD + 8, y1 = HD - 8, z0 = G3.SZ0, z1 = G3.SZ1 + 1, cut = E.xrayOn;
  for (let j = 0; j < NS; j++) {
    const s = strips[j], c = (BW * (j + 0.5)) / NS, xa = c - th / 2, skin = meatCol(s.X[NN - 1], s.off, s.mould), M2 = { mat: "matte", bevel: 0.35 };
    if (!cut) o.push(box(xa, xa + th, y0, y1, z0, z1, skin, M2));
    else {      // sliced open: five layers each side of the middle, coloured by how much water is left at that depth
      o.push(box(xa, xa + th, y0, -0.02, z0, z1, skin, M2));
      for (let l = 0; l < 10; l++) { const n = l < 5 ? NN - 1 - l * 2 : (l - 5) * 2 + 1, x0 = xa + (th * l) / 10; o.push(box(x0, x0 + th / 10 + 0.01, -0.02, 0.06, z0 + 0.2, z1 - 0.2, meatCol(0.5 * (s.X[n] + s.X[Math.max(0, n - 1)]), s.off, 0), { bevel: 0, flat: true })); }
    }
    for (const y of [-10, 10]) if (!(cut && y > 0)) o.push(tube([[c, y, z1], [c, y, G3.SZ1 + 4]], 0.3, STEEL, { seg: 6, mat: "steel" }));
  }
  return o;
}
let fx = [], log = [], coreDry = 0;
function draw(dt = 0) {
  const PL = D.PLATE, cut = E.xray > 0.5, lampK = cfg.lamp / 250;
  let sk = 0; for (const s of strips) for (let i = 0; i < NN; i += 2) sk = sk * 31 + Math.round(s.X[i] * 12) + Math.round(s.off * 5) * 7 + Math.round(s.mould * 5) * 3; sk = sk % 1e9;
  fanAng += dt * (cfg.fan / 100) * 26 + dt * Math.min(2, Math.abs(flowUp) * 4) * (cfg.fan ? 0 : 1);
  const c0 = Math.cos(fanAng), s0 = Math.sin(fanAng);
  const objs = [{ cache: "box", rev: Math.round((cfg.vent / 100) * G3.VENT) * 2 + (cfg.net ? 1 : 0), m: MV, parts: boxParts }, { cache: "strips", rev: sk * 4 + cfg.th * 2 + (E.xrayOn ? 1 : 0), m: MV, parts: stripParts },
    { cache: "fanF", rev: 0, m: MV, parts: fanFrame }, { cache: "fanB", rev: 0, m: [c0, -s0, 0, s0, c0, 0, 0, 0, 1, BW / 2, 0, BH + 1.5 + LIFT], parts: fanBlades },
    { cache: "lamp", rev: Math.round(lampK * 20), m: MV, parts: () => [sphere([BW / 2, 0, 6.2], 2.6, "#fff3c4", { flat: true, emit: ["#ffd27a", 0.15 + 1.6 * lampK] })] }];
  let svg = E.render(objs);
  if (lampK > 0.02) E.sprite([BW / 2, cut ? -0.5 : 0, 6.2 + LIFT], 9 + 8 * lampK, "#ffd27a", 0.22 * lampK, true, 1);
  // tracers: dry air pale amber, wet air blue
  for (const p of parts) {
    if (dt > 0) { const u = sample(U, p.x, p.z, 0, 0.5), w = sample(Wv, p.x, p.z, 0.5, 0); p.x += u * dt; p.z += w * dt; p.life += dt;
      const i = p.x | 0, k = p.z | 0; if (p.life > p.max || i < 1 || i >= NX - 1 || k < K0 - 1 || k >= NZ - 1 || !S[i + k * NX]) { spawn(p); continue; } }
    if (dt > 0) { const f = Math.min(1, dt * 7); p.tx += (p.x - p.tx) * f; p.tz += (p.z - p.tz) * f; }
    const t = p.life / p.max, a = Math.min(1, t * 6) * Math.min(1, (1 - t) * 4), rh = sample(Wq, p.x, p.z, 0.5, 0.5) / wsat(sample(T, p.x, p.z, 0.5, 0.5));
    const col = lightTheme ? mixHex("#a85a00", "#1553b8", sm(0.45, 0.85, rh)) : mixHex("#ffb561", "#5fb4ff", sm(0.45, 0.85, rh)), y = cut ? p.y : p.yFull, P = [p.x - I0, y, p.z - K0 + LIFT];
    E.line([p.tx - I0, y, p.tz - K0 + LIFT], P, lightTheme ? 0.8 : 0.45, col, a * (lightTheme ? 0.8 : 0.55), !lightTheme);
    E.sprite(P, lightTheme ? 1.25 : 0.7, col, a * (lightTheme ? 1 : 0.9), !lightTheme, 1);
  }
  // fur, stink and flies
  for (let j = 0; j < NS; j++) { const s = strips[j], c = (BW * (j + 0.5)) / NS, th = cfg.th / 5;
    if (s.mould > 0.45) { const n = Math.round(26 * clamp((s.mould - 0.45) / 0.55, 0, 1)); for (let m = 0; m < n; m++) { const h1 = Math.sin(j * 91.7 + m * 12.9898) * 43758.5453, h2 = Math.sin(j * 17.3 + m * 78.233) * 12543.123, f1 = h1 - Math.floor(h1), f2 = h2 - Math.floor(h2), side = m % 2 ? 1 : -1;
      E.sprite([c + side * (th / 2 + 0.3), cut ? -1 - f1 * (HD - 10) : -HD + 9 + f1 * (2 * HD - 18), G3.SZ0 + 2 + f2 * (G3.SZ1 - G3.SZ0 - 3) + LIFT], 1.5 + 1.6 * f1, m % 3 ? "#e8eedc" : "#9fb58a", 0.75); } }
    if (s.off >= 1 && dt > 0 && rn() < 0.12) fx.push({ k: "stink", p: [c, cut ? -2 : (rn() - 0.5) * 30, G3.SZ1 + LIFT], v: [(rn() - 0.5) * 3, 0, 9 + rn() * 6], life: 0, max: 1.6 + rn() }); }
  if (!cfg.net && dt > 0) { const want = Math.round(clamp(flyIdx, 0, 1.2) * 22); while (flies.length < want) flies.push({ p: [rn() < 0.5 ? -4 : BW + 4, (rn() - 0.5) * 30, 4 + rn() * 6], tg: 0, ph: rn() * 9 }); } else if (cfg.net && flies.length && dt > 0) flies.length = 0;
  for (const f of flies) { if (dt > 0) { f.ph += dt * (6 + rn() * 4); f.tg -= dt; if (f.tg <= 0) { f.tg = 0.6 + rn() * 1.6; f.to = [rn() * BW, cut ? -1 - rn() * (HD - 9) : (rn() - 0.5) * (2 * HD - 16), G3.SZ0 + rn() * (G3.SZ1 - G3.SZ0)]; } for (let i = 0; i < 3; i++) f.p[i] += (f.to[i] - f.p[i]) * Math.min(1, dt * 1.4) + Math.sin(f.ph * (1.3 + i)) * dt * 9; } E.sprite([f.p[0], f.p[1], f.p[2] + 0.4 + LIFT], 2.3, lightTheme ? "#5d6670" : "#c3ccd6", 0.42); E.sprite([f.p[0], f.p[1], f.p[2] + LIFT], 1.15, lightTheme ? "#101214" : "#050505", 1); }
  fx = fx.filter((p) => { p.life += dt; if (p.life > p.max) return false; const t = p.life / p.max; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt; p.p[0] += Math.sin(p.life * 5 + p.max * 9) * dt * 6; E.sprite(p.p, 2 + 5 * t, "#8fae4a", 0.5 * (1 - t)); return true; });
  // lettering
  const m2 = E.faceMatrix([PL.x + PL.w - 52, PL.y + PL.d - 12, 0.05], [1, 0, 0], [0, 1, 0]);
  if (m2) svg += '<g transform="' + m2 + '"><text class="pt bench" x="0" y="5" font-size="5">DRYING BOX</text></g>';
  if (sceneG.innerHTML !== svg) sceneG.innerHTML = svg;
  const text = (verdict ? D.VERDICT[verdict].tag + " · " : "") + "day " + day.toFixed(1) + " · " + (meanLoss() * 100).toFixed(0) + " % of the weight gone · box " + boxT.toFixed(0) + " °C, " + (boxRH * 100).toFixed(0) + " %";
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuetext", text);
}

// ---------------- the batch ----------------
function fresh() { log = []; coreDry = 0; lastShot = ""; strips = Array.from({ length: NS }, (_, j) => newStrip(j)); day = 0; verdict = ""; verdictAt = -1; flyIdx = 0; fx = []; flies.length = 0; say(setup()); }
function setup() {
  const still = cfg.fan === 0 && cfg.lamp === 0, shut = cfg.vent < 8, damp = cfg.rh >= 75, hot = cfg.lamp >= 150;
  if (!cfg.net) return "Fresh batch hung, and the fly net has been left off the vents. Somebody outside has already noticed.";
  if (hot && shut) return "Fresh batch hung in a shut box with a heat lamp going. That is an oven with extra steps.";
  if (hot && cfg.rh <= 40) return "Fresh batch hung in a hairdryer: big lamp, bone-dry air. The outside will be dry by tonight. Nobody has told the middle.";
  if (hot) return "Fresh batch hung under a big lamp. It will go fast. Whether the middle keeps up is another matter.";
  if (shut) return "Fresh batch hung with the vents shut. No air in means no water out: the meat is about to make its own weather.";
  if (still) return "Fresh batch hung with no fan and no lamp. Nothing is pushing the air, so the wet air just sits against the meat.";
  if (damp) return "Fresh batch hung on a muggy day. The air coming in is already nearly full of water.";
  if (cfg.th >= 35) return "Fresh batch hung, cut thick. The water in the middle has a long walk to the surface.";
  if (cfg.fan === 0) return "Fresh batch hung the old way: no fan, just a lamp. Warm air rises, pulls room air in at the bottom, and takes the water out through the top.";
  return "Fresh batch hung. Dry air comes in low, picks up water off the meat and goes out through the fan.";
}
function judge() {
  const L = meanLoss();
  if (!cfg.net && flyIdx >= 1) return "flies";
  if (worst("cook") >= 1) return "cooked";
  if (worst("mould") >= 1) return "mould";
  if (worst("off") >= 1) return strips[2].X[NN - 1] < 0.2 ? "hard" : "off";          // a skin that dry only happens in dry air
  if (L >= 0.64) return "sticks";
  if (L >= 0.55 && awOf(strips[2].X[0]) < M.offAw) return "ready";          // enough weight gone, and the middle no longer raw
  if (day >= 14) return "slow";
  return "";
}
function step(dt) {
  const spd = D.SPEED * (fast ? 6 : touring ? 3 : 1), simDt = verdict && verdict !== "ready" ? 0 : dt * spd;
  couple();
  if (simDt > 0) {
    for (const s of strips) {
      dryStrip(s, cfg.th / 1000, simDt);
      const dd = simDt / 86400, tf = sm(4, 14, s.T) * (1 - sm(34, 42, s.T));
      if (s.rh > M.mouldRH) s.mould = Math.min(1, s.mould + (dd / M.mouldDays) * clamp((s.rh - M.mouldRH) / 0.05, 0.2, 1) * tf); else s.mould = Math.max(0, s.mould - dd * 0.05);
      if (awOf(s.X[0]) > M.offAw) s.off = Math.min(1, s.off + (dd / M.offDays) * Math.pow(2, Math.max(0, s.T - 30) / 6) * (1 - sm(48, 56, s.T)));       // bacteria like it warm, up to a point
      s.cook = Math.min(1, s.cook + (dd / M.cookDays) * clamp((s.T - 45) / 10, 0, 1));
    }
    if (!coreDry && awOf(strips[2].X[0]) < M.offAw) { coreDry = day; log.push("dry@" + day.toFixed(1)); }
    day += simDt / 86400; if (!cfg.net) flyIdx += simDt / 86400 / 1.5;
    const v = judge();
    if (v && v !== verdict) { log.push(v + "@" + day.toFixed(1)); verdict = v; verdictAt = now; say(D.VERDICT[v].say.replace("#D", day.toFixed(1)).replace("#L", (meanLoss() * 100).toFixed(0)).replace("#M", wet(strips[2].X[0]).toFixed(0)).replace("#T", boxT.toFixed(0))); }
  }
  flowStep(Math.min(dt, 1 / 30), fast ? 30 : touring ? 24 : 12);
}

// ---------------- running it ----------------
const TOUR = D.TOUR;
function tick(t) {
  const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60;
  last = t; now += dt; frameN++;
  if (touring) {
    tourWait -= dt;
    if (tourStep < 0 || tourWait <= 0 || (verdict && now - verdictAt > 5)) { tourStep = (tourStep + 1) % TOUR.length; Object.assign(cfg, TOUR[tourStep]); buildGrid(); resetAir(); fresh(); tourWait = 22; }
  }
  step(dt);
  draw(dt); if (frameN % 2 === 0) paint(); syncUi();
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const takeOver = () => { touring = false; };
const set = (k, v) => { takeOver(); cfg[k] = v; if (k === "vent" || k === "th" || k === "net") buildGrid(); if (k === "th" || (verdict && verdict !== "ready")) fresh(); else if (!verdict && day < 0.3) say(setup()); run(); };      // a ruined batch gets binned as soon as you touch the box
const again = () => { takeOver(); fresh(); run(); };
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
for (const k of ["fan", "vent", "lamp", "th", "rh"]) {
  ui[k].addEventListener("input", () => { sliding[k] = true; set(k, +ui[k].value); });
  ui[k].addEventListener("change", () => { sliding[k] = false; run(); });
}
ui.net.addEventListener("click", () => set("net", !cfg.net));
ui.fresh.addEventListener("click", again);
ui.skip.addEventListener("click", () => { takeOver(); fast = !fast; run(); });
ui.tour.addEventListener("click", () => { touring = !touring; if (touring) { tourStep = -1; tourWait = 0; } run(); });
onTap(again);
stage.addEventListener("keydown", (ev) => {
  const map = { x: () => { setX(!E.xrayOn); run(); }, X: () => { setX(!E.xrayOn); run(); }, ArrowRight: () => set("fan", clamp(cfg.fan + 10, 0, 100)), ArrowLeft: () => set("fan", clamp(cfg.fan - 10, 0, 100)), ArrowUp: () => set("vent", clamp(cfg.vent + 10, 0, 100)), ArrowDown: () => set("vent", clamp(cfg.vent - 10, 0, 100)),
    l: () => set("lamp", cfg.lamp >= 250 ? 0 : cfg.lamp + 25), t: () => set("th", cfg.th >= 40 ? 10 : cfg.th + 5), h: () => set("rh", cfg.rh >= 95 ? 20 : cfg.rh + 15), n: () => set("net", !cfg.net), s: () => ui.skip.click(), " ": again, Enter: again };
  if (map[ev.key]) { ev.preventDefault(); map[ev.key](); }
});
window.__fig = { E, G: G3, air: () => { let w = 0, t = 0, n = 0, src = 0, mx = 0; for (let k = K0; k < K0 + BH; k++) for (let i = I0; i < I0 + BW; i++) { const id = i + k * NX; if (S[id]) { w += Wq[id]; t += T[id]; n++; src += SRC[id]; mx = Math.max(mx, Wq[id] / wsat(T[id])); } } let dv = 0; for (let k = K0; k < K0 + BH; k++) for (let i = I0; i < I0 + BW; i++) { const id = i + k * NX; if (SP[id]) dv = Math.max(dv, Math.abs(U[id + 1] - U[id] + Wv[id + NX] - Wv[id])); } return "air w" + (w / n).toFixed(2) + " T" + (t / n).toFixed(1) + " src" + src.toFixed(0) + " maxrh" + mx.toFixed(2) + " div" + dv.toFixed(2); }, go: (o) => { takeOver(); Object.assign(cfg, D.start, o); buildGrid(); resetAir(); fresh(); }, x: setX, dbg: () => "d" + day.toFixed(1) + " L" + strips.map((s) => (lossOf(s) * 100).toFixed(0)).join(",") + " v" + strips.map((s) => (s.v * 100).toFixed(0)).join(",") + " rh" + strips.map((s) => (s.rh * 100).toFixed(0)).join(",") + " T" + strips.map((s) => s.T.toFixed(0)).join(",") + " " + log.join(" ") + " sk" + strips[2].X[NN - 1].toFixed(2) + " co" + strips[2].X[0].toFixed(2) + " off" + worst("off").toFixed(2) + " mo" + worst("mould").toFixed(2), freeze: () => { visible = false; cancelAnimationFrame(frame); frame = 0; }, set: (o) => { takeOver(); Object.assign(cfg, o); buildGrid(); resetAir(); fresh(); }, fast: (b) => { fast = b; },
  state: () => ({ day: +day.toFixed(2), loss: +(meanLoss() * 100).toFixed(1), verdict, T: +boxT.toFixed(1), rh: +(boxRH * 100).toFixed(0), v: +flowUp.toFixed(3), skin: +strips[2].X[NN - 1].toFixed(2), core: +strips[2].X[0].toFixed(2), mould: strips.map((s) => +s.mould.toFixed(2)), off: +worst("off").toFixed(2), rhs: strips.map((s) => +(s.rh * 100).toFixed(0)), vs: strips.map((s) => +s.v.toFixed(2)) }) };
setX(true); buildGrid(); resetAir(); fresh(); syncUi(); draw(); paint();

`;

const CSS = `.pt{font-family:var(--anatomy-mono);fill:#23262b;font-weight:700}.pt.bench{fill:var(--anatomy-muted);font-weight:600;letter-spacing:.08em;opacity:.8}
@media (min-width:561px){.mk-hint{top:46px}}
.thermo{position:absolute;left:14px;top:48px;width:124px;padding:6px 6px 4px;border-radius:10px;background:#0b0d12;border:1px solid rgba(255,255,255,.12);pointer-events:none;box-shadow:0 6px 18px rgba(0,0,0,.25)}
.thermo canvas{display:block;width:100%;height:auto;border-radius:5px}
.thermo span{display:block;margin-top:4px;font:500 9.5px/1.25 var(--anatomy-mono);letter-spacing:.04em;text-transform:uppercase;color:#aab2bf;text-align:center}
.thermo i{display:block;height:5px;margin-top:4px;border-radius:3px;background:linear-gradient(90deg,#16120e,#46341e,#28506e,#4696dc,#e1f5ff)}
.thermo b{display:flex;justify-content:space-between;font:500 8.5px/1.4 var(--anatomy-mono);color:#8b93a1}
@media (max-width:560px){.thermo{width:66px;top:auto;bottom:58px;left:10px;padding:4px}.thermo span{font-size:7.5px}.thermo b{display:none}}
.ctl .res{min-width:0;flex:1;text-align:left;font-weight:600;color:var(--anatomy-strong)}.ctl .res.small{font-weight:500;font-size:.86em}
.fill[data-state="warn"]{background:#e2a03a}
.meter .band{position:absolute;top:-4px;bottom:-4px;border:1.5px solid var(--mk-good);border-radius:4px;opacity:.75;pointer-events:none}`;

const stage = stageHtml({
  W, H, fig: "Fig 32", title: "Drying box", xray: true,
  label: "A wooden drying box with a clear door, a fan in the lid with a baffle plate hanging under it, vents low in the sides and a lamp under a slatted rack, with six strips of meat hanging from rails. Tracer streaks show the air coming in through the vents, rising past the meat and leaving through the fan, amber where the air is dry and blue where it is damp. The cut-open view slices the box and the meat to show each strip dark and dry at the skin and red and wet in the middle. Depending on the settings the meat ends up ready, mouldy, case-hardened, gone off, cooked, dried to sticks or covered in flies.",
  keysHelp: "Drying box: drag to rotate, X to cut the box and the meat open, tap or space hangs a fresh batch; left and right change the fan, up and down the vents, L the lamp, T the thickness, H the room humidity, N the fly net, S runs it fast",
  extra: `<div class="thermo" aria-hidden="true"><canvas id="humid" width="96" height="113"></canvas><i></i><b><em>dry</em><em>100 %</em></b><span>humidity, side slice</span></div>`,
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Drying box controls">
  <div class="ctl-row"><span class="ctl-label">Fan</span><div class="slide"><input id="fan" type="range" min="0" max="100" step="5" value="${START.fan}" aria-label="Fan speed, percent"></div><output id="fan-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Vents</span><div class="slide"><input id="vent" type="range" min="0" max="100" step="5" value="${START.vent}" aria-label="Vent opening, percent"></div><output id="vent-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Lamp</span><div class="slide"><input id="lamp" type="range" min="0" max="250" step="25" value="${START.lamp}" aria-label="Lamp power in watts"></div><output id="lamp-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Cut</span><div class="slide"><input id="th" type="range" min="10" max="40" step="5" value="${START.th}" aria-label="Thickness of the meat in millimetres"></div><output id="th-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Room air</span><div class="slide"><input id="rh" type="range" min="20" max="95" step="5" value="${START.rh}" aria-label="Humidity of the room air, percent"></div><output id="rh-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Fly net</span><button type="button" id="net" aria-pressed="true">Fitted</button></div>
  <div class="ctl-row"><span class="ctl-label">Weight lost</span><div class="meter" aria-hidden="true"><span class="band" style="left:73.3%;width:12%"></span><span id="l-fill" class="fill"></span></div><output id="l-out">0 %</output></div>
  <div class="ctl-row"><span class="ctl-label">Mould</span><div class="meter" aria-hidden="true"><span id="m-fill" class="fill"></span></div><output id="m-out">0 %</output></div>
  <div class="ctl-row"><span class="ctl-label">Middle strip</span><output id="skin" class="res"></output></div>
  <div class="ctl-row"><span class="ctl-label">In the box</span><output id="air" class="res small"></output></div>
  <div class="ctl-row"><span class="ctl-label">Run</span><button type="button" id="fresh" class="danger">Hang a fresh batch</button><button type="button" id="skip" aria-pressed="false">Fast</button><button type="button" id="tour" aria-pressed="true">Demo tour</button></div>
</div>`;

const foot = footHtml({
  theme, slug: "drying-box",
  real: "the race itself: water leaves the surface at a rate set by how dry, how warm and how fast the passing air is, and the middle follows by slow creep, so thick cuts take far longer. A published biltong study dried 19 mm beef at 22 to 25 °C and 55 % humidity with a fan for up to 8 days and lost up to 60 % of the weight, and the default settings land in that neighbourhood. Moulds need a water activity of about 0.80 and ordinary bacteria about 0.91, which is where the mould and spoilage limits here come from.",
  made: "every coefficient: how fast water moves through the meat, how much a dried skin blocks it, how long mould and spoilage take, and the flies. Real biltong is salted and soaked in vinegar first, which buys far more time than this meat gets. The moving air and the humidity picture are a coarse live solve of one slice through the box, with its heat and humidity hurried along so they keep up. A day passes every six seconds. It's a toy, so don't cure meat off it.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Drying box", fig: "Fig 32", hint: "Tap: hang a fresh batch", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "Drying meat is a race between two things. Water leaves the surface as fast as the passing air can carry it away, and water from the middle creeps out to replace it, much more slowly. Get the air right and the two keep pace: the outside goes dark and firm while the middle follows a few days behind. Leave the air still and damp and the surface never dries, and mould gets there first. Blast it with hot dry air and the outside turns into a skin that hardly lets water through, with the middle still raw behind it. Thickness matters most of all, because the water in the middle has further to travel. Biltong, jerky, droewors: same race.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
