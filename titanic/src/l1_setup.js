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
