function syncUI() {
  const bd = bergDims(cfg.berg), hs = seaHs(cfg.sea);
  $("kn").value = cfg.kn; $("kn-out").textContent = cfg.kn.toFixed(1) + " kn"; $("sea").value = cfg.sea; $("sea-out").textContent = D.SEA.NAME[cfg.sea] + (hs > 0 ? ", " + hs.toFixed(1) + " m" : ""); $("berg").value = cfg.berg; $("berg-out").textContent = D.BERG.NAME[cfg.berg] + ", " + bd.hgt.toFixed(0) + " m high";
  $("helm").setAttribute("aria-pressed", String(!!cfg.helm)); $("helm").textContent = cfg.helm ? "Hard over (what they did)" : "Hold course (ram it)";
  $("night").setAttribute("aria-pressed", String(isNight()));
  $("rate").value = rateIx; $("rate-out").textContent = !manual() ? "Auto" : RATES[rateIx] === 0 ? "Paused" : "×" + RATES[rateIx]; $("auto").setAttribute("aria-pressed", String(!manual()));
}
const setRate = (i) => { rateIx = clamp(i, 0, RATES.length - 1); if (S) S.acc = 0; syncUI(); };
const setCfg = (k, v) => { cfg[k] = v; syncUI(); if (!S || S.done) fresh(); };      // a dial moved mid-run waits for the next iceberg; otherwise it puts a new ship on the sea
$("kn").addEventListener("input", (e) => setCfg("kn", +e.target.value)); $("sea").addEventListener("input", (e) => setCfg("sea", +e.target.value)); $("berg").addEventListener("input", (e) => setCfg("berg", +e.target.value));
$("helm").addEventListener("click", () => setCfg("helm", cfg.helm ? 0 : 1));
$("night").addEventListener("click", () => { Object.assign(cfg, D.NIGHT); syncUI(); go(); });
$("rate").addEventListener("input", (e) => setRate(+e.target.value)); $("auto").addEventListener("click", () => setRate(manual() ? 0 : 4));
$("spawn").addEventListener("click", () => go(true)); $("go").addEventListener("click", () => go()); $("reset").addEventListener("click", () => fresh());
window.__fig = { E, x: setX, rate: (i) => setRate(i), get S() { return S; }, cfg, go, spawn: () => go(true), fresh, set: (o) => { Object.assign(cfg, o); syncUI(); fresh(); }, hold: (v) => { hold = v; }, state: () => (S ? { phase: S.phase, t: S.t, tHit: S.tHit, rate: simRate, crush: S.dm.crush, trim: S.bodies[0].th * 57.3, bodies: S.bodies.length, ev: S.events.map((e) => e.name).join(",") } : null) };
stage.addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase(), f = { " ": () => go(true), i: () => go(true), f: () => go(), n: () => { Object.assign(cfg, D.NIGHT); syncUI(); go(); }, h: () => setCfg("helm", cfg.helm ? 0 : 1), r: () => fresh(), x: () => setX(!E.xrayOn), arrowright: () => setCfg("kn", Math.min(100, cfg.kn + 0.5)), arrowleft: () => setCfg("kn", Math.max(2, cfg.kn - 0.5)), arrowup: () => setCfg("berg", Math.min(5, cfg.berg + 1)), arrowdown: () => setCfg("berg", Math.max(0, cfg.berg - 1)), s: () => setCfg("sea", (cfg.sea + 1) % 7), ".": () => setRate(Math.max(1, rateIx) + 1), ",": () => setRate(Math.max(1, rateIx - 1)), a: () => setRate(0), p: () => setRate(rateIx === 1 ? 0 : 1) }[k];
  if (f) { ev.preventDefault(); f(); }
});
syncUI(); fresh(); requestAnimationFrame(tick);
