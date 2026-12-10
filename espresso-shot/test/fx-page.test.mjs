// Effects driven by the physics: the stream's width from the flow, bottomless jets where the puck channels, the
// boiler needle from the boiler's pressure, the burst and a whole machine after reset.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const ready = async (w, h) => { const o = await open("index.html", w, h); await o.page.waitForFunction(() => window.__fig.model !== "loading", null, { timeout: 120000, polling: 250 }); return o; };
const runUntil = async (page, fn, maxFrames = 1200) => { for (let i = 0; i < maxFrames / 20; i++) { if (await page.evaluate(fn)) return true; await page.evaluate(() => window.__frames(20, 100)); } return false; };

test("the stream gets wider with more flow: a coarse grind gushes", async () => {
  const { page, errors } = await ready();
  const widthAt = async () => { await page.click('[data-act="pull"]'); await runUntil(page, () => window.__fig.shot.result.yieldG > 15); return page.evaluate(() => ({ r: window.__fig.fx.streamR, q: window.__fig.m.flow.Qpuck })); };
  const a = await widthAt(); await runUntil(page, () => window.__fig.shot.done);
  await page.evaluate(() => { const g = document.querySelector("#grind"); g.value = 600; g.dispatchEvent(new Event("input", { bubbles: true })); });
  const b = await widthAt(); console.log(JSON.stringify({ a, b }));
  assert.ok(a.r > 0 && b.r > a.r * 1.3, JSON.stringify({ a, b }));
  assert.deepEqual(errors, []);
  await page.close();
});
test("bottomless with a crooked tamp: spray jets, on the loose side", async () => {
  const { page } = await ready();
  await page.click('[data-tab="parts"]'); await page.click('[data-pf="bottomless"]'); await page.click('[data-tab="shot"]');
  await page.evaluate(() => { const g = document.querySelector("#tilt"); g.value = 3; g.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.click('[data-act="pull"]');
  await runUntil(page, () => window.__fig.shot.result.yieldG > 18);
  const r = await page.evaluate(() => ({ n: window.__fig.fx.jetCount, x: window.__fig.fx.jetX }));
  console.log(JSON.stringify(r));
  assert.ok(r.n > 0, "no jets"); assert.ok(r.x.every((x) => x > 0), "jets on the loose (+x) side: " + r.x);
  await page.close();
});
test("the boiler needle reads the boiler's pressure to 0.05 bar", async () => {
  const { page } = await ready();
  await page.evaluate(() => window.__frames(30, 100));
  const r = await page.evaluate(() => { const V = window.__fig.V, g = V.man.needles.gauge_boiler_needle, deg = (V.node("gauge_boiler_needle").rotation.z * 180) / Math.PI; return { read: ((deg - g.minDeg) / (g.maxDeg - g.minDeg)) * g.max, P: window.__fig.m.boiler.Pbarg }; });
  assert.ok(Math.abs(r.read - r.P) < 0.05, JSON.stringify(r));
  await page.close();
});
test("three sabotages burst the boiler and throw the panels; reset gives a whole machine", async () => {
  const { page, errors } = await ready();
  await page.click('[data-tab="break"]');
  for (const k of ["pstat", "safety", "cutout"]) await page.click('[data-break="' + k + '"]');
  assert.ok(await runUntil(page, () => window.__fig.m.boiler.burst, 3000), "no burst");
  await page.evaluate(() => window.__frames(40, 100));
  const flown = await page.evaluate(() => window.__fig.fx.panels.map((p) => p.n.getWorldPosition(new window.__fig.three.scene.position.constructor()).distanceTo(p.p0) > 0.05 || !p.n.visible));
  assert.ok(flown.every(Boolean), JSON.stringify(flown));
  await page.click('[data-tab="run"]'); await page.click('[data-act="reset"]'); await page.evaluate(() => window.__frames(5));
  const r = await page.evaluate(() => ({ burst: window.__fig.m.boiler.burst, jam: Object.values(window.__fig.m.jam).some(Boolean), back: window.__fig.fx.panels.every((p) => p.n.visible && p.n.position.distanceTo(p.p0) < 1e-6 && p.n.parent === p.parent), puffs: window.__fig.fx.puffs.filter((p) => p.s.visible).length, P: window.__fig.m.boiler.Pbarg }));
  assert.deepEqual({ burst: r.burst, jam: r.jam, back: r.back, puffs: r.puffs }, { burst: false, jam: false, back: true, puffs: 0 });
  assert.ok(r.P > 0.9 && r.P < 1.4, String(r.P));
  assert.deepEqual(errors, []);
  await page.close();
});
