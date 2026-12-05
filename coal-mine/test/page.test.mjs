// The built page: both themes build, the page script is valid and LIVE-safe, and it loads in a real browser and draws.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, statSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve, extname } from "node:path";
import { buildPages, FIG, KIT } from "./build-pages.mjs";

const ROOT = resolve(FIG, "..");
const GROUPS = ["belt", "miner", "shuttle", "feeder", "drill", "stoppings", "brattice", "fanW", "fanF", "doors", "skip", "refuge"];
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
  }
  assert.match(readFileSync(join(FIG, "light.html"), "utf8"), /data-theme="light"/);
});

test("the page script passes node --check", () => {
  const dir = mkdtempSync(join(tmpdir(), "coal-"));
  for (const f of ["index.html", "light.html"]) {
    const p = join(dir, f + ".mjs");
    writeFileSync(p, scriptOf(readFileSync(join(FIG, f), "utf8")));
    execFileSync(process.execPath, ["--check", p]);
  }
});

test("the page's own script has no backtick, dollar-brace or backslash outside __DATA__", () => {
  const engine = readFileSync(join(KIT, "mk2", "engine.mjs"), "utf8").replace(/^export /gm, "");
  for (const f of ["index.html", "light.html"]) {
    const s = scriptOf(readFileSync(join(FIG, f), "utf8"));
    const d = s.indexOf("\nconst D = ");
    assert.ok(d > 0, "has the DATA line");
    assert.equal(s.slice(0, d).trim(), engine.trim(), "everything before DATA is the engine, unchanged");
    const own = s.slice(s.indexOf("\n", d + 1));
    assert.ok(own.length > 2000, "the figure's own code follows DATA");
    for (const [bad, what] of [["`", "backtick"], ["${", "dollar-brace"], [String.fromCharCode(92), "backslash"]]) {
      const i = own.indexOf(bad);
      assert.equal(i, -1, f + ": " + what + " at ..." + own.slice(Math.max(0, i - 60), i + 20));
    }
    assert.ok(own.includes("function buildNet("), "net.js is inlined");
  }
});

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
function serve() {
  return new Promise((ok) => {
    const srv = createServer((req, res) => {
      const p = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      try { const b = readFileSync(p.endsWith("/") ? p + "index.html" : p); res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }).end(b); }
      catch { res.writeHead(404).end(); }
    });
    srv.listen(0, "127.0.0.1", () => ok(srv));
  });
}

// ---- browser helpers: one Chrome (swiftshader) and one local server for all the browser tests ----
let browser = null, srv = null, base = "";
async function chrome() {
  if (browser) return;
  const { chromium } = createRequire("/home/claude/tools/node_modules/")("playwright");
  srv = await serve(); base = "http://127.0.0.1:" + srv.address().port;
  browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
}
test.after(async () => { if (browser) await browser.close(); if (srv) srv.close(); });
// open a page, collecting page errors, console errors and failed requests (a missing favicon aside)
async function open(f, width, height) {
  await chrome();
  const page = await browser.newPage({ viewport: { width, height } });
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errs.push(m.text()); });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith("/favicon.ico")) errs.push(r.status() + " " + r.url()); });
  await page.goto(base + "/coal-mine/" + f, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.E && window.__fig.E.triCount > 0, null, { timeout: 30000 });
  return { page, errs };
}
// wait until the camera has got where it is going
const settle = (page) => page.waitForFunction(() => {
  const E = window.__fig.E, v = E.view, g = E.goal, o = v.off || [0, 0, 0], q = g.off || [0, 0, 0];
  return Math.abs(v.zoom - g.zoom) < 0.005 && Math.abs(v.az - g.az) < 0.05 && Math.abs(v.el - g.el) < 0.05 && Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < 0.05;
}, null, { timeout: 180000, polling: 200 });
// put the view exactly on its goal and redraw, so two pictures of the same goal match pixel for pixel
const snap = async (page) => { await settle(page); await page.evaluate(() => { const E = window.__fig.E, v = E.view, g = E.goal; v.az = g.az; v.el = g.el; v.zoom = g.zoom; if (g.off) v.off = g.off.slice(); window.__fig.S.dirty = true; }); await drawn(page); };
// wait until a change to the scene has been drawn (tick draws on the next frame, the engine flushes after it)
const drawn = (page) => page.evaluate(() => new Promise((ok) => { const go = () => (window.__fig.S.dirty ? requestAnimationFrame(go) : requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 150)))); go(); }));
// the share of pixels that differ between two PNG screenshots
const pxDiff = (page, a, b) => page.evaluate(async ([a, b]) => {
  const px = async (s) => { const im = await createImageBitmap(await (await fetch("data:image/png;base64," + s)).blob()); const c = new OffscreenCanvas(im.width, im.height), g = c.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
  const A = await px(a), B = await px(b); let n = 0;
  for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 24) n++;
  return n / (A.length / 4);
}, [a.toString("base64"), b.toString("base64")]);
// a non-empty canvas: the stage with the canvas showing differs from the stage with it hidden
async function canvasShare(page) {
  const stage = page.locator(".mk-stage"), on = await stage.screenshot();
  await page.evaluate(() => { document.querySelector(".mk-gl").style.visibility = "hidden"; });
  const off = await stage.screenshot();
  await page.evaluate(() => { document.querySelector(".mk-gl").style.visibility = ""; });
  return pxDiff(page, on, off);
}
// where a world point lands on the page, in CSS pixels
const toPage = (page, p) => page.evaluate((p) => {
  const E = window.__fig.E, D = window.__fig.D, s = E.project(p), r = document.querySelector(".mk-stage").getBoundingClientRect(), k = Math.min(r.width / D.W, r.height / D.H);
  return [r.left + r.width / 2 + (s[0] - D.W / 2) * k, r.top + r.height / 2 + (s[1] - D.H / 2) * k];
}, p);
const camera = (page) => page.evaluate(() => { const F = window.__fig, E = F.E; return { look: F.S.look, zoom: E.view.zoom, gzoom: E.goal.zoom, az: E.view.az, el: E.view.el, off: (E.view.off || [0, 0, 0]).slice(), goff: (E.goal.off || [0, 0, 0]).slice(), sb: E.shadowBox, story: document.querySelector("#shot").textContent }; });
const near0 = (v, t, what) => assert.ok(Math.hypot(v[0], v[1], v[2]) < t, what + ": " + JSON.stringify(v));

test("loads in Chrome with no page errors and draws the mine", { timeout: 120000 }, async () => {
  for (const f of ["index.html", "light.html"]) {
    const { page, errs } = await open(f, 1280, 900);
    await page.waitForTimeout(800);
    const info = await page.evaluate((names) => {
      const F = window.__fig;
      return { ok: F.E.ok, tris: F.E.triCount, api: ["set", "reset", "marks"].every((k) => typeof F[k] === "function") && typeof F.S === "object",
        missing: names.filter((n) => !F.parts || !F.parts[n]), marks: Array.isArray(F.marks()) };
    }, GROUPS);
    assert.equal(info.ok, true, f + ": WebGL2 engine running");
    assert.ok(info.api && info.marks, f + ": __fig has S, set, reset, marks");
    assert.deepEqual(info.missing, [], f + ": named groups");
    assert.ok(info.tris < 60000, f + ": triangle budget, " + Math.round(info.tris) + " drawn");
    const share = await canvasShare(page);
    assert.ok(share > 0.05, f + ": the canvas draws something (" + (share * 100).toFixed(1) + "% of the stage)");
    assert.deepEqual(errs, [], f + ": page errors");
    await page.close();
  }
});

test("every look has its text", { timeout: 60000 }, async () => {
  const { page, errs } = await open("index.html", 900, 700);
  const t = await page.evaluate(() => { const D = window.__fig.D; return { looks: Object.keys(D.LOOKS), txt: D.TXT, buttons: Array.from(document.querySelectorAll("[data-look]")).map((b) => b.dataset.look) }; });
  for (const k of t.looks.concat(["start"])) assert.ok(typeof t.txt[k] === "string" && t.txt[k].length > 20, "text for " + k);
  assert.deepEqual(t.buttons.slice().sort(), t.looks.slice().sort(), "a Look at button for every look");
  assert.deepEqual(errs, []);
  await page.close();
});

test("zoom goes past the engine's 3.2, and home comes back to the whole section", { timeout: 400000 }, async () => {
  const { page, errs } = await open("index.html", 900, 700);
  for (let i = 0; i < 8; i++) await page.click('[data-mk="zin"]');
  await settle(page);
  let c = await camera(page);
  assert.ok(c.zoom > 3.2 && c.zoom < 6.5, "zoomed to " + c.zoom);
  await page.click('[data-look="pit"]'); await settle(page);
  await page.click('[data-mk="home"]'); await settle(page);
  c = await camera(page);
  assert.ok(Math.abs(c.zoom - 1) < 0.01, "home zoom " + c.zoom);
  near0(c.off, 0.05, "home pan"); near0(c.goff, 1e-9, "home pan goal");
  assert.equal(c.look, "section"); assert.equal(c.sb, null, "no tight shadow box at home");
  assert.deepEqual(errs, []);
  await page.close();
});

test("each Look at button moves the camera there; double click goes back, but not off a button", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 900, 700);
  const looks = await page.evaluate(() => window.__fig.D.LOOKS), txt = await page.evaluate(() => window.__fig.D.TXT);
  for (const name of ["faces", "pit", "surface"]) {
    const L = looks[name];
    await page.click('[data-look="' + name + '"]'); await settle(page);
    const c = await camera(page);
    assert.equal(c.look, name);
    assert.equal(await page.getAttribute('[data-look="' + name + '"]', "aria-pressed"), "true");
    assert.ok(Math.abs(c.zoom - L.zoom) < 0.01 && Math.abs(c.az - L.az) < 0.1 && Math.abs(c.el - L.el) < 0.1, name + " view " + JSON.stringify(c));
    assert.equal(c.story, txt[name]);
    assert.ok(Array.isArray(c.sb), name + ": tight shadow box");
    const mid = await page.evaluate((q) => window.__fig.E.project(q), L.q), D = await page.evaluate(() => [window.__fig.D.W, window.__fig.D.H]);
    assert.ok(Math.hypot(mid[0] - D[0] / 2, mid[1] - D[1] / 2) < 4, name + ": target in the middle, at " + mid);
  }
  // a double click on a tool button is the button's, not the stage's
  await page.dblclick('[data-mk="zin"]'); await settle(page);
  let c = await camera(page);
  assert.equal(c.look, "surface", "double click on + keeps the look"); assert.ok(Array.isArray(c.sb));
  const r = await page.locator(".mk-stage").boundingBox();
  await page.mouse.dblclick(r.x + r.width * 0.3, r.y + r.height * 0.55); await settle(page);
  c = await camera(page);
  assert.equal(c.look, "section"); assert.equal(c.sb, null, "shadow box cleared by double click");
  assert.ok(Math.abs(c.zoom - 1) < 0.01, "zoom " + c.zoom); near0(c.off, 0.05, "pan"); near0(c.goff, 1e-9, "pan goal");
  assert.equal(await page.getAttribute('[data-look="section"]', "aria-pressed"), "true");
  assert.deepEqual(errs, []);
  await page.close();
});

test("hiding or moving a named group changes what is drawn there, and reset puts it back", { timeout: 400000 }, async () => {
  const { page, errs } = await open("index.html", 900, 700);
  // the shift moves the machines every frame: hold it, at its start, so only this test moves the miner
  await page.evaluate(() => { window.__fig.pause(true); window.__fig.reset(); window.__fig.set({ look: "faces" }); }); await snap(page);
  const home = await page.evaluate(() => window.__fig.parts.miner.home);
  const c = await toPage(page, [home[0] - 5, home[1], 1]), clip = { x: c[0] - 80, y: c[1] - 60, width: 160, height: 120 };
  const shot = () => page.screenshot({ clip });
  const t0 = await page.evaluate(() => window.__fig.E.triCount), before = await shot();
  await page.evaluate(() => { window.__fig.parts.miner.hidden = true; window.__fig.S.dirty = true; }); await drawn(page);
  const hid = await shot(), t1 = await page.evaluate(() => window.__fig.E.triCount);
  assert.ok(t1 < t0, "fewer triangles with the miner hidden");
  assert.ok((await pxDiff(page, before, hid)) > 0.1, "hiding the miner changes its patch of the stage");
  await page.evaluate(() => { const F = window.__fig, h = F.parts.miner.home; F.parts.miner.hidden = false; F.parts.miner.m = F.mT(h[0] - 40, h[1], h[2]); F.S.dirty = true; }); await drawn(page);
  assert.ok((await pxDiff(page, before, await shot())) > 0.1, "moving the miner away changes its patch too");
  await page.evaluate(() => { window.__fig.reset(); window.__fig.set({ look: "faces" }); }); await snap(page);
  const m = await page.evaluate(() => window.__fig.parts.miner.m);
  assert.deepEqual(m.slice(9), home, "reset puts the miner home");
  const after = await shot(), back = await pxDiff(page, before, after);
  if (back >= 0.02 && process.env.GRAB_FAIL) { writeFileSync(process.env.GRAB_FAIL + "-before.png", before); writeFileSync(process.env.GRAB_FAIL + "-after.png", after); }
  assert.ok(back < 0.02, "and it is drawn where it was (" + (back * 100).toFixed(1) + "% differs)");
  assert.deepEqual(errs, []);
  await page.close();
});

test("loads at phone width (390 px) with its own home view, no errors, and draws", { timeout: 120000 }, async () => {
  const { page, errs } = await open("index.html", 390, 844);
  await page.waitForTimeout(800);
  const v = await page.evaluate(() => ({ az: window.__fig.E.view.az, want: 222, desk: window.__fig.D.P.azimuth, tris: window.__fig.E.triCount }));
  assert.ok(Math.abs(v.az - v.want) < 0.01, "phone projection in use");
  assert.ok(v.tris < 60000);
  const share = await canvasShare(page);
  assert.ok(share > 0.05, "draws " + (share * 100).toFixed(1) + "%");
  assert.deepEqual(errs, []);
  await page.close();
});

// ---- the shift on the page (Task 3) ----
const opsNow = (page) => page.evaluate(() => { const r = window.__fig.ops(); return { t: r.t, tonnes: r.tonnes, miner: r.miner.s, shuttle: r.shuttle.s, lumps: r.belt.parcels.length }; });

test("the shift runs on the page: an hour fast-forwarded brings coal up, the readout counts it, the machines sit where OPS says", { timeout: 120000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const info = await page.evaluate(() => {
    const F = window.__fig; F.pause(true); F.reset();
    const t0 = F.ops().tonnes, t1 = F.ff(3600), r = F.ops(), g = F.parts, sk = g.skip.items.skip, cw = g.skip.items.cw;
    return { t0, t1, minerX: g.miner.m[9], minerS: r.miner.s, shuttleX: g.shuttle.m[9], shuttleS: r.shuttle.s, skipZ: sk.m[11], skipWant: sk.home[2] + r.skip.h, cwZ: cw.m[11], cwWant: cw.home[2] - r.skip.h,
      drillX: g.drill.m[9], drillS: r.drill.s, read: document.querySelector("[data-readout]").textContent, stats: document.querySelector("#shift").textContent, emit: Array.isArray(r.emit) && Array.isArray(r.sources) };
  });
  assert.equal(info.t0, 0, "reset starts the count at nothing");
  assert.ok(info.t1 > 0, "tonnes out after an hour: " + info.t1);
  assert.equal(info.minerX, info.minerS); assert.equal(info.shuttleX, info.shuttleS);
  assert.ok(Math.abs(info.skipZ - info.skipWant) < 1e-9 && Math.abs(info.cwZ - info.cwWant) < 1e-9, "skip and counterweight where OPS has them");
  assert.ok(Math.abs(info.drillX - info.drillS) <= 0.3 + 1e-9, "drill rig at OPS's place (give or take its feed)");
  assert.ok(info.read.startsWith(info.t1 + " t out"), "readout: " + info.read);
  assert.match(info.stats, /^Miner /); assert.ok(info.emit);
  // ten hours: more than a thousand tonnes, written the Australian way
  const big = await page.evaluate(() => { window.__fig.ff(36000); return { t: window.__fig.ops().tonnes, read: document.querySelector("[data-readout]").textContent }; });
  assert.ok(big.t >= 1000, "ten hours: " + big.t);
  assert.ok(big.read.startsWith(new Intl.NumberFormat("en-AU").format(big.t) + " t out") && big.read.includes(","), "en-AU thousands: " + big.read);
  // reset brings the count and the machines home
  const back = await page.evaluate(() => { const F = window.__fig; F.reset(); return { t: F.ops().tonnes, x: F.parts.miner.m[9], home: F.parts.miner.home[0], read: document.querySelector("[data-readout]").textContent }; });
  assert.equal(back.t, 0); assert.equal(back.x, back.home); assert.ok(back.read.startsWith("0 t out"), back.read);
  assert.deepEqual(errs, []);
  await page.close();
});

test("the mine runs by itself in real time, and the time-speed button (and T) step it x1, x10, x100", { timeout: 120000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  // sim seconds per real second over a short wait
  const rate = async () => { const a = await page.evaluate(() => [window.__fig.ops().t, performance.now()]); await page.waitForTimeout(1500); const b = await page.evaluate(() => [window.__fig.ops().t, performance.now()]); return (b[0] - a[0]) / ((b[1] - a[1]) / 1000); };
  const a = await opsNow(page);
  const r1 = await rate();
  const b = await opsNow(page);
  assert.ok(b.t > a.t, "sim time runs on its own");
  assert.ok(b.miner !== a.miner || b.shuttle !== a.shuttle, "and the machines move");
  assert.equal(await page.textContent("#speed"), "x1time speed (T)");
  await page.click("#speed");
  assert.equal(await page.evaluate(() => window.__fig.speed()), 10);
  assert.match(await page.textContent("#speed"), /^x10/);
  const r10 = await rate();
  await page.click("#speed");
  assert.equal(await page.evaluate(() => window.__fig.speed()), 100);
  const r100 = await rate();
  console.log("# sim seconds per second: x1 " + r1.toFixed(2) + ", x10 " + r10.toFixed(2) + ", x100 " + r100.toFixed(2));
  // each frame advances at most 0.1 s of real time, so a slow software renderer (swiftshader here: frames of about half a second)
  // runs every speed slower than the wall clock by the same factor; the ratios between speeds are what the button sets
  assert.ok(r1 > 0.02 && r1 <= 1.05, "x1 runs at most real time: " + r1);
  assert.ok(r10 / r1 > 6 && r10 / r1 < 14, "x10 is about ten times x1: " + r10 / r1);
  assert.ok(r100 / r10 > 6 && r100 / r10 < 14, "x100 is about ten times x10: " + r100 / r10);
  assert.match(await page.textContent("[data-readout]"), /x100$/);
  await page.keyboard.press("t");
  assert.equal(await page.evaluate(() => window.__fig.speed()), 1, "T goes round to x1");
  await page.keyboard.press("T");
  assert.equal(await page.evaluate(() => window.__fig.speed()), 10);
  assert.ok((await page.evaluate(() => window.__fig.E.triCount)) < 60000, "under the triangle budget with coal on the belt");
  assert.deepEqual(errs, []);
  await page.close();
});

// ---- methane and the switches on the page (Task 5) ----
test("the switch panel: buttons, sliders and keys set the switches, the air is re-solved, the curtain and the bag follow", { timeout: 180000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await page.evaluate(() => window.__fig.pause(true));
  const st = () => page.evaluate(() => { const F = window.__fig, S = F.SW; return { fan: S.fan, brattice: S.brattice, monitor: S.monitor, drainage: S.drainage, dust: Array.from(S.dust), explosive: S.explosive, sandstone: S.sandstone, enclosure: S.enclosure, q: F.V.faceQ.miner, curtain: F.parts.brattice.items.curtain.hidden, bag: F.parts.miner.items.bag.hidden, pend: F.V.pend }; });
  let s = await st();
  assert.equal(s.brattice, true); assert.equal(s.curtain, false); assert.equal(s.bag, true); assert.ok(s.q > 5);
  assert.equal(await page.locator("[data-sw] [data-mk], [data-sw][data-mk], #pocket[data-mk]").count(), 0, "the page's own buttons do not use data-mk");
  await page.click('[data-sw="brattice"][data-v="false"]');
  s = await st(); assert.equal(s.brattice, false); assert.equal(s.curtain, true, "curtain down"); assert.ok(s.q < 0.5, "face air " + s.q);
  assert.equal(await page.getAttribute('[data-sw="brattice"][data-v="false"]', "aria-pressed"), "true");
  await page.keyboard.press("b"); s = await st(); assert.equal(s.brattice, true); assert.ok(s.q > 5);
  for (const want of ["covered", "bypassed", "ok"]) { await page.keyboard.press("m"); s = await st(); assert.equal(s.monitor, want); assert.equal(s.bag, want !== "covered", "bag on only when covered"); }
  await page.click('[data-sw="monitor"][data-v="covered"]'); s = await st(); assert.equal(s.monitor, "covered"); assert.equal(s.bag, false);
  await page.click('[data-sw="monitor"][data-v="ok"]');
  await page.keyboard.press("g"); s = await st(); assert.equal(s.drainage, false);
  await page.click('[data-sw="drainage"][data-v="true"]'); s = await st(); assert.equal(s.drainage, true);
  await page.keyboard.press("e"); s = await st(); assert.equal(s.explosive, "quarry");
  await page.click('[data-sw="explosive"][data-v="P5"]'); s = await st(); assert.equal(s.explosive, "P5");
  await page.keyboard.press("s"); await page.keyboard.press("d"); s = await st(); assert.equal(s.sandstone, true); assert.equal(s.enclosure, true);
  await page.click('[data-sw="sandstone"]'); s = await st(); assert.equal(s.sandstone, false);
  await page.keyboard.press("p"); s = await st(); assert.ok(s.pend >= 199, "a pocket is blowing: " + s.pend);
  await page.click("#pocket"); s = await st(); assert.ok(s.pend >= 399, "and another: " + s.pend);
  // the fan: F steps full, half, off; the slider sets any speed; each re-solves the air
  await page.keyboard.press("f"); s = await st(); assert.equal(s.fan, 0.5); assert.ok(Math.abs(s.q - 6.95) < 0.5, "half fan face air " + s.q);
  await page.keyboard.press("f"); s = await st(); assert.equal(s.fan, 0); assert.equal(s.q, 0); assert.equal(await page.textContent("#fan-out"), "off");
  await page.keyboard.press("f"); s = await st(); assert.equal(s.fan, 1);
  await page.locator("#fan").fill("30"); s = await st(); assert.equal(s.fan, 0.3); assert.equal(await page.textContent("#fan-out"), "30%");
  // stone dust: two sliders, each writing four 50 m stretches
  await page.locator("#dust-in").fill("50"); await page.locator("#dust-out").fill("95");
  s = await st(); assert.deepEqual(s.dust.map((d) => Math.round(d * 100)), [95, 95, 95, 95, 50, 50, 50, 50]);
  assert.equal(await page.textContent("#dust-in-out"), "50%");
  assert.equal(await page.locator(".slide .mark").count(), 2, "80% marked on both dust sliders");
  const help = await page.getAttribute(".mk-stage", "aria-label");
  for (const k of ["F the fan", "B the brattice", "M the methane monitor", "G gas drainage", "E the explosive", "P hits a gas pocket", "S cuts into sandstone", "D damages"]) assert.ok(help.includes(k), "keys help: " + k);
  assert.deepEqual(errs, []);
  await page.close();
});

test("the gas on the page: it builds at the faces with the brattice down, is drawn as a tint, and the card says what the sensor reads", { timeout: 180000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const card = () => page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll("#card div")).map((d) => [d.querySelector("dt").textContent, d.querySelector("dd").textContent])));
  let info = await page.evaluate(() => { const F = window.__fig; F.pause(true); F.reset(); F.set({ look: "faces" }); return { total: F.V.total() }; });
  assert.equal(info.total, 0, "reset clears the gas");
  let c = await card();
  assert.deepEqual(Object.keys(c), ["Tonnes out", "Methane at the miner", "Monitor reads", "Air at the miner face", "Fan", "Gertie"]);
  assert.match(c["Air at the miner face"], /^1[0-9]\.[0-9] m³\/s$/); assert.equal(c.Fan, "100%");
  info = await page.evaluate(() => { const F = window.__fig; F.setSw("brattice", false); F.ff(1500); const r = F.ops(); return { miner: F.V.ch4[r.miner.cell], sensor: F.sensor(), state: r.miner.state }; });
  assert.ok(info.miner > 0.05, "face over 5%: " + info.miner); assert.equal(info.sensor, info.miner); assert.equal(info.state, "gas");
  await drawn(page);
  const gassy = await page.evaluate(() => window.__fig.E.triCount);
  await page.evaluate(() => window.__fig.showGas(false)); await drawn(page);
  const none = await page.evaluate(() => window.__fig.E.triCount);
  assert.ok(gassy > none, "the gas is drawn: " + none + " triangles without it, " + gassy + " with");
  await page.evaluate(() => window.__fig.showGas(true));
  c = await card();
  assert.match(c["Methane at the miner"], /^[0-9.]+%$/); assert.ok(parseFloat(c["Methane at the miner"]) > 5);
  assert.match(c["Monitor reads"], /working, miner stopped$/);
  assert.match(c["Air at the miner face"], /^0\.2 m³\/s$/);
  // covered: the sensor reads fresh air while the real methane stays
  await page.evaluate(() => window.__fig.setSw("monitor", "covered")); c = await card();
  assert.match(c["Monitor reads"], /^0\.00% · sensor covered/); assert.ok(parseFloat(c["Methane at the miner"]) > 5);
  // the bands: lean, burnable and too rich are three different tints, nothing under 0.5%
  const lv = await page.evaluate(() => [0.004, 0.006, 0.03, 0.05, 0.16, 0.18, 0.6].map((v) => window.__fig.gasLevel(v)));
  assert.equal(lv[0], -1); assert.ok(lv[1] >= 0 && lv[2] < lv[3] && lv[4] < lv[5]);
  assert.ok((await page.evaluate(() => window.__fig.E.triCount)) < 60000, "triangle budget with gas drawn");
  assert.deepEqual(errs, []);
  await page.close();
});

// ---- burning on the page (Task 7): ignition sources start the explosion solver; Task 8 draws it properly ----
test("Light it: nothing burns in fresh air; in gas at the face it starts the explosion, holds the shift, tints the flame red; reset puts it all back", { timeout: 300000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await page.evaluate(() => { const F = window.__fig; F.pause(true); F.reset(); });
  assert.match(await page.textContent("#light"), /^Light it/);
  await page.click("#light");
  let s = await page.evaluate(() => ({ blast: window.__fig.S.blast, active: window.__fig.B.active, story: document.querySelector("#shot").textContent }));
  assert.equal(s.blast, false, "fresh air does not burn"); assert.equal(s.active, false); assert.match(s.story, /nothing/i);
  // the brattice down for 25 minutes: the miner face fills with gas in range
  s = await page.evaluate(() => { const F = window.__fig; F.setSw("brattice", false); F.ff(1500); return { x: F.V.ch4[F.lightCell()], t: F.ops().t }; });
  assert.ok(s.x > 0.044 && s.x < 0.17, "gas at the face in range: " + s.x);
  const t0 = s.t;
  await page.keyboard.press("l");
  s = await page.evaluate(() => ({ blast: window.__fig.S.blast, kind: window.__fig.S.blastKind, active: window.__fig.B.active }));
  assert.equal(s.blast, true); assert.equal(s.kind, "manual"); assert.equal(s.active, true);
  // let it run: the solver steps in sim time, the shift and the gas are held (slow motion off, O, so it runs at x1)
  await page.keyboard.press("o");
  assert.equal(await page.evaluate(() => window.__fig.blast().slow), false, "O switches the slow motion off");
  await page.evaluate(() => window.__fig.pause(false));
  await page.waitForFunction(() => window.__fig.B.t > 1.5 && window.__fig.B.flame.some((f) => f), null, { timeout: 200000, polling: 100 });
  await page.evaluate(() => window.__fig.pause(true)); await drawn(page);
  s = await page.evaluate(() => ({ t: window.__fig.ops().t, burning: window.__fig.B.flame.reduce((a, b) => a + b, 0), red: window.__fig.flameDrawn(), tris: window.__fig.E.triCount, read: document.querySelector("[data-readout]").textContent, floors: window.__fig.B.floors }));
  assert.equal(s.t, t0, "the shift is held while it burns");
  assert.equal(s.floors, 0, "no floor hits");
  // lighting again while it burns says what happened: the burnt-out face has nothing left; fresh air never had anything
  const again = await page.evaluate(() => { const F = window.__fig; F.light(F.lightCell()); const a = document.querySelector("#shot").textContent; F.light(0); return [a, document.querySelector("#shot").textContent]; });
  assert.ok(again[0].length > 0 && again[1].length > 0, "story lines: " + JSON.stringify(again));
  assert.match(again[1], /nothing/i);
  assert.ok(s.burning > 0 && s.red > 0, "burning cells drawn red: " + s.burning + " burning, " + s.red + " red runs");
  assert.ok(s.tris < 60000); assert.match(s.read, /flame/i);
  // reset: the mine, the gas and the solver come back
  s = await page.evaluate(() => { const F = window.__fig; F.reset(); return { blast: F.S.blast, active: F.B.active, t: F.ops().t, gas: F.V.total(), flame: F.B.flame.reduce((a, b) => a + b, 0) }; });
  assert.deepEqual(s, { blast: false, active: false, t: 0, gas: 0, flame: 0 });
  await page.keyboard.press("o");
  assert.equal(await page.evaluate(() => window.__fig.blast().slowOn), true, "O switches it back on");
  assert.deepEqual(errs, []);
  await page.close();
});

test("an ignition source from the shift (the damaged enclosure in gas, monitor bypassed) starts the explosion by itself", { timeout: 300000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const s = await page.evaluate(() => { const F = window.__fig; F.pause(true); F.reset(); F.setSw("brattice", false); F.setSw("monitor", "bypassed"); F.setSw("enclosure", true); F.ff(3000); return { blast: F.S.blast, kind: F.S.blastKind, active: F.B.active, ignT: F.B.ignT, cell: F.B.origin, miner: F.ops().miner.cell }; });
  assert.equal(s.blast, true); assert.equal(s.kind, "enclosure"); assert.equal(s.active, true); assert.equal(s.cell, s.miner, "lit at the miner");
  await page.evaluate(() => { const F = window.__fig; F.setSw("brattice", true); F.setSw("monitor", "ok"); F.setSw("enclosure", false); F.reset(); });
  assert.deepEqual(errs, []);
  await page.close();
});

test("the gas and the shift run in 1 s chunks (x100 matches x1); keys work after a slider; the monitor says it is our setting", { timeout: 200000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const same = await page.evaluate(() => {
    const F = window.__fig, snap = () => ({ t: F.ops().t, cut: F.ops().cut, gas: Array.from(F.V.ch4) });
    F.pause(true); F.reset(); F.setSw("drainage", false); F.advance(30); const a = snap();
    F.reset(); for (let i = 0; i < 30; i++) F.advance(1); const b = snap();
    F.setSw("drainage", true); F.reset();
    return JSON.stringify(a) === JSON.stringify(b);
  });
  assert.equal(same, true, "30 s in one go equals thirty 1 s steps");
  assert.match(await page.textContent('[data-sw="monitor"][data-v="ok"]'), /trips at 1\.25%, our setting/);
  await page.locator("#dust-in").focus();
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.evaluate(() => Math.round(window.__fig.SW.dust[4] * 100)), 80, "the arrow key still moves the slider");
  await page.keyboard.press("b");
  assert.equal(await page.evaluate(() => window.__fig.SW.brattice), false, "B works with the slider focused");
  await page.keyboard.press("b");
  assert.deepEqual(errs, []);
  await page.close();
});

test("a quarry shot throws up the dust at the blast face: with no methane it lights the dust where the stone dust is under 80%, not at 85%", { timeout: 200000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const shot = (inbye) => page.evaluate((inbye) => {
    const F = window.__fig; F.pause(true); F.reset(); F.setSw("dustIn", inbye); F.setSw("explosive", "quarry");
    F.ff(905);                                        // the first shot fires at 900 s; the drill face's gas is about 0.25%
    window.__mk2skip = true; F.draw(); window.__mk2skip = false;
    const r = { blast: F.S.blast, kind: F.S.blastKind, shots: F.ops().blasts, floors: F.B.floors, lifted: Math.max.apply(null, Array.from(F.B.lifted)), drawn: F.drawnB() };
    F.setSw("explosive", "P5"); F.setSw("dustIn", 0.85); F.reset();
    return r;
  }, inbye);
  const lean = await shot(0.5), dusted = await shot(0.85);
  assert.equal(lean.shots, 1); assert.equal(lean.blast, true); assert.equal(lean.kind, "shot"); assert.equal(lean.floors, 0);
  assert.equal(dusted.shots, 1); assert.equal(dusted.blast, false, "85% stone dust: the shot's dust does not burn");
  assert.ok(dusted.lifted > 0.01, "the shot left lifted dust in B: " + dusted.lifted);
  assert.deepEqual(dusted.drawn, { flame: 0, vis: 0, rings: 0, sprites: 0 }, "but nothing of B is drawn while S.blast is false");
  assert.deepEqual(errs, []);
  await page.close();
});

// ---- the explosion on screen (Task 8)
const flameAt0 = (page) => page.evaluate(() => { const F = window.__fig; F.pause(true); F.reset(); F.setSw("brattice", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.ff(1500); });
const undust = (page) => page.evaluate(() => { const F = window.__fig; F.setSw("brattice", true); F.setSw("dustOut", 0.85); F.setSw("dustIn", 0.85); F.reset(); });

test("the explosion on screen: Light it starts it in slow motion with the camera on the flame; a full dust run draws flame, hot gas, dust, the pressure front and the collar columns, releases the slow motion by its rule and pulls back", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await flameAt0(page);
  await page.click("#light");
  let s = await page.evaluate(() => { const F = window.__fig; return { blast: F.S.blast, b: F.blast(), read: document.querySelector("[data-readout]").textContent, look: F.S.look, zoom: F.E.goal.zoom }; });
  assert.equal(s.blast, true, "Light it sets S.blast");
  assert.equal(s.b.slow, true, "slow motion engages when it lights"); assert.equal(s.b.chase, true, "the chase camera starts");
  assert.equal(s.b.stage, "start"); assert.match(s.read, /1\/2\b/, "1/2 while the flame creeps"); assert.ok(s.zoom >= 8, "the chase zooms in: " + s.zoom);
  // within 50 ms of explosion time something is burning, and it is drawn as flame
  s = await page.evaluate(() => { const F = window.__fig; F.blastFF(0.05, 0.005); F.draw(); return { t: F.B.t, flames: F.B.flame.reduce((a, b) => a + b, 0), d: F.drawnB() }; });
  assert.ok(s.flames > 0 && s.t <= 0.0501, "flame within 50 ms: " + JSON.stringify(s));
  assert.ok(s.d.flame > 0 && s.d.sprites > 0, "flame drawn: " + JSON.stringify(s.d));
  // the full run, 12.5 s of explosion time in 20 ms steps, the drawing skipped except for a frame every 2 s: the chase stays
  // on the flame; slow motion goes from 1/2 to 1/20 when the front first runs over 5 m/s, and lets go the step nothing has
  // burnt for 1.5 s, or at 8 s
  const r = await page.evaluate(() => {
    const F = window.__fig, B = F.B, NET = F.NET, o = { far: 0, n: 0, held: 0, notBurning: 0, xs: [], release: null, wrong: [], pulled: null, fast: null, stageWrong: 0, rings: 0, vis: 0, collar: 0, spr: 0, draws: 0, ms: 0 };
    for (let i = 0; i < 625; i++) {
      const before = F.blast();
      F.blastFF(0.02, 0.02);
      const b = F.blast(), rule = b.noFlame >= 1.5 || b.since >= 8, fr = B.flameFront();
      if (before.stage === "start" && b.stage === "slow" && o.fast === null) o.fast = { since: b.since, speed: fr ? fr.speed : null };
      if (b.stage === "start" && fr && fr.speed > 5) o.stageWrong++;
      if (before.slow && b.slow === rule) o.wrong.push({ since: b.since, slow: b.slow, flames: b.flames, uMax: b.uMax });
      if (before.slow && !b.slow) o.release = { since: b.since, flames: b.flames, uMax: b.uMax };
      if (b.phase === "pull" && o.pulled === null) o.pulled = { since: b.since, look: F.S.look, zoom: F.E.goal.zoom };
      // while it chases, the camera follows a burning cell (the front, or the leading edge of the branch it is on) and looks
      // at most a few metres ahead of it (over a collar it looks out over the top, so there only across); it may hold for a
      // moment where a flame lights again far behind the front
      // (once she walks out of the refuge chamber the camera goes to Gertie: phase "gertie", not the flame chase)
      if (b.chase && b.phase === "flame" && B.reach > 10) {
        if (b.held) o.held++;
        else {
          const p = NET.pos(b.cell), z = p[2] < 5 ? 1.2 : p[2], top = b.q[2] > 200;
          const d = top ? Math.hypot(p[0] - b.q[0], p[1] - b.q[1]) : Math.hypot(p[0] - b.q[0], p[1] - b.q[1], z - b.q[2]);
          if (!B.flame[b.cell]) o.notBurning++;
          o.far = Math.max(o.far, d); o.n++; if (i % 10 === 0) o.xs.push(Math.round(b.q[0]));
        }
      }
      o.collar = Math.max(o.collar, b.collars[0], b.collars[1]);
      if (i % 25 === 0) { window.__mk2skip = i % 100 !== 0; const t0 = performance.now(); F.draw(); o.ms = Math.max(o.ms, performance.now() - t0); window.__mk2skip = false; const d = F.drawnB(); o.rings = Math.max(o.rings, d.rings); o.vis = Math.max(o.vis, d.vis); o.spr = Math.max(o.spr, d.sprites); o.draws++; }
    }
    o.end = F.blast(); o.floors = B.floors; o.reach = B.reach;
    return o;
  });
  assert.equal(r.floors, 0);
  assert.ok(r.reach > 400, "the dust carries the flame through the mine: " + r.reach);
  assert.ok(r.n > 50 && r.far < 8 && r.notBurning === 0, "the chase follows a burning cell and looks at most 8 m from it: " + r.far.toFixed(1) + " m over " + r.n + " steps, " + r.notBurning + " not burning");
  assert.ok(r.held <= 25, "it holds for at most half a second of explosion time: " + r.held + " steps");
  assert.ok(r.xs[0] > r.xs[r.xs.length - 1] + 100, "and goes outbye with it: " + r.xs.join(" "));
  assert.ok(r.pulled && r.pulled.look === "section" && r.pulled.zoom === 1, "when the flame stops it pulls back to the section: " + JSON.stringify(r.pulled));
  assert.ok(r.release, "slow motion released: " + JSON.stringify(r.end));
  assert.deepEqual(r.wrong, [], "slow motion holds while its rule does not, and lets go the step it does");
  assert.ok(r.release.since <= 8.02, "within 8 s (the step that passes it): " + JSON.stringify(r.release));
  assert.ok(r.fast && r.fast.speed > 5 && r.fast.since < 2 && r.stageWrong === 0, "1/2 until the front runs over 5 m/s, then 1/20: " + JSON.stringify(r.fast));
  assert.equal(r.end.slow, false); assert.ok(r.end.slowDone);
  assert.ok(r.rings > 0 && r.vis > 0 && r.spr > 0, "pressure rings, volumes and sprites drawn: " + JSON.stringify(r));
  assert.ok(r.collar > 100, "wind out of a collar over 100 m/s makes a column: " + r.collar);
  assert.match(await page.textContent("[data-readout]"), /kPa/);
  // reset in the middle of an explosion, in slow motion with the chase on, gives a clean mine: nothing of B is drawn, the
  // camera is the person's
  await page.evaluate(() => { const F = window.__fig; F.reset(); F.ff(1500); });
  await page.click("#light");
  s = await page.evaluate(() => { const F = window.__fig; F.blastFF(2.0); window.__mk2skip = true; F.draw(); window.__mk2skip = false; return { b: F.blast(), d: F.drawnB(), flames: F.B.flame.reduce((a, b) => a + b, 0) }; });
  assert.ok(s.b.slow && s.b.stage === "slow" && s.b.chase && s.flames > 0 && s.d.sprites > 0, "mid-explosion, slow and chasing: " + JSON.stringify(s));
  s = await page.evaluate(() => { const F = window.__fig; F.reset(); window.__mk2skip = true; F.draw(); window.__mk2skip = false; return { blast: F.S.blast, b: F.blast(), d: F.drawnB(), look: F.S.look, flames: F.B.flame.reduce((a, b) => a + b, 0), active: F.B.active, read: document.querySelector("[data-readout]").textContent }; });
  assert.equal(s.blast, false); assert.equal(s.b.slow, false); assert.equal(s.b.chase, false); assert.equal(s.flames, 0); assert.equal(s.active, false); assert.equal(s.look, "section");
  assert.deepEqual(s.d, { flame: 0, vis: 0, rings: 0, sprites: 0 });
  assert.doesNotMatch(s.read, /kPa/, "the readout is the shift's again");
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});

test("the camera is the person's: a drag or a zoom stops the chase, the next explosion starts it again; slow motion has a button and a key", { timeout: 300000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await flameAt0(page);
  await page.click("#light");
  await page.evaluate(() => window.__fig.blastFF(1.4));
  let b = await page.evaluate(() => window.__fig.blast());
  assert.equal(b.chase, true);
  // a drag on the stage
  await page.locator(".mk-stage").scrollIntoViewIfNeeded();          // the Light it button is below the stage
  const box = await page.locator(".mk-stage").boundingBox();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, { steps: 4 }); await page.mouse.up();
  const q0 = b.q;
  b = await page.evaluate(() => { const F = window.__fig; F.blastFF(0.5); return F.blast(); });
  assert.equal(b.chase, false, "a drag stops the chase");
  assert.equal(b.phase, "");
  // the next explosion chases again; the zoom button stops it
  await page.evaluate(() => { const F = window.__fig; F.reset(); F.ff(1500); F.light(); F.blastFF(1.2); });
  assert.equal((await page.evaluate(() => window.__fig.blast())).chase, true, "a new explosion chases again");
  await page.click('[data-mk="zout"]');
  assert.equal((await page.evaluate(() => window.__fig.blast())).chase, false, "zoom stops the chase");
  // __fig.look and __fig.set hand the camera back too, and the pull back does not take it again
  for (const how of ["look", "set"]) {
    const r = await page.evaluate((how) => { const F = window.__fig; F.reset(); F.ff(1500); F.light(); F.blastFF(1.4); const a = F.blast().chase;
      if (how === "look") F.look("faces", true); else F.set({ at: [200, 0, 1], zoom: 4 });
      const b = F.blast().chase; F.blastFF(5); return { a, b, after: F.blast().chase, look: F.S.look, zoom: F.E.goal.zoom }; }, how);
    assert.equal(r.a, true); assert.equal(r.b, false, how + " stops the chase");
    assert.equal(r.after, false); assert.equal(r.look, how === "look" ? "faces" : "chase", how + ": no pull back afterwards: " + JSON.stringify(r));
    if (how === "set") assert.equal(r.zoom, 4);
  }
  await page.evaluate(() => { const F = window.__fig; F.reset(); F.ff(1500); F.light(); F.blastFF(1.2); });
  // the slow motion button and O
  assert.equal(await page.getAttribute("#slow", "aria-pressed"), "true");
  await page.click("#slow");
  b = await page.evaluate(() => window.__fig.blast());
  assert.equal(b.slowOn, false); assert.equal(b.slow, false, "off at once while it runs");
  assert.equal(await page.getAttribute("#slow", "aria-pressed"), "false");
  await page.keyboard.press("o");
  b = await page.evaluate(() => window.__fig.blast());
  assert.equal(b.slowOn, true); assert.equal(b.slow, true, "and back on");
  assert.ok(q0.every(Number.isFinite));
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});

test("slow motion on the page's own clock: real frames step the explosion at 1/2 while the flame creeps, then 1/20, then the time speed", { timeout: 300000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  // the page's clocks (performance.now, requestAnimationFrame, timers) are Playwright's fake clock from here, so every frame is
  // exactly 16 ms of wall time and the ratios below are exact however busy this machine is (a real frame over 100 ms is
  // counted as 100 ms by shift(), which made wall-clock ratios flaky). The look-ahead's few-ms slices see no time pass, so
  // under the fake clock it runs to its answer within a frame.
  await page.clock.install();
  // the camera is put on the section and held still, and drawing is skipped
  const still = async () => { await page.evaluate(() => { const F = window.__fig, E = F.E; F.set({ look: "section" }); const v = E.view, g = E.goal; v.az = g.az; v.el = g.el; v.zoom = g.zoom; v.off = (g.off || [0, 0, 0]).slice(); }); await page.clock.runFor(300); };
  await page.evaluate(() => { const F = window.__fig; F.pause(true); F.reset(); F.setSw("brattice", false); F.ff(1500); window.__mk2skip = true; F.light(); });
  await still();
  // run frames for ms of (fake) wall time and compare the explosion's clock with the wall clock
  const span = async (ms) => {
    const a = await page.evaluate(() => { const F = window.__fig, b0 = F.blast(); window.__span = { b0, t0: F.B.t, w0: performance.now() }; F.pause(false); return true; });
    await page.clock.runFor(ms);
    return page.evaluate(() => { const F = window.__fig, s = window.__span; F.pause(true); const b = F.blast(); return { dt: F.B.t - s.t0, wall: (performance.now() - s.w0) / 1000, stage: b.stage, slow: b.slow, w: b.wall, s: b.sim, w0: s.b0.wall, s0: s.b0.sim }; });
  };
  const a = await span(1000);
  assert.equal(a.stage, "start", "still creeping after a second at 1/2: " + JSON.stringify(a));
  const ra = a.s.start / a.w.start;
  assert.ok(Math.abs(ra - 0.5) < 1e-6, "frames step it at 1/2: " + ra);
  // the first frame after pause(false) only starts the frame clock, so the explosion moved half of one frame less than the span
  assert.ok(Math.abs(a.dt / a.wall - 0.5) < 0.02, "half of real time passed in the explosion: " + (a.dt / a.wall).toFixed(4));
  // let it reach the running flame quickly, then run frames at 1/20
  await page.evaluate(() => { const F = window.__fig; while (F.blast().stage === "start") F.blastFF(0.02); });
  await still();
  const b = await span(2000);
  assert.equal(b.stage, "slow");
  const rb = (b.s.slow - b.s0.slow) / (b.w.slow - b.w0.slow);
  assert.ok(Math.abs(rb - 0.05) < 1e-6, "frames step it at 1/20: " + rb);
  assert.ok(Math.abs(b.dt / b.wall - 0.05) < 0.002, "1/20 of real time passed in the explosion: " + (b.dt / b.wall).toFixed(4));
  // after the rule lets go, frames step it at the time speed (x1, at most 0.1 s a frame)
  // (and after Gertie's look-ahead has answered: until it does, the explosion can be held behind it at every rate, Task 10)
  await page.evaluate(() => { const F = window.__fig; while (F.blast().slow || F.gertie().pending) F.blastFF(0.05); });
  await still();
  const c = await span(1000);
  assert.equal(c.slow, false);
  const rc = (c.s.normal - c.s0.normal) / (c.w.normal - c.w0.normal);
  assert.ok(Math.abs(rc - 1) < 1e-6, "x1 after: " + rc);
  assert.ok(Math.abs(c.dt / c.wall - 1) < 0.03, "real time: " + (c.dt / c.wall).toFixed(4));
  console.log("  explosion time over wall time: " + [a, b, c].map((x) => (x.dt / x.wall).toFixed(4)).join(", "));
  await page.evaluate(() => { window.__mk2skip = false; const F = window.__fig; F.setSw("brattice", true); F.reset(); });
  assert.deepEqual(errs, []);
  await page.close();
});

// ---- what breaks (Task 9)
const groupState = (page) => page.evaluate(() => {
  const G = window.__fig.parts, r = (m) => (m ? m.map((v) => Math.round(v * 1e4) / 1e4) : null), out = {};
  for (const n in G) { const g = G[n]; out[n] = { m: r(g.m), hidden: g.hidden, items: {} }; for (const k in g.items) out[n].items[k] = { m: r(g.items[k].m), hidden: g.items[k].hidden }; }
  return out;
});
test("what breaks on the page: a full dust run blows out the stoppings, throws the belt, flings the lid and draws the pieces as they fly; reset puts every group back", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  // the switches stay as they are set through a reset (here the curtain down), so the state to come back to is taken with them
  await page.evaluate(() => { const F = window.__fig; F.pause(true); F.setSw("brattice", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.reset(); });
  const before = await groupState(page);
  await flameAt0(page);
  await page.click("#light");
  const r = await page.evaluate(() => {
    const F = window.__fig, DM = F.DM, o = { ev: 0, fly: 0, drawMs: 0, draws: 0, bodies: 0 };
    for (let i = 0; i < 400; i++) {
      F.blastFF(0.02, 0.02);
      if (i % 50 === 25) { const t0 = performance.now(); F.draw(); o.drawMs = Math.max(o.drawMs, performance.now() - t0); o.draws++; o.fly = Math.max(o.fly, F.debrisDrawn()); }
    }
    const G = F.parts, st = G.stoppings.items, bi = G.belt.items;
    o.events = DM.events.map((e) => e.kind);
    o.stopHidden = Object.keys(st).filter((k) => st[k].hidden).length;
    o.beltHidden = Object.keys(bi).filter((k) => k[0] === "f" && bi[k].hidden).length;
    o.sections = DM.L.belt.sections.length;
    o.shut = Array.from(F.B.U.stopShut).reduce((a, b) => a + b, 0);
    o.lid = DM.lid.a; o.doorsM = G.doors.m.slice(); o.fanHidden = G.fanF.items.fan.hidden;
    o.bodies = DM.bodies.length; o.dm = F.dmMs(); o.card = document.querySelector("#card").textContent;
    return o;
  });
  console.log("  full dust run on the page: " + r.bodies + " pieces (" + r.fly + " drawn), DM.update worst " + r.dm.max.toFixed(2) + " ms a 20 ms step, a frame's draw at most " + r.drawMs.toFixed(1) + " ms; " + r.stopHidden + " stoppings out, " + r.beltHidden + "/" + r.sections + " belt sections thrown, lid " + (r.lid * 180 / Math.PI).toFixed(0) + " deg");
  assert.equal(r.stopHidden, 3, "the three stoppings blown out");
  assert.equal(r.shut, 0, "and open in the solver");
  assert.ok(r.beltHidden > 0.8 * r.sections, "the belt thrown: " + r.beltHidden);
  assert.ok(r.lid > Math.PI / 2 && Math.abs(r.doorsM[0] - 1) > 0.5, "the lid flung open and drawn so: " + r.lid);
  assert.equal(r.fanHidden, true, "the fan blown off");
  assert.ok(r.bodies > 100 && r.fly === r.bodies, "every piece drawn: " + r.fly + " of " + r.bodies);
  assert.match(r.card, /3 of 3 stoppings/);
  assert.ok(r.dm.max < 20, "DM.update stays cheap: " + r.dm.max);
  // the pieces are on screen: hiding them changes the picture of the mine
  await page.evaluate(() => window.__fig.set({ look: "section" })); await snap(page);
  const on = await page.locator(".mk-stage").screenshot();
  await page.evaluate(() => { window.__fig.DM.bodies.forEach((b) => { b.hold = b.p.slice(); b.p[2] -= 1000; }); window.__fig.S.dirty = true; }); await drawn(page);
  const off = await page.locator(".mk-stage").screenshot();
  await page.evaluate(() => { window.__fig.DM.bodies.forEach((b) => { b.p = b.hold; }); });
  const d = await pxDiff(page, on, off);
  assert.ok(d > 0.002, "the pieces show: " + d);
  // reset: every group and item back as it was before the shift ran, nothing of the wreck left
  await page.evaluate(() => window.__fig.reset());
  const after = await groupState(page);
  assert.deepEqual(after, before, "every group and item back");
  const z = await page.evaluate(() => { const F = window.__fig; window.__mk2skip = true; F.draw(); window.__mk2skip = false; return { bodies: F.DM.bodies.length, drawn: F.debrisDrawn(), gone: F.DM.items.filter((i) => i.gone).length, shut: Array.from(F.B.U.stopShut).reduce((a, b) => a + b, 0) }; });
  assert.deepEqual(z, { bodies: 0, drawn: 0, gone: 0, shut: 3 });
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});

// ---- Gertie (Task 10): her fate comes from gertie-fate.js's look-ahead; she then rides the live solver
const gz = (page) => page.evaluate(() => { const g = window.__fig.gertie(); return Object.assign({}, g, { info: g.info && Object.assign({}, g.info) }); });
test("Gertie: no real event named in the page; she rides the belt out and waits at the shaft bottom; reset puts her back on the belt", { timeout: 120000 }, async () => {
  for (const f of ["index.html", "light.html"]) { const h = readFileSync(join(FIG, f), "utf8"); for (const w of ["Hindenburg", "Lakehurst", "Zeppelin", "LZ 129"]) assert.ok(!h.includes(w), f + ": " + w); }
  const { page, errs } = await open("index.html", 1280, 900);
  let g = await gz(page);
  assert.equal(g.mode, "belt"); assert.equal(g.hat, "on");
  await page.evaluate(() => { const F = window.__fig; F.pause(true); F.ff(5); });
  g = await gz(page);
  assert.equal(g.mode, "belt"); assert.ok(g.p[0] > 21 && g.p[0] < 25.5, "riding out at the belt's 3 m/s (and the moment before the pause): " + g.p[0]);
  await page.evaluate(() => window.__fig.ff(60)); g = await gz(page);
  const spot = await page.evaluate(() => window.__fig.GT.spot);
  assert.equal(g.mode, "wait"); assert.ok(Math.hypot(g.p[0] - spot[0], g.p[1] - spot[1]) < 1e-6 && g.p[2] === 0, "at her spot: " + g.p);
  await page.evaluate(() => window.__fig.reset()); g = await gz(page);
  assert.equal(g.mode, "belt"); assert.equal(g.hat, "on"); assert.equal(g.fate, null);
  assert.deepEqual(errs, []);
  await page.close();
});

// a full dust run on real frames: the look-ahead runs a few ms a frame while the pressure display goes on; refuge
test("Gertie, full dust on real frames: the look-ahead runs in slices, she runs for the refuge chamber, walks out with no hat", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await flameAt0(page);
  // run the explosion by hand to just before the pressure front reaches pit bottom, then let real frames take it on
  await page.evaluate(() => {
    const F = window.__fig, c0 = F.NET.segs.find((s) => s.kind === "shaftW").c0;
    F.light(); while (F.B.p[c0] - 101325 < 1000 && F.B.t < 10) F.blastFF(0.005, 0.005);
    F.pause(false);
  });
  await page.waitForFunction(() => window.__fig.gertie().fate !== null, null, { timeout: 300000, polling: 100 });
  const a = await page.evaluate(() => { const F = window.__fig, g = F.gertie(); return { g, t: F.B.t, rings: F.rings() }; });
  console.log("  look-ahead: " + a.g.ms.toFixed(0) + " ms over " + a.g.frames + " frames, worst slice " + a.g.sliceMax.toFixed(1) + " ms, answered " + (a.t - a.g.tArr).toFixed(3) + " s of explosion time after the front reached pit bottom; fate " + a.g.fate + "; Gertie's own step at most " + a.g.gMax.toFixed(1) + " ms a frame");
  assert.equal(a.g.fate, "refuge");
  assert.ok(a.g.frames > 3, "it took several frames: " + a.g.frames);
  await page.evaluate(() => { const F = window.__fig; F.pause(true); F.blastFF(20); });
  const b = await gz(page);
  console.log("  in the chamber at " + b.inAt.toFixed(3) + " s, the flame reaches her spot at " + b.info.tCaught.toFixed(3) + " s (pace " + b.pace + " m/s)");
  assert.ok(b.inAt < b.info.tCaught, "in before the flame");
  assert.equal(b.mode, "stand"); assert.notEqual(b.hat, "on"); assert.equal(b.mismatch, null);
  assert.match(await page.evaluate(() => document.querySelector("#card").textContent), /out of the refuge chamber, no hat/);
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});

test("Gertie knocked: inbye dust burns, outbye stone dust stops it; she is knocked over, then gets up with no hat", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await page.evaluate(() => { const F = window.__fig; F.pause(true); F.reset(); F.setSw("brattice", false); F.setSw("dustIn", 0.5); F.ff(1500); F.light(); });
  let down = 0, g;
  // she gets up once she could stand in the wind and the air at her is under 400 K (up to 90 s of explosion time)
  for (let i = 0; i < 180; i++) { g = await page.evaluate(() => { window.__fig.blastFF(0.5); return window.__fig.gertie(); }); down = Math.max(down, g.down); if (g.mode === "stand" && i > 10) break; }
  const tUp = await page.evaluate(() => window.__fig.B.t);
  console.log("  knocked: fate " + g.fate + ", lifted " + g.info.zMax.toFixed(1) + " m by the look-ahead, " + g.zMax.toFixed(1) + " m live; now " + g.text + " at " + tUp.toFixed(1) + " s");
  assert.equal(g.fate, "knocked"); assert.equal(down, 1, "knocked over"); assert.equal(g.mode, "stand"); assert.notEqual(g.hat, "on");
  assert.equal(g.mismatch, null, "the live solver never put the flame on her");
  assert.ok(Math.abs(g.zMax - g.info.zMax) < Math.max(1, 0.3 * g.info.zMax), "live height about the look-ahead's (the copy is taken when it lights and stepped its own way)");
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});

test("Gertie flies only from a pocket set by hand (1 MPa): out of the collar at the look-ahead's speed, canopy, lands on the drawn ground clear of the headframe", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await page.evaluate(() => { const F = window.__fig; F.pause(true); F.reset(); F.ff(30); F.burst(1e6, 288, 0); });
  let g;
  for (let i = 0; i < 60; i++) { g = await page.evaluate(() => { window.__fig.blastFF(0.5); return window.__fig.gertie(); }); if (g.mode === "stand") break; }
  const cam = await page.evaluate(() => window.__fig.blast().phase);
  console.log("  fly: out at " + g.vOut.toFixed(1) + " m/s (look-ahead " + g.info.vOut.toFixed(1) + "), down at " + g.landV.toFixed(1) + " m/s at " + g.p.map((v) => v.toFixed(1)).join(", ") + "; camera " + cam);
  assert.equal(g.fate, "fly"); assert.equal(g.mode, "stand"); assert.notEqual(g.hat, "on");
  assert.equal(g.mismatch, null, "the live solver never put the flame on her");
  assert.ok(Math.abs(g.vOut - g.info.vOut) < 0.05 * g.info.vOut, "exit speed live vs look-ahead");
  assert.ok(Math.abs(g.landV - 46) < 3, "under the canopy at about 46 m/s");
  const [x, y, z] = g.p;
  assert.ok(x >= -34 && x <= 24 && y >= -14 && y <= 62 && z >= 200, "on the drawn ground");
  assert.ok(Math.hypot(x, y) > 6, "clear of the collar and the headframe legs");
  assert.equal(cam, "gertie", "the camera followed her");
  assert.match(await page.evaluate(() => document.querySelector("#card").textContent), /down at \d+ m\/s, no hat/);
  await page.evaluate(() => window.__fig.reset());
  assert.equal((await gz(page)).mode, "belt");
  assert.deepEqual(errs, []);
  await page.close();
});

// real frames with slow motion off: the look-ahead holds the explosion behind it, so her fate is known in time at any speed
async function realFrames(page, setup, speed, until) {
  await page.evaluate(([setup, speed]) => {
    const F = window.__fig, c0 = F.NET.segs.find((s) => s.kind === "shaftW").c0;
    F.pause(true); F.reset(); for (const k in setup) F.setSw(k, setup[k]); F.ff(1500);
    F.setSlow(false); F.setSpeed(speed); F.light();
    while (F.B.p[c0] - 101325 < 1000 && F.B.t < 10) F.blastFF(0.005, 0.005);
    // drawing is skipped (as in the slow motion clock test) so software rendering does not set the frame rate: this is about the clocks
    window.__mk2skip = true; F.pause(false);
  }, [setup, speed]);
  await page.waitForFunction(until, null, { timeout: 500000, polling: 200 });
  await page.evaluate(() => { window.__fig.pause(true); window.__mk2skip = false; });
  return gz(page);
}
test("Gertie at x1 with slow motion off, full dust, real frames: the answer comes in time, she is in before the flame, no mismatch", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const g = await realFrames(page, { brattice: false, dustOut: 0.5, dustIn: 0.5 }, 0, () => { const g = window.__fig.gertie(); return g.fate !== null && g.fate !== "refuge" || (g.info && window.__fig.B.t > g.info.tCaught + 0.3); });
  console.log("  x1: fate " + g.fate + ", answered at " + (g.info.tEnd - 0).toFixed(2) + " s in the clone, held " + g.held + " frames, worst slice " + g.sliceMax.toFixed(1) + " ms; in at " + (g.inAt === null ? "never" : g.inAt.toFixed(3)) + " s, flame at her " + g.info.tCaught.toFixed(3) + " s");
  assert.equal(g.fate, "refuge"); assert.ok(g.inAt !== null && g.inAt < g.info.tCaught, "in before the flame");
  assert.ok(["in", "out", "stand"].includes(g.mode), g.mode); assert.equal(g.mismatch, null); assert.ok(g.pace <= 60, "supercow, but no faster than GT.vMax");
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});
test("Gertie at x10 with slow motion off, inbye dust, real frames: knocked as the look-ahead says, about the same height live, no mismatch", { timeout: 700000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  // past the lift and the drop (she gets up much later, once the air at her has cooled)
  const g = await realFrames(page, { brattice: false, dustIn: 0.5 }, 1, () => { const g = window.__fig.gertie(); return g.fate !== null && window.__fig.B.t > g.tArr + 6; });
  console.log("  x10: fate " + g.fate + ", held " + g.held + " frames, look-ahead zMax " + g.info.zMax.toFixed(2) + " m, live " + g.liveZMax.toFixed(2) + " m, knocked over " + g.downMax);
  assert.equal(g.fate, "knocked"); assert.equal(g.mismatch, null); assert.equal(g.downMax, 1, "drawn knocked over");
  // the look-ahead is a copy taken when it lit, stepped 5 ms at a time; the live solver here took 0.1 s frames from then on, so
  // the two explosions differ a little in their numbers, and a lift this marginal (a wind near the 83 m/s that holds her up)
  // shows it most: the same fate, about the same height
  assert.ok(Math.abs(g.liveZMax - g.info.zMax) < Math.max(1, 0.3 * g.info.zMax), "live height about the look-ahead's");
  // the look-ahead is taken when it lights, so by the time the front gets to pit bottom it has usually answered; any hold is
  // logged above (the hold itself is pinned by the look-ahead tests below)
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});
// the look-ahead is taken when it lights and runs on to the front at pit bottom itself: on frames at 60 a second with slow
// motion on (as the page opens), each frame one explosion step of its rate / 60 s through the page's own blastTick (blastFF), her
// fate is known before the live front reaches pit bottom, nothing holds the explosion after that, and the live run agrees
async function emuFrames(page, setup) {
  return page.evaluate((setup) => {
    const F = window.__fig, G = F.GZ;
    F.pause(true); F.reset(); for (const k in setup) F.setSw(k, setup[k]); F.ff(1500); F.setSlow(true); F.setSpeed(0); F.light();
    const r = { frames: 0, heldAtStart: 0, heldAfter: 0, known: null, tArr: null, job: G.job, jobT: G.job ? G.job.C.t : null };
    for (let i = 0; i < 20000 && G.tArr === null; i++) {
      const h0 = G.held; F.blastFF(F.blast().rate / 60, F.blast().rate / 60); r.frames++;
      if (G.held > h0) { if (G.job && G.job.arrived) r.heldAfter += G.held - h0; else r.heldAtStart += G.held - h0; }
    }
    r.tArr = G.tArr; r.known = !!(G.job && G.job.done && G.job.fate);
    r.fateAt = G.fate; r.sameJob = G.job === r.job; r.jobT = r.jobT; delete r.job;
    return r;
  }, setup);
}
test("Gertie's look-ahead starts when it lights: with slow motion on, outbye stone dust and full dust both know her fate before the front reaches pit bottom, and the live run agrees", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await page.evaluate(() => { window.__mk2skip = true; });
  for (const [what, setup, fate] of [["outbye stone dust", { brattice: false, dustIn: 0.5 }, "knocked"], ["full dust", { brattice: false, dustOut: 0.5, dustIn: 0.5 }, "refuge"]]) {
    const r = await emuFrames(page, setup);
    console.log("  " + what + ": front at pit bottom " + r.tArr.toFixed(3) + " s after " + r.frames + " frames; fate known then " + r.known + ", acted on " + r.fateAt + "; held frames: " + r.heldAtStart + " at the start, " + r.heldAfter + " once the copy reached pit bottom");
    assert.equal(r.jobT, 0, what + ": the copy was taken when it lit");
    assert.ok(r.sameJob, what + ": one copy, taken when it lit");
    assert.equal(r.known, true, what + ": the fate was known before the live front reached pit bottom");
    assert.equal(r.fateAt, fate, what + ": she acts on it as the front arrives");
    assert.equal(r.heldAfter, 0, what + ": nothing held once the copy had reached pit bottom");
    const g = await page.evaluate(() => { const F = window.__fig; F.blastFF(12); return F.gertie(); });
    console.log("    then: " + g.text + "; look-ahead zMax " + g.info.zMax.toFixed(2) + " m, live " + g.liveZMax.toFixed(2) + " m" + (g.inAt !== null ? "; in at " + g.inAt.toFixed(3) + " s, flame at her in the copy " + g.info.tCaught.toFixed(3) + " s" : ""));
    assert.equal(g.mismatch, null, what + ": the live solver never put the flame on her");
    if (fate === "refuge") {
      assert.ok(g.inAt !== null && g.inAt < g.info.tCaught, "in before the flame");
      // in early, she still waits for the flame to come and go before she walks out
      const m = await page.evaluate(() => { const M = window.__fig.marks(), t = (w) => (M.find((x) => x.what === w) || {}).t; return { flame: t("flame at pit bottom"), out: t("out of the refuge chamber") }; });
      assert.ok(m.flame !== undefined && m.out !== undefined && m.out > m.flame, "out after the flame has been: " + JSON.stringify(m));
    }
  }
  await page.evaluate(() => { window.__mk2skip = false; window.__fig.reset(); });
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});
test("reset while the look-ahead is still running, then a fresh blast: a clean mine, a new look-ahead and the right fate", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const r = await page.evaluate(() => {
    const F = window.__fig, G = F.GZ; window.__mk2skip = true;
    F.pause(true); F.reset(); F.setSw("brattice", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.ff(1500); F.setSlow(false); F.light();
    F.blastFF(0.3, 0.05);
    const old = G.job, pending = F.gertie().pending, oldDone = old.done;
    F.reset();
    const clean = { job: G.job, fate: G.fate, tArr: G.tArr, pending: F.gertie().pending, mode: G.mode, blast: F.S.blast, marks: F.marks().length, held: G.held, frozen: G.frozen };
    F.ff(1500); F.light();
    const fresh = G.job !== old && G.job.C.t === 0 && G.job.C !== old.C;
    F.blastFF(12);
    const g = F.gertie();
    window.__mk2skip = false;
    return { pending, oldDone, clean, fresh, fate: g.fate, mismatch: g.mismatch, inAt: g.inAt, tCaught: g.info && g.info.tCaught, decided: F.marks().filter((m) => m.what === "fate decided").length };
  });
  console.log("  pending when reset " + r.pending + " (answered " + r.oldDone + "); after reset " + JSON.stringify(r.clean) + "; fresh blast: new copy " + r.fresh + ", fate " + r.fate + ", in at " + (r.inAt === null ? "never" : r.inAt.toFixed(3)) + " s, flame " + (r.tCaught || 0).toFixed(3) + " s");
  assert.equal(r.pending, true); assert.equal(r.oldDone, false, "reset came while the look-ahead was still working");
  assert.deepEqual(r.clean, { job: null, fate: null, tArr: null, pending: false, mode: "belt", blast: false, marks: 0, held: 0, frozen: false });
  assert.equal(r.fresh, true, "the fresh blast took its own copy, at its own ignition");
  assert.equal(r.fate, "refuge"); assert.equal(r.mismatch, null); assert.ok(r.inAt !== null && r.inAt < r.tCaught);
  assert.equal(r.decided, 1);
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});
test("lit again while the look-ahead runs: a fresh copy from the live solver as it is then; after her fate, a new flame near pit bottom sends her to the refuge chamber", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const r = await page.evaluate(() => {
    const F = window.__fig, G = F.GZ, B = F.B; window.__mk2skip = true;
    F.pause(true); F.reset(); F.setSw("brattice", false); F.setSw("dustIn", 0.5); F.ff(1500); F.setSlow(false); F.light();
    F.blastFF(0.2, 0.02);
    const old = G.job;
    // a cell that will still light: unburnt gas at the drill face end of the return
    let cell = -1; for (let c = 0; c < F.NET.n; c++) if (B.ignitable(c) && !B.flame[c] && !(B.burnt[c] > 0)) { cell = c; break; }
    const t = B.t, ok = cell >= 0 && F.light(cell);
    const rebuilt = G.job !== old && Math.abs(G.job.C.t - t) < 1e-9 && G.job.arrived === false;
    F.blastFF(10);
    const a = F.gertie();
    // after the fate: a relight is the live solver's alone; if its flame comes within 60 m of pit bottom she runs for it
    F.light(cell);
    const relit = G.relit;
    F.GZ.mode = "stand"; F.GZ.p = F.GT.spot.slice(); F.GZ.landV = null;
    F.gertieFlee();
    const fled = { mode: G.mode, fled: G.fled !== null, story: document.querySelector("#shot").textContent };
    F.blastFF(2);
    window.__mk2skip = false;
    return { cell, ok, rebuilt, fate: a.fate, mismatch: a.mismatch, relit, fled, after: G.mode, inAt: G.inAt };
  });
  console.log("  relit at cell " + r.cell + ": " + r.ok + ", fresh copy " + r.rebuilt + "; fate " + r.fate + "; after it, relit " + r.relit + ", she " + r.fled.mode + " (" + r.fled.story + "), then " + r.after);
  assert.ok(r.ok, "it lit again"); assert.equal(r.rebuilt, true, "a fresh copy, from the live solver at the relight, still waiting for the front");
  assert.equal(r.fate, "knocked"); assert.equal(r.mismatch, null);
  assert.equal(r.fled.mode, "dash"); assert.ok(r.fled.fled); assert.match(r.fled.story, /new flame/);
  assert.ok(r.inAt !== null, "she got into the refuge chamber (" + r.after + " now)");
  await undust(page);
  assert.deepEqual(errs, []);
  await page.close();
});
test("switches and the gas pocket during a blast: the curtain stays as it was lit, a pocket asks for a reset, and the shift line says so once the flame is out", { timeout: 600000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const r = await page.evaluate(() => {
    const F = window.__fig, C = F.parts.brattice.items; window.__mk2skip = true;
    F.pause(true); F.reset(); F.setSw("brattice", false); F.ff(1500); F.light(); F.blastFF(0.2);
    F.setSw("brattice", true);
    const mid = { curtain: C.curtain.hidden, rail: C.rail.hidden, sw: F.SW.brattice, story: document.querySelector("#shot").textContent };
    const v0 = F.V.total(), pocket = F.pocket(), v1 = F.V.total(), pStory = document.querySelector("#shot").textContent;
    F.blastFF(10);
    const out = F.marks().some((m) => m.what === "flame out"), line = document.querySelector("#shift").textContent;
    F.reset();
    const after = { curtain: C.curtain.hidden, line: document.querySelector("#shift").textContent };
    window.__mk2skip = false;
    return { mid, pocket, same: v0 === v1, pStory, out, line, after };
  });
  console.log("  " + JSON.stringify(r));
  assert.equal(r.mid.sw, true); assert.equal(r.mid.curtain, true, "the curtain stays down while it burns"); assert.equal(r.mid.rail, true);
  assert.match(r.mid.story, /next shift/);
  assert.equal(r.pocket, false); assert.ok(r.same, "no gas queued"); assert.match(r.pStory, /^Reset first/);
  assert.ok(r.out); assert.match(r.line, /flame is out\. Reset \(R\)/);
  assert.equal(r.after.curtain, false, "up on the new shift"); assert.doesNotMatch(r.after.line, /flame is out/);
  await page.evaluate(() => window.__fig.setSw("brattice", true));
  assert.deepEqual(errs, []);
  await page.close();
});
test("triangles mid-blast with the wreck and Gertie under her canopy stay under 60k", { timeout: 400000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await page.evaluate(() => { const F = window.__fig; F.pause(true); F.reset(); F.ff(30); F.burst(1e6, 288, 0); F.blastFF(12); F.S.dirty = true; });
  await drawn(page);
  const r = await page.evaluate(() => ({ tris: Math.round(window.__fig.E.triCount), mode: window.__fig.gertie().mode, open: window.__fig.GZ.open, bodies: window.__fig.DM.bodies.length }));
  console.log("  mid-blast: " + r.tris + " triangles with " + r.bodies + " pieces and Gertie " + r.mode + " (canopy " + r.open.toFixed(2) + ")");
  assert.equal(r.mode, "air"); assert.ok(r.open > 0.5); assert.ok(r.bodies > 100);
  assert.ok(r.tris < 60000, "triangle budget: " + r.tris);
  assert.deepEqual(errs, []);
  await page.close();
});

test("the cow launch tube: the button on a freshly loaded mine fires the hand-set charge; the look-ahead says fly, and she flies", { timeout: 400000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  await page.evaluate(() => window.__fig.pause(true));
  await page.click("#launch");
  const story = await page.evaluate(() => document.querySelector("#shot").textContent);
  let g;
  for (let i = 0; i < 80; i++) { g = await page.evaluate(() => { window.__fig.blastFF(0.5); return window.__fig.gertie(); }); if (g.mode === "stand") break; }
  console.log("  launch tube: fate " + g.fate + ", out at " + (g.vOut || 0).toFixed(1) + " m/s, down at " + (g.landV || 0).toFixed(1) + " m/s; story: " + story);
  assert.match(story, /set by hand/); assert.match(story, /so Gertie can fly/);
  assert.equal(g.fate, "fly"); assert.equal(g.mismatch, null); assert.ok(g.vOut > 0);
  // a second press while it runs does nothing but say so; reset clears it all
  assert.equal(await page.evaluate(() => window.__fig.launchTube()), false);
  await page.evaluate(() => window.__fig.reset());
  const z = await page.evaluate(() => ({ blast: window.__fig.S.blast, bodies: window.__fig.DM.bodies.length, mode: window.__fig.gertie().mode }));
  assert.deepEqual(z, { blast: false, bodies: 0, mode: "belt" });
  // the C key fires it too
  await page.keyboard.press("c");
  assert.equal(await page.evaluate(() => window.__fig.S.blastKind), "burst");
  assert.deepEqual(errs, []);
  await page.close();
});

// the filming marks: a full dust run through blastFF gives the run's events once each, in time order, "lit" first; "flame out"
// only once no cell has burnt for the stated 1 s hold (a dying dust flame flickers on and off), and nothing burns after it; reset clears them
test("filming marks: a full dust run lists its events once each in time order, lit first; flame out holds; reset clears them", { timeout: 400000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const r = await page.evaluate(() => {
    const F = window.__fig; F.pause(true); F.reset(); F.setSw("brattice", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.ff(1500);
    const lit = F.light(), out = { lit, during: [] };
    // look at the marks every 0.05 s, and record the burning-cell count each step, to check flame out against the solver
    let lastBurn = 0;
    for (let k = 0; k < 360; k++) { F.blastFF(0.05); const n = F.B.flame.reduce((a, b) => a + b, 0); if (n > 0) lastBurn = F.B.t; out.during.push([+F.B.t.toFixed(3), n]); }
    out.marks = F.marks(); out.lastBurn = lastBurn; out.t = F.B.t;
    F.setSw("brattice", true); F.setSw("dustOut", 0.85); F.setSw("dustIn", 0.85); F.reset();
    out.after = F.marks(); out.blast = F.S.blast;
    return out;
  });
  const what = r.marks.map((m) => m.what);
  console.log("  marks: " + r.marks.map((m) => m.what + " " + m.t + (m.fate ? " " + m.fate : "") + (m.kPaPeak !== undefined ? " (" + m.kPaPeak + " kPa peak)" : "") + (m.kPaAcross !== undefined ? " (" + m.kPaAcross + " kPa across)" : "")).join(", "));
  assert.equal(r.lit, true, "it lit");
  assert.equal(what[0], "lit", "lit first");
  assert.equal(r.marks[0].t, 0);
  for (let i = 1; i < r.marks.length; i++) assert.ok(r.marks[i].t >= r.marks[i - 1].t, "sorted at " + what[i]);
  assert.equal(new Set(what).size, what.length, "no duplicates: " + what.join(", "));
  for (const w of ["slow motion 1/20", "first stopping down", "pressure front at pit bottom", "fate decided", "doors open", "fan blown off", "in the refuge chamber", "flame at pit bottom", "flame at the winding shaft", "flame at the fan shaft", "hat off", "flame out"])
    assert.ok(what.includes(w), "has " + w + ": " + what.join(", "));
  const m = (w) => r.marks.find((x) => x.what === w);
  assert.equal(m("fate decided").fate, "refuge");
  assert.ok(m("doors open").kPaPeak >= 5 && m("first stopping down").kPaAcross >= 52, "the kPa fields say what they are");
  // (the look-ahead is taken when it lights and usually has her answer before the front gets to pit bottom: she acts on it as it arrives)
  assert.ok(m("pressure front at pit bottom").t <= m("fate decided").t && m("fate decided").t < m("in the refuge chamber").t && m("in the refuge chamber").t < m("flame at pit bottom").t, "Gertie's order");
  // flame out: its time is the last step anything burnt (to within a step), and nothing burns at any step after it
  const fo = m("flame out").t;
  assert.ok(Math.abs(fo - r.lastBurn) <= 0.051 || r.lastBurn <= fo, "flame out at " + fo + " s, last burning step " + r.lastBurn + " s");
  assert.ok(r.during.filter((d) => d[0] > fo + 0.06).every((d) => d[1] === 0), "nothing burns after flame out");
  assert.deepEqual(r.after, [], "reset clears the marks"); assert.equal(r.blast, false);
  assert.deepEqual(errs, []);
  await page.close();
});

test("the Reset button and the R key: after a blast either one gives a clean mine, no marks and no tonnes", { timeout: 300000 }, async () => {
  const { page, errs } = await open("index.html", 1280, 900);
  const state = () => page.evaluate(() => { const F = window.__fig; return { blast: F.S.blast, marks: F.marks().length, tonnes: F.ops().tonnes, active: F.B.active, bodies: F.DM.bodies.length }; });
  const blast = () => page.evaluate(() => { const F = window.__fig; F.pause(true); F.ff(1800); document.querySelector("#launch").click(); F.blastFF(1.5); return { blast: F.S.blast, marks: F.marks().length, tonnes: F.ops().tonnes, bodies: F.DM.bodies.length }; });
  const b1 = await blast();
  assert.ok(b1.blast && b1.marks > 0 && b1.tonnes > 0, "a blast with tonnes out: " + JSON.stringify(b1));
  await page.locator("#reset").click();
  const s1 = await state();
  assert.deepEqual(s1, { blast: false, marks: 0, tonnes: 0, active: false, bodies: 0 }, "the button resets");
  const b2 = await blast();
  assert.ok(b2.blast && b2.marks > 0, "blast again: " + JSON.stringify(b2));
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press("r");
  const s2 = await state();
  assert.deepEqual(s2, { blast: false, marks: 0, tonnes: 0, active: false, bodies: 0 }, "the R key resets");
  console.log("  reset: blast 1 " + JSON.stringify(b1) + " -> " + JSON.stringify(s1) + "; blast 2 -> R -> " + JSON.stringify(s2));
  assert.deepEqual(errs, []);
  await page.close();
});
