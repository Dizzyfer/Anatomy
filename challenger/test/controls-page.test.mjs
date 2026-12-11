// The page's controls: launch, the meter's verdict, the lock from ignition to reset, the capped frame step.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const quiet = (page) => page.evaluate(() => { window.__fig.S.noRender = true; });
const setTemp = (page, c) => page.evaluate((c) => { const t = document.querySelector("#temp"); t.value = c; t.dispatchEvent(new Event("input", { bubbles: true })); }, c);
async function runTo(page, done, frames = 400, ms = 100) {
  for (let i = 0; i < 40; i++) { if (await page.evaluate(done)) return true; await page.evaluate(([n, ms]) => window.__frames(n, ms), [frames / 40, ms]); }
  return page.evaluate(done);
}

test("a warm morning (20 °C) reaches orbit and the meter says so", async () => {
  const { page, errors } = await open("index.html");
  await quiet(page); await setTemp(page, 20); await page.click('[data-act="launch"]');
  // ten minutes of flight in 0.1 s frames, with time warp once it is allowed
  for (let i = 0; i < 200 && !(await page.evaluate(() => window.__fig.mission.outcome)); i++) {
    await page.evaluate(() => { const f = window.__fig; if (f.S.warp === 1 && f.mission.flight.phase === "core") f.act("warp"); return window.__frames(20, 100); });
  }
  assert.equal(await page.evaluate(() => window.__fig.mission.outcome), "orbit");
  await page.evaluate(() => window.__frames(2, 100));
  assert.match(await page.textContent(".ch-seal"), /Orbit/);
  assert.deepEqual(errors, []);
  await page.close();
});
test("the real morning (2.2 °C, real shear) is lost at 72 to 74.5 s", async () => {
  const { page, errors } = await open("index.html");
  await quiet(page); await setTemp(page, 2.2); await page.click('[data-shear="1"]'); await page.click('[data-act="launch"]');
  await runTo(page, () => window.__fig.mission.outcome !== null, 800, 100);
  const r = await page.evaluate(() => ({ o: window.__fig.mission.outcome, at: window.__fig.mission.failAt }));
  assert.equal(r.o, "flight"); assert.ok(r.at >= 72 && r.at <= 74.5, String(r.at));
  await page.evaluate(() => window.__frames(2, 100));
  assert.match(await page.textContent(".ch-seal"), /Lost at T\+7[234]/);
  assert.deepEqual(errors, []);
  await page.close();
});
test("the settings lock from ignition until reset, and a slider moved mid-flight changes nothing", async () => {
  const { page } = await open("index.html");
  await quiet(page); await setTemp(page, 5); await page.click('[data-act="launch"]');
  await page.evaluate(() => window.__frames(30, 100));
  const before = await page.evaluate(() => ({ m: window.__fig.mission, j: window.__fig.mission.jointF }));
  const st = await page.evaluate(() => ({ temp: document.querySelector("#temp").disabled, opt: [...document.querySelectorAll("[data-opt],[data-shear]")].every((b) => b.disabled), go: document.querySelector('[data-act="launch"]').disabled }));
  assert.deepEqual(st, { temp: true, opt: true, go: true });
  await setTemp(page, 25);
  await page.evaluate(() => { for (const b of document.querySelectorAll("[data-opt]")) b.click(); });
  const after = await page.evaluate(() => ({ j: window.__fig.mission.jointF, heaters: window.__fig.mission.o.heaters, temp: +document.querySelector("#temp").value, opts: window.__fig.opts.airC }));
  assert.equal(after.j, before.j); assert.equal(after.heaters, false); assert.equal(after.opts, 5); assert.equal(after.temp, 5);
  await page.click('[data-act="reset"]');
  assert.equal(await page.evaluate(() => document.querySelector("#temp").disabled), false);
  assert.equal(await page.evaluate(() => window.__fig.mission), null);
  await page.close();
});
test("a 10 s gap between frames counts as at most 0.1 s", async () => {
  const { page } = await open("index.html");
  await quiet(page);
  await page.evaluate(() => window.__frames(1, 10000));
  assert.ok(await page.evaluate(() => window.__fig.S.lastDt) <= 0.1);
  await page.close();
});
test("grabbing a setting mid-tour stops the tour and puts the stack back on the pad with that setting", async () => {
  const { page } = await open("index.html");
  await quiet(page);
  await page.evaluate(() => window.__frames(60, 100)); // the tour's first launch is in the air
  assert.equal(await page.evaluate(() => window.__fig.S.phase), "flight");
  assert.equal(await page.evaluate(() => document.querySelector("#temp").disabled), false);
  await page.fill("#temp", "-4");
  const r = await page.evaluate(() => ({ touring: window.__fig.S.touring, phase: window.__fig.S.phase, air: window.__fig.opts.airC }));
  assert.deepEqual(r, { touring: false, phase: "pad", air: -4 });
  await page.click('[data-act="launch"]');
  assert.equal(await page.evaluate(() => window.__fig.mission.o.airC), -4);
  await page.close();
});
