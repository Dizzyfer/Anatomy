// The page tests every house-layout figure has to pass. A figure's page.test.mjs calls housePage({ fig, cases, maxLoop, after }).
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages, open, closeBrowser } from "./kit.mjs";
export function housePage({ fig, cases, maxLoop }) {
  buildPages(fig); test.after(closeBrowser);
  test("both themes open with no errors and draw", async () => {
    for (const f of ["index.html", "light.html"]) { const { page, errors } = await open(fig, f); await page.evaluate(() => window.__frames(4, 50)); assert.ok((await page.evaluate(() => window.__fig.E.triCount)) > 500); assert.deepEqual(errors, []); await page.close(); }
  });
  test("the tour plays every case, says how each ended, and comes round again; the heap stays flat", async () => {
    const { page, errors } = await open(fig); await page.evaluate(() => { window.__fig.S.noRender = true; });
    const cdp = await page.context().newCDPSession(page), heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); return (await cdp.send("Runtime.getHeapUsage")).usedSize / 1e6; };
    const until = async (n) => { for (let i = 0; i < 2500 && (await page.evaluate(() => window.__fig.S.tourLoops)) < n; i++) await page.evaluate(() => window.__frames(20, 50)); };
    await until(1); const r = await page.evaluate(() => ({ seen: window.__fig.S.tourSeenLast, s: window.__fig.S.tourLoopS, said: window.__fig.S.tourSaidLast })), h1 = await heap();
    assert.deepEqual(r.seen, cases); assert.ok(r.s < maxLoop, "loop " + r.s); assert.ok(!/undefined|NaN/.test(r.said.join(" ")), r.said.join(" | ")); console.log("tour loop", r.s.toFixed(0), "s");
    await until(3); const h3 = await heap(); assert.ok(h3 - h1 < 3, "heap " + h1 + " to " + h3); assert.deepEqual(errors, []); await page.close();
  });
  test("sound leaves the tour running, anything else takes over, and replay is exact", async () => {
    const { page, errors } = await open(fig); const T = () => page.evaluate(() => window.__fig.S.touring);
    assert.equal(await T(), true); await page.evaluate(() => document.querySelector('[data-act="sound"]').click()); assert.equal(await T(), true);
    await page.click('button[data-tab="run"]'); assert.equal(await T(), false); await page.evaluate(() => { window.__fig.S.noRender = true; window.__fig.act("reset"); window.__fig.act("go"); });
    const key = async () => { await page.evaluate(() => window.__frames(300, 50)); return page.evaluate(() => JSON.stringify(window.__fig.cfg.key())); };
    const a = await key(); await page.evaluate(() => window.__fig.act("replay")); assert.equal(await key(), a); assert.ok(a.length > 4); assert.deepEqual(errors, []); await page.close();
  });
  test("every button can be pressed and every slider dragged to both ends without an error", async () => {
    const { page, errors } = await open(fig); await page.evaluate(() => { window.__fig.S.noRender = true; });
    const n = await page.evaluate(() => document.querySelectorAll(".ctl button, .ctl input").length);
    for (let i = 0; i < n; i++) await page.evaluate(async (i) => { const e = document.querySelectorAll(".ctl button, .ctl input")[i]; if (e.tagName === "BUTTON") e.click(); else for (const v of [e.max, e.min]) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); await window.__frames(6, 50); } await window.__frames(10, 50); }, i);
    assert.deepEqual(errors, []); assert.ok(!/NaN|undefined/.test(await page.evaluate(() => document.querySelector(".mk-page").innerText))); await page.close();
  });
  test("desktop: stage and controls side by side at scroll 0", async () => {
    const { page } = await open(fig); const r = await page.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(), s = b(".mk-stage"), c = b(".ctl"), g = b('[data-act="go"]'); return { sb: s.bottom, sr: s.right, w: s.width, cl: c.left, gb: g.bottom, gh: g.height }; });
    assert.ok(r.sb <= 800.5 && r.w > 700 && r.cl >= r.sr - 1 && r.gb <= 800 && r.gh > 0, JSON.stringify(r)); await page.close();
  });
  for (const [w, h] of [[390, 844], [360, 780]]) test(w + " wide: a bottom sheet, 44 px targets, nothing sideways, the overlays clear of each other", async () => {
    const { page } = await open(fig, "index.html", w, h); const tabs = await page.evaluate(() => [...document.querySelectorAll("button[data-tab]")].map((b) => b.dataset.tab));
    for (const t of tabs) { await page.click('button[data-tab="' + t + '"]'); const r = await page.evaluate(() => { const sh = document.querySelector(".ctl"), st = document.querySelector(".mk-stage").getBoundingClientRect(); return { pos: getComputedStyle(sh).position, top: sh.getBoundingClientRect().top, stage: st.bottom, side: document.documentElement.scrollWidth, small: [...sh.querySelectorAll("button,input")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent || e.id) }; }); assert.equal(r.pos, "fixed"); assert.ok(r.stage <= r.top + 0.5, JSON.stringify(r)); assert.deepEqual(r.small, []); assert.ok(r.side <= w + 1); }
    await page.evaluate(async () => { window.__fig.startTour(); await window.__frames(120, 50); });
    const o = await page.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); return { m: b(".hs-meter").bottom, mr: b(".hs-meter").right, sl: b(".hs-side").left, sb: b(".hs-side").bottom, t: b("#shot").top }; });
    assert.ok(Math.max(o.m, o.sb) <= o.t + 1 && o.mr <= o.sl + 1, JSON.stringify(o)); await page.close();
  });
  test("a phone on its side keeps the stage and the start button in view", async () => {
    const { page } = await open(fig, "index.html", 844, 390); const r = await page.evaluate(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(); return { s: b(".mk-stage").bottom, g: b('[data-act="go"]').bottom, r: b(".mk-stage").right }; }); assert.ok(r.s <= 390.5 && r.g <= 390.5 && r.r <= 844, JSON.stringify(r)); await page.close();
  });
}
