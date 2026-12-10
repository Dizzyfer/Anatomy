// ===================== the page: the scene, the meter, the words, the camera and the controls =====================
// Concatenated after the engine and the modules by build.mjs, so it can use everything they define. LIVE-safe: no
// backticks, no dollar-brace, no backslashes.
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
let li = 0;
for (const [a, b] of L.lines) { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 0; i < n; i++) { const p = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], q = [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n]; WIRES.push([p, q, li]); } li++; }
// ---- the black start, drawn: what the island has lit, and the wave that brings the rest back ----
const RS = makeRestore(L), PH = Object.fromEntries(ISLAND.PHASES.map((p, i) => [p, i]));
const near2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
const PATHW = RS.pathSegs.map(([a, b]) => WIRES.findIndex((w) => (near2(w[0], a) && near2(w[1], b)) || (near2(w[0], b) && near2(w[1], a))));
const nodeAt = (p) => { const s0 = L.stations.find((x) => near2([x.x, x.y], p)); if (s0) return s0.id; const t0 = L.towns.find((x) => near2([x.x, x.y], p)); return t0 ? t0.id : null; };
const LINE_ENDS = L.lines.map(([a, b]) => [nodeAt(a), nodeAt(b)]);
const BLOCKS = {}; for (const t of L.towns) for (const sb of t.suburbs) BLOCKS[sb.id] = sb.blocks;
const PHASE_S = { crank: 5, hydro: 3, line: 4.5, aux: 1, coal: 5 };
let WAVE = new Set(), WF_ON = new Set();
const phi = () => (island && !island.tripped ? PH[island.phase] : -1);
const lineFrac = () => (phi() > PH.line ? 1 : phi() === PH.line ? Math.min(1, islandWait / PHASE_S.line) : 0);
const unitState = (u) => {
  if (!G.dark) return u.online ? "run" : u.kind === "gas" ? "standby" : "off";
  if (S.wave) return WF_ON.has(u.id) && WAVE.has(u.station) ? "run" : "off";
  if (u.id === "P-1" && phi() >= PH.hydro) return "run";
  if (u.id === "C4-1" && phi() >= PH.aux) return (island.sync && island.sync.closed) || phi() >= PH.towns ? "run" : "standby";
  return "off";
};
// load shed by hand goes dark too: the next stages' suburbs in order, as many as the MW shed covers
const handDark = () => {
  const out = new Set(); let left = G.manualShedMW;
  for (let n = 1; n <= 13 && left > 1e-9; n++) { if (G.stagesFired.includes(n)) continue; out.add(n); left -= (GRIDC.UFLS[n - 1].pct / 100) * G.fleet.loadMW; }
  return out;
};
let HD = new Set();
const subLit = (sb) => {
  if (G.dark) return S.wave > 0 && WAVE.has(sb.id.split("-")[0]) && (typeof sb.stage === "number" || +sb.stage.slice(5) > G.scheduledMW / 1000);
  if (sb.stage === 0) return true;
  if (typeof sb.stage === "number") return !G.stagesFired.includes(sb.stage) && !HD.has(sb.stage);
  return +sb.stage.slice(5) > G.scheduledMW / 1000;
};
// in the dark: stations on their batteries, then the island growing from the dam
function drawIsland() {
  const i = phi(), P = [-34, 8.6], C4 = L.stations.find((x) => x.id === "C4");
  if (!island && !S.wave) for (const st of L.stations) if (st.units.length) E.sprite([st.x, st.y, 2.4], 0.9, "#ffb020", 0.25 + 0.2 * Math.sin(S.t * 3 + st.x), true, 1);
  if (island && island.phase === "crank") { const a = [GT_POS[0], GT_POS[1], 0.6], b = [-30, 8.6, 0.8], u = (S.t * 1.4) % 1; E.sprite([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0.7], 0.55, "#7fd6ff", 0.9, true, 1); if (islandWait > PHASE_S.crank - 1) E.sprite([-31, 9.2, 2.2], 1.4 * (islandWait - PHASE_S.crank + 1), "#c8ccd2", 0.5, false, 0); }
  if (i >= PH.hydro || S.wave) {
    E.sprite([P[0], P[1], 1.0], 3.2, "#ffc36b", 0.45, true, 1);
    for (let k = 0; k < 4; k++) { const u = (S.t * 0.8 + k / 4) % 1; E.sprite([-33.5, 13.6 - 4 * u, 4.8 - 4 * u], 0.5, "#8fd3ff", 0.8, true, 1); }
  }
  if (i === PH.line) { const f = lineFrac(), n = RS.pathSegs.length, k = Math.min(n - 1, Math.floor(f * n)), w = RS.pathSegs[k], u = f * n - k; E.sprite([w[0][0] + (w[1][0] - w[0][0]) * u, w[0][1] + (w[1][1] - w[0][1]) * u, 2.2], 1.2, "#fff2b0", 0.95, true, 1); }
  if (i >= PH.aux && !S.wave) for (let k = 0; k < island.auxIdx; k++) E.sprite([C4.x - 3 + k * 1.5, C4.y - 3.4, 0.6], 0.7, "#7fe0a0", 0.9, true, 1);
  if (i === PH.coal && !(island.sync && island.sync.closed)) { E.sprite([C4.x - 1.2, C4.y - 1.3, 2.2], 3.4 + 0.5 * Math.sin(S.t * 5), "#ff7a2e", 0.6, true, 1); E.sprite([C4.x - 1.2, C4.y - 1.3, 6.6], 1.2 + 0.3 * Math.sin(S.t * 7), "#ffb060", 0.7, true, 1); }
  if (i >= PH.towns && !S.wave) {
    const n = RS.housesLit(island.restoredMW);
    for (const [sid, k] of RS.t4Order.slice(0, n)) { const b = BLOCKS[sid][k]; E.sprite([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4] + 0.2], 1.1, "#ffb45a", lightTheme ? 0.6 : 0.85, true, 1); E.sprite([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4] + 0.35], 0.42, "#ffc36b", 0.7, true, 1); }
  }
}
function draw(dt) {
  HD = handDark();
  if (S.wave) WAVE = RS.waveAt(S.wave);
  const objs = [{ cache: "static", rev: 0, parts: M.static }];
  for (const u of G.fleet.units) { const st = unitState(u); objs.push({ cache: "u" + u.id, rev: st, parts: () => M.unitParts(u.id, st) }); }
  for (const t of L.towns) for (const sb of t.suburbs) { const lit = subLit(sb); objs.push({ cache: "s" + sb.id, rev: lit ? 1 : 0, parts: () => M.suburbParts(sb.id, lit) }); }
  // wind turbines: towers cached, blades turning while the grid is up
  const spin = !G.dark || (S.wave && WAVE.has("W")) ? S.t * 1.6 : 0, blades = [];
  for (const w of TURB) {
    blades.push(cyl(w.x, w.y, 0.12, 0, w.z, M.COL.blade, 8, { mat: "satin" }));
    for (let k = 0; k < 3; k++) { const a = spin + (k * 2 * Math.PI) / 3; blades.push(tube([[w.x, w.y - 0.2, w.z], [w.x, w.y - 0.2 + 0, w.z + 0], [w.x + Math.cos(a) * 1.6, w.y - 0.2, w.z + Math.sin(a) * 1.6]], 0.07, M.COL.blade, { seg: 4, mat: "satin" })); }
  }
  objs.push({ parts: blades });
  for (const o of TREAD.objs(S.t, GTST)) objs.push(o);
  E.render(objs);
  const live = !G.dark, LIVEC = lightTheme ? "#3c4148" : "#8f9aa6", HOT = "#ffd27a";
  const lit = new Set(PATHW.slice(0, RS.pathLit(lineFrac())));
  WIRES.forEach(([p, q, k], i) => {
    const on = live || (S.wave && LINE_ENDS[k].every((id) => id && WAVE.has(id))) || lit.has(i);
    E.line([p[0], p[1], 2.2], [q[0], q[1], 2.2], lit.has(i) && !live ? 1.8 : 1.1, lit.has(i) && !live && !S.wave ? HOT : on ? LIVEC : "#3a3d42", on ? 0.95 : 0.5);
  });
  if (G.dark) drawIsland();
  // street lights: a warm point over every lit block
  for (const t of L.towns) for (const sb of t.suburbs) { if (!subLit(sb)) continue; for (const b of sb.blocks) E.sprite([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4] + 0.35], 0.42, "#ffc36b", lightTheme ? 0.45 : 0.7, true, 1); }
  // steam from every running coal unit's tower
  for (const pl of M.plumes) { const u = G.fleet.units.find((x) => x.id === pl.unitId); if (unitState(u) !== "run") continue; for (let k = 0; k < 3; k++) { const ph = (S.t * 0.25 + k / 3 + pl.p[0] * 0.13) % 1; E.sprite([pl.p[0] + ph * 1.2, pl.p[1] + ph * 0.6, pl.p[2] + ph * 3], 0.6 + ph * 1.4, lightTheme ? "#ffffff" : "#c8ccd2", (1 - ph) * 0.35, false, 0); } }
  // a red ring where load just went
  for (const f of flags) { if (f.quiet) continue; const age = 1.8 - (f.until - S.t); E.sprite(f.p, 2 + age * 2.5, "#ff4b3e", Math.max(0, 0.55 * (1 - age / 1.8)), true, 1); }
  // midday: the solar farm glints in proportion to what it is making
  if (!G.dark && G.fleet.solarMW > 0) { const so = L.stations.find((x) => x.kind === "solar"), a = G.fleet.solarMW / 12000; for (let k = 0; k < 6; k++) E.sprite([so.bb[0] + 1.2 + (k % 3) * 3.4, so.bb[2] + 1.4 + Math.floor(k / 3) * 3.2, 0.9], 0.9 + 0.4 * Math.sin(S.t * 2 + k), "#fff6d0", 0.25 + 0.5 * a, true, 1); }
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
  if (e.kind === "tripMany") {
    const s0 = stationOf(e.what[0]), n = e.what.length;
    say("<b>" + s0.name + "</b>: " + (n === 1 ? "unit " + e.what[0].split("-")[1] + " trips." : ["", "", "two", "three", "four", "five", "six"][n] + " units trip together.") + " " + fmtMW(e.mw) + " MW gone.");
    look(s0.id, 2); S.ofWarned = false;
  }
  else if (e.kind === "ufls") { sndEv.push("ufls"); say("Below <b>" + GRIDC.UFLS[e.what - 1].f.toFixed(2) + " Hz</b> for 0.2 s: load shedding <b>stage " + e.what + "</b> drops " + GRIDC.UFLS[e.what - 1].pct + " % of the load. A suburb goes dark."); flagSuburb(e.what, "Stage " + e.what + ", " + GRIDC.UFLS[e.what - 1].pct + " %"); }
  else if (e.kind === "tie") say("Below 49.0 Hz for half a second: the <b>interconnector</b> trips. Another " + fmtMW(e.mw || GRIDC.IMPORT) + " MW gone.");
  else if (e.kind === "tieManual") { say("The <b>interconnector</b> trips: " + fmtMW(e.mw) + " MW of import gone at once."); look("all"); S.ofWarned = false; }
  else if (e.kind === "shed") { say("You shed <b>" + fmtMW(e.mw) + " MW</b> by hand. " + fmtMW(G.manualShedMW) + " MW off so far."); flagSuburb(null, fmtMW(e.mw) + " MW shed"); }
  else if (e.kind === "cloud") { say("A <b>cloud</b> bank: " + fmtMW(GRIDC.CLOUD.MW) + " MW of solar fades over " + GRIDC.CLOUD.s + " s. Solar has no inertia, so nothing slows the fall but what is spinning."); look("S", 3); S.ofWarned = false; }
  else if (e.kind === "pumps") say("Below 49.5 Hz for 10 s: the pumped storage pumps stop, " + fmtMW(G.fleet.pumpMW) + " MW less load.");
  else if (e.kind === "gt") say("Below 49.4 Hz for 20 s: the <b>gas turbines</b> are started. They synchronise in about two minutes and load up over five.");
  else if (e.kind === "batt") say("Below 49.8 Hz: the <b>batteries</b> push 500 MW in half a second.");
  else if (e.kind === "battEmpty") say("The <b>batteries</b> are empty: 250 MWh used.");
  else if (e.kind === "blackout") { if (GTST.hat === "on") { GTST.hat = "fly"; GTST.hatT = 0; } say("<b>Blackout.</b> The " + e.what + " and every generator protected itself. Nothing is turning. Press <b>Black start</b>."); look("all"); }
}
// a ring and a label on the stage where load went: the suburb of a stage, or (shed by hand) the next suburb in line
const flags = [];
function flagSuburb(stage, text) {
  let sb = null;
  for (const t of L.towns) for (const x of t.suburbs) if (stage ? x.stage === stage : !sb && typeof x.stage === "number" && x.stage > 0 && !G.stagesFired.includes(x.stage)) sb = sb || x;
  if (!sb) return;
  const bs = sb.blocks, c = [bs.reduce((a, b) => a + (b[0] + b[1]) / 2, 0) / bs.length, bs.reduce((a, b) => a + (b[2] + b[3]) / 2, 0) / bs.length, 1.2];
  const el = document.createElement("div"); el.className = "gr-flag"; el.textContent = text; stage0.appendChild(el);
  flags.push({ p: c, until: S.t + 1.8, el });
}
const stage0 = stage;
const cvs = () => stage.querySelector("canvas");
// map points: the engine draws a D.W x D.H picture fitted into the canvas; these turn its pixels into page pixels and back
function toCss(p) { const r = cvs().getBoundingClientRect(), s = Math.min(r.width / D.W, r.height / D.H), a = E.project(p); return [r.left + r.width / 2 + (a[0] - D.W / 2) * s, r.top + r.height / 2 + (a[1] - D.H / 2) * s]; }
function fromCss(x, y) { const r = cvs().getBoundingClientRect(), s = Math.min(r.width / D.W, r.height / D.H); return [D.W / 2 + (x - r.left - r.width / 2) / s, D.H / 2 + (y - r.top - r.height / 2) / s]; }
const DAYNAME = { evening: "Evening peak", midday: "Midday", night: "Night" };
const dayNow = () => (S.challenge && S.challenge.r ? ROUNDS[S.challenge.round].day : S.scene);
const unitsBy = () => G.fleet.units.filter((u) => u.online && u.kind === "coal");
// every action is recorded with the state just before the first one, so Replay can run it again exactly
function apply(kind, arg) {
  if (kind === "trip") G.tripMany(arg);
  else if (kind === "tie") G.loseTie();
  else if (kind === "relays") { S.relays = arg; G.setUfls(arg); }
  else if (kind === "batt") { S.batt = arg; G.setBatteries(arg); }
  else if (kind === "shed") G.shedNow();
  else if (kind === "cloud") G.cloud();
}
function rec(kind, arg) {
  if (G.dark) return;
  const event = kind === "trip" || kind === "tie" || kind === "shed" || kind === "cloud";
  if (!S.rec && event) { S.acc = 0; S.rec = { snap: G.snapshot(), scene: S.scene, ov: Object.assign({}, S.ov), set: { relays: S.relays, batt: S.batt, stage: S.stage }, ev: [] }; S.lastRec = S.rec; S.nadir = 99; }
  if (S.rec) S.rec.ev.push({ t: G.t, kind, arg });
  apply(kind, arg);
}
const ACT = {
  trip1() { const u = unitsBy()[Math.floor(unitsBy().length / 2)]; if (u) rec("trip", [u.id]); },
  trip3() { const by = {}; for (const u of unitsBy()) (by[u.station] = by[u.station] || []).push(u); const st = Object.values(by).sort((a, b) => b.length - a.length)[0] || []; if (st.length) rec("trip", st.slice(0, 3).map((u) => u.id)); },
  tie() { rec("tie"); },
  replay() {
    const r = S.lastRec;
    if (!r) { say("Nothing to replay yet: trip something first."); return; }
    S.relays = r.set.relays; S.batt = r.set.batt; S.stage = r.set.stage; q("#stage").value = String(S.stage);
    S.ov = Object.assign({}, r.ov); newGrid(r.scene, false, true); G.restore(r.snap); S.acc = 0; S.nadir = 99;
    S.lastRec = r; S.rec = { snap: r.snap, scene: r.scene, ov: r.ov, set: r.set, ev: [] }; S.replayQ = r.ev.slice(); seen = G.log.length;
    say("Replay: the same moment, the same physics, the same result.");
  },
  tour() { if (S.touring) takeOver(); else { S.touring = true; S.tourT0 = 0; startCase(0); } },
  reset() { newGrid(S.scene); S.lastRec = null; say("Reset. Pick a day, set it up, then break something."); },
  slow() { S.slow = !S.slow; },
  shed() { rec("shed"); },
  cloud() { rec("cloud"); },
  challenge() { if (S.challenge) chLeave(); else chEnter(); },
  sound() { S.sound = !S.sound; if (S.sound) SND.on(); else SND.off(); },
  blackstart() { if (!G.dark || island || S.wave) return; island = makeIsland(); island.next(); islandWait = 0; camFor = null; look("P"); },
};
function newGrid(scene, keepHat, keepRec) {
  if (!keepHat) { GTST.hat = "on"; GTST.hatT = 0; }
  if (scene !== S.scene && !keepRec) S.lastRec = null;
  S.scene = scene; G = makeGrid(scene, S.ov); seen = 0; island = null; S.wave = 0; camFor = null; HUD.reset(); S.rec = null; S.replayQ = null; S.nadir = 99; S.ofWarned = false;
  for (const f of flags.splice(0)) f.el.remove();
  setSliders();
  G.setUfls(S.relays); G.setBatteries(S.batt); G.setStage(S.stage);
  look("all");
}
S.ov = {};
// the sliders show the day the grid was set up for; moving one rebuilds the dispatch, but only while all is calm
const SL = { "s-load": "loadMW", "s-solar": "solarMW", "s-wind": "windMW", "s-import": "importMW" };
const gw = (mw) => (mw / 1000).toFixed(mw % 1000 ? 1 : 0) + " GW";
function setSliders() { const d = G.fleet.day; for (const [id, k] of Object.entries(SL)) { q("#" + id).value = String(d[k]); q("#" + id + "-out").textContent = gw(d[k]); } }
for (const [id, k] of Object.entries(SL)) q("#" + id).addEventListener("input", (ev) => {
  takeOver();
  const v = +ev.target.value;
  if (!G.calm() || (k === "solarMW" && S.scene !== "midday")) { setSliders(); syncUi(); return; }
  const ov = Object.assign({}, S.ov, { [k]: v }), F = makeFleet(S.scene, ov);
  if (F.short > 0) { setSliders(); say("Not enough machines for that: every unit flat out is still " + fmtMW(F.short) + " MW short."); syncUi(); return; }
  S.ov = ov; newGrid(S.scene, true);
  const coal = G.fleet.units.filter((u) => u.online && u.kind === "coal").length;
  say({ loadMW: "Demand ", solarMW: "Solar ", windMW: "Wind ", importMW: "Import " }[k] + "<b>" + gw(v) + "</b>: " + coal + " coal units spinning, inertia " + G.inertiaGWs.toFixed(0) + " GW·s, fast reserve " + fmtMW(Math.min(fleetHeadroomMW(G.fleet), G.fleet.day.fastMW)) + " MW.");
  syncUi();
});
S.relays = true; S.batt = false; S.stage = 0; S.slow = false; S.sound = false; S.acc = 0; S.nadir = 99; S.lastRec = null;
// ---- the demo tour: the four measured cases (tour.js), then the black start, then round again ----
S.touring = !matchMedia("(prefers-reduced-motion: reduce)").matches; S.tourCase = -1;
let TT = 0, plan = [];
function startCase(i) {
  const c = TOUR[i];
  S.tourCase = i; TT = 0;
  S.relays = c.setup.ufls; S.batt = c.setup.batt; S.stage = c.setup.stage; q("#stage").value = String(S.stage);
  newGrid(c.scene, false, true);
  say(c.say[0]);
  S.ov = Object.assign({}, c.set || {});
  const byT = {}; for (const e of c.events) (byT[e.t] = byT[e.t] || []).push(e);
  plan = Object.entries(byT).map(([t, es]) => ({ at: +t, fn: () => { const ids = es.filter((e) => e.do === "trip").map((e) => e.arg); if (ids.length) rec("trip", ids); if (es.some((e) => e.do === "loseTie")) rec("tie"); } }));
  if (c.id !== "D") plan.push({ at: 7.5, fn: () => say(c.say[1]) }, { at: 12, fn: () => startCase(i + 1) });
  S.tourT0 = S.tourT0 || S.t;
}
function tourTick(dt) {
  if (!S.touring || S.tourCase < 0) return;
  TT += dt;
  for (const p of plan) if (!p.done && TT >= p.at) { p.done = true; p.fn(); }
  if (TOUR[S.tourCase].id !== "D") return;
  // D: say what happened, then black start, pick the first town up in 100 MW blocks, and go round again
  const c = TOUR[S.tourCase];
  if (G.dark && !S.tDark) S.tDark = TT;
  if (S.tDark && !island && G.dark) { if (TT - S.tDark > 1 && TT - S.tDark < 5) say(c.say[1]); if (TT - S.tDark > 5 && !S.tSaid2) { S.tSaid2 = TT; say(c.say[2]); } if (S.tSaid2 && TT - S.tSaid2 > 3) ACT.blackstart(); }
  if (island && island.phase === "towns" && island.ready()) { if ((S.tPicks = (S.tPicks || 0) + 1) <= 1) island.pickup(100); else { island.autoFinish(600); say("The rest of the first town comes back the same way, 100 MW at a time, each once the island has settled: fast-forwarded here."); } islandWait = 0; }
  if (S.tDark && !G.dark && !island) { if (!S.tBack) S.tBack = TT; if (TT - S.tBack > 4) { S.tLoop = S.t - S.tourT0; S.tourT0 = S.t; S.tDark = S.tBack = S.tSaid2 = S.tPicks = 0; startCase(0); } }
}
function takeOver() { if (S.touring) { S.touring = false; S.tourCase = -1; plan = []; S.tDark = S.tBack = S.tSaid2 = S.tPicks = 0; } }
// island: walk the phases on its own clock, then the towns are picked up by hand
const PHASE_SAY = {
  crank: "Black start. The pumped storage station's diesel will not turn over, so Gertie runs the treadmill generator and gives it the kick. <b>Supercow. The one made-up joke.</b>",
  hydro: "One pumped storage unit spins up on its own: <b>333 MW</b> and 0.8 GW·s of inertia. The only lit thing in the country.",
  line: "It charges a dead line towards coal station 4. In real life this is the hard step: an unloaded line makes reactive power and the far end's voltage climbs. This model has no voltages, so here it simply lights up.",
  aux: "Coal station 4's own fans, pumps and mills: 15, 15 and 10 MW, each started once the island has settled from the last (four times faster here). Each one is a dip.",
  coal: "A coal unit's boiler is fired (hours, in real life) and the turbine run up beside the island. The synchroscope shows its phase against the island's: the breaker closes only when they match.",
  towns: "Pick up the first town a block at a time, and let the island settle before the next. 50 MW holds 49 to 51 Hz, 100 MW dips below 49, 300 MW is too much.",
  done: "The first town is back. Now the rest comes back outward along the lines, station by station: in real life, over a day or so.",
};
function stepIsland(dt) {
  if (S.wave) {
    S.wave = Math.min(1, S.wave + dt / 8);
    if (S.wave >= 1) { S.wave = 0; newGrid(S.scene, true); say("Restored. Everything you see came back in hours, compressed into seconds here."); }
    return;
  }
  if (!island) return;
  const was = island.phase, aux0 = island.auxIdx;
  // the auxiliaries wait for the island to settle between starts: that stretch runs four times faster here
  const ff = island.phase === "aux" ? 4 : 1;
  island.step(Math.max(1, Math.round((dt * ff) / GRIDC.DT)));
  if (island.tripped) { say("Too much at once: the island fell below 47.5 Hz and tripped. Everything it had lit goes dark. Press <b>Black start</b> to go again."); return; }
  if (island.auxIdx > aux0) { const C4 = L.stations.find((x) => x.id === "C4"), el = document.createElement("div"); el.className = "gr-flag ok"; el.textContent = ["fans", "pumps", "mills"][island.auxIdx - 1] + " " + ISLAND.AUX[island.auxIdx - 1] + " MW"; stage0.appendChild(el); flags.push({ p: [C4.x - 3 + (island.auxIdx - 1) * 1.5, C4.y - 3.4, 1], until: S.t + 1.8, el, quiet: true }); }
  islandWait += dt;
  if (island.phase !== "towns" && island.phase !== "done" && islandWait > (PHASE_S[island.phase] || 2.6) && island.next()) islandWait = 0;
  if (island.phase !== was || camFor !== island.phase) islandCam();
  if (island.phase === "done" && islandWait > 2) {
    S.wave = 1e-4; WF_ON = new Set(makeFleet(S.scene, S.ov).units.filter((u) => u.online).map((u) => u.id)); island = null; look("all");
    say(PHASE_SAY.done);
    return;
  }
  say(PHASE_SAY[island.phase] + (island.phase === "towns" ? " " + fmtMW(island.restoredMW) + " of " + fmtMW(ISLAND.TOWN_MW) + " MW back." : ""));
}
// the camera follows the island: the dam, along the line, the coal station, the town
let camFor = null;
function islandCam() {
  camFor = island.phase;
  if (island.phase === "crank" || island.phase === "hydro") look("P");
  else if (island.phase === "aux" || island.phase === "coal") look("C4");
  else if (island.phase === "towns" || island.phase === "done") look("T4");
}
function lineCam() {
  if (!island || island.tripped || island.phase !== "line") return;
  const f = lineFrac(), n = RS.pathSegs.length, k = Math.min(n - 1, Math.floor(f * n)), w = RS.pathSegs[k], u = f * n - k;
  E.goal.off = [w[0][0] + (w[1][0] - w[0][0]) * u, w[0][1] + (w[1][1] - w[0][1]) * u, 0]; E.goal.zoom = 1.7; E.goal.offK = 0.08;
}
function hudExtra() {
  if (S.wave) { const n = [...WAVE].length, all = L.stations.length + L.towns.length; return { restored: { frac: n / all, text: "Coming back along the lines: " + Math.round((100 * n) / all) + " % of the stations and towns" } }; }
  if (island && !island.tripped && (island.phase === "towns" || island.phase === "done")) return { restored: { frac: island.restoredMW / ISLAND.TOWN_MW, text: fmtMW(island.restoredMW) + " of " + fmtMW(ISLAND.TOWN_MW) + " MW of the first town back" } };
  return {};
}
function syncUi() {
  const dark = G.dark, isl = !!island;
  for (const b of qa(".ctl button:not([data-tab]), .ctl input")) { const k = b.dataset.act || b.dataset.scene || b.dataset.relays || b.dataset.batt || b.id || b.type; b.disabled = dark && !["blackstart", "reset", "sound"].includes(k) && !b.dataset.pick; }
  q('[data-act="blackstart"]').disabled = !dark || isl || S.wave > 0;
  q('[data-act="blackstart"]').classList.toggle("pulse", dark && !isl && !S.wave);
  q("[data-sec=black]").hidden = !dark;
  q("[data-sec=pick]").hidden = !(isl && island.phase === "towns" && !island.tripped && island.restoredMW < ISLAND.TOWN_MW);
  if (isl) { const offer = island.offer(), ok = island.ready(); for (const b of qa("[data-pick]")) { b.hidden = !offer.includes(+b.dataset.pick); b.disabled = !ok; } }
  if (isl && island.tripped) q('[data-act="blackstart"]').disabled = false;
  for (const b of qa("[data-day]")) b.setAttribute("aria-pressed", String(b.dataset.day === dayNow()));
  q("[data-panel=break]").hidden = dark;
  const calm = G.calm(), lockNow = !calm && !dark;
  for (const id of Object.keys(SL).concat(["stage"])) q("#" + id).disabled = dark || !calm || (id === "s-solar" && S.scene !== "midday");
  q(".gr-locknote").hidden = !lockNow || !!S.challenge;
  q("#s-solar").title = S.scene !== "midday" ? "The sun's down: solar is only for midday" : "";
  q('[data-act="cloud"]').disabled = dark || G.fleet.solarMW < GRIDC.CLOUD.MW - 1e-9 || G.cloudLeft > 0;
  q('[data-act="shed"]').disabled = dark || G.lostMW - G.manualShedMW - G.sheddedMW <= 1e-9;
  q('[data-act="tie"]').disabled = dark || G.fleet.importMW <= 0;
  q("[data-tie]").textContent = fmtMW(G.fleet.importMW) + " MW in";
  if (S.challenge) for (const b of qa(".ctl button:not([data-tab]), .ctl input")) if (!(["reset", "tour", "sound", "challenge"].includes(b.dataset.act) || b.dataset.day)) b.disabled = true;
  q('[data-act="challenge"]').setAttribute("aria-pressed", String(!!S.challenge));
  q('.gr-tabs [data-tab="break"]').textContent = dark ? "Black start" : "Break";
  q(".gr-demo").hidden = !S.touring;
  for (const b of qa("[data-relays]")) b.setAttribute("aria-pressed", String((b.dataset.relays === "on") === S.relays));
  for (const b of qa("[data-batt]")) b.setAttribute("aria-pressed", String((b.dataset.batt === "on") === S.batt));
  q('[data-act="slow"]').setAttribute("aria-pressed", String(S.slow));
  q('[data-act="sound"]').setAttribute("aria-pressed", String(S.sound));
  q('[data-act="tour"]').setAttribute("aria-pressed", String(S.touring));
  q('[data-act="replay"]').disabled = G.dark || !S.lastRec;
  q("#stage-out").textContent = S.stage ? "Stage " + S.stage + ": " + fmtMW(S.stage * GRIDC.STAGE_MW) + " MW off" : "None";
}
for (const b of qa("[data-act]")) b.addEventListener("click", () => { const a = b.dataset.act; if (S.challenge && (a === "reset" || a === "tour")) chLeave(); if (a !== "sound" && a !== "tour") takeOver(); if (a === "blackstart" && island && island.tripped) island = null; ACT[a](); syncUi(); });
for (const b of qa("[data-day]")) b.addEventListener("click", () => { if (S.challenge) chLeave(); takeOver(); S.ov = {}; newGrid(b.dataset.day); say(b.dataset.day === "midday" ? "Midday: 6 GW of solar and 1 GW of pumping, so only 22 coal units spinning. Less inertia." : b.dataset.day === "night" ? "Night: 20 GW, the fewest units spinning." : "Evening peak: 30 GW, 35 coal units spinning."); syncUi(); });
for (const b of qa("[data-tab]")) b.addEventListener("click", () => { q(".ctl").dataset.tab = b.dataset.tab; for (const t of qa("[data-tab]")) if (t.tagName === "BUTTON") t.setAttribute("aria-pressed", String(t === b)); });
for (const b of qa("[data-relays]")) b.addEventListener("click", () => { takeOver(); rec("relays", b.dataset.relays === "on"); say(S.relays ? "Load shedding relays armed." : "Load shedding relays <b>switched off</b>. Nothing will shed automatically."); syncUi(); });
for (const b of qa("[data-batt]")) b.addEventListener("click", () => { takeOver(); rec("batt", b.dataset.batt === "on"); say(S.batt ? "Batteries on: 500 MW in half a second below 49.8 Hz." : "Batteries off."); syncUi(); });
for (const b of qa("[data-pick]")) b.addEventListener("click", () => { takeOver(); if (island) { island.pickup(+b.dataset.pick); islandWait = 0; } syncUi(); });
q("#stage").addEventListener("input", (e) => { takeOver(); if (G.setStage(+e.target.value)) { S.stage = +e.target.value; say(S.stage ? "Scheduled load shedding, <b>stage " + S.stage + "</b>: " + fmtMW(S.stage * GRIDC.STAGE_MW) + " MW off ahead of time, and the units back off to hold that much more in reserve." : "No scheduled load shedding."); } else e.target.value = String(S.stage); syncUi(); });
let frame = 0, last = 0;
function tick(t) {
  const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
  const sdt = dt * (S.slow ? 0.25 : 1);
  S.t += sdt;
  // the grid's own fixed clock: whole 5 ms steps, the remainder carried to the next frame
  S.acc += sdt; let n = Math.floor(S.acc / GRIDC.DT + 1e-9); S.acc -= n * GRIDC.DT; if (n > GRIDC.MAXSTEPS) { n = GRIDC.MAXSTEPS; S.acc = 0; }
  tourTick(sdt);
  while (S.replayQ && S.replayQ.length && G.t >= S.replayQ[0].t - 1e-9) { const e = S.replayQ.shift(); S.rec.ev.push(e); apply(e.kind, e.arg); }
  if (!chTick(sdt)) G.step(n);
  if (S.rec && !G.dark) S.nadir = Math.min(S.nadir, G.f);
  while (seen < G.log.length) onLog(G.log[seen++]);
  stepIsland(sdt);
  lineCam();
  GTST.running = !!island && island.phase === "crank" && !island.tripped;
  if (GTST.hat === "fly") { GTST.hatT += sdt; if (GTST.hatT > 0.9) GTST.hat = "off"; }
  if (camUntil && S.t > camUntil) look("all");
  HUD.update(G, island, S.t, hudExtra());
  { const isl = island && island.units.length > 0 && !island.tripped; SND.update(G.dark ? (isl ? island.f : 0) : G.f, G.dark && !isl, sndEv); sndEv = []; }
  if (!G.dark && !S.ofWarned && G.f > GRIDC.OVERF_WARN && G.manualShedMW > 0) { S.ofWarned = true; say("You shed more than was lost: <b>over-frequency</b>. The governors are backing off; past 51.5 Hz the generators trip."); }
  for (let i = flags.length - 1; i >= 0; i--) { const f = flags[i]; if (S.t > f.until) { f.el.remove(); flags.splice(i, 1); continue; } const c = toCss(f.p), r = stage.getBoundingClientRect(); f.el.style.left = (c[0] - r.left) + "px"; f.el.style.top = (c[1] - r.top) + "px"; }
  readout.textContent = DAYNAME[dayNow()] + " · " + (G.dark ? (island ? island.f.toFixed(2) + " Hz · island" : "0 Hz · dark") : G.f.toFixed(2) + " Hz · " + fmtMW(G.loadMW) + " MW");
  syncUi();
  draw(sdt);
  frame = requestAnimationFrame(tick);
}
newGrid("evening");
if (S.touring) startCase(0); else say("Evening peak: 30 GW, 35 coal units spinning at 50 Hz. Trip something.");
syncUi();
frame = requestAnimationFrame(tick);
// ---- Save the grid: five fixed rounds (challenge.js); the page shows them and keeps your best ----
const chEl = q(".gr-ch");
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: the best is not kept */ } } };
S.challenge = null;
function chEnter() {
  takeOver();
  S.challenge = { round: 0, results: [], r: null, state: "intro", keep: { scene: S.scene, ov: Object.assign({}, S.ov), relays: S.relays, batt: S.batt, stage: S.stage } };
  chShow(); syncUi();
}
function chStart(i) {
  const c = S.challenge; c.round = i; c.r = makeRound(i); c.state = "warn";
  G = c.r.g; seen = 0; island = null; S.wave = 0; HUD.reset(); S.rec = null; S.replayQ = null; S.lastRec = null; GTST.hat = "on"; GTST.hatT = 0;
  for (const f of flags.splice(0)) f.el.remove();
  look("all"); say("Round " + (i + 1) + ": " + ROUNDS[i].title + ". The load shedding relays are off. You have <b>Shed now</b> and the batteries, once.");
  chShow(); syncUi();
}
function chLeave() {
  const c = S.challenge; if (!c) return;
  S.challenge = null; chEl.hidden = true;
  S.relays = c.keep.relays; S.batt = c.keep.batt; S.stage = c.keep.stage; S.ov = c.keep.ov; q("#stage").value = String(S.stage);
  newGrid(c.keep.scene); syncUi();
}
function chTick(dt) {
  const c = S.challenge; if (!c || !c.r || (c.state !== "warn" && c.state !== "run")) return false;
  c.r.step(dt);
  if (c.r.phase === "run" && c.state === "warn") c.state = "run";
  if (c.r.phase === "done") { c.results.push(c.r.result); c.state = c.round === ROUNDS.length - 1 ? "final" : "result"; if (c.state === "final") { const tot = scoreOf(c.results), best = +(store.get("gr-best") || 0); if (tot > best) store.set("gr-best", String(tot)); } chShow(); syncUi(); }
  else chLive();
  return true;
}
const btn = (k, t, cls) => '<button type="button" data-ch="' + k + '"' + (cls ? ' class="' + cls + '"' : "") + ">" + t + "</button>";
function chShow() {
  const c = S.challenge; if (!c) { chEl.hidden = true; return; }
  chEl.hidden = false;
  const best = +(store.get("gr-best") || 0), R0 = c.r ? ROUNDS[c.round] : null;
  if (c.state === "intro") chEl.innerHTML = '<div class="gr-ch-card"><b>Save the grid</b><p>Gertie keeps the scoreboard. Five rounds, the same for everyone. The automatic load shedding relays are off: you have <b>Shed now</b> (500 MW a press, S key) and the batteries, once (B key). Keep the lights on for 60 s, frequency back above 49.5 Hz, shedding as little as you can.</p><p class="gr-ch-best">' + (best ? "Your best " + best.toLocaleString("en-GB") + " of 5,000." : "No best yet in this browser.") + "</p>" + btn("go", "Start round 1", "go") + "</div>";
  else if (c.state === "warn" || c.state === "run") chEl.innerHTML = '<div class="gr-ch-bar"><span class="gr-ch-t">Round ' + (c.round + 1) + " of 5: " + R0.title + '</span><span class="gr-ch-live"></span>' + btn("shed", "Shed now<small>500 MW · S</small>", "go") + btn("batt", "Batteries<small>once · B</small>") + "</div>";
  else {
    const x = c.results[c.results.length - 1], tot = scoreOf(c.results);
    let h = '<div class="gr-ch-card gr-ch-result"><b>Round ' + (c.round + 1) + ": " + (x.survived ? "Kept" : x.dark ? "Blackout" : "Not quite") + "</b><p>" + x.why + "</p><p>Round score " + scoreOf([x]).toLocaleString("en-GB") + ". Total " + tot.toLocaleString("en-GB") + " of " + (c.results.length * 1000).toLocaleString("en-GB") + ".</p>";
    if (c.state === "final") h += '<p class="gr-ch-best">' + (tot >= best && tot > 0 ? "A new best for this browser." : "Your best " + best.toLocaleString("en-GB") + ".") + " Five rounds: " + c.results.map((r) => (r.survived ? "kept" : "lost")).join(", ") + ".</p>" + btn("again", "Play again", "go") + btn("leave", "Back to free play");
    else h += btn("next", "Round " + (c.round + 2), "go") + btn("leave", "Leave");
    chEl.innerHTML = h + "</div>";
  }
  chLive();
}
function chLive() {
  const c = S.challenge; if (!c || !c.r) return;
  const live = chEl.querySelector(".gr-ch-live"); if (live) live.textContent = c.state === "warn" ? "In " + Math.max(0, CH.WARN_S - c.r.t).toFixed(0) + "…" : Math.max(0, CH.WARN_S + CH.RUN_S - c.r.t).toFixed(0) + " s to hold";
  const sb = chEl.querySelector('[data-ch="shed"]'), bb = chEl.querySelector('[data-ch="batt"]');
  if (sb) sb.disabled = c.state !== "run" || G.dark; if (bb) bb.disabled = c.r.battUsed || G.dark;
}
chEl.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-ch]"); if (!b || b.disabled) return;
  const c = S.challenge, k = b.dataset.ch;
  if (k === "go") chStart(0); else if (k === "next") chStart(c.round + 1); else if (k === "again") { c.results = []; chStart(0); } else if (k === "leave") chLeave();
  else if (k === "shed") { c.r.shed(); chLive(); } else if (k === "batt") { c.r.batt(); S.batt = true; chLive(); }
});
addEventListener("keydown", (ev) => {
  const c = S.challenge; if (!c) return;
  if (ev.key === "Escape") chLeave();
  else if ((ev.key === "s" || ev.key === "S") && c.state === "run") { c.r.shed(); chLive(); }
  else if ((ev.key === "b" || ev.key === "B") && c.r && c.state !== "intro") { c.r.batt(); chLive(); }
});
// the scene under the pointer: hover (or press and hold) to read, click a unit to trip it (shift: the whole station)
const tip = q(".gr-tip");
function describe(h) {
  if (!h) return "";
  if (h.kind === "unit") { const u = G.fleet.units.find((x) => x.id === h.id); return (stationOf(h.id).name + ", unit " + h.id.split("-")[1] + ": " + fmtMW(u.S) + " MW rating, " + (u.online ? "making " + fmtMW(u.P) + " MW, H " + u.H + " s" : u.kind === "gas" ? "standing by" : "off")) + (u.online && (u.kind === "coal" || u.kind === "nuclear") && !G.dark ? ". Click to trip it." : ""); }
  if (h.kind === "station") { const s0 = L.stations.find((s) => s.id === h.id), on = G.fleet.units.filter((u) => u.station === h.id && u.online); return s0.name + (on.length ? ": " + on.length + " units making " + fmtMW(on.reduce((a, u) => a + u.P, 0)) + " MW" : "") + (s0.kind === "solar" ? ": " + fmtMW(G.fleet.solarMW) + " MW, no inertia" : s0.kind === "wind" ? ": " + fmtMW(G.fleet.windMW) + " MW, no inertia" : "") + "."; }
  const sb = L.towns.flatMap((t) => t.suburbs).find((x) => x.id === h.id);
  return sb.stage === 0 ? "Town centre: never shed." : typeof sb.stage === "number" ? "Load shedding stage " + sb.stage + ": below " + GRIDC.UFLS[sb.stage - 1].f + " Hz, " + GRIDC.UFLS[sb.stage - 1].pct + " % of the load." : "Scheduled stage " + sb.stage.slice(5) + ": 1,000 MW, set ahead of time.";
}
function hover(x, y) { const h = pick(L, E.project, ...fromCss(x, y)), r = stage.getBoundingClientRect(); const t = describe(h); tip.hidden = !t; if (t) { tip.textContent = t; tip.style.left = Math.min(r.width - 230, x - r.left + 12) + "px"; tip.style.top = (y - r.top + 14) + "px"; } return h; }
let down = null, hold = 0;
stage.addEventListener("pointerdown", (ev) => { down = [ev.clientX, ev.clientY]; if (ev.pointerType !== "mouse") { clearTimeout(hold); hold = setTimeout(() => hover(ev.clientX, ev.clientY), 500); } });
stage.addEventListener("pointermove", (ev) => { if (down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) clearTimeout(hold); if (ev.pointerType === "mouse" && !down) hover(ev.clientX, ev.clientY); });
stage.addEventListener("pointerleave", () => { tip.hidden = true; });
stage.addEventListener("pointerup", (ev) => {
  clearTimeout(hold);
  const d = down; down = null;
  if (!d || Math.hypot(ev.clientX - d[0], ev.clientY - d[1]) > 5 || ev.target.closest(".mk-tools, button")) return;
  if (G.dark || island || S.challenge) return;
  const h = pick(L, E.project, ...fromCss(ev.clientX, ev.clientY));
  let ids = [];
  if (h && h.kind === "unit") { const u = G.fleet.units.find((x) => x.id === h.id); if (u.online && (u.kind === "coal" || u.kind === "nuclear")) ids = ev.shiftKey ? G.fleet.units.filter((x) => x.station === u.station && x.online).map((x) => x.id) : [u.id]; }
  else if (h && h.kind === "station" && ev.shiftKey) ids = G.fleet.units.filter((x) => x.station === h.id && x.online && (x.kind === "coal" || x.kind === "nuclear")).map((x) => x.id);
  if (ids.length) { takeOver(); rec("trip", ids); syncUi(); }
});
window.__fig = { E, S, L, toCss, get grid() { return G; }, get island() { return island; }, get gertie() { return GTST; }, act: (a) => { if (a !== "sound" && a !== "tour") takeOver(); ACT[a](); syncUi(); } };
