import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;
const src = (f) => readFileSync(join(HERE, f), "utf8");
const MODULES = ["fleet.js", "relays.js", "grid.js", "island.js", "tour.js", "layout.js", "models.js"].map(src).join("\n");

// The camera is the kit's orthographic one. The landscape is drawn in made-up map units (about a kilometre each, with the
// buildings far bigger than that, so you can see them); REF of them fit across the stage at zoom 1.
const REF = 96;
const P = { origin: [W / 2, H / 2], scale: W / REF / Math.sqrt(1.6), azimuth: -52, elevation: 32 };
const PLATE = { x: -44, y: -28, w: 88, d: 56, r: 3, h: 1.4, foot: 0.6, col: theme === "light" ? "#66704f" : "#1b231e", side: theme === "light" ? "#b9b4a8" : "#2a2c30" };
const DATA = { W, H, P, REF, PLATE };

const LIVE = `
${engineScript()}
const D = __DATA__;
${MODULES}
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 0], plate: D.PLATE, shadowBox: [-50, -34, -2, 50, 34, 20], ao: 0.8, ink: 0.4 });
E.bindTools(stage);
const { box, cyl, prism, circle, lathe, tube, sphere, tris } = E;
const K = { box, cyl, prism, circle, lathe, tube, sphere, tris };
const L = makeLayout(), M = makeParts(L, K, lightTheme ? "light" : "dark");
const S = { t: 0, scene: "evening" };
let G = makeGrid(S.scene);
const TURB = M.turbines();
// the wires: a sagging line between pylons, drawn every frame (they go dark with the grid)
const WIRES = [];
for (const [a, b] of L.lines) { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i < n; i++) { const p = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], q = [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n]; WIRES.push([p, q]); } }
const unitState = (u) => (u.online ? "run" : u.kind === "gas" && !G.dark ? "standby" : "off");
const subLit = (sb) => {
  if (G.dark) return false;
  if (sb.stage === 0) return true;
  if (typeof sb.stage === "number") return !G.stagesFired.includes(sb.stage);
  return +sb.stage.slice(5) > G.scheduledMW / 1000;
};
function draw(dt) {
  const objs = [{ cache: "static", rev: 0, parts: M.static }];
  for (const u of G.fleet.units) { const st = unitState(u); objs.push({ cache: "u" + u.id, rev: st, parts: () => M.unitParts(u.id, st) }); }
  for (const t of L.towns) for (const sb of t.suburbs) { const lit = subLit(sb); objs.push({ cache: "s" + sb.id, rev: lit ? 1 : 0, parts: () => M.suburbParts(sb.id, lit) }); }
  // wind turbines: towers cached, blades turning while the grid is up
  const spin = G.dark ? 0 : S.t * 1.6, blades = [];
  for (const w of TURB) {
    blades.push(cyl(w.x, w.y, 0.12, 0, w.z, M.COL.blade, 8, { mat: "satin" }));
    for (let k = 0; k < 3; k++) { const a = spin + (k * 2 * Math.PI) / 3; blades.push(tube([[w.x, w.y - 0.2, w.z], [w.x, w.y - 0.2 + 0, w.z + 0], [w.x + Math.cos(a) * 1.6, w.y - 0.2, w.z + Math.sin(a) * 1.6]], 0.07, M.COL.blade, { seg: 4, mat: "satin" })); }
  }
  objs.push({ parts: blades });
  E.render(objs);
  const live = !G.dark;
  for (const [p, q] of WIRES) E.line([p[0], p[1], 2.2], [q[0], q[1], 2.2], 1.1, live ? (lightTheme ? "#3c4148" : "#8f9aa6") : "#3a3d42", live ? 0.9 : 0.5);
  // street lights: a warm point over every lit block
  for (const t of L.towns) for (const sb of t.suburbs) { if (!subLit(sb)) continue; for (const b of sb.blocks) E.sprite([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4] + 0.35], 0.42, "#ffc36b", lightTheme ? 0.45 : 0.7, true, 1); }
  // steam from every running coal unit's tower
  for (const pl of M.plumes) { const u = G.fleet.units.find((x) => x.id === pl.unitId); if (!u.online) continue; for (let k = 0; k < 3; k++) { const ph = (S.t * 0.25 + k / 3 + pl.p[0] * 0.13) % 1; E.sprite([pl.p[0] + ph * 1.2, pl.p[1] + ph * 0.6, pl.p[2] + ph * 3], 0.6 + ph * 1.4, lightTheme ? "#ffffff" : "#c8ccd2", (1 - ph) * 0.35, false, 0); } }
}
let frame = 0, last = 0;
function tick(t) {
  const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
  S.t += dt;
  G.step(Math.round(dt / GRIDC.DT));
  draw(dt);
  frame = requestAnimationFrame(tick);
}
frame = requestAnimationFrame(tick);
window.__fig = { E, S, L, get grid() { return G; } };
`;

const stage = stageHtml({
  W, H, fig: "Fig 39", title: "Grid collapse", xray: false,
  label: "A national grid at night on a plinth: power stations, wind and solar, pylons and four towns, all running at 50 hertz.",
  keysHelp: "Grid collapse: drag to rotate",
});
const CONTROLS = `<div class="ctl" role="group" aria-label="Controls"></div>`;
const foot = footHtml({ theme, slug: "grid", real: "the frequency physics.", made: "this grid." });
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Grid collapse", fig: "Fig 39", hint: "Trip a power station", theme, W, H, stage, controls: CONTROLS, css: "", foot,
  caption: "A national grid running at 50 hertz.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
