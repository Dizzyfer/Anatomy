import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const fast = async (page, n) => page.evaluate(async (n) => { window.__mk2skip = true; for (let i = 0; i < n; i += 50) await window.__frames(Math.min(50, n - i)); window.__mk2skip = false; await window.__frames(2); }, n);
async function toDark(page) { await page.click('[data-relays="off"]'); await page.click('[data-act="trip3"]'); await fast(page, 1200); }

test("Gertie is at the pumped storage station with her hat on, and the blackout knocks it off", async () => {
  const { page, errors } = await open("index.html");
  assert.equal(await page.evaluate(() => window.__fig.gertie.hat), "on");
  await toDark(page);
  assert.equal(await page.evaluate(() => window.__fig.grid.dark), true);
  assert.notEqual(await page.evaluate(() => window.__fig.gertie.hat), "on");
  await fast(page, 200);
  assert.equal(await page.evaluate(() => window.__fig.gertie.hat), "off", "and it lands");
  assert.deepEqual(errors, []);
  await page.close();
});

test("the black start runs from crank to done, Gertie running only while cranking, and says Supercow", async () => {
  const { page, errors } = await open("index.html");
  await toDark(page);
  await page.click('[data-act="blackstart"]');
  const seen = {};
  let said = false;
  for (let i = 0; i < 200; i++) {
    const s = await page.evaluate(() => ({ ph: window.__fig.island && window.__fig.island.phase, run: window.__fig.gertie.running, story: document.querySelector("#shot").textContent }));
    if (s.ph) seen[s.ph] = seen[s.ph] || s.run;
    if (s.ph === "crank" && /Supercow/.test(s.story)) said = true;
    if (s.ph !== "crank") assert.equal(s.run, false, "not running in " + s.ph);
    if (s.ph === "towns") { if (await page.isEnabled('[data-pick="100"]').catch(() => false) && await page.isVisible('[data-pick="100"]')) await page.click('[data-pick="100"]'); await fast(page, 300); }
    else if (!s.ph) { if (!(await page.evaluate(() => window.__fig.grid.dark))) break; await fast(page, 60); }
    else await fast(page, 60);
  }
  assert.equal(seen.crank, true, "running while cranking");
  assert.ok(said, "the supercow label shows during the crank");
  for (const p of ["crank", "hydro", "line", "aux", "coal", "towns"]) assert.ok(p in seen, p);
  assert.equal(await page.evaluate(() => window.__fig.grid.dark), false, "restored");
  assert.deepEqual(errors, []);
  await page.close();
});
