import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const L = load(["joint.js", "flight.js", "mission.js", "tour.js", "chart.js"], ["TOUR", "runCase", "FLIGHTS"]);
const R = Object.fromEntries(L.TOUR.map((c) => [c.id, L.runCase(c)]));
test("the five cases land where they were measured", () => {
  console.log(JSON.stringify(R));
  assert.deepEqual(L.TOUR.map((c) => c.id), ["A", "B", "C", "D", "E"]);
  assert.equal(R.A.outcome, "orbit"); assert.equal(R.B.outcome, "flight"); assert.ok(R.B.failAt >= 72 && R.B.failAt <= 74.5);
  assert.equal(R.C.outcome, "orbit"); assert.equal(R.D.outcome, "pad"); assert.equal(R.E.outcome, "orbit");
});
test("the words: no em dashes, nobody named, nothing about deaths", () => {
  for (const c of L.TOUR) for (const s of [c.name, ...c.say]) { assert.ok(!/—/.test(s), s); assert.ok(!/(died|death|killed|crew|astronaut|Thiokol|NASA|Boisjoly|McAuliffe)/i.test(s), s); }
});
test("the engineers' chart: 23 earlier flights, 51-C at 53 °F and 61-A at 75 °F both with seal damage", () => {
  assert.equal(L.FLIGHTS.length, 23);
  const c = L.FLIGHTS.find((f) => f.flight === "51-C"), a = L.FLIGHTS.find((f) => f.flight === "61-A");
  assert.ok(c && c.tempF === 53 && c.damage > 0); assert.ok(a && a.tempF === 75 && a.damage > 0);
});
