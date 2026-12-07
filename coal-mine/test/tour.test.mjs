// The demo tour: its four scenarios in emulated time, twice round; a click stops it; Sound doesn't; off if you prefer
// reduced motion; and every control mashed mid-blast, then Reset, gives a clean mine . Pages from disk in
// Chrome (swiftshader) with a fake requestAnimationFrame clock; the drawing is skipped where only the state is checked.
import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildPages, FIG } from "./build-pages.mjs";
import { playwright, CHROME } from "./env.mjs";

buildPages();
const FAKE = () => {
  let q = [], t = 0;
  window.requestAnimationFrame = (f) => { q.push(f); return q.length; };
  window.cancelAnimationFrame = () => {};
  window.__frames = async (n, ms) => { for (let i = 0; i < n; i++) { t += ms || 1000 / 60; const run = q; q = []; for (const f of run) f(t); await new Promise((ok) => setTimeout(ok, 0)); } };
};
let browser = null;
async function open(file, viewport = { width: 1280, height: 900 }, o = {}, frames = 3) {
  if (!browser) { const { chromium } = playwright(); browser = await chromium.launch({ executablePath: CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }); }
  const page = await browser.newPage(Object.assign({ viewport }, o));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(FAKE);
  await page.goto(pathToFileURL(join(FIG, file)).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.E.ok, null, { timeout: 20000 });
  if (frames) await page.evaluate((n) => window.__frames(n), frames);
  return { page, errors };
}
test.after(async () => { if (browser) await browser.close(); });
// run the tour (drawing skipped) until n scenarios have ended, in seconds of emulated time at 30 frames a second
async function runTour(page, n, capS) {
  let s = 0;
  for (; s < capS; s++) {
    const k = await page.evaluate(async () => { window.__mk2skip = true; await window.__frames(30, 1000 / 30); return window.__fig.tourLog.length; });
    if (k >= n) break;
  }
  return { s, log: await page.evaluate(() => window.__fig.tourLog.map((o) => Object.assign({}, o))) };
}

test("the tour plays A to D and loops twice: each scenario starts from a clean mine and ends as it should", async () => {
  const { page, errors } = await open("index.html");
  assert.equal(await page.getAttribute("#tour", "aria-pressed"), "true", "on by default");
  const { s, log } = await runTour(page, 8, 1200);
  console.log("# tour, two loops in " + s + " s of emulated time: " + log.map((o) => o.id + " (" + [o.lit || "no ignition", o.seal ? "seal failed" : "", o.ddt ? "DDT in " + o.ddt : "", o.launched ? "Gertie " + o.phase : o.braced ? "Gertie braced" : "", o.broken + " broken", (o.tonnes - o.tonnes0).toFixed(1) + " t", "flame in " + (o.flameIn.join("/") || "none"), o.sealAt >= 0 ? "seal failed at " + o.sealAt.toFixed(3) + " s" : "", o.ddtT >= 0 ? "DDT at " + o.ddtT.toFixed(3) + " s" : "", o.tLaunch >= 0 ? "launched by the " + o.how + " at " + o.tLaunch.toFixed(3) + " s, " + (o.qLaunch / 1000).toFixed(1) + " kPa" : o.braced ? "wind at her at most " + (o.qMax / 1000).toFixed(1) + " kPa" : "", o.lit ? "face " + (100 * o.ch4Face).toFixed(0) + " % CH4" : ""].filter(Boolean).join(", ") + ")").join("; "));
  assert.deepEqual(log.map((o) => o.id), ["A", "B", "C", "D", "A", "B", "C", "D"], "the order, twice round");
  assert.ok(s < 1200, "no scenario hangs");
  for (const o of log) assert.equal(o.clean, true, o.id + " starts from a clean mine (switches, gas, wreck, Gertie as Reset leaves them)");
  for (const o of log.filter((q) => q.id === "A")) {
    assert.ok(!o.lit && !o.dead && o.broken === 0, "A: nothing lights: " + JSON.stringify(o));
    assert.ok(o.tonnes > o.tonnes0, "A: the tonnes rise: " + o.tonnes0.toFixed(1) + " -> " + o.tonnes.toFixed(1));
  }
  for (const o of log.filter((q) => q.id === "B")) {
    assert.ok(o.lit && o.seal && o.ddt === "sealed", "B: full dust, the seal fails and the old workings detonate: " + JSON.stringify(o));
    assert.ok(o.launched && o.phase === "landed", "B: Gertie to orbit and landed");
    assert.ok(o.flameIn.includes("pitbottom") && o.broken > 300, "B: the dust flame runs out to pit bottom and wrecks the mine");
    assert.equal(o.replays, 1, "B: the replay played");
  }
  for (const o of log.filter((q) => q.id === "C")) {
    assert.ok(o.lit === "light" && !o.seal && !o.ddt, "C: lit, the seal holds: " + JSON.stringify(o));
    assert.ok(!o.launched && o.braced, "C: Gertie braces and stays");
    assert.ok(!o.flameIn.includes("pitbottom") && !o.flameIn.includes("sealed"), "C: a methane flash, the dust doesn't carry it out: flame in " + o.flameIn.join("/"));
    assert.ok(o.broken > 0 && o.broken < 100, "C: the mine stands, battered (" + o.broken + " broken)");
  }
  for (const o of log.filter((q) => q.id === "D")) assert.ok(o.lit === "shot" && !o.seal && !o.launched, "D: the shot lights it: " + JSON.stringify(o));
  assert.deepEqual(errors, []);
  await page.close();
});

test("a click stops the tour where it is (mid-scenario, and mid-blast); Sound doesn't; T and the button start it again from A", async () => {
  const { page, errors } = await open("index.html");
  // into B, while the gas builds at x100
  for (let i = 0; i < 200; i++) { const r = await page.evaluate(async () => { window.__mk2skip = true; await window.__frames(15, 1000 / 30); return window.__fig.S.speed; }); if (r === 100) break; }
  const before = await page.evaluate(() => ({ id: window.__fig.tourState().id, speed: window.__fig.S.speed }));
  assert.deepEqual(before, { id: "B", speed: 100 });
  await page.click("#sound");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true, "Sound leaves the tour running");
  await page.click('[data-sw="brattice"]');
  const after = await page.evaluate(async () => { const F = window.__fig, t0 = F.shift.S.t; await window.__frames(600, 1000 / 30); return { touring: F.S.touring, pressed: document.querySelector("#tour").getAttribute("aria-pressed"), lit: F.B.active || F.S.dead, area: F.S.area, ran: F.shift.S.t - t0 }; });
  assert.ok(!after.touring && after.pressed === "false", "a switch stops it");
  assert.ok(!after.lit && after.ran > 0, "and nothing it would have done happens: 20 s later the mine is unlit, the shift running: " + JSON.stringify(after));
  // on again: it starts over from A, which puts the mine back first
  await page.click("#tour");
  const again = await page.evaluate(async () => { await window.__frames(2, 1000 / 30); return { s: window.__fig.tourState(), sw: Object.assign({}, window.__fig.SW), speed: window.__fig.S.speed }; });
  assert.equal(again.s.id, "A"); assert.equal(again.sw.brattice, true); assert.equal(again.speed, 1);
  // mid-blast: B lit by the tour, then a click on the stage
  for (let i = 0; i < 400; i++) { const lit = await page.evaluate(async () => { window.__mk2skip = true; await window.__frames(15, 1000 / 30); return window.__fig.B.active; }); if (lit) break; }
  assert.equal(await page.evaluate(() => window.__fig.tourState().id), "B");
  await page.locator(".mk-stage").scrollIntoViewIfNeeded();
  const box = await page.locator(".mk-stage").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const mid = await page.evaluate(async () => { const F = window.__fig; await window.__frames(900, 1000 / 30); return { touring: F.S.touring, id: F.tourState().id, chase: F.S.chase, dead: F.S.dead, replays: F.S.replays }; });
  assert.ok(!mid.touring && !mid.chase && mid.dead && mid.replays === 0, "a click on the stage mid-blast: the tour and the chase stop, the blast plays out, no replay by itself, no next scenario: " + JSON.stringify(mid));
  assert.deepEqual(errors, []);
  await page.close();
});

// the cow launch tube, then the tour (mid-flight, and after she has landed): the tour's camera, not hers; she is back home
test("the launch tube, then the tour: it starts from a clean mine at A's first stop, not on Gertie's camera", async () => {
  const { page, errors } = await open("index.html");
  for (const when of ["flying", "landed"]) {
    const r = await page.evaluate(async (when) => {
      const F = window.__fig; window.__mk2skip = true;
      F.tour(false); F.resetMine(); F.set({ area: "surface", snap: true }); F.tube();
      for (let i = 0; i < 2000; i++) { await window.__frames(1, 1000 / 30); const ph = F.gertie.state.phase; if (when === "flying" ? ph === "orbit" : ph === "landed" && i > 60) break; }
      const before = { gview: F.S.gview, phase: F.gertie.state.phase };
      document.querySelector("#tour").click();
      await window.__frames(3, 1000 / 30);
      const at = { gview: F.S.gview, area: F.S.area, id: F.tourState().id, launched: F.gertie.launched, phase: F.gertie.state.phase, goal: F.E.goal.off.slice(), cam: F.layout.areas.face.camera.target };
      for (let i = 0; i < 8 * 30; i++) await window.__frames(1, 1000 / 30);
      const later = { gview: F.S.gview, area: F.S.area, story: document.querySelector("#shot").textContent };
      window.__mk2skip = false;
      return { before, at, later };
    }, when);
    assert.ok(r.before.gview === "space" || r.before.gview === "landing" || r.before.phase === "landed", when + ": her camera had her: " + JSON.stringify(r.before));
    assert.ok(r.at.gview === "" && r.at.area === "face" && r.at.id === "A", when + ": the tour at A's first stop, the face: " + JSON.stringify(r.at));
    assert.deepEqual(r.at.goal, r.at.cam, when + ": the face camera's own target");
    assert.ok(!r.at.launched && r.at.phase === "ground", when + ": Gertie back at pit bottom (A reset the mine)");
    assert.ok(r.later.gview === "" && r.later.area === "haulage" && !/Gertie/.test(r.later.story), when + ": 8 s on it has moved to the belt road, on its own camera: " + JSON.stringify(r.later));
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test("off if you prefer reduced motion", async () => {
  const { page, errors } = await open("index.html", { width: 1280, height: 900 }, { reducedMotion: "reduce" });
  const r = await page.evaluate(async () => { window.__mk2skip = true; await window.__frames(120, 1000 / 30); return { touring: window.__fig.S.touring, pressed: document.querySelector("#tour").getAttribute("aria-pressed"), area: window.__fig.S.area, t: window.__fig.shift.S.t }; });
  assert.ok(!r.touring && r.pressed === "false" && r.area === "face", JSON.stringify(r));
  assert.deepEqual(errors, []);
  await page.close();
});

// every control pressed mid-blast (the demo's full-dust case), more than once, in a jumble; no page error, no
// NaN, nothing stuck; then Reset gives the mine back exactly as it starts, and it lights again
test("every control mashed mid-blast, then Reset: a clean mine", async () => {
  const { page, errors } = await open("index.html", undefined, undefined, 0); // (no frames yet: the mine exactly as the page starts it)
  // (the duty cycle and the gas as the page started them: Reset gives back exactly that mine)
  const duty = () => { const F = window.__fig, st = F.alive.st, m = (q) => [q.k, +q.t.toFixed(9)]; return JSON.stringify({ miner: m(st.miner), stand: st.miner.stand || 0, cars: st.cars.map(m).concat(st.cars.map((c) => +c.load.toFixed(9))), bolter: m(st.bolter), winder: m(st.winder), supply: m(st.supply), pocket: +st.pocket.toFixed(6), belt: +Array.from(st.belt.load).reduce((a, v) => a + v, 0).toFixed(3), feeder: +st.feeder.store.toFixed(6), ch4: +Array.from(F.V.ch4).reduce((a, v) => a + v, 0).toFixed(9) }); };
  const clean0 = await page.evaluate((duty) => { const F = window.__fig; F.tour(false); return { sw: Object.assign({}, F.SW), duty: (0, eval)("(" + duty + ")")() }; }, duty.toString());
  await page.evaluate(async () => { const F = window.__fig; F.tour(true); await window.__frames(2); F.setSw("fan", 0); F.setSw("drainage", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.setSw("seal50", true); F.ff(3600); F.lightIt(); window.__mk2skip = true; await window.__frames(25, 1000 / 30); });
  const sels = ['[data-area="surface"]', '[data-area="shaft"]', '[data-area="pitbottom"]', '[data-area="haulage"]', '[data-area="face"]', '[data-area="sealed"]', "#slow", "#tour", "#replay", "#sound", "#light", "#tube",
    '[data-sw="fan"]', '[data-sw="brattice"]', '[data-sw="drainage"]', '[data-sw="monitor"][data-v="covered"]', '[data-sw="monitor"][data-v="bypassed"]', '[data-sw="explosive"][data-v="quarry"]', '[data-sw="pocket"]', '[data-sw="sandstone"]', '[data-sw="enclosure"]', '[data-sw="seal50"]',
    '[data-speed="10"]', '[data-speed="100"]', '[data-speed="1"]', '[data-mk="xray"]', '[data-mk="home"]', '[data-mk="zin"]'];
  const seen = new Set();
  for (let round = 0; round < 3; round++) {
    for (const sel of sels) {
      if (await page.locator(sel).isEnabled()) { await page.click(sel); seen.add(sel); }
      await page.evaluate(async () => { await window.__frames(2, 1000 / 30); });
    }
    await page.locator('[data-sw="dustOut"]').fill(String(20 + 30 * round));
    await page.locator(".mk-stage").focus();
    for (const k of ["1", "5", "x", "s", "t", "c", "6", "x"]) await page.keyboard.press(k);
    await page.evaluate(async () => { await window.__frames(20, 1000 / 30); });
  }
  const mid = await page.evaluate(() => { const F = window.__fig, B = F.B; let nan = false; for (let i = 0; i < B.N; i++) if (!Number.isFinite(B.cells.p[i]) || !Number.isFinite(B.cells.u[i])) nan = true; return { nan: nan || F.WK.debris.some((f) => !f.pos.every(Number.isFinite)) || !F.V.ch4.every(Number.isFinite), t: B.t, active: B.active, seen: 0 }; });
  assert.ok(!mid.nan, "no NaN anywhere mid-mash: " + JSON.stringify(mid));
  // the blast's own run goes on through it all (to its end, quickly), then Reset
  await page.evaluate(() => { window.__fig.blastFF(90); });
  await page.click("#reset");
  const dutyAfter = await page.evaluate((duty) => (0, eval)("(" + duty + ")")(), duty.toString());
  assert.equal(dutyAfter, clean0.duty, "the duty cycle and the gas exactly as the page starts them, before its first frame: whatever ran before doesn't carry over");
  const r = await page.evaluate(async () => {
    const F = window.__fig; await window.__frames(10, 1000 / 30);
    return { touring: F.S.touring, active: F.B.active, dead: F.S.dead, rp: !!F.replaying(), chase: F.S.chase, gview: F.S.gview, sw: Object.assign({}, F.SW), speed: F.S.speed, slow: F.S.slow, marks: F.marks().length, broken: F.parts.breakables.filter((b) => b.broken).length, debris: F.WK.debris.length, free: F.parts.items.filter((it) => it.free).map((it) => it.id), launched: F.gertie.launched, phase: F.gertie.state.phase, seal: F.B.sealOpen[0], replayOff: document.querySelector("#replay").disabled, ch4ok: F.V.ch4.every(Number.isFinite), shiftT: F.shift.S.t, lit: F.shift.lit };
  });
  console.log("# mash: " + seen.size + " controls pressed 3 times each mid-blast, plus keys and the slider; after Reset " + JSON.stringify({ touring: r.touring, dead: r.dead, broken: r.broken, debris: r.debris, phase: r.phase }));
  assert.equal(seen.size, sels.length, "every control was pressable");
  assert.ok(!r.touring && !r.active && !r.dead && !r.rp && !r.chase && r.gview === "" && r.speed === 1, "nothing stuck: " + JSON.stringify(r));
  assert.deepEqual(r.sw, clean0.sw, "the switches back to their defaults");
  assert.ok(r.marks === 0 && r.broken === 0 && r.debris === 0 && r.free.length === 0 && !r.seal && r.replayOff, "the wreck gone: " + JSON.stringify(r));
  assert.ok(!r.launched && r.phase === "ground", "Gertie back at pit bottom");
  assert.ok(r.ch4ok && r.lit === null && r.shiftT > 0, "the shift running again, unlit");
  // and it lights again, as at the start
  const again = await page.evaluate(async () => { const F = window.__fig; F.setSw("brattice", false); F.ff(1200); F.lightIt(); await window.__frames(5, 1000 / 30); return F.B.active; });
  assert.ok(again, "it lights again after the reset");
  assert.deepEqual(errors, []);
  await page.close();
});
