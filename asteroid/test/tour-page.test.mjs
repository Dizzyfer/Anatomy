// The tour on load (five real and near-real hits, round again in under four minutes), taking over, replay and sound.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);

test("the tour plays its five hits in order, says what each was, and starts again within 4 minutes", async () => {
  const { page, errors } = await open("index.html");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  assert.equal(await page.isVisible(".as-demo"), true);
  await page.evaluate(() => { window.__fig.S.noRender = true; });
  let loops = 0;
  for (let i = 0; i < 400 && !loops; i++) { await page.evaluate(() => window.__frames(20, 50)); loops = await page.evaluate(() => window.__fig.S.tourLoops); }
  const r = await page.evaluate(() => ({ seen: window.__fig.S.tourSeenLast, loopS: window.__fig.S.tourLoopS }));
  console.log(JSON.stringify(r));
  assert.ok(loops >= 1, "never looped"); assert.deepEqual(r.seen, ["chel", "tung", "barr", "sea", "chix"]); assert.ok(r.loopS < 240, String(r.loopS));
  assert.deepEqual(errors, []);
  await page.close();
});
test("Sound leaves the tour running; anything else takes over", async () => {
  const { page, errors } = await open("index.html");
  await page.click('button[data-tab="run"]'); assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  await page.click("#sound"); assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  assert.equal(await page.evaluate(() => window.__fig.S.sound), true);
  await page.click("#pace"); assert.equal(await page.evaluate(() => window.__fig.S.touring), false);
  assert.equal(await page.isVisible(".as-demo"), false);
  await page.click("#tour"); assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  await page.dispatchEvent(".mk-stage", "pointerdown"); assert.equal(await page.evaluate(() => window.__fig.S.touring), false);
  assert.deepEqual(errors, []);
  await page.close();
});
test("Replay runs the same hit again with the same numbers", async () => {
  const { page } = await open("index.html");
  await page.evaluate(() => { window.__fig.S.noRender = true; });
  await page.click('button[data-tab="real"]'); await page.click("#ev-tung");
  await page.evaluate(() => window.__frames(200, 50));
  await page.click('button[data-tab="run"]');
  const a = await page.evaluate(() => JSON.stringify([window.__fig.run.o.zBurst, window.__fig.run.o.rTimber, window.__fig.cfg.lat]));
  await page.click("#replay");
  for (let i = 0; i < 40 && !(await page.evaluate(() => !!window.__fig.run)); i++) await page.evaluate(() => window.__frames(2, 50));
  const b = await page.evaluate(() => JSON.stringify([window.__fig.run.o.zBurst, window.__fig.run.o.rTimber, window.__fig.cfg.lat]));
  assert.equal(b, a); assert.ok(["approach", "entry"].includes(await page.evaluate(() => window.__fig.run.phase)));
  await page.close();
});
