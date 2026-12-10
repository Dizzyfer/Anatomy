// Fig 40 Espresso: writes index.html (dark) and light.html (--light). The page is the mk2 shell's page and footer with
// its own stage: a three.js canvas, the machine modelled in Blender (assets/machine.glb, lit by assets/studio.hdr).
// The physics are plain scripts (MODULES) with no DOM; page.js puts them on the page.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;
const src = (f) => readFileSync(join(HERE, f), "utf8");
const MODULES = ["steam.js", "machine.js", "puck.js", "shot.js", "tour.js", "viewer.js"].map(src).join("\n");
const DATA = { W, H, theme };

const IMPORTS = [
  'import * as THREE from "./vendor/three.module.min.js";',
  'import { GLTFLoader } from "./vendor/GLTFLoader.js";',
  'import { DRACOLoader } from "./vendor/DRACOLoader.js";',
  'import { RGBELoader } from "./vendor/RGBELoader.js";',
].join("\n");
const LIVE = IMPORTS + "\nconst D = " + JSON.stringify(DATA) + ";\n" + MODULES + "\n" + src("page.js");

const tool = (k2, label, glyph) => '<button type="button" data-es="' + k2 + '" title="' + label + '" aria-label="' + label + '">' + glyph + "</button>";
const STAGE = '<div class="mk-stage es-stage" tabindex="0" role="group" aria-label="Espresso machine: drag to orbit, scroll to zoom">'
  + '<canvas class="es-gl" aria-hidden="true"></canvas>'
  + '<div class="mk-hud tl" aria-hidden="true"><b>Fig 40</b><span>Espresso</span></div>'
  + '<div class="mk-read" data-readout aria-live="off"></div>'
  + '<div class="mk-hint" aria-hidden="true">Drag to orbit</div>'
  + '<div class="es-note" hidden></div>'
  + '<div class="mk-story" id="shot" aria-live="polite"></div>'
  + '<div class="mk-tools">' + tool("zin", "Zoom in", "+") + tool("zout", "Zoom out", "−") + tool("home", "Reset view", "⟲") + "</div>"
  + "</div>";
const CONTROLS = '<div class="ctl" role="group" aria-label="Controls"></div>';
const CSS = [
  ".es-stage{position:relative;overflow:hidden;touch-action:pan-y}.es-gl{position:absolute;inset:0;width:100%;height:100%;display:block}",
  ".es-note{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:8px 12px;border-radius:9px;background:var(--mk-panel-hi);border:1px solid var(--mk-line);font:500 12px/1.4 ui-sans-serif,system-ui,sans-serif}.es-note[hidden]{display:none}",
].join("");
const foot = footHtml({ theme, slug: "espresso", real: "to come.", made: "to come." });
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({ k, title: "Espresso", fig: "Fig 40", hint: "Pull a shot", theme, W, H, stage: STAGE, controls: CONTROLS, css: CSS, foot, caption: "", script: LIVE }));
console.log("wrote", name);
