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
  W, H, fig: "Fig 39", title: "Grid collapse", xray: false, extra: '<div class="gr-meter" aria-hidden="true"></div><div class="gr-demo" hidden>Demo running. Press anything to take over.</div><div class="gr-tip" hidden></div><div class="gr-ch" hidden></div>',
  label: "A made-up country at night on a plinth: six coal stations with cooling towers, a nuclear station on the coast, a pumped storage dam in the mountains with Gertie the cow on a treadmill beside it, gas turbines, a wind farm, a solar farm, pylons and four lit towns. A meter shows the grid frequency.",
  keysHelp: "Grid collapse: drag to rotate. Click a coal or nuclear unit to trip it, shift-click for the whole station, hover to read it. In Save the grid, S sheds 500 MW and B starts the batteries; Esc leaves.",
});
const sl = (id, label, min, max, step, val, unit) => '<div class="ctl-row wide gr-sl"><label class="ctl-label" for="' + id + '">' + label + '</label><div class="slide"><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"></div><output id="' + id + '-out">' + unit + "</output></div>";
const CONTROLS = `<div class="ctl" role="group" aria-label="Controls" data-tab="break">
  <div class="gr-tabs" role="tablist"><button type="button" data-tab="break" aria-pressed="true">Break</button><button type="button" data-tab="grid" aria-pressed="false">Grid</button><button type="button" data-tab="run" aria-pressed="false">Run</button></div>
  <div class="gr-panel" data-panel="break">
    <div class="ctl-row wide"><span class="ctl-label">Trip</span><button type="button" data-act="trip1">One unit<small>722 MW, running at 664</small></button><button type="button" class="danger" data-act="trip3">Three units<small>1,993 MW, one station</small></button><button type="button" data-act="tie">Interconnector<small data-tie>1,000 MW in</small></button></div>
    <div class="ctl-row wide"><span class="ctl-label">Also</span><button type="button" data-act="cloud">A cloud passes<small>3 GW of solar, midday</small></button><button type="button" class="go" data-act="shed">Shed now<small>500 MW, by hand</small></button></div>
  </div>
  <div class="gr-panel" data-panel="black" data-sec="black" hidden>
    <div class="ctl-row wide"><span class="ctl-label">Black start</span><button type="button" class="go" data-act="blackstart">Black start<small>from nothing</small></button><span data-sec="pick" hidden><button type="button" data-pick="50">Pick up 50 MW</button><button type="button" data-pick="100">100 MW</button><button type="button" class="danger" data-pick="300">300 MW</button></span></div>
  </div>
  <div class="gr-panel" data-panel="run">
    <div class="ctl-row wide"><span class="ctl-label">Run</span><button type="button" data-act="reset">Reset</button><button type="button" data-act="slow" aria-pressed="false">Slow-mo<small>quarter speed</small></button><button type="button" data-act="replay">Replay<small>the last event</small></button><button type="button" data-act="tour" aria-pressed="true">Demo tour</button><button type="button" class="go" data-act="challenge">Save the grid<small>five rounds</small></button><button type="button" data-act="sound" aria-pressed="false">Sound</button></div>
  </div>
  <div class="gr-panel" data-panel="grid">
    <p class="ctl-row wide gr-locknote" hidden>Locked during an event: the day is set up ahead of time. Reset to change it.</p>
    <div class="ctl-row wide"><span class="ctl-label">Day</span><button type="button" data-day="evening" aria-pressed="true">Evening peak<small>30 GW</small></button><button type="button" data-day="midday" aria-pressed="false">Midday<small>26 GW, sunny</small></button><button type="button" data-day="night" aria-pressed="false">Night<small>20 GW</small></button></div>
    ${sl("s-load", "Demand", 18000, 32000, 500, 30000, "30.0 GW")}
    ${sl("s-solar", "Solar", 0, 12000, 500, 0, "0 GW")}
    ${sl("s-wind", "Wind", 0, 6000, 500, 3000, "3.0 GW")}
    ${sl("s-import", "Import", 0, 2000, 250, 1000, "1.0 GW")}
    <div class="ctl-row wide"><span class="ctl-label">Relays</span><button type="button" data-relays="on" aria-pressed="true">Armed<small>13 stages</small></button><button type="button" class="danger" data-relays="off" aria-pressed="false">Off<small>no auto shedding</small></button></div>
    <div class="ctl-row wide"><span class="ctl-label">Batteries</span><button type="button" data-batt="off" aria-pressed="true">None</button><button type="button" data-batt="on" aria-pressed="false">500 MW<small>in half a second</small></button></div>
    <div class="ctl-row wide"><label class="ctl-label" for="stage">Scheduled</label><div class="slide"><input type="range" id="stage" min="0" max="8" step="1" value="0" aria-label="Scheduled load shedding stage, set ahead of time"></div><output id="stage-out">None</output></div>
  </div>
</div>`;
const CSS = [
  ".gr-meter{position:absolute;left:14px;top:40px;width:272px;padding:9px 11px 10px;border-radius:12px;background:color-mix(in srgb,var(--anatomy-page) 82%,transparent);border:1px solid var(--mk-line);font:500 11px/1.35 ui-monospace,Menlo,monospace;color:var(--anatomy-mid);pointer-events:none;backdrop-filter:blur(3px)}",
  ".gr-top{display:flex;gap:6px;align-items:flex-start}.gr-dial{width:104px;flex:none}.gr-nums{display:flex;flex-direction:column;min-width:0}",
  ".gr-nums span{white-space:nowrap}.gr-fl{margin-bottom:1px}.gr-f{font:700 26px/1 ui-monospace,Menlo,monospace;color:var(--anatomy-strong)}.gr-df{color:var(--anatomy-strong);font-weight:600}.gr-head{font-size:10px;white-space:normal!important}",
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
  ".ctl button.go{border-color:#3fbf73}.ctl button:disabled{opacity:.42;cursor:default}.ctl button:disabled[aria-pressed=true]{background:var(--mk-panel-hi);border-color:var(--mk-line);color:var(--anatomy-muted)}",
  ".ctl{display:block}.gr-panel{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 26px}.gr-panel+.gr-panel{margin-top:10px;padding-top:10px;border-top:1px solid var(--mk-line)}.gr-panel[hidden]{display:none}.gr-tabs{display:none}",
  ".gr-sl .slide{flex:1;min-width:120px}.gr-sl .slide input{width:100%}.ctl output{min-width:64px;font-variant-numeric:tabular-nums}",
  ".gr-demo{position:absolute;right:14px;top:44px;max-width:230px;padding:5px 9px;border-radius:8px;font:500 11px/1.35 ui-sans-serif,system-ui,sans-serif;color:var(--anatomy-strong);background:color-mix(in srgb,var(--mk-accent) 22%,var(--mk-panel-hi));border:1px solid var(--mk-accent);pointer-events:none}.gr-demo[hidden]{display:none}",
  ".ctl button.pulse{animation:grpulse 1.1s ease-in-out infinite}@keyframes grpulse{50%{box-shadow:0 0 0 4px color-mix(in srgb,#3fbf73 45%,transparent)}}.gr-flag.ok{background:#2f9e5c}",
  ".gr-ch{position:absolute;z-index:6;left:50%;bottom:54px;transform:translateX(-50%);width:min(560px,calc(100% - 20px));font:500 12.5px/1.45 ui-sans-serif,system-ui,sans-serif;color:var(--anatomy-text)}.gr-ch[hidden]{display:none}.gr-ch-card,.gr-ch-bar{padding:12px 14px;border-radius:12px;background:var(--mk-panel-hi);border:1px solid var(--mk-accent);box-shadow:0 8px 30px rgba(0,0,0,.35);backdrop-filter:blur(6px)}.gr-ch-card b{font-size:15px;color:var(--anatomy-strong)}.gr-ch-card p{margin:6px 0}.gr-ch-best{color:var(--mk-accent)}",
  ".gr-ch-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.gr-ch-t{flex:1 1 100%;font-weight:600;color:var(--anatomy-strong)}.gr-ch-live{flex:1;font:600 13px ui-monospace,Menlo,monospace}.gr-ch button{font:inherit;min-height:44px;padding:6px 14px;border-radius:9px;border:1px solid var(--mk-line);background:var(--mk-panel);color:var(--anatomy-text);cursor:pointer;margin:4px 6px 0 0}.gr-ch button.go{border-color:#3fbf73}.gr-ch button small{display:block;font-size:10px;color:var(--anatomy-muted)}.gr-ch button:disabled{opacity:.4;cursor:default}",
  "@media (max-width:700px){.gr-ch{bottom:8px;font-size:11.5px}.gr-ch-card p{margin:4px 0}}",
  ".gr-flag{position:absolute;z-index:4;transform:translate(-50%,-150%);padding:3px 7px;border-radius:6px;font:600 11px/1.2 ui-monospace,Menlo,monospace;color:#fff;background:#e2453a;pointer-events:none;white-space:nowrap;animation:grflag 1.8s ease-out forwards}@keyframes grflag{0%{opacity:0;transform:translate(-50%,-110%)}12%{opacity:1;transform:translate(-50%,-150%)}80%{opacity:1}100%{opacity:0}}.gr-locknote{margin:0;font-size:11px;color:#e5a33a}.gr-locknote[hidden]{display:none}",
  ".gr-tip{position:absolute;z-index:5;max-width:220px;padding:5px 8px;border-radius:7px;font:500 11px/1.35 ui-monospace,Menlo,monospace;color:var(--anatomy-strong);background:var(--mk-panel-hi);border:1px solid var(--mk-line);pointer-events:none;white-space:normal}.gr-tip[hidden]{display:none}",
  // desktop: the controls beside the stage, so the stage and the buttons are on screen together
  "@media (min-width:1000px){.mk-page{width:min(1640px,100% - 28px);margin-top:14px}.mk-fig{grid-template-columns:minmax(0,1fr) 344px;align-items:start}.gr-panel{grid-template-columns:1fr;gap:7px}.ctl{padding:12px 14px}.ctl-label{width:70px}}",
  // phones, upright: a bottom sheet with tabs and 44 px targets
  "@media (max-width:700px) and (orientation:portrait){body{padding-bottom:46vh}.ctl{position:fixed;left:0;right:0;bottom:0;z-index:30;max-height:44vh;overflow:auto;background:var(--anatomy-page);border-radius:16px 16px 0 0;padding:0 10px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px rgba(0,0,0,.35),0 0 0 1px var(--mk-line)}.gr-tabs{display:flex;gap:6px;position:sticky;top:0;z-index:1;padding:8px 0 6px;background:var(--anatomy-page)}.gr-tabs button{flex:1;text-align:center}.gr-panel{grid-template-columns:1fr;gap:6px}.gr-panel+.gr-panel{margin:0;padding:0;border:0}.ctl[data-tab=break] .gr-panel:not([data-panel=break]):not([data-panel=black]),.ctl[data-tab=grid] .gr-panel:not([data-panel=grid]),.ctl[data-tab=run] .gr-panel:not([data-panel=run]){display:none}.ctl button{min-height:44px}.ctl input[type=range]{height:44px}.ctl-row{min-height:44px}.ctl-label{width:62px}}",
  // landscape phones: the controls in a column beside a full-height stage
  "@media (max-height:500px) and (orientation:landscape){.mk-page{width:calc(100% - 12px);margin:4px auto 40px}.mk-top{margin-bottom:2px}.mk-top h1{font-size:15px}.mk-fig{grid-template-columns:minmax(0,1fr) 300px;align-items:start;gap:8px}.mk-stage{aspect-ratio:auto;height:calc(100vh - 44px)}.ctl{max-height:calc(100vh - 44px);overflow:auto;padding:8px 10px}.gr-panel{grid-template-columns:1fr;gap:5px}.ctl button{min-height:40px}}",
  // the meter goes compact wherever the stage is small
  "@media (max-width:700px),(max-height:500px){.gr-meter{left:8px;top:34px;width:150px;padding:6px 7px;font-size:9.5px}.gr-dial{width:54px}.gr-f{font-size:15px}.gr-bal,.gr-use,.gr-inert,.gr-head,.gr-cleg,.gr-cl{display:none}.gr-chart{height:26px}.gr-lamps i{font-size:6.5px;line-height:11px}.gr-sync svg{width:30px}.mk-read{display:none}.mk-hint{display:none}.gr-demo{top:34px;right:8px;max-width:150px;font-size:10px}}",
  "@media (max-width:700px){.mk-story{top:auto;bottom:52px;left:10px;right:10px}}",
].join("");
const foot = footHtml({
  theme, slug: "grid",
  real: "the frequency physics: the swing equation with the inertia of what is spinning (wind and solar have none), load easing off as frequency falls, 4 % governors capped at the fast reserve (650 MW at peak, 850 MW off-peak, in within 10 s) and a regulating reserve after it; the South African Grid Code's 13 automatic load shedding stages from 49.2 to 47.8 Hz with 0.2 s delays, the interconnector at 49.0 Hz, the pumps at 49.5 Hz and the gas turbines at 49.4 Hz; 722 MW units, with three of them as the credible multiple trip; scheduled stages of up to 1,000 MW; more sun or wind means fewer machines spinning; a black start that has to hold 49 to 51 Hz, its island governed by a textbook rule for a hydro unit running on its own, its motors started one at a time and its coal unit synchronised before it joins.",
  made: "this country and everything in it; the dispatch (every unit at 92 % of its rating, more only when demand needs it); one frequency for the whole grid (no power flows or voltages, so it cannot split in two and charging a line is not modelled); load damping 1.5; generators giving up below 47.5 or above 51.5 Hz; the batteries (500 MW, tapering from 49.8 to 49.95 Hz, 250 MWh); the gas turbines' two minutes to synchronise and five to load up; a passing cloud taking 3 GW over 30 s; a scheduled stage held as spinning reserve; the black start's water starting time, gate time, motor sizes, synchroniser, block sizes and first town, and its clock, which is compressed; the five Save the grid rounds. Gertie's treadmill is the one made-up joke. A toy, not a grid study.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Grid collapse", fig: "Fig 39", hint: "Trip a power station", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "Every generator on a grid spins in step, at 50 turns of the field a second. Lose a power station and the rest slow down together, at a rate set by how much is spinning, until the governors catch up. If they cannot, relays drop suburbs, 2 % then 5 % of the load at a time, to save the rest. Scheduled load shedding exists so that this almost never has to happen.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
