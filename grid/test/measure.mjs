// Measure the tour cases: node grid/test/measure.mjs  (prints what the physics does in each)
import { load } from "./load.mjs";
const { TOUR, runCase } = load(["fleet.js", "relays.js", "grid.js", "island.js", "tour.js"], ["TOUR", "runCase"]);
for (const c of TOUR) {
  const r = runCase(c, 120);
  const darkAt = (r.log.find((e) => e.kind === "blackout") || {}).t;
  console.log(c.id, c.scene, "nadir", r.nadir.toFixed(3), "at", r.tNadir.toFixed(2), "stages", JSON.stringify(r.stages), "shed", Math.round(r.shedMW), "tie", r.tie, "dark", r.dark, darkAt ? "at " + darkAt.toFixed(2) : "", "fEnd", r.fEnd.toFixed(3));
  console.log("   ", r.log.map((e) => e.t.toFixed(2) + " " + e.kind + " " + e.what).join(" | "));
}
