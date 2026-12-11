// The tour on the page: the five mornings in order with their words, round again in under four minutes; replay is exact.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);

test("the tour plays A to E with their words, in order, and starts again within 4 minutes", async () => {
  const { page, errors } = await open("index.html");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  assert.equal(await page.isVisible(".ch-demo"), true);
  await page.evaluate(() => { window.__fig.S.noRender = true; });
  let loops = 0;
  for (let i = 0; i < 200 && !loops; i++) { await page.evaluate(() => window.__frames(20, 100)); loops = await page.evaluate(() => window.__fig.S.tourLoops); }
  const r = await page.evaluate(() => ({ seen: window.__fig.S.tourSeenLast, loopS: window.__fig.S.tourLoopS, said: window.__fig.S.tourSaidLast }));
  console.log(JSON.stringify({ seen: r.seen, loopS: r.loopS }));
  assert.ok(loops >= 1, "never looped"); assert.deepEqual(r.seen, ["A", "B", "C", "D", "E"]); assert.ok(r.loopS < 240, String(r.loopS));
  for (const [id, words] of r.said) assert.ok(words.length >= 2, id + " said " + words.length);
  // Sound leaves the tour running; anything else takes over
  await page.click('[data-tab="run"]');
  assert.equal(await page.evaluate(() => window.__fig.S.touring), false);
  assert.equal(await page.isVisible(".ch-demo"), false);
  await page.click('[data-act="tour"]');
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  await page.click('[data-act="sound"]');
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  await page.click('[data-act="slow"]');
  assert.equal(await page.evaluate(() => window.__fig.S.touring), false);
  assert.deepEqual(errors, []);
  await page.close();
});
test("replay gives the same loss to 0.01 s", async () => {
  const { page } = await open("index.html");
  await page.evaluate(() => { window.__fig.S.noRender = true; const t = document.querySelector("#temp"); t.value = 2.2; t.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.click('[data-act="launch"]');
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__fig.mission.failAt)); i++) await page.evaluate(() => window.__frames(20, 100));
  const a = await page.evaluate(() => window.__fig.mission.failAt);
  await page.evaluate(() => window.__frames(30, 100));
  await page.click('[data-act="replay"]');
  for (let i = 0; i < 60 && !(await page.evaluate(() => window.__fig.mission.failAt)); i++) await page.evaluate(() => window.__frames(20, 100));
  const b = await page.evaluate(() => window.__fig.mission.failAt);
  assert.ok(a > 70 && Math.abs(a - b) <= 0.01, a + " vs " + b);
  await page.close();
});
