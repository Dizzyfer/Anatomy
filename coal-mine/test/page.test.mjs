// The built page: both themes build, the page script is valid and LIVE-safe, and it loads from disk in a real browser
// (Chrome, swiftshader) with a fake requestAnimationFrame clock, so frames are stepped by the test.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, statSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildPages, FIG, KIT } from "./build-pages.mjs";
import { playwright, CHROME } from "./env.mjs";

const AREAS = ["surface", "shaft", "pitbottom", "haulage", "face", "sealed"], TOUR_AREAS = AREAS.slice(0, 5); // the tour visits the first five
const scriptOf = (html) => {
  const a = html.indexOf('<script type="module">'), b = html.lastIndexOf("</script>");
  assert.ok(a > 0 && b > a, "page has a module script");
  return html.slice(a + '<script type="module">'.length, b);
};

const t0 = Date.now() - 1000;
buildPages();

test("the build writes index.html and light.html", () => {
  for (const f of ["index.html", "light.html"]) {
    const p = join(FIG, f);
    assert.ok(statSync(p).mtimeMs >= t0, f + " was written by this build");
    const html = readFileSync(p, "utf8");
    assert.match(html, /<title>Coal mine/);
    assert.match(html, /Fig 38/);
    assert.ok(!html.includes(String.fromCharCode(0x2014)), f + " has no em dash");
    // (no tool used to build it is named anywhere in the page; the name is spelt out by its letter codes so this file doesn't carry it)
    const TOOL = new RegExp(String.fromCharCode(99, 108, 97, 117, 100, 101), "i");
    assert.ok(!TOOL.test(html.replace(/https:\/\/github\.com\/wheresryan22\/anatomy/g, "")), f + " names no tool used to build it");
  }
  assert.match(readFileSync(join(FIG, "light.html"), "utf8"), /data-theme="light"/);
});

test("the page script passes node --check", () => {
  const dir = mkdtempSync(join(tmpdir(), "coal-mine-"));
  for (const f of ["index.html", "light.html"]) {
    const p = join(dir, f + ".mjs");
    writeFileSync(p, scriptOf(readFileSync(join(FIG, f), "utf8")));
    execFileSync(process.execPath, ["--check", p]);
  }
});

test("the page's own script has no backtick, dollar-brace or backslash after the engine", () => {
  const engine = readFileSync(join(KIT, "mk2", "engine.mjs"), "utf8").replace(/^export /gm, "");
  for (const f of ["index.html", "light.html"]) {
    const s = scriptOf(readFileSync(join(FIG, f), "utf8"));
    const d = s.indexOf("\nconst D = ");
    assert.ok(d > 0, "has the DATA line");
    assert.equal(s.slice(0, d).trim(), engine.trim(), "everything before DATA is the engine, unchanged");
    const own = s.slice(s.indexOf("\n", d + 1));
    assert.ok(own.includes("function makeLayout("), "layout.js is inlined");
    for (const [bad, what] of [["`", "backtick"], ["${", "dollar-brace"], [String.fromCharCode(92), "backslash"]]) {
      const i = own.indexOf(bad);
      assert.equal(i, -1, f + ": " + what + " at ..." + own.slice(Math.max(0, i - 60), i + 20));
    }
  }
});

// ---- the browser: one Chrome for all of it, pages from disk, a fake rAF clock stepped by __frames(n) ----
const FAKE_RAF = () => {
  let q = [], t = 0;
  window.requestAnimationFrame = (f) => { q.push(f); return q.length; };
  window.cancelAnimationFrame = () => {};
  // step n frames of ms each (1/60 s unless asked); each frame's drawing is flushed (the engine queues it as a microtask) before the next
  window.__frames = async (n, ms) => { for (let i = 0; i < n; i++) { t += ms || 1000 / 60; const run = q; q = []; for (const f of run) f(t); await new Promise((ok) => setTimeout(ok, 0)); } };
};
let browser = null;
async function open(file, viewport = { width: 640, height: 560 }) {
  if (!browser) {
    const { chromium } = playwright();
    browser = await chromium.launch({ executablePath: CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  }
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(FAKE_RAF);
  await page.goto(pathToFileURL(join(FIG, file)).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.E.ok, null, { timeout: 20000 });
  await page.evaluate(() => window.__frames(3));
  return { page, errors };
}
test.after(async () => { if (browser) await browser.close(); });

for (const file of ["index.html", "light.html"]) {
  test(file + ": loads with no page errors, the demo tour on, and each area camera goes where it says", async () => {
    const { page, errors } = await open(file);
    const start = await page.evaluate(() => ({ tris: window.__fig.E.triCount, area: window.__fig.S.area, touring: window.__fig.S.touring, layout: !!window.__fig.layout.cells.length, api: ["look", "set", "tour"].every((k) => typeof window.__fig[k] === "function") && !!window.__fig.S && !!window.__fig.E }));
    assert.ok(start.tris > 0, "something is drawn");
    assert.ok(start.layout && start.api, "__fig has E, S, layout, look, set and tour");
    assert.equal(start.touring, true);
    assert.equal(await page.getAttribute("#tour", "aria-pressed"), "true");
    // the controls skeleton: the three sections and an area button each
    for (const sec of ["switches", "view", "run"]) assert.equal(await page.locator('[data-sec="' + sec + '"]').count(), 1, sec);
    for (const a of AREAS) assert.equal(await page.locator('[data-area="' + a + '"]').count(), 1, a);
    await page.evaluate(() => window.__fig.tour(false));
    for (const a of AREAS) {
      const r = await page.evaluate(async (a) => {
        const F = window.__fig;
        F.look(a);
        const goal = F.E.goal.off.slice();
        // two seconds for the camera to get there, without drawing (the mine moves, so every drawn frame is a full one, and
        // swiftshader is slow); then two drawn frames
        window.__mk2skip = true;
        for (let i = 0; i < 12; i++) await window.__frames(10);
        window.__mk2skip = false;
        await window.__frames(2);
        const v = F.E.view, t = F.layout.areas[a].camera.target;
        return { goal, t, off: v.off.slice(), az: v.az, el: v.el, cam: F.layout.areas[a].camera, area: F.S.area, tris: F.E.triCount, pxPerM: F.E.px(), W: 960, pressed: document.querySelector('[data-area="' + a + '"]').getAttribute("aria-pressed") };
      }, a);
      assert.deepEqual(r.goal, r.t, a + ": the camera is sent to the area's target");
      assert.ok(Math.hypot(r.off[0] - r.t[0], r.off[1] - r.t[1], r.off[2] - r.t[2]) < 0.1, a + ": and gets there " + r.off);
      assert.ok(Math.abs(((r.az - r.cam.yaw) % 360 + 360) % 360) < 0.1 || Math.abs(((r.az - r.cam.yaw) % 360 + 360) % 360 - 360) < 0.1, a + ": yaw");
      assert.ok(Math.abs(r.el - r.cam.pitch) < 0.1, a + ": pitch");
      assert.equal(r.area, a); assert.equal(r.pressed, "true");
      assert.ok(r.tris > 0, a + ": something drawn there");
      // zoomed in: underground a 10 m vehicle spans at least a fifth of the stage width
      if (["pitbottom", "haulage", "face"].includes(a)) assert.ok((10 * r.pxPerM) / r.W >= 0.2, a + ": 10 m is " + ((10 * r.pxPerM) / r.W).toFixed(2) + " of the width");
    }
    assert.deepEqual(errors, []);
    await page.close();
  });
}

test("the tour visits the areas on its own, and pressing an area button stops it", async () => {
  const { page, errors } = await open("index.html");
  await page.evaluate(() => { window.__mk2skip = true; }); // the tour's clock and the camera run, the drawing is skipped
  const seen = await page.evaluate(async () => { const out = new Set(); for (let i = 0; i < 40; i++) { await window.__frames(30, 1000 / 30); out.add(window.__fig.S.area); } return [...out]; });
  assert.deepEqual(seen.sort(), [...TOUR_AREAS].sort(), "40 s of tour shows every area on the tour");
  await page.click('[data-area="haulage"]');
  await page.evaluate(() => window.__frames(5));
  assert.equal(await page.getAttribute("#tour", "aria-pressed"), "false");
  assert.equal(await page.evaluate(() => window.__fig.S.area), "haulage");
  await page.evaluate(() => window.__frames(300, 1000 / 30));
  assert.equal(await page.evaluate(() => window.__fig.S.area), "haulage", "it stays put once the tour is off");
  assert.deepEqual(errors, []);
  await page.close();
});

test("any hand on a control stops the tour, and it stays stopped", async () => {
  const { page, errors } = await open("index.html");
  await page.evaluate(() => { window.__mk2skip = true; });
  const stage = page.locator(".mk-stage"), box = await stage.boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const CASES = [
    ["Slow-mo button", () => page.click("#slow")],
    ["X-ray tool button", () => page.click('[data-mk="xray"]')],
    ["zoom-in tool button", () => page.click('[data-mk="zin"]')],
    ["home tool button", () => page.click('[data-mk="home"]')],
    ["drag on the stage", async () => { await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 80, cy + 10, { steps: 4 }); await page.mouse.up(); }],
    ["double click on the stage", () => page.mouse.dblclick(cx, cy)],
    ["ctrl-wheel zoom", async () => { await page.mouse.move(cx, cy); await page.keyboard.down("Control"); await page.mouse.wheel(0, -200); await page.keyboard.up("Control"); }],
    ["key X", async () => { await stage.focus(); await page.keyboard.press("x"); }],
    ["key S", async () => { await stage.focus(); await page.keyboard.press("s"); }],
    ["key R", async () => { await stage.focus(); await page.keyboard.press("r"); }],
    ["key 4", async () => { await stage.focus(); await page.keyboard.press("4"); }],
  ];
  for (const [what, doIt] of CASES) {
    await page.evaluate(async () => { window.__fig.tour(true); await window.__frames(5); });
    assert.equal(await page.getAttribute("#tour", "aria-pressed"), "true", what + ": tour back on first");
    await doIt();
    await page.evaluate(() => window.__frames(2));
    const area = await page.evaluate(() => window.__fig.S.area);
    assert.equal(await page.evaluate(() => window.__fig.S.touring), false, what + " stops the tour");
    assert.equal(await page.getAttribute("#tour", "aria-pressed"), "false", what + ": the button shows it");
    await page.evaluate(() => window.__frames(300, 1000 / 30)); // 10 s, longer than a tour step
    assert.equal(await page.evaluate(() => window.__fig.S.touring), false, what + ": still stopped 10 s later");
    assert.equal(await page.evaluate(() => window.__fig.S.area), area, what + ": and the camera is left where it was");
  }
  // a plain wheel only scrolls the page: that isn't touching the figure
  await page.evaluate(async () => { window.__fig.tour(true); await window.__frames(5); });
  await page.mouse.move(cx, cy); await page.mouse.wheel(0, 120);
  await page.evaluate(() => window.__frames(2));
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true, "a plain wheel leaves the tour running");
  // the T key and the Demo tour button are the tour's own switch
  await stage.focus(); await page.keyboard.press("t");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), false, "T turns it off");
  await page.keyboard.press("t");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), true, "and on again");
  assert.deepEqual(errors, []);
  await page.close();
});

test("the readout gives pit bottom's depth as 200 m, like the caption", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => { const out = {}; window.__fig.tour(false); for (const a of ["pitbottom", "haulage", "face", "shaft", "surface"]) { window.__fig.look(a); await window.__frames(1); out[a] = document.querySelector("[data-readout]").textContent; } return out; });
  for (const a of ["pitbottom", "haulage", "face"]) assert.match(r[a], / 200 m down$/, a + ": " + r[a]);
  assert.match(r.shaft, / 95 m down$/, "the shaft camera's depth (framed on the skips passing)");
  assert.equal(r.surface, "Surface");
  assert.deepEqual(errors, []);
  await page.close();
});

test("on a phone (390 px) it loads clean and zooms in further", async () => {
  const { page, errors } = await open("index.html", { width: 390, height: 844 });
  const z = await page.evaluate(async () => { const F = window.__fig; F.tour(false); F.look("face"); window.__mk2skip = true; await window.__frames(60); window.__mk2skip = false; await window.__frames(2); return F.E.goal.zoom; });
  assert.ok(z > 60 / 40, "phone zoom " + z);
  assert.deepEqual(errors, []);
  await page.close();
});

// ---- the working mine: what each area shows, the triangle budget, and the page's own time per frame ----
const NEED = {
  surface: ["headframe", "sheave", "winderHouse", "fan", "evase", "stockpile", "conveyor", "bin", "explosionDoors"],
  shaft: ["skip", "bunton", "guide", "rope", "shaftCable"],
  pitbottom: ["shaftOpening", "skipPocket", "pocket", "cage", "skip", "refuge", "gertie", "support", "light", "beltDrive"],
  haulage: ["beltBay", "rollers", "light", "cable", "ventTube", "mesh", "stopping", "supply"],
  face: ["miner", "shuttle", "bolter", "brattice", "monitor", "feeder", "coalFace", "light", "beltBay"],
};
for (const [file, viewport] of [["index.html", { width: 1280, height: 900 }], ["light.html", { width: 1280, height: 900 }], ["index.html", { width: 390, height: 844 }]]) {
  test(file + " at " + viewport.width + " px: each area shows its working mine, under 90k triangles, page JS per frame logged", async () => {
    const { page, errors } = await open(file, viewport);
    const out = [];
    for (const a of Object.keys(NEED)) {
      const r = await page.evaluate(async (a) => {
        const F = window.__fig; F.tour(false); F.set({ area: a, snap: true });
        if (a === "shaft") F.alive.cue("winder", "wind", F.alive.tWind / 2 - 0.5); // the skips passing at mid-depth
        if (a === "pitbottom") F.alive.cue("winder", "load", 3); // a skip down in the sump being loaded
        await window.__frames(8); // the first frames mesh what is new; then measure
        const js = [], tris = [];
        for (let i = 0; i < 12; i++) { await window.__frames(1); js.push(F.S.ms); F.S.ms = 0; tris.push(F.E.triCount); }
        js.sort((x, y) => x - y);
        return { a, seen: F.seen(), tris: Math.max(...tris), jsMed: js[6], jsMax: js[11], objs: F.S.objs };
      }, a);
      out.push(r);
      for (const k of NEED[a]) assert.ok(r.seen[k] > 0, a + ": " + k + " on screen (saw " + Object.keys(r.seen).join(",") + ")");
      if (a === "face") assert.ok(r.seen.shuttle >= 2, "face: both shuttle cars");
      assert.ok(r.tris < 90000, a + ": " + r.tris + " triangles");
    }
    console.log("# " + file + " " + viewport.width + "px: " + out.map((r) => r.a + " " + Math.round(r.tris) + " tris, JS " + r.jsMed.toFixed(1) + " ms median / " + r.jsMax.toFixed(1) + " max, " + r.objs + " objects").join("; "));
    assert.deepEqual(errors, []);
    await page.close();
  });
}

// ---- the switches: every control stops the tour and sets its switch; the shift answers on the page ----
test("the switches panel: every switch, the time and Light it stop the tour and set what they say", async () => {
  const { page, errors } = await open("index.html", { width: 1280, height: 900 });
  await page.evaluate(() => { window.__mk2skip = true; });
  const api = await page.evaluate(() => ["setSw", "ff", "lightIt"].every((k) => typeof window.__fig[k] === "function") && !!window.__fig.SW && !!window.__fig.V && !!window.__fig.shift);
  assert.ok(api, "__fig has SW, V, shift, setSw, ff");
  const sw0 = await page.evaluate(() => Object.assign({}, window.__fig.SW));
  assert.deepEqual(sw0, { fan: 1, brattice: true, monitor: "ok", drainage: true, dustOut: 0.85, dustIn: 0.85, explosive: "P5", pocket: false, sandstone: false, enclosure: false, seal50: false });
  const CASES = [
    ['[data-sw="fan"]', "fan", 0], ['[data-sw="brattice"]', "brattice", false], ['[data-sw="drainage"]', "drainage", false],
    ['[data-sw="monitor"][data-v="covered"]', "monitor", "covered"], ['[data-sw="monitor"][data-v="bypassed"]', "monitor", "bypassed"], ['[data-sw="monitor"][data-v="ok"]', "monitor", "ok"],
    ['[data-sw="explosive"][data-v="quarry"]', "explosive", "quarry"], ['[data-sw="pocket"]', "pocket", true], ['[data-sw="sandstone"]', "sandstone", true], ['[data-sw="enclosure"]', "enclosure", true],
    ['[data-sw="seal50"]', "seal50", true],
  ];
  for (const [sel, k, v] of CASES) {
    await page.evaluate(async () => { window.__fig.tour(true); await window.__frames(2); });
    await page.click(sel);
    await page.evaluate(() => window.__frames(2));
    assert.equal(await page.evaluate(() => window.__fig.S.touring), false, sel + " stops the tour");
    assert.deepEqual(await page.evaluate((k) => window.__fig.SW[k], k), v, sel + " sets " + k);
    const shows = sel.includes("data-v") ? "true" : String(!!v);
    assert.equal(await page.getAttribute(sel, "aria-pressed"), shows, sel + " shows it");
  }
  // the sliders
  for (const k of ["dustOut", "dustIn"]) {
    await page.evaluate(async () => { window.__fig.tour(true); await window.__frames(2); });
    await page.locator('[data-sw="' + k + '"]').fill("62");
    await page.evaluate(() => window.__frames(2));
    assert.equal(await page.evaluate(() => window.__fig.S.touring), false, k + " slider stops the tour");
    assert.equal(await page.evaluate((k) => window.__fig.SW[k], k), 0.62);
    assert.equal(await page.textContent('[data-out="' + k + '"]'), "62 %");
  }
  // time
  for (const n of [10, 100, 1]) {
    await page.evaluate(async () => { window.__fig.tour(true); await window.__frames(2); });
    await page.click('[data-speed="' + n + '"]');
    assert.equal(await page.evaluate(() => window.__fig.S.touring), false);
    assert.equal(await page.evaluate(() => window.__fig.S.speed), n);
  }
  // Reset puts every switch back (and stops the tour)
  await page.evaluate(async () => { window.__fig.setSw("brattice", false); window.__fig.setSw("monitor", "bypassed"); window.__fig.setSw("seal50", true); window.__fig.tour(true); await window.__frames(2); });
  await page.click("#reset");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), false, "Reset stops the tour");
  assert.deepEqual(await page.evaluate(() => Object.assign({}, window.__fig.SW)), sw0, "Reset: the switches back to their defaults");
  assert.equal(await page.getAttribute('[data-sw="brattice"]', "aria-pressed"), "true");
  // Light it in a clean mine: nothing to burn, and it says so
  await page.evaluate(() => window.__fig.resetMine());
  await page.evaluate(async () => { window.__fig.tour(true); await window.__frames(2); });
  await page.click("#light");
  assert.equal(await page.evaluate(() => window.__fig.S.touring), false, "Light it stops the tour");
  assert.equal(await page.evaluate(() => window.__fig.events.slice(-1)[0].kind), "nofuel");
  assert.match(await page.textContent("#shot"), /Nothing to light/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("sabotage on the page: brattice down builds gas at the face, the monitor trips and says so, Light it lights it", async () => {
  const { page, errors } = await open("index.html", { width: 1280, height: 900 });
  const r = await page.evaluate(async () => {
    const F = window.__fig; F.tour(false); F.set({ area: "face", snap: true });
    // the gas drawn: the soft (smoke) sprites in a frame, summed by their opacity
    // (not the old workings' methane behind the seal, drawn too: it is there whatever the face does)
    const count = async () => { let n = 0; const o = F.E.sprite; F.E.sprite = (...a) => { if (!a[5] && !(a[0][0] > 381 && a[0][1] < -28)) n += a[3]; return o(...a); }; await window.__frames(1); F.E.sprite = o; return n; };
    const before = await count(), safe = F.readouts();
    F.setSw("brattice", false); F.ff(240);
    const tripped = F.monState(), story = document.querySelector("#shot").textContent;
    F.ff(900);
    const after = await count(), out = F.readouts(), face = F.V.ch4[F.shift.monitorCell()];
    F.lightIt();
    const lit = F.events.slice(-1)[0];
    await window.__frames(3);
    return { before, after, safe, out, tripped, story, face, lit, story2: document.querySelector("#shot").textContent };
  });
  assert.match(r.safe.mon, /working/); assert.ok(parseFloat(r.safe.ch4) < 1, "safe: " + r.safe.ch4);
  assert.equal(r.tripped, "tripped");
  assert.ok(r.face > 0.05, "face " + r.face);
  assert.ok(r.after > 2 * r.before + 3, "the gas is drawn: " + r.before.toFixed(2) + " -> " + r.after.toFixed(2) + " (soft sprites, summed opacity)");
  assert.match(r.out.mon, /tripped/);
  assert.ok(parseFloat(r.out.ch4) > 5, r.out.ch4);
  assert.equal(r.lit.kind, "ignite"); assert.equal(r.lit.source, "light");
  assert.match(r.story2, /^Ignition: a flame put to it, in [0-9.]+ % methane at the face/);
  const again = await page.evaluate(() => { window.__fig.lightIt(); return [window.__fig.events.slice(-1)[0].kind, document.querySelector("#shot").textContent]; });
  assert.deepEqual(again, ["burning", "Already burning."]);
  assert.deepEqual(errors, []);
  await page.close();
});

test("the cost of the gas: the fan off an hour, the haze down the belt road at 390 px; and settling the mine at load", async () => {
  const { page, errors } = await open("index.html", { width: 390, height: 844 });
  const r = await page.evaluate(async () => {
    const F = window.__fig; F.tour(false); F.set({ area: "haulage", snap: true, sw: { fan: 0 }, ff: 3600 });
    await window.__frames(8);
    const js = [];
    for (let i = 0; i < 12; i++) { await window.__frames(1); js.push(F.S.ms); F.S.ms = 0; }
    js.sort((a, b) => a - b);
    return { med: js[6], max: js[11], drawn: F.S.gasDrawn, settle: F.S.settleMs, tris: F.E.triCount };
  });
  assert.ok(r.drawn > 50, "haze drawn: " + r.drawn + " sprites");
  assert.ok(r.drawn <= 260, "and thinned to at most 260");
  assert.ok(r.med < 16, "page JS " + r.med.toFixed(1) + " ms median");
  console.log("# fan off 1 h, haulage at 390 px: " + r.drawn + " haze sprites, JS " + r.med.toFixed(1) + " ms median / " + r.max.toFixed(1) + " max, " + Math.round(r.tris) + " tris; settle at load " + r.settle.toFixed(0) + " ms");
  assert.deepEqual(errors, []);
  await page.close();
});

// (scenario A on its own, looped: it resets nothing while the mine is as Reset leaves it, so the shift runs on through the
// loops; then the same sim time again with the tour off, straight on from there, as the reference)
test("the tour's fast-forwards are honest: scenario A looped 12 times hoists within 15 % of the same shift untoured", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => {
    const F = window.__fig, SH = F.shift; window.__mk2skip = true;
    F.tour(true, ["A"]);
    const t0 = SH.S.t, w0 = SH.tonnes, cues = [];
    let lastArea = "";
    for (let i = 0; i < 12 * 35; i++) { await window.__frames(30, 1000 / 30); if (F.S.area !== lastArea) { lastArea = F.S.area; cues.push(lastArea + ":" + (F.S.cueFf || 0)); F.S.cueFf = 0; } }
    const tour = { simH: (SH.S.t - t0) / 3600, t: SH.tonnes - w0 };
    F.tour(false);
    const t1 = SH.S.t, w1 = SH.tonnes;
    F.ff(tour.simH * 3600);
    const ref = { simH: (SH.S.t - t1) / 3600, t: SH.tonnes - w1 };
    return { tour, ref, cues: cues.slice(0, 15).join(" "), lit: F.events.some((e) => e.kind === "ignite"), resets: F.tourLog.filter((o) => o.id === "A").length };
  });
  const rate = r.tour.t / r.tour.simH, ref = r.ref.t / r.ref.simH;
  console.log("# scenario A, 12 loops: " + r.tour.simH.toFixed(2) + " sim h, " + r.tour.t.toFixed(0) + " t, " + rate.toFixed(0) + " t/h; the same time untoured " + ref.toFixed(0) + " t/h (" + (100 * (rate / ref - 1)).toFixed(1) + " %); cues (area:ff s) " + r.cues);
  assert.ok(r.tour.simH > 0.3, "the loops cover " + r.tour.simH.toFixed(2) + " sim h");
  assert.ok(Math.abs(rate / ref - 1) <= 0.15, "touring " + rate.toFixed(0) + " t/h against " + ref.toFixed(0) + " t/h untoured");
  assert.ok(rate >= 29 && rate <= 238, "and inside the cited band");
  assert.ok(!r.lit, "nothing lit");
  assert.deepEqual(errors, []);
  await page.close();
});

test("the blast on the page: one ignition starts it, the shift stands while it runs, the debug overlay only when asked, it ends and the mine stays dead until Reset; never re-enters the tour", async () => {
  const { page, errors } = await open("index.html", { width: 1280, height: 900 });
  const r = await page.evaluate(async () => {
    const F = window.__fig, SH = F.shift; F.tour(true);
    const api = ["blastFF", "light"].every((k) => typeof F[k] === "function") && !!F.B;
    // gas in the heading (brattice down, 20 sim min), then lit by hand while the tour runs: the ignition looks at the face
    // from inside its event, and must not fast-forward the mine (the tour's cue) or the blast
    F.setSw("brattice", false); F.ff(1200);
    const cue0 = F.S.cueFf || 0, t0 = SH.S.t, face = F.V.ch4.reduce((a, v, i) => (v > F.V.ch4[a] ? i : a), 0);
    F.S.cueFf = 0; F.light(face);
    const started = { active: F.B.active, area: F.S.area, cue: F.S.cueFf || 0, stage: F.B.stage };
    window.__mk2skip = false;
    await window.__frames(30);
    const svg = document.querySelector('[data-part="scene"]').innerHTML;
    F.set({ overlay: true }); await window.__frames(1);
    const svg2 = document.querySelector('[data-part="scene"]').innerHTML; F.set({ overlay: false });
    const mid = { shiftT: SH.S.t - t0, blastT: F.B.t, overlay: svg.indexOf("cm-blast") >= 0, overlayAsked: svg2.indexOf("cm-blast") >= 0, again: (F.lightIt(), F.events.slice(-1)[0].kind) };
    const ch4Before = F.V.ch4[face];
    F.blastFF(90);
    const tEnd = SH.S.t; await window.__frames(30);
    const dead = { kind: (F.lightIt(), F.events.slice(-1)[0].kind), story: document.querySelector("#shot").textContent, shiftT: SH.S.t - tEnd, dead: F.S.dead };
    F.resetMine(); await window.__frames(2);
    const back = { dead: F.S.dead, shiftT: SH.S.t, moved: (await window.__frames(30), SH.S.t > 0.4) };
    return { api, cue0, started, mid, end: { active: F.B.active, lit: SH.lit, ch4: F.V.ch4[face], before: ch4Before, stage: F.B.stage }, dead, back };
  });
  assert.ok(r.api);
  assert.ok(r.started.active && r.started.area === "face" && r.started.cue === 0, JSON.stringify(r.started));
  assert.ok(Math.abs(r.mid.shiftT) < 1e-9, "the shift stood still: " + r.mid.shiftT);
  assert.ok(r.mid.blastT > 0.3, "the blast ran " + r.mid.blastT.toFixed(2) + " s in 30 frames");
  assert.ok(!r.mid.overlay, "the debug overlay is off by default");
  assert.ok(r.mid.overlayAsked, "and drawn when asked");
  assert.equal(r.mid.again, "burning");
  assert.ok(r.dead.dead && r.dead.kind === "dead" && /wrecked/.test(r.dead.story) && r.dead.shiftT === 0, "after the blast the mine stays dead: " + JSON.stringify(r.dead));
  assert.ok(!r.back.dead && r.back.moved, "Reset brings it back to life: " + JSON.stringify(r.back));
  assert.ok(!r.end.active && r.end.lit === null && r.end.stage === "out", JSON.stringify(r.end));
  assert.ok(r.end.ch4 < 0.01, "the methane burnt at the face: " + r.end.ch4);
  assert.deepEqual(errors, []);
  await page.close();
});

test("the seal on the page: 50 psi with its inerting lapsed, fan off an hour, full dust: it fails, says so, the old workings detonate; Reset restores it; the frame cost through the breach", async () => {
  const { page, errors } = await open("index.html", { width: 1280, height: 900 });
  const r = await page.evaluate(async () => {
    const F = window.__fig, seal = F.parts.breakables.find((b) => b.kind === "seal"); F.tour(false); F.set({ area: "sealed", snap: true, overlay: true });
    const before = document.querySelector("#seal-out").textContent;
    F.setSw("fan", 0); F.setSw("drainage", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.setSw("seal50", true); F.ff(3600);
    await window.__frames(1); // (the readouts refresh on a frame)
    const lapsed = document.querySelector("#seal-out").textContent;
    F.lightIt(); F.set({ chase: false });
    const said = new Set(), js = [], bl = [];
    let failedAt = -1;
    for (let i = 0; i < 150 && F.B.active; i++) {
      F.S.ms = 0; F.S.blastMs = 0; await window.__frames(1); js.push(F.S.ms); bl.push(F.S.blastMs);
      said.add(document.querySelector("#shot").textContent);
      if (failedAt < 0 && F.B.sealOpen[0]) failedAt = i;
    }
    const s = (a) => a.slice().sort((x, y) => x - y), n = js.length;
    const mid = { t: F.B.t, lag: F.B.lagged, open: F.B.sealOpen[0], broken: seal.broken, readout: document.querySelector("#seal-out").textContent, ddt: F.B.ddt && F.layout.cells[F.B.ddt.cell].area, svg: document.querySelector('[data-part="scene"]').innerHTML.indexOf("seal failed") >= 0 };
    F.blastFF(90);
    const end = { active: F.B.active, open: F.B.sealOpen[0], readout: document.querySelector("#seal-out").textContent, detOutside: F.layout.cells.some((c, i) => F.B.tDet[i] < Infinity && c.area !== "sealed") };
    document.querySelector("#reset").click();
    await window.__frames(2);
    const reset = { open: F.B.sealOpen[0], broken: seal.broken, seal50: F.SW.seal50, readout: document.querySelector("#seal-out").textContent };
    return { before, lapsed, said: [...said], failedAt, mid, end, reset, cost: { med: s(js)[n >> 1], p90: s(js)[Math.floor(n * 0.9)], max: s(js)[n - 1], bmed: s(bl)[n >> 1], bp90: s(bl)[Math.floor(n * 0.9)], n } };
  });
  assert.match(r.before, /Intact/); assert.match(r.before, /rated 827 kPa \(120 psi\)/);
  assert.match(r.lapsed, /rated 345 kPa \(50 psi\)/); assert.match(r.lapsed, /not kept inert/);
  assert.ok(r.mid.open && r.mid.broken && r.mid.ddt === "sealed" && r.mid.svg, JSON.stringify(r.mid));
  assert.match(r.mid.readout, /Failed at \d+ kPa across it/);
  assert.ok(r.said.some((t) => /seal on the old workings has failed/.test(t)), "the story line says the seal failed");
  assert.ok(r.said.some((t) => /Detonation in the old workings/.test(t) && /come back out/.test(t)), "and that the old workings detonated");
  assert.ok(!r.end.active && r.end.open && !r.end.detOutside, JSON.stringify(r.end));
  assert.ok(!r.reset.open && !r.reset.broken && r.reset.seal50 === false && /Intact/.test(r.reset.readout), JSON.stringify(r.reset));
  console.log("# the seal on the page: failed on frame " + r.failedAt + ", blast clock " + r.mid.t.toFixed(2) + " s after " + r.cost.n + " frames (behind by " + r.mid.lag.toFixed(2) + " s); page JS " + r.cost.med.toFixed(1) + " ms median / " + r.cost.p90.toFixed(1) + " p90 / " + r.cost.max.toFixed(1) + " max, the blast " + r.cost.bmed.toFixed(1) + " / " + r.cost.bp90.toFixed(1) + " ms (1280 px, old workings camera)");
  assert.deepEqual(errors, []);
  await page.close();
});

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test("the cost of a full-dust blast at " + viewport.width + " px: page JS per frame, the blast's share, logged", async () => {
    const { page, errors } = await open("index.html", viewport);
    const r = await page.evaluate(async () => {
      const F = window.__fig; F.tour(false); F.set({ area: "face", snap: true });
      F.setSw("brattice", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.ff(1200); F.lightIt(); F.set({ chase: false });
      const js = [], bl = [], tris = [];
      for (let i = 0; i < 90; i++) { F.S.ms = 0; F.S.blastMs = 0; await window.__frames(1); js.push(F.S.ms); bl.push(F.S.blastMs); tris.push(F.E.triCount); }
      const s = (a) => a.slice().sort((x, y) => x - y);
      return { med: s(js)[45], p90: s(js)[80], max: s(js)[89], bmed: s(bl)[45], bp90: s(bl)[80], bmax: s(bl)[89], t: F.B.t, lag: F.B.lagged, stage: F.B.stage, tris: Math.max(...tris) };
    });
    console.log("# full-dust blast at " + viewport.width + " px, first 1.5 s: page JS " + r.med.toFixed(1) + " ms median / " + r.p90.toFixed(1) + " p90 / " + r.max.toFixed(1) + " max; the blast " + r.bmed.toFixed(1) + " / " + r.bp90.toFixed(1) + " / " + r.bmax.toFixed(1) + " ms; blast clock " + r.t.toFixed(2) + " s (behind by " + r.lag.toFixed(2) + " s), " + r.stage + "; " + Math.round(r.tris) + " tris");
    assert.ok(r.t > 0.2, "the blast moves");
    assert.deepEqual(errors, []);
    await page.close();
  });
}

// the wreck on the page: fan off an hour, 50 psi seal lapsed, full dust (the demo's case), lit, the camera in the
// belt road; page JS per frame through the wreck, the triangles mid-blast; then Reset pressed mid-wreck puts everything back
// and the mine lights again
for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test("the wreck on the page at " + viewport.width + " px: things break, move and fly as the blast gets to them; the frame cost; Reset mid-wreck restores it all", async () => {
    const { page, errors } = await open("index.html", viewport);
    const r = await page.evaluate(async () => {
      const F = window.__fig, WK = F.WK, P = F.parts; F.tour(false); F.set({ area: "haulage", snap: true });
      const m0 = Object.fromEntries(P.items.map((it) => [it.id, it.m.slice()])), b0 = F.layout.cells.map((c, i) => F.layout.blockage(i));
      F.setSw("fan", 0); F.setSw("drainage", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.setSw("seal50", true); F.ff(3600);
      await window.__frames(1);
      const pre = Object.fromEntries(P.items.map((it) => [it.id, it.m.slice()])), preBlock = F.layout.cells.map((c, i) => F.layout.blockage(i));
      F.lightIt(); F.look("haulage"); F.set({ snap: true, chase: false });
      const js = [], bl = [], tris = [], objs = [];
      for (let i = 0; i < 150 && F.B.active; i++) { F.S.ms = 0; F.S.blastMs = 0; await window.__frames(1); js.push(F.S.ms); bl.push(F.S.blastMs); tris.push(F.E.triCount); objs.push(F.S.objs); }
      const s = (a) => a.slice().sort((x, y) => x - y), n = js.length;
      const mid = { t: F.B.t, lag: F.B.lagged, broken: P.breakables.filter((b) => b.broken).length, debris: WK.debris.length, events: WK.events.length, stopsVent: F.V.stopped().slice(0, 4).filter((v) => !v).length, nan: WK.debris.some((f) => !f.pos.every(Number.isFinite)) };
      // Reset in the middle of it all
      document.querySelector("#reset").click(); await window.__frames(2);
      const back = { active: F.B.active, broken: P.breakables.filter((b) => b.broken).length, debris: WK.debris.length, events: WK.events.length, doors: WK.doors.a.slice(), fan: WK.surf.fan, head: WK.surf.headframe,
        free: P.items.filter((it) => it.free).map((it) => it.id), stops: F.V.stopped().slice(0, 4).every((v) => v) };
      // Reset gives the machines back to the shift, so they go on with their duty cycle; they start from where the blast found them
      const moved = Object.keys(pre).filter((id) => pre[id].some((v, k) => Math.abs(v - m0[id][k]) > 1e-9));
      F.setSw("brattice", false); F.ff(1200); F.lightIt(); await window.__frames(5);
      const again = { active: F.B.active, t: F.B.t };
      return { n, mid, back, again, moved, cost: { med: s(js)[n >> 1], p90: s(js)[Math.floor(n * 0.9)], max: s(js)[n - 1], bmed: s(bl)[n >> 1], bp90: s(bl)[Math.floor(n * 0.9)], tris: Math.max(...tris), objs: Math.max(...objs) } };
    });
    assert.ok(r.mid.broken > 400 && r.mid.debris > 400 && r.mid.stopsVent === 4 && !r.mid.nan, JSON.stringify(r.mid));
    assert.ok(!r.back.active && r.back.broken === 0 && r.back.debris === 0 && r.back.events === 0 && r.back.doors.every((a) => a === 0) && !r.back.fan && !r.back.head && r.back.free.length === 0 && r.back.stops, JSON.stringify(r.back));
    assert.ok(r.again.active, "it lights again after the reset");
    console.log("# the wreck at " + viewport.width + " px (fan off, 50 psi lapsed, full dust, the belt road's camera, " + r.n + " frames): page JS " + r.cost.med.toFixed(1) + " ms median / " + r.cost.p90.toFixed(1) + " p90 / " + r.cost.max.toFixed(1) + " max; the blast with the wreck " + r.cost.bmed.toFixed(1) + " / " + r.cost.bp90.toFixed(1) + " ms; blast clock " + r.mid.t.toFixed(2) + " s (behind by " + r.mid.lag.toFixed(2) + " s); " + r.mid.broken + " things broken, " + r.mid.debris + " pieces; at most " + Math.round(r.cost.tris) + " triangles and " + r.cost.objs + " objects drawn");
    assert.deepEqual(errors, []);
    await page.close();
  });
}
