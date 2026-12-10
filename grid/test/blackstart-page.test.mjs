// The black start, watched: every step changes the scene itself (the words and the meter hidden), the camera follows.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser, diffPx } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const fast = (page, n) => page.evaluate(async (n) => { window.__mk2skip = true; for (let i = 0; i < n; i += 60) await window.__frames(Math.min(60, n - i)); window.__mk2skip = false; await window.__frames(1); }, n);
const st = (page) => page.evaluate(() => ({ ph: window.__fig.island ? window.__fig.island.phase : null, dark: window.__fig.grid.dark, wave: window.__fig.S.wave, rest: window.__fig.island ? window.__fig.island.restoredMW : 0 }));
async function toDark(page) { await page.click('[data-relays="off"]'); await page.click('[data-act="trip3"]'); await fast(page, 1200); assert.equal((await st(page)).dark, true); await fast(page, 300); }
const shot = async (page) => { await page.evaluate(() => window.__frames(3)); return page.locator(".mk-stage").screenshot(); };
async function until(page, pred, maxS = 60) { for (let i = 0; i < maxS * 4; i++) { const s = await st(page); if (pred(s)) return s; await fast(page, 15); } throw new Error("timed out: " + JSON.stringify(await st(page))); }

test("every step of the black start changes the scene", async () => {
  const { page, errors } = await open("index.html");
  await page.addStyleTag({ content: ".gr-meter,.mk-story,.gr-demo,.mk-read,.mk-hint,.gr-flag,.gr-tip{visibility:hidden!important}" });
  await toDark(page);
  const shots = [["dark", await shot(page)]];
  await page.click('[data-act="blackstart"]');
  for (const ph of ["crank", "hydro", "line", "aux", "coal", "towns"]) { await until(page, (s) => s.ph === ph); await fast(page, ph === "line" ? 150 : 90); shots.push([ph, await shot(page)]); }
  await until(page, (s) => s.ph === "towns");
  await until(page, () => true); // settle
  for (let k = 0; k < 2; k++) { await page.waitForSelector('[data-pick="100"]:not([disabled])', { timeout: 30000 }).catch(() => {}); for (let i = 0; i < 120; i++) { if (await page.isEnabled('[data-pick="100"]')) break; await fast(page, 15); } await page.click('[data-pick="100"]'); await fast(page, 30); }
  shots.push(["picked 200", await shot(page)]);
  await page.evaluate(() => window.__fig.island.autoFinish(600));
  await until(page, (s) => s.wave > 0.3 && s.wave < 0.7, 30);
  shots.push(["mid wave", await shot(page)]);
  await until(page, (s) => !s.dark, 30); await fast(page, 120);
  shots.push(["restored", await shot(page)]);
  const d = [];
  for (let i = 1; i < shots.length; i++) d.push([shots[i - 1][0] + " -> " + shots[i][0], await diffPx(page, shots[i - 1][1], shots[i][1])]);
  console.log(JSON.stringify(d));
  for (const [k, n] of d) assert.ok(n > 1500, k + ": " + n + " px changed");
  assert.deepEqual(errors, []);
  await page.close();
});

test("the camera goes to the dam when Black start is pressed", async () => {
  const { page } = await open("index.html");
  await toDark(page);
  await page.click('[data-act="blackstart"]'); await fast(page, 3);
  const r = await page.evaluate(() => ({ g: window.__fig.E.goal.off, p: window.__fig.L.cam.P.off }));
  assert.ok(Math.hypot(r.g[0] - r.p[0], r.g[1] - r.p[1]) < 0.5, JSON.stringify(r));
  await page.close();
});

test("reset during the line step or the wave gives a normal grid", async () => {
  for (const when of ["line", "wave"]) {
    const { page, errors } = await open("index.html");
    await toDark(page);
    await page.click('[data-act="blackstart"]');
    if (when === "line") await until(page, (s) => s.ph === "line");
    else { await until(page, (s) => s.ph === "towns"); await page.evaluate(() => window.__fig.island.autoFinish(600)); await until(page, (s) => s.wave > 0.2, 30); }
    await page.click('[data-act="reset"]'); await fast(page, 60);
    const s = await st(page);
    assert.equal(s.dark, false, when); assert.equal(s.ph, null, when); assert.ok(!s.wave, when);
    const g = await page.evaluate(() => window.__fig.E.goal.off), a = await page.evaluate(() => window.__fig.L.cam.all.off);
    assert.ok(Math.hypot(g[0] - a[0], g[1] - a[1]) < 0.5, when + " camera back");
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("pick buttons work only once the island has settled", async () => {
  const { page } = await open("index.html");
  await toDark(page);
  await page.click('[data-act="blackstart"]');
  await until(page, (s) => s.ph === "towns");
  for (let i = 0; i < 160 && !(await page.isEnabled('[data-pick="50"]')); i++) await fast(page, 15);
  await page.click('[data-pick="50"]'); await fast(page, 2);
  assert.equal(await page.isEnabled('[data-pick="50"]'), false, "disabled while it settles");
  for (let i = 0; i < 160 && !(await page.isEnabled('[data-pick="50"]')); i++) await fast(page, 15);
  assert.equal(await page.isEnabled('[data-pick="50"]'), true, "enabled again once settled");
  await page.close();
});
