// The built page: both themes build, the script is valid and LIVE-safe, and it loads in Chrome with no errors.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildPages, FIG, KIT } from "./build-pages.mjs";
import { open, closeBrowser, scriptOf } from "./browser.mjs";

buildPages();
test.after(closeBrowser);

test("the build writes both themes, with no em dash and no tool named", () => {
  for (const f of ["index.html", "light.html"]) {
    const html = readFileSync(join(FIG, f), "utf8");
    assert.match(html, /<title>Grid collapse/);
    assert.match(html, /Fig 39/);
    assert.ok(!html.includes(String.fromCharCode(0x2014)), f + " has no em dash");
    const TOOL = new RegExp(String.fromCharCode(99, 108, 97, 117, 100, 101), "i");
    assert.ok(!TOOL.test(html.replace(/https:\/\/github\.com\/wheresryan22\/anatomy/g, "")), f + " names no tool");
  }
  assert.match(readFileSync(join(FIG, "light.html"), "utf8"), /data-theme="light"/);
});

test("the page script passes node --check and is LIVE-safe after the engine", () => {
  const dir = mkdtempSync(join(tmpdir(), "grid-"));
  const engine = readFileSync(join(KIT, "mk2", "engine.mjs"), "utf8").replace(/^export /gm, "");
  for (const f of ["index.html", "light.html"]) {
    const s = scriptOf(readFileSync(join(FIG, f), "utf8"));
    const p = join(dir, f + ".mjs"); writeFileSync(p, s); execFileSync(process.execPath, ["--check", p]);
    const d = s.indexOf("\nconst D = ");
    assert.ok(d > 0, "has the DATA line");
    assert.equal(s.slice(0, d).trim(), engine.trim(), "everything before DATA is the engine");
    const own = s.slice(s.indexOf("\n", d + 1));
    for (const bad of ["`", "${", String.fromCharCode(92)]) assert.equal(own.indexOf(bad), -1, f + " has " + bad);
  }
});

for (const file of ["index.html", "light.html"]) {
  test(file + " loads with no console errors and draws something", async () => {
    const { page, errors } = await open(file);
    await page.evaluate(() => window.__frames(10));
    const tris = await page.evaluate(() => window.__fig.E.triCount);
    assert.ok(tris > 0, "something is drawn");
    assert.deepEqual(errors, []);
    await page.close();
  });
}

// ---- the meter and the controls ----
const fast = async (page, n) => page.evaluate(async (n) => { window.__mk2skip = true; for (let i = 0; i < n; i += 50) await window.__frames(Math.min(50, n - i)); window.__mk2skip = false; await window.__frames(2); }, n);

test("the trip button drops the frequency on the meter", async () => {
  const { page, errors } = await open("index.html");
  await page.click('[data-act="trip3"]');
  await fast(page, 120);
  const f = +(await page.textContent(".gr-f"));
  assert.ok(f < 49.9 && f > 47, "meter shows " + f);
  assert.deepEqual(errors, []);
  await page.close();
});

test("stage lamps light for the stages that fired", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="trip3"]');
  await fast(page, 300);
  const r = await page.evaluate(() => ({ fired: window.__fig.grid.stagesFired.length, lit: document.querySelectorAll(".gr-lamps i.on").length }));
  assert.ok(r.fired > 0); assert.equal(r.lit, r.fired);
  await page.close();
});

test("in a blackout the controls are off except Black start, Reset and Sound", async () => {
  const { page } = await open("index.html");
  await page.click('[data-relays="off"]');
  await page.click('[data-act="trip3"]');
  await fast(page, 1200);
  assert.equal(await page.evaluate(() => window.__fig.grid.dark), true);
  const st = await page.evaluate(() => [...document.querySelectorAll(".ctl button, .ctl input")].filter((b) => b.offsetParent !== null).map((b) => [b.dataset.act || b.dataset.scene || b.dataset.relays || b.dataset.batt || b.id || b.type, b.disabled]));
  for (const [k, dis] of st) assert.equal(dis, !["blackstart", "reset", "sound"].includes(k), k + " disabled=" + dis);
  await page.close();
});

test("at 390 px the meter and the controls fit, and nothing covers the meter", async () => {
  const { page, errors } = await open("index.html", 390, 844);
  const r = await page.evaluate(() => {
    const m = document.querySelector(".gr-meter").getBoundingClientRect(), vw = innerWidth;
    const over = [...document.querySelectorAll(".mk-read, .mk-story, .mk-tools, .mk-hud")].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !(b.right <= m.left || b.left >= m.right || b.bottom <= m.top || b.top >= m.bottom); }).map((e) => e.className);
    const wide = [...document.querySelectorAll(".ctl button")].filter((b) => b.getBoundingClientRect().right > vw + 1).length;
    return { m: [m.left, m.right, m.top, m.bottom], vw, over, wide, scroll: document.documentElement.scrollWidth };
  });
  assert.ok(r.m[0] >= 0 && r.m[1] <= r.vw, "meter inside: " + r.m);
  assert.deepEqual(r.over, []);
  assert.equal(r.wide, 0); assert.ok(r.scroll <= r.vw + 1, "no sideways scroll " + r.scroll);
  assert.deepEqual(errors, []);
  await page.close();
});

test("__fig.act stops the tour, like a click", async () => {
  const { page } = await open("index.html");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true);
  await page.evaluate(() => window.__fig.act("trip1"));
  assert.equal(await page.evaluate(() => window.__fig.S.touring), false);
  await page.close();
});
