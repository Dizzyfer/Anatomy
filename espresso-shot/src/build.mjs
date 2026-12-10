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
const MODULES = ["steam.js", "machine.js", "puck.js", "shot.js", "tour.js", "milk.js", "gertie.js", "gertie3.js", "viewer.js", "fx.js", "hud.js", "panel.js", "sound.js"].map(src).join("\n");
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
  + '<div class="mk-hud tl" aria-hidden="true"><b>Fig 40</b><span>Espresso shot</span></div>'
  + '<div class="mk-read" data-readout aria-live="off"></div>'
  + '<div class="mk-hint" aria-hidden="true">Drag to orbit</div>'
  + '<div class="es-meter" aria-hidden="true"></div>'
  + '<div class="es-puck"></div>'
  + '<div class="es-demo" hidden>Tour running. Press anything to take over.</div>'
  + '<div class="es-note" hidden></div>'
  + '<div class="mk-story" id="shot" aria-live="polite"></div>'
  + '<div class="mk-tools">' + tool("zin", "Zoom in", "+") + tool("zout", "Zoom out", "−") + tool("home", "Reset view", "⟲") + "</div>"
  + "</div>";
const sl = (id, label, min, max, step, val, out, aria) => '<div class="ctl-row wide es-sl"><label class="ctl-label" for="' + id + '">' + label + '</label><div class="slide"><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"' + (aria ? ' aria-label="' + aria + '"' : "") + '></div><output id="' + id + '-out">' + out + "</output></div>";
const btn = (attr, v, label, small, cls) => '<button type="button" data-' + attr + '="' + v + '"' + (cls ? ' class="' + cls + '"' : "") + ' aria-pressed="false">' + label + (small ? "<small>" + small + "</small>" : "") + "</button>";
const act = (v, label, small, cls) => '<button type="button" data-act="' + v + '"' + (cls ? ' class="' + cls + '"' : "") + ">" + label + (small ? "<small>" + small + "</small>" : "") + "</button>";
const row = (label, inner) => '<div class="ctl-row wide"><span class="ctl-label">' + label + "</span>" + inner + "</div>";
const CONTROLS = '<div class="ctl" role="group" aria-label="Controls" data-tab="shot">'
  + '<div class="es-tabs" role="tablist">' + ["Shot", "Parts", "Break", "Run"].map((t, i) => '<button type="button" data-tab="' + t.toLowerCase() + '" aria-pressed="' + (i === 0) + '">' + t + "</button>").join("") + "</div>"
  + '<div class="es-panel" data-panel="shot">'
  + row("Pull", act("pull", "Pull a shot", "pre-infuse, 9 bar, stop at 36 g", "go"))
  + row("Lever", btn("lever", "rest", "Down", "rest") + btn("lever", "pre", "Half", "pre-infuse") + btn("lever", "brew", "Up", "pump on"))
  + '<p class="ctl-row wide es-locknote" hidden>Lever up: the parts are locked until it drops.</p>'
  + sl("grind", "Grind", 150, 700, 10, 300, "300 µm", "Grind size, average particle")
  + sl("dose", "Dose", 14, 22, 0.5, 18, "18.0 g", "Dose of ground coffee")
  + sl("tilt", "Tamp", 0, 4, 0.5, 0, "level", "How crooked the tamp is")
  + row("Grounds", btn("dist", "good", "Spread", "WDT, level") + btn("dist", "none", "Dumped in", "clumps"))
  + row("Also", act("flush", "Flush", "cool the group") + '<button type="button" data-act="steam" aria-pressed="false">Steam<small>open the wand</small></button>')
  + "</div>"
  + '<div class="es-panel" data-panel="parts">'
  + row("Pump", btn("pump", "vibe", "Vibration", "small, cheap") + btn("pump", "rotary", "Rotary", "quiet, steady"))
  + row("Screen", btn("screen", "stock", "Stock") + btn("screen", "precision", "Precision") + btn("screen", "bent", "Bent", "dropped once"))
  + row("Holder", btn("pf", "spouted", "Spouted") + btn("pf", "bottomless", "Bottomless", "see the channels"))
  + row("Basket", btn("basket", "precision18", "18 g") + btn("basket", "precision20", "20 g") + btn("basket", "stock", "Stock") + btn("basket", "pressurised", "Pressurised", "one pinhole"))
  + sl("opv", "OPV", 6, 12, 0.5, 9, "9.0 bar", "Over-pressure valve setting")
  + sl("pstat", "Switch", 0.8, 1.5, 0.05, 1.15, "1.15 bar", "Boiler pressure switch setting")
  + "</div>"
  + '<div class="es-panel" data-panel="break">'
  + row("Water", btn("break", "dry", "Run it dry", "empty the tank", "danger"))
  + row("Boiler", btn("break", "pstat", "Jam the switch", "element stays on", "danger") + btn("break", "safety", "Plug the valve", "safety valve", "danger") + btn("break", "cutout", "Bridge the cutout", "165 °C thermostat", "danger"))
  + row("Group", btn("break", "opv", "Jam the OPV", "no bleed", "danger") + btn("break", "vent", "Jam the relief", "pressure stays", "danger") + act("unlock", "Take it off", "the portafilter"))
  + sl("scale", "Scale", 0, 48, 6, 0, "none", "Months of hard water scale")
  + "</div>"
  + '<div class="es-panel" data-panel="run">'
  + row("Run", act("reset", "Reset") + '<button type="button" data-act="slow" aria-pressed="false">Slow-mo<small>quarter speed</small></button>' + act("replay", "Replay", "the last shot, slow") + '<button type="button" data-act="tour" aria-pressed="false">Tour</button>' + '<button type="button" data-act="sound" aria-pressed="false">Sound</button>' + '<button type="button" data-act="cutaway" aria-pressed="false">Cutaway<small>casing off</small></button>')
  + row("Look", ["all", "group", "puck", "cup", "boiler", "pump"].map((c) => '<button type="button" data-cam="' + c + '">' + c[0].toUpperCase() + c.slice(1) + "</button>").join(""))
  + "</div></div>";
const CSS = [
  ".es-stage{position:relative;overflow:hidden;touch-action:pan-y}.es-gl{position:absolute;inset:0;width:100%;height:100%;display:block}",
  ".es-demo{position:absolute;right:14px;top:44px;max-width:230px;padding:5px 9px;border-radius:8px;font:500 11px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--anatomy-strong);background:color-mix(in srgb,var(--mk-accent) 22%,var(--mk-panel-hi));border:1px solid var(--mk-accent);pointer-events:none}.es-demo[hidden]{display:none}@media (max-width:700px){.es-demo{display:none!important}}",
  ".es-note{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:70%;padding:8px 12px;border-radius:9px;background:var(--mk-panel-hi);border:1px solid var(--mk-line);font:500 12px/1.4 ui-sans-serif,system-ui,sans-serif}.es-note[hidden]{display:none}",
  ".es-meter{position:absolute;left:14px;top:40px;width:236px;padding:8px 10px 9px;border-radius:12px;background:color-mix(in srgb,var(--anatomy-page) 80%,transparent);border:1px solid var(--mk-line);font:500 11px/1.4 ui-monospace,Menlo,monospace;color:var(--anatomy-mid);pointer-events:none;backdrop-filter:blur(3px)}",
  ".es-dials{display:flex;gap:6px}.es-dw{flex:1;display:flex;flex-direction:column;align-items:center}.es-dial{width:100%;max-width:106px}.es-dv{font:700 17px/1 ui-monospace,Menlo,monospace;color:var(--anatomy-strong);margin-top:-6px}.es-dl{font-size:9.5px}",
  ".es-track{fill:none;stroke:var(--mk-line);stroke-width:5}.es-ok{fill:none;stroke:#3fbf73;stroke-width:5}.es-hot{fill:none;stroke:#e2453a;stroke-width:5;opacity:.85}.es-tick{stroke:var(--anatomy-mid);stroke-width:1}.es-num{font:600 8px ui-monospace,Menlo,monospace;fill:var(--anatomy-mid);text-anchor:middle}.es-needle{stroke:var(--anatomy-strong);stroke-width:2.4;stroke-linecap:round}.es-hub{fill:var(--anatomy-strong)}",
  ".es-rows{display:grid;grid-template-columns:1fr 1fr;gap:1px 8px;margin-top:6px}.es-rows b{color:var(--anatomy-strong);font-weight:600}.es-taste{grid-column:1/-1;font-weight:700;color:var(--anatomy-strong)}.es-meter[data-taste=sour] .es-taste{color:#e5c23a}.es-meter[data-taste=bitter] .es-taste{color:#e2453a}.es-meter[data-taste=balanced] .es-taste{color:#3fbf73}",
  ".es-boilclock,.es-milk{grid-column:1/-1;color:#e5a33a}.es-milk{color:var(--anatomy-strong)}.es-milk[hidden]{display:none}.es-boilclock[hidden]{display:none}.es-meter[data-boil=lift] [data-m=boil],.es-meter[data-boil=burst] [data-m=boil]{color:#e2453a}",
  ".es-puck{position:absolute;right:58px;bottom:14px;width:252px;padding:7px 8px 6px;border-radius:12px;background:color-mix(in srgb,var(--anatomy-page) 82%,transparent);border:1px solid var(--mk-line);font:500 10.5px/1.3 ui-monospace,Menlo,monospace;color:var(--anatomy-mid);backdrop-filter:blur(3px)}",
  ".es-pk-head{display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:4px}.es-pk-t{color:var(--anatomy-strong);font-weight:600}.es-pk-v{display:flex;gap:3px}.es-pk-v button{font:600 9.5px ui-monospace,Menlo,monospace;padding:2px 5px;border-radius:5px;border:1px solid var(--mk-line);background:var(--mk-panel);color:var(--anatomy-mid);cursor:pointer}.es-pk-v button[aria-pressed=true]{border-color:var(--mk-accent);color:var(--anatomy-strong)}",
  ".es-pk-c{display:block;width:100%;height:auto;border-radius:6px;background:color-mix(in srgb,var(--mk-line) 30%,transparent)}.es-pk-l{display:flex;justify-content:space-between;gap:6px;font-size:9.5px;margin-top:2px}",
  ".ctl button.go{border-color:#3fbf73}.ctl button:disabled{opacity:.42;cursor:default}.ctl{display:block}.es-panel{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 26px}.es-panel+.es-panel{margin-top:10px;padding-top:10px;border-top:1px solid var(--mk-line)}.es-tabs{display:none}",
  ".es-sl .slide{flex:1;min-width:110px}.es-sl .slide input{width:100%}.ctl output{min-width:70px;font-variant-numeric:tabular-nums}.es-locknote{margin:0;font-size:11px;color:#e5a33a}.es-locknote[hidden]{display:none}",
  "@media (min-width:1000px){.mk-page{width:min(1640px,100% - 28px);margin-top:14px}.mk-fig{grid-template-columns:minmax(0,1fr) 360px;align-items:start}.es-panel{grid-template-columns:1fr;gap:7px}.ctl{padding:12px 14px;max-height:calc(100vh - 90px);overflow:auto}.ctl-label{width:64px}.es-tabs{display:flex;gap:6px;margin-bottom:10px}.es-tabs button{flex:1}.es-panel+.es-panel{margin:0;padding:0;border:0}.ctl[data-tab=shot] .es-panel:not([data-panel=shot]),.ctl[data-tab=parts] .es-panel:not([data-panel=parts]),.ctl[data-tab=break] .es-panel:not([data-panel=break]),.ctl[data-tab=run] .es-panel:not([data-panel=run]){display:none}}",
  "@media (max-width:700px) and (orientation:portrait){body{padding-bottom:46vh}.ctl{position:fixed;left:0;right:0;bottom:0;z-index:30;max-height:44vh;overflow:auto;background:var(--anatomy-page);border-radius:16px 16px 0 0;padding:0 10px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px rgba(0,0,0,.35),0 0 0 1px var(--mk-line)}.es-tabs{display:flex;gap:6px;position:sticky;top:0;z-index:1;padding:8px 0 6px;background:var(--anatomy-page)}.es-tabs button{flex:1;text-align:center}.es-panel{grid-template-columns:1fr;gap:6px}.es-panel+.es-panel{margin:0;padding:0;border:0}.ctl[data-tab=shot] .es-panel:not([data-panel=shot]),.ctl[data-tab=parts] .es-panel:not([data-panel=parts]),.ctl[data-tab=break] .es-panel:not([data-panel=break]),.ctl[data-tab=run] .es-panel:not([data-panel=run]){display:none}.ctl button{min-height:44px}.ctl input[type=range]{height:44px}.ctl-row{min-height:44px}.ctl-label{width:62px}}",
  "@media (max-height:500px) and (orientation:landscape){.mk-page{width:calc(100% - 12px);margin:4px auto 40px}.mk-top{margin-bottom:2px}.mk-top h1{font-size:15px}.mk-fig{grid-template-columns:minmax(0,1fr) 300px;align-items:start;gap:8px}.mk-stage{aspect-ratio:auto;height:calc(100vh - 44px)}.ctl{max-height:calc(100vh - 44px);overflow:auto;padding:8px 10px}.es-panel{grid-template-columns:1fr;gap:5px}.ctl button{min-height:40px}}",
  "@media (max-width:700px),(max-height:500px){.es-meter{left:8px;top:34px;width:150px;padding:5px 7px;font-size:9.5px}.es-dial{max-width:62px}.es-dv{font-size:12px}.es-dl{display:none}.es-rows{grid-template-columns:1fr;margin-top:3px}.es-rows span:nth-child(-n+3),.es-rows span:nth-child(6){display:none}.es-puck{left:8px;right:auto;bottom:8px;width:150px;padding:4px 5px}.es-pk-t,.es-pk-l{display:none}.mk-read,.mk-hint{display:none}}",
  "@media (max-width:700px){.mk-story{top:auto;bottom:auto;top:34px;left:166px;right:8px;text-align:left;font-size:11px}}",
].join("");
const foot = footHtml({
  theme, slug: "espresso-shot",
  real: "water and steam from the IAPWS-IF97 tables; a vibration pump's published flow curve; the E61 group's half-lever soak and its expansion chamber; Darcy flow through the puck with a Kozeny-Carman permeability, the bed squashing under the water's drag so flow stops rising above about 5 bar (Waszkiewicz et al. 2025); a fast and a slow pool of solubles after Cameron et al. (2020), the slow one going as one over the grain size squared; channels feeding themselves as what dissolves opens the path; the 18 to 22 % taste rule of thumb; a 1.0 to 1.3 bar pressure switch, a 1.8 bar safety valve and a 165 °C safety thermostat; the burst's energy from the steam tables; milk heated by steam condensing in it.",
  made: "the fitted permeability scale, extraction rates, bed stiffness and heat-exchanger heat transfer (fitted to a 28 s, 19.7 % shot and a 94 °C group); the 10 bar burst; the gicleur, over-pressure valve, relief valve and steam wand flows; how screen jets dig in and how much dissolving opens the bed; scale blocking half the screen after two years; the swelling that makes 22 g touch the screen; the panels' share of the burst energy; how the steam looks; the boiler's clock running 20 times fast while you sabotage it. Gertie supplying the milk: Supercow. The one made-up joke. A toy, not a machine design.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({ k, title: "Espresso shot", fig: "Fig 40", hint: "Pull a shot", theme, W, H, stage: STAGE, controls: CONTROLS, css: CSS, foot, caption: "Espresso is hot water pushed through a puck of ground coffee at about 9 bar. How fast it gets through depends on the gaps between the grains, so grind size rules everything: twice as coarse runs about four times as fast. The water dissolves about a fifth of the coffee in a good shot; less tastes sour, more tastes bitter. Behind the shiny front sits a small boiler at about 1.2 bar and 124 °C, with three things standing between it and your kitchen.", script: LIVE }));
console.log("wrote", name);
