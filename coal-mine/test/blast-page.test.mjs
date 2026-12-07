// The blast you see and hear (Task 6), on the page: the chase camera, the marks, the replay, the sound, the dead mine, and
// the frame cost and triangles mid-blast. Pages from disk in Chrome (swiftshader) with a fake requestAnimationFrame clock.
// Every case is the demo's: fan off an hour, the 50 psi seal with its inerting lapsed, full dust (50 % stone dust).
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
  // every AudioContext the page makes, counted
  window.__audio = 0;
  for (const k of ["AudioContext", "webkitAudioContext"]) { const C = window[k]; if (C) window[k] = function (...a) { window.__audio++; return new C(...a); }; }
};
let browser = null;
async function open(file, viewport = { width: 1280, height: 900 }) {
  if (!browser) { const { chromium } = createRequire("/home/claude/tools/node_modules/")("playwright"); browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }); }
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 600 ? 2 : 1 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(FAKE);
  await page.goto(pathToFileURL(join(FIG, file)).href, { waitUntil: "load" });
  await page.waitForFunction(() => window.__fig && window.__fig.E.ok, null, { timeout: 20000 });
  await page.evaluate(() => window.__frames(3));
  // the demo's case, ready to light
  await page.evaluate(() => { const F = window.__fig; F.tour(false); F.set({ area: "face", snap: true }); F.setSw("fan", 0); F.setSw("drainage", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.setSw("seal50", true); F.ff(3600); });
  return { page, errors };
}
test.after(async () => { if (browser) await browser.close(); });

test("the chase camera visits each area the blast reaches, in the order it reaches them (a detonation in view first); the marks are in order, each once; the mine stays dead until Reset", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => {
    // (drawn frames, so the camera is checked where it really is: settled on its goal, frame by frame, in every area)
    const F = window.__fig;
    F.lightIt();
    const seen = [F.S.area], settled = {};
    for (let i = 0; i < 1200 && F.B.t < 2.3; i++) {
      await window.__frames(1, 1000 / 30);
      if (F.S.area !== seen[seen.length - 1]) seen.push(F.S.area);
      const v = F.E.view.off, g = F.E.goal.off, ok = Math.hypot(v[0] - g[0], v[1] - g[1], v[2] - g[2]) < 0.05 && Math.abs(F.E.view.zoom - F.E.goal.zoom) < 1e-3;
      if (ok) settled[F.S.area] = (settled[F.S.area] || 0) + 1;
    }
    const collars = F.COLLARS.map((c) => ({ name: c.name, tmix: c.tmixMax, cmix: c.cmixMax, ymix: c.ymixMax, burned: c.burned }));
    const K = F.B.consts, lean = (K.mec * K.R * K.T0) / K.p0; // (the solver's lean limit per kg of gas: its 80 g/m3 in air at 293 K)
    const arr = F.arrivals(), log = F.chase.log.map((c) => Object.assign({}, c)), t = F.B.t;
    F.blastFF(90); F.set({ settleWreck: true });
    const marks = F.marks();
    // after it: power off, lights out, the shift stood, Light it refused; then Reset
    window.__mk2skip = false; F.set({ area: "haulage", snap: true });
    const glow = async () => { let n = 0; const o = F.E.sprite; F.E.sprite = (...a) => { if (a[2] === "#ffe6bf") n++; return o(...a); }; await window.__frames(1); F.E.sprite = o; return n; };
    const st0 = F.shift.S.t, fan0 = F.alive.st.fan.ang;
    const lightsDead = await glow(); await window.__frames(20);
    const dead = { lights: lightsDead, shift: F.shift.S.t - st0, fan: F.alive.st.fan.ang - fan0, light: (F.lightIt(), F.events.slice(-1)[0].kind), dead: F.S.dead, mon: F.readouts().mon };
    document.querySelector("#reset").click(); await window.__frames(2);
    const back = { dead: F.S.dead, lights: await glow(), marks: F.marks().length };
    return { seen, settled, collars, lean, arr, log, t, marks, dead, back };
  });
  console.log("# chase: " + r.log.map((c) => c.area + (c.skip ? " passed over" : c.preempted ? " (pre-empted)" : "") + " at " + c.t.toFixed(2) + " s (reached " + c.arr.toFixed(2) + ")").join(", ") + "; frames settled " + JSON.stringify(r.settled));
  console.log("# collars: " + r.collars.map((c) => c.name + " mixed at most " + c.tmix.toFixed(0) + " K, " + (1000 * c.ymix).toFixed(1) + " g/kg (" + (1000 * c.cmix).toFixed(1) + " g/m3)" + (c.burned ? ", BURNS" : "")).join("; "));
  assert.ok(r.lean > 0.06 && r.lean < 0.07, "the solver's lean limit, per kg: " + r.lean);
  assert.ok(r.collars.every((c) => !c.burned && c.ymix < r.lean), "the demo's collar gas does not afterburn (too little coal dust once mixed, per kg against the solver's " + (1000 * r.lean).toFixed(0) + " g/kg)");
  console.log("# marks: " + r.marks.map((m) => m.t.toFixed(3) + " " + m.kind + (m.id ? ":" + m.id : "")).join(", "));
  // every area the blast reached by the last move is visited, once, in the order it was reached, never before it was reached
  // (an area a detonation cut away from early is visited again: its later entry counts)
  const log = r.log.filter((c) => !c.preempted);
  const reached = Object.keys(r.arr).filter((a) => r.arr[a] <= log[log.length - 1].t).sort((a, b) => r.arr[a] - r.arr[b]);
  const order = log.map((c) => c.area), pre = r.log.find((c) => c.preempted), det = pre ? log.findIndex((c) => c.area === "sealed") : -1;
  // (a detonation that cut an area short gives it back: that area is shown again after the detonation's area)
  if (pre) assert.ok(det >= 0 && order.indexOf(pre.area, det + 1) > det, "the area the detonation cut short (" + pre.area + ") comes back after it: " + order.join(" "));
  assert.deepEqual([...order].sort(), [...reached].sort(), "every area reached is visited, once (besides a pre-empted look)");
  assert.deepEqual(order.filter((a) => a !== "sealed"), reached.filter((a) => a !== "sealed"), "in the order reached, a detonation first");
  assert.ok(r.log.every((c) => c.t >= c.arr), "never before it got there");
  assert.ok(log.some((c) => c.area === "haulage" && c.t > 0.8), "the belt road comes back after the detonation");
  assert.deepEqual([...reached].sort(), ["face", "haulage", "pitbottom", "sealed", "shaft", "surface"], "the demo's blast reaches all six");
  const shown = r.log.filter((c) => !c.skip).map((c) => c.area);
  assert.deepEqual(r.seen, shown, "and the camera went there, in that order: " + r.seen.join(" "));
  for (const a of log.filter((c) => !c.skip).map((c) => c.area)) assert.ok(r.settled[a] >= 3, a + ": the camera settled there for " + (r.settled[a] || 0) + " frames");
  // the marks
  const keys = r.marks.map((m) => m.kind + ":" + m.id);
  assert.equal(new Set(keys).size, keys.length, "no duplicates");
  assert.ok(r.marks.every((m, i) => i === 0 || m.t >= r.marks[i - 1].t), "in order");
  const kinds = (k) => r.marks.filter((m) => m.kind === k).length;
  for (const k of ["lit", "seal", "ddt", "detonation", "doors", "fan", "headframe"]) assert.ok(kinds(k) >= 1, k);
  assert.equal(kinds("stopping"), 4); assert.equal(kinds("collar"), 2);
  assert.ok(r.marks.some((m) => m.kind === "shaft" && m.id === "carrier"), "the carrier over the lip");
  assert.equal(r.marks[0].kind, "lit"); assert.equal(r.marks[0].t, 0);
  // dead, then alive again
  assert.ok(r.dead.lights === 0 && r.dead.shift === 0 && r.dead.fan === 0 && r.dead.light === "dead" && r.dead.dead && /wrecked/.test(r.dead.mon), JSON.stringify(r.dead));
  assert.ok(!r.back.dead && r.back.lights > 0 && r.back.marks === 0, JSON.stringify(r.back));
  assert.deepEqual(errors, []);
  await page.close();
});

// Ruling 38: a detonation in an empty shaft (made by hand) arrives while the chase has just cut to the belt road. The shaft is
// passed over before it can pre-empt anything, so the belt road keeps its look and isn't logged twice in a row
test("a detonation in an empty shaft (synthetic) doesn't cut the area in view short or log it twice", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => {
    const F = window.__fig, B = F.B, L = F.layout; window.__mk2skip = true;
    F.lightIt();
    for (let i = 0; i < 600 && F.B.active; i++) { await window.__frames(1, 1000 / 30); const last = F.chase.log.filter((c) => !c.skip).pop(); if (last && last.area === "haulage" && B.t - last.t < 0.1) break; }
    const t = B.t, at = F.chase.log.filter((c) => !c.skip).pop();
    for (let b = 0; b < B.N; b++) if (L.cells[B.members[b][0]].area === "shaft") { B.cells.btP[b] = t; B.cells.btD[b] = t; }
    for (let i = 0; i < 20; i++) await window.__frames(1, 1000 / 30);
    window.__mk2skip = false;
    return { at: at && at.area, t, log: F.chase.log.map((c) => ({ area: c.area, t: c.t, skip: !!c.skip, pre: !!c.preempted, again: !!c.again })) };
  });
  console.log("# empty shaft detonating at " + r.t.toFixed(2) + " s: " + r.log.map((c) => c.area + (c.skip ? " (passed over)" : "") + (c.pre ? " (pre-empted)" : "") + (c.again ? " (again)" : "") + "@" + c.t.toFixed(2)).join(", "));
  assert.equal(r.at, "haulage", "the chase had just cut to the belt road");
  const shaft = r.log.find((c) => c.area === "shaft");
  assert.ok(shaft && shaft.skip, "the empty shaft is passed over");
  const shown = r.log.filter((c) => !c.skip).map((c) => c.area);
  // (the old workings' own detonation, 0.06 s later, still cuts the belt road short, as in the demo: that one is real)
  assert.notEqual(shown[shown.indexOf("haulage") + 1], "haulage", "the shaft doesn't cut the belt road short: " + shown.join(" "));
  assert.ok(shown.every((a, i) => i === 0 || a !== shown[i - 1]), "no area logged twice in a row: " + shown.join(" "));
  assert.deepEqual(errors, []);
  await page.close();
});

test("the replay plays the key moments in slow motion from the recording, and returns to the live mine exactly as it was", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => {
    const F = window.__fig, P = F.parts, WK = F.WK;
    F.lightIt(); F.blastFF(5);
    const ids = WK.bodies.map((b) => b.id), pre = {}, preRef = {};
    for (const id of ids) { pre[id] = P.byId[id].m.slice(); preRef[id] = P.byId[id].m; }
    const brk = P.breakables.filter((b) => b.broken).map((b) => b.id).join(), doors = WK.doors.a.slice(), surf = [WK.surf.fan, WK.surf.headframe], t0 = F.B.t, steps = F.B.steps;
    const ok = F.replay(), rp = F.replaying(), shots = rp.shots.map((s) => ({ area: s.area, t0: s.t0, t1: s.t1, rate: s.rate }));
    await window.__frames(1, 1000 / 30);
    const first = { broken: P.breakables.filter((b) => b.broken).length, carrierAtStart: Math.abs(P.byId.carrier.m[9] - F.REC ? 0 : 0), t: F.replaying().t };
    const ks = new Set(), areas = [], js = []; let n = 0, label = false, blastStill = true, sawBroken = 0;
    while (F.replaying() && n < 3000) {
      const draw = n % 25 === 0; window.__mk2skip = !draw; F.S.ms = 0;
      await window.__frames(1, 1000 / 30);
      const q = F.replaying(); if (!q) break;
      ks.add(q.k); if (areas[areas.length - 1] !== q.area) areas.push(q.area);
      if (draw) { js.push(F.S.ms); label = label || document.querySelector('[data-part="scene"]').innerHTML.indexOf("Replay") >= 0; }
      if (F.B.t !== t0) blastStill = false;
      sawBroken = Math.max(sawBroken, P.breakables.filter((b) => b.broken).length);
      n++;
    }
    window.__mk2skip = false;
    const same = ids.every((id) => P.byId[id].m === preRef[id] && P.byId[id].m.every((v, i) => v === pre[id][i]));
    const after = { same, brk: P.breakables.filter((b) => b.broken).map((b) => b.id).join() === brk, doors: WK.doors.a.every((v, i) => v === doors[i]), surf: WK.surf.fan === surf[0] && WK.surf.headframe === surf[1], steps: F.B.steps === steps, replays: F.S.replays };
    await window.__frames(10); // and live again: the blast goes on from where it was
    after.live = F.B.t > t0 || !F.B.active;
    js.sort((a, b) => a - b);
    return { ok, shots, first, ks: ks.size, areas, n, label, blastStill, sawBroken, after, js50: js[js.length >> 1], js90: js[Math.floor(js.length * 0.9)], bytes: F.REC.bytes(), rec: F.REC.n(), full: F.REC.full };
  });
  console.log("# replay: " + r.shots.map((s) => s.area + " " + s.t0.toFixed(2) + "-" + s.t1.toFixed(2) + " s at 1/" + Math.round(1 / s.rate)).join(", ") + "; " + r.n + " frames; page JS " + (r.js50 || 0).toFixed(1) + " / " + (r.js90 || 0).toFixed(1) + " ms (p50 / p90); recording " + (r.bytes / 1e6).toFixed(1) + " MB, " + JSON.stringify(r.rec));
  assert.ok(r.ok && r.shots.length >= 5, "five shots or more");
  for (const a of ["face", "haulage", "sealed", "pitbottom", "surface"]) assert.ok(r.shots.some((s) => s.area === a), a);
  assert.ok(r.shots.every((s) => s.rate < 1 && s.t1 > s.t0), "every shot slowed down");
  assert.ok(r.shots.every((s, i) => i === 0 || s.t0 >= r.shots[i - 1].t0), "in the order they happened");
  assert.equal(r.first.broken, 0, "it starts before anything broke");
  assert.ok(r.sawBroken > 300, "and things break as it plays: " + r.sawBroken);
  assert.equal(r.ks, r.shots.length, "every shot played");
  assert.ok(r.label, "it says it is a replay");
  assert.ok(r.blastStill, "the live blast waits while it plays");
  assert.ok(r.after.same && r.after.brk && r.after.doors && r.after.surf && r.after.steps && r.after.replays === 1, JSON.stringify(r.after));
  assert.ok(r.after.live, "then goes on");
  assert.ok(!r.full.gas && !r.full.body && !r.full.deb && r.bytes < 20e6, "recording under its caps");
  assert.deepEqual(errors, []);
  await page.close();
});

test("Sound is off by default: no AudioContext exists until the Sound button is pressed, even through a whole blast", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => {
    const F = window.__fig; window.__mk2skip = true;
    F.lightIt();
    for (let i = 0; i < 60; i++) await window.__frames(1, 1000 / 30);
    F.blastFF(90);
    for (let i = 0; i < 10; i++) await window.__frames(1, 1000 / 30);
    return { n: window.__audio, ctx: F.sound.ctx, pressed: document.querySelector("#sound").getAttribute("aria-pressed") };
  });
  assert.equal(r.n, 0, "no AudioContext"); assert.equal(r.ctx, null); assert.equal(r.pressed, "false");
  await page.click("#sound");
  const on = await page.evaluate(async () => { await window.__frames(2); return { n: window.__audio, on: window.__fig.sound.on, pressed: document.querySelector("#sound").getAttribute("aria-pressed"), touring: window.__fig.S.touring }; });
  assert.ok(on.n === 1 && on.on && on.pressed === "true", JSON.stringify(on));
  await page.click("#sound");
  const off = await page.evaluate(() => ({ n: window.__audio, on: window.__fig.sound.on }));
  assert.ok(off.n === 1 && !off.on, "pressed again: off, the same context");
  assert.deepEqual(errors, []);
  await page.close();
});

// the frame cost and the triangles mid-blast, at pit bottom (the heaviest camera) and on the belt road, at 1280 and 390 px
for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test("mid-blast at " + viewport.width + " px: under 90k triangles; page JS per frame, the blast's share and the drawing's, logged", async () => {
    const { page, errors } = await open("index.html", viewport);
    const out = [];
    for (const [area, t0] of [["haulage", 0.55], ["pitbottom", 0.8]]) {
      const r = await page.evaluate(async ([area, t0]) => {
        const F = window.__fig;
        if (!F.B.active) { F.resetMine(); F.tour(false); F.setSw("fan", 0); F.setSw("drainage", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.setSw("seal50", true); F.ff(3600); F.lightIt(); }
        F.blastFF(t0); F.set({ area, snap: true, chase: false });
        const js = [], bl = [], dr = [], fx = [], tris = [], spr = [];
        for (let i = 0; i < 90; i++) { F.S.ms = 0; F.S.blastMs = 0; await window.__frames(1); js.push(F.S.ms); bl.push(F.S.blastMs); dr.push(F.S.drawMs); fx.push(F.S.fxMs || 0); tris.push(F.E.triCount); spr.push(F.S.sprBlast || 0); }
        const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * p)];
        const res = { area, t: F.B.t, lag: F.B.lagged, js50: q(js, 0.5), js90: q(js, 0.9), jsMax: Math.max(...js), bl50: q(bl, 0.5), dr50: q(dr, 0.5), dr90: q(dr, 0.9), fx50: q(fx, 0.5), tris: Math.max(...tris), spr: Math.max(...spr), gl: F.E.ms };
        F.resetMine(); return res;
      }, [area, t0]);
      out.push(r);
      assert.ok(r.tris < 90000, area + ": " + r.tris + " triangles");
    }
    console.log("# mid-blast at " + viewport.width + " px (90 frames each): " + out.map((r) => r.area + " from " + r.t.toFixed(2) + " s: page JS " + r.js50.toFixed(1) + " / " + r.js90.toFixed(1) + " ms (p50 / p90, max " + r.jsMax.toFixed(0) + "), the blast " + r.bl50.toFixed(1) + ", drawing " + r.dr50.toFixed(1) + " / " + r.dr90.toFixed(1) + ", blast visuals outside drawing " + r.fx50.toFixed(2) + "; " + Math.round(r.tris) + " triangles, " + r.spr + " blast sprites; GL " + r.gl.toFixed(0) + " ms; behind by " + r.lag.toFixed(2) + " s").join("; "));
    assert.deepEqual(errors, []);
    await page.close();
  });
}
