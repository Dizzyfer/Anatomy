// ===================== the page: the three.js stage, the physics on it, the controls =====================
const S = { t: 0 };
const stage = document.querySelector(".es-stage"), note = stage.querySelector(".es-note");
const V = makeViewer(stage, { light: D.theme === "light" });
const fig = (window.__fig = { S, V, three: { scene: V.scene, camera: V.camera, renderer: V.renderer }, ok: true, model: "loading" });
V.load().then(() => {
  fig.model = V.ok ? "loaded" : "failed";
  if (V.failed) { note.textContent = "The 3D machine didn't load, so it's hidden. The physics, the controls and the meter all still work."; note.hidden = false; }
});
for (const b of stage.querySelectorAll("[data-es]")) b.addEventListener("click", () => {
  const k2 = b.dataset.es; if (k2 === "zin") V.zoom(0.8); else if (k2 === "zout") V.zoom(1.25); else if (k2 === "home") V.camTo("all");
});
let last = null;
function tick(now) {
  // a long gap (a background tab, a debugger) counts as one tenth of a second
  const dt = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  S.t += dt; S.lastDt = dt;
  V.render(dt);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
