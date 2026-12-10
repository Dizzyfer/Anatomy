import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { TOUR } = load(["steam.js", "machine.js", "puck.js", "shot.js", "tour.js"], ["TOUR"]);
test("the tour has five cases, A to E, each saying what to expect", () => {
  assert.deepEqual(TOUR.map((c) => c.id), ["A", "B", "C", "D", "E"]);
  for (const c of TOUR) { assert.ok(c.name && c.expect, c.id); assert.ok(!/—/.test(c.name + c.expect), "no em dashes: " + c.id); }
});
test("only the boiler case runs the boiler; the rest pull a shot", () => {
  assert.deepEqual(TOUR.filter((c) => c.boiler).map((c) => c.id), ["E"]);
  assert.equal(TOUR.find((c) => c.id === "D").portafilter, "bottomless");
});
