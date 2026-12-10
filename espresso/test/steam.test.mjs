import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { psatMPa, tsatC, hf, hg, rhof, rhog, cpw, gauge, absMPa } = load(["steam.js"], ["psatMPa", "tsatC", "hf", "hg", "rhof", "rhog", "cpw", "gauge", "absMPa"]);
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || "") + " " + a + " vs " + b);

test("saturation pressure from IAPWS-IF97 region 4", () => {
  near(psatMPa(100), 0.101418, 1e-5, "100 C");
  near(psatMPa(120), 0.198665, 1e-5, "120 C");
  near(psatMPa(130), 0.27026, 2e-5, "130 C");
});
test("saturation temperature is its inverse", () => {
  near(tsatC(0.27026), 130.0, 0.01);
  for (let T = 20; T <= 200; T += 7) near(tsatC(psatMPa(T)), T, 1e-6, "round trip " + T);
});
test("enthalpy and density against the tables", () => {
  near(hg(120) - hf(120), 2202.1, 5, "hfg 120");
  near(rhof(120), 943.1, 2, "rhof 120");
  near(rhog(120), 1.121, 0.02, "rhog 120");
  near(hf(95), (377.04 + 419.17) / 2, 0.3, "hf between nodes");
  near(cpw(60), 4.185, 0.03, "cp 60");
});
test("the pressure switch band, 1.0 to 1.3 bar gauge", () => {
  near(gauge(absMPa(1.0)), 1.0, 1e-12);
  near(tsatC(absMPa(1.0)), 120.4, 0.2, "1.0 barg");
  near(tsatC(absMPa(1.3)), 124.9, 0.2, "1.3 barg");
  near(tsatC(absMPa(1.8)), 131.35, 0.05, "safety valve 1.8 barg");
});
