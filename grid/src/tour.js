// ===================== the demo tour: four cases, chosen by what happens in them =====================
// The tour picks events; the physics does the rest. The words and the expect bands come from measured runs
// (grid/test/measure.mjs), and grid/test/tour.test.mjs checks the physics still gives them.
const TRIP3 = [{ t: 3, do: "trip", arg: "C2-1" }, { t: 3, do: "trip", arg: "C2-2" }, { t: 3, do: "trip", arg: "C2-3" }];
const TOUR = [
  { id: "A", scene: "evening", setup: { ufls: true, batt: false, stage: 0 }, events: [{ t: 3, do: "trip", arg: "C3-2" }],
    say: ["Evening peak: 30 GW, 35 coal units spinning. One 722 MW unit trips.", "Frequency falls to 49.68 Hz and the governors catch it with the fast reserve, 650 MW. It settles just under 50."],
    expect: { nadirMin: 49.657, nadirMax: 49.697, stagesMin: 0, stagesMax: 0, dark: false } },
  { id: "B", scene: "evening", setup: { ufls: true, batt: false, stage: 0 }, events: TRIP3,
    say: ["Now three units at one station trip together: 2,166 MW, more than three times the fast reserve.", "Below 49.2 Hz the relays start dropping suburbs. Stage 1, stage 2: 1,200 MW gone in a fifth of a second each, and the rest of the country keeps its lights. Low point 49.13 Hz."],
    expect: { nadirMin: 49.109, nadirMax: 49.149, stagesMin: 2, stagesMax: 2, dark: false } },
  { id: "C", scene: "midday", setup: { ufls: true, batt: false, stage: 0 }, events: TRIP3,
    say: ["Midday: 6 GW of solar and only 22 coal units spinning, so about a third less inertia.", "The same three units. It falls faster, bottoming out 1.5 s after the trip instead of 2.4 s, and three stages go: 1,560 MW."],
    expect: { nadirMin: 49.057, nadirMax: 49.097, stagesMin: 3, stagesMax: 3, dark: false } },
  { id: "D", scene: "evening", setup: { ufls: false, batt: false, stage: 0 }, events: TRIP3,
    say: ["Evening again, the same three units, with the load shedding relays switched off.", "Nothing sheds. At 49.0 Hz the interconnector trips too: another 1,000 MW gone. At 47.5 Hz the generators give up, 12.7 s after the trip. Blackout.", "Black start: one pumped storage unit that can start on its own, a line to a coal station, then the first town, a block at a time."],
    expect: { nadirMin: 47.474, nadirMax: 47.5, stagesMin: 0, stagesMax: 0, dark: true } },
];
// run one case on a fresh grid for T seconds; returns what happened
function runCase(c, T) {
  const g = makeGrid(c.scene);
  g.setUfls(c.setup.ufls); g.setBatteries(c.setup.batt); g.setStage(c.setup.stage);
  const ev = c.events.slice().sort((a, b) => a.t - b.t);
  let nadir = 99, tNadir = 0, i = 0;
  const steps = Math.round(T / GRIDC.DT);
  for (let k = 0; k < steps; k++) {
    while (i < ev.length && g.t >= ev[i].t - 1e-9) { const e = ev[i++]; if (e.do === "trip") g.trip(e.arg); else if (e.do === "tripBiggest") g.tripBiggest(e.arg); else if (e.do === "loseTie") g.loseTie(); }
    g.step(1);
    if (!g.dark && g.f < nadir) { nadir = g.f; tNadir = g.t; }
  }
  return { nadir, tNadir, stages: g.stagesFired.slice(), shedMW: g.sheddedMW, dark: g.dark, fEnd: g.f, log: g.log.slice(), tie: g.fleet.importMW === 0, g };
}
