// ===================== the wind tunnel: what happens, and drawing it =====================
const storyEl = document.getElementById("shot"), cardEl = document.getElementById("card");
let storyQ = [], storyAt = -9, lastStory = "";
const say = (t) => { if (t !== lastStory) { lastStory = t; storyEl.textContent = t; } };
const tell = (t, first) => { if (first) { storyQ = []; storyAt = S.t; say(t); } else storyQ.push(t); };
function storyTick() { if (storyQ.length && S.t - storyAt > 4.2) { storyAt = S.t; say(storyQ.shift()); } }
const fill = (s, o) => { let out = s; for (const k in o) out = out.split("#" + k).join(o[k]); return out; };
const kmh = (ms) => fmtN(ms * 3.6);
const PAINT_K = 0.72;
let shakeImp = 0; const bump = (a) => { if (a > shakeImp) shakeImp = a; };
let flyBits = [], hatFly = null, gRev = 0, paintK = 0, lastPaint = -99, fanA = 0, tableYaw = 90;

function reissueHat() { if (S.hat === "gone" || S.hat === "off") { S.hat = "on"; bob = null; hatFly = null; voxDirty = true; } }
function standUp(quiet) { S.phase = "up"; S.tipA = 0; S.tipW = 0; S.slide = 0; S.slideV = 0; S.hover = 0; S.flew = false; voxDirty = true; tail = null; if (!quiet) tell(kitOf(S.pose).guest ? TXT.gUp : TXT.up, true); }
// anything that changes the set-up puts her back on her feet with her hat on
function newSetup() { marks = null; S.phase = "up"; S.tipA = 0; S.tipW = 0; S.slide = 0; S.slideV = 0; S.hover = 0; S.flew = false; S.handSaid = false; S.crisisSaid = false; if (S.hat !== "none") { S.hat = "on"; bob = null; hatFly = null; } voxDirty = true; tail = null; gRev++; lastPaint = -99; }

function events(dt) {
  const kit = kitOf(S.pose), v = S.vNow / 3.6, f = tunnelForces(cfgNow(), v), m = marksNow();
  // the hat: off her head first, then the strap
  if (S.hat === "on" && f.hatLifts) { S.hat = "off"; bob = null; voxDirty = true; bump(1.5); tell(fill(TXT.hatOff, { V: fmtN(S.vNow) }), true); }
  else if (S.hat === "off" && f.strapGoes) { S.hat = "gone"; S.hats++; saveHats(); const X = bodyXf(); hatFly = { p: bob ? bob[1].slice() : chinAt(X), v: [8, (Math.sin(S.t * 7) * 1.5), 2.5], spin: 0, dead: 0 }; tell(fill(TXT.strap, { V: fmtN(S.vNow), N: fmtN(S.hats) }), true); }
  else if ((S.hat === "off" || S.hat === "gone") && S.phase === "up" && S.vNow < Math.min(40, m.hat * 3.6 * 0.5)) { reissueHat(); tell(TXT.newHat, true); }
  S.rock = 0;
  if (S.phase === "up" && !S.post && !kit.ball && f.ratio > 0.6 && f.ratio < 1) { S.tipKind = f.roll ? "roll" : "pitch"; const k = (f.ratio - 0.6) / 0.4; S.rock = k * k * 0.03 * Math.max(0, 0.5 + 0.5 * Math.sin(S.t * 6.1) * Math.sin(S.t * 2.3 + 1)); }   // the gusts start to rock her before they tip her
  if (S.phase === "up") {
    if (S.post) { const want = f.liftRatio >= 1 ? Math.min(1.15, 0.45 + (f.liftRatio - 1) * 2.2) : 0; if (want > 0 && !S.flew) { S.flew = true; bump(5); puffAt([CX, 0, 0], 14, 1.3); tell(fill(kit.guest ? TXT.gFly : TXT.fly, { V: fmtN(S.vNow), NAME: kit.name }), true); } if (want === 0 && S.flew && S.hover < 0.05) S.flew = false; const tgt = want > 0 ? want + 0.05 * Math.sin(S.t * 2.3) : 0; S.hover += (tgt - S.hover) * Math.min(1, dt * 2.2); if (Math.abs(S.hover - (S.hoverVox || 0)) > 0.05) { S.hoverVox = S.hover; voxDirty = true; } }
    else if (f.ratio >= 1) { S.phase = "tipping"; S.tipKind = f.roll ? "roll" : "pitch"; S.vTip = S.vNow; S.tipW = 0.5; const P = { V: fmtN(S.vNow), P: (f.drag / TUN.PERSON).toFixed(1), Q: fmtN(Math.ceil(f.drag / TUN.PERSON_LOW)), F: fmtN(f.drag), NAME: kit.name }; tell(fill(kit.guest ? (f.liftRatio > 0.8 ? TXT.gLift : TXT.gTip) + " " + TXT["q_" + S.pose] : kit.ball ? TXT.ballTip : f.roll ? TXT.tipRoll : f.back ? TXT.tipBack : TXT.tipNose, P), true); if (!kit.ball && !kit.guest && f.roll) tell(fill(TXT.people, P)); }
    else { if ((S.pose === "stand" || S.pose === "brace") && !S.handSaid && S.yaw > 60 && S.yaw < 120 && f.side >= TUN.HAND_PUSH) { S.handSaid = true; tell(fill(TXT.hand, { V: fmtN(S.vNow) }), true); } if (kit.ball && !S.crisisSaid && f.re > 3.6e5 && S.vNow < 60) { S.crisisSaid = true; tell(TXT.crisis, true); } }
  } else if (S.phase === "tipping") {
    const goal = kit.ball ? 99 : kit.tip ? kit.tip[S.tipKind] : S.tipKind === "roll" ? Math.PI / 2 : Math.PI;
    if (S.tipA < goal && !kit.ball) { S.tipW += (3 + 6 * Math.sin(Math.min(Math.PI / 2, S.tipA + 0.2))) * dt; S.tipA = Math.min(goal, S.tipA + S.tipW * dt); if (S.tipA >= goal) { const X = bodyXf(); bump(9); puffAt(toWorld(X, [0.1, 0, 0.9]), 22, 1.5); } }   // 680 kg meets the floor
    else { S.slideV = Math.min(4.5, S.slideV + 7 * dt); if (kit.ball) S.tipA += (S.slideV * dt) / kit.ball.R; else S.slide += S.slideV * dt; }
    if (reachX(bodyXf()) >= NET - 0.02) { S.phase = "down"; bump(4 + S.slideV); puffAt([NET - 0.5, bodyXf().t[1], 0], 10, 1.2); S.slideV = 0; }
    if (frameNo % 3 === 0) voxDirty = true;
  } else if (S.phase === "down") { if (S.vNow < Math.max(8, S.vTip * 0.4)) { standUp(false); if (S.hat !== "none") reissueHat(); } }
  // a hat that has let go: down the tunnel, through the net (mesh 300 mm) and into the fan
  if (hatFly) { const h = hatFly, w = [0, 0, 0]; windAt(h.p, w); const sp = Math.max(6, Math.min(60, w[0] * 0.5 + 10)); h.v[0] += (sp - h.v[0]) * dt * 3; h.v[2] += (1.5 - h.p[2]) * dt * 4 - h.v[2] * dt; h.v[1] -= h.p[1] * dt * 3 + h.v[1] * dt; for (let k = 0; k < 3; k++) h.p[k] += h.v[k] * dt; h.spin += dt * 14; if (h.p[0] > LX + 0.4) { for (let k = 0; k < 16; k++) flyBits.push({ p: [LX + 0.45, h.p[1] + (k % 4 - 1.5) * 0.08, h.p[2] + (Math.floor(k / 4) - 1.5) * 0.08], v: [3 + (k % 5), Math.cos(k * 2.4) * 5, Math.sin(k * 2.4) * 5 + 2], a: 1 }); hatFly = null; bump(6); } }
  for (const b of flyBits) { b.v[2] -= 9.81 * dt; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; b.a -= dt * 0.9; }
  flyBits = flyBits.filter((b) => b.a > 0 && b.p[2] > 0);
  return f;
}

function hud(f) {
  const kit = kitOf(S.pose), m = marksNow(), pct = (x) => Math.round(Math.min(9.99, x) * 100), down = S.phase === "down" || S.phase === "tipping";
  const rows = [["Wind", fmtN(S.vNow) + " km/h" + (S.vNow > 120 ? " · Mach " + f.mach.toFixed(2) : "")]];
  rows.push(["Drag", fmtN(f.drag) + " N" + (f.drag >= 300 ? " · " + (f.drag / TUN.PERSON).toFixed(1) + " people" : "")]);
  rows.push(["Lift", kit.ball ? "none: a ball has no top or bottom" : fmtN(f.lift) + " N · " + pct(f.liftRatio) + "% of " + (kit.guest ? "its" : "her") + " weight"]);
  rows.push([kit.ball ? "Rolling her off" : down ? "Over" : f.roll ? "Tipping sideways" : f.back ? "Tipping backwards" : "Tipping forwards", S.post ? "held by the post" : down ? (kit.guest ? "it is down" : "she is down") : fmtN(f.over) + " of " + fmtN(f.restore) + " N·m"]);
  rows.push(["Face to the wind", f.A.toFixed(2) + " m² × Cd " + f.cd.toFixed(2) + ""]);
  if (kit.ball) rows.push(["Reynolds number", f.re < 1e6 ? fmtN(Math.round(f.re / 1000) * 1000) : (f.re / 1e6).toFixed(1) + " million"]);
  if (S.hat !== "none") rows.push(["Hat", S.hat === "on" ? "on" : S.hat === "off" ? "off, on its strap: " + fmtN(f.hatF) + " of " + TUN.STRAP + " N" : "gone"]);
  if (S.vNow > 0.5) rows.push(["What you see", "slowed " + (slowMo(S.vNow) < 1.5 ? "hardly at all" : Math.round(slowMo(S.vNow)) + " times")]);
  rows.push(["Hats lost", fmtN(S.hats)]);
  const bar = (r, cls) => '<i class="bar"><b class="' + cls + '" style="width:' + Math.min(100, r * 100).toFixed(0) + '%"></b></i>';
  let h = ""; rows.forEach((r, i) => { h += "<div" + (i === 0 || i >= 4 && r[0] !== "Hats lost" ? ' class="opt"' : "") + "><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>" + (i === 2 && !kit.ball ? bar(f.liftRatio, f.liftRatio >= 1 ? "bad" : "ok") : i === 3 && !S.post && !down ? bar(f.ratio, f.ratio > 0.8 ? "bad" : f.ratio > 0.5 ? "warn" : "ok") : ""); });
  if (cardEl.dataset.h !== h) { cardEl.dataset.h = h; cardEl.innerHTML = h; }
  const rd = fmtN(S.vNow) + " km/h · drag " + fmtN(f.drag) + " N · lift " + fmtN(f.lift) + " N · " + (S.post ? "lift " + pct(f.liftRatio) + "% of weight" : down ? "over" : "tipping " + pct(f.ratio) + "%");
  if (readout.textContent !== rd) readout.textContent = rd;
}
// the key to the colours, bottom left of the stage
function legend(alpha) {
  if (alpha < 0.05) return "";
  let s = '<g class="mk-lab" opacity="' + alpha.toFixed(2) + '" transform="translate(18 ' + (D.H - 40) + ')">';
  for (let i = 0; i < 32; i++) s += '<rect x="' + i * 5 + '" y="0" width="5.4" height="8" fill="' + RAMP[i * 2] + '"/>';
  return s + '<text class="lg" x="0" y="22">suction</text><text class="lg" x="160" y="22" text-anchor="end">pressure</text><text class="lg" x="80" y="-6" text-anchor="middle">air on her hide</text></g>';
}
let last = 0;
function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000 || 0.016)); last = now; S.t += dt;
  const rate = 230 * dt; S.vNow += Math.max(-rate * 1.6, Math.min(rate, S.v - S.vNow)); if (Math.abs(S.v - S.vNow) < 0.3) S.vNow = S.v;
  const f = events(dt);
  flowStep(dt); smokeStep(dt); puffStep(dt); tailStep(dt); if (S.hat === "off") bobStep(dt);
  const kit = kitOf(S.pose), X = bodyXf(), M = stageM(X), objs = [];
  objs.push({ cache: "bld", rev: 0, parts: buildingParts });
  objs.push({ cache: "rake", rev: 0, parts: rakeParts });
  tableYaw += (S.yaw - tableYaw) * 0.3; const ta = Math.PI - (tableYaw * Math.PI) / 180, tc = ST([CX, 0, 0]);
  objs.push({ cache: "table", rev: 0, m: [Math.cos(ta), -Math.sin(ta), 0, Math.sin(ta), Math.cos(ta), 0, 0, 0, 1, tc[0], tc[1], tc[2]], parts: tableParts });
  fanA += dt * (S.vNow > 0.5 ? 2 + S.vNow * 0.05 : 0); const fc = ST([LX + 0.55, 0, 1.5]), ca = Math.cos(fanA), sa = Math.sin(fanA);
  objs.push({ cache: "fan", rev: 0, m: [1, 0, 0, 0, ca, -sa, 0, sa, ca, fc[0], fc[1], fc[2]], parts: fanParts });
  if (S.post) objs.push({ cache: "post", rev: 0, parts: postParts });
  if (kit.ball) objs.push({ cache: "ring", rev: 0, parts: ringParts });
  // Gertie, repainted every so often with the pressures the air is putting on her
  const wantK = S.paint ? Math.min(1, Math.max(0, (S.vNow - 4) / 30)) * PAINT_K : 0; paintK += (wantK - paintK) * 0.2; if (Math.abs(wantK - paintK) < 0.01) paintK = wantK;
  const pk = Math.round(paintK * 20) / 20;
  if (pk > 0 ? frameNo - lastPaint >= 9 : S.paintWas !== 0) { lastPaint = frameNo; gRev++; S.paintWas = pk; }
  if (pk > 0 && lastPaint === frameNo) paintStart();
  objs.push({ cache: "gertie", rev: S.pose + gRev, m: M, parts: () => kit.parts(pk > 0 ? paintFn : null, pk, RAMP) });
  if (tail) objs.push({ parts: gertieTail(tail.map((p) => [p[0] - OX, p[1], p[2]]), U) });
  if (kit.guest) { const bk = kitOf("stand"), hm = gertieHatM(bk), RR = mul3(BOSS.R, [hm[0], hm[1], hm[2], hm[3], hm[4], hm[5], hm[6], hm[7], hm[8]]), ho = ST(toWorld(BOSS, bk.hatSeat.o)); objs.push({ cache: "boss", rev: 0, m: stageM(BOSS), parts: () => bk.parts(null, 0) }, { cache: "hat", rev: 0, m: [RR[0], RR[1], RR[2], RR[3], RR[4], RR[5], RR[6], RR[7], RR[8], ho[0], ho[1], ho[2]], parts: () => gertieHat(U) }, { cache: "bosstail", rev: 0, parts: () => gertieTail(gertieTailRest(bk).map((p) => { const w = toWorld(BOSS, p); return [w[0] - OX, w[1], w[2]]; }), U) }); }
  if (S.hat === "on") { const h = gertieHatM(kit), R = X.R, hr = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], h[8]], RR = mul3(R, hr), o = ST(toWorld(X, kit.hatSeat.o)); objs.push({ cache: "hat", rev: 0, m: [RR[0], RR[1], RR[2], RR[3], RR[4], RR[5], RR[6], RR[7], RR[8], o[0], o[1], o[2]], parts: () => gertieHat(U) }); }
  const hatAt = (p, ez, spin) => { const z = gNorm(ez), x0 = gNorm(gCross([Math.sin(spin), Math.cos(spin), 0.01], z)), y0 = gCross(z, x0), o = ST(p); objs.push({ cache: "hat2", rev: 0, m: [x0[0], y0[0], z[0], x0[1], y0[1], z[1], x0[2], y0[2], z[2], o[0], o[1], o[2]], parts: () => gertieHat(U, false) }); };
  if (S.hat === "off" && bob) { const chin = chinAt(X), d = gSub(bob[1], chin); hatAt(bob[1], d, 0.3); for (const s of [-1, 1]) E.line(ST(chin), ST(gAdd(bob[1], [0, s, 0], 0.09)), 1.6, "#26262b", 0.95, false); }
  if (hatFly) hatAt(hatFly.p, [Math.sin(hatFly.spin), 0.3, Math.cos(hatFly.spin)], hatFly.spin);
  for (const b of flyBits) E.sprite(ST(b.p), 0.07 * U, "#f8f8f3", b.a, false, 0);
  const wind = Math.min(1, S.vNow / 6);
  if (S.smoke) { smokeDraw(1); dustDraw(1); }
  if (S.wake) wakeDraw(wind);
  mistDraw(); puffDraw();
  const rum = still.matches ? 0 : (S.vNow > 320 ? Math.pow((S.vNow - 320) / 880, 1.3) * 2.4 : 0) + shakeImp; shakeImp *= 0.86; if (shakeImp < 0.1) shakeImp = 0;
  setShake(rum > 0.12 ? Math.sin(S.t * 71) * rum : 0, rum > 0.12 ? Math.cos(S.t * 93) * rum * 0.8 : 0);   // the building shakes when the fan is flat out, and when she lands
  sceneG.innerHTML = E.render(objs) + legend(paintK / PAINT_K);
  hud(f); storyTick(); syncMarks();
  requestAnimationFrame(tick);
}
