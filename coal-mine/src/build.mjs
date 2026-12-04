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

const TXT = {
  start: "A development section 200 m underground. Fresh air goes down the winding shaft and along the intake to the faces, then back along the return and up the fan shaft.",
  section: "The whole section: two roadways 400 m long, 40 m apart, joined by cut-throughs every 100 m. All but the last are closed with stoppings, so the air has to reach the faces before it can cross over.",
  faces: "The faces. The continuous miner cuts the intake heading and loads the shuttle car; the return heading is drilled and blasted. The curtain off the last cut-through turns some of the air up to the miner.",
  pit: "Pit bottom. The belt tips into the skip, which winds the coal 200 m up the winding shaft. The refuge chamber sits in a cuddy beside the belt.",
  surface: "On top: the headframe and winder over the winding shaft, and the main fan drawing air up the fan shaft and out through the evasé. The lid on the fan shaft is the explosion door.",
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
  out.push(box(8.2, 8.3, -0.5, 0.5, 0.3, 2.1, COL.orangeD, { mat: "paint" }), box(8.3, 8.36, 0.25, 0.4, 1.1, 1.25, COL.steelD));
  for (let i = 0; i < 4; i++) out.push(cyl(-0.15, -0.9 + i * 0.6, 0.22, 0.2, 1.9, COL.green, 14, { mat: "paint" }));
  out.push(cyl(7.6, 0, 0.12, 2.45, 2.7, "#f0b030", 12, { mat: "glass", opacity: 1 }));
  return out;
}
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
  out.push(box(SW[0] - t - 0.6, SW[0] + t + 0.6, SW[1] - t - 0.6, SW[1] + t + 0.6, zt, zt + 0.6, col, { mat: "paint" }));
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
group("refuge", REFUGE.home, [{ key: "chamber", parts: refugeParts }]);
const skipItems = GROUPS.skip.items;
const placeSkip = () => { for (const key in skipItems) { const it = skipItems[key]; it.m = mT(it.home[0], it.home[1], it.home[2]); } };
placeSkip();

const S = { t: 0, dirty: true, look: "section", marks: [], blast: false, blastKind: null };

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
      ["Flame has run", AU.format(B.reach) + " m"], ["Broken so far", brokenText()], ["Time", BX.slow ? "slow motion, " + rateText() : rateText()]]
      .map((x) => "<div><dt>" + x[0] + "</dt><dd>" + x[1] + "</dd></div>").join("");
  }
  return [["Tonnes out", AU.format(Math.floor(r.tonnes)) + " t"], ["Methane at the miner", pctOf(V.ch4[cell])],
    ["Monitor reads", pctOf(sensorAt(cell)) + " · " + MON_SAYS[SWITCHES.monitor] + (r.miner.state === "gas" ? ", miner stopped" : "")],
    ["Air at the miner face", V.faceQ.miner.toFixed(1) + " m³/s"], ["Fan", SWITCHES.fan > 0 ? Math.round(SWITCHES.fan * 100) + "%" : "off"]]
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
  const st = "Miner " + MINER_SAYS[r.miner.state] + ", " + AU.format(r.metres) + " m cut. Blast face " + BLAST_SAYS[r.drill.phase] + ", " + AU.format(r.blasts) + " shots. Skip " + SKIP_SAYS[r.skip.phase] + ".";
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
const hitPocket = (m3) => { V.pocket(m3 === undefined ? POCKET : m3); };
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
  o: () => setSlow(!BX.slowOn),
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
    tell(ok ? "Lit again there." : "Nothing left there to burn: " + pctOf(B.X[cell]) + " methane" + (B.lifted[cell] > 0.001 ? " and dust that will not burn." : "."));
    return ok;
  }
  loadB();
  if (kind === "shot") B.shotLift(cell);
  if (!B.ignite(cell)) { tell("Nothing there burns: " + pctOf(V.ch4[cell]) + " methane, and methane burns only between 4.4% and 17%."); return false; }
  S.blast = true; S.blastKind = kind; tell(SAYS_LIT[kind] || SAYS_LIT.manual);
  DM.reset({ miner: run.R.miner.s, shuttle: run.R.shuttle.s, drill: GROUPS.drill.m[9], skipZ: skipItems.skip.m[11], brattice: SWITCHES.brattice }, B); run.dmMax = 0; run.flungSaid = false;
  BX.peak = 0; BX.slow = BX.slowOn; BX.slowDone = false; BX.stage = "start"; BX.noFlame = 0; PUFF.fill(0); RING_ON.fill(0);
  BX.wall = { start: 0, slow: 0, normal: 0 }; BX.sim = { start: 0, slow: 0, normal: 0 };
  for (const cl of COLLARS) { cl.w = 0; cl.ph = 0; }
  blastStats(); chaseStart(cell); readout(true); S.dirty = true;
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
      BX.wall[key] += wall; BX.sim[key] += d;                   // how much real and explosion time each rate took (tests)
      blastTick(d);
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
  const g = GROUPS.brattice.items, up = SWITCHES.brattice, torn = S.blast && DM.brattice && DMK.brattice.some(broke);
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
const blockParts = (b) => { const c = b.c0, d = b.dims; return [box(c[0] - d[0] / 2, c[0] + d[0] / 2, c[1] - d[1] / 2, c[1] + d[1] / 2, c[2] - d[2] / 2, c[2] + d[2] / 2, "#b7b2a7", { mat: "concrete", bevel: 0.03 })]; };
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
const SAYS_BROKE = { stopping: (e) => "The stopping at " + Math.round(DMK.stopping[e.id].x) + " m gave way at " + AU.format(e.dp / 1000) + " kPa across it.", doors: (e) => "The explosion doors on the fan shaft lifted at " + AU.format(e.dp / 1000) + " kPa.", fanHousing: (e) => "The fan was blown off its plinth at " + AU.format(e.dp / 1000) + " kPa." };
function damageStep() {
  const t0 = performance.now(), ev = DM.update(B);
  run.dmMs = performance.now() - t0; run.dmMax = Math.max(run.dmMax || 0, run.dmMs);
  for (const e of ev) if (SAYS_BROKE[e.kind]) tell(SAYS_BROKE[e.kind](e));
  if (DM.lid.flung && !run.flungSaid) { run.flungSaid = true; tell("The explosion door was flung right over onto the fan drift."); }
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
const gasLv = new Int16Array(NET.n);
function gasObjects(out) {
  run.red = 0; run.bvis = 0;
  if (!run.showGas) return;
  if (S.blast) for (let i = 0; i < NET.n; i++) gasLv[i] = blastLook(i);
  else for (let i = 0; i < NET.n; i++) { const g = gasLevel(V.ch4[i]); gasLv[i] = g < 0 ? -1 : NV + g; }
  for (const g of GAS_SEGS) {
    const s = g.s, A = g.A, B = g.B;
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
  BX.flames = nf; BX.uMax = um; BX.peak = pk; BX.since = B.ignT === null ? 0 : B.t - B.ignT;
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
  if (!BX.chase) return;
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
  if (!S.blast) return;
  if (dt > 0) { B.step(dt); damageStep(); }
  blastStats(); collarWind(dt); chaseStep(dt);
  if (dt > 0) { advect(dt); ringScan(); }
  BX.noFlame = BX.flames ? 0 : BX.noFlame + dt;
  if (BX.stage === "start") { const f = B.flameFront(); if (f && f.speed > SLOW_FRONT) BX.stage = "slow"; }
  if (BX.slow && (BX.noFlame >= SLOW_OUT || BX.since >= SLOW_T)) { BX.slow = false; BX.slowDone = true; }
}
// run the explosion on by secs of its own time without drawing (tests and grabs): in steps of h, as the frames would
function blastFF(secs, h) {
  const st = h || 0.01;
  for (let t = 0; t < secs - 1e-9; t += st) blastTick(Math.min(st, secs - t));
  readout(true); S.dirty = true;
}
// the gauge pressure near what the camera is looking at shakes the view a little: up to 4 px at 120 kPa within 30 m
const SHAKE_PX = 4, SHAKE_P = 120000;
function shake() {
  const v = E.view, s = BX.shake;
  if (v.off) for (let a = 0; a < 3; a++) v.off[a] -= s[a];
  s[0] = s[1] = s[2] = 0;
  if (!S.blast || !v.off) return;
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
  OPS.reset(); V.resetGas(); B.reset(); DM.reset(); S.blast = false; S.blastKind = null; syncSw();
  chaseStop(); shake(); BX.slow = false; BX.slowDone = false; BX.stage = ""; BX.noFlame = 0; PUFF.fill(0); RING_ON.fill(0); BX.peak = 0; BX.since = 0; BX.flames = 0; BX.uMax = 0; BX.phase = ""; for (const cl of COLLARS) cl.w = 0;
  run.R = OPS.step(0, SWITCHES, gasAt, dustAt); run.drum = 0; run.rig = 0; place(run.R, 0, 0); readout(true);
  S.t = 0; S.marks = []; S.dirty = true; look("section", true); tell(D.TXT.start);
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
  reset, marks: () => S.marks.slice(),
  OPS, SW: SWITCHES, ops: () => run.R, ff: fastForward, speed: () => SPEEDS[run.speed], setSpeed,
  V, setSw, pocket: hitPocket, sensor: () => sensorAt(run.R.miner.cell), gasLevel, showGas: (on) => { run.showGas = !!on; S.dirty = true; },
  pause: (on) => { run.paused = !!on; run.last = 0; },
  B, light, lightCell, advance, flameDrawn: () => run.red || 0, DM, debrisDrawn: () => run.debris || 0, dmMs: () => ({ last: run.dmMs || 0, max: run.dmMax || 0 }),
  blastFF, setSlow, rings: () => run.rings || 0, drawnB: () => ({ flame: run.red || 0, vis: run.bvis || 0, rings: run.rings || 0, sprites: run.spr || 0 }),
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
  keysHelp: "Coal mine: drag to turn it, pinch or ctrl-scroll to zoom, double click to go back to the whole section. The Look at buttons take you to the faces, pit bottom or the surface. T changes the time speed: x1, x10, x100. The switches: F the fan (full, half, off), B the brattice, M the methane monitor (working, sensor covered, bypassed), G gas drainage, E the explosive, P hits a gas pocket, S cuts into sandstone, D damages a flameproof enclosure, L lights it (where you are looking, or the miner face), O switches the slow motion off and on (an explosion runs at 1/2 of real time while the flame is still creeping, then at 1/20 until nothing has burnt for 1.5 s of its own time, or 8 s after it lit); the fan and stone dust sliders take the arrow keys.",
});

const CONTROLS = `<div class="ctl" role="group" aria-label="Coal mine controls">
  <div class="ctl-row wide"><span class="ctl-label">Look at</span><button type="button" data-look="section" aria-pressed="true">The section<small>all 400 m</small></button><button type="button" data-look="faces" aria-pressed="false">The faces<small>miner and blast face</small></button><button type="button" data-look="pit" aria-pressed="false">Pit bottom<small>belt, skip, refuge</small></button><button type="button" data-look="surface" aria-pressed="false">On top<small>headframe and fan</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Shift</span><button type="button" id="speed" aria-label="Time speed x1, T to change">x1<small>time speed (T)</small></button><button type="button" id="slow" aria-pressed="true" title="Slow motion when it lights (O)">Slow motion<small>when it lights · O</small></button><span id="shift" class="shift" aria-live="off"></span></div>
  <dl class="card" id="card" aria-live="off"></dl>
  <div class="ctl-row"><span class="ctl-label">Main fan</span><div class="slide"><input id="fan" type="range" min="0" max="100" step="5" value="100" aria-label="Main fan speed, F steps full, half, off"></div><output id="fan-out">100%</output></div>
  <div class="ctl-row"><span class="ctl-label">Brattice</span><button type="button" data-sw="brattice" data-v="true" aria-pressed="true" title="Curtain up (B)">Up<small>air to the faces</small></button><button type="button" data-sw="brattice" data-v="false" aria-pressed="false" title="Curtain down (B)">Down<small>B</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Methane monitor</span><button type="button" data-sw="monitor" data-v="ok" aria-pressed="true" title="Working (M)">Working<small>trips at 1.25%, our setting</small></button><button type="button" data-sw="monitor" data-v="covered" aria-pressed="false" title="Sensor covered (M)">Sensor covered</button><button type="button" data-sw="monitor" data-v="bypassed" aria-pressed="false" title="Bypassed (M)">Bypassed<small>M</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Gas drainage</span><button type="button" data-sw="drainage" data-v="true" aria-pressed="true" title="Drainage on (G)">On</button><button type="button" data-sw="drainage" data-v="false" aria-pressed="false" title="Drainage off (G)">Off<small>G</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Stone dust outbye</span><div class="slide"><input id="dust-out" type="range" min="0" max="100" step="5" value="85" aria-label="Stone dust from the shafts to 200 m, incombustible share; 80% is the line"><span class="mark" data-label="80%"></span></div><output id="dust-out-out">85%</output></div>
  <div class="ctl-row"><span class="ctl-label">Stone dust inbye</span><div class="slide"><input id="dust-in" type="range" min="0" max="100" step="5" value="85" aria-label="Stone dust from 200 m to the faces, incombustible share; 80% is the line"><span class="mark" data-label="80%"></span></div><output id="dust-in-out">85%</output></div>
  <div class="ctl-row"><span class="ctl-label">Explosive</span><button type="button" data-sw="explosive" data-v="P5" aria-pressed="true" title="Permitted explosive (E)">P5 permitted</button><button type="button" data-sw="explosive" data-v="quarry" aria-pressed="false" title="Quarry explosive (E)">Quarry<small>E</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Hazards</span><button type="button" id="pocket" title="The miner cuts into a pocket of gas (P)">Hit a gas pocket<small>200 m³ · P</small></button><button type="button" data-sw="sandstone" aria-pressed="false" title="Cut into sandstone (S)">Sandstone<small>picks on rock · S</small></button><button type="button" data-sw="enclosure" aria-pressed="false" title="A damaged flameproof enclosure on the miner (D)">Damaged enclosure<small>flamepath open · D</small></button><button type="button" id="light" title="Light whatever is where you are looking, or at the miner face (L)">Light it<small>L</small></button></div>
</div>`;

const foot = footHtml({
  theme, slug: "coal-mine",
  real: "coal at about 1.35 t per cubic metre in the seam (USGS uses 1.32 for bituminous coal), so a 1 m cut is about 23 t; continuous miners cut and load at up to about 40 t/min (Mining Monthly); the size of the roadways, 5.2 m wide and 3.3 m high, in the range of Australian development roadways (about 4.8 to 5.4 m wide and about 3 m high: Mining Monthly); the layout of a development section, with headings joined by cut-throughs, stoppings in all but the last, and a curtain to carry air to the face; a downcast shaft that winds the coal and an upcast shaft with the main fan, its evasé and explosion doors; the coal's path from continuous miner to shuttle car to feeder-breaker to belt to skip; roof bolts and mesh; a refuge chamber near pit bottom; methane burning between about 4.4% and 17% in air (IEC 60079-20-1 data, NSW TestSafe); 1.25% methane in the general body of air as a hazardous zone (NSW), which is where our monitor trips; stone dust at 80% incombustible or more not carrying a flame (NIOSH); methane-air burning at 0.37 m/s before turbulence speeds it up, giving 50.0 MJ for every kilogram burnt, and lighting by itself at 600 °C (IEC 60079-20-1); the permitted explosive not lighting gas, which is what it is tested for; a methane zone alone carrying flame about 65 m at about 100 kPa (NIOSH; ours carries it 58 m at 69 kPa); a dry-stacked solid concrete block stopping destroyed at about 52 kPa (NIOSH RI 9676), which is where ours give way (applied as the instant peak across them)",
  made: "the shift's numbers: the miner cutting at 20 t/min and bolting 6 minutes a metre, 12 t shuttle and skip loads, a 3 m/s belt, 10 m/s winding, the blast face's 30-minute cycle and 1.5 m pull; the mine itself: its depth, length and layout, and the rock it is in; every machine's shape and size, drawn from no particular make; the bolts, drawn far sparser than real; the coal and rock cut away so you can see in; the air: the fan's curve, the roadways' friction, the stoppings' leaks, and the curtain sending 30% of the cut-through's air to each face; the gas: 0.02 m³/s off each face all the time, 0.9 m³ for every tonne cut, gas drainage taking 70% of that, 20 m³ off the blast face after each shot, a little off every metre of rib, a 200 m³ pocket blowing out at 4 m³/s, the air mixing evenly across each roadway, and the monitor letting the miner go again below 1.0%. The gas numbers are not from any real seam: they are set so the monitor holds with everything switched on and trips again and again with the drainage off; the monitor's 60 s hold after a trip; the explosion: the turbulent flame speed (0.37 m/s plus 0.2 times the wind, at most 100 times faster), coal dust burning at 0.2 m/s before that, 0.3 kg of dust on every square metre of roadway lifted once the wind's dynamic pressure passes 500 Pa (the layer lifting as 20 m of air blows over it), coal dust burning only above 50 g/m³, 32 MJ/kg from coal's combustible part and 2.4 kg of oxygen with each kilogram, only 70% of the heat counted (so methane burns at its real 2,230 K in a gas model that would otherwise run 800 K hot), the walls taking heat at 100 W/m² K, each stretch's own stone dust deciding whether dust burns there, and the shafts lined, with no dust of their own. These numbers are set so a methane zone alone carries flame about 65 m and dust under 80% carries it the length of the mine; what breaks: the curtain tearing at 1 kPa of wind pressure, the belt thrown at 10 kPa and its rollers at 3 kPa once it has gone, the machines' masses (60 t, 25 t, 20 t) and drag, the door lid's 4.7 t, the fan blown off at 7 kPa (chosen after seeing runs), the skip's 10 t, and every piece's mass and drag",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Coal mine", fig: "Fig 38", hint: "Drag to turn it, zoom in to see the machines", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "An underground coal section 200 m down: two roadways 400 m long, a continuous miner at one face and a blast face at the other, the belt that carries the coal back to the shaft, and the fan that pulls air through it all.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
