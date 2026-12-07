// Gertie on the page (Task 7): her launch in the demo's blast, the chase following her flight after the blast's own run (space,
// then the landing beside the headframe), her marks and her replay shots; the cow launch tube (Ruling 39: made up, labelled,
// and it changes none of the physics); Reset bringing her back; and Ruling 37's guard on the chase (two detonations in view
// never take the camera from each other every frame). Pages from disk in Chrome (swiftshader) with a fake rAF clock.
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
  await page.evaluate(() => { const F = window.__fig; F.tour(false); F.set({ area: "face", snap: true }); });
  return { page, errors };
}
const demo = () => { const F = window.__fig; F.setSw("fan", 0); F.setSw("drainage", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.setSw("seal50", true); F.ff(3600); };
test.after(async () => { if (browser) await browser.close(); });

test("the demo: the blast launches her at pit bottom; the chase keeps its order, then follows her to space and to her landing; her marks; the replay shows her flight", async () => {
  const { page, errors } = await open("index.html");
  await page.evaluate(demo);
  const r = await page.evaluate(async () => {
    const F = window.__fig;
    F.lightIt();
    const seen = [], views = []; let label = 0, glowSeen = false;
    // the blast's own run in real frames (as the blast chase test), to past the surface
    for (let i = 0; i < 1500 && F.B.t < 3.4; i++) {
      window.__mk2skip = i % 6 !== 0;
      await window.__frames(1, 1000 / 30);
      if (F.S.area !== seen[seen.length - 1]) seen.push(F.S.area);
      const v = F.gertieView().view; if (v !== views[views.length - 1]) views.push(v);
    }
    const chase = F.chase.log.map((c) => ({ area: c.area, t: c.t, skip: !!c.skip }));
    // then on, a tenth of a second of the blast a frame, to her landing and the replay that follows it
    let rp = null, vtLast = 0;
    for (let i = 0; i < 3000; i++) {
      vtLast = F.vt();
      if (F.B.active) F.blastFF(0.1);
      window.__mk2skip = i % 8 !== 0;
      await window.__frames(1, 1000 / 30);
      const v = F.gertieView().view; if (v !== views[views.length - 1]) views.push(v);
      if (!window.__mk2skip && document.querySelector('[data-part="scene"]').innerHTML.indexOf("Supercow. The only made-up part.") >= 0) label++;
      if (F.gertie.state.heat > 0.5) glowSeen = true;
      if (F.replaying()) { rp = F.replaying(); break; }
    }
    const marks = F.marks().filter((m) => m.id === "gertie").map((m) => ({ kind: m.kind, t: m.t, area: m.area })), st = F.gertie.state, landedAt = marks.find((m) => m.kind === "touchdown");
    const out = { seen, views, chase, label, glowSeen, marks, phase: st.phase, hat: st.hat, how: F.gertie.how, tL: F.gertie.tL, q: F.gertie.qLaunch, vtAtReplay: vtLast, log: F.gertieView().log, offFloor: F.gertie.tL + F.gertie.sched.S1 * F.gertie.C.slide };
    if (!rp) return out;
    out.shots = rp.shots.map((s) => ({ area: s.area, t0: s.t0, t1: s.t1, rate: s.rate, gv: s.cam && s.cam.gview }));
    // play the replay through: the camera on her for her shots
    const inShot = {}; let n = 0;
    while (F.replaying() && n < 4000) {
      window.__mk2skip = n % 20 !== 0;
      await window.__frames(1, 1000 / 30); n++;
      const q = F.replaying(); if (!q) break;
      const s = q.shots[q.k]; if (s.cam && s.cam.gview) { const k = s.cam.gview + ":" + F.gertieView().view; inShot[k] = (inShot[k] || 0) + 1; }
    }
    window.__mk2skip = false;
    out.inShot = inShot; out.replays = F.S.replays; out.landedAt = landedAt;
    return out;
  });
  console.log("# chase: " + r.chase.map((c) => c.area + (c.skip ? " (passed)" : "") + "@" + c.t.toFixed(2)).join(" ") + "; her views: " + r.log.map((g) => g.view + "@" + g.t.toFixed(2)).join(" ") + "; marks: " + r.marks.map((m) => m.kind + "@" + m.t.toFixed(2)).join(" ") + "; launched at " + r.tL.toFixed(3) + " s by the " + r.how + " (" + (r.q / 1000).toFixed(0) + " kPa); replay at " + r.vtAtReplay.toFixed(2) + " s: " + (r.shots || []).map((s) => (s.gv || s.area) + " " + s.t0.toFixed(2) + "-" + s.t1.toFixed(2)).join(", ") + "; frames on her in the replay " + JSON.stringify(r.inShot));
  // the blast's own chase as before: face, haulage, the old workings, haulage again, pit bottom held to 2.00, then the surface
  const shown = r.chase.filter((c) => !c.skip);
  assert.deepEqual(shown.map((c) => c.area), ["face", "haulage", "sealed", "haulage", "pitbottom", "surface"], "the demo's order, unchanged");
  const pb = shown.findIndex((c) => c.area === "pitbottom");
  assert.ok(shown[pb + 1].t >= 1.99, "pit bottom held to 2.00: " + shown[pb + 1].t);
  assert.ok(r.tL < shown[pb].t && shown[pb].t < r.offFloor - 0.1, "she goes as the chase heads there, and the camera gets there while she is still on the floor: launched " + r.tL + ", pit bottom from " + shown[pb].t + ", into the shaft at " + r.offFloor);
  // then her flight: space once the surface has had a second, then the landing
  assert.deepEqual(r.log.map((g) => g.view), ["space", "landing"]);
  assert.ok(r.log[0].t >= shown[shown.length - 1].t + 1.0 - 1e-6, "space after the surface's second");
  assert.ok(r.label > 0 && r.glowSeen, "labelled made-up; she glows on re-entry");
  assert.deepEqual(r.marks.map((m) => m.kind), ["launch", "orbit", "reentry", "chute", "touchdown"]);
  assert.equal(r.marks[0].area, "pitbottom");
  assert.ok(r.phase === "landed" && r.hat === "lost" && r.how === "wind");
  // the replay: once she is down (1.5 s after), with her flight in it
  assert.ok(r.shots, "the replay starts by itself");
  assert.ok(r.vtAtReplay >= r.landedAt.t + 1.5 - 0.05, "not before she has landed: " + r.vtAtReplay + " / " + r.landedAt.t);
  assert.ok(r.shots.some((s) => s.gv === "space") && r.shots.some((s) => s.gv === "landing"), "her space and landing shots");
  assert.ok(r.shots.every((s) => s.rate < 1), "slowed down");
  assert.ok(r.inShot["space:space"] > 10 && r.inShot["landing:landing"] > 10, "the camera on her through them: " + JSON.stringify(r.inShot));
  assert.equal(r.replays, 1);
  assert.deepEqual(errors, []);
  await page.close();
});

test("the cow launch tube (C, and its button): made up and labelled; straight to orbit and back with no blast; nothing in the mine changes", async () => {
  const { page, errors } = await open("index.html");
  const btn = await page.evaluate(() => { const b = document.querySelector("#tube"); return b ? b.textContent : null; });
  assert.match(btn || "", /Cow launch tube.*made up/);
  await page.evaluate(() => window.__frames(5));
  const before = await page.evaluate(() => { const F = window.__fig; return { ch4: Array.from(F.V.ch4), sw: JSON.stringify(F.SW), Bt: F.B.t, steps: F.B.steps, events: F.WK.events.length, debris: F.WK.debris.length, broken: F.parts.breakables.filter((b) => b.broken).length, gm: F.parts.byId.gertie.m.slice() }; });
  // C on the stage
  await page.evaluate(() => { const st = document.querySelector(".mk-stage"); st.dispatchEvent(new KeyboardEvent("keydown", { key: "c", bubbles: true })); });
  const r = await page.evaluate(async () => {
    const F = window.__fig, views = [], phases = []; let label = 0;
    const story = document.querySelector("#shot").textContent;
    for (let i = 0; i < 700; i++) {
      window.__mk2skip = i % 10 !== 0;
      await window.__frames(1, 1000 / 30);
      const v = F.gertieView().gv; if (v !== views[views.length - 1]) views.push(v);
      const p = F.gertie.state.phase; if (p !== phases[phases.length - 1]) phases.push(p);
      if (!window.__mk2skip && document.querySelector('[data-part="scene"]').innerHTML.indexOf("Supercow. The only made-up part.") >= 0) label++;
      if (p === "landed" && F.gertie.state.s > F.gertie.sched.S5 + 1) break;
    }
    window.__mk2skip = false;
    const again = (F.tube(), document.querySelector("#shot").textContent);
    return { story, views, phases, label, how: F.gertie.how, clock: F.gertieView().clock, again, B: { active: F.B.active, t: F.B.t, steps: F.B.steps }, ch4: Array.from(F.V.ch4), sw: JSON.stringify(F.SW), events: F.WK.events.length, debris: F.WK.debris.length, broken: F.parts.breakables.filter((b) => b.broken).length, gm: F.parts.byId.gertie.m.slice(), dead: F.S.dead, marks: F.marks().length };
  });
  console.log("# tube: " + r.phases.join(" ") + "; views " + r.views.join(" ") + "; label in " + r.label + " drawn frames");
  assert.match(r.story, /Cow launch tube \(made up/);
  assert.ok(r.how === "tube" && r.clock === "own");
  assert.deepEqual(r.phases, ["up", "orbit", "reentry", "chute", "landed"]);
  assert.deepEqual(r.views, ["pitbottom", "collar", "space", "landing"], "the camera follows her");
  assert.ok(r.label > 10);
  assert.match(r.again, /already/);
  // none of the physics touched: no blast, the gas, the switches, the wreck, her block in the layout all as they were
  assert.ok(!r.B.active && r.B.t === before.Bt && r.B.steps === before.steps && !r.dead && r.marks === 0, JSON.stringify(r.B));
  assert.equal(r.sw, before.sw);
  assert.ok(r.events === before.events && r.debris === before.debris && r.broken === before.broken);
  assert.deepEqual(r.gm, before.gm, "her block where it stood");
  assert.equal(r.ch4.length, before.ch4.length);
  assert.deepEqual(errors, []);
  await page.close();
});

test("Reset brings her back to pit bottom, hat on, labelled again in the x-ray", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => {
    const F = window.__fig;
    F.tube();
    for (let i = 0; i < 600 && F.gertie.state.phase !== "landed"; i++) { window.__mk2skip = true; await window.__frames(1, 1000 / 30); }
    const landed = F.gertie.state.phase;
    document.querySelector("#reset").click();
    window.__mk2skip = false; F.set({ area: "pitbottom", snap: true, xray: true });
    await window.__frames(3);
    const svg = document.querySelector('[data-part="scene"]').innerHTML;
    return { landed, phase: F.gertie.state.phase, hat: F.gertie.state.hat, launched: F.gertie.launched, view: F.gertieView(), callout: svg.indexOf("chief safety officer") >= 0, made: svg.indexOf("Supercow") >= 0 };
  });
  assert.equal(r.landed, "landed");
  assert.ok(r.phase === "ground" && r.hat === "on" && !r.launched, JSON.stringify(r));
  assert.ok(r.view.view === "" && r.view.gv === "" && !r.view.follow && r.view.log.length === 0);
  assert.deepEqual(r.view.m, r.view.spot);
  assert.ok(r.callout && !r.made, "her x-ray label back, no made-up badge");
  assert.deepEqual(errors, []);
  await page.close();
});

test("Ruling 37: two detonations in view at once (synthetic) never take the camera from each other every frame: each has its dwell, then the chase moves on", async () => {
  const { page, errors } = await open("index.html");
  await page.evaluate(demo);
  const r = await page.evaluate(async () => {
    const F = window.__fig, B = F.B, L = F.layout;
    F.lightIt();
    await window.__frames(1, 1000 / 30);
    // haulage and pit bottom reached and detonating now, by hand (the solver never writes these back once set)
    const t = B.t;
    for (let b = 0; b < B.N; b++) { const a = L.cells[B.members[b][0]].area; if (a === "haulage" || a === "pitbottom") { B.cells.btP[b] = t; B.cells.btD[b] = t; } }
    const areas = [];
    for (let i = 0; i < 90; i++) { window.__mk2skip = true; await window.__frames(1, 1000 / 60); areas.push(F.S.area); }
    window.__mk2skip = false;
    return { log: F.chase.log.map((c) => ({ area: c.area, t: c.t, det: !!c.det, pre: !!c.preempted, skip: !!c.skip })), areas, t0: t, t1: B.t };
  });
  console.log("# two detonations: " + r.log.map((c) => c.area + (c.det ? " (detonation)" : "") + (c.pre ? " (pre-empted)" : "") + "@" + c.t.toFixed(3)).join(", ") + " over " + (r.t1 - r.t0).toFixed(2) + " s of blast");
  const shown = r.log.filter((c) => !c.skip);
  const dets = shown.filter((c) => c.det);
  assert.deepEqual(dets.map((c) => c.area).sort(), ["haulage", "pitbottom"], "each detonation area shown once");
  assert.ok(shown.length <= 6, "no ping-pong: " + shown.length + " cuts");
  for (let i = 0; i + 1 < shown.length; i++) if (shown[i].det) assert.ok(shown[i + 1].t - shown[i].t >= 0.2 - 1e-9, "a detonation's area holds its dwell before the next cut");
  assert.ok(!shown.slice(0, -1).some((c) => c.det && c.pre), "no detonation area pre-empted");
  // and it moved on: past both of them, to somewhere else (the face it was cut away from, come back to)
  const lastDet = shown.lastIndexOf(dets[dets.length - 1]);
  assert.ok(lastDet < shown.length - 1, "the chase moves on after them: " + shown.map((c) => c.area).join(" "));
  // settled: the camera changed area a handful of times over the 90 frames (without the guard, every frame)
  const changes = r.areas.filter((a, i) => i > 0 && a !== r.areas[i - 1]).length;
  assert.ok(changes <= 5, "settled: " + changes + " changes in " + r.areas.length + " frames");
  assert.deepEqual(errors, []);
  await page.close();
});

// the blast's own run in real frames to B.t 2.3 s (as the blast chase test): the areas shown, in order
const ORDER = ["face", "haulage", "sealed", "haulage", "pitbottom", "surface"];

test("the tube, a landing, then the demo lit: she is back at pit bottom with her hat, the blast chase keeps its order, and the blast launches her itself", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => {
    const F = window.__fig;
    F.tube();
    for (let i = 0; i < 700 && !(F.gertie.state.phase === "landed" && F.gertie.state.s > F.gertie.sched.S5 + 2); i++) { window.__mk2skip = true; await window.__frames(1, 1000 / 30); }
    const before = F.gertie.state.phase;
    F.setSw("fan", 0); F.setSw("drainage", false); F.setSw("dustOut", 0.5); F.setSw("dustIn", 0.5); F.setSw("seal50", true); F.ff(3600);
    F.lightIt();
    const afterLight = { phase: F.gertie.state.phase, hat: F.gertie.state.hat, launched: F.gertie.launched, view: F.gertieView() };
    const FIG = F;
    for (let i = 0; i < 1500 && FIG.B.active && FIG.B.t < 2.3; i++) { window.__mk2skip = i % 6 !== 0; await window.__frames(1, 1000 / 30); }
    window.__mk2skip = false;
    return { before, afterLight, order: FIG.chase.log.filter((c) => !c.skip).map((c) => c.area), how: FIG.gertie.how, clock: FIG.gertieView().clock, rec: !!FIG.gertieView().rec, launch: FIG.marks().filter((m) => m.kind === "launch").length };
  });
  console.log("# tube then blast: " + JSON.stringify(r));
  assert.equal(r.before, "landed");
  assert.ok(r.afterLight.phase === "ground" && r.afterLight.hat === "on" && !r.afterLight.launched && r.afterLight.view.view === "" && !r.afterLight.view.follow, JSON.stringify(r.afterLight));
  assert.deepEqual(r.order, ORDER, "the demo's chase, unchanged");
  assert.ok(r.how === "wind" && r.clock === "blast" && r.rec && r.launch === 1, "and the blast launched her itself");
  assert.deepEqual(errors, []);
  await page.close();
});

test("80 % stone dust, then the tube, then Replay: no burnt hat (no flame reached her), no blast launch recorded, marked or told; the replay has her braced", async () => {
  const { page, errors } = await open("index.html");
  const r = await page.evaluate(async () => {
    const F = window.__fig;
    F.setSw("brattice", false); F.setSw("dustOut", 0.8); F.setSw("dustIn", 0.8); F.ff(1200);
    F.lightIt(); F.blastFF(90); F.set({ settleWreck: true });
    for (let i = 0; i < 10; i++) await window.__frames(1, 1000 / 30);
    const braced = F.gertie.braced, launchedByBlast = F.gertie.launched;
    document.querySelector(".mk-stage").dispatchEvent(new KeyboardEvent("keydown", { key: "c", bubbles: true }));
    const story = document.querySelector("#shot").textContent;
    for (let i = 0; i < 60; i++) { window.__mk2skip = true; await window.__frames(1, 1000 / 30); }
    window.__mk2skip = false;
    const v = F.gertieView();
    const live = { how: F.gertie.how, clock: v.clock, rec: v.rec, hatBurnt: v.hatBurnt, hat: F.gertie.state.hat, marks: F.marks().filter((m) => m.id === "gertie").map((m) => m.kind) };
    // the replay: her where the solver had her
    F.replay(); const shots = F.replaying() ? F.replaying().shots : [];
    let sawPit = false, pitSay = "", rpState = null, burntInRp = false;
    for (let n = 0; n < 3000 && F.replaying(); n++) {
      window.__mk2skip = n % 10 !== 0; await window.__frames(1, 1000 / 30);
      const q = F.replaying(); if (!q) break;
      const s = q.shots[q.k];
      if (s.area === "pitbottom") { sawPit = true; pitSay = s.say; const v = F.gertieView(); burntInRp = burntInRp || v.hatBurnt; if (q.t > F.gertie.tBrace + 0.05) rpState = v.drawn; }
    }
    window.__mk2skip = false;
    return { braced, launchedByBlast, story, live, rpState, shots: shots.map((s) => ({ area: s.area, gv: s.cam && s.cam.gview, say: s.say })), sawPit, pitSay, burntInRp, text: document.querySelector("#shot").textContent };
  });
  console.log("# 80 % then tube: " + JSON.stringify(r.live) + "; replay shots " + r.shots.map((s) => s.gv || s.area).join(" "));
  assert.ok(r.braced && !r.launchedByBlast, "the blast left her braced at pit bottom");
  assert.match(r.story, /Cow launch tube \(made up/);
  assert.ok(r.live.how === "tube" && r.live.clock === "own" && r.live.rec === null, JSON.stringify(r.live));
  assert.ok(!r.live.hatBurnt && r.live.hat === "lost", "her hat is off but not burnt: no flame reached pit bottom");
  assert.deepEqual(r.live.marks, [], "no marks of hers in the blast's story");
  assert.ok(r.shots.every((s) => !s.gv && !/Gertie/.test(s.say)), "no Gertie shots or lines in the replay");
  assert.ok(!r.burntInRp, "and no burnt hat in it");
  assert.ok(r.sawPit && r.rpState && r.rpState.phase === "ground" && r.rpState.brace, "pit bottom in the replay has her on the ground, braced: " + JSON.stringify(r.rpState));
  assert.deepEqual(errors, []);
  await page.close();
});

test("the tube mid-blast, before the blast gets to her: her own flight, not the blast's; the chase keeps its order; the hat burns only once the flame reaches her spot", async () => {
  const { page, errors } = await open("index.html");
  await page.evaluate(demo);
  const r = await page.evaluate(async () => {
    const F = window.__fig;
    F.lightIt(); F.blastFF(0.3);
    F.tube();
    const at = { how: F.gertie.how, clock: F.gertieView().clock, hatBurnt: F.gertieView().hatBurnt, story: document.querySelector("#shot").textContent };
    let burntBefore = false, burntAfter = false, flameAt = Infinity;
    for (let i = 0; i < 1500 && F.B.active && F.B.t < 2.3; i++) {
      window.__mk2skip = i % 6 !== 0; await window.__frames(1, 1000 / 30);
      const b = F.gertieView().hatBurnt;
      if (F.B.t < 0.85) burntBefore = burntBefore || b; else if (F.B.t > 1.0) burntAfter = b;
    }
    window.__mk2skip = false;
    return { at, burntBefore, burntAfter, order: F.chase.log.filter((c) => !c.skip).map((c) => c.area), rec: F.gertieView().rec, marks: F.marks().filter((m) => m.id === "gertie").map((m) => m.kind), views: F.gertieView().log.map((g) => g.view), how: F.gertie.how };
  });
  console.log("# tube mid-blast: " + JSON.stringify(r));
  assert.ok(r.at.how === "tube" && r.at.clock === "own" && !r.at.hatBurnt, JSON.stringify(r.at));
  assert.match(r.at.story, /Cow launch tube/);
  assert.deepEqual(r.order, ORDER, "the demo's chase, unchanged");
  assert.ok(r.rec === null && r.marks.length === 0 && r.how === "tube", "never the blast's launch");
  assert.deepEqual(r.views, [], "her views wait for the blast chase");
  assert.ok(!r.burntBefore && r.burntAfter, "the hat burns once the flame has reached her spot (0.89 s), not before");
  assert.deepEqual(errors, []);
  await page.close();
});
