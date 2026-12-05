import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 1200, H = 720;
// the physics files are plain scripts, pasted into the page as they are (and loaded the same way by the tests)
const NET_JS = readFileSync(join(HERE, "net.js"), "utf8");
const OPS_JS = readFileSync(join(HERE, "ops.js"), "utf8");
const VENT_JS = readFileSync(join(HERE, "vent.js"), "utf8");
const BLAST_JS = readFileSync(join(HERE, "blast.js"), "utf8");
const DAMAGE_JS = readFileSync(join(HERE, "damage.js"), "utf8");
const GERTIE_JS = readFileSync(join(HERE, "gertie-fate.js"), "utf8");

const TXT = {
  start: "A development section 200 m underground. Fresh air goes down the winding shaft and along the intake to the faces, then back along the return and up the fan shaft.",
  section: "The whole section: two roadways 400 m long, 40 m apart, joined by cut-throughs every 100 m. All but the last are closed with stoppings, so the air has to reach the faces before it can cross over.",
  faces: "The faces. The continuous miner cuts the intake heading and loads the shuttle car; the return heading is drilled and blasted. The curtain off the last cut-through turns some of the air up to the miner.",
  pit: "Pit bottom. The belt tips into the skip, which winds the coal 200 m up the winding shaft. The refuge chamber sits in a cuddy beside the belt.",
  surface: "On top: the headframe and winder over the winding shaft, and the main fan drawing air up the fan shaft and out through the evasé. The lid on the fan shaft is the explosion door.",
  launch: "Cow launch tube: a charge of air at 1,000 kPa over the whole section, set by hand. Nothing in this mine comes near it; it is here so Gertie can fly. Whether she does is still up to the wind.",
  // Gertie (#Z, #V, #K, #VD are filled in on the page)
  gRefuge: "The flame will reach the shaft bottom, so Gertie runs for the refuge chamber.",
  gIn: "Gertie is in the refuge chamber with the door shut.",
  gFlee: "A new flame is coming for the shaft bottom. Gertie runs for the refuge chamber.",
  gOut: "Gertie walks out of the refuge chamber. No hat. Not a scratch.",
  gKnocked: "The blast knocks Gertie flat.",
  gRise: "The wind carried Gertie #Z m up the winding shaft and dropped her back down it.",
  gUp: "Gertie gets up. No hat. Not a scratch.",
  gStood: "Gertie braced and stayed on her feet. The hat did not.",
  gFly: "Gertie leaves the top of the winding shaft at #V m/s, about #K km/h.",
  gChute: "Out comes the parachute from Fig 37, 2.4 m across with her face on it: a parachute far too small for a cow. She is heading down at about #VD m/s. The hat did not make it.",
  gLanded: "Gertie is down #D m from the collar at #V m/s, about #K km/h. No hat. Cow fine.",
};

// ---- the stage: metres. x along the roadways (0 at the shafts, 400 at the last cut-through, faces at 410), intake y = 0,
// return y = 40, z up with the seam floor at z = 0 and the surface at z = 200. The rock in front and over the roadways is cut away.
const BOX = { x0: -34, x1: 420, y0: -14, y1: 62, z0: -12, z1: 200 };
// the strata wall behind the return runs the full 200 m to the grass only by the shafts; inbye of them it is cut down in steps
// to WALL_LOW, so the section view frames the mine rather than the rock (each step: [x from, top of the wall])
const WALL_STEPS = [[-34, 200], [26, 176], [44, 140.4], [62, 118], [80, 80], [98, 53.6], [116, 31]], WALL_LOW = 31, WALL_HI_X = 116;
const AZ = 258, EL = 50;                    // turned a little more side-on and looking down a little more than before, so the 400 m section fills the width
const corners = [];
for (const x of [BOX.x0, BOX.x1]) for (const y of [BOX.y0, BOX.y1]) for (const z of [BOX.z0, WALL_LOW]) corners.push([x, y, z]);
for (const x of [BOX.x0, 26]) for (const y of [BOX.y0, BOX.y1]) corners.push([x, y, BOX.z1]);
const P = k.fitProjection(corners.concat([[0, 0, 232], [-30, 40, 217]]), W, H, { pad: 14, azimuth: AZ, elevation: EL });
// looks: a point to put in the middle of the stage and a zoom. The section look is the home view
const LOOKS = {
  section: { q: null, zoom: 1 },
  faces: { q: [397, 19, 1], zoom: 8.5, az: 236, el: 38, light: [409, 0, 1] },   // light: where "Light it" lights here (the miner face)
  pit: { q: [4, -3, -3], zoom: 7, az: 245, el: 34 },
  surface: { q: [-10, 18, 210], zoom: 4.4, az: 244, el: 22 },
};
// on a phone the stage is nearly square (1 : 1.08, see the shell's CSS) and the W x H frame sits in the middle of it, so the home view
// there is fitted to the whole square and turned further round, which lays the 400 m section across it diagonally
const HP = Math.round(W * 1.08), PP = k.fitProjection(corners.concat([[0, 0, 232], [-30, 40, 217]]), W, HP, { pad: 24, azimuth: 222, elevation: 40 });
PP.origin = [PP.origin[0], PP.origin[1] - (HP - H) / 2];
const DATA = { W, H, P, PP, PIVOT: [200, 20, 0], TXT, LOOKS, ZMAX: 16, WALL_STEPS };

const LIVE = `
${engineScript()}
const D = __DATA__;
${NET_JS}
${OPS_JS}
${VENT_JS}
${BLAST_JS}
${DAMAGE_JS}
${GERTIE_JS}
const stage = document.querySelector(".mk-stage");
const storyEl = document.querySelector("#shot");
const sceneG = stage.querySelector('[data-part="scene"]');
const lightTheme = document.body.dataset.theme === "light";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const RAD = Math.PI / 180, TAU = Math.PI * 2, UNIT = Math.sqrt(1.6);
const PROJ = matchMedia("(max-width:560px)").matches ? D.PP : D.P;
const P0 = { origin: PROJ.origin.slice(), scale: PROJ.scale, az: PROJ.azimuth, el: PROJ.elevation };
const AO0 = 22 / (P0.scale * UNIT);
const E = mk2(stage, PROJ, { W: D.W, H: D.H, pivot: D.PIVOT, plate: null, ao: 0.75, aoRadius: AO0, ink: 0.4, bloom: 0.8, bevel: 0.03, mat: "satin" });
const { box, cyl, prism, circle, lathe, tube, loft, tris } = E;
E.bindTools(stage);
const tell = (t) => { storyEl.textContent = t || ""; };

// 3x4 matrices: [r00 r01 r02 r10 r11 r12 r20 r21 r22 tx ty tz]
const mMul = (a, b) => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  a[0] * b[9] + a[1] * b[10] + a[2] * b[11] + a[9], a[3] * b[9] + a[4] * b[10] + a[5] * b[11] + a[10], a[6] * b[9] + a[7] * b[10] + a[8] * b[11] + a[11]];
const mT = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const mRy = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c, 0, 0, 0]; };
const mRz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0]; };
const mRx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0]; };
const mApply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]];

// ===================== the network, and where everything sits on it =====================
const NET = buildNet();
const node = (id) => NET.nodes[id].p;
const segsOf = (kind) => NET.segs.filter((s) => s.kind === kind);
const RW = 5.2, RH = 3.3, HW = RW / 2;                      // roadway width and height
const Y_IN = node(segsOf("intake")[0].a)[1], Y_RET = node(segsOf("return")[0].a)[1];
const X_END = Math.max.apply(null, segsOf("intake").map((s) => node(s.b)[0]));                   // 400: the last junction
const X_FACE = Math.max.apply(null, NET.nodes.filter((n) => n.kind === "face").map((n) => n.p[0]));   // 410: the faces
const XCUTS = segsOf("xcut").map((s) => ({ x: node(s.a)[0], stopping: s.stopping })).sort((a, b) => a.x - b.x);
const SHAFT_W = segsOf("shaftW")[0], SHAFT_F = segsOf("shaftF")[0];
const SW = node(SHAFT_W.a), SF = node(SHAFT_F.a), DEPTH = node(SHAFT_W.b)[2] - SW[2];
const SR = Math.sqrt(SHAFT_W.area / Math.PI);                // shaft radius, 3 m
const TOP = SW[2] + DEPTH;                                  // the surface
const PH = 1.0, PF = 0.4;                                   // the coal left standing is drawn cut down to these (pillars, and in front of the intake) so you can see in
const SUMP = -12, NOTCH = 8;                                          // the winding shaft goes on below the roadway floor to load the skip
const BELT_Y = Y_IN - 1.45, X_TAIL = 344, X_HEAD = 4.6;

const COL = {
  coalCut: "#33302d", coalFace: "#1d1b1a", rib: "#8b8780", floor: lightTheme ? "#a9a69e" : "#97948c",
  clay: "#5b5751", silt: "#6f6a60", sand: "#b39a73", sand2: "#a58c6b", mud: "#6a655d", weath: "#8a6f53", soil: "#5d4a37", grass: "#59663d", hard: "#8b867b",
  conc: "#8f8c85", concD: "#77746e", steel: "#6f767b", steelD: "#44494d", galv: "#a0a6aa", rubber: "#1b1b1d",
  yellow: "#d9a62e", yellowD: "#a97f21", blue: "#3f74a3", blueD: "#2c5272", green: "#64824a", greenD: "#465c35", orange: "#e2732a", orangeD: "#b0561d",
  oxide: "#a3462f", brick: "#93684c", roofD: "#4d4f52", curtain: "#e9dc9a", glass: "#9cc7d8", coal: "#3d3a37",
};

// ---- merged geometry: one tris part holds many little boxes and quads (bolts, mesh, stands), so the phone draws a few big meshes
const quad = (o, a, b, c, d) => { o.push([a, b, c], [a, c, d]); };
function boxT(o, x0, x1, y0, y1, z0, z1, skipTB) {
  const p = (i, j, kk) => [i ? x1 : x0, j ? y1 : y0, kk ? z1 : z0];
  if (!skipTB) { quad(o, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)); quad(o, p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)); }
  quad(o, p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)); quad(o, p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0));
  quad(o, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)); quad(o, p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1));
}
// a horizontal strip from a to b (2D), w wide, at height z, facing up
function stripT(o, a, b, w, z) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * w / 2, ny = (dx / L) * w / 2;
  quad(o, [a[0] - nx, a[1] - ny, z], [b[0] - nx, b[1] - ny, z], [b[0] + nx, b[1] + ny, z], [a[0] + nx, a[1] + ny, z]);
}
// a ring of n points round c, square to the direction d
function ringAt(c, d, r, n, a0) {
  const l = Math.hypot(d[0], d[1], d[2]), t = [d[0] / l, d[1] / l, d[2] / l], ref = Math.abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let u = [t[1] * ref[2] - t[2] * ref[1], t[2] * ref[0] - t[0] * ref[2], t[0] * ref[1] - t[1] * ref[0]]; const lu = Math.hypot(u[0], u[1], u[2]); u = [u[0] / lu, u[1] / lu, u[2] / lu];
  const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], out = [];
  for (let i = 0; i < n; i++) { const a = (a0 || 0) + (i / n) * TAU, cs = Math.cos(a) * r, sn = Math.sin(a) * r; out.push([c[0] + u[0] * cs + v[0] * sn, c[1] + u[1] * cs + v[1] * sn, c[2] + u[2] * cs + v[2] * sn]); }
  return out;
}
// a block of rock in horizontal bands: [z0, z1, colour], the top one capped with cap
function bands(out, x0, x1, y0, y1, list, cap) {
  list.forEach((b, i) => out.push(box(x0, x1, y0, y1, b[0], b[1], b[2], { mat: "concrete", bevel: 0, cap: i === list.length - 1 && cap ? cap : b[2] })));
}

// ===================== the rock: floor, the strata wall behind, the coal left standing, the surface by the shafts =====================
const STRATA = [[-12, -4, COL.clay], [-4, 0, COL.silt], [0, RH, COL.coalFace], [RH, 14, COL.sand], [14, 31, COL.silt], [31, 52, COL.sand2], [52, 53.6, COL.coalFace],
  [53.6, 80, COL.mud], [80, 118, COL.sand], [118, 139, COL.silt], [139, 140.4, COL.coalFace], [140.4, 176, COL.sand2], [176, 194, COL.weath], [194, 200, COL.soil]];
const Y_WALL = 44.5, X0 = -34, X1 = 420, Y_FRONT = -14;
function rockParts() {
  const out = [], sw = SR + 0.6;
  // the wall, in steps: each step is the strata cut off at its top (the cut shows the band it cuts; the full-height step keeps its grass)
  D.WALL_STEPS.forEach((st, i) => {
    const xa = Math.max(X0, st[0]), xb = i + 1 < D.WALL_STEPS.length ? D.WALL_STEPS[i + 1][0] : X1, top = st[1];
    const list = STRATA.filter((b) => b[0] < top - 1e-6).map((b) => [b[0], Math.min(b[1], top), b[2]]);
    bands(out, xa, xb, Y_WALL, 62, list, top >= TOP ? COL.grass : null);
  });
  // the floor of the seam, with a notch cut in it in front of the winding shaft's sump so you can see the skip load
  const fl = [[-12, -4, COL.clay], [-4, 0, COL.silt]], nx = NOTCH, sy = SW[1] - sw;
  bands(out, X0, SW[0] - nx, Y_FRONT, Y_WALL, fl, COL.floor);
  bands(out, SW[0] + nx, X1, Y_FRONT, Y_WALL, fl, COL.floor);
  bands(out, SW[0] - nx, SW[0] + nx, SW[1] + sw, Y_WALL, fl, COL.floor);
  bands(out, SW[0] - nx, SW[0] - sw, sy, SW[1] + sw, fl, COL.floor);
  bands(out, SW[0] + sw, SW[0] + nx, sy, SW[1] + sw, fl, COL.floor);
  out.push(box(SW[0] - nx, SW[0] + nx, Y_FRONT, sy, SUMP - 0.5, SUMP, COL.clay, { mat: "concrete", bevel: 0 }));
  // coal left standing: pillars between the cut-throughs, the solid coal in front of the intake and behind the shafts, cut down to PH
  const coal = (x0, x1, y0, y1, h, side) => out.push(box(x0, x1, y0, y1, 0, h, side || COL.rib, { cap: COL.coalCut, mat: "matte", bevel: 0 }));
  const xs = [SW[0] + sw + 0.4].concat(XCUTS.map((c) => c.x)), ends = XCUTS.map((c) => c.x - HW).concat([X_FACE]);
  xs.forEach((x, i) => coal(i ? x + HW : x, ends[i], Y_IN + HW, Y_RET - HW, PH));
  coal(SW[0] - sw - 0.4, SW[0] + sw + 0.4, SW[1] + sw, SF[1] - sw, PH);
  coal(X0, SW[0] - NOTCH, Y_FRONT, Y_WALL, PH);
  coal(SW[0] - NOTCH, SW[0] - sw, SW[1] - sw, Y_WALL, PH);
  coal(8, 20, Y_FRONT, Y_IN - HW - 6.2, PF);                                  // cut back for the refuge chamber's cuddy
  coal(20, X_FACE, Y_FRONT, Y_IN - HW, PF);
  coal(SF[0] + sw + 0.4, X_FACE, Y_RET + HW, Y_WALL, RH);                     // the back rib of the return, full height
  coal(SF[0] - sw - 0.4, SF[0] + sw + 0.4, SF[1] + sw, Y_WALL, RH);
  out.push(box(X_FACE, X1, Y_FRONT, Y_WALL, 0, RH, COL.coalFace, { cap: COL.coalCut, mat: "matte", bevel: 0 }));   // the solid coal ahead of both faces
  // the surface by the shafts: a shelf of ground with the two collars through it
  const sp = [[TOP - 8, TOP - 3, COL.weath], [TOP - 3, TOP, COL.soil]], sx0 = X0, sx1 = 24;
  bands(out, sx0, SW[0] - sw, Y_FRONT, Y_WALL, sp, COL.hard);
  bands(out, SW[0] + sw, sx1, Y_FRONT, Y_WALL, sp, COL.hard);
  bands(out, SW[0] - sw, SW[0] + sw, Y_FRONT, SW[1] - sw, sp, COL.hard);
  bands(out, SW[0] - sw, SW[0] + sw, SW[1] + sw, SF[1] - sw, sp, COL.hard);
  bands(out, SW[0] - sw, SW[0] + sw, SF[1] + sw, Y_WALL, sp, COL.hard);
  return out;
}

// ===================== roof bolts and mesh, along every roadway, stub and cut-through =====================
// Drawn sparser than real: a row of four bolts every 3 m (real patterns are closer to a row every metre or so), mesh at 1 m.
function roofParts() {
  const bolts = [], plates = [], mesh = [], zr = RH;
  for (const s of NET.segs) {
    if (s.kind === "shaftW" || s.kind === "shaftF") continue;
    const A = node(s.a), B = node(s.b), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const s0 = s.kind === "xcut" ? HW : 0, s1 = s.kind === "xcut" ? L - HW : s.kind === "face" ? L - 5 : L;
    const at = (t, w) => [A[0] + ux * t + nx * w, A[1] + uy * t + ny * w];
    for (let t = s0 + 1.5; t < s1; t += 3) for (const w of [-1.95, -0.65, 0.65, 1.95]) {
      const p = at(t, w);
      boxT(bolts, p[0] - 0.025, p[0] + 0.025, p[1] - 0.025, p[1] + 0.025, zr, zr + 1.8, true);
      stripT(plates, [p[0] - 0.15, p[1]], [p[0] + 0.15, p[1]], 0.3, zr + 0.02);
    }
    for (let t = s0; t <= s1 + 1e-6; t += 1) stripT(mesh, at(t, -HW + 0.15), at(t, HW - 0.15), 0.05, zr);
    for (let w = -HW + 0.15; w <= HW - 0.1; w += 1) stripT(mesh, at(s0, w), at(s1, w), 0.05, zr);
  }
  return [tris(bolts, COL.steelD, { mat: "steel" }), tris(plates, COL.galv, { mat: "steel" }), tris(mesh, COL.galv, { mat: "steel" })];
}

// ===================== the shafts: concrete linings (the half away from you, the near half is cut away), guides, buntons, collars =====================
function liningParts(c, z0, z1, mouthZ) {
  const ring = [[SR, 0], [SR + 0.4, 0], [SR + 0.4, 1], [SR, 1]], o = { mat: "concrete", closed: true, seg: 40 };
  const piece = (za, zb, a0, a1) => lathe(ring.map((q) => [q[0], za + q[1] * (zb - za)]), COL.conc, Object.assign({ c: c, a0: a0 * RAD, a1: a1 * RAD }, o));
  return [piece(z0, mouthZ, 62, 160), piece(mouthZ, z1, -20, 160)];
}
function shaftParts() {
  const out = [], z1 = TOP;
  out.push.apply(out, liningParts([SW[0], SW[1], 0], SUMP, z1, RH + 0.4));
  out.push.apply(out, liningParts([SF[0], SF[1], 0], 0, z1, RH + 0.4));
  out.push(cyl(SW[0], SW[1], SR, SUMP - 0.5, SUMP, COL.concD, 24, { mat: "concrete" }));
  // the winding shaft: skip guides and buntons every 12 m; the fan shaft: a column of pipes and cables down its side
  const g = [], bn = [];
  for (const y of [SKIP.y - 1.15, SKIP.y + 1.15, CW.y - 0.85, CW.y + 0.85]) boxT(g, SW[0] + SKIP.x - 0.08, SW[0] + SKIP.x + 0.08, SW[1] + y - 0.06, SW[1] + y + 0.06, SUMP, z1);
  for (let z = SUMP + 6; z < z1; z += 12) for (const y of [SKIP.y - 1.3, 0.15, CW.y + 1.0]) { const hl = Math.sqrt(SR * SR - y * y) - 0.05; boxT(bn, SW[0] - hl, SW[0] + hl, SW[1] + y - 0.12, SW[1] + y + 0.12, z - 0.2, z + 0.2); }
  out.push(tris(g, COL.steel, { mat: "steel" }), tris(bn, COL.steelD, { mat: "steel" }));
  for (const [dx, dy, r, col] of [[-1.6, 2.2, 0.18, COL.steel], [-2.1, 1.6, 0.12, COL.rubber], [-2.4, 1.1, 0.1, COL.rubber]]) out.push(tube([[SF[0] + dx, SF[1] + dy, 0.3], [SF[0] + dx, SF[1] + dy, z1 + 0.5]], r, col, { seg: 6, mat: "steel" }));
  // collars at the surface
  for (const c of [SW, SF]) out.push(lathe([[SR, TOP - 1], [SR + 1.6, TOP - 1], [SR + 1.6, TOP + 0.6], [SR, TOP + 0.6]], COL.conc, { c: [c[0], c[1], 0], closed: true, seg: 32, mat: "concrete" }));
  // the fan shaft's collar housing (the explosion door sits on it) and the drift to the fan
  const hx = 4.6, hz = TOP + 4, cx = SF[0], cy = SF[1];
  out.push(box(cx - hx, cx + hx, cy - hx, cy - hx + 0.6, TOP, hz, COL.conc, { mat: "concrete" }), box(cx - hx, cx + hx, cy + hx - 0.6, cy + hx, TOP, hz, COL.conc, { mat: "concrete" }),
    box(cx + hx - 0.6, cx + hx, cy - hx, cy + hx, TOP, hz, COL.conc, { mat: "concrete" }), box(cx - hx, cx - hx + 0.6, cy - hx, cy + hx, TOP, TOP + 0.4, COL.conc, { mat: "concrete" }));
  out.push(box(cx - 16, cx - hx + 0.6, cy - 2.4, cy + 2.4, TOP, TOP + 4.4, COL.conc, { mat: "concrete" }));
  return out;
}

// ===================== named groups: later stages move, hide, break or replace these =====================
// group.m (3x4) places the whole group; item.m moves one piece inside it; hidden hides; bump rev when the shape changes.
// home is where the group's own frame sits in the mine (its parts are drawn in that frame); null means drawn in mine coordinates.
const GROUPS = {};
function group(name, home, items) {
  const g = { name: name, home: home, m: home ? mT(home[0], home[1], home[2]) : null, hidden: false, rev: 0, items: {} };
  for (const it of items) { g.items[it.key] = Object.assign({ m: null, hidden: false, rev: 0 }, it); g.items[it.key].hidden0 = g.items[it.key].hidden; }
  GROUPS[name] = g; return g;
}
function groupObjects(out) {
  for (const n in GROUPS) {
    const g = GROUPS[n]; if (g.hidden) continue;
    for (const key in g.items) { const it = g.items[key]; if (it.hidden) continue; out.push({ cache: n + "." + key, rev: g.rev + "." + it.rev, m: g.m && it.m ? mMul(g.m, it.m) : g.m || it.m || undefined, parts: it.parts }); }
  }
}
function resetGroups() { for (const n in GROUPS) { const g = GROUPS[n]; g.m = g.home ? mT(g.home[0], g.home[1], g.home[2]) : null; g.hidden = false; for (const key in g.items) { const it = g.items[key]; it.m = null; it.hidden = it.hidden0; } } }

// ---- the belt: stands, troughed carry idlers every 3 m, return idlers every 6 m, the belt both ways, the drive at the head
// and the chute that tips into the skip. Drawn in mine coordinates, in the 12 m sections damage.js throws (DM.L.belt): each
// section is its frame and belt (stringers, stands, the carry belt and the return belt) and its rollers, and every piece
// it breaks into is drawn from the same functions over its own stretch, so the pieces are exactly what was there.
const BELT_ZC = 1.05, BELT_HW = 0.62, BELT_ZB = BELT_ZC + 0.17;
function beltFrame(xa, xb) {
  const st = [], y = BELT_Y, zc = BELT_ZC;
  for (const s of [-0.78, 0.78]) boxT(st, xa, xb, y + s - 0.05, y + s + 0.05, zc - 0.12, zc, false);
  for (let x = X_HEAD + 1.5; x < X_TAIL; x += 3) {
    if (x < xa || x >= xb) continue;
    for (const s of [-0.78, 0.78]) boxT(st, x - 0.04, x + 0.04, y + s - 0.04, y + s + 0.04, 0, zc - 0.12, true);
    boxT(st, x - 0.05, x + 0.05, y - 0.8, y + 0.8, zc - 0.05, zc, false);
  }
  return [tris(st, COL.steel, { mat: "steel" })];
}
const beltSec = (x) => { const y = BELT_Y, hw = BELT_HW, zb = BELT_ZB; return [[x, y - hw, zb + 0.28], [x, y - 0.22, zb], [x, y + 0.22, zb], [x, y + hw, zb + 0.28], [x, y + hw, zb + 0.3], [x, y + 0.22, zb + 0.02], [x, y - 0.22, zb + 0.02], [x, y - hw, zb + 0.3]]; };
const beltCarry = (xa, xb) => [loft([beltSec(xa), beltSec(xb)], COL.rubber, { mat: "rubber", crease: 0.98 })];
const beltReturn = (xa, xb) => [box(xa, xb, BELT_Y - 0.55, BELT_Y + 0.55, 0.4, 0.42, COL.rubber, { mat: "rubber", bevel: 0 })];
function idlerParts(x) {
  const y = BELT_Y, r = 0.065, zr = BELT_ZC + r + 0.02;
  return [tube([[x, y - 0.21, zr], [x, y + 0.21, zr]], r, COL.galv, { seg: 6, mat: "steel" }), tube([[x, y - 0.25, zr + 0.01], [x, y - 0.62, zr + 0.21]], r, COL.galv, { seg: 6, mat: "steel" }),
    tube([[x, y + 0.25, zr + 0.01], [x, y + 0.62, zr + 0.21]], r, COL.galv, { seg: 6, mat: "steel" })];
}
const returnRoll = (x) => [tube([[x, BELT_Y - 0.6, 0.32], [x, BELT_Y + 0.6, 0.32]], 0.065, COL.galv, { seg: 6, mat: "steel" })];
const sectionFrame = (sec) => beltFrame(sec.x0, sec.x1).concat(beltCarry(sec.x0, sec.x1), beltReturn(sec.x0, sec.x1));
const sectionRollers = (sec) => { const out = []; for (const q of sec.stations) { out.push(...idlerParts(q.x)); if (q.ret) out.push(...returnRoll(q.x)); } return out; };
// head end: drive pulley, gearbox and motor, and the chute into the shaft; tail pulley under the feeder (these stay put)
function beltEnds() {
  const out = [], y = BELT_Y, zb = BELT_ZB;
  out.push(prism(circle(X_HEAD, zb, 0.42, 16), "y", y - 0.7, y + 0.7, COL.steel, { mat: "steel" }));
  out.push(prism(circle(X_TAIL, zb - 0.05, 0.36, 16), "y", y - 0.7, y + 0.7, COL.steel, { mat: "steel" }));
  out.push(box(X_HEAD + 0.6, X_HEAD + 3.2, y - 0.95 - 0.9, y - 0.95, 0, 0.5, COL.steelD, { mat: "steel" }));
  out.push(box(X_HEAD + 0.8, X_HEAD + 1.9, y - 1.75, y - 0.98, 0.5, 1.4, COL.blue, { mat: "paint" }), prism(circle(y - 1.37, 0.95, 0.42, 16), "x", X_HEAD + 1.9, X_HEAD + 3.3, COL.blue, { mat: "paint" }));
  const ch = (x, z, w) => [[x, y - w, z], [x, y + w, z], [x, y + w, z + 0.9], [x, y - w, z + 0.9]];
  out.push(loft([ch(X_HEAD - 0.3, zb - 0.7, 0.75), ch(SW[0] + SKIP.x + 0.6, -2.0, 0.7)], COL.steelD, { mat: "steel" }));
  return out;
}

// ---- the continuous miner, in its own frame: x forward with the front of the cutting drum at x = 0, on the floor, centred.
const MINER = { home: [X_FACE - 0.15, Y_IN - 0.6, 0], drum: [-0.78, 0, 1.6] };
function minerBody() {
  const out = [], c = COL.yellow, cd = COL.yellowD;
  for (const s of [-1, 1]) out.push(box(-8.9, -1.9, s > 0 ? 0.85 : -1.62, s > 0 ? 1.62 : -0.85, 0, 0.75, COL.rubber, { mat: "rubber" }));
  out.push(box(-9.2, -1.7, -1.55, 1.55, 0.6, 1.75, c, { mat: "paint" }));
  out.push(box(-8.6, -5.0, -1.4, -0.25, 1.75, 2.3, COL.steel, { mat: "steel" }), box(-4.8, -3.2, 0.35, 1.35, 1.75, 2.15, COL.steel, { mat: "steel" }));       // flameproof enclosures
  out.push(prism([[-3.3, 1.35], [-0.9, 1.15], [-0.9, 2.05], [-3.0, 2.1]], "y", -1.0, 1.0, cd, { mat: "paint" }));          // cutter boom
  out.push(prism([[-2.6, 0], [0.15, 0], [0.15, 0.08], [-2.6, 0.45]], "y", -1.7, 1.7, cd, { mat: "paint" }));               // loading apron
  for (const s of [-1, 1]) out.push(cyl(-1.2, s * 0.85, 0.55, 0.42, 0.5, COL.steel, 14, { mat: "steel" }));                     // gathering arms
  out.push(box(-9.2, -1.6, -0.42, 0.42, 1.75, 1.88, COL.rubber, { mat: "rubber" }));                                    // the conveyor down the middle
  out.push(prism([[-9.2, 1.15], [-12.4, 1.7], [-12.4, 2.05], [-9.2, 1.75]], "y", -0.55, 0.55, c, { mat: "paint" }));         // tail boom
  out.push(box(-2.7, -2.3, 0.75, 1.05, 2.05, 2.35, COL.steelD, { mat: "steel" }), cyl(-2.5, 0.9, 0.07, 2.35, 2.5, COL.steelD, 8));   // methane monitor head on the boom
  out.push(box(-9.1, -8.7, -1.5, 1.5, 1.75, 1.95, COL.steelD, { mat: "steel" }));
  return out;
}
// a bag tied over the methane monitor's head on the boom: the sensor then reads the clean air inside it
function bagParts() {
  const prof = [[0, 1.93], [0.3, 1.95], [0.34, 2.02], [0.27, 2.09], [0.36, 2.2], [0.39, 2.42], [0.33, 2.6], [0.18, 2.7], [0, 2.72]];
  return [lathe(prof, lightTheme ? "#cfc7b0" : "#d8d0b8", { c: [-2.5, 0.9, 0], seg: 14, mat: "matte" })];
}
function minerDrum() {
  const d = MINER.drum, out = [prism(circle(d[0], d[2], 0.66, 20), "y", -1.68, 1.68, COL.steel, { mat: "steel" })], pk = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) {
    const a = j * (TAU / 9) + i * 0.7, yy = -1.5 + i * 0.5, r0 = 0.64, r1 = 0.82, ca = Math.cos(a), sa = Math.sin(a);
    const p = (r) => [d[0] + ca * r, yy, d[2] + sa * r];
    const A = p(r0), B = p(r1), t = 0.045;
    quad(pk, [A[0], A[1] - t, A[2]], [B[0], B[1] - t, B[2]], [B[0], B[1] + t, B[2]], [A[0], A[1] + t, A[2]]);
  }
  out.push(tris(pk, COL.steelD, { mat: "steel" }));
  return out;
}
// ---- the shuttle car, centred on its own middle, x along the roadway
const SHUTTLE = { home: [385, Y_IN - 0.4, 0] };
function shuttleParts() {
  const out = [], c = COL.blue;
  out.push(box(-4.4, 4.4, -1.3, 1.3, 0.3, 1.05, c, { mat: "paint" }));
  out.push(box(-4.4, 4.4, -1.3, -1.12, 1.05, 1.6, COL.blueD, { mat: "paint" }), box(-4.4, 4.4, 1.12, 1.3, 1.05, 1.6, COL.blueD, { mat: "paint" }), box(-4.4, -4.2, -1.3, 1.3, 1.05, 1.6, COL.blueD, { mat: "paint" }));
  out.push(box(-4.2, 4.4, -1.1, 1.1, 1.05, 1.1, COL.rubber, { mat: "rubber" }));
  for (const x of [-2.9, 2.9]) for (const s of [-1, 1]) out.push(prism(circle(x, 0.55, 0.55, 16), "y", s * 1.32, s * 1.78, COL.rubber, { mat: "rubber" }));
  out.push(cyl(-3.4, 0, 0.62, 1.6, 1.95, COL.steel, 18, { mat: "steel" }), box(3.3, 4.3, 0.6, 1.25, 1.6, 2.0, COL.steelD, { mat: "steel" }));
  return out;
}
// ---- the feeder-breaker: the shuttle drives onto the low end, the breaker sizes the coal, the boom tips it onto the belt tail
const FEEDER = { home: [X_TAIL - 0.2, BELT_Y + 0.4, 0] };
function feederParts() {
  const out = [], c = COL.green;
  for (const s of [-1, 1]) out.push(box(2.2, 7.4, s * 1.1 - 0.35, s * 1.1 + 0.35, 0, 0.5, COL.rubber, { mat: "rubber" }));
  out.push(box(0.6, 9.2, -1.6, 1.6, 0.35, 0.85, c, { mat: "paint" }));
  out.push(box(3.2, 9.2, -1.6, -1.42, 0.85, 1.35, COL.greenD, { mat: "paint" }), box(3.2, 9.2, 1.42, 1.6, 0.85, 1.35, COL.greenD, { mat: "paint" }));
  out.push(prism([[9.2, 0], [11.0, 0], [9.2, 0.85]], "y", -1.6, 1.6, c, { mat: "paint" }));
  out.push(box(1.0, 3.2, -1.6, 1.6, 0.85, 2.1, COL.greenD, { mat: "paint" }), box(1.4, 2.8, -1.75, -1.6, 1.0, 1.9, COL.steel, { mat: "steel" }));
  out.push(prism([[-1.6, 1.45], [1.0, 1.2], [1.0, 1.6], [-1.6, 1.75]], "y", -0.5, 0.5, COL.greenD, { mat: "paint" }));
  return out;
}
// ---- the drill rig at the return face: two booms with their feeds pointing at the face, a canopy, a power pack
const DRILL = { home: [X_FACE - 0.25, Y_RET, 0] };
function drillParts() {
  const out = [], c = COL.yellow;
  out.push(box(-8.2, -2.4, -1.25, 1.25, 0.4, 1.3, c, { mat: "paint" }), box(-8.0, -6.2, -1.1, 1.1, 1.3, 2.0, COL.steelD, { mat: "steel" }));
  for (const x of [-7.0, -3.6]) for (const s of [-1, 1]) out.push(prism(circle(x, 0.5, 0.5, 16), "y", s * 1.27, s * 1.65, COL.rubber, { mat: "rubber" }));
  for (const [x, y] of [[-5.8, -1.1], [-5.8, 1.1], [-4.0, -1.1], [-4.0, 1.1]]) out.push(box(x - 0.06, x + 0.06, y - 0.06, y + 0.06, 1.3, 2.55, COL.steelD, { mat: "steel" }));
  out.push(box(-6.0, -3.8, -1.25, 1.25, 2.55, 2.65, COL.yellowD, { mat: "paint" }));
  for (const [y, z] of [[-0.75, 1.15], [0.75, 2.3]]) {
    out.push(tube([[-2.6, y * 0.6, 1.2], [-1.9, y, z]], 0.14, COL.yellowD, { seg: 8, mat: "paint" }));
    out.push(box(-4.4, -0.3, y - 0.09, y + 0.09, z - 0.09, z + 0.09, COL.steel, { mat: "steel" }));
    out.push(tube([[-1.2, y, z + 0.12], [0, y, z + 0.12]], 0.025, COL.galv, { seg: 5, mat: "steel" }));
  }
  return out;
}
// ---- the refuge chamber in its cuddy beside the belt at pit bottom: steel box on skids, door at the end, air on the back
const REFUGE = { home: [9.2, Y_IN - HW - 3.25, 0] };
function refugeParts() {
  const out = [], c = COL.orange;
  for (const s of [-1, 1]) out.push(box(0, 8.4, s * 0.95 - 0.12, s * 0.95 + 0.12, 0, 0.16, COL.steelD, { mat: "steel" }));
  out.push(box(0.2, 8.2, -1.25, 1.25, 0.16, 2.45, c, { mat: "paint" }));
  const rb = [];
  for (let x = 1.2; x < 7.6; x += 1.0) { boxT(rb, x - 0.05, x + 0.05, -1.3, 1.3, 0.16, 2.5, false); }
  out.push(tris(rb, COL.orangeD, { mat: "paint" }));
  for (let i = 0; i < 4; i++) out.push(cyl(-0.15, -0.9 + i * 0.6, 0.22, 0.2, 1.9, COL.green, 14, { mat: "paint" }));
  out.push(cyl(7.6, 0, 0.12, 2.45, 2.7, "#f0b030", 12, { mat: "glass", opacity: 1 }));
  return out;
}
// its door, on the inbye end, hinged on its -y edge (Gertie opens it)
const refugeDoor = () => [box(8.2, 8.3, -0.5, 0.5, 0.3, 2.1, COL.orangeD, { mat: "paint" }), box(8.3, 8.36, 0.25, 0.4, 1.1, 1.25, COL.steelD)];
// ---- the stoppings: concrete block walls across the middle of every closed cut-through
function stoppingParts(x) {
  const ym = (Y_IN + Y_RET) / 2, t = 0.3, out = [box(x - HW, x + HW, ym - t, ym + t, 0, RH, "#b7b2a7", { mat: "concrete", bevel: 0.02 })], j = [];
  for (let z = 0.4; z < RH; z += 0.4) for (const s of [-1, 1]) { const yy = ym + s * (t + 0.004); quad(j, [x - HW, yy, z - 0.015], [x + HW, yy, z - 0.015], [x + HW, yy, z + 0.015], [x - HW, yy, z + 0.015]); }
  out.push(tris(j, "#8d887e", { mat: "concrete" }));
  return out;
}
// ---- the brattice curtain: hung from the roof from the outbye corner of the last cut-through, along the heading towards the miner
const LAST = XCUTS[XCUTS.length - 1];
const BRAT = [[LAST.x - HW - 1.2, Y_IN + HW], [LAST.x - HW + 0.8, Y_IN + 1.85], [X_FACE - 6.5, Y_IN + 1.85]];
// the curtain's cloth between x0 and x1 (all of it by default), in 0.8 m strips that wave a little
function bratticeCloth(x0, x1) {
  const sh = [], lo = x0 === undefined ? -1e9 : x0, hi = x1 === undefined ? 1e9 : x1;
  for (let i = 0; i + 1 < BRAT.length; i++) {
    const a = BRAT[i], b = BRAT[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8));
    for (let j = 0; j < n; j++) {
      const f0 = j / n, f1 = (j + 1) / n, w0 = 0.07 * Math.sin(j * 2.1), w1 = 0.07 * Math.sin((j + 1) * 2.1);
      const p0 = [a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0 + w0], p1 = [a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1 + w1];
      const xm = (p0[0] + p1[0]) / 2;
      if (xm < lo || xm >= hi) continue;
      quad(sh, [p0[0], p0[1], 0.05], [p1[0], p1[1], 0.05], [p1[0], p1[1], RH - 0.05], [p0[0], p0[1], RH - 0.05]);
    }
  }
  return tris(sh, COL.curtain, { mat: "plastic" });
}
const bratticeRail = () => tube(BRAT.map((p) => [p[0], p[1], RH - 0.04]), 0.03, COL.steelD, { seg: 4 });
function bratticeParts() { return [bratticeCloth(), bratticeRail()]; }

// ---- coal on the move: lumps for the belt (a few shapes, shared by every parcel of coal the belt carries), and heaps for the
// shuttle car and the feeder's hopper, raised as they fill. Lumps are a shade lighter and glossier than the black belt so they read.
function rng(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
// an irregular lump: an octahedron with each of its six points pulled in or out, a little flattened
function lump(o, c, r, rnd) {
  const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((d) => { const k = r * (0.7 + rnd() * 0.6); return [c[0] + d[0] * k, c[1] + d[1] * k, c[2] + d[2] * k * 0.7]; });
  for (const f of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) o.push([D[f[0]], D[f[1]], D[f[2]]]);
}
// one parcel of coal on the belt: 1.5 m of it (OPS.P.parcel), sitting in the trough (flat 0.44 m wide, sides rising at about 35 degrees)
const LUMP_N = 6, COAL_Z = 1.05 + 0.17;
const LUMPS = [];
for (let k = 0; k < LUMP_N; k++) LUMPS.push(() => {
  const rnd = rng(17 + k * 31), o = [], n = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) { const r = 0.09 + rnd() * 0.11, y = (rnd() - 0.5) * 0.5; lump(o, [((i + 0.5) / n) * 1.4 - 0.7 + (rnd() - 0.5) * 0.15, y, Math.max(0, Math.abs(y) - 0.22) * 0.7 + r * 0.45], r, rnd); }
  return [tris(o, COL.coal, { mat: "satin" })];
});
// a heap: a slab of coal (top at z = 0, the rest hides in the machine's body when it is low) with lumps on top
function heapParts(x0, x1, hw, seed) {
  const rnd = rng(seed), o = [], out = [box(x0, x1, -hw, hw, -0.6, 0, COL.coal, { mat: "satin", bevel: 0 })];
  for (let i = 0; i < 26; i++) lump(o, [x0 + 0.3 + rnd() * (x1 - x0 - 0.6), (rnd() - 0.5) * (2 * hw - 0.5), 0.02], 0.14 + rnd() * 0.14, rnd);
  out.push(tris(o, COL.coal, { mat: "satin" }));
  return out;
}

// ---- the winding shaft: skip and counterweight in their compartments; the skip loads at the bottom of the sump
const SKIP = { x: 0.8, y: -1.1, w: [1.8, 2.0], h: 8.5, z: SUMP + 0.4 };
// the skip tips with its floor at SKIP_TOP, in the headframe; the counterweight hangs there while the skip loads and goes down
// to where the skip loads while the skip is at the top, so both travel SKIP_TOP - SKIP.z
const SKIP_TOP = TOP + 3, TRAVEL = SKIP_TOP - SKIP.z;
const CW = { x: 0.8, y: 1.55, w: [1.0, 1.3], h: 5, z: SKIP_TOP };
function skipParts() {
  const a = SKIP.w[0] / 2, b = SKIP.w[1] / 2;
  return [box(-a, a, -b, b, 0, SKIP.h, COL.galv, { mat: "steel" }), box(-a - 0.05, a + 0.05, -b - 0.05, b + 0.05, 0.3, 1.2, COL.steelD, { mat: "steel" }),
    box(-0.25, 0.25, -b, b, SKIP.h, SKIP.h + 0.8, COL.steelD, { mat: "steel" })];
}
function cwParts() { const a = CW.w[0] / 2, b = CW.w[1] / 2; return [box(-a, a, -b, b, 0, CW.h, COL.steelD, { mat: "iron" }), box(-0.15, 0.15, -b, b, CW.h, CW.h + 0.5, COL.steelD, { mat: "steel" })]; }
// ---- the headframe and winder: four legs, braced, a sheave deck with two wheels, back legs to the ground, the winder house
const SHEAVE = { x: SW[0] + SKIP.x - 2.2, z: TOP + 28.8, r: 2.2 };
function headframeParts() {
  const out = [], col = COL.oxide, b = 3.6, t = 1.9, zt = TOP + 26, at = (sx, sy, f) => [SW[0] + sx * (b + (t - b) * f), SW[1] + sy * (b + (t - b) * f), TOP + (zt - TOP) * f];
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sy] of C) out.push(tube([at(sx, sy, 0), at(sx, sy, 1)], 0.32, col, { seg: 8, mat: "paint" }));
  for (const f of [0.33, 0.66]) for (let i = 0; i < 4; i++) { const p = C[i], q = C[(i + 1) % 4]; out.push(tube([at(p[0], p[1], f), at(q[0], q[1], f)], 0.16, col, { seg: 6, mat: "paint" })); }
  for (const [f0, f1] of [[0, 0.33], [0.33, 0.66], [0.66, 1]]) for (let i = 0; i < 4; i++) { const p = C[i], q = C[(i + 1) % 4]; out.push(tube([at(p[0], p[1], f0), at(q[0], q[1], f1)], 0.11, col, { seg: 5, mat: "paint" })); }
  // the sheave deck: two beams across the top of the legs, under the sheaves' bearings, open over the shaft between them
  out.push(box(SW[0] - t - 0.6, SW[0] + t + 0.6, SW[1] - t - 0.6, SW[1] + SKIP.y + 0.35, zt, zt + 0.6, col, { mat: "paint" }));
  out.push(box(SW[0] - t - 0.6, SW[0] + t + 0.6, SW[1] + CW.y - 0.35, SW[1] + t + 0.6, zt, zt + 0.6, col, { mat: "paint" }));
  for (const y of [SKIP.y, CW.y]) {
    const c = [SHEAVE.x, SW[1] + y, SHEAVE.z];
    out.push(lathe([[SHEAVE.r - 0.3, -0.12], [SHEAVE.r, -0.12], [SHEAVE.r, 0.12], [SHEAVE.r - 0.3, 0.12]], COL.steel, { c: c, axis: "y", closed: true, seg: 28, mat: "steel" }));
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; out.push(tube([[c[0] - Math.cos(a) * 1.95, c[1], c[2] - Math.sin(a) * 1.95], [c[0] + Math.cos(a) * 1.95, c[1], c[2] + Math.sin(a) * 1.95]], 0.07, COL.steel, { seg: 5 })); }
    out.push(box(c[0] - 0.3, c[0] + 0.3, c[1] - 0.35, c[1] + 0.35, zt + 0.6, c[2], col, { mat: "paint" }));
  }
  // back legs, leaning towards the winder
  for (const s of [-1, 1]) out.push(tube([[SW[0] - t, SW[1] + s * t, zt], [SW[0] - 19, SW[1] + s * 3.2, TOP]], 0.36, col, { seg: 8, mat: "paint" }));
  // the winder house, with its drum showing through a door
  const wx0 = SW[0] - 33, wx1 = SW[0] - 22;
  out.push(box(wx0, wx1, SW[1] - 6, SW[1] + 6, TOP, TOP + 8.5, COL.brick, { mat: "matte" }), prism([[SW[1] - 6.6, TOP + 8.5], [SW[1] + 6.6, TOP + 8.5], [SW[1], TOP + 11]], "x", wx0 - 0.4, wx1 + 0.4, COL.roofD, { mat: "satin" }));
  out.push(box(wx1, wx1 + 0.08, SW[1] - 2.2, SW[1] + 2.2, TOP + 5.6, TOP + 7.2, COL.rubber, { mat: "matte" }));
  return out;
}
// ---- the main fan on the fan shaft: housing on a plinth, the bend and the evasé throwing the air upwards
const FAN = { cy: SF[1], zc: TOP + 2.8, xa: SF[0] - 16, xb: SF[0] - 22, R: 2.6 };
const fanPlinth = () => [box(FAN.xb, FAN.xa, FAN.cy - 2.2, FAN.cy + 2.2, TOP, TOP + 0.4, COL.concD, { mat: "concrete" })];
function fanCase() {
  const { cy, zc, xa, xb, R } = FAN, out = [prism(circle(cy, zc, R, 24), "x", xb, xa, COL.blue, { mat: "paint" })];
  for (const x of [xa + 0.15, (xa + xb) / 2, xb - 0.15]) out.push(lathe([[R, -0.15], [R + 0.22, -0.15], [R + 0.22, 0.15], [R, 0.15]], COL.blueD, { c: [x, cy, zc], axis: "x", closed: true, seg: 24 }));
  return out;
}
function fanEvase() {
  const { cy, zc, xb, R } = FAN, rings = [], n = 18, Rb = 4.2, C0 = [xb, cy, zc + Rb];
  for (let i = 0; i <= 6; i++) { const th = (i / 6) * (Math.PI / 2), p = [C0[0] - Rb * Math.sin(th), cy, C0[2] - Rb * Math.cos(th)], d = [-Math.cos(th), 0, Math.sin(th)]; rings.push(ringAt(p, d, R + 0.08 + i * 0.03, n)); }
  const top = [C0[0] - Rb, cy, C0[2]];
  for (let i = 1; i <= 4; i++) rings.push(ringAt([top[0], cy, top[2] + i * 2.6], [0, 0, 1], R + 0.26 + i * 0.42, n));
  return [loft(rings, COL.blue, { mat: "paint", caps: false, crease: 0.5 })];
}
const fanMotor = () => [box(FAN.xb + 1.0, FAN.xb + 2.2, FAN.cy + FAN.R - 0.2, FAN.cy + FAN.R + 1.2, TOP, TOP + 2.2, COL.steelD, { mat: "steel" })];
const fanParts = () => fanCase().concat(fanEvase(), fanMotor());
// ---- the explosion door: a steel lid on the fan shaft collar housing, hinged along its outbye edge (its own frame: hinge on the y axis)
const DOOR = { hinge: [SF[0] - 4.6, SF[1], TOP + 4], w: 9.2 };
function doorParts() {
  const out = [box(0, DOOR.w, -4.6, 4.6, 0, 0.25, COL.steel, { mat: "steel" })], rb = [];
  for (let x = 1.2; x < DOOR.w; x += 2.0) boxT(rb, x - 0.1, x + 0.1, -4.4, 4.4, 0.25, 0.55, false);
  out.push(tris(rb, COL.steelD, { mat: "steel" }));
  for (const s of [-1, 1]) out.push(cyl(0, s * 3.6, 0.25, -0.1, 0.4, COL.steelD, 10));
  return out;
}

// ---- the winding ropes, from the sheaves down to the skip and counterweight and back to the winder: drawn to wherever those are
// (the falls are a rope 1 m long from z = 0 to 1, stretched in z by the matrix: its sides keep their normals, so it shades right)
const ROPE_R = 0.05, ROPE_O = { seg: 4, mat: "steel" };
function ropeRuns() { return [SKIP.y, CW.y].map((y) => tube([[SHEAVE.x - 0.4, SW[1] + y, SHEAVE.z + SHEAVE.r - 0.05], [SW[0] - 22, SW[1] + y * 0.6, TOP + 6.4]], ROPE_R, COL.steelD, ROPE_O)); }
function ropeFall() { return [tube([[0, 0, 0], [0, 0, 1]], ROPE_R, COL.steelD, ROPE_O)]; }
function ropeObjects(out, zSkip, zCw) {
  out.push({ cache: "ropes", rev: 0, parts: ropeRuns });
  for (const [y, zt] of [[SKIP.y, zSkip + SKIP.h + 0.8], [CW.y, zCw + CW.h + 0.5]]) out.push({ cache: "rope.fall", rev: 0, parts: ropeFall, m: [1, 0, 0, 0, 1, 0, 0, 0, SHEAVE.z - zt, SW[0] + SKIP.x, SW[1] + y, zt] });
}

// damage.js: what the explosion breaks (DM.L is the layout of the belt sections, brattice panels and fan pieces drawn here)
const DM = makeDamage(NET);
group("belt", null, [{ key: "ends", parts: beltEnds }].concat(
  DM.L.belt.sections.map((sec, i) => ({ key: "f" + i, parts: () => sectionFrame(sec) })),
  DM.L.belt.sections.map((sec, i) => ({ key: "r" + i, parts: () => sectionRollers(sec) }))));
group("miner", MINER.home, [{ key: "body", parts: minerBody }, { key: "drum", parts: minerDrum, axis: { c: MINER.drum, dir: [0, 1, 0] } }, { key: "bag", parts: bagParts, hidden: true }]);
group("shuttle", SHUTTLE.home, [{ key: "car", parts: shuttleParts }, { key: "heap", parts: () => heapParts(-4.0, 4.2, 1.05, 5), hidden: true }]);
group("feeder", FEEDER.home, [{ key: "feeder", parts: feederParts }, { key: "heap", parts: () => heapParts(3.3, 9.1, 1.38, 9), hidden: true }]);
group("drill", DRILL.home, [{ key: "rig", parts: drillParts }]);
group("stoppings", null, XCUTS.filter((c) => c.stopping).map((c) => ({ key: "x" + Math.round(c.x), x: c.x, parts: () => stoppingParts(c.x) })));
group("brattice", null, [{ key: "curtain", parts: bratticeParts }, { key: "rail", parts: () => [bratticeRail()], hidden: true }].concat(
  DM.L.brattice.panels.map((p, i) => ({ key: "p" + i, parts: () => [bratticeCloth(p.x0, p.x1)], hidden: true }))));
group("fanW", null, [{ key: "headframe", parts: headframeParts }]);
group("fanF", null, [{ key: "fan", parts: fanParts }, { key: "plinth", parts: fanPlinth }]);
group("doors", DOOR.hinge, [{ key: "lid", parts: doorParts }]);
group("skip", null, [{ key: "skip", parts: skipParts, home: [SW[0] + SKIP.x, SW[1] + SKIP.y, SKIP.z] }, { key: "cw", parts: cwParts, home: [SW[0] + CW.x, SW[1] + CW.y, CW.z] }]);
group("refuge", REFUGE.home, [{ key: "chamber", parts: refugeParts }, { key: "door", parts: refugeDoor }]);
const skipItems = GROUPS.skip.items;
const placeSkip = () => { for (const key in skipItems) { const it = skipItems[key]; it.m = mT(it.home[0], it.home[1], it.home[2]); } };
placeSkip();

const S = { t: 0, dirty: true, look: "section", marks: [], blast: false, blastKind: null, outHint: false };

// ===================== Gertie, the block cow: her model, poses, hat, tail and walking legs, pasted whole from Fig 37 =====================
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
  walk: { dz: 0, splay: 0, head: [0, 0], noLegs: true },             // standing, with her legs left off so that they can be drawn swinging          // the spherical cow: 680 kg at the density of water is a ball 1.09 m across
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
        if (!ps.noLegs) { addSkin(gBlock(lx - w, lx + w, yc - w, yc + w, 0, zt, 0.016, 0.07, m), lx < 0 && s < 0 ? G_COL.black : G_COL.white); fix(gBlock(lx - w - 0.005, lx + w + 0.005, yc - w - 0.005, yc + w + 0.005, 0, 0.09, 0.012, 0, m), G_COL.hoof, "satin"); }
        solidBox([lx - w, lx + w, yc - w, yc + w, 0, zt], m, true);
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

// ---- her parachute, from Fig 37: the same canopy, drawn life size here (she is life size in this figure)
const G = 9.81, RHO_AIR = 1.2, COW_S = 1;
const KIT = gertieKit("stand", 1), KIT_W = gertieKit("walk", 1), KIT_L = gertieKit("lie", 1);
const LEGS = []; for (const lx of G_B.legX) for (const sd of [-1, 1]) LEGS.push(gertieLeg(lx, sd));
const HARN = gertieHarness();
// her parachute: one round canopy 2.4 m across, about the size of a big beach umbrella, with her face on it. Far too small.
// Drag coefficient 0.8 on that area, plus her own drag (gertie-fate.js: 1.6 m2). To come down at 6 m/s she would need about 386 m2
const CHUTE = { n: 1, D0: GCANOPY.D, CD: GCANOPY.Cd, COW_CDA: GFATE.CdA };
CHUTE.A = Math.PI * Math.pow(CHUTE.D0 / 2, 2);
CHUTE.vd = Math.sqrt((2 * GFATE.m * G) / (RHO_AIR * (CHUTE.CD * CHUTE.A + CHUTE.COW_CDA)));
CHUTE.need = (2 * GFATE.m * G) / (RHO_AIR * CHUTE.CD * 36);
const hash = (i, j) => { let h = (i * 374761393 + j * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return (h ^ (h >>> 16)) / 4294967296; };
// her canopy: white with Holstein patches, and her face on the side that faces you, in squares like the rest of her
const FACE = ["BBBBBBWBBBBBB", "BBBBBWWWBBBBB", "BLLLBWWWBLLLB", "BEKEBWWWBEKEB", "BEEEBWWWBEEEB", "BBBBBWWWBBBBB", "BBBBBBWBBBBBB", "PPPPPPPPPPPPP", "PPNNPPPPPNNPP", "PPPPPPPPPPPPP", "PPPMMMMMMMPPP", "PPPPPPPPPPPPP"];
const FACE_COL = { B: G_COL.black, W: G_COL.white, P: G_COL.pink, E: G_COL.eye, K: "#0c0c0e", L: G_COL.lid, N: G_COL.nostril, M: G_COL.mouth };
const CAN_A = 48, CAN_R = 16;
function canopyMesh(open) {
  const D = CHUTE.D0 * COW_S, R = (D / 2) * (0.18 + 0.82 * open), Hh = (D / 2) * (1.3 - 0.42 * open), P = [], N = [], Cc = [], I = [];
  const at = (u, a) => { const ang = Math.pow(u, 0.6) * Math.PI * 0.5, sc = 1 + 0.05 * Math.cos(12 * a) * Math.sin(Math.PI * u); return [R * Math.sin(ang) * (1 + 0.06 * Math.sin(Math.PI * u)) * sc * Math.cos(a), R * Math.sin(ang) * (1 + 0.06 * Math.sin(Math.PI * u)) * sc * Math.sin(a), Hh * Math.cos(ang)]; };
  for (let i = 0; i < CAN_R; i++) for (let g = 0; g < CAN_A; g++) {
    const d = ((g + CAN_A / 2) % CAN_A) - CAN_A / 2, col0 = d + 6, row = i - 3;
    let col = hash(g >> 2, i >> 2) > 0.7 || hash((g + 9) >> 3, (i + 3) >> 3) > 0.8 ? G_COL.black : G_COL.white;
    if (col0 >= 0 && col0 < 13 && row >= 0 && row < FACE.length) col = FACE_COL[FACE[row][col0]];
    else if (i < 2) col = G_COL.white;
    const a0 = (g / CAN_A) * Math.PI * 2, a1 = ((g + 1) / CAN_A) * Math.PI * 2, u0 = i / CAN_R, u1 = (i + 1) / CAN_R;
    const p00 = at(u0, a0), p01 = at(u0, a1), p10 = at(u1, a0), p11 = at(u1, a1), am = (a0 + a1) / 2, um = ((u0 + u1) / 2) * 1.5708;
    const um2 = Math.pow((u0 + u1) / 2, 0.6) * 1.5708, nn = [Math.cos(am) * Math.sin(um2), Math.sin(am) * Math.sin(um2), Math.cos(um2)], b = P.length;
    P.push(p00, p10, p11, p01); N.push(nn, nn, nn, nn); Cc.push(col, col, col, col); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { mesh: P, idx: I, norm: N, vcol: Cc, col: G_COL.white, mat: "satin", skirt: R * 1.03, h: Hh };
}

// ===================== Gertie in the mine =====================
// During the shift she rides the belt out lying on it, hops off at the head and waits on the floor beside the winding shaft,
// by the skip loading point. When it lights, gertie-fate.js's look-ahead starts: a copy of the solver taken then, run on
// ahead a few ms of it a frame, first to the moment its pressure front reaches pit bottom and then with her in it. So the
// answer is usually there long before the explosion on screen gets to her, and she acts on it when the front reaches pit
// bottom here. If it is not, the explosion on screen is held behind the copy at every time speed (blastTick), and never
// past the moment the copy's wind first lifts her, so her fate is always known before the live solver gets to it; she
// stands where she is meanwhile. A relight before she has her answer takes a fresh copy; one after it, if its flame comes
// within 60 m of pit bottom while she stands there, sends her running for the refuge chamber.
// - "refuge": the flame would reach her first. She runs for the refuge chamber (over the belt, along the cuddy, in at the
//   door) and is in before the flame gets there. She is a supercow: her pace is whatever gets her in first (made up, see
//   gertieDecide), up to GT.vMax so she cannot jump across the pit bottom in a frame.
//   She walks out once nothing has burnt within 60 m of pit bottom for 2 s and the air there is under 400 K (ours), and not
//   before the time the look-ahead had the flame reaching her.
// - otherwise she rides the live solver's wind: gertieStep (drag and gravity in the winding shaft's cells) every frame,
//   from where the look-ahead had her at that moment. A push sideways past a third of her weight (ours) knocks her over;
//   so does being dropped back down the shaft. Out of the collar ("fly") she flies in the open air (flyStep) in the
//   collar's jet (as damage.js has it) and a breeze on the surface (ours), opens the canopy at the top of her climb and
//   lands beside the headframe.
// Every fate costs her the hat: the wind takes it (it rides the air where it is), or it falls off when she gets up.
// Her look in the shaft (the slide from her spot into the shaft's free side as she rises, the tumble) is drawing only;
// her height and speed are the physics.
const GT = {
  spot: [SW[0] + 5.3, SW[1] + 1.0, 0], yaw: Math.PI,          // where she waits: on the floor beside the shaft, facing it
  vMax: 60,                                                    // m/s: the fastest she runs for the refuge chamber (a supercow; ours, so no frame jumps her across)
  margin: 0,                                                   // s: while the look-ahead runs, the explosion on screen stays this far behind it (set below)
  col: [SW[0] - 0.4, SW[1] + 0.55],                           // her line up the shaft: clear of the skip, counterweight and sheaves
  ride0: 40,                                                   // she is on the belt this far out when the page opens or resets (m)
  head: X_HEAD + 2.2,                                          // she gets off here
  hatWind: 20,                                                 // m/s of air at her that takes the hard hat (ours)
  topple: 1 / 3,                                               // the push that knocks her over, as a share of her weight (ours)
  wind: [-3, 6, 0],                                            // the breeze on the surface, m/s (ours)
  slice: 6,                                                    // ms of look-ahead a frame, until the copy's front reaches pit bottom
  sliceHeld: 12,                                               // ms a frame once it has (her fate is being worked out), or while it holds the explosion back
  sliceFrozen: 25,                                             // ms a frame while the explosion on screen is stopped for it
  pivot: [0.2, 0, 0.95],                                       // her middle, for the tumble
};
const GPIT = (() => { const s = segsOf("intake").find((g) => node(g.a)[0] === SW[0]); return NET.cellAt(s.id, GT.spot[0] - node(s.a)[0]); })();
const GDOOR = { hinge: [8.25, -0.5], x: REFUGE.home[0] + 8.25, y: REFUGE.home[1] };
// the run to the refuge chamber: along the walkway, over the belt, along the cuddy, round to the door and in
const GPATH = [[GT.spot[0], GT.spot[1]], [8.6, GT.spot[1]], [8.6, Y_IN - HW - 1.1], [REFUGE.home[0] + 9.8, Y_IN - HW - 1.1], [REFUGE.home[0] + 9.8, REFUGE.home[1]], [GDOOR.x + 1.5, REFUGE.home[1]], [GDOOR.x - 1.2, REFUGE.home[1]]];
const GSEG = []; let GLEN = 0;
for (let i = 0; i + 1 < GPATH.length; i++) { const a = GPATH[i], b = GPATH[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); GSEG.push({ a, b, l, s0: GLEN }); GLEN += l; }
// the hold: her run to the door at her fastest plus 0.1 s, so a "refuge" answer always comes in time for her to get in
GT.margin = GLEN / GT.vMax + 0.1;
const GZ = {};
function gertieReset() {
  Object.assign(GZ, { mode: "belt", x: GT.ride0, p: [GT.ride0, BELT_Y, BELT_ZB + 0.02], yaw: Math.PI, pitch: 0, roll: 0, walk: 0, hopT: 0, hop0: null,
    hat: "on", hatP: null, hatV: null, hatT: 0, hatSpin: 0, hatFlat: null, job: null, fate: null, info: null, tArr: null, g: null, F: null,
    tumble: 0, down: 0, downGoal: 0, calm: 0, s: 0, v: 0, doorA: 0, said: {}, zTop: 0, vOut: null, landV: null, tLand: null, open: 0, opened: null,
    fold: 0, noFlame: 0, uMax: 0, mismatch: null, ms: 0, sliceMax: 0, msFrames: 0, held: 0, frozen: false, capped: false, lift: false, inAt: null, inBy: null, downMax: 0,
    relit: false, fled: null });
}
gertieReset();
const fillT = (t, o) => { for (const k in o) t = t.split("#" + k).join(o[k]); return t; };
const gSay = (k, o) => { if (GZ.said[k]) return; GZ.said[k] = true; tell(fillT(D.TXT[k], o || {})); };
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// the shift: she rides the belt while it runs (OPS's belt speed), then hops off to her spot
function gertieBelt(d) {
  if (GZ.mode !== "belt" || !run.R.belt.running) return;
  GZ.x -= OPS.P.beltV * d; GZ.p = [GZ.x, BELT_Y, BELT_ZB + 0.02];
  if (GZ.x <= GT.head) { GZ.x = GT.head; GZ.mode = "hop"; GZ.hopT = 0; GZ.hop0 = [GT.head, BELT_Y, BELT_ZB + 0.02]; }
}
function gertieShift(wall, sim) {
  if (GZ.mode !== "hop") return;
  GZ.hopT += wall > 0 ? visDt(wall, sim) : 1e9;
  const f = Math.min(1, GZ.hopT / 1.2), e = f * f * (3 - 2 * f), a = GZ.hop0, b = GT.spot;
  GZ.p = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] * (1 - e) + 0.7 * Math.sin(Math.PI * f)]; GZ.walk += visDt(wall, sim) * 6;
  if (f >= 1) { GZ.mode = "wait"; GZ.p = GT.spot.slice(); GZ.yaw = GT.yaw; }
}
// lit: wherever she has got to, she is at her spot from here (a ride not yet finished ends with her off the belt), and her
// look-ahead starts: a copy of the solver as it is now (the wreck's limits attached), run on to the front at pit bottom first
const gertieJob = () => fateJob(B, NET, { dt: 0.005, wait: GZ.tArr === null });
function gertieIgnite() {
  if (GZ.mode === "belt" || GZ.mode === "hop") { GZ.mode = "wait"; GZ.p = GT.spot.slice(); GZ.yaw = GT.yaw; }
  GZ.uMax = 0; GZ.job = gertieJob();
}
// lit again while it burns: before she has her answer the copy no longer matches the live solver, so a fresh one is taken
// from it now; after, a new flame is the live solver's alone (gertieBlast sends her to the refuge chamber if it comes for her)
function gertieRelit() {
  if (!GZ.fate) { GZ.job = gertieJob(); GZ.frozen = false; GZ.capped = false; }
  else GZ.relit = true;
}
// once the look-ahead has its answer she acts on it when the front reaches pit bottom here. Should the live solver's front
// be later than the copy's (it is stepped another way), she acts anyway just before the copy's wind first lifts her (or
// 0.1 s after its front, if it never does), or, for the refuge chamber, as late as she can still get in at her fastest
function gertieActAt() {
  const J = GZ.job, I = J.info, t = (I.tLift === null ? I.t0 + 0.1 : I.tLift) - 1e-3;
  return J.fate === "refuge" ? Math.min(t, I.tCaught - GT.margin) : t;
}
function gertieAct() {
  const J = GZ.job;
  if (GZ.fate || !J || !J.done || !J.fate) return;
  if (GZ.tArr !== null || B.t >= gertieActAt() - 1e-6) gertieDecide();
}
// the air at a point, for the hat: up the shaft in it, along the intake by it, the jet and the breeze over the collar
function gAir(p) {
  const r = Math.hypot(p[0] - SW[0], p[1] - SW[1]);
  if (p[2] > TOP) { const h = p[2] - TOP, rj = SR * (1 + h / 15), u = B.u[SHAFT_W.c1]; return [GT.wind[0], GT.wind[1], r < rj && u > 0 ? u * SR * SR / (rj * rj) : 0]; }
  if (r < SR && p[2] > RH) return [0, 0, B.u[NET.cellAt(SHAFT_W.id, p[2] - SW[2])]];
  const s = segsOf("intake").find((g) => p[0] >= node(g.a)[0] && p[0] <= node(g.b)[0]) || segsOf("intake")[0];
  const c = NET.cellAt(s.id, clamp(p[0] - node(s.a)[0], 0, s.len)), w = r < SR + 1 ? B.u[SHAFT_W.c0] : 0;
  return [B.u[c], 0, w];
}
function hatOff() {
  if (GZ.hat !== "on") return;
  const M = gertieM(), h = mApply(mMul(M, gertieHatM(KIT)), [0, 0, 0]);
  GZ.hat = "fly"; GZ.hatP = h; GZ.hatT = 0; GZ.hatSpin = 0; mark("hat off");
}
function hatStep(dt) {
  if (GZ.hat !== "fly") return;
  const a = gAir(GZ.hatP); GZ.hatT += dt; GZ.hatSpin += dt * 9;
  for (let k = 0; k < 3; k++) GZ.hatP[k] += a[k] * dt;
  GZ.hatP[2] -= 2 * dt;
  if (GZ.hatT > 3 || GZ.hatP[2] > TOP + 60 || GZ.hatP[0] > X_FACE || GZ.hatP[2] < SUMP) GZ.hat = "gone";
}
// what the ground is at x, y on the surface: the grass, or the top of whatever is there (buildings, the fan, the wreck)
function groundAt(x, y) {
  let z = TOP;
  const inB = (x0, x1, y0, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  if (Math.hypot(x - SW[0], y - SW[1]) < SR + 1.6) z = TOP + 0.6;
  if (inB(SF[0] - 4.6, SF[0] + 4.6, SF[1] - 4.6, SF[1] + 4.6)) z = TOP + 4.4;
  if (inB(SF[0] - 16, SF[0] - 4, SF[1] - 2.4, SF[1] + 2.4)) z = Math.max(z, TOP + 4.4 + (DM.lid.flung ? 0.6 : 0));
  if (inB(SW[0] - 33.4, SW[0] - 21.6, SW[1] - 6.6, SW[1] + 6.6)) z = Math.max(z, TOP + 11);
  if (!GROUPS.fanF.items.fan.hidden && inB(FAN.xb - 4, FAN.xa, FAN.cy - 3, FAN.cy + 3)) z = Math.max(z, TOP + 5.6);
  for (const b of DM.bodies) if (b.p[2] > TOP - 1 && Math.hypot(b.p[0] - x, b.p[1] - y) < (b.r || 1) + 1.3) z = Math.max(z, b.p[2] + (b.r || 1));
  return z;
}
// one explosion step for her (after B.step): start the look-ahead when the front reaches pit bottom (blastTick runs it), then
// whatever her fate has her doing
function gertieBlast(dt) {
  if (!S.blast) return;
  const c0 = SHAFT_W.c0, uS = B.u[c0], uP = B.u[GPIT], windHere = Math.max(Math.abs(uS), Math.abs(uP));
  if (GZ.mode === "wait" || GZ.mode === "dash" || (GZ.mode === "ride" && GZ.g.z < RH)) GZ.uMax = Math.max(GZ.uMax, windHere);
  if (GZ.tArr === null && pitArrived(B)) {
    GZ.tArr = B.t;
    // the copy found no front at pit bottom, but the live solver (stepped another way) has one: a copy from here, as at the front
    if (!GZ.fate && (!GZ.job || GZ.job.none)) GZ.job = gertieJob();
  }
  gertieAct();
  if (GZ.hat === "on" && (GZ.mode === "wait" || GZ.mode === "dash" || GZ.mode === "ride") && windHere > GT.hatWind) hatOff();
  hatStep(dt);
  // flame within 60 m of the pit bottom (a flame that keeps catching again far inbye does not keep her in)
  let burning = false; for (let c = 0; c < NET.n; c++) if (B.flame[c] && Math.hypot(CP[c * 3] - SW[0], CP[c * 3 + 1] - SW[1], CP[c * 3 + 2] - SW[2]) < 60) { burning = true; break; }
  GZ.noFlame = burning ? 0 : GZ.noFlame + dt;
  if (GZ.relit && burning) gertieFlee();
  // standing or running at pit bottom with the live flame on her: the look-ahead and the live solver disagree (a relight aside)
  if ((GZ.mode === "wait" || GZ.mode === "dash" || GZ.mode === "out") && !GZ.mismatch && GZ.fled === null && shaftField(B)(0).burning) GZ.mismatch = { t: B.t, z: 0, fate: GZ.fate, mode: GZ.mode };
  if (GZ.mode === "dash") gertieDash(dt);
  else if (GZ.mode === "in") {
    GZ.doorA = Math.max(0, GZ.doorA - dt / 0.5);
    const T = Math.max(B.T[c0], B.T[GPIT]);
    // not before the flame the look-ahead saw coming for her has had its time (she can be in well before it gets there)
    const due = !GZ.info || GZ.info.tCaught === null || B.t > GZ.info.tCaught;
    if ((due && GZ.noFlame > 2 && T < 400) || B.t - GZ.tArr > 40) { GZ.mode = "out"; GZ.s = 0; }
  } else if (GZ.mode === "out") {
    GZ.doorA = Math.min(1, GZ.doorA + dt / 0.4);
    GZ.s = Math.min(2.2, GZ.s + 1.1 * dt); GZ.walk += 1.1 * dt * 2.6; GZ.yaw = 0;
    GZ.p = [GDOOR.x - 1.2 + GZ.s, GDOOR.y, 0];
    if (GZ.s > 1.3) { gSay("gOut"); mark("out of the refuge chamber"); }
    if (GZ.s >= 2.2) { GZ.mode = "stand"; GZ.yaw = 0.6; gHatGone(); }
  } else if (GZ.mode === "ride") gertieRide(dt);
  else if (GZ.mode === "air") gertieAir(dt);
  else if (GZ.mode === "landed") { GZ.fold = Math.min(1, GZ.fold + dt / 1.6); if (GZ.fold >= 1) { GZ.mode = "stand"; GZ.p = GZ.F.p.slice(); GZ.tumble = 0; gHatGone(); } }
  else if (GZ.mode === "stand" && GZ.down > 0) GZ.down = Math.max(0, GZ.down - dt);
  if (GZ.mode !== "out" && GZ.mode !== "dash" && GZ.mode !== "in") GZ.doorA = Math.max(0, GZ.doorA - dt / 0.5);
  const dr = GROUPS.refuge.items.door;
  dr.m = GZ.doorA > 0 ? mMul(mT(GDOOR.hinge[0], GDOOR.hinge[1], 0), mMul(mRz(-1.7 * GZ.doorA), mT(-GDOOR.hinge[0], -GDOOR.hinge[1], 0))) : null;
}
// a flame lit again after her fate was decided, coming within 60 m of pit bottom: the look-ahead never saw it, so if she is
// standing at pit bottom (not in the shaft or on the surface) she runs for the refuge chamber at her fastest, or goes back in
function gertieFlee() {
  const m = GZ.mode, atSpot = m === "wait" || (m === "stand" && GZ.landV === null && GZ.fate !== "refuge") || (m === "ride" && GZ.g.z === 0 && GZ.g.v === 0);
  if (atSpot) {
    GZ.mode = "dash"; GZ.s = 0; GZ.v = GT.vMax; GZ.down = 0; GZ.downGoal = 0; GZ.p = GT.spot.slice(); GZ.yaw = GT.yaw;
    GZ.fled = B.t; GZ.said.gIn = false; GZ.said.gOut = false; gSay("gFlee"); mark("ran from a new flame");
  } else if (m === "out" || (m === "stand" && GZ.fate === "refuge")) {
    GZ.mode = "in"; GZ.fled = B.t; GZ.said.gOut = false; gSay("gFlee");
  }
}
// if the hat is somehow still on when it is all over, it has fallen off beside her
function gHatGone() { if (GZ.hat === "on") { GZ.hat = "flat"; GZ.hatFlat = [GZ.p[0] + 1.2 * Math.cos(GZ.yaw + 1.2), GZ.p[1] + 1.2 * Math.sin(GZ.yaw + 1.2), GZ.p[2]]; } }
function gertieDecide() {
  GZ.fate = GZ.job.fate; GZ.info = GZ.job.info;
  mark("fate decided", B.t, { fate: GZ.fate });
  if (GZ.fate === "refuge") {
    GZ.mode = "dash"; GZ.s = 0;
    // a supercow: in by 80% of the time the flame takes to reach her, no slower than a trot, no faster than GT.vMax
    GZ.v = clamp(GLEN / Math.max(1e-3, 0.8 * (GZ.info.tCaught - B.t)), 4.5, GT.vMax); GZ.inBy = B.t + GLEN / GZ.v;
    gSay("gRefuge");
  } else {
    GZ.mode = "ride"; GZ.g = gertieStart();
    const a = GZ.job.at(B.t); GZ.g.z = a.z; GZ.g.v = a.v; GZ.g.zMax = a.z;
  }
}
function gertieDash(dt) {
  GZ.s = Math.min(GLEN, GZ.s + GZ.v * dt); GZ.walk += GZ.v * dt * 2.6;
  let k = 0; while (k + 1 < GSEG.length && GZ.s > GSEG[k].s0 + GSEG[k].l) k++;
  const sg = GSEG[k], f = clamp((GZ.s - sg.s0) / sg.l, 0, 1);
  GZ.p = [sg.a[0] + (sg.b[0] - sg.a[0]) * f, sg.a[1] + (sg.b[1] - sg.a[1]) * f, k === 1 ? 1.9 * Math.sin(Math.PI * f) : 0];
  const want = Math.atan2(sg.b[1] - sg.a[1], sg.b[0] - sg.a[0]);
  GZ.yaw += Math.atan2(Math.sin(want - GZ.yaw), Math.cos(want - GZ.yaw)) * Math.min(1, dt * GZ.v * 1.5);
  if (GZ.s > GLEN - 4) GZ.doorA = Math.min(1, GZ.doorA + dt * GZ.v / 2);
  if (GZ.p[0] < GDOOR.x + 0.3 && k === GSEG.length - 1) { GZ.mode = "in"; GZ.inAt = B.t; gSay("gIn"); mark("in the refuge chamber"); }
}
// she rides the live solver: drag and gravity in the winding shaft's cells (gertie-fate.js), in steps of at most 2 ms
function gertieRide(dt) {
  const g = GZ.g, field = shaftField(B), n = Math.max(1, Math.ceil(dt / 0.002)), h = dt / n, wasUp = g.zMax > GFATE.climb;
  for (let k = 0; k < n && !g.out; k++) {
    const f = field(g.z);
    if (f.burning) { if (!GZ.mismatch) GZ.mismatch = { t: B.t, z: g.z, fate: GZ.fate }; gertieStep(g, { u: f.u, rho: f.rho, burning: false }, h, DEPTH); }
    else gertieStep(g, f, h, DEPTH);
  }
  if (g.out) { gertieOut(); return; }
  const f = field(g.z), rel = f.u - g.v;
  GZ.tumble += clamp(Math.abs(rel) * 0.03, 0, 3) * dt * sstep(0, 4, g.z);
  if (g.z > GFATE.climb) GZ.lift = true;
  // knocked over: the wind along the roadway at her spot pushes her sideways past a third of her weight, or she is dropped back down the shaft
  const push = 0.5 * B.rho[GPIT] * GFATE.CdA * B.u[GPIT] * B.u[GPIT];
  if (g.z === 0 && GZ.downGoal === 0 && (push > GT.topple * GFATE.m * G || (wasUp && GZ.lift))) {
    GZ.downGoal = 1; GZ.tumble = 0; mark("knocked over");
    if (GZ.lift) gSay("gRise", { Z: AU.format(g.zMax) }); else gSay("gKnocked");
  }
  if (GZ.downGoal === 1) { GZ.down = Math.min(1, GZ.down + dt / 0.35); GZ.downMax = Math.max(GZ.downMax, GZ.down); }
  // she gets up on the floor (the air at her under 400 K, as for the walk-out) once she could stand in the wind (its push under what knocks her over, the shaft's under half
  // what lifts her) and it has stayed so for 2 s: the shafts ring for a long time after, so the air at pit bottom sloshes
  const calm = g.z === 0 && push < GT.topple * GFATE.m * G && Math.abs(B.u[SHAFT_W.c0]) < 0.5 * hoverSpeed(B.rho[SHAFT_W.c0]);
  GZ.calm = calm ? GZ.calm + dt : 0;
  if (GZ.calm > 2 && GZ.noFlame > 0.5 && Math.max(B.T[SHAFT_W.c0], B.T[GPIT]) < 400) {
    GZ.mode = "stand"; GZ.p = GT.spot.slice(); gHatGone();
    if (GZ.downGoal) gSay("gUp"); else gSay("gStood");
    mark("on her feet");
    GZ.downGoal = 0;
  }
}
function gertieOut() {
  const g = GZ.g; GZ.vOut = g.vOut; GZ.mode = "air"; GZ.open = 0; GZ.opened = null; GZ.zTop = TOP;
  GZ.F = { p: [GT.col[0], GT.col[1], TOP], v: [0, 0, g.vOut], open: 0 };
  gSay("gFly", { V: AU.format(g.vOut), K: AU.format(g.vOut * 3.6) });
  mark("out of the collar", B.t, { v: +g.vOut.toFixed(1) });
}
// in the open air: the collar's jet (the wind out of the top cell, spreading 1 m in 15 m, as damage.js has it), the breeze, the canopy
function gertieAir(dt) {
  const F = GZ.F, n = Math.max(1, Math.ceil(dt / 0.005)), h = dt / n;
  for (let k = 0; k < n && GZ.mode === "air"; k++) {
    if (GZ.opened === null && F.v[2] <= 0) { GZ.opened = B.t; gSay("gChute", { VD: AU.format(CHUTE.vd) }); mark("canopy opens"); }
    F.open = GZ.opened === null ? 0 : Math.min(1, (B.t - GZ.opened) / GCANOPY.open);
    flyStep(F, gAir(F.p), h);
    GZ.zTop = Math.max(GZ.zTop, F.p[2]);
    const gz = groundAt(F.p[0], F.p[1]);
    if (F.p[2] <= gz && F.v[2] < 0) {
      F.p[2] = gz; GZ.landV = Math.hypot(F.v[0], F.v[1], F.v[2]); F.v = [0, 0, 0]; GZ.mode = "landed"; GZ.tLand = B.t; GZ.fold = 0;
      gSay("gLanded", { D: AU.format(Math.hypot(F.p[0] - SW[0], F.p[1] - SW[1])), V: AU.format(GZ.landV), K: AU.format(GZ.landV * 3.6) });
      mark("landed", B.t, { v: +GZ.landV.toFixed(1) });
    }
  }
  GZ.open = F.open;
  GZ.tumble *= Math.exp(-dt * 3 * F.open);
}
// her matrix in the mine: at p, turned yaw, tumbled (pitch about her middle) and rolled onto her side (about her left feet)
function gertieM() {
  let p = GZ.p, pitch = 0, roll = 0;
  if (GZ.mode === "ride") {
    const z = GZ.g.z, b = sstep(0, 4, z);
    p = [GT.spot[0] + (GT.col[0] - GT.spot[0]) * b, GT.spot[1] + (GT.col[1] - GT.spot[1]) * b, z];
    pitch = GZ.tumble * b;
  } else if (GZ.mode === "air" || GZ.mode === "landed") { p = GZ.F.p; pitch = GZ.tumble; }
  roll = GZ.down * Math.PI / 2;
  const P = GT.pivot;
  let M = mMul(mT(p[0], p[1], p[2]), mRz(GZ.yaw));
  if (pitch) M = mMul(M, mMul(mT(P[0], P[1], P[2]), mMul(mRy(pitch), mT(-P[0], -P[1], -P[2]))));
  if (roll) M = mMul(M, mMul(mT(0, -0.32, 0), mMul(mRx(roll), mT(0, 0.32, 0))));
  return M;
}
// where the camera should be on her, or null: up the shaft, in the air, landing, walking out, getting up
function gertieView() {
  if (!S.blast) return null;
  const M = gertieM(), q = mApply(M, [0.2, 0, 1]);
  if (GZ.mode === "ride" && GZ.g.z > GFATE.climb) return { q, zoom: GZ.g.z > TOP - 25 ? CHASE.zoomTop : 11, v: GZ.g.v };
  if (GZ.mode === "air") return { q, zoom: CHASE.zoomTop, v: GZ.F.v[2] };
  if (GZ.mode === "landed" || (GZ.mode === "stand" && GZ.tLand !== null && B.t - GZ.tLand < 5)) return { q, zoom: 7, v: 0 };
  if (GZ.mode === "out" || (GZ.mode === "stand" && GZ.fate === "refuge")) return { q, zoom: 9, v: 0 };
  if (GZ.mode === "ride" && GZ.downGoal && GZ.calm > 1) return { q, zoom: 9, v: 0 };
  return null;
}
// the chase camera takes her on, unless the person has taken the camera (a drag, a zoom or a look ends the chase)
function gertieChase(w) {
  if (BX.phase !== "gertie") {
    if (!(BX.chase || BX.phase === "pull")) return false;
    BX.chase = true; BX.phase = "gertie"; S.look = "chase"; E.shadowBox = null;
    const g = E.goal, turns = Math.round((g.az - CHASE.az) / 360) * 360;
    g.az = CHASE.az + turns; g.el = CHASE.el;
    for (const b of document.querySelectorAll("[data-look]")) b.setAttribute("aria-pressed", "false");
    kick();
  }
  if (E.goal.zoom !== w.zoom) { E.goal.zoom = w.zoom; kick(); }
  BX.held = false;
  BX.q[0] = w.q[0]; BX.q[1] = w.q[1]; BX.q[2] = w.q[2] + clamp(w.v * 0.12, -12, 12);
  lookQ = BX.q; followKey[0] = NaN;
  return true;
}
function gertieText() {
  const m = GZ.mode;
  if (m === "belt" || m === "hop") return "riding the belt out";
  if (m === "wait") return S.blast && GZ.tArr !== null && !GZ.fate ? "at the shaft bottom, braced" : "waiting at the shaft bottom";
  if (m === "dash") return "running for the refuge chamber";
  if (m === "in") return "in the refuge chamber";
  if (m === "ride") return GZ.g.z > GFATE.climb ? AU.format(GZ.g.z) + " m up the winding shaft" : GZ.down > 0.5 ? "knocked over" : "at the shaft bottom";
  if (m === "air") return "out at " + AU.format(GZ.vOut * 3.6) + " km/h, " + AU.format(GZ.F.p[2] - TOP) + " m up";
  if (m === "landed" || (m === "stand" && GZ.landV !== null)) return "down at " + AU.format(GZ.landV) + " m/s, no hat";
  if (m === "out" || GZ.fate === "refuge") return "out of the refuge chamber, no hat";
  return GZ.downGoal || GZ.lift ? "back on her feet, no hat" : "on her feet, no hat";
}
// ---- drawing her: the poses are cached meshes; only matrices change from frame to frame
const gParts = (kit) => () => kit.parts(null, 0).concat(gertieTail(gertieTailRest(kit), 1));
function gertieObjects(out) {
  const m = GZ.mode;
  if (m === "in") { hatObjects(out); return; }
  const M = gertieM();
  if (m === "belt") out.push({ cache: "gz.lie", rev: 0, m: M, parts: gParts(KIT_L) });
  else if (m === "hop" || m === "dash" || m === "out") {
    out.push({ cache: "gz.walk", rev: 0, m: M, parts: gParts(KIT_W) });
    LEGS.forEach((L, i) => { const ph = GZ.walk + (i === 0 || i === 3 ? 0 : Math.PI), a = -0.42 * Math.sin(ph), h = L.hip; out.push({ cache: "gz.leg" + i, rev: 0, m: mMul(M, mMul(mT(h[0], h[1], h[2]), mMul(mRy(a), mT(-h[0], -h[1], -h[2])))), parts: () => L.parts }); });
  } else out.push({ cache: "gz.stand", rev: 0, m: M, parts: gParts(KIT) });
  if (GZ.hat === "on") out.push({ cache: "gz.hat", rev: 0, m: mMul(M, gertieHatM(m === "belt" ? KIT_L : KIT)), parts: () => gertieHat(1) });
  hatObjects(out);
  if (m === "air" || m === "landed" || (m === "stand" && GZ.landV !== null)) canopyObjects(out, M);
}
function hatObjects(out) {
  if (GZ.hat === "fly") out.push({ cache: "gz.hat2", rev: 0, m: mMul(mT(GZ.hatP[0], GZ.hatP[1], GZ.hatP[2]), mMul(mRz(GZ.hatSpin), mRx(GZ.hatSpin * 0.7))), parts: () => gertieHat(1, false) });
  else if (GZ.hat === "flat") out.push({ cache: "gz.hat3", rev: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 0.22, GZ.hatFlat[0], GZ.hatFlat[1], GZ.hatFlat[2] + 0.01], parts: () => gertieHat(1, false) });
}
// the canopy over her, its lines, and the harness they hang from; once she is down it settles over her like a sheet
function canopyObjects(out, Mc) {
  out.push({ cache: "gz.harn", rev: 0, m: Mc, parts: () => HARN.parts });
  if (GZ.opened === null) return;
  const ring = mApply(Mc, HARN.ring), landed = GZ.mode !== "air", open = landed ? 1 - GZ.fold * 0.85 : GZ.open, Dm = CHUTE.D0 * COW_S, skirt = (Dm / 2) * (0.18 + 0.82 * open) * 1.03;
  const conf = [ring[0], ring[1], ring[2] + 1.4], face = E.view.az * RAD, tb = blastSim();          // her face on the canopy turned to the camera
  let cx = conf[0], cy = conf[1], cz = conf[2] + Dm * (0.55 + 0.45 * open), tilt = 0.1 * Math.sin(tb * 2.3) * open, yaw = face + 0.15 * Math.sin(tb * 1.1), sq = 1;
  if (landed) { const f = sstep(0, 1, GZ.fold), top = mApply(Mc, [-0.1, 0, 1.52]); cx += (top[0] - cx) * f; cy += (top[1] - cy) * f; cz += (top[2] - 0.15 - cz) * f; sq = 1 - 0.62 * f; tilt += (0.12 - tilt) * f; }
  const M = mMul(mT(cx, cy, cz), mMul(mRz(yaw), mMul(mRy(-tilt), [1, 0, 0, 0, 1, 0, 0, 0, sq, 0, 0, 0])));
  out.push({ cache: "gz.can", rev: Math.round(open * 30), m: M, parts: () => [canopyMesh(open)] });
  const la2 = landed ? 1 - sstep(0, 0.6, GZ.fold) : 1;
  if (la2 > 0.02) { for (let l = 0; l < 12; l++) { const lb = (l / 12) * TAU, sk = mApply(M, [skirt * Math.cos(lb), skirt * Math.sin(lb), 0]); E.line(sk, conf, 1, lightTheme ? "#55524c" : "#c9c4b8", 0.75 * la2, false); } E.line(conf, ring, 2, lightTheme ? "#1b1b1e" : "#8a8680", 0.95 * la2, false); }
}

// ===================== the shift: OPS (ops.js) runs the mine; place() moves the machines to where it says =====================
// Every frame only group and item matrices change: every mesh is built once and cached (the belt's coal shares six lump shapes,
// the rope falls are one cached rope stretched by a matrix), and the scene is redrawn at most about 30 times a second.
const SWITCHES = defaultSwitches();
// ---- methane: vent.js solves the air for the switches and carries the gas the shift makes (V.ch4, a fraction per cell)
const V = makeVent(NET);
V.solve(SWITCHES);
const gasAt = (c) => V.ch4[c];                                               // what is really in the air at a cell
const sensorAt = (c) => (SWITCHES.monitor === "covered" ? 0 : V.ch4[c]);     // what the monitor reads: fresh air inside the bag
const POCKET = 200;                    // m3 of methane in the pocket the miner can cut into (ours)
const OPS = makeOps(NET, {
  minerHome: MINER.home[0],            // the front of the drum between cuts
  tail: 12.4 - 1.5 + 4.4,              // drum front to the shuttle's middle while it loads: 1.5 m under the miner's tail boom
  tipX: FEEDER.home[0] + 10 + 4.4,     // the shuttle's outbye end over the feeder's ramp while it tips
  tailX: X_TAIL, headX: X_HEAD, travel: TRAVEL, rigHome: DRILL.home[0],
});
const SPEEDS = [1, 10, 100];
const DRUM_W = 50 / 60 * TAU;          // cutter drum at 50 rpm (ours)
const RIG_FEED = 0.3, RIG_T = 6;       // while drilling the rig rocks in and out 0.3 m every 6 s, so you can see it working (ours)
const run = { R: null, speed: 0, paused: false, drum: 0, rig: 0, last: 0, drawn: 0, read: 0, text: "", stats: "", card: "", showGas: true };
// ---- the explosion: blast.js, loaded from the gas and the stone dust at the moment something lights it
const B = makeBlast(NET);
// a quarry shot throws up the dust at the blast face: would it burn? (asked by OPS when one fires, before anything burns)
const loadB = () => B.load({ ch4: V.ch4, dustInc: SWITCHES.dust, dustLoad: B.P.dustLoad });
const dustAt = (c) => { if (S.blast) return false; loadB(); B.shotLift(c); return B.ignitable(c); };
const CHUNK = 1;                       // s: the shift and the gas are stepped together in chunks no longer than this
const BLAST_DT = 0.1;                  // s: the most explosion sim time one frame takes (x10 and x100 run it no faster)
run.R = OPS.step(0, SWITCHES, gasAt, dustAt);
// how fast the drawn motion goes: real time at x1; at x10 and x100 the drum and rig go no faster than twice real time
const visDt = (wall, sim) => Math.min(sim, wall * 2);
function heap(it, t, z0, dz) { it.hidden = t < 0.05; if (!it.hidden) it.m = mT(0, 0, z0 + dz * Math.min(1, t / 12)); }
function place(r, wall, sim) {
  const g = GROUPS;
  g.miner.m = mT(r.miner.s, MINER.home[1], MINER.home[2]);
  if (r.cutting) run.drum += visDt(wall, sim) * DRUM_W;
  const dr = g.miner.items.drum, c = dr.axis.c;
  dr.m = mMul(mT(c[0], c[1], c[2]), mMul(mRy(run.drum), mT(-c[0], -c[1], -c[2])));
  g.shuttle.m = mT(r.shuttle.s, SHUTTLE.home[1], SHUTTLE.home[2]);
  heap(g.shuttle.items.heap, r.shuttle.load, 1.05, 0.5);
  heap(g.feeder.items.heap, r.feeder.bin, 0.85, 0.45);
  let feed = 0;
  if (r.drill.phase === "drill") { run.rig += visDt(wall, sim); feed = -RIG_FEED / 2 * (1 - Math.cos(run.rig * TAU / RIG_T)); }
  g.drill.m = mT(r.drill.s + feed, DRILL.home[1], DRILL.home[2]);
  const sk = skipItems.skip, cw = skipItems.cw;
  sk.m = mT(sk.home[0], sk.home[1], sk.home[2] + r.skip.h);
  cw.m = mT(cw.home[0], cw.home[1], cw.home[2] - r.skip.h);
  S.t = r.t;
  gertieShift(wall, sim);
}
// the coal on the belt, one cached lump shape per parcel, placed where OPS has it
function coalObjects(out) {
  if (GROUPS.belt.hidden) return;
  for (const q of run.R.belt.parcels) {
    if (S.blast) { const it = DMK.belt[Math.floor((q.x - DM.L.belt.x0) / DM.L.belt.sec)]; if (it && it.gone && it.spawned) continue; } const k = q.id % LUMP_N; out.push({ cache: "lump" + k, rev: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, q.x, BELT_Y, COAL_Z], parts: LUMPS[k] }); }
}
// ---- what the readout and the shift row say
const MINER_SAYS = { cut: "cutting", wait: "waiting for the shuttle car", tram: "tramming back", bolt: "bolting the roof", gas: "stopped by the gas monitor" };
const MINER_SHORT = { cut: "cutting", wait: "waiting for shuttle", tram: "tramming", bolt: "bolting", gas: "stopped by gas monitor" };
const BLAST_SAYS = { drill: "drilling", charge: "charging the holes", clear: "loading out the shot coal" };
const SKIP_SAYS = { wait: "at the bottom, waiting for coal", load: "loading", up: "winding up", dump: "tipping at the top", down: "going back down" };
const AU = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 0 });
const readEl = document.querySelector("[data-readout]"), statsEl = document.querySelector("#shift"), speedBtn = document.querySelector("#speed");
const cardEl = document.querySelector("#card");
const pctOf = (v) => (v >= 0.1 ? (v * 100).toFixed(1) : (v * 100).toFixed(2)) + "%";
const MON_SAYS = { ok: "working", covered: "sensor covered", bypassed: "bypassed" };
function card() {
  const r = run.R, cell = r.miner.cell;
  if (S.blast) {
    const f = B.flameFront();
    return [["Since it lit", BX.since.toFixed(2) + " s"], ["Peak overpressure so far", AU.format(BX.peak / 1000) + " kPa"], ["Flame speed", f ? AU.format(f.speed) + " m/s" : "out"],
      ["Flame has run", AU.format(B.reach) + " m"], ["Broken so far", brokenText()], ["Gertie", gertieText()], ["Time", BX.slow ? "slow motion, " + rateText() : rateText()]]
      .map((x) => "<div><dt>" + x[0] + "</dt><dd>" + x[1] + "</dd></div>").join("");
  }
  return [["Tonnes out", AU.format(Math.floor(r.tonnes)) + " t"], ["Methane at the miner", pctOf(V.ch4[cell])],
    ["Monitor reads", pctOf(sensorAt(cell)) + " · " + MON_SAYS[SWITCHES.monitor] + (r.miner.state === "gas" ? ", miner stopped" : "")],
    ["Air at the miner face", V.faceQ.miner.toFixed(1) + " m³/s"], ["Fan", SWITCHES.fan > 0 ? Math.round(SWITCHES.fan * 100) + "%" : "off"], ["Gertie", gertieText()]]
    .map((x) => "<div><dt>" + x[0] + "</dt><dd>" + x[1] + "</dd></div>").join("");
}
// what has broken: stoppings out, belt thrown, the doors and the fan
function brokenText() {
  const st = DMK.stopping.filter((i) => i.gone).length, bt = DMK.belt.filter((i) => i.gone).length * DM.L.belt.sec;
  const bits = [st + " of " + DMK.stopping.length + " stoppings", AU.format(Math.min(bt, DM.L.belt.x1 - DM.L.belt.x0)) + " m of belt"];
  if (DMK.doors[0].gone) bits.push("doors open"); if (DMK.fanHousing[0].gone) bits.push("fan off");
  return bits.join(" · ");
}
function readout(force) {
  const r = run.R;
  let txt = AU.format(Math.floor(r.tonnes)) + " t out · " + MINER_SHORT[r.miner.state] + " · x" + SPEEDS[run.speed];
  if (S.blast) { const f = B.flameFront(); txt = BX.since.toFixed(2) + " s · peak " + AU.format(BX.peak / 1000) + " kPa · flame " + (f ? AU.format(f.speed) + " m/s" : "out") +  " · " + rateText(); }
  if (force || txt !== run.text) { run.text = txt; if (readEl) readEl.textContent = txt; }
  const st = S.blast && S.outHint ? "The flame is out. Reset (R) gives a fresh mine and a new shift." : "Miner " + MINER_SAYS[r.miner.state] + ", " + AU.format(r.metres) + " m cut. Blast face " + BLAST_SAYS[r.drill.phase] + ", " + AU.format(r.blasts) + " shots. Skip " + SKIP_SAYS[r.skip.phase] + ".";
  if (force || st !== run.stats) { run.stats = st; if (statsEl) statsEl.textContent = st; }
  const cd = card();
  if (force || cd !== run.card) { run.card = cd; if (cardEl) cardEl.innerHTML = cd; }
}
function setSpeed(i) {
  run.speed = ((i % SPEEDS.length) + SPEEDS.length) % SPEEDS.length;
  if (speedBtn) { speedBtn.firstChild.textContent = "x" + SPEEDS[run.speed]; speedBtn.setAttribute("aria-label", "Time speed x" + SPEEDS[run.speed] + ", T to change"); }
  readout(true);
}
if (speedBtn) speedBtn.addEventListener("click", () => setSpeed(run.speed + 1));
// ---- the switches: every one writes SWITCHES; the fan and the brattice also re-solve the air
const MON_NEXT = { ok: "covered", covered: "bypassed", bypassed: "ok" };
function setSw(k, v) {
  if (k === "fan") SWITCHES.fan = clamp(+v, 0, 1);
  else if (k === "dustOut" || k === "dustIn") { for (let i = 0; i < 4; i++) SWITCHES.dust[(k === "dustIn" ? 4 : 0) + i] = clamp(+v, 0, 1); }
  else SWITCHES[k] = v;
  if (k === "fan" || k === "brattice") V.solve(SWITCHES);
  syncSw(); S.dirty = true; readout(true);
  if (S.blast) tell("Set for the next shift: the explosion runs in the mine as it was when it lit. Reset (R) starts a new shift.");
}
const dustAvg = (i0) => (SWITCHES.dust[i0] + SWITCHES.dust[i0 + 1] + SWITCHES.dust[i0 + 2] + SWITCHES.dust[i0 + 3]) / 4;
// the panel and the scene show what SWITCHES says: buttons pressed, sliders and their numbers, the curtain up, the bag on
function syncSw() {
  for (const b of document.querySelectorAll("[data-sw]")) b.setAttribute("aria-pressed", String(b.dataset.v === undefined ? !!SWITCHES[b.dataset.sw] : String(SWITCHES[b.dataset.sw]) === b.dataset.v));
  const sl = (id, v, txt) => { const el = document.getElementById(id), out = document.getElementById(id + "-out"); if (el && +el.value !== v) el.value = String(v); if (out) out.textContent = txt; };
  sl("fan", Math.round(SWITCHES.fan * 100), SWITCHES.fan > 0 ? Math.round(SWITCHES.fan * 100) + "%" : "off");
  sl("dust-out", Math.round(dustAvg(0) * 100), Math.round(dustAvg(0) * 100) + "%");
  sl("dust-in", Math.round(dustAvg(4) * 100), Math.round(dustAvg(4) * 100) + "%");
  bratticeShow();
  GROUPS.miner.items.bag.hidden = SWITCHES.monitor !== "covered";
}
const hitPocket = (m3) => {
  if (S.blast) { tell("Reset first: the miner only cuts into a gas pocket on a working shift, with nothing going on."); return false; }
  V.pocket(m3 === undefined ? POCKET : m3); return true;
};
for (const b of document.querySelectorAll("[data-sw]")) b.addEventListener("click", () => {
  const k = b.dataset.sw, v = b.dataset.v;
  setSw(k, v === undefined ? !SWITCHES[k] : v === "true" ? true : v === "false" ? false : v);
});
for (const [id, k] of [["fan", "fan"], ["dust-out", "dustOut"], ["dust-in", "dustIn"]]) { const el = document.getElementById(id); if (el) el.addEventListener("input", () => setSw(k, +el.value / 100)); }
const pocketBtn = document.querySelector("#pocket");
if (pocketBtn) pocketBtn.addEventListener("click", () => hitPocket());
const slowBtn = document.querySelector("#slow");
if (slowBtn) slowBtn.addEventListener("click", () => setSlow(!BX.slowOn));
const lightBtn = document.querySelector("#light");
if (lightBtn) lightBtn.addEventListener("click", () => light());
const launchBtn = document.querySelector("#launch");
if (launchBtn) launchBtn.addEventListener("click", () => launchTube());
const resetBtn = document.querySelector("#reset");
if (resetBtn) resetBtn.addEventListener("click", () => reset());
const KEYS = {
  t: () => setSpeed(run.speed + 1),
  f: () => setSw("fan", SWITCHES.fan > 0.5 ? 0.5 : SWITCHES.fan > 0 ? 0 : 1),
  b: () => setSw("brattice", !SWITCHES.brattice),
  m: () => setSw("monitor", MON_NEXT[SWITCHES.monitor] || "ok"),
  g: () => setSw("drainage", !SWITCHES.drainage),
  e: () => setSw("explosive", SWITCHES.explosive === "P5" ? "quarry" : "P5"),
  p: () => hitPocket(),
  s: () => setSw("sandstone", !SWITCHES.sandstone),
  d: () => setSw("enclosure", !SWITCHES.enclosure),
  l: () => light(),
  c: () => launchTube(),
  o: () => setSlow(!BX.slowOn),
  r: () => reset(),
};
// a slider keeps the keys it uses (arrows, page up and down, home, end); every other key still works with it focused
const SLIDER_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"];
document.addEventListener("keydown", (ev) => {
  const t = ev.target, field = t && t.closest && t.closest("input,select,textarea");
  if (ev.ctrlKey || ev.metaKey || ev.altKey || (field && !(field.type === "range" && SLIDER_KEYS.indexOf(ev.key) < 0))) return;
  const f = KEYS[ev.key.toLowerCase()];
  if (f) { ev.preventDefault(); f(); }
});
// the shift and the gas, stepped together in chunks of at most CHUNK sim seconds, so the monitor and the ignition sources
// read gas no staler than that at any time speed. The first ignition source stops it: the explosion takes over.
function advance(sim) {
  let left = sim;
  while (left > 1e-9 && !S.blast) {
    const d = Math.min(CHUNK, left);
    run.R = OPS.step(d, SWITCHES, gasAt, dustAt); left -= d;
    gertieBelt(d);
    // a source lights the gas OPS saw (the field as it was through this chunk), before the gas moves on
    if (run.R.sources.length && ignite(run.R.sources[0].cell, run.R.sources[0].kind)) break;
    V.stepGas(d, run.R.emit);
  }
}
// ---- lighting it: load the explosion from the gas and the stone dust as they are now, then light the cell
const SAYS_LIT = { sandstone: "The picks struck sandstone and the sparks lit the gas.", enclosure: "The damaged flameproof enclosure on the miner lit the gas.", shot: "The quarry explosive set the blast face alight.", manual: "Lit." };
function ignite(cell, kind) {
  if (S.blast) {                                                // a second light while it burns
    const ok = B.ignite(cell);
    if (ok) gertieRelit();
    tell(ok ? "Lit again there." : "Nothing left there to burn: " + pctOf(B.X[cell]) + " methane" + (B.lifted[cell] > 0.001 ? " and dust that will not burn." : "."));
    return ok;
  }
  loadB();
  if (kind === "shot") B.shotLift(cell);
  if (!B.ignite(cell)) { tell("Nothing there burns: " + pctOf(V.ch4[cell]) + " methane, and methane burns only between 4.4% and 17%."); return false; }
  tell(SAYS_LIT[kind] || SAYS_LIT.manual);
  blastBegin(kind, cell);
  return true;
}
// filming marks (__fig.marks()): each event once per explosion, { what, t: explosion time (s, 0 when it lit), real: seconds of
// real time since it lit as the page ran it (0 under blastFF, which runs without real time) }, plus what it found
function mark(what, t, more) {
  if (!S.blast || S.marks.some((m) => m.what === what)) return;
  const w = BX.wall, real = w.start + w.slow + w.normal;
  S.marks.push(Object.assign({ what, t: +(+(t === undefined ? B.t : t)).toFixed(3), real: +real.toFixed(3) }, more || {}));
}
// the explosion has started (lit, or a pocket set by hand): the wreck, the clocks, the camera and Gertie start with it
function blastBegin(kind, cell) {
  S.blast = true; S.blastKind = kind;
  DM.reset({ miner: run.R.miner.s, shuttle: run.R.shuttle.s, drill: GROUPS.drill.m[9], skipZ: skipItems.skip.m[11], brattice: SWITCHES.brattice }, B); run.dmMax = 0; run.flungSaid = false;
  BX.peak = 0; BX.slow = BX.slowOn; BX.slowDone = false; BX.stage = "start"; BX.noFlame = 0; PUFF.fill(0); RING_ON.fill(0);
  BX.wall = { start: 0, slow: 0, normal: 0 }; BX.sim = { start: 0, slow: 0, normal: 0 };
  for (const cl of COLLARS) { cl.w = 0; cl.ph = 0; }
  S.marks = []; S.outHint = false; mark("lit", B.t, { kind });
  blastStats(); chaseStart(cell); gertieIgnite(); readout(true); S.dirty = true;
}
// the cow launch tube (button and C): the same hand-set charge, for Gertie. Her fate still comes from the look-ahead
const LAUNCH = { dp: 1e6, T: 288 };
function launchTube() {
  if (S.blast) { tell("Reset first: the cow launch tube needs a mine with nothing going on."); return false; }
  const ok = burst(LAUNCH.dp, LAUNCH.T, 0, D.TXT.launch);
  if (ok) S.marks[0].kind = "launch tube";
  return ok;
}
// for tests and frame grabs: a still pocket of air at dp over every roadway, cut-through and face cell from x0 inbye, at
// temperature T, with no gas or dust. Nothing on the page makes one; it is far beyond what the gas in this mine does
function burst(dp, T, x0, say) {
  if (S.blast) return false;
  B.load({ dustInc: SWITCHES.dust, dustLoad: 0 });
  const cells = [];
  for (let c = 0; c < NET.n; c++) { const k = NET.segs[NET.seg[c]].kind; if (k !== "shaftW" && k !== "shaftF" && NET.pos(c)[0] >= (x0 || 0)) cells.push(c); }
  B.pocket(cells, dp, T || 288);
  tell(say || "A pocket of air at " + AU.format(dp / 1000) + " kPa over the section, set by hand: far more than the gas in this mine makes.");
  blastBegin("burst", GPIT);
  return true;
}
// the cell "Light it" lights: the nearest cell to where the look is aimed, or the miner face
const minerFaceCell = (() => { const s = NET.segs.find((g) => g.kind === "face" && node(g.b)[1] === Y_IN && NET.nodes[g.b].kind === "face"); return NET.cellAt(s.id, s.len - 0.01); })();
function lightCell() {
  const L = D.LOOKS[S.look], q = (L && L.light) || lookQ;
  if (!q) return minerFaceCell;
  let best = minerFaceCell, bd = Infinity;
  for (let c = 0; c < NET.n; c++) { const p = NET.pos(c), d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < bd) { bd = d; best = c; } }
  return best;
}
const light = (cell) => ignite(cell === undefined ? lightCell() : cell, "manual");
// advance by wall seconds of real time; frames are redrawn at most every 33 ms. While the explosion runs (from ignition
// until reset) the shift and the gas are held and the explosion solver steps in sim time instead
function shift(now) {
  const wall = run.last ? Math.min(0.1, (now - run.last) / 1000) : 0;
  run.last = now;
  if (!run.paused && wall > 0) {
    const sim = wall * SPEEDS[run.speed];
    if (S.blast) {
      const key = BX.slow ? BX.stage : "normal", d = Math.min(wall * slowRate(), BLAST_DT);
      BX.wall[key] += wall; BX.sim[key] += blastTick(d);        // how much real and explosion time each rate took (tests)
      if (now - run.drawn >= 33) { run.drawn = now; S.dirty = true; }
    }
    else {
      advance(sim);
      place(run.R, wall, sim);
      if (now - run.drawn >= 33) { run.drawn = now; S.dirty = true; }
    }
  }
  if (now - run.read >= 250) { run.read = now; readout(); }
}
// fast-forward the shift without drawing in between (for tests and grabs): returns the tonnes out
function fastForward(secs) {
  advance(secs);
  place(run.R, 0, 0); readout(true); S.dirty = true;
  return run.R.tonnes;
}
place(run.R, 0, 0);

// ---- what the explosion breaks (damage.js): DM.update(B) after every explosion step finds what has passed its threshold
// and moves the loose pieces; here the scene follows it. Broken items are hidden and their pieces drawn where DM has them,
// each piece a cached mesh made from the same parts as the item it came from, moved by its own matrix; the machines, the
// door lid and the skip are moved by their group or item matrices. Nothing is squashed or stretched.
const DMK = {};
for (const it of DM.items) (DMK[it.kind] = DMK[it.kind] || []).push(it);
const broke = (it) => !!(it && it.gone && it.spawned);
// the curtain: whole while it is up and untorn; once a panel tears, the rail and the panels still hanging
function bratticeShow() {
  // while it burns the curtain is the one the explosion was lit with (DM's copy); a switch pressed meanwhile is for the next shift
  const g = GROUPS.brattice.items, up = S.blast ? !!DM.brattice : SWITCHES.brattice, torn = S.blast && DM.brattice && DMK.brattice.some(broke);
  g.curtain.hidden = !up || torn; g.rail.hidden = !(up && torn);
  DMK.brattice.forEach((it, i) => { g["p" + i].hidden = !(up && torn) || broke(it); });
}
function applyDamage() {
  const G = GROUPS;
  for (const it of DMK.stopping) G.stoppings.items["x" + Math.round(it.x)].hidden = broke(it);
  DMK.belt.forEach((it, i) => { G.belt.items["f" + i].hidden = broke(it); G.belt.items["r" + i].hidden = broke(DMK.roller[i]); });
  bratticeShow();
  G.fanF.items.fan.hidden = broke(DMK.fanHousing[0]);
  G.doors.m = mMul(mT(DOOR.hinge[0], DOOR.hinge[1], DOOR.hinge[2]), mRy(-DM.lid.a));
  G.miner.m = mT(DM.mach.miner.s, MINER.home[1], MINER.home[2]);
  G.shuttle.m = mT(DM.mach.shuttle.s, SHUTTLE.home[1], SHUTTLE.home[2]);
  G.drill.m = mT(DM.mach.drill.s, DRILL.home[1], DRILL.home[2]);
  const sk = skipItems.skip;
  sk.m = mT(sk.home[0] + DM.skip.sx, sk.home[1], DM.skip.z0 + DM.skip.dz);
}
// the pieces, made where they were (DM.matrix moves them from there)
const scrapParts = (b) => { const c = b.c0, w = b.dims[0] / 2, h = b.dims[1] / 2, o = [], A = [c[0] - w, c[1], c[2] - h], B2 = [c[0] + w, c[1], c[2] - h], C = [c[0] + w, c[1], c[2] + h], Dd = [c[0] - w, c[1], c[2] + h]; quad(o, A, B2, C, Dd); quad(o, A, Dd, C, B2); return [tris(o, COL.curtain, { mat: "plastic" })]; };
// broken blockwork is drawn darker than the standing wall (its broken faces, and the soot and dust of the blast), so the
// scattered pieces read against the pale stone-dusted floor when the whole section is in view
const BLOCK_COL = "#6f6a62";
const blockParts = (b) => { const c = b.c0, d = b.dims; return [box(c[0] - d[0] / 2, c[0] + d[0] / 2, c[1] - d[1] / 2, c[1] + d[1] / 2, c[2] - d[2] / 2, c[2] + d[2] / 2, BLOCK_COL, { mat: "concrete", bevel: 0.03 })]; };
const PIECES = {
  block: blockParts, scrap: scrapParts,
  belt: (b) => beltCarry(b.dims[0], b.dims[1]), ret: (b) => beltReturn(b.dims[0], b.dims[1]), frame: (b) => beltFrame(b.dims[0], b.dims[1]),
  idler: (b) => idlerParts(b.dims[0]), rroll: (b) => returnRoll(b.dims[0]),
  fanCase: () => fanCase(), fanEvase: () => fanEvase(), fanMotor: () => fanMotor(),
};
function debrisObjects(out) {
  run.debris = 0;
  if (!S.blast) return;
  for (const b of DM.bodies) {
    if (!b.draw) b.draw = { cache: "db" + b.id, rev: b.shape + "|" + b.c0.join(","), parts: () => PIECES[b.shape](b) };
    out.push({ cache: b.draw.cache, rev: b.draw.rev, m: DM.matrix(b), parts: b.draw.parts });
    run.debris++;
  }
}
// what the story says when something big breaks
// e.dp is the most the solver has seen there so far (for a stopping, across it), not the point it gave way: the doors open at
// 5 kPa and the fan goes at 7 kPa, but by the time a frame sees it the collar may be far past that, so the lines say "has reached"
const SAYS_BROKE = { stopping: (e) => "The stopping at " + Math.round(DMK.stopping[e.id].x) + " m gave way, with " + AU.format(e.dp / 1000) + " kPa across it.", doors: (e) => "The explosion doors on the fan shaft lift. The collar has reached " + AU.format(e.dp / 1000) + " kPa.", fanHousing: (e) => "The fan is blown off its plinth. The collar has reached " + AU.format(e.dp / 1000) + " kPa." };
const MARK_KPA = { stopping: "kPaAcross", doors: "kPaPeak", fanHousing: "kPaPeak" };
const MARK_BROKE = { stopping: "first stopping down", doors: "doors open", fanHousing: "fan blown off" };
function damageStep() {
  const t0 = performance.now(), ev = DM.update(B);
  run.dmMs = performance.now() - t0; run.dmMax = Math.max(run.dmMax || 0, run.dmMs);
  for (const e of ev) if (SAYS_BROKE[e.kind]) { tell(SAYS_BROKE[e.kind](e)); const o = {}; o[MARK_KPA[e.kind]] = +(e.dp / 1000).toFixed(1); mark(MARK_BROKE[e.kind], e.t, o); }
  if (DM.lid.flung && !run.flungSaid) { run.flungSaid = true; tell("The explosion door was flung right over onto the fan drift."); mark("door flung over"); }
  applyDamage();
}

// ---- the gas you can see: a tint in the roadway air wherever methane is over 0.5%. Each band of concentration is one cached,
// see-through box (a unit length of roadway, or of shaft), placed and stretched by its matrix over each run of cells in that
// band, so nothing is meshed per frame. Pale blue is lean (under 4.4%), amber is the band that burns (4.4 to 17%), violet is
// too rich to burn (over 17%), and each gets denser through its band.
const GAS_LV = [[0.005, "#86b4dc", 0.07], [0.0125, "#86b4dc", 0.12], [0.025, "#86b4dc", 0.17], [0.044, "#f08a24", 0.28], [0.07, "#f08a24", 0.34], [0.11, "#f08a24", 0.4],
  [0.17, "#8456cc", 0.42], [0.4, "#6a3cc0", 0.55]];
const gasLevel = (v) => { let k = -1; for (let i = 0; i < GAS_LV.length && v >= GAS_LV[i][0]; i++) k = i; return k; };
// ---- the explosion you can see: every cell of every roadway and shaft holds one see-through volume, chosen each frame from
// B's own fields in that cell, in this order: flame (B.flame, coloured by B.T), burnt gas still hot enough to glow (B.burnt
// over 0.3 and B.T over 600 K, dull red to dark as it cools), lifted dust (B.lifted, dark where it is mostly coal, pale where
// it is mostly stone dust), cooled burnt gas (a faint haze), then methane (B.X) as in the gas tint. Each look is one cached
// shape, placed and stretched by its matrix over each run of cells that share it, so nothing is meshed while it runs.
// Orange flame at about 0.55 opacity: every layer blends over the one behind, none adds, so a roadway full of fire stays orange.
const VIS = [];
// [unused, colour, opacity, glow, glow colour]: fire and hot gas are dark in themselves and get their colour from their glow,
// so a flame looks the same from every side instead of catching the lamp on its top like a painted box
const vis = (col, a, em, ec) => VIS.push([0, col, a, em, ec || col]) - 1;
// Flame and hot gas come in tiers of B.T (the colour and glow) times tiers of B.burnt (how opaque): the flame is two cells
// thick with B.burnt rising from 0 to 1 across it, so its leading edge fades in over those cells, and the unburnt cell just
// ahead of a burning one takes a faint glow (EDGE), three cells in all. Lifted dust has no volume: it is drawn as puffs.
const BURNT_A = [0.3, 0.6, 1];                                  // opacity factor for B.burnt under 0.35, under 0.7, above
const burntTier = (b) => (b < 0.35 ? 0 : b < 0.7 ? 1 : 2);
const FLAME_T = [1700, 2100, 2400], FLAME_C = [["#4a1606", "#f24e12", 0.22], ["#521a07", "#ff5a14", 0.26], ["#5a1c08", "#ff6418", 0.29], ["#622008", "#ff701c", 0.32]];
const V_FLAME = FLAME_C.map((L) => BURNT_A.map((f) => vis(L[0], 0.5 * f, L[2] * (0.4 + 0.6 * f), L[1])));
const V_EDGE = vis("#4a1606", 0.1, 0.08, "#f24e12");
const HOT_T = [2400, 2100, 1800, 1500, 1200, 950, 750, 600];
const HOT_C = [["#4e1908", "#ff6418", 0.17], ["#4a1808", "#ff5a14", 0.15], ["#421608", "#f24c12", 0.12], ["#3a1508", "#e03e10", 0.1], ["#33150a", "#c8320e", 0.07],
  ["#2d150c", "#a8280c", 0.04], ["#2a1812", "#8a220c", 0.02], ["#29201d", "#29201d", 0]];
const V_HOT = HOT_C.map((L, k) => [0.6, 1].map((f) => vis(L[0], (0.17 - 0.006 * k) * f, L[2] * f, L[1])));
const V_HAZE = vis(lightTheme ? "#6d655e" : "#4b4541", 0.18, 0);
const NV = VIS.length;
for (const L of GAS_LV) vis(L[1], L[2], lightTheme ? 0 : 0.1);              // the methane bands follow, at NV + band
// the edge of a cloud fades in over two cells, as the flame's leading edge does: the cell next to clear air at a third of its
// band's opacity, the one after at two thirds (GAS_FE[band][0], [1]); inside the cloud each cell keeps its own band
const GAS_FE = GAS_LV.map((L) => [vis(L[1], L[2] / 3, lightTheme ? 0 : 0.033), vis(L[1], L[2] * 2 / 3, lightTheme ? 0 : 0.067)]);
const isGas = (k) => k >= NV && k < NV + GAS_LV.length;
// each look is a sleeve with open ends (top, floor and sides of a unit length of roadway; the wall of a unit length of shaft),
// so two runs side by side, or a run and the next, show no pane between them
const visShape = (k, sh) => () => {
  const L = VIS[k], o = { mat: "matte", bevel: 0, opacity: L[2], emit: [L[4], L[3]] };
  if (sh) return [lathe([[SR - 0.25, 0], [SR - 0.25, 1]], L[1], Object.assign({ c: [0, 0, 0], seg: 20 }, o))];
  const q = [], y0 = -HW + 0.12, y1 = HW - 0.12, z0 = 0.06, z1 = RH - 0.1;
  quad(q, [0, y0, z1], [1, y0, z1], [1, y1, z1], [0, y1, z1]); quad(q, [0, y0, z0], [0, y1, z0], [1, y1, z0], [1, y0, z0]);
  quad(q, [0, y0, z0], [1, y0, z0], [1, y0, z1], [0, y0, z1]); quad(q, [0, y1, z0], [0, y1, z1], [1, y1, z1], [1, y1, z0]);
  return [tris(q, L[1], o)];
};
const VIS_SHAPES = VIS.map((L, k) => [visShape(k, false), visShape(k, true)]);
const GAS_SEGS = NET.segs.map((s) => {
  const A = node(s.a), B = node(s.b), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1;
  const sh = s.kind === "shaftW" || s.kind === "shaftF", trim = s.kind === "xcut" ? [HW, HW] : sh ? [RH, 0] : [0, 0];
  return { s, A, B, sh, u: [-dy / L, dx / L], m: s.c1 - s.c0 + 1, t0: trim[0] / s.len, t1: 1 - trim[1] / s.len };
});
const NY = B.Y.length / NET.n;                                // scalars per cell in B.Y: 4 is lifted coal, 5 lifted stone (kg/kg)
const coalShare = (c) => { const a = B.Y[c * NY + 4], b = B.Y[c * NY + 5]; return a + b > 1e-9 ? a / (a + b) : 0; };
// which look a cell takes while it burns, or -1. Every look comes from the cell's own B.T and B.burnt; the temperature it is
// drawn at moves by at most 30 K from cell to cell and in time, only so neighbouring cells on a tier boundary do not band
const tLook = (c) => B.T[c] + 18 * Math.sin(B.t * 37 + c * 1.71) + 24 * (CH[c * 3] - 0.5);
// the cell is not burning but a neighbour along its segment is: the faint glow just ahead of the flame
const besideFlame = (c) => (c > 0 && NET.seg[c - 1] === NET.seg[c] && B.flame[c - 1]) || (c + 1 < NET.n && NET.seg[c + 1] === NET.seg[c] && B.flame[c + 1]);
function blastLook(c) {
  const T = tLook(c), bt = B.burnt[c];
  if (B.flame[c]) { let k = 0; while (k < FLAME_T.length && T >= FLAME_T[k]) k++; return V_FLAME[k][burntTier(bt)]; }
  if (bt > 0.3 && B.T[c] > HOT_T[HOT_T.length - 1]) { let k = 0; while (k + 1 < HOT_T.length && T < HOT_T[k]) k++; return V_HOT[k][bt < 0.7 ? 0 : 1]; }
  if (bt < 0.3 && besideFlame(c)) return V_EDGE;
  if (bt > 0.3) return V_HAZE;
  const g = gasLevel(B.X[c]);
  return g < 0 ? -1 : NV + g;
}
const gasLv = new Int16Array(NET.n), gasFe = new Int16Array(NET.n);
function gasObjects(out) {
  run.red = 0; run.bvis = 0;
  if (!run.showGas) return;
  if (S.blast) for (let i = 0; i < NET.n; i++) gasLv[i] = blastLook(i);
  else for (let i = 0; i < NET.n; i++) { const g = gasLevel(V.ch4[i]); gasLv[i] = g < 0 ? -1 : NV + g; }
  for (const g of GAS_SEGS) {
    const s = g.s, A = g.A, B = g.B;
    // feather the cloud's edges along the segment (a junction at the segment's end is not an edge: the cloud may go on round it)
    for (let i = s.c0; i <= s.c1; i++) {
      const k = gasLv[i];
      if (!isGas(k)) continue;
      const clear = (j) => j >= s.c0 && j <= s.c1 && gasLv[j] === -1;
      if (clear(i - 1) || clear(i + 1)) gasFe[i] = GAS_FE[k - NV][0];
      else if (clear(i - 2) || clear(i + 2)) gasFe[i] = GAS_FE[k - NV][1];
      else gasFe[i] = k;
    }
    for (let i = s.c0; i <= s.c1; i++) if (isGas(gasLv[i])) gasLv[i] = gasFe[i];
    for (let i = s.c0; i <= s.c1; ) {
      const k = gasLv[i]; let j = i;
      while (j < s.c1 && gasLv[j + 1] === k) j++;
      if (k >= 0 && (j + 1 - s.c0) / g.m > g.t0 && (i - s.c0) / g.m < g.t1) {
        const t0 = Math.max(g.t0, (i - s.c0) / g.m), t1 = Math.min(g.t1, (j + 1 - s.c0) / g.m), o = [0, 1, 2].map((a) => A[a] + (B[a] - A[a]) * t0), d = [0, 1, 2].map((a) => (B[a] - A[a]) * (t1 - t0));
        const m = g.sh ? [1, 0, 0, 0, 1, 0, 0, 0, d[2], o[0], o[1], o[2]] : [d[0], g.u[0], 0, d[1], g.u[1], 0, 0, 0, 1, o[0], o[1], o[2]];
        out.push({ cache: (g.sh ? "visS" : "vis") + k, rev: 0, m, parts: VIS_SHAPES[k][g.sh ? 1 : 0] });
        if (k >= V_FLAME[0][0] && k <= V_FLAME[V_FLAME.length - 1][2]) run.red++;
        if (k < NV) run.bvis++;
      }
      i = j + 1;
    }
  }
}

// ---- what moves inside those volumes, drawn as soft sprites (blended, never added) from the same fields every frame:
// flame tongues in every burning cell, a glow in burnt gas over 1,300 K, and puffs of lifted dust. The glow and the dust
// puffs ride the cell's own air speed B.u through the cell and fade in and out as they wrap, so you see the wind blow.
const CP = new Float32Array(NET.n * 3), CD = new Float32Array(NET.n * 3), CN = new Float32Array(NET.n * 2), CSH = new Uint8Array(NET.n), CH = new Float32Array(NET.n * 3);
for (const g of GAS_SEGS) for (let c = g.s.c0; c <= g.s.c1; c++) {
  const p = NET.pos(c), d = [g.B[0] - g.A[0], g.B[1] - g.A[1], g.B[2] - g.A[2]], l = Math.hypot(d[0], d[1], d[2]);
  for (let a = 0; a < 3; a++) { CP[c * 3 + a] = p[a]; CD[c * 3 + a] = d[a] / l; }
  CN[c * 2] = g.u[0]; CN[c * 2 + 1] = g.u[1]; CSH[c] = g.sh ? 1 : 0;
  for (let a = 0; a < 3; a++) { const x = Math.sin(c * 12.9898 + a * 78.233) * 43758.5453; CH[c * 3 + a] = x - Math.floor(x); }
}
// colour ramps for the sprites, made once (the engine keeps each sprite's colour array until the frame is drawn)
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const ramp = (stops, n) => { const out = []; for (let i = 0; i < n; i++) { const f = (i / (n - 1)) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(f)), t = f - k, a = hexRgb(stops[k]), b = hexRgb(stops[k + 1]); out.push([0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * t)); } return out; };
const RN = 24;
const FLAME_RAMP = ramp(["#d9461a", "#f0621c", "#fb7f26"], RN);                 // 1,200 K to 2,600 K
const GLOW_RAMP = ramp(["#5e2016", "#a3361a", "#d4521c", "#ec6c22"], RN);       // 1,100 K to 2,400 K
const DUST_RAMP = ramp(lightTheme ? ["#8f897e", "#2a2420"] : ["#8a8479", "#231e1b"], RN);   // mostly stone dust (grey) to mostly coal (coal-black)
const rampAt = (R, f) => R[Math.max(0, Math.min(RN - 1, Math.round(f * (RN - 1))))];
const blastSim = () => B.t;
const spr = (p, r, col, a, kind) => { if (a < 0.01) return; run.spr++; E.sprite(p, r, col, a, false, kind); };
// each cell's puffs ride its own wind: PUFF[c] is how far through the cell (in cell lengths) the air in it has moved since it lit,
// added up step by step in blastTick from B.u, so a puff moves on by u dt each step and never jumps when the wind changes
const PUFF = new Float32Array(NET.n);
function advect(dt) { const u = B.u, dx = NET.dx; for (let c = 0; c < NET.n; c++) { let f = PUFF[c] + u[c] * dt / dx; f -= Math.floor(f); PUFF[c] = f; } }
function blastSprites() {
  const t = blastSim(), fl = B.flame, T = B.T, lift = B.lifted, dx = NET.dx;
  for (let c = 0; c < NET.n; c++) {
    const i3 = c * 3, h0 = CH[i3], h1 = CH[i3 + 1], h2 = CH[i3 + 2], sh = CSH[c], dX = CD[i3], dY = CD[i3 + 1];
    // a point in the cell: along it by a, across it by w (or round the shaft), up it by z
    const at = (a, w, z) => sh ? [CP[i3] + w * 1.6, CP[i3 + 1] + (z - 1.6), CP[i3 + 2] + a]
      : [CP[i3] + dX * a + CN[c * 2] * w, CP[i3 + 1] + dY * a + CN[c * 2 + 1] * w, z];
    const bt = B.burnt[c];
    if (fl[c]) {
      // flame tongues, fainter where the cell has only begun to burn (the leading edge)
      const col = rampAt(FLAME_RAMP, (T[c] - 1200) / 1400), a = 0.55 * (0.25 + 0.75 * Math.min(1, bt / 0.7));
      for (let k = 0; k < 3; k++) {
        const j = Math.sin(t * 61 + c * 1.7 + k * 2.3), j2 = Math.sin(t * 47 + c * 0.9 + k * 4.1);
        spr(at((k - 1) * 0.6 + j * 0.25, ((h1 + k * 0.37) % 1 - 0.5) * 3.0 + j2 * 0.3, 0.9 + ((h2 + k * 0.53) % 1) * 0.9), 1.25 + 0.2 * j2, col, a, 2);
      }
    }
    // two puffs a cell, half a cell apart, carried by the cell's wind; each fades in and out as it crosses the cell
    const f = (h0 + PUFF[c]) % 1, f2 = (f + 0.5) % 1, fa = Math.sin(Math.PI * f), fb = Math.sin(Math.PI * f2);
    if (bt > 0.3 && T[c] > 1100) {
      const col = rampAt(GLOW_RAMP, (T[c] - 1100) / 1300), a = 0.5 * Math.min(1, (T[c] - 1100) / 400) * Math.min(1, bt / 0.7);
      spr(at((f - 0.5) * dx, (h1 - 0.5) * 2.4, 1.0 + h2 * 1.2), 1.5 + 0.3 * h2, col, a * fa, 2);
      spr(at((f2 - 0.5) * dx, (0.5 - h2) * 2.4, 1.0 + h1 * 1.2), 1.4 + 0.3 * h1, col, a * fb, 2);
    } else if (lift[c] > 0.005 && !fl[c]) {
      // lifted dust: soft dark puffs, more and denser with B.lifted (kg/m3), coal-dark where it is mostly coal
      const col = rampAt(DUST_RAMP, coalShare(c) / 0.6), a = Math.min(0.6, lift[c] * 3), n = lift[c] > 0.15 ? 3 : lift[c] > 0.05 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const g = (f + k / n) % 1, w = ((h1 + k * 0.41) % 1 - 0.5) * 2.8, z = 0.8 + ((h2 + k * 0.29) % 1) * 1.8;
        spr(at((g - 0.5) * dx, w, z), 1.6 + 0.6 * ((h0 + k * 0.17) % 1), col, a * Math.sin(Math.PI * g), 0);
      }
    }
  }
}
// ---- the pressure front: a thin, faint ring round the roadway (or shaft) wherever the pressure jumps from one cell to the
// next by more than RING_DP, at the biggest jump of its neighbourhood, found every explosion step. Its opacity follows the jump
// (full at 60 kPa) and fades out over 0.1 s of explosion time from when that jump first stood there, so a moving front shows
// as a ring running down the roadway and a jump that stays put (against a stopping) fades. Sized by the gauge behind it.
const RING_DP = 5000, RING_FULL = 60000, RING_AGE = 0.1, RING_N = 6, RING_COL = lightTheme ? "#3a82c2" : "#93c8ec";
const RING_SHAPES = Array.from({ length: RING_N }, (v, k) => [false, true].map((sh) => () => {
  const o = { mat: "matte", bevel: 0, opacity: 0.05 * (k + 1), emit: [RING_COL, lightTheme ? 0 : 0.02 * (k + 1)] }, t = 0.06, w = HW + 0.1, h = RH / 2 + 0.1, a = 0.05;
  if (sh) return [lathe([[SR + 0.05, -a], [SR + 0.15, -a], [SR + 0.15, a], [SR + 0.05, a]], RING_COL, Object.assign({ c: [0, 0, 0], closed: true, seg: 28 }, o))];
  return [box(-a, a, -w, w, h - t, h, RING_COL, o), box(-a, a, -w, w, -h, -h + t, RING_COL, o), box(-a, a, -w, -w + t, -h + t, h - t, RING_COL, o), box(-a, a, w - t, w, -h + t, h - t, RING_COL, o)];
}));
const RING_ON = new Uint8Array(NET.n), RING_T0 = new Float32Array(NET.n), RING_J = new Float32Array(NET.n);   // per interface i | i+1
function ringScan() {
  const p = B.p;
  for (const g of GAS_SEGS) {
    const s = g.s;
    for (let i = s.c0; i < s.c1; i++) {
      const j = Math.abs(p[i + 1] - p[i]);
      const on = !(j < RING_DP || (i > s.c0 && Math.abs(p[i] - p[i - 1]) > j) || (i + 1 < s.c1 && Math.abs(p[i + 2] - p[i + 1]) >= j));
      if (on && !RING_ON[i]) RING_T0[i] = B.t;
      RING_ON[i] = on ? 1 : 0; RING_J[i] = j;
    }
  }
}
function ringObjects(out) {
  const p = B.p, P0p = 101325; let n = 0;
  for (const g of GAS_SEGS) {
    const s = g.s;
    for (let i = s.c0; i < s.c1 && n < 48; i++) {
      if (!RING_ON[i]) continue;
      const age = B.t - RING_T0[i], v = Math.min(1, RING_J[i] / RING_FULL) * (1 - age / RING_AGE), k = Math.round(v * RING_N) - 1;
      if (k < 0) continue;
      const gauge = Math.max(p[i], p[i + 1]) - P0p, sc = 1 + Math.min(0.5, Math.max(0, gauge) / 200000);
      const f = (i + 1 - s.c0) / g.m, o = [0, 1, 2].map((a) => g.A[a] + (g.B[a] - g.A[a]) * f);
      const d = [CD[i * 3], CD[i * 3 + 1]];
      const m = g.sh ? [sc, 0, 0, 0, sc, 0, 0, 0, 1, o[0], o[1], o[2]] : [d[0], g.u[0] * sc, 0, d[1], g.u[1] * sc, 0, 0, 0, sc, o[0], o[1], RH / 2];
      out.push({ cache: "ring" + (g.sh ? "S" : "") + k, rev: 0, m, parts: RING_SHAPES[k][g.sh ? 1 : 0] });
      n++;
    }
  }
  run.rings = n;
}
// ---- out of the collars: a column above each collar, as tall as the wind coming up out of it makes it (0.3 m per m/s,
// at most 110 m), puffs rising up it at that speed: flame where the gas leaving is burning or over 900 K, smoke where it is
// burnt or carries coal dust, pale where it is only air and stone dust. The fan shaft's column waits for the explosion doors.
const COLLARS = [{ s: SHAFT_W, top: TOP + 0.6, w: 0 }, { s: SHAFT_F, top: TOP + 4.3, w: 0, doors: true }];
const SMOKE_RAMP = ramp(lightTheme ? ["#a9a397", "#3a3330"] : ["#bdb7ab", "#2c2724"], RN);
const COL_N = 18;
function collarSprites() {
  const t = blastSim();
  for (const cl of COLLARS) {
    if (cl.w < 3) continue;
    const c = cl.s.c1, n = node(cl.s.b), H = Math.min(110, cl.w * 0.3), str = Math.min(1, cl.w / 60);
    const hot = B.flame[c] || B.T[c] > 900, smoke = Math.max(B.burnt[c], Math.min(1, B.lifted[c] * 4 * coalShare(c) / 0.5));
    for (let k = 0; k < COL_N; k++) {
      const f = (k / COL_N + cl.ph) % 1, z = cl.top + 1 + f * H, r = SR * (1 + 2.4 * f) + H * 0.06;
      const wob = Math.sin(k * 2.7 + t * 9) * (0.6 + f * 3), a = str * Math.sin(Math.PI * Math.min(1, f * 1.3 + 0.12)) * (0.6 - 0.2 * f);
      const col = hot && f < 0.55 ? rampAt(FLAME_RAMP, 0.7 - f) : rampAt(SMOKE_RAMP, smoke);
      spr([n[0] + wob, n[1] + Math.cos(k * 1.9 + t * 7) * (0.5 + f * 2), z], r, col, a, hot && f < 0.55 ? 1 : 0);
    }
  }
}
// collar wind: up out of the shaft is B.u at the top cell (shafts run pit bottom to collar). It builds at once and dies away
// over about half a second, so the column hangs for a moment after the gust
function collarWind(dt) {
  for (const cl of COLLARS) {
    const up = cl.doors && !B.doorsOpen ? 0 : Math.max(0, B.u[cl.s.c1]);
    cl.w = up > cl.w ? up : cl.w * Math.exp(-dt / 0.5);
    cl.ph = ((cl.ph || 0) + cl.w * dt / Math.max(1, Math.min(110, cl.w * 0.3))) % 1;     // the puffs rise at the wind speed
  }
}
function blastObjects(out) {
  run.rings = 0; run.spr = 0;
  if (!S.blast || !run.showGas) return;
  ringObjects(out);
  blastSprites(); collarSprites();
}

// ---- the explosion's own clock, slow motion, the chase camera and the shake
// Slow motion (if the Slow motion switch is on): when it lights, the explosion runs at 1/2 of real time while the flame is
// only creeping (flameFront().speed under 5 m/s: the laminar start, about 0.9 s), then at 1/20 from the moment the front
// first runs faster than that. It lets go once no cell has burnt for 1.5 s of explosion time, or 8 s after it lit, whichever
// comes first, and the explosion runs at the time speed again. B.active is not waited for: the open shafts ring for minutes.
const SLOW_START = 1 / 2, SLOW = 1 / 20, SLOW_FRONT = 5, SLOW_OUT = 1.5, SLOW_T = 8;
const slowRate = () => (BX.slow ? (BX.stage === "start" ? SLOW_START : SLOW) : SPEEDS[run.speed]);
const rateText = () => (BX.slow ? (BX.stage === "start" ? "1/2" : "1/20") : "x" + SPEEDS[run.speed]);
const BX = { slowOn: true, slow: false, slowDone: false, stage: "", noFlame: 0, wall: { start: 0, slow: 0, normal: 0 }, sim: { start: 0, slow: 0, normal: 0 }, flames: 0, uMax: 0, peak: 0, since: 0,
  chase: false, phase: "", q: [0, 0, 0], v: [0, 0, 0], reach: 0, still: 0, out: 0, shake: [0, 0, 0], cell: -1 };
const CHASE = { zoom: 13, zoomTop: 5, az: 238, el: 32, lead: 6 };     // the chase look: close enough that the roadway fills a good part of the frame
function blastStats() {
  let nf = 0, um = 0, pk = BX.peak;
  for (let c = 0; c < NET.n; c++) { if (B.flame[c]) nf++; const a = Math.abs(B.u[c]); if (a > um) um = a; if (B.pMax[c] > pk) pk = B.pMax[c]; }
  BX.flames = nf; BX.uMax = um; BX.peak = pk; BX.since = B.ignT === null ? (S.blastKind === "burst" ? B.t : 0) : B.t - B.ignT;
}
function setSlow(on) {
  BX.slowOn = !!on;
  if (S.blast && !BX.slowDone) BX.slow = BX.slowOn;
  const b = document.querySelector("#slow");
  if (b) b.setAttribute("aria-pressed", String(BX.slowOn));
  readout(true);
}
// where the chase camera looks: the flame front, or the leading edge of the flame it is already on when flameFront() jumps to
// another branch running level with it (the two roadways burn side by side, 40 m apart): the most recently lit burning cell
// within 20 m. A flame that lights again far behind the front is not followed. It looks a few metres ahead of the flame, the way it is going, so you see the dust and the pressure ahead of it.
function chaseCell() {
  const f = B.flameFront();
  if (!f) return -1;
  let c = f.cell;
  if (BX.cell >= 0) {
    const q = BX.q, i3 = c * 3;
    if (Math.hypot(CP[i3] - q[0], CP[i3 + 1] - q[1], CP[i3 + 2] - q[2]) > 20) {
      let best = -1, bt = -1;
      for (let k = 0; k < NET.n; k++) if (B.flame[k] && B.flameAt[k] > bt) { const k3 = k * 3; if (Math.hypot(CP[k3] - q[0], CP[k3 + 1] - q[1], CP[k3 + 2] - q[2]) < 20) { bt = B.flameAt[k]; best = k; } }
      if (best >= 0 && bt > B.t - 0.15) c = best;
      else if (f.s < B.reach - 2) return -1;      // a relight behind the front (hot gas lighting again): stay where it is
    }
  }
  return c;
}
function chaseStart(cell) {
  BX.chase = true; BX.phase = "flame"; BX.reach = 0; BX.still = 0; BX.out = 0; BX.cell = -1; BX.v[0] = BX.v[1] = BX.v[2] = 0;
  BX.q[0] = CP[cell * 3]; BX.q[1] = CP[cell * 3 + 1]; BX.q[2] = CSH[cell] ? CP[cell * 3 + 2] : 1.2;
  const g = E.goal, turns = Math.round((g.az - CHASE.az) / 360) * 360;
  g.az = CHASE.az + turns; g.el = CHASE.el; g.zoom = CHASE.zoom; E.shadowBox = null;
  lookQ = BX.q; followKey[0] = NaN; S.look = "chase";
  for (const b of document.querySelectorAll("[data-look]")) b.setAttribute("aria-pressed", "false");
  kick();
}
// any drag, zoom or look button hands the camera back to the person until the next explosion; it stays on what it was looking at
function chaseStop() {
  if (!BX.chase) return;
  BX.chase = false; BX.phase = "";
  if (lookQ === BX.q) lookQ = BX.q.slice();
}
function chaseStep(dt) {
  const gw = gertieView();
  if (gw && gertieChase(gw)) return;
  if (BX.phase === "gertie" || !BX.chase) return;          // done with her: the camera stays where it was on her
  // the flame has stopped: it has gone out for a moment, or it got no further for 0.4 s once it was running. Then pull back
  // to the whole section to watch the pressure leave by the shafts
  BX.out = BX.flames ? 0 : BX.out + dt;
  if (B.reach > BX.reach + 0.5) { BX.reach = B.reach; BX.still = 0; } else BX.still += dt;
  if ((BX.out > 0.15 && B.reach > 4) || (BX.still > 0.4 && B.reach > 10)) { BX.chase = false; BX.phase = "pull"; look("section", true); return; }
  const c = chaseCell();
  BX.held = c < 0;
  if (c < 0) return;
  BX.cell = c;
  const i3 = c * 3, sh = CSH[c], to = [CP[i3], CP[i3 + 1], sh ? CP[i3 + 2] : 1.2];
  // near the top of a shaft it looks out over the collar instead, a little further back, to see what comes out
  if (sh && to[2] > TOP - 25) { to[2] = TOP + 14; if (E.goal.zoom > CHASE.zoomTop) { E.goal.zoom = CHASE.zoomTop; kick(); } }
  // the way the flame is going, smoothed, and a few metres ahead of it that way
  const k = Math.min(1, dt / 0.05);
  for (let a = 0; a < 3; a++) BX.v[a] += ((to[a] - BX.q[a]) / Math.max(dt, 1e-4) - BX.v[a]) * k;
  const sp = Math.hypot(BX.v[0], BX.v[1], BX.v[2]), lead = sp > 20 ? CHASE.lead / sp : 0;
  for (let a = 0; a < 3; a++) BX.q[a] = to[a] + BX.v[a] * lead;
  followKey[0] = NaN;
}
// one step of the explosion: dt of explosion time, then the numbers, slow motion and the chase follow it
function blastTick(dt) {
  if (!S.blast) return 0;
  // Gertie's look-ahead, a slice a frame; until it answers the explosion on screen stays behind the clone (at every rate), so
  // her fate is always known before the live solver gets there
  if (dt > 0 && GZ.job && !GZ.fate && !GZ.job.none) {
    const J = GZ.job;
    if (!J.done) {
      const t0 = performance.now();
      J.run(GZ.frozen ? GT.sliceFrozen : GZ.capped || J.arrived ? GT.sliceHeld : GT.slice);
      const ms = performance.now() - t0;
      GZ.ms = J.info.ms; GZ.msFrames++; GZ.sliceMax = Math.max(GZ.sliceMax, ms);
    }
    if (J.done) {
      GZ.frozen = false; GZ.capped = false;
      gertieAct();
      // known but not yet acted on: the explosion on screen goes no further this frame than the moment she acts
      if (!GZ.fate && J.fate) { const at = gertieActAt(); if (B.t < at) dt = Math.min(dt, at - B.t); }
    } else {
      // behind the copy by her run to the door, and never past the moment the copy's wind first lifts her (she must not miss it)
      const I = J.info, cap = Math.min(J.C.t - GT.margin, I.tLift === null ? Infinity : I.tLift - 1e-3);
      const want = dt; dt = Math.min(dt, Math.max(0, cap - B.t)); GZ.capped = dt < want; GZ.frozen = dt === 0; if (GZ.frozen) GZ.held++;
    }
  }
  // while she rides the shaft's wind (or flies, or runs) the solver is stepped in pieces of at most 10 ms, so she feels the wind as
  // it changes at any time speed (one 0.1 s step at x10 and x100 would hand her a single snapshot of it)
  // (only while the wind can move her: off the floor, or the shaft's wind over 80% of what lifts her, or the collar jet
  // still blowing under her in the air; once she lies at rest the frames go back to whole steps)
  // (looked at again every piece: she can start her run or her ride part way through a frame, once the front reaches pit bottom)
  const live = () => GZ.mode === "dash" || (GZ.mode === "ride" && (GZ.g.z > 0 || Math.abs(B.u[SHAFT_W.c0]) > 0.8 * hoverSpeed(B.rho[SHAFT_W.c0]))) || (GZ.mode === "air" && B.u[SHAFT_W.c1] > 5);
  let gms = 0;
  for (let left = dt; left > 1e-9; ) {
    const h = Math.min(live() ? 0.01 : left, left); left -= h;
    B.step(h);
    const t0 = performance.now(); gertieBlast(h); gms += performance.now() - t0;
  }
  // the wreck follows once a frame (damage.js steps its pieces on to B.t itself; the stoppings break inside the solver)
  if (dt > 0) { damageStep(); run.gMs = gms; run.gMax = Math.max(run.gMax || 0, gms); }
  blastStats(); collarWind(dt); chaseStep(dt);
  if (dt > 0) { advect(dt); ringScan(); }
  BX.noFlame = BX.flames ? 0 : BX.noFlame + dt;
  if (BX.stage === "start") { const f = B.flameFront(); if (f && f.speed > SLOW_FRONT) { BX.stage = "slow"; if (BX.slow) mark("slow motion 1/20"); } }
  if (BX.slow && (BX.noFlame >= SLOW_OUT || BX.since >= SLOW_T)) { BX.slow = false; BX.slowDone = true; mark("slow motion over"); }
  if (dt > 0) blastMarks();
  return dt;
}
// the marks that come from the solver's own fields and Gertie's state, looked at once a step
// "flame out" once no cell has burnt for FLAME_OUT_HOLD s of explosion time: a dying dust flame flickers, single cells relighting
// with gaps of up to about 0.15 s (0.2 s and more in coarse steps), so a shorter hold calls it early; its t is when the last
// flame went out, its real time when that was confirmed
const FLAME_OUT_HOLD = 1;
function blastMarks() {
  if (B.flameAt[GPIT] >= 0) mark("flame at pit bottom", B.flameAt[GPIT]);
  if (B.flameAt[SHAFT_W.c0] >= 0) mark("flame at the winding shaft", B.flameAt[SHAFT_W.c0]);
  if (B.flameAt[SHAFT_F.c0] >= 0) mark("flame at the fan shaft", B.flameAt[SHAFT_F.c0]);
  if (B.ignT !== null && BX.noFlame >= FLAME_OUT_HOLD && !S.marks.some((m) => m.what === "flame out")) {
    mark("flame out", B.t - BX.noFlame);
    // the story line is Gertie's while she is still doing something; the hint goes in the readout's shift line instead
    S.outHint = true;
  }
  if (GZ.tArr !== null) mark("pressure front at pit bottom", GZ.tArr);
  if (BX.phase === "pull") mark("camera pulls back");
}
// run the explosion on by secs of its own time without drawing (tests and grabs): in steps of h, as the frames would
function blastFF(secs, h) {
  // secs of explosion time in steps of h; while Gertie's look-ahead holds the clock a step may move it less, so run until it has moved secs
  const st = h || 0.01, end = B.t + secs;
  for (let guard = 0; S.blast && B.t < end - 1e-9 && guard < 1e6; guard++) blastTick(Math.min(st, end - B.t));
  readout(true); S.dirty = true;
}
// the gauge pressure near what the camera is looking at shakes the view a little: up to 4 px at 120 kPa within 30 m
const SHAKE_PX = 4, SHAKE_P = 120000;
function shake() {
  const v = E.view, s = BX.shake;
  if (v.off) for (let a = 0; a < 3; a++) v.off[a] -= s[a];
  s[0] = s[1] = s[2] = 0;
  // still while the explosion on screen is stopped for Gertie's look-ahead (a shaking still frame reads as a stall)
  if (!S.blast || !v.off || GZ.frozen) return;
  const q = lookQ || D.PIVOT; let dp = 0;
  for (let c = 0; c < NET.n; c++) { const i3 = c * 3; if (Math.abs(CP[i3] - q[0]) < 30 && Math.abs(CP[i3 + 1] - q[1]) < 30 && Math.abs(CP[i3 + 2] - q[2]) < 30) { const d = Math.abs(B.p[c] - 101325); if (d > dp) dp = d; } }
  if (dp < 2000) return;
  const px = SHAKE_PX * Math.min(1, dp / SHAKE_P), m = px / (P0.scale * v.zoom * UNIT), a = v.az * RAD, e = v.el * RAD;
  const r = [Math.sin(a), -Math.cos(a), 0], up = [-Math.cos(a) * Math.sin(e), -Math.sin(a) * Math.sin(e), Math.cos(e)];
  const jx = (Math.random() * 2 - 1) * m, jy = (Math.random() * 2 - 1) * m;
  for (let k = 0; k < 3; k++) { s[k] = r[k] * jx + up[k] * jy; v.off[k] += s[k]; }
  run.shook = px;
}

// ===================== state, drawing =====================
const STATIC = [{ cache: "rock", rev: 0, parts: rockParts }, { cache: "roof", rev: 0, parts: roofParts }, { cache: "shafts", rev: 0, parts: shaftParts }];
function draw() {
  shake();
  const objs = STATIC.slice();
  groupObjects(objs);
  const zs = skipItems.skip.m ? skipItems.skip.m[11] : SKIP.z, zc = skipItems.cw.m ? skipItems.cw.m[11] : CW.z;
  ropeObjects(objs, zs, zc);
  coalObjects(objs);
  debrisObjects(objs);
  gertieObjects(objs);
  gasObjects(objs);
  blastObjects(objs);
  sceneG.innerHTML = E.render(objs);
}

// ===================== the camera: looks, and zoom past the engine's own limit (the section is long and the machines small) =====================
const pivotScreen = E.project(D.PIVOT);
let lookQ = null;
// the pan that puts world point q in the middle of the stage, for the view the camera is heading to
function offFor(q) {
  const g = E.goal, a = g.az * RAD, e = g.el * RAD, sA = Math.sin(a), cA = Math.cos(a), sE = Math.sin(e), cE = Math.cos(e), kk = P0.scale * g.zoom * UNIT;
  const pc = [D.W / 2 + (pivotScreen[0] - D.W / 2) * g.zoom, D.H / 2 + (pivotScreen[1] - D.H / 2) * g.zoom], dx = D.W / 2 - pc[0], dy = D.H / 2 - pc[1];
  const r = [sA, -cA, 0], u = [-cA * sE, -sA * sE, cE], ar = dx / kk, au = -dy / kk;
  return [q[0] - D.PIVOT[0] - (ar * r[0] + au * u[0]), q[1] - D.PIVOT[1] - (ar * r[1] + au * u[1]), q[2] - D.PIVOT[2] - (ar * r[2] + au * u[2])];
}
// The engine has no public "the goal moved" call and stops its own zoom at 3.2, so this page leans on three of its internals
// (mk2/engine.mjs is shared by every figure and is left alone):
//  1. E.home() sets the goal to the home view and starts the engine's private idle loop, which steps the view towards the goal
//     and redraws until it gets there. kick() calls it and puts the goal straight back, so the loop heads for our goal instead.
//  2. The engine's own pinch handler is a pointermove listener on window that clamps the zoom to 3.2. Ours is added after it on
//     the same target, so it runs second and wins; tick() also re-asserts the pinch zoom every frame in case that order changes.
//  3. The engine keeps buttons and the tool strip out of dragging and double click (its noDrag); the page applies the same rule.
const NO_DRAG = "button,input,a,select,.mk-tools,[data-nodrag]";
const noDrag = (t) => !!(t && t.closest && t.closest(NO_DRAG));
function kick() {
  const g = E.goal, keep = { az: g.az, el: g.el, zoom: g.zoom, off: g.off, offK: g.offK };
  E.home();
  g.az = keep.az; g.el = keep.el; g.zoom = keep.zoom; g.off = keep.off; g.offK = keep.offK;
}
// keep the look's target in the middle while the view turns or zooms: recomputed only when what it depends on changes,
// written into the one goal.off array, and run from tick() alone
const followKey = [NaN, NaN, NaN, null];
function follow() {
  const g = E.goal;
  E.aoRadius = AO0 / Math.max(1, E.view.zoom);
  if (!lookQ) return;
  if (followKey[0] === g.az && followKey[1] === g.el && followKey[2] === g.zoom && followKey[3] === lookQ) return;
  followKey[0] = g.az; followKey[1] = g.el; followKey[2] = g.zoom; followKey[3] = lookQ;
  const o = offFor(lookQ);
  if (!g.off) g.off = [0, 0, 0];
  g.off[0] = o[0]; g.off[1] = o[1]; g.off[2] = o[2]; g.offK = 0.2;
  kick();
}
// any look (a button, home, double click, __fig.look, reset) hands the camera back: the chase's own pull back has already
// stopped the chase before it calls this
function look(name, quiet) {
  const L = D.LOOKS[name]; if (!L) return;
  chaseStop();
  S.look = name;
  const az0 = E.goal.az, turns = Math.round((az0 - P0.az) / 360) * 360;
  E.goal.az = (L.az ?? P0.az) + turns; E.goal.el = L.el ?? P0.el; E.goal.zoom = L.zoom;
  lookQ = L.q; followKey[0] = NaN;
  if (!L.q) { if (!E.goal.off) E.goal.off = [0, 0, 0]; E.goal.off[0] = E.goal.off[1] = E.goal.off[2] = 0; }
  // a tight shadow box round what you are looking at: sharper shadows, and the 200 m shafts stop throwing theirs across it
  E.shadowBox = L.q ? [L.q[0] - 45, L.q[1] - 45, L.q[2] - 15, L.q[0] + 45, L.q[1] + 45, L.q[2] + 30] : null;
  kick();
  for (const b of document.querySelectorAll("[data-look]")) b.setAttribute("aria-pressed", String(b.dataset.look === name));
  if (!quiet) tell(D.TXT[name]);
}
const zoomBy = (f) => { chaseStop(); E.goal.zoom = clamp(E.goal.zoom * f, 0.6, D.ZMAX); kick(); };
// take over the zoom buttons, ctrl-wheel and pinch so they reach D.ZMAX (see the note above)
for (const [key, f] of [["zin", 1.25], ["zout", 0.8]]) { const b = stage.querySelector('[data-mk="' + key + '"]'); if (b) b.addEventListener("click", (ev) => { ev.stopImmediatePropagation(); zoomBy(f); }, true); }
stage.addEventListener("wheel", (ev) => { if (!ev.ctrlKey && !ev.metaKey && !document.fullscreenElement) return; ev.preventDefault(); ev.stopPropagation(); zoomBy(Math.exp(-ev.deltaY * 0.004)); }, { capture: true, passive: false });
const pts = new Map(); let pinch = 0, pinchZ = 1, pinchGoal = 0;
stage.addEventListener("pointerdown", (ev) => {
  if (noDrag(ev.target) || (ev.pointerType === "mouse" && ev.button !== 0)) return;
  chaseStop();
  pts.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (pts.size === 2) { const v = Array.from(pts.values()); pinch = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); pinchZ = E.goal.zoom; }
});
window.addEventListener("pointermove", (ev) => {
  if (!pts.has(ev.pointerId)) return; pts.set(ev.pointerId, [ev.clientX, ev.clientY]);
  if (pts.size === 2 && pinch > 0) { const v = Array.from(pts.values()), d = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); pinchGoal = clamp(pinchZ * (d / pinch), 0.6, D.ZMAX); E.goal.zoom = pinchGoal; }
});
const ptrUp = (ev) => { pts.delete(ev.pointerId); if (pts.size < 2) { pinch = 0; pinchGoal = 0; } };
window.addEventListener("pointerup", ptrUp); window.addEventListener("pointercancel", ptrUp);
// double click goes back to the whole section, as the engine's does, and through the same path as the home button
stage.addEventListener("dblclick", (ev) => { if (noDrag(ev.target)) return; chaseStop(); look("section", true); });
const homeBtn = stage.querySelector('[data-mk="home"]');
if (homeBtn) homeBtn.addEventListener("click", () => { chaseStop(); look("section", true); });
for (const b of document.querySelectorAll("[data-look]")) b.addEventListener("click", () => { chaseStop(); look(b.dataset.look); });

function reset() {
  resetGroups(); placeSkip(); syncSw();
  OPS.reset(); V.resetGas(); B.reset(); DM.reset(); S.blast = false; S.blastKind = null; gertieReset(); syncSw();
  chaseStop(); shake(); BX.slow = false; BX.slowDone = false; BX.stage = ""; BX.noFlame = 0; PUFF.fill(0); RING_ON.fill(0); BX.peak = 0; BX.since = 0; BX.flames = 0; BX.uMax = 0; BX.phase = ""; for (const cl of COLLARS) cl.w = 0;
  run.R = OPS.step(0, SWITCHES, gasAt, dustAt); run.drum = 0; run.rig = 0; place(run.R, 0, 0); readout(true);
  S.t = 0; S.marks = []; S.outHint = false; S.dirty = true; look("section", true); tell(D.TXT.start);
}
function tick(now) {
  if (pinchGoal && E.goal.zoom !== pinchGoal) E.goal.zoom = pinchGoal;
  follow();
  shift(now);
  if (S.dirty) { S.dirty = false; draw(); }
  requestAnimationFrame(tick);
}
window.__fig = {
  E, D, S, NET, parts: GROUPS, look, draw, mT, mMul, mRy, mRz,
  set: (o) => { chaseStop(); if (o.look) look(o.look, true); if (o.az !== undefined) E.goal.az = o.az; if (o.el !== undefined) E.goal.el = o.el; if (o.zoom !== undefined) E.goal.zoom = clamp(o.zoom, 0.6, D.ZMAX); if (o.at) lookQ = o.at; followKey[0] = NaN; kick(); S.dirty = true; },
  reset, marks: () => S.marks.slice().sort((a, b) => a.t - b.t),
  OPS, SW: SWITCHES, ops: () => run.R, ff: fastForward, speed: () => SPEEDS[run.speed], setSpeed,
  V, setSw, pocket: hitPocket, sensor: () => sensorAt(run.R.miner.cell), gasLevel, showGas: (on) => { run.showGas = !!on; S.dirty = true; },
  pause: (on) => { run.paused = !!on; run.last = 0; },
  B, light, lightCell, advance, flameDrawn: () => run.red || 0, DM, debrisDrawn: () => run.debris || 0, dmMs: () => ({ last: run.dmMs || 0, max: run.dmMax || 0 }),
  blastFF, setSlow, burst, launchTube, GZ, GT, gertieFlee, gertie: () => ({ fled: GZ.fled, relit: GZ.relit, known: !!(GZ.job && GZ.job.done && GZ.job.fate), uPit: B.u[GPIT], uBot: B.u[SHAFT_W.c0], mode: GZ.mode, fate: GZ.fate, info: GZ.info, tArr: GZ.tArr, hat: GZ.hat, z: GZ.g ? GZ.g.z : 0, zMax: GZ.g ? GZ.g.zMax : 0, vOut: GZ.vOut, landV: GZ.landV, p: gertieM().slice(9), down: GZ.down, ms: GZ.ms, sliceMax: GZ.sliceMax, held: GZ.held, frames: GZ.msFrames, inAt: GZ.inAt, pace: GZ.v, downMax: GZ.downMax, liveZMax: GZ.g ? GZ.g.zMax : 0, mismatch: GZ.mismatch, text: gertieText(), gMs: run.gMs || 0, gMax: run.gMax || 0, pending: !!(GZ.job && !GZ.fate && !GZ.job.none) }),
  rings: () => run.rings || 0, drawnB: () => ({ flame: run.red || 0, vis: run.bvis || 0, rings: run.rings || 0, sprites: run.spr || 0 }),
  blast: () => ({ slow: BX.slow, stage: BX.stage, rate: slowRate(), noFlame: BX.noFlame, wall: Object.assign({}, BX.wall), sim: Object.assign({}, BX.sim), slowOn: BX.slowOn, slowDone: BX.slowDone, chase: BX.chase, phase: BX.phase, q: BX.q.slice(), cell: BX.cell, held: !!BX.held, flames: BX.flames, uMax: BX.uMax, peak: BX.peak, since: BX.since, collars: COLLARS.map((c) => c.w), shook: run.shook || 0 }),
};
tell(D.TXT.start);
syncSw();
setSpeed(0);
requestAnimationFrame(tick);
`;

const CSS = `.mk-page{width:min(1280px,100% - 28px)}
.mk-stage{background:linear-gradient(180deg,#1b2029 0%,#171a20 45%,#111215 100%)}
body[data-theme=light] .mk-stage{background:linear-gradient(180deg,#cfd6de 0%,#dcdcd8 45%,#d2cfc8 100%)}
.ctl button small{display:block;opacity:.62;font-size:10px;margin-top:2px}
#speed{min-width:72px;font-variant-numeric:tabular-nums}
.ctl .slide .mark{left:80%}
.card{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:2px 22px;margin:4px 0 0;padding:10px 12px;border-radius:10px;background:var(--mk-panel-hi);border:1px solid var(--mk-line);font:500 11.5px/1.35 var(--anatomy-mono)}
.card div{display:flex;gap:8px;justify-content:space-between;padding:2px 0;border-bottom:1px dashed var(--mk-line)}.card dt{opacity:.62;text-transform:uppercase;letter-spacing:.05em;font-size:10px;white-space:nowrap}.card dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.ctl .shift{flex:1;min-width:0;font-size:12.5px;line-height:1.45;opacity:.85}
@media (max-width:560px){.mk-read{font-size:10px;padding:4px 9px}.mk-story{top:34px;bottom:auto}.card{font-size:10px}}`;

const stage = stageHtml({
  W, H, fig: "Fig 38", title: "Coal mine", xray: false,
  label: "A cutaway of an underground coal mine 200 metres down. Two roadways 400 metres long run side by side through the coal seam, joined by cut-throughs, with the rock above them cut away and the layers of rock showing in the wall behind. A continuous miner and a shuttle car work one face and a drill rig the other; a belt conveyor runs back to the winding shaft, where a skip carries the coal up to a headframe on the surface. The second shaft has the main fan and its explosion door on top.",
  keysHelp: "Coal mine: drag to turn it, pinch or ctrl-scroll to zoom, double click to go back to the whole section. The Look at buttons take you to the faces, pit bottom or the surface. T changes the time speed: x1, x10, x100. The switches: F the fan (full, half, off), B the brattice, M the methane monitor (working, sensor covered, bypassed), G gas drainage, E the explosive, P hits a gas pocket, S cuts into sandstone, D damages a flameproof enclosure, L lights it (where you are looking, or the miner face), C fires the cow launch tube (a hand-set charge of air at 1,000 kPa over the whole section, far beyond anything this mine makes, so Gertie can fly), O switches the slow motion off and on (an explosion runs at 1/2 of real time while the flame is still creeping, then at 1/20 until nothing has burnt for 1.5 s of its own time, or 8 s after it lit), R resets the mine for a new shift; the fan and stone dust sliders take the arrow keys.",
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Coal mine controls">
  <div class="ctl-row wide"><span class="ctl-label">Look at</span><button type="button" data-look="section" aria-pressed="true">The section<small>all 400 m</small></button><button type="button" data-look="faces" aria-pressed="false">The faces<small>miner and blast face</small></button><button type="button" data-look="pit" aria-pressed="false">Pit bottom<small>belt, skip, refuge</small></button><button type="button" data-look="surface" aria-pressed="false">On top<small>headframe and fan</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Shift</span><button type="button" id="speed" aria-label="Time speed x1, T to change">x1<small>time speed (T)</small></button><button type="button" id="slow" aria-pressed="true" title="Slow motion when it lights (O)">Slow motion<small>when it lights · O</small></button><button type="button" id="reset" title="A fresh mine and a new shift, with the switches as they are (R)">Reset<small>new shift · R</small></button><span id="shift" class="shift" aria-live="off"></span></div>
  <dl class="card" id="card" aria-live="off"></dl>
  <div class="ctl-row"><span class="ctl-label">Main fan</span><div class="slide"><input id="fan" type="range" min="0" max="100" step="5" value="100" aria-label="Main fan speed, F steps full, half, off"></div><output id="fan-out">100%</output></div>
  <div class="ctl-row"><span class="ctl-label">Brattice</span><button type="button" data-sw="brattice" data-v="true" aria-pressed="true" title="Curtain up (B)">Up<small>air to the faces</small></button><button type="button" data-sw="brattice" data-v="false" aria-pressed="false" title="Curtain down (B)">Down<small>B</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Methane monitor</span><button type="button" data-sw="monitor" data-v="ok" aria-pressed="true" title="Working (M)">Working<small>trips at 1.25%, our setting</small></button><button type="button" data-sw="monitor" data-v="covered" aria-pressed="false" title="Sensor covered (M)">Sensor covered</button><button type="button" data-sw="monitor" data-v="bypassed" aria-pressed="false" title="Bypassed (M)">Bypassed<small>M</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Gas drainage</span><button type="button" data-sw="drainage" data-v="true" aria-pressed="true" title="Drainage on (G)">On</button><button type="button" data-sw="drainage" data-v="false" aria-pressed="false" title="Drainage off (G)">Off<small>G</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Stone dust outbye</span><div class="slide"><input id="dust-out" type="range" min="0" max="100" step="5" value="85" aria-label="Stone dust from the shafts to 200 m, incombustible share; 80% is the line"><span class="mark" data-label="80%"></span></div><output id="dust-out-out">85%</output></div>
  <div class="ctl-row"><span class="ctl-label">Stone dust inbye</span><div class="slide"><input id="dust-in" type="range" min="0" max="100" step="5" value="85" aria-label="Stone dust from 200 m to the faces, incombustible share; 80% is the line"><span class="mark" data-label="80%"></span></div><output id="dust-in-out">85%</output></div>
  <div class="ctl-row"><span class="ctl-label">Explosive</span><button type="button" data-sw="explosive" data-v="P5" aria-pressed="true" title="Permitted explosive (E)">P5 permitted</button><button type="button" data-sw="explosive" data-v="quarry" aria-pressed="false" title="Quarry explosive (E)">Quarry<small>E</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Hazards</span><button type="button" id="pocket" title="The miner cuts into a pocket of gas (P)">Hit a gas pocket<small>200 m³ · P</small></button><button type="button" data-sw="sandstone" aria-pressed="false" title="Cut into sandstone (S)">Sandstone<small>picks on rock · S</small></button><button type="button" data-sw="enclosure" aria-pressed="false" title="A damaged flameproof enclosure on the miner (D)">Damaged enclosure<small>flamepath open · D</small></button><button type="button" id="light" title="Light whatever is where you are looking, or at the miner face (L)">Light it<small>L</small></button><button type="button" id="launch" title="Cow launch tube: a hand-set charge far beyond anything this mine makes (C)">Cow launch tube<small>1,000 kPa by hand · C</small></button></div>
</div>`;

const foot = footHtml({
  theme, slug: "coal-mine",
  real: "coal at about 1.35 t per cubic metre in the seam (USGS uses 1.32 for bituminous coal), so a 1 m cut is about 23 t; continuous miners cut and load at up to about 40 t/min (Mining Monthly); the size of the roadways, 5.2 m wide and 3.3 m high, in the range of Australian development roadways (about 4.8 to 5.4 m wide and about 3 m high: Mining Monthly); the layout of a development section, with headings joined by cut-throughs, stoppings in all but the last, and a curtain to carry air to the face; a downcast shaft that winds the coal and an upcast shaft with the main fan, its evasé and explosion doors; the coal's path from continuous miner to shuttle car to feeder-breaker to belt to skip; roof bolts and mesh; a refuge chamber near pit bottom; methane burning between about 4.4% and 17% in air (IEC 60079-20-1 data, NSW TestSafe); 1.25% methane in the general body of air as a hazardous zone (NSW), which is where our monitor trips; stone dust at 80% incombustible or more not carrying a flame (NIOSH); methane-air burning at 0.37 m/s before turbulence speeds it up, giving 50.0 MJ for every kilogram burnt, and lighting by itself at 600 °C (IEC 60079-20-1); the permitted explosive not lighting gas, which is what it is tested for; a methane zone alone carrying flame about 65 m at about 100 kPa (NIOSH; ours carries it 58 m at 69 kPa); a dry-stacked solid concrete block stopping destroyed at about 52 kPa (NIOSH RI 9676), which is where ours give way (applied as the instant peak across them); Gertie's 680 kg, a mature Holstein (Oklahoma State University)",
  made: "the shift's numbers: the miner cutting at 20 t/min and bolting 6 minutes a metre, 12 t shuttle and skip loads, a 3 m/s belt, 10 m/s winding, the blast face's 30-minute cycle and 1.5 m pull; the mine itself: its depth, length and layout, and the rock it is in; every machine's shape and size, drawn from no particular make; the bolts, drawn far sparser than real; the coal and rock cut away so you can see in; the air: the fan's curve, the roadways' friction, the stoppings' leaks, and the curtain sending 30% of the cut-through's air to each face; the gas: 0.02 m³/s off each face all the time, 0.9 m³ for every tonne cut, gas drainage taking 70% of that, 20 m³ off the blast face after each shot, a little off every metre of rib, a 200 m³ pocket blowing out at 4 m³/s, the air mixing evenly across each roadway, and the monitor letting the miner go again below 1.0%. The gas numbers are not from any real seam: they are set so the monitor holds with everything switched on and trips again and again with the drainage off; the monitor's 60 s hold after a trip; the explosion: the turbulent flame speed (0.37 m/s plus 0.2 times the wind, at most 100 times faster), coal dust burning at 0.2 m/s before that, 0.3 kg of dust on every square metre of roadway lifted once the wind's dynamic pressure passes 500 Pa (the layer lifting as 20 m of air blows over it), coal dust burning only above 50 g/m³, 32 MJ/kg from coal's combustible part and 2.4 kg of oxygen with each kilogram, only 70% of the heat counted (so methane burns at its real 2,230 K in a gas model that would otherwise run 800 K hot), the walls taking heat at 100 W/m² K, each stretch's own stone dust deciding whether dust burns there, and the shafts lined, with no dust of their own. These numbers are set so a methane zone alone carries flame about 65 m and dust under 80% carries it the length of the mine; what breaks: the curtain tearing at 1 kPa of wind pressure, the belt thrown at 10 kPa and its rollers at 3 kPa once it has gone, the machines' masses (60 t, 25 t, 20 t) and drag, the door lid's 4.7 t, the fan blown off at 7 kPa (chosen after seeing runs), the skip's 10 t, and every piece's mass and drag; Gertie's drag (Cd x A 1.6 m²), when the flame counts as at her, when she is knocked over (a push past a third of her weight), the 20 m/s that takes her hat, the 6.7 m/s surface breeze, and the 2.4 m canopy from Fig 37 (Cd 0.8); her pace to the refuge chamber, made up: she is a supercow and runs as fast as she must to get in before the flame, up to 60 m/s, and a flame lit again after her fate is known sending her there if it comes within 60 m of pit bottom",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Coal mine", fig: "Fig 38", hint: "Drag to turn it, zoom in to see the machines", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "An underground coal section 200 m down: two roadways 400 m long, a continuous miner at one face and a blast face at the other, the belt that carries the coal back to the shaft, and the fan that pulls air through it all. Every safety control is a switch. Turn enough of them off and the methane builds until something lights it: the pressure wave and the flame are worked out along every roadway and shaft, the coal dust carries the flame or the stone dust stops it, and what breaks follows the pressure. Gertie waits at the bottom of the winding shaft, and the solver decides what happens to her.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
