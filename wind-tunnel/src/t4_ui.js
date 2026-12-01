// ===================== the wind tunnel: the controls =====================
const $ = (id) => document.getElementById(id);
const windEl = $("wind"), yawEl = $("yaw");
const s2v = (s) => VMAX * Math.pow(s / 1000, 1.6), v2s = (v) => 1000 * Math.pow(Math.max(0, v) / VMAX, 1 / 1.6);
let marksShown = null;
function syncMarks() {
  const m = marksNow(); if (marksShown === m) return; marksShown = m;
  const put = (id, v, on) => { const e = $(id), ok = on && isFinite(v) && v * 3.6 <= VMAX; e.hidden = !ok; if (ok) { e.style.left = "calc(8px + (100% - 16px) * " + (v2s(v * 3.6) / 1000).toFixed(4) + ")"; e.title = e.dataset.t + ": " + kmh(v) + " km/h"; } };
  put("mk-hat", m.hat, S.hat !== "none"); put("mk-tip", m.tip, !S.post); put("mk-hand", m.hand, !S.post && (S.pose === "stand" || S.pose === "brace") && S.yaw > 60 && S.yaw < 120); put("mk-fly", m.fly, S.post);
}
function syncUI() {
  windEl.value = String(Math.round(v2s(S.v))); $("wind-out").textContent = fmtN(S.v) + " km/h";
  yawEl.value = String(S.yaw); $("yaw-out").textContent = S.yaw === 0 ? "nose to the wind" : S.yaw === 90 ? "side on" : S.yaw === 180 ? "tail to the wind" : S.yaw + "° off the wind";
  for (const a of [0, 90, 180]) $("o" + a).setAttribute("aria-pressed", String(S.yaw === a));
  for (const b of document.querySelectorAll("[data-pose]")) b.setAttribute("aria-pressed", String(b.dataset.pose === S.pose));
  $("hat").setAttribute("aria-pressed", String(S.hat !== "none")); $("post").setAttribute("aria-pressed", String(S.post));
  $("smoke").setAttribute("aria-pressed", String(S.smoke)); $("paint").setAttribute("aria-pressed", String(S.paint)); $("wake").setAttribute("aria-pressed", String(S.wake));
}
const setWind = (v) => { S.v = Math.round(clamp(v, 0, VMAX)); syncUI(); };
const setYaw = (a) => { a = Math.round(clamp(a, 0, 180)); if (a === S.yaw) return; S.yaw = a; newSetup(); syncUI(); };
const setPose = (p) => { if (p === S.pose) return; S.pose = p; newSetup(); syncUI(); if (p === "ball") tell(TXT.ball, true); else if (p === "brace") tell(TXT.brace, true); else if (p === "lie") tell(TXT.lie, true); };
const setHat = (on) => { S.hat = on ? "on" : "none"; bob = null; hatFly = null; marks = null; voxDirty = true; syncUI(); };
const setPost = (on) => { S.post = on; newSetup(); syncUI(); tell(on ? TXT.post : TXT.free, true); };
windEl.addEventListener("input", () => setWind(s2v(+windEl.value)));
yawEl.addEventListener("input", () => setYaw(+yawEl.value));
for (const a of [0, 90, 180]) $("o" + a).addEventListener("click", () => setYaw(a));
for (const b of document.querySelectorAll("[data-pose]")) b.addEventListener("click", () => setPose(b.dataset.pose));
$("hat").addEventListener("click", () => setHat(S.hat === "none"));
$("post").addEventListener("click", () => setPost(!S.post));
for (const k of ["smoke", "paint", "wake"]) $(k).addEventListener("click", () => { S[k] = !S[k]; syncUI(); });
$("stop").addEventListener("click", () => setWind(0));
$("gale").addEventListener("click", () => setWind(VMAX));
stage.addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase(); let used = true;
  if (k === "arrowright" || k === "arrowup") setWind(S.v + (ev.shiftKey ? 50 : 10)); else if (k === "arrowleft" || k === "arrowdown") setWind(S.v - (ev.shiftKey ? 50 : 10));
  else if (k === "1") setYaw(0); else if (k === "2") setYaw(90); else if (k === "3") setYaw(180); else if (k === "[") setYaw(S.yaw - 5); else if (k === "]") setYaw(S.yaw + 5);
  else if (k === "g") { const P = ["stand", "lie", "brace", "ball"]; setPose(P[(P.indexOf(S.pose) + 1) % 4]); } else if (k === "h") setHat(S.hat === "none"); else if (k === "p") setPost(!S.post);
  else if (k === "s") { S.smoke = !S.smoke; syncUI(); } else if (k === "c") { S.paint = !S.paint; syncUI(); } else if (k === "w") { S.wake = !S.wake; syncUI(); } else if (k === "0" || k === " ") setWind(0); else used = false;
  if (used) ev.preventDefault();
});
window.__fig = { E, S, lb, set: (o) => { if (o.pose !== undefined) setPose(o.pose); if (o.yaw !== undefined) setYaw(o.yaw); if (o.hat !== undefined) setHat(o.hat); if (o.post !== undefined) setPost(o.post); if (o.v !== undefined) setWind(o.v); for (const k of ["smoke", "paint", "wake"]) if (o[k] !== undefined) S[k] = o[k]; syncUI(); }, jump: (v) => { S.v = v; S.vNow = v; syncUI(); }, marks: () => { const m = marksNow(), o = {}; for (const k in m) o[k] = isFinite(m[k]) ? Math.round(m[k] * 3.6) : null; return o; }, forces: () => tunnelForces(cfgNow(), S.vNow / 3.6), perf: () => ({ stepMs, stepsPer, wake: wakePts.length }) };
if (stage.clientWidth < 560) { E.goal.zoom = 1.75; E.view.zoom = 1.75; }   // on a phone, come in close on her and let the ends of the tunnel run off the screen
syncUI(); voxelise(); tailReset(); tell(TXT.start, true); requestAnimationFrame(tick);
