import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;
const src = (f) => readFileSync(join(HERE, f), "utf8");
const MODULES = ["fleet.js", "relays.js", "grid.js", "island.js", "tour.js", "layout.js", "models.js", "hud.js", "gertie.js", "gertie-tread.js", "sound.js", "restore.js", "picking.js", "challenge.js"].map(src).join("\n");

// The camera is the kit's orthographic one. The landscape is drawn in made-up map units (about a kilometre each, with the
// buildings far bigger than that, so you can see them); REF of them fit across the stage at zoom 1.
const REF = 96;
const P = { origin: [W / 2, H / 2], scale: W / REF / Math.sqrt(1.6), azimuth: -52, elevation: 32 };
const PLATE = { x: -44, y: -28, w: 88, d: 56, r: 3, h: 1.4, foot: 0.6, col: theme === "light" ? "#66704f" : "#1b231e", side: theme === "light" ? "#b9b4a8" : "#2a2c30" };
const DATA = { W, H, P, REF, PLATE };

const LIVE = engineScript() + "\nconst D = __DATA__;\n" + MODULES + "\n" + src("page.js");

const stage = stageHtml({
  W, H, fig: "Fig 39", title: "Grid collapse", xray: false, extra: '<div class="gr-meter" aria-hidden="true"></div>',
  label: "A made-up country at night on a plinth: six coal stations with cooling towers, a nuclear station on the coast, a pumped storage dam in the mountains with Gertie the cow on a treadmill beside it, gas turbines, a wind farm, a solar farm, pylons and four lit towns. A meter shows the grid frequency.",
  keysHelp: "Grid collapse: drag to rotate. Use the controls below to trip power stations, switch the load shedding relays off and black start the grid.",
});
const CONTROLS = `<div class="ctl" role="group" aria-label="Controls">
  <div class="ctl-row"><span class="ctl-label">Scene</span><button type="button" data-scene="evening" aria-pressed="true">Evening peak<small>30 GW, coal heavy</small></button><button type="button" data-scene="midday" aria-pressed="false">Midday<small>26 GW, 6 GW solar</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Trip</span><button type="button" data-act="trip1">One unit<small>722 MW</small></button><button type="button" class="danger" data-act="trip3">Three units<small>2,166 MW</small></button><button type="button" data-act="tie">Interconnector<small>1,000 MW in</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Relays</span><button type="button" data-relays="on" aria-pressed="true">Armed<small>13 stages</small></button><button type="button" class="danger" data-relays="off" aria-pressed="false">Off<small>no auto shedding</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Batteries</span><button type="button" data-batt="off" aria-pressed="true">None</button><button type="button" data-batt="on" aria-pressed="false">500 MW<small>in half a second</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Scheduled</span><div class="slide"><input type="range" id="stage" min="0" max="8" step="1" value="0" aria-label="Scheduled load shedding stage, set ahead of time"></div><output id="stage-out">None</output></div>
  <div class="ctl-row wide" data-sec="black" hidden><span class="ctl-label">Black start</span><button type="button" class="go" data-act="blackstart">Black start<small>from nothing</small></button><span data-sec="pick" hidden><button type="button" data-pick="50">Pick up 50 MW</button><button type="button" data-pick="100">100 MW</button><button type="button" class="danger" data-pick="300">300 MW</button></span></div>
  <div class="ctl-row wide"><span class="ctl-label">Run</span><button type="button" data-act="reset">Reset</button><button type="button" data-act="slow" aria-pressed="false">Slow-mo<small>quarter speed</small></button><button type="button" data-act="replay">Replay<small>the last event</small></button><button type="button" data-act="tour" aria-pressed="true">Demo tour</button><button type="button" data-act="sound" aria-pressed="false">Sound</button></div>
</div>`;
const CSS = [
  ".gr-meter{position:absolute;left:14px;top:40px;width:272px;padding:9px 11px 10px;border-radius:12px;background:color-mix(in srgb,var(--anatomy-page) 82%,transparent);border:1px solid var(--mk-line);font:500 11px/1.35 ui-monospace,Menlo,monospace;color:var(--anatomy-mid);pointer-events:none;backdrop-filter:blur(3px)}",
  ".gr-top{display:flex;gap:6px;align-items:flex-start}.gr-dial{width:104px;flex:none}.gr-nums{display:flex;flex-direction:column;min-width:0}",
  ".gr-nums span{white-space:nowrap}.gr-fl{margin-bottom:1px}.gr-f{font:700 26px/1 ui-monospace,Menlo,monospace;color:var(--anatomy-strong)}.gr-df{color:var(--anatomy-strong);font-weight:600}.gr-head{font-size:10px}",
  ".gr-track{fill:none;stroke:var(--mk-line);stroke-width:6}.gr-ok{fill:none;stroke:#3fbf73;stroke-width:6}.gr-shed{fill:none;stroke:#e5a33a;stroke-width:6;opacity:.7}.gr-cliff{fill:none;stroke:#e2453a;stroke-width:6}",
  ".gr-tick{stroke:#e2453a;stroke-width:1.2}.gr-num{font:600 8px ui-monospace,Menlo,monospace;fill:var(--anatomy-mid);text-anchor:middle}.gr-needle{stroke:var(--anatomy-strong);stroke-width:2.4;stroke-linecap:round}.gr-hub{fill:var(--anatomy-strong)}",
  ".gr-chart{position:relative;margin-top:5px;height:64px;border-radius:6px;background:color-mix(in srgb,var(--mk-line) 35%,transparent);overflow:hidden}.gr-plot{display:block;width:100%;height:100%}.gr-trace{fill:none;stroke:var(--anatomy-strong);stroke-width:1.6;vector-effect:non-scaling-stroke}",
  ".gr-cl{position:absolute;right:4px;transform:translateY(-110%);font-size:8.5px;line-height:1;color:#3fbf73}.gr-cl-shed{color:#e5a33a}.gr-cl-cliff{color:#e2453a}",
  ".gr-l50{stroke:#3fbf73;stroke-width:1;vector-effect:non-scaling-stroke;opacity:.6}.gr-lshed{stroke:#e5a33a;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}.gr-lcliff{stroke:#e2453a;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}",
  ".gr-contrib{margin-top:6px}.gr-cbar{display:flex;height:9px;border-radius:3px;overflow:hidden;background:color-mix(in srgb,#e2453a 35%,transparent)}.gr-cbar i{display:block;height:100%}",
  ".gr-cbar [data-c=damp]{background:#8a93a0}.gr-cbar [data-c=gov]{background:#3fbf73}.gr-cbar [data-c=agc]{background:#4aa3df}.gr-cbar [data-c=batt]{background:#b57be0}.gr-cbar [data-c=shed]{background:#e5a33a}.gr-cleg{margin-top:2px;font-size:9.5px;line-height:1.3;white-space:normal}",
  ".gr-sync{display:flex;gap:8px;align-items:center;margin-top:6px}.gr-sync svg{width:46px;flex:none}.gr-sync div{display:flex;flex-direction:column}.gr-sy-ring{fill:none;stroke:var(--mk-line);stroke-width:3}.gr-sy-zero{stroke:#3fbf73;stroke-width:3}.gr-sy-needle{stroke:var(--anatomy-strong);stroke-width:2.4;stroke-linecap:round}",
  ".gr-sy-lamp{display:inline-block;width:10px;height:10px;border-radius:50%;background:#5a5f66;margin-top:2px}.gr-sy-lamp.ok{background:#3fbf73;box-shadow:0 0 6px #3fbf73}",
  ".gr-restored{margin-top:6px}.gr-rbar{height:8px;border-radius:3px;background:color-mix(in srgb,var(--mk-line) 60%,transparent);overflow:hidden}.gr-rbar i{display:block;height:100%;width:0;background:#ffb45a}.gr-restored span{font-size:10px}",
  ".gr-lamps{display:grid;grid-template-columns:repeat(13,1fr);gap:2px;margin-top:6px;pointer-events:auto}.gr-lamps i{font:600 9px/16px ui-monospace,Menlo,monospace;font-style:normal;text-align:center;border-radius:3px;background:color-mix(in srgb,var(--mk-line) 60%,transparent);color:var(--anatomy-mid);cursor:help}.gr-lamps i.on{background:#e2453a;color:#fff}",
  ".gr-meter[data-state=shed] .gr-f{color:#e5a33a}.gr-meter[data-state=cliff] .gr-f,.gr-meter[data-state=dark] .gr-f{color:#e2453a}",
  ".ctl button.go{border-color:#3fbf73}",
  "@media (max-width:560px){.gr-meter{left:8px;top:34px;width:146px;padding:6px 7px;font-size:9.5px}.gr-dial{width:54px}.gr-f{font-size:15px}.gr-bal,.gr-use,.gr-inert,.gr-head{display:none}.gr-chart{height:26px}.gr-cl{display:none}.gr-lamps i{font-size:6.5px;line-height:11px}.mk-read{display:none}.mk-hint{display:none}.mk-story{top:auto;bottom:52px;left:10px;right:10px}}",
].join("");
const foot = footHtml({
  theme, slug: "grid",
  real: "the frequency physics: the swing equation with the inertia of what is spinning (wind and solar have none), load easing off as frequency falls, 4 % governors capped at the fast reserve (650 MW at peak, 850 MW off-peak, in within 10 s) and a regulating reserve after it; the South African Grid Code's 13 automatic load shedding stages from 49.2 to 47.8 Hz with 0.2 s delays, the interconnector at 49.0 Hz, the pumps at 49.5 Hz and the gas turbines at 49.4 Hz; 722 MW units, with three of them as the credible multiple trip; scheduled stages of up to 1,000 MW; a black start that has to hold 49 to 51 Hz.",
  made: "this country and everything in it; the dispatch; one frequency for the whole grid (no power flows or voltages, so it cannot split in two); load damping 1.5; generators giving up below 47.5 or above 51.5 Hz; the batteries; the gas turbines' load-up; a scheduled stage held as spinning reserve; the black start's block sizes and its first town, and its clock, which is compressed. Gertie's treadmill is the one made-up joke. A toy, not a grid study.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Grid collapse", fig: "Fig 39", hint: "Trip a power station", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "Every generator on a grid spins in step, at 50 turns of the field a second. Lose a power station and the rest slow down together, at a rate set by how much is spinning, until the governors catch up. If they cannot, relays drop suburbs, 2 % then 5 % of the load at a time, to save the rest. Scheduled load shedding exists so that this almost never has to happen.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
