// The controls: a shot pulled from the defaults lands where the tour says; parts lock while the lever is up; the puck
// panel switches views.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const meter = (page) => page.evaluate(() => ({ time: document.querySelector("[data-m=time]").textContent, yield: document.querySelector("[data-m=yield]").textContent, taste: document.querySelector("[data-m=taste]").textContent, ey: document.querySelector("[data-m=ey]").textContent }));

test("pull a shot from the defaults: the meter shows 25 to 32 s and balanced", async () => {
  const { page, errors } = await open("index.html");
  await page.click('[data-act="pull"]');
  for (let i = 0; i < 10 && !(await page.evaluate(() => window.__fig.shot.done)); i++) await page.evaluate(() => window.__frames(60, 100));
  const m = await meter(page); console.log(JSON.stringify(m));
  const t = parseFloat(m.time);
  assert.ok(t >= 25 && t <= 32, m.time); assert.match(m.taste, /balanced/i); assert.ok(parseFloat(m.yield) >= 35.5, m.yield);
  assert.equal(await page.evaluate(() => window.__fig.m.lever), "rest");
  assert.deepEqual(errors, []);
  await page.close();
});
test("parts are locked while the lever is up, and free again after", async () => {
  const { page } = await open("index.html");
  await page.click('[data-lever="brew"]'); await page.evaluate(() => window.__frames(10, 100));
  assert.equal(await page.isDisabled('[data-basket="stock"]'), true);
  assert.equal(await page.isDisabled("#grind"), true);
  await page.evaluate(() => { const g = document.querySelector("#grind"); g.value = 600; g.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.equal(await page.evaluate(() => window.__fig.shot.p.o.grindUm), 300);
  await page.click('[data-lever="rest"]'); await page.evaluate(() => window.__frames(5, 100));
  assert.equal(await page.isDisabled('[data-basket="stock"]'), false);
  await page.click('[data-tab="parts"]'); await page.click('[data-basket="stock"]'); await page.evaluate(() => window.__frames(2));
  assert.equal(await page.evaluate(() => window.__fig.shot.p.o.basket), "stock");
  await page.close();
});
test("the puck panel switches between pressure, flow and extraction", async () => {
  const { page } = await open("index.html");
  for (const v of ["flow", "extraction", "pressure"]) {
    await page.click('[data-view="' + v + '"]'); await page.evaluate(() => window.__frames(2));
    assert.equal(await page.evaluate(() => window.__fig.panel.view), v);
    assert.equal(await page.getAttribute('[data-view="' + v + '"]', "aria-pressed"), "true");
  }
  await page.close();
});
