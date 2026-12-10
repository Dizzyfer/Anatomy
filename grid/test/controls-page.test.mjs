// The controls: days and sliders, Shed now, the cloud, replay, the words, the scene under the pointer.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const fast = (page, n) => page.evaluate(async (n) => { window.__mk2skip = true; for (let i = 0; i < n; i += 60) await window.__frames(Math.min(60, n - i)); window.__mk2skip = false; await window.__frames(1); }, n);
const coalOn = (page) => page.evaluate(() => window.__fig.grid.fleet.units.filter((u) => u.online && u.kind === "coal").length);
const slide = (page, id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = String(v); e.dispatchEvent(new Event("input", { bubbles: true })); }, [id, v]);
const story = (page) => page.textContent("#shot");

test("the demand slider at night commits fewer units, and the readout names the day", async () => {
  const { page, errors } = await open("index.html");
  await page.click('[data-day="night"]');
  const n0 = await coalOn(page);
  await slide(page, "s-load", 19000);
  assert.ok(await coalOn(page) < n0, "fewer coal units");
  assert.equal(await page.evaluate(() => window.__fig.grid.fleet.loadMW), 19000);
  assert.match(await story(page), /19/);
  await fast(page, 4);
  assert.match(await page.textContent("[data-readout]"), /Night/);
  assert.deepEqual(errors, []);
  await page.close();
});
test("sliders lock after a trip", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="trip1"]'); await fast(page, 4);
  for (const id of ["s-load", "s-solar", "s-wind", "s-import", "stage"]) assert.equal(await page.isDisabled("#" + id), true, id);
  assert.equal(await page.isVisible(".gr-locknote"), true);
  await page.close();
});
test("solar is locked at night", async () => {
  const { page } = await open("index.html");
  await page.click('[data-day="night"]'); await fast(page, 2);
  assert.equal(await page.isDisabled("#s-solar"), true);
  await page.focus("#s-solar").catch(() => {}); await page.keyboard.press("End");
  assert.equal(await page.evaluate(() => window.__fig.grid.fleet.solarMW), 0);
  await page.click('[data-day="midday"]'); await fast(page, 2);
  assert.equal(await page.isDisabled("#s-solar"), false);
  await slide(page, "s-solar", 12000);
  assert.equal(await page.evaluate(() => window.__fig.grid.fleet.solarMW), 12000);
  await page.close();
});
test("the cloud button only works at midday", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="reset"]'); await fast(page, 2);
  assert.equal(await page.isDisabled('[data-act="cloud"]'), true);
  await page.click('[data-day="midday"]'); await fast(page, 2);
  await page.click('[data-act="cloud"]'); await fast(page, 60);
  assert.equal(await page.evaluate(() => window.__fig.grid.log.some((e) => e.kind === "cloud")), true);
  assert.match(await story(page), /cloud/i);
  await page.close();
});
test("Shed now drops load and marks where", async () => {
  const { page } = await open("index.html");
  await page.click('[data-relays="off"]'); await page.click('[data-act="trip3"]'); await fast(page, 30);
  await page.click('[data-act="shed"]'); await fast(page, 3);
  assert.equal(await page.evaluate(() => window.__fig.grid.manualShedMW), 500);
  assert.ok(await page.locator(".gr-flag").count() > 0, "a flag on the stage");
  assert.match(await story(page), /500 MW/);
  await page.close();
});
test("replay keeps the day settings", async () => {
  const { page } = await open("index.html");
  await page.click('[data-day="night"]'); await slide(page, "s-load", 22000);
  await page.click('[data-act="trip1"]'); await fast(page, 300);
  await page.click('[data-act="replay"]'); await fast(page, 10);
  assert.equal(await page.evaluate(() => window.__fig.grid.fleet.loadMW), 22000);
  assert.equal(await page.evaluate(() => window.__fig.S.scene), "night");
  await page.close();
});
test("replay is exact with relay and battery toggles mid-event", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="trip3"]'); await fast(page, 60);
  await page.click('[data-batt="on"]'); await fast(page, 60);
  await page.click('[data-relays="off"]'); await fast(page, 900);
  const a = await page.evaluate(() => ({ n: window.__fig.S.nadir, st: window.__fig.grid.stagesFired.slice(), b: window.__fig.grid.battMW }));
  await page.click('[data-act="replay"]'); await fast(page, 1020);
  const b = await page.evaluate(() => ({ n: window.__fig.S.nadir, st: window.__fig.grid.stagesFired.slice(), b: window.__fig.grid.battMW }));
  assert.ok(Math.abs(a.n - b.n) < 0.001, a.n + " vs " + b.n); assert.deepEqual(a.st, b.st);
  await page.close();
});
test("the interconnector button tells its own story", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="tie"]'); await fast(page, 3);
  const s = await story(page);
  assert.match(s, /interconnector/i); assert.doesNotMatch(s, /Below 49\.0/);
  await page.close();
});
test("three units are told as one event of 1,993 MW", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="trip3"]'); await fast(page, 3);
  assert.match(await story(page), /1,993 MW/);
  await page.close();
});
test("clicking a coal unit's lamp trips it; hovering shows its rating", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="reset"]'); await fast(page, 240);
  const p = await page.evaluate(() => { const u = window.__fig.L.stations.find((s) => s.id === "C5").units[2]; return window.__fig.toCss([u.lamp[0], u.lamp[1], 0.3]); });
  await page.mouse.move(p[0], p[1]); await fast(page, 2);
  assert.equal(await page.isVisible(".gr-tip"), true); assert.match(await page.textContent(".gr-tip"), /722 MW/);
  await page.mouse.click(p[0], p[1]); await fast(page, 2);
  assert.equal(await page.evaluate(() => window.__fig.grid.fleet.units.find((u) => u.id === "C5-3").online), false);
  await page.close();
});
test("scene clicks are ignored while dark", async () => {
  const { page } = await open("index.html");
  await page.click('[data-relays="off"]'); await page.click('[data-act="trip3"]'); await fast(page, 1200);
  assert.equal(await page.evaluate(() => window.__fig.grid.dark), true);
  const p = await page.evaluate(() => { const u = window.__fig.L.stations.find((s) => s.id === "C5").units[2]; return window.__fig.toCss([u.lamp[0], u.lamp[1], 0.3]); });
  await page.mouse.click(p[0], p[1]); await fast(page, 2);
  assert.equal(await page.evaluate(() => window.__fig.grid.log.filter((e) => e.kind === "trip").length), 3);
  await page.close();
});
