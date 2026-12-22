// Fig 23 Nuclear reactor: writes index.html (dark) and light.html (--light) from the plain-script modules beside it.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { buildHouse, row, btn, sl, big, note, runTab } from "../../mk2/house.mjs";
const W = 960, H = 600, REF = 86; // REF metres across the stage at zoom 1
const o = (k2, v, t, on) => btn('data-act="set" data-o="' + k2 + ":" + v + '"', t, !!on), p = (id, t) => btn('data-act="preset" data-p="' + id + '"', t);
const tabs = [
  { id: "night", label: "Night", html: big('data-act="preset" data-p="real"', "26 April 1986, 01:23", "The real night, played through on its own")
    + row("Go", btn('class="go" data-act="go"', "Start the test") + btn('class="danger" data-act="az5"', "AZ-5: rods in"))
    + row("Try", p("rods", "Better rods") + p("nobutton", "Don't press it") + p("planned", "As planned") + p("core", "Better core") + p("full", "Full power") + p("pwr", "The other kind"))
    + note("AZ-5 was the button that sent every rod in to shut the reactor down.") },
  { id: "fix", label: "Fixes", html: row("Reactor", o("kind", "rbmk", "RBMK, 1986", true) + o("kind", "pwr", "PWR")) + row("Start from", o("plan", "night", "The real day before", true) + o("plan", "planned", "The plan") + o("plan", "full", "Full power"))
    + row("Rods", o("rods", "1986", "1986", true) + o("rods", "after", "Redesigned")) + row("Core", o("core", "1986", "1986", true) + o("core", "after", "After 1986")) + row("Extra", o("fast", "true", "24 fast rods") + o("fast", "false", "None", true))
    + row("Trips", o("safety", "true", "Automatic") + o("safety", "false", "Off", true)) + row("01:23:40", o("button", "true", "Press AZ-5", true) + o("button", "false", "Leave it")) + note("These are the changes made to every RBMK afterwards. Each one starts the night again.") },
  { id: "drive", label: "Drive", html: sl("power", "Hold at", 60, 3520, 10, 200, "200 MW", "Power the regulator holds, megawatts of heat") + row("Regulator", btn('data-act="hold"', "Holding", true)) + sl("rods", "Rods in", 0, 187, 1, 15, "15 of 187", "Rods in the core")
    + row("Break it", btn('class="danger" data-act="pumps"', "Trip every pump") + btn('class="danger" data-act="cool" hidden', "No cooling at all") + btn('class="danger" data-act="az5"', "AZ-5: rods in")) + note("Move the rods yourself and the regulator lets go. Rods travel two at a time.") },
  runTab([1, 5, 20], "Keys: Space starts the test, R resets, comma and full stop change the speed. It drops back to ×1 whenever something happens."),
];
buildHouse(k, {
  here: dirname(fileURLToPath(import.meta.url)), slug: "reactor", fig: "Fig 23", title: "Nuclear reactor", hint: "Start the test", W, H, P: { origin: [W / 2, H * 0.6], scale: W / REF / Math.sqrt(1.6), azimuth: 45, elevation: 26 },
  modules: ["core.js", "night.js", "scene.js", "page.js"], tabs,
  label: "Unit 4 of the Chernobyl power station cut open at night: a cylinder of graphite 12 metres across in a concrete vault, glowing as hard as its neutrons are working, with control rods hanging in it and Gertie the cow standing on the lid. A panel shows the core from bottom to top.",
  keysHelp: "Nuclear reactor: drag to turn it. Space starts the test, R resets.",
  caption: "In the early hours of 26 April 1986 the crew of Chernobyl's Unit 4 finished a test, or tried to, and pressed the button that shuts the reactor down. Seconds later it was gone. This runs that night through a model of the core, from the bottom to the top: neutrons, xenon, steam, and where every rod is. Nothing in it is told to blow up. Press 26 April 1986 to watch it, then change one thing at a time and see which one saves it.",
  real: "the layout of the core (7 m high, 187 rods from the top, a 4.5 m graphite displacer under each with 1.25 m of water either side of it, 18 seconds to go in); the power history from 01:06 on 25 April; the four pumps running down on the turbine; one-group neutron diffusion with six groups of delayed neutrons; iodine and xenon decay; steam and water at 69 bar; +4.7 dollars for boiling all the water away before the accident and under a dollar after it; the changes made since (new rods, extra absorbers and richer fuel, 24 fast rods, 12 second insertion). Fuel is taken to shatter at 963 J/g (230 cal/g). Sources are in the README. Fitted, so that the model's rod margin follows the recorded 13, 26 and 8 rods and its power passes 530 MW about three seconds after the button: how far neutrons wander, how much the xenon and the water under the rods soak up, the fuel's own reactivity, how close to boiling the water came in. What happens after that, and in every what-if, is what comes out.",
  made: "one dimension, so no left or right and no hot corner; a hottest pellet at twice the average of its slice; 24 bottom rods left out; the steam's slip and the fuel's dry-out; that nothing breaks until the fuel does. The recorded signs of burst channels came nine seconds after the button; the model's fuel goes a couple of seconds sooner. The PWR is the same sums with round numbers for a big modern plant, and its meltdown is a heat balance. What follows the burst (the lid, the fire, the pieces) is drawn, not solved. Gertie on the lid, her canopy and her hat: Supercow. The one made-up joke. No people are shown.",
});
