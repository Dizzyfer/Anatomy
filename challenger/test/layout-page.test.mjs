// Layout: the stack and the Launch button on screen together, on desktop, phones and landscape.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const box = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height, vw: innerWidth, vh: innerHeight }; }, sel);
const inView = (b) => b && b.t >= 0 && b.l >= 0 && b.b <= b.vh + 0.5 && b.r <= b.vw + 0.5 && b.h > 0;

test("1280x800: the stage and Launch are both in view at scroll 0", async () => {
  const { page, errors } = await open("index.html", 1280, 800);
  const s = await box(page, ".mk-stage"), p = await box(page, '[data-act="launch"]');
  assert.ok(s.t >= 0 && s.b <= 800.5 && s.w > 700, JSON.stringify(s)); assert.ok(inView(p), JSON.stringify(p));
  for (const t of ["launch", "joint", "run"]) assert.equal(await page.isVisible('[data-tab="' + t + '"]'), true);
  assert.deepEqual(errors, []);
  await page.close();
});
for (const [w, h] of [[390, 844], [360, 780]]) test(w + "x" + h + ": a bottom sheet with 44 px targets that leaves the meter and joint panel clear", async () => {
  const { page, errors } = await open("index.html", w, h);
  const r = await page.evaluate(() => {
    const sheet = document.querySelector(".ctl"), sb = sheet.getBoundingClientRect(), m = document.querySelector(".ch-meter").getBoundingClientRect(), j = document.querySelector(".ch-joint").getBoundingClientRect();
    const vis = [...sheet.querySelectorAll("button, input")].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0);
    return { fixed: getComputedStyle(sheet).position, sheetTop: sb.top, sheetBottom: sb.bottom, meterBottom: m.bottom, jointBottom: j.bottom, small: vis.filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.dataset.act || e.dataset.tab || e.id || e.type) + ":" + e.getBoundingClientRect().height.toFixed(0)), n: vis.length, scroll: document.documentElement.scrollWidth, vh: innerHeight, stageTop: document.querySelector(".mk-stage").getBoundingClientRect().top };
  });
  assert.equal(r.fixed, "fixed"); assert.ok(r.sheetBottom <= r.vh + 0.5);
  assert.ok(r.meterBottom <= r.sheetTop, "meter " + r.meterBottom + " vs sheet " + r.sheetTop);
  assert.ok(r.jointBottom <= r.sheetTop, "joint " + r.jointBottom + " vs sheet " + r.sheetTop);
  assert.ok(r.stageTop >= 0); assert.ok(r.n >= 4); assert.deepEqual(r.small, []); assert.ok(r.scroll <= w + 1, "sideways " + r.scroll);
  assert.equal(await page.isVisible('[data-act="launch"]'), true);
  await page.click('[data-tab="joint"]');
  assert.equal(await page.isVisible('[data-opt="heaters"]'), true); assert.equal(await page.isVisible('[data-act="launch"]'), false);
  assert.deepEqual(errors, []);
  await page.close();
});
test("844x390 landscape: the stage and Launch are both in view", async () => {
  const { page } = await open("index.html", 844, 390);
  const s = await box(page, ".mk-stage"), p = await box(page, '[data-act="launch"]');
  assert.ok(s.t >= 0 && s.b <= 390.5 && s.r <= 844.5, JSON.stringify(s)); assert.ok(inView(p), JSON.stringify(p));
  await page.close();
});
