// ===================== the tour: five measured cases =====================
// Each case is run by the same physics the page runs; the bands are what the model measured (see the tests).
// The boiler case compresses the boiler's time on the page (minutes to seconds); here it runs in real time.
const TOUR_BASE = { doseG: 18, grindUm: 300, tiltMm: 0, distribution: "good", basket: "precision18", screen: "stock", seed: 1 };
const TOUR = [
  { id: "A", name: "Dialled in", puck: {}, cam: "cup", expect: "36 g in 25 to 32 s, 18 to 22 % extracted: balanced",
    say: ["18 g of coffee ground to 300 µm, tamped level. Five seconds of soak, then 9 bar until 36 g are in the cup.", "28 s, 19.7 % of the coffee dissolved: balanced. Notice the first drops took 10 s: the puck has to soak up its own weight in water first."] },
  { id: "B", name: "Too coarse", puck: { grindUm: 600 }, cam: "cup", expect: "a gusher under 15 s: sour",
    say: ["The same coffee ground twice as coarse: bigger gaps, and Darcy's law says flow goes with the square of the grain size.", "A gusher: 36 g in 12 s. The pump can't even hold 9 bar against it, and only 15.6 % dissolved: sour."] },
  { id: "C", name: "Too fine", puck: { grindUm: 200 }, cam: "cup", expect: "a choke: over 45 s or under 20 g at 60 s: bitter",
    say: ["Now ground fine, 200 µm: the puck chokes the flow and the water sits in it for longer.", "48 s for 36 g, and 25.7 % dissolved: the slow, bitter compounds come out too. Over-extracted."] },
  { id: "D", name: "A wonky tamp", puck: { tiltMm: 3 }, portafilter: "bottomless", cam: "puck", expect: "a channel on the loose side",
    say: ["Dialled again, but tamped 3 mm crooked, in the bottomless holder so you can see underneath.", "The loose side of the puck runs 1.7 times faster than average: a channel. It feeds itself, because what washes out makes the path easier still."] },
  { id: "E", name: "Three sabotages", boiler: true, cam: "boiler", expect: "the safety valve lifts at 1.8 bar; plugged, with the cutout bridged too, the boiler bursts at 10 bar",
    say: ["The boiler: jam its pressure switch so the element never stops. The boiler's clock runs 20 times fast from here.", "The safety valve lifts at 1.8 bar and holds it. That's what it's for. Now plug it, and bridge the element's 165 °C cutout.", "10 bar: the boiler lets go. 1.2 kg of water at 184 °C flashes to steam, about 434 kJ. It took all three safety layers failing."] },
];
function runCase(c) {
  if (c.boiler) return runBoilerCase();
  const m = readyMachine({}, 2400, 5), p = makePuck(Object.assign({}, TOUR_BASE, c.puck));
  const s = makeShot(m, p, { auto: true });
  while (!s.done) s.step(SHOT.dt);
  return Object.assign({ id: c.id, portafilter: c.portafilter || "spouted" }, s.result);
}
function runBoilerCase() {
  const m = readyMachine({}, 1200, 0);
  m.jam.pstat = true;
  let liftBar = null, t = 0;
  for (; t < 3600 && liftBar === null; t += 0.1) { m.step(0.1); if (m.boiler.safetyOpen) liftBar = m.boiler.Pbarg; }
  m.jam.safety = true; m.jam.cutout = true; m.boiler.cutout = false;
  const t0 = t;
  for (; t < 7200 && !m.boiler.burst; t += 0.1) m.step(0.1);
  const r2 = (x) => Math.round(x * 100) / 100;
  return { id: "E", liftBar: liftBar === null ? null : r2(liftBar), burst: m.boiler.burst, burstBar: r2(m.boiler.burstAt), burstJ: Math.round(m.burstJ), burstKg: r2(m.boiler.burstKg), secondsToBurst: Math.round(t - t0) };
}
