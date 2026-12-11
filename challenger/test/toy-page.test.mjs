// The toy: the rocket's settings, the live throttle and drop, warp with auto-drop, skip to the next event, the real morning
// on its own, and the new endings (held down, short of orbit).
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const quiet = (page) => page.evaluate(() => { const f = window.__fig; if (f.S.touring) f.act("tour"); f.S.noRender = true; });
const setRange = (page, id, v) => page.evaluate(([id, v]) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }, [id, v]);
const until = async (page, fn, max = 400, n = 10, ms = 100) => { for (let i = 0; i < max && !(await page.evaluate(fn)); i++) await page.evaluate(([n, ms]) => window.__frames(n, ms), [n, ms]); return page.evaluate(fn); };
const ev = (page) => page.evaluate(() => window.__fig.mission.events.map((e) => e.kind));

test("the rocket tab sets the stack; it locks at launch, but the throttle and Drop stay live", async () => {
  const { page, errors } = await open("index.html");
  await quiet(page); await page.click('[data-tab="rocket"]');
  await setRange(page, "srbThrust", 80); await setRange(page, "tankFuel", 120); await setRange(page, "payload", 30); await page.click('[data-eout="300"]');
  assert.deepEqual(await page.evaluate(() => { const o = window.__fig.opts; return [o.srbThrust, o.tankFuel, o.payload, o.engineOut]; }), [0.8, 1.2, 30, 300]);
  assert.match(await page.textContent("#tw"), /thrust to weight 1\.\d\d/);
  await page.click('[data-tab="launch"]'); await page.click('[data-act="launch"]');
  assert.deepEqual(await page.evaluate(() => window.__fig.mission.o.srbThrust), 0.8);
  await page.evaluate(() => window.__frames(20, 100));
  const st = await page.evaluate(() => ({ sl: document.getElementById("srbThrust").disabled, eo: document.querySelector("[data-eout]").disabled, thr: document.getElementById("throttle").disabled, drop: document.querySelector('[data-act="drop"]').disabled }));
  assert.deepEqual(st, { sl: true, eo: true, thr: false, drop: false });
  await setRange(page, "throttle", 70);
  assert.ok(Math.abs((await page.evaluate(() => window.__fig.mission.flight.throttleCap)) - 70 / 104) < 1e-9);
  await page.click('[data-act="drop"]'); await page.evaluate(() => window.__frames(2, 100));
  assert.equal(await page.evaluate(() => window.__fig.mission.flight.boosters), false); assert.ok((await ev(page)).includes("drop"));
  assert.deepEqual(errors, []);
  await page.close();
});
test("warp x50 from lift-off drops back to x1 at separation, and the cutoff is the same as at x1", async () => {
  const { page } = await open("index.html"); await quiet(page);
  await setRange(page, "temp", 20); await page.click('[data-act="launch"]'); await page.evaluate(() => window.__frames(15, 100));
  await page.click('[data-tab="run"]'); await page.click('[data-warp="50"]');
  assert.ok(await until(page, () => window.__fig.mission.events.some((e) => e.kind === "sep"), 100, 2, 100));
  assert.equal(await page.evaluate(() => window.__fig.S.warp), 1);
  await page.keyboard.press("."); await page.keyboard.press("."); await page.keyboard.press(".");
  assert.equal(await page.evaluate(() => window.__fig.S.warp), 50);
  assert.ok(await until(page, () => window.__fig.mission.outcome === "orbit", 200, 2, 100));
  const t = await page.evaluate(() => window.__fig.mission.events.find((e) => e.kind === "orbit").t);
  assert.ok(Math.abs(t - 525.3) < 0.1, String(t));
  await page.close();
});
test("Next event stops on each thing that happens on the real morning", async () => {
  const { page } = await open("index.html"); await quiet(page);
  await setRange(page, "temp", 2.2); await page.click('[data-act="launch"]'); await page.click('[data-tab="run"]');
  const seen = [];
  for (let i = 0; i < 6; i++) {
    await page.click('[data-act="skip"]');
    await until(page, () => !window.__fig.S.skip, 300, 1, 100);
    seen.push(await page.evaluate(() => +window.__fig.mission.t.toFixed(2)));
  }
  console.log(JSON.stringify(seen));
  // lift (0.6 s), smoke (0.68 s), glazed (2.7 s), the shear reaches it, the flame (58.8 s), the loss (73.2 s)
  assert.ok(seen[1] >= 0.66 && seen[1] <= 0.75, String(seen)); assert.ok(seen[2] >= 2.7 && seen[2] <= 2.8, String(seen));
  assert.ok(seen[4] >= 58.75 && seen[4] <= 58.9, String(seen)); assert.ok(seen[5] >= 73.1 && seen[5] <= 73.3, String(seen));
  await page.close();
});
test("28 January 1986: one press plays the real morning through on its own to the loss", async () => {
  const { page, errors } = await open("index.html");
  await page.evaluate(() => { window.__fig.S.noRender = true; });
  await page.click('[data-preset="real"]');
  assert.deepEqual(await page.evaluate(() => ({ t: window.__fig.S.touring, a: window.__fig.S.auto, air: window.__fig.mission.o.airC })), { t: false, a: true, air: 2.2 });
  const t0 = await page.evaluate(() => window.__fig.S.t);
  assert.ok(await until(page, () => window.__fig.mission.outcome !== null, 400, 10, 100));
  const r = await page.evaluate(() => ({ o: window.__fig.mission.outcome, at: window.__fig.mission.failAt, real: window.__fig.S.t }));
  assert.equal(r.o, "flight"); assert.ok(r.at > 72 && r.at < 74.5); assert.ok(r.real - t0 < 50, "took " + (r.real - t0) + " s of real time");
  assert.deepEqual(errors, []);
  await page.close();
});
test("Overloaded: held down on the pad, then a late lift-off", async () => {
  const { page } = await open("index.html"); await quiet(page);
  await page.click('[data-preset="heavy"]'); await page.click('[data-act="launch"]');
  await page.evaluate(() => window.__frames(100, 100));
  assert.equal(await page.evaluate(() => window.__fig.mission.flight.left), false);
  assert.match(await page.textContent(".ch-seal"), /Held down/); assert.match(await page.textContent("#shot"), /Held down by its own weight/);
  assert.ok(await until(page, () => window.__fig.mission.flight.left, 200, 10, 100));
  assert.ok((await page.evaluate(() => window.__fig.mission.events.find((e) => e.kind === "lift").t)) > 30);
  await page.close();
});
test("70 % of the tank: short of orbit, the empty stack falls on, Gertie bails without a fireball and lands", async () => {
  const { page, errors } = await open("index.html"); await quiet(page);
  await setRange(page, "temp", 20); await setRange(page, "tankFuel", 70); await page.click('[data-act="launch"]');
  assert.ok(await until(page, () => window.__fig.mission.outcome === "short", 200, 20, 100) || await until(page, () => { const f = window.__fig; if (f.S.warp === 1 && f.mission.flight.phase === "core") f.act("warp"); return f.mission.outcome === "short"; }, 200, 20, 100));
  await page.evaluate(() => window.__frames(3, 100));
  const d = await page.evaluate(() => window.__fig.S.drawn.slice());
  assert.ok(d.includes("core") && d.includes("gertie-nohat") && !d.includes("bang"), String(d));
  assert.match(await page.textContent(".ch-seal"), /Short of orbit/);
  await page.evaluate(() => window.__fig.act("warp"));
  assert.ok(await until(page, () => window.__fig.fall.landed, 400, 20, 100));
  assert.deepEqual(errors, []);
  await page.close();
});
test("the joint panel says what's happening in plain words, step by step on the real morning", async () => {
  const { page } = await open("index.html"); await quiet(page);
  await setRange(page, "temp", 2.2); await page.evaluate(() => window.__frames(2, 50));
  assert.match(await page.textContent(".ch-pk-say"), /squeezed tight/);
  await page.click('[data-act="launch"]');
  await until(page, () => window.__fig.mission.t >= 0.35, 400, 1, 20); await page.evaluate(() => window.__frames(1, 20));
  assert.match(await page.textContent(".ch-pk-say"), /Ring 1 is too cold/);
  await until(page, () => window.__fig.mission.t >= 1.2, 400, 1, 20); await page.evaluate(() => window.__frames(1, 20));
  assert.match(await page.textContent(".ch-pk-say"), /past both rings/);
  await until(page, () => window.__fig.mission.t >= 5, 400, 5, 100); await page.evaluate(() => window.__frames(1, 20));
  assert.match(await page.textContent(".ch-pk-say"), /like a cork/); assert.match(await page.textContent(".ch-pk-num"), /mm/);
  await page.close();
});
