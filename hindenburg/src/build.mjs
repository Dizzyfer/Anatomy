import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 1200, H = 720;

// ---- the gases. Densities are worked out here, as ideal gases at 15 °C and 101.325 kPa (dry air: 28.965 g/mol) ----
// Flammable ranges, autoignition temperatures and groups: NSW TestSafe gas table (from IEC 60079-20-1) where it lists the gas.
// Burning velocities (the fastest a flat flame runs through the best mix, in still air at room temperature): hydrogen 2.91,
// methane 0.37, ammonia 0.07 m/s (Yasiry et al., Int J Hydrogen Energy 58, 2024, Table 1). Propane 0.46 m/s is the
// commonly quoted figure; we did not check it against a primary source.
const RU = 8.314462, TK = 288.15, PA = 101325;
const rhoOf = (M) => (PA * M) / 1000 / (RU * TK);
const GASES = [
  { id: "h2", name: "Hydrogen", short: "H₂", M: 2.016, col: "#a9d8ff", flam: { lfl: 4, ufl: 77, ait: 560, grp: "IIC", su: 2.91 } },
  { id: "he", name: "Helium", short: "He", M: 4.003, col: "#ffe6a0", flam: null },
  { id: "ch4", name: "Natural gas", short: "CH₄", M: 16.04, col: "#b9f0c9", flam: { lfl: 4.4, ufl: 17, ait: 600, grp: "IIA", su: 0.37 } },
  { id: "nh3", name: "Ammonia", short: "NH₃", M: 17.03, col: "#e3c8ff", flam: { lfl: 15, ufl: 28, ait: 650, grp: "IIA", su: 0.07 } },
  { id: "ne", name: "Neon", short: "Ne", M: 20.18, col: "#ffb3a6", flam: null },
  { id: "c3h8", name: "Propane", short: "C₃H₈", M: 44.1, col: "#ffd0e4", flam: { lfl: 1.7, ufl: 10.9, ait: 450, grp: "IIA", su: 0.46 } },
  { id: "co2", name: "Carbon dioxide", short: "CO₂", M: 44.01, col: "#d7dde3", flam: null },
  { id: "sf6", name: "SF₆", short: "SF₆", M: 146.06, col: "#c6f2ee", flam: null },
  { id: "vac", name: "Vacuum", short: "vacuum", M: 0, col: "#000000", flam: null },
];
for (const g of GASES) g.rho = +rhoOf(g.M).toFixed(4);
const RHO_AIR = +rhoOf(28.965).toFixed(4);

const TXT = {
  start: "Lakehurst, New Jersey, 6 May 1937, just before 7:25 in the evening. The Hindenburg has dropped her landing ropes about 60 m above the field, and Gertie is on the nose. Pick a gas, or press Spark.",
  g_h2: "Hydrogen, what she flew on. Every cubic metre lifts about 1.14 kg, so her 200,000 m³ of cells, 95% full, lift #LIFT t. She and everything in her weigh #MASS t. She floats.",
  g_he: "Helium, the gas she was designed for, until the United States would not lift its export ban. It lifts 7% less than hydrogen: #LIFT t against #MASS t. She is #NET t too heavy, and down she comes.",
  g_ch4: "Natural gas. Lighter than air, so she should float? Each cubic metre lifts less than half what hydrogen does: #LIFT t against #MASS t. Down she comes.",
  g_nh3: "Ammonia. Lighter than air, and it lifts a bit less than natural gas: #LIFT t against #MASS t. It stinks, and it is hard to light: it needs 15% in the air before it will burn at all.",
  g_ne: "Neon. Lighter than air, just: a third of hydrogen's lift. #LIFT t against #MASS t.",
  g_c3h8: "Propane. Heavier than air, so every cubic metre pulls down: the gas alone adds #HEAVY t to a ship that already weighs #MASS t.",
  g_co2: "Carbon dioxide. Heavier than air: #HEAVY t of it, on top of the ship. At least it does not burn.",
  g_sf6: "Sulphur hexafluoride, five times as dense as air. It is the gas that quenches arcs in switchgear. Here it adds #HEAVY t, and comes down like an anvil.",
  g_vac: "Nothing at all. A vacuum lifts the most of anything, 1.225 kg a cubic metre. It also lets the air outside lean on every square metre of her with ten tonnes. The frame was built to hold gas in, not to hold the sky out.",
  implode: "The frame folds. Whatever lift she had goes with it.",
  falling: "She is #NET t heavy and falling.",
  sinking: "#NET t heavy. She settles towards the field, heading for about #V m/s.",
  jump: "Gertie steps off the nose.",
  chute: "One canopy, 2.4 m across, with her face on it. To land 680 kg at a gentle 6 m/s she needs about #NEED m² of canopy. This one is #A. She is heading for #VD m/s. The hat did not make it.",
  landed: "Gertie is down at #V m/s, about #K km/h. The field has a new hole in it. Hat flattened. Cow fine.",
  impact: "The hull hits the field at #V m/s and folds.",
  touch: "The hull touches the field at #V m/s. She stays where she is put.",
  inert: "Spark. Nothing. #GAS does not burn.",
  inertVac: "Spark. There is nothing in there to burn.",
  burnH2: "Fire on top of the ship, just ahead of the upper fin, over cells 4 and 5: where most witnesses first saw it.",
  burnCH4: "Fire. Natural gas burns about eight times slower than hydrogen. It still burns.",
  burnNH3: "Ammonia barely wants to know. Its flame crawls at 7 cm/s, about forty times slower than hydrogen.",
  burnC3H8: "Propane is heavier than air: it pours out of the burst cells and lies on the field. A spark finds it.",
  pool: "The propane is pouring out of the burst cells and lying on the field, filling every hollow. That is why an LPG leak is a hazard at ground level and below it.",
  flash: "The cloud lights. A flash fire runs across everywhere the mix is between 1.7% and 10.9%.",
  tail: "The stern has lost its gas. The tail drops and the nose rears up.",
  jet: "Flame bursts out of the nose. Gertie stays put.",
  hat: "There goes the hat.",
  bow: "#T s from the first flame to the bow on the ground. The newsreels timed the real one at 32 to 37 seconds.",
  walk: "Dame Gertrude Brisket-Kilolitre III walks out of the wreck. No hat. Not a scratch.",
  rides: "Gertie rides it in.",
  real: "6 May 1937, 7:25 pm. Hydrogen, as she flew. Watch the top of the ship, just ahead of the upper fin.",
  realEnd: "Thirty-six people died: thirteen passengers, twenty-two crew and one man on the ground. Sixty-two of the ninety-seven on board survived.",
  slow: "Slow motion: a quarter speed.", fast: "Back to real time.", ff: "Four times real time. She takes a while to get going: 217 t, pushed by about 100 kN of thrust from a standstill.",
  high: "Starting at #H m. She usually cruised at about 200 m, lower to stay under the cloud.",
  eng: "Four 900 hp diesels on 6 m propellers. Flat out the sums give her about #V km/h, which takes a couple of minutes to reach. The real ship did 122 to 135. The engines hang low, so their push lifts her nose: the elevator man has to hold it down.",
  astern: "Engines astern. They were reversible, and on the night they were run backwards to stop her at the mast.",
  munk: "She wants to turn broadside. Any long body at an angle to the air gets turned further across it (Munk's moment): the fins are all that hold her straight.",
  ballast: "Water out of the tanks at frame 77: 500 kg, as on the night. #LEFT kg left of the 21,900 she landed with.",
  noBallast: "No water left to drop.",
  valve: "Valves open: gas out of the top of every cell. #T t of lift gone so far.",
  valveShut: "Valves shut. #T t of lift let out.",
  gust: "A gust from astern: 12 m/s along her (ours, for size). She is a sail 245 m long.",
  down: "A downdraught out of a storm cloud: 15 m/s straight down (ours, for size). On her side, 41 m tall and 245 m long, that pushes down with about #F t.",
  bolt: "Lightning, onto the top of her.",
  boltBurn: "Lightning, onto the top of her, and #GAS to light.",
  boltInert: "Lightning, onto the top of her. #GAS does not burn, so she keeps flying. The real one was probably lit by a static spark, not lightning.",
  hole: "A hole #D m across in cell #N. #GAS is leaving it at #Q m³ a second, pushed out by the gas being lighter than air.",
  holeLow: "A hole #D m across in cell #N. #GAS is heavier than air, so it pours out of holes low down. This one leaks #Q m³ a second.",
  holeNone: "A hole #D m across in cell #N. Nothing comes out of it: the gas sits above it, and air just gets in.",
  holeVac: "A hole in a vacuum. That went about as you would expect.",
  mast: "Onto the mooring mast. It goes through the cover and into cell #N.",
  mastCup: "Hardly any gas comes out: hydrogen is lighter than air, so a bag torn from underneath holds it like an upturned cup.",
  carOff: "An engine car tears off and tumbles.",
  ctlOff: "The control car is torn off.",
  finsOff: "The side fins snap off.",
  tele: "Nose first: the bow concertinas. #L m of her folded up.",
  broke: "Her back breaks.",
  tapHint: "Tap her: #W.",
};

// ---- the stage: metres, with the field at z = 0. The ship's nose points at the mooring mast, towards -x ----
const SCENE = { x0: -5000, x1: 3500, y0: -230, y1: 500, nx0: -150, nx1: 330, ny0: -200, ny1: 150 };
const P = k.fitProjection([[-60, -20, 0], [275, 20, 0], [-60, 30, 0], [275, -30, 0], [-60, 0, 118], [275, 0, 118], [60, 0, 135]], W, H, { pad: 6, azimuth: 101, elevation: 9 });
const DATA = { W, H, P, GASES, RHO_AIR, TXT, SCENE };
const LIVE = `
${engineScript()}
const D = __DATA__;
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const storyEl = document.querySelector("#shot");
const cardEl = document.querySelector("#card");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [90, 0, 40], plate: null, shadowBox: [-160, -150, -2, 330, 150, 150], ao: 0.7, ink: 0.35, bloom: 1.25 });
const { box, cyl, prism, circle, lathe, tube, sphere, loft, roundPoly, rrect, tris } = E;
E.bindTools(stage);
const xbtn = stage.querySelector('[data-mk="xray"]');
const setX = (on) => { E.setXray(on); if (xbtn) xbtn.setAttribute("aria-pressed", String(on)); };
const sceneG = stage.querySelector('[data-part="scene"]');
const shakeEls = [stage.querySelector(".mk-gl"), stage.querySelector(".mk-over")];
const setShake = (x, y) => { const t = x || y ? "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)" : ""; for (const e of shakeEls) if (e.style.transform !== t) e.style.transform = t; };
const mixHex = (a, b, t) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * clamp(t, 0, 1)).toString(16).padStart(2, "0")).join(""); };
// a seeded random source, so a run looks the same every time it is played
let seed = 1937;
const rn = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const h01 = (i, j) => { const v = hash(i, j); return v - Math.floor(v); };      // the same, folded into 0 to 1
const hash = (i, j) => { let h = (i * 374761393 + j * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return (h ^ (h >>> 16)) / 4294967296; };
// 3x4 matrices: [r00 r01 r02 r10 r11 r12 r20 r21 r22 tx ty tz]
const mApply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]];
const mMul = (a, b) => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  a[0] * b[9] + a[1] * b[10] + a[2] * b[11] + a[9], a[3] * b[9] + a[4] * b[10] + a[5] * b[11] + a[10], a[6] * b[9] + a[7] * b[10] + a[8] * b[11] + a[11]];
const mT = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
const mS = (k) => [k, 0, 0, 0, k, 0, 0, 0, k, 0, 0, 0];
const mRy = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c, 0, 0, 0]; };      // turns x towards -z for a > 0
const mRz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0]; };
const mRx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0]; };
const G = 9.81, RHO_AIR = D.RHO_AIR;
const GAS = Object.fromEntries(D.GASES.map((g) => [g.id, g]));
const fmt = (v, d) => (d ? v.toFixed(d) : Math.round(v).toLocaleString("en-AU"));
const fill = (t, o) => { for (const k in o) t = t.split("#" + k).join(o[k]); return t; };
const D_AFRICA = [[[16.45,-28.62],[14.97,-26.32],[14.46,-22.45],[11.78,-18],[11.75,-15.83],[12.55,-13.44],[13.69,-12.12],[13.85,-11.05],[13,-9.05],[13.38,-8.37],[12.28,-6.12],[13.07,-5.87],[12.24,-5.81],[11.78,-4.57],[9.62,-2.37],[8.7,-0.59],[9.3,-0.35],[9.35,0.34],[10,0.2],[9.33,0.55],[9.95,3.08],[9.69,4.06],[9,4.09],[8.25,4.92],[8.29,4.56],[7.08,4.72],[6.92,4.39],[6.77,4.72],[6.86,4.37],[6.08,4.29],[5.49,4.84],[5.46,5.61],[3.72,6.6],[1.31,6.15],[-2,4.76],[-3.15,5.35],[-4.36,5.3],[-7.66,4.37],[-12.49,7.39],[-13.69,9.93],[-15.39,11.22],[-15.07,11.6],[-15.5,11.78],[-15.08,11.97],[-15.94,11.79],[-16.79,12.47],[-16.44,12.61],[-16.77,12.63],[-16.75,13.43],[-15.43,13.47],[-16.44,13.35],[-16.62,14.04],[-17.53,14.75],[-16.57,15.73],[-16.03,17.89],[-16.52,19.36],[-16.21,20.23],[-16.88,21.09],[-17.1,20.86],[-16.93,21.9],[-15.9,23.84],[-14.91,24.72],[-14.41,26.25],[-13.58,26.74],[-12.95,27.91],[-11.55,28.31],[-10.2,29.38],[-9.67,30.11],[-9.81,31.42],[-9.25,32.57],[-6.9,33.97],[-5.92,35.79],[-5.28,35.9],[-4.63,35.21],[-1.91,35.09],[1.26,36.52],[3.78,36.9],[5.29,36.65],[6.49,37.09],[7.91,36.86],[9.69,37.34],[10.41,36.73],[11.13,36.87],[10.49,36.26],[11.12,35.24],[10.06,34.21],[10.31,33.73],[12.28,32.86],[15.18,32.39],[15.71,31.43],[18.94,30.29],[20.01,30.8],[20.12,32.22],[21.63,32.94],[24.88,31.98],[25.23,31.53],[29.07,30.83],[31.08,31.6],[31.89,31.54],[32.1,31.09],[34.2,31.32],[34.9,29.48],[34.22,27.76],[33.25,28.57],[32.56,29.97],[32.4,29.53],[35.78,23.94],[35.7,22.95],[36.83,22.1],[37.47,18.82],[38.57,18.07],[39.5,15.53],[41.18,14.62],[43.3,12.46],[43.34,12.03],[42.54,11.51],[43.16,11.57],[44.28,10.47],[44.94,10.44],[51.26,11.83],[51.03,10.44],[51.39,10.39],[50.93,10.34],[50.82,9.43],[47.98,4.5],[40.22,-2.69],[39.23,-4.67],[38.8,-6.07],[39.54,-7.02],[39.3,-8.44],[39.72,-10],[40.61,-10.66],[40.43,-12.94],[40.83,-14.79],[39.84,-16.44],[37.51,-17.57],[36.41,-18.77],[34.65,-19.7],[35.54,-22.3],[35.49,-24.07],[32.79,-25.64],[32.54,-28.2],[30.29,-30.97],[26.61,-33.71],[24.83,-34.17],[22.55,-34.01],[19.64,-34.75],[18.35,-34.19],[17.85,-32.83],[18.33,-32.5],[18.21,-31.74]],[[49.54,-12.43],[50.41,-15.63],[50.19,-15.96],[49.66,-15.52],[49.36,-18.34],[47.18,-24.79],[45.11,-25.54],[44.03,-25],[43.26,-22.38],[44.4,-19.92],[43.98,-17.39],[44.48,-16.22],[46.4,-15.93],[47.35,-14.77],[47.97,-14.67],[47.94,-13.66],[48.8,-13.27],[49.21,-12.08]]];
const D_AUSTRALIA = [[[143.18,-11.96],[143.75,-14.35],[144.47,-14.23],[145.29,-14.94],[145.43,-16.41],[145.91,-16.91],[146.03,-18.27],[146.38,-18.98],[148.76,-20.29],[148.88,-20.48],[148.68,-20.58],[149.21,-21.12],[149.71,-22.44],[149.98,-22.55],[150.08,-22.16],[150.54,-22.56],[150.67,-22.42],[150.84,-23.46],[151.83,-24.12],[153.17,-25.96],[153.12,-27.19],[153.62,-28.67],[152.95,-31.43],[152.47,-32.44],[151.29,-33.58],[150.8,-35.01],[150.2,-35.83],[149.93,-37.53],[147.88,-37.93],[146.86,-38.66],[146.22,-38.73],[146.47,-38.84],[146.4,-39.15],[145.4,-38.54],[145.48,-38.24],[144.96,-38.5],[144.72,-38.34],[145.12,-38.09],[144.89,-37.9],[143.54,-38.82],[142.46,-38.39],[141.43,-38.36],[140.39,-37.9],[139.78,-37.25],[139.73,-36.37],[138.97,-35.58],[139.29,-35.61],[139.28,-35.38],[138.19,-35.61],[138.51,-35.02],[138.09,-34.17],[137.69,-35.14],[136.88,-35.24],[137.02,-34.92],[137.39,-34.91],[137.49,-34.16],[137.93,-33.58],[137.78,-32.58],[137.24,-33.63],[136.43,-34.03],[135.89,-34.66],[135.97,-34.98],[135.65,-34.94],[135.12,-34.59],[135.45,-34.58],[135.22,-33.96],[134.72,-33.26],[134.3,-33.17],[134.23,-32.55],[131.14,-31.5],[128.95,-31.7],[127.32,-32.26],[125.92,-32.3],[124.24,-33.01],[123.51,-33.92],[119.85,-33.97],[117.86,-35.05],[116.52,-34.99],[115.01,-34.26],[114.99,-33.51],[115.36,-33.64],[115.68,-33.19],[115.7,-31.7],[115.08,-30.56],[114.86,-29.14],[114.17,-28.08],[114.03,-27.35],[113.18,-26.18],[113.36,-26.08],[113.58,-26.56],[113.83,-26.5],[113.45,-25.6],[113.72,-26.13],[114.22,-26.29],[114.21,-25.85],[113.42,-24.44],[114.02,-21.88],[114.14,-22.48],[114.71,-21.82],[116.71,-20.65],[117.41,-20.72],[119.11,-19.99],[121,-19.6],[122.35,-18.11],[122.14,-17.43],[122.33,-17.06],[122.97,-16.44],[123.56,-17.52],[123.59,-17.03],[123.83,-17.12],[123.88,-16.92],[123.49,-16.49],[123.61,-16.22],[124.77,-16.4],[124.4,-16.3],[124.65,-15.87],[124.38,-15.76],[124.44,-15.49],[124.69,-15.27],[125.06,-15.44],[124.84,-15.16],[125.36,-15.12],[125.18,-14.72],[125.63,-14.26],[125.66,-14.53],[126.02,-14.5],[126.05,-13.98],[126.57,-14.16],[126.9,-13.74],[127.46,-14.03],[128.18,-14.71],[128.07,-15.33],[128.58,-14.77],[129.64,-15.14],[129.64,-14.85],[129.85,-14.83],[129.38,-14.39],[130.62,-12.43],[130.87,-12.56],[131.29,-12.07],[131.44,-12.28],[132.71,-12.12],[132.67,-11.65],[132.07,-11.47],[131.82,-11.3],[131.96,-11.18],[135.03,-12.19],[135.92,-11.83],[135.71,-12.21],[135.94,-12.15],[136.08,-12.42],[136.54,-11.96],[136.95,-12.35],[136.46,-13.23],[135.93,-13.3],[135.95,-13.93],[135.45,-14.92],[138.25,-16.72],[139.01,-16.9],[139.25,-17.33],[140.04,-17.7],[140.51,-17.63],[140.83,-17.41],[141.41,-16.07],[141.63,-15.06],[141.47,-13.8],[141.61,-12.94],[141.92,-12.8],[141.69,-12.35],[141.96,-12.05],[142.17,-10.95],[142.61,-10.75],[142.87,-11.82]],[[145.04,-40.79],[146.32,-41.16],[148.22,-40.85],[148.34,-42.22],[148.22,-41.97],[148.02,-42.26],[147.98,-43.16],[147.3,-42.79],[146.87,-43.61],[146.04,-43.55],[146.21,-43.32],[145.49,-42.93],[145.2,-42.23],[145.52,-42.35],[144.77,-41.39],[144.72,-40.67]]];

// ===================== Gertie: Dame Gertrude Brisket-Kilolitre III, Chief Safety Officer, GBKL =====================
// One model, the same in every figure, and built out of blocks. Everything is in metres in her own frame: x towards her nose,
// z up, and (the stage being left-handed) +y is her RIGHT side. The origin is on the ground between her four feet.
const GERTIE = {
  MASS: 680, WITHERS: 1.47,            // a mature Holstein: about 1,500 lb and 58 in at the shoulder (Oklahoma State University, Breeds of Livestock)
  LENGTH: 2.4,                         // nose to rump on this model: an estimate, not a measured Holstein
  HAT_MASS: 0.4,
};
const G_COL = { white: "#f3f0e8", black: "#1d1c20", pink: "#eea0aa", udder: "#f2b3b6", hoof: "#2b2622", hat: "#f8f8f3", vest: "#ff6a12", strip: "#e6ecef", tag: "#ffd31c", ink: "#16161a", eye: "#f6f4ee", lid: "#5a5563", mouth: "#9c5560", nostril: "#5a2e36" };
// her blocks when she is standing: [x0, x1, y0, y1, z0, z1]. Her back is the 1.47 m; the rest is drawn to suit
const G_B = { body: [-0.93, 0.76, -0.36, 0.36, 0.67, 1.47], head: [0.71, 1.27, -0.25, 0.25, 1.17, 1.72], snout: [1.22, 1.47, -0.19, 0.19, 1.19, 1.49], legX: [-0.7, 0.6], legY: 0.22, legW: 0.095 };
const G_POSE = {
  stand: { dz: 0, splay: 0, head: [0, 0] },
  brace: { dz: -0.05, splay: 0.26, head: [0.05, -0.14] },      // feet planted wide, head down
  lie: { dz: -0.67, splay: 0, head: [0, 0], lie: true },       // belly on the ground, front legs out ahead like a sphinx
  ball: { ball: true, R: 0.5455, zc: 0.5455 + 0.07 },
  walk: { dz: 0, splay: 0, head: [0, 0], noLegs: true },             // standing, with her legs left off so that they can be drawn swinging          // the spherical cow: 680 kg at the density of water is a ball 1.09 m across
};
const gSgnPow = (c, e) => (c < 0 ? -Math.pow(-c, e) : Math.pow(c, e));
const gMix = (a, b, t) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, "0")).join(""); };
const gSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], gAdd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const gCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const gNorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
// a mesh from a grid of points fn(i, j): smooth normals from the neighbours, turned to face away from the middle of each row
function gGrid(nu, nv, fn, wrap, mid) {
  const P = [], N = [], I = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) P.push(fn(i, j));
  const at = (i, j) => P[Math.min(nu - 1, Math.max(0, i)) * nv + (wrap ? (j + nv) % nv : Math.min(nv - 1, Math.max(0, j)))];
  for (let i = 0; i < nu; i++) { const c = mid ? mid(i) : null; for (let j = 0; j < nv; j++) { if (!c) { N.push(gNorm(gCross(gSub(at(i + 1, j), at(i - 1, j)), gSub(at(i, j + 1), at(i, j - 1))))); continue; } const cr = gCross(gSub(at(i + 1, j), at(i - 1, j)), gSub(at(i, j + 1), at(i, j - 1))); let n = gNorm(cr); const p = P[i * nv + j], d = gSub(p, c); if (Math.hypot(d[0], d[1], d[2]) < 1e-6) n = gNorm(gSub(c, mid(i === 0 ? 1 : i - 1))); else if (Math.hypot(cr[0], cr[1], cr[2]) < 1e-12) n = gNorm(d); else if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = [-n[0], -n[1], -n[2]]; N.push(n); } }
  const jn = wrap ? nv : nv - 1;
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < jn; j++) { const a = i * nv + j, b = i * nv + ((j + 1) % nv), c = (i + 1) * nv + ((j + 1) % nv), d = (i + 1) * nv + j; I.push(a, b, c, a, c, d); }
  return { P, N, I };
}
// a limb: rings round a bent line, closed at both ends
function gLimb(pts, rad, seg) {
  const m = pts.length, F = []; let t0 = gNorm(gSub(pts[1], pts[0])), nn = Math.abs(t0[2]) < 0.9 ? gNorm(gCross(t0, [0, 0, 1])) : gNorm(gCross(t0, [1, 0, 0]));
  for (let i = 0; i < m; i++) { const t = gNorm(gSub(pts[Math.min(m - 1, i + 1)], pts[Math.max(0, i - 1)])), d = nn[0] * t[0] + nn[1] * t[1] + nn[2] * t[2]; nn = gNorm([nn[0] - t[0] * d, nn[1] - t[1] * d, nn[2] - t[2] * d]); F.push([nn, gCross(t, nn)]); }
  return gGrid(m + 2, seg, (i, j) => { const k = Math.min(m - 1, Math.max(0, i - 1)), r = i === 0 || i === m + 1 ? 0 : rad[k], a = (j / seg) * Math.PI * 2, f = F[k]; return gAdd(gAdd(pts[k], f[0], Math.cos(a) * r), f[1], Math.sin(a) * r); }, true, (i) => pts[Math.min(m - 1, Math.max(0, i - 1))]);
}
// ear clipping, then keep halving any edge longer than lmax so that the patch can follow a curved hide
function gPatchTris(poly, lmax) {
  const n = poly.length, cz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0, idx = poly.map((_, i) => i), tris = []; let guard = n * n;
  while (idx.length > 3 && guard-- > 0) {
    let found = false;
    for (let k = 0; k < idx.length; k++) {
      const m = idx.length, ia = idx[(k + m - 1) % m], ib = idx[k], ic = idx[(k + 1) % m], a = poly[ia], b = poly[ib], c = poly[ic], z = cz(a, b, c);
      if (ccw ? z <= 1e-12 : z >= -1e-12) continue;
      let inside = false;
      for (let j = 0; j < m && !inside; j++) { const q = idx[j]; if (q === ia || q === ib || q === ic) continue; const p = poly[q], d1 = cz(a, b, p), d2 = cz(b, c, p), d3 = cz(c, a, p); if (ccw ? d1 >= 0 && d2 >= 0 && d3 >= 0 : d1 <= 0 && d2 <= 0 && d3 <= 0) inside = true; }
      if (inside) continue;
      tris.push([a, b, c]); idx.splice(k, 1); found = true; break;
    }
    if (!found) { tris.push([poly[idx[0]], poly[idx[1]], poly[idx[2]]]); idx.splice(1, 1); }
  }
  if (idx.length === 3) tris.push([poly[idx[0]], poly[idx[1]], poly[idx[2]]]);
  const out = [], l2 = lmax * lmax, d2 = (a, b) => (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]);
  while (tris.length) { const t = tris.pop(), e = [d2(t[0], t[1]), d2(t[1], t[2]), d2(t[2], t[0])], k = e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2; if (e[k] <= l2) { out.push(t); continue; } const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; tris.push([a, mid, c], [mid, b, c]); }
  return out;
}
// flat 2D triangles laid on a surface: map(u, v) gives [point, normal]
function gDecal(tris, map, off) {
  const P = [], N = [], I = [];
  for (const t of tris) for (const q of t) { const r = map(q[0], q[1]); I.push(P.length); P.push(gAdd(r[0], r[1], off)); N.push(r[1]); }
  return { P, N, I };
}
const gJoin = (gs) => { const P = [], N = [], I = []; for (const g of gs) { const b = P.length; for (const p of g.P) P.push(p); for (const n of g.N) N.push(n); for (const i of g.I) I.push(i + b); } return { P, N, I }; };
// a block with its edges planed off, as a mesh. bv = how much is planed off; d = the longest any cell of a face may be (the
// pressure paint is done corner by corner, so a big face wants cutting up); m = lean: y moves by m for every metre above z0
function gBlock(x0, x1, y0, y1, z0, z1, bv, d, m) {
  const lo = [x0, y0, z0], hi = [x1, y1, z1], P = [], N = [], I = [];
  bv = Math.min(bv || 0, (x1 - x0) * 0.45, (y1 - y0) * 0.45, (z1 - z0) * 0.45); d = d || 99; m = m || 0;
  const put = (p, n) => { P.push(m ? [p[0], p[1] + m * (p[2] - z0), p[2]] : p); N.push(m ? gNorm([n[0], n[1], n[2] - m * n[1]]) : n); };
  const grid = (f, nu, nv, n) => { const b = P.length; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) put(f(i / nu, j / nv), n); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j; I.push(a, a + nv + 1, a + nv + 2, a, a + nv + 2, a + 1); } };
  const cells = (k) => Math.max(1, Math.ceil((hi[k] - lo[k] - 2 * bv) / d)), along = (k, f) => lo[k] + bv + (hi[k] - lo[k] - 2 * bv) * f;
  for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const s of [-1, 1]) { const n = [0, 0, 0]; n[a] = s; grid((fu, fv) => { const p = [0, 0, 0]; p[a] = s > 0 ? hi[a] : lo[a]; p[u] = along(u, fu); p[v] = along(v, fv); return p; }, cells(u), cells(v), n); } }
  if (bv > 0) {
    for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const su of [-1, 1]) for (const sv of [-1, 1]) { const n = [0, 0, 0]; n[u] = su * Math.SQRT1_2; n[v] = sv * Math.SQRT1_2; grid((fa, f) => { const p = [0, 0, 0]; p[a] = along(a, fa); p[u] = (su > 0 ? hi[u] : lo[u]) - (f > 0.5 ? su * bv : 0); p[v] = (sv > 0 ? hi[v] : lo[v]) - (f > 0.5 ? 0 : sv * bv); return p; }, cells(a), 1, n); } }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const s = [sx, sy, sz], n = gNorm(s), b = P.length; for (let k = 0; k < 3; k++) { const p = [0, 0, 0]; for (let q = 0; q < 3; q++) p[q] = (s[q] > 0 ? hi[q] : lo[q]) - (q === k ? 0 : s[q] * bv); put(p, n); } I.push(b, b + 1, b + 2); }
  }
  return { P, N, I };
}
// a square rope through a row of points (her tail), flat sided, kept the same way up all the way along
function gSquareTube(pts, hw) {
  const n = pts.length, F = [], P = [], N = [], I = []; let n1 = [1, 0, 0];
  for (let i = 0; i < n; i++) { const t = gNorm(gSub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)])), c = gCross([0, 1, 0], t); if (Math.hypot(c[0], c[1], c[2]) > 0.2) n1 = gNorm(c); else { const d = n1[0] * t[0] + n1[1] * t[1] + n1[2] * t[2]; n1 = gNorm([n1[0] - t[0] * d, n1[1] - t[1] * d, n1[2] - t[2] * d]); } F.push([n1, gCross(t, n1), t]); }
  const corner = (i, a, b) => gAdd(gAdd(pts[i], F[i][0], a * hw[i]), F[i][1], b * hw[i]), quad = (a, b, c, d, na, nb) => { const k = P.length; P.push(a, b, c, d); N.push(na, na, nb, nb); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const S4 = [[1, 0, [1, -1], [1, 1]], [0, 1, [1, 1], [-1, 1]], [-1, 0, [-1, 1], [-1, -1]], [0, -1, [-1, -1], [1, -1]]];
  for (let i = 0; i < n - 1; i++) for (const s of S4) { const nn = (k) => (s[0] ? [F[k][0][0] * s[0], F[k][0][1] * s[0], F[k][0][2] * s[0]] : [F[k][1][0] * s[1], F[k][1][1] * s[1], F[k][1][2] * s[1]]); quad(corner(i, s[2][0], s[2][1]), corner(i, s[3][0], s[3][1]), corner(i + 1, s[3][0], s[3][1]), corner(i + 1, s[2][0], s[2][1]), nn(i), nn(i + 1)); }
  for (const e of [0, n - 1]) { const t = F[e][2], nn = e ? t : [-t[0], -t[1], -t[2]]; quad(corner(e, 1, -1), corner(e, 1, 1), corner(e, -1, 1), corner(e, -1, -1), nn, nn); }
  return { P, N, I };
}
// a coastline as pixels: rings of [u, v] become squares px on a side. A square counts if most of it is land
function gPixels(rings, px) {
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const r of rings) for (const q of r) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); }
  u0 = Math.floor(u0 / px) * px; v0 = Math.floor(v0 / px) * px; const nu = Math.ceil((u1 - u0) / px), nv = Math.ceil((v1 - v0) / px), cells = new Uint8Array(nu * nv);
  const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { let hits = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const x = u0 + (i + (a + 0.5) / 3) * px, y = v0 + (j + (b + 0.5) / 3) * px; for (const r of rings) if (inside(r, x, y)) { hits++; break; } } if (hits >= 5) cells[j * nu + i] = 1; }
  const on = (i, j) => i >= 0 && j >= 0 && i < nu && j < nv && cells[j * nu + i] === 1;
  // the square nearest a place that has land on all four sides (for the towns: Perth is on the coast, and a white square on the edge would read as a bay)
  const near = (u, v) => { const ci = Math.floor((u - u0) / px), cj = Math.floor((v - v0) / px); let best = null, bd = 1e9; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (on(i, j) && on(i - 1, j) && on(i + 1, j) && on(i, j - 1) && on(i, j + 1)) { const d = (i - ci) * (i - ci) + (j - cj) * (j - cj); if (d < bd) { bd = d; best = [i, j]; } } return best; };
  return { px, u0, v0, nu, nv, on, near };
}
// those pixels as flat 2D triangles, in strips no more than cut squares long
function gPixelTris(px, cut) {
  const out = [], w = px.px;
  for (let j = 0; j < px.nv; j++) { let i = 0; while (i < px.nu) { if (!px.on(i, j)) { i++; continue; } let e = i; while (e < px.nu && px.on(e, j) && e - i < cut) e++; const a = px.u0 + i * w, b = px.u0 + e * w, c = px.v0 + j * w, d = c + w; out.push([[a, c], [b, c], [b, d]], [[a, c], [b, d], [a, d]]); i = e; } }
  return out;
}
// and as a raised slab on a flat face: at(u, v) is the point on the face, n the way out, eu and ev the ways u and v run, t how proud
function gPixelSlab(px, at, n, eu, ev, t, cut) {
  const P = [], N = [], I = [], w = px.px, neg = (q) => [-q[0], -q[1], -q[2]], top = (u, v) => gAdd(at(u, v), n, t);
  const quad = (a, b, c, d, nn) => { const k = P.length; P.push(a, b, c, d); N.push(nn, nn, nn, nn); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let j = 0; j < px.nv; j++) { let i = 0; while (i < px.nu) { if (!px.on(i, j)) { i++; continue; } let e = i; while (e < px.nu && px.on(e, j) && e - i < cut) e++; const a = px.u0 + i * w, b = px.u0 + e * w, c = px.v0 + j * w, d = c + w; quad(top(a, c), top(b, c), top(b, d), top(a, d), n); i = e; } }
  for (let j = 0; j < px.nv; j++) for (let i = 0; i < px.nu; i++) { if (!px.on(i, j)) continue; const a = px.u0 + i * w, b = a + w, c = px.v0 + j * w, d = c + w;
    if (!px.on(i - 1, j)) quad(at(a, c), at(a, d), top(a, d), top(a, c), neg(eu));
    if (!px.on(i + 1, j)) quad(at(b, c), at(b, d), top(b, d), top(b, c), eu);
    if (!px.on(i, j - 1)) quad(at(a, c), at(b, c), top(b, c), top(a, c), neg(ev));
    if (!px.on(i, j + 1)) quad(at(a, d), at(b, d), top(b, d), top(a, d), ev); }
  return { P, N, I };
}
const G_FONT = { G: ".###.#...##....#.####...##...#.###.", B: "####.#...##...#####.#...##...#####.", K: "#...##..#.#.#..##...#.#..#..#.#...#", L: "#....#....#....#....#....#....#####", C: ".###.#...##....#....#....#...#.###.", S: ".#####....#.....###.....#....#####.", O: ".###.#...##...##...##...##...#.###.", 0: ".###.#...##..###.#.###..##...#.###.", 3: "####.....#....#.###.....#....#####." };
// text as little squares, for the ear tag: returns 2D triangles with the text centred on (0, 0), px = size of one square
function gPixelText(str, px) {
  const out = [], w = str.length * 6 - 1; let x0 = (-w * px) / 2;
  for (const ch of str) { const g = G_FONT[ch]; if (g) for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r * 5 + c] === "#") { const x = x0 + c * px, y = (3.5 - r) * px; out.push([[x, y], [x + px, y], [x + px, y - px]], [[x, y], [x + px, y - px], [x, y - px]]); } x0 += 6 * px; }
  return out;
}


// everything about one pose: where the parts are, the meshes, and the same shape as a solid for the wind tunnel
function gertieKit(poseName, U) {
  const ps = G_POSE[poseName], kit = { pose: poseName, U }, S = (p) => [p[0] * U, p[1] * U, p[2] * U];
  const skin = [], extra = [], marks = [], vest = [];   // skin and marks take the pressure paint; extra and vest (eyes, hooves, her kit) keep their own colours
  const addSkin = (g, col, vcol, o) => skin.push({ g, col, vcol, o: o || {} });
  const part = (g, col, o) => Object.assign({ mesh: g.P.map(S), idx: g.I, norm: g.N, col }, o || {});
  const fix = (g, col, mat) => extra.push(part(g, col, mat ? { mat } : null));
  const boxes = [];              // the solid, for the blocks: [x0, x1, y0, y1, z0, z1, lean, is a leg]
  let torsoF = null, flank = null, back = null;
  if (ps.ball) {
    const R = ps.R, zc = ps.zc, C = [0, 0, zc];
    kit.ball = { R, c: C };
    const g = gGrid(33, 48, (i, j) => { const f = (i / 32) * Math.PI, a = (j / 48) * Math.PI * 2; return [-R * Math.cos(f), R * Math.sin(f) * Math.cos(a), zc + R * Math.sin(f) * Math.sin(a)]; }, true, () => C);
    addSkin(g, G_COL.white);
    torsoF = (x, y, z) => (x * x + y * y + (z - zc) * (z - zc)) / (R * R) - 1;
    flank = (x, z, side) => { const q = R * R - x * x - (z - zc) * (z - zc), y = side * Math.sqrt(Math.max(0.0004, q)), p = [x, y, z]; return [p, gNorm(gSub(p, C))]; };
    back = (x, y) => { const q = R * R - x * x - y * y, p = [x, y, zc + Math.sqrt(Math.max(0.0004, q))]; return [p, gNorm(gSub(p, C))]; };
    kit.front = (y, z) => { const q = R * R - y * y - (z - zc) * (z - zc), p = [Math.sqrt(Math.max(0.0004, q)), y, z]; return [p, gNorm(gSub(p, C))]; };
    kit.hatSeat = { o: [0.06, 0, zc + R - 0.005], ex: gNorm([1, 0, -0.11]), ey: [0, 1, 0], ez: gNorm([0.11, 0, 1]) };
    kit.tailRoot = [-R + 0.01, 0, zc + 0.12];
    kit.stance = { halfY: 0.3, xFront: 0.3, xRear: -0.3, comX: 0, comZ: zc };   // she sits in a ring 0.6 m across
    kit.top = zc + R;
  } else {
    const dz = ps.dz, B = G_B, hd = ps.head, w = B.legW;
    const body = [B.body[0], B.body[1], B.body[2], B.body[3], B.body[4] + dz, B.body[5] + dz], HW = body[3], top = body[5];
    const head = [B.head[0] + hd[0], B.head[1] + hd[0], B.head[2], B.head[3], B.head[4] + dz + hd[1], B.head[5] + dz + hd[1]];
    const snout = [B.snout[0] + hd[0], B.snout[1] + hd[0], B.snout[2], B.snout[3], B.snout[4] + dz + hd[1], B.snout[5] + dz + hd[1]];
    const blk = (b, bev, m) => gBlock(b[0], b[1], b[2], b[3], b[4], b[5], bev, 0.07, m), solidBox = (b, m, leg) => boxes.push([b[0], b[1], b[2], b[3], b[4], b[5], m || 0, leg ? 1 : 0]);
    addSkin(blk(body, 0.03), G_COL.white); solidBox(body);
    addSkin(blk(head, 0.026), G_COL.black); solidBox(head);
    addSkin(blk(snout, 0.02), G_COL.pink); solidBox(snout);
    flank = (x, z, side) => [[x, side * HW, z], [0, side, 0]];
    back = (x, y) => [[x, y, top], [0, 0, 1]];
    // a black saddle over her rump, and a patch on her back. Her flanks are kept for the continents
    addSkin(gBlock(body[0] - 0.012, body[0] + 0.27, -HW - 0.012, HW + 0.012, top - 0.2, top + 0.012, 0.012, 0.07), G_COL.black);
    addSkin(gJoin([gBlock(-0.44, -0.14, -0.24, 0.06, top - 0.02, top + 0.012, 0.008, 0.07), gBlock(-0.26, 0.04, -0.04, 0.2, top - 0.02, top + 0.012, 0.008, 0.07)]), G_COL.black);
    // her face: a white blaze, a flat mouth, and eyes with the lids half down, always
    const fx = head[1], hz = head[4];
    addSkin(gBlock(fx - 0.22, fx + 0.008, -0.07, 0.07, hz + 0.33, head[5] + 0.008, 0.006, 0.07), G_COL.white);
    fix(gBlock(snout[1] - 0.01, snout[1] + 0.004, -0.125, 0.125, snout[4] + 0.058, snout[4] + 0.074, 0.002), G_COL.mouth);
    for (const s of [-1, 1]) {
      const y0 = s > 0 ? 0.088 : -0.218, y1 = y0 + 0.13;
      fix(gBlock(fx - 0.01, fx + 0.006, y0, y1, hz + 0.355, hz + 0.47, 0.003), G_COL.eye, "gloss");
      fix(gBlock(fx - 0.01, fx + 0.009, y0 + 0.034, y1 - 0.034, hz + 0.363, hz + 0.428, 0.002), "#0c0c0e", "gloss");
      fix(gBlock(fx - 0.01, fx + 0.013, y0 - 0.007, y1 + 0.007, hz + 0.418, hz + 0.478, 0.003), G_COL.lid);
      (kit.eyes = kit.eyes || []).push({ lid: (b) => gBlock(fx - 0.01, fx + 0.0135, y0 - 0.007, y1 + 0.007, hz + 0.418 - 0.07 * b, hz + 0.478, 0.003) });
      fix(gBlock(snout[1] - 0.01, snout[1] + 0.004, s * 0.085 - 0.027, s * 0.085 + 0.027, snout[4] + 0.165, snout[4] + 0.215, 0.002), G_COL.nostril);
      const ear = [head[0] + 0.09, head[0] + 0.23, s > 0 ? 0.24 : -0.39, s > 0 ? 0.39 : -0.24, hz + 0.33, hz + 0.47];
      addSkin(blk(ear, 0.014), G_COL.black);
      fix(gBlock(ear[1] - 0.01, ear[1] + 0.004, s > 0 ? 0.275 : -0.365, s > 0 ? 0.365 : -0.275, ear[4] + 0.025, ear[5] - 0.025, 0.003), G_COL.pink);
      if (s < 0) kit.tagAt = { o: [ear[0] + 0.07, -0.32, ear[4] - 0.09], n: [1, 0, 0], top: [ear[0] + 0.07, -0.32, ear[4] + 0.03], k: 1.65 };
    }
    // legs and feet. The back left one is black
    const zt = body[4] + 0.03;
    if (ps.lie) {
      for (const s of [-1, 1]) {
        const f = [0.62, 1.1, s > 0 ? 0.07 : -0.26, s > 0 ? 0.26 : -0.07, 0, 0.19], h = [-0.8, -0.26, s > 0 ? 0.3 : -0.49, s > 0 ? 0.49 : -0.3, 0, 0.19];
        addSkin(blk(f, 0.016), G_COL.white); addSkin(blk(h, 0.016), s < 0 ? G_COL.black : G_COL.white); solidBox(f, 0, true); solidBox(h, 0, true);
        for (const q of [f, h]) fix(gBlock(q[1] - 0.085, q[1] + 0.005, q[2] - 0.005, q[3] + 0.005, 0, 0.195, 0.012), G_COL.hoof, "satin");
      }
    } else {
      for (const lx of B.legX) for (const s of [-1, 1]) {
        const yc = s * (B.legY + ps.splay), m = (-s * ps.splay) / zt;
        if (!ps.noLegs) { addSkin(gBlock(lx - w, lx + w, yc - w, yc + w, 0, zt, 0.016, 0.07, m), lx < 0 && s < 0 ? G_COL.black : G_COL.white); fix(gBlock(lx - w - 0.005, lx + w + 0.005, yc - w - 0.005, yc + w + 0.005, 0, 0.09, 0.012, 0, m), G_COL.hoof, "satin"); }
        solidBox([lx - w, lx + w, yc - w, yc + w, 0, zt], m, true);
      }
      const ud = [-0.5, -0.16, -0.17, 0.17, body[4] - 0.17, body[4] + 0.03];
      addSkin(blk(ud, 0.02), G_COL.udder); solidBox(ud);
      for (const sx of [-0.42, -0.24]) for (const sy of [-0.09, 0.09]) fix(gBlock(sx - 0.022, sx + 0.022, sy - 0.022, sy + 0.022, ud[4] - 0.05, ud[4] + 0.01, 0.006), G_COL.pink);
    }
    // her kit: an orange vest round her chest with two reflective strips, and CSO in squares on both sides
    const vb = (x0, x1, off) => gBlock(x0, x1, -HW - off, HW + off, Math.max(0.002, body[4] - off), top + off, 0.01);
    vest.push(part(vb(0.24, 0.774, 0.014), G_COL.vest, { mat: "matte" }), part(vb(0.265, 0.325, 0.018), G_COL.strip, { mat: "gloss" }), part(vb(0.655, 0.715, 0.018), G_COL.strip, { mat: "gloss" }));
    for (const s of [-1, 1]) vest.push(part(gDecal(gPixelText("CSO", 0.016), (u, v) => [[0.49 + s * u, s * HW, body[4] + 0.43 + v], [0, s, 0]], 0.0155), G_COL.ink, { mat: "matte" }));
    const hx = (head[0] + head[1]) / 2;
    kit.hatSeat = { o: [hx, 0, head[5]], ex: [1, 0, 0], ey: [0, 1, 0], ez: [0, 0, 1] };
    kit.chin = [hx, 0, head[4]];
    kit.tailRoot = [body[0] - 0.012, 0, top - 0.1];
    kit.pts = { nose: [snout[1], 0, snout[4] + 0.2], eye: [fx, 0.155, hz + 0.41], vest: [0.49, HW, body[4] + 0.64], afr: [-0.2, HW, body[4] + 0.4] };
    let vol = 0, mx = 0, mz = 0; for (const b of boxes) { const v = (b[1] - b[0]) * (b[3] - b[2]) * (b[5] - b[4]); vol += v; mx += (v * (b[0] + b[1])) / 2; mz += (v * (b[4] + b[5])) / 2; }
    // what she stands on, and where her weight is: every block at the one density. Not a measured cow
    kit.stance = { halfY: ps.lie ? 0.49 : B.legY + ps.splay + w, xFront: ps.lie ? 1.1 : B.legX[1] + w, xRear: ps.lie ? body[0] : B.legX[0] - w, comX: mx / vol, comZ: mz / vol };
    kit.top = head[5] + 0.22; kit.bounds = [body[0] - 0.05, snout[1] + 0.05, -0.62, 0.62];
    kit.hull = [];
    for (const b of boxes) for (const x of [b[0], b[1]]) for (const y of [b[2], b[3]]) for (const z of [b[4], b[5]]) kit.hull.push([x, y + b[6] * (z - b[4]), z]);
    for (const x of [hx - 0.2, hx + 0.2]) for (const y of [-0.18, 0.18]) kit.hull.push([x, y, head[5] + 0.14]);
    for (const s of [-1, 1]) kit.hull.push([head[0] + 0.16, s * 0.39, hz + 0.47]);
  }
  kit.flank = flank; kit.back = back;
  // ---- her markings: Africa on the right flank, Australia on the left, in squares ----
  const k1 = ps.ball ? 0.0079 : 0.0095, k2 = ps.ball ? 0.0166 : 0.02, cx = ps.ball ? -0.06 : -0.2, cz2 = ps.ball ? ps.zc : 1.07 + ps.dz, c27 = Math.cos((27 * Math.PI) / 180), PX = ps.ball ? 0.016 : 0.02;
  const afr = (lo, la) => [cx + (lo - 17) * k1, cz2 + (la - 1.3) * k1], aus = (lo, la) => [cx - (lo - 133.4) * c27 * k2, cz2 + (la + 26.4) * k2];
  const lands = [[gPixels(D_AFRICA.map((r) => r.map((q) => afr(q[0], q[1]))), PX), 1, afr(28.05, -26.2)], [gPixels(D_AUSTRALIA.map((r) => r.map((q) => aus(q[0], q[1]))), PX), -1, aus(115.86, -31.95)]];
  for (const L of lands) {
    const px = L[0], s = L[1], town = px.near(L[2][0], L[2][1]), tu = px.u0 + town[0] * PX, tv = px.v0 + town[1] * PX;   // Joburg and Perth: one white square each
    if (ps.ball) {
      marks.push({ g: gDecal(gPixelTris(px, 2), (u, v) => flank(u, v, s), 0.004), col: G_COL.black });
      marks.push({ g: gDecal([[[tu, tv], [tu + PX, tv], [tu + PX, tv + PX]], [[tu, tv], [tu + PX, tv + PX], [tu, tv + PX]]], (u, v) => flank(u, v, s), 0.0065), col: G_COL.white, fixed: true });
    } else {
      const at = (u, v) => flank(u, v, s)[0], n = [0, s, 0];
      marks.push({ g: gPixelSlab(px, at, n, [1, 0, 0], [0, 0, 1], 0.012, 4), col: G_COL.black });
      const y = flank(0, 0, s)[0][1]; marks.push({ g: gBlock(tu, tu + PX, Math.min(y + s * 0.006, y + s * 0.017), Math.max(y + s * 0.006, y + s * 0.017), tv, tv + PX, 0.002), col: G_COL.white, fixed: true });
    }
  }
  if (ps.ball) {
    // ---- the spherical cow keeps her kit and her face ----
    const R = ps.R, zc = ps.zc, band = (x0, x1, off, nx) => gGrid(nx, 48, (i, j) => { const x = x0 + ((x1 - x0) * i) / (nx - 1), a = (j / 48) * Math.PI * 2, r = Math.sqrt(R * R - x * x) + off; return [x, r * Math.cos(a), zc + r * Math.sin(a)]; }, true, (i) => [x0 + ((x1 - x0) * i) / (nx - 1), 0, zc]);
    vest.push(part(band(0.2, 0.42, 0.012, 8), G_COL.vest, { mat: "matte" }), part(band(0.215, 0.25, 0.016, 2), G_COL.strip, { mat: "gloss" }), part(band(0.37, 0.405, 0.016, 2), G_COL.strip, { mat: "gloss" }));
    for (const s of [-1, 1]) vest.push(part(gDecal(gPixelText("CSO", 0.0062), (u, v) => flank(0.31 + s * u, zc + 0.085 + v, s), 0.0175), G_COL.ink, { mat: "matte" }));
    const rect = (y0, y1, z0, z1) => gPatchTris([[y0, z0], [y1, z0], [y1, z1], [y0, z1]], 0.05), onFace = (tr, off) => gDecal(tr, (u, v) => kit.front(u, v), off);
    marks.push({ g: onFace(rect(-0.15, 0.15, zc - 0.22, zc - 0.04), 0.005), col: G_COL.pink, fixed: true });
    fix(onFace(rect(-0.1, 0.1, zc - 0.192, zc - 0.178), 0.0075), G_COL.mouth);
    for (const s of [-1, 1]) {
      const y0 = s > 0 ? 0.09 : -0.22, y1 = y0 + 0.13, zb = zc + 0.07;
      marks.push({ g: onFace(rect(y0 - 0.035, y1 + 0.035, zb - 0.03, zb + 0.155), 0.004), col: G_COL.black });
      fix(onFace(rect(y0, y1, zb, zb + 0.115), 0.006), G_COL.eye, "gloss");
      fix(onFace(rect(y0 + 0.034, y1 - 0.034, zb + 0.008, zb + 0.073), 0.008), "#0c0c0e", "gloss");
      fix(onFace(rect(y0 - 0.007, y1 + 0.007, zb + 0.063, zb + 0.123), 0.01), G_COL.lid);
      (kit.eyes = kit.eyes || []).push({ lid: (b) => onFace(rect(y0 - 0.007, y1 + 0.007, zb + 0.063 - 0.07 * b, zb + 0.123), 0.0105) });
      fix(onFace(rect(s * 0.06 - 0.022, s * 0.06 + 0.022, zc - 0.125, zc - 0.085), 0.0075), G_COL.nostril);
      const ear = [0.1, 0.24, s > 0 ? 0.33 : -0.6, s > 0 ? 0.6 : -0.33, zc + 0.3, zc + 0.44]; addSkin(gBlock(ear[0], ear[1], ear[2], ear[3], ear[4], ear[5], 0.014, 0.07), G_COL.black);
      if (s < 0) kit.tagAt = { o: [0.17, -0.53, ear[4] - 0.07], n: [1, 0, 0], top: [0.17, -0.53, ear[4] + 0.03], k: 1.2 };
    }
  }
  // the yellow ear tag: GBKL 003
  if (kit.tagAt) { const t = kit.tagAt, n = t.n, k = t.k, rt = [n[1], -n[0], 0], to3 = (u, v, off) => [t.o[0] + rt[0] * u + n[0] * off, t.o[1] + rt[1] * u + n[1] * off, t.o[2] + v + n[2] * off];
    const plate = [[-0.036, -0.047], [0.036, -0.047], [0.036, 0.03], [0.014, 0.047], [-0.014, 0.047], [-0.036, 0.03]].map((q) => [q[0] * k, q[1] * k]), face = gPatchTris(plate, 1), edge = [];
    for (const o of [0.004, -0.004]) vest.push(part(gDecal(face, (u, v) => [to3(u, v, 0), o > 0 ? n : [-n[0], -n[1], -n[2]]], Math.abs(o)), G_COL.tag, { mat: "plastic" }));
    for (let i = 0; i < plate.length; i++) { const a = plate[i], b = plate[(i + 1) % plate.length], e = gNorm([(b[1] - a[1]), -(b[0] - a[0]), 0]), nn = [rt[0] * e[0], rt[1] * e[0], e[1]], q = edge.length; edge.push([to3(a[0], a[1], 0.004), nn], [to3(b[0], b[1], 0.004), nn], [to3(b[0], b[1], -0.004), nn], [to3(a[0], a[1], -0.004), nn]); }
    { const P = edge.map((q) => q[0]), N = edge.map((q) => q[1]), I = []; for (let q = 0; q < P.length; q += 4) I.push(q, q + 1, q + 2, q, q + 2, q + 3); vest.push(part({ P, N, I }, G_COL.tag, { mat: "plastic" })); }
    vest.push(part(gLimb([gAdd(t.top, [0, 0, 1], -0.03), to3(0, 0.04 * k, 0)], [0.007 * k, 0.007 * k], 6), G_COL.tag));
    const txt = gPixelText("GBKL", 0.0026 * k).map((tr) => tr.map((q) => [q[0], q[1] + 0.012 * k])).concat(gPixelText("003", 0.0037 * k).map((tr) => tr.map((q) => [q[0], q[1] - 0.019 * k])));
    vest.push(part(gDecal(txt, (u, v) => [to3(u, v, 0), n], 0.0052), G_COL.ink, { mat: "matte", flat: true }));
  }
  // the parts to draw. paint(p, n) gives a step on the colour ramp (or -1) for a point of her hide (metres, her own frame); k says how strongly it shows
  const luts = {};
  kit.parts = (paint, k, ramp) => {
    const out = [], pk = paint ? Math.round((k || 0) * 20) / 20 : 0;
    const lut = (base, kk) => { const key = base + kk.toFixed(2); return luts[key] || (luts[key] = ramp.map((c) => gMix(base, c, kk))); };
    const tint = (g, base, col, kk) => g.P.map((p, i) => { const b = base ? base[i] : col, l = paint(p, g.N[i]); return l < 0 ? b : lut(b, kk)[l]; });
    for (const s of skin) out.push(Object.assign({ mesh: s.meshU || (s.meshU = s.g.P.map(S)), idx: s.g.I, norm: s.g.N, col: s.col, vcol: pk > 0 ? tint(s.g, s.vcol, s.col, pk) : s.vcol || undefined }, s.o));
    for (const m of marks) out.push({ mesh: m.meshU || (m.meshU = m.g.P.map(S)), idx: m.g.I, norm: m.g.N, col: m.col, vcol: pk > 0 && !m.fixed ? tint(m.g, null, m.col, pk * 0.8) : undefined });
    for (const e of extra) out.push(e);
    for (const v of vest) out.push(v);
    return out;
  };
  // the same shape as a solid, for the wind tunnel and for measuring her outline
  // fat: extra thickness for her legs, so that a coarse grid cannot miss them
  kit.solid = (x, y, z, fat) => {
    if (z < 0) return false;
    if (torsoF) return torsoF(x, y, z) < 0;
    for (const b of boxes) { const f = fat && b[7] ? fat : 0, yy = y - b[6] * (z - b[4]); if (x > b[0] - f && x < b[1] + f && yy > b[2] - f && yy < b[3] + f && z > b[4] && z < b[5]) return true; }
    return false;
  };
  kit.hatSolid = (x, y, z) => { const h = kit.hatSeat, d = [x - h.o[0], y - h.o[1], z - h.o[2]], u = d[0] * h.ex[0] + d[2] * h.ex[2], v = d[1], w = d[0] * h.ez[0] + d[2] * h.ez[2]; return w > -0.012 && w < 0.2 && u > -0.235 && u < (w < 0.02 ? 0.335 : 0.2) && Math.abs(v) < (w < 0.02 ? 0.215 : 0.175); };
  return kit;
}
// the hard hat, in its own frame: origin at the middle of the rim, x towards the peak, z up through the crown
function gertieHat(U, strap) {
  const S = (p) => [p[0] * U, p[1] * U, p[2] * U], part = (g, col, o) => Object.assign({ mesh: g.P.map(S), idx: g.I, norm: g.N, col }, o || {}), out = [];
  out.push(part(gJoin([gBlock(-0.235, 0.235, -0.215, 0.215, -0.012, 0.022, 0.008), gBlock(0.2, 0.335, -0.165, 0.165, -0.012, 0.016, 0.008), gBlock(-0.195, 0.195, -0.175, 0.175, 0.02, 0.145, 0.026), gBlock(-0.15, 0.15, -0.13, 0.13, 0.12, 0.205, 0.026), gBlock(-0.185, 0.185, -0.032, 0.032, 0.02, 0.228, 0.01)]), G_COL.hat, { mat: "plastic" }));
  if (strap !== false) out.push(part(gJoin([gBlock(-0.018, 0.018, 0.247, 0.263, -0.557, -0.01, 0.003), gBlock(-0.018, 0.018, -0.263, -0.247, -0.557, -0.01, 0.003), gBlock(-0.018, 0.018, -0.263, 0.263, -0.567, -0.551, 0.003)]), "#8d96a0", { mat: "matte" }));
  return out;
}
// the tail: white, square, with a black tuft; pts run from the root to the tip, in whatever frame the caller draws them
function gertieTail(pts, U) {
  const S = (p) => [p[0] * U, p[1] * U, p[2] * U], n = pts.length, cut = Math.max(1, n - 3), out = [];
  const a = gSquareTube(pts.slice(0, cut + 1), pts.slice(0, cut + 1).map(() => 0.026)), b = gSquareTube(pts.slice(cut), pts.slice(cut).map(() => 0.05));
  out.push({ mesh: a.P.map(S), idx: a.I, norm: a.N, col: G_COL.white }, { mesh: b.P.map(S), idx: b.I, norm: b.N, col: G_COL.black });
  return out;
}
// 3x4 matrix that puts the hat on her head (her frame, scaled), for a cached object
function gertieHatM(kit) { const h = kit.hatSeat, U = kit.U; return [h.ex[0], h.ey[0], h.ez[0], h.ex[1], h.ey[1], h.ez[1], h.ex[2], h.ey[2], h.ez[2], h.o[0] * U, h.o[1] * U, h.o[2] * U]; }
// where her tail hangs when nothing is blowing it about
function gertieTailRest(kit) { const r = kit.tailRoot, out = [], n = 10, len = kit.ball ? 0.5 : 1.0; for (let i = 0; i < n; i++) { const t = i / (n - 1); out.push([r[0] - 0.05 * Math.sin(t * 2.2) - 0.03 * t, 0, Math.max(0.03, r[2] - len * t * (0.25 + 0.75 * t) - 0.02)]); } return out; }
// all of her as one set of parts, for figures that just want to put her somewhere: her frame, scaled by kit.U.
// o.off moves her (metres); o.hat: true (on her head, the default), false (gone), or "flat" (squashed on the ground beside her)
function gertieAll(kit, o) {
  o = o || {}; const U = kit.U, d = o.off || [0, 0, 0], out = [];
  const move = (ps, f, nf) => { for (const p of ps) if (p.mesh) out.push(Object.assign({}, p, { mesh: p.mesh.map(f), norm: p.norm && nf ? p.norm.map(nf) : p.norm })); else out.push(p); };
  const at = (q) => [q[0] + d[0] * U, q[1] + d[1] * U, q[2] + d[2] * U];
  move(kit.parts(null, 0), at);
  move(gertieTail(gertieTailRest(kit), U), at);
  const h = kit.hatSeat;
  if (o.hat === undefined || o.hat === true) move(gertieHat(U), (q) => at([q[0] + h.o[0] * U, q[1] + h.o[1] * U, q[2] + h.o[2] * U]));
  else if (o.hat === "flat") { const fa = o.flatAt || [kit.ball ? 0.7 : 1.75, kit.ball ? 0 : 0.55, 0]; move(gertieHat(U, false), (q) => at([q[0] + fa[0] * U, q[1] + fa[1] * U, (q[2] + 0.012 * U) * 0.22 + fa[2] * U]), (n) => gNorm([n[0] * 0.22, n[1] * 0.22, n[2]])); }
  return out;
}


// one leg on its own, for walking: hung from its hip (the top of the leg), in her frame. zt is where the leg meets her body
function gertieLeg(lx, side) {
  const w = G_B.legW, zt = G_B.body[4] + 0.03, yc = side * G_B.legY, out = [];
  const p = (g, col, mat) => ({ mesh: g.P, idx: g.I, norm: g.N, col, mat });
  out.push(p(gBlock(lx - w, lx + w, yc - w, yc + w, 0, zt + 0.04, 0.016, 0.07), lx < 0 && side < 0 ? G_COL.black : G_COL.white, "satin"));
  out.push(p(gBlock(lx - w - 0.005, lx + w + 0.005, yc - w - 0.005, yc + w + 0.005, 0, 0.09, 0.012, 0), G_COL.hoof, "satin"));
  return { parts: out, hip: [lx, yc, zt] };
}
// a cargo harness: two black bands round her and a ring on her back where the risers meet
function gertieHarness() {
  const B = G_B.body, HW = B[3], out = [], p = (g, col, mat) => ({ mesh: g.P, idx: g.I, norm: g.N, col, mat });
  for (const x of [-0.55, 0.12]) out.push(p(gBlock(x - 0.045, x + 0.045, -HW - 0.022, HW + 0.022, B[4] - 0.022, B[5] + 0.022, 0.008), "#1b1b1e", "matte"));
  out.push(p(gBlock(-0.6, 0.17, -0.03, 0.03, B[5] + 0.015, B[5] + 0.04, 0.006), "#1b1b1e", "matte"));
  out.push(p(gBlock(-0.25, -0.15, -0.05, 0.05, B[5] + 0.03, B[5] + 0.09, 0.01), "#9aa3ad", "steel"));
  return { parts: out, ring: [-0.2, 0, B[5] + 0.08] };
}

// ===================== LZ 129 Hindenburg, as numbers =====================
// 245 m long, 41.2 m across, 200,000 m³ of gas in 16 cells (Wikipedia, airships.net). Her frame here: s runs from the nose
// (0) to the tail (245), y across, h up from the centre line. The outline is ours: blunt nose, fattest from about a third
// of the way back to almost a half, then a long taper. It encloses 216,000 m³, and the cells between the rings hold 200,000.
const SHIP = { L: 245, R: 20.6, VOL: 200000, FILL: 0.95 };
function rRaw(s) {
  const u = s / SHIP.L;
  if (u <= 0) return 0.02;
  if (u >= 1) return 0.5;
  let f;
  if (u < 0.34) f = Math.pow(1 - Math.pow((0.34 - u) / 0.34, 2.1), 1 / 2.1);
  else if (u < 0.47) f = 1;
  else { const t = (u - 0.47) / 0.53; f = Math.pow(Math.max(0, 1 - Math.pow(t, 1.75)), 0.72); }
  return Math.max(0.5, SHIP.R * f);
}
const dR = (s) => (rRaw(Math.min(SHIP.L, s + 0.4)) - rRaw(Math.max(0, s - 0.4))) / 0.8;
const NST = 141, DS = SHIP.L / (NST - 1), NSIDE = 36;
const STA = Array.from({ length: NST }, (_, k) => k * DS);
const RS = STA.map(rRaw), DRS = STA.map(dR);
// the sixteen cells, between seventeen main rings 14 m apart. Real numbering runs from the stern: cell 1 is the tail
const CB = Array.from({ length: 17 }, (_, i) => 5 + 14 * i);
const CELLS = [];
{
  let tot = 0;
  for (let c = 0; c < 16; c++) {
    const a = CB[c], b = CB[c + 1], n = 60; let v = 0, vs = 0;
    for (let i = 0; i < n; i++) { const s = a + ((i + 0.5) / n) * (b - a), dv = Math.PI * rRaw(s) * rRaw(s) * ((b - a) / n); v += dv; vs += dv * s; }
    CELLS.push({ c, num: 16 - c, s0: a, s1: b, sc: vs / v, cap: v }); tot += v;
  }
  for (const C of CELLS) C.cap *= SHIP.VOL / tot;      // share the 200,000 m³ out by the hull's shape
}
const cellOf = (s) => clamp(Math.floor((s - 5) / 14), 0, 15);
const sagAt = (s) => { if (s < CB[0] || s > CB[16]) return 0; const f = ((s - 5) / 14) % 1; return Math.pow(Math.sin(Math.PI * f), 2); };
// where Gertie stands: on top of the nose. Drawn five times life size so she shows up next to a 245 m ship
const COW_S = 5, COW_AT = 15.5;
// ---- where the weight is. Total: what her hydrogen lifts with the cells 95% full, so she floats level, as she did ----
const MASS = (() => {
  const H2 = GAS.h2, lift = (RHO_AIR - H2.rho) * SHIP.VOL * SHIP.FILL;      // kg
  const cb = CELLS.reduce((t, C) => t + C.cap * C.sc, 0) / SHIP.VOL;      // where the lift acts, along her length
  const pts = [], add = (s, h, m) => pts.push({ s, h, m });
  const fixed = [];
  for (const s of [118, 150]) for (const side of [-1, 1]) fixed.push([s, -0.78 * rRaw(s) - 2.5, 0.0125 * lift]);   // four engine cars
  fixed.push([46, -rRaw(46) - 1.6, 0.008 * lift]);                                                                     // control car
  fixed.push([COW_AT, rRaw(COW_AT) + 0.9, 680]);                                                                       // Gertie, life size
  const fixedM = fixed.reduce((t, f) => t + f[2], 0), keelM = 0.29 * lift, hullM = lift - fixedM - keelM;
  const rSum = RS.reduce((t, r) => t + r, 0);
  // the hull, its frame and cover, spread by how much of it there is at each station; centred on the axis
  const hull = STA.map((s, k) => ({ s, h: 0, m: (hullM * RS[k]) / rSum, ring: RS[k] }));
  // fuel, water ballast, cargo, the passenger decks: along the keel. Slide the bulk of it fore or aft until she trims level
  const keelAt = (mu) => { const w = STA.map((s) => (s > 25 && s < 215 ? Math.exp(-0.5 * Math.pow((s - mu) / 55, 2)) : 0)), sw = w.reduce((t, x) => t + x, 0); return STA.map((s, k) => ({ s, h: -0.88 * RS[k], m: (keelM * w[k]) / sw })); };
  const cgOf = (list) => { let m = 0, xs = 0, hs = 0; for (const p of list) { m += p.m; xs += p.m * p.s; hs += p.m * p.h; } return [xs / m, hs / m, m]; };
  let lo = 40, hi = 200, keel = null;
  for (let it = 0; it < 50; it++) { const mu = (lo + hi) / 2; keel = keelAt(mu); const all = hull.concat(keel, fixed.map((f) => ({ s: f[0], h: f[1], m: f[2] }))); if (cgOf(all)[0] < cb) lo = mu; else hi = mu; }
  for (const p of hull) add(p.s, p.h, p.m);
  for (const p of keel) add(p.s, p.h, p.m);
  for (const f of fixed) add(f[0], f[1], f[2]);
  const [xg, hg, M] = cgOf(pts);
  let I = 0; for (const p of pts) I += p.m * ((p.s - xg) * (p.s - xg) + (p.h - hg) * (p.h - hg));
  for (const p of hull) I += (p.m * p.ring * p.ring) / 2;      // the shell going round its own middle
  // the air she has to push out of the way as well: about the mass of air in a cylinder her size, side on (and very little end on)
  let maN = 0, Ia = 0; for (let k = 0; k < NST; k++) { const m = 0.85 * RHO_AIR * Math.PI * RS[k] * RS[k] * DS; maN += m; Ia += m * (STA[k] - xg) * (STA[k] - xg); }
  return { M, xg, hg, I, maN, maA: 0.06 * RHO_AIR * SHIP.VOL, Ia, liftH2: lift, cb, pts, hull };
})();
// the same sums for just the front of her, from the nose back to sMax: once her back breaks, the bow is a body of its own
function bodyOf(sMax) {
  const pts = MASS.pts.filter((p) => p.s < sMax), hull = MASS.hull.filter((p) => p.s < sMax);
  let M = 0, xs = 0, hs = 0; for (const p of pts) { M += p.m; xs += p.m * p.s; hs += p.m * p.h; }
  const xg = xs / M, hg = hs / M; let I = 0; for (const p of pts) I += p.m * ((p.s - xg) * (p.s - xg) + (p.h - hg) * (p.h - hg)); for (const p of hull) I += (p.m * p.ring * p.ring) / 2;
  let maN = 0, Ia = 0; for (let k = 0; k < NST; k++) { if (STA[k] >= sMax) break; const m = 0.85 * RHO_AIR * Math.PI * RS[k] * RS[k] * DS; maN += m; Ia += m * (STA[k] - xg) * (STA[k] - xg); }
  return { M, xg, hg, I, maN, maA: (0.06 * RHO_AIR * SHIP.VOL * sMax) / SHIP.L, Ia, sMax };
}

// ===================== the ship as something to look at =====================
const SKIN = lightTheme ? "#c7ccd2" : "#b9bec4";
const FRAME = "#8f969d", GLASS = "#22303d", WARM = "#ffcf86";
// a point on her cover: station k, longitudinal j (j = 0 is the top), pushed about by crushing, slumping and implosion
const DEF = { crush: new Float32Array(NST), slump: new Float32Array(NST), imp: new Float32Array(NST), tele: 0, tear: new Uint8Array((NST - 1) * NSIDE) };
// a triangle wave, -1 to 1, period 1: the shape a girder takes when it buckles between two rings
const tri = (x) => { const f = x - Math.floor(x); return f < 0.5 ? 4 * f - 1 : 3 - 4 * f; };
// nose first into something: the front of her concertinas. Where station s ends up along her once tele metres have folded away
const teleA = () => DEF.tele * 2.4 + 10;
const teleS = (s) => { const t = DEF.tele; if (t <= 0) return s; const A = teleA(); return s >= A ? s : t + (s / A) * (A - t); };
function hullPt(k, j, inset) {
  const s0 = STA[k], r0 = RS[k] * (1 - 0.006 * sagAt(s0)), a = (j / NSIDE) * Math.PI * 2;
  let s = s0, r = r0 - (inset || 0);
  // the folded nose: squeezed back along her, and rippled in and out where the rings have buckled
  if (DEF.tele > 0 && s0 < teleA()) { const A = teleA(), t = DEF.tele; s = teleS(s0); r *= 1 + 0.16 * Math.min(1, t / 12) * tri(s0 / 3.6 + 0.25) * (0.6 + 0.4 * h01(k, j >> 1)) * Math.sin(Math.PI * Math.min(1, s0 / A)); }
  let y = r * Math.sin(a), h = r * Math.cos(a);
  const im = DEF.imp[k]; if (im > 0) { const f = 1 - im * (0.5 + 0.5 * h01(k, j)); y *= f; h *= f * (1 - 0.15 * im * h01(j, k)); }
  const sl = DEF.slump[k]; if (sl > 0) h = (h + r) * (1 - sl) - r;
  // crushed against something: the whole ring squashes (its keel up by cr, its top down a little), bulges out sideways because
  // its edge cannot get shorter, and buckles. Girders fold between the rings, in and out by turns, sharpest low down
  const cr = DEF.crush[k];
  if (cr > 0) {
    const q = Math.min(1, cr / (2 * r0)), u = clamp((h + r) / (2 * r), 0, 1), bot = -r + cr, top = r - 0.3 * cr;
    h = bot + u * (top - bot);
    const lo = Math.pow(1 - u, 1.3);
    y *= 1 + q * (0.35 + 0.5 * lo);
    const ph = h01(j >> 1, k >> 2) * 0.9 + h01(j >> 2, k >> 3) * 0.6, fold = tri(k / (3 + h01(k >> 3, j >> 3) * 3) + ph) * (0.35 + 0.65 * h01(k, j)), A = Math.min(4.5, 0.22 * cr) * (0.25 + 0.75 * lo);
    y += A * fold * Math.sin(a); h += A * fold * Math.cos(a) * 0.7;
    if (u < 0.14) h = Math.max(bot, h) + 0.35 * cr * q * h01(j, k) * (1 - u / 0.14);      // the flattened keel, crumpled up in ridges
  }
  return [s, y, h];
}
// a point on her centre line, carried down with the frame when it sags or folds
function axisPt(k) { const r = RS[k]; let h = 0; const sl = DEF.slump[k]; if (sl > 0) h = r * (1 - sl) - r; const cr = DEF.crush[k]; if (cr > 0) h = Math.max(h, 0.35 * cr - 0.15 * cr); return [teleS(STA[k]), 0, h * (1 - DEF.imp[k] * 0.5)]; }
// how far the frame has dropped at a station, for the things hung off it (the engine cars)
const dropAt = (k, h) => { const r = RS[k]; let d = 0; const sl = DEF.slump[k]; if (sl > 0) d += -(h + r) * sl; const cr = DEF.crush[k]; if (cr > 0) { const u = clamp((h + r) / (2 * r), 0, 1); d += cr - 1.3 * cr * u; } return d; };
// the panels of her cover, a slightly different shade each, like doped cotton laced on in sheets
const PANEL_COL = (() => { const out = []; for (let k = 0; k < NST - 1; k++) for (let j = 0; j < NSIDE; j++) { const n = hash(k >> 2, j) * 0.7 + hash(k, j) * 0.3; out.push(mixHex(SKIN, lightTheme ? "#aeb4bb" : "#9fa5ac", n * 0.35)); } return out; })();
const BURN = { at: new Float32Array((NST - 1) * NSIDE).fill(1e9), active: false };
const CHAR = "#2a2420";
// the cover as meshes: what is still whole, and what is burning right now (glowing, with charred edges)
function skinParts(now, kA, kB) {
  kA = kA ?? 0; kB = kB ?? NST - 1;
  const ok = { P: [], N: [], C: [], I: [] }, hot = { P: [], N: [], C: [], I: [] };
  const quad = (T, a, b, c, d, n, col) => { const i = T.P.length; T.P.push(a, b, c, d); T.N.push(n, n, n, n); T.C.push(col, col, col, col); T.I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const pts = []; for (let k = 0; k < NST; k++) { const row = []; if (k >= kA && k <= kB) for (let j = 0; j < NSIDE; j++) row.push(hullPt(k, j)); pts.push(row); }
  for (let k = kA; k < kB; k++) {
    const sl = 0.5 * (DRS[k] + DRS[k + 1]);
    for (let j = 0; j < NSIDE; j++) {
      const id = k * NSIDE + j, bt = BURN.at[id];
      if (now > bt + 0.7 || DEF.tear[id]) continue;
      const am = ((j + 0.5) / NSIDE) * Math.PI * 2, nl = Math.hypot(sl, 1), n0 = [-sl / nl, Math.sin(am) / nl, Math.cos(am) / nl];
      const jj = (j + 1) % NSIDE, a = pts[k][j], b = pts[k + 1][j], c = pts[k + 1][jj], d = pts[k][jj];
      // the panel's own facing, from its corners, so a crumpled panel catches the light the way it is bent
      const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], e2 = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const nn = Math.hypot(n[0], n[1], n[2]);
      if (nn > 1e-6) { n = [n[0] / nn, n[1] / nn, n[2] / nn]; if (n[0] * n0[0] + n[1] * n0[1] + n[2] * n0[2] < 0) n = [-n[0], -n[1], -n[2]]; } else n = n0;
      if (now >= bt) { const t = (now - bt) / 0.7, sh = 1 - 0.6 * t, cx = (a[0] + b[0] + c[0] + d[0]) / 4, cy = (a[1] + b[1] + c[1] + d[1]) / 4, cz = (a[2] + b[2] + c[2] + d[2]) / 4, S = (p) => [cx + (p[0] - cx) * sh, cy + (p[1] - cy) * sh, cz + (p[2] - cz) * sh - 0.6 * t]; quad(hot, S(a), S(b), S(c), S(d), n, mixHex("#ff8a3a", CHAR, Math.pow(t, 0.7))); }
      else quad(ok, a, b, c, d, n, PANEL_COL[id]);
    }
  }
  const out = [];
  if (ok.I.length) out.push({ mesh: ok.P, idx: ok.I, norm: ok.N, vcol: ok.C, col: SKIN, metal: 0.28, rough: 0.48, shell: true });
  if (hot.I.length) out.push({ mesh: hot.P, idx: hot.I, norm: hot.N, vcol: hot.C, col: "#ff8a3a", emit: ["#ff6a1a", 0.5], emitK: 1.5, mat: "matte" });
  return out;
}
// the nose cap and the mooring cone, and the tail cone, which are not cover
function capParts() {
  return [lathe([[0.01, -1.3], [0.55, -1.0], [0.95, -0.3], [1.25, 0.6], [1.5, 1.8]], "#5d636a", { axis: "x", c: [0, 0, 0], mat: "steel", seg: 20 })];
}
// fins: upper, lower, port and starboard, each a fixed fin and a hinged rudder or elevator behind it. Our outline: roughly theirs
const FIN = { s0: 203, s1: 233, s2: 244.5, tip0: 222, span: 15 };
function finOutline(rud) {
  const r = (s) => rRaw(s) - 0.4;
  if (!rud) return [[FIN.s0, r(FIN.s0)], [FIN.tip0, r(FIN.tip0) + FIN.span], [FIN.s1, r(FIN.s1) + FIN.span - 0.5], [FIN.s1, r(FIN.s1)]];
  return [[FIN.s1 + 0.4, r(FIN.s1 + 0.4)], [FIN.s1 + 0.4, r(FIN.s1) + FIN.span - 0.6], [FIN.s2, r(FIN.s2) + FIN.span * 0.55], [FIN.s2, 0.4]];
}
function finParts(which) {
  const out = [], th = 0.9, all = [];
  for (const rud of [false, true]) {
    const o = finOutline(rud), col = rud ? mixHex(SKIN, "#8a9098", 0.18) : SKIN;
    all.push(["keep", prism(o.map((q) => [q[0], q[1]]), "y", -th, th, col, { metal: 0.28, rough: 0.48, shell: true })]);       // upper
    all.push(["keep", prism(o.map((q) => [q[0], -q[1]]), "y", -th, th, col, { metal: 0.28, rough: 0.48, shell: true })]);      // lower
    all.push(["stb", prism(o.map((q) => [q[0], q[1]]), "z", -th, th, col, { metal: 0.28, rough: 0.48, shell: true })]);       // starboard (+y)
    all.push(["port", prism(o.map((q) => [q[0], -q[1]]), "z", -th, th, col, { metal: 0.28, rough: 0.48, shell: true })]);      // port
  }
  for (const [w, p] of all) if (!which || w === which) out.push(p);
  return out;
}
// the control car under the bow, with its band of windows, and the passenger windows let into the lower hull
function carParts(which) {
  const out = [], hz = (s) => -rRaw(s), sec = [];
  const S0 = 38, S1 = 54;
  for (let i = 0; i <= 10; i++) {
    const s = S0 + ((S1 - S0) * i) / 10, u = i / 10, w = 1.9 * Math.sqrt(Math.sin(Math.PI * Math.min(1, u * 1.25 + 0.04))) + 0.15, top = hz(s) + 1.2, dep = 3.4 * (0.55 + 0.45 * Math.sqrt(Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.05))));
    const ring = []; for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2, cy = Math.cos(t), sz = Math.sin(t); ring.push([s, w * Math.sign(cy) * Math.pow(Math.abs(cy), 0.6), top - dep / 2 + (dep / 2) * Math.sign(sz) * Math.pow(Math.abs(sz), 0.6)]); }
    sec.push(ring);
  }
  out.push(loft(sec, lightTheme ? "#cfd3d7" : "#b2b7bd", { metal: 0.3, rough: 0.45 }));
  // windows: a dark band all round the upper half of the car, lit from inside
  const win = []; for (let i = 1; i < 10; i++) { const s = S0 + ((S1 - S0) * i) / 10, top = hz(s) + 1.2, d = 3.4 * (0.55 + 0.45 * Math.sqrt(Math.sin(Math.PI * Math.min(1, (i / 10) * 1.1 + 0.05)))); const w = 1.9 * Math.sqrt(Math.sin(Math.PI * Math.min(1, (i / 10) * 1.25 + 0.04))) + 0.2; win.push([s, w, top - d * 0.38, top - d * 0.12]); }
  for (const side of [-1, 1]) for (let i = 0; i < win.length - 1; i++) { const a = win[i], b = win[i + 1]; out.push({ tris: [[[a[0], side * a[1], a[2]], [b[0], side * b[1], b[2]], [b[0], side * b[1], b[3]]], [[a[0], side * a[1], a[2]], [b[0], side * b[1], b[3]], [a[0], side * a[1], a[3]]]], col: GLASS, emit: [WARM, lightTheme ? 0.1 : 0.3], emitK: 1.1, mat: "glass", opacity: 1 }); }
  if (which === "car") return out;
  if (which === "win") out.length = 0;
  // passenger decks: two rows of slanted windows each side, low on the hull, a third of the way back
  for (const side of [-1, 1]) for (const [ang, dz] of [[124, 0], [133, 0]]) for (let s = 62; s < 93; s += 2.3) {
    const a = (ang * Math.PI) / 180, r = rRaw(s) + 0.06, w = 1.5, hh = 1.6;
    const P = (ss, da) => [ss, side * (r * Math.sin(a + da)), r * Math.cos(a + da)];
    const d1 = hh / r / 2;
    out.push({ tris: [[P(s, -d1), P(s + w, -d1), P(s + w, d1)], [P(s, -d1), P(s + w, d1), P(s, d1)]], col: GLASS, emit: [WARM, lightTheme ? 0.12 : 0.38], emitK: 1.1, mat: "glass", opacity: 1 });
  }
  return out;
}
// four engine cars on struts, diesels idling, propellers turning slowly
const ENG = [];
for (const s of [118, 150]) for (const side of [-1, 1]) { const a = (side * 118 * Math.PI) / 180, r = rRaw(s) + 5.2; ENG.push({ s, side, y: r * Math.sin(a), h: r * Math.cos(a), a, spin: hash(s, side + 3) * 6 }); }
function engineParts(only) {
  const out = [];
  for (const e of ENG) {
    if (only && e !== only) continue;
    const L = 9.5, prof = [[0, 0.01], [0.4, 0.9], [1.4, 1.45], [3.5, 1.6], [6.5, 1.45], [8.7, 0.9], [L, 0.3]];
    out.push(lathe(prof.map((q) => [q[1], q[0]]), lightTheme ? "#c9ced3" : "#a8aeb4", { axis: "x", c: [e.s - 3.5, e.y, e.h], metal: 0.35, rough: 0.42 }));
    // struts up to the hull
    const hs = rRaw(e.s) - 0.3, ha = e.a - e.side * 0.16;
    for (const ds of [-1.5, 3.5]) out.push(tube([[e.s + ds, e.y * 0.98, e.h + 0.8], [e.s + ds - 0.5, hs * Math.sin(ha), hs * Math.cos(ha)]], 0.16, FRAME, { mat: "steel" }));
    out.push(tube([[e.s + 0.5, e.y, e.h + 1.2], [e.s + 1.5, hs * Math.sin(e.a), hs * Math.cos(e.a)]], 0.2, FRAME, { mat: "steel" }));
  }
  return out;
}
function propParts() { const out = []; for (let b = 0; b < 4; b++) { const a = (b / 4) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); out.push(prism([[-0.12, 0.2], [0.12, 0.2], [0.18, 2.9], [-0.04, 3.05]].map((q) => [q[0] * ca - q[1] * sa, q[0] * sa + q[1] * ca]), "x", -0.1, 0.1, "#3b2f26", { mat: "satin" })); } out.push(sphere([0, 0, 0], 0.35, "#6a7078", { mat: "steel" })); return out; }
// the frame under the cover: main rings at the cell ends, lighter rings between, 36 longitudinals, the keel and the axial corridor
function frameChunk(c0, c1) {
  const out = [], sA = c0 < 0 ? 0.8 : CB[c0], sB = c1 > 16 ? SHIP.L - 0.8 : CB[c1];
  const kA = Math.max(0, Math.round(sA / DS)), kB = Math.min(NST - 1, Math.round(sB / DS));
  const ringAt = (s, rad, col) => { const k = Math.round(s / DS), pts = []; for (let j = 0; j <= NSIDE; j++) { const p = hullPt(k, j % NSIDE, 0.55); pts.push([p[0] + (s - STA[k]), p[1], p[2]]); } out.push(tube(pts, rad, col, { mat: "steel" })); };
  for (let c = Math.max(0, c0); c <= Math.min(16, c1); c++) ringAt(CB[c], 0.42, FRAME);
  for (let c = Math.max(0, c0); c < Math.min(16, c1); c++) ringAt(CB[c] + 7, 0.2, FRAME);
  for (let j = 0; j < NSIDE; j++) { const pts = []; for (let k = kA; k <= kB; k += 2) pts.push(hullPt(k, j, 0.45)); if (pts.length > 1) out.push(tube(pts, j % 2 ? 0.14 : 0.22, FRAME, { mat: "steel" })); }
  const keel = []; for (let k = kA; k <= kB; k += 2) { const p = hullPt(k, NSIDE / 2, 1.6); keel.push(p); } if (keel.length > 1) out.push(tube(keel, 0.5, FRAME, { mat: "steel" }));
  if (sB > 18 && sA < 228) { const ax = []; for (let k = Math.max(kA, Math.round(18 / DS)); k <= Math.min(kB, Math.round(228 / DS)); k += 2) ax.push(axisPt(k)); if (ax.length > 1) out.push(tube(ax, 0.55, FRAME, { mat: "steel" })); }
  return out;
}
// the gas cells, as bags inside the frame: fatter the fuller they are
function cellParts(C, g, gas, burning) {
  const out = [], k0 = Math.ceil((C.s0 + 0.6) / DS), k1 = Math.floor((C.s1 - 0.6) / DS), rings = [];
  const f = Math.sqrt(clamp(g / SHIP.FILL, 0, 1.05)) * 0.95;
  // each bag fills the frame round it, whatever shape the frame has been bent into
  for (let k = k0; k <= k1; k++) { const ring = [], tz = (1 - f) * RS[k] * 0.6, ff = f * (0.985 - 0.02 * Math.pow(Math.sin(Math.PI * (STA[k] - C.s0) / 14), 2)), cz = 0.35 * DEF.crush[k], sk = teleS(STA[k]); for (let j = 0; j < 24; j++) { const hp = hullPt(k, Math.round(j * 1.5) % NSIDE, 1.0); ring.push([sk, hp[1] * ff, cz + (hp[2] - cz) * ff + tz]); } rings.push(ring); }
  if (rings.length < 2 || f < 0.04) return out;
  out.push(loft(rings, gas.id === "vac" ? "#1e2228" : gas.col, { mat: "satin", emit: burning ? ["#ffb34a", 0.8] : undefined }));
  return out;
}

// ===================== the field at Lakehurst: sandy grass, pine woods behind, the mooring mast =====================
const SC = D.SCENE;
const MAST = { x: -42, y: 0, h: 22 };
function groundParts() {
  // fine near the mast, where you look; coarse out to the edges of the field, which is big enough to fly about over
  const axis = (a0, n0, n1, a1, fine, coarse) => { const out = []; for (let v = a0; v < n0; v += coarse) out.push(v); for (let v = n0; v < n1; v += fine) out.push(v); for (let v = n1; v <= a1 + 0.01; v += coarse) out.push(v); return out; };
  const XS = axis(SC.x0, SC.nx0, SC.nx1, SC.x1, (SC.nx1 - SC.nx0) / 64, 40), YS = axis(SC.y0, SC.ny0, SC.ny1, SC.y1, (SC.ny1 - SC.ny0) / 40, 30);
  const nx = XS.length - 1, ny = YS.length - 1, P = [], N = [], C = [], I = [];
  const base = lightTheme ? ["#a9ad8e", "#bdb79a", "#8f9a78"] : ["#3c4136", "#4a4a3e", "#323a2f"];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = XS[i], y = YS[j];
    const n1 = hash(i >> 2, j >> 2), n2 = hash(i, j), sand = Math.pow(hash((i + 3) >> 3, (j + 5) >> 3), 2);
    // a worn ring of sand round the mast, where it has been walked and towed for years
    const dm = Math.hypot(x - MAST.x, y - MAST.y), worn = Math.exp(-Math.pow((dm - 26) / 9, 2)) * 0.7 + Math.exp(-dm / 14) * 0.5;
    let col = mixHex(base[0], base[2], n1 * 0.7 + n2 * 0.2);
    col = mixHex(col, base[1], clamp(sand * 0.8 + worn, 0, 1));
    P.push([x, y, 0]); N.push([0, 0, 1]); C.push(col);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 2, d = a + nx + 1; I.push(a, b, c, a, c, d); }
  return [{ mesh: P, idx: I, norm: N, vcol: C, col: base[0], mat: "matte" }];
}
function treeParts() {
  const out = [], dark = lightTheme ? "#4d5f48" : "#1d2820", dark2 = lightTheme ? "#5d6e53" : "#243128", trunk = "#3a2e25";
  for (let i = 0; i < 70; i++) {
    const x = SC.nx0 + 6 + (i / 70) * (SC.nx1 - SC.nx0 - 12) + (hash(i, 1) - 0.5) * 8, y = SC.ny0 + 8 + hash(i, 2) * 22, h = 11 + hash(i, 3) * 9, r = 2.4 + hash(i, 4) * 1.6;
    out.push(cyl(x, y, 0.45, 0, h * 0.35, trunk, 8));
    out.push(lathe([[0.01, h * 1.02], [r * 0.55, h * 0.8], [r * 0.9, h * 0.58], [r * 1.05, h * 0.38], [0.01, h * 0.3]].reverse(), i % 3 ? dark : dark2, { c: [x, y, 0], mat: "matte", seg: 9 }));
  }
  for (let i = 0; i < 24; i++) {      // and a few down the far end, so the field does not stop at a cliff
    const y = SC.ny0 + 30 + (i / 24) * (SC.ny1 - SC.ny0 - 60), x = SC.nx1 + 180 - hash(i, 9) * 16, h = 10 + hash(i, 8) * 8, r = 2.2 + hash(i, 7) * 1.4;
    out.push(cyl(x, y, 0.42, 0, h * 0.35, trunk, 8));
    out.push(lathe([[0.01, h], [r * 0.55, h * 0.8], [r * 0.9, h * 0.58], [r * 1.05, h * 0.38], [0.01, h * 0.3]].reverse(), dark, { c: [x, y, 0], mat: "matte", seg: 9 }));
  }
  // pine woods further off, in clumps, all round the field
  for (let i = 0; i < 320; i++) {
    // the far tree line carried on both ways, and a few stands off at the ends
    const x = i < 300 ? (i % 2 ? SC.x0 + 10 + h01(i, 22) * (SC.nx0 - SC.x0 - 20) : SC.nx1 + 200 + h01(i, 22) * (SC.x1 - SC.nx1 - 210)) : (i % 2 ? SC.x0 + 20 : SC.x1 - 20) + (h01(i, 21) - 0.5) * 30, y = i < 300 ? SC.ny0 + 8 + h01(i, 23) * 22 : SC.ny0 + h01(i, 25) * (SC.y1 - SC.ny0 - 60);
    const h = 11 + h01(i, 26) * 9, r = 2.4 + h01(i, 27) * 1.6;
    out.push(cyl(x, y, 0.45, 0, h * 0.35, trunk, 6));
    out.push(lathe([[0.01, h], [r * 0.55, h * 0.8], [r * 0.9, h * 0.58], [r * 1.05, h * 0.38], [0.01, h * 0.3]].reverse(), i % 2 ? dark : dark2, { c: [x, y, 0], mat: "matte", seg: 7 }));
  }
  return out;
}
// the mooring mast: a braced steel tower with a cone on top for the ship's nose. Its height here is ours
function mastParts() {
  const out = [], m = MAST, col = lightTheme ? "#7f8790" : "#6a727b", hw0 = 3.2, hw1 = 1.0;
  const corner = (z, sx, sy) => { const w = hw0 + ((hw1 - hw0) * z) / m.h; return [m.x + sx * w, m.y + sy * w, z]; };
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sy] of C) out.push(tube([corner(0, sx, sy), corner(m.h, sx, sy)], 0.22, col, { mat: "steel" }));
  for (let z = 0; z < m.h - 0.1; z += 3.6) for (let f = 0; f < 4; f++) { const a = C[f], b = C[(f + 1) % 4]; out.push(tube([corner(z, a[0], a[1]), corner(z + 3.6, b[0], b[1])], 0.09, col, { mat: "steel" })); out.push(tube([corner(z + 3.6, a[0], a[1]), corner(z + 3.6, b[0], b[1])], 0.1, col, { mat: "steel" })); }
  out.push(box(m.x - 2, m.x + 2, m.y - 2, m.y + 2, m.h, m.h + 0.5, col, { mat: "steel" }));
  out.push(lathe([[1.4, 0], [0.9, 1.8], [0.25, 2.6], [0.01, 2.7]], "#a33b2c", { c: [m.x, m.y, m.h + 0.5], mat: "paint", seg: 16 }));
  out.push(box(m.x - 4.5, m.x + 4.5, m.y - 4.5, m.y + 4.5, 0, 0.6, lightTheme ? "#9a9a92" : "#55554f", { mat: "concrete" }));
  return out;
}
function setLight(fire) {
  // dusk after a storm: low cloud, dim, cool, and a little warmth in the west. A fire lights the underside of everything
  const f = clamp(fire, 0, 1);
  if (lightTheme) Object.assign(E.light, { skyL: [0.6, 0.62, 0.66], gndL: [0.34 + 0.25 * f, 0.32 + 0.12 * f, 0.3], keyL: [0.8, 0.77, 0.72] });
  else Object.assign(E.light, { sky: [0.3 + 0.1 * f, 0.33 + 0.04 * f, 0.4], gnd: [0.12 + 0.55 * f, 0.11 + 0.22 * f, 0.1 + 0.04 * f], key: [0.82 + 0.3 * f, 0.74 + 0.12 * f, 0.66] });
}

// ===================== the physics: a rigid ship in pitch and heave, lifting cell by cell =====================
// Each cell lifts (density of air - density of its gas) x its volume x g, at its middle. Gravity at her centre of mass. Air
// pushes back on every slice of her that moves sideways through it (drag coefficient 1 on her width), and she drags the air
// along with her (added mass). The field pushes up where she touches it; past what the frame can take, the frame folds.
const KC = 4e5, CC = 6e4, MU = 0.5, FCRUSH = 3.2e5, FCRUSH_HOT = 2.4e4, CRUSH_MAX = 1.2;      // past 60% of her height folded, the wreckage jams solid
const S = {};
let BODY = null;      // the rigid body being flown: all of her, or only the bow once her back has broken
const BOW_X = -10, CAR_H = 60;      // her nose just short of the mast, the control car about 60 m up (German inquiry)
let START_H = CAR_H;                // where this run starts: the night's 60 m, or anywhere up to cruising height
const CRUSHQ = [];                  // where the frame folded this step, for the wreckage
const MASTS = { bend: 0, dir: 1, hit: false };
function newShip(gasId) {
  const gas = GAS[gasId];
  BODY = bodyOf(SHIP.L + 1);
  Object.assign(S, { brk: null, gas, t: 0, X: BOW_X + BODY.xg - (START_H > 80 ? 120 : 0), Z: START_H + rRaw(46) + 3.4 + BODY.hg, munk: 0, bail: false, hardBreak: false, flown: false, X0: BOW_X + BODY.xg - (START_H > 80 ? 120 : 0), th: 0, vx: 0, vz: 0, w: 0, g: new Float32Array(16).fill(SHIP.FILL),
    lost: new Float32Array(16), fire: null, sparkAt: -1, ground: false, landed: false, impactV: 0, tailDown: false, jet: -1, bowDown: -1, events: [], rest: 0, implode: gasId === "vac" ? 0.0001 : 0,
    pool: { r: 0, v: 0, lit: -1, x: 0, y: 0 }, heavyLeak: 0, lightLeak: 0, maxSink: 0, warned: false, realRun: false, done: false });
  DEF.crush.fill(0); DEF.slump.fill(0); DEF.imp.fill(0); CRUSHQ.length = 0; MASTS.bend = 0; MASTS.hit = false; MASTS.rip = 0; BURN.at.fill(1e9); BURN.active = false; HEAT.fill(0); finCrush = 0;
}
const HEAT = new Float32Array(NST);
let finCrush = 0;
const ev = (name, data) => S.events.push(Object.assign({ name, t: S.t }, data || {}));
const netLift = () => { let b = 0; for (const C of CELLS) b += (RHO_AIR - S.gas.rho) * C.cap * S.g[C.c]; return b - MASS.M; };      // kg, + is up
const grossLiftFull = (gas) => (RHO_AIR - gas.rho) * SHIP.VOL * SHIP.FILL;
// a point of hers, (s, h) in her frame, out in the world; and how it moves when she pitches
const frameNow = () => { const c = Math.cos(S.th), s = Math.sin(S.th); return { c, s, f: [-c, s], u: [s, c] }; };
const toWorld = (F, s, h) => [S.X + (BODY.xg - s) * F.f[0] + (h - BODY.hg) * F.u[0], S.Z + (BODY.xg - s) * F.f[1] + (h - BODY.hg) * F.u[1]];
const jac = (F, s, h) => [(BODY.xg - s) * F.u[0] - (h - BODY.hg) * F.f[0], (BODY.xg - s) * F.u[1] - (h - BODY.hg) * F.f[1]];
// how much of her cover is still on, station by station (for the drag and the added mass)
const COVER = new Float32Array(NST).fill(1);
function coverStep(now) { for (let k = 0; k < NST - 1; k++) { let n = 0; for (let j = 0; j < NSIDE; j++) if (now < BURN.at[k * NSIDE + j] + 0.5) n++; COVER[k] = 0.12 + 0.88 * (n / NSIDE) * (1 - DEF.imp[k] * 0.6); } COVER[NST - 1] = COVER[NST - 2]; }
// the part of a circle of radius r cut off below a chord cr up from its bottom, as a fraction of the circle
const segFrac = (r, cr) => { if (cr <= 0) return 0; if (cr >= 2 * r) return 1; const d = r - cr, A = r * r * Math.acos(clamp(d / r, -1, 1)) - d * Math.sqrt(Math.max(0, r * r - d * d)); return A / (Math.PI * r * r); };
function physStep(dt) {
  const F = frameNow();
  let Fx = 0, Fz = -BODY.M * G, Tq = 0; const sMax = BODY.sMax;
  const push = (s, h, fx, fz) => { const J = jac(F, s, h); Fx += fx; Fz += fz; Tq += fx * J[0] + fz * J[1]; };
  // lift, cell by cell
  for (const C of CELLS) { if (C.sc >= sMax) continue; const b = (RHO_AIR - S.gas.rho) * C.cap * S.g[C.c] * G; if (b !== 0) push(C.sc, 0, 0, b); }
  // water dropped: that much less weight where the tanks were
  if (CTRL.ballast > 0 && BALLAST_AT < sMax) push(BALLAST_AT, -0.88 * RS[Math.round(BALLAST_AT / DS)], 0, CTRL.ballast * G);
  const AE = flyForces(F, push, sMax); Tq += AE.M;
  // the air: drag on each slice moving sideways through it, a little end-on
  let sumCov = 0;
  for (let k = 2; k < NST - 1; k += 4) {
    if (STA[k] >= sMax) break;
    const s = STA[k], J = jac(F, s, 0), vxp = S.vx - CTRL.wind[0] + S.w * J[0], vzp = S.vz - CTRL.wind[1] + S.w * J[1], vn = vxp * F.u[0] + vzp * F.u[1];
    const A = 2 * RS[k] * DS * 4 * COVER[k], d = -0.5 * RHO_AIR * 1.0 * A * Math.abs(vn) * vn; sumCov += COVER[k];
    push(s, 0, d * F.u[0], d * F.u[1]);
  }
  { const va = (S.vx - CTRL.wind[0]) * F.f[0] + (S.vz - CTRL.wind[1]) * F.f[1], d = -0.5 * RHO_AIR * 0.06 * Math.PI * SHIP.R * SHIP.R * Math.abs(va) * va; Fx += d * F.f[0]; Fz += d * F.f[1]; }
  finForces(F, push, jac, sMax, AE);
  // the field
  let touching = false;
  const contact = (s, h, cap, onCrush, floor) => {
    const p = toWorld(F, s, h), fl = floor || 0; if (p[1] >= fl) return 0;
    const J = jac(F, s, h), vz = S.vz + S.w * J[1], vx = S.vx + S.w * J[0], d = fl - p[1];
    let fn = KC * d - CC * vz; if (fn <= 0) return 0;
    if (fn > cap && onCrush && onCrush((fn - cap) / KC, vz, vx, p) !== false) fn = cap;
    touching = true;
    push(s, h, -MU * fn * vx / (Math.abs(vx) + 0.3), fn);
    return fn;
  };
  let tailF = 0;
  for (let k = 2; k < NST - 2; k += 4) {
    if (STA[k] >= sMax) break;
    const r = RS[k], heat = HEAT[k], cap = heat > 0.4 ? FCRUSH_HOT : FCRUSH, j0 = NSIDE / 2;
    // the bottom, and the side that is lowest when she is pitched hard (her nose or tail end)
    const ph = hullPt(k, j0); const fn = contact(ph[0], ph[2], cap, (dz, vz) => { if (DEF.crush[k] >= CRUSH_MAX * RS[k]) return false; for (let q = k - 2; q <= k + 2; q++) if (q >= 0 && q < NST) DEF.crush[q] = Math.min(CRUSH_MAX * RS[q], DEF.crush[q] + dz * (q === k ? 1 : 0.6)); CRUSHQ.push([k, dz, vz]); });
    if (STA[k] > 180) tailF += fn;
  }
  // the lower fin's edge, which folds easily
  if (!S.brk) for (let s = FIN.tip0; s <= FIN.s2; s += 5) { const h = -(rRaw(s) - 0.4 + FIN.span * (s > FIN.s1 ? 0.6 : 1) * (1 - finCrush)); tailF += contact(s, h, 3e4, (dz) => { finCrush = Math.min(0.92, finCrush + dz / FIN.span); }); }
  // the very nose and the very tail
  // the nose, end on into the field: past what the bow frame takes, it concertinas (60 m at most)
  // (only when she is going in nose first: falling flat, the nose just rides down with the rest of her)
  contact(DEF.tele + 1.5, 0, 3e5, (dz, vz, vx) => { const sp = Math.hypot(vz, vx), vf = vx * F.f[0] + vz * F.f[1]; if (DEF.tele >= 60 || sp < 2 || vf < 0.55 * sp) return false; DEF.tele = Math.min(60, DEF.tele + dz * 1.6); CRUSHQ.push([0, dz * 1.6, sp]); });
  mastContact(F, contact, push, dt);
  if (!S.brk) contact(SHIP.L - 1, 0, 1e5, null);
  else { const kb = Math.round(sMax / DS); contact(sMax - 1, -RS[kb] + DEF.crush[kb], 4e6, null); contact(sMax - 1, 0, 4e6, null); }
  // integrate, with the air she carries along: lots of it moving sideways, hardly any moving end on
  // the gas has mass too, and it has to be moved along with her: 16 t of hydrogen, or over 1,100 t of sulphur hexafluoride
  let mG = 0, IG = 0; for (const C of CELLS) { if (C.sc >= sMax) continue; const m = S.gas.rho * C.cap * S.g[C.c]; mG += m; IG += m * ((C.sc - BODY.xg) * (C.sc - BODY.xg) + 0.25 * RS[Math.round(C.sc / DS)] ** 2); }
  const cov = sumCov / Math.max(1, Math.ceil((Math.min(NST, sMax / DS) - 3) / 4)), Mb = BODY.M + mG - (BALLAST_AT < sMax ? CTRL.ballast : 0), mN = Mb + BODY.maN * cov, mA = Mb + BODY.maA * cov, I = BODY.I + IG + BODY.Ia * cov;
  const fF = Fx * F.f[0] + Fz * F.f[1], fU = Fx * F.u[0] + Fz * F.u[1];
  const ax = (fF / mA) * F.f[0] + (fU / mN) * F.u[0], az = (fF / mA) * F.f[1] + (fU / mN) * F.u[1];
  S.vx += ax * dt; S.vz += az * dt; S.w += (Tq / I) * dt;
  S.X += S.vx * dt; S.Z += S.vz * dt; S.th += S.w * dt;
  if (touching && !S.ground) { S.ground = true; S.impactV = Math.max(S.impactV, -S.vz); }
  if (touching) S.impactV = Math.max(S.impactV, Math.max(0, -S.vz));
  if (tailF > 4e4 && S.fire && !S.tailDown) { S.tailDown = true; ev("tailDown"); }
  return touching;
}
// the mooring mast: a 22 m steel tower with a cone on top. If she comes down on it or drives into it, its top goes through the
// cover and into a cell, and is caught in her: it goes where she goes, so the tower is dragged over and folds at its foot, ripping
// along her underside as it goes. Folding a steel tower takes some doing: 0.4 MN against her while it bends (ours)
function mastContact(F, contact, push, dt) {
  if (MASTS.bend > 1.45) return;
  const L = MAST.h + 3.2, top = L * Math.cos(MASTS.bend), mx = MAST.x + L * Math.sin(MASTS.bend) * MASTS.dir;
  for (let k = 1; k < NST - 1; k++) {
    if (STA[k] >= BODY.sMax) break;
    const ph = hullPt(k, NSIDE / 2), p = toWorld(F, ph[0], ph[2]); if (Math.abs(p[0] - mx) > 1.2 || p[1] > top || p[1] < -2) continue;
    const J = jac(F, ph[0], ph[2]), vx = S.vx + S.w * J[0];
    if (!MASTS.hit) { MASTS.hit = true; MASTS.dir = vx < 0 ? -1 : 1; S.events.push({ name: "mast", t: S.t }); if (S.gas.id !== "vac") punch(ph[0], Math.PI, 9, "mast"); }
    if (vx * MASTS.dir > 0.05) { MASTS.bend = Math.min(1.5, MASTS.bend + Math.abs(vx) * dt / L); push(ph[0], ph[2], -MASTS.dir * 4e5, 0); }
    // where the top is inside her, the cover is ripped open
    for (let dj = -2; dj <= 2; dj++) { const id = Math.min(NST - 2, k) * NSIDE + ((NSIDE / 2 + dj + NSIDE) % NSIDE); if (!DEF.tear[id]) { DEF.tear[id] = 1; MASTS.rip = (MASTS.rip || 0) + 1; } }
    if (Math.random() < Math.abs(vx) * dt * 0.8) S.events.push({ name: "mastRip", t: S.t, p: [p[0], 0, Math.max(1, p[1])] });
    // deep in, it meets the keel and the walkway, and pushes back up
    if (top - p[1] > 9) contact(ph[0], ph[2] + 9, 6e5, (dz) => { MASTS.bend = Math.min(1.5, MASTS.bend + dz / 4); }, top);
    break;
  }
}
// gas the crushing squeezes out, and the gas lost to fire
function gasStep(dt) {
  holeLeak(dt);
  for (const C of CELLS) {
    let fr = 0, n = 0; const k0 = Math.ceil(C.s0 / DS), k1 = Math.floor(C.s1 / DS);
    for (let k = k0; k <= k1; k++) { fr += segFrac(RS[k], DEF.crush[k]) + 0.8 * DEF.slump[k] * (1 - segFrac(RS[k], DEF.crush[k])); n++; }
    fr = n ? fr / n : 0; const cap = SHIP.FILL * (1 - clamp(fr, 0, 1)) * (1 - clamp(S.implode, 0, 1));
    if (S.g[C.c] > cap) { const dv = (S.g[C.c] - cap) * C.cap; S.g[C.c] = cap; if (S.gas.rho > RHO_AIR) S.heavyLeak += dv; else if (S.gas.id !== "vac") S.lightLeak += dv; }
    if (S.fire && S.fire.cellAt[C.c] <= S.t) { const rate = SHIP.FILL / S.fire.tauB; S.g[C.c] = Math.max(0, S.g[C.c] - rate * dt); }
  }
}
// ---- fire. The front runs forward and aft from where it starts; each cell it reaches burns out in a few seconds ----
// Hydrogen is anchored to the real night: the first flame forward of the upper fin, the stern ablaze in seconds, the bow
// down a little over half a minute later. Other gases scale with their burning velocity (our scaling, not a measured fire).
function ignite(at) {
  const fl = S.gas.flam;
  if (!fl) { ev("inert"); return false; }
  if (S.fire) return false;
  const k = Math.pow(fl.su / 2.91, 0.6), kv = k * 0.8, s0 = at ?? 186;
  const fire = { t0: S.t, s0, k, tauB: 3.6 / k, cellAt: new Float32Array(16).fill(1e9), front: new Float32Array(NST) };
  // when the front reaches each station: slow for the first few seconds, then fast; faster still going aft
  for (let i = 0; i < NST; i++) {
    const s = STA[i]; let t;
    if (s >= s0) t = (s - s0) / (9 * kv);
    else { const d = s0 - s, d1 = 18; t = d <= d1 ? d / (2.4 * kv) : d1 / (2.4 * kv) + (d - d1) / (7.2 * kv); }
    fire.front[i] = S.t + t;
  }
  for (const C of CELLS) { let tm = 1e9; for (let i = 0; i < NST; i++) if (STA[i] >= C.s0 && STA[i] <= C.s1) tm = Math.min(tm, fire.front[i]); C.s0 <= s0 && s0 <= C.s1 && (tm = S.t); fire.cellAt[C.c] = tm + 0.4 / k; }
  // the cover burns where the front is, from the top down, each panel a little sooner or later than the next
  for (let k2 = 0; k2 < NST - 1; k2++) for (let j = 0; j < NSIDE; j++) {
    const a = (j / NSIDE) * Math.PI * 2, top = (1 - Math.cos(a)) / 2;
    BURN.at[k2 * NSIDE + j] = 0.5 * (fire.front[k2] + fire.front[k2 + 1]) + (top * 1.6 + hash(k2, j) * 0.5) / k;
  }
  BURN.active = true; S.fire = fire; S.sparkAt = S.t; S.bowUp = mApply(window.__Ms || [1,0,0,0,1,0,0,0,1,0,0,99], [0, 0, -2])[2] > 12; ev("ignite");
  return true;
}
function heatStep() {
  if (!S.fire) return;
  for (let k = 0; k < NST - 1; k++) { let bt = 1e9; for (let j = 0; j < NSIDE; j++) bt = Math.min(bt, BURN.at[k * NSIDE + j]); const a = S.t - bt; HEAT[k] = a < 0 ? 0 : a < 1.2 ? a / 1.2 : Math.max(0.1, Math.exp(-(a - 1.2) / 7)); }
  HEAT[NST - 1] = HEAT[NST - 2];
}
// a burnt-out frame on the ground cannot hold itself up: it sags onto the field
function slumpStep(dt) {
  if (!S.fire) return;
  const F = frameNow();
  for (let k = 0; k < NST; k++) { if (HEAT[k] < 0.3 && HEAT[k] > 0 && S.t - BURN.at[k * NSIDE] < 2) continue; if (S.t < BURN.at[k * NSIDE] + 2) continue; let z; if (S.brk && STA[k] >= S.brk.sB) z = mApply(S.brk.Maft, [STA[k], 0, -RS[k] + DEF.crush[k]])[2]; else z = toWorld(F, STA[k], -RS[k] + DEF.crush[k])[1]; if (z < 8) DEF.slump[k] = Math.min(0.82, DEF.slump[k] + dt * 0.16); }
}

// her back breaks: the burnt stern is on the field and the fire is past the middle. From here the bow flies on its own,
// pivoting on the broken end, and the stern lies where it fell (drawn with the matrix it had, settling onto the field)
function breakBack(Ms) {
  if (S.brk || !S.fire || !S.tailDown) return;
  const f = S.fire, ks = Math.round(150 / DS); if (S.t < f.front[ks]) return;
  let sB = 0; for (let k = NST - 1; k >= 0; k--) if (S.t >= f.front[k]) sB = STA[k]; sB = CB[clamp(Math.round((clamp(sB + 6, 95, 150) - 5) / 14), 0, 16)];
  const F = frameNow(), nb = bodyOf(sB), J = jac(F, nb.xg, nb.hg), cw = toWorld(F, nb.xg, nb.hg);
  S.brk = { sB, kB: Math.round(sB / DS), Maft: Ms.slice(), t: S.t, fall: 0 };
  S.vx += S.w * J[0]; S.vz += S.w * J[1]; S.X = cw[0]; S.Z = cw[1]; BODY = nb; ev("break");
}
// the stern, after the break: it drops onto the field round its tail, until the broken end is down too
function aftStep(dt) {
  const B = S.brk; if (!B) return;
  const M = B.Maft, end = mApply(M, [B.sB, 0, -RS[B.kB] + DEF.crush[B.kB]]), tail = mApply(M, [SHIP.L - 20, 0, -RS[Math.round((SHIP.L - 20) / DS)]]);
  if (end[2] > 0.5) {
    const want = Math.atan2(end[2], Math.abs(end[0] - tail[0]) + 1e-3), da = Math.min(want, dt * (0.15 + B.fall * 2.2)); B.fall = Math.min(1, B.fall + dt * 0.8);
    const sg = end[0] < tail[0] ? -1 : 1, R = mRy(sg * da), piv = tail;
    B.Maft = mMul(mT(piv[0], piv[1], piv[2]), mMul(R, mMul(mT(-piv[0], -piv[1], -piv[2]), M)));
  }
  if (tail[2] > 0.5) B.Maft[11] -= Math.min(tail[2], dt * 6);
}
// ===================== flying her: engines, elevators, ballast, valves, weather, holes =====================
// Engines: four Daimler-Benz DB 602 diesels, 900 hp each continuous and reversible, turning 6 m pusher propellers. Thrust is
// power times a propeller efficiency of 0.75 (ours) over airspeed, capped at standstill by what a 6 m propeller can push
// with that power (momentum theory). With the end-on drag the sums already use, flat out comes to about 125 km/h: she did
// 122 to 135. The elevators and fins: areas and lift slopes are our estimates. Munk's moment is real: a long body in a
// flow at an angle is turned further across it, so an airship always wants to go broadside and the fins have to fight it.
const CTRL = { thr: 0, elev: 0, valve: 0, ballast: 0, BALLAST0: 21900, wind: [0, 0], gust: null, holes: [], bolt: null, fly: false };
const ENGINE = { P: 671000, eta: 0.75, D: 6.0, at: 134 };
const T_STATIC = Math.pow(ENGINE.eta * ENGINE.P, 2 / 3) * Math.pow(2 * RHO_AIR * Math.PI * ENGINE.D * ENGINE.D / 4, 1 / 3);      // N per engine
// the horizontal fins, about 760 m² between them; low and stubby, so about 1 of lift per radian. The elevators swing 25 degrees
const FINS = { S: 760, CLa: 1.0, at: 222, Se: 760, CLd: 1.0, eAt: 236, DMAX: 25 * Math.PI / 180 };
const MUNK = 0.85;     // k2 - k1 for a body about six times as long as it is wide (Lamb's coefficients)
// the elevator man: Zeppelins had one, at his own wheel, holding whatever angle he was ordered. He can only do what the
// elevators can: slow, they do almost nothing
const ORDER_MAX = 15 * Math.PI / 180;
const elevatorMan = () => clamp(3.5 * (CTRL.elev * ORDER_MAX - S.th) - 30 * S.w, -1, 1);
const VALVE_Q = 25;    // m³/s per cell with its valve open: ours
const BALLAST_AT = SHIP.L - 77;      // the night's drops were at frame 77, which is 77 m from her stern
function airVel() { return [S.vx - CTRL.wind[0], S.vz - CTRL.wind[1]]; }
function flyForces(F, push, sMax) {
  const [ax, az] = airVel(), va = ax * F.f[0] + az * F.f[1], vn = ax * F.u[0] + az * F.u[1], V2 = va * va + vn * vn, q = 0.5 * RHO_AIR * V2;
  // engines (their cars may have been torn off)
  let n = 0; for (const e of ENG) if (!e.gone) n++;
  if (CTRL.thr !== 0 && n && !S.fire) {
    const tPer = Math.min(ENGINE.eta * ENGINE.P * Math.abs(CTRL.thr) / Math.max(1, Math.abs(va)), T_STATIC * Math.abs(CTRL.thr)) * (CTRL.thr < 0 ? 0.55 : 1), T = Math.sign(CTRL.thr) * tPer * n;
    const kE = Math.round(ENGINE.at / DS); push(ENGINE.at, -0.78 * RS[kE] - 2.5, T * F.f[0], T * F.f[1]);
  }
  if (V2 > 1) {
    // Munk: turns her further across the flow
    const al = Math.atan2(-vn, va), M = q * SHIP.VOL * (sMax / SHIP.L) * MUNK * Math.sin(2 * al);
    S.munk = M; return { M, va, vn, q };
  }
  S.munk = 0; return { M: 0, va, vn, q };
}
// the fins and elevators sit at her tail: lift against the local cross-flow there, and the elevator's push
function finForces(F, push, jac, sMax, aero) {
  if (sMax < FINS.at || finCrush > 0.6) return 0;
  const J = jac(F, FINS.at, 0), [ax, az] = airVel(), vxp = ax + S.w * J[0], vzp = az + S.w * J[1], va = vxp * F.f[0] + vzp * F.f[1], vnF = vxp * F.u[0] + vzp * F.u[1];
  let f = -0.5 * RHO_AIR * FINS.S * FINS.CLa * Math.abs(va) * vnF;
  f = clamp(f, -2.5e6, 2.5e6);
  push(FINS.at, 0, f * F.u[0], f * F.u[1]);
  // elevator up (+) pushes the tail down, so the nose comes up; it works backwards when she is going backwards
  const de = S.fire || (S.ground && S.rest > 0.5) || Math.abs(va) < 1 ? 0 : elevatorMan(); S.elevD = de;
  const fe = -0.5 * RHO_AIR * va * Math.abs(va) * FINS.Se * FINS.CLd * de * FINS.DMAX;
  push(FINS.eAt, 0, fe * F.u[0], fe * F.u[1]);
  return f;
}
// gusts: a sudden wind along her, or a downdraught out of a storm cloud. Ours, for size: 12 m/s and 15 m/s, building and dying over seconds
function windStep(dt) {
  const g = CTRL.gust; let w = [0, 0];
  if (g) { const t = S.t - g.t0, env = t < 0 ? 0 : t < 3 ? sstep(0, 3, t) : t < g.len - 3 ? 1 : sstep(g.len, g.len - 3, t); w = [g.w[0] * env, g.w[1] * env]; if (t > g.len) CTRL.gust = null; }
  CTRL.wind = w;
}
// gas out of a hole: as fast as the pressure on it drives it. The gas in a slack cell is at the outside pressure at its own
// lowest level; going up from there the pressure inside falls more slowly than outside, so the top of a cell of hydrogen
// pushes out at (air - gas density) x g x height. A heavy gas pushes out at the bottom instead.
function holeLeak(dt) {
  for (const H of CTRL.holes) {
    const C = CELLS[H.c], k = clamp(Math.round(H.s / DS), 0, NST - 1), r = RS[k], f = clamp(S.g[C.c], 0, 1), hh = r * Math.cos(H.a), d = S.gas.rho - RHO_AIR;
    if (S.gas.id === "vac" || f <= 0) { H.q = 0; continue; }
    let head = 0;
    if (d < 0) { const hb = r * (1 - 2 * f); head = Math.max(0, hh - hb); } else { const ht = r * (2 * f - 1); head = Math.max(0, ht - hh); }
    const dp = Math.abs(d) * G * head, Q = 0.6 * H.A * Math.sqrt((2 * dp) / Math.max(0.05, S.gas.rho));
    H.q = Q; const dv = Math.min(S.g[C.c] * C.cap, Q * dt); S.g[C.c] -= dv / C.cap;
    if (d < 0) S.lightLeak += dv; else S.heavyLeak += dv;
  }
  if (CTRL.valve > 0 && !S.fire) for (const C of CELLS) { if (S.gas.rho < RHO_AIR) { const dv = Math.min(S.g[C.c] * C.cap, VALVE_Q * dt); S.g[C.c] -= dv / C.cap; S.lightLeak += dv; } }
}
function punch(s, a, A, why) {
  const c = cellOf(s); if (s < CB[0] || s > CB[16]) return null;
  const H = { c, s, a, A, q: 0, why, t: S.t };
  CTRL.holes.push(H);
  // the cover goes where the hole is
  const k = clamp(Math.round(s / DS), 0, NST - 2), j = ((Math.round((a / (Math.PI * 2)) * NSIDE) % NSIDE) + NSIDE) % NSIDE, w = Math.max(1, Math.round(Math.sqrt(A) / 1.8));
  for (let dk = -w; dk <= w; dk++) for (let dj = -w; dj <= w; dj++) { const kk = k + dk, jj = (j + dj + NSIDE) % NSIDE; if (kk >= 0 && kk < NST - 1 && Math.hypot(dk, dj) <= w + 0.3) DEF.tear[kk * NSIDE + jj] = 1; }
  skinRev++;
  return H;
}
// ===================== what comes off her when she hits something =====================
// Engine cars, the control car and the side fins tear away as rigid bodies of their own: they keep the speed they had, tumble,
// bounce (a quarter of the speed back) and slide (friction 0.6) until they stop. Torn-off girders, shredded cover and clods of
// the field fly out wherever the frame is folding, and the field keeps the gouges. Restitution and friction are ours.
const WRECK = { bodies: [], shards: [], scraps: [], scars: [], scarRev: 0, sideFins: false, carGone: false };
// a rigid body: p (its middle, world), v, R (3x3), w (world), mass, a scalar inertia, the corners it touches the ground with
function rigidFrom(Mship, cLocal, corners, m, key, parts, extra) {
  const p = mApply(Mship, cLocal), R = [Mship[0], Mship[1], Mship[2], Mship[3], Mship[4], Mship[5], Mship[6], Mship[7], Mship[8]];
  let r2 = 0; for (const q of corners) r2 += (q[0] - cLocal[0]) ** 2 + (q[1] - cLocal[1]) ** 2 + (q[2] - cLocal[2]) ** 2; r2 /= corners.length;
  const b = Object.assign({ p, v: [0, 0, 0], R, w: [0, 0, 0], m, I: m * r2 * 0.6, c: cLocal, corners, key, parts, rest: 0, t: S.t }, extra || {});
  WRECK.bodies.push(b); return b;
}
const rot = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function bodyStep(b, dt) {
  if (b.rest > 1.5) return;
  b.v[2] -= G * dt;
  const dragK = Math.exp(-0.05 * dt); b.v = b.v.map((x) => x * dragK); b.w = b.w.map((x) => x * Math.exp(-0.4 * dt));
  for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt;
  // R += [w]x R dt, then square it up again
  const W = b.w, R = b.R, dR = (r0, r1, r2) => [W[1] * r2 - W[2] * r1, W[2] * r0 - W[0] * r2, W[0] * r1 - W[1] * r0];
  for (let c = 0; c < 3; c++) { const col = [R[c], R[3 + c], R[6 + c]], d = dR(col[0], col[1], col[2]); R[c] += d[0] * dt; R[3 + c] += d[1] * dt; R[6 + c] += d[2] * dt; }
  { const x = gNorm([R[0], R[3], R[6]]); let y = [R[1], R[4], R[7]]; const dp = x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; y = gNorm([y[0] - dp * x[0], y[1] - dp * x[1], y[2] - dp * x[2]]); const z = cross3(x, y); b.R = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; }
  // the field: an impulse at each corner that is in it
  let touching = false;
  for (const q of b.corners) {
    const r = rot(b.R, [q[0] - b.c[0], q[1] - b.c[1], q[2] - b.c[2]]), z = b.p[2] + r[2]; if (z >= 0) continue;
    touching = true; b.p[2] -= z * 0.6;
    const vc = [b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], b.v[2] + b.w[0] * r[1] - b.w[1] * r[0]];
    if (vc[2] >= 0) continue;
    const rn2 = cross3(r, [0, 0, 1]), kN = 1 / b.m + (rn2[0] ** 2 + rn2[1] ** 2 + rn2[2] ** 2) / b.I, j = (-(1 + 0.25) * vc[2]) / kN;
    let imp = [0, 0, j];
    const vt = [vc[0], vc[1], 0], vtl = Math.hypot(vt[0], vt[1]);
    if (vtl > 1e-4) { const t = [vt[0] / vtl, vt[1] / vtl, 0], rt = cross3(r, t), kT = 1 / b.m + (rt[0] ** 2 + rt[1] ** 2 + rt[2] ** 2) / b.I, jt = Math.min(0.6 * j, vtl / kT); imp = [-t[0] * jt, -t[1] * jt, j]; }
    for (let i = 0; i < 3; i++) b.v[i] += imp[i] / b.m;
    const ti = cross3(r, imp); for (let i = 0; i < 3; i++) b.w[i] += ti[i] / b.I;
    if (-vc[2] > 4) { for (let n = 0; n < 3; n++) dust([b.p[0] + r[0], b.p[1] + r[1], 0.5], [(rn() - 0.5) * 6, (rn() - 0.5) * 6, 1 + rn() * 3], 2 + rn() * 2); clods([b.p[0] + r[0], b.p[1] + r[1], 0.3], -vc[2] * 0.5, 3); scar(b.p[0] + r[0], b.p[1] + r[1], 3 + rn() * 3, 2 + rn() * 2, Math.atan2(b.v[1], b.v[0])); }
  }
  const sp = Math.hypot(b.v[0], b.v[1], b.v[2]) + Math.hypot(b.w[0], b.w[1], b.w[2]) * 3;
  b.rest = touching && sp < 0.35 ? b.rest + dt : 0;
}
const bodyM = (b) => { const c = rot(b.R, b.c); return [b.R[0], b.R[1], b.R[2], b.R[3], b.R[4], b.R[5], b.R[6], b.R[7], b.R[8], b.p[0] - c[0], b.p[1] - c[1], b.p[2] - c[2]]; };
// the bits that fly: girders (drawn as lines), shreds of cover (little flapping triangles), and clods of earth
function shard(p, v) { if (WRECK.shards.length > 140) WRECK.shards.shift(); const L = 2 + rn() * 5, d = gNorm([rn() - 0.5, rn() - 0.5, rn() - 0.5]); WRECK.shards.push({ p: p.slice(), v, d, L, w: [(rn() - 0.5) * 8, (rn() - 0.5) * 8, (rn() - 0.5) * 8], t: 0, rest: false }); }
function scrap(p, v) { if (WRECK.scraps.length > 160) WRECK.scraps.shift(); WRECK.scraps.push({ p: p.slice(), v, a: rn() * 6, s: 1.2 + rn() * 2.4, t: 0, ph: rn() * 6, col: PANEL_COL[(rn() * PANEL_COL.length) | 0] }); }
function clods(p, vUp, n) { for (let i = 0; i < n; i++) spawn({ p: [p[0] + (rn() - 0.5) * 3, p[1] + (rn() - 0.5) * 3, p[2]], v: [(rn() - 0.5) * vUp, (rn() - 0.5) * vUp, vUp * (0.4 + rn() * 0.8)], max: 1.6 + rn(), r0: 0.5 + rn() * 0.6, r1: 0.45, kind: 0, col: lightTheme ? "#7a6a50" : "#3b3228", a: 0.95, buoy: -16, drag: 0.15 }); }
function scar(x, y, len, wid, ang) { if (WRECK.scars.length > 90) WRECK.scars.shift(); WRECK.scars.push([x, y, len, wid, ang, rn()]); WRECK.scarRev++; }
function shardStep(dt) {
  for (const q of WRECK.shards) {
    if (q.rest) continue; q.t += dt; q.v[2] -= G * dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt;
    const wd = q.w, a = Math.hypot(wd[0], wd[1], wd[2]) * dt; if (a > 0) { const ax = gNorm(wd), c = Math.cos(a), s = Math.sin(a), d = q.d, dot = ax[0] * d[0] + ax[1] * d[1] + ax[2] * d[2], cr = cross3(ax, d); q.d = [d[0] * c + cr[0] * s + ax[0] * dot * (1 - c), d[1] * c + cr[1] * s + ax[1] * dot * (1 - c), d[2] * c + cr[2] * s + ax[2] * dot * (1 - c)]; }
    const zl = q.p[2] - Math.abs(q.d[2]) * q.L * 0.5; if (zl < 0) { q.p[2] -= zl; q.v = [q.v[0] * 0.35, q.v[1] * 0.35, Math.abs(q.v[2]) * 0.2]; q.w = q.w.map((x) => x * 0.4); if (Math.hypot(...q.v) < 0.6) { q.rest = true; q.d = gNorm([q.d[0], q.d[1], q.d[2] * 0.15]); q.p[2] = Math.abs(q.d[2]) * q.L * 0.5 + 0.1; } }
  }
  for (const q of WRECK.scraps) {
    q.t += dt; if (q.p[2] <= 0.15) continue;
    // cover is light and wide: it falls at a couple of metres a second, sliding and flapping as it goes
    const k = Math.exp(-1.6 * dt); q.v[0] = WIND[0] + (q.v[0] - WIND[0]) * k; q.v[1] = WIND[1] + (q.v[1] - WIND[1]) * k; q.v[2] = -2.2 + (q.v[2] + 2.2) * k;
    q.v[0] += Math.sin(q.t * 5 + q.ph) * 3 * dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; q.a += dt * (1.5 + Math.sin(q.t * 3 + q.ph)); if (q.p[2] < 0.15) q.p[2] = 0.15;
  }
}
function wreckDraw(objs) {
  for (const b of WRECK.bodies) objs.push({ cache: b.key, rev: 0, m: bodyM(b), parts: b.parts });
  const girderCol = lightTheme ? "#6e757c" : "#9aa1a8";
  for (const q of WRECK.shards) { const h = q.L / 2, a = [q.p[0] - q.d[0] * h, q.p[1] - q.d[1] * h, q.p[2] - q.d[2] * h], b = [q.p[0] + q.d[0] * h, q.p[1] + q.d[1] * h, q.p[2] + q.d[2] * h]; E.line(a, b, 2.2, girderCol, 0.95, false); }
  if (WRECK.scraps.length) {
    const T = [];
    for (const q of WRECK.scraps) { const c = Math.cos(q.a), s = Math.sin(q.a), fl = q.p[2] > 0.2 ? 0.6 + 0.4 * Math.sin(q.t * 9 + q.ph) : 0.08, S2 = q.s; T.push([[q.p[0] + c * S2, q.p[1] + s * S2, q.p[2] + fl], [q.p[0] - s * S2 * 0.8, q.p[1] + c * S2 * 0.8, q.p[2] - fl * 0.5], [q.p[0] - c * S2 * 0.9, q.p[1] - s * S2 * 0.6, q.p[2] + 0.1]]); }
    objs.push({ parts: [{ tris: T, col: SKIN, mat: "satin", metal: 0.25, rough: 0.5, two: true }] });
  }
  if (WRECK.scars.length) objs.push({ cache: "scars", rev: WRECK.scarRev, parts: () => [{ tris: WRECK.scars.flatMap(([x, y, L, w, a, n]) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + c * u - s * v, y + s * u + c * v, 0.06 + n * 0.02]; return [[P(-L, -w * 0.6), P(L, -w), P(L, w)], [P(-L, -w * 0.6), P(L, w), P(-L, w * 0.6)]]; }), col: lightTheme ? "#6f6249" : "#221d17", mat: "matte", flat: true }] });
}
// where the frame folded this step: throw out girders and cover in proportion, and gouge the field
function crushFx(F, Mfor, k, dz, vImp) {
  const sp = Math.abs(vImp);
  if (sp < 1.5 || dz < 0.002) return;
  const s = STA[k], hp = hullPt(k, NSIDE / 2), p = mApply(Mfor(s), hp), n = Math.min(6, dz * 6 + sp * 0.15);
  const vs = [S.vx, 0, S.vz];
  for (let i = 0; i < n; i++) {
    if (rn() < 0.12 * sp / 6) shard([p[0] + (rn() - 0.5) * 6, (rn() - 0.5) * RS[k] * 1.6, Math.max(1, p[2] + rn() * 4)], [vs[0] * 0.5 + (rn() - 0.5) * sp, (rn() - 0.5) * sp * 1.2, sp * (0.3 + rn() * 0.6)]);
    if (rn() < 0.2 * sp / 6) scrap([p[0] + (rn() - 0.5) * 8, (rn() - 0.5) * RS[k] * 1.8, Math.max(1, p[2] + rn() * 6)], [vs[0] * 0.5 + (rn() - 0.5) * 4, (rn() - 0.5) * 6, 2 + rn() * sp * 0.4]);
    if (rn() < 0.3) dust([p[0] + (rn() - 0.5) * 8, (rn() - 0.5) * RS[k] * 2, 1], [(rn() - 0.5) * 6, (rn() - 0.5) * 10, 1 + rn() * 3], 3 + rn() * 4);
  }
  if (sp > 4) clods([p[0], (rn() - 0.5) * RS[k], 0.5], sp * 0.45, Math.min(5, 1 + sp * 0.2));
  if (rn() < 0.5) scar(p[0] + (rn() - 0.5) * 4, (rn() - 0.5) * RS[k] * 0.9, 2 + dz * 6 + Math.abs(S.vx) * 0.4, 1 + rn() * 2, Math.atan2(0.02, 1) + (rn() - 0.5) * 0.2);
  // the cover tears where it folds hardest
  if (DEF.crush[k] > 0.18 * RS[k]) for (let t = 0; t < 2 + sp * 0.3; t++) { const jj = (NSIDE / 2 + Math.round((rn() - 0.5) * NSIDE * (0.3 + DEF.crush[k] / RS[k] * 0.5)) + NSIDE) % NSIDE, kk = clamp(k + Math.round((rn() - 0.5) * 6), 0, NST - 2); DEF.tear[kk * NSIDE + jj] = 1; }
}
// does anything hung under her hit the field hard enough to come off?
function tearOff(F, Mfor) {
  ENG.forEach((e, i) => {
    if (e.gone) return;
    const k = Math.round(e.s / DS), M = Mfor(e.s), cz = mApply(M, [e.s, e.y, e.h - 1.6 + dropAt(k, e.h)])[2], J = jac(F, e.s, e.h), vz = S.vz + S.w * J[1], vx = S.vx + S.w * J[0];
    if (cz < 0.4 && Math.hypot(vx, vz) > 5 || DEF.crush[k] > 0.5 * RS[k]) {
      e.gone = true; const c = [e.s, e.y, e.h], co = [[e.s - 3.5, e.y, e.h - 1.6], [e.s + 6, e.y, e.h - 1.6], [e.s - 3.5, e.y, e.h + 1.6], [e.s + 6, e.y, e.h + 1.6], [e.s + 1, e.y - 1.6, e.h], [e.s + 1, e.y + 1.6, e.h], [e.s + 6.2, e.y, e.h + 3], [e.s + 6.2, e.y, e.h - 3]];
      const b = rigidFrom(mMul(M, mT(0, 0, dropAt(k, e.h))), c, co, MASS.liftH2 * 0.0125, "engW" + i, () => engineParts(e), { prop: e });
      b.v = [vx + (rn() - 0.5) * 3, e.side * (2 + rn() * 3), Math.max(1.5, -vz * 0.3)]; b.w = [(rn() - 0.5) * 1.5, (rn() - 0.5) * 1.5, (rn() - 0.5) * 2];
      for (let n = 0; n < 6; n++) shard(mApply(M, [e.s, e.y * 0.6, e.h + 2]), [vx + (rn() - 0.5) * 6, (rn() - 0.5) * 6, 2 + rn() * 4]);
      S.events.push({ name: "carOff", t: S.t, what: "eng" });
    }
  });
  if (!WRECK.carGone) {
    const k = Math.round(46 / DS), M = Mfor(46), bz = mApply(M, [46, 0, -rRaw(46) - 3.3 + dropAt(k, -rRaw(46))])[2], J = jac(F, 46, -rRaw(46)), vz = S.vz + S.w * J[1], vx = S.vx + S.w * J[0];
    if (bz < 0.3 && Math.hypot(vx, vz) > 6.5) {
      WRECK.carGone = true; const h0 = -rRaw(46) - 1.2, co = [[38, -1.9, h0 - 2], [54, -1.9, h0 - 2], [38, 1.9, h0 - 2], [54, 1.9, h0 - 2], [40, 0, h0 + 1.6], [52, 0, h0 + 1.6]];
      const b = rigidFrom(M, [46, 0, h0], co, MASS.liftH2 * 0.008, "carW", () => carParts("car"));
      b.v = [vx * 0.6, (rn() - 0.5) * 2, Math.max(1, -vz * 0.25)]; b.w = [(rn() - 0.5) * 0.6, 0.5 * Math.sign(vx || 1), (rn() - 0.5) * 0.8];
      S.events.push({ name: "carOff", t: S.t, what: "car" });
    }
  }
}
// the side fins: they snap off when her tail comes down hard
function finsOff(F, Mt, vTail) {
  if (WRECK.sideFins || vTail < 12) return;
  WRECK.sideFins = true;
  for (const sg of [1, -1]) {
    const yy = sg * (rRaw(225) + 6), co = [[FIN.s0, sg * rRaw(FIN.s0), 0], [FIN.s2, sg * 2, 0], [FIN.tip0, yy + sg * 6, 0], [FIN.s2, yy + sg * 3, 0], [FIN.s1, yy, 0.9], [FIN.s1, yy, -0.9]];
    const b = rigidFrom(Mt, [225, yy, 0], co, 4000, "finW" + sg, () => finParts(sg > 0 ? "stb" : "port"));
    b.v = [S.vx + (rn() - 0.5) * 3, sg * (3 + rn() * 4), 2 + rn() * 3]; b.w = [sg * (1 + rn()), (rn() - 0.5), (rn() - 0.5) * 2];
  }
  S.events.push({ name: "finsOff", t: S.t });
}
function wreckReset() { WRECK.bodies.length = 0; WRECK.shards.length = 0; WRECK.scraps.length = 0; WRECK.scars.length = 0; WRECK.scarRev++; WRECK.sideFins = false; WRECK.carGone = false; for (const e of ENG) e.gone = false; DEF.tele = 0; DEF.tear.fill(0); CTRL.holes.length = 0; CTRL.gust = null; CTRL.wind = [0, 0]; CTRL.bolt = null; CTRL.ballast = 0; CTRL.valve = 0; }

// ===================== flame, smoke, embers, dust, and gas you would not normally see =====================
const PARTS = [];
const MAXP = still.matches ? 380 : 1150;
const WIND = [1.4, 0.9];      // a light breeze; the smoke leans with it
const FLAME = ["#ffe2a0", "#ffae55", "#ff7a26", "#d6431a", "#5e1a0b"];
const SMOKE = lightTheme ? ["#4a4744", "#7d7a76"] : ["#1f1d1c", "#3d3a37"];
function spawn(o) { if (PARTS.length >= MAXP) { if (o.kind !== 1 || rn() < 0.5) return; PARTS.splice((rn() * PARTS.length) | 0, 1); } PARTS.push(Object.assign({ life: 0, buoy: 0, drag: 0.6, flut: 0, add: false, kind: 0, a: 1 }, o)); }
const flameCol = (t) => { const x = clamp(t, 0, 0.999) * (FLAME.length - 1), i = Math.floor(x); return mixHex(FLAME[i], FLAME[i + 1], x - i); };
function flame(p, v, size, life, hot) { spawn({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], max: life, r0: size * 0.55, r1: size * (1.5 + rn() * 0.6), kind: 1, add: true, fire: true, hot: hot ?? 1, buoy: 9 + rn() * 6, drag: 1.1 }); }
function smoke(p, v, size, life, dark) { spawn({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], max: life, r0: size, r1: size * (3 + rn() * 1.5), kind: 0, col: dark ? SMOKE[0] : SMOKE[1], a: 0.55 + rn() * 0.25, buoy: 3 + rn() * 2, drag: 0.5 }); }
function ember(p, v) { spawn({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], max: 2.5 + rn() * 3, r0: 0.5 + rn() * 0.7, r1: 0.25, kind: 1, add: true, ember: true, buoy: -6, drag: 0.9, flut: 3 }); }
function dust(p, v, size) { spawn({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], max: 3 + rn() * 2, r0: size, r1: size * 3, kind: 0, col: lightTheme ? "#b9ad92" : "#5a5446", a: 0.55, buoy: 0.6, drag: 1.2 }); }
function haze(p, col) { spawn({ p: [p[0], p[1], p[2]], v: [(rn() - 0.5) * 1.5, (rn() - 0.5) * 1.5, 0.15], max: 5 + rn() * 3, r0: 6 + rn() * 5, r1: 14 + rn() * 8, kind: 0, col, a: 0.18, buoy: -0.05, drag: 0.4, pool: true }); }
function fxStep(dt) {
  for (let i = PARTS.length - 1; i >= 0; i--) {
    const q = PARTS[i]; q.life += dt; if (q.life >= q.max) { PARTS.splice(i, 1); continue; }
    const t = q.life / q.max, k = Math.exp(-q.drag * dt);
    q.v[0] = WIND[0] + (q.v[0] - WIND[0]) * k; q.v[1] = WIND[1] + (q.v[1] - WIND[1]) * k; q.v[2] = q.v[2] * k + (q.ember ? -9.8 * 0.35 : q.buoy * (1 - t)) * dt;
    if (q.flut) { q.v[0] += Math.sin(q.life * 7 + i) * q.flut * dt; q.v[1] += Math.cos(q.life * 5 + i) * q.flut * dt; }
    for (let a = 0; a < 3; a++) q.p[a] += q.v[a] * dt;
    if (q.p[2] < 0.3) { q.p[2] = 0.3; if (q.v[2] < 0) q.v[2] = q.ember ? 0 : -q.v[2] * 0.2; }
  }
}
function fxDraw() {
  for (const q of PARTS) {
    const t = q.life / q.max, r = q.r0 + (q.r1 - q.r0) * Math.pow(t, 0.6);
    if (q.fire) { const a = (t < 0.12 ? t / 0.12 : 1) * Math.pow(1 - t, 1.4) * 0.55 * q.hot; E.sprite(q.p, r, flameCol(t * 0.85 + (1 - q.hot) * 0.3), a, true, 1); }
    else if (q.ember) E.sprite(q.p, r, t < 0.6 ? "#ffc56a" : "#ff6a2a", (1 - t) * 0.95, true, 1);
    else { const a = q.a * (t < 0.15 ? t / 0.15 : 1) * (1 - t); E.sprite(q.p, r, q.col, a, false, 0); }
  }
}
// what the fire throws out each frame: flame from the burning cover and the burning gas, smoke above, embers falling
let jetT = -1;
function fireEmit(dt, F, M, matFor) {
  if (!S.fire) return 0;
  let heatTot = 0; const now = S.t;
  const W3 = (s, y, h) => mApply(matFor(s), [s, y, h]);
  // burning cells: the gas going up as fire, from the top of each cell, as fast as the cell empties
  for (const C of CELLS) {
    if (S.fire.cellAt[C.c] > now || S.g[C.c] <= 0.002) continue;
    const vol = (C.cap / 17000) * Math.min(1, S.g[C.c] / 0.2), n = Math.round((3 + 9 * vol) * dt * 60 * (still.matches ? 0.3 : 1)); heatTot += vol;
    for (let i = 0; i < n; i++) {
      const s = C.s0 + rn() * (C.s1 - C.s0), k = clamp(Math.round(s / DS), 0, NST - 1), a = (rn() - 0.5) * Math.PI * (0.6 + 0.9 * S.fire.k), r = RS[k] * (0.45 + 0.55 * rn());
      const p = W3(s, r * Math.sin(a), r * Math.cos(a));
      flame(p, [(rn() - 0.5) * 5, (rn() - 0.5) * 5, 6 + rn() * 10 * S.fire.k], 3.5 + rn() * 6 * Math.sqrt(vol), 0.8 + rn() * 1.1, 0.75 + 0.25 * S.fire.k);
      if (rn() < 0.55) smoke([p[0], p[1], p[2] + 8], [(rn() - 0.5) * 2, (rn() - 0.5) * 2, 4 + rn() * 3], 6 + rn() * 6, 7 + rn() * 5, rn() < 0.75);
    }
  }
  // the burning cover and frame: where the fire front is, and the wreck smouldering after
  for (let tries = 0; tries < (still.matches ? 6 : 26); tries++) {
    const k = (rn() * (NST - 1)) | 0, j = (rn() * NSIDE) | 0, bt = BURN.at[k * NSIDE + j], a = now - bt;
    if (a < 0 || a > 14) continue;
    const ph = hullPt(k, j), p = W3(ph[0], ph[1], ph[2]), hot = a < 1.5 ? 1 : Math.exp(-(a - 1.5) / 5);
    if (rn() < hot) flame(p, [(rn() - 0.5) * 3, (rn() - 0.5) * 3, 3 + rn() * 4], 2 + rn() * 3.5 * hot, 0.6 + rn() * 0.8, 0.6 + 0.4 * hot);
    if (rn() < 0.12 * hot) ember(p, [(rn() - 0.5) * 4, (rn() - 0.5) * 4, rn() * 3]);
    if (rn() < 0.09) smoke(p, [(rn() - 0.5) * 2, (rn() - 0.5) * 2, 3], 3 + rn() * 3, 6 + rn() * 5, true);
    heatTot += 0.04 * hot;
  }
  // flame out of the nose when the tail hits the ground: the gas still in the bow driven forward through her
  if (jetT >= 0 && now - jetT < 2.8) {
    const tip = W3(-1.5, 0, 0), fw = [M[0] * -1, M[3] * -1, M[6] * -1], up = [M[2], M[5], M[8]], kk = 1 - (now - jetT) / 2.8;
    for (let i = 0; i < Math.round(14 * kk * dt * 60); i++) { const sp = 18 + rn() * 22; flame([tip[0] + (rn() - 0.5) * 3, tip[1] + (rn() - 0.5) * 3, tip[2] + (rn() - 0.5) * 3], [fw[0] * sp + up[0] * 4 + (rn() - 0.5) * 6, fw[1] * sp + (rn() - 0.5) * 6, fw[2] * sp + up[2] * 4 + (rn() - 0.5) * 6], 4 + rn() * 5, 0.7 + rn() * 0.6, 1); }
    heatTot += kk;
  }
  return heatTot;
}
// a propane cloud on the field: heavy gas creeping out from the wreck, drawn so you can see it (you could not, really)
function poolStep(dt, F) {
  const P = S.pool;
  if (S.heavyLeak > 0) { if (P.v === 0) { const c = toWorld(F, MASS.xg, -10); P.x = c[0]; P.y = 0; } P.v += S.heavyLeak; S.heavyLeak = 0; }
  if (P.v <= 0) return;
  const want = Math.min(190, Math.sqrt(P.v / (Math.PI * 1.5)));
  P.r = Math.min(want, P.r + dt * 3.2);
  if (P.lit < 0 && rn() < dt * 8) for (let i = 0; i < 3; i++) { const a = rn() * Math.PI * 2, d = Math.sqrt(rn()) * P.r; haze([P.x + d * Math.cos(a), P.y + d * Math.sin(a), 1 + rn() * 2.5], mixHex(S.gas.col, lightTheme ? "#ffffff" : "#c9d2da", 0.5)); }
  if (P.lit >= 0) {
    const ft = S.t - P.lit, fr = Math.min(P.r, ft * 11);
    for (let i = 0; i < Math.round(22 * dt * 60); i++) { const a = rn() * Math.PI * 2, d = fr - rn() * Math.min(fr, 14); if (d < 0) continue; flame([P.x + d * Math.cos(a), P.y + d * Math.sin(a), 0.8 + rn() * 2], [0, 0, 4 + rn() * 6], 3 + rn() * 4, 0.6 + rn() * 0.7, 1); }
    if (fr >= P.r && ft > P.r / 11 + 1.5) { P.v = 0; P.r = 0; }
    return Math.min(1, fr / 60);
  }
  return 0;
}

// ===================== Gertie on the nose, off the nose, and walking away =====================
const KIT = gertieKit("stand", 1), KIT_W = gertieKit("walk", 1);
const LEGS = []; for (const lx of G_B.legX) for (const sd of [-1, 1]) LEGS.push(gertieLeg(lx, sd));
const HARN = gertieHarness();
// her parachute: one round canopy 2.4 m across, about the size of a big beach umbrella, with her face on it. Far too small.
// Drag coefficient 0.8 on that area, plus her own drag (1 x about 2 m²). To come down at 6 m/s she would need about 378 m²
const CHUTE = { n: 1, D0: 2.4, CD: 0.8, COW_CDA: 2.0 };
CHUTE.A = Math.PI * Math.pow(CHUTE.D0 / 2, 2);
CHUTE.vd = Math.sqrt((2 * GERTIE.MASS * G) / (RHO_AIR * (CHUTE.CD * CHUTE.A + CHUTE.COW_CDA)));
CHUTE.need = (2 * GERTIE.MASS * G) / (RHO_AIR * CHUTE.CD * 36);
const COW = {};
function newCow() { Object.assign(COW, { crater: null, mode: "nose", p: [0, 0, 0], v: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, spin: 0, t0: 0, open: 0, land: -1, walkPh: 0, walked: 0, hat: "on", hatP: null, hatV: null, hatSpin: 0, hatBurn: false, hatFlat: null, smoke: false, chuteFold: 0, dir: [0, 1] }); }
// her matrix on the nose: on top of the hull at COW_AT, tilted to the slope there, facing forward. Her x is the ship's -s
function cowOnNose(Ms) {
  const a = Math.atan(dR(COW_AT)) + 0.06, h0 = rRaw(COW_AT) - 0.45;
  return mMul(Ms, mMul(mT(teleS(COW_AT), 0, h0 * (DEF.tele > 0 ? 0.9 : 1)), mMul([Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0], [-COW_S, 0, 0, 0, -COW_S, 0, 0, 0, COW_S, 0, 0, 0])));
}
const cowFree = () => mMul(mT(COW.p[0], COW.p[1], COW.p[2]), mMul(mRz(COW.yaw), mMul(mRy(COW.pitch), mMul(mRx(COW.roll), mS(COW_S)))));
function cowStep(dt, Ms, shipInfo) {
  const C = COW;
  if (C.mode === "nose") {
    const M = cowOnNose(Ms), p = mApply(M, [0, 0, 0]);
    // the ship is falling and there is room under her: off she goes, and out come the chutes
    if (((!S.fire && shipInfo.sink > 5 && CTRL.thr === 0) || S.bail) && p[2] > 22) {
      C.mode = "jump"; C.t0 = S.t; C.p = p; const tc = E.cam().t, tl = Math.hypot(tc[0], tc[1]) || 1; C.v = [shipInfo.v[0] - 3 + (tc[0] / tl) * 7, shipInfo.v[1] + (tc[1] / tl) * 7, shipInfo.v[2] + 5];
      const fw = [M[0], M[3]], l = Math.hypot(fw[0], fw[1]) || 1; C.yaw = Math.atan2(fw[1] / l, fw[0] / l); C.pitch = 0.2; ev("jump");
    }
    // the wreck has stopped moving: she climbs down and walks out of it
    if (S.rest > 2.4 && (S.ground || S.fire)) {
      C.mode = "hop"; C.t0 = S.t; C.p = p; const fw = [M[0], M[3]], l = Math.hypot(fw[0], fw[1]) || 1; C.yaw = Math.atan2(fw[1] / l, fw[0] / l);
      const t = E.cam().t, tl = Math.hypot(t[0], t[1]) || 1; C.dir = [t[0] / tl, t[1] / tl];
      C.hopFrom = p.slice(); C.hopTo = [p[0] + fw[0] / l * 16 + C.dir[0] * 8, p[1] + fw[1] / l * 16 + C.dir[1] * 8, 0];
    }
    return M;
  }
  if (C.mode === "jump" || C.mode === "chute") {
    const t = S.t - C.t0;
    if (C.mode === "jump" && t > 1.1) { C.mode = "chute"; C.open = 0; ev("chute"); }
    if (C.mode === "chute") C.open = Math.min(1, C.open + dt / 0.6);
    const cda = CHUTE.COW_CDA + (C.mode === "chute" ? CHUTE.CD * CHUTE.A * Math.pow(C.open, 2) : 0);
    const rel = [C.v[0] - WIND[0], C.v[1] - WIND[1], C.v[2]], sp = Math.hypot(rel[0], rel[1], rel[2]), k = (0.5 * RHO_AIR * cda * sp) / GERTIE.MASS;
    for (let a = 0; a < 3; a++) C.v[a] -= rel[a] * k * dt;
    C.v[2] -= G * dt;
    for (let a = 0; a < 3; a++) C.p[a] += C.v[a] * dt;
    C.pitch += (0 - C.pitch) * Math.min(1, dt * 2); C.roll = 0.08 * Math.sin(S.t * 1.7) * C.open;
    if (C.p[2] <= 0) {
      C.p[2] = 0; C.landV = Math.hypot(C.v[0], C.v[1], C.v[2]); C.mode = "landed"; C.land = S.t; C.roll = 0; C.pitch = 0; C.v = [0, 0, 0]; ev("landed", { v: C.landV });
      // she is fine. The field is not
      C.crater = [C.p[0], C.p[1]]; shake = Math.min(12, C.landV * 0.3);
      for (let i = 0; i < 34; i++) { const a = rn() * Math.PI * 2, sp2 = 6 + rn() * 14; dust([C.p[0] + Math.cos(a) * 4, C.p[1] + Math.sin(a) * 4, 1 + rn() * 2], [Math.cos(a) * sp2, Math.sin(a) * sp2, 4 + rn() * 10], 3 + rn() * 4); }
    }
    return cowFree();
  }
  if (C.mode === "landed") { if (S.t - C.land > 0.5) C.chuteFold = Math.min(1, C.chuteFold + dt / 1.6); return cowFree(); }
  if (C.mode === "hop") {
    const t = clamp((S.t - C.t0) / 1.3, 0, 1), e = t * t * (3 - 2 * t);
    for (let a = 0; a < 2; a++) C.p[a] = lerp(C.hopFrom[a], C.hopTo[a], e);
    C.p[2] = Math.max(0, lerp(C.hopFrom[2], 0, Math.pow(t, 1.6)) + 9 * Math.sin(Math.PI * t));
    C.pitch = -0.35 * Math.sin(Math.PI * t);
    if (t >= 1) { C.mode = "walk"; C.t0 = S.t; C.walked = 0; C.smoke = !!S.fire; ev("walk"); C.yawGoal = Math.atan2(C.dir[1], C.dir[0]); }
    return cowFree();
  }
  if (C.mode === "walk" || C.mode === "stand") {
    if (C.mode === "walk") {
      C.yaw += Math.atan2(Math.sin(C.yawGoal - C.yaw), Math.cos(C.yawGoal - C.yaw)) * Math.min(1, dt * 1.8);
      const sp = 1.25 * COW_S * 0.55; C.p[0] += Math.cos(C.yaw) * sp * dt; C.p[1] += Math.sin(C.yaw) * sp * dt; C.walked += sp * dt; C.walkPh += dt * 4.4;
      if (C.walked > 40) C.mode = "stand";
      if (C.smoke && rn() < dt * 9) smoke([C.p[0] - Math.cos(C.yaw) * 6, C.p[1] - Math.sin(C.yaw) * 6, 6 + rn() * 4], [(rn() - 0.5) * 2, (rn() - 0.5) * 2, 2.5], 1.5 + rn() * 2, 3 + rn() * 2, true);
    } else C.walkPh *= Math.exp(-dt * 6);
    C.pitch = 0; C.p[2] = Math.abs(Math.sin(C.walkPh)) * 0.035 * COW_S * (C.mode === "walk" ? 1 : 0);
    return cowFree();
  }
  return cowFree();
}
// the hat: on her head, flying off (on fire, or snatched by the canopy opening), or flat on the field
function hatOff(Mc, burning, up) {
  const C = COW; if (C.hat !== "on") return;
  const h = mMul(Mc, gertieHatM(KIT)), p = mApply(h, [0, 0, 0]);
  C.hat = "fly"; C.hatP = p; C.hatV = [(rn() - 0.5) * 6 + (up ? 0 : 2), (rn() - 0.5) * 6, up || 9]; C.hatSpin = 0; C.hatBurn = burning; ev("hat");
}
function hatStep(dt) {
  const C = COW; if (C.hat !== "fly") return;
  C.hatV[2] -= G * 0.6 * dt; for (let a = 0; a < 3; a++) C.hatP[a] += C.hatV[a] * dt; C.hatSpin += dt * 6;
  if (C.hatBurn && rn() < dt * 30) flame(C.hatP, [0, 0, 2], 1.6 + rn() * 1.6, 0.5, 1);
  if (C.hatP[2] <= 0.4) { C.hat = C.hatBurn ? "gone" : "flat"; C.hatFlat = [C.hatP[0], C.hatP[1]]; if (C.hatBurn) for (let i = 0; i < 6; i++) smoke([C.hatP[0], C.hatP[1], 1], [0, 0, 1.5], 1.2, 3, true); }
}
// her canopy: white with Holstein patches, and her face on the side that faces you, in squares like the rest of her
const FACE = ["BBBBBBWBBBBBB", "BBBBBWWWBBBBB", "BLLLBWWWBLLLB", "BEKEBWWWBEKEB", "BEEEBWWWBEEEB", "BBBBBWWWBBBBB", "BBBBBBWBBBBBB", "PPPPPPPPPPPPP", "PPNNPPPPPNNPP", "PPPPPPPPPPPPP", "PPPMMMMMMMPPP", "PPPPPPPPPPPPP"];
const FACE_COL = { B: G_COL.black, W: G_COL.white, P: G_COL.pink, E: G_COL.eye, K: "#0c0c0e", L: G_COL.lid, N: G_COL.nostril, M: G_COL.mouth };
const CAN_A = 48, CAN_R = 16;
function canopyMesh(open) {
  const D = CHUTE.D0 * COW_S, R = (D / 2) * (0.18 + 0.82 * open), Hh = (D / 2) * (1.3 - 0.42 * open), P = [], N = [], Cc = [], I = [];
  const at = (u, a) => { const ang = Math.pow(u, 0.6) * Math.PI * 0.5, sc = 1 + 0.05 * Math.cos(12 * a) * Math.sin(Math.PI * u); return [R * Math.sin(ang) * (1 + 0.06 * Math.sin(Math.PI * u)) * sc * Math.cos(a), R * Math.sin(ang) * (1 + 0.06 * Math.sin(Math.PI * u)) * sc * Math.sin(a), Hh * Math.cos(ang)]; };
  for (let i = 0; i < CAN_R; i++) for (let g = 0; g < CAN_A; g++) {
    const d = ((g + CAN_A / 2) % CAN_A) - CAN_A / 2, col0 = d + 6, row = i - 3;
    let col = hash(g >> 2, i >> 2) > 0.7 || hash((g + 9) >> 3, (i + 3) >> 3) > 0.8 ? G_COL.black : G_COL.white;
    if (col0 >= 0 && col0 < 13 && row >= 0 && row < FACE.length) col = FACE_COL[FACE[row][col0]];
    else if (i < 2) col = G_COL.white;
    const a0 = (g / CAN_A) * Math.PI * 2, a1 = ((g + 1) / CAN_A) * Math.PI * 2, u0 = i / CAN_R, u1 = (i + 1) / CAN_R;
    const p00 = at(u0, a0), p01 = at(u0, a1), p10 = at(u1, a0), p11 = at(u1, a1), am = (a0 + a1) / 2, um = ((u0 + u1) / 2) * 1.5708;
    const um2 = Math.pow((u0 + u1) / 2, 0.6) * 1.5708, nn = [Math.cos(am) * Math.sin(um2), Math.sin(am) * Math.sin(um2), Math.cos(um2)], b = P.length;
    P.push(p00, p10, p11, p01); N.push(nn, nn, nn, nn); Cc.push(col, col, col, col); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { mesh: P, idx: I, norm: N, vcol: Cc, col: G_COL.white, mat: "satin", skirt: R * 1.03, h: Hh };
}
function cowDraw(objs, Mc) {
  const C = COW;
  if (C.crater) { const [x, y] = C.crater, r = 1.7 * COW_S; objs.push({ cache: "crater", rev: Math.round(x * 10 + y), parts: () => [lathe([[r * 0.55, 0.02], [r * 0.85, 0.55], [r * 1.05, 0.25], [r * 1.25, 0.02]], lightTheme ? "#9d927a" : "#4a4337", { c: [x, y, 0], mat: "matte", seg: 28 }), cyl(x, y, r * 0.6, -0.05, 0.06, lightTheme ? "#7d735f" : "#2c2822", 28, { mat: "matte" })] }); }
  const walking = C.mode === "walk" || C.mode === "stand";
  if (walking) {
    objs.push({ cache: "cow-w", rev: 0, m: Mc, parts: () => KIT_W.parts(null, 0).concat(gertieTail(gertieTailRest(KIT_W), 1)) });
    LEGS.forEach((L, i) => { const ph = C.walkPh + (i === 0 || i === 3 ? 0 : Math.PI), a = -0.42 * Math.sin(ph), h = L.hip; objs.push({ cache: "leg" + i, rev: 0, m: mMul(Mc, mMul(mT(h[0], h[1], h[2]), mMul(mRy(a), mT(-h[0], -h[1], -h[2])))), parts: () => L.parts }); });
  } else objs.push({ cache: "cow", rev: 0, m: Mc, parts: () => KIT.parts(null, 0).concat(gertieTail(gertieTailRest(KIT), 1)) });
  if (C.hat === "on") objs.push({ cache: "hat", rev: 0, m: mMul(Mc, gertieHatM(KIT)), parts: () => gertieHat(1) });
  else if (C.hat === "fly") objs.push({ cache: "hat2", rev: 0, m: mMul(mT(C.hatP[0], C.hatP[1], C.hatP[2]), mMul(mRz(C.hatSpin), mMul(mRx(C.hatSpin * 0.7), mS(COW_S)))), parts: () => gertieHat(1, false) });
  else if (C.hat === "flat") objs.push({ cache: "hat3", rev: 0, m: [COW_S, 0, 0, 0, COW_S, 0, 0, 0, COW_S * 0.22, C.hatFlat[0], C.hatFlat[1], 0.1], parts: () => gertieHat(1, false) });
  // the chutes, their lines, and the harness they hang from
  if (C.mode === "jump" || C.mode === "chute" || C.mode === "landed") {
    objs.push({ cache: "harn", rev: 0, m: Mc, parts: () => HARN.parts });
    const ring = mApply(Mc, HARN.ring);
    if (C.mode !== "jump") {
      const open = C.mode === "landed" ? 1 - C.chuteFold * 0.85 : C.open, cm = canopyMesh(open), D = CHUTE.D0 * COW_S;
      const conf = [ring[0], ring[1], ring[2] + 1.4 * COW_S], t = E.cam().t, face = Math.atan2(t[1], t[0]);
      let cx = conf[0], cy = conf[1], cz = conf[2] + D * (0.55 + 0.45 * open), tilt = 0.1 * Math.sin(S.t * 2.3) * open, yaw = face + 0.15 * Math.sin(S.t * 1.1);
      // once she is down, the canopy settles over her like a sheet: the only hat that survives
      let sq = 1;
      if (C.mode === "landed") { const f = sstep(0, 1, C.chuteFold), top = mApply(Mc, [-0.1, 0, 1.52]); cx = lerp(cx, top[0], f); cy = lerp(cy, top[1], f); cz = lerp(cz, top[2] - 0.15 * COW_S, f); sq = 1 - 0.62 * f; tilt = lerp(tilt, 0.12, f); }
      const M = mMul(mT(cx, cy, cz), mMul(mRz(yaw), mMul(mRy(-tilt), [1, 0, 0, 0, 1, 0, 0, 0, sq, 0, 0, 0])));
      objs.push({ cache: "can0", rev: Math.round(open * 30), m: M, parts: () => [canopyMesh(open)] });
      const la2 = C.mode === "landed" ? 1 - sstep(0, 0.6, C.chuteFold) : 1;
      if (la2 > 0.02) { for (let l = 0; l < 12; l++) { const la = (l / 12) * Math.PI * 2, sk = mApply(M, [cm.skirt * Math.cos(la), cm.skirt * Math.sin(la), 0]); E.line(sk, conf, 1, lightTheme ? "#55524c" : "#c9c4b8", 0.75 * la2, false); } E.line(conf, ring, 2, "#1b1b1e", 0.95 * la2, false); }
    }
  }
}

// ===================== the words =====================
let storyQ = [], storyAt = -99, lastStory = "", wall = 0;
const say = (t) => { if (t !== lastStory) { lastStory = t; storyEl.textContent = t; } };
const tell = (t, first) => { if (first) { storyQ = []; storyAt = wall; say(t); } else storyQ.push(t); };
function storyTick() { if (storyQ.length && wall - storyAt > 4.6) { storyAt = wall; say(storyQ.shift()); } }
const tOf = (kg) => fmt(Math.abs(kg) / 1000);
function gasText(gas) {
  const lift = grossLiftFull(gas), net = lift - MASS.M;
  return fill(D.TXT["g_" + gas.id], { LIFT: tOf(lift), MASS: tOf(MASS.M), NET: tOf(net), HEAVY: tOf(-lift) });
}
// ===================== playing with her: flying, weather, tapping, and following her about =====================
const PLAY = { tap: "spark", saidEng: false, saidAstern: false, saidMunk: -99, saidTele: false, zoomed: false, pd: null, spray: 0, flash: 0, valveT: 0, valveLift0: 0 };
const TOP_SPEED = Math.pow((4 * ENGINE.eta * ENGINE.P) / (0.5 * RHO_AIR * 0.06 * Math.PI * SHIP.R * SHIP.R), 1 / 3);
const SIDE_AREA = STA.reduce((t, s, k) => t + 2 * RS[k] * DS, 0);
// what the frame did this frame, gathered by station, so a hard hit throws out a fair amount of wreckage and no more
function crushWork(F, matFor) {
  if (!CRUSHQ.length) return;
  const acc = new Map(); for (const [k, dz, v] of CRUSHQ) { const a = acc.get(k) || [0, 0]; a[0] += dz; a[1] = Math.max(a[1], Math.abs(v)); acc.set(k, a); if (STA[k] > 195) PLAY.tailV = Math.max(PLAY.tailV || 0, Math.abs(v)); }
  CRUSHQ.length = 0;
  for (const [k, a] of acc) crushFx(F, matFor, k, a[0], a[1]);
  if (DEF.tele > 2 && !PLAY.saidTele) { PLAY.saidTele = true; tell(fill(D.TXT.tele, { L: fmt(DEF.tele) })); }
}
// a hard enough fall breaks her back where the frame folded worst, even with no fire
function hardBreak(Ms) {
  if (S.brk || S.fire || S.impactV < 13 || Math.abs(S.vx) > 6) return;
  let best = -1, bk = 0; for (let k = Math.round(70 / DS); k < Math.round(175 / DS); k++) { const c = DEF.crush[k] / RS[k]; if (c > best) { best = c; bk = k; } }
  if (best < 0.55) return;
  const sB = CB[clamp(Math.round((STA[bk] - 5) / 14), 1, 15)], F = frameNow(), nb = bodyOf(sB), J = jac(F, nb.xg, nb.hg), cw = toWorld(F, nb.xg, nb.hg);
  S.brk = { sB, kB: Math.round(sB / DS), Maft: Ms.slice(), t: S.t, fall: 0 }; S.vx += S.w * J[0]; S.vz += S.w * J[1]; S.X = cw[0]; S.Z = cw[1]; BODY = nb; ev("break");
  for (let i = 0; i < 24; i++) shard(mApply(Ms, [sB, (rn() - 0.5) * 30, (rn() - 0.3) * 30]), [(rn() - 0.5) * 8, (rn() - 0.5) * 8, 3 + rn() * 8]);
  tell(D.TXT.broke);
}
// the camera keeps her in the picture: it slides along with her, and climbs and pulls back when she is high
const CAM0 = { x: BOW_X + MASS.xg, z: CAR_H + rRaw(46) + 3.4 };
function camFollow(Ms) {
  // a little slack round where she starts, then keep her in the middle, looking a couple of seconds ahead of where she is going
  const c = mApply(Ms, [BODY.xg, 0, 0]), dx = c[0] - CAM0.x, slack = sstep(40, 110, Math.abs(dx)), ox = dx * slack + clamp(S.vx * 2.5, -90, 90) * slack, dz = c[2] - CAM0.z;
  E.goal.off = [ox, 0, Math.max(0, dz) * 0.62]; E.goal.offK = 0.08;
  if (dz > 40) { E.goal.zoom = clamp(1 / (1 + (dz - 40) / 190), 0.42, 1); PLAY.zoomed = true; } else if (PLAY.zoomed) { E.goal.zoom = 1; PLAY.zoomed = false; }
  if (E.shadowBox) { E.shadowBox[0] = Math.min(-160, c[0] - 330); E.shadowBox[3] = Math.max(330, c[0] + 330); E.shadowBox[5] = Math.max(150, c[2] + 70); }
}
// lightning: a forked bolt from the cloud to the top of her, a flash, and if there is something to burn, fire
function lightning(sAt) {
  const s = sAt ?? (150 + rn() * 70), k = Math.round(s / DS), top = mApply(window.__Ms, hullPt(k, 0)), pts = [[top[0] + (rn() - 0.5) * 120, top[1] + (rn() - 0.5) * 60, top[2] + 420]];
  for (let i = 1; i <= 14; i++) { const t = i / 14, p0 = pts[0]; pts.push([lerp(p0[0], top[0], t) + (i < 14 ? (rn() - 0.5) * 28 * (1 - t * 0.6) : 0), lerp(p0[1], top[1], t) + (i < 14 ? (rn() - 0.5) * 18 : 0), lerp(p0[2], top[2], t)]); }
  const fork = []; for (let f = 0; f < 3; f++) { const i0 = 3 + ((rn() * 8) | 0), a = pts[i0], b = [a[0] + (rn() - 0.5) * 70, a[1] + (rn() - 0.5) * 40, a[2] - 40 - rn() * 50]; fork.push([a, [(a[0] + b[0]) / 2 + (rn() - 0.5) * 16, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b]); }
  CTRL.bolt = { t: S.t, pts, fork, at: top }; shake = 5; PLAY.flash = 1;
  if (S.gas.flam && !S.fire) { ignite(s); tell(fill(D.TXT.boltBurn, { GAS: S.gas.name.toLowerCase() }), true); }
  else if (!S.gas.flam) tell(fill(D.TXT.boltInert, { GAS: S.gas.name }), true); else tell(D.TXT.bolt, true);
}
function boltDraw() {
  const B = CTRL.bolt; if (!B) return; const a = S.t - B.t; if (a > 0.45) { CTRL.bolt = null; return; }
  const on = a < 0.08 || (a > 0.16 && a < 0.24) || (a > 0.3 && a < 0.36), al = on ? 1 : 0.25;
  for (let i = 1; i < B.pts.length; i++) { E.line(B.pts[i - 1], B.pts[i], 14, "#7fa8ff", al * 0.35, true); E.line(B.pts[i - 1], B.pts[i], 6, "#cfe0ff", al * 0.8, true); E.line(B.pts[i - 1], B.pts[i], 2.6, "#ffffff", al, true); }
  for (let i = 2; i < B.pts.length; i += 3) E.sprite(B.pts[i], 18, "#9ab8ff", al * 0.35, true, 1);
  for (const f of B.fork) for (let i = 1; i < f.length; i++) E.line(f[i - 1], f[i], 2, "#d8e6ff", al * 0.85, true);
  E.sprite(B.at, 46, "#cfe0ff", al * 0.85, true, 1);
}
// gas you would not normally see, drawn faintly so you can: out of the holes, and out of the valves when they are open
function plumes(dt) {
  const M = window.__Ms; if (!M) return;
  for (const H of CTRL.holes) {
    if (H.q < 3 || rn() > Math.min(1, H.q / 60) * dt * 40) continue;
    const k = clamp(Math.round(H.s / DS), 0, NST - 1), j = ((Math.round((H.a / (Math.PI * 2)) * NSIDE) % NSIDE) + NSIDE) % NSIDE, p = mApply(S.brk && H.s >= S.brk.sB ? S.brk.Maft : M, hullPt(k, j));
    const out = [Math.sin(H.a) * 0, Math.sin(H.a), Math.cos(H.a)], v = Math.min(18, Math.sqrt(H.q)), up = S.gas.rho < RHO_AIR ? 3 : -3;
    spawn({ p, v: [(rn() - 0.5) * 2, out[1] * v + (rn() - 0.5) * 2, out[2] * v + up], max: 2.5 + rn(), r0: 1.5, r1: 7 + rn() * 5, kind: 0, col: S.gas.col || "#dfe6ec", a: 0.16, buoy: up * 1.5, drag: 0.8 });
  }
  if (CTRL.valve > 0 && !S.fire && S.gas.rho < RHO_AIR) for (let i = 0; i < 2; i++) { const C = CELLS[(rn() * 16) | 0], k = Math.round(C.sc / DS), p = mApply(M, hullPt(k, 0)); spawn({ p, v: [(rn() - 0.5) * 2, (rn() - 0.5) * 2, 4 + rn() * 3], max: 2.5, r0: 2, r1: 8, kind: 0, col: S.gas.col || "#dfe6ec", a: 0.14, buoy: 3, drag: 0.8 }); }
  if (PLAY.spray > 0) { PLAY.spray -= dt; const k = Math.round(BALLAST_AT / DS); for (let i = 0; i < 4; i++) { const p = mApply(M, [BALLAST_AT + (rn() - 0.5) * 4, (rn() - 0.5) * 3, -RS[k] * 0.95]); spawn({ p, v: [S.vx + (rn() - 0.5) * 2, (rn() - 0.5) * 2, S.vz - 2 - rn() * 3], max: 2.2, r0: 0.8, r1: 3.5, kind: 0, col: lightTheme ? "#8fa9bf" : "#a9c4da", a: 0.5, buoy: -14, drag: 0.3 }); } }
}
// tap her: find the bit of her under the finger
function tapAt(cx, cy) {
  if (PLAY.tap === "none" || S.implode > 0.5) return false;
  const svg = stage.querySelector(".mk-over") || stage, r = svg.getBoundingClientRect(), sc = Math.min(r.width / D.W, r.height / D.H), x = (cx - r.left - (r.width - D.W * sc) / 2) / sc, y = (cy - r.top - (r.height - D.H * sc) / 2) / sc;
  let best = null, bd = 1e9; const brk = S.brk;
  for (let k = 2; k < NST - 2; k += 2) for (let j = 0; j < NSIDE; j++) {
    const M = brk && STA[k] >= brk.sB ? brk.Maft : window.__Ms, w = mApply(M, hullPt(k, j)), q = E.project(w), d = Math.hypot(q[0] - x, q[1] - y);
    if (d > 26) continue; const sc2 = d - E.depthOf(w) * 0.25; if (sc2 < bd) { bd = sc2; best = { k, j }; }
  }
  if (!best) return false;
  const s = STA[best.k], a = (best.j / NSIDE) * Math.PI * 2;
  if (PLAY.tap === "spark") { if (!S.gas.flam) tell(S.gas.id === "vac" ? D.TXT.inertVac : fill(D.TXT.inert, { GAS: S.gas.name }), true); else if (!S.fire) { ignite(s); tell(fill(D.TXT.tapHint, { W: "fire where you touched her" }), true); } return true; }
  if (s < CB[0] || s > CB[16]) return false;
  if (S.gas.id === "vac") { tell(D.TXT.holeVac, true); return true; }
  const H = punch(s, a, 7, "tap"); if (!H) return false;
  holeLeak(0);
  const t = H.q > 1 ? (S.gas.rho > RHO_AIR ? D.TXT.holeLow : D.TXT.hole) : D.TXT.holeNone;
  tell(fill(t, { D: "3", N: String(CELLS[H.c].num), GAS: S.gas.name, Q: fmt(H.q) }), true);
  for (let i = 0; i < 5; i++) scrap(mApply(window.__Ms, hullPt(best.k, best.j)), [(rn() - 0.5) * 4, Math.sin(a) * 4, 2 + rn() * 3]);
  return true;
}
// ===================== running it =====================
let rate = 1, frameNo = 0, skinRev = 0, defSum = 0, lastSkinT = -1, propA = 0, shake = 0, fireGlow = 0;
const STATIC = { ground: groundParts(), trees: treeParts(), mast: mastParts(), fins: finParts(), cars: carParts("car"), wins: carParts("win"), cap: capParts(), prop: propParts() };
function reset(gasId, real) {
  seed = 1937; PARTS.length = 0; jetT = -1; wreckReset(); START_H = real ? CAR_H : START_H; newShip(gasId); newCow(); S.realRun = !!real; skinRev++;
  PLAY.saidTele = false; PLAY.tailV = 0; PLAY.saidEng = false; PLAY.saidAstern = false; CTRL.thr = 0; CTRL.elev = 0; syncFly && syncFly();
  for (const b of document.querySelectorAll("[data-gas]")) b.setAttribute("aria-pressed", String(b.dataset.gas === gasId));
  tell(real ? D.TXT.real : gasText(S.gas), true);
}
function spark() {
  if (!S.gas.flam) { tell(S.gas.id === "vac" ? D.TXT.inertVac : fill(D.TXT.inert, { GAS: S.gas.name }), true); return; }
  if (S.pool.v > 0 && S.pool.lit < 0) { S.pool.lit = S.t; tell(D.TXT.flash, true); ignite(S.ground ? 120 : 186); return; }
  if (S.fire) return;
  if (ignite(186)) tell(S.realRun ? D.TXT.burnH2 : S.gas.id === "h2" ? D.TXT.burnH2 : S.gas.id === "ch4" ? D.TXT.burnCH4 : S.gas.id === "nh3" ? D.TXT.burnNH3 : D.TXT.burnC3H8, true);
}
function onEvents(F, Ms, Mc) {
  for (const e of S.events) {
    if (e.name === "tailDown") { tell(D.TXT.tail); if (S.fire && S.fire.front[Math.round(25 / DS)] > S.t + 1.5) { jetT = S.t; tell(D.TXT.jet); hatOff(Mc, true, 12); } }
    else if (e.name === "jump") tell(D.TXT.jump);
    else if (e.name === "chute") { tell(fill(D.TXT.chute, { A: fmt(CHUTE.A, 1), NEED: fmt(CHUTE.need), VD: fmt(CHUTE.vd) })); hatOff(Mc, false, 14); }
    else if (e.name === "landed") tell(fill(D.TXT.landed, { V: fmt(e.v), K: fmt(e.v * 3.6) }), true);
    else if (e.name === "walk") tell(D.TXT.walk, true);
    else if (e.name === "carOff") tell(e.what === "car" ? D.TXT.ctlOff : D.TXT.carOff);
    else if (e.name === "finsOff") tell(D.TXT.finsOff);
    else if (e.name === "mast") { const H = CTRL.holes[CTRL.holes.length - 1]; holeLeak(0); tell(fill(D.TXT.mast, { N: H ? String(CELLS[H.c].num) : "?" }) + (H && H.q < 1 && S.gas.rho < RHO_AIR ? " " + D.TXT.mastCup : ""), true); shake = 4; }
    else if (e.name === "mastRip") { for (let i = 0; i < 3; i++) shard(e.p, [S.vx * 0.6 + (rn() - 0.5) * 6, (rn() - 0.5) * 8, 2 + rn() * 5]); scrap(e.p, [S.vx * 0.5, (rn() - 0.5) * 5, 2 + rn() * 3]); skinRev++; }
    
  }
  S.events.length = 0;
}
function tick(tNow) {
  const real = Math.min(0.05, Math.max(0.001, (tNow - (tick.last ?? tNow)) / 1000 || 0.016)); tick.last = tNow; wall += real;
  const dt = real * rate; S.t += dt; frameNo++;
  // vacuum: half a second of holding, then the frame gives
  if (S.gas.id === "vac" && S.t > 0.6 && S.implode < 1) { if (S.implode < 0.01) { tell(D.TXT.implode); shake = 6; } S.implode = Math.min(1, S.implode + dt / 0.55); for (let k = 0; k < NST; k++) DEF.imp[k] = S.implode * (0.45 + 0.25 * Math.sin(k * 0.7) * Math.sin(k * 0.23)); }
  if (S.realRun && !S.fire && S.t > 2.2) spark();
  const wasGround = S.ground, n = Math.max(1, Math.ceil(dt / 0.004));
  windStep(dt);
  for (let i = 0; i < n; i++) physStep(dt / n);
  gasStep(dt); heatStep(); slumpStep(dt);
  const F = frameNow(), sp = Math.hypot(S.vx, S.vz) + Math.abs(S.w) * 60;
  S.rest = S.ground && sp < 0.6 ? S.rest + dt : 0;
  // the first touch: dust, a shake, and how hard it was
  if (S.ground && !wasGround) {
    const v = S.impactV; shake = Math.min(10, v * 0.8);
    tell(fill(v > 3 ? D.TXT.impact : D.TXT.touch, { V: fmt(v, 1) }), !S.fire);
    for (let k = 4; k < NST - 4; k += 3) { const p = toWorld(F, STA[k], -RS[k] + DEF.crush[k]); if (p[1] < 4) for (let i = 0; i < 2 + v * 0.4; i++) dust([p[0] + (rn() - 0.5) * 6, (rn() - 0.5) * 30, 1], [(rn() - 0.5) * 8, (rn() - 0.5) * 8, 2 + rn() * 3], 4 + rn() * 4); }
    if (S.gas.rho > RHO_AIR && S.gas.flam && !S.warned) { S.warned = true; tell(D.TXT.pool); }
  }
  if (!S.fire && !S.ground && -S.vz > 3 && !S.saidFall && netLift() < -1500) { S.saidFall = true; const nl = netLift(); tell(fill(-nl > 60000 ? D.TXT.falling : D.TXT.sinking, { NET: tOf(nl), V: fmt(Math.sqrt(Math.max(0, -nl) * G / (0.5 * RHO_AIR * 2 * SHIP.R * SHIP.L * 0.8)), 1) }), S.gas.id !== "vac"); }
  // her matrix: ship frame (s, y, h) out into the world
  const c = Math.cos(S.th), s = Math.sin(S.th), Ms = [c, 0, s, 0, 1, 0, -s, 0, c, S.X - BODY.xg * c - BODY.hg * s, 0, S.Z + BODY.xg * s - BODY.hg * c];
  window.__Ms = Ms; breakBack(Ms); hardBreak(Ms); aftStep(dt);
  { const mf = (sv) => (S.brk && sv >= S.brk.sB ? S.brk.Maft : Ms); crushWork(F, mf); tearOff(F, mf); if (finCrush > 0.7 || DEF.crush[Math.round(222 / DS)] > 0.3 * RS[Math.round(222 / DS)]) finsOff(F, mf(225), S.fire ? 0 : Math.max(PLAY.tailV || 0, S.impactV)); }
  for (const b of WRECK.bodies) for (let i = 0; i < 4; i++) bodyStep(b, dt / 4);
  shardStep(dt); plumes(dt); camFollow(Ms);
  // is she about to hit something hard? Gertie does not wait to find out
  // has she been flown? Then wrecking her is abandon-ship. Sitting at the mast on fire, as on the night, she rides it out
  if (!S.flown && (CTRL.thr !== 0 || START_H !== CAR_H || (!S.fire && !S.ground && !S.brk && Math.abs(S.X - S.X0) > 30))) S.flown = true;
  if (!S.bail && !S.realRun && !(S.fire && !S.flown) && COW.mode === "nose") {
    let zl = 1e9; for (const sv of [5, 60, 120, 180, 235]) if (!S.brk || sv < S.brk.sB) zl = Math.min(zl, mApply(Ms, [sv, 0, -rRaw(sv)])[2]);
    const vd = -S.vz + Math.abs(S.w) * 100, falling = zl > 3 && vd > 3 && zl / vd < 5;
    const burning = S.fire && S.flown && S.t - S.sparkAt > 0.8, holed = S.flown && CTRL.holes.some((H) => H.q > 20) && vd > 2;
    if (falling || burning || holed) S.bail = true;
  }
  const brk = S.brk, matFor = (sv) => (brk && sv >= brk.sB ? brk.Maft : Ms);
  const bowP = mApply(Ms, [0, 0, -2]);
  if (S.fire && S.bowDown < 0 && S.bowUp && bowP[2] < 6) { S.bowDown = S.t; tell(fill(D.TXT.bow, { T: fmt(S.t - S.sparkAt) })); if (S.realRun) tell(D.TXT.realEnd); }
  const Mc = cowStep(dt, Ms, { sink: -S.vz, v: [S.vx, 0, S.vz] });
  if (S.fire && COW.hat === "on" && COW.mode === "nose" && S.t > S.fire.front[Math.round(COW_AT / DS)]) hatOff(Mc, true, 10);
  onEvents(F, Ms, Mc); hatStep(dt);
  // fire, smoke, dust, the propane cloud
  let heat = fireEmit(dt, F, Ms, matFor); heat += poolStep(dt, F) || 0; fxStep(dt);
  fireGlow += (clamp(heat / 4, 0, 1) - fireGlow) * Math.min(1, dt * 3); PLAY.flash *= Math.exp(-real * 7); setLight(Math.max(fireGlow, PLAY.flash));
  if (BURN.active || S.implode > 0) coverStep(S.t);
  // ---- what gets drawn ----
  const objs = [];
  objs.push({ cache: "ground", rev: 0, parts: STATIC.ground }, { cache: "trees", rev: 0, parts: STATIC.trees }, { cache: "mast", rev: 0, m: MASTS.bend > 0 ? mMul(mT(MAST.x, 0, 0), mMul(mRy(MASTS.bend * MASTS.dir), mT(-MAST.x, 0, 0))) : undefined, parts: STATIC.mast });
  let ds2 = 0; for (let k = 0; k < NST; k += 3) ds2 += DEF.crush[k] * 3 + DEF.slump[k] * 40 + DEF.imp[k] * 40; ds2 = Math.round(ds2 * 2);
  const burning = S.fire && S.t < S.fire.t0 + 70;
  ds2 += (MASTS.rip || 0) * 7 + CTRL.holes.length * 13;
  if (ds2 !== defSum || (burning && frameNo % (still.matches ? 4 : 1) === 0)) { defSum = ds2; skinRev++; }
  if (!brk) objs.push({ cache: "skin", rev: skinRev, m: Ms, parts: () => skinParts(S.t) });
  else { objs.push({ cache: "skinF", rev: skinRev, m: Ms, parts: () => skinParts(S.t, 0, brk.kB) }); objs.push({ cache: "skinA", rev: skinRev, m: brk.Maft, parts: () => skinParts(S.t, brk.kB, NST - 1) }); }
  objs.push({ cache: "cap", rev: 0, m: Ms, parts: STATIC.cap });
  // fins: their cover burns with the tail; then only their frame is left
  const finCov = COVER[Math.round(222 / DS)];
  const Mt = matFor(230);
  if (finCov > 0.35) objs.push({ cache: "fins", rev: Math.round(finCrush * 10) + (WRECK.sideFins ? 100 : 0), m: Mt, parts: () => finParts(WRECK.sideFins ? "keep" : undefined).map((p) => (finCrush > 0 && p.ring && p.ring.some((q) => q[1] < 0) && p.axis === "y" ? Object.assign({}, p, { ring: p.ring.map((q) => [q[0], -rRaw(q[0]) + 0.4 + (q[1] + rRaw(q[0]) - 0.4) * (1 - finCrush)]) }) : p)) });
  else objs.push({ cache: "finframe", rev: Math.round(HEAT[Math.round(225 / DS)] * 8), m: Mt, parts: () => { const out = [], e = HEAT[Math.round(225 / DS)]; const col = e > 0.2 ? "#3a3230" : "#4a4240"; for (const rud of [false, true]) { const o = finOutline(rud); for (const [sy, sh] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const M3 = (q) => [q[0], sy * q[1], sh * q[1]], pts = o.concat([o[0]]).map(M3); out.push(tube(pts, 0.2, col, { mat: "steel", emit: e > 0.15 ? ["#c8381a", e * 0.5] : undefined })); for (let i = 1; i < 4; i++) { const u = i / 4, a = [lerp(o[0][0], o[3][0], u), lerp(o[0][1], o[3][1], u)], b = [lerp(o[1][0], o[2][0], u), lerp(o[1][1], o[2][1], u)]; out.push(tube([M3(a), M3(b)], 0.12, col, { mat: "steel" })); } } } return out; } });
  if (COVER[Math.round(46 / DS)] > 0.3 && S.implode < 0.3) { objs.push({ cache: "wins", rev: 0, m: Ms, parts: STATIC.wins }); if (!WRECK.carGone) objs.push({ cache: "cars", rev: 0, m: mMul(Ms, mT(0, 0, dropAt(Math.round(46 / DS), -rRaw(46)))), parts: STATIC.cars }); }
  ENG.forEach((e, i) => { if (e.gone) return; const k = Math.round(e.s / DS); objs.push({ cache: "eng" + i, rev: 0, m: mMul(matFor(e.s), mT(0, 0, dropAt(k, e.h))), parts: () => engineParts(e) }); });
  propA += dt * (S.fire || S.ground ? 0.5 : 5.5);
  propA += dt * Math.abs(CTRL.thr) * 9;
  ENG.forEach((e, i) => { if (e.gone) return; const a = propA * 2.2 + e.spin; objs.push({ cache: "prop" + i, rev: 0, m: mMul(matFor(e.s), mMul(mT(e.s + 6.2, e.y, e.h + dropAt(Math.round(e.s / DS), e.h)), mRx(a))), parts: STATIC.prop }); });
  // the frame, in chunks, each glowing as hot as it is
  for (let ch = -1; ch <= 16; ch++) {
    const sA = ch < 0 ? 0 : CB[ch], sB = ch >= 16 ? SHIP.L : CB[ch + 1], kA = Math.round(sA / DS), kB = Math.round(sB / DS);
    let h = 0; for (let k = kA; k <= kB; k++) h = Math.max(h, HEAT[k]); const hb = Math.round(h * 10);
    objs.push({ cache: "fr" + ch, rev: hb * 1000 + (defSum % 997), m: matFor((sA + sB) / 2), parts: () => frameChunk(ch < 0 ? -1 : ch, ch < 0 ? 0 : ch >= 16 ? 17 : ch + 1).map((p) => (hb > 1 ? Object.assign(p, { col: mixHex(FRAME, "#3a3230", Math.min(1, hb / 4)), emit: [hb > 7 ? "#ff8a3a" : "#c8381a", Math.min(0.75, hb / 12)], emitK: 1.4 }) : hb === 1 ? Object.assign(p, { col: "#4a4240" }) : p)) });
  }
  // the gas cells (seen through the cover with x-ray on, or once the cover has burnt)
  for (const C of CELLS) { const g = S.g[C.c], b = S.fire && S.fire.cellAt[C.c] <= S.t && g > 0.01; if (g < 0.02) continue; objs.push({ cache: "cell" + C.c, rev: Math.round(g * 40) * 4 + (b ? 1 : 0) + (S.gas.id === "vac" ? 2 : 0), m: matFor(C.sc), parts: () => cellParts(C, g, S.gas, b) }); }
  // the landing ropes, down from the nose to the field, until it all goes wrong
  if (!S.fire && !S.ground && bowP[2] > 8 && START_H <= 80 && CTRL.thr === 0 && Math.abs(S.X - (BOW_X + BODY.xg)) < 30) for (const side of [-1, 1]) { const a = mApply(Ms, [3, side * 0.8, -4]), b = [MAST.x + 14, side * 16, 0.2]; let prev = a; for (let i = 1; i <= 10; i++) { const t = i / 10, p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) - Math.sin(Math.PI * t) * 7]; E.line(prev, p, 1.4, lightTheme ? "#6b5f4c" : "#a39579", 0.9, false); prev = p; } }
  cowDraw(objs, Mc);
  wreckDraw(objs);
  for (const b of WRECK.bodies) if (b.prop) objs.push({ cache: "wp" + b.key, rev: 0, m: mMul(bodyM(b), mMul(mT(b.prop.s + 6.2, b.prop.y, b.prop.h), mRx(b.prop.spin))), parts: STATIC.prop });
  boltDraw();
  fxDraw();
  if (shake > 0.05 && !still.matches) { setShake((rn() - 0.5) * shake, (rn() - 0.5) * shake); shake *= Math.exp(-dt * 6); } else { setShake(0, 0); shake = 0; }
  sceneG.innerHTML = E.render(objs);
  if (frameNo % 5 === 0) hud();
  storyTick();
  requestAnimationFrame(tick);
}
// ===================== the numbers in the corner =====================
const cards = (rows) => rows.map((r) => "<div" + (r[2] ? ' class="opt"' : "") + "><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>").join("");
function hud() {
  const g = S.gas, perM3 = RHO_AIR - g.rho, F = frameNow(), car = toWorld(F, 46, -RS[Math.round(46 / DS)] - 3.4), net = netLift();
  let burn = 0, gone = 0; if (S.fire) for (const C of CELLS) { if (S.fire.cellAt[C.c] <= S.t) { if (S.g[C.c] > 0.01) burn++; else gone++; } }
  const ex = g.flam ? "group " + g.flam.grp + " · burns " + g.flam.lfl + " to " + g.flam.ufl + "% · self-lights " + g.flam.ait + " °C" : "does not burn";
  cardEl.innerHTML = cards([
    ["Gas", g.name + (g.id === "vac" ? "" : " · " + fmt(g.rho, 3) + " kg/m³")],
    ["Lift per m³", (perM3 >= 0 ? "+" : "−") + fmt(Math.abs(perM3), 3) + " kg"],
    ["Full lift", (perM3 >= 0 ? "" : "−") + tOf(grossLiftFull(g)) + " t"],
    ["Ship", tOf(MASS.M) + " t, all in"],
    ["Net now", (net >= 0 ? "+" : "−") + fmt(Math.abs(net) / 1000, 1) + " t"],
    ["Control car", fmt(Math.max(0, car[1])) + " m up", true],
    ["Pitch", fmt((S.th * 180) / Math.PI) + "° nose " + (S.th >= 0 ? "up" : "down"), true],
    ["Fire", S.fire ? burn + " cells burning, " + gone + " burnt out" : "none"],
    ["Ex", ex, true],
    ["Air speed", fmt(Math.hypot(S.vx - CTRL.wind[0], S.vz - CTRL.wind[1]) * 3.6) + " km/h" + (CTRL.wind[0] || CTRL.wind[1] ? " · wind " + fmt(Math.hypot(CTRL.wind[0], CTRL.wind[1]), 1) + " m/s" : "")],
    ["Elevators", S.elevD ? (S.elevD > 0 ? "up " : "down ") + fmt(Math.abs(S.elevD) * 25) + "°" : "centred", true],
    ["Engines", ENG.every((e) => e.gone) ? "all torn off" : CTRL.thr === 0 ? "idling" : (CTRL.thr > 0 ? "ahead " : "astern ") + fmt(Math.abs(CTRL.thr) * 100) + "%" + (ENG.some((e) => e.gone) ? " · " + ENG.filter((e) => !e.gone).length + " left" : ""), true],
    ["Water", fmt(CTRL.BALLAST0 - CTRL.ballast) + " kg aboard", true],
    ["Holes", CTRL.holes.length ? CTRL.holes.length + " · " + fmt(CTRL.holes.reduce((t, H) => t + H.q, 0)) + " m³/s out" : "none", true],
    ["Gertie", COW.mode === "nose" ? "on the nose" : COW.mode === "jump" ? "jumping" : COW.mode === "chute" ? "under canopy, " + fmt(Math.hypot(COW.v[0], COW.v[1], COW.v[2]), 1) + " m/s" : COW.mode === "landed" ? "down safe" : "walking it off"],
  ]);
  const rd = (rate > 1 ? "×4 · " : "") + g.short + " · net " + (net >= 0 ? "+" : "−") + fmt(Math.abs(net) / 1000, 1) + " t · " + (S.fire ? "t+" + fmt(S.t - S.sparkAt, 1) + " s" : fmt(Math.max(0, car[1])) + " m") + (rate < 1 ? " · ¼×" : "");
  if (readout.textContent !== rd) readout.textContent = rd;
}
// ===================== the controls =====================
const $ = (id) => document.getElementById(id);
for (const b of document.querySelectorAll("[data-gas]")) b.addEventListener("click", () => reset(b.dataset.gas));
$("spark").addEventListener("click", spark);
$("again").addEventListener("click", () => reset(S.gas.id, S.realRun));
$("night").addEventListener("click", () => reset("h2", true));
const setSlow = (on) => { rate = on ? 0.25 : 1; $("slow").setAttribute("aria-pressed", String(on)); $("ff").setAttribute("aria-pressed", "false"); tell(on ? D.TXT.slow : D.TXT.fast); };
const setFast = (on) => { rate = on ? 4 : 1; $("ff").setAttribute("aria-pressed", String(on)); $("slow").setAttribute("aria-pressed", "false"); tell(on ? D.TXT.ff : D.TXT.fast); };
$("slow").addEventListener("click", () => setSlow(rate !== 0.25));
$("ff").addEventListener("click", () => setFast(rate !== 4));
$("xr").addEventListener("click", () => { setX(!E.xrayOn); $("xr").setAttribute("aria-pressed", String(E.xrayOn)); });
// flying, trim, weather, tapping
function syncFly() {
  $("thr").value = String(Math.round(CTRL.thr * 100)); $("elv").value = String(Math.round(CTRL.elev * 100)); $("hgt").value = String(START_H);
  $("thr-out").textContent = CTRL.thr === 0 ? "idling" : (CTRL.thr > 0 ? "ahead " : "astern ") + Math.round(Math.abs(CTRL.thr) * 100) + "%";
  $("elv-out").textContent = CTRL.elev === 0 ? "hold level" : "hold " + Math.round(Math.abs(CTRL.elev) * 15) + "° " + (CTRL.elev > 0 ? "up" : "down");
  $("hgt-out").textContent = START_H + " m" + (START_H === CAR_H ? " · the night" : START_H === 200 ? " · cruising" : "");
  $("valve").setAttribute("aria-pressed", String(CTRL.valve > 0));
  for (const b of document.querySelectorAll("[data-tap]")) b.setAttribute("aria-pressed", String(b.dataset.tap === PLAY.tap));
}
const setThr = (v) => { CTRL.thr = clamp(Math.round(v * 20) / 20, -1, 1); if (CTRL.thr > 0 && !PLAY.saidEng) { PLAY.saidEng = true; tell(fill(D.TXT.eng, { V: fmt(TOP_SPEED * 3.6) }), true); } if (CTRL.thr < 0 && !PLAY.saidAstern) { PLAY.saidAstern = true; tell(D.TXT.astern, true); } syncFly(); };
const setElev = (v) => { CTRL.elev = clamp(Math.round(v * 20) / 20, -1, 1); syncFly(); };
const dropWater = () => { if (CTRL.ballast >= CTRL.BALLAST0) { tell(D.TXT.noBallast, true); return; } CTRL.ballast = Math.min(CTRL.BALLAST0, CTRL.ballast + 500); PLAY.spray = 1.6; tell(fill(D.TXT.ballast, { LEFT: fmt(CTRL.BALLAST0 - CTRL.ballast) }), true); };
const liftOut = () => ((S.lightLeak - PLAY.valveLift0) * Math.max(0, RHO_AIR - S.gas.rho)) / 1000;
const toggleValve = () => { if (CTRL.valve) { CTRL.valve = 0; tell(fill(D.TXT.valveShut, { T: fmt(liftOut(), 1) }), true); } else { CTRL.valve = 1; PLAY.valveLift0 = S.lightLeak; tell(fill(D.TXT.valve, { T: "0" }), true); } syncFly(); };
const gust = () => { CTRL.gust = { t0: S.t, len: 14, w: [-12, 0] }; tell(D.TXT.gust, true); };
const downdraught = () => { CTRL.gust = { t0: S.t, len: 20, w: [0, -15] }; tell(fill(D.TXT.down, { F: fmt((0.5 * RHO_AIR * 1.0 * SIDE_AREA * 225) / 9810) }), true); };
const cycleTap = () => { PLAY.tap = PLAY.tap === "spark" ? "hole" : PLAY.tap === "hole" ? "none" : "spark"; syncFly(); };
$("hgt").addEventListener("input", () => { START_H = +$("hgt").value; syncFly(); });
$("hgt").addEventListener("change", () => { START_H = +$("hgt").value; reset(S.gas.id, false); if (START_H !== CAR_H) tell(fill(D.TXT.high, { H: String(START_H) })); });
$("thr").addEventListener("input", () => setThr(+$("thr").value / 100));
$("elv").addEventListener("input", () => setElev(+$("elv").value / 100));
$("water").addEventListener("click", dropWater); $("valve").addEventListener("click", toggleValve);
$("gust").addEventListener("click", gust); $("down").addEventListener("click", downdraught); $("bolt").addEventListener("click", () => lightning());
for (const b of document.querySelectorAll("[data-tap]")) b.addEventListener("click", () => { PLAY.tap = b.dataset.tap; syncFly(); });
// a tap is a press that does not move and does not last: anything else is the camera being dragged about
stage.addEventListener("pointerdown", (ev3) => { PLAY.pd = [ev3.clientX, ev3.clientY, performance.now()]; });
stage.addEventListener("pointerup", (ev3) => { const d = PLAY.pd; PLAY.pd = null; if (!d || Math.hypot(ev3.clientX - d[0], ev3.clientY - d[1]) > 7 || performance.now() - d[2] > 500) return; if (ev3.target.closest && ev3.target.closest("button,input,a,.mk-tools,[data-nodrag]")) return; tapAt(ev3.clientX, ev3.clientY); });
stage.addEventListener("keydown", (ev2) => {
  const k = ev2.key.toLowerCase(); let used = true; const ids = D.GASES.map((g) => g.id);
  if (k >= "1" && k <= "9") reset(ids[+k - 1]); else if (k === "s" || k === " ") spark(); else if (k === "r") reset(S.gas.id, S.realRun); else if (k === "n") reset("h2", true); else if (k === "m") setSlow(rate !== 0.25); else if (k === "f") setFast(rate !== 4);
  else if (k === "arrowright") setThr(CTRL.thr + 0.25); else if (k === "arrowleft") setThr(CTRL.thr - 0.25); else if (k === "arrowup") setElev(CTRL.elev + 0.25); else if (k === "arrowdown") setElev(CTRL.elev - 0.25);
  else if (k === "b") dropWater(); else if (k === "v") toggleValve(); else if (k === "g") gust(); else if (k === "d") downdraught(); else if (k === "l") lightning(); else if (k === "h") cycleTap(); else used = false;
  if (used) ev2.preventDefault();
});
window.__fig = { E, S, COW, MASS, CHUTE, CTRL, WRECK, DEF, MASTS, PLAY, bodyOf, CELLS, body: () => BODY, tapAt, set: (o) => { if (o.h !== undefined) START_H = o.h; if (o.gas) reset(o.gas, o.real); if (o.spark) spark(); if (o.slow !== undefined) setSlow(o.slow); if (o.thr !== undefined) setThr(o.thr); if (o.elev !== undefined) setElev(o.elev); if (o.water) dropWater(); if (o.valve) toggleValve(); if (o.gust) gust(); if (o.down) downdraught(); if (o.bolt) lightning(o.boltAt); if (o.tap) { PLAY.tap = o.tap; syncFly(); } if (o.hole) { punch(o.hole[0], o.hole[1], 7, "tap"); } } };
if (stage.clientWidth < 560) { E.goal.zoom = 1.3; E.view.zoom = 1.3; }
reset("h2", false); tell(D.TXT.start, true);
requestAnimationFrame(tick);
`;

const CSS = `.mk-page{width:min(1280px,100% - 28px)}
.mk-stage{background:linear-gradient(180deg,#141821 0%,#252632 42%,#3b3437 63%,#2a2a26 64%,#16171a 100%)}
body[data-theme=light] .mk-stage{background:linear-gradient(180deg,#b9c2cc 0%,#d3d6d8 50%,#e0d9cf 63%,#c9c6b6 64%,#aeb09c 100%)}
.ctl button small{display:block;opacity:.62;font-size:10px;margin-top:2px}
.ctl button.fire{border-color:var(--mk-danger)}.ctl button.fire:hover{background:color-mix(in srgb,var(--mk-danger) 18%,transparent)}
.card{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:2px 22px;margin:4px 0 0;padding:10px 12px;border-radius:10px;background:var(--mk-panel-hi);border:1px solid var(--mk-line);font:500 11.5px/1.35 var(--anatomy-mono)}
.card div{display:flex;gap:8px;justify-content:space-between;padding:2px 0;border-bottom:1px dashed var(--mk-line)}.card dt{opacity:.62;text-transform:uppercase;letter-spacing:.05em;font-size:10px;white-space:nowrap}.card dd{margin:0;text-align:right}
@media (max-width:560px){.card{font-size:10px}.mk-read{font-size:10px;padding:4px 9px}.mk-hint{display:none}.mk-story{top:34px;bottom:auto}}`;

const stage = stageHtml({
  W, H, fig: "Fig 37", title: "Hindenburg", xray: false,
  label: "The airship Hindenburg, 245 metres of silver fabric over a duralumin frame, hangs about 60 metres above a sandy field at dusk with her landing ropes down to a steel mooring mast and a line of pine trees behind. A cow made of blocks, in a hard hat and an orange hi-vis vest, stands on top of the nose. You can fill the ship with a different gas, set her alight, or replay the night of 6 May 1937.",
  keysHelp: "Hindenburg: keys 1 to 9 fill her with hydrogen, helium, natural gas, ammonia, neon, propane, carbon dioxide, sulphur hexafluoride or nothing at all; S or space strikes a spark; R runs it again; N replays 6 May 1937; M switches slow motion, F four times speed. Fly her: left and right arrows for the engines, up and down for the elevators, B drops water, V opens the gas valves. G a gust, D a downdraught, L lightning. Tap her to strike a spark there or punch a hole; H changes which.",
});

const gasBtn = (g, i) => {
  const lift = (RHO_AIR - g.rho) * 200000 * 0.95 / 1000, t = (lift >= 0 ? "+" : "−") + Math.round(Math.abs(lift)).toLocaleString("en-AU") + " t";
  return `<button type="button" data-gas="${g.id}" aria-pressed="${g.id === "h2"}" title="${g.name} (${i + 1})">${g.name}<small>${g.id === "vac" ? t + ", briefly" : t}</small></button>`;
};
const CONTROLS = `<div class="ctl" role="group" aria-label="Hindenburg controls">
  <div class="ctl-row wide"><span class="ctl-label">Fill her with</span>${GASES.map(gasBtn).join("")}</div>
  <div class="ctl-row"><span class="ctl-label">Then</span><button type="button" id="spark" class="fire" title="Strike a spark over cells 4 and 5 (S)">Spark</button><button type="button" id="again" title="Run it again (R)">Again</button></div>
  <div class="ctl-row"><span class="ctl-label">History</span><button type="button" id="night" title="Replay the night of 6 May 1937 (N)">6 May 1937<small>as it happened</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Start at</span><div class="slide"><input id="hgt" type="range" min="10" max="300" step="10" value="60" aria-label="How high the control car starts"></div><output id="hgt-out">60 m</output></div>
  <div class="ctl-row"><span class="ctl-label">Engines</span><div class="slide"><input id="thr" type="range" min="-100" max="100" step="5" value="0" aria-label="Engines, full astern to full ahead (left and right arrows)"></div><output id="thr-out">idling</output></div>
  <div class="ctl-row"><span class="ctl-label">Elevators</span><div class="slide"><input id="elv" type="range" min="-100" max="100" step="5" value="0" aria-label="Elevators, nose down to nose up (up and down arrows)"></div><output id="elv-out">level</output></div>
  <div class="ctl-row"><span class="ctl-label">Trim</span><button type="button" id="water" title="Drop 500 kg of water ballast (B)">Drop water<small>500 kg · B</small></button><button type="button" id="valve" aria-pressed="false" title="Open the gas valves (V)">Valve gas<small>V</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Weather</span><button type="button" id="gust" title="A gust from astern (G)">Gust<small>G</small></button><button type="button" id="down" title="A downdraught (D)">Downdraught<small>D</small></button><button type="button" id="bolt" class="fire" title="Lightning (L)">Lightning<small>L</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Tap her to</span><button type="button" data-tap="spark" aria-pressed="true">Spark there</button><button type="button" data-tap="hole" aria-pressed="false">Punch a hole<small>3 m across</small></button><button type="button" data-tap="none" aria-pressed="false">Just look<small>H cycles</small></button></div>
  <dl class="card" id="card" aria-live="off"></dl>
  <div class="ctl-row"><span class="ctl-label">Show</span><button type="button" id="slow" aria-pressed="false" title="Quarter speed (M)">Slow motion</button><button type="button" id="ff" aria-pressed="false" title="Four times speed (F)">×4<small>F</small></button><button type="button" id="xr" aria-pressed="false" title="See the gas cells through the cover">Gas cells</button></div>
</div>`;

const foot = footHtml({
  theme, slug: "hindenburg",
  real: "her length (245 m), width (41.2 m) and gas (200,000 m³ in 16 cells: Wikipedia, airships.net); the lift of each gas, worked out as the density of air less the density of the gas, as ideal gases at 15 °C and sea-level pressure; her weight, set so that hydrogen with the cells 95% full holds her level, which comes to about 217 t (a published average gross weight is 215 t); where the fire was first seen (on top, forward of the upper fin, over cells 4 and 5: the American and German inquiries); the control car about 60 m up when the ropes went down (German inquiry); the bow on the ground 32 to 37 seconds after the first flame (newsreel timings); the people who died (36: 13 passengers, 22 crew, one man on the ground); flammable ranges, self-ignition temperatures and gas groups (NSW TestSafe, from IEC 60079-20-1; ammonia's from other tables); burning velocities for hydrogen, natural gas and ammonia (Int J Hydrogen Energy, 2024); a parachute's drag as half the air's density times speed squared times its drag coefficient times its area; her engines (four Daimler-Benz DB 602 diesels, 900 hp each continuous, reversible, on 6 m propellers: thisdayinaviation.com, airships.net), her speed (122 km/h cruising, 135 flat out), her usual cruising height (200 m: airships.net), and the water she landed with and dropped (21,900 kg aboard, 1,100 kg let go at frame 77: German inquiry); thrust from propeller momentum theory; Munk's moment on a long body at an angle; the mass of the gas itself, which has to be moved along with her",
  made: "the shape of her outline, fins, cars and windows (drawn from photographs, not plans); where her weight sits along her; the stiffness and strength of the frame and how it folds on the ground; how fast the fire runs along her and how long each cell takes to burn out, set from the real night for hydrogen (here the bow comes down a few seconds sooner than in the newsreels) and scaled from burning velocity for the others; where she breaks her back, and how the broken stern settles; propane's 0.46 m/s burning velocity, which we did not check; the propellers' efficiency (0.75), the fins' and elevators' areas and lift, and how the elevator man works his wheel; how fast the valves let gas out; the gusts, downdraughts and lightning, which are sized for effect; how strong the mooring mast is; how she crumples, tears and throws wreckage, and how the bits bounce and slide; the size of the field; how much air she drags along with her; the instant gas swap; the propane cloud, which you would not be able to see; the mooring mast's height; Gertie at five times life size, her 2.4 m parachute with her face on it (chosen for laughs, but flown on real drag), the dent she leaves in the field, and her walk",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Hindenburg", fig: "Fig 37", hint: "Pick a gas, or strike a spark", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "LZ 129 Hindenburg at Lakehurst, New Jersey, at 7:25 pm on 6 May 1937, a few seconds before she caught fire. She was built to fly on helium and flew on hydrogen. Fill her with anything you like: only hydrogen and helium can lift her. Then fly her: engines, elevators, ballast and gas valves, from the mooring mast up to cruising height, through gusts, downdraughts and lightning. Tap her to set her alight or punch holes in her. Fly her into the field or the mast and she crumples, tears open and comes apart. Gertie rides on the nose, drawn five times life size. If the ship falls she jumps, with a parachute far too small for a cow. If it burns at the mast, she rides it out. Fly her and wreck her, and she abandons ship. Thirty-six people died here. Nobody is drawn.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
