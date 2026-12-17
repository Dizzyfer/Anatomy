// ===================== sparks, smoke, the words and the numbers =====================
let parts = [], storyQ = [], storyAt = -9, hudS = "";
const puff = (p, v, o) => { if (parts.length < 1400) parts.push({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], life: 0, max: o.max || 1.5, r: o.r || 1, gr: o.gr ?? 0, drag: o.drag ?? 1, col: o.col || "#ffffff", a: o.a ?? 0.8, add: !!o.add, kind: o.kind || 0, grow: o.grow || 0, floor: o.floor }); };
const burst = (p, n, sp, o) => { for (let i = 0; i < n; i++) { const a = rn() * 6.283, e = (o.flat ? 0.1 : 0.2) + rn() * (o.flat ? 0.5 : 1.2), s = sp * (0.3 + rn() * 0.9); puff([p[0] + (rn() - 0.5) * (o.spread || 1), p[1] + (rn() - 0.5) * (o.spread || 1), p[2] + rn() * 0.5], [Math.cos(a) * Math.cos(e) * s, Math.sin(a) * Math.cos(e) * s, Math.sin(e) * s * (o.up || 1)], { ...o, max: (o.max || 1.6) * (0.6 + rn() * 0.8), r: (o.r || 1) * (0.6 + rn() * 0.9) }); } };
function fxStep(dt) {
  for (const q of parts) { q.life += dt; const k = Math.exp(-q.drag * dt); q.v[0] *= k; q.v[1] *= k; q.v[2] = q.v[2] * k + q.gr * dt; q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; q.r += q.grow * dt; if (q.floor !== undefined && q.p[2] < q.floor && q.v[2] < 0) q.life = q.max; }
  parts = parts.filter((q) => q.life < q.max);
  for (const q of parts) { const t = q.life / q.max; E.sprite(ZOFF ? [q.p[0], q.p[1], q.p[2] + ZOFF] : q.p, q.r, q.col, q.a * Math.min(1, t * 8) * (1 - t), q.add, q.kind); }
  if (shakeA > 0.2) { setShake((rn() - 0.5) * shakeA, (rn() - 0.5) * shakeA); shakeA *= Math.exp(-dt * 3.2); } else if (shakeA) { shakeA = 0; setShake(0, 0); }
}
const FIRE = "#ffb14a", HOT = "#fff1c9", SMOKE = lightTheme ? "#4a4a4f" : "#6d7078", DUST = lightTheme ? "#9a8a70" : "#a89a82", STEAMC = lightTheme ? "#ffffff" : "#d5dde6";
const fill = (t, o) => { for (const k in o) t = t.split("#" + k).join(o[k]); return t; };
const tell = (t, first) => { if (first) { storyQ = []; storyAt = nowP; say(t); } else storyQ.push(t); };
function storyTick() { if (storyQ.length && nowP - storyAt > 3.9) { storyAt = nowP; say(storyQ.shift()); } }
const isoZ = (p) => iso([p[0], p[1], p[2] + ZOFF]);
// a tag on a short lead; the words are kept inside the frame (about 6.5 px a character), the lead stays on its point
const svgLabel = (p, text, cls, dy) => { const q = isoZ(p), half = text.length * 3.3 + 6, tx = Math.min(D.W - half, Math.max(half, q[0])); return '<g><path class="lead ' + (cls || "") + '" d="M' + q[0].toFixed(1) + " " + (q[1] - 3).toFixed(1) + "V" + (q[1] - (dy || 22)).toFixed(1) + '"/><text class="tag ' + (cls || "") + '" x="' + tx.toFixed(1) + '" y="' + (q[1] - (dy || 22) - 5).toFixed(1) + '" text-anchor="middle">' + text + "</text></g>"; };
const svgLine = (a, b, cls) => { const p = isoZ(a), q = isoZ(b); return '<path class="rule ' + (cls || "") + '" d="M' + p[0].toFixed(1) + " " + p[1].toFixed(1) + "L" + q[0].toFixed(1) + " " + q[1].toFixed(1) + '"/>'; };
const svgText = (p, text, cls, anchor) => { const q = isoZ(p); return '<text class="tag ' + (cls || "") + '" x="' + q[0].toFixed(1) + '" y="' + q[1].toFixed(1) + '" text-anchor="' + (anchor || "middle") + '">' + text + "</text>"; };
// ---- the card: what the sums say, filled in as each thing happens ----
function card(R) {
  const el = document.getElementById("card"); if (!el) return; if (!R) { if (el.dataset.k !== "") { el.dataset.k = ""; el.innerHTML = ""; el.hidden = true; } return; }
  const o = R.o, rows = [], add = (k, v) => rows.push("<div><dt>" + k + "</dt><dd>" + v + "</dd></div>"), far = R.phase !== "approach" && R.phase !== "entry";
  add("Energy", fmtE(o.E0)); add("How often", fmtEvery(o.every));
  if (far) {
    if (o.airburst) add("Burst", fmtDist(o.zBurst) + " up" + (o.pZero < 1000 ? ", nothing reaches the ground" : ""));
    else { add("Lands at", fmtV(o.vG)); if (o.sea) add("Hole in the sea", fmtDist(o.sea.Dw) + " across"); if (o.crater && R.regime === "local") add(o.sea ? "Crater, sea bed" : "Crater", fmtDist(o.crater.Dfr) + " across, " + fmtDist(o.crater.depth) + " deep"); }
    if (o.fireball > 0 && R.regime === "local") add("Fireball", fmtDist(2 * o.fireball) + " across");
    if (o.rFire > 500) add("Trees alight to", o.rFire > 1.9e7 ? "everywhere" : fmtDist(o.rFire));
    if (o.rTimber > 200) add("Houses down to", o.rTimber > 1.9e7 ? "everywhere" : fmtDist(o.rTimber));
    if (o.rGlass > 200) add("Windows gone to", o.rGlass > 1.9e7 ? "everywhere" : fmtDist(o.rGlass));
    if (o.quake > 3 && !o.airburst) add("Quake", "magnitude " + o.quake.toFixed(1));
    if (R.law) { add("Wave at 100 km", fmtH(R.law.at(1e5))); add("At 1,000 km", fmtH(R.law.at(1e6))); add("Travels at", Math.round((R.law.speed * 3.6) / 10) * 10 + " km/h"); if (R.oc && R.phase !== "main") { add("Highest at sea now", fmtH(R.seaMax || 0)); add("Worst at a coast", R.worst > 0.3 ? fmtH(R.worst) : "nothing yet"); } }
    if (o.fate !== "local") add("The planet", o.fate === "gone" ? "destroyed" : o.fate === "melted" ? "surface melted" : o.fate === "boiled" ? "oceans boiled" : "mass extinction");
  }
  if (R.C) { const C = R.C, s = C.s; let dm = 0, um = 0; for (let i = 0; i < C.sh.N; i++) if (C.sh.z[i] > 0) { if (s.maxD[i] > dm) dm = s.maxD[i]; if (s.maxU[i] > um) um = s.maxU[i]; } rows.length = 2; add("Wave at this shore", fmtH(C.Ac)); add("Water reaches", s.reach > 1 ? fmtDist(s.reach) + " inland" : "not yet"); add("Up to", fmtH(s.runup) + " above the sea"); add("Deepest on land", fmtH(dm)); add("Fastest flow", Math.round(um * 3.6) + " km/h"); add("Timber houses lost", C.lost[0] + " of " + C.count[0]); add("Brick blocks lost", C.lost[1] + " of " + C.count[1]); add("Towers lost", C.lost[2] + " of " + C.count[2]); }
  const h = rows.join(""); if (el.dataset.k !== h) { el.dataset.k = h; el.innerHTML = h; el.hidden = false; }
}

