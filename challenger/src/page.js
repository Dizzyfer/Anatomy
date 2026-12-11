// ===================== the page: the scene, the meter, the joint panel, the camera and the controls =====================
// Concatenated after the engine and the modules by build.mjs. LIVE-safe: no backticks, no dollar-brace, no backslashes.
const stage = document.querySelector(".mk-stage");
const lightTheme = D.theme === "light";
const E = mk2(stage, D.P, { W: D.W, H: D.H, pivot: [0, 0, 20], ao: 0.8, ink: 0.4 });
E.bindTools(stage);
const S = { t: 0, lastDt: 0 };
function scene() {
  const th = lightTheme ? "light" : "dark";
  return [{ cache: "pad", rev: 1, parts: () => padParts(E, th) }, { cache: "core", rev: 1, parts: () => coreParts(E, th) }, { cache: "srbR", rev: 1, parts: () => srbParts(E, 1, th) }, { cache: "srbL", rev: 1, parts: () => srbParts(E, -1, th) }];
}
let last = null;
function tick(now) {
  // a long gap (a background tab, a debugger) counts as one tenth of a second
  const dt = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  S.lastDt = dt; S.t += dt;
  E.render(scene());
  requestAnimationFrame(tick);
}
window.__fig = { E, S, ok: true };
requestAnimationFrame(tick);
