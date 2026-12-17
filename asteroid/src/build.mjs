import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { readFileSync } from "node:fs";
import { K, STUFF, EVENTS, MASK_W, MASK_H, MASK_RLE, EARTH, TEXT } from "./data.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 1200, H = 720;

const PLATE = { x: -80, y: -80, w: 160, d: 160, r: 2 };
const P = k.fitProjection([...k.boxCorners(PLATE, -0.8, 0), [-80, -80, -16], [80, 80, -16], [-80, 80, -16], [80, -80, -16], [-80, -80, 58], [80, 80, 58], [80, -80, 58], [-80, 80, 58]], W, H, { pad: 10, azimuth: -12, elevation: 24 });
const DATA = { W, H, P, PLATE };
Object.assign(DATA, { K, STUFF, EVENTS, TEXT, MASK_W, MASK_H, MASK_RLE, EARTH });

// the page's script: the engine, then the figure's plain-script modules in order (LIVE-safe: no backticks, no dollar-brace, no backslashes)
const MODULES = ["setup.js", "impact.js", "water.js", "shore.js", "stage.js", "earth.js", "gertie.js", "ground.js", "fx.js", "coastview.js", "observer.js", "main.js", "dials.js", "sound.js", "tour.js"];
const LIVE = "\n" + engineScript() + "\nconst D = __DATA__;\n" + MODULES.map((f) => readFileSync(join(HERE, f), "utf8").replace(/\n$/, "")).join("\n") + "\n";

const CSS = `.slide{position:relative}.slide .mark{position:absolute;top:-5px;width:2px;height:9px;margin-left:7px;background:var(--mk-warn);border-radius:1px;pointer-events:none}.slide .mark::after{content:attr(data-t);position:absolute;left:5px;top:-4px;font:600 9px var(--anatomy-mono);color:var(--mk-warn);letter-spacing:.04em;white-space:nowrap}
.ctl{display:block}.as-tabs{display:flex;gap:6px;margin-bottom:10px}.as-tabs button{flex:1;text-align:center}
.ctl[data-show=rock] .as-panel:not([data-panel=rock]),.ctl[data-show=real] .as-panel:not([data-panel=real]),.ctl[data-show=run] .as-panel:not([data-panel=run]){display:none}
.as-panel{display:grid;grid-template-columns:1fr;gap:8px}.seg{display:flex;flex-wrap:wrap;gap:6px}.ctl button:disabled{opacity:.42}
.as-sl{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:2px 10px}.as-sl .slide{grid-column:1/-1;padding-top:16px}.as-sl .slide .mark{top:3px}.as-sl .slide input{width:100%}.as-sl output{text-align:right;font-variant-numeric:tabular-nums}
.as-note{margin:0;font-size:11px;opacity:.7;line-height:1.4}
.mk-page{width:min(1280px,100% - 28px)}
@media (min-width:1000px){.mk-page{width:min(1640px,100% - 28px);margin-top:14px}.mk-fig{grid-template-columns:minmax(0,1fr) 340px;align-items:start}.ctl{padding:12px 14px;max-height:calc(100vh - 90px);overflow:auto}.ctl-label{width:auto}}
.veil{position:absolute;inset:0;background:#05070b;opacity:0;pointer-events:none;transition:opacity .2s linear;border-radius:inherit}
body[data-theme=light] .veil{background:#f3f1ea}
.card{position:absolute;left:12px;top:46px;width:min(330px,42%);margin:0;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--anatomy-page) 80%,transparent);border:1px solid var(--mk-line);pointer-events:none;backdrop-filter:blur(3px);font:500 11.5px/1.35 var(--anatomy-mono)}
.card div{display:flex;gap:8px;justify-content:space-between;padding:1px 0}.card dt{opacity:.62;text-transform:uppercase;letter-spacing:.05em;font-size:10px;white-space:nowrap}.card dd{margin:0;text-align:right}
.mk-over .tag{font:600 11.5px var(--anatomy-mono);fill:#eaf6ff;paint-order:stroke;stroke:#04121c;stroke-width:3px;letter-spacing:.04em}
.mk-over .lead{stroke:#eaf6ff;stroke-width:1.1;fill:none;opacity:.75}
.mk-over .tag.fire{fill:#ffb36b}.mk-over .tag.blast{fill:#ff8f84}.mk-over .tag.wave{fill:#8fecff}.mk-over .tag.aim{fill:#ffffff}.mk-over .tag.scale{fill:#c9d3de;font-weight:500}
.mk-over .rule{stroke:#c9d3de;stroke-width:1.4;fill:none;opacity:.8}
body[data-theme=light] .mk-over .tag{fill:#10243a;stroke:#fff}body[data-theme=light] .mk-over .lead,body[data-theme=light] .mk-over .rule{stroke:#10243a}
body[data-theme=light] .mk-over .tag.fire{fill:#a34a00}body[data-theme=light] .mk-over .tag.blast{fill:#a3271c}body[data-theme=light] .mk-over .tag.wave{fill:#00627a}body[data-theme=light] .mk-over .tag.scale{fill:#3a4756}
.as-demo{position:absolute;left:50%;top:44px;transform:translateX(-50%);padding:4px 10px;border-radius:12px;background:var(--mk-panel-hi);color:var(--anatomy-text);font-size:11px;pointer-events:none;white-space:nowrap}.as-demo[hidden]{display:none}
.mk-stage .mk-story:not(:empty){left:50%;right:auto;transform:translateX(-50%);width:max-content;max-width:min(640px,calc(100% - 32px));padding:6px 12px;border-radius:10px;background:var(--mk-panel-hi);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);text-shadow:none}
@media (max-width:700px){.card{width:58%;top:34px;left:6px;font-size:9.5px;padding:4px 6px}.card dt{font-size:8px}.card div:nth-child(n+6){display:none}.as-demo{display:none}.mk-stage .mk-story:not(:empty){top:auto;bottom:10px;left:10px;right:54px;transform:none;width:auto;max-width:none;text-align:left;font-size:11.5px;line-height:1.35}.mk-stage .mk-hint{display:none}}
@media (max-width:700px) and (orientation:portrait){body{padding-bottom:42vh}.ctl{position:fixed;left:0;right:0;bottom:0;z-index:30;max-height:40vh;overflow:auto;background:var(--anatomy-page);border-radius:16px 16px 0 0;padding:0 10px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px rgba(0,0,0,.35),0 0 0 1px var(--mk-line)}.as-tabs{position:sticky;top:0;z-index:1;padding:8px 0 6px;margin:0;background:var(--anatomy-page)}.ctl button{min-height:44px}.ctl input[type=range]{height:44px}.ctl-row{min-height:44px}}
@media (max-height:500px) and (orientation:landscape){.mk-page{width:calc(100% - 12px);margin:4px auto 40px}.mk-top{margin-bottom:2px}.mk-top h1{font-size:15px}.mk-fig{grid-template-columns:minmax(0,1fr) 300px;align-items:start;gap:8px}.mk-stage{aspect-ratio:auto;height:calc(100vh - 44px)}.ctl{max-height:calc(100vh - 44px);overflow:auto;padding:8px 10px}.ctl button{min-height:40px}.card div:nth-child(n+6){display:none}.as-note{display:none}.mk-stage .mk-hint,.as-demo{display:none}.mk-stage .mk-story:not(:empty){font-size:11px;padding:4px 8px;bottom:6px}.as-panel{gap:4px}.as-sl .slide{padding-top:4px}.as-tabs{margin-bottom:6px}}`;

const stage = stageHtml({
  W, H, fig: "Fig 34", title: "Asteroid", xray: false,
  label: "A globe of the Earth that you tap to choose where an asteroid will land. Once launched, the view cuts to a block of countryside or of open sea, drawn to whatever scale fits what is about to happen: the asteroid streaks in, and either burns out high up, bursts in the air and flattens forest, or lands and leaves a crater, a fireball and a spreading blast, or a hole in the sea and a wave. Bigger ones are followed back out to the globe, where rings show how far the fire, the blast and the wave reach. The biggest boil the oceans, melt the surface, or break the planet into pieces.",
  keysHelp: "Asteroid: tap the globe to choose where it lands, drag to turn it; space launches, R puts the Earth back; left and right change the size, up and down the speed, G the angle, M what it is made of; 1 to 4 are real impacts; comma and full stop slow time down and speed it up, P pauses",
  extra: `<dl class="card" id="card" hidden></dl><div class="veil" aria-hidden="true"></div>`,
});

const SIZE_SL = '<input id="size" type="range" min="0" max="1000" step="1" value="270" aria-label="Size of the asteroid, from half a metre to the size of the Earth"><i class="mark" data-t="Ceres" style="left:calc(84.7% - 13px)" title="Ceres, the largest thing in the asteroid belt: about 940 km across"></i>';
const SPEED_SL = '<input id="speed" type="range" min="0" max="1000" step="1" value="32" aria-label="Speed, from 11 km/s to 99 per cent of the speed of light"><i class="mark" data-t="real limit" style="left:calc(18.4% - 2px)" title="About 72 km/s: the Earth doing 30 km/s one way and something falling in from the edge of the solar system doing 42 the other. Past here is make-believe."></i>';
const ANG_SL = '<input id="ang" type="range" min="10" max="90" step="1" value="45" aria-label="Angle of approach above the horizontal"><i class="mark" data-t="likeliest" style="left:calc(43.75% - 6px)" title="45 degrees is the most likely angle"></i>';
const PACE_SL = '<input id="pace" type="range" min="0" max="7" step="1" value="4" aria-label="Pace: paused at the left, then slow motion, normal, and up to eight times faster">';
const sl = (id, label, inner, out) => '<div class="ctl-row wide as-sl"><label class="ctl-label" for="' + id + '">' + label + '</label><output id="' + id + '-out">' + (out || "") + '</output><div class="slide">' + inner + "</div></div>";
const row = (label, inner) => '<div class="ctl-row wide"><span class="ctl-label">' + label + '</span><div class="seg">' + inner + "</div></div>";
const CONTROLS = '<div class="ctl" role="group" aria-label="Asteroid controls" data-show="rock">'
  + '<div class="as-tabs" role="tablist">' + [["rock", "Rock"], ["real", "Real ones"], ["run", "Run"]].map(([k, t], i) => '<button type="button" data-tab="' + k + '" aria-pressed="' + (i === 0) + '">' + t + "</button>").join("") + "</div>"
  + '<div class="as-panel" data-panel="rock">'
  + sl("size", "Size", SIZE_SL) + sl("speed", "Speed", SPEED_SL) + sl("ang", "Angle", ANG_SL)
  + row("Made of", '<button type="button" id="stuff0" aria-pressed="false">Comet ice</button><button type="button" id="stuff1" aria-pressed="true">Stone</button><button type="button" id="stuff2" aria-pressed="false">Iron</button><button type="button" id="stuff3" aria-pressed="false" title="Gertie, 1,050 kg a cubic metre, from 1 km long">Gertie</button>')
  + row("Go", '<button type="button" id="go" class="danger" title="Send it (Space)">Launch</button><button type="button" id="reset" title="Put the Earth back (R)">New Earth</button>')
  + '<p class="ctl-row wide as-note">Tap the globe to choose where it lands.</p>'
  + "</div>"
  + '<div class="as-panel" data-panel="real">'
  + row("Real ones", '<button type="button" id="ev-chel" aria-pressed="false">Chelyabinsk 2013</button><button type="button" id="ev-tung" aria-pressed="false">Tunguska 1908</button><button type="button" id="ev-barr" aria-pressed="false">Meteor Crater</button><button type="button" id="ev-chix" aria-pressed="false">Chicxulub</button>')
  + row("Not real", '<button type="button" id="mega" class="danger" title="5 km of Gertie at 20 km/s into the Nullarbor (C)">Mega Gertie</button>')
  + '<p class="ctl-row wide as-note">Each one is aimed where it fell, with its published size and speed, and goes straight away. The words afterwards say what really happened.</p>'
  + "</div>"
  + '<div class="as-panel" data-panel="run">'
  + sl("pace", "Time", PACE_SL, "As it comes")
  + row("Again", '<button type="button" id="replay" title="The same again">Replay</button><button type="button" id="tour" aria-pressed="false">Tour</button><button type="button" id="sound" aria-pressed="false">Sound</button>')
  + '<p class="ctl-row wide as-note">Keys: Space launch, R new Earth, arrows size and speed, G angle, M what it is made of, C Mega Gertie, 1 to 4 the real ones, comma and full stop slower and faster, P pause.</p>'
  + "</div></div>";

const foot = footHtml({
  theme, slug: "asteroid",
  real: "the sums are the Earth Impact Effects Program of Collins, Melosh and Marcus (2005, with its later additions): where it breaks up and bursts, its speed at the ground, the size of the crater, the fireball and what it sets alight, the blast and what it knocks down, the size of the earthquake, the hole a hit makes in the sea, and how often something that energetic arrives. They were checked here against the worked examples in that paper. The four real impacts use published sizes and speeds, and the words say where the sums fall short of what really happened. The energy that binds the Earth together (2.49 × 10^32 J) and the sizes of impact that boil the oceans and melt the surface are from the sources in the README. The wave is real wave theory: near the hit, the exact linear answer for that hole let go in an ocean of that depth, every wavelength at its own speed (the method of Ward and Asphaug, 2000); across the globe, a wave equation stepped over the real coastlines; at the shore, the shallow-water equations with breaking fronts and ground that floods and drains. The depths of water that wreck timber, brick and concrete buildings are from the surveys after the 2004 and 2011 tsunami. The Earth is NASA's Blue Marble picture and the coastlines are Natural Earth.",
  made: "the depth of the sea, which is read off the shade of blue in the picture (NASA coloured it from a sea-floor chart) and pinned to a few typical depths, so trust it to a factor of two; how fast the hole in the sea opens before it is let go; how much of a wave a shore soaks up; the way the wave on the globe is carried as one group at the speed of its main wavelength, with its height trimmed to what the theory gives in open water. Out at sea nothing breaks, so the height that reaches the coast is an upper figure. The shore it then runs up is not the real one: it is one plain shore, the same wherever the wave lands, with ordinary roughness for the ground, and how deep the water must be to flatten a tree is a guess. Also made up: how long each stage takes to play; how fast things cross the globe in the planet-wrecking cases; the way the Earth comes apart, which is only the left-over energy shared among eighty pieces; every flame, splash and puff of dust. Trees, houses and small asteroids are drawn much bigger than they are, or you would not see them. Gertie watching from the corner of the block, losing her hat to whatever reaches her and always getting up again, and Mega Gertie: Supercow. The one made-up joke. No account is taken of where people live, and none are shown. Past about 72 km/s nothing real applies: the dial just keeps the arithmetic going, with relativity.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Asteroid", fig: "Fig 34", hint: "Tap the globe to aim, Space to launch", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "Pick a place, a size and a speed. What happens next is the set of rules of thumb that impact scientists use to answer exactly this question, worked through for your asteroid. Most things that hit the Earth never reach the ground: stone smaller than a few tens of metres breaks up in the air and gives up its energy as a flash and a bang. Iron gets through where stone does not, and past a couple of hundred metres nothing much notices the air at all. On land it digs a hole ten to thirty times its own width and sets light to everything in sight of the fireball. At sea it punches a hole in the water, and what the hole does next is worked out with real wave theory: it collapses, rebounds and sends out a train of waves that you can then follow across the real oceans, round the continents and onto their coasts. Then it cuts to the shore that gets it worst and runs the wave up the beach: how far inland the water goes, how deep, how fast, and which buildings are still standing afterwards. Turn the dials past what is real and the same sums keep going: boil the oceans, melt the crust, and at 2.5 × 10^32 joules gravity can no longer hold the planet together.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
