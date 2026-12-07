import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;
const LAYOUT_JS = readFileSync(join(HERE, "layout.js"), "utf8");
const MODELS_JS = readFileSync(join(HERE, "models.js"), "utf8");
const GERTIE_JS = readFileSync(join(HERE, "gertie.js"), "utf8");
const GORBIT_JS = readFileSync(join(HERE, "gertie-orbit.js"), "utf8");
const VENT_JS = readFileSync(join(HERE, "vent.js"), "utf8");
const SHIFT_JS = readFileSync(join(HERE, "shift.js"), "utf8");
const BLAST_JS = readFileSync(join(HERE, "blast.js"), "utf8");
const WRECK_JS = readFileSync(join(HERE, "wreck.js"), "utf8");
const REPLAY_JS = readFileSync(join(HERE, "replay.js"), "utf8");
const SOUND_JS = readFileSync(join(HERE, "sound.js"), "utf8");

// The camera is the kit's orthographic one. REF is how many metres fit across the stage at zoom 1; each area's camera
// gives its own span (dist) and is reached by zoom = REF / dist, so every area sits inside the engine's pinch range.
const REF = 60;
const P = { origin: [W / 2, H / 2], scale: W / REF / Math.sqrt(1.6), azimuth: 52, elevation: 24 };
const DATA = { W, H, P, REF };

const LIVE = `
${engineScript()}
const D = __DATA__;
${LAYOUT_JS}
${MODELS_JS}
${VENT_JS}
${SHIFT_JS}
${BLAST_JS}
${WRECK_JS}
${REPLAY_JS}
${SOUND_JS}
${GERTIE_JS}
${GORBIT_JS}
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 0], plate: null, shadowBox: [-100, -100, -100, 100, 100, 100], ao: 0.8, ink: 0.4 });
const { box, cyl, prism, circle, lathe, tube, sphere } = E;
const K = { box, cyl, prism, circle, lathe, tube, sphere, mesh: E.mesh };
E.bindTools(stage);
const xbtn = stage.querySelector('[data-mk="xray"]');
const setX = (on) => { E.setXray(on); if (xbtn) xbtn.setAttribute("aria-pressed", String(on)); S.dirty = true; };
const sceneG = stage.querySelector('[data-part="scene"]');
const L = makeLayout(), DM = L.dims, F = DM.floor, RH = DM.roadH, HW = DM.roadW / 2, SX = DM.shaftX, SR = DM.shaftR, YI = DM.yIntake, YR = DM.yReturn, TOP = F + RH, FX = DM.faceX;
const S = { t: 0, area: "surface", dirty: true, slow: false, touring: true, speed: 1, dead: false, chase: false, after: 0, replays: 0 };
const AREA_SAY = {
  surface: "The surface. The skips come up the winding shaft into the headframe and tip their coal into the bin; a conveyor carries it to the stockpile. On the other shaft the fan pulls the used air out of the mine.",
  shaft: "The winding shaft, 200 m deep and 6 m across. Two skips run in balance on steel guides, one up as the other comes down, 15 t of coal a trip at up to 12 m/s.",
  pitbottom: "Pit bottom, 200 m down. The belt tips its coal into the pocket, which fills the skip waiting in the shaft below. The cage brings people and gear down; the refuge chamber holds air for a shift if things go wrong.",
  haulage: "The belt road. The belt carries coal 350 m out to pit bottom at 3.5 m/s, past the lights, cables and vent tubing on the rib. Stoppings close the cut-throughs, so the air has to go all the way to the face.",
  face: "The face, 400 m in. The continuous miner cuts coal and loads a shuttle car, which runs it back to the feeder at the start of the belt. The roof bolter pins the roof in the cut-through; the brattice carries fresh air to the face.",
  sealed: "The old workings: a worked-out panel past the end of the return, sealed off. 344 m of old roadway, the roof fallen in places, no stone dust, no air. Behind the seal methane has built up into its explosive range, as sealed areas do while they fill. The seal across the mouth is rated 120 psi.",
};
// (the seal's rating in the old workings' line follows the switch)
const areaSay = (a) => (a === "sealed" ? AREA_SAY.sealed.replace("120 psi", sealPsi()) : AREA_SAY[a]);

// ---------------- the rock: cut away at roof level so you look down into the roadways ----------------
// Stone-dusted ribs and floor (pale grey), coal pillars cut through at the roof (black section), shafts cut in half. Pit
// bottom has its own cut: the walls stop 12 m above the floor, and the rock under the front of the roadway is cut away to
// show the skip loading pocket and the shaft sump with the skip in it.
const COL = { dust: "#b3aea5", floor: "#8b857b", coal: "#232226", coalCut: "#2f2e33", rock: "#6d655c", rockCut: "#5d564f", liner: "#aaa69e", ground: "#857861", grass: "#7a7c5a", steel: "#7f878e", red: "#9c4130", shed: "#c6bfb2", roof: "#56616b", tick: "#e8e2d4" };
const STRATA = ["#8e7a5e", "#69615a", "#7e7365", "#5b5550", "#93836a", "#71685e", "#857762", "#625b55"];
const PIECES = [];
// a piece of the rock: its bounding box, the part, and which cameras see it. vis.hide names the areas whose cameras cut it
// away (it stands in front there); vis.only names the areas it is drawn for (the same thing cut the other way).
function piece(bb, part, vis) { PIECES.push({ bb, part, hide: (vis && vis.hide) || "", only: (vis && vis.only) || "" }); }
function rbox(x0, x1, y0, y1, z0, z1, col, o, vis, split) {
  const n = split ? Math.max(1, Math.ceil((x1 - x0) / split)) : 1;
  for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n; piece([a, y0, z0, b, y1, z1], box(a, b, y0, y1, z0, z1, col, split ? Object.assign({ bevel: 0 }, o) : o), vis); }
}
const arc = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
const ringBB = (ring, z0, z1) => [Math.min(...ring.map((q) => q[0])), Math.min(...ring.map((q) => q[1])), z0, Math.max(...ring.map((q) => q[0])), Math.max(...ring.map((q) => q[1])), z1];
// a shaft cut in half on a vertical plane through its axis: the rock filling the corners of the square round the back half
// (the half facing the direction "away", in radians) and, if asked, the concrete lining of that half
function shaftCut(cy, z0, z1, col, away, vis, withLiner) {
  const r = SR + 0.4, c = Math.cos(away), s = Math.sin(away), at = (u, v) => [SX + u * c - v * s, cy + u * s + v * c];
  for (const sg of [1, -1]) {
    const ring = [[0, sg * r], [r, sg * r], [r, 0]].concat(arc(0, 0, r, 0, (sg * Math.PI) / 2, 10).slice(1, -1)).map((q) => at(q[0], q[1]));
    piece(ringBB(ring, z0, z1), prism(ring, "z", z0, z1, col, { bevel: 0 }), vis);
  }
  if (withLiner) liner(cy, z0, z1, away, vis);
}
const LINER = (z0, z1) => [[SR, z0], [SR + 0.4, z0], [SR + 0.4, z1], [SR, z1], [SR, z0]];
function liner(cy, z0, z1, away, vis) {
  const ring = arc(SX, cy, SR + 0.4, away - Math.PI / 2, away + Math.PI / 2, 8).concat([[SX, cy]]);
  piece(ringBB(ring, z0, z1), lathe(LINER(z0, z1), COL.liner, { c: [SX, cy, 0], a0: away - Math.PI / 2, a1: away + Math.PI / 2, seg: 28, closed: true, mat: "concrete" }), vis);
}
const PBX = 9, PBY = -0.5, PBTOP = F + 12; // pit bottom's cut: the front of the roadway's floor to x = 9 m is cut on y = -0.5; walls stop at F + 12
function buildMine() {
  const B = F - 1.5, cuts = DM.cuts, near = 10, back = YR - HW - 12, PB = { hide: "pitbottom" }, PO = { only: "pitbottom" };
  // floors: the intake to the face (its front, by the pocket, cut away at pit bottom), the return, the cut-throughs, the refuge niche
  rbox(0, PBX, YI - HW, PBY, B, F, COL.floor, { mat: "matte" });
  rbox(0, PBX, PBY, YI + HW, B, F, COL.floor, { mat: "matte" }, PB);
  rbox(PBX, FX, YI - HW, YI + HW, B, F, COL.floor, { mat: "matte" }, "", 40);
  rbox(0, cuts[cuts.length - 1] + HW, YR - HW, YR + HW, B, F, COL.floor, { mat: "matte" }, "", 40);
  for (const x of cuts) rbox(x - HW, x + HW, YR + HW, YI - HW, B, F, COL.floor, { mat: "matte" });
  rbox(24, 32, -10, YI - HW, B, F, COL.floor, { mat: "matte" });
  // the near side of the intake: cut at the floor so nothing stands between you and the roadway
  rbox(0, PBX, YI + HW, near, B, F + 0.25, COL.rock, { cap: COL.rockCut, mat: "matte" }, PB);
  rbox(PBX, FX + 10, YI + HW, near, B, F + 0.25, COL.rock, { cap: COL.rockCut, mat: "matte" }, "", 40);
  rbox(-20, 0, SR + 0.4, near, B, F + 0.25, COL.rock, { cap: COL.rockCut, mat: "matte" }, PB);
  // coal pillars between the roadways, cut through at the roof: ribs stone-dusted, the cut face black
  const pill = (x0, x1, y0, y1) => rbox(x0, x1, y0, y1, B, TOP, COL.dust, { cap: COL.coalCut, mat: "matte" });
  let x0 = 0;
  for (const x of cuts) {
    if (x0 === 0) { pill(0, 24, YR + HW, YI - HW); pill(24, 32, YR + HW, -10); pill(32, x - HW, YR + HW, YI - HW); }
    else pill(x0, x - HW, YR + HW, YI - HW);
    x0 = x + HW;
  }
  const OW = DM.old;
  pill(x0, FX + 10, OW ? YR + HW : YR - HW, YI - HW); // solid coal past the last cut-through, beside the heading (and beside the old workings' first entry)
  rbox(FX, FX + 10, YI - HW, YI + HW, B, TOP, COL.coal, { cap: COL.coalCut, mat: "satin" }); // the coal face at the end of the heading
  pill(-3, 0, YR + SR + 0.4, YI - SR - 0.4); // the strip between the shaft walls and the first pillar
  pill(0, OW ? OW.x0 : FX + 10, back, YR - HW); pill(-3, 0, back, YR - SR - 0.4); // the solid coal beyond the return
  if (OW) oldWorkings(OW, B);
  // rock under pit bottom. In front of the pocket it is cut away for the pit bottom camera; behind, the pocket's cavity is
  // left open towards you (x 0.4 to 7.2, down to F - 6.2), with rock round it
  const PD = B - 14, CV = [0.4, 7.2, F - 6.2];
  rbox(PBX, 20, YI - HW, near, PD, B, COL.rock, { cap: COL.rockCut, mat: "matte" });
  rbox(0, PBX, PBY, near, PD, B, COL.rock, { cap: COL.rockCut, mat: "matte" }, PB);
  rbox(0, CV[0], YI - HW, PBY, PD, B, COL.rock, { cap: COL.rockCut, mat: "matte" });
  rbox(CV[1], PBX, YI - HW, PBY, PD, B, COL.rock, { cap: COL.rockCut, mat: "matte" });
  rbox(CV[0], CV[1], YI - HW, PBY, PD, CV[2], COL.rock, { cap: COL.rockCut, mat: "matte" });
  rbox(CV[0], CV[1], YI - HW - 0.3, YI - HW, CV[2], B, COL.rockCut, { mat: "matte" }, PO); // the cavity's back wall
  rbox(0, PBX, YI - HW - 6, YI - HW - 0.3, PD, B, COL.rock, { cap: COL.rockCut, mat: "matte" }, PO);
  rbox(0, 20, YR - HW, YR + HW, PD, B, COL.rock, { cap: COL.rockCut, mat: "matte" });
  // the shafts: cut in half on the plane through both axes, in strata, from the sump to under the ground slab
  // layers: rock under the floor, the coal seam the roadways are driven in, then bands of strata up to the ground slab
  // bands of strata from pit bottom's cut up to the ground slab, with thin coal seams among them (made up, but the kind of
  // sequence a coal measures shaft goes through); the seam the roadways are driven in is the thick one at the bottom
  const SB = F - DM.sump, BANDS = [-176, -163, -150, [-148.6], -139, -127, -116, -103, [-101.4], -95, -86.5, [-85.5], -74, -61, -48, [-46.8], -35, -22, -8];
  const zs = [SB, F, TOP, PBTOP], coalBand = new Set([1]);
  for (const t of BANDS) { if (Array.isArray(t)) coalBand.add(zs.length - 1); zs.push(Array.isArray(t) ? t[0] : t); }
  const SH = { hide: "pitbottom shaft" };
  for (let k = 0; k < zs.length - 1; k++) {
    const z = zs[k], z1 = zs[k + 1], coal = coalBand.has(k), col = k === 0 ? COL.rock : coal ? COL.coal : STRATA[k % STRATA.length], o = { cap: coal ? COL.coalCut : COL.rockCut, mat: coal ? "satin" : "matte", bevel: 0 };
    const high = z >= PBTOP - 0.01, vis = high ? PB : null; // above pit bottom's cut: not drawn for its camera
    rbox(-20, SX, YR + SR + 0.4, YI - SR - 0.4, z, z1, col, o, vis); // between the shafts
    rbox(-20, SX - SR - 0.4, YI - SR - 0.4, YI + SR + 0.4, z, z1, col, o, high ? SH : vis); rbox(-20, SX - SR - 0.4, YR - SR - 0.4, YR + SR + 0.4, z, z1, col, o, vis);
    rbox(-20, SX, back, YR - SR - 0.4, z, z1, col, o, vis);
    if (z1 > F + 0.25) rbox(-20, SX, YI + SR + 0.4, near + 6, Math.max(z, F + 0.25), z1, col, o, SH); // the near side: in front of pit bottom and the shaft camera, so cut away there
    // the shaft camera, like pit bottom's, looks at the winding shaft cut on the plane y = 0 (so the two skip compartments sit
    // side by side), with the rock round it cut on that plane too: in strata to the left, to the right and behind
    if (high) { const SO = { only: "shaft" }; rbox(-34, SX - SR - 0.4, YI - SR - 0.4, YI, z, z1, col, o, SO); rbox(SX + SR + 0.4, 30, YI - SR - 0.4, YI, z, z1, col, o, SO); rbox(SX, 30, YI - 14, YI - SR - 0.4, z, z1, col, o, SO); rbox(-34, -20, YI - 14, YI - SR - 0.4, z, z1, col, o, SO); }
    for (const cy of [YI, YR]) {
      // pit bottom and the shaft camera look at the winding shaft cut on the plane y = YI instead (pit bottom down into the
      // sump, where the skip is loaded), left unlined where the roadway comes in
      const alt = cy === YI;
      shaftCut(cy, z, z1, col, Math.PI, alt ? SH : vis, true);
      if ((k === 0 && !alt) || z1 > -30) liner(cy, z, z1, 0, { hide: "shaft" });
      if (alt) shaftCut(cy, z, z1, col, -Math.PI / 2, { only: high ? "shaft" : "pitbottom shaft" }, k !== 1);
    }
    if (k > 1 && !high) rbox(SX, SX + SR + 0.4, YR + SR + 0.4, YI - SR - 0.4, z, z1, col, o, PO); // the shaft's right-hand wall, seen from pit bottom
  }
  for (const cy of [YI, YR]) piece([SX - SR, cy - SR, SB - 1, SX + SR, cy + SR, SB], cyl(SX, cy, SR + 0.2, SB - 1, SB, COL.rock, 28, { mat: "matte" }));
  // a depth scale on the cut face beside the winding shaft, for the shaft camera: a tick every 10 m, longer every 50 m
  for (let d = 5; d < 200; d += 5) { const z = -d, long = d % 50 === 0, mid = d % 10 === 0; piece([SX + SR + 0.4, -0.1, z - 0.16, SX + SR + 2.7, 0.05, z + 0.16], box(SX + SR + 0.45, SX + SR + (long ? 2.6 : mid ? 1.5 : 1.0), YI - 0.02, YI + 0.04, z - (long ? 0.16 : 0.1), z + (long ? 0.16 : 0.1), COL.tick, { mat: "paint", bevel: 0 }), { only: "shaft" }); }
  // the surface: ground with the two collars
  const g = [-90, SX - 5, SX + 5, 50], gy = [-75, YR - 5, YR + 5, YI - 5, YI + 5, 45];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { if (i === 1 && (j === 1 || j === 3)) continue; rbox(g[i], g[i + 1], gy[j], gy[j + 1], -8, 0, COL.ground, { cap: COL.grass, mat: "matte", bevel: 0 }); }
  for (const cy of [YI, YR]) {
    const PI = Math.PI, half = (s) => [[SX + 5, cy], [SX + 5, cy + 5 * s], [SX - 5, cy + 5 * s], [SX - 5, cy]].concat(arc(SX, cy, SR, PI, 0, 16).map((q) => [q[0], cy + (q[1] - cy) * s]).slice(0, -1)).concat([[SX + SR, cy]]);
    for (const s of [1, -1]) piece([SX - 5, cy - 5, -8, SX + 5, cy + 5, 1], prism(half(s), "z", -8, 1, COL.liner, { mat: "concrete" }));
  }
  return PIECES;
}
// ---------------- the old workings: worked out, sealed off, the roof coming in ----------------
// Black coal ribs (never stone-dusted), a dark floor of coal dust, rubble where the roof has fallen (each heap sized to the
// share of the section the solver blocks there), old timber props along the ribs with some of them broken. No lights.
function oldWorkings(OW, B) {
  const yA = OW.yA, yB = OW.yB, xe = OW.x1 + HW, x0 = OW.x0 + 0.75, cf = { cap: COL.coalCut, mat: "satin" }, fl = { mat: "matte" };
  const OLDF = "#4b463f", ROCK = "#625a51", TIMBER = "#6d5638";
  const coal = (a, b, c, d) => rbox(a, b, c, d, B, TOP, COL.coal, cf, "", 40);
  // floors: entry A, the cross-cut, entry B
  rbox(x0, xe, yA - HW, yA + HW, B, F, OLDF, fl, "", 40); rbox(OW.x1 - HW, xe, yB + HW, yA - HW, B, F, OLDF, fl); rbox(OW.x0, xe, yB - HW, yB + HW, B, F, OLDF, fl, "", 40);
  // the coal round them: the pillar inside the U, solid coal beside entry A, beyond entry B and past the far end, and the
  // barrier at entry B's dead end
  coal(OW.x0, OW.x1 - HW, yB + HW, yA - HW); coal(FX + 10, xe + 6, yA + HW, yA + HW + 8); coal(OW.x0 - 14, xe + 6, yB - HW - 8, yB - HW);
  coal(xe, xe + 6, yB - HW, yA + HW); coal(OW.x0 - 14, OW.x0, yB - HW, yA - HW - 12);
  // the roof falls: a mound of rubble across the roadway for every fall in the solver's blockage, its section the share it
  // blocks (a trapezoid, the full width at the floor and 0.6 of it at the top), and loose blocks on and round it
  let seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const sg of L.segs) {
    if (!sg.sealed) continue;
    const ax = Math.abs(sg.p1[0] - sg.p0[0]) > 1 ? "x" : "y", sgn = (sg.p1[ax === "x" ? 0 : 1] - sg.p0[ax === "x" ? 0 : 1]) > 0 ? 1 : -1;
    for (let k = 0; k < sg.n; k++) {
      const i = sg.cells[k], br = L.fallBase[i];
      if (!br || (k > 0 && L.fallBase[sg.cells[k - 1]] === br)) continue;
      const c = L.cells[i], u0 = (ax === "x" ? c.x : c.y) - 0.5 * sgn, u1 = u0 + 2 * sgn, mid = ax === "x" ? c.y : c.x;
      const h = (br * RH) / 0.8, w = HW, ring = [[mid - w, F], [mid + w, F], [mid + 0.6 * w, F + h], [mid - 0.6 * w, F + h]];
      const lo = Math.min(u0, u1) - 0.6, hi = Math.max(u0, u1) + 0.6, bb = ax === "x" ? [lo, mid - w, F, hi, mid + w, F + h + 0.6] : [mid - w, lo, F, mid + w, hi, F + h + 0.6];
      piece(bb, prism(ring, ax, lo + 0.3, hi - 0.3, ROCK, { mat: "matte", bevel: 0.08 }));
      for (let j = 0; j < 7; j++) {
        const a = lo + rnd() * (hi - lo), b = mid + (rnd() - 0.5) * 2 * w * 0.9, s3 = 0.3 + rnd() * 0.6, z = j < 3 ? F : F + h * (0.4 + 0.5 * rnd());
        const box3 = ax === "x" ? [a - s3, a + s3, b - s3 * 0.8, b + s3 * 0.8] : [b - s3 * 0.8, b + s3 * 0.8, a - s3, a + s3];
        piece([box3[0], box3[2], z, box3[1], box3[3], z + s3], box(box3[0], box3[1], box3[2], box3[3], z, z + s3 * (0.5 + 0.5 * rnd()), j % 2 ? ROCK : "#544d45", { mat: "matte", bevel: 0.05 }));
      }
    }
  }
  // old timber props along the ribs of the two long entries, every 8 m; one in four broken, its top lying in the roadway
  for (const yc of [yA, yB]) for (let x = OW.x0 + 6; x < OW.x1 - 4; x += 8) for (const sd of [-1, 1]) {
    const y = yc + sd * (HW - 0.3), k = Math.round(x / 8) + (sd > 0 ? 1 : 0);
    if (L.fallBase[L.cellAt(x, yc, DM.zc)] > 0) continue; // not inside a fall
    if (k % 4) piece([x - 0.15, y - 0.15, F, x + 0.15, y + 0.15, TOP], cyl(x, y, 0.11, F, TOP - 0.05, TIMBER, 6, { mat: "matte", bevel: 0 }));
    else { piece([x - 0.15, y - 0.15, F, x + 0.15, y + 0.15, F + 1.2], cyl(x, y, 0.11, F, F + 0.9 + 0.3 * rnd(), TIMBER, 6, { mat: "matte", bevel: 0 })); piece([x - 1.6, y - 0.9, F, x + 1.6, y + 0.9, F + 0.3], prism(circle(y - sd * 0.6, F + 0.11, 0.11, 6), "x", x - 1.2, x + 1.0, TIMBER, { mat: "matte", bevel: 0 })); }
  }
}
// ---------------- the working mine: parts, the duty cycle, the meshes ----------------
const P = makeParts(L), A = makeAlive(L, P), MDL = mineModels(K);
// the shift drives the working mine: the air and the gas (vent.js), the machines, the coal and the sabotage (shift.js)
const SW = defaultSwitches(), V = makeVent(L).solve(SW), SH = makeShift(L, P, A);
// the explosion (blast.js): loaded from the gas and the stone dust when something lights it, then stepped instead of the
// shift until it is over. Each frame hands it the frame's time (slowed in slow motion) and the blast takes its own fixed
// steps against that, so a scenario gives the same numbers on any device. BLAST_MS caps the wall-clock time a frame may
// spend on it: past that the frame's leftover time is dropped and the blast runs behind the clock, with the same steps
const B = makeBlast(L), BLAST_MS = 8;
// the destruction (wreck.js): chained into the blast's per-substep hook, so it sees every substep; it breaks the stoppings, the
// seal and everything else at their thresholds, moves the machines and the conveyances by their loads, throws the debris and
// chars what the hot gas reaches. The page only draws from its state.
// (at most 900 pieces; 450 on a phone-width stage, for its frame budget)
const WK = makeWreck(L, P, { sealKPa: () => sealKPa(), maxDebris: (stage.clientWidth || D.W) < 560 ? 450 : 900 });
P.damage = WK.surf;
// the mine has been working a while when you arrive: 10 min of shift, long enough for the air to carry the face's gas
// out to the fan shaft, so the gas is settled; the tonnes start at nought
function settle() { const t0 = performance.now(); for (let i = 0; i < 600; i++) SH.step(1, SW, V); SH.reset(); S.settleMs = performance.now() - t0; }
// the duty cycle as the page starts it (every machine's phase and clock, the coal on the belt, in the pocket and the skips),
// kept so Reset gives back the mine you arrived at, not one left mid-stand by whatever ran before (and so the tour's
// normal shift is the same every loop without fast-forwarding the face). Copied into the same objects: the shift holds
// references to them.
function stCopy(v) { if (ArrayBuffer.isView(v)) return v.slice(); if (Array.isArray(v)) return v.map(stCopy); if (v && typeof v === "object") { const o = {}; for (const k in v) o[k] = stCopy(v[k]); return o; } return v; }
function stPut(dst, src) {
  for (const k in dst) if (!(k in src)) delete dst[k];
  for (const k in src) { const s = src[k], d = dst[k]; if (ArrayBuffer.isView(s) && ArrayBuffer.isView(d) && d.length === s.length) d.set(s); else if (s && typeof s === "object" && !ArrayBuffer.isView(s) && d && typeof d === "object") stPut(d, s); else dst[k] = stCopy(s); }
}
const ST_START = stCopy(A.st);
settle();
// chunks: the rock (by place and by which camera cuts it), the dressing (by chunk name, rebuilt when something in it breaks),
// and the surface plant. Each is meshed once and cached; only the ones on screen are drawn.
function groupChunks(pieces, prefix) {
  const by = new Map();
  for (const p of pieces) {
    const b = p.bb, key = (p.chunk ? p.chunk : Math.floor((b[0] + b[3]) / 80) + "," + Math.floor((b[1] + b[4]) / 80) + "," + Math.floor((b[2] + b[5]) / 40)) + "|" + (p.hide || "") + "/" + (p.only || "");
    let c = by.get(key);
    if (!c) { c = { key: prefix + by.size, name: key, hide: p.hide || "", only: p.only || "", bb: b.slice(), parts: [], rev: 0 }; by.set(key, c); }
    for (let i = 0; i < 3; i++) { c.bb[i] = Math.min(c.bb[i], b[i]); c.bb[i + 3] = Math.max(c.bb[i + 3], b[i + 3]); }
    c.parts.push(p.part);
  }
  return [...by.values()];
}
// pit bottom's own pieces of dressing (its deck over the cut) are drawn only for its camera; the rest everywhere
const PB_ONLY = { "pb-deck": 1 };
// (the lamps' lenses are taken out of the dressing: each is its own object, lit or dark by the power where it hangs, chosen
// every frame: live() and LENS below)
const isLens = (p) => p.part && p.part.emit && p.part.col === MC.lamp;
function dressing() { return mineDressing(K, L, P).filter((p) => !isLens(p)).map((p) => Object.assign(p, { only: PB_ONLY[p.chunk] ? "pitbottom" : "" })); }
const CHUNKS = groupChunks(buildMine(), "mine").concat(groupChunks(dressing(), "dz"));
CHUNKS.push({ key: "surf-plant", name: "surf-plant", hide: "", only: "", rev: 0, bb: [-63, YR - 8, 0, 36, 30, 42], parts: () => surfacePlant(K, L, P) });
// a later stage marks breakables broken and calls this: the chunks they were in are rebuilt without them (only, if it names
// them: a set of breakable chunk names; otherwise every one)
// (each chunk as the blast has left it: charred where it stands, its lamps dark once it is over; the blast's drawing, below)
function rebuildDressing(only) {
  const fresh = groupChunks(only ? mineDressing(K, L, P, only).filter((p) => !isLens(p)).map((p) => Object.assign(p, { only: PB_ONLY[p.chunk] ? "pitbottom" : "" })) : dressing(), "dz"), byName = new Map(fresh.map((c) => [c.name, c]));
  for (const c of CHUNKS) {
    if (!c.key.startsWith("dz")) continue;
    const nm = c.name.split("|")[0]; if (only && !only.has(nm)) continue;
    const f = byName.get(c.name), lk = dressLook(f ? f.parts : [], nm);
    c.parts = lk.parts; c.lv = lk.lv; c.dead = lk.dead; c.rev++;
  }
}
// the surface plant again (the headframe or the fan damaged, or mended by Reset)
function rebuildSurface() { const c = CHUNKS.find((q) => q.key === "surf-plant"); if (c) c.rev++; }

// ---------------- what moves: drawn each frame from the duty cycle's state ----------------
const KIT = gertieKit("stand", 1);
const LIGHTS = P.breakables.filter((b) => b.kind === "light");
const BELT_LUMPS = 2, ST0 = A.st;
// is a point (with a radius in metres) anywhere near the stage?
function inView(p, r) { const q = E.project(p), m = (r || 2) * E.px() + 80, cw = stage.clientWidth || D.W, ch = stage.clientHeight || D.H, fs = Math.min(cw / D.W, ch / D.H) || 1, mx = (cw / fs) * 0.55, my = (ch / fs) * 0.55; return q[0] > D.W / 2 - mx - m && q[0] < D.W / 2 + mx + m && q[1] > D.H / 2 - my - m && q[1] < D.H / 2 + my + m; }
// the dust in the air at the face: motes thrown off the drum, drifting outbye and settling
const MOTES = [];
let moteSeed = 7;
const mrand = () => { moteSeed = (moteSeed * 1664525 + 1013904223) >>> 0; return moteSeed / 4294967296; };
function stepMotes(dt) {
  const M = ST0.miner, Mm = P.byId.miner.m, dm = drumM(Mm), c = xApply(dm, [0, 0, 0]);
  let n = dt * 30 * M.cutting;
  while (n > 0 && MOTES.length < 90) { if (n < 1 && mrand() > n) break; n -= 1; MOTES.push({ p: [Math.min(399.6, c[0] - 0.2 - mrand() * 0.8), c[1] + (mrand() - 0.5) * 3.2, c[2] + (mrand() - 0.5) * 1.0], v: [-0.5 - mrand() * 0.9, (mrand() - 0.5) * 0.5, 0.05 + mrand() * 0.25], age: 0, life: 3 + mrand() * 4, r: 0.22 + mrand() * 0.45 }); }
  for (let i = MOTES.length - 1; i >= 0; i--) { const q = MOTES[i]; q.age += dt; if (q.age > q.life) { MOTES.splice(i, 1); continue; } q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] = Math.min(F + 3.0, q.p[2] + q.v[2] * dt); q.v[2] -= 0.04 * dt; }
}
// the miner's moving parts: the boom (about the pivot), the drum on its end, the gathering arms on the apron
function boomM(Mm) { const G = MINER_G; return xMul(Mm, xMul(xT(G.pivot[0], G.pivot[1], G.pivot[2]), xRy(-ST0.miner.a))); }
function drumM(Mm) { return xMul(boomM(Mm), xMul(xT(MINER_G.boom, 0, 0), xRy(ST0.miner.drum))); }
function live(objs) {
  const st = ST0, add = (key, m, parts, p, r, rev) => { if (!p || inView(p, r)) objs.push({ cache: key, rev: rev || 0, m, parts }); };
  // a part darkened by its char (five steps, each meshed once): burnt surfaces go towards soot black (the cracks and the soot
  // itself are the blast's drawing)
  const lvOf = (id) => (RP ? Math.min(4, Math.round((RP.char[id] || 0) * 4)) : blastSeen ? Math.min(4, Math.round(WK.char(id) * 4)) : 0);
  const addC = (key, m, parts, lv, p, r) => add(lv ? key + ":c" + lv : key, m, lv ? () => burnt(parts, lv) : parts, p, r);
  // the miner
  const Mm = P.byId.miner.m, mp = [Mm[9], Mm[10], Mm[11]];
  if (inView(mp, 8)) {
    const lvM = lvOf("miner");
    addC("m-miner", Mm, MDL.miner, lvM); addC("m-boom", boomM(Mm), MDL.minerBoom, lvM); addC("m-drum", drumM(Mm), MDL.minerDrum, lvM);
    for (const s of [-1, 1]) addC("m-arm", xMul(Mm, xMul(xT(3.9, s * 0.85, 0.38), xRz(s * st.miner.gather))), MDL.gatherArm, lvM);
    // the on-board bolting rigs, up while the miner stands for the roof over it to be bolted: a mast each side of the deck, a
    // drill head riding up it and the drill steel going into the roof
    const Mn = st.miner;
    if (Mn.stand > 0 || Mn.rig > 0.01) for (const s of [-1, 1]) {
      add("m-rigmast", xMul(Mm, xT(0.55, s * 1.22, 0)), () => [box(-0.07, 0.07, -0.18, -0.08, 1.5, 3.05, MC.mast, { mat: "steel", bevel: 0 }), box(-0.07, 0.07, 0.08, 0.18, 1.5, 3.05, MC.mast, { mat: "steel", bevel: 0 }), box(-0.2, 0.2, -0.25, 0.25, 3.05, 3.15, MC.canopy, { mat: "paint", bevel: 0 })]);
      const zh = 1.5 + 0.96 * (Mn.rig || 0);
      add("m-dhead", xMul(Mm, xT(0.55, s * 1.22, zh)), MDL.drillHead);
      add("m-steel", xMul(Mm, xMul(xT(0.55, s * 1.22, zh + 0.44), xMul(xRz(Mn.rigSpin || 0), xS(1, 1, Math.max(0.05, 3.2 - zh - 0.44))))), MDL.drillSteel);
    }
    // a covered monitor: a bag tied over the methane monitor's head on the miner
    if (SW.monitor === "covered") add("m-bag", Mm, () => [box(1.6, 2.07, 1.0, 1.45, 1.52, 1.98, "#8d7f63", { mat: "matte", bevel: 0.06 }), box(1.62, 2.05, 1.02, 1.43, 1.49, 1.55, "#5a5040", { mat: "matte", bevel: 0 })]);
    // coal on the miner's conveyor while it cuts: through the body and up the tail boom
    if (st.miner.cutting > 0.5) for (let i = 0; i < 16; i++) { const f = (i / 16 + st.miner.conv / 9.8) % 1, x = 1.2 - f * 8.0, z = x > -3.6 ? 1.64 : 1.5 + 0.03 + ((-3.6 - x) / 3.2) * 0.65; add("lump" + (i % 4), xMul(Mm, xMul(xT(x, (hashN(i, 4) - 0.5) * 0.6, z), xRz(i * 1.7))), () => MDL.lump(i % 4)); }
  }
  // the shuttle cars: body, the coal in the tub, the wheels' hubs and the cable reel turning
  for (const C of st.cars) {
    const Mc = P.byId[C.id].m, cp = [Mc[9], Mc[10], Mc[11]];
    if (!inView(cp, 6)) continue;
    addC("m-car", Mc, MDL.shuttle, lvOf(C.id));
    if (C.load > 0.02) add("m-heap", xMul(Mc, xMul(xT(0, 0, 0.72), xS(1, 1, Math.max(0.05, C.load)))), MDL.heap);
    for (const w of MDL.CAR_WHEELS) add("m-hub", xMul(Mc, xMul(xT(w[0], w[1], w[2]), xRy(C.wheel))), MDL.carHub);
    add("m-reel", xMul(Mc, xMul(xT(0, -MINE_SPEC.shuttle.W / 2 + 0.55, 1.62), xRy(C.reel))), MDL.carReel);
  }
  // the bolter: its two drill heads riding up the masts, the drill steel going up into the roof
  const Mb = P.byId.bolter.m;
  if (inView([Mb[9], Mb[10], Mb[11]], 6)) {
    addC("m-bolter", Mb, MDL.bolter, lvOf("bolter"));
    const hl = MINE_SPEC.bolter.L / 2, zh = 0.68 + 1.85 * st.bolter.mast;
    for (const s of [-1, 1]) { add("m-dhead", xMul(Mb, xT(hl - 0.44, s * 1.0, zh)), MDL.drillHead); add("m-steel", xMul(Mb, xMul(xT(hl - 0.44, s * 1.0, zh + 0.44), xMul(xRz(st.bolter.head), xS(1, 1, 2.3)))), MDL.drillSteel); }
  }
  // the feeder, its breaker drum turning while it runs; the supply vehicle and its beacon
  const Mf = P.byId.feeder.m;
  addC("m-feeder", Mf, MDL.feeder, lvOf("feeder"), [Mf[9], Mf[10], Mf[11]], 7);
  add("m-fdrum", xMul(Mf, xMul(xT(-0.7, 0, 1.05), xRy(st.feeder.drum))), MDL.feederDrum, [Mf[9], Mf[10], Mf[11]], 7);
  const Ms = P.byId.supply.m, bOn = beaconOn();
  addC("m-supply", Ms, MDL.supply, lvOf("supply"), [Ms[9], Ms[10], Ms[11]], 5);
  const Mp = P.byId.carrier.m;
  addC("m-carrier", Mp, MDL.carrier, lvOf("carrier"), [Mp[9], Mp[10], Mp[11]], 5);
  add(bOn ? "m-beacon1" : "m-beacon0", xMul(Ms, xT(MINE_SPEC.supply.L / 2 - 0.9, 0, 1.83)), () => MDL.beacon(bOn), [Ms[9], Ms[10], Ms[11]], 5);
  // coal on the belt: lumps on the slots that carry any, and the splice marks every 12 m, all moving with the belt
  const off = E.view.off || E.goal.off, span = (D.REF / E.view.zoom) * 0.8, B = st.belt, X1 = P.beltX[1], NS = B.load.length, RL = NS * B.du;
  if (Math.abs(off[2] - F) < 30) {
    const lo = off[0] - span, hi = off[0] + span;
    for (let j = 0; j < NS; j++) {
      const kg = B.load[j]; if (kg < 4) continue;
      const s = (((j * B.du + B.off) % RL) + RL) % RL, x = X1 - s; if (x < lo || x > hi || x < P.beltX[0]) continue;
      if (blastSeen && bayBroken(x)) continue; // (no coal floating where the belt has gone)
      for (let k = 0; k < BELT_LUMPS; k++) { const h = hashN(j, k), dy = (h - 0.5) * 0.56, z = F + 0.94 + Math.max(0, Math.abs(dy) - 0.19) * 0.7 + 0.01 * k; objs.push({ cache: "lump" + ((j + k) % 4), rev: 0, m: xMul(xT(x + (hashN(j, k + 5) - 0.5) * 0.2, P.beltY + dy, z), xRz(h * 6.28)), parts: () => MDL.lump((j + k) % 4) }); }
    }
    for (let u = 0; u < RL; u += 12) { const s = (u + B.off) % RL, x = X1 - s; if (x > lo && x < hi && x > P.beltX[0] && !(blastSeen && bayBroken(x))) objs.push({ cache: "beltmark", rev: 0, m: xT(x, P.beltY, F + 0.943), parts: MDL.beltMark }); }
  }
  // the winding: the skips, their ropes up to the head sheaves, the sheaves turning; the cage and its rope; the loading chute
  const W = st.winder;
  // (drawn from each skip's own transform, so a later stage can take a skip over; a released skip has lost its rope)
  for (const [id, k] of [["skipA", 0], ["skipB", 1]]) {
    const it = P.byId[id], m = it.m, x = m[9], y = m[10], z = m[11], sv = P.sheaves[k], top = z + MINE_SPEC.skip.H;
    addC("m-skip", m, MDL.skip, lvOf(id), [x, y, z + 4.5], 6);
    if (WK.byId[id] && WK.byId[id].gone) continue; // through its rope and down the shaft
    const len = sv.z - top;
    if (len > 0) objs.push({ cache: "rope", rev: 0, m: xMul(xT(x, y, top), xS(1, 1, len)), parts: () => [cyl(0, 0, 0.035, 0, 1, MC.rope, 6, { mat: "steel", bevel: 0 })] });
    // pale marks on the rope every 3 m: the rope runs with its skip, so they show the rope moving even when the skip is out of sight
    for (let zz = top + 1.5; zz < sv.z - 0.5; zz += 3) if (inView([x, y, zz], 0.5)) objs.push({ cache: "ropemark", rev: 0, m: xT(x, y, zz), parts: () => [box(-0.07, 0.07, -0.07, 0.07, 0, 0.22, "#e9e2cf", { mat: "paint", bevel: 0 })] });
  }
  P.sheaves.forEach((sv, k) => add("m-sheave", xMul(xT(sv.x, sv.y, sv.z), xRy(k === 0 ? W.sheave : k === 1 ? -W.sheave : 0)), () => MDL.sheave(sv.r), [sv.x, sv.y, sv.z], 4));
  const Mg = P.byId.cage.m;
  addC("m-cage", Mg, MDL.cage, lvOf("cage"), [Mg[9], Mg[10], Mg[11] + 2], 4);
  const cTop = Mg[11] + MINE_SPEC.cage.H + 0.6;
  if (!(WK.byId.cage && WK.byId.cage.gone) && P.sheaves[2].z > cTop) objs.push({ cache: "rope", rev: 0, m: xMul(xT(SX, 1.4, cTop), xS(1, 1, P.sheaves[2].z - cTop)), parts: () => [cyl(0, 0, 0.035, 0, 1, MC.rope, 6, { mat: "steel", bevel: 0 })] });
  const wp = A.phase(W), loading = wp === "load" || wp === "load2", slide = loading ? (W.t < 1.5 ? 1 - ease(W.t / 1.5) : W.t > MINE_RUN.windDwell - 1.5 ? ease((W.t - MINE_RUN.windDwell + 1.5) / 1.5) : 0) : 1;
  add("m-chute", xT(5.0 * slide, 0, 0), () => [prism([[-4.6, F - 5.62], [1.6, F - 5.3], [1.6, F - 5.05], [-4.6, F - 5.4]], "y", -2.2, -0.7, "#6a6f74", { mat: "steel", bevel: 0 }), box(1.2, 1.6, -2.2, -0.7, F - 5.3, F - 5.0, "#e0b329", { mat: "paint", bevel: 0 })], [0, -1.45, F - 5.3], 6);
  // the fan rotor, seen through the window in its casing
  add("m-fan", xMul(xT(SX - 15.5, YR, 2.3), xRx(st.fan.ang)), MDL.fanRotor, [SX - 15.5, YR, 2.3], 4);
  // Gertie, and her hat: at pit bottom, up the shaft, or coming down beside the headframe (her flight's state, below)
  gertieMine(objs, add);
  // the wreck: the debris (each piece a box, by what it came from), the explosion doors' leaves on their hinges
  // (in the replay, each piece where the recording had it at the replay's time, and none that hadn't come away yet)
  // (past the end of the recording, as in Gertie's landing shot, the debris as it lies now: the recording stops with the blast,
  // with pieces from the collars still in the air)
  const rpDeb = RP && RP.t <= REC.tEnd();
  if (rpDeb) replayDebris(objs);
  else for (const c of BAKE.values()) if (c.parts.length && onScreen(c.bb)) objs.push({ cache: c.key, rev: (lightTheme ? "l" : "d") + c.rev, parts: c.parts });
  if (!rpDeb) for (const f of WK.debris) {
    if (f.baked || !inView(f.pos, f.h[0] + f.h[1] + f.h[2])) continue;
    if (!f.key) f.key = "deb:" + f.kind + ":" + f.h.map((v) => v.toFixed(2)).join(",");
    const lv = Math.min(4, Math.round((1 - Math.exp(-f.I / WK.consts.charI0)) * 4)), col = DEB_COL[f.kind] || "#6d6a64";
    objs.push({ cache: f.key + ":c" + lv, rev: 0, m: debScale(WK.matrix(f), f), parts: () => [box(-f.h[0], f.h[0], -f.h[1], f.h[1], -f.h[2], f.h[2], lv ? mixHex(col, SOOT, (lv / 4) * 0.85) : col, { mat: DEB_MAT[f.kind] || "matte", bevel: 0 })] });
  }
  skinDraw(objs);
  // the lamps' lenses: lit while the power is on where they hang (a key swap, not a re-mesh)
  for (const b of LIGHTS) if (!b.broken && inView(b.pos, 1)) { const sd = b.pos[1] < 0 ? 1 : -1, on = powered(b.cell); objs.push({ cache: "lens-" + (on ? "on" : "off") + (sd > 0 ? "+" : "-"), rev: 0, m: xT(b.pos[0], b.pos[1], b.pos[2]), parts: () => [box(-0.55, 0.55, Math.min(0.06 * sd, 0.08 * sd), Math.max(0.06 * sd, 0.08 * sd), -0.05, 0.04, on ? MC.lamp : "#4d4b45", on ? { mat: "plastic", bevel: 0, emit: ["#ffe2b0", 1.25] } : { mat: "plastic", bevel: 0 })] }); }
  for (let k = 0; k < 2; k++) { const sg = k ? -1 : 1; add("m-door" + k, xMul(xT(SX, YR - sg * 3.6, 1.5), xRx(sg * WK.doors.a[k])), () => DOOR_LEAF(sg), [SX, YR, 2], 6); }
}
// a flying piece on a phone's small stage is drawn at least about 3 px across (scaled up to 2.5 times: drawn, not physics)
function debScale(m, f) {
  if (!phone()) return m;
  const fs = (stage.clientWidth || D.W) / D.W, px = 2 * Math.max(f.h[0], f.h[1], f.h[2]) * E.px() * fs, k = clamp(3 / Math.max(1e-3, px), 1, 2.5);
  return k > 1.01 ? xMul(m, xS(k, k, k)) : m;
}
// charring: a colour taken towards soot (k 0 to 1); a part list (or a function giving one) with every colour so taken, lamps out
const SOOT = "#1c1a18";
const mixHex = (a, b, k) => { const p = (h, i) => parseInt(h.slice(i, i + 2), 16), c = [1, 3, 5].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k)); return "#" + c.map((v) => (v < 16 ? "0" : "") + v.toString(16)).join(""); };
function burnt(parts, lv) {
  const k = (lv / 4) * 0.85, list = typeof parts === "function" ? parts() : parts, dk = (c) => (typeof c === "string" && c.length === 7 ? mixHex(c, SOOT, k) : c);
  return [].concat(list).map((q) => (!q ? q : q.parts ? Object.assign({}, q, { parts: burnt(q.parts, lv) }) : Object.assign({}, q, { col: dk(q.col), cap: dk(q.cap), emit: undefined })));
}
// the debris's colours and finishes, by what it came from
const DEB_COL = { stopping: MC.block, seal: "#9c968a", beltBay: "#3d4046", rollers: MC.galv, light: MC.lampBody, cable: MC.cableHV, ventTube: MC.vent, mesh: MC.mesh, support: "#5d6d78", binPlate: "#6f757b", deckPlate: "#a8452f", fanPlate: "#8e959b" };
const DEB_MAT = { stopping: "concrete", seal: "concrete", beltBay: "rubber", rollers: "steel", cable: "rubber", ventTube: "plastic", mesh: "steel", support: "paint", binPlate: "steel", deckPlate: "paint", fanPlate: "steel", light: "plastic" };
// one leaf of the upcast's explosion doors, in its hinge's frame (sg 1: hinged on the -y side, lying towards +y)
const DOOR_LEAF = (sg) => [box(-3.6, 3.6, sg > 0 ? 0 : -3.6, sg > 0 ? 3.6 : 0, -0.5, 0, "#6c7378", { mat: "steel", bevel: 0 }), box(-3.3, 3.3, sg > 0 ? 0.3 : -3.3, sg > 0 ? 3.3 : -0.3, 0, 0.2, "#5d656c", { mat: "steel", bevel: 0 })];
// glows, beacons, status lights and the dust: sprites, drawn every frame (they don't cast or take shadows)
function sprites() {
  if (window.__mk2skip) return;
  const glow = lightTheme ? 0.35 : 0.55;
  // (a light goes out when the blast's pressure reaches it, and they all stay out once it is over: the power is gone)
  for (const b of LIGHTS) if (!b.broken && powered(b.cell) && inView(b.pos, 1)) E.sprite([b.pos[0], b.pos[1] + 0.25, b.pos[2]], 0.9, "#ffe6bf", glow, true, 1);
  // the carrier's headlights, parked with them on (out once the blast has reached it)
  { const Mp = P.byId.carrier.m; if (powered(CARRIER_CELL) && inView([Mp[9], Mp[10], Mp[11]], 4)) for (const y of [0.55, -0.55]) E.sprite(xApply(Mp, [MINE_SPEC.carrier.L / 2 + 0.25, y, 0.8]), 1.0, "#ffe9c4", lightTheme ? 0.35 : 0.6, true, 1); }
  const Ms = P.byId.supply.m;
  if (beaconOn() && inView([Ms[9], Ms[10], Ms[11]], 4)) E.sprite(xApply(Ms, [MINE_SPEC.supply.L / 2 - 0.9, 0, 1.95]), 1.2, "#ffa21a", 0.7, true, 1);
  // the methane monitor's lamps (on the rib by the face and on the miner's head): green blinking when all is well, red
  // flashing when it has cut the power, amber when it is bypassed and reading gas; a covered one shows nothing
  const ms = S.dead ? "" : monState(), lamp = ms === "ok" ? ((ST0.t % 2) < 0.25 ? "#3cff70" : "") : ms === "tripped" ? ((S.t % 0.5) < 0.25 ? "#ff3b30" : "") : ms === "alarm" || ms === "warn" ? ((S.t % 0.5) < 0.25 ? "#ffb21a" : "") : ms === "bypassed" ? ((ST0.t % 2) < 0.25 ? "#ffb21a" : "") : "";
  if (lamp && inView([397, -2.5, F + 2.6], 2)) { E.sprite([396.9, -2.5, F + 2.62], ms === "ok" || ms === "bypassed" ? 0.35 : 0.6, lamp, 0.9, true, 1); E.sprite(xApply(P.byId.miner.m, [1.99, 1.22, 1.74]), ms === "ok" || ms === "bypassed" ? 0.3 : 0.5, lamp, 0.9, true, 1); }
  if (blastSeen || RP) blastSprites(); else gasSprites();
  const dust = lightTheme ? "#6b665e" : "#a39d92";
  for (const q of MOTES) { const f = q.age / q.life, a = 0.5 * Math.min(1, q.age * 3) * (1 - f); if (a > 0.01) E.sprite(q.p, q.r * (1 + f), dust, a, false, 0); }
}
// the methane, cell by cell: soft blobs under the roof (methane is lighter than air), more opaque the more there is, green
// while it is too lean to burn, orange in the flammable range (4.4 to 17 %), purple when too rich; blended across each edge
// so nothing shows as a box. Nothing below 0.3 %, so a safe mine looks clear. Not additive, so it reads in both themes.
const GAS_COL = [[0, [120, 214, 140]], [0.034, [150, 220, 120]], [0.05, [255, 150, 50]], [0.16, [255, 120, 40]], [0.19, [176, 124, 255]], [1, [176, 124, 255]]];
// the colours, worked out once: one for every 0.1 % from 0 to 25 % (the engine takes an [r, g, b] in 0 to 1 as it is)
const GAS_LUT = [];
for (let q = 0; q <= 250; q++) {
  const c = q / 1000; let k = 1; while (k < GAS_COL.length - 1 && GAS_COL[k][0] < c) k++;
  const [c0, a] = GAS_COL[k - 1], [c1, b] = GAS_COL[k], f = Math.min(1, Math.max(0, (c - c0) / (c1 - c0)));
  GAS_LUT.push([0, 1, 2].map((j) => (a[j] + (b[j] - a[j]) * f) / 255));
}
const gasCol = (c) => GAS_LUT[Math.min(250, Math.round(c * 1000))];
const GAS_AT = L.cells.map((c) => { const sg = L.segs[c.seg]; return sg.kind === "shaft" ? [c.x, c.y, c.z] : [c.x, c.y, F + RH - 0.75]; });
const GAS_CUT = 0.003, GAS_MAX = 260, gasIn = [];
// (the old workings aren't ventilated, so the ventilation leaves them out: behind an intact seal they hold the blast's
// sealed-area methane, BLAST.sealCH4, which is what a blast would find there)
const SEALED_CELL = L.cells.map((c) => L.segs[c.seg].sealed ? 1 : 0);
const gasOf = (i) => (SEALED_CELL[i] ? (sealGone ? 0 : BLAST.sealCH4) : V.ch4[i]);
// opacity ramps up from nought at the cut-off, so a cell fades in rather than popping. When many cells are in view (a long
// stretch of gassy roadway), only every second or third is drawn, each a little bigger and stronger to make up for it.
function gasSprites() {
  const ch = V.ch4; gasIn.length = 0;
  for (let i = 0; i < ch.length; i++) if (gasOf(i) > GAS_CUT && inView(GAS_AT[i], 2)) gasIn.push(i);
  const every = Math.max(1, Math.ceil(gasIn.length / GAS_MAX)), grow = Math.sqrt(every);
  for (let k = 0; k < gasIn.length; k += every) {
    const i = gasIn[k], c = gasOf(i), f = Math.min(1, (c - GAS_CUT) / 0.06), a = Math.min(0.85, 0.7 * Math.pow(f, 0.7) * (every > 1 ? 1.25 : 1));
    E.sprite(GAS_AT[i], (1.8 + 0.8 * f) * grow, gasCol(c), a, false, 0);
  }
  S.gasDrawn = Math.ceil(gasIn.length / every); S.gasIn = gasIn.length;
}
// ---------------- the blast, drawn from its state ----------------
// Everything here is drawn from the blast's state (B, or the replay's recording of it) and timed on the blast's own clock
// (B.t, or the replay's time on it), never the page's: the blast can run behind the clock, and the drawing stays with it.
// What is drawn, and from what (README, "The blast you see"):
// - the methane still unburnt, as the haze before the blast; the coal dust the blast lifts (dark), ahead of the flame
// - the flame: feathered tongues coloured by the gas's temperature, with soot over a deflagration
// - a detonation: a thin, white-hot front with a shock ring round the roadway
// - the pressure front: a ring round the section where the blast's pressure (5 kPa) has just arrived and the next cell's
//   hasn't, its weight by the overpressure (banded), so the pressure is seen arriving ahead of the flame
// - the burnt gas: a glow while it is hot, then smoke and afterdamp (darker where coal burnt), which stay once it is over
// - out of the collars: puffs carried up by the gas leaving each collar (its speed and temperature, from the solver), slowing
//   and cooling as the jet spreads (as the wreck's collar jet: the exit speed for 6 diameters, then falling off as D / z)
// - a flash and a shake when the blast reaches the camera's area, by the overpressure there (banded)
// Drawn, not solved: the sprites' shapes and sizes, the jitter of the shake, the ring's look, and the puffs (where they go
// comes from the jet; how they look is ours).
const G = gasState(B.N), REC = makeRecorder(B, WK, P);
const BN = B.N, BSEG = B.cells.seg, bTP = B.cells.btP, bTF = B.cells.btF, bTD = B.cells.btD;
// per blast cell: where its sprites go (a roadway's middle, a shaft's axis), its segment, axis and area
const BC = [];
for (let b = 0; b < BN; b++) {
  const sg = L.segs[BSEG[b]], sh = sg.kind === "shaft", ax = sh ? "z" : Math.abs(sg.p1[0] - sg.p0[0]) > 1 ? "x" : "y";
  const dir = Math.sign(ax === "x" ? sg.p1[0] - sg.p0[0] : ax === "y" ? sg.p1[1] - sg.p0[1] : sg.p1[2] - sg.p0[2]) || 1; // (the segment's way along its axis: the gas's u is along it)
  BC.push({ p: sh ? [B.bx[b], B.by[b], B.bz[b]] : [B.bx[b], B.by[b], F + RH * 0.5], kind: sg.kind, ax, dir, area: L.cells[B.members[b][0]].area, seg: BSEG[b], sh, sealed: !!sg.sealed });
}
const SPR_CAP = () => (phone() ? 420 : 900);
// the gas's glow by its temperature, from dull red to white (one colour per 20 K, from 600 K)
const T_COL = [[600, [70, 8, 2]], [800, [140, 24, 6]], [1000, [200, 50, 10]], [1300, [250, 95, 22]], [1700, [255, 145, 45]], [2100, [255, 195, 95]], [2600, [255, 235, 180]], [3200, [250, 248, 240]]];
const T_LUT = [];
for (let T = 600; T <= 3200; T += 20) { let k = 1; while (k < T_COL.length - 1 && T_COL[k][0] < T) k++; const [t0, a] = T_COL[k - 1], [t1, c] = T_COL[k], f = clamp((T - t0) / (t1 - t0), 0, 1); T_LUT.push([0, 1, 2].map((j) => (a[j] + (c[j] - a[j]) * f) / 255)); }
const tCol = (T) => T_LUT[clamp(Math.round((T - 600) / 20), 0, T_LUT.length - 1)];
// the overpressure in bands (5, 20, 100, 300 kPa, 1 MPa): what the flash, the shake and the boom go by
const BANDS = [5e3, 20e3, 100e3, 300e3, 1e6];
const bandOf = (dp) => { let k = 0; while (k < 5 && dp >= BANDS[k]) k++; return k; };
// the visuals' clock: the blast's (or the replay's), and once the blast is over the page's time since
const vt = () => (RP ? RP.t : B.t + S.after);
const reachedAt = (b, v) => bTP[b] <= v || bTF[b] <= v;
// is a layout cell's light still lit? until the blast's pressure gets there; all out once it is over (the power is gone)
const powered = (cell) => !blastSeen || (!(cell >= 0 && reachedAt(B.map[cell], vt())) && (RP || B.active));
const CARRIER_CELL = L.cellAt(P.byId.carrier.m[9], P.byId.carrier.m[10], DM.zc);
// the supply vehicle's beacon turns (on the shift's clock before the blast, on the blast's during it) until the blast reaches it
const SUPPLY_CELL = L.cellAt(P.byId.supply.m[9], P.byId.supply.m[10], DM.zc);
const beaconOn = () => (!blastSeen ? Math.sin(ST0.beacon) > 0.2 : powered(SUPPLY_CELL) && Math.sin(ST0.beacon + vt() * 9.4) > 0.2);
// the belt bays by place, to keep coal off the belt where its bay has gone
const BAYS = P.breakables.filter((b) => b.kind === "beltBay");
const bayBroken = (x) => { const k = Math.floor((x - BAYS[0].x0) / (BAYS[0].x1 - BAYS[0].x0)), b = BAYS[k]; return !!(b && b.broken); };
// the frame's gas: from the blast as it is, or from the recording at the replay's time
let gasLive = -1;
function frameGas() {
  if (RP) { REC.gasAt(RP.t, G); gasLive = -1; return; }
  if (!blastSeen) return;
  if (B.active || gasLive !== B.steps) { liveGas(B, WK, G, true); gasLive = B.steps; }
}
// what the camera's area sees this frame (for the flash, the shake and the sound)
const VIEW = { pmax: 0, flame: 0, det: 0, n: 0 };
const SPR_IDX = new Int32Array(BN), SPR_KEY = new Float64Array(BN);
function blastSprites() {
  const v = vt(), cap = SPR_CAP(), ph = phone(), after = !RP && !B.active ? Math.exp(-S.after / 8) : 1; // (the glow fades once the solver stops: drawn)
  let n = 0; VIEW.pmax = 0; VIEW.flame = 0; VIEW.det = 0; VIEW.n = 0; VIEW.pcell = null; VIEW.fcell = null; VIEW.dcell = null;
  // (the cells in view, nearest the camera's target first: when the sprite cap is reached, as it is on a phone, it is the
  // edges of the picture that go without, not whichever roadway comes last in the mine's cell order, such as the old workings)
  const o = E.view.off || E.goal.off || [0, 0, 0];
  let m = 0;
  for (let b = 0; b < BN; b++) { const p = BC[b].p; if (!inView(p, 4)) continue; SPR_IDX[m++] = b; SPR_KEY[b] = (p[0] - o[0]) * (p[0] - o[0]) + (p[1] - o[1]) * (p[1] - o[1]) + (p[2] - o[2]) * (p[2] - o[2]); }
  const order = SPR_IDX.subarray(0, m).sort((x, y) => SPR_KEY[x] - SPR_KEY[y]);
  for (let q = 0; q < m; q++) {
    const b = order[q], c = BC[b], p = c.p;
    VIEW.n++;
    const dp = G.dp[b], T = G.T[b], fl = G.flame[b], dt = G.det[b], bu = G.burnt[b], du = G.dust[b], X = G.X[b], odd = b & 1;
    if (reachedAt(b, v) && dp > VIEW.pmax) { VIEW.pmax = dp; VIEW.pcell = p; }
    if (fl > 0.05) VIEW.flame = 1;
    if (dt > 0.05) VIEW.det = 1;
    if (n > cap) continue;
    const roof = c.sh ? p : [p[0], p[1], F + RH - 0.8];
    // the methane still unburnt (as before the blast: green lean, orange in its range, purple rich)
    if (X > GAS_CUT && bu < 0.6 && !(ph && odd)) { const f = Math.min(1, (X - GAS_CUT) / 0.06); E.sprite(roof, (2.4 + 1.0 * f) * (ph ? 1.3 : 1), gasCol(X), Math.min(0.85, 0.7 * Math.pow(f, 0.7)) * (1 - bu), false, 0); n++; }
    // the coal dust the blast has lifted: dark clouds across the section, ahead of the flame (it burns in it)
    if (du > 0.01) { const a = Math.min(0.85, du / 0.1) * (fl > 0.05 ? 0.4 : 1); for (const s of [-1, 1]) E.sprite(across(c, s * 1.3, -0.2), 2.5, lightTheme ? "#2e261e" : "#3b3027", a, false, 0); n += 2; }
    // fire: the flame, and the burnt gas while it is hot enough to glow (a dust explosion's products leave the flame at 1,500
    // to 2,000 K): tongues across the section coloured by the gas's temperature, flickering on the blast's clock, with an
    // orange wash on the rock round them, and soot rolling off a deflagration and a coal flame
    const heat = Math.max(fl > 0.05 ? 0.75 + 0.25 * fl : 0, bu > 0.3 ? clamp((T - 900) / 900, 0, 1) * bu * after : 0);
    if (heat > 0.04 && dt <= 0.05) {
      if (!VIEW.fcell && fl > 0.05) VIEW.fcell = p;
      // (the colour goes by the temperature up to 2,100 K, so only a detonation is drawn white; the flame's body is drawn
      // over the scene, not added to it, with one small glowing core, so it keeps its colour; each tongue sits somewhere
      // along its cell (no picket), sized by how hot it is and whether it is burning, with two smaller, dimmer ones trailing
      // downstream where the gas carries them in 4 and 10 ms)
      const fk = Math.floor(v * 40), burning = fl > 0.05, Tc = Math.min(2100, Math.max(T, burning ? 1300 : 0)), col = tCol(Tc);
      const tongue = burning || T > 1400 ? 2 : 1, sz = (1.2 + 0.9 * clamp((T - 900) / 1200, 0, 1)) * (burning ? 1.15 : 0.85), uu = G.u[b] * c.dir;
      for (let k = 0; k < 2; k++) {
        const sd = k ? 1 : -1, j = hashN(b * 2 + k, fk), a = (hashN(b, fk + k) - 0.5) * B.dxc[b], w = sd * (0.9 + 0.8 * j);
        E.sprite(at(c, a, w, -0.9 + 0.5 * j), sz * (0.85 + 0.3 * j), col, (tongue === 2 ? 0.75 : 0.4) * heat, false, tongue);
        if (Math.abs(uu) > 20 && !(ph && k)) for (const [tau, f] of [[0.004, 0.7], [0.01, 0.45]]) E.sprite(at(c, a + uu * tau, w * 0.8, -0.6), sz * f, col, (tongue === 2 ? 0.55 : 0.3) * heat * f, false, tongue);
      }
      // (the core by the flame flag: the burning front glows hot, the burnt gas behind falls back to its own cooler colour)
      E.sprite(at(c, 0, 0, -0.3), 0.9 + 1.6 * fl, col, (0.25 + 0.5 * fl) * heat, true, 1);
      if ((burning || du > 0.02) && dt < 0.5) E.sprite(at(c, -0.4 * Math.sign(uu || 1), 0, 1.0), 2.2, "#16120f", 0.45 * heat, false, 0);
      n += 8;
    }
    // a detonation: a thin front of its own hue, blue-white (its thick ring is drawn with the pressure fronts)
    if (dt > 0.05) { if (!VIEW.dcell) VIEW.dcell = p; E.sprite(p, 3.0, "#e4f0ff", dt, true, 1); E.sprite(p, 6, "#8fb6ff", 0.4 * dt, true, 1); for (const sd of [-1, 1]) E.sprite(across(c, sd * 1.5, 0), 2.0, "#cfe3ff", 0.8 * dt, false, 2); n += 4; }
    // smoke and afterdamp: the burnt gas as it cools, darker where coal burnt; it stays (once it is over nothing moves the air)
    // (in a shaft, seen against the dark, a paler smoke up its axis, with a faint glow where it is over 700 K)
    if (bu > 0.12 && heat < 0.6 && !(ph && odd)) { E.sprite(roof, (c.sh ? 3.6 : 3.2) * (ph ? 1.3 : 1), c.sh ? "#6a6058" : G.coke[b] > 0.05 || du > 0.02 ? "#1d1916" : "#4a443d", Math.min(0.7, 0.8 * bu) * (1 - heat), false, 0); n++; }
    if (c.sh && bu > 0.12 && T > 700 && heat < 0.3) { E.sprite(p, 3.2, tCol(T), Math.min(0.3, (T - 700) / 1500) * after, true, 1); n++; }
  }
  S.sprBlast = n;
  shockRings(v);
  plumeSprites(v);
  // where it lit: a flash in the first quarter second of the blast
  if (B.ignited >= 0 && v < 0.25) { const p = BC[B.map[B.ignited]].p, u = v / 0.25; E.sprite(p, 1.5 + 8 * Math.sqrt(u), "#ffd27a", 0.95 * (1 - u), true, 1); E.sprite(p, 1 + 3 * u, "#fff6dc", 0.9 * (1 - u) * (1 - u), true, 1); }
}
// a point in a cell: a metres along its axis, s across, dz up from its middle
function at(c, a, s, dz) { const q = across(c, s, dz); if (c.ax === "x") q[0] += a; else if (c.ax === "y") q[1] += a; else q[2] += a; return q; }
// a point in a cell's section: s metres across it (sideways in a roadway, along y in a shaft) and dz up from its middle
function across(c, s, dz) { const p = c.p; return c.sh ? [p[0] + s, p[1], p[2] + dz] : c.ax === "x" ? [p[0], p[1] + s, p[2] + dz] : [p[0] + s, p[1], p[2] + dz]; }
// the section's outline across a cell: a rectangle across a roadway, a circle across a shaft
function ring(c, col, w, a) {
  const p = c.p, pts = [];
  if (c.sh) for (let k = 0; k <= 12; k++) { const q = (k / 12) * 2 * Math.PI; pts.push([p[0] + SR * Math.cos(q), p[1] + SR * Math.sin(q), p[2]]); }
  else { const lo = F + 0.05, hi = TOP - 0.05; for (const [s, z] of [[-1, lo], [1, lo], [1, hi], [-1, hi], [-1, lo]]) pts.push(c.ax === "x" ? [p[0], p[1] + s * (HW - 0.05), z] : [p[0] + s * (HW - 0.05), p[1], z]); }
  for (let k = 0; k < pts.length - 1; k++) E.line(pts[k], pts[k + 1], w, col, a, true);
}
// the pressure fronts: a cell the pressure (5 kPa) reached in the last 30 ms whose neighbour along its segment it hasn't yet
function shockRings(v) {
  let n = 0;
  for (let b = 0; b < BN; b++) {
    const t = bTP[b]; if (!(t <= v) || v - t > 0.03) continue;
    const c = BC[b], nx = b + 1 < BN && BSEG[b + 1] === c.seg ? b + 1 : -1, pv = b > 0 && BSEG[b - 1] === c.seg ? b - 1 : -1;
    if (!((nx >= 0 && !(bTP[nx] <= v)) || (pv >= 0 && !(bTP[pv] <= v)))) continue;
    const k = bandOf(G.dp[b]); if (!k || !inView(c.p, 6)) continue;
    const det = G.det[b] > 0.05 || (bTD[b] <= v && v - bTD[b] < 0.004), fade = 1 - (v - t) / 0.03;
    // (2 to 4 stage pixels by the band, more on a phone's small stage; a detonation's 5, in its own blue-white)
    const wk = phone() ? 1.6 : 1;
    ring(c, det ? "#dcebff" : "#e2ecff", det ? 5 * wk : Math.max(2, 1.4 + 0.6 * k) * wk, Math.min(1, (det ? 1 : 0.45 + 0.15 * k) * fade));
    // (and a pale sheet across the section, and the ripple behind it: the cells it reached in the last 30 ms, fading, with the
    // dust the flow behind the front has lifted off the floor, from the cells' lifted dust: what you would actually see)
    for (const s of [-1, 1]) E.sprite(across(c, s * 1.2, 0), 2.4, "#dce6f4", 0.07 * k * fade, true, 0);
    const back = nx >= 0 && !(bTP[nx] <= v) ? -1 : 1;
    for (let j = 1; j <= 3; j++) {
      const o = b + back * j * 2; if (o < 0 || o >= BN || BSEG[o] !== c.seg || !(bTP[o] <= v)) break;
      ring(BC[o], "#e2ecff", 1.2 * wk, (0.3 + 0.1 * k) * fade * (1 - j / 4));
      if (G.dust[o] > 0.004) for (const s of [-1, 1]) E.sprite(at(BC[o], 0, s * 1.3, -1.0), 1.9, lightTheme ? "#5a4c3c" : "#6e604f", Math.min(0.75, G.dust[o] / 0.05), false, 0);
    }
    if (++n > 24) break;
  }
}
// ---- the collars: what the gas leaving each one carries up ----
const COLLARS = ["shaftW", "shaftF"].map((nm) => { const sg = L.segs.find((q) => q.name === nm); return { name: nm, label: nm === "shaftW" ? "winding shaft" : "upcast", b: B.map[sg.cells[sg.n - 1]], x: sg.p1[0], y: sg.p1[1], fire: Infinity, puffs: [], acc: 0, seq: 0, tmixMax: 0, cmixMax: 0, burned: false, burning: false, Q: 0, fireV: 0 }; });
// Does what comes out of a collar burn once it meets the air outside (an afterburn: the collar fireball)? The solver stops at
// the collar, so this is checked here, per collar and frame, from the gas leaving it (ours, from the solver's state):
//   Yc, the unburnt coal dust per kg of gas; bu, its burnt share; T, its temperature
//   r = max(0, 10.5 Yc - (1 - bu)): the kg of outside air per kg of gas the coal still needs (10.5 kg of air burns a kg of
//     coal, about: ours); Tmix = (T + 293 r) / (1 + r) once it has taken that in; ymix = Yc / (1 + r), the coal dust per kg
//     of the mixture
//   it burns only if both: Tmix at least 833 K (560 C, a Pittsburgh coal dust cloud's autoignition temperature in the
//   1.2 L furnace: Conti, Cashdollar, Hertzberg and Liebman 1983, USBM RI 8798) and ymix at least the solver's lean limit
//   for coal, per kg as the solver takes it (BLAST.mec over the density of air at 293 K: about 66 g/kg). If it burns, the heat is the coal's mass flow times the solver's heat per kg of coal (B.qc), the
//   puffs are drawn burning at the mixture's adiabatic temperature, and the volume of the fireball is kept (all ours).
const AUTO_IGN = 833, LEAN_Y = (B.consts.mec * B.consts.R * B.consts.T0) / B.consts.p0, CP_GAS = (B.consts.gamma * B.consts.R) / (B.consts.gamma - 1);
function collarBurn(c, dv) {
  const b = c.b, T = G.T[b], rho = (B.consts.p0 + G.dp[b]) / (B.consts.R * T), Yc = G.dust[b] / rho, bu = G.burnt[b];
  // (the lean limit per kg of mixture, as the solver has it: its 80 g/m3 in air at 293 K, mec / rho0, about 66 g/kg)
  const r = Math.max(0, 10.5 * Yc - (1 - bu)), Tmix = (T + 293 * r) / (1 + r), rhoM = B.consts.p0 / (B.consts.R * Tmix), ymix = Yc / (1 + r), cmix = ymix * rhoM;
  if (Yc > 1e-4) { c.tmixMax = Math.max(c.tmixMax, Tmix); c.cmixMax = Math.max(c.cmixMax, cmix); c.ymixMax = Math.max(c.ymixMax || 0, ymix); }
  c.burning = Tmix >= AUTO_IGN && ymix >= LEAN_Y;
  if (!c.burning) return 0;
  c.burned = true;
  const mdot = Yc * rho * Math.max(0, G.u[b]) * DM.A0shaft;
  c.Q = Math.max(c.Q, mdot * B.qc); c.fireV += Math.max(0, G.u[b]) * DM.A0shaft * dv * (1 + r);
  return Tmix + ((cmix / rhoM) * B.qc) / CP_GAS;
}
const PUFF_V = 25, JET_L = 6 * DM.shaftD; // m3 of gas a puff stands for (ours); the jet's core length, 6 diameters (as wreck.js)
let plumeT = 0;
function resetPlumes(t) { plumeT = t; for (const c of COLLARS) { c.puffs.length = 0; c.acc = 0; c.seq = 0; } }
// the puffs, stepped on the blast's clock: emitted at the collar's volume flow while the gas goes out, carried up at the
// jet's speed for their height, cooling as the jet takes in air (the same D / z)
function stepPlumes(v) {
  const dv = v - plumeT; plumeT = v;
  if (!(dv > 0) || dv > 0.5) return;
  const cap = phone() ? 110 : 220;
  for (const c of COLLARS) {
    const b = c.b, u = G.u[b];
    if (u > 5 && reachedAt(b, v)) {
      const Tad = collarBurn(c, dv);
      c.acc += (u * DM.A0shaft * dv) / PUFF_V;
      while (c.acc >= 1) {
        c.acc -= 1; if (c.puffs.length >= cap) c.puffs.shift(); // (the oldest, highest one makes room)
        const s = c.seq++, h1 = hashN(s, 1), h2 = hashN(s, 2), h3 = hashN(s, 3);
        c.puffs.push({ z: 0.5 + u * dv * h3, u0: u, T0: Tad || G.T[b], bu: G.burnt[b], du: G.dust[b], fl: Tad ? 1 : G.flame[b], ox: h1 - 0.5, oy: h2 - 0.5, age: 0, h: h3 });
      }
    }
    for (let k = c.puffs.length - 1; k >= 0; k--) {
      const q = c.puffs[k], U = q.u0 * Math.min(1, JET_L / Math.max(1, q.z));
      q.z += U * dv; q.age += dv;
      if (q.age > 7 || q.z > 320 || U < 2) c.puffs.splice(k, 1);
    }
  }
}
function plumeSprites(v) {
  for (const c of COLLARS) for (const q of c.puffs) {
    // (the jet's half-width grows about 0.1 m per metre: Pope 2000, as wreck.js; a puff is drawn a little wider, soft-edged)
    const r = SR + 0.1 * q.z, x = c.x + q.ox * r, y = c.y + q.oy * r, p = [x, y, q.z];
    if (!inView(p, r)) continue;
    const dil = Math.min(1, JET_L / Math.max(JET_L, q.z)), T = 293 + (q.T0 - 293) * dil, fade = Math.max(0, 1 - q.age / 7), R = 1.5 * r;
    const smoke = q.bu > 0.5 ? (q.du > 0.005 ? "#1f1a16" : "#3b3530") : q.du > 0.003 ? "#6a5a48" : "#b9b5ab";
    // (thicker near the collar, where the jet is still narrow and dense)
    E.sprite(p, R, smoke, Math.min(0.85, (q.bu > 0.5 ? 0.4 : q.du > 0.003 ? 0.3 : 0.1) * (1 + 1.2 * Math.max(0, 1 - q.z / 30))) * fade, false, 0);
    // (glowing by its temperature: the gas leaves the collars at 700 to 950 K, a dull red in black smoke; flame only if the
    // solver has it burning at the collar)
    if (q.fl > 0.05) E.sprite(p, R * 0.8, tCol(Math.max(T, 1300)), 0.5 * fade, true, 2);
    else if (T > 720) E.sprite(p, R * 0.6, tCol(T), Math.min(0.16, (T - 720) / 1500) * fade, true, 1);
  }
}
// ---- flash, shake and sound: when the blast reaches what the camera is looking at ----
const flashEl = document.createElement("div");
flashEl.className = "cm-flash"; stage.appendChild(flashEl);
const shakeEls = [stage.querySelector(".mk-gl"), stage.querySelector(".mk-over")].filter(Boolean);
const VF = { key: "", band: 0, flame: 0, det: 0, ft: -1, fk: 0, fcol: "", st: -1, sk: 0, shaking: false };
// (the flash: at most 0.25, a radial glow centred on where it came from on the stage, gone in about 40 ms of the blast's
// clock; in the replay its time is scaled by the shot's speed, so it is as quick to the eye as it is live)
const FLASH_A = [0, 0.04, 0.08, 0.13, 0.19, 0.25], SHAKE_PX = [0, 1, 2, 4, 7, 11];
function viewFx() {
  if (!blastSeen && !RP) return;
  const v = vt(), key = S.area + (RP ? ":r" + RP.k : ""), k = bandOf(VIEW.pmax), area = S.area;
  // (a new look starts from what is there already: arriving somewhere the blast has been isn't a new blast)
  if (VF.key !== key) { VF.key = key; VF.band = k; VF.flame = VIEW.flame; VF.det = VIEW.det; }
  const delay = area === "surface" ? Math.hypot(SX - L.areas.surface.camera.target[0], (YI + YR) / 2 - L.areas.surface.camera.target[1]) / 343 : 0;
  const from = (p) => { if (!p) return; const q = E.project(p); VF.fx = clamp((100 * q[0]) / D.W, 0, 100); VF.fy = clamp((100 * q[1]) / D.H, 0, 100); };
  if (k > VF.band) { VF.band = k; VF.ft = v; VF.fk = FLASH_A[k] * 0.7; VF.fcol = "#e8eef8"; from(VIEW.pcell); VF.st = v; VF.sk = SHAKE_PX[k]; SND.boom(k, delay); }
  if (VIEW.flame && !VF.flame) { VF.flame = 1; VF.ft = v; VF.fk = Math.max(FLASH_A[Math.max(3, k)], 0.13); VF.fcol = "#ffb35c"; from(VIEW.fcell); }
  if (VIEW.det && !VF.det) { VF.det = 1; VF.ft = v; VF.fk = FLASH_A[5]; VF.fcol = "#dcebff"; from(VIEW.dcell); VF.st = v; VF.sk = SHAKE_PX[5]; SND.crack(delay); }
  const rate = RP ? RP.shots[RP.k].rate : 1, fa = VF.ft >= 0 ? VF.fk * Math.exp(-Math.max(0, v - VF.ft) / (0.04 * rate)) : 0;
  flashEl.style.opacity = fa > 0.01 ? fa.toFixed(3) : "0";
  if (fa > 0.01) flashEl.style.background = "radial-gradient(circle at " + (VF.fx || 50).toFixed(0) + "% " + (VF.fy || 50).toFixed(0) + "%, " + VF.fcol + " 0%, " + VF.fcol + "99 25%, transparent 75%)";
  const amp = still.matches || VF.st < 0 ? 0 : VF.sk * Math.exp(-Math.max(0, v - VF.st) / (0.25 * rate));
  if (amp > 0.3) { VF.shaking = true; const j = (frame * 7919) % 1000, tx = (hashN(j, 1) - 0.5) * 2 * amp, ty = (hashN(j, 2) - 0.5) * 2 * amp; for (const el of shakeEls) el.style.transform = "translate(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px)"; }
  else if (VF.shaking) { VF.shaking = false; for (const el of shakeEls) el.style.transform = ""; }
}
function quietFx() { flashEl.style.opacity = "0"; VF.ft = -1; VF.st = -1; VF.key = ""; if (VF.shaking) { VF.shaking = false; for (const el of shakeEls) el.style.transform = ""; } }
// ---- the sound (sound.js): the loops follow what runs where the camera is; the blast's sounds come from viewFx ----
const SND = makeSound();
let clatSeen = 0;
function soundMix() {
  if (!SND.on) return;
  const a = S.area, alive = !S.dead, under = a !== "surface", st = A.st, wv = Math.abs(st.winder.v || 0) / 12;
  const blast = (blastSeen && (B.active || RP)) ? Math.min(1, Math.log10(1 + VIEW.pmax / 1000) / 3 + (VIEW.flame ? 0.25 : 0)) : 0;
  SND.mix({ hum: alive ? (under ? 1 : 0.3) : 0, belt: alive && st.belt.running && (a === "haulage" || a === "pitbottom" || a === "face") ? (a === "face" ? 0.5 : 1) : 0, cut: alive && a === "face" ? st.miner.cutting || 0 : 0,
    fan: alive && SW.fan && a === "surface" ? 1 : 0, wind: alive && (a === "shaft" || a === "surface") ? wv : 0, rumble: blast });
  // debris: the pieces that have come away where the camera is looking since the last frame
  if (!RP && WK.events.length > clatSeen) {
    let n = 0;
    for (let k = clatSeen; k < WK.events.length; k++) { const e = WK.events[k]; if (e.kind === "break" || e.kind === "stopping" || e.kind === "ejecta" || e.kind === "headframe" || e.kind === "fan") { const br = P.breakables.find((q) => q.id === e.id); if (!br || inView(br.pos, 3)) n++; } }
    clatSeen = WK.events.length; SND.clatter(n);
  }
}
// ---- char on the roadways: the ribs and the floor darkened by how burnt the gas round them was, soot heaviest at the roof,
// cracked where it burnt longest, and the floor's dust coked where the flame burnt coal (wreck.js's char and coke, per 2 m)
const SKIN = (() => {
  const out = [], by = new Map();
  for (let b = 0; b < BN; b++) {
    const c = BC[b]; if (c.sh) continue;
    const x = B.bx[b], y = B.by[b];
    if (c.kind === "intake" && x < 10) continue; // (pit bottom: its floor is cut away there)
    const along = c.ax === "x" ? x : y, key = "sk:" + c.seg + ":" + Math.floor(along / 24);
    let ch = by.get(key);
    if (!ch) { ch = { key, cells: [], bb: [1e9, 1e9, F - 0.1, -1e9, -1e9, TOP], sig: "", rev: 0, parts: [] }; by.set(key, ch); out.push(ch); }
    ch.cells.push(b);
    const h = B.dxc[b] / 2 + 0.1, wx = c.ax === "x" ? h : HW + 0.1, wy = c.ax === "x" ? HW + 0.1 : h;
    ch.bb[0] = Math.min(ch.bb[0], x - wx); ch.bb[3] = Math.max(ch.bb[3], x + wx); ch.bb[1] = Math.min(ch.bb[1], y - wy); ch.bb[4] = Math.max(ch.bb[4], y + wy);
  }
  return out;
})();
const lv4 = (v) => Math.min(4, Math.round(v * 4));
// which ribs a cell has (the near rib of the intake and the heading is cut away at the floor), and none across an opening
function ribSides(b) {
  const c = BC[b], x = B.bx[b];
  if (c.sealed) return [];
  if (c.kind === "cut") return [-1, 1];
  const gap = DM.cuts.some((q) => Math.abs(x - q) < HW + 0.3);
  if (c.kind === "return") return gap ? [-1] : [-1, 1];
  return gap || (x > 23.5 && x < 32.5) ? [] : [-1];
}
// Each charred cell is drawn as shared unit pieces placed by a matrix (a floor plate, a rib on either side), meshed once per
// char step, coke step and crack pattern (skin:floor:{char}:{coke}, skin:rib:{char}:{cracks}): nothing is re-meshed as the
// char spreads, the right pieces are picked each frame
const SKIN_PARTS = new Map();
function skinUnit(key) {
  let o = SKIN_PARTS.get(key); if (o) return o;
  const q = key.split(":"), lc = +q[2], ro = { mat: "matte", bevel: 0 };
  o = [];
  if (q[1] === "floor") {
    const lk = +q[3], fl = mixHex(COL.floor, "#121110", Math.min(0.92, 0.17 * lc + 0.06 * lk));
    o.push(box(-1, 1, -HW + 0.05, HW - 0.05, 0.004, 0.03, fl, { mat: lk >= 2 ? "satin" : "matte", bevel: 0 }));
  } else {
    // a rib on the +y side of a 2 m unit cell, x -1 to 1, z from the floor: the lower part and the top metre (soot heaviest at
    // the roof), and crack pattern q[3] (0: none; 1 to 3: one to three jagged lines, where from a hash of the pattern: ours)
    const cr = +q[3], ZB = RH - 1.1, y0 = HW - 0.035, y1 = HW - 0.012;
    o.push(box(-1, 1, y0, y1, 0, ZB, mixHex(COL.dust, SOOT, 0.18 * lc), ro), box(-1, 1, y0, y1, ZB, RH - 0.02, mixHex(COL.dust, SOOT, Math.min(0.95, 0.22 * lc + 0.1)), ro));
    for (let j = 0; j < cr; j++) {
      let u = -0.7 + hashN(cr * 7 + j, 3) * 1.4, z = RH - 0.1 - hashN(cr * 7 + j, 9) * 0.6;
      for (let k = 0; k < 4 && z > 0.3; k++) {
        const dz = 0.3 + 0.35 * hashN(cr + k, j + 17), du = (hashN(cr + k, j + 29) - 0.5) * 0.5;
        o.push(box(u - 0.025, u + 0.025, y0 - 0.008, y0, z - dz, z, "#0b0a09", ro)); z -= dz;
        o.push(box(Math.min(u, u + du) - 0.02, Math.max(u, u + du) + 0.02, y0 - 0.008, y0, z - 0.025, z + 0.025, "#0b0a09", ro)); u += du;
      }
    }
  }
  SKIN_PARTS.set(key, o); return o;
}
// per blast cell: its floor's matrix and its ribs' (by side), fixed
const SKIN_M = new Map();
function skinMats(b) {
  let o = SKIN_M.get(b); if (o) return o;
  const c = BC[b], X = c.ax === "x", sc = xS(B.dxc[b] / 2, 1, 1), base = xT(B.bx[b], B.by[b], F);
  o = { floor: xMul(base, xMul(xRz(X ? 0 : Math.PI / 2), sc)), ribs: ribSides(b).map((sd) => xMul(base, xMul(xRz(X ? (sd > 0 ? 0 : Math.PI) : sd > 0 ? -Math.PI / 2 : Math.PI / 2), sc))) };
  SKIN_M.set(b, o); return o;
}
function skinDraw(objs) {
  if (!blastSeen && !RP) return;
  for (const ch of SKIN) {
    if (!onScreen(ch.bb)) continue;
    for (const b of ch.cells) {
      const lc = lv4(G.char[b]), lk = lv4(G.coke[b]); if (!lc && !lk) continue;
      const M = skinMats(b), fk = "skin:floor:" + lc + ":" + lk;
      objs.push({ cache: fk, rev: 0, m: M.floor, parts: () => skinUnit(fk) });
      if (!lc) continue;
      const rk = "skin:rib:" + lc + ":" + (lc >= 3 ? Math.min(3, lc - 2 + (b % 2)) : 0);
      for (const m of M.ribs) objs.push({ cache: rk, rev: 0, m, parts: () => skinUnit(rk) });
    }
  }
}
function clearSkins() {}
// the dressing round the roadways (belt, supports, fittings, the brattice): darkened by the char where it stands (in three
// steps, so a chunk is re-meshed at most twice as the blast goes through), and with its lamps dark once the blast is over
const DZ_CELL = new Map();
for (const b of P.breakables) if (b.cell >= 0 && !DZ_CELL.has(b.chunk)) DZ_CELL.set(b.chunk, b.cell);
// (from the wreck's own char, which in a replay is the final one: the replay doesn't re-mesh the dressing for char)
function dressLv(name) { const c = DZ_CELL.get(name); if (!(blastSeen || RP) || c === undefined) return 0; const v = WK.char(c); return v > 0.8 ? 4 : v > 0.3 ? 2 : 0; }
const dressDead = () => S.dead && !B.active && !RP;
// (dead: the pools of light the lamps threw on the floor go; the refuge chamber's light is battery-backed and stays)
function deadParts(list) { return [].concat(list).filter((q) => q && !q.blob).map((q) => (q.parts ? Object.assign({}, q, { parts: deadParts(q.parts) }) : q)); }
function dressLook(parts, name) { const lv = dressLv(name), dead = dressDead(); let o = parts; if (dead) o = deadParts(o); if (lv) o = burnt(o, lv); return { parts: o, lv, dead }; }
// (checked a few chunks a frame: a chunk on screen whose char step or lamps have changed goes into the rebuild queue)
function dressCheck() {
  if (!blastSeen || RP) return;
  for (const c of CHUNKS) { if (!c.key.startsWith("dz") || !c.shown) continue; const nm = c.name.split("|")[0]; if (dressLv(nm) !== (c.lv || 0) || dressDead() !== !!c.dead) dressQ.add(nm); }
}
// ---------------- the chase camera, the marks and the replay ----------------
// The chase: once something lights, the camera follows the blast from area to area in the order it reaches them (its
// pressure or its flame in what the area's camera looks at), holding each for at least CH_DWELL of the blast's clock (but a
// detonation in view somewhere not yet visited takes it at once), so it ends at the surface for what comes out of the
// collars. Any hand on the view (an area button, a drag, the keys) stops it.
const CH_DWELL = 0.2, CH = { log: [], done: new Set(), ev: 0, lastIn: {} };
// what each area's camera looks at: the area's own cells within about half its span of its target (all of them where none
// is that close: the surface, whose cells are the shafts' top 10 m)
const VIEWCELLS = {};
for (const a of Object.keys(L.areas)) {
  const cam = L.areas[a].camera, r = 0.55 * cam.dist, own = [], near = [];
  for (let b = 0; b < BN; b++) { if (BC[b].area !== a) continue; own.push(b); const p = BC[b].p; if (Math.hypot(p[0] - cam.target[0], p[1] - cam.target[1], p[2] - cam.target[2]) < r) near.push(b); }
  VIEWCELLS[a] = near.length ? near : own;
}
// when the blast (its pressure or its flame) first reached what each area's camera looks at
function arrivals() {
  const t = {};
  for (const a in VIEWCELLS) { let x = Infinity; for (const b of VIEWCELLS[a]) x = Math.min(x, bTP[b], bTF[b]); if (x < Infinity) t[a] = x; }
  return t;
}
// The chase cuts (no glide: a glide runs on the page's clock and would arrive after the blast had gone). An area holds at
// least CH_DWELL, and while what happens there is still happening: a machine or conveyance in its view still moving, or
// one of its marks in the last CH_AFTER; at most CH_HOLD. A detonation in view somewhere not yet visited takes the camera
// at once. The shaft is passed over unless a machine, a conveyance or a flame is in its view.
const CH_HOLD = 0.8, CH_AFTER = 0.3, MARK_KINDS = { stopping: 1, seal: 1, shaft: 1, thrown: 1, moved: 1, lifted: 1, landed: 1, doors: 1, fan: 1, headframe: 1, launch: 1 };
const inViewOf = (a, p) => { const cam = L.areas[a].camera, tg = cam.target; return Math.hypot(p[0] - tg[0], p[1] - tg[1], p[2] - tg[2]) < 0.55 * cam.dist; };
function bodyBusy(a) {
  for (const bd of WK.bodies) {
    const m = P.byId[bd.id].m; if (!inViewOf(a, [m[9], m[10], m[11]])) continue;
    if (bd.mode === "free" ? !bd.free.sleep && Math.hypot(bd.free.vel[0], bd.free.vel[1], bd.free.vel[2]) > 0.5 : Math.abs(bd.v || 0) > 0.3) return true;
  }
  return false;
}
function bodyIn(a) { for (const bd of WK.bodies) { const m = P.byId[bd.id].m; if (inViewOf(a, [m[9], m[10], m[11]])) return true; } return false; }
const shaftEmpty = () => !bodyIn("shaft") && !VIEWCELLS.shaft.some((b) => G.flame[b] > 0.05); // (nothing moving or burning in the shaft's view)
// the latest mark in each area so far (from the wreck's events as they come)
function markAreas() {
  for (; CH.ev < WK.events.length; CH.ev++) {
    const e = WK.events[CH.ev]; if (!MARK_KINDS[e.kind]) continue;
    const it = P.byId[e.id], br = it ? null : P.breakables.find((q) => q.id === e.id);
    const area = it ? (L.cells[L.cellAt(it.m[9], it.m[10], DM.zc)] || { area: "pitbottom" }).area : br ? br.area : "surface";
    CH.lastIn[area] = Math.max(CH.lastIn[area] || 0, e.t);
  }
  // (Gertie's launch is one too, in pit bottom)
  for (const m of MARKS_EXTRA) if (MARK_KINDS[m.kind] && L.areas[m.area]) CH.lastIn[m.area] = Math.max(CH.lastIn[m.area] || 0, m.t);
}
function chaseStep() {
  if (gertieChase()) return; // (her flight takes the camera once the blast chase has had the surface: below)
  if (!S.chase || RP || !blastSeen || !B.active) return;
  markAreas();
  const v = B.t, last = CH.log.filter((q) => !q.skip).pop(), arr = arrivals();
  let best = null;
  // (an empty shaft is passed over before it can pre-empt anything: a detonation in it would otherwise cut the last area
  // short for nothing, and the chase would log that area twice in a row)
  for (const a in VIEWCELLS) {
    if (CH.done.has(a) || !(arr[a] <= v) || !VIEWCELLS[a].some((b) => bTD[b] <= v)) continue;
    if (a === "shaft" && shaftEmpty()) { CH.done.add(a); CH.log.push({ area: a, t: v, arr: arr[a], skip: true }); continue; }
    best = a;
  }
  // (a detonation that cuts away from an area shown for less than CH_DWELL gives it back: the chase comes back to it next)
  // (never one that was itself a detonation's pre-emptor: it has its CH_DWELL first, so two detonations in view
  // can't take the camera from each other every frame)
  if (best && last && v - last.t < CH_DWELL) { if (last.det) return; last.preempted = true; CH.done.delete(last.area); }
  let byDet = !!best;
  if (!best && last) {
    const held = v - last.t, lm = CH.lastIn[last.area];
    let hold = CH_DWELL;
    // (an area come back to after a detonation cut it short holds just CH_DWELL: its look, not a stay)
    if (!last.again && lm >= last.t - CH_AFTER) hold = Math.max(hold, lm + CH_AFTER - last.t);
    if (!last.again && bodyBusy(last.area)) hold = Math.max(hold, held + 0.01);
    if (held < Math.min(CH_HOLD, hold)) return;
  }
  for (;;) {
    if (!best) for (const a of Object.keys(arr)) if (!CH.done.has(a) && arr[a] <= v && (best === null || arr[a] < arr[best])) best = a;
    if (!best) return;
    CH.done.add(best);
    if (best === "shaft" && shaftEmpty()) { CH.log.push({ area: best, t: v, arr: arr[best], skip: true }); best = null; byDet = false; continue; }
    break;
  }
  CH.log.push({ area: best, t: v, arr: arr[best], again: CH.log.some((q) => q.preempted && q.area === best), det: byDet });
  frameArea(best);
}
// a hard cut to an area's camera; on the surface during a blast, pulled back and tilted up for the collar jets (about 26 m
// wide at 100 m up, by Pope's spread)
const CAM_COLLARS = { target: [SX - 6, (YI + YR) / 2, 48], dist: 190, pitch: 14 };
function frameArea(a, o) {
  if (o && o.gview) { const st = gState(); gFrame(o.gview, st, true); return; }
  look(a);
  const c = a === "surface" && blastSeen ? CAM_COLLARS : null, g = E.goal;
  if (c) { g.off = c.target.slice(); g.el = c.pitch; g.zoom = (D.REF / c.dist) * (phone() ? 1.3 : 1); }
  if (o && o.dz) { g.off[2] += o.dz; g.zoom /= o.wide || 1; }
  snap();
}
// the marks: when each thing happened, on the blast's clock, in order, each once
const MARKS_EXTRA = []; // (the next stage adds Gertie's launch and landing here: { t, kind, id, label, area })
const AREA_NAME = (a) => (L.areas[a] ? L.areas[a].label.toLowerCase() : a);
function marks() {
  if (!blastSeen) return [];
  const out = [], seenK = new Set();
  const add = (t, kind, id, label, area) => { if (!(t >= 0) || !isFinite(t)) return; const key = kind + ":" + id; if (seenK.has(key)) return; seenK.add(key); out.push({ t: Math.round(t * 1e4) / 1e4, kind, id, label, area }); };
  if (B.ignited >= 0) add(0, "lit", "ignition", "Lit", L.cells[B.ignited].area);
  for (const d of B.ddts || []) if (!d.direct) add(d.t, "ddt", "ddt" + d.cell, "The flame turns into a detonation", L.cells[d.cell].area);
  const det = {};
  for (let b = 0; b < BN; b++) if (bTD[b] < Infinity) { const a = BC[b].area; if (!(det[a] <= bTD[b])) det[a] = bTD[b]; }
  for (const a in det) add(det[a], "detonation", a, "Detonation in the " + AREA_NAME(a), a);
  const say = { stopping: "A stopping blown out", seal: "The seal fails", shaft: "Over the lip into the shaft", thrown: "Thrown", moved: "Moved", lifted: "Lifted up the shaft", landed: "Lands", doors: "The explosion doors blown open", fan: "The fan's casing torn off", headframe: "The headframe stripped" };
  for (const e of WK.events) {
    if (!say[e.kind]) continue;
    const it = P.byId[e.id], br = it ? null : P.breakables.find((q) => q.id === e.id), name = it ? (it.label || it.id) : "";
    const area = it ? (L.cells[L.cellAt(it.m[9], it.m[10], DM.zc)] || { area: "pitbottom" }).area : br ? br.area : e.kind === "doors" || e.kind === "fan" || e.kind === "headframe" ? "surface" : "";
    add(e.t, e.kind, e.id, say[e.kind] + (name ? ": " + name : ""), area);
  }
  for (const c of COLLARS) add(c.fire, "collar", c.name, "Hot gas out of the " + c.label + " collar", "surface");
  for (const m of MARKS_EXTRA) add(m.t, m.kind, m.id, m.label, m.area);
  out.sort((a, b) => a.t - b.t || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  return out;
}
// The replay: the key moments again in slow motion, from the recording (replay.js: the gas every 5 ms of the blast's clock
// to 2.5 s and every 40 ms after; the bodies every 20 ms; each piece of debris every 40 ms while it moves). The live mine
// is held while it plays (the blast, if it is still going, waits) and put back exactly as it was after.
let RP = null;
const pick = (kind, id) => { const m = marks().filter((q) => q.kind === kind && (id === undefined || q.id === id)); return m.length ? m[0].t : undefined; };
function replayShots() {
  const end = REC.tEnd(), arr = arrivals(), sh = [];
  const shot = (area, t0, t1, rate, say, cam) => { t0 = Math.max(0, t0); t1 = Math.min(end, t1); if (t1 - t0 > 0.05) sh.push({ area, t0, t1, rate, say, cam }); };
  const ig = B.ignited >= 0 ? L.cells[B.ignited].area : "face";
  shot(ig, 0, Math.min(0.55, (arr.haulage || 0.6) + 0.05), 0.3, "It lights at the face. The flame runs up the heading, pushing the gas and the dust ahead of it.");
  const AR = arr, th = AR.haulage === undefined ? Infinity : AR.haulage;
  if (th < end) shot("haulage", th - 0.04, th + 0.3, 0.2, "Down the belt road: the pressure arrives first, tearing things off the ribs; the flame and the burning coal dust come behind it.");
  const ts = pick("seal"), td = pick("ddt");
  if (ts !== undefined) shot("sealed", ts - 0.03, (td !== undefined ? td : ts) + 0.25, 0.1, "The seal fails. The flame gets into the old workings' methane and turns into a detonation, running at about 1,500 m/s.");
  const tp = AR.pitbottom === undefined ? Infinity : AR.pitbottom, tc = pick("shaft", "carrier"), tg = REC.gertie ? " Gertie goes up the shaft: made up from here." : "";
  if (tp < end) shot("pitbottom", tp - 0.05, tc !== undefined ? tc + 0.6 : tp + 0.7, 0.3, (tc !== undefined ? "Pit bottom: the blast shoves the personnel carrier over the lip and into the shaft, and blows the cage up the shaft." : "Pit bottom: the blast comes out of the roadway and up the shaft.") + tg, { dz: 4, wide: 1.35 });
  const tl = pick("landed", "cage");
  if (tl !== undefined) shot("pitbottom", tl - 0.9, tl + 0.4, 0.4, "The cage comes back down the shaft onto the carrier.", { dz: 4, wide: 1.35 });
  const tf = Math.min(COLLARS[0].fire, COLLARS[1].fire), tsu = AR.surface === undefined ? Infinity : AR.surface;
  if (tsu < end) shot("surface", tsu - 0.05, (tf < end ? tf : tsu) + 1.2, 0.4, "Out of both collars: the doors and the fan casing go, the blast throws debris up the winding shaft, then the hot gas comes out.");
  // Gertie, if the blast launched her: her launch, a stretch of her orbit and her re-entry, her landing (her flight is a
  // function of the time since her launch, so it plays past the end of the recording)
  const rg = REC.gertie;
  if (rg) {
    // (only as far as she has got: a replay started mid-flight doesn't show what hasn't happened yet)
    const sc = GO.sched, now = vt(), gs = (t0, t1, rate, say, cam) => { t1 = Math.min(t1, now); if (t1 - t0 > 0.05) sh.push({ area: "surface", t0: Math.max(0, t0), t1, rate, say, cam }); };
    gs(rg.t + sc.S2 + 2.5, rg.t + sc.S3b, 0.8, "Gertie round the planet and back into the air, glowing. Her arc is a real one; her speed is made up.", { gview: "space" });
    gs(rg.t + sc.S5 - 1.8, rg.t + sc.S5 + 1.0, 0.5, "And down beside the headframe, under a parachute far too small for a cow. Her hat didn't make it.", { gview: "landing" });
  }
  return sh.sort((a, b) => a.t0 - b.t0);
}
function replay(o) {
  if (RP) return true;
  if (!blastSeen || !REC.n().gas) return false;
  const shots = replayShots(); if (!shots.length) return false;
  const save = { plumeT, plumes: COLLARS.map((c) => ({ puffs: c.puffs.map((q) => Object.assign({}, q)), acc: c.acc, seq: c.seq })), m: {}, broken: P.breakables.filter((b) => b.broken), surf: { fan: WK.surf.fan, headframe: WK.surf.headframe }, doors: WK.doors.a.slice(), area: S.area, chase: S.chase };
  for (const bd of WK.bodies) save.m[bd.id] = P.byId[bd.id].m;
  RP = { shots, k: -1, t: 0, save, auto: !!(o && o.auto), mats: {}, char: {}, said: -1, deb: { pos: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], I: 0 } };
  S.chase = false;
  nextShot();
  syncUi();
  return true;
}
function nextShot() {
  RP.k++;
  if (RP.k >= RP.shots.length) { endReplay(); return; }
  const s = RP.shots[RP.k];
  RP.t = s.t0; frameArea(s.area, s.cam);
  // the collars' puffs again, from 2 s before the shot (the recording stepped through, 20 ms at a time)
  resetPlumes(Math.max(0, s.t0 - 2));
  for (let t = Math.max(0, s.t0 - 2); t < s.t0; t += 0.02) { REC.gasAt(t, G); stepPlumes(t); }
  applyReplay();
}
function stepReplay(dt) {
  const s = RP.shots[RP.k];
  RP.t += dt * s.rate;
  if (RP.t >= s.t1) { nextShot(); if (!RP) return; }
  applyReplay();
}
// the recording at the replay's time: the bodies, the doors, what has broken by then, the surface plant
function applyReplay() {
  const t = RP.t, sg = RP.shots[RP.k];
  if (sg && sg.cam && sg.cam.gview) gFrame(sg.cam.gview, gState(), false); // (the camera stays on Gertie)
  for (const bd of WK.bodies) { const out = RP.mats[bd.id] || (RP.mats[bd.id] = new Array(12).fill(0)), ch = REC.bodyAt(bd.id, t, out); if (ch !== null) { P.byId[bd.id].m = out; RP.char[bd.id] = ch; } }
  const d = REC.doorsAt(t); WK.doors.a[0] = d[0]; WK.doors.a[1] = d[1];
  for (const b of RP.save.broken) { const want = b.tBreak <= t; if (b.broken !== want) { b.broken = want; dressQ.add(b.chunk); } }
  const fan = WK.surf.tFan <= t, hd = WK.surf.tHead <= t;
  if (fan !== WK.surf.fan || hd !== WK.surf.headframe) { WK.surf.fan = fan; WK.surf.headframe = hd; rebuildSurface(); }
  const s = RP.shots[RP.k];
  if (RP.said !== RP.k) { RP.said = RP.k; tell("Replay, " + rpSpeed(s.rate) + " speed: " + s.say, 60); }
}
// a shot's speed: 1/3 for about a third (as before), 0.8x for Gertie's space shot (1/1 would say it isn't slowed)
const rpSpeed = (r) => (r < 0.6 ? "1/" + Math.round(1 / r) : r.toFixed(1) + "x");
function endReplay() {
  const sv = RP.save; RP = null;
  for (const id in sv.m) P.byId[id].m = sv.m[id];
  for (const b of sv.broken) if (!b.broken) { b.broken = true; dressQ.add(b.chunk); }
  WK.doors.a[0] = sv.doors[0]; WK.doors.a[1] = sv.doors[1];
  WK.surf.fan = sv.surf.fan; WK.surf.headframe = sv.surf.headframe; rebuildSurface();
  S.replays++; gasLive = -1; quietFx();
  // (the collars' plumes as they were when it started)
  plumeT = sv.plumeT; COLLARS.forEach((c, k) => { c.puffs = sv.plumes[k].puffs; c.acc = sv.plumes[k].acc; c.seq = sv.plumes[k].seq; });
  tell(B.active ? "Back to the blast, where it was." : "Back to the mine as the blast left it. Reset puts it back.", 6);
  syncUi(); run();
}
// the debris in the replay: each piece's pose from its track
function replayDebris(objs) {
  const t = RP.t, n = Math.min(WK.debris.length, REC.nDebrisAt(t)), o = RP.deb;
  for (let k = 0; k < n; k++) {
    const f = WK.debris[k]; if (!REC.debrisAt(k, t, o)) continue;
    if (!inView(o.pos, f.h[0] + f.h[1] + f.h[2])) continue;
    if (!f.key) f.key = "deb:" + f.kind + ":" + f.h.map((v) => v.toFixed(2)).join(",");
    const lv = Math.min(4, Math.round((1 - Math.exp(-o.I / WK.consts.charI0)) * 4)), col = DEB_COL[f.kind] || "#6d6a64", R = o.R;
    objs.push({ cache: f.key + ":c" + lv, rev: 0, m: debScale([R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8], o.pos[0], o.pos[1], o.pos[2]], f), parts: () => [box(-f.h[0], f.h[0], -f.h[1], f.h[1], -f.h[2], f.h[2], lv ? mixHex(col, SOOT, (lv / 4) * 0.85) : col, { mat: DEB_MAT[f.kind] || "matte", bevel: 0 })] });
  }
}
// a label on the stage while it plays
// (on a phone: scaled up by the stage's text scale and put at the foot of the stage, clear of the story line over its top,
// above Gertie's label when hers is there too)
function replayLabel(below) {
  if (!RP) return "";
  const s = RP.shots[RP.k], ts = labelTs(), txt = "Replay · " + rpSpeed(s.rate) + " speed · " + RP.t.toFixed(2) + " s after it lit";
  const w = (txt.length * 7.25 + 40) * ts, hh = 26 * ts, x = 14, y = phone() ? footY() - (below ? below + 8 * ts : 0) - hh : topY();
  return '<g class="cm-rp"><rect x="' + x + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="' + (13 * ts).toFixed(1) + '" fill="#000000a0"/><circle cx="' + (x + 16 * ts).toFixed(1) + '" cy="' + (y + 13 * ts).toFixed(1) + '" r="' + (5 * ts).toFixed(1) + '" fill="#ff5a3c"/><text x="' + (x + 28 * ts).toFixed(1) + '" y="' + (y + 17 * ts).toFixed(1) + '" style="font-size:' + (12 * ts).toFixed(1) + 'px">' + txt + "</text></g>";
}
// the stage's text scale on a phone (labels drawn in the figure's 960 x 600 space would be too small to read), and the foot
// of the stage in that space: 52 px above its bottom edge, over the tools
const labelTs = () => Math.max(1, 0.8 / (E.fs || 1)); // (1 on a full-size stage; bigger on a phone or a narrow one)
// on a wider stage the labels go top left, under the figure's number and title (34 px down the stage, whatever its scale)
function topY() { const cw = stage.clientWidth || D.W, ch = stage.clientHeight || D.H, fs = Math.min(cw / D.W, ch / D.H) || 1; return D.H / 2 - (ch / 2 - 34) / fs; }
function footY() { const cw = stage.clientWidth || D.W, ch = stage.clientHeight || D.H, fs = Math.min(cw / D.W, ch / D.H) || 1; return D.H / 2 + (ch / 2 - 52) / fs; }
// ---------------- Gertie: launched, to orbit and back (gertie-orbit.js) ----------------
// Supercow. The one made-up joke. The solver decides whether she goes (the wind at her, or a detonation; short of that she
// braces); from the launch on it is made up and drawn from her flight's state alone (GO.state, a function of the page seconds
// since the launch: on the blast's clock vt() for a launch by the blast, so the replay plays the same flight; on her own clock
// for the launch tube). Her small block stays in the solver where she stood: nothing she does feeds back into the physics.
const GO = makeOrbit(), G_SPOT = P.byId.gertie.m.slice(), G_BC = B.map[L.cellAt(G_SPOT[9], G_SPOT[10], DM.zc)];
const G_SHAFT = [SX, -1.2], G_LAND = [SX - 8, YI + 20, 0]; // up the winding shaft (clear of the cage), down beside the headframe
const KIT_B = gertieKit("brace", 1), G_HARN = gertieHarness();
// GS: whose clock her flight runs on, the camera's Gertie view and its log, what has been told; GCH: the views she was given
const GS = { clock: "", view: "", follow: false, told: {} }, GCH = { log: [] };
const G_SPACE = { c: [0, 0, 30000], k: 1e-5, lat: -26.1, lon: 29.2, span: 70, az: 270, el: 14 }; // the space view: the planet at 1:100,000, centred far above the mine; the launch point (the Mpumalanga coalfields, ours)
const G_SCALE = 1.6; // drawn units a metre of her, in space (about 380 km long: not to scale, said so)
const G_STARS = (() => { const o = []; for (let i = 0; i < 260; i++) { const a = hashN(i, 1) * Math.PI * 2, r = 30 + hashN(i, 2) * 170; o.push([Math.cos(a) * r, 25 + hashN(i, 3) * 40, Math.sin(a) * r, 0.35 + 0.65 * hashN(i, 4), hashN(i, 5) > 0.85 ? "#ffe9c8" : "#e8f0ff"]); } return o; })();
// her state now: live, or in the replay from the recording of her launch (REC.gertie)
const G_RP = {};
function gState() {
  if (!RP) return GO.state;
  const rg = REC.gertie;
  GO.sample(rg ? RP.t - rg.t : -1, G_RP);
  G_RP.brace = !!rg && RP.t >= rg.tBrace || (!rg && GO.tBrace <= RP.t);
  return G_RP;
}
// (each flight on its own clock: GO.now is on the clock she was launched on)
// her hat, lying at pit bottom by her spot, is burnt once the solver's flame has reached her cell (by now, or by the replay's time)
// (in the replay only for the blast's own launch: anything else, it shows her where the solver had her, hat on)
const gHatBurnt = () => blastSeen && GO.launched && (!RP || !!REC.gertie) && bTF[G_BC] <= (RP ? RP.t : vt());
const gFlying = () => GO.launched && (GO.state.phase !== "landed" || GO.now - (GO.tL + GO.sched.S5) < 1.5);
// launched: by the blast's wind or a detonation (from the blast's substep hook), or by the launch tube
// Only the blast's own launches (its wind, a detonation) are the blast's: on its clock, recorded for the replay and marked.
// The launch tube is never part of the blast's story, whenever it is pressed: her own clock, no mark, no recording, and
// the replay shows her where the solver had her
function gertieLaunched(how) {
  GS.clock = how === "tube" ? "own" : "blast"; GS.told = {};
  if (GS.clock === "blast") { REC.gertie = { t: GO.tL, v0: GO.v0, how, tBrace: GO.tBrace }; MARKS_EXTRA.push({ t: GO.tL, kind: "launch", id: "gertie", label: "Gertie launched (supercow: made up from here)", area: "pitbottom" }); }
  const q = (GO.qLaunch / 1000).toFixed(0), v = (GO.v0 / 1000).toFixed(1);
  tell(how === "tube" ? "Cow launch tube (made up, and it touches none of the physics): Gertie goes up the winding shaft and out of the collar at " + v + " km/s. Supercow. The one made-up joke."
    : how === "detonation" ? "A detonation reaches Gertie, and she goes: up the winding shaft and out of the collar at " + v + " km/s. That speed is made up. Orbit needs about 7.8 km/s; a blast like this could throw her at about 100 m/s. Supercow. The one made-up joke."
    : "Gertie is launched: the blast's wind at her reaches " + q + " kPa (the solver's), and she goes up the winding shaft and out of the collar at " + v + " km/s. That speed is made up. Orbit needs about 7.8 km/s; a blast like this could throw her at about 100 m/s. Supercow. The one made-up joke.", 9);
}
// each frame: her clock, the marks and the story as she goes
function gertieStep(dt) {
  if (RP) return;
  if (!GO.launched) {
    if (GO.braced && !GS.told.brace && blastSeen && vt() > GO.tBrace + 0.05) { GS.told.brace = true; tell("Gertie braces: the blast's pressure has reached pit bottom, " + (GO.pMax / 1000).toFixed(0) + " kPa at her and a wind of " + (GO.qMax / 1000).toFixed(1) + " kPa, short of the " + (GO.C.launchQ / 1000).toFixed(0) + " kPa that would throw her. She stays put.", 8); }
    return;
  }
  if (GS.clock === "blast") GO.at(vt()); else GO.step(dt);
  const st = GO.state, fl = GO.flight(), ph = st.phase;
  if (GS.told[ph]) return;
  GS.told[ph] = true;
  const at = GO.tL + GO.phaseAt(ph), km = (v) => Math.round(v / 1000).toLocaleString("en-AU");
  const mk = (kind, label, area) => { if (GS.clock === "blast" && blastSeen) MARKS_EXTRA.push({ t: at, kind, id: "gertie", label, area }); };
  if (ph === "orbit") { mk("orbit", "Gertie in space", "space"); tell("Gertie is in space: past 100 km up, at " + (st.v / 1000).toFixed(1) + " km/s, climbing to " + km(fl.hmax) + " km. Shown about " + Math.round(st.rate) + " times faster than real time. Her arc is worked out for real, from the Earth's gravity; her speed is the made-up part.", 9); }
  else if (ph === "reentry") { mk("reentry", "Gertie's re-entry", "space"); tell("Re-entry: she hits the air at " + (st.v / 1000).toFixed(1) + " km/s and glows. Her real arc would bring her down on the far side of the planet, about " + km(Math.abs(fl.range)) + " km round; she lands at home, because she is a supercow.", 9); }
  else if (ph === "chute") { mk("chute", "Gertie's parachute", "surface"); tell("Out comes the parachute from Fig 37: 2.4 m across, far too small for a cow. She is coming down at about " + Math.round(fl.vLand) + " m/s.", 8); }
  else if (ph === "landed") { mk("touchdown", "Gertie lands", "surface"); tell("Gertie is down beside the headframe, at " + Math.round(fl.vLand) + " m/s. Her hat didn't make it. She is fine.", 9); }
}
// the launch tube: straight into the flight, whatever the blast did; nothing in the mine is touched
function cowTube() {
  if (RP) endReplay();
  if (GO.launched) { tell(GO.state.phase === "landed" ? "Gertie has been to space already. Reset brings her back down the mine." : "She is already on her way.", 4); return false; }
  GO.launch(0, GO.C.v0, "tube"); GO.qLaunch = 0;
  gertieLaunched("tube");
  if (!S.chase) { GS.follow = true; GS.view = ""; }
  return true;
}
// the Gertie camera: after the blast chase has had the surface a second (or the blast is over), it follows her: pit bottom and
// the collar for a launch by the tube, the space view in orbit and re-entry, the landing beside the headframe. State-driven:
// what it shows comes from her phase, each frame
const G_SURF = 1.0;
function blastChaseDone() {
  if (!blastSeen || !B.active) return true;
  const last = CH.log.filter((q) => !q.skip).pop();
  return !!last && last.area === "surface" && B.t - last.t >= G_SURF;
}
function gertieChase() {
  if (RP || !GO.launched || !(S.chase || GS.follow)) return false;
  if (S.chase && !blastChaseDone()) return false; // (the blast chase has the camera until it has had the surface)
  const st = GO.state, s = st.s, sc = GO.sched;
  let want = null;
  if (st.phase === "up") want = GS.clock === "own" || GS.follow ? (s < sc.S1 + 0.3 ? "pitbottom" : "collar") : null;
  else if (st.phase === "orbit" || st.phase === "reentry") want = "space";
  else want = "landing";
  if (!want) return false;
  if (want !== GS.view) { GS.view = want; GCH.log.push({ view: want, t: GS.clock === "blast" ? vt() : GO.now, s }); gFrame(want, st, true); }
  else gFrame(want, st, false);
  return true;
}
// a hard cut (or, each frame after, a follow) to one of her views
function gFrame(v, st, cut) {
  const g = E.goal;
  if (v === "pitbottom") { if (cut) { look("pitbottom"); snap(); } return; }
  if (v === "collar") { if (cut) { look("surface"); g.off = [SX, YI, 70]; g.el = 12; g.zoom = (D.REF / 170) * (phone() ? 1.3 : 1); snap(); } return; }
  if (v === "space") {
    if (cut) { look("surface"); g.az = G_SPACE.az + 360 * Math.round((E.view.az - G_SPACE.az) / 360); g.el = G_SPACE.el; g.zoom = (D.REF / G_SPACE.span) * (phone() ? 0.75 : 1); }
    S.gview = "space"; const p = gSpacePos(st); g.off = [p[0], p[1], p[2] - 9]; if (cut) snap(); else { const vw = E.view; vw.off = g.off.slice(); } S.dirty = true; return;
  }
  if (v === "landing") {
    // (on her all the way down; widening as she nears the ground, so the yard and the headframe come up into the picture)
    if (cut) { look("surface"); g.el = 15; }
    S.gview = "landing"; const p = gLandPos(st), span = 30 + Math.min(26, p[2] * 0.6);
    g.zoom = (D.REF / span) * (phone() ? 1.2 : 1); g.off = [p[0], p[1], Math.max(2.5, p[2] - Math.min(Math.max(0, p[2] - 2.5), span * 0.1))];
    if (cut) snap(); else { const vw = E.view; vw.off = g.off.slice(); vw.zoom = g.zoom; } S.dirty = true;
  }
}
// where she is drawn in the space view: the world turned so she is always at the top of the planet (the planet and the stars
// turn under her instead)
function gSpacePos(st) { const r = (GO.C.RE + st.alt) * G_SPACE.k; return [G_SPACE.c[0], G_SPACE.c[1], G_SPACE.c[2] + r]; }
// where she is on her way down to the headframe: in over the yard at a slant, the last 300 m
function gLandPos(st) { const h = st.phase === "landed" ? 0 : st.alt, d = Math.min(h, 300); return [G_LAND[0] + d * 0.12, G_LAND[1] + d * 0.06, G_LAND[2] + h]; }
// her matrix: nose along dir (a unit vector), upright about it, at p, scaled k
function gAlong(p, dir, k, roll) {
  const ex = dir, hz = Math.hypot(ex[0], ex[1]);
  let ey = hz > 1e-3 ? [-ex[1] / hz, ex[0] / hz, 0] : [0, 1, 0];
  let ez = [ex[1] * ey[2] - ex[2] * ey[1], ex[2] * ey[0] - ex[0] * ey[2], ex[0] * ey[1] - ex[1] * ey[0]];
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll), y2 = ey.map((v, i) => c * v + s * ez[i]), z2 = ez.map((v, i) => c * v - s * ey[i]); ey = y2; ez = z2; }
  return [ex[0] * k, ey[0] * k, ez[0] * k, ex[1] * k, ey[1] * k, ez[1] * k, ex[2] * k, ey[2] * k, ez[2] * k, p[0], p[1], p[2]];
}
const G_PARTS = () => KIT.parts(null, 0).concat(gertieTail(gertieTailRest(KIT), 1));
// her in the mine and over the yard: standing or braced at pit bottom; up the shaft; under the canopy; down beside the headframe.
// Her hat: on her head until she goes, then thrown off and lying on the floor at pit bottom (burnt, where the flame got there)
function gertieMine(objs, add) {
  const st = gState(), s = st.s, sc = GO.sched;
  if (st.phase === "ground") {
    const kit = st.brace ? KIT_B : KIT, key = st.brace ? "gertie-b" : "gertie";
    add(key, G_SPOT, () => kit.parts(null, 0).concat(gertieTail(gertieTailRest(kit), 1)), [G_SPOT[9], G_SPOT[10], G_SPOT[11] + 1], 3);
    add(key + "-hat", xMul(G_SPOT, gertieHatM(kit)), () => gertieHat(1), [G_SPOT[9], G_SPOT[10], G_SPOT[11] + 1], 3);
    return;
  }
  // the hat at pit bottom: in the air for GFLY.hatS, then flat on the floor
  const h0 = xApply(xMul(G_SPOT, gertieHatM(KIT)), [0, 0, 0]), burnt3 = gHatBurnt();
  if (s < GO.C.hatS) { const u = s / GO.C.hatS, p = [h0[0] + 4.5 * u, h0[1] - 1.5 * u, h0[2] + 3.2 * u - 4.9 * u * u]; add("g-hatfly", xMul(xT(p[0], p[1], Math.max(F + 0.1, p[2])), xMul(xRz(u * 9), xRx(u * 6))), () => gertieHat(1, false), p, 2); }
  else { const p = [h0[0] + 4.5, h0[1] - 1.5, F + 0.03]; add(burnt3 ? "g-hatflat-c" : "g-hatflat", [1, 0, 0, 0, 1, 0, 0, 0, 0.22, p[0], p[1], p[2]], burnt3 ? () => burnt(gertieHat(1, false), 4) : () => gertieHat(1, false), p, 2); }
  if (st.leg === "shaft") {
    const q = gertieShaftPath(st.f, [G_SPOT[9], G_SPOT[10]], G_SHAFT, F), M = gAlong(q.p, q.dir, 1, 0);
    add("g-fly", M, G_PARTS, q.p, 4);
    return;
  }
  if (st.phase === "chute" || st.phase === "landed") {
    const p = gLandPos(st), landed = st.phase === "landed", fold = landed ? ease((s - sc.S5 - 0.4) / 1.6) : 0;
    const Mc = xMul(xT(p[0], p[1], p[2]), xRz(2.4 + (landed ? 0 : 0.15 * Math.sin(s * 1.3))));
    add("g-land", Mc, G_PARTS, p, 4);
    add("g-harn", Mc, () => G_HARN.parts, p, 4);
    if (landed) add("g-dent", xT(p[0], p[1], 0), () => [lathe([[0.95, 0.02], [1.5, 0.3], [1.85, 0.12], [2.2, 0.02]], "#6e624c", { mat: "matte", seg: 24 })], p, 4);
    const open = landed ? 1 - fold * 0.85 : st.open, cm = gertieCanopy(open), ring = xApply(Mc, G_HARN.ring), conf = [ring[0], ring[1], ring[2] + 1.4];
    let cz = conf[2] + 2.4 * (0.55 + 0.45 * open), cx = conf[0], cy = conf[1], sq = 1, tilt = landed ? 0 : 0.1 * Math.sin(s * 2.3) * open;
    if (landed) { const top = xApply(Mc, [-0.1, 0, 1.52]); cx += (top[0] - cx) * fold; cy += (top[1] - cy) * fold; cz += (top[2] - 0.15 - cz) * fold; sq = 1 - 0.62 * fold; tilt = 0.12 * fold; }
    const yaw = (E.view.az * Math.PI) / 180 + Math.PI, Mk = xMul(xT(cx, cy, cz), xMul(xRz(yaw), xMul(xRy(-tilt), xS(1, 1, sq))));
    objs.push({ cache: "g-can", rev: Math.round(open * 30), m: Mk, parts: () => [gertieCanopy(open)] });
    GS.lines = { Mk, skirt: cm.skirt, conf, ring, la: landed ? 1 - ease(fold / 0.6) : 1 };
    return;
  }
  GS.lines = null;
}
// what she leaves in the air: the streak behind her up the shaft, the trail out of the collar, the canopy's lines
function gertieFx() {
  const st = gState(), s = st.s, sc = GO.sched;
  if (!GO.launched && !(RP && REC.gertie)) return;
  if (st.leg === "shaft") {
    const q = gertieShaftPath(st.f, [G_SPOT[9], G_SPOT[10]], G_SHAFT, F), back = gertieShaftPath(Math.max(0, st.f - 0.18), [G_SPOT[9], G_SPOT[10]], G_SHAFT, F);
    E.line(back.p, q.p, 5, "#fff4dc", 0.75, true, 1);
    for (let i = 0; i < 6; i++) { const b = gertieShaftPath(Math.max(0, st.f - 0.03 * i), [G_SPOT[9], G_SPOT[10]], G_SHAFT, F); E.sprite([b.p[0], b.p[1], b.p[2] + 0.8], 0.9 + 0.3 * i, "#d9d2c4", 0.35 - 0.05 * i, false, 0); }
  }
  if (s >= sc.S1 && s < sc.S1 + 3) {
    const a = 0.85 * (1 - (s - sc.S1) / 3), top = Math.min(4000, st.alt + 50);
    E.line([G_SHAFT[0], G_SHAFT[1], 1], [G_SHAFT[0], G_SHAFT[1], top], 4, "#fff2d8", a, true, 1);
    E.line([G_SHAFT[0], G_SHAFT[1], 1], [G_SHAFT[0], G_SHAFT[1], top], 14, "#ffd9a0", a * 0.25, true, 0);
  }
  if (st.phase === "chute" && st.alt > 4) { const p = gLandPos(st); for (let k = 0; k < 110; k++) { const z = 4 + k * 5.5; if (Math.abs(z - p[2]) > 40) continue; const q = gLandPos({ phase: "chute", alt: z }); E.sprite([q[0] + (hashN(k, 7) - 0.5) * 30, q[1] + (hashN(k, 8) - 0.5) * 30, z], 0.32, "#b9c3d3", 0.4, false, 0); } }
  const ln = (st.phase === "chute" || st.phase === "landed") && GS.lines;
  if (ln && ln.la > 0.02) { for (let l = 0; l < 12; l++) { const a = (l / 12) * Math.PI * 2, sk = xApply(ln.Mk, [ln.skirt * Math.cos(a), ln.skirt * Math.sin(a), 0]); E.line(sk, ln.conf, 1, "#c9c4b8", 0.75 * ln.la, false); } E.line(ln.conf, ln.ring, 2, "#1b1b1e", 0.95 * ln.la, false); }
}
// the space view: the planet (turned so she is on top), the stars, her arc so far, her, and her re-entry glow
const G_EARTH = { parts: null };
// (and mirrored in x: the stage draws the world as its mirror image, which doesn't matter in a mine but does on a planet)
function spaceTurn(st) { const a = -st.theta, c = Math.cos(a), s = Math.sin(a), C = G_SPACE.c; return [-c, 0, -s, 0, 1, 0, -s, 0, c, C[0], C[1], C[2]]; }
const gSpaceDir = (st) => { const vr = st.vx * Math.sin(st.theta) + st.vy * Math.cos(st.theta), vt2 = st.vx * Math.cos(st.theta) - st.vy * Math.sin(st.theta), l = Math.hypot(vr, vt2) || 1; return [-vt2 / l, 0, vr / l]; };
function spaceScene(objs) {
  const st = gState(), Mt = spaceTurn(st), RS = GO.C.RE * G_SPACE.k;
  objs.push({ cache: "g-earth", rev: 0, m: Mt, parts: () => G_EARTH.parts || (G_EARTH.parts = [gertieEarth(RS, G_SPACE.lat, G_SPACE.lon)]) });
  if (!GO.launched && !(RP && REC.gertie)) return;
  const p = gSpacePos(st), tumble = st.phase === "orbit" ? 0.35 * Math.sin(st.s * 1.7) : 0;
  objs.push({ cache: "g-space", rev: 0, m: gAlong(p, gSpaceDir(st), G_SCALE, tumble), parts: G_PARTS });
}
function spaceFx() {
  const st = gState(), RS = GO.C.RE * G_SPACE.k, C = G_SPACE.c, k = G_SPACE.k, a = -st.theta, ca = Math.cos(a), sa = Math.sin(a);
  const turn = (x, y, z) => [C[0] - ca * x - sa * z, C[1] + y, C[2] - sa * x + ca * z];
  const px = Math.max(1e-6, E.px());
  for (const s of G_STARS) E.sprite(turn(s[0], s[1], s[2]), (1.1 + s[3]) / px, s[4], s[3], true, 1);
  // the air's thin blue edge round the planet, where you see past it (the limb: the circle square to the line of sight)
  const el = (G_SPACE.el * Math.PI) / 180, up = [0, Math.sin(el), Math.cos(el)], limb = (t, r) => [C[0] + Math.cos(t) * r, C[1] + Math.sin(t) * r * up[1], C[2] + Math.sin(t) * r * up[2]];
  for (let i = 0; i < 120; i++) { const t0 = (i / 120) * Math.PI, t1 = ((i + 1) / 120) * Math.PI; E.line(limb(t0, RS + 0.5), limb(t1, RS + 0.5), 16, "#4f9cff", 0.16, true, 1); E.line(limb(t0, RS + 0.15), limb(t1, RS + 0.15), 4, "#9fd0ff", 0.4, true, 1); }
  if (!GO.launched && !(RP && REC.gertie)) return;
  // her arc so far, from the collar
  const fl = GO.flight(), T = fl.T, n = 90, tau = st.tau || 0, pts = [];
  for (let i = 0; i <= n; i++) { const tt = (tau * i) / n; let lo = 0, hi = T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= tt) lo = m; else hi = m; } pts.push(turn(fl.X[lo] * k, 0, fl.Y[lo] * k)); }
  for (let i = 1; i < pts.length; i++) E.line(pts[i - 1], pts[i], 1.6, "#cfe6ff", 0.6 * (0.3 + (0.7 * i) / n), true, 0);
  const p = gSpacePos(st);
  if (st.heat > 0.01) {
    const d = gSpaceDir(st), h = Math.sqrt(st.heat);
    E.sprite([p[0] + d[0] * 2.4, p[1], p[2] + d[2] * 2.4], 3.2 * h + 1, "#ffd8a0", 0.9 * h, true, 1);
    E.sprite([p[0] + d[0] * 1.6, p[1], p[2] + d[2] * 1.6], 6 * h + 2, "#ff7a2a", 0.5 * h, true, 1);
    for (let i = 1; i < 9; i++) E.sprite([p[0] - d[0] * i * 2.2, p[1], p[2] - d[2] * i * 2.2], (4 - i * 0.3) * h + 0.8, i < 3 ? "#ffb060" : "#ff5a1a", 0.55 * h * (1 - i / 9), true, 1);
  }
}
// the label while she flies: made up, said plainly, with where she is
let G_LABEL_H = 0; // (the height of her label as last drawn, 0 if none: the replay's label goes above it on a phone)
function gertieLabel() {
  G_LABEL_H = 0;
  const st = gState(); if (st.phase === "ground") return "";
  const sc = GO.sched, onHer = S.gview === "space" || S.gview === "landing" || (st.leg === "shaft" && S.area === "pitbottom") || (st.phase === "up" && S.area === "surface");
  if (!onHer || (st.phase === "landed" && st.s > sc.S5 + 6)) return "";
  const km = (v) => (v / 1000).toFixed(v < 1e4 ? 1 : 0);
  const line = st.phase === "up" ? (st.leg === "shaft" ? "Up the shaft: out of the collar at " + km(GO.v0) + " km/s" : "Climbing at " + km(st.v) + " km/s, " + km(st.alt) + " km up")
    : st.phase === "orbit" ? km(st.alt) + " km up, " + km(st.v) + " km/s · shown " + Math.round(st.rate) + "x real time"
    : st.phase === "reentry" ? (st.heat > 0.02 ? "Re-entry: " + km(st.alt) + " km up, " + km(st.v) + " km/s, glowing" : "Falling: " + km(st.alt) + " km up, " + Math.round(st.v) + " m/s") + " · " + Math.round(st.rate) + "x"
    : st.phase === "chute" ? "Parachute 2.4 m across: " + Math.round(st.v) + " m/s, " + Math.round(st.alt) + " m up"
    : "Down at " + Math.round(GO.flight().vLand) + " m/s. Hat lost. Gertie fine.";
  // (on a phone: bigger, by the stage's text scale, and at the foot of the figure, clear of the story line over its top)
  const ts = labelTs(), w = Math.max(250, line.length * 7.1) * ts + 24, hh = 44 * ts, x = 14, y = phone() ? footY() - hh : topY() + (RP ? 34 * ts : 0);
  G_LABEL_H = hh;
  return '<g class="cm-g"><rect x="' + x + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="10" fill="#000000a8"/><text x="' + (x + 12) + '" y="' + (y + 18 * ts).toFixed(1) + '" class="cm-g1" style="font-size:' + (13 * ts).toFixed(1) + 'px">Supercow. The one made-up joke.</text><text x="' + (x + 12) + '" y="' + (y + 35 * ts).toFixed(1) + '" class="cm-g2" style="font-size:' + (11.5 * ts).toFixed(1) + 'px">' + line + "</text></g>";
}
// the blast's debug view (off: set({ overlay: true }) shows it): a strip chart along the two ways out, top of the stage. Each row
// runs from a collar down its shaft to pit bottom, then in along its roadway to the face. The line is the overpressure now
// (log scale, 1 kPa to 3 MPa), the faint line its peak so far; under it, orange where it is burning, white in detonation,
// dark red where it has burnt.
const STRIPS = (() => {
  const seg = (n) => L.segs.find((q) => q.name === n), cellsOf = (kind) => L.segs.filter((q) => q.kind === kind || (kind === "intake" && q.kind === "heading")).sort((a, b) => a.p0[0] - b.p0[0]).flatMap((q) => q.cells);
  const row = (shaft, road) => { const sh = seg(shaft).cells.slice().reverse(), rd = cellsOf(road), pts = []; sh.forEach((i, k) => pts.push([i, -200 + 200 * (k + 0.5) / sh.length])); rd.forEach((i) => pts.push([i, L.cells[i].x])); return pts; };
  // the old workings: from the seal along entry A, the cross-cut and entry B to its dead end, by distance from the seal
  const old = [], segsO = ["oldA", "oldX", "oldB"].map(seg); let d0 = 0;
  for (const q of segsO) { q.cells.forEach((i, k) => old.push([i, d0 + (k + 0.5) * q.dx])); d0 += q.len; }
  return [{ name: "Downcast and intake", pts: row("shaftW", "intake") }, { name: "Upcast and return", pts: row("shaftF", "return") }, { name: "Old workings and from the seal", pts: old, len: d0 }];
})();
function blastOverlay() {
  const x0 = 70, x1 = D.W - 64, top = 86, hgt = 52, gap = 22, X = (m) => (x0 + ((m + 200) / 600) * (x1 - x0)).toFixed(1), LG = Math.log10(3000);
  // (the third row, the old workings, sits under the other two's labels)
  const rowY = (r) => top + r * (hgt + gap) + (r > 1 ? 18 : 0);
  let o = '<g class="cm-blast"><rect x="' + (x0 - 62) + '" y="' + (top - 30) + '" width="' + (x1 - x0 + 84) + '" height="' + (rowY(2) + hgt + 58 - top) + '" rx="6" fill="#000000b0"/>';
  o += '<text x="' + (x0 - 54) + '" y="' + (top - 14) + '">Blast ' + B.t.toFixed(2) + ' s · ' + B.stage + (B.ddt ? (inOld(B.ddt.cell) ? " · DDT " + Math.round(Math.hypot(B.ddt.x - DM.old.x0, B.ddt.y - YR)) + " m into the old workings" : " · DDT at " + B.ddt.x.toFixed(0) + " m") : "") + (B.cj ? " · CJ " + B.cj.toFixed(0) + " m/s" : "") + (B.doorsOpen ? " · doors open" : "") + (B.sealOpen[0] ? " · seal failed" : "") + (B.lagged > 0.001 ? " · behind " + B.lagged.toFixed(2) + " s" : "") + '</text>';
  STRIPS.forEach((st, r) => {
    const y0 = rowY(r), Y = (pa) => (y0 + hgt - (Math.log10(Math.max(1, pa / 1000)) / LG) * hgt).toFixed(1);
    o += '<text x="' + (x0 - 54) + '" y="' + (y0 + 12) + '" class="cm-bl">' + st.name.split(" and ")[0] + '</text><text x="' + (x0 - 54) + '" y="' + (y0 + 26) + '" class="cm-bl">' + st.name.split(" and ")[1] + '</text>';
    o += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + (y0 + hgt) + '" y2="' + (y0 + hgt) + '" stroke="#ffffff40"/><line x1="' + X(0) + '" x2="' + X(0) + '" y1="' + y0 + '" y2="' + (y0 + hgt + 8) + '" stroke="#ffffff30"/>';
    for (const k of [10, 100, 1000]) o += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + Y(k * 1000) + '" y2="' + Y(k * 1000) + '" stroke="#ffffff14"/><text x="' + (x1 + 3) + '" y="' + (+Y(k * 1000) + 3) + '" class="cm-bl">' + (k >= 1000 ? k / 1000 + " MPa" : k + " kPa") + '</text>';
    let ln = "", pk = "", bars = "";
    for (const [i, m] of st.pts) {
      ln += X(m) + "," + Y(Math.max(0, B.p[i] - B.consts.p0)) + " "; pk += X(m) + "," + Y(B.pMax[i]) + " ";
      const col = B.det[i] ? "#ffffff" : B.flame[i] ? "#ff8a1f" : B.tFlame[i] < Infinity ? "#7a2414" : "";
      if (col) bars += '<rect x="' + X(m) + '" y="' + (y0 + hgt + 2) + '" width="1.6" height="6" fill="' + col + '"/>';
    }
    o += '<polyline points="' + pk + '" fill="none" stroke="#ffb07a55" stroke-width="1"/><polyline points="' + ln + '" fill="none" stroke="#ffd27a" stroke-width="1.6"/>' + bars;
  });
  const yl = rowY(1) + hgt + 22, y3 = rowY(2) + hgt + 22;
  o += '<text x="' + X(-200) + '" y="' + yl + '" class="cm-bl">collar</text><text x="' + X(0) + '" y="' + yl + '" class="cm-bl">pit bottom</text><text x="' + X(400) + '" y="' + yl + '" class="cm-bl" text-anchor="end">face, 400 m</text>';
  o += '<text x="' + X(0) + '" y="' + y3 + '" class="cm-bl">seal</text><text x="' + X(STRIPS[2].len) + '" y="' + y3 + '" class="cm-bl" text-anchor="end">dead end, ' + STRIPS[2].len.toFixed(0) + ' m</text>';
  return o + "</g>";
}
// the depth scale's labels in the shaft (an overlay, so the text stays upright and sharp)
function depthLabels() {
  if (S.area !== "shaft" || E.xray > 0.5) return "";
  let out = "";
  for (let d = 10; d < 200; d += 10) { const q = E.project([SX + SR + (d % 50 === 0 ? 2.8 : 1.7), YI, -d]); if (q[1] < 30 || q[1] > D.H - 70 || q[0] < 10 || q[0] > D.W - 10) continue; out += '<text class="cm-depth" x="' + (q[0] + 4).toFixed(1) + '" y="' + (q[1] + 4).toFixed(1) + '"' + (d % 50 === 0 ? ' font-weight="700"' : "") + ">" + d + " m</text>"; }
  return out;
}

// ---------------- the camera: one per area ----------------
const phone = () => stage.clientWidth < 560;
function look(a) {
  const ar = L.areas[a]; if (!ar) return;
  const c = ar.camera, g = E.goal;
  S.area = a; S.gview = "";
  g.az = c.yaw + 360 * Math.round((E.view.az - c.yaw) / 360);
  // the skips pass in front of you 3.5 s after you arrive: whichever skip is at the bottom sets off with what the pocket has
  // (on the real clock the winder may be waiting for a full skip's worth of coal)
  // the tour arrives where something is happening: it fast-forwards the whole mine (air, gas, coal, winder, everything) to
  // the end of a bolting stand at the face, or until coal on the belt is in view at the belt road and pit bottom. Capped at
  // 270 s (one stand) and 240 s, a few tens of milliseconds. A visitor on their own sees it all in real time.
  if (S.touring && tourStep >= 0 && tourList[tourStep].cue && !B.active && !inEv) tourCue(a); // (scenario A only; never from inside an event, such as an ignition looking at its area, or mid-blast)
  if (a === "shaft") { const wp = A.phase(A.st.winder); A.cue("winder", wp === "load" || wp === "wind2" ? "wind" : "wind2", A.tWind / 2 - 3.5); }
  g.el = c.pitch; g.zoom = (D.REF / c.dist) * (phone() ? c.phone || 1.4 : 1); g.off = c.target.slice(); g.offK = 0.14;
  S.dirty = true; syncUi(); run();
}
const snap = () => { const v = E.view, g = E.goal; v.az = g.az; v.el = g.el; v.zoom = g.zoom; v.off = g.off.slice(); S.dirty = true; };
const camMoving = () => { const v = E.view, g = E.goal, o = v.off || [0, 0, 0], q = g.off || [0, 0, 0]; return Math.abs(g.az - v.az) > 0.02 || Math.abs(g.el - v.el) > 0.02 || Math.abs(g.zoom - v.zoom) > 0.002 || Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) > 0.02 || (E.xray > 0.004 && E.xray < 0.996); };
// what is on screen: the stage's area in the figure's W x H space, with a margin
function onScreen(bb) {
  const cw = stage.clientWidth || D.W, ch = stage.clientHeight || D.H, fs = Math.min(cw / D.W, ch / D.H) || 1, mx = (cw / fs) * 0.7, my = (ch / fs) * 0.7;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < 8; i++) { const s = E.project([i & 1 ? bb[3] : bb[0], i & 2 ? bb[4] : bb[1], i & 4 ? bb[5] : bb[2]]); x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[1]); }
  return x1 > D.W / 2 - mx && x0 < D.W / 2 + mx && y1 > D.H / 2 - my && y0 < D.H / 2 + my;
}
const mpos = (id, dz) => () => { const m = P.byId[id].m; return [m[9], m[10], m[11] + (dz || 1.5)]; };
const CALLOUTS = {
  surface: [{ p: [SX + 4.5, YI + 4.5, 22], text: "Headframe", sub: "over the winding shaft" }, { p: [-50, 10, 12], text: "Winder house" }, { p: [SX - 24.5, YR, 16], text: "Fan and evasé", sub: "pulls the air up the other shaft" }, { p: [24, 14, 9], text: "Stockpile" }, { p: [G_LAND[0], G_LAND[1], 2.2], text: "Gertie", sub: "back from orbit", when: () => GO.state.phase === "landed" }],
  shaft: [{ p: () => [P.skipX[0], P.skipY, ST0.winder.zA + 5], text: "Skip", sub: "15 t of coal a trip" }, { p: [SX + SR, -0.2, -96], text: "Buntons and guides", sub: "keep the skips on line" }, { p: [SX - 2.6, -1.2, -104], text: "Cables and pipes" }],
  pitbottom: [{ p: L.points.refuge.map((v, i) => v + (i === 2 ? 2.4 : 0)), text: "Refuge chamber" }, { p: [SX, 1.4, F + 3.6], text: "Cage", sub: "for people and gear" }, { p: [2.6, -1.4, F - 3], text: "Skip loading pocket" }, { p: mpos("gertie", 1.6), text: "Gertie", sub: "chief safety officer", when: () => !GO.launched }],
  haulage: [{ p: [214, P.beltY, F + 1.1], text: "Belt conveyor", sub: "3.5 m/s to pit bottom" }, { p: mpos("supply", 1.9), text: "Supply vehicle" }, { p: [DM.cuts[2], (YI + YR) / 2, F + 2.6], text: "Stopping", sub: "keeps the air on its way" }, { p: [230, -2.3, F + 2.85], text: "Vent tubing" }],
  sealed: [{ p: [DM.old.x0 + 0.8, YR, F + RH + 0.4], text: "Seal", sub: () => "concrete plug, " + sealPsi() }, { p: [DM.old.x0 + 31, YR, F + 2.2], text: "Roof fall" }, { p: [DM.old.x0 + 22, (YR + DM.old.yB) / 2, F + RH], text: "Old pillar", sub: "coal, never stone-dusted" }, { p: [DM.old.x0 + 3, DM.old.yB, F + 2], text: "Dead end" }],
  face: [{ p: mpos("miner", 2.2), text: "Continuous miner", sub: "61 t, cutting 3.3 m wide" }, { p: mpos("car1", 1.6), text: "Shuttle car" }, { p: mpos("bolter", 2.4), text: "Roof bolter" }, { p: mpos("feeder", 1.8), text: "Feeder-breaker", sub: "the belt starts here" }, { p: [390, -2.1, F + 2.8], text: "Brattice" }, { p: [397, -2.6, F + 2.8], text: "Methane monitor" }],
};
const inList = (list, a) => !!list && (" " + list + " ").indexOf(" " + a + " ") >= 0; // hide and only name one area or several, space separated
function draw() {
  if (!window.__mk2skip) E.render([]); // opens the frame, which steps the camera, so what's on screen is judged with this frame's view
  const objs = [];
  if (S.gview === "space") { drawSpace(objs); return; }
  for (const c of CHUNKS) { c.shown = false; if (inList(c.hide, S.area) || (c.only && !inList(c.only, S.area))) continue; if (!onScreen(c.bb)) continue; c.shown = true; objs.push({ cache: c.key, rev: (lightTheme ? "l" : "d") + c.rev, parts: c.parts }); }
  const nStatic = objs.length;
  live(objs);
  const o = E.view.off || E.goal.off || [0, 0, 0], R = (D.REF / E.view.zoom) * 1.2;
  E.shadowBox = [o[0] - R, o[1] - R, o[2] - R, o[0] + R, o[1] + R, o[2] + R];
  let svg = E.render(objs);
  sprites();
  gertieFx();
  svg += depthLabels();
  if (blastSeen && S.overlay === true) svg += blastOverlay();
  { const gl = gertieLabel(); svg += replayLabel(G_LABEL_H) + gl; }
  if (E.xray > 0.02) svg += E.callouts((CALLOUTS[S.area] || []).filter((c) => !c.when || c.when()).map((c) => (typeof c.p === "function" || typeof c.sub === "function" ? Object.assign({}, c, { p: typeof c.p === "function" ? c.p() : c.p, sub: typeof c.sub === "function" ? c.sub() : c.sub }) : c)).filter((c) => { const q = E.project(c.p); return q[0] > 20 && q[0] < D.W - 20 && q[1] > 20 && q[1] < D.H - 20; }), E.xray, E.fs < 0.62 ? {} : { topL: 70 });
  if (sceneG.innerHTML !== svg) sceneG.innerHTML = svg;
  S.drawn = nStatic; S.objs = objs.length;
}
// the space view (Gertie in orbit): the planet, the stars, her arc and her; nothing of the mine
function drawSpace(objs) {
  spaceScene(objs);
  // (the shadow map holds the planet only: a cow 380 km long drawn over it casts no shadow on it)
  const C = G_SPACE.c, RS = GO.C.RE * G_SPACE.k;
  E.shadowBox = [C[0] - RS, C[1] - RS, C[2] - RS, C[0] + RS, C[1] + RS, C[2] + RS - 0.5];
  let svg = E.render(objs);
  spaceFx();
  { const gl = gertieLabel(); svg += replayLabel(G_LABEL_H) + gl; }
  if (sceneG.innerHTML !== svg) sceneG.innerHTML = svg;
  S.drawn = 0; S.objs = objs.length;
}
// which named things are on screen now (parts, breakables, fixtures), for the checks and the x-ray
function seen() {
  const out = {}, onStage = (p) => { const q = E.project(p); return q[0] > 0 && q[0] < D.W && q[1] > 0 && q[1] < D.H; }, hit = (k) => { out[k] = (out[k] || 0) + 1; };
  for (const it of P.items) { const m = it.m, d = it.dims || [0, 0, 0], c = it.axis === "z" ? [m[9], m[10], m[11] + d[2] / 2] : [m[9], m[10], m[11] + Math.min(1, d[2] / 2)]; if (onStage(c)) hit(it.kind); }
  for (const b of P.breakables) if (!b.broken && onStage(b.pos)) hit(b.kind);
  for (const f of P.fixtures) if (onStage(f.pos)) hit(f.kind);
  return out;
}

// ---------------- the panel, the story line and the readout ----------------
const ui = { areas: [...document.querySelectorAll("[data-area]")], reset: document.querySelector("#reset"), slow: document.querySelector("#slow"), tour: document.querySelector("#tour"), shot: document.querySelector("#shot"), sound: document.querySelector("#sound"), replay: document.querySelector("#replay"), tube: document.querySelector("#tube"),
  sw: [...document.querySelectorAll("[data-sw]")], speed: [...document.querySelectorAll("[data-speed]")], light: document.querySelector("#light"),
  ch4: document.querySelector("#ch4-out"), bar: document.querySelector("#ch4-bar"), mon: document.querySelector("#mon-out"), tonnes: document.querySelector("#tonnes-out"), seal: document.querySelector("#seal-out") };
let lastShot = "", holdUntil = 0;
const say = (t) => { if (t !== lastShot) { ui.shot.textContent = t; lastShot = t; } };
// a line about something that has just happened holds the story line for a while (real seconds), then the area's line comes back
let realT = 0;
const tell = (t, secs) => { say(t); holdUntil = realT + (secs || 7); };
function syncUi() {
  ui.areas.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.area === S.area)));
  ui.slow.setAttribute("aria-pressed", String(S.slow)); ui.tour.setAttribute("aria-pressed", String(S.touring));
  if (ui.sound) { ui.sound.setAttribute("aria-pressed", String(SND.on)); const sm = ui.sound.querySelector("small"); if (sm) sm.textContent = SND.on ? "on" : "off"; }
  if (ui.replay) { ui.replay.setAttribute("aria-pressed", String(!!RP)); ui.replay.disabled = !blastSeen; }
  // on the floor of the mine it's the depth of pit bottom (200 m), in the shaft the depth of the camera's target
  const z = L.areas[S.area].camera.target[2], down = z < DM.floor + 5 ? -DM.floor : Math.round(-z), text = S.gview === "space" ? "Space · Gertie, " + Math.round(gState().alt / 1000) + " km up" : L.areas[S.area].label + (z < -5 ? " · " + down + " m down" : "");
  if (readout.textContent !== text) readout.textContent = text;
  if (realT >= holdUntil) say(areaSay(S.area));
  syncSw();
}
// ---------------- the switches: what is set, and what the shift says back ----------------
const pc = (v, d) => (100 * v).toFixed(d === undefined ? 2 : d) + " %";
// the monitor's state: ok (working, clear), tripped (it has cut the miner's power), alarm (bypassed and reading gas over the
// trip level), bypassed (bypassed, reading under it), warn (working, reading 1.0 % or more: it warns), covered (a bag over
// its head: reads clean air)
function monState() { if (SW.monitor === "covered") return "covered"; if (SH.tripped) return SW.monitor === "bypassed" ? "alarm" : "tripped"; if (SW.monitor === "bypassed") return "bypassed"; return SH.warned ? "warn" : "ok"; }
function syncSw() {
  for (const b of ui.sw) {
    const k = b.dataset.sw, v = SW[k];
    if (b.type === "range") { const n = Math.round(v * 100); if (+b.value !== n) b.value = n; const o = document.querySelector('[data-out="' + k + '"]'); if (o) o.textContent = n + " %"; continue; }
    const on = b.dataset.v !== undefined ? String(v) === b.dataset.v : !!v;
    if (b.getAttribute("aria-pressed") !== String(on)) b.setAttribute("aria-pressed", String(on));
  }
  for (const b of ui.speed) b.setAttribute("aria-pressed", String(+b.dataset.speed === S.speed));
}
let lastRead = -1;
function readouts() {
  if (realT - lastRead < 0.25 && lastRead >= 0) return;
  lastRead = realT;
  // the face: the methane where the monitor's head is, by the drum (what it would read, uncovered)
  const c = V.ch4[SH.monitorCell()], st = monState();
  ui.ch4.textContent = pc(c);
  ui.bar.style.width = Math.min(100, c * 1000).toFixed(1) + "%";
  ui.bar.dataset.state = c >= 0.044 ? "bad" : c >= 0.01 ? "warn" : "";
  const say2 = { ok: "Monitor <b>working</b>, reads " + pc(SH.reading), warn: '<span class="warn">Monitor <b>warning</b>, reads ' + pc(SH.reading) + "</span>", tripped: '<span class="bad">Monitor <b>tripped</b>, reads ' + pc(SH.reading) + ": miner off</span>", alarm: '<span class="warn">Monitor <b>bypassed</b>, alarming at ' + pc(SH.reading) + "</span>", bypassed: '<span class="warn">Monitor <b>bypassed</b>, reads ' + pc(SH.reading) + "</span>", covered: '<span class="warn">Monitor <b>covered</b>, reads ' + pc(0) + "</span>" }[st];
  const M = A.st.miner, what = S.dead && !B.active ? ' · <span class="bad"><b>wrecked</b>: no power, no air</span>' : S.dead || SH.lit ? ' · <span class="bad"><b>lit</b></span>' : SH.shooting ? " · stood off for a shot" : SH.cutting ? " · cutting" : M.stand > 0 ? " · miner stood, bolting the roof from its rigs" : M.working ? " · loading" : SH.power ? " · miner waiting for a car" : "";
  const h = say2 + what;
  if (ui.mon.innerHTML !== h) ui.mon.innerHTML = h;
  // the seal: intact or failed, and the pressure across it (kPa) against its rating
  const sh = sealLine();
  if (ui.seal && ui.seal.innerHTML !== sh) ui.seal.innerHTML = sh;
  const t = Math.floor(SH.tonnes).toLocaleString("en-AU") + " t hoisted";
  if (ui.tonnes.textContent !== t) ui.tonnes.textContent = t;
}
// the seal: its rating now (the switch), and what it says
const SEAL = P.breakables.find((b) => b.kind === "seal");
const sealKPa = () => (SW.seal50 ? SEAL.lapsedKPa : SEAL.kPa);
const sealPsi = () => (SW.seal50 ? "50 psi" : "120 psi");
function sealLine() {
  const dp = B.active ? B.sealDp(1) / 1000 : 0;
  if (B.sealOpen[0] || sealGone) return '<span class="bad"><b>Failed</b>' + (sealFail ? " at " + sealFail.toFixed(0) + " kPa across it" : "") + "</span> · " + sealPsi() + " seal, rated " + sealKPa() + " kPa";
  return "<b>Intact</b> · " + dp.toFixed(0) + " kPa across it, rated " + sealKPa() + " kPa (" + sealPsi() + ")" + (SW.seal50 ? ' · <span class="warn">area not kept inert</span>' : "");
}
// what each switch does, told when you set it
function swLine(k, v) {
  const q = (x) => x.toFixed(0) + " m³/s";
  if (k === "fan") return v ? "Fan running: " + q(V.Qfan) + " of air through the mine." : "Fan stopped. Nothing moves the air now, so the gas off the face and the ribs stays where it comes off.";
  if (k === "brattice") return v ? "Brattice up: it carries " + q(V.Qb) + " of fresh air into the heading to sweep the face." : "Brattice down. The air crosses the last cut-through and never reaches the face, 17 m further in. Watch the gas build there.";
  if (k === "drainage") return v ? "Gas drainage on: half the seam's gas is piped off before the coal is cut." : "Gas drainage off. The face gives off twice the methane: it reaches about 1.4 % while the miner cuts, and the monitor warns.";
  if (k === "monitor") return v === "ok" ? "Methane monitor working: it warns at 1 %, cuts the miner's power at 2 % and gives it back under 1 %." : v === "covered" ? "Monitor covered with a bag. It reads clean air whatever is round it, so it never trips." : "Monitor bypassed. It still reads and alarms, but it can't cut the power: the miner cuts on in gas.";
  if (k === "dustOut" || k === "dustIn") return "Stone dust " + (k === "dustOut" ? "outbye" : "inbye, at the face,") + " at " + Math.round(v * 100) + " %. " + (v >= 0.8 ? "At 80 % incombustible or more, coal dust on the roadway won't carry an explosion." : "Under 80 % incombustible, the coal dust on the roadway can join an explosion and carry it on.");
  if (k === "explosive") return v === "quarry" ? "Quarry explosive and a cowboy shotfirer: the odd stone shot at the face goes off with no gas test first, and with an explosive that isn't made for gas." : "Permitted explosive (P5) for the odd stone shot at the face. The shotfirer tests for gas first and won't fire at 1 % or more.";
  if (k === "pocket") return v ? "A gas pocket at the face: a blower giving off 0.25 m³/s of methane." : "The gas pocket is spent.";
  if (k === "sandstone") return v ? "Sandstone in the roof: the miner's picks strike sparks off it while it cuts." : "No more sandstone: the picks cut only coal.";
  if (k === "enclosure") return v ? "A damaged flameproof enclosure on the miner: a spark inside can now get out while it has power." : "The enclosure is repaired.";
  if (k === "seal50") return v ? "The old workings behind a 50 psi seal, and nobody keeping them inert or checking them. A 50 psi seal is only allowed where the sealed area is monitored and kept inert; this one has an explosive atmosphere behind it." : "The old workings behind a 120 psi seal, the minimum the rule asks for when a sealed area is not kept inert.";
  return "";
}
// set a switch (the panel, the demo and the tests all come through here); the air re-solves itself if it needs to
function setSw(k, v) {
  if (!(k in SW)) return false;
  if (k === "fan") v = +v ? 1 : 0;
  else if (k === "dustOut" || k === "dustIn") v = clamp(+v, 0, 1);
  else if (k === "monitor") { if (["ok", "covered", "bypassed"].indexOf(v) < 0) return false; }
  else if (k === "explosive") { if (v !== "P5" && v !== "quarry") return false; }
  else v = !!v;
  SW[k] = v;
  tell(swLine(k, v));
  syncSw(); lastRead = -1; S.dirty = true; run();
  return true;
}
function setSpeed(n) { S.speed = [1, 10, 100].indexOf(+n) >= 0 ? +n : 1; tell("Time x" + S.speed + (S.speed === 100 ? ": an hour of the shift in 36 s." : S.speed === 10 ? ": an hour of the shift in 6 min." : ": real time."), 4); syncSw(); run(); }
// what the shift reports: the monitor, the shots, and an ignition
const SOURCE = { sandstone: "sparks from the picks striking sandstone", enclosure: "a spark from the damaged enclosure on the miner", shot: "the quarry explosive fired at the face", light: "a flame put to it" };
const EVENTS = [];
let inEv = 0;
function onEvents(evs) { inEv++; try { onEvents1(evs); } finally { inEv--; } }
function onEvents1(evs) {
  for (const e of evs) {
    EVENTS.push(e); if (EVENTS.length > 200) EVENTS.shift();
    if (e.kind === "trip") tell(e.bypassed ? "Methane at " + pc(e.reading) + " at the monitor. It alarms, but it's bypassed, so the miner cuts on." : "The methane monitor read " + pc(e.reading) + " and cut the miner's power. It stays off until the reading falls under 1 %; the shuttle cars wait.");
    else if (e.kind === "reset" && SW.monitor === "ok") tell("Methane under 1 % at the monitor: the miner has its power back.", 5);
    else if (e.kind === "shot") tell(e.tested ? "Stone shot fired at the face. The shotfirer tested first: " + pc(e.ch4, 1) + " methane, under the 1 % limit." : "Stone shot fired at the face with quarry explosive. The cowboy shotfirer didn't test for gas: there was " + pc(e.ch4, 1) + ".", 6);
    else if (e.kind === "shotheld") tell("Stone shot held. The shotfirer tested the face and found " + pc(e.ch4, 1) + " methane, over the 1 % limit for firing.", 7);
    else if (e.kind === "warn" && SW.monitor === "ok") tell("Methane " + pc(e.reading) + " at the miner's monitor: it warns. At 2 % it will cut the power.", 5);
    else if (e.kind === "burning") tell("Already burning.", 3);
    else if (e.kind === "nofuel") tell("Nothing to light: the methane is under 4.4 % everywhere (" + pc(e.max, 1) + " at most).", 6);
    else if (e.kind === "ignite" && B.active) tell("Already burning.", 3); // one ignition starts the blast; nothing restarts it
    else if (e.kind === "dead") tell("The mine is wrecked: no power, no air moving, nothing to light it with. Reset puts it back.", 6);
    else if (e.kind === "ignite") {
      const c = L.cells[e.cell];
      tell("Ignition: " + SOURCE[e.source] + ", in " + pc(e.ch4, 1) + " methane " + (c.area === "face" ? "at the face." : "in the " + L.areas[c.area].label.toLowerCase() + "."), 9);
      startBlast(e.cell);
      if (c.area !== S.area) look(c.area);
    }
  }
}
// the blast: one ignition starts it; the shift (air, gas, machines) stands still while it runs; when it is over the gas left
// unburnt goes back to the ventilation and the sources can light again. What breaks and what moves is the wreck's (WK,
// through the blast's per-substep hook): the page tells the ventilation which stoppings went, rebuilds the dressing round
// what broke (batched: at most every 0.15 s) and draws the rest from WK's state. The machines are handed to the wreck for
// good when the blast starts (Reset gives them back to the shift).
let blastSeen = false;
// the seal: sealGone once it has failed (it stays open, and the old workings hold air, for any later blast until Reset);
// sealFail, the pressure across it when it went; sealPeak, the most it has had across it in this blast; the story lines
// told once each
let sealGone = false, sealFail = 0, sealPeak = 0, sealTold = false, detTold = false;
const WK_IDS = P.items.filter((it) => (it.vehicle || it.kind === "feeder") && it.mass > 0).map((it) => it.id);
// From the moment it lights the mine is dead (S.dead): the shift stops, and once the blast is over the power stays off, the
// lamps dark, the belt, the fan and the winder stopped, and the smoke and afterdamp where the blast left them, until Reset.
// The chase camera follows it (unless a hand takes the view), and the recorder keeps it for the replay.
function startBlast(cell) {
  B.load(V.ch4, SW, sealGone ? { sealGone: true } : undefined); B.ignite(cell); WK.start(B); REC.start();
  for (const id of WK_IDS) A.release(id);
  blastSeen = true; S.blastMs = 0; S.blastMsMax = 0; sealPeak = 0; sealTold = sealGone; detTold = false;
  S.dead = true; S.after = 0; S.chase = true; S.autoReplayed = false; CH.log = []; CH.done = new Set(); CH.ev = 0; CH.lastIn = {}; clatSeen = 0; gasLive = -1;
  MARKS_EXTRA.length = 0; GCH.log = [];
  // (a blast lit after the launch tube finds her back at pit bottom with her hat: the solver decides what happens to her in it)
  GO.reset(); GS.clock = ""; GS.view = ""; GS.follow = false; GS.told = {}; GS.lines = null; S.gview = "";
  for (const c of COLLARS) Object.assign(c, { fire: Infinity, tmixMax: 0, cmixMax: 0, ymixMax: 0, burned: false, burning: false, Q: 0, fireV: 0 });
  resetPlumes(0); quietFx(); clearSkins();
}
// the seal goes the moment the pressure across it reaches its rating (120 psi, or 50 psi with the switch): the wreck checks
// it after every substep, with the stoppings and everything else
// (and the recorder, and the collars watched for the hot gas coming out: the first substep it leaves either one over 600 K)
B.onSub = (b, h) => {
  const t0 = performance.now(); WK.onSub(b, h); S.wreckAcc += performance.now() - t0;
  REC.onSub();
  for (const c of COLLARS) if (c.fire === Infinity && b.cells.T[c.b] > 600 && b.cells.u[c.b] > 5) c.fire = b.t;
  // Gertie: she braces when the pressure reaches her; the wind at her or a detonation launches her (read only: her flight
  // never feeds back into the solver)
  if (GO.watch(b, G_BC) === "launch") gertieLaunched(GO.how);
};
// what the wreck reports: a stopping down (the ventilation is told), the seal's failure, the plant damaged; the dressing rebuilt
// round what has broken, at most every 0.15 s (each rebuild costs a frame tens of milliseconds)
let lastRebuild = -1;
function wreckEvents(evs, force) {
  for (const e of evs) {
    if (e.kind === "stopping") { const b = P.breakables.find((q) => q.id === e.id); if (b) V.blowStopping(b.n); }
    else if (e.kind === "seal") sealFail = e.kPa;
    else if (e.kind === "fan" || e.kind === "headframe") rebuildSurface();
  }
  if (WK.seal.kPa * 1000 > sealPeak) sealPeak = WK.seal.kPa * 1000;
  // the chunks round what broke wait in a queue; each frame rebuilds at most two of them (all of them when forced: the blast's
  // end, Reset), so no frame meshes many at once
  for (const c of WK.brokeChunks) dressQ.add(c);
  WK.brokeChunks.clear();
  // (each frame re-meshes chunks one at a time until DRESS_MS of wall time is spent, at least one; all of them when forced)
  if (dressQ.size && (force || realT - lastRebuild > 0.05)) {
    const t0 = performance.now();
    if (force) { const now = new Set(dressQ); dressQ.clear(); rebuildDressing(now); }
    else { let k = 0; while (dressQ.size && (k++ === 0 || performance.now() - t0 < DRESS_MS)) { const c = dressQ.values().next().value; dressQ.delete(c); rebuildDressing(new Set([c])); } }
    lastRebuild = realT; S.dressMs = performance.now() - t0;
  }
}
const dressQ = new Set(), DRESS_MS = 3;
// the debris that has come to rest is baked into one mesh per 24 m of mine (by place, as the dressing is), so a heap of a few
// hundred pieces draws as a handful of objects; at most one such chunk is rebuilt a frame, and a piece that wakes again is
// taken out of its chunk and drawn on its own
const BAKE = new Map(); let bakeTurn = 0;
function bakeKey(f) { return "bk:" + Math.floor(f.pos[0] / 24) + ":" + Math.floor(f.pos[1] / 24) + ":" + Math.floor(f.pos[2] / 40); }
function debLv(f) { return Math.min(4, Math.round((1 - Math.exp(-f.I / WK.consts.charI0)) * 4)); }
function bakeStep() {
  for (const f of WK.debris) {
    if (f.baked && (!f.sleep || debLv(f) !== f.bakedLv)) { const c = BAKE.get(f.baked); if (c) { c.set.delete(f); c.dirty = true; c.lastAdd = -1; } f.baked = null; }
    if (!f.baked && f.sleep && !f.pending) { const k = bakeKey(f); let c = BAKE.get(k); if (!c) { c = { key: k, set: new Set(), rev: 0, parts: [], bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], dirty: false, n: BAKE.size }; BAKE.set(k, c); } c.set.add(f); f.pending = k; c.dirty = true; c.lastAdd = realT; c.waiting = (c.waiting || 0) + 1; }
  }
  // (batched: a chunk is re-meshed once no piece has joined it for 0.4 s, or once 20 are waiting)
  const list = [...BAKE.values()].filter((c) => c.dirty && (realT - c.lastAdd > 0.4 || c.waiting >= 20 || !c.waiting));
  if (!list.length) return;
  const c = list[bakeTurn++ % list.length];
  c.dirty = false; c.waiting = 0; c.parts = []; c.bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const f of c.set) {
    const lv = debLv(f), col0 = DEB_COL[f.kind] || "#6d6a64"; f.baked = c.key; f.bakedLv = lv; f.pending = null;
    c.parts.push(boxMesh(f, lv ? mixHex(col0, SOOT, (lv / 4) * 0.85) : col0, DEB_MAT[f.kind] || "matte"));
    const r = f.h[0] + f.h[1] + f.h[2]; for (let i = 0; i < 3; i++) { c.bb[i] = Math.min(c.bb[i], f.pos[i] - r); c.bb[i + 3] = Math.max(c.bb[i + 3], f.pos[i] + r); }
  }
  c.rev++;
}
// a debris piece as a mesh in world space: its eight corners turned and placed, six flat faces
function boxMesh(f, col, mat) {
  const R = f.R, h = f.h, p = f.pos, pts = [], idx = [], N = [];
  const C = (sx, sy, sz) => { const x = sx * h[0], y = sy * h[1], z = sz * h[2]; return [p[0] + R[0] * x + R[1] * y + R[2] * z, p[1] + R[3] * x + R[4] * y + R[5] * z, p[2] + R[6] * x + R[7] * y + R[8] * z]; };
  const FACES = [[0, 1, [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [0, -1, [[-1, 1, -1], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1]]], [1, 1, [[1, 1, -1], [-1, 1, -1], [-1, 1, 1], [1, 1, 1]]], [1, -1, [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]], [2, 1, [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [2, -1, [[-1, 1, -1], [1, 1, -1], [1, -1, -1], [-1, -1, -1]]]];
  for (const [ax, sg, cs] of FACES) {
    const n = [R[ax] * sg, R[3 + ax] * sg, R[6 + ax] * sg], k = pts.length;
    for (const q of cs) { pts.push(C(q[0], q[1], q[2])); N.push(n); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return K.mesh(pts, idx, col, { norm: N, mat });
}
const inOld = (cell) => cell >= 0 && L.cells[cell].area === "sealed";
function stepBlast(dt, work, ms) {
  B.step(dt, work, ms);
  wreckEvents(WK.update(B, dt));
  if (B.sealOpen[0] && !sealTold) {
    sealTold = true; sealGone = true; lastRead = -1;
    tell("The seal on the old workings has failed: " + sealFail.toFixed(0) + " kPa across it, against its " + sealKPa() + " kPa (" + sealPsi() + "). The flame is going into 344 m of methane in its explosive range.", 9);
  }
  if (!detTold && B.ddt && inOld(B.ddt.cell)) {
    detTold = true;
    tell("Detonation in the old workings: the flame turned into a detonation " + Math.round(Math.hypot(B.ddt.x - DM.old.x0, B.ddt.y - YR)) + " m in, running at about 1,500 m/s. It stays in there: the air and dust outside the seal can't detonate. A detonation-strength blast wave and a violent dust flame come back out into the mine.", 12);
  }
  if (!B.active) endBlast();
}
function endBlast() {
  B.methaneLeft(V.ch4); lastRead = -1; wreckEvents([], true); // (no rearm: the mine stays dead until Reset)
  if (SEAL && !B.sealOpen[0] && sealPeak > 20e3) tell("The seal held: at most " + (sealPeak / 1000).toFixed(0) + " kPa across it, against its " + sealKPa() + " kPa (" + sealPsi() + "). The old workings never joined in.", 8);
}
// the replay plays by itself once the action is over (no flame, and a second past the last thing to happen), if the chase
// camera was following it (a hand on the view stops both); once a blast
function autoReplay() {
  if (RP || !S.chase || S.autoReplayed || !blastSeen || !REC.n().gas) return;
  // (and not while Gertie is in the air, or in the 1.5 s after she lands)
  const over = (!B.active || (B.stage === "out" && B.t > lastMarkT() + 1.5)) && !gFlying();
  if (over) { S.autoReplayed = true; replay({ auto: true }); }
}
function lastMarkT() { const m = marks(); let t = 0; for (const q of m) if (q.kind !== "landed") t = Math.max(t, q.t); return t; }
function blastFF(sec) { let left = +sec || 0; while (left > 1e-9 && B.active) { const h = Math.min(0.05, left); stepBlast(h, Infinity); left -= h; } S.dirty = true; run(); }
// warm the solver up at idle: a throwaway blast runs the first 0.6 s of a full-dust explosion in small pieces, so the
// JavaScript engine has compiled it before anyone lights the mine (the first real frames would otherwise stall). It
// stops the moment the real one starts.
let warm = null, warmN = 0;
function warmBlast() {
  if (B.active || warmN > 200) { warm = null; return; }
  if (!warm) {
    warm = makeBlast(L); const face = L.segs.find((q) => q.kind === "heading");
    warm.load(L.cells.map((c) => (L.segs[c.seg].kind === "heading" ? 0.095 : 0)), Object.assign({}, SW, { dustOut: 0.5, dustIn: 0.5 }));
    warm.ignite(face.cells[face.n - 1]);
  }
  warm.step(0.02, Infinity, 4); warmN++;
  if (warm.active && warm.t < 0.6) setTimeout(warmBlast, 40); else warm = null;
}
setTimeout(warmBlast, 1500);
function lightAt(cell) { if (B.active) { onEvents([{ kind: "burning", cell: B.ignited }]); return; } if (S.dead) { onEvents([{ kind: "dead" }]); return; } const c = L.cells[cell]; if (!c) return; onEvents([{ kind: "ignite", cell, source: "light", ch4: V.ch4[cell], x: c.x, t: 0 }]); }
function lightIt() { onEvents(B.active ? [{ kind: "burning", cell: B.ignited, t: 0 }] : S.dead ? [{ kind: "dead" }] : SH.lightIt(V)); }
// the tour's honest fast-forwards
// (the belt in view, and how much of it must carry coal: at pit bottom the belt runs half hidden behind the floor's cut, so
// the tour waits until coal covers most of what shows, not just the first lump)
const BELT_SEEN = { haulage: [207, 237, 0], pitbottom: [8, 34, 0.7] };
function beltCoalIn(x0, x1, share) {
  const B = A.st.belt, NS = B.load.length, RL = NS * B.du, X1 = P.beltX[1];
  let n = 0, all = Math.max(1, Math.round((Math.min(x1, X1) - Math.max(x0, P.beltX[0])) / B.du));
  for (let j = 0; j < NS; j++) { if (B.load[j] < 4) continue; const x = X1 - ((((j * B.du + B.off) % RL) + RL) % RL); if (x >= x0 && x <= x1 && x >= P.beltX[0]) { n++; if (!share || n >= share * all) return true; } }
  return false;
}
function tourCue(a) {
  // (the surface: the skip on its way up is timed to arrive and tip a few seconds after you get there, as the shaft's are
  // timed to pass you; one at the bottom sets off with what the pocket has)
  if (a === "surface") { const wp = A.phase(A.st.winder), ph = wp === "load" || wp === "wind" ? "wind" : "wind2"; A.cue("winder", ph, Math.max(wp === ph ? A.st.winder.t : 0, A.tWind - 5)); return; }
  if (a === "face" && A.st.miner.stand > 0) { S.cueFf = Math.min(270, Math.ceil(A.st.miner.stand)); ff(S.cueFf); return; }
  const span = BELT_SEEN[a]; if (!span) return;
  let n = 0; while (n < 240 && !B.active && !S.dead && !beltCoalIn(span[0], span[1], span[2])) { onEvents(SH.step(1, SW, V)); n++; }
  S.cueFf = n;
}
// fast-forward the shift by simulated seconds, without drawing
function ff(sec) { let left = +sec || 0; while (left > 1e-9 && !B.active && !S.dead) { const h = Math.min(1, left); onEvents(SH.step(h, SW, V)); left -= h; } lastRead = -1; S.dirty = true; run(); }
function resetMine() {
  if (RP) endReplay();
  const was = blastSeen;
  S.speed = 1; WK.reset(); B.reset(); REC.clear(); for (const id of WK_IDS) A.reclaim(id); blastSeen = false; sealGone = false; S.dead = false; S.chase = false; S.after = 0; CH.log = []; CH.done = new Set();
  dressQ.clear(); if (was) rebuildDressing(); else rebuildDressing(WK.brokeChunks); WK.brokeChunks.clear(); rebuildSurface(); clearSkins(); resetPlumes(0); quietFx();
  GO.reset(); MARKS_EXTRA.length = 0; GS.clock = ""; GS.view = ""; GS.follow = false; GS.told = {}; GS.lines = null; GCH.log = []; S.gview = "";
  sealFail = 0; sealPeak = 0; Object.assign(SW, defaultSwitches()); V.reset(); V.solve(SW); stPut(A.st, ST_START); SH.S.inSkip[0] = 0; SH.S.inSkip[1] = 0; SH.S.refresh = 0; SH.reset(); for (const id of ["miner", "car1", "car2"]) A.hold(id, false); settle(); holdUntil = 0; lastRead = -1; syncUi();
}

// ---------------- the demo tour: four scenarios, looping ----------------
// A: a normal shift, the coal coming out. B: the catastrophe: the fan stopped, the monitor bypassed, the drainage off, the
// stone dust let go and the old workings behind a lapsed 50 psi seal, an hour of gas, then lit (the switches that breach the
// seal and launch Gertie on both grids, measured). C: the same gas with the stone dust kept up: a methane flash. D: quarry
// explosive fired in gas at the face. Each act is [seconds into the scenario, what it does]; null ends the scenario. The
// tour's clock stands still while a blast, Gertie's flight or the replay is playing (tourBusy), so it never cuts them short;
// the gas builds at x100 (said so), and the rest of the hour is the shift's honest fast-forward. Any hand on the figure but
// Sound stops it.
const tsw = (o, line, secs) => { for (const k in o) setSw(k, o[k]); if (line) tell(line, secs || 7); };
const lapse = (n, line) => { S.speed = n; syncSw(); if (line) tell(line, 9); };
const hourIn = (sec, line) => { S.speed = 1; syncSw(); ff(sec - SH.S.t); if (line) tell(line, 7); };
// A starts from a clean mine: it resets only if the mine is not as Reset leaves it (a blast, a switch, the time)
// (Gertie away on a flight of the launch tube counts too: the tour's camera, not hers)
function fresh() { const d = defaultSwitches(); if (S.dead || blastSeen || B.active || GO.launched || S.speed !== 1 || Object.keys(d).some((k) => SW[k] !== d[k])) resetMine(); }
const TOUR = [
  { id: "A", cue: true, acts: [
    [0, () => { fresh(); look("face"); tell("The demo, 1 of 4: a normal shift. The coal comes out: cut at the face, carried out on the belt, wound up the shaft. The tonnes count it at the surface.", 7); }],
    [7, () => look("haulage")], [14, () => look("pitbottom")], [21, () => look("shaft")], [28, () => look("surface")], [35, null]] },
  { id: "B", acts: [
    [0, () => { resetMine(); look("face"); tell("The demo, 2 of 4: the catastrophe. Watch the switches.", 4); }],
    [3, () => tsw({ fan: 0 })],
    [7, () => tsw({ monitor: "bypassed", drainage: false }, "Monitor bypassed and gas drainage off: the miner cuts on in gas, and the face gives off twice the methane.")],
    [11, () => tsw({ dustOut: 0.5, dustIn: 0.5 }, "Stone dust let go to 50 % incombustible, outbye and at the face. The coal dust on the roadways can now join an explosion and carry it on.")],
    [16, () => { look("sealed"); tsw({ seal50: true }); }],
    [24, () => { look("face"); lapse(100, "Time x100: with no air moving, the methane builds at the face and spreads out along the roadways. The monitor alarms, but it can't stop the miner."); }],
    [33, () => hourIn(3600, "An hour since the fan stopped (fast-forwarded, the whole mine). Now something lights it.")],
    [37, () => lightIt()], [43, null]] },
  { id: "C", acts: [
    [0, () => { resetMine(); look("face"); tell("The demo, 3 of 4: the same gas, but the stone dust kept up at 85 %.", 5); }],
    [3, () => tsw({ fan: 0, monitor: "bypassed", drainage: false, seal50: true }, "The same sabotage as before: fan stopped, monitor bypassed, drainage off, the old workings behind the lapsed 50 psi seal. Only the stone dust is kept up, at 85 % incombustible.", 8)],
    [10, () => lapse(100, "Time x100: the same hour of gas building.")],
    [17, () => hourIn(3600, "An hour on. The same light, the same gas.")],
    [20, () => lightIt()], [26, null]] },
  { id: "D", acts: [
    [0, () => { resetMine(); look("face"); tell("The demo, 4 of 4: quarry explosive in gas.", 5); }],
    [3, () => tsw({ brattice: false })],
    [8, () => tsw({ explosive: "quarry" })],
    [13, () => lapse(100, "Time x100: with the brattice down the gas builds in the heading. The monitor trips the miner, as it should.")],
    [21, () => hourIn(3624, "An hour into the shift: the stone shot is due. The miner stands off for it, and the cowboy shotfirer doesn't test for gas.")],
    [36, null]] },
];
let tourStep = -1, tourClock = 0, actions = [], tourList = TOUR;
const TLOG = []; // (what each scenario ended in, for the checks)
let tourStart = null;
// (the mine as Reset leaves it, checked after each scenario's first act)
function tourClean() { const d = defaultSwitches(); return !S.dead && !blastSeen && !B.active && !RP && !GO.launched && !sealGone && !WK.debris.length && !P.breakables.some((b) => b.broken) && S.speed === 1 && Object.keys(d).every((k) => SW[k] === d[k]); }
function tourOutcome() {
  const s = tourList[tourStep]; if (!s) return;
  TLOG.push({ id: s.id, clean: tourStart ? tourStart.clean : null, tonnes0: tourStart ? tourStart.tonnes : 0, tonnes: SH.tonnes, simT: SH.S.t, lit: blastSeen ? (SH.lit ? SH.lit.source : "light") : "", seal: !!B.sealOpen[0], ddt: B.ddt ? L.cells[B.ddt.cell].area : "", launched: GO.launched, braced: GO.braced, phase: GO.state.phase, replays: S.replays - (tourStart ? tourStart.replays : 0), sealAt: B.sealOpen[0] ? B.sealAt[0] : -1, ddtT: B.ddt ? B.ddt.t : -1, how: GO.how, qLaunch: GO.qLaunch || 0, tLaunch: GO.launched ? GO.tL : -1, qMax: GO.qMax, ch4Face: V.ch4[SH.faceCell], broken: P.breakables.filter((b) => b.broken).length, dead: S.dead, flameIn: blastSeen ? Object.keys(arrivals()).filter((a) => VIEWCELLS[a].some((b) => bTF[b] < Infinity)) : [], clock: tourClock });
  if (TLOG.length > 40) TLOG.shift();
}
function tourTick() {
  if (tourStep < 0 || !actions.length) {
    if (tourStep >= 0) tourOutcome();
    tourStep = (tourStep + 1) % tourList.length;
    actions = tourList[tourStep].acts.map(([w, fn]) => [tourClock + w, fn]);
    tourStart = null;
  }
  while (actions.length && tourClock >= actions[0][0]) { const fn = actions.shift()[1]; if (fn) { fn(); if (!tourStart) tourStart = { tonnes: SH.tonnes, replays: S.replays, clean: tourClean() }; } else actions = []; }
}
// (the tour stands still while something it set going is playing out: a blast, her flight, the replay, or the wait for the
// replay to start by itself once the action is over)
// (once the replay has played, a blast still smouldering on in the solver doesn't hold it: the next scenario's Reset ends it)
function tourBusy() {
  if (RP || (B.active && !S.autoReplayed)) return true;
  if (!blastSeen) return false;
  if (gFlying()) return true;
  return S.chase && !S.autoReplayed && S.after < 30;
}
// tour(on, only): only, a list of scenario ids, runs just those (for the checks)
function tour(on, only) { S.touring = !!on; if (on) GS.follow = false; tourStep = -1; tourClock = 0; actions = []; tourList = only ? TOUR.filter((s) => only.indexOf(s.id) >= 0) : TOUR; syncUi(); run(); }

let frame = 0, last = 0, visible = false;
function tick(t) {
  const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60;
  last = t;
  const sdt = S.hold ? 0 : dt * (S.slow ? 0.2 : 1); // (S.hold: the checks and the grabs stop the clock to look)
  S.t += sdt; realT += dt;
  if (S.touring && !tourBusy()) { tourClock += sdt; tourTick(); }
  const t0 = performance.now();
  S.wreckAcc = 0;
  // the replay holds the live mine (the blast too, if it is still going) while it plays
  if (RP) stepReplay(sdt);
  else if (B.active) { const b0 = performance.now(); stepBlast(sdt, Infinity, BLAST_MS); const bm = performance.now() - b0; S.wreckMs = S.wreckAcc; S.blastMs = S.blastMs ? S.blastMs * 0.9 + bm * 0.1 : bm; S.blastMsMax = Math.max(S.blastMsMax || 0, bm); }
  else { if (!S.dead) onEvents(SH.step(sdt * S.speed, SW, V)); if (WK.moving()) wreckEvents(WK.update(B, sdt)); else if (WK.brokeChunks.size) wreckEvents([], true); }
  if (blastSeen && !B.active && !RP) S.after += sdt;
  gertieStep(sdt);
  if (!S.dead) stepMotes(sdt); else MOTES.length = 0;
  const f0 = performance.now();
  frameGas(); if (blastSeen || RP) stepPlumes(vt());
  chaseStep(); autoReplay();
  let fx = performance.now() - f0;
  if (realT >= holdUntil && holdUntil > 0) { holdUntil = 0; say(areaSay(S.area)); }
  readouts();
  if (WK.debris.length && !window.__noBake) bakeStep(); else if (BAKE.size) BAKE.clear();
  dressCheck();
  if (dressQ.size) wreckEvents([]);
  S.dirty = false; const d0 = performance.now(); draw(); S.drawMs = performance.now() - d0;
  const f1 = performance.now();
  if (!window.__mk2skip) viewFx();
  soundMix();
  S.fxMs = fx + performance.now() - f1; // (the blast's drawing outside draw(): the frame's gas, the puffs, the chase, flash and sound)
  const ms = performance.now() - t0; S.ms = S.ms ? S.ms * 0.9 + ms * 0.1 : ms; S.msMax = Math.max(S.msMax || 0, ms);
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const takeOver = () => { if (S.touring) { S.touring = false; actions = []; tourStep = -1; } };
const act = (fn) => (...a) => { takeOver(); fn(...a); syncUi(); run(); };
function set(o) {
  if (o.tour !== undefined) tour(o.tour);
  if (o.slow !== undefined) { S.slow = !!o.slow; }
  if (o.overlay !== undefined) S.overlay = !!o.overlay; // (the blast's strip chart, for checking; off unless asked)
  if (o.area) { if (RP) endReplay(); S.chase = false; look(o.area); }
  if (o.run) { for (let i = 0; i < o.run * 30; i++) { onEvents(SH.step(1 / 30, SW, V)); stepMotes(1 / 30); } }
  if (o.sw) for (const k in o.sw) setSw(k, o.sw[k]);
  if (o.speed) setSpeed(o.speed);
  if (o.ff) ff(o.ff);
  if (o.light) lightIt();
  if (o.lightAt !== undefined) lightAt(o.lightAt);
  if (o.blastFF) blastFF(o.blastFF);
  if (o.chase !== undefined) S.chase = !!o.chase;
  if (o.hold !== undefined) S.hold = !!o.hold;
  if (o.replay) replay();
  if (o.settleWreck) { for (let i = 0; i < 900 && !B.active && WK.moving(); i++) wreckEvents(WK.update(B, 0.1)); wreckEvents([], true); }
  if (o.cue) A.cue(o.cue[0], o.cue[1], o.cue[2]);
  if (o.az !== undefined) E.goal.az = o.az;
  if (o.el !== undefined) E.goal.el = o.el;
  if (o.zoom !== undefined) E.goal.zoom = o.zoom;
  if (o.xray !== undefined) { setX(!!o.xray); if (o.snap) E.xray = o.xray ? 1 : 0; }
  if (o.snap) { snap(); S.ms = 0; S.msMax = 0; }
  S.dirty = true; syncUi(); run();
}
// (an area picked by hand takes the view from the chase camera, and from a replay)
const userLook = (a) => { S.chase = false; GS.follow = false; if (RP) endReplay(); look(a); };
ui.areas.forEach((b) => b.addEventListener("click", act(() => userLook(b.dataset.area))));
// Sound: off until pressed (no audio is set up before); it doesn't stop the tour
if (ui.sound) ui.sound.addEventListener("click", () => { SND.toggle(); syncUi(); });
// Replay: the key moments of the last blast again, slowly; pressed while it plays, back to the mine as it is
if (ui.replay) ui.replay.addEventListener("click", act(() => { if (RP) endReplay(); else replay(); }));
// Reset: the mine back to its start (switches, gas and shift) and the view back to this area's own
const resetAll = () => { resetMine(); look(S.area); tell("Reset: every switch back to safe, the gas cleared and settled, the shift started again.", 5); };
ui.reset.addEventListener("click", act(resetAll));
ui.slow.addEventListener("click", act(() => { S.slow = !S.slow; }));
ui.tour.addEventListener("click", () => tour(!S.touring));
// the switches: every one of them is a hand on the figure, so it stops the tour
for (const b of ui.sw) {
  const k = b.dataset.sw;
  if (b.type === "range") b.addEventListener("input", act(() => setSw(k, b.value / 100)));
  else b.addEventListener("click", act(() => setSw(k, b.dataset.v !== undefined ? b.dataset.v : !SW[k])));
}
for (const b of ui.speed) b.addEventListener("click", act(() => setSpeed(b.dataset.speed)));
ui.light.addEventListener("click", act(lightIt));
// the cow launch tube: made up, labelled so, and it changes none of the physics
if (ui.tube) ui.tube.addEventListener("click", act(cowTube));
// any hand on the stage stops the tour: a drag, a pinch, a press on its tools (x-ray, zoom, home, full screen), a ctrl-wheel
// zoom (a plain wheel only scrolls the page, so it doesn't count). The tools' clicks are caught too, for the keyboard.
stage.addEventListener("pointerdown", (ev) => { takeOver(); if (!ev.target.closest("button")) { S.chase = false; GS.follow = false; } syncUi(); });
stage.addEventListener("wheel", (ev) => { if (ev.ctrlKey || ev.metaKey || document.fullscreenElement) { takeOver(); syncUi(); } }, { passive: true });
stage.querySelectorAll("[data-mk]").forEach((b) => b.addEventListener("click", () => { takeOver(); syncUi(); }));
// the home button and a double click go back to this area's own view, not the engine's starting one
const homeB = stage.querySelector('[data-mk="home"]');
if (homeB) homeB.addEventListener("click", act(() => userLook(S.area)));
stage.addEventListener("dblclick", (ev) => { if (!ev.target.closest("button,a")) act(() => userLook(S.area))(); });
stage.addEventListener("keydown", (ev) => {
  const n = "123456".indexOf(ev.key);
  if (n >= 0) { ev.preventDefault(); act(() => userLook(n < 5 ? L.order[n] : "sealed"))(); return; }
  if (ev.key === "t") { ev.preventDefault(); tour(!S.touring); return; }
  const map = { x: () => setX(!E.xrayOn), r: resetAll, s: () => { S.slow = !S.slow; }, c: cowTube };
  if (map[ev.key]) { ev.preventDefault(); act(map[ev.key])(); }
});
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) S.touring = false;
window.__fig = { E, S, layout: L, look: (a) => look(a), set, tour, counts: () => ({ chunks: CHUNKS.length, bake: BAKE.size, dressQ: dressQ.size, events: EVENTS.length, wkEvents: WK.events.length, debris: WK.debris.length, marks: marks().length, marksExtra: MARKS_EXTRA.length, gch: GCH.log.length, chase: CH.log.length, rec: REC.n(), recBytes: REC.bytes(), puffs: COLLARS.reduce((a, c) => a + c.puffs.length, 0), tlog: TLOG.length, objs: S.objs, sceneLen: sceneG.innerHTML.length, debKeys: new Set(WK.debris.map((f) => f.key || "deb:" + f.kind + ":" + f.h.map((v) => v.toFixed(2)).join(","))).size }), tourLog: TLOG, tourState: () => ({ step: tourStep, id: tourStep >= 0 ? tourList[tourStep].id : "", clock: tourClock, busy: tourBusy(), left: actions.length }), chunks: CHUNKS, parts: P, alive: A, seen, rebuildDressing, freeze: () => { visible = false; cancelAnimationFrame(frame); frame = 0; },
  SW, V, shift: SH, setSw, setSpeed, ff, lightIt, resetMine, events: EVENTS, B, WK, blastFF, light: lightAt, monState,
  marks, frameArea: (a, o) => frameArea(a, o), replay: (o) => replay(o), endReplay: () => { if (RP) endReplay(); }, replaying: () => (RP ? { k: RP.k, n: RP.shots.length, t: RP.t, area: S.area, shots: RP.shots } : null), REC, chase: CH, arrivals, sound: SND, G, VIEW, COLLARS, vt, MARKS_EXTRA, gertie: GO, gertieView: () => ({ hatBurnt: gHatBurnt(), rec: REC.gertie, drawn: (({ phase, brace }) => ({ phase, brace }))(gState()), view: S.gview, gv: GS.view, follow: GS.follow, clock: GS.clock, log: GCH.log.slice(), m: P.byId.gertie.m.slice(), spot: G_SPOT.slice() }), tube: () => cowTube(), readouts: () => { lastRead = -1; readouts(); return { ch4: ui.ch4.textContent, mon: ui.mon.textContent, tonnes: ui.tonnes.textContent }; } };
look("face"); snap();
draw(); syncUi(); readouts();
`;

const stage = stageHtml({
  W, H, fig: "Fig 38", title: "Coal mine", xray: true,
  label: "A working coal mine cut open, one area at a time: the surface with the headframe, winder house, fan and stockpile; the winding shaft with its skips; pit bottom with the skip loading pocket, the cage, the refuge chamber and Gertie; the belt road; and the face, where a continuous miner cuts and loads shuttle cars and a roof bolter works. The rock is cut away at the roof so you look down into the roadways. An x-ray mode labels what you are looking at.",
  keysHelp: "Coal mine: drag to rotate, X for x-ray, 1 to 6 pick the area (surface, shaft, pit bottom, haulage, face, old workings), R resets the mine and the view, S slow motion, T the demo tour, C the cow launch tube (made up)",
});

const AREA_BTNS = [["surface", "Surface", "headframe, fan"], ["shaft", "Shaft", "200 m down"], ["pitbottom", "Pit bottom", "skip, refuge"], ["haulage", "Haulage", "the belt road"], ["face", "Face", "400 m in"], ["sealed", "Old workings", "behind the seal"]];
const CONTROLS = `<div class="ctl" role="group" aria-label="Controls">
  <div class="sw" data-sec="switches">
  <div class="ctl-row"><span class="ctl-label">Air</span><button type="button" data-sw="fan" aria-pressed="true">Fan<small>on the upcast</small></button><button type="button" data-sw="brattice" aria-pressed="true">Brattice<small>air to the face</small></button><button type="button" data-sw="drainage" aria-pressed="true">Drainage<small>gas piped off</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Monitor</span><button type="button" data-sw="monitor" data-v="ok" aria-pressed="true">Working</button><button type="button" class="danger" data-sw="monitor" data-v="covered" aria-pressed="false">Covered</button><button type="button" class="danger" data-sw="monitor" data-v="bypassed" aria-pressed="false">Bypassed</button></div>
  <div class="ctl-row"><span class="ctl-label">Dust out</span><div class="slide"><span class="mark" data-label="80 %"></span><input type="range" data-sw="dustOut" min="0" max="100" step="1" value="85" aria-label="Stone dust outbye, percent incombustible"></div><output data-out="dustOut">85 %</output></div>
  <div class="ctl-row"><span class="ctl-label">Dust in</span><div class="slide"><span class="mark" data-label="80 %"></span><input type="range" data-sw="dustIn" min="0" max="100" step="1" value="85" aria-label="Stone dust inbye, at the face, percent incombustible"></div><output data-out="dustIn">85 %</output></div>
  <div class="ctl-row"><span class="ctl-label">Explosive</span><button type="button" data-sw="explosive" data-v="P5" aria-pressed="true">Permitted<small>P5</small></button><button type="button" class="danger" data-sw="explosive" data-v="quarry" aria-pressed="false">Quarry<small>not for gas</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Hazards</span><button type="button" class="danger" data-sw="pocket" aria-pressed="false">Gas pocket</button><button type="button" class="danger" data-sw="sandstone" aria-pressed="false">Sandstone</button><button type="button" class="danger" data-sw="enclosure" aria-pressed="false">Enclosure<small>damaged</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Seal</span><button type="button" class="danger" data-sw="seal50" aria-pressed="false">50 psi<small>inerting lapsed</small></button><span class="ctl-note" id="seal-out"></span></div>
  <div class="ctl-row"><span class="ctl-label">Time</span><button type="button" data-speed="1" aria-pressed="true">x1</button><button type="button" data-speed="10" aria-pressed="false">x10</button><button type="button" data-speed="100" aria-pressed="false">x100</button><button type="button" class="danger" id="light">Light it</button><button type="button" class="danger" id="tube" title="Made up: Gertie to orbit and back, nothing else touched (C)">Cow launch tube<small>made up</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Face CH4</span><div class="meter" aria-hidden="true"><div class="fill" id="ch4-bar"></div><span class="mark" style="left:10%" data-label="1 warn"></span><span class="mark" style="left:20%" data-label="2 trip"></span><span class="mark" style="left:44%" data-label="4.4"></span></div><output id="ch4-out">0.00 %</output></div>
  <div class="ctl-row wide"><span class="ctl-label">Shift</span><span class="ctl-note" id="mon-out"></span><output id="tonnes-out">0 t</output></div>
  </div>
  <div class="ctl-row wide" data-sec="view"><span class="ctl-label">View</span>${AREA_BTNS.map(([a, t, s]) => `<button type="button" data-area="${a}" aria-pressed="false">${t}<small>${s}</small></button>`).join("")}</div>
  <div class="ctl-row wide" data-sec="run"><span class="ctl-label">Run</span><button type="button" id="reset">Reset</button><button type="button" id="slow" aria-pressed="false">Slow-mo</button><button type="button" id="tour" aria-pressed="true">Demo tour</button><button type="button" id="replay" aria-pressed="false" disabled>Replay<small>slow motion</small></button><button type="button" id="sound" aria-pressed="false">Sound<small>off</small></button></div>
</div>`;

const CSS = `.cm-flash{position:absolute;inset:0;pointer-events:none;opacity:0;mix-blend-mode:screen;background:#fff}.cm-rp text{font:600 12px ui-monospace,Menlo,monospace;fill:#f3efe6}.cm-g .cm-g1{font:700 13px ui-monospace,Menlo,monospace;fill:#ffd27a}.cm-g .cm-g2{font:500 11.5px ui-monospace,Menlo,monospace;fill:#e9e4da}.ctl-note{color:var(--anatomy-muted);font-size:11.5px;flex:1}.sw{display:contents}.slide .mark{left:calc(8px + (100% - 16px) * 0.8);top:0;bottom:0}.slide .mark::after{bottom:auto;top:100%;transform:translateY(1px)}.meter .mark::after{color:var(--anatomy-muted)}#mon-out b,#seal-out b{color:var(--anatomy-strong);font-weight:600}#mon-out .bad,#seal-out .bad{color:var(--mk-danger)}#mon-out .warn,#seal-out .warn{color:var(--mk-warn)}.cm-depth{font:600 calc(11px * var(--mk-ts, 1)) ui-monospace,Menlo,monospace;fill:#efe7d6;paint-order:stroke;stroke:#00000088;stroke-width:3px}.cm-blast text{font:600 12px ui-monospace,Menlo,monospace;fill:#f3efe6}.cm-blast .cm-bl{font-size:10px;font-weight:400;fill:#c9c3b8}[data-theme="light"] .mk-stage{--mk-stage-a:#2a2c31;--mk-stage-b:#121316;--mk-line:#ffffff24;--mk-panel-hi:#16171bcc;--mk-accent:#58b8ff;--mk-accent-ink:#06121c;--anatomy-strong:#f3efe6;--anatomy-text:#ddd8ce;--anatomy-muted:#a9a49a;--anatomy-mid:#8a867e}[data-theme="light"] .mk-story{text-shadow:0 1px 2px #000,0 0 10px #000c}@media (max-width:560px){.mk-stage{aspect-ratio:1/1.32}}`;

const foot = footHtml({
  theme, slug: "coal-mine",
  real: "the shape of a bord and pillar coal mine: two shafts, an intake and a return side by side with pillars and cut-throughs between them, stone-dusted roadways about 5.5 m by 3.2 m; the machines' masses and sizes, from makers' figures (a continuous miner of 61 t cutting 3.3 m wide, shuttle cars of 25 t, a roof bolter of 27 t); the air solved round the mine's network (Hardy Cross), with a measured stopping leakage; methane's flammable range, 4.4 to 17 %; a machine methane monitor warning at 1 % and cutting power at 2 %; no shot fired in 1 % methane or more; stone dust at 80 % incombustible. The explosion is solved as gas dynamics along the roadways and shafts, with methane's heat and burning velocity, coal dust's lean limit and heat, and checked against full-scale tests: a methane ignition at a face (about 65 m of flame, about 100 kPa), coal dust explosions in a test mine (about 170 to 600 kPa as the coal goes from none to 200 g/m³, about 100 kPa with two thirds stone dust), detonations in a 73 m tube (1,512 to 1,863 m/s, 1.2 to 1.7 MPa), the run-up a flame needs before it can detonate, and the stone dust that stops a dust flame. The seal on the old workings is rated as the rule asks: 120 psi (827 kPa) where the sealed area is not kept inert, 50 psi (345 kPa) only where it is monitored and kept inert; sealed areas pass through methane's explosive range as they fill. What breaks follows the explosion: a dry-stacked block stopping goes at about 52 kPa across it; the machines and the conveyances are moved by the pressure on their ends and the drag of the gas, against their friction, and fall where they go over an edge; the pieces of what breaks are carried by the gas; surfaces char by how long the hot gas round them stayed over 600 K.",
  made: "this mine, its depth, its lengths and where everything is; the machines' heights and shapes; the supply vehicle, feeder, skips and cage; the duty cycle's timings; how much of the roadway each machine blocks; the fan, the roadway friction, the brattice's share of the air; how much methane the face, the ribs and the coal give off, and how much drainage takes; a stone shot an hour into the shift and every 2 h after; the shift's rates, all ours: the miner fills a car at 10.9 t/min and stands 4.5 min to bolt after every two cars, so the mine hoists about 218 t an hour; the coal density, 1.35 t/m³. The old workings: their size, their roof falls (rubble taking 30 % and 60 % of the section, every 12 m), no stone dust in them, and the 9.5 % methane behind the seal. In the explosion, tuned to those tests (README): how fast the flame's turbulence grows, the heat lost to the walls, how the dust lifts and how much the stone dust soaks up, and when a fast flame turns into a detonation. In the wreck: the drag that tears the lights, tubing, cables, mesh, belt and steel sets off their fixings, and the pressures that damage the fan and the headframe; the personnel carrier at pit bottom; the pieces' sizes and masses; the speed at which the cage's keeps and the skips' ropes give way; and how much heat chars a surface. The look of the blast: its flames, smoke, dust, rings, flash and shake are drawn from the solver's state, cell by cell, but their shapes and sizes are ours; the plumes out of the collars take the solver's speed and temperature at each collar; the sound is synthesised. Gertie, the supercow: whether the blast launches her is the solver's (20 kPa of wind at her, ours, or a detonation), but her 8 km/s, her way out of the mine, landing at home and the cow launch tube are made up; her arc round the planet is worked out from the Earth's gravity, and she comes down under Fig 37's parachute, far too small, on real drag.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Coal mine", fig: "Fig 38", hint: "Pick an area", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "A coal mine, 200 m down. Fresh air goes down one shaft, along the intake roadway to the face 400 m away, and back along the return to the fan on the other shaft. Coal comes the other way: cut at the face, carried out on the belt, wound up in the skip. Explosions like this have killed many thousands of people working underground in coal mines.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
