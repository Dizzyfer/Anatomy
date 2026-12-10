import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

// The names the page looks up in the model. Blender itself cannot be unit-tested from here; the export writes
// assets/manifest.json with every node's name, and this checks the contract against it.
export const NAMES = [
  "casing_top", "casing_left", "casing_right", "casing_back", "casing_front", "frame", "cup_tray", "drip_tray", "drip_grate", "feet",
  "group_e61", "group_lever", "screen_stock", "screen_precision", "screen_scaled", "screen_bent",
  "pf_spouted", "pf_bottomless", "basket_precision18", "basket_precision20", "basket_stock", "basket_pressurised",
  "boiler", "boiler_element", "hx_tube", "thermosiphon_in", "thermosiphon_out", "pump_vibe", "pump_rotary", "opv", "pstat", "safety_valve", "vacuum_breaker", "tank", "tank_water", "sight_glass",
  "gauge_brew", "gauge_brew_needle", "gauge_boiler", "gauge_boiler_needle", "steam_wand", "steam_knob", "water_wand",
  "cup", "scale", "scale_display", "jug", "bench",
  "path_pump_hx", "path_hx_group", "path_ts_in", "path_ts_out", "path_opv_tank", "path_safety",
];
const MAN = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/manifest.json");
test("the exported model has every part the page looks up", () => {
  assert.ok(existsSync(MAN), "no assets/manifest.json yet (written by the export)");
  const have = new Set(JSON.parse(readFileSync(MAN, "utf8")).nodes);
  const missing = NAMES.filter((n) => !have.has(n));
  assert.deepEqual(missing, []);
});
