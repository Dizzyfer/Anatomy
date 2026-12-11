// What is on screen after the bang, under the canopy and in orbit, and what Reset brings back.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const start = (page, c) => page.evaluate((c) => { const f = window.__fig; f.S.noRender = true; const t = document.querySelector("#temp"); t.value = c; t.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector('[data-act="launch"]').click(); }, c);
const until = async (page, fn, max = 300, n = 20, ms = 100) => { for (let i = 0; i < max && !(await page.evaluate(fn)); i++) await page.evaluate(([n, ms]) => window.__frames(n, ms), [n, ms]); return page.evaluate(fn); };
const drawn = (page) => page.evaluate(() => window.__fig.S.drawn.slice());
const STACK = ["core", "srb1", "srb-1", "gertie"];
async function resetChecks(page) {
  await page.click('[data-act="reset"]');
  await page.evaluate(() => window.__frames(2, 50));
  const d = await drawn(page);
  for (const k of STACK) assert.ok(d.includes(k), k + " after reset: " + d);
  assert.ok(!d.includes("bang") && !d.includes("globe") && !d.includes("gertie-nohat"), String(d));
  const r = await page.evaluate(() => ({ globe: window.__fig.E.globe, zoom: window.__fig.E.goal.zoom, fall: window.__fig.fall, phase: window.__fig.S.phase }));
  assert.deepEqual(r, { globe: null, zoom: 1, fall: null, phase: "pad" });
}

test("the real morning: the stack goes, the fireball shows, the canopy opens below 3 km, she lands hatless", async () => {
  const { page, errors } = await open("index.html");
  await start(page, 2.2);
  assert.ok(await until(page, () => window.__fig.bang !== null));
  await page.evaluate(() => window.__frames(5, 100));
  let d = await drawn(page);
  assert.ok(d.includes("bang"), String(d)); for (const k of ["core", "srb1", "gertie"]) assert.ok(!d.includes(k), k + " still drawn");
  assert.ok(d.includes("gertie-nohat"));
  assert.ok(await until(page, () => window.__fig.fall.canopy));
  const z = await page.evaluate(() => window.__fig.fall.pos[2]);
  assert.ok(z <= 3000 && z > 2500, String(z));
  await page.evaluate(() => window.__frames(5, 100));
  assert.ok((await drawn(page)).some((k) => /^canopy/.test(k)));
  await page.evaluate(() => window.__fig.act("warp"));
  assert.ok(await until(page, () => window.__fig.fall.landed));
  assert.equal(await page.evaluate(() => window.__fig.fall.hatOff), true);
  await resetChecks(page);
  assert.deepEqual(errors, []);
  await page.close();
});
test("a cold pad loss resets cleanly mid-fireball", async () => {
  const { page } = await open("index.html");
  await start(page, -8);
  assert.ok(await until(page, () => window.__fig.bang !== null));
  assert.equal(await page.evaluate(() => window.__fig.mission.outcome), "pad");
  await resetChecks(page);
  await page.close();
});
async function toOrbit(page, warpAtSep) {
  await start(page, 20);
  await until(page, () => window.__fig.mission.flight.phase !== "boosters", 300, 20, 100);
  if (warpAtSep) await page.evaluate(() => window.__fig.act("warp"));
  await until(page, () => window.__fig.mission.outcome === "orbit", 600, 20, 100);
  return page.evaluate(() => ({ t: window.__fig.mission.events.find((e) => e.kind === "orbit").t, v: window.__fig.mission.last.v }));
}
test("orbit: after cutoff the camera pulls out to the globe and the orbit line", async () => {
  const { page, errors } = await open("index.html");
  await toOrbit(page, true);
  assert.ok(await until(page, () => window.__fig.orbitT > 6, 100, 10, 100));
  await page.evaluate(() => window.__frames(3, 100));
  const r = await page.evaluate(() => ({ globe: !!window.__fig.E.globe, zoom: window.__fig.E.goal.zoom, d: window.__fig.S.drawn.slice() }));
  assert.equal(r.globe, true); assert.ok(r.zoom < 1, String(r.zoom)); assert.ok(r.d.includes("globe") && r.d.includes("orbit-line"), String(r.d));
  await resetChecks(page);
  assert.deepEqual(errors, []);
  await page.close();
});
test("time warp across separation and cutoff gives the same cutoff", async () => {
  const a = await open("index.html"), b = await open("index.html");
  const ra = await toOrbit(a.page, false), rb = await toOrbit(b.page, true);
  assert.ok(Math.abs(ra.t - rb.t) <= 0.1, ra.t + " vs " + rb.t); assert.ok(Math.abs(ra.v - rb.v) <= 1, ra.v + " vs " + rb.v);
  await a.page.close(); await b.page.close();
});
test("warp works any time, even with the boosters burning", async () => {
  const { page } = await open("index.html");
  await start(page, 20);
  await page.evaluate(() => window.__frames(10, 100));
  await page.click('[data-tab="run"]'); await page.click('[data-warp="10"]');
  assert.equal(await page.evaluate(() => window.__fig.S.warp), 10);
  assert.equal(await page.evaluate(() => window.__fig.mission.flight.phase), "boosters");
  await page.close();
});
