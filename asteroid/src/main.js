// ===================== running it =====================
const $ = (id) => document.getElementById(id), TX = D.TEXT, MPU = KK.R_EARTH / RG;
const PACES = [0, 0.125, 0.25, 0.5, 1, 2, 4, 8]; let paceIx = 4;
let gView = null, globeSt = 0, globeRev = 0, swapTo = null, swapAt = 0, swapFn = null, last = performance.now(), hold = false, seaT = 0, spin = 0;
const veil = stage.querySelector(".veil");
const nice = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; };
const niceUp = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m <= 1 ? 1 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 3 ? 3 : m <= 5 ? 5 : m <= 7.5 ? 7.5 : 10) * e; };
function swap(to, fn) { swapTo = to; swapAt = now + 0.26; swapFn = fn; if (veil) veil.style.opacity = "1"; }
function setGlobeSt(v) { globeSt = v; globeRev++; if (E.globe) { E.globe.img = v ? dryEarth() || earthImg : earthImg; E.globe.rev++; } }
function clearOver() { overPix.data.fill(0); overCx.putImageData(overPix, 0, 0); if (E.globe) E.globe.overRev++; }
function fresh() {      // a new Earth, nothing on its way
  run = null; parts = []; storyQ = []; shakeA = 0; setShake(0, 0); E.water = null; if (globeSt) setGlobeSt(0); clearOver();
  if (scene !== "globe") swap("globe", null); else E.goal.zoom = 1.02;
  card(null); aimText();
}
const placeText = () => { const land = isLand(cfg.lat, cfg.lon); return fmtLL(cfg.lat, cfg.lon) + ", " + placeName(cfg.lat, cfg.lon, land) + (land ? "" : ", water about " + fmtDist(seaDepth(cfg.lat, cfg.lon)) + " deep"); };
function aimText() { say(fill(TX.aim, { P: placeText() })); }
function launch() {
  if (run && !swapTo) fresh();
  if (swapTo) { const f0 = swapFn; swapFn = () => { if (f0) f0(); launch(); }; return; }
  const land = isLand(cfg.lat, cfg.lon), coast = coastDist(cfg.lat, cfg.lon), coastLL = coastAt, depth = land ? 0 : seaDepth(cfg.lat, cfg.lon), st = D.STUFF[cfg.stuff], o = impact({ L: cfg.L, v: cfg.v, ang: cfg.ang, rho: st.rho, land, depth });
  const R = { o, land, coast, coastLL, lat: cfg.lat, lon: cfg.lon, f: frameAt(cfg.lat, cfg.lon), phase: "approach", wt: 0, t: 0, cProg: 0, eProg: 0, burnK: 0, did: {}, kind: cfg.stuff };
  const key = Math.max(o.airburst ? 4.2 * o.zBurst : 0, o.crater ? 3.4 * o.crater.Dfr : 0, 2.7 * o.fireball, o.sea ? 3.0 * o.sea.Dw : 0, 9 * o.L, 2400);
  R.Wm = niceUp(key); R.sc = R.Wm / (2 * BW); R.regime = R.Wm > 3.0e6 || o.fate === "boiled" || o.fate === "melted" || o.fate === "gone" ? "global" : "local";
  const sn = Math.sin(clamp(cfg.ang, 5, 90) * DEG); R.sn = sn; R.cs = Math.cos(clamp(cfg.ang, 5, 90) * DEG);
  R.zEnd = o.airburst ? o.zBurst : 0; R.zTop = Math.max(R.zEnd + 14 * R.sc, Math.min(110e3, 90 * R.sc)); R.tStart = -(R.zTop - R.zEnd) / (o.v0 * sn);
  R.Tform = o.crater ? 0.8 * Math.sqrt(o.crater.Dtc / KK.G) : 0; R.Tw = o.sea ? 1.1 * Math.sqrt(o.sea.Dw / KK.G) : 0; R.quiet = o.airburst && o.pZero < 1000;
  R.Tend = R.quiet ? 16 : Math.max(8, 3.2 * R.Tform, (1.5 * BW * R.sc + R.zEnd) / KK.C0, o.sea ? 3.5 * R.Tw + (1.2 * BW * R.sc) / Math.sqrt((KK.G * o.sea.Dw) / 12.6) : 0); R.r0 = (R.Tend * 0.45) / (Math.exp(0.45 * 9.5) - 1);
  R.slab = Math.max(12, (o.crater && land ? o.crater.dtc / R.sc : 0) + 5); R.floorU = clamp(depth / R.sc, 4, 36); R.swell = clamp(60 / R.sc, 0.15, 1);
  { let pt = 100; for (let i = 0; i < 60; i++) { if (windOf(pt) >= 40) break; pt *= 1.12; } R.rWind40 = reach(o.press, pt, Math.PI * KK.R_EARTH); }
  R.waveEnd = 0;
  if (o.sea && R.regime === "local") {      // the wave: the hole, what linear wave theory makes of it, and how its height falls off with distance
    R.hole = makeHole(o.sea.Dw, o.sea.dw, depth); R.law = waveLaw(R.hole); R.rad = makeRadial(R.hole, 1.45 * BW * R.sc, 256, 720); R.prof = new Float32Array(256); R.prof0 = new Float32Array(257); R.rad.eval(0, R.prof0, 1 / R.sc); R.prof0[256] = R.prof0[255]; R.lip = 0; for (let j = 0; j < 256; j++) R.lip = Math.max(R.lip, R.prof0[j] * R.sc);
    let d = 60e3; while (d < 1.5e7 && R.law.at(d) > 0.5) d *= 1.2; R.waveEnd = d;      // out to where it is down to half a metre
  }
  R.after = R.regime === "local" && (o.rGlass > 60e3 || R.waveEnd > 400e3 || o.fate === "extinction");
  R.Taft = Math.max(o.rGlass / KK.C0, R.law ? Math.min(R.waveEnd, 1.5e7) / R.law.speed : 0, 600); R.Tshock = (Math.PI * KK.R_EARTH) / 5000;
  R.vFrag = o.fate === "gone" ? Math.sqrt((2 * Math.max(o.E0 - KK.E_BIND, 0.05 * KK.E_BIND)) / KK.M_EARTH) : 0;
  if (R.regime === "local" && land) makeTokens(R); else { R.trees = []; R.blds = []; }
  R.ev = D.EVENTS.find((e) => cfg.L === e.L && cfg.v === e.v && cfg.ang === e.ang && cfg.stuff === e.stuff && Math.abs(cfg.lat - e.lat) < 0.01) || null;
  run = R; parts = []; card(R);
  tell(fill(cfg.stuff === 3 ? TX.cowGo : TX.approach, { S: sizeLike(cfg.L), M: st.name.toLowerCase(), L: fmtLen(cfg.L), V: fmtV(cfg.v), A: cfg.ang, P: placeName(cfg.lat, cfg.lon, land) }), true);
}
// what the air, the ground and the sea do with it, once each
function fire1(R, name, fn) { if (!R.did[name]) { R.did[name] = 1; fn(); } }
function onZero(R) {      // the burst or the hit
  if (TS.sound && !R.quiet) snd.bang();
  const o = R.o, sc = R.sc, at = [0, 0, R.zEnd / sc], big = clamp(Math.log10(o.E0 / 4.184e12) / 6, 0.15, 1.6);
  shakeA = o.airburst ? (R.quiet ? 0 : 3) : clamp(2 + o.quake * 1.1, 3, 14);
  for (let i = 0; i < 3; i++) puff(at, [0, 0, 0], { max: 0.5 + i * 0.25, r: 8 + 26 * big + i * 6, col: HOT, a: 0.95, add: true, kind: 1, grow: 30 * big });
  if (o.airburst) {
    burst(at, 50, 9 * big + 3, { col: FIRE, add: true, kind: 1, r: 1.2 + big, max: 1.2, drag: 2.5, up: 0.6 }); burst(at, 34, 3 + 3 * big, { col: SMOKE, r: 2 + 2.5 * big, max: 9, drag: 1.6, grow: 0.8, a: 0.5, up: 0.5 });
    if (R.quiet) tell(fill(o.mt > 0.01 ? TX.highBurst : TX.burnup, { Z: fmtDist(o.zStar), B: fmtDist(o.zBurst), F: fmtEvery(o.every), E: fmtE(o.E0), P: o.pZero < 100 ? "under a tenth of a" : (o.pZero / 1000).toFixed(1) }), true);
    else tell(fill(TX.airburst, { Z: fmtDist(o.zStar), B: fmtDist(o.zBurst), E: fmtE(o.E0) }), true);
    if (!R.quiet) { if (o.rTrees > 200) tell(fill(TX.trees, { T: fmtDist(o.rTrees), U: fmtDist(R.rWind40) })); else if (R.rWind40 > 200) tell(fill(TX.treesSome, { U: fmtDist(R.rWind40) })); tell(fill(o.rTimber > 200 ? TX.blast : o.rGlass > 200 ? TX.blastGlass : TX.blastNone, { T: fmtDist(o.rTimber), G: fmtDist(o.rGlass), P: (o.pZero / 1000).toFixed(1) })); }
  } else {
    const lost = Math.round((1 - o.vG / o.v0) * 100);
    tell(fill(o.sea ? TX.sea : TX.ground, { V: fmtV(o.vG), P: lost < 1 ? "almost none" : lost + " per cent", E: fmtE(o.Eg), D: o.sea ? fmtDist(o.sea.Dw) : "", H: o.sea ? fmtDist(o.sea.depth) : "", A: o.sea ? fmtH(R.lip || o.sea.rimA) : "" }), true);
    if (o.crater && R.regime === "local") tell(fill(o.sea ? TX.craterSea : TX.crater, { D: fmtDist(o.crater.Dfr), H: fmtDist(o.crater.depth), K: o.crater.complex ? "the kind with a flat floor and a peak in the middle" : "a plain bowl" }));
    if (o.fireball > 0 && R.regime === "local") tell(fill(TX.fire, { R: fmtDist(2 * o.fireball), F: fmtDist(o.rFire) })); else if (R.regime === "local" && o.vG <= KK.V_FIREBALL) tell(TX.noFire);
    if (R.regime === "local") tell(fill(TX.blast, { T: fmtDist(o.rTimber), G: fmtDist(o.rGlass) }));
    if (o.quake > 4) tell(fill(TX.quake, { M: o.quake.toFixed(1) }));
    if (R.law) tell(fill(TX.wave, { A1: fmtH(R.law.at(1e5)), A2: fmtH(R.law.at(1e6)), B1: fmtH(o.sea.wave(1e5)), B2: fmtH(o.sea.wave(1e6)), S: Math.round((R.law.speed * 3.6) / 10) * 10 }));
    if (R.regime === "local") {
      const n = o.sea ? 90 : 120; for (let i = 0; i < n; i++) { const a = rn() * 6.283, sp = 12 + rn() * 34, e = 0.5 + rn() * 0.7; puff([Math.cos(a) * 2, Math.sin(a) * 2, 0.5], [Math.cos(a) * Math.cos(e) * sp, Math.sin(a) * Math.cos(e) * sp, Math.sin(e) * sp], { max: 2.5 + rn() * 2.5, r: 0.7 + rn() * 1.6, gr: -22, drag: 0.15, col: o.sea ? STEAMC : rn() > 0.5 ? DUST : "#5a4c3e", a: 0.9, floor: -1 }); }
      burst([0, 0, 1], 40, 7, { col: o.sea ? STEAMC : DUST, r: 4, max: 7, drag: 1.2, grow: 2.2, a: 0.55, up: 1.6 });
    }
  }
  card(R);
}
const fmtTime = (s) => (s < 10 ? s.toFixed(1) + " seconds" : s < 90 ? Math.round(s) + " seconds" : s < 5400 ? Math.round(s / 60) + " minutes" : s < 1.7e5 ? (s / 3600).toFixed(1) + " hours" : (s / 86400).toFixed(1) + " days");
function advance(dtw) {
  const R = run; if (!R || hold || swapTo) return; R.wt += dtw; const o = R.o;
  if (R.phase === "approach") {
    simRate = 1;
    if (R.wt >= 2.3) { if (R.regime === "local") swap("local", () => { R.phase = "entry"; R.wt = 0; R.t = R.tStart; }); else { R.phase = "gimpact"; R.wt = 0; R.t = 0; globalZero(R); } }
  } else if (R.phase === "entry") {
    simRate = -R.tStart / 3.2; R.t += dtw * simRate;
    if (R.t >= 0) { R.t = 0; R.phase = "main"; R.wt = 0; onZero(R); }
  } else if (R.phase === "main") {
    simRate = R.t < R.Tend ? R.r0 + 0.45 * R.t : 0; R.t = Math.min(R.Tend, R.t + dtw * simRate);
    if (R.Tform > 0) { R.cProg = R.t < R.Tform ? R.t / R.Tform : Math.min(2, 1 + (R.t - R.Tform) / (1.6 * R.Tform)); R.eProg = sstepN(0.5, 1.8, R.t / R.Tform); }
    R.burnK = o.fireball > 0 ? Math.min(1, R.wt / 1.6) : 0;
    tokenStep(R, dtw);
    if (R.t >= R.Tend && !storyQ.length) { if (R.after) swap("globe", () => { R.phase = "after"; R.wt = 0; R.t0 = R.t; startOcean(R); if (R.oc) tell(TX.ocean, true); const rm = Math.max(o.rGlass, R.oc ? R.waveEnd * 0.6 : 0, o.rFire) / MPU; lookAt(R.lat, R.lon); E.view.az = E.goal.az; E.view.el = E.goal.el; E.goal.zoom = E.view.zoom = clamp(20 / Math.max(1, rm), 1.02, R.lat < 5 ? 1.3 : 2.4); if (o.fate === "extinction") tell(TX.extinction, true); }); else if (!toShore(R)) { R.phase = "done"; if (R.ev) tell(R.ev.note); tell(fill(R.quiet ? TX.doneQuiet : TX.done, { F: fmtEvery(o.every) })); } }
  } else if (R.phase === "after") {
    simRate = Math.max(1, (R.Taft - R.t0) / (R.oc ? 16 : 11)); R.t += dtw * simRate; if (R.oc) { oceanStep(R); if ((R.cardT = (R.cardT || 0) + dtw) > 0.3) { R.cardT = 0; card(R); } }
    if (R.t >= R.Taft && !toShore(R)) { R.phase = "done"; if (R.oc && R.worst > 0.3) { const g = [90 - (Math.floor(R.worstC / MASK_W) + 0.5) * 0.5, -180 + ((R.worstC % MASK_W) + 0.5) * 0.5]; tell(fill(TX.coast, { A: fmtH(R.worst), P: fmtLL(g[0], g[1]), T: fmtTime(R.worstT) })); } if (R.ev) tell(R.ev.note); tell(fill(TX.done, { F: fmtEvery(o.every) })); }
  } else if (R.phase === "shore") {
    const C = R.C; simRate = C.Tend / 15; coastStep(R, dtw); if ((R.cardT = (R.cardT || 0) + dtw) > 0.3) { R.cardT = 0; card(R); }
    if (C.tc >= C.Tend) { R.phase = "done"; card(R); const s = C.s, lost = C.lost, n = C.count; tell(fill(s.reach < 5 ? TX.shoreDry : TX.shoreEnd, { X: fmtDist(s.reach), R: fmtH(s.runup), H: lost[0] + " of " + n[0], B: lost[1] + " of " + n[1], T: lost[2] + " of " + n[2] }), true); if (R.ev) tell(R.ev.note); tell(fill(TX.done, { F: fmtEvery(o.every) })); }
  } else if (R.phase === "gimpact") {
    if (R.broke) { simRate = (RG * MPU) / R.vFrag / 3.4; R.t += dtw * simRate; if (R.t - R.tBreak > (5.5 * RG * MPU) / R.vFrag && R.phase !== "done") { R.phase = "done"; } }
    else { simRate = R.Tshock / (o.fate === "gone" ? 4.5 : 9); R.t += dtw * simRate; if (o.fate === "gone" && R.t >= R.Tshock * 0.96) { R.broke = true; R.tBreak = R.t; if (!FRAGS) buildFragments(); shakeA = 16; E.goal.zoom = 0.62; tell(fill(TX.gone, { V: fmtV(R.vFrag), X: (o.E0 / KK.E_BIND).toFixed(o.E0 / KK.E_BIND < 10 ? 1 : 0) }), true); tell(TX.gone2); for (let i = 0; i < 3; i++) puff([0, 0, 0], [0, 0, 0], { max: 0.7 + i * 0.4, r: 50 + i * 20, col: HOT, a: 0.8, add: true, kind: 1, grow: 60 }); }
      else if (R.t >= R.Tshock * 1.9) { R.phase = "done"; } }
    R.gw = (R.gw || 0) + dtw;
    if (!R.broke && R.t >= R.Tshock && o.fate !== "gone") fire1(R, "tail", () => { tell(fill(TX["fate_" + o.fate], { X: (o.E0 / KK.E_BIND * 100).toFixed(o.E0 / KK.E_BIND < 0.1 ? 1 : 0) })); tell(TX.fateTail); });
  }
}
// cut to the shore the wave hits hardest (or the nearest one, if the oceans were not run), if there is enough of a wave to be worth it
function toShore(R) {
  if (!R.law || R.C) return false; let A, hc, where;
  if (R.oc && R.worst >= 0.5) { const j = Math.floor(R.worstC / MASK_W), i = R.worstC % MASK_W; A = R.worst; hc = clamp(DEPTH[R.worstC] || 60, 30, 600); where = { lat: 90 - (j + 0.5) * 0.5, lon: -180 + (i + 0.5) * 0.5, t: R.worstT }; }
  else if (!R.oc && R.coastLL) { const d = Math.max(R.coast, 3 * R.hole.Rc); A = R.law.at(d); hc = 60; where = { lat: R.coastLL[0], lon: R.coastLL[1], t: d / R.law.speed }; if (A < 0.5) return false; }
  else return false;
  A = Math.min(A, 2000); const T = (2 * Math.PI) / domOmega(R);
  swap("coast", () => { startCoast(R, A, hc, T, where); R.phase = "shore"; R.wt = 0; const C = R.C; tell(fill(TX.shore, { P: fmtLL(where.lat, where.lon), T: fmtTime(where.t), A: fmtH(A), D: Math.round(hc), V: C.ve < 1.5 ? "Heights are drawn true." : "Heights are drawn " + Math.round(C.ve) + " times too tall, or you would not see them.", S: Math.round(T) }), true); card(R); });
  return true;
}
function globalZero(R) {
  const o = R.o, P = vmul(R.f.up, RG); shakeA = 12;
  for (let i = 0; i < 3; i++) puff(P, [0, 0, 0], { max: 0.5 + i * 0.3, r: 16 + i * 10, col: HOT, a: 0.9, add: true, kind: 1, grow: 30 });
  for (let i = 0; i < 140; i++) { const a = rn() * 6.283, h = vadd(vmul(R.f.n, Math.cos(a)), vmul(R.f.e, Math.sin(a))), e = 0.3 + rn() * 1.1, sp = 8 + rn() * 26, v = vadd(vmul(h, Math.cos(e) * sp), vmul(R.f.up, Math.sin(e) * sp)); puff(P, v, { max: 2 + rn() * 4, r: 0.8 + rn() * 2.2, drag: 0.5, col: rn() > 0.4 ? FIRE : HOT, a: 0.9, add: true, kind: 1 }); }
  tell(fill(TX.gzero, { E: fmtE(o.E0), B: o.E0 >= KK.E_BIND ? "more than" : (o.E0 / KK.E_BIND * 100).toFixed(o.E0 / KK.E_BIND < 0.01 ? 3 : 1) + " per cent of" }), true); card(R);
}
// ---- the wave on the globe ----
// What crosses an ocean is a group of waves, and its energy travels at the group speed of its dominant wavelength, which changes with the depth under it.
// So the grid carries that group: a long-wave equation whose speed in each cell is the group speed there for the frequency the hole produced.
const FSIM = [[500e3, 0.1437], [800e3, 0.1105], [1200e3, 0.0865], [2000e3, 0.0619], [3000e3, 0.0478], [5000e3, 0.0362], [8000e3, 0.0292], [14000e3, 0.023]];      // how a unit hump's peak falls off on this grid, measured once in open water
const fsim = (d) => { if (d <= FSIM[0][0]) return FSIM[0][1]; for (let i = 1; i < FSIM.length; i++) if (d <= FSIM[i][0]) { const a = FSIM[i - 1], b = FSIM[i], f = Math.log(d / a[0]) / Math.log(b[0] / a[0]); return Math.exp(Math.log(a[1]) * (1 - f) + Math.log(b[1]) * f); } return FSIM[FSIM.length - 1][1]; };
const groupSpeed = (k, h) => { const om = Math.sqrt(KK.G * k * Math.tanh(k * h)), x = 2 * k * h; return (om / (2 * k)) * (1 + (x > 40 ? 0 : x / Math.sinh(x))); };
// the frequency of the waves that carry most of it: the ones whose energy travels at the speed the peak was seen to travel
function domOmega(R) { if (R.om0) return R.om0; const H0 = R.hole.H; let lo = 1e-7, hi = 1; for (let i = 0; i < 60; i++) { const m = Math.sqrt(lo * hi); if (groupSpeed(m, H0) > R.law.speed) lo = m; else hi = m; } const k0 = Math.sqrt(lo * hi); R.om0 = Math.sqrt(KK.G * k0 * Math.tanh(k0 * H0)); return R.om0; }
function startOcean(R) {
  R.oc = null; if (!R.law || !DEPTH || Math.abs(R.lat) > 72 || R.waveEnd < 400e3) return;
  const g = KK.G, cg = groupSpeed, om0 = domOmega(R);
  const NT = 72, tab = new Float32Array(NT + 1), hOf = (n) => 20 * Math.pow(7000 / 20, n / NT);
  for (let n = 0; n <= NT; n++) { const h = hOf(n); let a = 1e-8, b = 10; for (let i = 0; i < 60; i++) { const m = Math.sqrt(a * b); if (g * m * Math.tanh(m * h) < om0 * om0) a = m; else b = m; } const c = cg(Math.sqrt(a * b), h); tab[n] = (c * c) / g; }
  const N = MASK_W * MASK_H, eff = new Float32Array(N), lg = Math.log(7000 / 20); for (let c = 0; c < N; c++) if (DEPTH[c] > 0) eff[c] = tab[clamp(Math.round((Math.log(Math.max(20, DEPTH[c]) / 20) / lg) * NT), 0, NT)];
  const oc = makeOcean(eff, MASK_W, MASK_H, 75), a500 = R.law.at(500e3); oc.hump(R.lat, R.lon, 90e3, a500 / FSIM[0][1]);
  let any = 0; for (let c = 0; c < N; c++) if (oc.eta[c] !== 0) { any = 1; break; } if (!any) return;
  const corr = new Float32Array(N), f0 = R.lat * DEG, l0 = R.lon * DEG, coast = [];
  for (let j = oc.j0; j < oc.j1; j++) { const f = (90 - (j + 0.5) * 0.5) * DEG, sf = Math.sin(f) * Math.sin(f0), cf = Math.cos(f) * Math.cos(f0); for (let i = 0; i < MASK_W; i++) { const c = j * MASK_W + i; if (!oc.wet[c]) continue; const d = KK.R_EARTH * Math.acos(clamp(sf + cf * Math.cos((-180 + (i + 0.5) * 0.5) * DEG - l0), -1, 1)); corr[c] = d < 500e3 ? 1 : (R.law.at(d) / a500) / (fsim(d) / FSIM[0][1]); if (!oc.wet[c - 1] || !oc.wet[c + 1] || !oc.wet[c - MASK_W] || !oc.wet[c + MASK_W]) coast.push(c); } }
  R.oc = oc; R.corr = corr; R.coast2 = coast; R.coastMax = new Float32Array(N); R.worst = 0; R.worstC = 0; R.worstT = 0; R.seaMax = 0;
}
const COAST_RAMP = [[0.5, 255, 232, 120], [3, 255, 170, 60], [10, 255, 84, 48], [30, 255, 60, 200]];
function oceanStep(R) {
  const oc = R.oc; let n = 0; while (oc.t < R.t - R.Tw && n < 10) { oc.step(); oc.damp(R.coast2, 0.93); n++; } if (!n && R.painted) return; R.painted = 1;
  const e = oc.eta, corr = R.corr, px = overPix.data, W = MASK_W, ref = Math.max(0.2, R.law.at(Math.max(300e3, R.law.speed * oc.t)), 0.85 * (R.seaMax || 0)), cut = 0.12 * ref; let sm = 0;
  for (let j = oc.j0; j < oc.j1; j++) for (let i = 0; i < W; i++) { const c = j * W + i, q = c * 4; if (!oc.wet[c]) { px[q + 3] = 0; continue; } const v = e[c] * corr[c], av = v < 0 ? -v : v; if (av > sm) sm = av; if (av < cut) { px[q + 3] = 0; continue; } const a = Math.min(1, (av - cut) / (ref - cut)); if (v > 0) { px[q] = 150 + 105 * a; px[q + 1] = 235 + 20 * a; px[q + 2] = 255; px[q + 3] = 235 * Math.sqrt(a); } else { px[q] = 20; px[q + 1] = 60 + 50 * a; px[q + 2] = 200; px[q + 3] = 150 * a; } }
  for (const c of R.coast2) { const av = Math.abs(e[c] * corr[c]); if (av > R.coastMax[c]) { R.coastMax[c] = av; if (av > R.worst && oc.t > 600) { R.worst = av; R.worstC = c; R.worstT = oc.t + R.Tw; } } const m = R.coastMax[c]; if (m >= COAST_RAMP[0][0]) { let k = 0; while (k < 3 && m >= COAST_RAMP[k + 1][0]) k++; const q = c * 4; px[q] = COAST_RAMP[k][1]; px[q + 1] = COAST_RAMP[k][2]; px[q + 2] = COAST_RAMP[k][3]; px[q + 3] = 255; } }
  R.seaMax = sm; overCx.putImageData(overPix, 0, 0); E.globe.overRev++;
}
// ---- the picture: the globe ----
const facing = (p) => vdot(p, E.cam().t) > RG * 0.12;
function drawGlobe(dtw, objs) {
  const R = run; let hud = ""; E.water = null;
  const broke = R && R.broke;
  if (!broke) { objs.push({ cache: "globe", rev: globeRev, m: null, parts: () => globeParts(globeSt) }); }
  const f = R ? R.f : frameAt(cfg.lat, cfg.lon), P = vmul(f.up, RG);
  if (!R || R.phase === "approach") {      // the aim point
    const pul = 0.5 + 0.5 * Math.sin(now * 4); objs.push({ parts: [...ringParts(f, 0.035 + 0.008 * pul, RG * 1.006, "#ff4a3a", 0.22, null, { emit: ["#ff4a3a", 1.2] }), ...ringParts(f, 0.012, RG * 1.006, "#ffffff", 0.16, null, { emit: ["#ffffff", 1] })] });
    if (facing(P)) hud += svgLabel(vmul(f.up, RG * 1.02), fmtLL(cfg.lat, cfg.lon) + " · " + (isLand(cfg.lat, cfg.lon) ? "land" : "sea"), "aim", 30);
  }
  if (R) {
    const o = R.o, ang = cfg.ang * DEG, q = vadd(vmul(f.up, R.sn), vmul(f.e, R.cs)), rad = Math.max(0.5, o.L / 2 / MPU);
    if (R.phase === "approach") { const k = Math.min(1, R.wt / 2.3), dist = lerpN(RG * 2.3 + rad, rad * 0.6, k * k * (3 - 2 * k)), pos = vadd(P, vmul(q, dist)); if (R.kind === 3) objs.push(...cowImp(pos, Math.max(rad, 4.5), vmul(q, -1), f.up, true, "g")); else objs.push(rockObj(pos, rad, R.wt * 1.3, R.kind)); if (dist < RG * 0.5) { if (R.kind === 3) { E.sprite([pos[0], pos[1], pos[2] + ZOFF], Math.max(rad, 4.5) * 1.3 + 1.5, MILK, 0.5, false, 0); puff(vadd(pos, vmul(q, Math.max(rad, 4.5))), vmul(q, 4), { max: 1.2, r: rad * 0.8 + 0.9, col: rn() < 0.5 ? MILK : MILK2, a: 0.8, drag: 1, grow: 0.6 }); } else { E.sprite([pos[0], pos[1], pos[2] + ZOFF], rad * 2.2 + 2.5, FIRE, 0.75, true, 1); puff(vadd(pos, vmul(q, rad)), vmul(q, 4), { max: 0.7, r: rad * 0.8 + 0.8, col: FIRE, add: true, kind: 1, a: 0.6, drag: 1 }); } } if (rad <= 0.5 && facing(pos)) hud += svgLabel(vadd(pos, [0, 0, 1]), fmtLen(o.L) + " (drawn bigger than it is)", "aim", 18); }
    const t = R.t;
    if (R.phase === "after" || (R.phase === "done" && R.regime === "local" && scene === "globe")) {
      const live = R.phase === "after", zb = o.airburst ? o.zBurst : 0, front = Math.sqrt(Math.max(0, Math.pow(KK.C0 * t, 2) - zb * zb)), A = (r) => r / KK.R_EARTH, lab = (r, text, cls, b, dy) => { const a = Math.min(A(r), 1.3), d = vadd(vmul(f.e, Math.cos(b)), vmul(f.n, Math.sin(b))), p = vmul(vadd(vmul(f.up, Math.cos(a)), vmul(d, Math.sin(a))), RG * 1.012); if (facing(p)) hud += svgLabel(p, text, cls, 18); };
      if (o.rFire > 60e3) { objs.push({ parts: [capParts(f, A(Math.min(o.rFire, 1.9e7)), RG * 1.003, "#241812", { opacity: 0.62, mat: "matte" }), ...ringParts(f, A(Math.min(o.rFire, 1.9e7)), RG * 1.006, "#ff8a2a", 0.14, null, { emit: ["#ff8a2a", live ? 1.3 : 0.5] })] }); lab(Math.min(o.rFire, 1.9e7), "alight to " + fmtDist(o.rFire), "fire", 2.2, 44); }
      if (o.crater && o.crater.Dfr > 120e3) objs.push({ parts: [capParts(f, A(o.crater.Dfr / 2), RG * 1.005, (k) => (k > 0.8 ? "#3a2a22" : "#c2491a"), { emit: ["#ff5a14", 0.5], mat: "matte" })] });
      if (o.rTimber > 60e3 && front > o.rTimber) { objs.push({ parts: ringParts(f, A(o.rTimber), RG * 1.007, "#ff5a4a", 0.12, null, { emit: ["#ff5a4a", 0.6] }) }); lab(o.rTimber, "houses down to " + fmtDist(o.rTimber), "blast", -2.2, 30); }
      if (o.rGlass > 60e3) { if (front < o.rGlass && live) objs.push({ parts: ringParts(f, A(Math.max(1e4, front)), RG * 1.01, "#ffffff", 0.2, null, { emit: ["#ffffff", 1.4] }) }); else { objs.push({ parts: ringParts(f, A(o.rGlass), RG * 1.007, "#bcd3ea", 0.1, null, { emit: ["#bcd3ea", 0.5] }) }); if (A(o.rGlass) < 2.6) lab(o.rGlass, "windows gone to " + fmtDist(o.rGlass), "", -0.6, 16); } }
      if (o.fate === "extinction") objs.push({ parts: [sphere([0, 0, 0], RG * 1.035, "#4a443f", { opacity: Math.min(0.55, R.wt * 0.05), flat: true, mat: "matte", lat: 20, lon: 36 })] });
      objs.push({ parts: ringParts(f, 0.008, RG * 1.008, "#ffffff", 0.14, null, { emit: ["#ffffff", 1] }) });
    }
    if (R.phase === "gimpact" || (R.phase === "done" && R.regime === "global")) {
      const as = (5000 * t) / KK.R_EARTH, wt = R.gw || 0;
      if (R.kind === 3) { const cr = Math.min(Math.max(o.L / 2 / MPU, 4.5), RG * 0.16); if (!R.broke && wt > 2.4) { const up = sstepN(2.4, 4.2, wt); objs.push(...cowImp(vmul(f.up, RG + lerpN(-cr, cr * 0.62, up)), cr, f.e, f.up, false, "go")); fire1(R, "cowout", () => tell(fill(TX.cowOut, { L: fmtLen(cfg.L) }))); } else if (R.broke) { const tw = R.gw - (R.gwB || R.gw), pos = vadd(vmul(f.up, RG * 0.55), vmul(f.e, RG * (1.25 + 0.05 * tw))); objs.push(...cowImp(pos, cr, [Math.cos(tw * 0.4), Math.sin(tw * 0.4), 0.2], f.up, false, "gb")); if (tw > 1.5) fire1(R, "cowout", () => tell(fill(TX.cowOut, { L: fmtLen(cfg.L) }))); } }
      if (!R.broke) {
        const af = Math.min(1.15, o.fireball > 0 ? o.fireball / KK.R_EARTH : 0.35), g = Math.min(1, wt / 1.2), cool = Math.max(0, 1 - Math.max(0, wt - 1.2) / 2.2);
        if (cool > 0.02) objs.push({ parts: [capParts(f, Math.max(0.02, af * g), RG * 1.014, (k) => (k < 0.35 ? "#fff2cc" : k < 0.7 ? "#ffc266" : "#ff8a2e"), { flat: true, emit: ["#ffa040", 0.5 * cool], opacity: 0.85 * cool, mat: "matte" })] });
        const lava = o.fate === "melted" || o.fate === "gone";
        if (!lava && o.fate === "boiled") { if (as > 0.5 && !globeSt) setGlobeSt(1); objs.push({ parts: [capParts(f, Math.min(Math.PI * 0.999, Math.max(0.05, as * 0.93)), RG * 1.006, "#2a1c14", { opacity: 0.42, mat: "matte" })] }); }
        if (lava) objs.push({ parts: [capParts(f, Math.min(Math.PI * 0.999, Math.max(0.05, as * 0.93)), RG * 1.005, (k, i) => (hash2(i >> 1, Math.round(k * 30)) > 0.78 ? "#f08a2a" : hash2((i >> 1) * 3, Math.round(k * 30)) > 0.55 ? "#9a2c0c" : "#2e120a"), { emit: ["#ff4a10", 0.3], mat: "matte" })] });
        else if (o.crater) objs.push({ parts: [capParts(f, Math.min(1.2, o.crater.Dtc / 2 / KK.R_EARTH) * g, RG * 1.006, (k) => (k > 0.82 ? "#2a1c16" : k > 0.5 ? "#6a2410" : "#a8401a"), { emit: ["#ff5a14", 0.22], mat: "matte" })] });
        if (as < Math.PI) objs.push({ parts: ringParts(f, Math.max(0.03, as), RG * 1.012, "#ffffff", 0.26, null, { emit: ["#ffffff", 1.6] }) });
        const sh = o.fate === "boiled" ? ["#e9eef2", 0.3] : o.fate === "extinction" ? ["#4a443f", 0.5] : null; if (sh) objs.push({ parts: [sphere([0, 0, 0], RG * 1.04, sh[0], { opacity: sh[1] * clamp(as / Math.PI, 0, 1), flat: true, mat: "matte", lat: 20, lon: 36 })] });
        if (rn() < 0.7) { const b = rn() * 6.283, p = around(f, Math.min(Math.PI, as), b, RG * 1.01); puff(p, vmul(vnorm(p), 3 + rn() * 5), { max: 1.2 + rn(), r: 1 + rn() * 2, col: lava ? FIRE : DUST, a: 0.6, add: lava, kind: lava ? 1 : 0, drag: 1 }); }
      } else {
        const d = ((t - R.tBreak) * R.vFrag) / MPU, tw = R.gw - (R.gwB || (R.gwB = R.gw));
        objs.push({ parts: [sphere([0, 0, 0], RG * 0.5 * Math.max(0.2, 1 - tw * 0.07), "#ffd080", { flat: true, emit: ["#ffb040", 0.8], mat: "matte", lat: 14, lon: 24 })] });
        FRAGS.forEach((fr, n) => { const away = vnorm(vadd(fr.dir, vmul(f.up, -0.55))), pos = vadd(fr.c0, vmul(away, d * fr.k)); objs.push(fragObj(fr, n, pos, fr.w * tw * 0.8)); });
        E.sprite([0, 0, ZOFF], RG * (0.8 + 0.4 * Math.min(1, tw)), FIRE, Math.max(0, 0.45 - tw * 0.08), true, 1);
        for (let i = 0; i < 3; i++) { const v = vnorm([rn() - 0.5, rn() - 0.5, rn() - 0.5]); puff(vmul(v, RG * 0.4 * rn()), vmul(v, 12 + rn() * 40), { max: 2 + rn() * 3, r: 0.8 + rn() * 2.5, col: rn() > 0.5 ? FIRE : HOT, a: 0.9, add: true, kind: 1, drag: 0.2 }); }
      }
    }
  }
  return hud;
}
// ---- the picture: ground zero ----
function drawLocal(dtw, objs) {
  const R = run; if (!R) return ""; const o = R.o, sc = R.sc, t = R.t; let hud = "";
  if (R.land) { E.water = null; objs.push({ cache: "terr", rev: Math.round(R.cProg * 60) + "_" + Math.round(R.eProg * 20) + "_" + Math.round(R.burnK * 12) + "_" + R.Wm, m: null, parts: () => terrainParts(R) }); tokenObjs(R, objs); }
  else { seaT += dtw; seaSetup(R, seaT); objs.push({ parts: seabedParts(R) }); }
  if (R.regime === "local") hud += gertieLocal(R, dtw, objs);
  // the way in: along the block's x, from the east and above
  const at = (alt) => [((alt - R.zEnd) / (R.sn / R.cs)) / sc, 0, alt / sc], rad = Math.max(0.42, o.L / 2 / sc);
  if (R.phase === "entry") {
    const alt = R.zEnd - t * o.v0 * R.sn, p = at(alt), heat = clamp(1.25 - alt / 90e3, 0.08, 1), brk = o.zStar > 0 && alt < o.zStar ? clamp((o.zStar - alt) / Math.max(1, o.zStar - R.zEnd), 0, 1) : 0;
    if (R.kind === 3) {
      const cr = Math.max(rad, 7), dir = [-R.cs, 0, -R.sn];
      fire1(R, "milk", () => tell(TX.cowMilk));
      objs.push(...cowImp(p, cr, dir, [0, 0, 1], false, "e"));
      // a trail of milk: thrown off her front, left hanging in the air behind her, and drops falling out of it
      E.sprite(vadd(p, vmul(dir, cr * 0.9)), cr * 1.5 + 1.5 * heat, MILK, 0.6 * heat, false, 0);
      for (let k = 0; k < 3; k++) puff(vadd(p, [(rn() - 0.5) * cr, (rn() - 0.5) * cr, (rn() - 0.5) * cr * 0.6]), [R.cs * 7 + (rn() - 0.5) * 2, (rn() - 0.5) * 2, R.sn * 7 + (rn() - 0.5) * 2], { max: 3 + rn() * 4 * heat, r: cr * 0.5 + 0.8 + heat, col: rn() < 0.6 ? MILK : MILK2, a: 0.75, drag: 0.9, grow: 0.9 });
      if (rn() < 0.7) puff(vadd(p, [(rn() - 0.5) * cr, (rn() - 0.5) * cr, -cr * 0.3]), [R.cs * 4 + (rn() - 0.5) * 3, (rn() - 0.5) * 3, R.sn * 2], { max: 2 + rn() * 2, r: 0.35 + rn() * 0.4, col: MILK, a: 0.95, gr: -14, drag: 0.4 });
    } else {
    const nb = brk > 0 ? 6 : 1; for (let i = 0; i < nb; i++) { const off = i ? [hash1(i * 3.3) - 0.5, hash1(i * 7.1) - 0.5, hash1(i * 1.9) - 0.5] : [0, 0, 0], sp = brk * (2.5 + Math.min(6, (o.spread / sc) * 0.5)), q = vadd(p, vmul(off, sp * 2)), rr = rad * (i ? 0.55 : brk > 0 ? 0.75 : 1); if (i === 0 || brk < 0.92) objs.push(rockObj(q, rr, now * 2 + i, R.kind)); E.sprite(q, rr * 2 + 1.2 + 3 * heat, i % 2 ? FIRE : HOT, 0.85 * heat, true, 1);
      if (rn() < 0.9) puff(vadd(q, [(rn() - 0.5) * 0.6, (rn() - 0.5) * 0.6, 0]), [R.cs * 6 + (rn() - 0.5) * 2, (rn() - 0.5) * 2, R.sn * 6], { max: 0.5 + heat * 0.9, r: rr * 0.9 + 0.6 + heat, col: rn() > 0.4 ? FIRE : HOT, a: 0.7 * heat, add: true, kind: 1, drag: 1.5 });
      if (rn() < 0.35 * heat) puff(q, [(rn() - 0.5), (rn() - 0.5), 0.4], { max: 5 + rn() * 5, r: 0.9 + rad * 0.4, col: SMOKE, a: 0.32, drag: 0.6, grow: 0.5 }); }
    if (brk > 0) fire1(R, "brk", () => { for (let i = 0; i < 2; i++) puff(p, [0, 0, 0], { max: 0.35, r: 5 + i * 4, col: HOT, a: 0.8, add: true, kind: 1, grow: 14 }); });
    }
    hud += svgLabel(vadd(p, [0, 0, rad + 0.6]), fmtDist(Math.max(0, alt)) + " up", "aim", 16);
  }
  if (R.phase === "main" || R.phase === "done") {
    const zb = o.airburst ? o.zBurst : 0, c = [0, 0, zb / sc], w = R.wt;
    if (o.airburst) {      // a ball of hot air where it gave up, and the shock going out from it
      const big = clamp(Math.log10(o.E0 / 4.184e12) / 6, 0.12, 1.5), life = R.quiet ? 1.2 : 2.6, k = Math.max(0, 1 - w / life); if (k > 0) objs.push({ parts: [sphere(c, (3 + 14 * big) * (0.4 + 0.6 * Math.min(1, w * 4)), "#fff3cf", { flat: true, emit: ["#ffe0a0", 2.6 * k], opacity: 0.3 + 0.65 * k, mat: "matte", lat: 14, lon: 24 })] });
      if (w < 9 && rn() < 0.5) puff(vadd(c, [(rn() - 0.5) * 4, (rn() - 0.5) * 4, (rn() - 0.5) * 3]), [(rn() - 0.5), (rn() - 0.5), 0.5], { max: 6 + rn() * 5, r: 1.5 + 3 * big, col: SMOKE, a: 0.3, grow: 0.5, drag: 0.5 });
    } else if (o.fireball > 0) {
      const Rf = o.fireball / sc, grow = Math.min(1, w / 0.9), k = Math.max(0, 1 - Math.max(0, w - 1.1) / (o.sea ? 2.2 : 4.5)), rr = Math.min(BW * 2.2, Rf * (0.15 + 0.85 * grow)), cz = Rf * 0.3 * (1 - k); if (k > 0.01) { objs.push({ parts: [sphere([0, 0, cz], rr, "#ffb45a", { flat: true, emit: ["#ff9a3a", 1.5 * k], opacity: 0.6 * k, mat: "matte", lat: 16, lon: 28 }), sphere([0, 0, cz], rr * 0.62, "#fff6da", { flat: true, emit: ["#ffe9b8", 2.8 * k], opacity: 0.2 + 0.75 * k, mat: "matte", lat: 14, lon: 24 })] }); E.sprite([0, 0, cz], rr * 1.5, FIRE, 0.35 * k, true, 1); }
    } else if (w < 2.5) E.sprite([0, 0, 1], 6 + 10 * w, DUST, 0.5 * (1 - w / 2.5), false, 0);
    // the blast front along the ground
    const front = Math.sqrt(Math.max(0, Math.pow(KK.C0 * t, 2) - zb * zb)) / sc;
    if (!R.quiet && front > 0.8 && front < BW * 1.42 && o.pZero > 3000) { const pr = o.press(front * sc), a = clamp(pr / 30000, 0.12, 0.8), N = 64, pts = []; for (let i = 0; i <= N; i++) { const b = (i / N) * 6.2832, x = Math.cos(b) * front, y = Math.sin(b) * front; if (Math.abs(x) < BW && Math.abs(y) < BW) pts.push([x, y, (R.land ? baseZ(x, y) : 0) + 0.5]); else if (pts.length > 1) { objs.push({ parts: [tube(pts.splice(0), 0.32 + a * 0.5, "#ffffff", { seg: 5, opacity: 0.25 + a * 0.5, emit: ["#ffffff", 0.7], mat: "matte" })] }); } else pts.length = 0; } if (pts.length > 1) objs.push({ parts: [tube(pts, 0.32 + a * 0.5, "#ffffff", { seg: 5, opacity: 0.25 + a * 0.5, emit: ["#ffffff", 0.7], mat: "matte" })] });
      for (let i = 0; i < 3; i++) { const b = rn() * 6.283, x = Math.cos(b) * front, y = Math.sin(b) * front; if (Math.abs(x) < BW && Math.abs(y) < BW) puff([x, y, 0.6], [Math.cos(b) * 5, Math.sin(b) * 5, 1.5], { max: 1.2, r: 1.2 + a * 2, col: R.land ? DUST : STEAMC, a: 0.35, drag: 2, grow: 1.5 }); } }
    // what is burning
    if (R.land && o.rFire > 0 && w < 26) { const lim = Math.min(BW * 1.3, o.rFire / sc), n = w < 14 ? 5 : 2; for (let i = 0; i < n; i++) { const b = rn() * 6.283, r = Math.sqrt(rn()) * lim, x = Math.cos(b) * r, y = Math.sin(b) * r; if (Math.abs(x) > BW - 1 || Math.abs(y) > BW - 1 || r * sc < craterR(o.crater, R.cProg)) continue; const z = groundZ(x, y, R); puff([x, y, z + 0.3], [(rn() - 0.5), (rn() - 0.5), 2 + rn() * 2], { max: 0.8 + rn() * 0.8, r: 0.7 + rn() * 1.1, col: FIRE, a: 0.85, add: true, kind: 1, drag: 0.8 }); if (rn() < 0.5) puff([x, y, z + 1], [(rn() - 0.5), (rn() - 0.5), 2.5], { max: 4 + rn() * 4, r: 1.3 + rn(), col: SMOKE, a: 0.26, grow: 0.7, drag: 0.3 }); } }
    for (const q of R.trees) if (q.st === 1 && rn() < 0.06) puff([q.x, q.y, groundZ(q.x, q.y, R) + q.h * 0.8], [0, 0, 2.5], { max: 0.7, r: 0.8, col: FIRE, a: 0.8, add: true, kind: 1 });
    // the hole: rock still in the air while it is being dug, and what is molten in the bottom of it
    if (o.crater && R.land) { const Rc = craterR(o.crater, R.cProg) / sc; if (R.cProg > 0 && R.cProg < 1.25) for (let i = 0; i < 5; i++) { const b = rn() * 6.283, sp = 10 + rn() * 26 * Math.min(2, Rc / 12 + 0.6), e = 0.65 + rn() * 0.35; puff([Math.cos(b) * Rc, Math.sin(b) * Rc, 0.5], [Math.cos(b) * Math.cos(e) * sp, Math.sin(b) * Math.cos(e) * sp, Math.sin(e) * sp], { max: 2 + rn() * 2.5, r: 0.6 + rn() * 1.5, gr: -24, drag: 0.12, col: rn() > 0.5 ? DUST : "#5a4c3e", a: 0.9, floor: -0.5 }); }
      if (o.vG > 12000 && R.cProg > 0.3 && Rc > 1.5) { const zf = craterZ(0, o.crater, R.cProg, 0) / sc, glow = Math.max(0.15, 1 - w / 22); objs.push({ parts: [lathe([[0, 0.05], [Rc * 0.42, 0.05], [Rc * 0.5, 0]], "#ff7a1f", { c: [0, 0, zf + (o.crater.complex ? 0.02 : 0.1 * (o.crater.depth / sc))], axis: "z", seg: 24, emit: ["#ff6a14", 1.6 * glow], mat: "matte" })] }); }
      if (w < 14 && rn() < 0.6) puff([(rn() - 0.5) * Rc, (rn() - 0.5) * Rc, 1 + rn() * 3], [(rn() - 0.5) * 2, (rn() - 0.5) * 2, 3 + rn() * 5], { max: 5 + rn() * 6, r: 2 + Rc * 0.18, col: w < 3 ? "#8a6a4a" : SMOKE, a: 0.4, grow: 1.6, drag: 0.35 }); }
    if (o.sea) { const Tw = R.Tw, Rw = ((o.sea.Dw / 2) * Math.pow(Math.min(1, Math.max(0.02, t / Tw)), 0.35)) / sc; if (t < Tw * 1.2) for (let i = 0; i < 5; i++) { const b = rn() * 6.283, sp = 8 + rn() * 22; puff([Math.cos(b) * Rw, Math.sin(b) * Rw, 0.4], [Math.cos(b) * sp * 0.45, Math.sin(b) * sp * 0.45, sp], { max: 1.5 + rn() * 2, r: 0.9 + rn() * 2, gr: -20, drag: 0.2, col: STEAMC, a: 0.8, floor: -0.6 }); } if (w < 16 && rn() < 0.7) puff([(rn() - 0.5) * Rw, (rn() - 0.5) * Rw, 1], [(rn() - 0.5), (rn() - 0.5), 4 + rn() * 5], { max: 3 + rn() * 3, r: 1.6 + Rw * 0.12, col: STEAMC, a: 0.22, grow: 1.2, drag: 0.4 });
      if (t > Tw * 1.2 && t < Tw * 2.4) for (let i = 0; i < 3; i++) puff([(rn() - 0.5) * 2, (rn() - 0.5) * 2, 1], [(rn() - 0.5) * 4, (rn() - 0.5) * 4, 20 + rn() * 26], { max: 1.8 + rn(), r: 1.2 + rn() * 2, gr: -18, drag: 0.3, col: STEAMC, a: 0.8, floor: -0.6 });
      if (R.waveR && R.waveR / sc < BW * 0.98) hud += svgLabel([R.waveR / sc, 0, R.waveA / sc + 0.5], "wave " + fmtH(R.waveA) + " high", "wave", 18); }
    if (o.airburst && w < 6) hud += svgLabel([0, 0, zb / sc + 1], "burst " + fmtDist(zb) + " up", "aim", 20);
    if (R.kind === 3 && w > 2.6) {      // and out she climbs. Drawn big enough to see: she is a speck next to what she did
      const cr = Math.max(rad, 9), up = sstepN(2.6, 4.4, w), floor = o.sea ? 0 : o.crater && R.land ? craterZ(0, o.crater, R.cProg, 0) / sc : 0, t2 = E.cam ? E.cam().t : [1, 0, 0];
      const face = [t2[0], t2[1], 0], pz = floor + lerpN(-cr * 1.6, cr * 0.62, up) + (o.sea ? 0.25 * Math.sin(now * 1.6) * cr * 0.1 : 0);
      objs.push(...cowImp([0, 0, pz], cr, face, [0, 0, 1], false, "o"));
      fire1(R, "cowout", () => tell(fill(TX.cowOut, { L: fmtLen(cfg.L) })));
      if (rn() < 0.5) puff([(rn() - 0.5) * cr, (rn() - 0.5) * cr, pz + cr * 0.6], [(rn() - 0.5), (rn() - 0.5), 1.5 + rn()], { max: 3 + rn() * 3, r: 0.6 + cr * 0.25, col: o.sea ? STEAMC : SMOKE, a: 0.3, drag: 0.6, grow: 0.6 });
      const big = cr / Math.max(o.L / 2 / sc, 1e-6); if (up > 0.6) hud += svgLabel([0, 0, pz + cr * 1.4], "Gertie" + (big >= 1.5 ? ", drawn " + (big < 10 ? big.toFixed(1) : Math.round(big)) + "× her size" : ""), "aim", 18);
    }
  }
  // a ruler along one edge and a height stick at one corner, so the block means something
  const bar = nice(34 * sc), bu = bar / sc; hud += svgLine([-BW + 4, -BW, 0.4], [-BW + 4 + bu, -BW, 0.4], "bar") + svgText([-BW + 4 + bu / 2, -BW - 5, 0.4], fmtDist(bar), "scale");
  const step = nice(24 * sc), top = Math.min(92, Math.floor((90 * sc) / step) * step / sc); hud += svgLine([-BW, BW, 0], [-BW, BW, top], "bar"); for (let h = step; h / sc <= 92; h += step) hud += svgLine([-BW, BW, h / sc], [-BW + 2.5, BW, h / sc], "bar") + svgText([-BW - 4, BW, h / sc - 1], fmtDist(h), "scale", "end");
  return hud;
}
function tick(tm) {
  const dt = Math.min(0.05, Math.max(0.001, (tm - last) / 1000)); last = tm; now += dt; const dtw = dt * PACES[paceIx]; nowP += dtw;
  if (swapTo && now >= swapAt) { if (swapTo === "local" && scene === "globe") gView = [E.goal.az, E.goal.el]; const v = swapTo === "local" ? [-36, 20] : swapTo === "coast" ? [62, 17] : gView || [E.goal.az, E.goal.el]; scene = swapTo; swapTo = null; E.goal.az = E.view.az = v[0]; E.goal.el = E.view.el = v[1]; E.goal.zoom = scene === "globe" ? 1.02 : 1.08; E.view.zoom = E.goal.zoom; parts = []; if (swapFn) swapFn(); swapFn = null; if (veil) veil.style.opacity = "0"; }
  // tests can run the physics without drawing (sprites draw straight away, so they are held back too)
  if (!E.spriteOn) E.spriteOn = E.sprite; E.sprite = TS.noRender ? () => {} : E.spriteOn;
  advance(dtw); spin += dtw;
  ZOFF = scene === "globe" ? 16 : 0; if (E.globe) E.globe.c = [0, 0, ZOFF]; const objs = [], hud = scene === "globe" ? drawGlobe(dtw, objs) : scene === "coast" ? drawCoast(dtw, objs) : drawLocal(dtw, objs);
  if (ZOFF) for (const ob of objs) { if (ob.cache) { ob.m = ob.m ? ob.m.slice() : [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; ob.m[11] += ZOFF; } else ob.xf = (v) => [v[0], v[1], v[2] + ZOFF]; }
  fxStep(dtw);
  tourTick(dt);
  if (!TS.noRender) { const svg = E.render(objs); sceneG.innerHTML = svg + hud; }
  const R = run; let rd;
  if (!R) rd = fmtLen(cfg.L) + " of " + (cfg.stuff === 3 ? "Gertie" : D.STUFF[cfg.stuff].name.toLowerCase()) + " · " + fmtV(cfg.v) + " · " + cfg.ang + "°";
  else { const ts = R.phase === "shore" && R.C ? "at the shore, +" + fmtTime(R.C.tc) : R.phase === "approach" ? "inbound" : R.t < 0 ? "T−" + fmtTime(-R.t) : "T+" + fmtTime(R.t); rd = ts + (R.phase !== "approach" && R.phase !== "done" && simRate * PACES[paceIx] > 0 ? " · ×" + (simRate * PACES[paceIx] < 1 ? (simRate * PACES[paceIx]).toFixed(2) : simRate * PACES[paceIx] < 10 ? (simRate * PACES[paceIx]).toFixed(1) : Math.round(simRate * PACES[paceIx]).toLocaleString("en-AU")) : "") + (scene === "local" ? " · block " + fmtDist(R.Wm) + " wide" : scene === "coast" && R.C ? " · shore, block " + fmtDist(R.C.p.W) + " wide" : ""); }
  if (readout.textContent !== rd) readout.textContent = rd; storyTick();
  requestAnimationFrame(tick);
}

