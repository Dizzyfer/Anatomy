import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;
const LAYOUT_JS = readFileSync(join(HERE, "layout.js"), "utf8");

// The camera is the kit's orthographic one. REF is how many metres fit across the stage at zoom 1; each area's camera
// gives its own span (dist) and is reached by zoom = REF / dist, so every area sits inside the engine's pinch range.
const REF = 60;
const P = { origin: [W / 2, H / 2], scale: W / REF / Math.sqrt(1.6), azimuth: 52, elevation: 24 };
const DATA = { W, H, P, REF };

const LIVE = `
${engineScript()}
const D = __DATA__;
${LAYOUT_JS}
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 0], plate: null, shadowBox: [-100, -100, -100, 100, 100, 100], ao: 0.8, ink: 0.4 });
const { box, cyl, prism, circle, lathe, tube, sphere } = E;
E.bindTools(stage);
const xbtn = stage.querySelector('[data-mk="xray"]');
const setX = (on) => { E.setXray(on); if (xbtn) xbtn.setAttribute("aria-pressed", String(on)); S.dirty = true; };
const sceneG = stage.querySelector('[data-part="scene"]');
const L = makeLayout(), DM = L.dims, F = DM.floor, RH = DM.roadH, HW = DM.roadW / 2, SX = DM.shaftX, SR = DM.shaftR, YI = DM.yIntake, YR = DM.yReturn, TOP = F + RH, FX = DM.faceX;
const S = { t: 0, area: "surface", dirty: true, slow: false, touring: true };
const AREA_SAY = {
  surface: "The surface. The headframe stands over the winding shaft, which also takes the fresh air down. The fan on the other shaft pulls the used air back up.",
  shaft: "Two shafts, 200 m deep and 6 m across. Fresh air goes down the winding shaft and the fan draws it up the other one.",
  pitbottom: "Pit bottom, 200 m down. Coal off the belt is loaded into the skip here and wound up the shaft.",
  haulage: "The belt road: 400 m of roadway, 5.5 m wide and 3.2 m high, with the return airway behind the pillars and cut-throughs between them.",
  face: "The face, 400 m from the shaft. The miner cuts coal at the end of the heading, and fresh air is carried up to it behind a brattice line.",
};

// ---------------- the mine, as placeholder rock: cut away at roof level so you look down into the roadways ----------------
// Stone-dusted ribs and floor (pale grey), coal pillars cut through at the roof (black section), shafts cut in half.
const COL = { dust: "#b3aea5", floor: "#8b857b", coal: "#232226", coalCut: "#2f2e33", rock: "#6d655c", rockCut: "#5d564f", liner: "#aaa69e", ground: "#857861", grass: "#7a7c5a", steel: "#7f878e", red: "#9c4130", shed: "#c6bfb2", roof: "#56616b" };
const STRATA = ["#8e7a5e", "#69615a", "#7e7365", "#5b5550", "#93836a", "#71685e", "#857762", "#625b55"];
const PIECES = [];
// a piece of the placeholder: its bounding box, the part, and which cameras see it. vis.hide names an area whose camera cuts
// it away (it stands in front there); vis.only names the one area it is drawn for (the same thing cut the other way).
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
function buildMine() {
  const B = F - 1.5, cuts = DM.cuts, near = 10, back = YR - HW - 12;
  // floors: the intake to the face, the return to the last cut-through, the cut-throughs, the refuge niche
  rbox(0, FX, YI - HW, YI + HW, B, F, COL.floor, { mat: "matte" }, "", 40);
  rbox(0, cuts[cuts.length - 1] + HW, YR - HW, YR + HW, B, F, COL.floor, { mat: "matte" }, "", 40);
  for (const x of cuts) rbox(x - HW, x + HW, YR + HW, YI - HW, B, F, COL.floor, { mat: "matte" });
  rbox(24, 32, -10, YI - HW, B, F, COL.floor, { mat: "matte" });
  // the near side of the intake: cut at the floor so nothing stands between you and the roadway
  rbox(0, FX + 10, YI + HW, near, B, F + 0.25, COL.rock, { cap: COL.rockCut, mat: "matte" }, "", 40);
  rbox(-20, 0, SR + 0.4, near, B, F + 0.25, COL.rock, { cap: COL.rockCut, mat: "matte" });
  // coal pillars between the roadways, cut through at the roof: ribs stone-dusted, the cut face black
  const pill = (x0, x1, y0, y1) => rbox(x0, x1, y0, y1, B, TOP, COL.dust, { cap: COL.coalCut, mat: "matte" });
  let x0 = 0;
  for (const x of cuts) {
    if (x0 === 0) { pill(0, 24, YR + HW, YI - HW); pill(24, 32, YR + HW, -10); pill(32, x - HW, YR + HW, YI - HW); }
    else pill(x0, x - HW, YR + HW, YI - HW);
    x0 = x + HW;
  }
  pill(x0, FX + 10, YR - HW, YI - HW); // solid coal past the last cut-through, beside the heading
  rbox(FX, FX + 10, YI - HW, YI + HW, B, TOP, COL.coal, { cap: COL.coalCut, mat: "satin" }); // the coal face at the end of the heading
  pill(-3, 0, YR + SR + 0.4, YI - SR - 0.4); // the strip between the shaft walls and the first pillar
  pill(0, FX + 10, back, YR - HW); pill(-3, 0, back, YR - SR - 0.4); // the solid coal beyond the return
  // rock under pit bottom, so the shaft sumps have walls on the roadway side
  rbox(0, 20, YI - HW, near, B - 14, B, COL.rock, { cap: COL.rockCut, mat: "matte" });
  rbox(0, 20, YR - HW, YR + HW, B - 14, B, COL.rock, { cap: COL.rockCut, mat: "matte" });
  // the shafts: cut in half on the plane through both axes, in strata, from the sump to under the ground slab
  // layers: rock under the floor, the coal seam the roadways are driven in, then 20 m bands of strata up to the ground slab
  const SB = F - DM.sump, zs = [SB, F, TOP];
  while (zs[zs.length - 1] < -8) zs.push(Math.min(-8, zs[zs.length - 1] + 20));
  for (let k = 0; k < zs.length - 1; k++) {
    const z = zs[k], z1 = zs[k + 1], col = k === 0 ? COL.rock : k === 1 ? COL.coal : STRATA[k % STRATA.length], o = { cap: COL.rockCut, mat: "matte", bevel: 0 };
    rbox(-20, SX, YR + SR + 0.4, YI - SR - 0.4, z, z1, col, o); // between the shafts
    rbox(-20, SX - SR - 0.4, YI - SR - 0.4, YI + SR + 0.4, z, z1, col, o); rbox(-20, SX - SR - 0.4, YR - SR - 0.4, YR + SR + 0.4, z, z1, col, o);
    rbox(-20, SX, back, YR - SR - 0.4, z, z1, col, o);
    if (z1 > F + 0.25) rbox(-20, SX, YI + SR + 0.4, near + 6, Math.max(z, F + 0.25), z1, col, o, { hide: "pitbottom" }); // the near side: in front of pit bottom, so cut away there
    // the lining's front half only where it can't wall off the roadways or the view: the sump, and the top under the collar
    for (const cy of [YI, YR]) {
      // pit bottom looks at the winding shaft from the side of the roadway, so there it's cut on the plane y = YI instead,
      // and left unlined where the roadway comes in
      const alt = cy === YI && k >= 1;
      shaftCut(cy, z, z1, col, Math.PI, alt ? { hide: "pitbottom" } : null, true);
      if (k === 0 || z1 > -30) liner(cy, z, z1, 0, { hide: "shaft" });
      if (alt) shaftCut(cy, z, z1, col, -Math.PI / 2, { only: "pitbottom" }, k > 1);
    }
    if (k > 1) rbox(SX, SX + SR + 0.4, YR + SR + 0.4, YI - SR - 0.4, z, z1, col, o, { only: "pitbottom" }); // the shaft's right-hand wall, seen from pit bottom
  }
  for (const cy of [YI, YR]) piece([SX - SR, cy - SR, SB - 1, SX + SR, cy + SR, SB], cyl(SX, cy, SR + 0.2, SB - 1, SB, COL.rock, 28, { mat: "matte" }));
  // the surface: ground with the two collars, a placeholder headframe over the winding shaft and a fan house on the upcast
  const g = [-90, SX - 5, SX + 5, 50], gy = [-75, YR - 5, YR + 5, YI - 5, YI + 5, 45];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { if (i === 1 && (j === 1 || j === 3)) continue; rbox(g[i], g[i + 1], gy[j], gy[j + 1], -8, 0, COL.ground, { cap: COL.grass, mat: "matte", bevel: 0 }); }
  for (const cy of [YI, YR]) {
    const PI = Math.PI, half = (s) => [[SX + 5, cy], [SX + 5, cy + 5 * s], [SX - 5, cy + 5 * s], [SX - 5, cy]].concat(arc(SX, cy, SR, PI, 0, 16).map((q) => [q[0], cy + (q[1] - cy) * s]).slice(0, -1)).concat([[SX + SR, cy]]);
    for (const s of [1, -1]) piece([SX - 5, cy - 5, -8, SX + 5, cy + 5, 1], prism(half(s), "z", -8, 1, COL.liner, { mat: "concrete" }));
  }
  return PIECES;
}
function buildSurface() {
  const o = [], ST = { mat: "paint" }, cx = SX, cy = YI;
  // headframe (placeholder): four legs to the sheave deck, two back legs leaning towards the winder house
  for (const [dx, dy] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]) o.push(box(cx + dx - 0.5, cx + dx + 0.5, cy + dy - 0.5, cy + dy + 0.5, 1, 34, COL.red, ST));
  o.push(box(cx - 5.5, cx + 5.5, cy - 5.5, cy + 5.5, 34, 35.2, COL.red, ST));
  for (const dy of [-4.5, 4.5]) o.push(tube([[cx - 4.5, cy + dy, 33], [cx - 28, cy + dy, 1]], 0.6, COL.red, { seg: 8, mat: "paint" }));
  for (const dy of [-2.2, 2.2]) o.push(lathe([[0, -0.3], [2.6, -0.3], [2.6, 0.3], [0, 0.3]], COL.steel, { c: [cx, cy + dy, 37.6], axis: "y", seg: 28, mat: "steel" }));
  // winder house and fan house (placeholders), and the evasé on the fan
  o.push(box(-62, -38, -10, 10, 0, 14, COL.shed, ST), prism([[-10.5, 14], [0, 19], [10.5, 14]], "x", -62.5, -37.5, COL.roof, ST));
  o.push(box(-24, -12, YR - 5, YR + 5, 0, 9, COL.shed, ST), box(-12, SX - 4.5, YR - 2.5, YR + 2.5, 0, 5, COL.shed, ST));
  o.push(lathe([[2.4, 0], [5.2, 14]], COL.steel, { c: [-18, YR, 9], seg: 28, mat: "steel" }));
  return o;
}
const CHUNKS = (() => {
  const pieces = buildMine(), by = new Map();
  for (const p of pieces) {
    const b = p.bb, key = p.hide + "/" + p.only + "|" + Math.floor((b[0] + b[3]) / 80) + "," + Math.floor((b[1] + b[4]) / 80) + "," + Math.floor((b[2] + b[5]) / 40);
    let c = by.get(key);
    if (!c) { c = { key: "mine" + by.size, hide: p.hide, only: p.only, bb: b.slice(), parts: [] }; by.set(key, c); }
    for (let i = 0; i < 3; i++) { c.bb[i] = Math.min(c.bb[i], b[i]); c.bb[i + 3] = Math.max(c.bb[i + 3], b[i + 3]); }
    c.parts.push(p.part);
  }
  const out = [...by.values()];
  out.push({ key: "surf-plant", hide: "", only: "", bb: [-63, YR - 5, 0, SX + 5.5, 10, 40], parts: buildSurface() });
  return out;
})();

// ---------------- the camera: one per area ----------------
const phone = () => stage.clientWidth < 560;
function look(a) {
  const ar = L.areas[a]; if (!ar) return;
  const c = ar.camera, g = E.goal;
  S.area = a;
  g.az = c.yaw + 360 * Math.round((E.view.az - c.yaw) / 360);
  g.el = c.pitch; g.zoom = (D.REF / c.dist) * (phone() ? 1.4 : 1); g.off = c.target.slice(); g.offK = 0.14;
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
const CALLOUTS = {
  surface: [{ p: [SX, YI, 1], text: "Winding shaft", sub: "downcast: fresh air in" }, { p: [SX, YR, 1], text: "Fan shaft", sub: "upcast: used air out" }],
  shaft: [{ p: [SX - SR, YI, -96], text: "Winding shaft", sub: "200 m, 6 m across" }, { p: [SX - SR, YR, -104], text: "Fan shaft", sub: "the fan pulls the air up here" }],
  pitbottom: [{ p: L.points.refuge.map((v, i) => v + (i === 2 ? 1.5 : 0)), text: "Refuge chamber" }, { p: [SX, YI, F + 3], text: "Winding shaft foot" }, { p: [20, YI, F + 0.4], text: "Intake", sub: "fresh air, inbye to the face" }],
  haulage: [{ p: [222, YI, F + 0.4], text: "Intake", sub: "the belt road" }, { p: [222, YR, F + 0.4], text: "Return", sub: "used air back to the fan" }, { p: [DM.cuts[2], (YI + YR) / 2, F + 0.4], text: "Cut-through", sub: "closed by a stopping" }],
  face: [{ p: [FX, YI, F + 1.6], text: "The face" }, { p: L.points.feeder.map((v, i) => v + (i === 2 ? 0.4 : 0)), text: "Feeder", sub: "where the belt starts" }, { p: [DM.cuts[4], (YI + YR) / 2, F + 0.4], text: "Last cut-through", sub: "air crosses to the return" }],
};
function draw() {
  if (!window.__mk2skip) E.render([]); // opens the frame, which steps the camera, so what's on screen is judged with this frame's view
  const objs = [];
  for (const c of CHUNKS) { if (c.hide === S.area || (c.only && c.only !== S.area)) continue; if (!onScreen(c.bb)) continue; objs.push({ cache: c.key, rev: lightTheme ? "l" : "d", parts: c.parts }); }
  const o = E.view.off || E.goal.off || [0, 0, 0], R = (D.REF / E.view.zoom) * 1.2;
  E.shadowBox = [o[0] - R, o[1] - R, o[2] - R, o[0] + R, o[1] + R, o[2] + R];
  let svg = E.render(objs);
  if (E.xray > 0.02) svg += E.callouts((CALLOUTS[S.area] || []).filter((c) => { const q = E.project(c.p); return q[0] > 20 && q[0] < D.W - 20 && q[1] > 20 && q[1] < D.H - 20; }), E.xray, E.fs < 0.62 ? {} : { topL: 70 });
  if (sceneG.innerHTML !== svg) sceneG.innerHTML = svg;
  S.drawn = objs.length;
}

// ---------------- the panel, the story line and the readout ----------------
const ui = { areas: [...document.querySelectorAll("[data-area]")], reset: document.querySelector("#reset"), slow: document.querySelector("#slow"), tour: document.querySelector("#tour"), shot: document.querySelector("#shot") };
let lastShot = "";
const say = (t) => { if (t !== lastShot) { ui.shot.textContent = t; lastShot = t; } };
function syncUi() {
  ui.areas.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.area === S.area)));
  ui.slow.setAttribute("aria-pressed", String(S.slow)); ui.tour.setAttribute("aria-pressed", String(S.touring));
  // on the floor of the mine it's the depth of pit bottom (200 m), in the shaft the depth of the camera's target
  const z = L.areas[S.area].camera.target[2], down = z < DM.floor + 5 ? -DM.floor : Math.round(-z), text = L.areas[S.area].label + (z < -5 ? " · " + down + " m down" : "");
  if (readout.textContent !== text) readout.textContent = text;
  say(AREA_SAY[S.area]);
}

// ---------------- the demo tour (for now it only visits the areas, top to bottom) ----------------
const TOUR = L.order.map((a) => ({ area: a, acts: [[0, () => look(a)], [7, null]] }));
let tourStep = -1, tourClock = 0, actions = [];
function tourTick() {
  if (tourStep < 0 || !actions.length) { tourStep = (tourStep + 1) % TOUR.length; actions = TOUR[tourStep].acts.map(([w, fn]) => [tourClock + w, fn]); }
  while (actions.length && tourClock >= actions[0][0]) { const fn = actions.shift()[1]; if (fn) fn(); else actions = []; }
}
function tour(on) { S.touring = !!on; tourStep = -1; tourClock = 0; actions = []; syncUi(); run(); }

let frame = 0, last = 0, visible = false;
function tick(t) {
  const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 1 / 60;
  last = t;
  const sdt = dt * (S.slow ? 0.2 : 1);
  S.t += sdt;
  if (S.touring) { tourClock += sdt; tourTick(); }
  if (S.dirty || camMoving()) { S.dirty = false; draw(); }
  frame = visible ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const takeOver = () => { if (S.touring) { S.touring = false; actions = []; tourStep = -1; } };
const act = (fn) => (...a) => { takeOver(); fn(...a); syncUi(); run(); };
function set(o) {
  if (o.tour !== undefined) tour(o.tour);
  if (o.slow !== undefined) { S.slow = !!o.slow; }
  if (o.area) look(o.area);
  if (o.az !== undefined) E.goal.az = o.az;
  if (o.el !== undefined) E.goal.el = o.el;
  if (o.zoom !== undefined) E.goal.zoom = o.zoom;
  if (o.xray !== undefined) { setX(!!o.xray); if (o.snap) E.xray = o.xray ? 1 : 0; }
  if (o.snap) snap();
  S.dirty = true; syncUi(); run();
}
ui.areas.forEach((b) => b.addEventListener("click", act(() => look(b.dataset.area))));
ui.reset.addEventListener("click", act(() => look(S.area)));
ui.slow.addEventListener("click", act(() => { S.slow = !S.slow; }));
ui.tour.addEventListener("click", () => tour(!S.touring));
// any hand on the stage stops the tour: a drag, a pinch, a press on its tools (x-ray, zoom, home, full screen), a ctrl-wheel
// zoom (a plain wheel only scrolls the page, so it doesn't count). The tools' clicks are caught too, for the keyboard.
stage.addEventListener("pointerdown", () => { takeOver(); syncUi(); });
stage.addEventListener("wheel", (ev) => { if (ev.ctrlKey || ev.metaKey || document.fullscreenElement) { takeOver(); syncUi(); } }, { passive: true });
stage.querySelectorAll("[data-mk]").forEach((b) => b.addEventListener("click", () => { takeOver(); syncUi(); }));
// the home button and a double click go back to this area's own view, not the engine's starting one
const homeB = stage.querySelector('[data-mk="home"]');
if (homeB) homeB.addEventListener("click", act(() => look(S.area)));
stage.addEventListener("dblclick", (ev) => { if (!ev.target.closest("button,a")) act(() => look(S.area))(); });
stage.addEventListener("keydown", (ev) => {
  const n = "12345".indexOf(ev.key);
  if (n >= 0) { ev.preventDefault(); act(() => look(L.order[n]))(); return; }
  if (ev.key === "t") { ev.preventDefault(); tour(!S.touring); return; }
  const map = { x: () => setX(!E.xrayOn), r: () => look(S.area), s: () => { S.slow = !S.slow; } };
  if (map[ev.key]) { ev.preventDefault(); act(map[ev.key])(); }
});
new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) S.touring = false;
window.__fig = { E, S, layout: L, look: (a) => look(a), set, tour, chunks: CHUNKS, freeze: () => { visible = false; cancelAnimationFrame(frame); frame = 0; } };
look(S.touring ? L.order[0] : "face"); snap();
draw(); syncUi();
`;

const stage = stageHtml({
  W, H, fig: "Fig 38", title: "Coal mine", xray: true,
  label: "A coal mine cut open, one area at a time: the surface with the headframe and the fan, the two shafts 200 m deep, pit bottom, the belt road and the face 400 m from the shaft. The rock is cut away at the roof so you look down into the roadways. An x-ray mode labels what you are looking at.",
  keysHelp: "Coal mine: drag to rotate, X for x-ray, 1 to 5 pick the area (surface, shaft, pit bottom, haulage, face), R resets the view, S slow motion, T the demo tour",
});

const AREA_BTNS = [["surface", "Surface", "headframe, fan"], ["shaft", "Shaft", "200 m down"], ["pitbottom", "Pit bottom", "skip, refuge"], ["haulage", "Haulage", "the belt road"], ["face", "Face", "400 m in"]];
const CONTROLS = `<div class="ctl" role="group" aria-label="Controls">
  <div class="ctl-row wide" data-sec="switches"><span class="ctl-label">Switches</span><span class="ctl-note" id="switches"></span></div>
  <div class="ctl-row wide" data-sec="view"><span class="ctl-label">View</span>${AREA_BTNS.map(([a, t, s]) => `<button type="button" data-area="${a}" aria-pressed="false">${t}<small>${s}</small></button>`).join("")}</div>
  <div class="ctl-row wide" data-sec="run"><span class="ctl-label">Run</span><button type="button" id="reset">Reset</button><button type="button" id="slow" aria-pressed="false">Slow-mo</button><button type="button" id="tour" aria-pressed="true">Demo tour</button></div>
</div>`;

const CSS = `.ctl-note{color:var(--anatomy-muted);font-size:11.5px}`;

const foot = footHtml({
  theme, slug: "coal-mine",
  real: "the shape of a bord and pillar coal mine: two shafts, an intake and a return side by side with pillars and cut-throughs between them, stone-dusted roadways about 5.5 m by 3.2 m.",
  made: "this mine, its depth, its lengths and where everything is.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Coal mine", fig: "Fig 38", hint: "Pick an area", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "A coal mine, 200 m down. Fresh air goes down one shaft, along the intake roadway to the face 400 m away, and back along the return to the fan on the other shaft. Coal comes the other way: cut at the face, carried out on the belt, wound up in the skip. Explosions like this have killed many thousands of people working underground in coal mines.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
