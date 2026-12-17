// ===================== the dials =====================
const L_MIN = 0.5, L_MAX = 12742e3, V_MIN = 11000, V_MAX = 0.99 * KK.C_LIGHT;
const sizeOf = (i) => L_MIN * Math.pow(L_MAX / L_MIN, i / 1000), sizeIx = (L) => Math.round((1000 * Math.log(L / L_MIN)) / Math.log(L_MAX / L_MIN));
const speedOf = (i) => V_MIN * Math.pow(V_MAX / V_MIN, i / 1000), speedIx = (v) => Math.round((1000 * Math.log(v / V_MIN)) / Math.log(V_MAX / V_MIN));
const roundSig = (x, n) => { const e = Math.pow(10, Math.floor(Math.log10(x)) - n + 1); return Math.round(x / e) * e; };
function syncUI() {
  $("size").value = sizeIx(cfg.L); $("size-out").textContent = fmtLen(cfg.L) + ", " + sizeLike(cfg.L);
  $("speed").value = speedIx(cfg.v); $("speed-out").textContent = fmtV(cfg.v) + (cfg.v > KK.V_MAX_SOLAR * 1.01 ? ", faster than anything real" : "");
  $("ang").value = cfg.ang; $("ang-out").textContent = cfg.ang + "° " + (cfg.ang > 80 ? "straight down" : cfg.ang < 25 ? "a glancing blow" : "from the horizontal");
  D.STUFF.forEach((s, i) => $("stuff" + i).setAttribute("aria-pressed", String(cfg.stuff === i)));
  $("pace").value = paceIx; $("pace-out").textContent = PACES[paceIx] === 0 ? "Paused" : PACES[paceIx] === 1 ? "As it comes" : PACES[paceIx] < 1 ? "1/" + 1 / PACES[paceIx] + " speed" : PACES[paceIx] + "× speed";
  D.EVENTS.forEach((e) => $("ev-" + e.key).setAttribute("aria-pressed", String(cfg.L === e.L && cfg.v === e.v && cfg.ang === e.ang && cfg.stuff === e.stuff && Math.abs(cfg.lat - e.lat) < 0.01)));
}
const setCfg = (o) => { Object.assign(cfg, o); if (cfg.stuff === 3 && cfg.L < 1000) { cfg.L = 1000; if (o.L !== undefined) tell(TX.cowSmall, true); } syncUI(); if (run) fresh(); else aimText(); };
const lookAt = (lat, lon) => { E.goal.az = -lon + Math.round((E.view.az + lon) / 360) * 360; E.goal.el = clamp(lat, 10, 70); };      // turn the globe so the place faces you
$("size").addEventListener("input", (e) => setCfg({ L: roundSig(sizeOf(+e.target.value), 2) })); $("speed").addEventListener("input", (e) => setCfg({ v: roundSig(speedOf(+e.target.value), 3) })); $("ang").addEventListener("input", (e) => setCfg({ ang: +e.target.value }));
D.STUFF.forEach((s, i) => $("stuff" + i).addEventListener("click", () => setCfg({ stuff: i })));
// Mega Gertie: 5 km of her at 20 km/s, at 45 degrees, into the Nullarbor
$("mega").addEventListener("click", () => { setCfg({ L: 5000, v: 20000, ang: 45, stuff: 3, lat: -31.0, lon: 129.0 }); lookAt(-31.0, 129.0); launch(); });
D.EVENTS.forEach((e) => $("ev-" + e.key).addEventListener("click", () => { setCfg({ L: e.L, v: e.v, ang: e.ang, stuff: e.stuff, lat: e.lat, lon: e.lon }); lookAt(e.lat, e.lon); launch(); }));
const setPace = (i) => { paceIx = clamp(i, 0, PACES.length - 1); syncUI(); };
$("pace").addEventListener("input", (e) => setPace(+e.target.value));
$("go").addEventListener("click", () => launch()); $("reset").addEventListener("click", () => fresh());
onTap((ev) => { if (swapTo) return; if (run && run.phase !== "done") return; if (scene !== "globe") { fresh(); return; } const g = pickGlobe(ev); if (!g) return; if (run) fresh(); setCfg({ lat: Math.round(g[0] * 10) / 10, lon: Math.round(g[1] * 10) / 10 }); });
window.__fig = { E, cfg, launch, fresh, set: (o) => setCfg(o), pace: (i) => setPace(i), hold: (v) => { hold = v; }, look: lookAt, get run() { return run; }, get scene() { return scene; }, state: () => (run ? { phase: run.phase, t: run.t, regime: run.regime, Wm: run.Wm, scene, fate: run.o.fate, air: run.o.airburst, parts: parts.length } : { scene }) };
stage.addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase(), f = { " ": () => launch(), enter: () => launch(), r: () => fresh(), arrowright: () => setCfg({ L: roundSig(sizeOf(Math.min(1000, sizeIx(cfg.L) + 12)), 2) }), arrowleft: () => setCfg({ L: roundSig(sizeOf(Math.max(0, sizeIx(cfg.L) - 12)), 2) }), arrowup: () => setCfg({ v: roundSig(speedOf(Math.min(1000, speedIx(cfg.v) + 12)), 3) }), arrowdown: () => setCfg({ v: roundSig(speedOf(Math.max(0, speedIx(cfg.v) - 12)), 3) }), m: () => setCfg({ stuff: (cfg.stuff + 1) % 4 }), c: () => $("mega").click(), g: () => setCfg({ ang: cfg.ang >= 90 ? 15 : Math.min(90, cfg.ang + 15) }), ".": () => setPace(paceIx + 1), ",": () => setPace(paceIx - 1), p: () => setPace(paceIx === 0 ? 4 : 0), "1": () => $("ev-chel").click(), "2": () => $("ev-tung").click(), "3": () => $("ev-barr").click(), "4": () => $("ev-chix").click() }[k];
  if (f) { ev.preventDefault(); f(); }
});
E.goal.zoom = 1.02; E.view.zoom = 1.02; lookAt(cfg.lat, cfg.lon); E.view.az = E.goal.az; E.view.el = E.goal.el;
syncUI(); aimText(); requestAnimationFrame(tick);


