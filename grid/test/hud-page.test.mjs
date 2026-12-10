// The meter: dial, chart, contribution bar, synchroscope, lamps.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const fast = (page, n) => page.evaluate(async (n) => { window.__mk2skip = true; for (let i = 0; i < n; i += 60) await window.__frames(Math.min(60, n - i)); window.__mk2skip = false; await window.__frames(1); }, n);

test("contribution bar shows the governors after a trip", async () => {
  const { page, errors } = await open("index.html");
  assert.equal(await page.isVisible(".gr-contrib"), false, "hidden while nothing is lost");
  await page.click('[data-act="trip3"]');
  await fast(page, 240);
  const r = await page.evaluate(() => ({ vis: getComputedStyle(document.querySelector(".gr-contrib")).display !== "none", gov: parseFloat(document.querySelector('.gr-contrib [data-c="gov"]').style.width), leg: document.querySelector(".gr-cleg").textContent }));
  assert.ok(r.vis); assert.ok(r.gov > 0, String(r.gov)); assert.match(r.leg, /1,993 MW lost/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("synchroscope shows in the coal phase only", async () => {
  const { page } = await open("index.html");
  await page.click('[data-relays="off"]'); await page.click('[data-act="trip3"]');
  await fast(page, 1200);
  await page.click('[data-act="blackstart"]');
  let seenHidden = false, seenShown = false;
  for (let i = 0; i < 400 && !seenShown; i++) {
    await fast(page, 8);
    const s = await page.evaluate(() => ({ ph: window.__fig.island && window.__fig.island.phase, sy: !!(window.__fig.island && window.__fig.island.sync), vis: getComputedStyle(document.querySelector(".gr-sync")).display !== "none" }));
    if (s.ph === "hydro" && !s.vis) seenHidden = true;
    if (s.ph === "coal") { assert.equal(s.vis, s.sy, "visible in coal once synchronising"); if (s.vis) seenShown = true; }
    if (s.ph !== "coal") assert.equal(s.vis, false, "hidden in " + s.ph);
  }
  assert.ok(seenHidden && seenShown);
  await page.close();
});

test("a lamp's tooltip is reachable", async () => {
  const { page } = await open("index.html");
  const r = await page.evaluate(() => { const l = document.querySelector('.gr-lamps i[data-st="7"]'), b = l.getBoundingClientRect(); return { hit: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === l, title: l.title }; });
  assert.equal(r.hit, true); assert.equal(r.title, "Stage 7: 48.7 Hz");
  await page.close();
});

test("the dial reads down to 45 Hz and the chart is labelled", async () => {
  const { page } = await open("index.html");
  const r = await page.evaluate(() => ({ nums: [...document.querySelectorAll(".gr-dial .gr-num")].map((t) => t.textContent), labels: document.querySelector(".gr-chart").textContent }));
  assert.ok(r.nums.includes("45") && r.nums.includes("51"), r.nums.join(","));
  assert.match(r.labels, /49\.2/); assert.match(r.labels, /47\.5/);
  await page.close();
});
