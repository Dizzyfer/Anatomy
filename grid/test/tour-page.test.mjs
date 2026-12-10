import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";
import { load } from "./load.mjs";

const { TOUR } = load(["fleet.js", "relays.js", "grid.js", "island.js", "tour.js"], ["TOUR"]);
buildPages();
test.after(closeBrowser);
const fast = async (page, n) => page.evaluate(async (n) => { window.__mk2skip = true; for (let i = 0; i < n; i += 50) await window.__frames(Math.min(50, n - i)); window.__mk2skip = false; await window.__frames(1); }, n);

test("the demo tour runs A to E and D, through the blackout and the black start, and loops", async () => {
  const { page, errors } = await open("index.html");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true, "on by default");
  const said = [];
  let dark = false, restored = false;
  for (let k = 0; k < 400; k++) {
    await fast(page, 30);
    const s = await page.evaluate(() => ({ story: document.querySelector("#shot").textContent, dark: window.__fig.grid.dark, tour: window.__fig.S.tourCase }));
    if (said[said.length - 1] !== s.story) said.push(s.story);
    if (s.dark) dark = true;
    if (dark && !s.dark) restored = true;
    if (restored && s.tour === 0 && said.filter((x) => x === TOUR[0].say[0]).length >= 2) break;
  }
  const idx = TOUR.map((c) => said.indexOf(c.say[0]));
  assert.ok(idx.every((i) => i >= 0), "every case opens: " + idx);
  assert.deepEqual(idx.slice().sort((a, b) => a - b), idx, "in order");
  for (const c of TOUR) for (const line of c.say.slice(1)) assert.ok(said.includes(line), c.id + " says: " + line);
  assert.ok(dark && restored, "D goes dark and comes back");
  assert.ok(said.filter((x) => x === TOUR[0].say[0]).length >= 2, "and loops");
  const loop = await page.evaluate(() => window.__fig.S.tLoop);
  console.log("tour loop", loop);
  assert.ok(loop > 60 && loop <= 120, "one loop in under two minutes: " + loop);
  assert.deepEqual(errors, []);
  await page.close();
});

test("any control except Sound stops the tour", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="sound"]');
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  await page.click('[data-day="midday"]');
  assert.equal(await page.evaluate(() => window.__fig.S.touring), false);
  assert.equal(await page.getAttribute('[data-act="tour"]', "aria-pressed"), "false");
  await page.close();
});

test("replay reproduces the last event's low point exactly", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="trip3"]');
  await fast(page, 600);
  const a = await page.evaluate(() => window.__fig.S.nadir);
  await page.click('[data-act="replay"]');
  await fast(page, 600);
  const b = await page.evaluate(() => window.__fig.S.nadir);
  assert.ok(a < 49.5, "a real dip: " + a);
  assert.equal(b, a);
  await page.close();
});

test("slow-mo runs the grid at a quarter speed", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="slow"]');
  const t0 = await page.evaluate(() => window.__fig.grid.t);
  await fast(page, 120);
  const t1 = await page.evaluate(() => window.__fig.grid.t);
  assert.ok(Math.abs(t1 - t0 - 0.5) < 0.03, "advanced " + (t1 - t0));
  await page.close();
});
