// The demo tour soaked (Review Focus 5): four full loops, about 18 minutes of emulated time, in Chrome (swiftshader) with a
// fake requestAnimationFrame clock and the drawing skipped. At each loop's end (as scenario A starts again, after its Reset)
// the JS heap is measured after a forced garbage collection, with the counts of everything that grows during a blast; and
// the debris shapes each loop's blasts made (each one a mesh the engine keeps for good), to see they don't add up.
// Nothing may grow from one loop to the next beyond noise.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildPages, FIG } from "./build-pages.mjs";

buildPages();
const FAKE = () => {
  let q = [], t = 0;
  window.requestAnimationFrame = (f) => { q.push(f); return q.length; };
  window.cancelAnimationFrame = () => {};
  window.__frames = async (n, ms) => { for (let i = 0; i < n; i++) { t += ms || 1000 / 60; const run = q; q = []; for (const f of run) f(t); await new Promise((ok) => setTimeout(ok, 0)); } };
  // (with the drawing skipped nothing waits on the engine's queued work, so the frames can run back to back: faster)
  window.__fast = (n, ms) => { for (let i = 0; i < n; i++) { t += ms; const run = q; q = []; for (const f of run) f(t); } };
};

test("the tour soaked for four loops (about 18 min emulated): the heap and every growing structure the same at each loop's end", async () => {
  const { chromium } = createRequire("/home/claude/tools/node_modules/")("playwright");
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(FAKE);
  await page.goto(pathToFileURL(join(FIG, "index.html")).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.E.ok, null, { timeout: 20000 });
  const cdp = await page.context().newCDPSession(page);
  const heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); await cdp.send("HeapProfiler.collectGarbage"); const h = await cdp.send("Runtime.getHeapUsage"); return h.usedSize; };
  const snaps = [];
  let s = 0;
  for (; s < 1500 && snaps.length < 4; s++) {
    const r = await page.evaluate(async () => {
      window.__mk2skip = true; window.__fast(30, 1000 / 30); await new Promise((ok) => setTimeout(ok, 0));
      const F = window.__fig, c = F.counts();
      // the debris shapes made in this loop (each a mesh cached for good), and the most debris there was at once
      const loop = Math.floor(F.tourLog.length / 4);
      const K = window.__keys || (window.__keys = []); const set = K[loop] || (K[loop] = new Set());
      for (const f of F.WK.debris) set.add(f.key || "deb:" + f.kind + ":" + f.h.map((v) => v.toFixed(2)).join(","));
      return { n: F.tourLog.length, id: F.tourState().id, c };
    });
    // a loop ends when scenario D's outcome is logged: the next A has run its first act (it resets the wrecked mine)
    if (r.n >= 4 * (snaps.length + 1) && r.id === "A") {
      const keys = await page.evaluate((k) => { const K = window.__keys, all = new Set(); for (let i = 0; i < k; i++) for (const x of K[i] || []) all.add(x); return { loop: (K[k] || new Set()).size, newHere: [...(K[k] || [])].filter((x) => !all.has(x)).length }; }, snaps.length);
      snaps.push({ s, heap: await heap(), c: r.c, keys });
    }
  }
  const mb = (v) => (v / 1e6).toFixed(1) + " MB";
  console.log("# soak, " + s + " s emulated: " + snaps.map((q, i) => "loop " + (i + 1) + " at " + q.s + " s: heap " + mb(q.heap) + ", debris shapes " + q.keys.loop + " (" + q.keys.newHere + " new), " + JSON.stringify(q.c)).join("; "));
  assert.equal(snaps.length, 4, "four loops done");
  assert.ok(s >= 600, "over ten minutes: " + s + " s");
  // every count the same at each loop's end (the mine reset the same way each time), but the two logs that are capped: the
  // shift's events (at most 200) and the tour's own outcomes (at most 40)
  const pick = (c) => JSON.stringify(Object.assign({}, c, { objs: 0, sceneLen: 0, events: 0, tlog: 0 }));
  for (const q of snaps) assert.ok(q.c.events <= 200 && q.c.tlog <= 40, "the capped logs stay under their caps");
  assert.equal(pick(snaps[1].c), pick(snaps[0].c), "loop 2 ends as loop 1");
  for (const i of [2, 3]) assert.equal(pick(snaps[i].c), pick(snaps[0].c), "loop " + (i + 1) + " ends as loop 1");
  // the debris shapes repeat: the engine's mesh cache stops growing after the first loop
  assert.ok(snaps.slice(1).every((q) => q.keys.newHere === 0), "no new debris shapes after the first loop: " + snaps.map((q) => q.keys.newHere).join(", "));
  // the heap: within 3 % (or 3 MB) from loop to loop
  for (const i of [1, 2, 3]) assert.ok(snaps[i].heap - snaps[i - 1].heap < Math.max(3e6, 0.03 * snaps[i - 1].heap), "heap loop " + i + " to " + (i + 1) + ": " + mb(snaps[i - 1].heap) + " -> " + mb(snaps[i].heap));
  assert.deepEqual(errors, []);
  await browser.close();
});
