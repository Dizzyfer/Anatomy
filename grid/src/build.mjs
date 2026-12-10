import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../kit/iso-kit.mjs";
import { engineScript, stageHtml, pageMk2, footHtml } from "../../mk2/shell.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";
const W = 960, H = 600;
const src = (f) => readFileSync(join(HERE, f), "utf8");
const MODULES = ["fleet.js", "relays.js", "grid.js", "island.js", "tour.js", "layout.js", "models.js", "hud.js", "gertie.js", "gertie-tread.js", "sound.js", "restore.js", "picking.js", "challenge.js"].map(src).join("\n");

// The camera is the kit's orthographic one. The landscape is drawn in made-up map units (about a kilometre each, with the
// buildings far bigger than that, so you can see them); REF of them fit across the stage at zoom 1.
const REF = 96;
const P = { origin: [W / 2, H / 2], scale: W / REF / Math.sqrt(1.6), azimuth: -52, elevation: 32 };
const PLATE = { x: -44, y: -28, w: 88, d: 56, r: 3, h: 1.4, foot: 0.6, col: theme === "light" ? "#66704f" : "#1b231e", side: theme === "light" ? "#b9b4a8" : "#2a2c30" };
const DATA = { W, H, P, REF, PLATE };

const LIVE = `
${engineScript()}
const D = __DATA__;
${MODULES}
const stage = document.querySelector(".mk-stage");
const readout = document.querySelector("[data-readout]");
const lightTheme = document.body.dataset.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 0], plate: D.PLATE, shadowBox: [-50, -34, -2, 50, 34, 20], ao: 0.8, ink: 0.4 });
E.bindTools(stage);
const { box, cyl, prism, circle, lathe, tube, sphere, tris } = E;
const K = { box, cyl, prism, circle, lathe, tube, sphere, tris };
const L = makeLayout(), M = makeParts(L, K, lightTheme ? "light" : "dark");
const S = { t: 0, scene: "evening" };
let G = makeGrid(S.scene);
const TURB = M.turbines(), TREAD = makeTread(K, lightTheme);
const GTST = { hat: "on", hatT: 0, running: false };
// the wires: a sagging line between pylons, drawn every frame (they go dark with the grid)
const WIRES = [];
for (const [a, b] of L.lines) { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i < n; i++) { const p = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], q = [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n]; WIRES.push([p, q]); } }
const unitState = (u) => (u.online ? "run" : u.kind === "gas" && !G.dark ? "standby" : "off");
const subLit = (sb) => {
  if (G.dark) return false;
  if (sb.stage === 0) return true;
  if (typeof sb.stage === "number") return !G.stagesFired.includes(sb.stage);
  return +sb.stage.slice(5) > G.scheduledMW / 1000;
};
function draw(dt) {
  const objs = [{ cache: "static", rev: 0, parts: M.static }];
  for (const u of G.fleet.units) { const st = unitState(u); objs.push({ cache: "u" + u.id, rev: st, parts: () => M.unitParts(u.id, st) }); }
  for (const t of L.towns) for (const sb of t.suburbs) { const lit = subLit(sb); objs.push({ cache: "s" + sb.id, rev: lit ? 1 : 0, parts: () => M.suburbParts(sb.id, lit) }); }
  // wind turbines: towers cached, blades turning while the grid is up
  const spin = G.dark ? 0 : S.t * 1.6, blades = [];
  for (const w of TURB) {
    blades.push(cyl(w.x, w.y, 0.12, 0, w.z, M.COL.blade, 8, { mat: "satin" }));
    for (let k = 0; k < 3; k++) { const a = spin + (k * 2 * Math.PI) / 3; blades.push(tube([[w.x, w.y - 0.2, w.z], [w.x, w.y - 0.2 + 0, w.z + 0], [w.x + Math.cos(a) * 1.6, w.y - 0.2, w.z + Math.sin(a) * 1.6]], 0.07, M.COL.blade, { seg: 4, mat: "satin" })); }
  }
  objs.push({ parts: blades });
  for (const o of TREAD.objs(S.t, GTST)) objs.push(o);
  E.render(objs);
  const live = !G.dark;
  for (const [p, q] of WIRES) E.line([p[0], p[1], 2.2], [q[0], q[1], 2.2], 1.1, live ? (lightTheme ? "#3c4148" : "#8f9aa6") : "#3a3d42", live ? 0.9 : 0.5);
  // street lights: a warm point over every lit block
  for (const t of L.towns) for (const sb of t.suburbs) { if (!subLit(sb)) continue; for (const b of sb.blocks) E.sprite([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4] + 0.35], 0.42, "#ffc36b", lightTheme ? 0.45 : 0.7, true, 1); }
  // steam from every running coal unit's tower
  for (const pl of M.plumes) { const u = G.fleet.units.find((x) => x.id === pl.unitId); if (!u.online) continue; for (let k = 0; k < 3; k++) { const ph = (S.t * 0.25 + k / 3 + pl.p[0] * 0.13) % 1; E.sprite([pl.p[0] + ph * 1.2, pl.p[1] + ph * 0.6, pl.p[2] + ph * 3], 0.6 + ph * 1.4, lightTheme ? "#ffffff" : "#c8ccd2", (1 - ph) * 0.35, false, 0); } }
}
// ---------------- the page: meter, words, camera, controls ----------------
const q = (sel) => document.querySelector(sel), qa = (sel) => [...document.querySelectorAll(sel)];
const HUD = makeHud(q(".gr-meter")), SND = makeSound(window.AudioContext || window.webkitAudioContext);
let sndEv = [];
const shot = q("#shot");
let lastSay = "", seen = 0, camUntil = 0, island = null, islandWait = 0;
const say = (t) => { if (t !== lastSay) { shot.innerHTML = t; lastSay = t; } };
const fmtMW = (n) => Math.round(n).toLocaleString("en-GB");
const stationOf = (id) => L.stations.find((s) => s.units.some((u) => u.id === id));
function look(where, hold) {
  const c = L.cam[where] || L.cam.all;
  E.goal.off = c.off.slice(); E.goal.zoom = c.zoom; E.goal.offK = 0.06;
  camUntil = hold ? S.t + hold : 0;
}
// what the log says, in words, as it happens
function onLog(e) {
  if (e.kind === "trip") { const s = stationOf(e.what); say("<b>" + s.name + "</b>: unit " + e.what.split("-")[1] + " trips. " + fmtMW(GRIDC.SIZE[s.kind] * GRIDC.LOADING) + " MW gone."); look(s.id, 4); }
  else if (e.kind === "ufls") sndEv.push("ufls"), say("Below <b>" + GRIDC.UFLS[e.what - 1].f.toFixed(2) + " Hz</b> for 0.2 s: load shedding <b>stage " + e.what + "</b> drops " + GRIDC.UFLS[e.what - 1].pct + " % of the load. A suburb goes dark.");
  else if (e.kind === "tie") { say("Below 49.0 Hz for half a second: the <b>interconnector</b> trips. Another " + fmtMW(GRIDC.IMPORT) + " MW gone."); }
  else if (e.kind === "pumps") say("Below 49.5 Hz for 10 s: the pumped storage pumps stop, " + fmtMW(G.fleet.pumpMW) + " MW less load.");
  else if (e.kind === "gt") say("Below 49.4 Hz for 20 s: the <b>gas turbines</b> are started. They take minutes to load up.");
  else if (e.kind === "batt") say("Below 49.8 Hz: the <b>batteries</b> push 500 MW in half a second.");
  else if (e.kind === "blackout") { if (GTST.hat === "on") { GTST.hat = "fly"; GTST.hatT = 0; } say("<b>Blackout.</b> The " + e.what + " and every generator protected itself. Nothing is turning. Press <b>Black start</b>."); look("all"); }
}
const unitsBy = () => G.fleet.units.filter((u) => u.online && u.kind === "coal");
// every event is recorded with the state just before the first one, so Replay can run it again exactly
function rec(kind, arg) {
  if (G.dark) return;
  if (!S.rec) { S.acc = 0; S.rec = { snap: G.snapshot(), scene: S.scene, set: { relays: S.relays, batt: S.batt, stage: S.stage }, ev: [] }; S.lastRec = S.rec; S.nadir = 99; }
  S.rec.ev.push({ t: G.t, kind, arg });
  if (kind === "trip") G.trip(arg); else G.loseTie();
}
const ACT = {
  trip1() { const u = unitsBy()[Math.floor(unitsBy().length / 2)]; if (u) rec("trip", u.id); },
  trip3() { const by = {}; for (const u of unitsBy()) (by[u.station] = by[u.station] || []).push(u); const st = Object.values(by).sort((a, b) => b.length - a.length)[0] || []; for (const u of st.slice(0, 3)) rec("trip", u.id); },
  tie() { rec("tie"); },
  replay() {
    const r = S.lastRec;
    if (!r) { say("Nothing to replay yet: trip something first."); return; }
    S.relays = r.set.relays; S.batt = r.set.batt; S.stage = r.set.stage; q("#stage").value = String(S.stage);
    newGrid(r.scene); G.restore(r.snap); S.acc = 0; S.nadir = 99;
    S.rec = r; S.replayQ = r.ev.slice(); seen = G.log.length;
    say("Replay: the same moment, the same physics, the same result.");
  },
  tour() { if (S.touring) takeOver(); else { S.touring = true; startCase(0); } },
  reset() { newGrid(S.scene); say("Reset. Evening or midday, then trip something."); },
  slow() { S.slow = !S.slow; },
  sound() { S.sound = !S.sound; if (S.sound) SND.on(); else SND.off(); },
  blackstart() { if (!G.dark || island) return; island = makeIsland(); island.next(); islandWait = 0; },
};
function newGrid(scene, keepHat) {
  if (!keepHat) { GTST.hat = "on"; GTST.hatT = 0; }
  S.scene = scene; G = makeGrid(scene); seen = 0; island = null; HUD.reset(); S.rec = null; S.replayQ = null; S.nadir = 99;
  G.setUfls(S.relays); G.setBatteries(S.batt); G.setStage(S.stage);
  look("all");
}
S.relays = true; S.batt = false; S.stage = 0; S.slow = false; S.sound = false; S.acc = 0; S.nadir = 99; S.lastRec = null;
// ---- the demo tour: the four measured cases (tour.js), then the black start, then round again ----
S.touring = !matchMedia("(prefers-reduced-motion: reduce)").matches; S.tourCase = -1;
let TT = 0, plan = [];
function startCase(i) {
  const c = TOUR[i];
  S.tourCase = i; TT = 0;
  S.relays = c.setup.ufls; S.batt = c.setup.batt; S.stage = c.setup.stage; q("#stage").value = String(S.stage);
  newGrid(c.scene);
  say(c.say[0]);
  plan = c.events.map((e) => ({ at: e.t, fn: () => (e.do === "trip" ? rec("trip", e.arg) : e.do === "loseTie" ? rec("tie") : null) }));
  if (c.id !== "D") plan.push({ at: 11, fn: () => say(c.say[1]) }, { at: 17, fn: () => startCase(i + 1) });
}
function tourTick(dt) {
  if (!S.touring || S.tourCase < 0) return;
  TT += dt;
  for (const p of plan) if (!p.done && TT >= p.at) { p.done = true; p.fn(); }
  if (TOUR[S.tourCase].id !== "D") return;
  // D: say what happened, then black start, pick the first town up in 100 MW blocks, and go round again
  const c = TOUR[S.tourCase];
  if (G.dark && !S.tDark) S.tDark = TT;
  if (S.tDark && !island && G.dark) { if (TT - S.tDark > 3 && TT - S.tDark < 7) say(c.say[1]); if (TT - S.tDark > 7 && !S.tSaid2) { S.tSaid2 = TT; say(c.say[2]); } if (S.tSaid2 && TT - S.tSaid2 > 4) ACT.blackstart(); }
  if (island && island.phase === "towns" && islandWait > 2.5) { island.pickup(100); islandWait = 0; }
  if (S.tDark && !G.dark && !island) { if (!S.tBack) S.tBack = TT; if (TT - S.tBack > 5) { S.tDark = S.tBack = S.tSaid2 = 0; startCase(0); } }
}
function takeOver() { if (S.touring) { S.touring = false; S.tourCase = -1; plan = []; S.tDark = S.tBack = S.tSaid2 = 0; } }
// island: walk the phases on its own clock, then the towns are picked up by hand
const PHASE_SAY = {
  crank: "Black start. The pumped storage station's diesel will not turn over, so Gertie runs the treadmill generator and gives it the kick. <b>Supercow. The one made-up joke.</b>",
  hydro: "One pumped storage unit is spinning on its own: <b>333 MW</b> and almost no inertia. A grid of one.",
  line: "It energises a line to a coal station. No load yet.",
  aux: "The coal station's own fans, pumps and mills: <b>40 MW</b>. The island dips and holds.",
  coal: "A coal unit is relit and synchronised. Hours, in real life. Now 1,055 MW of machine is spinning.",
  towns: "Pick up the first town, a block at a time. Too big a block and the island falls over.",
  done: "The first town is back. The rest of the grid follows over the next day or so, station by station.",
};
function stepIsland(dt) {
  if (!island) return;
  island.step(Math.max(1, Math.round(dt / GRIDC.DT)));
  if (island.tripped) { say("Too much at once: the island fell below 47.5 Hz and tripped. Back to the start of the black start."); return; }
  islandWait += dt;
  if (island.phase !== "towns" && island.phase !== "done" && islandWait > (island.phase === "crank" ? 5 : 2.6)) { island.next(); islandWait = 0; }
  if (island.phase === "done" && islandWait > 4) { newGrid(S.scene, true); say("Restored. Everything you see came back in hours, compressed into seconds here.");  return; }
  say(PHASE_SAY[island.phase] + (island.phase === "towns" ? " " + fmtMW(island.restoredMW) + " of " + fmtMW(ISLAND.TOWN_MW) + " MW back." : ""));
}
function syncUi() {
  const dark = G.dark, isl = !!island;
  for (const b of qa(".ctl button, .ctl input")) { const k = b.dataset.act || b.dataset.scene || b.dataset.relays || b.dataset.batt || b.id || b.type; b.disabled = dark && !["blackstart", "reset", "sound"].includes(k) && !b.dataset.pick; }
  q('[data-act="blackstart"]').disabled = !dark || isl;
  q("[data-sec=black]").hidden = !dark;
  q("[data-sec=pick]").hidden = !(isl && island.phase === "towns" && !island.tripped && island.restoredMW < ISLAND.TOWN_MW);
  if (isl && island.tripped) q('[data-act="blackstart"]').disabled = false;
  for (const b of qa("[data-scene]")) b.setAttribute("aria-pressed", String(b.dataset.scene === S.scene));
  for (const b of qa("[data-relays]")) b.setAttribute("aria-pressed", String((b.dataset.relays === "on") === S.relays));
  for (const b of qa("[data-batt]")) b.setAttribute("aria-pressed", String((b.dataset.batt === "on") === S.batt));
  q('[data-act="slow"]').setAttribute("aria-pressed", String(S.slow));
  q('[data-act="sound"]').setAttribute("aria-pressed", String(S.sound));
  q('[data-act="tour"]').setAttribute("aria-pressed", String(S.touring));
  q('[data-act="replay"]').disabled = G.dark || !S.lastRec;
  q("#stage-out").textContent = S.stage ? "Stage " + S.stage + ": " + fmtMW(S.stage * GRIDC.STAGE_MW) + " MW off" : "None";
}
for (const b of qa("[data-act]")) b.addEventListener("click", () => { const a = b.dataset.act; if (a !== "sound" && a !== "tour") takeOver(); if (a === "blackstart" && island && island.tripped) island = null; ACT[a](); syncUi(); });
for (const b of qa("[data-scene]")) b.addEventListener("click", () => { takeOver(); newGrid(b.dataset.scene); say(b.dataset.scene === "midday" ? "Midday: 6 GW of solar and 1 GW of pumping, so only 22 coal units spinning. Less inertia." : "Evening peak: 30 GW, 35 coal units spinning."); syncUi(); });
for (const b of qa("[data-relays]")) b.addEventListener("click", () => { takeOver(); S.relays = b.dataset.relays === "on"; G.setUfls(S.relays); say(S.relays ? "Load shedding relays armed." : "Load shedding relays <b>switched off</b>. Nothing will shed automatically."); syncUi(); });
for (const b of qa("[data-batt]")) b.addEventListener("click", () => { takeOver(); S.batt = b.dataset.batt === "on"; G.setBatteries(S.batt); say(S.batt ? "Batteries on: 500 MW in half a second below 49.8 Hz." : "Batteries off."); syncUi(); });
for (const b of qa("[data-pick]")) b.addEventListener("click", () => { takeOver(); if (island) { island.pickup(+b.dataset.pick); islandWait = 0; } syncUi(); });
q("#stage").addEventListener("input", (e) => { takeOver(); S.stage = +e.target.value; G.setStage(S.stage); syncUi(); });
let frame = 0, last = 0;
function tick(t) {
  const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
  const sdt = dt * (S.slow ? 0.25 : 1);
  S.t += sdt;
  // the grid's own fixed clock: whole 5 ms steps, the remainder carried to the next frame
  S.acc += sdt; let n = Math.floor(S.acc / GRIDC.DT + 1e-9); S.acc -= n * GRIDC.DT; if (n > GRIDC.MAXSTEPS) { n = GRIDC.MAXSTEPS; S.acc = 0; }
  tourTick(sdt);
  while (S.replayQ && S.replayQ.length && G.t >= S.replayQ[0].t - 1e-9) { const e = S.replayQ.shift(); if (e.kind === "trip") G.trip(e.arg); else G.loseTie(); }
  G.step(n);
  if (S.rec && !G.dark) S.nadir = Math.min(S.nadir, G.f);
  while (seen < G.log.length) onLog(G.log[seen++]);
  stepIsland(sdt);
  GTST.running = !!island && island.phase === "crank" && !island.tripped;
  if (GTST.hat === "fly") { GTST.hatT += sdt; if (GTST.hatT > 0.9) GTST.hat = "off"; }
  if (camUntil && S.t > camUntil) look("all");
  HUD.update(G, island, S.t);
  { const isl = island && island.units.length > 0 && !island.tripped; SND.update(G.dark ? (isl ? island.f : 0) : G.f, G.dark && !isl, sndEv); sndEv = []; }
  readout.textContent = G.dark ? (island ? island.f.toFixed(2) + " Hz · island" : "0 Hz · dark") : G.f.toFixed(2) + " Hz · " + fmtMW(G.loadMW) + " MW";
  syncUi();
  draw(sdt);
  frame = requestAnimationFrame(tick);
}
newGrid("evening");
if (S.touring) startCase(0); else say("Evening peak: 30 GW, 35 coal units spinning at 50 Hz. Trip something.");
syncUi();
frame = requestAnimationFrame(tick);
window.__fig = { E, S, L, get grid() { return G; }, get island() { return island; }, get gertie() { return GTST; }, act: (a) => { if (a !== "sound" && a !== "tour") takeOver(); ACT[a](); syncUi(); } };
`;

const stage = stageHtml({
  W, H, fig: "Fig 39", title: "Grid collapse", xray: false, extra: '<div class="gr-meter" aria-hidden="true"></div>',
  label: "A made-up country at night on a plinth: six coal stations with cooling towers, a nuclear station on the coast, a pumped storage dam in the mountains with Gertie the cow on a treadmill beside it, gas turbines, a wind farm, a solar farm, pylons and four lit towns. A meter shows the grid frequency.",
  keysHelp: "Grid collapse: drag to rotate. Use the controls below to trip power stations, switch the load shedding relays off and black start the grid.",
});
const CONTROLS = `<div class="ctl" role="group" aria-label="Controls">
  <div class="ctl-row"><span class="ctl-label">Scene</span><button type="button" data-scene="evening" aria-pressed="true">Evening peak<small>30 GW, coal heavy</small></button><button type="button" data-scene="midday" aria-pressed="false">Midday<small>26 GW, 6 GW solar</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Trip</span><button type="button" data-act="trip1">One unit<small>722 MW</small></button><button type="button" class="danger" data-act="trip3">Three units<small>2,166 MW</small></button><button type="button" data-act="tie">Interconnector<small>1,000 MW in</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Relays</span><button type="button" data-relays="on" aria-pressed="true">Armed<small>13 stages</small></button><button type="button" class="danger" data-relays="off" aria-pressed="false">Off<small>no auto shedding</small></button></div>
  <div class="ctl-row"><span class="ctl-label">Batteries</span><button type="button" data-batt="off" aria-pressed="true">None</button><button type="button" data-batt="on" aria-pressed="false">500 MW<small>in half a second</small></button></div>
  <div class="ctl-row wide"><span class="ctl-label">Scheduled</span><div class="slide"><input type="range" id="stage" min="0" max="8" step="1" value="0" aria-label="Scheduled load shedding stage, set ahead of time"></div><output id="stage-out">None</output></div>
  <div class="ctl-row wide" data-sec="black" hidden><span class="ctl-label">Black start</span><button type="button" class="go" data-act="blackstart">Black start<small>from nothing</small></button><span data-sec="pick" hidden><button type="button" data-pick="100">Pick up 100 MW</button><button type="button" data-pick="200">200 MW</button><button type="button" class="danger" data-pick="400">400 MW</button></span></div>
  <div class="ctl-row wide"><span class="ctl-label">Run</span><button type="button" data-act="reset">Reset</button><button type="button" data-act="slow" aria-pressed="false">Slow-mo<small>quarter speed</small></button><button type="button" data-act="replay">Replay<small>the last event</small></button><button type="button" data-act="tour" aria-pressed="true">Demo tour</button><button type="button" data-act="sound" aria-pressed="false">Sound</button></div>
</div>`;
const CSS = [
  ".gr-meter{position:absolute;left:14px;top:40px;width:236px;padding:8px 10px 9px;border-radius:12px;background:color-mix(in srgb,var(--anatomy-page) 78%,transparent);border:1px solid var(--mk-line);font:500 11px/1.35 ui-monospace,Menlo,monospace;color:var(--anatomy-mid);pointer-events:none;backdrop-filter:blur(3px)}",
  ".gr-top{display:flex;gap:6px;align-items:flex-start}.gr-dial{width:96px;flex:none}.gr-nums{display:flex;flex-direction:column;min-width:0}",
  ".gr-nums span{white-space:nowrap}.gr-fl{margin-bottom:3px}.gr-f{font:700 22px/1 ui-monospace,Menlo,monospace;color:var(--anatomy-strong)}",
  ".gr-track{fill:none;stroke:var(--mk-line);stroke-width:6}.gr-ok{fill:none;stroke:#3fbf73;stroke-width:6}.gr-shed{fill:none;stroke:#e5a33a;stroke-width:6;opacity:.7}.gr-cliff{fill:none;stroke:#e2453a;stroke-width:6}",
  ".gr-tick{stroke:#e2453a;stroke-width:1.2}.gr-num{font:600 8px ui-monospace,Menlo,monospace;fill:var(--anatomy-mid);text-anchor:middle}.gr-needle{stroke:var(--anatomy-strong);stroke-width:2.4;stroke-linecap:round}.gr-hub{fill:var(--anatomy-strong)}",
  ".gr-chart{display:block;width:100%;height:46px;margin-top:4px;border-radius:6px;background:color-mix(in srgb,var(--mk-line) 35%,transparent)}.gr-trace{fill:none;stroke:var(--anatomy-strong);stroke-width:1.4;vector-effect:non-scaling-stroke}",
  ".gr-l50{stroke:#3fbf73;stroke-width:1;vector-effect:non-scaling-stroke;opacity:.6}.gr-lshed{stroke:#e5a33a;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}.gr-lcliff{stroke:#e2453a;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}",
  ".gr-lamps{display:grid;grid-template-columns:repeat(13,1fr);gap:2px;margin-top:5px}.gr-lamps i{font:600 8px/14px ui-monospace,Menlo,monospace;font-style:normal;text-align:center;border-radius:3px;background:color-mix(in srgb,var(--mk-line) 60%,transparent);color:var(--anatomy-mid)}.gr-lamps i.on{background:#e2453a;color:#fff}",
  ".gr-meter[data-state=shed] .gr-f{color:#e5a33a}.gr-meter[data-state=cliff] .gr-f,.gr-meter[data-state=dark] .gr-f{color:#e2453a}",
  ".ctl button.go{border-color:#3fbf73}",
  "@media (max-width:560px){.gr-meter{left:8px;top:34px;width:146px;padding:6px 7px;font-size:9.5px}.gr-dial{width:54px}.gr-f{font-size:15px}.gr-bal,.gr-use,.gr-inert{display:none}.gr-chart{height:26px}.gr-lamps i{font-size:6.5px;line-height:11px}.mk-read{display:none}.mk-hint{display:none}.mk-story{top:auto;bottom:52px;left:10px;right:10px}}",
].join("");
const foot = footHtml({
  theme, slug: "grid",
  real: "the frequency physics: the swing equation with the inertia of what is spinning (wind and solar have none), load easing off as frequency falls, 4 % governors capped at the fast reserve (650 MW at peak, 850 MW off-peak, in within 10 s) and a regulating reserve after it; the South African Grid Code's 13 automatic load shedding stages from 49.2 to 47.8 Hz with 0.2 s delays, the interconnector at 49.0 Hz, the pumps at 49.5 Hz and the gas turbines at 49.4 Hz; 722 MW units, with three of them as the credible multiple trip; scheduled stages of up to 1,000 MW; a black start that has to hold 49 to 51 Hz.",
  made: "this country and everything in it; the dispatch; one frequency for the whole grid (no power flows or voltages, so it cannot split in two); load damping 1.5; generators giving up below 47.5 or above 51.5 Hz; the batteries; the gas turbines' load-up; a scheduled stage held as spinning reserve; the black start's block sizes and its first town, and its clock, which is compressed. Gertie's treadmill is the one made-up joke. A toy, not a grid study.",
});
const name = theme === "light" ? "light.html" : "index.html";
writeFileSync(join(HERE, name), pageMk2({
  k, title: "Grid collapse", fig: "Fig 39", hint: "Trip a power station", theme, W, H, stage, controls: CONTROLS, css: CSS, foot,
  caption: "Every generator on a grid spins in step, at 50 turns of the field a second. Lose a power station and the rest slow down together, at a rate set by how much is spinning, until the governors catch up. If they cannot, relays drop suburbs, 2 % then 5 % of the load at a time, to save the rest. Scheduled load shedding exists so that this almost never has to happen.",
  script: LIVE.replace("__DATA__", JSON.stringify(DATA)),
}));
console.log("wrote", name);
