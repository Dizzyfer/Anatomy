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
const MODULES = ["joint.js", "flight.js", "mission.js", "tour.js", "chart.js", "models.js", "gertie.js", "fall.js", "hud.js", "panel.js", "sound.js"].map(src).join("\n");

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
const row = (label, inner) => '<div class="ctl-row wide"><span class="ctl-label">' + label + "</span>" + inner + "</div>";
const btn = (attr, text, pressed) => '<button type="button" ' + attr + (pressed === undefined ? "" : ' aria-pressed="' + pressed + '"') + ">" + text + "</button>";
const sl = (id, label, min, max, step, val, out, aria, attr) => '<div class="ctl-row wide ch-sl"><label class="ctl-label" for="' + id + '">' + label + '</label><div class="slide"><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" aria-label="' + aria + '"' + (attr || "") + '></div><output id="' + id + '-out">' + out + "</output></div>";
const CONTROLS = '<div class="ctl" role="group" aria-label="Controls" data-show="launch">'
  + '<div class="ch-tabs" role="tablist">' + ["Launch", "Rocket", "Joint", "Run"].map((t, i) => '<button type="button" data-tab="' + t.toLowerCase() + '" aria-pressed="' + (i === 0) + '">' + t + "</button>").join("") + "</div>"
  + '<div class="ch-panel" data-panel="launch">'
  + '<button type="button" class="ch-real" data-preset="real"><b>28 January 1986</b><span>The real morning, played through on its own</span></button>'
  + row("Go", btn('class="go" data-act="launch"', "Launch"))
  + row("Try", '<div class="seg">' + btn('data-preset="warm"', "Warm day") + btn('data-preset="cold"', "Cold snap") + btn('data-preset="soft"', "Soft boosters") + btn('data-preset="hot"', "Hot boosters") + btn('data-preset="heavy"', "Overloaded") + btn('data-preset="fixed"', "Fixed joint") + "</div>")
  + sl("temp", "Air", -10, 30, 0.2, 2.2, "2.2 °C · 36 °F", "Air temperature at launch, °C")
  + row("Wind", '<div class="seg">' + btn('data-shear="0"', "Calm", false) + btn('data-shear="1"', "As flown", true) + btn('data-shear="2"', "Double", false) + "</div>")
  + '<p class="ctl-row wide ch-locknote" hidden>Launched: the setup is locked until you reset (Run tab).</p>'
  + "</div>"
  + '<div class="ch-panel" data-panel="rocket">'
  + sl("srbThrust", "Booster thrust", 50, 120, 5, 100, "100 %", "Booster thrust, % of the real boosters'", ' data-o="srbThrust"')
  + sl("srbFuel", "Booster fuel", 50, 130, 5, 100, "100 %", "Booster propellant, % of a full load", ' data-o="srbFuel"')
  + sl("tankFuel", "Tank fuel", 50, 130, 5, 100, "100 %", "External tank propellant, % of a full load", ' data-o="tankFuel"')
  + sl("payload", "Payload", 0, 30, 1, 22, "22 t", "Payload in the bay, tonnes", ' data-o="payload"')
  + row("Engine out", '<div class="seg">' + btn('data-eout=""', "None", true) + btn('data-eout="60"', "At 60 s", false) + btn('data-eout="300"', "At 300 s", false) + "</div>")
  + '<p class="ctl-row wide ch-note" id="tw">Lift-off thrust to weight 1.55</p>'
  + "</div>"
  + '<div class="ch-panel" data-panel="joint">'
  + row("Fixes", '<div class="seg">' + btn('data-opt="heaters"', "Joint heaters", false) + btn('data-opt="capture"', "Capture latch", false) + btn('data-opt="third"', "Third O-ring", false) + "</div>")
  + '<p class="ctl-row wide ch-note">The fixes the boosters flew with from 1988: heaters hold the seals at 75 °F, a latch stops the joint bending open, a third ring backs up the two.</p>'
  + "</div>"
  + '<div class="ch-panel" data-panel="run">'
  + row("Warp", '<div class="seg">' + [1, 5, 10, 50].map((w) => btn('data-warp="' + w + '"', "×" + w, w === 1)).join("") + btn('data-act="skip"', "Next event ⏭") + "</div>")
  + sl("throttle", "Main engines", 65, 109, 1, 104, "104 %", "Main engine throttle, % of rated thrust", ' data-live="1"')
  + row("Stage", btn('data-act="drop"', "Drop the boosters now") + btn('data-act="slow"', "Slow ×¼", false))
  + row("Again", btn('data-act="reset"', "Reset") + btn('data-act="replay"', "Replay") + btn('data-act="tour"', "Tour", false))
  + row("Sound", btn('data-act="sound"', "Sound", false))
  + '<p class="ctl-row wide ch-note">Keys: , and . change the warp. Warp drops back to ×1 at every event.</p>'
  + "</div></div>";
const CSS = [
  ".ch-meter{position:absolute;left:12px;top:40px;width:196px;padding:8px 10px;border-radius:10px;background:rgba(8,10,16,.62);color:#e9edf4;font-size:11px;line-height:1.35;pointer-events:none;backdrop-filter:blur(3px)}",
  ".ch-clock{font-size:20px;font-variant-numeric:tabular-nums}.ch-clock span{font-size:12px;opacity:.7;margin-right:3px}.ch-clock small{font-size:11px;color:#9ad1ff;margin-left:6px}",
  ".ch-rows{display:grid;grid-template-columns:1fr 1fr;gap:1px 8px;margin:3px 0;font-variant-numeric:tabular-nums}.ch-rows span{opacity:.85}",
  ".ch-seal{font-weight:600;margin:4px 0 5px;padding:2px 6px;border-radius:5px;background:rgba(255,255,255,.08)}.ch-meter[data-seal=ok] .ch-seal{color:#7fe0a0}.ch-meter[data-seal=warn] .ch-seal{color:#f2c45a}.ch-meter[data-seal=bad] .ch-seal,.ch-meter[data-seal=lost] .ch-seal{color:#ff8a66}",
  ".ch-tline{width:100%;height:auto;display:block;margin:1px 0 4px}.ch-now{stroke:#fff;stroke-width:1.2}.ch-ct{display:block;font-size:9.5px;opacity:.75}.ch-chart{width:100%;height:auto;display:block}.ch-ax{stroke:#8a93a3;stroke-width:1}.ch-tn{fill:#9aa3b2;font-size:8px;text-anchor:middle}.ch-pt{fill:#7fa7d9}.ch-pt.dmg{fill:#ff8a66}.ch-today{stroke:#f2c45a;stroke-width:1.4;stroke-dasharray:2 2}.ch-tl{fill:#f2c45a;font-size:8px}",
  ".ch-joint{position:absolute;right:12px;top:40px;width:300px;padding:6px 8px 7px;border-radius:10px;background:rgba(8,10,16,.72);color:#e9edf4;font-size:10px;pointer-events:none}.ch-joint canvas{display:block;width:100%;height:auto;border-radius:6px}.ch-pk-head{display:flex;justify-content:space-between;align-items:baseline;gap:6px;margin-bottom:4px}.ch-pk-t{font-weight:700;font-size:11px}.ch-pk-x{opacity:.6;font-size:9px}.ch-pk-say{margin:5px 0 2px;font-size:11.5px;line-height:1.35;font-weight:600}.ch-pk-say[data-kind=bad]{color:#ff9a7a}.ch-pk-say[data-kind=warn]{color:#f2c45a}.ch-pk-say[data-kind=ok]{color:#8fe3ae}.ch-pk-num{margin:0;font-size:9.5px;opacity:.75;font-variant-numeric:tabular-nums}",
  ".ch-demo{position:absolute;left:50%;top:44px;transform:translateX(-50%);padding:4px 10px;border-radius:12px;background:rgba(8,10,16,.6);color:#e9edf4;font-size:11px;pointer-events:none}.ch-demo[hidden]{display:none}",
  ".ctl{display:block}.ch-tabs{display:flex;gap:6px;margin-bottom:10px}.ch-tabs button{flex:1;text-align:center}",
  ".ctl[data-show=launch] .ch-panel:not([data-panel=launch]),.ctl[data-show=rocket] .ch-panel:not([data-panel=rocket]),.ctl[data-show=joint] .ch-panel:not([data-panel=joint]),.ctl[data-show=run] .ch-panel:not([data-panel=run]){display:none}",
  ".ch-real{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:9px 12px;border-color:#e5a33a !important}.ch-real b{font-size:14px}.ch-real span{font-size:11px;opacity:.75}.ch-sl .ctl-label{line-height:1.15}",
  ".ch-panel{display:grid;grid-template-columns:1fr;gap:7px}.seg{display:flex;flex-wrap:wrap;gap:6px}.ctl button.go{border-color:#3fbf73}.ctl button:disabled{opacity:.42;cursor:default}",
  ".ch-sl .slide{flex:1;min-width:110px}.ch-sl .slide input{width:100%}.ctl output{min-width:96px;font-variant-numeric:tabular-nums}.ch-locknote{margin:0;font-size:11px;color:#e5a33a}.ch-locknote[hidden]{display:none}.ch-note{margin:0;font-size:11px;opacity:.75;line-height:1.4}",
  "@media (min-width:1000px){.mk-page{width:min(1640px,100% - 28px);margin-top:14px}.mk-fig{grid-template-columns:minmax(0,1fr) 340px;align-items:start}.ctl{padding:12px 14px;max-height:calc(100vh - 90px);overflow:auto}.ctl-label{width:78px}}",
  "@media (max-width:700px){.ch-meter{left:6px;top:34px;width:146px;font-size:9px;padding:4px 6px}.ch-clock{font-size:14px}.ch-seal{margin:2px 0 0;font-size:9.5px}.ch-chartw{display:none}.ch-tlw{display:none}.ch-demo{display:none}.mk-stage .mk-story{top:auto;bottom:10px;left:10px;right:54px;text-align:left;font-size:11.5px;line-height:1.35}.mk-stage .mk-hint{display:none}.ch-joint{right:6px;top:34px;width:170px;padding:4px 5px}.ch-pk-x,.ch-pk-num{display:none}.ch-pk-t{font-size:9.5px}.ch-pk-say{font-size:9.5px;margin:3px 0 0}}",
  "@media (max-width:700px) and (orientation:portrait){body{padding-bottom:42vh}.ctl{position:fixed;left:0;right:0;bottom:0;z-index:30;max-height:40vh;overflow:auto;background:var(--anatomy-page);border-radius:16px 16px 0 0;padding:0 10px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px rgba(0,0,0,.35),0 0 0 1px var(--mk-line)}.ch-tabs{position:sticky;top:0;z-index:1;padding:8px 0 6px;margin:0;background:var(--anatomy-page)}.ctl button{min-height:44px}.ctl input[type=range]{height:44px}.ctl-row{min-height:44px}.ctl-label{width:72px}}",
  "@media (max-height:500px) and (orientation:landscape){.mk-page{width:calc(100% - 12px);margin:4px auto 40px}.mk-top{margin-bottom:2px}.mk-top h1{font-size:15px}.mk-fig{grid-template-columns:minmax(0,1fr) 300px;align-items:start;gap:8px}.mk-stage{aspect-ratio:auto;height:calc(100vh - 44px)}.ctl{max-height:calc(100vh - 44px);overflow:auto;padding:8px 10px}.ctl button{min-height:40px}.ch-chartw{display:none}.ch-tlw{display:none}}",
].join("");
const foot = footHtml({ theme, slug: "challenger",
  real: "the joint opening 0.028 to 0.042 in at ignition in about 0.6 s, and the O-ring springing back about 0.020 in at room temperature, 0.010 in at 30 °F and 0.002 in at 22 °F (the presidential commission's report, vol. 2, app. L); the real morning's air at 36 °F, smoke from 0.68 to 2.7 s, wind shear from 37 to 64 s, the flame at 58.8 s and the loss at 73 s at Mach 1.9; the stack's masses and thrusts (ESA); the earlier flights' joint damage against temperature; the later fixes (heaters holding 75 °F, a capture latch, a third O-ring); the first stage steering by a pitch-against-airspeed table; a main engine lost on the way up still making orbit (as one did in 1985). Fitted to those: the rubber's recovery between the tested temperatures, the glaze of burnt propellant, the shear's bend, the burn-through rate, the drag, pitch programme and booster thrust curve.",
  made: "the joint running 8 °F below the air; how far the capture latch lets it open; the joint opening in proportion to booster thrust; boosters and tanks holding more than a full load; the 48 kPa air load that breaks it up; boosters let go while they burn; the losses on the pad in the colder cases, which never happened; the calm-morning orbit, which only this model says; the guidance after the boosters go; the fireball. Gertie and her canopy (Supercow. The one made-up joke). No people are shown." });
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Challenger", fig: "Fig 41", hint: "Launch", theme, W, H, stage, controls: CONTROLS, css: CSS, foot, caption: "The shuttle's boosters were built in sections, and every joint was sealed by two rubber O-rings. At ignition the pressure bends each joint open by under a millimetre in about half a second, and the rubber has to spring back fast enough to follow it. Cold rubber is slow. On the real morning the air was 2 °C, colder than any launch before, and the lower joint on the right booster let hot gas by. Press 28 January 1986 to watch that morning play out, or set your own: the weather, the boosters' thrust and fuel, the tank, the payload, a main engine that quits, the throttle in flight, and time warp to get to the good bits.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
