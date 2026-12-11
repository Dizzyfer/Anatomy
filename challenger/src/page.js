// ===================== the page: the scene, the meter, the joint panel, the camera and the controls =====================
// Concatenated after the engine and the modules by build.mjs. LIVE-safe: no backticks, no dollar-brace, no backslashes.
// The scene is drawn relative to what the camera follows (the stack, then the fireball and Gertie), so a stack 100 km up
// draws as well as one on the pad. Physics steps are fixed (MS.dt) whatever the frame rate, so a replay is exact.
const stage = document.querySelector(".mk-stage"), shot = document.querySelector("#shot");
const lightTheme = D.theme === "light", TH = lightTheme ? "light" : "dark";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 20], ao: 0.8, ink: 0.4, bloom: 1.2 });
E.bindTools(stage);
const hud = makeHud(document.querySelector(".ch-meter")), panel = makePanel(document.querySelector(".ch-joint")), sound = makeSound(window.AudioContext || window.webkitAudioContext);
const q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)];
const GU = 1.5, KIT = gertieKit("stand", GU); // Gertie at one and a half times life size, so she shows on a 56 m stack
const DEF = { airC: 2.2, shear: 1, heaters: false, capture: false, third: false, srbThrust: 1, srbFuel: 1, tankFuel: 1, payload: FL.payload, engineOut: null };
// the presets: a setup to start from (only the real morning launches itself)
const PRESET = { real: {}, warm: { airC: 20 }, cold: { airC: -8 }, soft: { srbThrust: 0.8 }, hot: { airC: 20, srbThrust: 1.15 }, heavy: { airC: 20, srbThrust: 0.7, srbFuel: 1.3, tankFuel: 1.3, payload: 30 }, fixed: { heaters: true, capture: true, third: true } };
const WARPS = [1, 5, 10, 50];
const S = { t: 0, lastDt: 0, acc: 0, phase: "pad", warp: 1, skip: false, auto: false, throttle: 104, slow: false, sound: false, noRender: false, said: "", touring: false, tourLoops: 0, tourSeen: [], tourSaid: [] };
let opts = Object.assign({}, DEF), mission = null, fall = null, bang = null, srbs = null, orbitT = -1, lastOpts = null;
const earthImg = new Image(); earthImg.src = D.EARTH;
const say = (t) => { if (t !== S.said) { shot.innerHTML = t; S.said = t; } };
// ---------- transforms ----------
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
// tilt about y: +z leans towards +x (downrange, the orbiter's side, so she flies heads down as the real ascents did) by a radians, then move to p
const tiltM = (a, p) => { const s = Math.sin(a), c = Math.cos(a); return [c, 0, s, 0, 1, 0, -s, 0, c, p[0], p[1], p[2]]; };
const apply = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[9], m[3] * v[0] + m[4] * v[1] + m[5] * v[2] + m[10], m[6] * v[0] + m[7] * v[1] + m[8] * v[2] + m[11]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const shift = (m, F) => { const o = m.slice(); o[9] -= F[0]; o[10] -= F[1]; o[11] -= F[2]; return o; };
// the stack's place in the world (metres from the pad, z up, downrange along +x) and its tilt
function stackPose() {
  if (!mission) return { pos: [0, 0, 0], tilt: 0, v: [0, 0, 0] };
  const s = mission.last || mission.flight.state(), f = mission.flight;
  const rad = s.ax * s.ux + s.ay * s.uy, hor = s.ax * s.uy - s.ay * s.ux;
  return { pos: [s.x, 0, Math.max(0, s.alt)], tilt: f.th || 0, v: [hor, 0, rad], s };
}
// ---------- the morning, the launch, the reset ----------
const locked = () => S.phase !== "pad";
function launch() {
  if (locked()) return;
  lastOpts = Object.assign({}, opts); mission = makeMission(opts); mission.flight.throttleCap = S.throttle / 104; S.phase = "flight"; S.acc = 0; S.warp = 1; S.skip = false; orbitT = -1; fall = null; bang = null; srbs = null;
  say("Ignition. The boosters' pressure climbs to 1,000 psi in 0.6 s and the joints bend open. The O-rings have to keep up.");
  E.goal.zoom = 0.8; if (!S.touring) setTab("run"); sync();
}
function reset() {
  S.landT = undefined; S.heldSaid = false; S.phase = "pad"; mission = null; fall = null; bang = null; srbs = null; orbitT = -1; S.warp = 1; S.skip = false; S.auto = false; S.acc = 0; E.globe = null;
  E.home(); say(""); if (!S.touring) setTab("launch"); sync();
}
// ---------- the controls ----------
const fmtC = (c) => c.toFixed(1) + " °C · " + ((c * 9) / 5 + 32).toFixed(0) + " °F";
q("#temp").addEventListener("input", (e) => { if (locked()) { e.target.value = opts.airC; return; } opts.airC = +e.target.value; q("#temp-out").textContent = fmtC(opts.airC); sync(); });
for (const b of qa("[data-shear]")) b.addEventListener("click", () => { if (!locked()) { opts.shear = +b.dataset.shear; sync(); } });
for (const b of qa("[data-opt]")) b.addEventListener("click", () => { if (!locked()) { opts[b.dataset.opt] = !opts[b.dataset.opt]; sync(); } });
// the rocket's sliders (booster thrust and propellant, tank propellant in %, payload in t) and the engine-out choice
const oVal = (k, v) => (k === "payload" ? v : v / 100), oShow = (k, v) => (k === "payload" ? v.toFixed(0) + " t" : Math.round(v * 100) + " %");
for (const i of qa("input[data-o]")) i.addEventListener("input", () => { const k = i.dataset.o; if (locked()) { i.value = k === "payload" ? opts[k] : opts[k] * 100; return; } opts[k] = oVal(k, +i.value); syncInputs(); sync(); });
for (const b of qa("[data-eout]")) b.addEventListener("click", () => { if (!locked()) { opts.engineOut = b.dataset.eout ? +b.dataset.eout : null; sync(); } });
// the presets (the real morning launches and plays itself through)
for (const b of qa("[data-preset]")) b.addEventListener("click", () => { takeOverToPad(); if (locked()) reset(); opts = Object.assign({}, DEF, PRESET[b.dataset.preset]); syncInputs(); sync(); if (b.dataset.preset === "real") { launch(); S.auto = true; say("28 January 1986. Air 2.2 °C (36 °F), the right booster's aft joint near 28 °F. Played through on its own: it slows down for everything that matters."); } });
// live in flight: the main engines' throttle, the warp, dropping the boosters
q("#throttle").addEventListener("input", (e) => { takeOver(); S.throttle = +e.target.value; q("#throttle-out").textContent = S.throttle + " %"; if (mission) mission.flight.throttleCap = S.throttle / 104; });
const setWarp = (w) => { S.warp = w; S.skip = false; S.auto = false; for (const b of qa("[data-warp]")) b.setAttribute("aria-pressed", String(+b.dataset.warp === S.warp)); };
for (const b of qa("[data-warp]")) b.addEventListener("click", () => { takeOver(); setWarp(+b.dataset.warp); });
document.addEventListener("keydown", (e) => { if (e.target.tagName === "INPUT" && e.target.type !== "range") return; const i = WARPS.indexOf(S.warp); if (e.key === ".") setWarp(WARPS[Math.min(WARPS.length - 1, i + 1)]); else if (e.key === ",") setWarp(WARPS[Math.max(0, i - 1)]); });
const ACT = {
  launch, reset,
  replay: () => { if (!lastOpts) { say("Launch one first, then replay it."); return; } reset(); opts = Object.assign({}, lastOpts); syncInputs(); launch(); },
  slow: () => { S.slow = !S.slow; },
  warp: () => setWarp(S.warp > 1 ? 1 : 10),
  skip: () => { if (!mission || S.phase === "orbit" || (fall && fall.landed)) { say("Nothing more to skip to."); return; } setWarp(1); S.skip = true; },
  drop: () => { const f = mission && mission.flight; if (!f || !f.boosters || !f.left || mission.outcome) return; f.dropBoosters(); },
  sound: () => { S.sound = !S.sound; if (S.sound) sound.on(); else sound.off(); },
  tour: () => { if (S.touring) takeOver(); else startTour(); },
};
// taking a setting (or Launch) from the tour puts the stack back on the pad first, so the setting applies
function takeOverToPad() { const was = S.touring; takeOver(); if (was && locked()) reset(); }
for (const b of qa("[data-act]")) b.addEventListener("click", () => { const a = b.dataset.act; if (a === "launch") takeOverToPad(); else if (a !== "sound" && a !== "tour") takeOver(); if (a !== "skip" && a !== "sound") S.auto = false; ACT[a](); sync(); });
for (const b of qa(".ctl input:not([data-live]), [data-shear], [data-opt], [data-eout]")) b.addEventListener(b.tagName === "INPUT" ? "input" : "click", () => takeOverToPad(), true);
const setTab = (k) => { q(".ctl").dataset.show = k; for (const t of qa("button[data-tab]")) t.setAttribute("aria-pressed", String(t.dataset.tab === k)); };
for (const b of qa("button[data-tab]")) b.addEventListener("click", () => { takeOver(); setTab(b.dataset.tab); });
stage.addEventListener("pointerdown", () => takeOver());
function syncInputs() {
  q("#temp").value = opts.airC; q("#temp-out").textContent = fmtC(opts.airC);
  for (const i of qa("input[data-o]")) { const k = i.dataset.o; i.value = k === "payload" ? opts[k] : Math.round(opts[k] * 100); q("#" + i.id + "-out").textContent = oShow(k, opts[k]); }
  const f0 = makeFlight(opts), tw = f0.thrust(0) / (f0.mass * FL.g0);
  q("#tw").textContent = "Lift-off thrust to weight " + tw.toFixed(2) + (tw < 1 ? ": too heavy to lift until it has burnt some off" : "") + ". Mass " + Math.round(f0.mass / 1000) + " t.";
}
function sync() {
  const lk = locked() && !S.touring;
  q("#temp").disabled = lk;
  for (const b of qa("[data-shear]")) { b.setAttribute("aria-pressed", String(+b.dataset.shear === opts.shear)); b.disabled = lk; }
  for (const b of qa("[data-opt]")) { b.setAttribute("aria-pressed", String(!!opts[b.dataset.opt])); b.disabled = lk; }
  for (const i of qa("input[data-o]")) i.disabled = lk;
  for (const b of qa("[data-eout]")) { b.setAttribute("aria-pressed", String((b.dataset.eout ? +b.dataset.eout : null) === opts.engineOut)); b.disabled = lk; }
  const f = mission && mission.flight; q('[data-act="drop"]').disabled = !(f && f.boosters && f.left && !mission.outcome);
  q('[data-act="launch"]').disabled = lk;
  q('[data-act="slow"]').setAttribute("aria-pressed", String(S.slow)); q('[data-act="sound"]').setAttribute("aria-pressed", String(S.sound));
  for (const b of qa("[data-warp]")) b.setAttribute("aria-pressed", String(+b.dataset.warp === S.warp)); q('[data-act="tour"]').setAttribute("aria-pressed", String(S.touring));
  q(".ch-locknote").hidden = !lk;
}
// ---------- what happens, as it happens ----------
function watch(m, prev) {
  if (!prev.smoke && m.smoking()) say("Smoke at the right booster's lower joint, " + m.smokeFrom.toFixed(2) + " s after ignition. Gas got past both O-rings before they could follow the gap.");
  if (prev.plug !== "sealed" && m.plug === "sealed") say("The smoke stops: burnt propellant has glazed the gap shut. For now.");
  if (!prev.shear && m.last && shearAt(m.last.alt) > 0 && m.o.shear > 0 && m.plug === "sealed") say("Wind shear at " + (m.last.alt / 1000).toFixed(1) + " km. It bends the booster, and the joint flexes against the glaze.");
  const fl = m.flight, nev = m.events.slice(prev.nEv);
  for (const e of nev) {
    if (e.kind === "lift" && e.t > 2) say("Lift-off at T+" + e.t.toFixed(0) + " s: it has burnt off enough to weigh less than its thrust.");
    if (e.kind === "engine-out") say("A main engine shuts down at T+" + e.t.toFixed(0) + " s. Two left, burning longer for less push.");
    if (e.kind === "drop") { const P = stackPose(); srbs = [1, -1].map((sd) => ({ side: sd, pos: P.pos.slice(), v: [P.v[0], sd * 12, P.v[2] + 20], tilt: P.tilt, w: 0.5 * sd, age: 0 })); say("Boosters dropped at T+" + e.t.toFixed(0) + " s, still burning (they fly off on their own; in real life they couldn't be let go until burnout). Main engines on their own."); }
    if (e.kind === "maxq") boom(m);
    if (e.kind === "dry") bail(m);
  }
  if (!m.flight.left && m.t > 2 && !S.heldSaid) { S.heldSaid = true; const f0 = m.flight, tw = f0.thrust(m.t) / (f0.mass * FL.g0); say("Held down by its own weight: thrust is " + Math.round(tw * 100) + " % of it. The boosters can't be shut off, so it sits there roaring until it has burnt enough off."); }
  if (prev.flame === null && m.flameAt !== null) say(m.plug === "broken" ? "The glaze cracks. A flame from the joint, playing on the big orange tank." : "The gap's too wide for the glaze to bridge: a flame from the joint, right off the pad.");
  if (!prev.outcome && (m.outcome === "flight" || m.outcome === "pad")) boom(m);
  if (prev.phase === "boosters" && m.flight.phase === "core" && m.flight.dropAt === null) { const P = stackPose(); srbs = [1, -1].map((sd) => ({ side: sd, pos: P.pos.slice(), v: [P.v[0], sd * 6, P.v[2] - 4], tilt: P.tilt, w: 0.3 * sd, age: 0 })); say("The boosters burn out and drop away, 2 minutes up. " + (m.plug === "sealed" ? "The glaze held all the way." : "The O-rings held.") + " Main engines from here."); }
  if (!prev.outcome && m.outcome === "orbit") { S.phase = "orbit"; orbitT = 0; S.warp = 1; say("Main engines off: orbit, " + Math.floor(m.t / 60) + " min " + Math.round(m.t % 60) + " s after launch. Gertie waves from the tank's nose."); }
}
// out of propellant short of orbit: no bang, the empty stack coasts on and down, and Gertie bails
function bail(m) {
  const P = stackPose(), M = tiltM(P.tilt, P.pos);
  bang = { at: apply(M, [0, 0, 30]), v: P.v.slice(), age: 0, quiet: true }; S.phase = "bang";
  // she leaves with the stack's own speed along the drawn ground track (up here the air barely matters)
  const f = m.flight, s0 = m.last, vg = [((f.vx * s0.uy - f.vy * s0.ux) * FL.RE) / s0.r, 0, f.vx * s0.ux + f.vy * s0.uy];
  fall = makeFall({ from: apply(M, DIM.seat), v0: vg, kick: 25 });
  say("Tank dry at T+" + m.t.toFixed(0) + " s, " + (m.last.v / 1000).toFixed(2) + " km/s: orbit needs about 7.8. It falls back. Gertie bails.");
}
function boom(m) {
  const P = stackPose(), at = apply(tiltM(P.tilt, P.pos), [0, 0, 30]);
  bang = { at, v: P.v.slice(), age: 0 }; S.phase = "bang";
  const seat = apply(tiltM(P.tilt, P.pos), DIM.seat);
  fall = makeFall({ from: seat, v0: P.v, kick: m.outcome === "pad" ? 60 : 25 });
  say(m.outcome === "maxq" ? "Air load " + Math.round(m.last.q / 1000) + " kPa at Mach " + m.last.mach.toFixed(1) + ": over the limit, and the stack breaks up. Gertie kicks off the nose." : m.outcome === "pad" ? "Gone, " + Math.round(Math.max(0, m.failAlt)) + " m up. Gertie's thrown clear." : "The tank lets go. Gertie kicks off the nose.");
  if (S.sound) sound.bang();
}
// ---------- drawing ----------
const SKY = lightTheme ? ["#9cc3e6", "#4d7bb0", "#0e1626"] : ["#24476e", "#14284a", "#05070c"];
function skyAt(h) { const k = Math.min(1, h / 60000), a = k < 0.5 ? SKY[0] : SKY[1], b = k < 0.5 ? SKY[1] : SKY[2], t = k < 0.5 ? k * 2 : k * 2 - 1; const c = (x, y) => Math.round(parseInt(a.slice(x, y), 16) * (1 - t) + parseInt(b.slice(x, y), 16) * t); return "rgb(" + c(1, 3) + "," + c(3, 5) + "," + c(5, 7) + ")"; }
function scene() {
  const objs = [], P = stackPose(), M = tiltM(P.tilt, P.pos);
  let F = apply(M, [0, 0, 26]);
  // the camera stays on the fireball for three seconds, then pans to Gertie over two
  if (bang && fall) { const c0 = bang.quiet ? F : bang.at, k = Math.min(1, Math.max(0, (bang.age - 3) / 2)), e = k * k * (3 - 2 * k); F = [0, 1, 2].map((i) => c0[i] * (1 - e) + fall.pos[i] * e); }
  if (orbitT >= 4) return orbitScene();
  F[2] = Math.max(F[2], 20);
  if (F[2] < 3000) objs.push({ cache: "pad", rev: 1, m: shift(ID, F), parts: () => padParts(E, TH) });
  // out at sea, off the coast: open water under her
  if (F[2] < 3000 && Math.hypot(F[0], F[1]) > 300) objs.push({ cache: "sea", rev: 1, m: shift([1, 0, 0, 0, 1, 0, 0, 0, 1, F[0], F[1], 0], F), parts: () => [E.box(-400, 400, -400, 400, -1.4, -0.9, lightTheme ? "#4f86b8" : "#163552")] });
  if (!bang || bang.quiet) {
    objs.push({ cache: "core", rev: 1, m: shift(M, F), parts: () => coreParts(E, TH) });
    if (!srbs) for (const sd of [1, -1]) objs.push({ cache: "srb" + sd, rev: 1, m: shift(M, F), parts: () => srbParts(E, sd, TH) });
    if (!fall) objs.push({ cache: "gertie", rev: 1, m: shift(M.slice(0, 9).concat(apply(M, DIM.seat)), F), parts: () => gertieAll(KIT, { hat: true }) });
    if (mission && mission.outcome === null) {
      const fl = mission.flight, boosters = fl.phase === "boosters" ? 1 : 0, air = Math.min(1, atmos(P.pos[2]).rho / 1.225), lng = Math.round((1 - air) * 4) / 4;
      objs.push({ cache: "plume" + boosters + lng, rev: 1, m: shift(M, F), parts: () => plumeParts(E, { boosters, mains: 1, long: lng }) });
    }
    if (mission) jointFx(objs, mission, M, F);
  }
  if (srbs) for (const b of srbs) if (b.age < 25) objs.push({ cache: "srb" + b.side, rev: 1, m: shift(tiltM(b.tilt, b.pos), F), parts: () => srbParts(E, b.side, TH) });
  if (bang && !bang.quiet) objs.push({ tag: "bang", parts: bangParts(E, sub(bang.at, F), bang.age) });
  if (fall) {
    const gm = [1, 0, 0, 0, Math.cos(fall.canopy ? 0 : fall.spin), -Math.sin(fall.canopy ? 0 : fall.spin), 0, Math.sin(fall.canopy ? 0 : fall.spin), Math.cos(fall.canopy ? 0 : fall.spin)].concat(sub(fall.pos, F));
    objs.push({ cache: "gertie-nohat", rev: 1, m: gm, parts: () => gertieAll(KIT, { hat: false }) });
    if (fall.canopy) {
      // after landing the canopy settles onto the water over two seconds
      if (fall.landed && S.landT === undefined) S.landT = bang ? bang.age : 0;
      const settle = fall.landed ? Math.min(1, ((bang ? bang.age : 0) - S.landT) / 2) : 0, op = Math.round(fall.open * (1 - 0.85 * settle) * 10) / 10;
      const lift = (2.6 * GU + 14) * (1 - settle), R = (FALL.chute.D / 2) * (0.18 + 0.82 * op), base = sub(fall.pos, F), top = [base[0], base[1], base[2] + 1.8];
      objs.push({ cache: "canopy" + op, rev: 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1].concat([base[0], base[1], base[2] + lift]), parts: () => [gertieCanopy(op, FALL.chute.D)] });
      // the rigging lines, rim to harness
      if (settle < 1) { const L = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; L.push(E.tube([[base[0] + R * Math.cos(a), base[1] + R * Math.sin(a), base[2] + lift], top], 0.06, "#d8d6d2")); } objs.push({ tag: "lines", parts: L }); }
    }
  }
  stage.style.background = skyAt(F[2]);
  return objs;
}
// smoke from the joint while gas gets by; the flame once the glaze is gone
function jointFx(objs, m, M, F) {
  const j = apply(M, [0, DIM.srb.y + DIM.srb.r, DIM.srb.aft]);
  if (m.smoking()) for (let i = 0; i < 5; i++) { const a = (m.t * 3 + i) % 1.5; objs.push({ parts: [E.sphere(sub([j[0] - a * 3, j[1] + 1 + a * 4, j[2] - a * 2], F), (0.8 + a * 1.4) * (1 - a / 1.6), "#2a2725")] }); }
  if (m.flameAt !== null) { const k = Math.min(1, (m.t - m.flameAt) / 1.5), base = sub(j, F); objs.push({ parts: [E.tube([base, [base[0] - 2, base[1] + 2 + 4 * k, base[2] - 3 - 6 * k], [base[0] - 6, base[1] + 3 + 6 * k, base[2] - 10 - 16 * k]], 0.6 + 1.6 * k, "#ffce6a", { emit: ["#ffb03a", 1] })] }); }
}
// the view from orbit: the Earth (Blue Marble), the orbit to scale, the orbiter going round
function orbitScene() {
  // the cut: start close on the globe and pull out to the whole Earth and the orbit
  if (!E.globe) { E.globe = { img: earthImg, rev: 1, c: [0, 0, 20], glow: 1.1 }; E.view.zoom = 2.6; E.goal.zoom = 0.85; E.goal.el = 22; }
  stage.style.background = "#020306";
  const R = 40, s = mission.last, Rr = R * (s.r / FL.RE), ph = (orbitT - 4) * 0.03 + 0.1, pts = [];
  for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push([Rr * Math.sin(a), 0, 20 + Rr * Math.cos(a)]); }
  return [{ tag: "globe", parts: [E.sphere([0, 0, 20], R, "#164a85", { tex: true, lat: 56, lon: 112, mat: "satin" })] }, { tag: "orbit-line", parts: [E.tube(pts, 0.22, "#9ad1ff", { emit: ["#9ad1ff", 0.7] }), E.sphere([Rr * Math.sin(ph), 0, 20 + Rr * Math.cos(ph)], 0.7, "#ffffff", { emit: ["#ffffff", 1] })] }];
}
// ---------- the tour: five measured mornings ----------
function startTour() { S.touring = true; S.tourT0 = S.t; S.tourSeen = []; S.tourSaid = []; startCase(0); }
function takeOver() { if (!S.touring) return; S.touring = false; S.tourCase = -1; q(".ch-demo").hidden = true; sync(); }
const tourSay = (t) => { say(t); const c = TOUR[S.tourCase]; if (c) { const e = S.tourSaid.find((x) => x[0] === c.id); if (e) e[1].push(t); else S.tourSaid.push([c.id, [t]]); } };
function startCase(i) {
  const c = TOUR[i]; S.tourCase = i; S.tourCaseT = S.t; S.tourStep = 0;
  reset(); opts = Object.assign({}, DEF, c.opts); syncInputs(); sync();
  if (S.tourSeen[S.tourSeen.length - 1] !== c.id) S.tourSeen.push(c.id);
  tourSay("<b>" + c.name + ".</b> " + c.say[0]);
}
// the tour's own clock: real time for the joint, the shear and the bang, fast through the quiet parts
function tourSpeed() {
  if ((S.touring && S.tourStep !== 1) || !mission) return 1;
  if (S.phase === "bang") return bang && bang.age < 5 ? 1 : 40;
  if (S.phase === "orbit") return 1;
  const t = mission.t;
  return t < 3 ? 1 : t < 35 ? 6 : t < 75 ? 3 : mission.flight.phase === "boosters" ? 8 : 40;
}
function tourTick() {
  if (!S.touring || S.tourCase < 0) return;
  const c = TOUR[S.tourCase], t = S.t - S.tourCaseT;
  const next = () => { if (S.tourCase + 1 < TOUR.length) startCase(S.tourCase + 1); else { S.tourLoops++; S.tourLoopS = S.t - S.tourT0; S.tourT0 = S.t; S.tourSeenLast = S.tourSeen; S.tourSaidLast = S.tourSaid; S.tourSeen = []; S.tourSaid = []; startCase(0); } };
  if (S.tourStep === 0 && t > 3) { launch(); S.tourStep = 1; }
  else if (S.tourStep === 1) { if ((S.phase === "bang" && fall && fall.landed) || (S.phase === "orbit" && orbitT > 8)) { S.tourStep = 2; S.tourDone = t; S.warp = 1; tourSay(c.say[1]); } }
  else if (S.tourStep === 2 && t - S.tourDone > 5) next();
}
// ---------- the loop ----------
let last = null;
function tick(now) {
  // a long gap (a background tab, a debugger) counts as one tenth of a second
  const dt = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  S.lastDt = dt;
  if (S.skip && mission && S.skipFrom === undefined) S.skipFrom = mission.t;
  if (!S.skip) S.skipFrom = undefined; else if (mission && mission.t - S.skipFrom > 900) { setWarp(1); say("Nothing else happens for a long while."); }
  const speed = S.touring || S.auto ? tourSpeed() : S.skip ? 200 : S.warp, sim = dt * (S.slow ? 0.25 : 1) * speed; S.speed = speed; S.t += dt;
  if (mission) {
    const m = mission;
    S.acc += sim;
    for (; S.acc >= MS.dt - 1e-9; S.acc -= MS.dt) {
      const prev = { smoke: m.smoking(), plug: m.plug, flame: m.flameAt, outcome: m.outcome, phase: m.flight.phase, shear: !!(m.last && shearAt(m.last.alt) > 0), nEv: m.events.length, canopy: fall && fall.canopy, landed: fall && fall.landed };
      if (m.outcome === null || m.outcome === "short") m.step(MS.dt); else m.t += MS.dt;
      if (fall && !fall.landed) fall.step(MS.dt);
      if (bang) { bang.age += MS.dt; const k = Math.exp(-MS.dt / 1.5); for (let i = 0; i < 3; i++) { bang.v[i] *= k; bang.at[i] += bang.v[i] * MS.dt; } }
      if (srbs) for (const b of srbs) { b.age += MS.dt; b.v[2] -= 9.81 * MS.dt; for (let i = 0; i < 3; i++) b.pos[i] += b.v[i] * MS.dt; b.tilt += b.w * MS.dt; }
      if (orbitT >= 0) orbitT += MS.dt;
      watch(m, prev);
      if (fall && fall.landed && !S.landSaid) { S.landSaid = true; say("Gertie's down safe, under her canopy. Her hat isn't."); }
      // warp drops back to x1 at every event, so nothing gets missed (the rest of this frame's time is let go)
      const happened = m.events.length > prev.nEv || (fall && (fall.canopy !== !!prev.canopy || fall.landed !== !!prev.landed)) || (!prev.smoke && m.smoking()) || (prev.plug !== m.plug) || (prev.flame === null && m.flameAt !== null) || (!prev.shear && m.plug === "sealed" && m.last && shearAt(m.last.alt) > 0) || (bang && bang.age < MS.dt * 1.5);
      if (happened && (S.warp > 1 || S.skip)) { setWarp(1); S.acc = 0; S.events = (S.events || 0) + 1; break; }
    }
    if (!fall) S.landSaid = false;
  }
  tourTick(); q(".ch-demo").hidden = !S.touring;
  const P = stackPose(), m = mission, fv = fall ? Math.hypot(fall.v[0], fall.v[1], fall.v[2]) : 0, fa = fall ? atmos(Math.max(0, fall.pos[2])) : null;
  const s = fall ? { alt: fall.pos[2], mach: fv / fa.a, q: 0.5 * fa.rho * fv * fv } : P.s;
  hud.update({ t: m ? m.t : 0, warp: S.speed, alt: s ? Math.max(0, s.alt) : 0, mach: s ? s.mach : 0, q: s ? s.q : 0, jointF: m ? m.jointF : opts.heaters ? 75 : (opts.airC * 9) / 5 + 32 - MS.offsetF, airF: (opts.airC * 9) / 5 + 32,
    events: m ? m.events : [],
    seal: !m ? "On the pad" : m.outcome === "orbit" ? "Orbit" : m.outcome ? (m.outcome === "short" ? "Short of orbit at T+" : m.outcome === "maxq" ? "Broke up at T+" : "Lost at T+") + m.failAt.toFixed(1) + " s" + (!fall ? "" : fall.landed ? ". Gertie: down safe" : fall.canopy ? ". Gertie: canopy open" : ". Gertie: falling") : m.flameAt !== null ? "Flame at the joint" : !m.flight.left && m.t > 1 ? "Held down: too heavy" : m.plug === "sealed" ? "Glazed shut" : m.smoking() ? "Smoke at the joint" : "Sealed",
    sealKind: !m ? "" : m.outcome === "orbit" ? "ok" : m.outcome ? "lost" : m.flameAt !== null || m.smoking() ? "bad" : m.plug === "sealed" || !m.flight.left ? "warn" : "ok" });
  if (m) q('[data-act="drop"]').disabled = !(m.flight.boosters && m.flight.left && !m.outcome);
  panel.draw(m, S.t);
  if (S.sound && m) { const fl = m.flight, on = !m.outcome || m.outcome === "orbit" && orbitT < 0 ? 1 : 0; sound.update(fl.phase === "boosters" ? on : on * 0.4, Math.min(1, atmos(P.pos[2]).rho / 1.225)); }
  else if (S.sound) sound.update(0, 1);
  const objs = scene(); S.drawn = objs.map((o) => o.cache || o.tag || "");
  if (!S.noRender) E.render(objs);
  requestAnimationFrame(tick);
}
const fig = (window.__fig = { E, S, ok: true, panel, act: (a) => ACT[a]() });
Object.defineProperty(fig, "mission", { get: () => mission }); Object.defineProperty(fig, "fall", { get: () => fall }); Object.defineProperty(fig, "opts", { get: () => opts });
Object.defineProperty(fig, "orbitT", { get: () => orbitT }); Object.defineProperty(fig, "bang", { get: () => bang });
syncInputs(); sync();
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) startTour(); else say("Set the morning, then launch.");
requestAnimationFrame(tick);
