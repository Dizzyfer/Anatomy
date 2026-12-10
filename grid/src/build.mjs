import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;
const src = (f) => readFileSync(join(HERE, f), "utf8");

// The camera is the kit's orthographic one. The landscape is drawn in made-up map units (about a kilometre each, with the
// buildings far bigger than that, so you can see them); REF of them fit across the stage at zoom 1.
const REF = 96;
const P = { origin: [W / 2, H / 2], scale: W / REF / Math.sqrt(1.6), azimuth: 38, elevation: 32 };
const PLATE = { x: -44, y: -28, w: 88, d: 56, r: 3, h: 1.4, foot: 0.6 };
const DATA = { W, H, P, REF, PLATE };

const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 0], plate: D.PLATE, shadowBox: [-50, -34, -2, 50, 34, 20], ao: 0.8, ink: 0.4 });
E.bindTools(stage);
const S = { t: 0 };
let frame = 0;
function tick(t) {
  E.render([]);
  frame = requestAnimationFrame(tick);
}
frame = requestAnimationFrame(tick);
window.__fig = { E, S };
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
