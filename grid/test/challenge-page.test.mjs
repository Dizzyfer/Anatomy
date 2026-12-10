// Save the grid: five rounds, relays off, Shed now and one battery; leaving puts free play back as it was.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPages } from "./build-pages.mjs";
import { open, closeBrowser } from "./browser.mjs";

buildPages();
test.after(closeBrowser);
const fast = (page, n) => page.evaluate(async (n) => { window.__mk2skip = true; for (let i = 0; i < n; i += 60) await window.__frames(Math.min(60, n - i)); window.__mk2skip = false; await window.__frames(1); }, n);
const ch = (page) => page.evaluate(() => window.__fig.S.challenge && { state: window.__fig.S.challenge.state, round: window.__fig.S.challenge.round });

test("round 1 runs and shows a result card", async () => {
  const { page, errors } = await open("index.html");
  await page.click('[data-act="challenge"]'); await fast(page, 2);
  assert.equal((await ch(page)).state, "intro");
  await page.click('[data-ch="go"]'); await fast(page, 60);
  assert.equal((await ch(page)).state, "warn");
  assert.match(await page.textContent(".gr-ch"), /Round 1 of 5/);
  await fast(page, 66 * 60);
  assert.equal((await ch(page)).state, "result");
  assert.equal(await page.isVisible(".gr-ch-result"), true);
  assert.match(await page.textContent(".gr-ch-result"), /Kept/);
  assert.deepEqual(errors, []);
  await page.close();
});
test("only Shed now and the battery are live in a round", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="challenge"]'); await page.click('[data-ch="go"]'); await fast(page, 6 * 60);
  assert.match(await page.textContent("[data-readout]"), /^Night/, "the readout names the round's day");
  for (const sel of ['[data-act="trip1"]', '[data-act="trip3"]', '[data-act="tie"]', '[data-act="cloud"]', '[data-relays="on"]', '[data-batt="on"]', "#s-load", "#stage", '[data-act="replay"]'])
    assert.equal(await page.isDisabled(sel), true, sel + " disabled");
  assert.equal(await page.isEnabled('[data-ch="shed"]'), true);
  assert.equal(await page.isEnabled('[data-ch="batt"]'), true);
  await page.click('[data-ch="batt"]'); await fast(page, 2);
  assert.equal(await page.isDisabled('[data-ch="batt"]'), true, "the battery once");
  await page.close();
});
test("leaving a round restores the free-play settings", async () => {
  const { page, errors } = await open("index.html");
  await page.click('[data-day="midday"]');
  await page.click('[data-act="challenge"]'); await page.click('[data-ch="go"]'); await fast(page, 7 * 60);
  assert.equal(await page.evaluate(() => window.__fig.grid.relays.armed), false, "relays off in the round");
  await page.click('[data-act="reset"]'); await fast(page, 4);
  const r = await page.evaluate(() => ({ ch: window.__fig.S.challenge, scene: window.__fig.S.scene, relays: window.__fig.S.relays, armed: window.__fig.grid.relays.armed, vis: !document.querySelector(".gr-ch").hidden }));
  assert.equal(r.ch, null); assert.equal(r.scene, "midday"); assert.equal(r.relays, true); assert.equal(r.armed, true); assert.equal(r.vis, false);
  await page.click('[data-act="challenge"]'); await page.keyboard.press("Escape"); await fast(page, 2);
  assert.equal(await page.evaluate(() => window.__fig.S.challenge), null, "Esc leaves too");
  assert.deepEqual(errors, []);
  await page.close();
});
test("the best total is kept in this browser", async () => {
  const { page } = await open("index.html");
  await page.click('[data-act="challenge"]');
  for (let i = 0; i < 5; i++) {
    await page.click(i === 0 ? '[data-ch="go"]' : '[data-ch="next"]');
    // a decent player: shed early, battery at the first event
    for (let f = 0; f < 66 * 4; f++) {
      await fast(page, 15);
      const s = await page.evaluate(() => ({ st: window.__fig.S.challenge.state, f: window.__fig.grid.f, rocof: window.__fig.grid.rocof }));
      if (s.st === "result" || s.st === "final") break;
      if (s.st === "run") { if (await page.isEnabled('[data-ch="batt"]')) await page.click('[data-ch="batt"]'); if (s.f < 49.4 && s.rocof < 0) await page.click('[data-ch="shed"]'); }
    }
  }
  assert.equal((await ch(page)).state, "final");
  const best = await page.evaluate(() => localStorage.getItem("gr-best"));
  assert.ok(+best > 0, "best saved: " + best);
  await page.reload(); await page.waitForFunction(() => window.__fig && window.__fig.E.ok);
  await page.click('[data-act="challenge"]'); await page.evaluate(() => window.__frames(2));
  assert.match(await page.textContent(".gr-ch"), new RegExp("best " + Number(best).toLocaleString("en-GB")));
  await page.close();
});
test("a browser that blocks storage still plays", async () => {
  const { page, errors } = await open("index.html");
  await page.evaluate(() => { Storage.prototype.getItem = () => { throw new Error("blocked"); }; Storage.prototype.setItem = () => { throw new Error("blocked"); }; });
  await page.click('[data-act="challenge"]'); await page.click('[data-ch="go"]'); await fast(page, 66 * 60);
  assert.equal((await ch(page)).state, "result");
  assert.deepEqual(errors, []);
  await page.close();
});
