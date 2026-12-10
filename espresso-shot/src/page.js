// ===================== the page: the machine, the physics on it, the controls =====================
const q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)];
const stage = q(".es-stage"), note = stage.querySelector(".es-note"), shotLine = q("#shot");
const S = { t: 0, slow: false, sound: false, flushT: 0, lastDt: 0, events: [], said: "", lastShot: null };
const V = makeViewer(stage, { light: D.theme === "light" });
const hud = makeHud(q(".es-meter")), panel = makePanel(q(".es-puck")), sound = makeSound(window.AudioContext || window.webkitAudioContext);
const DEFAULTS = { doseG: 18, grindUm: 300, tiltMm: 0, distribution: "good", basket: "precision18", screen: "stock", scaleMonths: 0, pf: "spouted", pump: "vibe", opvSet: 9, pstat: 1.15 };
const PSTAT0 = MC.BOILER.pstat.slice();
// a warm machine, switched on 40 minutes ago and flushed: kept as a snapshot so a reset is instant
const snap = (m) => JSON.parse(JSON.stringify(m));
const WARM = snap(readyMachine({}, 2400, 5));
const freshMachine = () => Object.assign(makeMachine({}), snap(WARM));
let m, shot, parts, fx = null, gertie = null, milk = null;
const puckOpts = () => ({ doseG: parts.doseG, grindUm: parts.grindUm, tiltMm: parts.tiltMm, distribution: parts.distribution, basket: parts.basket, screen: parts.screen, scaleMonths: parts.scaleMonths, seed: 1 });
const idleShot = () => { const s = makeShot(m, makePuck(puckOpts())); s.done = true; s.idle = true; return s; };
function resetAll() {
  parts = Object.assign({}, DEFAULTS); MC.BOILER.pstat = PSTAT0.slice();
  m = freshMachine(); shot = idleShot(); S.flushT = 0; S.burstSaid = false; S.events = []; S.slowUntil = 0;
  if (fx) fx.reset(); if (gertie) gertie.reset(); milk = null;
  V.setCutaway(false); say("");
  syncInputs(); syncParts();
}
const say = (t) => { if (t !== S.said) { shotLine.innerHTML = t; S.said = t; } };
// ---------- what the controls do ----------
const locked = () => m.lever !== "rest" || S.flushT > 0;
function newShotIfUsed() {
  if (!shot.idle || !shot.portafilterIn) { shot = makeShot(m, makePuck(puckOpts())); }
  shot.idle = false; shot.done = false;
  S.shotStart = { parts: Object.assign({}, parts, { pump: m.pump }), m: snap(m), pstat: MC.BOILER.pstat.slice() }; // for an exact replay
}
function setLever(l) {
  if (l === m.lever) return;
  if (S.flushT > 0) return;
  if (l !== "rest" && m.lever === "rest") { newShotIfUsed(); shot.o.auto = false; say(l === "pre" ? "Lever half up: the inlet cracks open, the pump stays off. A gentle soak first." : "Lever up: the pump starts and pushes water through the heat exchanger to the group."); }
  if (l === "rest" && !shot.idle && !shot.done) finishShot();
  m.lever = l; if (shot.o.auto && l !== "rest") shot.o.auto = false;
}
function pull() {
  if (S.flushT > 0) return;
  if (m.lever !== "rest") { shot.o.auto = true; return; }
  newShotIfUsed(); shot.o.auto = true; shot.o.targetG = Math.round(parts.doseG * 2); if (V.preset === "all" || !V.preset) V.camTo("cup");
  say("Pulling: five seconds of pre-infusion, then 9 bar, stopping at " + shot.o.targetG + " g in the cup.");
}
function finishShot() {
  shot.done = true; const r = shot.result; S.lastShot = Object.assign({}, parts, { pump: m.pump });
  if (r.yieldG < 1) { say("Lever down before anything came out."); return; }
  say("<b>" + r.yieldG.toFixed(1) + " g in " + r.timeS.toFixed(1) + " s</b>, " + r.tdsPct.toFixed(1) + " % strength, " + r.eyPct.toFixed(1) + " % extracted: <b>" + r.taste + "</b>" + (r.channel ? ", and it <b>channelled</b> (" + r.channelRatio.toFixed(1) + "× the average flow in one spot)" : "") + ".");
}
function setPart(k, v) {
  if (locked()) { say("The lever's up, so the parts are locked. Drop it first."); syncInputs(); return false; }
  parts[k] = v;
  if (k === "pump") m.pump = v;
  else if (k === "pf") { /* the portafilter is the look and the spray; the puck is the same */ }
  else { shot = idleShot(); if (k === "scaleMonths") m.scaleMonths = v; }
  syncParts(); return true;
}
const breaks = { dry: () => m.tankMl <= 0, pstat: () => m.jam.pstat, safety: () => m.jam.safety, opv: () => m.jam.opv, cutout: () => m.jam.cutout, vent: () => m.jam.vent };
const BREAK_SAY = {
  dry: ["The tank is empty. The pump runs dry: nothing to push.", "Tank refilled."],
  pstat: ["The pressure switch is jammed closed: the element never switches off. Watch the boiler gauge (its clock runs 20 times fast).", "The pressure switch works again."],
  safety: ["The safety valve is plugged. Only the element's safety thermostat stands between you and a lot of energy now.", "The safety valve is clear."],
  opv: ["The over-pressure valve is jammed: the pump can now push as hard as it can, up to about 15 bar.", "The over-pressure valve bleeds above its setting again."],
  cutout: ["The element's 165 °C safety thermostat is bridged. With the switch jammed and the valve plugged, nothing stops it.", "The safety thermostat works again."],
  vent: ["The group's relief valve is jammed: when the lever drops, the pressure stays trapped on the puck.", "The relief valve vents the group again."],
};
function toggleBreak(k) {
  const on = !breaks[k]();
  if (k === "dry") m.tankMl = on ? 0 : MC.TANK.ml; else { m.jam[k] = on; if (k === "cutout" && !on) m.boiler.cutout = false; }
  say(BREAK_SAY[k][on ? 0 : 1]); syncParts();
}
function takePortafilterOff() {
  if (m.lever !== "rest") { say("Not with the lever up: the group won't let go under pressure."); return; }
  const out = shot.pullPortafilter();
  if (out.sneeze) say("<b>Sneeze.</b> " + out.sneeze.bar.toFixed(1) + " bar was trapped on the puck, " + out.sneeze.J.toFixed(1) + " J in the group's expansion chamber, and it all came out with the wet grounds.");
  else say("The portafilter comes off clean: the relief valve had already vented the group.");
  shot.idle = false; shot.done = true; syncParts();
}
function flush() { if (locked()) return; shot.portafilterIn = false; S.flushT = 4; m.lever = "brew"; say("A cooling flush: 4 s of water through the empty group to dump the overheated water in the heat exchanger."); syncParts(); }
// ---------- the inputs ----------
const fmtGrind = (v) => v + " µm", fmtDose = (v) => (+v).toFixed(1) + " g", fmtTilt = (v) => (+v === 0 ? "level" : (+v).toFixed(1) + " mm"), fmtOpv = (v) => (+v).toFixed(1) + " bar", fmtPs = (v) => (+v).toFixed(2) + " bar", fmtScale = (v) => (+v === 0 ? "none" : v + " months");
const SLIDERS = { grind: ["grindUm", fmtGrind], dose: ["doseG", fmtDose], tilt: ["tiltMm", fmtTilt], scale: ["scaleMonths", fmtScale] };
for (const [id, [k, fmt]] of Object.entries(SLIDERS)) q("#" + id).addEventListener("input", (e) => { const v = +e.target.value; if (setPart(k, v)) q("#" + id + "-out").textContent = fmt(v); });
q("#opv").addEventListener("input", (e) => { m.opvSet = +e.target.value; q("#opv-out").textContent = fmtOpv(m.opvSet); });
q("#pstat").addEventListener("input", (e) => { const v = +e.target.value; MC.BOILER.pstat = [v - 0.15, v + 0.15]; q("#pstat-out").textContent = fmtPs(v); });
function syncInputs() {
  for (const [id, [k, fmt]] of Object.entries(SLIDERS)) { q("#" + id).value = parts[k]; q("#" + id + "-out").textContent = fmt(parts[k]); }
  q("#opv").value = m.opvSet; q("#opv-out").textContent = fmtOpv(m.opvSet);
  const ps = (MC.BOILER.pstat[0] + MC.BOILER.pstat[1]) / 2; q("#pstat").value = ps; q("#pstat-out").textContent = fmtPs(ps);
}
function syncParts() {
  const lk = locked();
  for (const [attr, key] of [["pump", "pump"], ["screen", "screen"], ["pf", "pf"], ["basket", "basket"], ["dist", "distribution"]])
    for (const b of qa("[data-" + attr + "]")) { b.setAttribute("aria-pressed", String(b.dataset[attr] === parts[key])); b.disabled = lk; }
  for (const id of ["grind", "dose", "tilt", "scale"]) q("#" + id).disabled = lk;
  for (const b of qa("[data-break]")) b.setAttribute("aria-pressed", String(breaks[b.dataset.break]()));
  for (const b of qa("[data-lever]")) b.setAttribute("aria-pressed", String(b.dataset.lever === m.lever));
  q('[data-act="flush"]').disabled = lk; q('[data-act="steam"]').setAttribute("aria-pressed", String(m.steamOpen));
  q('[data-act="slow"]').setAttribute("aria-pressed", String(S.slow)); q('[data-act="sound"]').setAttribute("aria-pressed", String(S.sound));
  q('[data-act="cutaway"]').setAttribute("aria-pressed", String(V.isCut()));
  q(".es-locknote").hidden = !lk;
  // the model shows the parts chosen
  if (V.ok) { V.oneOf("screen", "screen_" + (parts.scaleMonths >= 18 && parts.screen === "stock" ? "scaled" : parts.screen)); V.oneOf("pf", "pf_" + parts.pf); V.oneOf("basket", "basket_" + parts.basket); V.oneOf("pump", "pump_" + m.pump);
    for (const n of ["pf_spouted", "pf_bottomless", "basket_precision18", "basket_precision20", "basket_stock", "basket_pressurised"]) { const o = V.node(n); if (o && !shot.portafilterIn) o.visible = false; } }
}
for (const b of qa("[data-lever]")) b.addEventListener("click", () => { setLever(b.dataset.lever); syncParts(); });
for (const [attr, key] of [["pump", "pump"], ["screen", "screen"], ["pf", "pf"], ["basket", "basket"], ["dist", "distribution"]])
  for (const b of qa("[data-" + attr + "]")) b.addEventListener("click", () => setPart(key, b.dataset[attr]));
for (const b of qa("[data-break]")) b.addEventListener("click", () => toggleBreak(b.dataset.break));
for (const b of qa("[data-cam]")) b.addEventListener("click", () => V.camTo(b.dataset.cam));
const ACTS = {
  pull, flush, unlock: takePortafilterOff,
  steam: () => {
    m.steamOpen = !m.steamOpen;
    if (m.steamOpen) { if (!milk || milk.T > 50) milk = makeMilk(200, 4); say("Gertie supplies 200 ml of milk at 4 °C (Supercow. The one made-up joke). Steam on: watch the boiler pressure sag."); }
    else if (milk) say("Steam off. The milk is at <b>" + milk.T.toFixed(0) + " °C</b>: " + ({ cold: "not there yet", ready: "spot on", hot: "a bit hot", scalded: "scalded, and it tastes of it" })[milk.state()] + ".");
  },
  reset: () => resetAll(),
  slow: () => { S.slow = !S.slow; },
  replay: () => {
    const st = S.shotStart; if (!st) { say("Pull a shot first, then replay it slowed down."); return; } if (locked()) return;
    // the machine exactly as it was when that shot started, the same parts and the same seeded puck
    parts = Object.assign({}, st.parts); MC.BOILER.pstat = st.pstat.slice(); m = Object.assign(makeMachine({}), snap(st.m)); m.lever = "rest";
    shot = idleShot(); S.slow = true; syncInputs(); pull(); say("Replay at quarter speed: the same machine, the same coffee, the same shot.");
  },
  tour: () => { if (S.touring) takeOver(); else startTour(); },
  sound: () => { S.sound = !S.sound; if (S.sound) sound.on(); else sound.off(); },
  cutaway: () => V.setCutaway(!V.isCut()),
};
for (const b of qa("[data-act]")) b.addEventListener("click", () => { const a = b.dataset.act; if (a !== "sound" && a !== "tour") takeOver(); const f = ACTS[a]; if (f) f(); syncParts(); });
// anything else pressed or slid takes over from the tour
for (const b of qa(".ctl button:not([data-act]):not([data-tab]), .ctl input, .es-pk-v button, [data-es]")) b.addEventListener(b.tagName === "INPUT" ? "input" : "click", () => takeOver(), true);
for (const b of qa("[data-tab]")) b.addEventListener("click", () => { q(".ctl").dataset.tab = b.dataset.tab; for (const t of qa(".es-tabs [data-tab]")) t.setAttribute("aria-pressed", String(t === b)); });
for (const b of stage.querySelectorAll("[data-es]")) b.addEventListener("click", () => { const k2 = b.dataset.es; if (k2 === "zin") V.zoom(0.8); else if (k2 === "zout") V.zoom(1.25); else if (k2 === "home") V.camTo("all"); });
// ---------- the tour: the five measured cases (tour.js), with their words, round again ----------
S.touring = false; S.tourLoops = 0; S.tourSeen = []; S.tourSaid = [];
const tourSay = (t) => { say(t); const c = TOUR[S.tourCase]; if (c) { const e = S.tourSaid.find((x) => x[0] === c.id); if (e) e[1].push(t); else S.tourSaid.push([c.id, [t]]); } };
function startTour() { S.touring = true; S.tourT0 = S.t; S.tourSeen = []; S.tourSaid = []; startCase(0); }
function takeOver() { if (!S.touring) return; S.touring = false; S.tourCase = -1; q(".es-demo").hidden = true; }
function startCase(i) {
  const c = TOUR[i]; S.tourCase = i; S.tourCaseT = S.t; S.tourStep = 0;
  const keepT = S.touring; resetAll(); S.touring = keepT;
  Object.assign(parts, TOUR_BASE, c.puck, { pf: c.portafilter || "spouted" }); shot = idleShot(); syncInputs(); syncParts();
  V.camTo(c.cam || "all"); if (c.boiler) V.setCutaway(true);
  if (S.tourSeen[S.tourSeen.length - 1] !== c.id) S.tourSeen.push(c.id);
  tourSay("<b>" + c.id + ". " + c.name + ".</b> " + c.say[0]);
}
function tourTick() {
  if (!S.touring || S.tourCase < 0) return;
  const c = TOUR[S.tourCase], t = S.t - S.tourCaseT, b = m.boiler;
  const next = () => { if (S.tourCase + 1 < TOUR.length) startCase(S.tourCase + 1); else { S.tourLoops++; S.tourLoopS = S.t - S.tourT0; S.tourT0 = S.t; S.tourSeenLast = S.tourSeen; S.tourSaidLast = S.tourSaid; S.tourSeen = []; S.tourSaid = []; startCase(0); } };
  if (!c.boiler) {
    if (S.tourStep === 0 && t > 3) { pull(); S.tourStep = 1; }
    else if (S.tourStep === 1 && shot.done && !shot.idle) { S.tourStep = 2; S.tourDoneT = t; tourSay(c.say[1]); }
    else if (S.tourStep === 2 && t - S.tourDoneT > 4) next();
  } else {
    if (S.tourStep === 0 && t > 2) { m.jam.pstat = true; S.tourStep = 1; syncParts(); }
    else if (S.tourStep === 1 && b.safetyOpen) { S.tourStep = 2; S.tourLiftT = t; tourSay(c.say[1]); }
    else if (S.tourStep === 2 && t - S.tourLiftT > 3) { m.jam.safety = true; m.jam.cutout = true; S.tourStep = 3; V.setCutaway(false); V.camTo("all"); syncParts(); }
    else if (S.tourStep === 3 && b.burst) { S.tourStep = 4; S.tourBurstT = t; S.tourBurstSay = true; }
    else if (S.tourStep === 4 && t - S.tourBurstT > 0.6) { tourSay(c.say[2]); S.tourStep = 5; }
    else if (S.tourStep === 5 && t - S.tourBurstT > 5) next();
  }
}
// ---------- the loop ----------
const LEVER_DEG = () => (V.man ? { rest: V.man.lever.restDeg, pre: V.man.lever.preDeg, brew: V.man.lever.brewDeg } : {});
function watch(prev) {
  const b = m.boiler, r = shot.result;
  if (!prev.drops && shot.firstDropS !== null && !shot.idle) say("First drops at " + shot.firstDropS.toFixed(1) + " s: the puck is soaked through and coffee starts to come out.");
  if (!prev.lift && b.safetyOpen) say("<b>The safety valve lifts</b> at " + b.Pbarg.toFixed(2) + " bar, dumping steam. That's its job.");
  if (!prev.cut && b.cutout) say("The element's <b>safety thermostat</b> trips at 165 °C and cuts the power. It needs a hand reset (Reset).");
  if (!prev.burst && b.burst) { say("<b>BANG.</b> The boiler lets go at " + b.burstAt.toFixed(1) + " bar: " + b.burstKg.toFixed(2) + " kg of water at " + (tsatC(absMPa(b.burstAt))).toFixed(0) + " °C flashes to steam, about " + (m.burstJ / 1000).toFixed(0) + " kJ. Three things had to fail for that."); if (S.sound) sound.bang(); V.setCutaway(false); if (fx) fx.burst(m.burstJ); if (gertie) gertie.blow(new THREE.Vector3(...V.man.boiler.center), fx ? fx.speed : 15); S.slowUntil = S.t + 0.12; V.camTo("all"); V.zoom(1.3); }
  if (!prev.exposed && b.exposed && !b.burst) say("The boiler's water is down past the element: it runs dry and gets hot fast.");
  if (!prev.opv && m.flow.Qopv > 0.05) say("The over-pressure valve opens: above " + m.opvSet.toFixed(1) + " bar the pump's extra water goes back to the tank.");
  if (prev.running && shot.done && !shot.idle && prev.auto) finishShot();
}
let last = null;
function tick(now) {
  // a long gap (a background tab, a debugger) counts as one tenth of a second
  const dt = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  // the burst's first 0.12 s play at a fiftieth of speed (the panels leave at about 35 m/s); slow-mo is a quarter
  S.lastDt = dt; const sim = dt * (S.t < S.slowUntil ? 0.02 : S.slow ? 0.25 : 1); S.t += sim;
  const b = m.boiler, prev = { drops: shot.firstDropS !== null, lift: b.safetyOpen, cut: b.cutout, burst: b.burst, exposed: b.exposed, opv: m.flow.Qopv > 0.05, running: !shot.done, auto: shot.o.auto };
  // the physics takes fixed steps (SHOT.dt) whatever the frame rate or slow-mo, so a replay is the same shot exactly
  S.acc = (S.acc || 0) + sim;
  for (; S.acc >= SHOT.dt - 1e-9; S.acc -= SHOT.dt) {
    const h = SHOT.dt;
    if (S.flushT > 0) { m.stepHyd(h, (P) => 20 * P); m.step(h); S.flushT -= h; if (S.flushT <= 0) { m.lever = "rest"; shot.portafilterIn = true; shot = idleShot(); syncParts(); } }
    else shot.step(h);
  }
  // the boiler's own clock runs 20 times fast while it is being sabotaged (minutes become seconds), as the meter says
  const fast = (m.jam.pstat || m.jam.cutout) && !b.burst;
  if (fast) for (let i = 0; i < 19; i++) m.step(sim);
  if (milk && m.steamOpen) { const st0 = milk.state(); milk.step(sim, MC.BOILER.wandKgPerBarS * m.boiler.Pbarg, m.boiler.Pbarg); const st1 = milk.state(); if (st1 !== st0) say(st1 === "ready" ? "Milk at <b>60 °C</b>: stop now (60 to 65 is the window)." : st1 === "hot" ? "Milk past 65 °C." : st1 === "scalded" ? "Milk past <b>70 °C</b>: scalded." : S.said); }
  watch(prev); tourTick();
  q(".es-demo").hidden = !S.touring;
  if (prev.running !== !shot.done || S.leverShown !== m.lever) { S.leverShown = m.lever; syncParts(); }
  hud.update(m, shot, { boilerFast: fast, milk });
  panel.draw(shot.p, m.groupP, S.t);
  if (V.ok) {
    V.setNeedle("gauge_brew_needle", m.groupP); V.setNeedle("gauge_boiler_needle", m.boiler.burst ? 0 : m.boiler.Pbarg); V.setTank(m.tankMl / MC.TANK.ml);
    const L = LEVER_DEG(); const n = V.node("group_lever"); if (n && L[m.lever] !== undefined) { const cur = n.rotation.z, to = THREE.MathUtils.degToRad(L[m.lever]); n.rotation.z = cur + (to - cur) * Math.min(1, dt * 12); }
  }
  if (S.sound) sound.update(m, dt, (m.flow.Qpuck || 0) > 0 && shot.firstDropS !== null && !shot.done ? 3 + 4 * (m.flow.Qpuck || 0) : 0);
  if (gertie) gertie.update(sim);
  if (fx) fx.update({ m, shot, dt, sim, cut: V.isCut() && V.cut > 0.5, pf: parts.pf, basket: parts.basket });
  if (!S.noRender) V.render(dt); // tests that only need the physics can skip drawing
  requestAnimationFrame(tick);
}
const fig = (window.__fig = { S, V, ok: true, model: "loading", three: { scene: V.scene, camera: V.camera, renderer: V.renderer } });
Object.defineProperty(fig, "m", { get: () => m }); Object.defineProperty(fig, "shot", { get: () => shot }); fig.panel = panel; fig.hud = hud;
resetAll();
V.load().then(() => {
  fig.model = V.ok ? "loaded" : "failed";
  if (V.ok) { fig.fx = fx = makeFx(V); fig.gertie = gertie = makeGertie3(V.scene); }
  if (V.failed) { note.textContent = "The 3D machine didn't load, so it's hidden. The physics, the controls and the meter all still work."; note.hidden = false; }
  syncParts();
});
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) startTour(); else say("Pull a shot, or break something.");
requestAnimationFrame(tick);
