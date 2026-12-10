// ===================== the tour: five measured cases =====================
// Each case is run by the same physics the page runs; the bands are what the model measured (see the tests).
// The boiler case compresses the boiler's time on the page (minutes to seconds); here it runs in real time.
const TOUR_BASE = { doseG: 18, grindUm: 300, tiltMm: 0, distribution: "good", basket: "precision18", screen: "stock", seed: 1 };
const TOUR = [
  { id: "A", name: "Dialled in", puck: {}, expect: "36 g in 25 to 32 s, 18 to 22 % extracted: balanced" },
  { id: "B", name: "Too coarse", puck: { grindUm: 600 }, expect: "a gusher under 15 s: sour" },
  { id: "C", name: "Too fine", puck: { grindUm: 200 }, expect: "a choke: over 45 s or under 20 g at 60 s: bitter" },
  { id: "D", name: "A wonky tamp", puck: { tiltMm: 3 }, portafilter: "bottomless", expect: "a channel on the loose side" },
  { id: "E", name: "Three sabotages", boiler: true, expect: "the safety valve lifts at 1.8 bar; plugged, with the cutout bridged too, the boiler bursts at 10 bar" },
];
function runCase(c) {
  if (c.boiler) return runBoilerCase();
  const m = readyMachine({}, 2400, 5), p = makePuck(Object.assign({}, TOUR_BASE, c.puck));
  const s = makeShot(m, p, { auto: true });
  while (!s.done) s.step(0.05);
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
