// ===================== the page: a hot bearing, one small bang, and whether the dust on the floor turns it into a big one =====================
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [-8, -4, 22], ao: 0.8, ink: 0.4, bloom: 1 }); E.bindTools(stage);
const GU = 2.6, KIT = gertieKit("stand", GU), MD = makeModels(E), GAT = [24, -3, 43.5];
const DEF = { dust: "corn", layer: 2, swept: {}, start: "leg2", vents: false, isolate: false, sensor: false, inLeg: 180, inSilo: 90 };
const PRESET = { dusty: {}, clean: { layer: 0.2 }, sensor: { sensor: true }, protect: { vents: true, isolate: true }, sweep: { swept: { head: 1 } }, paper: { layer: 0.8 }, weld: { start: "silo2", layer: 1, inSilo: 140 } };
let opts = Object.assign({}, DEF), B = null, b = null, phase = "idle", pieces = [], fall = null, afterT = 0, shake = 0, trace = [], hatOff = false, frameN = 0, rate = 1, lastV = "";
const LIVE_RATE = 0.04, room = (id) => B.R[RI[id]], fmt = (v, d) => v.toFixed(d === undefined ? 0 : d), nLit = () => B.R.filter((r) => r.lit !== null).length;
const AREAS = [["Receiving shed", ["shed"], "shed"], ["Boot pit", ["pit"], "pit"], ["Elevator", ["leg1", "leg2"]], ["Headhouse", ["head1", "head2", "head3"], "head"], ["Gallery", ["gal1", "gal2"], "gal"], ["Tunnel", ["tun1", "tun2"], "tun"], ["Silos", ["silo1", "silo2", "silo3", "silo4"]]];
// ---------- the meter ----------
const meter = q(".hs-meter"), side = q(".hs-side");
meter.innerHTML = '<div class="hs-big"><b data-m="big"></b><small data-m="sub"></small></div><div class="hs-rows"><span data-m="l1"></span><b data-m="v1"></b><span>Dust on the floors</span><b data-m="mm"></b><span class="x">Rooms burnt</span><b class="x" data-m="lit"></b><span class="x">Walls gone</span><b class="x" data-m="lost"></b></div><div class="hs-state" data-m="state"></div><span class="hs-cap" data-m="cap"></span>';
const mset = (k, t) => { const n = meter.querySelector("[data-m=" + k + "]"); if (n.textContent !== t) n.textContent = t; };
const CH = chart(meter, 184, 74), COLR = { shed: "#8fd0ff", pit: "#c79bff", leg2: "#ffd23f", head1: "#ff9a5a", gal1: "#8fe3ae", tun1: "#ff7fa8", silo2: "#e9edf4" };
function drawTrace() {
  const x = CH.x, w = CH.w, h = CH.h; x.clearRect(0, 0, w, h); x.font = "8px ui-monospace,monospace";
  if (phase === "idle" || phase === "bearing" || phase === "stopped") { mset("cap", "Bearing temperature, °C"); const top = DUSTS[opts.dust].tl > 900 ? 400 : DUSTS[opts.dust].tl + 40, Y = (v) => h - 6 - ((v - 20) / (top - 20)) * (h - 14), line = (v, t, c) => { x.strokeStyle = c; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(0, Y(v)); x.lineTo(w, Y(v)); x.stroke(); x.setLineDash([]); x.fillStyle = c; x.fillText(t, 2, Y(v) - 2); }; if (DUSTS[opts.dust].tl < 900) line(DUSTS[opts.dust].tl, "dust lights, " + DUSTS[opts.dust].tl, "#ff8a66"); line(BR.trip, opts.sensor ? "sensor stops the belt, 80" : "80", opts.sensor ? "#8fe3ae" : "#9aa3b2"); x.strokeStyle = "#ffb04a"; x.lineWidth = 1.8; x.beginPath(); trace.forEach((v, i) => x[i ? "lineTo" : "moveTo"]((i / 260) * w, Y(v))); x.stroke(); return; }
  mset("cap", "Pressure, bar over. " + "Cladding goes at 0.07 to 0.12"); const T1 = Math.max(0.6, B.t), X = (t) => 18 + (t / T1) * (w - 20), Y = (v) => h - 10 - (hclamp(v, 0, 6) / 6) * (h - 16); x.strokeStyle = "#ffffff1c"; x.fillStyle = "#9aa3b2"; for (const v of [0, 3, 6]) { x.beginPath(); x.moveTo(18, Y(v)); x.lineTo(w, Y(v)); x.stroke(); x.fillText(String(v), 4, Y(v) + 3); } x.fillText("0", 18, h); x.textAlign = "right"; x.fillText(Math.round(T1 * 1000) + " ms", w, h); x.textAlign = "left";
  x.lineWidth = 1.2; for (const k in COLR) { x.strokeStyle = COLR[k]; x.beginPath(); let f = true; for (const r of trace) { x[f ? "moveTo" : "lineTo"](X(r[0]), Y(r[1][k])); f = false; } x.stroke(); }
}
// ---------- the panel: how much dust is in the air of each part of the plant, against the least that will burn ----------
side.innerHTML = "<h4>Dust in the air, grams in a cubic metre</h4>"; const PN = chart(side, 270, 142), psay = document.createElement("p"); side.appendChild(psay);
function drawPanel() {
  const x = PN.x, w = PN.w, DD = DUSTS[opts.dust]; x.clearRect(0, 0, w, PN.h); x.fillStyle = "#1a1d24"; x.fillRect(0, 0, w, PN.h); x.font = "9px ui-monospace,monospace"; const X = (c) => 84 + Math.min(1, Math.sqrt(c / 600)) * (w - 92);
  AREAS.forEach(([name, ids], i) => { const y = 16 + i * 17.4; let c = 0, lit = false, done = true, gone = false; for (const id of ids) { const r = room(id); c = Math.max(c, B.conc(r)); if (r.lit !== null) lit = true; if (r.lit !== null && !r.dead) done = false; if (r.gone) gone = true; }
    x.fillStyle = gone ? "#ff9a7a" : "#c6cedb"; x.fillText(name, 4, y + 9); x.fillStyle = "#262a33"; x.fillRect(84, y, w - 92, 12); x.fillStyle = lit ? (done ? "#5b5350" : "#ff8a2c") : c > DD.mec ? "#e0b04a" : "#8d7a4c"; x.fillRect(84, y, X(c) - 84, 12); if (lit) { x.fillStyle = done ? "#a8a29c" : "#fff"; x.fillText(done ? "burnt" : "on fire", 90, y + 9); } });
  if (DD.mec < 1e6) { const m = X(DD.mec); x.strokeStyle = "#ff6a4a"; x.setLineDash([3, 2]); x.lineWidth = 1.4; x.beginPath(); x.moveTo(m, 12); x.lineTo(m, 138); x.stroke(); x.setLineDash([]); x.fillStyle = "#ff8a66"; x.fillText("least that burns, " + DD.mec, m - 34, 9); }
  let t, k = ""; const mass = opts.layer * GD.bulk / 1000, gal = (mass * 400 * 1000) / 1050;
  if (phase === "idle" || phase === "bearing") { t = opts.layer < 0.35 ? "Floors swept. There is dust in the elevator, there always is, and nothing much anywhere else." : fmt(opts.layer, 1) + " mm on the floor doesn't look like much. Thrown into the air of the gallery it is " + Math.round(gal) + " g in every cubic metre."; k = gal > DD.mec ? "warn" : "ok"; }
  else if (phase === "stopped") { t = "Belt stopped, bearing cooling. The dust never knew."; k = "ok"; }
  else if (phase === "dud") { t = "Nothing here to burn."; k = "ok"; }
  else if (phase === "blast") { const up = B.R.filter((r) => r.lit === null && B.conc(r) > DD.mec && !r.c.id.startsWith("leg")).length, on = B.R.filter((r) => r.lit !== null && !r.dead).length; t = nLit() <= 2 ? "The first one stays in the elevator and shakes the rest of the plant." : up ? "The wind runs ahead of the flame and lifts the dust off the floors. The flame arrives in air that is ready to burn." : on ? "Every room it reaches feeds the next one." : "Burnt out."; k = nLit() <= 2 && !up ? "warn" : "bad"; }
  else { t = nLit() <= 2 ? "The flame got out and found nothing to burn." : "The elevator burnt " + fmt(room("leg1").fuel + room("leg2").fuel) + " kg of dust. The rest of the plant gave it another " + fmt(B.R.reduce((s, r) => s + r.fuel, 0) - room("leg1").fuel - room("leg2").fuel) + " kg."; k = nLit() <= 2 ? "ok" : "bad"; }
  if (psay.textContent !== t) psay.textContent = t; psay.dataset.kind = k;
}
// ---------- setting up, starting, stopping ----------
const home = () => { const s = stage.clientWidth < 500; E.goal.off = s ? [2, 0, 26] : [4, 0, 23]; E.goal.zoom = s ? 1.0 : 0.84; };
function reset() { B = makeBlast(opts); b = makeBearing(DUSTS[opts.dust].tl); phase = "idle"; pieces = []; fall = null; afterT = 0; shake = 0; trace = []; hatOff = false; frameN = 0; rate = 1; puffs = []; hSeed = 11; S.auto = false; home(); sync(); }
function light() { if (B.ignite()) { phase = "blast"; trace = []; if (opts.start === "leg2") say("250 °C on the casing, and the dust inside lights.".replace("250", String(DUSTS[opts.dust].tl))); } else { phase = "dud"; say("It gets hot, it glows, and nothing happens. " + (DUSTS[opts.dust].kst ? "Not enough dust in the air there." : "Rock dust doesn't burn.")); afterT = 0; } }
function go() { if (phase !== "idle") return; if (opts.start === "leg2") { phase = "bearing"; trace = []; say("A bearing at the top of the elevator has run dry. " + (opts.sensor ? "There's a sensor on it." : "Nobody is watching it.")); } else { say("Somebody is welding on silo 2 while it's being filled."); light(); } sync(); }
const inputs = { layer: (v) => { opts.layer = v / 10; reset(); }, fill: (v) => { opts.inSilo = v; reset(); } };
function sync() {
  if (!B) return; const e = q("#layer"); if (document.activeElement !== e) e.value = opts.layer * 10; q("#layer-out").textContent = fmt(opts.layer, 1) + " mm"; q("#fill").value = opts.inSilo; q("#fill-out").textContent = opts.inSilo + " g/m³";
  press("[data-d]", (n) => n.dataset.d === opts.dust); press("[data-s]", (n) => n.dataset.s === opts.start); press("[data-w]", (n) => !!opts.swept[n.dataset.w]); press("[data-k]", (n) => !!opts[n.dataset.k]); q('[data-act="go"]').disabled = phase !== "idle" && !S.touring;
}
function burst(id) { // a wall that has gone: its panels, as pieces, and the fire that comes out after them
  const g = GEO[id], r = room(id), s = 14 + 60 * Math.min(1.2, r.over), n = id.startsWith("silo") ? 0 : id.startsWith("leg") ? 0 : 12; shake = Math.min(2.2, shake + 0.7); sound.bang(0.6);
  for (let i = 0; i < n; i++) { const up = i % 3 === 0, x = g[0] + rnd() * (g[1] - g[0]), p = up ? [x, g[2] + rnd() * (g[3] - g[2]), g[5]] : [x, i % 2 ? g[2] : g[3], g[4] + 1 + rnd() * (g[5] - g[4] - 2)]; pieces.push({ p, v: up ? [rnd() * 14 - 7, rnd() * 14 - 7, s * (0.6 + rnd() * 0.5)] : [rnd() * 16 - 8, (i % 2 ? -1 : 1) * s * (0.5 + rnd() * 0.6), s * 0.25 * rnd() + 4], a: rnd() * 6, w: rnd() * 8 - 4, b: rnd() * 6, u: rnd() * 8 - 4, k: i }); }
  if (id.startsWith("silo")) { const i = +id[4] - 1; pieces.push({ cap: true, p: [SX[i], -3, 38.4], v: [rnd() * 8 - 4, 5 + rnd() * 6, s * 1.1], a: 0, w: 0.6, b: 0, u: 1.6 + rnd() }); }
  if (id === "gal2" && !fall) fall = makeFall([GAT[0], GAT[1], GAT[2] + 0.5], [13, -0.6, 32]);
}
function step(dt) {
  let ev = false;
  if (phase === "bearing") { b.step(dt); if (++frameN % 3 === 0) { trace.push(b.T); if (trace.length > 260) trace.shift(); }
    if (opts.sensor && b.T >= BR.trip && !b.stopped) { b.stopped = true; phase = "stopped"; afterT = 0; say("80 °C. The sensor stops the belt, " + Math.round(b.s / 60) + " minutes in. Somebody has to change a bearing."); return true; }
    if (b.T > 160 && lastV !== "hot") { lastV = "hot"; say("160 °C. It's glowing dull red and there's dust on the casing."); } if (b.lit || (DUSTS[opts.dust].kst === 0 && b.T > 330)) { lastV = ""; light(); return true; } return false; }
  if (phase === "stopped") { b.step(dt); afterT += dt; if (++frameN % 3 === 0) { trace.push(b.T); if (trace.length > 260) trace.shift(); } return false; }
  if (phase === "dud") { afterT += dt; return false; } if (phase !== "blast" && phase !== "after") return false;
  // the blast runs in its own time, about thirty times slower than life, and speeds up to real time once it is over
  rate = phase === "blast" ? (B.busy ? LIVE_RATE : LIVE_RATE * 3) : Math.min(1, rate * (1 + dt * 1.6)); const T = dt * rate;
  if (phase === "blast") {
    S.bt = (S.bt || 0) + T; const k0 = B.events.length; while (S.bt >= GD.dt) { S.bt -= GD.dt; B.step(); if (Math.round(B.t / GD.dt) % 40 === 0) { const o = {}; for (const k in COLR) o[k] = B.R[RI[k]].over || 0; trace.push([B.t, o]); } }
    for (const e of B.events.slice(k0)) { const r = B.R[e.x], id = r ? r.c.id : "", n = r ? r.c.name.toLowerCase() : ""; hatOff = true;
      if (e.kind === "wall") { burst(id); if (id.startsWith("leg")) { if (!S.legSaid) { S.legSaid = 1; say("The elevator splits, " + Math.round((B.t - B.lit) * 1000) + " milliseconds in. That was the small one."); } } else if (id.startsWith("silo")) say("The tops come off the silos."); else say(({ shed: "The receiving shed opens up.", gal: "The gallery goes, 40 metres up." }[id.replace(/[0-9]/g, "")]) || "The cladding comes off the headhouse, floor by floor."); }
      if (e.kind === "cross" && !id.startsWith("leg")) { ev = true; if (nLit() === 3) say("The flame follows the wind out of the elevator and into the " + n + ". This is the second one."); }
      if (e.kind === "vent") say("The vents on the elevator pop and throw the fire outside."); if (e.kind === "detect") say("A detector sees the pressure and the valves start to shut."); if (e.kind === "shut") say("Valves shut, " + Math.round((B.t - B.shut) * 1000) + " ms later. The elevator is on its own."); }
    if (B.over) { phase = "after"; afterT = 0; rate = LIVE_RATE; const n = B.lost; say(nLit() <= 2 ? "One bang, one ruined elevator, and it's over in " + Math.round((B.quietAt - B.lit) * 1000) + " milliseconds." : "Done in " + ((B.quietAt || B.t) - B.lit).toFixed(1) + " seconds. " + (n ? n + " parts of the plant lost their walls." : "It caught in " + nLit() + " places, but nothing had enough in it to push the walls out.")); }
  } else { afterT += dt; if (rate < 0.5) hatOff = true; }
  pieces = pieces.filter((p) => p.p[2] > -34); for (const p of pieces) { const off = p.p[1] > YC + 1 || p.p[0] < -87 || p.p[0] > 75; if (!off && p.down) continue; const k = Math.exp(-0.25 * T); p.v[0] *= k; p.v[1] *= k; p.v[2] -= 9.81 * T; for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * T; p.a += p.w * T; p.b += p.u * T; if (!off && p.p[2] < 0.3 && p.p[2] > -3) { p.p[2] = 0.3; p.down = true; p.v = [0, 0, 0]; p.b = p.cap ? 0 : Math.PI / 2; } }
  if (fall && !fall.landed) { fall.step(T, 0); if (fall.landed) say("Gertie was on the gallery roof. She's down, under her canopy, without her hat."); } return ev;
}
function frame(dt, m) {
  if (phase === "blast" || phase === "after") {
    const bt = m * rate; for (const r of B.R) { if (r.lit === null) continue; const g = GEO[r.c.id], on = !r.dead, id = r.c.id;
      if ((r.gone || r.vent) && r.out > 20 && !id.startsWith("tun")) { const n = Math.min(5, 1 + r.out / 60); for (let i = 0; i < n; i++) { const leg = id.startsWith("leg"), fr = rnd() < 0.55 && !leg, up = id.startsWith("silo") || rnd() < 0.3, p = leg ? [-22, -3.6, g[4] + rnd() * (g[5] - g[4])] : up ? [g[0] + rnd() * (g[1] - g[0]), g[2] + rnd() * (g[3] - g[2]), g[5]] : [g[0] + rnd() * (g[1] - g[0]), fr ? g[3] : g[2], g[4] + rnd() * (g[5] - g[4])], v = r.out * (0.2 + rnd() * 0.25); puff({ p, v: leg ? [v, rnd() * v, rnd() * 6] : up ? [rnd() * v - v / 2, rnd() * v - v / 2, v] : [rnd() * v - v / 2, fr ? v : -v, v * 0.4 * rnd()], r: leg ? 1.2 : 2.4 + rnd() * 2.4, grow: 1.8, max: 0.16 + rnd() * 0.24, cols: FIRE, a: 0.62, add: rnd() < 0.3, kind: 1, drag: 3.5 }); } }
      if (phase === "after" && r.gone && rnd() < 0.10 && rate > 0.2) puff({ p: [g[0] + rnd() * (g[1] - g[0]), g[2] + rnd() * (g[3] - g[2]), Math.min(g[5], g[4] + 8)], v: [2 + rnd() * 2, -1, 4 + rnd() * 4], r: 3, grow: 2.6, max: 5 + rnd() * 3, col: "#3b3734", a: 0.36, drag: 0.2 }); }
    if (phase === "after" && nLit() > 2 && afterT > 3) { E.goal.zoom = Math.max(0.7, E.goal.zoom - dt * 0.03); }
  }
  shake = Math.max(0, shake - dt * 0.9); const a = shake * 6, tr = a > 0.05 ? "translate(" + ((rnd() - 0.5) * a).toFixed(1) + "px," + ((rnd() - 0.5) * a).toFixed(1) + "px)" : ""; for (const s of [".mk-gl", ".mk-over"]) { const e = stage.querySelector(s); if (e.style.transform !== tr) e.style.transform = tr; }
  if (S.sound) sound.level(phase === "blast" ? 0.4 : phase === "after" ? 0.12 : phase === "stopped" ? 0.01 : 0.06, phase === "blast" ? 260 : 400, phase === "bearing" ? 0.12 + 0.2 * hclamp((b.T - 80) / 170, 0, 1) : phase === "idle" ? 0.1 : 0, 50 + (phase === "bearing" ? Math.max(0, b.T - 80) * 2 : 0));
}
function hud() {
  const bl = phase === "blast" || phase === "after"; let mx = 0; for (const r of B.R) mx = Math.max(mx, bl ? r.peak : 0); const t = B.lit === null ? 0 : (phase === "after" ? (B.quietAt || B.t) : B.t) - B.lit;
  mset("big", bl ? Math.round(t * 1000).toLocaleString("en-AU") + " ms" : Math.round(b.T) + " °C"); mset("sub", bl ? (phase === "blast" ? (rate > LIVE_RATE ? "1/8 speed" : "1/25 speed") : "start to finish") : phase === "bearing" || phase === "stopped" ? Math.round(b.s / 60) + " min" : "bearing"); mset("l1", bl ? "Highest pressure" : "Elevator dust"); mset("v1", bl ? mx.toFixed(2) + " bar" : opts.inLeg + " g/m³"); mset("mm", fmt(opts.layer, 1) + " mm"); mset("lit", nLit() + " of " + B.R.length); mset("lost", String(B.lost));
  const s = phase === "idle" ? ["Running", "ok"] : phase === "bearing" ? (b.T > 160 ? ["Bearing glowing", "bad"] : ["Bearing running hot", "warn"]) : phase === "stopped" ? ["Belt stopped", "ok"] : phase === "dud" ? ["Nothing lit", "ok"] : phase === "blast" ? (nLit() > 2 ? ["Second explosion", "bad"] : ["First explosion", "warn"]) : nLit() > 2 ? [B.lost ? "Plant destroyed" : "Fires, no explosion", B.lost ? "bad" : "warn"] : ["One elevator lost", "warn"]; if (phase === "after" && nLit() > 2 && B.lost && B.lost < 5) s[0] = B.lost + " parts lost"; mset("state", s[0]); meter.dataset.kind = s[1]; if (!S.noRender) { drawTrace(); drawPanel(); }
}
const hh = (a, b2) => { const v = Math.sin(a * 127.1 + b2 * 311.7) * 43758.5453; return v - Math.floor(v); };
function draw() {
  if (S.noRender) return []; const o = [{ cache: "ground", rev: 1, parts: MD.ground }, { cache: "kit", rev: 1, parts: MD.kit }];
  for (let i = 0; i < 4; i++) o.push({ cache: "silo" + i, rev: 1, parts: () => MD.silo(i) });
  for (const c of ROOMS) { if (c.id.startsWith("leg") || c.id.startsWith("tun") || c.id === "pit") continue; const r = room(c.id); if (!c.id.startsWith("silo")) o.push({ cache: "fr" + c.id, rev: 1, parts: () => MD.frame(c.id) }); if (!r.gone) o.push({ cache: "sk" + c.id, rev: 1, parts: () => MD.skin(c.id) }); }
  const torn = !!(room("leg1").gone || room("leg2").gone); o.push({ cache: "leg" + (torn ? 1 : 0), rev: 1, parts: () => MD.leg(torn) }); if (opts.vents) { const v = !!(room("leg1").vent || room("leg2").vent); o.push({ cache: "vents" + (v ? 1 : 0), rev: 1, parts: () => MD.vents(v) }); }
  for (const p of pieces) o.push({ cache: p.cap ? "cap" : "pn" + (p.k % 3), rev: 1, m: pose(p.p, p.a, p.b), parts: () => (p.cap ? MD.cap() : MD.panel(p.k)) });
  // dust: lying on the floors, hanging in the air; and the fire, as much of each room as the sums say is alight
  const live = [], T = S.t; ROOMS.forEach((c, ri) => {
    const r = B.R[ri], g = GEO[c.id], mm = c.A && !/leg|silo/.test(c.id) ? (r.L / c.A / GD.bulk) * 1000 : 0; if (mm > 0.15 && !/leg|silo/.test(c.id)) live.push(E.box(g[0] + 0.5, g[1] - 0.5, g[2] + 0.5, g[3] - 0.4, g[4] + (c.id === "pit" || c.id.startsWith("tun") ? 0.1 : c.id.startsWith("gal") ? 0.72 : 0.08), g[4] + (c.id.startsWith("gal") ? 0.74 : 0.1) + Math.min(5, mm) * 0.09, lightTheme ? "#d8b878" : "#b8935a", { mat: "matte", bevel: 0 }));
    const cc = B.conc(r), fr = r.lit !== null ? r.vb / c.V : 0, leg = c.id.startsWith("leg"), n = leg ? 14 : 18, size = Math.min(6.5, Math.cbrt(c.V) * (leg ? 0.5 : 0.42)); if (leg && !torn && r.lit === null) return;
    for (let i = 0; i < n; i++) { const zt = c.id.startsWith("silo") ? GRAIN[+c.id[4] - 1] + 3 : g[4], p = [g[0] + (0.08 + 0.84 * hh(i, ri)) * (g[1] - g[0]), g[2] + (0.15 + 0.7 * hh(i + 31, ri)) * (g[3] - g[2]), zt + (0.08 + 0.84 * hh(i + 67, ri)) * (g[5] - zt)]; if (leg) p[0] = -22.8; const on = r.lit !== null && !r.dead && hh(i + 11, ri) < fr * 1.25 + 0.05, k = 0.75 + 0.25 * Math.sin(T * 9 + i * 2.1); if (on) { E.sprite(p, size * k, FIRE[1 + ((i + Math.floor(T * 5)) % 3)], 0.34, true, 1); if (i % 2) E.sprite([p[0], p[1], p[2] + 1], size * 0.75 * k, "#ffa030", 0.5, true, 2); } else if (r.lit !== null && r.dead && phase !== "idle") { if (i % 3 === 0 && afterT < 14) E.sprite(p, size * 0.9, "#38322e", 0.26 * (1 - afterT / 14)); } else if (cc > 12 && !leg) E.sprite(p, size, lightTheme ? "#c9a766" : "#a98a55", Math.min(0.34, cc / 900)); }
  });
  if (phase === "bearing" || phase === "stopped") { const k = hclamp((b.T - 90) / 170, 0, 1); live.push(E.sphere([-24, -1, 51.6], 0.75, "#5a4a44", { emit: ["#ff5a1e", k * 1.4], mat: "steel" })); if (k > 0.05) { E.sprite([-24, 0, 51.6], 1.5 + 2.5 * k, "#ff7a2a", 0.55 * k, true, 1); lab([-24, 0, 57.5], Math.round(b.T) + " °C", k > 0.5 ? "#ff9a7a" : undefined, 13); } } o.push({ parts: live });
  if (fall) o.push(...gertieObjs(E, KIT, GU, { fall, a: 1.1, scale: 0.8 })); else o.push(...gertieObjs(E, KIT, GU, { p: GAT, a: 1.1, hat: !hatOff && !((phase === "stopped" || phase === "dud") && afterT > 2) }));
  if (fall && (fall.canopy || phase === "after")) { E.goal.off = [fall.p[0] * 0.25, fall.p[1] * 0.2, 16 + Math.min(14, fall.p[2] * 0.16)]; }
  stage.style.background = lightTheme ? "linear-gradient(#c7d9e6,#f3ead8)" : "linear-gradient(#14203a,#4a3a44 78%,#5a4238)"; return o;
}
// ---------- the tour ----------
const use = (id) => () => { opts = Object.assign({}, DEF, PRESET[id], { swept: Object.assign({}, PRESET[id].swept) }); reset(); };
const TOUR = [
  { id: "clean", name: "A swept plant", start: use("clean"), done: () => phase === "after" && afterT > 6, say: ["Grain goes up the orange elevator to the top and along the gallery into the silos. A bearing at the top has run dry.", "One elevator. That's the smallest a grain explosion gets, and it's because of a broom."] },
  { id: "dusty", name: "The same bearing, 2 mm of dust", start: use("dusty"), done: () => phase === "after" && (!fall || fall.landed) && afterT > 6, hold: 9, say: ["Nothing has changed except the floors. Two millimetres, about the thickness of a coin.", () => "The elevator had " + ((opts.inLeg * 52) / 1000).toFixed(0) + " kg of dust in it. The floors had " + ((ROOMS.reduce((s, r) => s + (/leg|silo/.test(r.id) ? 0 : r.A), 0) * 2 * GD.bulk) / 1e6).toFixed(1) + " tonnes."] },
  { id: "sensor", name: "The same dust, and a sensor", start: use("sensor"), done: () => phase === "stopped" && afterT > 4, say: ["Same dry bearing, same dirty floors. This one has a temperature sensor on it.", "The cheapest thing in the plant."] },
  { id: "protect", name: "No sensor, but vents and valves", start: use("protect"), done: () => phase === "after" && afterT > 6, say: ["Vents down the side of the elevator, and fast valves top and bottom that cut it off from everything else.", "It still blows up. It just does it on its own."] },
  { id: "sweep", name: "Only the headhouse swept", start: use("sweep"), done: () => phase === "after" && afterT > 7, say: ["They swept the tower and left the pit, the shed and the tunnel, because nobody looks there.", () => "It took the way that was left: down into the pit" + (room("shed").gone ? ", out through the shed" : "") + (room("tun2").lit !== null ? ", along the tunnel" : "") + (room("silo1").gone ? " and up through the silos." : ".")] },
];
const speed = () => (phase === "bearing" ? 2.4 : phase === "after" ? 1.2 : 1);
const HS = house({
  E, dt: 0.02, step, frame, draw, hud, reset: () => { S.legSaid = 0; S.bt = 0; lastV = ""; reset(); }, go, sync, speed, puffK: () => (phase === "blast" || phase === "after" ? rate : 1), tour: TOUR, idle: "Set the dust on the floors, then let the bearing run hot.",
  snap: () => ({ opts: JSON.parse(JSON.stringify(opts)) }), restore: (s) => { opts = JSON.parse(JSON.stringify(s.opts)); reset(); }, input: (id, v) => { inputs[id](v); sync(); }, key: () => [phase, b.T, B.t, B.lost, nLit(), B.R.map((r) => r.peak)],
  acts: {
    preset: (e) => { S.legSaid = 0; S.bt = 0; lastV = ""; use(e.dataset.p)(); S.last = { opts: JSON.parse(JSON.stringify(opts)) }; go(); S.auto = true; }, dust: (e) => { opts.dust = e.dataset.d; reset(); say(DUSTS[opts.dust].name + (DUSTS[opts.dust].kst ? ": burns from " + DUSTS[opts.dust].mec + " g in a cubic metre of air." : ": it's rock.")); }, start: (e) => { opts.start = e.dataset.s; if (opts.start !== "leg2") opts.inSilo = Math.max(opts.inSilo, 140); reset(); }, sweep: (e) => { const k = e.dataset.w; opts.swept = Object.assign({}, opts.swept, { [k]: opts.swept[k] ? 0 : 1 }); reset(); }, kit: (e) => { opts[e.dataset.k] = !opts[e.dataset.k]; reset(); },
  },
});
Object.defineProperty(window.__fig, "B", { get: () => B }); Object.defineProperty(window.__fig, "phase", { get: () => phase }); Object.defineProperty(window.__fig, "fall", { get: () => fall });
