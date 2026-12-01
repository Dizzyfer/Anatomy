// ===================== Meet Gertie =====================
const U = 40, PIV = [0, 0, 30], TXT = D.TXT, $ = (id) => document.getElementById(id);
const storyEl = $("shot"), cardEl = $("card");
const kits = {}, kitOf = (p) => kits[p] || (kits[p] = gertieKit(p, U));
const S = { pose: "stand", stop: "all", t: 0, hats: 0, hat: "on", hatT: 0, drop: null, junk: [], blink: 0, blinkAt: 3, nth: 0 };
try { S.hats = +(localStorage.getItem("gertie-hats") || 0) || 0; } catch (e) { S.hats = 0; }
const saveHats = () => { try { localStorage.setItem("gertie-hats", String(S.hats)); } catch (e) { /* private window: the count just does not carry over */ } };
const fmtN = (n) => { const s = String(Math.round(n)); let out = ""; for (let i = 0; i < s.length; i++) { if (i && (s.length - i) % 3 === 0) out += ","; out += s[i]; } return out; };
const say = (t) => { if (storyEl.textContent !== t) storyEl.textContent = t; };
// the places to look: what to centre on (metres, her own frame), from where, and how close
const STOPS = {
  all: { f: () => [0.25, 0, 0.78], az: 38, el: 18, zoom: 1 },
  hat: { f: (k) => gAdd(k.hatSeat.o, k.hatSeat.ez, 0.03), az: 28, el: 12, zoom: 3 },
  vest: { f: (k) => (k.ball ? [0.3, 0.3, k.ball.c[2] + 0.1] : [0.5, 0.25, 1.08 + G_POSE[S.pose].dz]), az: 64, el: 12, zoom: 2.3 },
  tag: { f: (k) => k.tagAt.o, az: -34, el: 8, zoom: 5.2 },
  aus: { f: (k) => (k.ball ? [-0.06, -0.4, k.ball.c[2]] : [-0.26, -0.3, 1.02 + G_POSE[S.pose].dz * 0.86]), az: -96, el: 10, zoom: 2 },
  afr: { f: (k) => (k.ball ? [-0.06, 0.4, k.ball.c[2]] : [-0.26, 0.3, 1.02 + G_POSE[S.pose].dz * 0.86]), az: 96, el: 10, zoom: 2 },
  tail: { f: (k) => gAdd(k.tailRoot, [0, 0, 1], k.ball ? -0.25 : -0.5), az: 158, el: 14, zoom: 2 },
  size: { f: () => [0.28, 0, 0.74], az: 90, el: 7, zoom: 0.95 },
};
let off = [0, 0, 0];
const goStop = (name) => { S.stop = name; const s = STOPS[name], near = Math.round((E.view.az - s.az) / 360) * 360; E.goal.az = s.az + near; E.goal.el = s.el; E.goal.zoom = s.zoom * (stage.clientWidth < 560 && name === "all" ? 1.15 : 1); say(TXT[name]); for (const b of document.querySelectorAll("[data-stop]")) b.setAttribute("aria-pressed", String(b.dataset.stop === name)); };
const setPose = (p) => { S.pose = p; S.rev = (S.rev || 0) + 1; for (const b of document.querySelectorAll("[data-pose]")) b.setAttribute("aria-pressed", String(b.dataset.pose === p)); say(TXT["pose_" + p]); if (S.stop === "size" && p !== "stand") goStop("all"); };

// ---- the hat test: something lands on it. The hat never survives. She always does. ----
const THINGS = ["block", "berg", "anvil", "spanner"];
function thingParts(kind) {
  const u = U;
  if (kind === "block") return [box(-0.2 * u, 0.2 * u, -0.14 * u, 0.14 * u, -0.12 * u, 0.12 * u, lightTheme ? "#a39c8f" : "#8b8478", { mat: "concrete", bevel: 0.5 })];
  if (kind === "berg") { const g = gGrid(7, 9, (i, j) => { const f = (i / 6) * Math.PI, a = (j / 9) * Math.PI * 2, r = 0.19 + 0.06 * Math.sin(3 * a + i) + 0.04 * Math.cos(5 * f + j); return [r * Math.sin(f) * Math.cos(a), r * Math.sin(f) * Math.sin(a) * 0.85, r * Math.cos(f) * 0.9]; }, true, () => [0, 0, 0]); return [{ mesh: g.P.map((p) => [p[0] * u, p[1] * u, p[2] * u]), idx: g.I, col: "#cfeaf6", mat: "gloss" }]; }
  if (kind === "anvil") return [box(-0.2 * u, 0.2 * u, -0.07 * u, 0.07 * u, 0.03 * u, 0.11 * u, "#3a3d42", { mat: "iron", bevel: 0.4 }), box(-0.07 * u, 0.07 * u, -0.05 * u, 0.05 * u, -0.05 * u, 0.03 * u, "#34373c", { mat: "iron" }), box(-0.13 * u, 0.13 * u, -0.08 * u, 0.08 * u, -0.11 * u, -0.05 * u, "#3a3d42", { mat: "iron", bevel: 0.4 }), tube([[0.2 * u, 0, 0.08 * u], [0.3 * u, 0, 0.09 * u]], [0.035 * u, 0.008 * u], "#3a3d42", { seg: 8, mat: "iron" })];
  return [box(-0.19 * u, 0.19 * u, -0.022 * u, 0.022 * u, -0.009 * u, 0.009 * u, "#aab3bb", { mat: "steel", bevel: 0.2 }), cyl(-0.2 * u, 0, 0.045 * u, -0.01 * u, 0.01 * u, "#aab3bb", 12, { mat: "steel" }), cyl(0.2 * u, 0, 0.04 * u, -0.01 * u, 0.01 * u, "#aab3bb", 12, { mat: "steel" })];
}
function testHat() {
  if (S.drop || S.hat !== "on") return;
  const kit = kitOf(S.pose), seat = gAdd(kit.hatSeat.o, kit.hatSeat.ez, 0.12), kind = THINGS[S.nth % THINGS.length]; S.nth++;
  S.drop = { kind, p: [seat[0], seat[1], seat[2] + 3.4], v: [0, 0, 0], hit: false, spin: 0, seat };
  say(TXT["drop_" + kind]);
}
function hatStep(dt) {
  const d = S.drop, kit = kitOf(S.pose);
  if (d) {
    d.v[2] -= 9.81 * dt; for (let k = 0; k < 3; k++) d.p[k] += d.v[k] * dt; if (d.hit) d.spin += dt * 6;
    if (!d.hit && d.p[2] <= d.seat[2] + 0.1) { d.hit = true; d.p[2] = d.seat[2] + 0.1; d.v = [-0.9, (S.nth % 2 ? 1 : -1) * 1.5, 2.6]; S.hat = "flat"; S.hatT = 0; S.hats++; saveHats(); S.blink = 1.1; setShake(4, 3); say(TXT["hit_" + d.kind].split("#N").join(fmtN(S.hats))); card(); }
    if (d.hit && d.p[2] < 0.12 && d.v[2] < 0) { d.p[2] = 0.12; d.v = [d.v[0] * 0.5, d.v[1] * 0.5, -d.v[2] * 0.3]; if (Math.abs(d.v[2]) < 0.4) { S.junk.push({ kind: d.kind, p: d.p.slice(), spin: d.spin, a: 3.5 }); S.drop = null; } }
  }
  if (S.hat === "flat") { S.hatT += dt; if (S.hatT > 0.12) setShake(0, 0); if (S.hatT > 2.2) { S.hat = "new"; S.hatT = 0; } }
  else if (S.hat === "new") { S.hatT += dt; if (S.hatT > 1.1) { S.hat = "on"; say(TXT.newHat); } }
  for (const j of S.junk) j.a -= dt; S.junk = S.junk.filter((j) => j.a > 0);
  S.blinkAt -= dt; if (S.blinkAt < 0 && S.blink <= 0) { S.blink = 0.9; S.blinkAt = 4 + ((S.t * 7.3) % 5); }
  if (S.blink > 0) S.blink -= dt;
}
function card() {
  const rows = [["Name", "Dame Gertrude Brisket-Kilolitre III"], ["Known as", "Gertie"], ["Post", "Chief Safety Officer, GBKL"], ["Breed", "Holstein"], ["Weight", "680 kg"], ["At the shoulder", "1.47 m"], ["Ear tag", "GBKL 003"], ["Hats lost", fmtN(S.hats)], ["Injuries", "none"]];
  cardEl.innerHTML = rows.map((r, i) => "<div" + (i === 3 || i === 4 || i === 5 ? ' class="opt"' : "") + "><dt>" + r[0] + "</dt><dd>" + r[1] + "</dd></div>").join("");
}
const mAt = (R, o) => [R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8], o[0], o[1], o[2]];
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
let last = 0, coA = 1;
function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000 || 0.016)); last = now; S.t += dt; hatStep(dt);
  const kit = kitOf(S.pose), f = STOPS[S.stop].f(kit), want = [PIV[0] - f[0] * U, PIV[1] - f[1] * U, PIV[2] - f[2] * U];
  for (let k = 0; k < 3; k++) off[k] += (want[k] - off[k]) * 0.16;
  const at = (p) => [p[0] * U + off[0], p[1] * U + off[1], p[2] * U + off[2]], objs = [];
  objs.push({ cache: "plinth", rev: 0, m: mAt(I3, off), parts: () => [cyl(0, 0, 70, -6, 0, lightTheme ? "#d8d6cf" : "#2b2e34", 72, { mat: "satin", bevel: 0.8 }), cyl(0, 0, 73, -9, -6, lightTheme ? "#c4c2bb" : "#1f2226", 72, { mat: "satin" })] });
  objs.push({ cache: "gertie", rev: S.pose + (S.rev || 0), m: mAt(I3, off), parts: () => kit.parts(null, 0) });
  // her tail swishes; nothing else about her moves much
  const rest = gertieTailRest(kit), sw = Math.sin(S.t * 1.7) * 0.5 + Math.sin(S.t * 0.9 + 1) * 0.5;
  objs.push({ parts: gertieTail(rest.map((p, i) => { const q = (i / (rest.length - 1)); return [p[0] + off[0] / U, p[1] + off[1] / U + sw * 0.16 * q * q, p[2] + off[2] / U + Math.abs(sw) * 0.03 * q * q]; }), U) });
  // a slow blink: the lids come the rest of the way down and go back
  if (S.blink > 0 && kit.eyes) { const b = Math.sin(Math.min(1, S.blink / 0.9) * Math.PI); for (const e of kit.eyes) objs.push({ parts: [sphere(at(gAdd(e.c, e.up, 0.03 * (1 - b))), e.r * 1.012 * U, G_COL.lid, { lat: 10, lon: 14 })] }); }
  const hs = kit.hatSeat, HR = [hs.ex[0], hs.ey[0], hs.ez[0], hs.ex[1], hs.ey[1], hs.ez[1], hs.ex[2], hs.ey[2], hs.ez[2]];
  if (S.hat === "on") objs.push({ cache: "hat", rev: 0, m: mAt(HR, at(hs.o)), parts: () => gertieHat(U) });
  else if (S.hat === "flat") { const q = Math.min(1, S.hatT / 0.08), sq = 1 - 0.86 * q, sl = Math.max(0, S.hatT - 0.35), o = gAdd(gAdd(hs.o, [0, 1, 0], sl * 0.9), [0, 0, 1], -Math.min(hs.o[2] - 0.02, 4.9 * sl * sl)); objs.push({ cache: "hatflat", rev: 0, m: mAt([HR[0], HR[1], HR[2] * sq, HR[3], HR[4], HR[5] * sq, HR[6], HR[7], HR[8] * sq], at(o)), parts: () => gertieHat(U, false) }); }
  else if (S.hat === "new") { const q = Math.min(1, S.hatT / 0.9), e = 1 - (1 - q) * (1 - q), o = gAdd(hs.o, [0, 0, 1], (1 - e) * 1.6), top = gAdd(o, hs.ez, 0.118); objs.push({ cache: "hat", rev: 0, m: mAt(HR, at(o)), parts: () => gertieHat(U) }); if (q < 1) E.line(at(top), at([top[0], top[1], top[2] + 3]), 1.3, lightTheme ? "#4a5560" : "#c8d2dc", 0.8, false); }
  if (S.drop) { const d = S.drop, c = Math.cos(d.spin), s = Math.sin(d.spin); objs.push({ cache: "thing-" + d.kind, rev: 0, m: mAt([c, 0, s, 0, 1, 0, -s, 0, c], at(d.p)), parts: () => thingParts(d.kind) }); }
  for (const j of S.junk) { const c = Math.cos(j.spin), s = Math.sin(j.spin), k = Math.min(1, j.a); objs.push({ cache: "thing-" + j.kind, rev: 0, m: mAt([c * k, 0, s * k, 0, k, 0, -s * k, 0, c * k], at(j.p)), parts: () => thingParts(j.kind) }); }
  // labels on the whole view, and a tape measure on the size view
  let svg = "";
  const wantCo = S.stop === "all" && !S.drop && S.hat === "on" ? 1 : 0; coA += (wantCo - coA) * 0.18;
  if (coA > 0.03 && !kit.ball) { const items = [{ p: at(gAdd(hs.o, hs.ez, 0.1)), text: "Hard hat", sub: "white, chin strap done up" }, { p: at(kit.flank(0.5, 1.12 + G_POSE[S.pose].dz, 1)[0]), text: "Hi-vis vest", sub: "CSO: Chief Safety Officer" }, { p: at(kit.flank(-0.3, 1.0 + G_POSE[S.pose].dz * 0.86, 1)[0]), text: "Africa", sub: "right flank. Australia is on the left" }, { p: at(kit.headPt(0.93, 90, 0)), text: "Pink nose", sub: "no horns" }, { p: at(rest[7]), text: "Tail", sub: "black tuft" }, { p: at(kit.headPt(0.37, 36, 0.03)), text: "Deadpan", sub: "she never panics" }]; svg += E.callouts(items, coA, { topL: 150, topR: 70 }); }
  if (S.stop === "size" && S.pose === "stand") { const P = (p) => E.project(at(p)), ln = (a, b) => '<path class="dim" d="M' + a[0].toFixed(1) + " " + a[1].toFixed(1) + "L" + b[0].toFixed(1) + " " + b[1].toFixed(1) + '"/>', tx = (p, t, anc) => '<text class="dimt" x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '" text-anchor="' + (anc || "middle") + '">' + t + "</text>";
    const a = P([-1.12, 0.6, 0]), b = P([-1.12, 0.6, 1.47]), w = P([0.46, 0.6, 1.47]), c = P([-0.93, 0.6, -0.12]), d = P([1.5, 0.6, -0.12]);
    svg += '<g opacity="' + Math.min(1, Math.max(0, 1 - Math.abs(E.view.az - E.goal.az) / 30)).toFixed(2) + '">' + ln(a, b) + ln([a[0] - 6, a[1]], [a[0] + 6, a[1]]) + ln([b[0] - 6, b[1]], [b[0] + 6, b[1]]) + '<path class="dim" stroke-dasharray="3 4" opacity="0.6" d="M' + b[0].toFixed(1) + " " + b[1].toFixed(1) + "L" + w[0].toFixed(1) + " " + w[1].toFixed(1) + '"/>' + tx([b[0] - 10, (a[1] + b[1]) / 2], "1.47 m", "end") + tx([b[0] - 10, (a[1] + b[1]) / 2 + 16], "at the shoulder", "end") + ln(c, d) + ln([c[0], c[1] - 6], [c[0], c[1] + 6]) + ln([d[0], d[1] - 6], [d[0], d[1] + 6]) + tx([(c[0] + d[0]) / 2, c[1] + 18], "2.4 m nose to rump on this model") + tx([(c[0] + d[0]) / 2, c[1] + 36], "680 kg") + "</g>"; }
  sceneG.innerHTML = E.render(objs) + svg;
  const rd = "Hats lost " + fmtN(S.hats) + " · injuries none"; if (readout.textContent !== rd) readout.textContent = rd;
  requestAnimationFrame(tick);
}
for (const b of document.querySelectorAll("[data-stop]")) b.addEventListener("click", () => goStop(b.dataset.stop));
for (const b of document.querySelectorAll("[data-pose]")) b.addEventListener("click", () => setPose(b.dataset.pose));
$("test").addEventListener("click", testHat);
stage.addEventListener("keydown", (ev) => { const k = ev.key.toLowerCase(), order = Object.keys(STOPS); let used = true; if (k === " " || k === "t") testHat(); else if (k === "arrowright") goStop(order[(order.indexOf(S.stop) + 1) % order.length]); else if (k === "arrowleft") goStop(order[(order.indexOf(S.stop) + order.length - 1) % order.length]); else if (k === "g") { const P = ["stand", "lie", "brace", "ball"]; setPose(P[(P.indexOf(S.pose) + 1) % 4]); } else used = false; if (used) ev.preventDefault(); });
window.__fig = { E, S, go: goStop, set: setPose, test: testHat };
card(); goStop("all"); E.view.az = E.goal.az; E.view.el = E.goal.el; E.view.zoom = E.goal.zoom; { const f = STOPS.all.f(kitOf("stand")); off = [PIV[0] - f[0] * U, PIV[1] - f[1] * U, PIV[2] - f[2] * U]; }
requestAnimationFrame(tick);
