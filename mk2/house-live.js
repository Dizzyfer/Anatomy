// ===================== the house: the stage, the clock, the tour, the controls, puffs of smoke, and the sound =====================
// Concatenated after the engine. A figure calls house({...}) at the end with its physics step, its drawing and its tour.
const stage = document.querySelector(".mk-stage"), shot = document.querySelector("#shot"), sceneG = stage.querySelector('[data-part="scene"]');
const lightTheme = D.theme === "light", q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)];
const hclamp = (v, a, b) => Math.min(b, Math.max(a, v)), hsm = (t) => { t = hclamp(t, 0, 1); return t * t * (3 - 2 * t); };
let hSeed = 11; const rnd = () => { hSeed = (hSeed * 16807) % 2147483647; return (hSeed - 1) / 2147483646; };
const S = { t: 0, sim: 0, acc: 0, warp: 1, slow: false, sound: false, noRender: false, said: "", touring: false, tourLoops: 0, tourSeen: [], tourSaid: [], tourCase: -1, tourStep: 0, auto: false };
const say = (t) => { if (t !== S.said) { shot.innerHTML = t; S.said = t; if (S.touring && S.tourCase >= 0) S.tourSaid.push(t); } };
const setTab = (k) => { q(".ctl").dataset.show = k; for (const p of qa(".hs-panel")) p.hidden = p.dataset.panel !== k; for (const t of qa("button[data-tab]")) t.setAttribute("aria-pressed", String(t.dataset.tab === k)); };
const press = (sel, on) => { for (const b of qa(sel)) b.setAttribute("aria-pressed", String(typeof on === "function" ? !!on(b) : !!on)); };
const move = (p) => [1, 0, 0, 0, 1, 0, 0, 0, 1, p[0], p[1], p[2]];
// turned by a about the z axis (and tipped by b about its own y axis), then moved to p
const pose = (p, a, b) => { const c = Math.cos(a || 0), s = Math.sin(a || 0), d = Math.cos(b || 0), e = Math.sin(b || 0); return [c * d, -s, c * e, s * d, c, s * e, -e, 0, d, p[0], p[1], p[2]]; };
let labels = [];
const lab = (p, text, col, size) => labels.push([p, text, col, size]);
// ---------- puffs: smoke, dust, steam, fire and sparks. They only ever follow the physics, never lead it ----------
let puffs = [];
const puff = (o) => { if (puffs.length < 900) puffs.push(Object.assign({ p: [0, 0, 0], v: [0, 0, 0], r: 1, grow: 1, life: 0, max: 2, col: "#888888", a: 0.6, add: false, kind: 0, g: 0, drag: 0.6 }, o)); };
function puffStep(dt) {
  let n = 0;
  for (const p of puffs) { p.life += dt; if (p.life > p.max) continue; const k = Math.exp(-p.drag * dt); for (let i = 0; i < 3; i++) { p.v[i] *= k; p.p[i] += p.v[i] * dt; } p.v[2] -= p.g * dt; if (p.floor !== undefined && p.p[2] < p.floor) { p.p[2] = p.floor; p.v[2] = 0; } puffs[n++] = p; }
  puffs.length = n;
}
function puffDraw(E) {
  for (const p of puffs) { const t = p.life / p.max, a = p.a * (p.fade === "late" ? 1 - t * t * t : Math.min(1, t * 8) * (1 - t)); if (p.line) E.line([p.p[0] - p.v[0] * 0.03, p.p[1] - p.v[1] * 0.03, p.p[2] - p.v[2] * 0.03], p.p, p.line, p.col, a, true); else E.sprite(p.p, p.r * (1 + p.grow * t), p.cols ? p.cols[Math.min(p.cols.length - 1, Math.floor(t * p.cols.length))] : p.col, a, p.add, p.kind); }
}
const FIRE = ["#fff0b8", "#ffc04a", "#ff8a26", "#d84a16", "#5a2a1c"];
// ---------- sound: filtered noise that follows a level, a bang, an alarm tone. Off until the button is pressed ----------
function makeSound(AC) {
  const s = { ctx: null };
  s.on = () => {
    if (s.ctx) { if (s.ctx.resume) s.ctx.resume(); s.master.gain.setTargetAtTime(0.7, s.ctx.currentTime, 0.05); return; }
    const C = AC && new AC(); if (!C) return; s.ctx = C; s.master = C.createGain(); s.master.gain.value = 0.7; s.master.connect(C.destination);
    const n = C.sampleRate * 2, buf = C.createBuffer(1, n, C.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; s.noise = buf;
    const src = C.createBufferSource(); src.buffer = buf; src.loop = true; s.lp = C.createBiquadFilter(); s.lp.type = "lowpass"; s.lp.frequency.value = 200; s.roar = C.createGain(); s.roar.gain.value = 0; src.connect(s.lp); s.lp.connect(s.roar); s.roar.connect(s.master); src.start();
    s.osc = C.createOscillator(); s.osc.type = "triangle"; s.osc.frequency.value = 50; s.hum = C.createGain(); s.hum.gain.value = 0; s.osc.connect(s.hum); s.hum.connect(s.master); s.osc.start();
  };
  s.off = () => { if (s.ctx) s.master.gain.setTargetAtTime(0, s.ctx.currentTime, 0.05); };
  s.bang = (k) => { if (!s.ctx || !S.sound) return; const C = s.ctx, src = C.createBufferSource(), g = C.createGain(), f = C.createBiquadFilter(), t = C.currentTime; src.buffer = s.noise; f.type = "lowpass"; f.frequency.value = 420; g.gain.setValueAtTime(1.3 * (k || 1), t); g.gain.exponentialRampToValueAtTime(1e-3, t + 2.6); src.connect(f); f.connect(g); g.connect(s.master); src.start(t); src.stop(t + 2.7); };
  s.level = (roar, freq, hum, hz) => { if (!s.ctx) return; const t = s.ctx.currentTime; s.roar.gain.setTargetAtTime(roar, t, 0.1); s.lp.frequency.setTargetAtTime(freq || 200, t, 0.1); s.hum.gain.setTargetAtTime((hum || 0) * 0.25, t, 0.1); if (hz) s.osc.frequency.setTargetAtTime(hz, t, 0.1); };
  return s;
}
const sound = makeSound(window.AudioContext || window.webkitAudioContext);
// ---------- Gertie in the air: 680 kg of cow, real drag, then a 20 m canopy that lets her down at about 6.6 m/s ----------
const COW = { m: 680, cda: 2, D: 20, cd: 0.8, rho: 1.2 };
function makeFall(from, v) {
  const g = { p: from.slice(), v: v.slice(), open: 0, canopy: false, landed: false, vLand: 0, t: 0, spin: 0, set: 0 };
  g.step = (dt, floor) => {
    g.t += dt; if (g.landed) { g.set = Math.min(1, g.set + dt / 2); return; }
    if (!g.canopy && g.v[2] < 0 && g.t > 0.3) g.canopy = true; if (g.canopy) g.open = Math.min(1, g.open + dt / 1.2); else g.spin += dt * 5;
    const sp = Math.hypot(g.v[0], g.v[1], g.v[2]), k = (0.5 * COW.rho * (COW.cda + Math.PI * COW.D * COW.D * 0.25 * COW.cd * g.open * g.open) * sp) / COW.m;
    for (let i = 0; i < 3; i++) g.v[i] /= 1 + k * dt; g.v[2] -= 9.81 * dt; for (let i = 0; i < 3; i++) g.p[i] += g.v[i] * dt;
    if (g.p[2] <= (floor || 0)) { g.p[2] = floor || 0; g.landed = true; g.vLand = Math.hypot(g.v[0], g.v[1], g.v[2]); }
  };
  return g;
}
// her canopy: white with Holstein patches and her face on one side, in squares like the rest of her
const G_FACE = ["BBBBBBWBBBBBB", "BBBBBWWWBBBBB", "BLLLBWWWBLLLB", "BEKEBWWWBEKEB", "BEEEBWWWBEEEB", "BBBBBWWWBBBBB", "BBBBBBWBBBBBB", "PPPPPPPPPPPPP", "PPNNPPPPPNNPP", "PPPPPPPPPPPPP", "PPPMMMMMMMPPP", "PPPPPPPPPPPPP"];
const gHash = (a, b) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function gertieCanopy(open, D0) {
  const CC = { B: G_COL.black, W: G_COL.white, P: G_COL.pink, E: G_COL.eye, K: "#0c0c0e", L: G_COL.lid, N: G_COL.nostril, M: G_COL.mouth };
  const NA = 48, NR = 16, R = (D0 / 2) * (0.18 + 0.82 * open), Hh = (D0 / 2) * (1.3 - 0.42 * open), P = [], N = [], Cc = [], I = [];
  const at = (u, a) => { const ang = Math.pow(u, 0.6) * Math.PI * 0.5, sc = 1 + 0.05 * Math.cos(12 * a) * Math.sin(Math.PI * u), rr = R * Math.sin(ang) * (1 + 0.06 * Math.sin(Math.PI * u)) * sc; return [rr * Math.cos(a), rr * Math.sin(a), Hh * Math.cos(ang)]; };
  for (let i = 0; i < NR; i++) for (let g = 0; g < NA; g++) {
    const d = ((g + NA / 2) % NA) - NA / 2, c0 = d + 6, r0 = i - 3; let col = gHash(g >> 2, i >> 2) > 0.7 || gHash((g + 9) >> 3, (i + 3) >> 3) > 0.8 ? G_COL.black : G_COL.white;
    if (c0 >= 0 && c0 < 13 && r0 >= 0 && r0 < G_FACE.length) col = CC[G_FACE[r0][c0]]; else if (i < 2) col = G_COL.white;
    const a0 = (g / NA) * Math.PI * 2, a1 = ((g + 1) / NA) * Math.PI * 2, u0 = i / NR, u1 = (i + 1) / NR, am = (a0 + a1) / 2, um = Math.pow((u0 + u1) / 2, 0.6) * 1.5708, nn = [Math.cos(am) * Math.sin(um), Math.sin(am) * Math.sin(um), Math.cos(um)], b = P.length;
    P.push(at(u0, a0), at(u1, a0), at(u1, a1), at(u0, a1)); N.push(nn, nn, nn, nn); Cc.push(col, col, col, col); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { mesh: P, idx: I, norm: N, vcol: Cc, col: G_COL.white, mat: "satin" };
}
// what to draw for her: on her feet at p facing a (hat on or off), or on her way down
function gertieObjs(E, kit, U, o) {
  const out = [], f = o.fall;
  if (!f) return [{ cache: "gertie" + (o.hat === false ? 0 : 1), rev: 1, m: pose(o.p, o.a || 0), parts: () => gertieAll(kit, { hat: o.hat !== false }) }];
  out.push({ cache: "gertie0", rev: 1, m: f.canopy ? pose(f.p, o.a || 0) : pose(f.p, o.a || 0, f.spin), parts: () => gertieAll(kit, { hat: false }) });
  if (f.canopy) {
    const op = Math.round(f.open * (1 - 0.88 * f.set) * 10) / 10, lift = (2.4 * U + COW.D * 0.7) * (1 - f.set), k = o.scale || 1, R = (COW.D / 2) * (0.18 + 0.82 * op) * k;
    const m = pose([f.p[0] - 3 * k * f.set, f.p[1], f.p[2] + lift * k], o.a || 0); for (let i = 0; i < 9; i++) m[i] *= k;
    out.push({ cache: "canopy" + op, rev: 1, m, parts: () => [gertieCanopy(op, COW.D)] });
    if (f.set < 0.6) { const L = [], top = [f.p[0], f.p[1], f.p[2] + 1.5 * U]; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; L.push(E.tube([[f.p[0] + R * Math.cos(a), f.p[1] + R * Math.sin(a), f.p[2] + lift * k], top], 0.05 * U, "#d8d6d2", { seg: 4 })); } out.push({ parts: L }); }
  }
  return out;
}
// ---------- little charts drawn on a canvas at twice its size ----------
function chart(el, w, h) { const c = document.createElement("canvas"); c.width = w * 2; c.height = h * 2; el.appendChild(c); const x = c.getContext("2d"); x.scale(2, 2); return { c, x, w, h }; }
// ---------- the clock, the controls and the tour ----------
// cfg: E, dt (physics step), step(dt) (true if something worth slowing down for happened), draw() (objects to render), hud(), reset(), go(),
// acts (more buttons by data-act), tour [{ id, name, say: [before, after], start(), done() }], speed() (tour and auto speed), snap() (state for Replay)
function house(cfg) {
  const E = cfg.E, WARPS = qa("[data-warp]").map((b) => +b.dataset.warp);
  const sync = () => { press("[data-warp]", (b) => +b.dataset.warp === S.warp); press('[data-act="slow"]', S.slow); press('[data-act="sound"]', S.sound); press('[data-act="tour"]', S.touring); q(".hs-demo").hidden = !S.touring; if (cfg.sync) cfg.sync(); };
  const setWarp = (w) => { S.warp = w; S.auto = false; sync(); };
  const stop = () => { if (!S.touring) return false; S.touring = false; S.tourCase = -1; sync(); return true; };
  const startCase = (i) => { const c = cfg.tour[i]; S.tourCase = i; S.tourT = S.t; S.tourStep = 0; S.tourSeen.push(c.id); cfg.reset(); c.start(); sync(); say("<b>" + c.name + ".</b> " + c.say[0]); };
  const startTour = () => { S.touring = true; S.auto = false; S.warp = 1; S.slow = false; S.tourSeen = []; S.tourSaid = []; S.tourT0 = S.t; startCase(0); };
  const tourTick = () => {
    if (!S.touring) return; const c = cfg.tour[S.tourCase], t = S.t - S.tourT;
    if (S.tourStep === 0 && t > (c.lead || 4)) { S.tourStep = 1; cfg.go(); } else if (S.tourStep === 1 && c.done()) { S.tourStep = 2; S.tourT = S.t; say(typeof c.say[1] === "function" ? c.say[1]() : c.say[1]); }
    else if (S.tourStep === 2 && t > (c.hold || 7)) { if (S.tourCase + 1 < cfg.tour.length) startCase(S.tourCase + 1); else { S.tourLoops++; S.tourLoopS = S.t - S.tourT0; S.tourSeenLast = S.tourSeen; S.tourSaidLast = S.tourSaid; startTour(); } }
  };
  const ACT = Object.assign({
    go: () => { S.last = cfg.snap(); cfg.go(); }, reset: () => { cfg.reset(); setTab(qa("button[data-tab]")[0].dataset.tab); say(cfg.idle || ""); },
    replay: () => { if (!S.last) { say("Run one first, then replay it."); return; } cfg.reset(); cfg.restore(S.last); cfg.go(); },
    slow: () => { S.slow = !S.slow; }, sound: () => { S.sound = !S.sound; if (S.sound) sound.on(); else sound.off(); }, tour: () => { if (S.touring) stop(); else startTour(); },
  }, cfg.acts || {});
  // taking a control from the tour puts everything back to the start first, so that what was pressed is what happens
  const take = (fresh) => { if (stop() && fresh) { cfg.reset(); say(""); } };
  for (const b of qa("[data-act]")) b.addEventListener("click", () => { const a = b.dataset.act; if (a !== "sound" && a !== "tour") take(a !== "slow" && a !== "replay"); ACT[a](b); sync(); });
  for (const b of qa("[data-warp]")) b.addEventListener("click", () => { take(false); setWarp(+b.dataset.warp); });
  for (const b of qa("button[data-tab]")) b.addEventListener("click", () => { take(false); setTab(b.dataset.tab); });
  for (const i of qa(".ctl input")) i.addEventListener("input", () => { take(true); cfg.input(i.id, +i.value); sync(); });
  stage.addEventListener("pointerdown", () => take(false));
  document.addEventListener("keydown", (e) => { if (e.ctrlKey || e.metaKey || e.altKey || (e.target.tagName === "BUTTON" && e.key === " ")) return; const i = WARPS.indexOf(S.warp), k = e.key.toLowerCase(); if (k === " ") { e.preventDefault(); take(true); ACT.go(); } else if (k === "r") { take(false); ACT.reset(); } else if (k === ".") setWarp(WARPS[Math.min(WARPS.length - 1, i + 1)]); else if (k === ",") setWarp(WARPS[Math.max(0, i - 1)]); else return; sync(); });
  let last = null;
  const tick = (now) => {
    const dt = last === null ? 0 : hclamp((now - last) / 1000, 0, 0.1); last = now; S.t += dt;
    const sp = (S.touring || S.auto ? cfg.speed() : S.warp) * (S.slow ? 0.25 : 1), m = sp * dt; S.speed = sp; S.acc += m;
    let n = 0; while (S.acc >= cfg.dt - 1e-9) { S.acc -= cfg.dt; S.sim += cfg.dt; if (cfg.step(cfg.dt) && S.warp > 1 && !S.touring) { setWarp(1); S.acc = 0; break; } if (++n > 6000) { S.acc = 0; break; } }
    tourTick(); if (cfg.frame) cfg.frame(dt, m); puffStep(Math.min(0.1, m * (cfg.puffK ? cfg.puffK() : 1))); cfg.hud(); labels = []; const objs = cfg.draw(dt); S.drawn = objs.length;
    if (!S.noRender) { puffDraw(E); let svg = E.render(objs); for (const [p, t, col, size] of labels) { const s = E.project(p); svg += '<text class="mk-lab" text-anchor="middle" x="' + s[0].toFixed(1) + '" y="' + s[1].toFixed(1) + '"' + (col ? ' style="fill:' + col + (size ? ";font-size:" + size + "px" : "") + '"' : "") + ">" + t + "</text>"; } sceneG.innerHTML = svg; }
    requestAnimationFrame(tick);
  };
  window.__fig = { E, S, ok: true, act: (a) => { ACT[a](); sync(); }, startTour, stop, cfg };
  sync(); cfg.reset();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) startTour(); else say(cfg.idle || "");
  requestAnimationFrame(tick);
  return { sync, setWarp, take, startTour };
}
