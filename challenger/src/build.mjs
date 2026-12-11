import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";
import { EARTH } from "./earth.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;
const src = (f) => readFileSync(join(HERE, f), "utf8");
const MODULES = ["joint.js", "flight.js", "mission.js", "tour.js", "chart.js", "models.js"].map(src).join("\n");

// The camera is the kit's orthographic one, in metres. REF metres fit across the stage at zoom 1 (the pad close up).
const REF = 150;
const P = { origin: [W / 2, H * 0.62], scale: W / REF / Math.sqrt(1.6), azimuth: 55, elevation: 12 };
const DATA = { W, H, P, REF, theme, EARTH };

const LIVE = engineScript() + "\nconst D = __DATA__;\n" + MODULES + "\n" + src("page.js");
const stage = stageHtml({
  W, H, fig: "Fig 41", title: "Challenger", xray: false,
  extra: '<div class="ch-meter" aria-hidden="true"></div><div class="ch-joint"></div><div class="ch-demo" hidden>Tour running. Press anything to take over.</div>',
  label: "The space shuttle stack on its launch pad by the sea: the orbiter on the side of the big orange external tank, a white solid rocket booster either side, the service tower beside it, and Gertie the cow on the tank's nose. A panel shows one booster joint cut through.",
  keysHelp: "Challenger: drag to rotate. Set the morning, then Launch.",
});
const CONTROLS = '<div class="ctl" role="group" aria-label="Controls" data-tab="launch">'
  + '<div class="ctl-row wide"><span class="ctl-label">Go</span><button type="button" class="go" data-act="launch">Launch</button></div>'
  + "</div>";
const CSS = [".ch-meter{position:absolute;left:14px;top:40px}", ".ch-joint{position:absolute;right:58px;bottom:14px}"].join("");
const foot = footHtml({ theme, slug: "challenger", real: "to come.", made: "to come." });
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Challenger", fig: "Fig 41", hint: "Launch", theme, W, H, stage, controls: CONTROLS, css: CSS, foot, caption: "",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
