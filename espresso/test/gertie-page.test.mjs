// Gertie on the bench: she's there, she supplies the milk, she survives the burst, and her hat goes.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const ready = async () => { const o = await open("index.html"); await o.page.waitForFunction(() => window.__fig.model !== "loading", null, { timeout: 120000, polling: 250 }); return o; };
const runUntil = async (page, fn, maxFrames = 3000) => { for (let i = 0; i < maxFrames / 20; i++) { if (await page.evaluate(fn)) return true; await page.evaluate(() => window.__frames(20, 100)); } return false; };

test("Gertie is on the bench with her hat on, and steaming her milk heats it", async () => {
  const { page, errors } = await ready();
  const r = await page.evaluate(() => { const s = window.__fig.three.scene, g = s.getObjectByName("gertie"), h = s.getObjectByName("gertie_hat"); return { g: !!g, h: !!h, hatOnHer: h && h.parent.name === "gertie_root" }; });
  assert.deepEqual(r, { g: true, h: true, hatOnHer: true });
  await page.click('[data-act="steam"]');
  assert.ok(await runUntil(page, () => window.__fig.S.said.includes("60 °C"), 800), "milk never reached 60 °C");
  const m = await page.evaluate(() => document.querySelector("[data-m=milk]").textContent); assert.match(m, /Milk 6\d °C/);
  assert.deepEqual(errors, []);
  await page.close();
});
test("her hat leaves on the burst; she stays; reset puts it back", async () => {
  const { page } = await ready();
  await page.click('[data-tab="break"]'); for (const k of ["pstat", "safety", "cutout"]) await page.click('[data-break="' + k + '"]');
  assert.ok(await runUntil(page, () => window.__fig.m.boiler.burst), "no burst");
  await page.evaluate(() => window.__frames(30, 100));
  const r = await page.evaluate(() => { const s = window.__fig.three.scene, h = s.getObjectByName("gertie_hat"), g = s.getObjectByName("gertie"); return { flying: window.__fig.gertie.flying, off: h.parent.name !== "gertie_root", still: g.visible && g.parent.name === "gertie_root" }; });
  assert.deepEqual(r, { flying: true, off: true, still: true });
  await page.click('[data-tab="run"]'); await page.click('[data-act="reset"]'); await page.evaluate(() => window.__frames(3));
  assert.equal(await page.evaluate(() => window.__fig.three.scene.getObjectByName("gertie_hat").parent.name), "gertie_root");
  await page.close();
});
