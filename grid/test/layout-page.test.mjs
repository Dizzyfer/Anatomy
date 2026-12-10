// Layout: the scene and the controls you need are on screen together, on desktop, phones and landscape.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const box = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e || !e.offsetParent && getComputedStyle(e).position !== "fixed") return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height, vw: innerWidth, vh: innerHeight }; }, sel);
const inView = (b) => b && b.t >= 0 && b.l >= 0 && b.b <= b.vh + 0.5 && b.r <= b.vw + 0.5;

for (const [w, h] of [[1280, 800], [1920, 1080], [1366, 768]]) test(w + "x" + h + ": the stage and Three units are both in view at scroll 0", async () => {
  const { page, errors } = await open("index.html", w, h);
  const s = await box(page, ".mk-stage"), t3 = await box(page, '[data-act="trip3"]');
  assert.ok(s.t >= 0 && s.b <= h + 0.5, "stage " + JSON.stringify(s));
  assert.ok(inView(t3), "three units " + JSON.stringify(t3));
  assert.ok(s.w > 700, "stage still big: " + s.w);
  assert.deepEqual(errors, []);
  await page.close();
});

for (const [w, h] of [[390, 844], [360, 780]]) test(w + "x" + h + ": a bottom sheet with 44 px targets that leaves the meter clear", async () => {
  const { page, errors } = await open("index.html", w, h);
  const r = await page.evaluate(() => {
    const sheet = document.querySelector(".ctl"), sb = sheet.getBoundingClientRect(), m = document.querySelector(".gr-meter").getBoundingClientRect();
    const vis = [...sheet.querySelectorAll("button, input")].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0);
    return { fixed: getComputedStyle(sheet).position, sheetTop: sb.top, sheetBottom: sb.bottom, meterBottom: m.bottom, small: vis.filter((e) => e.getBoundingClientRect().height < 44).map((e) => (e.dataset.act || e.dataset.tab || e.dataset.day || e.id || e.type) + ":" + e.getBoundingClientRect().height.toFixed(0)), n: vis.length, scroll: document.documentElement.scrollWidth, vh: innerHeight, stageTop: document.querySelector(".mk-stage").getBoundingClientRect().top };
  });
  assert.equal(r.fixed, "fixed");
  assert.ok(r.sheetBottom <= r.vh + 0.5);
  assert.ok(r.meterBottom <= r.sheetTop, "meter " + r.meterBottom + " vs sheet " + r.sheetTop);
  assert.ok(r.stageTop >= 0);
  assert.ok(r.n >= 4, "some controls visible");
  assert.deepEqual(r.small, []);
  assert.ok(r.scroll <= w + 1, "no sideways scroll " + r.scroll);
  // tabs switch the panel
  await page.click('[data-tab="grid"]');
  assert.equal(await page.isVisible("#s-load"), true);
  assert.equal(await page.isVisible('[data-act="trip3"]'), false);
  assert.deepEqual(errors, []);
  await page.close();
});

test("844x390 landscape: the stage and Three units are both in view", async () => {
  const { page } = await open("index.html", 844, 390);
  const s = await box(page, ".mk-stage"), t3 = await box(page, '[data-act="trip3"]');
  assert.ok(s.t >= 0 && s.b <= 390.5 && s.r <= 844.5, JSON.stringify(s));
  assert.ok(inView(t3), JSON.stringify(t3));
  await page.close();
});

test("the demo line shows while touring and goes on takeover", async () => {
  const { page } = await open("index.html");
  assert.equal(await page.isVisible(".gr-demo"), true);
  await page.click('[data-act="trip1"]');
  await page.evaluate(() => window.__frames(2));
  assert.equal(await page.isVisible(".gr-demo"), false);
  await page.close();
});
