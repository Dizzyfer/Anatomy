// ===================== the milk: steam condensing into a jug =====================
// Steam from the wand condenses in the milk: each kilogram gives up its latent heat and then cools to the milk's
// temperature (the steam tables' hg at the boiler's temperature less hf at the milk's), and stays in the jug as water.
// Whole milk: 3.93 kJ/kg K, 1.03 kg/L (handbook values). Ready at 60 to 65 °C; past 70 °C it scalds (the proteins
// cook and it tastes of it). Gertie supplying the milk on the spot is the joke: "Supercow. The one made-up joke."
const MILK = { cp: 3.93, rho: 1.03, ready: [60, 65], scald: 70 };
function makeMilk(ml, T0) {
  const k = { ml: ml === undefined ? 200 : ml, T: T0 === undefined ? 4 : T0 };
  k.g = k.ml * MILK.rho;
  // dt s, steam in kg/s, the boiler at P bar gauge
  k.step = (dt, steamKgps, Pbarg) => {
    if (!(steamKgps > 0)) return k;
    const Ts = tsatC(absMPa(Pbarg || 0)), dm = steamKgps * dt, q = dm * (hg(Ts) - hf(k.T)) * 1000;
    k.T += q / (((k.g + dm * 1000) / 1000) * MILK.cp * 1000); k.g += dm * 1000;
    return k;
  };
  k.state = () => (k.T > MILK.scald ? "scalded" : k.T > MILK.ready[1] ? "hot" : k.T >= MILK.ready[0] ? "ready" : "cold");
  return k;
}
