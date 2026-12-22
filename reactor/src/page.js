// ===================== the page: the test, the button, and what the core does about it =====================
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 9], ao: 0.8, ink: 0.4, bloom: 1.1 }); E.bindTools(stage);
const GU = 1.5, KIT = gertieKit("stand", GU), MD = makeModels(E);
const DEF = { kind: "rbmk", plan: "night", core: "1986", rods: "1986", fast: false, safety: false, button: true };
const PRESET = { real: {}, planned: { plan: "planned" }, nobutton: { button: false }, rods: { rods: "after" }, core: { core: "after" }, full: { plan: "full", button: false }, pwr: { kind: "pwr", plan: "full", button: true } };
let opts = Object.assign({}, DEF), N = null, trace = [], fall = null, gone = null, chunks = [], lid = null, dry = null, shake = 0, endAt = null, histX = null, surgeAt = null;
const real = () => opts.kind === "rbmk" && opts.plan === "night" && opts.core === "1986" && opts.rods === "1986" && !opts.fast && !opts.safety && opts.button;
const pct = (v) => (v * 100 < 10 ? (v * 100).toFixed(1) : Math.round(v * 100).toLocaleString("en-AU")) + " %", MW = (v) => (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString("en-AU")) + " MW";
const rodsIn = () => Math.round(N.S.nin), pulled = () => N.S.T.rods - rodsIn();
const clock = (t) => { if (opts.kind === "pwr" || opts.plan === "full") return "T+" + t.toFixed(1) + " s"; if (opts.plan === "planned") return "Test +" + t.toFixed(1) + " s"; const a = 1 * 3600 + 23 * 60 + 4 + t; return "0" + Math.floor(a / 3600) + ":" + String(Math.floor(a / 60) % 60).padStart(2, "0") + ":" + String(Math.floor(a % 60)).padStart(2, "0"); };
// ---------- the meter ----------
const meter = q(".hs-meter"), side = q(".hs-side");
meter.innerHTML = '<div class="hs-big"><b data-m="mw"></b><small data-m="clock"></small></div><div class="hs-rows"><span>of full power</span><b data-m="pct"></b><span data-m="ormL">Rod margin</span><b data-m="orm"></b><span>Doubles every</span><b data-m="dbl"></b><span class="x">Steam in the core</span><b class="x" data-m="void"></b><span class="x">Hottest fuel</span><b class="x" data-m="fuel"></b></div><div class="hs-state" data-m="state"></div><span class="hs-cap" data-m="cap"></span>';
const mset = (k, t) => { const n = meter.querySelector("[data-m=" + k + "]"); if (n.textContent !== t) n.textContent = t; };
const CH = chart(meter, 184, 92);
function drawTrace() { // power against time on a log scale, with the two published points of the real run; before the test, the margin over the day before
  const x = CH.x, w = CH.w, h = CH.h; x.clearRect(0, 0, w, h); x.font = "8px ui-monospace,monospace"; x.lineWidth = 1;
  if (!N.started && N.log.length) {
    const X = (t) => 16 + ((w - 20) * t) / N.log[N.log.length - 1].h, Y = (v) => 78 - v * 1.95; mset("cap", "Rods left in, over the day before. ● as recorded");
    x.strokeStyle = "#ffffff22"; for (const v of [0, 15, 30]) { x.beginPath(); x.moveTo(16, Y(v)); x.lineTo(w - 4, Y(v)); x.stroke(); x.fillStyle = "#9aa3b2"; x.fillText(String(v), 3, Y(v) + 3); }
    x.strokeStyle = "#ff8a66"; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(16, Y(15)); x.lineTo(w - 4, Y(15)); x.stroke(); x.setLineDash([]); x.fillStyle = "#ff8a66"; x.fillText("15: the least allowed", 54, Y(15) - 3);
    x.strokeStyle = "#9ad1ff"; x.lineWidth = 1.6; x.beginPath(); N.log.forEach((l, i) => x[i ? "lineTo" : "moveTo"](X(l.h), Y(l.orm))); x.stroke();
    if (opts.plan === "night" && opts.core === "1986" && opts.rods === "1986") for (const [t, v] of [[6.07, 13.2], [22.07, 26], [24.27, 8]]) { x.fillStyle = "#f2c45a"; x.beginPath(); x.arc(X(t), Y(v), 2.6, 0, 7); x.fill(); }
    x.fillStyle = "#9aa3b2"; x.fillText("25 April, 01:06", 16, 90); x.textAlign = "right"; x.fillText(clockAt(N.log[N.log.length - 1].h), w - 3, 90); x.textAlign = "left"; return;
  }
  const t1 = Math.max(50, gone ? N.failAt + 3 : N.t), t0 = Math.max(0, t1 - 60), X = (t) => 26 + ((w - 30) * (t - t0)) / (t1 - t0), Y = (v) => 78 - 13.5 * (Math.log10(Math.max(v, 3)) - 0.5); mset("cap", real() ? "Power, MW. ● as recorded" : "Power, MW");
  x.strokeStyle = "#ffffff22"; for (const v of [10, 100, 1000, 10000, 100000]) { x.beginPath(); x.moveTo(26, Y(v)); x.lineTo(w - 4, Y(v)); x.stroke(); x.fillStyle = "#9aa3b2"; x.fillText(v >= 1000 ? v / 1000 + "k" : String(v), 3, Y(v) + 3); }
  if (N.button !== null && N.button >= t0) { x.strokeStyle = "#ff8a66"; x.beginPath(); x.moveTo(X(N.button), 8); x.lineTo(X(N.button), 78); x.stroke(); x.fillStyle = "#ff8a66"; x.textAlign = "right"; x.fillText("button", X(N.button) - 3, 74); x.textAlign = "left"; }
  x.strokeStyle = "#ffb04a"; x.lineWidth = 1.8; x.beginPath(); let f = true; for (const [t, v] of trace) if (t >= t0) { x[f ? "moveTo" : "lineTo"](X(t), Y(v)); f = false; } x.stroke();
  if (real()) for (const [t, v] of [[36, 200], [39, 530]]) if (N.t >= t) { x.fillStyle = "#9ad1ff"; x.beginPath(); x.arc(X(t), Y(v), 2.6, 0, 7); x.fill(); }
}
// ---------- the panel: the core on its side of the page, bottom to top ----------
side.innerHTML = '<h4 data-m="h"></h4>'; const PN = chart(side, 270, 164), psay = document.createElement("p"); side.appendChild(psay);
function drawPanel() {
  const x = PN.x, w = PN.w, C = N.S, T = C.T, n = C.n, M = n.length, y0 = 150, y1 = 14, Y = (f) => y0 + (y1 - y0) * f, tx = (t, a, b, c) => { x.fillStyle = c || "#c6cedb"; x.fillText(t, a, b); };
  side.querySelector("h4").textContent = "The core, bottom to top"; x.clearRect(0, 0, w, PN.h); x.font = "8px ui-monospace,monospace"; x.fillStyle = "#1a1d24"; x.fillRect(0, y1, w, y0 - y1);
  // two kinds of rod, drawn where they are: the pulled ones and the ones still in
  const rod = (cx, d, name) => {
    const H = T.H, f = (z) => Y(hclamp(z / H, 0, 1)), tip = H * (1 - d), R = (a, b, c) => { if (b - a > 0.01) { x.fillStyle = c; x.fillRect(cx - 9, f(b), 18, f(a) - f(b)); } };
    R(0, H, T.disp ? COLS.water : "#23314a"); if (T.disp) { const lo = C.o.rodFix ? 0 : T.disp[0] - d * H, hi = C.o.rodFix ? tip : T.disp[1] - d * H; R(Math.max(0, lo), Math.max(0, hi), COLS.graphite); } R(tip, H, COLS.absorber);
    x.strokeStyle = "#ffffff44"; x.strokeRect(cx - 9, y1, 18, y0 - y1); x.textAlign = "center"; tx(name, cx, 161); x.textAlign = "left";
  };
  rod(20, C.outD, pulled() + " out"); rod(56, C.inD, rodsIn() + " in");
  const x0 = 80, x1 = w - 4; let mx = 0; for (let i = 0; i < M; i++) mx = Math.max(mx, n[i]); mx = Math.max(mx, 1e-9);
  const cx = x.createLinearGradient(x0, 0, x1, 0); cx.addColorStop(0, "#7a2a10"); cx.addColorStop(0.6, "#f08a2c"); cx.addColorStop(1, "#ffe7a8"); x.fillStyle = cx; x.beginPath(); x.moveTo(x0, y0); for (let i = 0; i < M; i++) x.lineTo(x0 + ((x1 - x0) * 0.94 * n[i]) / mx, Y((i + 0.5) / M)); x.lineTo(x0, y1); x.fill();
  const curve = (a, k, col) => { x.strokeStyle = col; x.lineWidth = 1.6; x.beginPath(); for (let i = 0; i < M; i++) x[i ? "lineTo" : "moveTo"](x0 + (x1 - x0) * hclamp(a[i] * k, 0, 1), Y((i + 0.5) / M)); x.stroke(); };
  curve(C.X, 0.6, "#c79bff"); curve(C.a, 1, "#8fdcff");
  tx("neutrons", x0 + 2, 10, "#ffb04a"); tx("xenon", x0 + 54, 10, "#c79bff"); tx("steam", x0 + 92, 10, "#8fdcff"); tx("most: " + pct(mx), x0 + 126, 10, "#e9edf4");
  tx("top", x0 + 3, y1 + 9, "#ffffff88"); tx("bottom", x0 + 3, y0 - 4, "#ffffff88");
  let bot = 0, all = 0; for (let i = 0; i < M; i++) { all += n[i]; if (i < M * 0.35) bot += n[i]; }
  let t, k = ""; const s = C.scramAt === null ? null : C.t - C.scramAt;
  if (dry) { t = dry.melt > 0.05 ? "The fuel is melting, and nothing outside knows it. That is what the containment is for." : dry.water > 0.4 ? "Shut down, but still making " + Math.round(dry.mw) + " MW of heat. It is boiling the water away." : "The fuel is bare and heating itself."; k = dry.melt > 0.05 ? "bad" : "warn"; }
  else if (N.outcome === "lost") { t = "The fuel is hotter than it can hold together. It bursts into the water."; k = "bad"; }
  else if (N.outcome === "fuel") { t = "The fuel is damaged, but the power has already turned itself back down."; k = "bad"; }
  else if (opts.kind === "pwr") { t = s === null ? "The rods hang on magnets above the fuel. Boil this water and the reaction slows." : "The magnets let go and the rods drop in, two seconds top to bottom."; k = s === null ? "" : "ok"; }
  else if (s === null) { t = N.started && N.t > 12 ? "The pumps are slowing, so the water boils a little lower down. The regulator is still holding it." : C.o.rodFix ? "The new rods have graphite right to the bottom. No water left under them to push out." : pulled() + " of the " + T.rods + " rods are pulled right up. Each has graphite under it, and 1.25 m of water under that."; k = N.S.orm() < 15 && !C.o.rodFix ? "warn" : ""; }
  else if (C.o.rodFix || (C.o.fast && C.P < 0.06)) { t = "Absorber goes in and nothing else changes. The power only falls."; k = "ok"; }
  else if (C.outD < 0.25 && C.P > N.set * 1.1) { t = "The graphite tips push the water out of the bottom first. Water soaks up neutrons, graphite doesn't: " + Math.round((bot / all) * 100) + " % of the power is now in the bottom third."; k = "bad"; }
  else if (C.outD < 0.25) { t = "Every rod starts down at once: absorber into the top, graphite into the bottom."; k = "warn"; }
  else if (C.P > 0.3) { t = "The rods are still on their way. The bottom isn't waiting."; k = "bad"; }
  else { t = "The absorber has reached the bottom and the reaction is dying away."; k = "ok"; }
  if (psay.textContent !== t) psay.textContent = t; psay.dataset.kind = k;
}
// ---------- setting up, starting, stopping ----------
function reset() {
  N = makeNight(opts); trace = []; fall = null; gone = null; chunks = []; lid = null; dry = null; shake = 0; endAt = null; surgeAt = null; puffs = []; S.auto = false; hSeed = 11; q("#power").value = Math.round(N.mw()); q("#rods").value = N.S.nin;
  E.goal.off = [0, 0, stage.clientWidth < 500 ? 6 : 0]; E.goal.zoom = opts.kind === "pwr" ? 1.25 : 1.75; if (N.stuck) say("With this much xenon and every rod pulled, it won't go: the reactor stalls at " + clockAt(N.log[N.log.length - 1].h) + ". Reset, or change something."); sync();
}
function go() { if (N.started || N.stuck) return; N.test(); if (!S.touring) { setTab(opts.button ? "run" : "drive"); } sync(); }
const inputs = {
  power: (v) => { N.set = v / N.S.T.P0; N.hold = true; }, rods: (v) => { N.hold = false; N.want = v; },
};
function setOpt(k, v) { opts[k] = v; if (k === "kind" && v === "pwr") opts.plan = "full"; reset(); }
function sync() {
  if (!N) return; const pw = opts.kind === "pwr";
  press("[data-o]", (b) => { const [k, v] = b.dataset.o.split(":"); return String(opts[k]) === v; });
  for (const b of qa("[data-o^=plan],[data-o^=core],[data-o^=rods],[data-o^=fast]")) b.disabled = pw && b.dataset.o !== "plan:full";
  for (const b of qa('[data-act="az5"]')) { b.textContent = pw ? "SCRAM" : "AZ-5: rods in"; b.disabled = N.S.scramAt !== null || !!dry; }
  press('[data-act="hold"]', N.hold); q('[data-act="cool"]').hidden = !pw; q('[data-act="go"]').disabled = N.started && !S.touring; q("#power").max = N.S.T.P0 * 1.1; q("#rods").max = N.S.T.rods; q("#rods").disabled = q("#power").disabled = N.S.scramAt !== null;
}
function boom() {
  gone = { t: 0 }; shake = 2.6; sound.bang(1); lid = { z: 10.5, v: 34, a: 0, w: 1.5, x: 0 };
  fall = makeFall([LID[0], LID[1], 14], [9, 12, 40]); chunks = [];
  for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, s = 5 + rnd() * 17; chunks.push({ p: [rnd() * 6 - 3, rnd() * 6 - 3, 10], v: [Math.cos(a) * s, Math.sin(a) * s, 16 + rnd() * 30], s: 0.4 + rnd() * 0.8, r: rnd() * 6, gr: rnd() < 0.7, k: i % 5 }); }
  for (let i = 0; i < 70; i++) { const a = rnd() * 6.283, s = 6 + rnd() * 26; puff({ p: [0, 0, 11], v: [Math.cos(a) * s, Math.sin(a) * s, 12 + rnd() * 40], r: 2 + rnd() * 4, grow: 2.4, max: 1.5 + rnd() * 2, cols: FIRE, a: 0.85, add: i % 3 > 0, kind: 1, drag: 1.2 }); }
  for (let i = 0; i < 60; i++) { const a = rnd() * 6.283, s = 2 + rnd() * 10; puff({ p: [rnd() * 8 - 4, rnd() * 8 - 4, 14], v: [Math.cos(a) * s, Math.sin(a) * s, 6 + rnd() * 18], r: 4 + rnd() * 5, grow: 2.2, max: 5 + rnd() * 5, col: i % 2 ? "#3a3736" : "#6b6763", a: 0.5, drag: 0.8 }); }
  E.goal.zoom = 0.6; E.goal.off = [4, 4, 20];
}
// ---------- each physics step, and what to say about it ----------
let tick5 = 0;
function step(dt) {
  if (dry) { dry.step(dt); if (!dry.said && dry.water <= 0.45) { dry.said = 1; say("The water is down to the top of the fuel after " + (dry.s / 3600).toFixed(1) + " hours. Bare fuel, still making " + Math.round(dry.mw) + " MW, starts to climb."); return true; } if (dry.said === 1 && dry.burn) { dry.said = 2; sound.bang(0.5); shake = 0.6; say("Hot cladding and steam make hydrogen. It burns inside the containment: " + dry.bar.toFixed(1) + " bar. The concrete holds."); return true; } if (dry.said < 3 && dry.melt >= 1) { dry.said = 3; say("Melted, " + (dry.s / 3600).toFixed(1) + " hours after the cooling stopped. The core is a write-off. It's still inside."); return true; } return false; }
  const k0 = N.events.length, o0 = N.outcome;
  if (N.want !== undefined && !N.hold && N.S.scramAt === null) { const d = hclamp(N.want - N.S.nin, -2 * dt, 2 * dt); N.S.nin += d; if (Math.abs(N.want - N.S.nin) < 0.01) N.want = undefined; }
  if (N.started || !N.hold || N.S.scramAt !== null || N.coastAt !== null) N.step(dt); else return false;
  if (++tick5 % 10 === 0 && !gone) { trace.push([N.t, N.mw()]); if (trace.length > 6000) trace.splice(0, 2000); }
  if (gone) gone.t += dt; if (endAt !== null) endAt += dt;
  let ev = false;
  for (const e of N.events.slice(k0)) {
    ev = true; const p = MW(N.mw());
    if (e.kind === "test") say(opts.kind === "pwr" ? "Half the pumps lose power. In this one, hotter water means a slower reaction." : "The test starts: steam to the turbine is shut off, and four of the eight pumps run on what's left in the spinning turbine.");
    if (e.kind === "pumps") say(opts.kind === "pwr" ? "All the pumps off. The water heats up and thins out, and the reaction backs off with it." : "All the pumps off. Less flow, more steam, and in this core steam means more power.");
    if (e.kind === "button") say(opts.kind === "pwr" ? "SCRAM. Every rod falls in." : (real() ? "01:23:40. AZ-5, the shutdown button. " : "AZ-5, the shutdown button. ") + "All " + N.S.T.rods + " rods start down, " + (N.S.o.rodFix ? 12 : 18) + " seconds top to bottom."); if (e.kind === "auto") say("The automatic trip pushes the button for you.");
    if (e.kind === "surge") { surgeAt = N.t; say(N.S.scramAt !== null && opts.kind === "rbmk" ? p + ", " + (N.t - N.button).toFixed(1) + " seconds after the shutdown button. Power is going up." : p + " and climbing."); }
    if (e.kind === "shut") say("Shut down. " + (N.peak > N.set * 1.6 && opts.kind === "rbmk" ? "It went to " + MW(N.peak * N.S.T.P0) + " on the way, but the fuel held." : "Down to " + p + " and falling."));
  }
  if (!o0 && N.outcome) endAt = 0;
  if (!o0 && N.outcome === "lost") { say("About " + Math.round(N.peak) + " times full power, " + (N.button !== null ? (N.t - N.button).toFixed(1) + " seconds after the button. " : "") + "The fuel shatters, the water flashes to steam, and the 2,000-tonne lid goes. Gertie was standing on it."); boom(); }
  if (!o0 && N.outcome === "fuel") say("Some fuel is damaged. The heat itself turned the reaction back down, and it all stays in the vessel.");
  if (fall && !fall.landed) { fall.step(dt, 0); if (fall.landed) say("Gertie's down safe, under her canopy. Her hat isn't."); }
  if (lid && lid.v !== null) { lid.v -= 9.81 * dt; lid.z += lid.v * dt; lid.a = Math.min(1.42, lid.a + lid.w * dt * 0.42); lid.x += dt * 0.9; if (lid.z < 10 && lid.v < 0) { lid.z = 10; lid.v = null; shake = 1; } }
  for (const c of chunks) if (c.p[2] > 0.3 || c.v[2] > 0) { c.v[2] -= 9.81 * dt; for (let i = 0; i < 3; i++) c.p[i] += c.v[i] * dt; c.r += dt * 3; if (c.p[2] < 0.3 && c.v[2] < 0) { c.p[2] = 0.3; c.v = [0, 0, 0]; } }
  return ev;
}
function frame(dt, m) {
  if (gone && m > 0) { const k = Math.min(6, m * 40); for (let i = 0; i < k; i++) if (rnd() < 0.6) puff({ p: [rnd() * 9 - 4.5, rnd() * 9 - 4.5, 8 + rnd() * 3], v: [rnd() * 2, rnd() * 2, 5 + rnd() * 5], r: 1.4 + rnd() * 1.4, grow: 1.4, max: 0.9 + rnd() * 0.6, cols: FIRE, a: 0.8, add: true, kind: 2 }); else puff({ p: [rnd() * 6 - 3, rnd() * 6 - 3, 14], v: [1.5 + rnd() * 2, rnd() * 2 - 1, 7 + rnd() * 5], r: 3 + rnd() * 3, grow: 2.6, max: 6 + rnd() * 4, col: "#2e2c2c", a: 0.42, drag: 0.25 }); }
  if (dry && dry.water < 1 && dry.water > 0 && rnd() < 0.4) puff({ p: [rnd() * 3 - 1.5, rnd() * 3 - 1.5, 22], v: [rnd() * 2 - 1, rnd() * 2 - 1, 3 + rnd() * 3], r: 1.4, grow: 3, max: 3, col: "#dfe6ee", a: 0.35 });
  shake = Math.max(0, shake - dt * 0.8); const a = shake * 6, tr = a > 0.05 ? "translate(" + ((rnd() - 0.5) * a).toFixed(1) + "px," + ((rnd() - 0.5) * a).toFixed(1) + "px)" : ""; for (const s of [".mk-gl", ".mk-over"]) { const e = stage.querySelector(s); if (e.style.transform !== tr) e.style.transform = tr; }
  if (N.S.scramAt === null) { if (N.hold) q("#rods").value = N.S.nin; q("#rods-out").textContent = rodsIn() + " of " + N.S.T.rods; q("#power-out").textContent = N.hold ? MW(N.set * N.S.T.P0) : "off"; if (N.hold !== S.h0) { S.h0 = N.hold; sync(); } } else if (S.scr !== N) { S.scr = N; sync(); }
  if (S.sound) sound.level(gone ? 0.35 : N.started ? 0.05 + 0.1 * Math.min(1, N.S.P) : 0.03, gone ? 500 : 180, gone ? 0 : 0.25, 50 * (0.6 + 0.4 * N.S.flow));
}
function hud() {
  const C = N.S, dry1 = !!dry; mset("mw", dry1 ? MW(dry.mw) : gone ? "No reading" : MW(N.mw())); mset("clock", dry1 ? (dry.s / 3600).toFixed(1) + " h after" : N.started || N.t > 0 ? clock(N.t) : opts.kind === "rbmk" && opts.plan === "night" ? "01:23:04" : "Ready"); mset("pct", dry1 ? "decay heat" : gone ? "peak " + pct(N.peak) : pct(C.P));
  mset("ormL", opts.kind === "pwr" ? "Containment" : "Rod margin"); mset("orm", opts.kind === "pwr" ? (dry1 ? dry.bar.toFixed(1) : "1.0") + " bar" : C.scramAt === null ? C.orm().toFixed(0) + " rods" : "all going in");
  mset("dbl", !dry1 && C.period > 0 && C.period < 40 && C.P > 0.001 ? (C.period * 0.693).toFixed(C.period < 3 ? 2 : 0) + " s" : "steady"); let a = 0; for (const v of C.a) a += v; mset("void", dry1 ? Math.round((1 - dry.water) * 100) + " % gone" : Math.round((a / C.a.length) * 100) + " %"); mset("fuel", Math.round(dry1 ? dry.T : N.S.enth() / 0.3).toLocaleString("en-AU") + " °C");
  const s = dry1 ? (dry.melt > 0.05 ? ["Melting, contained", "bad"] : ["No cooling at all", "warn"]) : N.outcome === "lost" ? ["Reactor destroyed", "bad"] : N.outcome === "fuel" ? ["Fuel damaged, contained", "bad"] : N.outcome === "shut" ? ["Shut down", "ok"] : N.stuck ? ["Stalled by xenon", "warn"] : C.scramAt !== null ? (C.P > N.set * 1.1 ? ["Button pressed. Power rising", "bad"] : ["Shutting down", "ok"]) : C.P > N.set * 1.5 ? ["Running away", "bad"] : opts.kind === "rbmk" && C.orm() < 15 ? ["Below the 15-rod limit", "warn"] : ["Steady", "ok"];
  mset("state", s[0]); meter.dataset.kind = s[1]; if (!S.noRender) { drawTrace(); drawPanel(); }
}
function draw() {
  const o = [{ cache: "ground", rev: 1, parts: MD.ground }];
  if (opts.kind === "pwr") { o.push({ cache: "pwr", rev: 1, parts: MD.pwr }, { parts: MD.pwrCore(N.S, dry, S.t) }); lab([15, -15, 30], "containment"); }
  else {
    o.push({ cache: "outside", rev: 1, parts: MD.outside }, { cache: "hall", rev: gone ? 2 : 1, parts: () => MD.hall(!!gone) }, { parts: MD.core(N.S, !!gone, S.t) });
    if (!gone) o.push({ cache: "lid", rev: 1, parts: () => MD.lid(false) }); else if (lid) { const m = pose([lid.x, -lid.x, lid.z], -0.8, lid.a); o.push({ cache: "lidwhole", rev: 1, m, parts: () => MD.lid(true) }); }
    for (const c of chunks) o.push({ cache: "chunk" + c.k + (c.gr ? "g" : "c"), rev: 1, m: pose(c.p, c.r, c.r * 0.7), parts: () => MD.chunk(0.4 + c.k * 0.17, c.gr) });
    if (!fall) o.push(...gertieObjs(E, KIT, GU, { p: LID, a: 0.7, hat: !(endAt > 2 || N.t > 70) }));
  }
  if (opts.kind === "pwr") o.push(...gertieObjs(E, KIT, GU, { p: [15, 20, 0.2], a: -0.9, hat: !((dry && dry.burn) || endAt > 2) })); else if (fall) o.push(...gertieObjs(E, KIT, GU, { fall, a: 0.7, scale: 0.75 }));
  if (fall && gone && gone.t > 2.5) { E.goal.off = [fall.p[0] * 0.4, fall.p[1] * 0.4, 6 + fall.p[2] * 0.4]; }
  stage.style.background = lightTheme ? "linear-gradient(#cfdbe6,#eef1ef)" : "linear-gradient(#0b1220,#1a2230)"; return o;
}
// ---------- the tour ----------
const use = (id) => () => { opts = Object.assign({}, DEF, PRESET[id]); reset(); };
const TOUR = [
  { id: "real", name: "26 April 1986, 01:23", start: use("real"), done: () => fall && fall.landed, say: ["The day before, power was held at half, and xenon built up in the core. To keep it running they pulled almost every rod.", () => "The rods meant to stop it carried graphite on their tips, and the tips went in first."] },
  { id: "rods", name: "The same night, better rods", start: use("rods"), done: () => N.outcome && endAt > 3, say: ["Same xenon, same pumps, same button. The only change is graphite all the way to the bottom, with no water under it to push out.", "Down, straight away. Every RBMK still running had its rods changed after 1986."] },
  { id: "nobutton", name: "The same night, nobody presses it", start: use("nobutton"), done: () => N.t > 90, say: ["The 1986 rods again, but this time nobody touches the button.", "It just sits there at 200 MW. In this model, anyway. It was the shutdown that set it off."] },
  { id: "planned", name: "The test as planned", start: use("planned"), done: () => N.outcome && endAt > 3, say: ["No ten-hour wait at half power, and the test done at 700 MW, as the plan said.", () => "It still jumps, to " + MW(N.peak * N.S.T.P0) + ", because the rods are the same. The fuel holds and it shuts down."] },
  { id: "pwr", name: "The other kind", start: use("pwr"), done: () => N.outcome && endAt > 3, say: ["A pressurised water reactor at full power: half its pumps lost, then the button.", "The power only ever falls. Its water is what keeps the reaction going, so losing water slows it."] },
];
const speed = () => { if (dry) return 1; if (!N.started) return 1; if (gone) return gone.t < 6 ? 1 : 2.5; if (N.button === null) return opts.button ? (N.t < 31 ? 5 : 1) : 9; const s = N.t - N.button; return s < 7.5 && opts.kind === "rbmk" ? 0.6 : 2; };
const HS = house({
  E, dt: 0.005, step, frame, draw, hud, reset, go, sync, speed, tour: TOUR, idle: "Press 26 April 1986 to watch the night play through, or change something first and start the test yourself.",
  snap: () => ({ opts: Object.assign({}, opts) }), restore: (s) => { opts = Object.assign({}, s.opts); reset(); }, input: (id, v) => { inputs[id](v); sync(); },
  key: () => [N.outcome, N.failAt, N.peak, N.mw(), N.S.t],
  acts: {
    az5: () => { if (N.stuck) return; N.press(false); }, pumps: () => { if (N.coast < 8) N.tripPumps(); }, hold: () => { N.hold = !N.hold; N.set = Math.max(N.S.P, 0.005); N.want = undefined; },
    preset: (b) => { opts = Object.assign({}, DEF, PRESET[b.dataset.p]); reset(); if (b.dataset.p === "real") { S.last = { opts: Object.assign({}, opts) }; go(); S.auto = true; } else { const c = TOUR.find((x) => x.id === b.dataset.p); if (c) say("<b>" + c.name + ".</b> " + c.say[0]); else say("Full power, " + rodsIn() + " rods in, nothing wrong. Now drive it: the Drive tab has the rods and the pumps."); if (b.dataset.p === "full") setTab("drive"); } },
    set: (b) => { const [k, v] = b.dataset.o.split(":"); setOpt(k, v === "true" ? true : v === "false" ? false : v); say(""); },
    cool: () => { if (dry) return; N.press(false); dry = makeDry(N.S); dry.said = 0; say("Every pump off, no emergency cooling, no power. The rods are in, and it doesn't matter: the fission products are still making " + Math.round(0.0622 * 3400 * 0.6) + " MW. Time runs 900 times faster from here."); },
  },
});
Object.defineProperty(window.__fig, "N", { get: () => N }); Object.defineProperty(window.__fig, "dry", { get: () => dry }); Object.defineProperty(window.__fig, "fall", { get: () => fall });
