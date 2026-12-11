// ===================== the tour: five measured mornings =====================
// Each case is run by the same physics the page runs; the words carry what the model measured (see the tests).
const TOUR = [
  { id: "A", name: "A warm morning", opts: { airC: 20, shear: 1 }, cam: "stack",
    say: ["20 °C. The O-rings spring back fast enough to follow the joint as it opens.", "Orbit in under nine minutes. The rings sealed in the first fifth of a second and never let go."] },
  { id: "B", name: "The real morning", opts: { airC: 2.2, shear: 1 }, cam: "stack",
    say: ["2 °C, and the joint nearer −2 °C. Cold rubber springs back slowly, and the joint opens 0.033 in in 0.6 s.", "Smoke from 0.68 s until burnt propellant glazed the gap at 2.7 s. The wind shear bent the booster, the glaze cracked at 58.8 s, and the flame reached the tank at 73 s."] },
  { id: "C", name: "The same cold, a calm morning", opts: { airC: 2.2, shear: 0 }, cam: "stack",
    say: ["The same cold joint, but no wind shear to bend it.", "The glaze held and it made orbit. In this model, anyway: a calm day may have been enough."] },
  { id: "D", name: "Colder still", opts: { airC: -8, shear: 1 }, cam: "stack",
    say: ["−8 °C. The rubber barely moves.", "The gap is too wide for the glaze to bridge: flame at 2.8 s, the tank at 11 s, a few hundred metres up."] },
  { id: "E", name: "The fixed joint", opts: { airC: 2.2, shear: 1, heaters: true, capture: true, third: true }, cam: "stack",
    say: ["The real cold, with the joint fitted afterwards: heaters holding the seals at 24 °C, a capture latch and a third O-ring.", "Orbit. The fixed joint doesn't care what the weather does."] },
];
const runCase = (c) => runMission(c.opts);
