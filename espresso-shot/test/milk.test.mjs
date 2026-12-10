import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const L = load(["steam.js", "machine.js", "milk.js", "shot.js", "puck.js"], ["makeMilk", "MILK", "readyMachine", "hf", "hg"]);
test("200 ml of milk from 4 °C to 60 °C takes 15 to 40 s at 1.2 bar, as the hand calc says", () => {
  const steam = 0.0012; // kg/s, about what the wand passes at 1.2 bar (made up, from the machine's orifice)
  const k = L.makeMilk(200, 4); let t = 0;
  while (k.T < 60 && t < 120) { k.step(0.05, steam, 1.2); t += 0.05; }
  // hand calc: the milk's heat over what a kilogram of steam gives up condensing and cooling to the milk's temperature
  const need = 0.2 * 1.03 * L.MILK.cp * 1000 * (60 - 4), give = (L.hg(123.5) - L.hf(32)) * 1000, hand = need / give / steam;
  console.log("model " + t.toFixed(1) + " s, hand calc " + hand.toFixed(1) + " s, milk " + k.g.toFixed(0) + " g after");
  assert.ok(t >= 15 && t <= 40, String(t)); assert.ok(Math.abs(t - hand) / hand < 0.1, t + " vs " + hand);
  assert.ok(k.g > 206, "the condensed steam stays in the milk: " + k.g);
});
test("the milk's story: ready at 60 to 65 °C, scalded over 70", () => {
  const k = L.makeMilk(200, 4);
  assert.equal(k.state(), "cold"); k.T = 62; assert.equal(k.state(), "ready"); k.T = 68; assert.equal(k.state(), "hot"); k.T = 71; assert.equal(k.state(), "scalded");
});
test("the boiler's pressure drops while the wand is open", () => {
  const m = L.readyMachine({}, 2400, 0); for (let t = 0; t < 60; t += 0.1) m.step(0.1);
  const P0 = m.boiler.Pbarg; m.steamOpen = true; for (let t = 0; t < 25; t += 0.1) m.step(0.1);
  console.log("boiler " + P0.toFixed(2) + " -> " + m.boiler.Pbarg.toFixed(2) + " bar, steam " + (m.boiler.steamKgps * 1000).toFixed(2) + " g/s");
  assert.ok(m.boiler.Pbarg < P0 - 0.1, P0 + " -> " + m.boiler.Pbarg);
});
