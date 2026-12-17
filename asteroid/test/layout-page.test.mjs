// Layout: the stage and Launch on screen together on desktop, phones and landscape; 44 px targets on phones.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const box = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height, vw: innerWidth, vh: innerHeight }; }, sel);
const inView = (b) => b && b.t >= 0 && b.l >= 0 && b.b <= b.vh + 0.5 && b.r <= b.vw + 0.5 && b.h > 0;

test("1280x800: the stage and Launch are both in view at scroll 0, controls beside the stage", async () => {
  const { page, errors } = await open("index.html", 1280, 800);
  const s = await box(page, ".mk-stage"), p = await box(page, "#go"), c = await box(page, ".ctl");
  assert.ok(s.t >= 0 && s.b <= 800.5 && s.w > 700, JSON.stringify(s)); assert.ok(inView(p), JSON.stringify(p)); assert.ok(c.l >= s.r - 1, "controls beside: " + JSON.stringify(c));
  for (const t of ["rock", "real", "run"]) assert.equal(await page.isVisible('button[data-tab="' + t + '"]'), true);
  assert.deepEqual(errors, []);
  await page.close();
});
for (const [w, h] of [[390, 844], [360, 780]]) test(w + "x" + h + ": a bottom sheet with 44 px targets; the numbers card and the story clear of each other", async () => {
  const { page, errors } = await open("index.html", w, h);
  await page.evaluate(() => window.__fig.takeOver());
  const r = await page.evaluate(() => {
    const sheet = document.querySelector(".ctl"), sb = sheet.getBoundingClientRect(), st = document.querySelector(".mk-stage").getBoundingClientRect();
    const vis = [...sheet.querySelectorAll("button, input")].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0);
    return { fixed: getComputedStyle(sheet).position, sheetTop: sb.top, sheetBottom: sb.bottom, stageBottom: st.bottom, stageTop: st.top, small: vis.filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.id || e.dataset.tab || e.type) + ":" + e.getBoundingClientRect().height.toFixed(0)), n: vis.length, scroll: document.documentElement.scrollWidth, vh: innerHeight };
  });
  assert.equal(r.fixed, "fixed"); assert.ok(r.sheetBottom <= r.vh + 0.5); assert.ok(r.stageBottom <= r.sheetTop + 0.5, "stage " + r.stageBottom + " vs sheet " + r.sheetTop);
  assert.ok(r.stageTop >= 0); assert.ok(r.n >= 4); assert.deepEqual(r.small, []); assert.ok(r.scroll <= w + 1, "sideways " + r.scroll);
  assert.equal(await page.isVisible("#go"), true);
  await page.click('button[data-tab="real"]'); assert.equal(await page.isVisible("#ev-tung"), true); assert.equal(await page.isVisible("#go"), false);
  // during a run: the card and the story don't overlap
  await page.click("#ev-tung"); await page.evaluate(() => window.__frames(200, 50));
  const o = await page.evaluate(() => { const a = document.querySelector(".card").getBoundingClientRect(), b = document.querySelector(".mk-story").getBoundingClientRect(); return { cardB: a.bottom, storyT: b.top, cardH: a.height }; });
  assert.ok(o.cardB <= o.storyT + 0.5, JSON.stringify(o));
  assert.deepEqual(errors, []);
  await page.close();
});
test("844x390 landscape: the stage and Launch are both in view", async () => {
  const { page } = await open("index.html", 844, 390);
  const s = await box(page, ".mk-stage"), p = await box(page, "#go");
  assert.ok(s.t >= 0 && s.b <= 390.5 && s.r <= 844.5, JSON.stringify(s)); assert.ok(inView(p), JSON.stringify(p));
  await page.close();
});
