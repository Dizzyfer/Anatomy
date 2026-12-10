// The tour on the page: the five cases in order with their words, round again in under three minutes; replay is exact.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const ready = async () => { const o = await open("index.html"); await o.page.waitForFunction(() => window.__fig.model !== "loading", null, { timeout: 120000, polling: 250 }); return o; };

test("the tour plays A to E with their words, in order, and starts again within 3 minutes", async () => {
  const { page, errors } = await ready();
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  assert.equal(await page.isVisible(".es-demo"), true);
  await page.evaluate(() => { window.__fig.S.noRender = true; }); // the tour's three minutes, without drawing them
  let loops = 0;
  for (let i = 0; i < 150 && !loops; i++) { await page.evaluate(() => window.__frames(20, 100)); loops = await page.evaluate(() => window.__fig.S.tourLoops); }
  const r = await page.evaluate(() => ({ seen: window.__fig.S.tourSeenLast, loopS: window.__fig.S.tourLoopS, said: window.__fig.S.tourSaidLast }));
  console.log(JSON.stringify({ seen: r.seen, loopS: r.loopS }));
  assert.ok(loops >= 1, "never looped"); assert.deepEqual(r.seen, ["A", "B", "C", "D", "E"]); assert.ok(r.loopS < 180, String(r.loopS));
  for (const [id, words] of r.said) assert.ok(words.length >= 2, id + " said " + words.length);
  // pressing anything but Sound takes over
  await page.click('[data-tab="shot"]'); await page.click('[data-act="pull"]');
  assert.equal(await page.evaluate(() => window.__fig.S.touring), false); assert.equal(await page.isVisible(".es-demo"), false);
  assert.deepEqual(errors, []);
  await page.close();
});
test("replay gives the same shot to 0.01 s", async () => {
  const { page } = await ready();
  await page.evaluate(() => { window.__fig.S.noRender = true; });
  await page.click('[data-act="pull"]');
  for (let i = 0; i < 40 && !(await page.evaluate(() => window.__fig.shot.done)); i++) await page.evaluate(() => window.__frames(20, 100));
  const a = await page.evaluate(() => window.__fig.shot.result);
  await page.evaluate(() => window.__frames(50, 100));
  await page.click('[data-tab="run"]'); await page.click('[data-act="replay"]');
  for (let i = 0; i < 120 && !(await page.evaluate(() => window.__fig.shot.done)); i++) await page.evaluate(() => window.__frames(20, 100));
  const b = await page.evaluate(() => window.__fig.shot.result);
  assert.ok(Math.abs(a.timeS - b.timeS) <= 0.01 && Math.abs(a.yieldG - b.yieldG) <= 0.01 && Math.abs(a.eyPct - b.eyPct) <= 0.01, JSON.stringify({ a, b }));
  await page.close();
});
