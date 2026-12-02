import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 640;

// Truth: the mechanics. A falling counterweight turns a pivoted arm, and a sling on the long end adds a second, faster swing, like a whip.
// The equations of motion for the arm and the sling are solved step by step, with the stone sliding along a trough until the sling lifts it.
// Lengthen the sling and it throws faster but lets go later; the pin on the end of the arm sets the angle at which the sling slips off.
// Toy: a rigid counterweight fixed to the arm (real ones usually hang), no air drag and no friction, so it throws further than a real one would.
// Also made up: the arm's 10 t limit, the weights of the ammunition, how the wall takes a hit, and the scale of the field.
const PHYS = { Ll: 9, Ls: 2.25, H: 7.5, zg: 0.4, mArm: 500, g: 9.81 };
// Bigboi: the same machine twice the size in every direction (so eight times the timber), with an arm good for 50 t. Nobody has built one.
// The trough and the clearance under the arm stay where they are, so the load still sits at the same height.
const PHYS2 = { Ll: 18, Ls: 4.5, H: 15, zg: 0.4, mArm: 4000, g: 9.81 };
const MACH = [{ name: "Standard", K: 1, P: PHYS, limit: 10, M: [1, 14, 0.25], r: [4, 11, 0.5], start: { M: 5, r: 7, rel: -10 } }, { name: "Bigboi", K: 2, P: PHYS2, limit: 50, M: [5, 60, 0.5], r: [8, 22, 0.5], start: { M: 20, r: 16, rel: -20, ammo: 2 } }];
const GEO = { S: 3.6, SF: 0.95, PX: -30, ZG: 1, DW: 200, WALL: { cols: 9, cw: 9, bh: 4.5, rows: 5, depth: 7, mh: 3 }, KEEP: { x0: 173, x1: 191, hw: 11, h: 36 }, CAMP: -74, LIMIT: 10 };
const AMMO = [{ name: "Stone", m: 100, rest: 1.6, lie: 1.6 }, { name: "Fire barrel", m: 60, rest: 1.7, lie: 1.45 }, { name: "Gertie", m: 680, rest: 0.9 * 3.6, lie: 0 }];
const START = { M: 5, r: 7, rel: -10, ammo: 0, mk: 0 };
const TOUR = [
  { c: { M: 5, r: 7, rel: -10, ammo: 0, mk: 0 }, say: "Five tonnes of counterweight, a 7 m sling, a 100 kg stone." },
  { c: { M: 3, r: 7, rel: -10, ammo: 0, mk: 0 }, say: "Take two tonnes out of the box." },
  { c: { M: 5, r: 7, rel: 30, ammo: 0, mk: 0 }, say: "Back to five tonnes, but bend the pin so the sling lets go late." },
  { c: { M: 5, r: 7, rel: -65, ammo: 0, mk: 0 }, say: "Now bend it the other way, so it lets go early." },
  { c: { M: 5, r: 7, rel: -60, ammo: 0, mk: 0 }, say: "Not quite that early." },
  { c: { M: 5, r: 7, rel: -10, ammo: 2, mk: 0 }, say: "Back to the settings that worked, but load Gertie: 680 kg of Holstein, nearly seven times the stone." },
  { c: { M: 20, r: 16, rel: -20, ammo: 2, mk: 1 }, say: "She needs a bigger trebuchet. Bigboi: the same machine at twice the size, with 20 tonnes in the box." },
  { c: { M: 25, r: 14, rel: -10, ammo: 2, mk: 1 }, say: "Five more tonnes, and a shorter sling." },
  { c: { M: 4, r: 7, rel: -10, ammo: 1, mk: 0 }, say: "Back to the small one. A barrel of something flammable, on four tonnes." },
  { c: { M: 12, r: 7, rel: -10, ammo: 0, mk: 0 }, say: "Twelve tonnes in the box. The arm is good for ten." }
];
const PLATE = { x: -92, y: -58, w: 292, d: 116, r: 8 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.8, 0), [-92, -58, 0], [200, 58, 0], [-30, 0, 84], [70, 0, 100], [200, -58, 50]], W, H, { pad: 14, azimuth: 112, elevation: 22 });
const DATA = { W, H, P, PLATE };
Object.assign(DATA, { GEO, PHYS, MACH, AMMO, TOUR, start: START });
const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [54, 0, 20], plate: { ...D.PLATE, h: 12, foot: 5 }, shadowBox: [-102, -68, -18, 210, 68, 130] });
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
const G3 = D.GEO, P0 = D.PHYS, AMMO = D.AMMO, TAU = Math.PI * 2, rn = () => Math.random();
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const q = (s) => document.querySelector(s), deg = (a) => (a * 180) / Math.PI;
const S = G3.S, SF = G3.SF, PX = G3.PX, ZG = G3.ZG, ZP = ZG + P0.H * S, XW = PX + SF * G3.DW, W = G3.WALL, KP = G3.KEEP, PL = D.PLATE;
const mach = (x, z) => [PX - S * x, 0, ZG + S * z], field = (d, z, y) => [PX + SF * d, y || 0, ZG + SF * z];

// ---------------- the throw: arm and sling, solved step by step ----------------
function simulate(o) {
  const { Ll, Ls, H, zg, mArm, g } = P, M = o.M, m = o.m, r = o.r, del = o.rel;
  const dcm = (Ll - Ls) / 2, I = mArm * ((Ll + Ls) * (Ll + Ls) / 12 + dcm * dcm) + M * Ls * Ls, K = M * Ls - mArm * dcm;
  const th0 = Math.asin(-(H - 0.5) / Ll), dt = 0.0005, out = [];
  const px = (th) => Ll * Math.cos(th) - Math.sqrt(Math.max(0, r * r - (H + Ll * Math.sin(th) - zg) ** 2));
  const phiOf = (th) => Math.atan2(zg - (H + Ll * Math.sin(th)), px(th) - Ll * Math.cos(th));
  const e = 1e-4;
  // free accelerations
  const acc = (th, w, ph, pw) => { const c = Math.cos(th - ph), s = Math.sin(th - ph), A11 = I + m * Ll * Ll, A12 = m * Ll * r * c, A22 = m * r * r;
    const b1 = g * Math.cos(th) * (K - m * Ll) - m * Ll * r * s * pw * pw, b2 = -m * g * r * Math.cos(ph) + m * Ll * r * s * w * w, det = A11 * A22 - A12 * A12;
    return [(b1 * A22 - A12 * b2) / det, (A11 * b2 - A12 * b1) / det]; };
  let th = th0, w = 0, t = 0, phase = 0, ph = 0, pw = 0, psi = 0, rel = null, fail = null, lift = null;
  const samp = () => { const T = [Ll * Math.cos(th), H + Ll * Math.sin(th)], p = phase === 0 ? [px(th), zg] : [T[0] + r * Math.cos(ph), T[1] + r * Math.sin(ph)]; return p; };
  let n = 0;
  while (t < 8 && !rel && !fail) {
    if (phase === 0) {
      const dp = (px(th + e) - px(th - e)) / (2 * e), dpp = (px(th + e) - 2 * px(th) + px(th - e)) / (e * e), J = I + m * dp * dp, Jp = 2 * m * dp * dpp;
      const a = (g * Math.cos(th) * K - 0.5 * Jp * w * w) / J;
      // would it lift?
      const f = phiOf(th), fw = ((phiOf(th + e) - phiOf(th - e)) / (2 * e)) * w, [a1, a2] = acc(th, w, f, fw);
      const zdd = Ll * (a1 * Math.cos(th) - w * w * Math.sin(th)) + r * (a2 * Math.cos(f) - fw * fw * Math.sin(f));
      if (zdd > 0 && w > 0.05) { phase = 1; ph = f; pw = fw; psi = Math.atan2(Math.sin(ph - th), Math.cos(ph - th)); lift = { t, th }; continue; }
      w += a * dt; th += w * dt;
      if (H + Ll * Math.sin(th) - zg >= r * 0.999) { phase = 1; ph = phiOf(th); pw = w; psi = Math.atan2(Math.sin(ph - th), Math.cos(ph - th)); lift = { t, th }; }
    } else {
      const [a1, a2] = acc(th, w, ph, pw);
      w += a1 * dt; pw += a2 * dt; th += w * dt; ph += pw * dt; psi += (pw - w) * dt;
      const p = samp();
      if (p[1] < 0.25 && t > lift.t + 0.05) fail = { kind: "ground", d: -p[0], t };
      else if (psi >= del) { const T = [-Ll * Math.sin(th) * w, Ll * Math.cos(th) * w], v = [T[0] - r * Math.sin(ph) * pw, T[1] + r * Math.cos(ph) * pw]; rel = { t, d: -p[0], z: p[1], vd: -v[0], vz: v[1], th, ph }; }
    }
    t += dt;
    if (n++ % 20 === 0) { const p = samp(); out.push([th, p[0], p[1]]); }
  }
  if (!rel && !fail) fail = { kind: "hung", t };
  const res = { th0, samples: out, rel, fail, lift, tEnd: t };
  if (!fail || fail.kind === "ground") {
    // the arm carries on, with nothing on the end of it
    let a = th, aw = w; const arm = [];
    for (let i = 0; i < 12000; i++) { aw += ((g * Math.cos(a) * K) / I - 0.9 * aw) * dt; a += aw * dt; if (i % 20 === 0) arm.push(a); }
    res.arm = arm;
  }
  if (rel) {
    const v = Math.hypot(rel.vd, rel.vz), ang = Math.atan2(rel.vz, rel.vd), tf = (rel.vz + Math.sqrt(rel.vz * rel.vz + 2 * g * rel.z)) / g;
    Object.assign(res, { v, ang, tf, range: rel.d + rel.vd * tf, apex: rel.z + (rel.vz > 0 ? rel.vz * rel.vz / (2 * g) : 0),
      eff: (0.5 * m * v * v + m * g * (rel.z - zg)) / (M * g * Ls * (Math.sin(rel.th) - Math.sin(th0))) });
  }
  return res;
}

// ---------------- state ----------------
const cfg = { ...D.start };
let now = 0, last = 0, frame = 0, visible = true, touring = !still.matches, tourStep = -1, tourWait = 0;
let shot = null, smashAt = null, snapAt = null, lastText = "", trace = [], fx = [], deb = [], debRev = 0, litter = [], marks = [], fires = [];
let ghosts = [], ghostT = 0, wall = [], wallRev = 0, breached = false, campFlat = false, flagOff = null, recock = 0;
const FLY = 2.6, END = 3.8;
// which machine: P is the one the sums use; the drawing is the standard machine scaled by MK about the foot of its pivot post
let MKI = 0, MK = 1, P = P0, TH0 = Math.asin(-(P0.H - 0.5) / P0.Ll), Km = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const LIM = () => D.MACH[MKI].limit, CY = () => (MK > 1 ? 34 : 0);
const kp = (q) => [PX + MK * (q[0] - PX), MK * q[1], ZG + MK * (q[2] - ZG)];
function rebuild() { wall = Array.from({ length: W.cols }, (_, c) => ({ n: W.rows, merlon: c % 2 === 0, off: 0, vo: 0, fr: 0 })); wallRev++; breached = false; campFlat = false; flagOff = null; deb = []; debRev++; litter = []; marks = []; fires = []; trace = []; ghosts = []; }
rebuild();
const ui = { cw: q("#cw"), cwOut: q("#cw-out"), sling: q("#sling"), slingOut: q("#sling-out"), rel: q("#rel"), relOut: q("#rel-out"), ammo: [...document.querySelectorAll("[data-ammo]")], mk: [...document.querySelectorAll("[data-machine]")], res: q("#res"), loose: q("#loose"), rebuild: q("#rebuild"), tour: q("#tour"), shot: q("#shot") };
const sliding = { cw: false, sling: false, rel: false };
let lastShot = "";
const say = (t) => { if (t !== lastShot) { ui.shot.textContent = t; lastShot = t; } };
const relText = (d) => (d === 0 ? "in line" : Math.abs(d) + "° " + (d < 0 ? "behind" : "ahead"));
function syncUi() {
  if (!sliding.cw) ui.cw.value = String(cfg.M); if (!sliding.sling) ui.sling.value = String(cfg.r); if (!sliding.rel) ui.rel.value = String(cfg.rel);
  ui.cwOut.textContent = cfg.M + " t"; ui.cwOut.dataset.bad = String(cfg.M > LIM()); ui.slingOut.textContent = cfg.r + " m"; ui.relOut.textContent = relText(cfg.rel);
  ui.ammo.forEach((b, i) => b.setAttribute("aria-pressed", String(i === cfg.ammo)));
  if (ui.res.textContent !== lastText) ui.res.textContent = lastText;
  ui.tour.setAttribute("aria-pressed", String(touring));
}

// ---------------- loosing it ----------------
function applyMachine(i) {
  const m = D.MACH[i]; MKI = i; MK = m.K; P = m.P; TH0 = Math.asin(-(P.H - 0.5) / P.Ll); Km = [MK, 0, 0, 0, MK, 0, 0, 0, MK, PX * (1 - MK), 0, ZG * (1 - MK)];
  ui.cw.min = String(m.M[0]); ui.cw.max = String(m.M[1]); ui.cw.step = String(m.M[2]); ui.sling.min = String(m.r[0]); ui.sling.max = String(m.r[1]);
  const n = q(".notch"); if (n) n.style.left = ((m.limit - m.M[0]) / (m.M[1] - m.M[0])) * 100 + "%";
  ui.mk.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
  trace = []; ghosts = []; marks = [];
  E.goal.zoom = MK > 1 ? 0.74 : 1;   // stand back: it is a big machine
}
const ensureMk = () => { if ((cfg.mk | 0) !== MKI) applyMachine(cfg.mk | 0); };
function loose() { ensureMk();
  if (smashAt !== null || snapAt !== null) return;
  trace = []; ghosts = []; ghostT = 0; recock = 0; lastText = "";
  if (cfg.M > LIM()) { shot = null; snapAt = now; say("CRACK. " + cfg.M + " tonnes hanging off an arm that was good for " + LIM() + ". The counterweight has gone straight down and the stone has not gone anywhere."); lastText = "arm snapped"; return; }
  const a = AMMO[cfg.ammo], res = simulate({ M: cfg.M * 1000, m: a.m, r: cfg.r, rel: (cfg.rel * Math.PI) / 180 });
  shot = { res, a, k: cfg.ammo, phase: "swing", t: 0, tf: 0, armT: 0, y: (rn() - 0.5) * 52, spin: 0, plan: null, roll: 0 };
  if (res.rel) shot.plan = planFlight(shot);
  say(a.name + " away…");
}
let litA = null, litZ = 0;
const fmtK = (n) => { const t = String(Math.round(n)); return t.length > 3 ? t.slice(0, -3) + "," + t.slice(-3) : t; };
function planFlight(s) {
  const r = s.res.rel, g = P.g, tf = s.res.tf, R = s.res.range;
  const at = (t) => [r.d + r.vd * t, r.z + r.vz * t - 0.5 * g * t * t], sp = (t) => Math.hypot(r.vd, r.vz - g * t);
  if (r.vd > 0) {
    const tw = (G3.DW - r.d) / r.vd;
    if (tw > 0 && tw < tf) {
      const c = clamp(Math.round((s.y + (W.cols - 1) * W.cw * 0.5) / W.cw), 0, W.cols - 1), col = wall[c], top = col.n * W.bh + (col.merlon && col.n > 0 ? W.mh : 0), z = at(tw)[1] * SF;
      if (z <= top) return { kind: "wall", T: tw, c, z, E: 0.5 * s.a.m * sp(tw) ** 2 / 1000 };
      const tk = ((KP.x0 - PX) / SF - r.d) / r.vd, zk = at(tk)[1] * SF;
      if (tk < tf && zk <= KP.h && Math.abs(s.y) <= KP.hw) return { kind: "keep", T: tk, z: zk };
      return { kind: "over", T: tf, R };
    }
  }
  const kind = R >= G3.DW - 26 ? "skip" : R > 9 * MK ? "short" : R > -9 * MK ? "self" : R > -22 ? "behind" : R > -54 ? (MK > 1 ? "behind" : "camp") : "baggage";
  if (kind !== "skip" && kind !== "short") s.y *= 0.25;
  return { kind, T: tf, R, E: 0.5 * s.a.m * sp(tf) ** 2 / 1000 };
}
function puff(p, n, col, sp, up) { for (let i = 0; i < n; i++) fx.push({ k: "dust", p: [p[0] + (rn() - 0.5) * 3, p[1] + (rn() - 0.5) * 3, p[2] + rn() * 2], v: [(rn() - 0.5) * sp, (rn() - 0.5) * sp, rn() * (up || sp * 0.6)], life: 0, max: 0.6 + rn() * 0.9, col, s: 0.7 + rn() * 0.8 }); }
function chips(p, n, col) { for (let i = 0; i < n; i++) fx.push({ k: "chip", p: [...p], v: [(rn() - 0.6) * 90, (rn() - 0.5) * 90, 20 + rn() * 90], life: 0, max: 0.6 + rn() * 0.7, col }); }
function hitWall(c0, y, z, E, fire) {
  const R = clamp(3.2 + 0.72 * Math.sqrt(E), 4.6, 15); let gone = 0;
  for (let c = 0; c < W.cols; c++) {
    const col = wall[c], yc = (c - (W.cols - 1) / 2) * W.cw; let rm = 0, low = 99;
    for (let r = 0; r < col.n; r++) if (Math.hypot(yc - y, (r + 0.5) * W.bh - z) < R) { rm++; low = Math.min(low, r); deb.push({ p: [XW + W.depth / 2, yc, ZG + (r + 0.5) * W.bh], v: [rn() < 0.3 ? -5 - rn() * 14 : 20 + rn() * 60, (rn() - 0.5) * 34, 15 + rn() * 55], sz: [W.depth, W.cw - 0.4, W.bh - 0.2], rest: false, col: (c + r) % 2 }); }
    if (rm) { if (col.merlon && (rm >= 2 || Math.hypot(yc - y, col.n * W.bh + 1.5 - z) < R)) { col.merlon = false; deb.push({ p: [XW + W.depth / 2, yc, ZG + col.n * W.bh + 1.5], v: [10 + rn() * 50, (rn() - 0.5) * 40, 30 + rn() * 40], sz: [W.depth, 5, W.mh], rest: false, col: 0 }); }
      col.n -= rm; col.fr = low; col.off = rm * W.bh; col.vo = 0; gone += rm; }
    else if (col.merlon && Math.hypot(yc - y, col.n * W.bh + 1.5 - z) < R * 0.7) { col.merlon = false; gone++; deb.push({ p: [XW + W.depth / 2, yc, ZG + col.n * W.bh + 1.5], v: [10 + rn() * 50, (rn() - 0.5) * 40, 30 + rn() * 40], sz: [W.depth, 5, W.mh], rest: false, col: 0 }); }
  }
  while (deb.length > 44) deb.shift();
  wallRev++; debRev++;
  const p = [XW - 1, y, ZG + z];
  puff(p, 14 + gone * 2, lightTheme ? "#a09a90" : "#cfc9be", 60, 50); chips(p, 10 + gone * 3, "#a9a39a");
  if (fire) fires.push({ p: [XW - 2, y, ZG + Math.max(1, z - 2)], until: now + 5 });
  setShake(0, 0); shakeAt = now; shakeA = clamp(2 + gone, 2, 8);
  const was = breached; breached = wall.some((c) => c.n === 0);
  return { gone, fresh: breached && !was };
}
let shakeAt = -9, shakeA = 0;
function land(s) {
  const pl = s.plan, a = s.a, k = pl.kind, dTxt = Math.abs(Math.round(pl.R || 0)) + " m", cow = s.k === 2, fire = s.k === 1;
  const v = "Left the sling at " + s.res.v.toFixed(0) + " m/s, " + (s.res.ang < 0 ? Math.round(-deg(s.res.ang)) + "° below level" : Math.round(deg(s.res.ang)) + "° up") + ". ";
  let msg = "", at = null, mark = null;
  if (k === "wall") {
    let h = hitWall(pl.c, s.y, Math.max(1, pl.z), pl.E, fire); if (cow && pl.E > 300) { const h2 = hitWall(pl.c, s.y, 2, pl.E, false); h = { gone: h.gone + h2.gone, fresh: h.fresh || h2.fresh }; }   // 680 kg with that much behind it does not stop at the first course: it goes on through, top to bottom
    at = [XW - 2.6, s.y]; if (cow && h.fresh) { at = [XW + W.depth / 2 + 1, (pl.c - (W.cols - 1) / 2) * W.cw]; litA = (rn() - 0.5) * 0.3; litZ = W.bh; }   // lying on the rubble in the hole she made, nose to the keep
    msg = h.fresh ? (cow ? "Through the wall. 680 kg arriving at " + Math.round(Math.sqrt((2000 * pl.E) / s.a.m)) + " m/s is about " + fmtK(pl.E) + " kJ, and the wall was not built for that. Gertie is lying on the rubble in the hole she made, facing the keep. She is fine. Her hat is not." : "Breach! That column is down to the ground. Send in whoever is paid to go first.") : h.gone ? "Hit: " + h.gone + (h.gone === 1 ? " block" : " blocks") + " gone, " + (pl.z > W.rows * W.bh * 0.7 ? "off the top of the wall." : "and what was above them has dropped.") + (cow ? " Gertie has made her point." : "") : "Hit the wall and bounced off. Not enough behind it to shift a block.";
    lastText = "200 m · wall hit" + (h.fresh ? " · BREACH" : "");
  } else if (k === "keep") { at = null; puff([KP.x0 - 1, s.y, ZG + pl.z], 16, "#cfc9be", 60, 50); chips([KP.x0 - 1, s.y, ZG + pl.z], 14, "#a9a39a"); if (flagOff === null) flagOff = now; shakeAt = now; shakeA = 4; if (fire) fires.push({ p: [KP.x0 - 1.5, s.y, ZG + Math.max(1, pl.z - 2)], until: now + 5 });
    msg = "Over the wall and into the front of the keep. The flag has come down, which they will take personally. " + (cow ? "Gertie is fine. Her hat is not." : "Ease off a touch to hit the wall."); lastText = "over the wall · hit the keep";
  } else if (k === "over") { msg = cow ? "Clean over the wall and the keep. Gertie came down about " + dTxt + " out, somewhere on the far side of the castle. She is fine. Her hat is not. Nobody inside saw a thing." : "Clean over the wall, the keep and everything else: it would have come down about " + dTxt + " out. Less counterweight, or let go later."; lastText = dTxt + " · over the lot"; }
  else if (k === "skip") { s.phase = "roll"; s.roll = 0; const p = field(pl.R, 0, s.y); puff(p, 10, lightTheme ? "#8a7a5a" : "#b7a78a", 40, 30); marks.push({ p, r: 2.4 }); return; }
  else if (k === "short") { at = field(pl.R + 3, 0, s.y); mark = field(pl.R, 0, s.y); msg = v + "Down at " + dTxt + ", " + Math.round(G3.DW - pl.R) + " m short of the wall. " + (s.res.ang < 0.2 ? "It left the sling too flat: let go earlier." : s.res.ang > 1.1 ? "It went up more than out: let go later." : cow ? (MK > 1 ? "More counterweight: the arm on Bigboi is good for 50 tonnes. She is fine. Her hat is not." : "Gertie weighs 680 kg, nearly seven times the stone, and nothing this arm can lift will get her to the wall. Try Bigboi. She is fine. Her hat is not.") : "More counterweight, or a longer sling."); lastText = dTxt + " · " + Math.round(G3.DW - pl.R) + " m short"; }
  else if (k === "self") { smashAt = now; shakeAt = now; shakeA = 9; puff([PX, 0, ZG + 6], 26, lightTheme ? "#8a7a5a" : "#b7a78a", 90, 70); chips([PX, 0, ZG + 10], 24, "#8a6238"); at = [PX + 3, -3]; msg = "Straight up, and straight back down on your own machine. The sling let go far too early. " + (cow ? "Gertie is fine. The trebuchet is not." : "That is the trebuchet's whole career, right there."); lastText = "0 m · hit your own trebuchet"; }
  else if (k === "behind") { at = field(pl.R, 0, s.y); mark = field(pl.R, 0, s.y); msg = "It went backwards: " + dTxt + " behind you. " + (cow ? "Gertie weighs 680 kg and that counterweight could barely lift her: she went up, not out, and came back over the top. She is fine. Her hat is not." : "The sling let go too early, while the stone was still on its way up the back."); lastText = dTxt + " behind you"; }
  else if (k === "camp") { campFlat = true; debRev++; const p = [G3.CAMP, 0, ZG]; puff(p, 22, lightTheme ? "#8a7a5a" : "#c9b48a", 70, 50); chips(p, 12, "#c9b48a"); at = [G3.CAMP, s.y]; shakeAt = now; shakeA = 4; msg = "Backwards, " + dTxt + ", and through your own tent. Let go later. " + (cow ? "Nobody was expecting Gertie to come back. She is fine. The tent is not." : "At least nobody was in it. Probably."); lastText = dTxt + " behind you · hit your own camp"; }
  else if (k === "baggage") { msg = "Backwards, right over the camp and into the baggage train " + dTxt + " behind you. The cook would like a word."; lastText = dTxt + " behind you"; }
  if (k !== "wall" && k !== "keep") { const p = field(clamp(pl.R, -56, 240), 0, s.y); if (k === "short" || k === "behind") puff(p, 12, lightTheme ? "#8a7a5a" : "#b7a78a", 45, 35); if (fire && p[0] < PL.x + PL.w && k !== "over" && k !== "baggage") fires.push({ p: [p[0], p[1], ZG + 0.5], until: now + 5 }); }
  if (mark) marks.push({ p: mark, r: 2.4, text: dTxt });
  if (at) { litter.push({ k: s.k, x: at[0], y: at[1], a: litA === null ? rn() * 6 : litA, z: litZ }); litA = null; litZ = 0; if (litter.length > 6) litter.shift(); }
  if (marks.length > 6) marks.shift();
  say(msg); s.phase = "done";
}
function step(dt) {
  for (const c of wall) if (c.off > 0) { c.vo += 150 * dt; c.off = Math.max(0, c.off - c.vo * dt); if (c.off === 0) { wallRev++; puff([XW - 1, (wall.indexOf(c) - (W.cols - 1) / 2) * W.cw, ZG + c.fr * W.bh], 4, "#cfc9be", 30, 20); } }
  let moving = false;
  for (const d of deb) if (!d.rest) { moving = true; d.v[2] -= 170 * dt; for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * dt; if (d.p[0] > KP.x0 - 4) { d.p[0] = KP.x0 - 4; d.v[0] *= -0.2; } if (d.p[2] <= ZG + d.sz[2] / 2) { d.p[2] = ZG + d.sz[2] / 2; if (Math.abs(d.v[2]) < 30) { d.rest = true; debRev++; } else { d.v[2] *= -0.3; d.v[0] *= 0.5; d.v[1] *= 0.5; } } }
  if (smashAt !== null && now - smashAt > END) { smashAt = null; shot = null; say("New trebuchet. The old one is firewood."); }
  if (snapAt !== null && now - snapAt > END) { snapAt = null; if (!touring) cfg.M = LIM(); say("New arm fitted, and the counterweight is back to " + (touring ? "something sensible" : LIM() + " t") + ". The red mark on the slider is there for a reason."); }
  const s = shot; if (!s) return;
  if (s.phase === "swing") {
    s.t += dt; s.spin += dt * 3;
    if (s.t >= s.res.tEnd || (s.res.fail && s.res.fail.kind === "hung" && s.t > 4)) {
      if (s.res.rel) { s.phase = "fly"; s.tf = 0; s.armT = 0; }
      else { s.phase = "done"; s.armT = 0; const f = s.res.fail, sp = s.res.samples[s.res.samples.length - 1], p = mach(sp[1], sp[2]);
        if (f.kind === "ground") { puff(p, 16, lightTheme ? "#8a7a5a" : "#b7a78a", 60, 40); shakeAt = now; shakeA = 3; litter.push({ k: s.k, x: p[0], y: 3.5, a: 1 }); say("It never got off the ground properly: the " + s.a.name.toLowerCase() + " hit the dirt on its way round. " + (cfg.M < 2.5 ? "Not enough counterweight to swing it." : "The sling is too long for a frame this tall.")); lastText = "hit the ground on the way round"; }
        else { say("It went round and round and never let go. With the pin set that far ahead, the sling has to get right out in front of the arm, and this throw never had the speed."); lastText = "never let go"; } }
    }
  } else if (s.phase === "fly") { s.tf += dt * FLY; s.armT += dt; s.spin += dt * 5; if (s.tf >= s.plan.T) { s.tf = s.plan.T; land(s); } }
  else if (s.phase === "roll") { s.roll += dt * 2.4; s.armT += dt; s.spin += dt * 9;
    if (s.roll >= 1) { const c = clamp(Math.round((s.y + (W.cols - 1) * W.cw * 0.5) / W.cw), 0, W.cols - 1), dTxt = Math.round(s.plan.R) + " m";
      if (wall[c].n === 0) { say("Down at " + dTxt + ", bounced, and rolled straight in through the breach. Somebody inside has just met it."); lastText = dTxt + " · through the breach"; }
      else { const h = hitWall(c, s.y, 2, s.plan.E * 0.3, s.k === 1); litter.push({ k: s.k, x: XW - 2.6, y: s.y, a: rn() * 6 }); say("Down at " + dTxt + ", " + Math.round(G3.DW - s.plan.R) + " m short, but it bounced and ran on into the foot of the wall" + (h.fresh ? ". Breach!" : h.gone ? ": " + h.gone + (h.gone === 1 ? " block" : " blocks") + " out of the bottom." : " and stopped dead.")); lastText = dTxt + " · bounced into the wall" + (h.fresh ? " · BREACH" : ""); }
      s.phase = "done"; } }
  else { s.armT += dt; if (s.armT > (s.res.arm ? 2.6 : 1.2)) { recock += dt; if (recock >= 1.1) { shot = null; recock = 0; } } }
}

// ---------------- geometry ----------------
const WOOD = "#8a6238", WOOD2 = "#6f4d2b", IRON = "#3a3e44", ROPE = "#d8c49a", STONE = ["#a9a39a", "#9a948b"];
const mul = (A, B) => { const o = new Array(12); for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; o[9 + i] = A[i * 3] * B[9] + A[i * 3 + 1] * B[10] + A[i * 3 + 2] * B[11] + A[9 + i]; } return o; };
const tipM = (piv, ang, axis) => { const c = Math.cos(ang), s = Math.sin(ang), R = axis === "x" ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === "z" ? [c, -s, 0, s, c, 0, 0, 0, 1] : [c, 0, s, 0, 1, 0, -s, 0, c]; return [...R, ...[0, 1, 2].map((i) => piv[i] - (R[i * 3] * piv[0] + R[i * 3 + 1] * piv[1] + R[i * 3 + 2] * piv[2]))]; };
const moveM = (v) => [1, 0, 0, 0, 1, 0, 0, 0, 1, v[0], v[1], v[2]];
// a timber between two points in the x-z plane
function beam(x0, z0, x1, z1, w, y0, y1, col, o) { const L = Math.hypot(x1 - x0, z1 - z0), nx = (-(z1 - z0) / L) * w * 0.5, nz = ((x1 - x0) / L) * w * 0.5; let ring = [[x0 + nx, z0 + nz], [x0 - nx, z0 - nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz]], A = 0; for (let i = 0; i < 4; i++) { const a = ring[i], b = ring[(i + 1) % 4]; A += a[0] * b[1] - b[0] * a[1]; } if (A < 0) ring.reverse(); return prism(ring, "y", y0, y1, col, { mat: "matte", bevel: 0.25, ...(o || {}) }); }
function frameParts() {
  const o = [];
  for (const sy of [-1, 1]) { const y0 = sy > 0 ? 6.2 : -7.8, y1 = y0 + 1.6;
    o.push(box(PX - 30, PX + 25, y0 - 0.3, y1 + 0.3, ZG, ZG + 1.8, WOOD2, { mat: "matte", bevel: 0.3 }), beam(PX - 19, ZG + 1.8, PX, ZP + 0.6, 1.9, y0, y1, WOOD), beam(PX + 19, ZG + 1.8, PX, ZP + 0.6, 1.9, y0, y1, WOOD), beam(PX, ZG + 1.8, PX, ZP + 1.6, 2.2, y0 - 0.1, y1 + 0.1, WOOD2), beam(PX - 10.2, ZG + 13, PX + 10.2, ZG + 13, 1.3, y0 - 0.2, y1 + 0.2, WOOD2)); }
  o.push(box(PX - 30, PX - 28, -8.4, 8.4, ZG + 1.8, ZG + 3.4, WOOD, { mat: "matte", bevel: 0.3 }), box(PX + 23, PX + 25, -8.4, 8.4, ZG + 1.8, ZG + 3.4, WOOD, { mat: "matte", bevel: 0.3 }));
  o.push(tube([[PX, -9.4, ZP], [PX, 9.4, ZP]], 0.9, IRON, { seg: 12, mat: "iron" }), box(PX - 28, PX + 23, -1.5, 1.5, ZG, ZG + 0.45, "#b08a58", { mat: "matte", bevel: 0.1 }));
  // winch at the back
  o.push(tube([[PX - 26, -6.2, ZG + 6], [PX - 26, 6.2, ZG + 6]], 1.5, WOOD2, { seg: 12, mat: "matte" }), tube([[PX - 26, -7.6, ZG + 6], [PX - 26, -6.2, ZG + 6]], 2.6, IRON, { seg: 8, mat: "iron" }));
  return o;
}
const AX = S * P0.Ll, AS = S * P0.Ls, BRK = 10;
const armIn = () => [box(PX - BRK, PX + AS + 1, -1.15, 1.15, ZP - 1.3, ZP + 1.3, WOOD, { mat: "matte", bevel: 0.35 }), tube([[PX + AS, -3.4, ZP], [PX + AS, 3.4, ZP]], 0.5, IRON, { seg: 8, mat: "iron" }), box(PX - 3, PX + 3, -1.4, 1.4, ZP - 1.6, ZP + 1.6, IRON, { mat: "iron", bevel: 0.3 })];
const armOut = () => [box(PX - AX, PX - BRK, -0.85, 0.85, ZP - 0.95, ZP + 0.95, WOOD, { mat: "matte", bevel: 0.3 }), tube([[PX - AX - 1.6, 0, ZP + 0.4], [PX - AX, 0, ZP]], 0.28, IRON, { seg: 6, mat: "iron" })];
function cwParts() { const a = (4.6 * Math.cbrt(cfg.M / 3)) / MK, o = [box(-a / 2, a / 2, -a / 2, a / 2, -2.6 - a, -2.6, "#5b5148", { mat: "matte", bevel: 0.4 })];
  for (const y of [-a / 2 - 0.25, a / 2 - 0.15]) o.push(box(-0.5, 0.5, y, y + 0.4, -2.6 - a * 0.5, 0.4, IRON, { mat: "iron", bevel: 0.1 }));
  for (const z of [-2.6 - a * 0.25, -2.6 - a * 0.75]) o.push(box(-a / 2 - 0.12, a / 2 + 0.12, -a / 2 - 0.12, a / 2 + 0.12, z - 0.35, z + 0.35, IRON, { mat: "iron", bevel: 0.1 }));
  return o; }
// ---- Gertie, Chief Safety Officer: the same model as in every figure (gertie/src/gertie.js), at the machine's scale ----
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

const G_UP = gertieKit("stand", S), G_DOWN = gertieKit("lie", S);
function ammoParts(k) {
  if (k === 0) return [sphere([0, 0, 0], 1.6, "#8f8a82", { mat: "concrete" })];
  if (k === 1) return [lathe([[0, -1.7], [1.15, -1.7], [1.45, -0.6], [1.45, 0.6], [1.15, 1.7], [0, 1.7]], "#6f4d2b", { c: [0, 0, 0], seg: 16, mat: "matte", emit: ["#ff7a1a", 0.12] }), cyl(0, 0, 1.5, -0.95, -0.7, IRON, 16, { mat: "iron" }), cyl(0, 0, 1.5, 0.7, 0.95, IRON, 16, { mat: "iron" })];
  return gertieAll(G_UP, { off: [-0.2, 0, -0.9] });   // about her middle, so that she tumbles about it
}
function fieldParts() {
  const o = [box(PL.x + 1.5, PL.x + PL.w - 1.5, PL.y + 1.5, PL.y + PL.d - 1.5, 0, ZG, lightTheme ? "#86a85e" : "#566f3c", { mat: "matte", bevel: 0.4 })];
  for (const d of [50, 100, 150]) { const x = PX + SF * d; o.push(tube([[x, -40, ZG], [x, -40, ZG + 8]], 0.3, "#d8d2c4", { seg: 6, mat: "matte" }), prism([[x, ZG + 8], [x, ZG + 5.4], [x + 3.4, ZG + 6.7]], "y", -40.15, -39.85, "#d84a3a", { mat: "matte", bevel: 0 })); }
  // castle: towers and a keep (the curtain wall is its own object)
  for (const sy of [-1, 1]) { const y = sy * (W.cols * W.cw * 0.5 + 6.5), x = XW + W.depth / 2;
    o.push(cyl(x, y, 7.5, ZG, ZG + 32, STONE[1], 28, { mat: "concrete" }), cyl(x, y, 8.4, ZG + 32, ZG + 34.6, STONE[0], 28, { mat: "concrete" }), lathe([[0, 34.6], [8.9, 34.6], [0, 48]], "#8a3b2e", { c: [x, y, ZG], seg: 28, mat: "matte" })); }
  o.push(box(KP.x0, KP.x1, -KP.hw, KP.hw, ZG, ZG + KP.h, STONE[1], { mat: "concrete", bevel: 0.4 }));
  for (const x of [KP.x0, KP.x1 - 4]) for (const y of [-KP.hw, -2, KP.hw - 4]) o.push(box(x, x + 4, y, y + 4, ZG + KP.h, ZG + KP.h + 3, STONE[0], { mat: "concrete", bevel: 0.3 }));
  o.push(box(KP.x0 - 0.15, KP.x0, -1.2, 1.2, ZG + 24, ZG + 30, "#1d1f22", { bevel: 0, flat: true }), tube([[(KP.x0 + KP.x1) / 2, 0, ZG + KP.h], [(KP.x0 + KP.x1) / 2, 0, ZG + KP.h + 3]], 0.9, STONE[0], { seg: 8, mat: "concrete" }));
  // camp: fire, ammunition, and the engineer
  const cy = CY(); o.push(sphere([PX - 9, -15 - cy, ZG + 1.4], 1.5, "#8f8a82", { mat: "concrete" }), sphere([PX - 6, -16.4 - cy, ZG + 1.4], 1.5, "#8f8a82", { mat: "concrete" }), sphere([PX - 7.6, -15.4 - cy, ZG + 3.6], 1.5, "#8f8a82", { mat: "concrete" }));
  o.push(tube([[G3.CAMP + 17, 15 + cy, ZG + 0.6], [G3.CAMP + 21, 18 + cy, ZG + 0.6]], 0.5, WOOD2, { seg: 6, mat: "matte" }), tube([[G3.CAMP + 21, 15 + cy, ZG + 0.6], [G3.CAMP + 17, 18 + cy, ZG + 0.6]], 0.5, WOOD2, { seg: 6, mat: "matte" }));
  o.push(lathe([[0, 0], [1.7, 0], [1.3, 4.3], [0.5, 4.9], [0, 4.9]], "#3f6a9a", { c: [PX - 15, 13 + cy, ZG], seg: 14, mat: "matte" }), sphere([PX - 15, 13 + cy, ZG + 5.9], 1.05, "#e2b891", { mat: "matte" }));
  return o;
}
function wallParts() {
  const o = [];
  for (let c = 0; c < W.cols; c++) { const col = wall[c], yc = (c - (W.cols - 1) / 2) * W.cw;
    for (let r = 0; r < col.n; r++) { const z = ZG + r * W.bh + (r >= col.fr ? col.off : 0); o.push(box(XW, XW + W.depth, yc - W.cw / 2 + 0.12, yc + W.cw / 2 - 0.12, z + 0.08, z + W.bh - 0.08, STONE[(c + r) % 2], { mat: "concrete", bevel: 0.3 })); }
    if (col.merlon && col.n > 0) { const z = ZG + col.n * W.bh + col.off; o.push(box(XW, XW + W.depth, yc - 2.6, yc + 2.6, z, z + W.mh, STONE[0], { mat: "concrete", bevel: 0.3 })); } }
  return o;
}
const debParts = () => deb.map((d) => box(d.p[0] - d.sz[0] / 2, d.p[0] + d.sz[0] / 2, d.p[1] - d.sz[1] / 2, d.p[1] + d.sz[1] / 2, d.p[2] - d.sz[2] / 2, d.p[2] + d.sz[2] / 2, STONE[d.col], { mat: "concrete", bevel: 0.3 }));
function campParts() { const x = G3.CAMP, cy = CY(), h = campFlat ? 0.9 : 9.5, w = campFlat ? 11 : 8, o = [prism([[cy - w, ZG], [cy + w, ZG], [cy + (campFlat ? 3 : 0), ZG + h]], "x", x - 9, x + 9, "#cdb78c", { mat: "matte", bevel: 0.2 })];
  if (!campFlat) o.push(prism([[cy - 2.2, ZG], [cy + 2.2, ZG], [cy, ZG + 6]], "x", x + 9, x + 9.15, "#3a3026", { bevel: 0, flat: true }), tube([[x - 9.6, cy, ZG], [x - 9.6, cy, ZG + 13]], 0.3, WOOD2, { seg: 6, mat: "matte" }), prism([[x - 9.6, ZG + 13], [x - 14, ZG + 11.5], [x - 9.6, ZG + 10]], "y", cy - 0.15, cy + 0.15, "#3f6a9a", { mat: "matte", bevel: 0 }));
  else o.push(tube([[x - 9.6, cy, ZG + 0.4], [x - 2, cy + 9, ZG + 0.4]], 0.3, WOOD2, { seg: 6, mat: "matte" }));
  return o; }
const flagParts = () => { const x = (KP.x0 + KP.x1) / 2; return [tube([[x, 0, ZG + KP.h + 3], [x, 0, ZG + KP.h + 17]], 0.35, "#d8d2c4", { seg: 6, mat: "matte" }), prism([[x, ZG + KP.h + 17], [x - 8, ZG + KP.h + 14.5], [x, ZG + KP.h + 12]], "y", -0.15, 0.15, "#b8281e", { mat: "matte", bevel: 0 })]; };

// where the arm and the stone are right now
function pose() {
  const s = shot; let th = TH0, p = null, flying = false, slingTo = null;
  const r0 = mach(P.Ll * Math.cos(TH0) - Math.sqrt(cfg.r * cfg.r - (0.5 - P.zg) ** 2), P.zg);
  if (snapAt !== null || !s) return { th, p: r0, flying, ready: true };
  const sa = s.res.samples, at = (t) => { const f = clamp(t / 0.01 - 1, 0, sa.length - 1), i = Math.floor(f), j = Math.min(sa.length - 1, i + 1), u = f - i; return [sa[i][0] + (sa[j][0] - sa[i][0]) * u, sa[i][1] + (sa[j][1] - sa[i][1]) * u, sa[i][2] + (sa[j][2] - sa[i][2]) * u]; };
  if (s.phase === "swing") { const a = at(s.t); th = a[0]; p = mach(a[1], a[2]); }
  else {
    const arm = s.res.arm, e = at(9); th = arm ? arm[Math.min(arm.length - 1, Math.floor(s.armT / 0.01))] : e[0];
    if (s.res.rel) { const r = s.res.rel, pl = s.plan, T = pl.T, t = s.phase === "fly" ? s.tf : T, u = t / T, d = r.d + r.vd * t, z = r.z + r.vz * t - 0.5 * P.g * t * t;
      p = field(d, Math.max(0, z), s.y * u); p[0] += (S - SF) * r.d * (1 - u); p[2] += (S - SF) * r.z * (1 - u); flying = s.phase === "fly";
      if (s.phase === "roll") { p = field(pl.R + (G3.DW - 2.4 - pl.R) * s.roll, 0, s.y); p[2] = ZG + s.a.rest + 3 * Math.abs(Math.sin(s.roll * Math.PI * 2)) * (1 - s.roll); flying = true; }
      if (s.phase === "done") p = null;
      const k = sm(0, 1.3, s.armT); slingTo = [-Math.cos(r.ph) * (1 - k), Math.sin(r.ph) * (1 - k) - k]; }
    else if (s.phase === "done") { p = s.res.fail.kind === "hung" ? mach(e[1], e[2]) : null; slingTo = s.res.fail.kind === "hung" ? null : [0, -1]; }
    if (recock > 0) { const k = sm(0, 1.1, recock); th = th + (TH0 - th) * k; if (k > 0.85) { p = r0; slingTo = null; } }
  }
  return { th, p, flying, slingTo };
}
function draw(dt = 0) {
  ensureMk();
  const s = shot, ps = pose(), a = AMMO[cfg.ammo], K = smashAt !== null ? now - smashAt : -1, N = snapAt !== null ? now - snapAt : -1, piv = [PX, 0, ZP];
  let th = ps.th, base = null;
  if (K >= 0) base = tipM([PX, 8.2 * MK, ZG], -1.42 * sm(0, 0.55, K) * (1 - sm(END - 0.7, END - 0.1, K)), "x");
  const wrap = (m) => (base ? mul(base, mul(Km, m)) : mul(Km, m));
  let mIn = tipM(piv, th, "y"), mOut = mIn, thIn = th;
  if (N >= 0) { const back = 1 - sm(END - 0.7, END - 0.1, N); thIn = TH0 + (Math.PI / 2 - TH0) * (1 - Math.exp(-2.2 * N) * Math.cos(5 * N)) * back; mIn = tipM(piv, thIn, "y");
    const tip = [PX - AX * Math.cos(TH0), 0, ZP + AX * Math.sin(TH0)]; mOut = mul(tipM(tip, -TH0 * sm(0, 0.42, N) * back, "y"), tipM(piv, TH0, "y")); }
  const hinge = [PX + AS * Math.cos(thIn), 0, ZP - AS * Math.sin(thIn)], drop = N >= 0 ? -Math.min(hinge[2] - ZG - 2.6 - (4.6 * Math.cbrt(cfg.M / 3)) / MK, 240 * Math.max(0, N - 0.25) ** 2) * (1 - sm(END - 0.7, END - 0.1, N)) : 0;
  const objs = [{ cache: "field", rev: (lightTheme ? 1 : 0) + 2 * MKI, parts: fieldParts }, { cache: "frame", rev: 0, m: wrap(moveM([0, 0, 0])), parts: frameParts }, { cache: "armIn", rev: 0, m: wrap(mIn), parts: armIn }, { cache: "armOut", rev: 0, m: wrap(mOut), parts: armOut },
    { cache: "cw", rev: cfg.M + ":" + MK, m: wrap(moveM([hinge[0], hinge[1], hinge[2] + drop])), parts: cwParts }, { cache: "camp", rev: (campFlat ? 1 : 0) + 2 * MKI, parts: campParts }];
  if (wall.some((c) => c.off > 0)) objs.push({ parts: wallParts() }); else objs.push({ cache: "wall", rev: wallRev, parts: wallParts });
  if (deb.length) { if (deb.some((d) => !d.rest)) objs.push({ parts: debParts() }); else objs.push({ cache: "deb", rev: debRev, parts: debParts }); }
  if (flagOff === null) objs.push({ cache: "flag", rev: 0, parts: flagParts });
  else { const c = now - flagOff; if (c < 2.2) objs.push({ cache: "flag", rev: 0, m: mul(moveM([30 * c, 26 * c, 50 * c - 80 * c * c]), tipM([(KP.x0 + KP.x1) / 2, 0, ZG + KP.h + 3], 3 * c, "x")), parts: flagParts }); }
  litter.forEach((l, i) => objs.push({ cache: "lit" + i, rev: l.k, m: mul(moveM([l.x, l.y, ZG + AMMO[l.k].lie + (l.z || 0)]), l.k === 2 ? tipM([0, 0, 0], l.a, "z") : l.k ? mul(tipM([0, 0, 0], l.a, "z"), tipM([0, 0, 0], Math.PI / 2, "x")) : moveM([0, 0, 0])), parts: () => (l.k === 2 ? gertieAll(G_DOWN, { hat: "flat" }) : ammoParts(l.k)) }));
  const tipW = N >= 0 ? mach(P.Ll * Math.cos(TH0), P.H + P.Ll * Math.sin(TH0)) : kp([PX - AX * Math.cos(th), 0, ZP + AX * Math.sin(th)]);
  if (ps.p && K < 0) { const k = s ? s.k : cfg.ammo, spin = s ? s.spin : 0; objs.push({ cache: "ammo" + k, rev: 0, m: mul(moveM([ps.p[0], ps.p[1], Math.max(ps.p[2], ZG + AMMO[k].rest * (ps.flying ? 0 : 1))]), tipM([0, 0, 0], spin, "y")), parts: () => ammoParts(k) }); }
  let svg = E.render(objs);
  // sling
  if (K < 0) { let end = null; if (ps.p && !ps.flying && (!s || s.phase === "swing" || recock > 0 || (s.res.fail && s.res.fail.kind === "hung"))) end = [ps.p[0], ps.p[1], Math.max(ps.p[2], ZG + 0.8)]; else if (ps.slingTo) { const L = Math.hypot(ps.slingTo[0], ps.slingTo[1]) || 1, r = cfg.r * S; end = [tipW[0] + (ps.slingTo[0] / L) * r, 0, Math.max(ZG + 0.4, tipW[2] + (ps.slingTo[1] / L) * r)]; }
    if (end) E.line(tipW, end, 0.55, ROPE, 0.95); }
  // tracer (x-ray): where the stone has been
  if (ps.p && dt > 0 && s && (s.phase === "swing" || ps.flying) && frameN % 2 === 0) trace.push([...ps.p]);
  if (trace.length > 420) trace.shift();
  // multiple exposure of the swing (x-ray): the arm and sling every tenth of a second
  if (s && s.phase === "swing" && ps.p && dt > 0 && s.t >= ghostT) { ghostT = s.t + 0.1; ghosts.push([kp([PX + AS * Math.cos(th), 0, ZP - AS * Math.sin(th)]), kp([PX - AX * Math.cos(th), 0, ZP + AX * Math.sin(th)]), [...ps.p]]); }
  if (E.xray > 0.05) { const gc = lightTheme ? "#c8501a" : "#ffd27a";
    for (const g of ghosts) { E.line(g[0], g[1], 0.5, gc, 0.2 * E.xray, !lightTheme); E.line(g[1], g[2], 0.3, gc, 0.3 * E.xray, !lightTheme); E.sprite(g[2], 0.9, gc, 0.6 * E.xray, !lightTheme, 1); }
    for (const t of trace) E.sprite(t, 0.55, gc, 0.75 * E.xray, !lightTheme, 1); }
  // fire, dust and chips
  if (dt > 0) { if (s && s.k === 1 && ps.p && (ps.flying || s.phase === "swing")) for (let j = 0; j < 2; j++) fx.push({ k: "fire", p: [ps.p[0] + (rn() - 0.5), ps.p[1] + (rn() - 0.5), ps.p[2] + 1], v: [(rn() - 0.5) * 8, (rn() - 0.5) * 8, 10 + rn() * 14], life: 0, max: 0.35 + rn() * 0.3 });
    fires = fires.filter((f) => now < f.until); for (const f of fires) for (let j = 0; j < 2; j++) fx.push({ k: "fire", p: [f.p[0] + (rn() - 0.5) * 6, f.p[1] + (rn() - 0.5) * 6, f.p[2]], v: [(rn() - 0.5) * 6, (rn() - 0.5) * 6, 14 + rn() * 22], life: 0, max: 0.4 + rn() * 0.5 });
    if (!campFlat && rn() < 0.5) fx.push({ k: "fire", p: [G3.CAMP + 19 + (rn() - 0.5) * 1.6, 16.5 + CY() + (rn() - 0.5) * 1.6, ZG + 1], v: [(rn() - 0.5) * 3, (rn() - 0.5) * 3, 7 + rn() * 9], life: 0, max: 0.3 + rn() * 0.4 }); }
  fx = fx.filter((p) => {
    p.life += dt; if (p.life > p.max) return false;
    const t = p.life / p.max;
    if (p.k === "chip") p.v[2] -= 220 * dt; else if (p.k === "dust") { p.v[0] *= 0.94; p.v[1] *= 0.94; p.v[2] *= 0.93; }
    for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt;
    if (p.k === "chip") { if (p.p[2] < ZG) return false; E.sprite(p.p, 0.7, p.col, 0.95); }
    else if (p.k === "fire") E.sprite(p.p, 2.6 * (1 - t * 0.6), t < 0.4 ? "#ffd27a" : "#ff6a1a", 0.7 * (1 - t), true, 1);
    else E.sprite(p.p, (4 + 13 * t) * p.s, p.col, (lightTheme ? 0.5 : 0.32) * (1 - t));
    return true;
  });
  // lettering
  for (const d of [50, 100, 150]) { const p = E.project([PX + SF * d, -40, ZG + 11]); svg += '<text class="mk-lab fl" text-anchor="middle" x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '">' + d + " m</text>"; }
  { const p = E.project([XW + W.depth / 2, -(W.cols * W.cw * 0.5 + 6.5), ZG + 53]); svg += '<text class="mk-lab fl" text-anchor="middle" x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '">' + G3.DW + " m</text>"; }
  for (const m of marks) if (m.text) { const p = E.project([m.p[0], m.p[1], ZG + 5]); svg += '<text class="mk-lab gl" text-anchor="middle" x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '">' + m.text + "</text>"; }
  const m2 = E.faceMatrix([PL.x + 12, PL.y + PL.d - 13, 0.05], [1, 0, 0], [0, 1, 0]);
  if (m2) svg += '<g transform="' + m2 + '"><text class="pt bench" x="0" y="5" font-size="5">SIEGE WORKS</text></g>';
  if (sceneG.innerHTML !== svg) sceneG.innerHTML = svg;
  const sh = now - shakeAt; if (sh >= 0 && sh < 0.6) { const A = shakeA * Math.exp(-sh / 0.16); setShake(A * Math.sin(sh * 90), A * Math.cos(sh * 71)); } else setShake(0, 0);
  const text = N >= 0 ? "arm snapped · " + cfg.M + " t on a " + LIM() + " t arm" : K >= 0 ? "that was your own trebuchet"
    : !s ? "ready · " + cfg.M + " t · " + cfg.r + " m sling · " + a.name.toLowerCase() : s.phase === "swing" ? "loosed · counterweight falling" : s.phase === "fly" || s.phase === "roll" ? "airborne · " + s.res.v.toFixed(0) + " m/s at " + Math.round(deg(s.res.ang)) + "°" : lastText || "done";
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuetext", text);
}

// ---------------- running it ----------------
let frameN = 0;
const TOUR = D.TOUR;
function tick(t) {
  const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60;
  last = t; now += dt; frameN++;
  if (touring && !shot && smashAt === null && snapAt === null) {
    tourWait -= dt;
    if (tourWait <= 0) {
      const cur = TOUR[Math.max(0, tourStep)];
      if (tourStep >= 0 && !cur.done) { cur.done = true; loose(); tourWait = 1.4; }
      else { tourStep = (tourStep + 1) % TOUR.length; const st = TOUR[tourStep]; st.done = false; if (tourStep === 0 || breached) rebuild(); Object.assign(cfg, st.c); tourWait = 1.8; say(st.say); }
    }
  }
  step(dt);
  draw(dt); syncUi();
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const takeOver = () => { touring = false; };
const set = (k, v) => { takeOver(); if (smashAt !== null || snapAt !== null) return; if (shot) { shot = null; recock = 0; } cfg[k] = v; say(k === "M" && v > LIM() ? v + " tonnes. The arm is only good for " + LIM() + ". Go on, then." : "Changed. Loose it."); run(); };
const go = () => { takeOver(); if (shot) { shot = null; recock = 0; } loose(); run(); };
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
for (const [k, key] of [["cw", "M"], ["sling", "r"], ["rel", "rel"]]) {
  ui[k].addEventListener("input", () => { sliding[k] = true; set(key, +ui[k].value); });
  ui[k].addEventListener("change", () => { sliding[k] = false; run(); });
}
ui.ammo.forEach((b, i) => b.addEventListener("click", () => set("ammo", i)));
function pickMk(i) { takeOver(); if (smashAt !== null || snapAt !== null) return; shot = null; recock = 0; cfg.mk = i; Object.assign(cfg, D.MACH[i].start); applyMachine(i); say(i ? "Bigboi: the same machine at twice the size, eight times the timber, and an arm good for 50 tonnes. Built for one passenger." : "Back to the standard machine. Arm good for 10 tonnes."); run(); }
ui.mk.forEach((b, i) => b.addEventListener("click", () => pickMk(i)));
ui.loose.addEventListener("click", go);
ui.rebuild.addEventListener("click", () => { takeOver(); rebuild(); shot = null; lastText = ""; say("Wall rebuilt, tent back up, field cleared. As you were."); run(); });
ui.tour.addEventListener("click", () => { touring = !touring; if (touring) { tourStep = -1; tourWait = 0; shot = null; } run(); });
onTap(go);
stage.addEventListener("keydown", (ev) => {
  const big = ev.shiftKey ? 4 : 1, map = { x: () => { setX(!E.xrayOn); run(); }, X: () => { setX(!E.xrayOn); run(); }, ArrowRight: () => set("M", clamp(cfg.M + D.MACH[MKI].M[2] * big, D.MACH[MKI].M[0], D.MACH[MKI].M[1])), ArrowLeft: () => set("M", clamp(cfg.M - D.MACH[MKI].M[2] * big, D.MACH[MKI].M[0], D.MACH[MKI].M[1])), ArrowUp: () => set("r", clamp(cfg.r + 0.5, D.MACH[MKI].r[0], D.MACH[MKI].r[1])), ArrowDown: () => set("r", clamp(cfg.r - 0.5, D.MACH[MKI].r[0], D.MACH[MKI].r[1])), b: () => pickMk(1 - MKI), B: () => pickMk(1 - MKI),
    q: () => set("rel", clamp(cfg.rel - 5, -90, 60)), e: () => set("rel", clamp(cfg.rel + 5, -90, 60)), 1: () => set("ammo", 0), 2: () => set("ammo", 1), 3: () => set("ammo", 2), r: () => ui.rebuild.click(), " ": go, Enter: go };
  if (map[ev.key]) { ev.preventDefault(); map[ev.key](); }
});
window.__fig = { E, x: setX, freeze: () => { visible = false; cancelAnimationFrame(frame); frame = 0; }, set: (o) => { takeOver(); shot = null; recock = 0; Object.assign(cfg, o); }, loose: go, sim: simulate, state: () => ({ phase: shot && shot.phase, plan: shot && shot.plan, lastText, breached }) };
setX(true); say("Counterweight, sling length and when the sling lets go. The wall is 200 metres away. Knock it down."); syncUi(); draw();

`;

const CSS = `.pt{font-family:var(--anatomy-mono);fill:#23262b;font-weight:700}.pt.bench{fill:#e8f0dc;font-weight:600;letter-spacing:.08em;opacity:.55}
.gl{font-size:calc(12.5px*var(--mk-ts,1))}.fl{font-weight:500;font-size:calc(10.5px*var(--mk-ts,1));fill:var(--anatomy-muted)}
@media (min-width:561px){.mk-hint{top:46px}}
.ctl #loose{padding:7px 16px;font-weight:600;letter-spacing:.06em}
.slide{padding-top:12px}.notch{position:absolute;top:8px;bottom:0;width:0;border-left:2px solid var(--mk-danger);pointer-events:none}.notch::after{content:attr(data-label);position:absolute;bottom:100%;right:-2px;font-size:9.5px;white-space:nowrap;color:var(--mk-danger)}
#cw-out[data-bad="true"]{color:var(--mk-danger)}
.ctl .res{min-width:0;flex:1;text-align:left;font-weight:600;color:var(--anatomy-strong)}`;

const stage = stageHtml({
  W, H, fig: "Fig 30", title: "Trebuchet", xray: true,
  label: "A counterweight trebuchet on a grass field, with a tent and campfire behind it and a castle wall, two towers and a keep 200 metres downrange. A second machine, Bigboi, is the same trebuchet at twice the size. Loosing it drops the counterweight, swings the arm over and whips a stone, a burning barrel or a cow in a hard hat out of the sling. Depending on the settings it knocks blocks out of the wall, falls short, flies over, goes backwards into the camp, comes down on the trebuchet itself, or the arm snaps. On Bigboi the cow goes through the wall or clean over the castle. A tracer view shows the path the load took.",
  keysHelp: "Trebuchet: drag to rotate, X for the tracer, tap or space looses; left and right change the counterweight (shift for big steps), up and down the sling, Q and E the release, 1 to 3 the load, R rebuilds the wall, B swaps between the standard machine and Bigboi",
  extra: ``,
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Trebuchet controls">
  <div class="ctl-row"><span class="ctl-label">Machine</span><button type="button" data-machine="0" aria-pressed="true">Standard<small>9 m arm</small></button><button type="button" data-machine="1" aria-pressed="false">Bigboi<small>18 m arm</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Weight</span><div class="slide"><span class="notch" style="left:${((GEO.LIMIT - 1) / 13) * 100}%" data-label="arm limit"></span><input id="cw" type="range" min="1" max="14" step="0.25" value="${START.M}" aria-label="Counterweight in tonnes"></div><output id="cw-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Sling</span><div class="slide"><input id="sling" type="range" min="4" max="11" step="0.5" value="${START.r}" aria-label="Sling length in metres"></div><output id="sling-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Lets go</span><div class="slide"><input id="rel" type="range" min="-90" max="60" step="5" value="${START.rel}" aria-label="Release: angle of the sling to the arm when it lets go, negative is earlier"></div><output id="rel-out"></output></div>
  <div class="ctl-row"><span class="ctl-label">Load</span><button type="button" data-ammo="0" aria-pressed="true">Stone<small>100 kg</small></button><button type="button" data-ammo="1" aria-pressed="false">Fire barrel<small>60 kg</small></button><button type="button" data-ammo="2" aria-pressed="false">Gertie<small>680 kg</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Last shot</span><output id="res" class="res"></output></div>
  <div class="ctl-row"><span class="ctl-label">Run</span><button type="button" id="loose" class="danger">LOOSE</button><button type="button" id="rebuild">Rebuild</button><button type="button" id="tour" aria-pressed="true">Demo tour</button></div>
</div>`;

const foot = footHtml({
  theme, slug: "trebuchet",
  real: "the swing. The arm and sling are solved as a proper two-part pendulum driven by the falling counterweight, with the stone sliding along a trough until the sling lifts it, so the way range changes with counterweight, sling length and release point is how a trebuchet behaves. Gertie weighs what a mature Holstein does, about 680 kg (Oklahoma State University), and that is what she weighs here. For scale, Guinness World Records has the biggest wooden trebuchet on record, Edward I's Warwolf of 1304, throwing about 120 kg some 200 m.",
  made: "the numbers. The counterweight is fixed to the arm (real ones usually hang), there is no air drag or friction so it out-throws a real machine, and the arm's 10 t limit, the weights of the stone and the barrel, and the wall are invented. So is Gertie, apart from her weight, and so is Bigboi: the standard machine at twice the size, with an arm good for 50 t. Nobody has built one. The field is squashed: the wall is 200 m away but drawn about four times closer than the machine's scale.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Trebuchet", fig: "Fig 30", hint: "Tap: loose", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "A trebuchet is a see-saw with a grudge. A heavy box on the short end of the arm drops a few metres, and the long end, four times longer, comes round four times faster. The sling on the end is the clever part: it swings out as the arm comes over and whips the stone round faster again, and it lets go when its ring slips off a pin on the tip of the arm. Bend that pin one way and it lets go early, and the stone goes up, or back over your own head. Bend it the other way and it lets go late, and the stone goes into the ground in front of you. A longer sling throws harder but lets go later, so the two have to be tuned together. No engineering value here. Just siege warfare.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
