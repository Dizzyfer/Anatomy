// ===================== running it =====================
const $ = (id) => document.getElementById(id);
// time: 0 on the dial is automatic (the toy picks a speed for each stretch); anything else is yours
const RATES = [null, 0, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600, 1200];
let rateIx = 0;
const manual = () => RATES[rateIx] !== null, slowK = () => (manual() && RATES[rateIx] < 1 ? RATES[rateIx] : 1);
const rateTxt = () => { if (manual()) { const r = RATES[rateIx]; return r === 0 ? "paused" : "×" + r; } return S && simRate > 1.5 && !S.done ? "×" + Math.round(simRate) : ""; };
let axGoal = 0, yLean = 0, idle = null, roll = 0, dmgRev = 0, lastAssess = -1, lightsOn = true, fallen = [false, false, false, false], last = performance.now(), hold = false;
function fresh() {      // back to steaming along with nothing in the way
  S = null; running = false; verdict = ""; simRate = 1; fallen = [false, false, false, false]; lightsOn = true; dmgRev++;
  for (const c of COMP) { c.V = 0; c.holes = []; c.w = -1e9; } for (const k of BULK) k.gone = false;
  idle = { body: makeBody(0, NS), sp: makeShipPlan(cfg.kn), dm: null }; idle.sp.X = frame[0]; idle.sp.Y = frame[1];
  setWaves(seaHs(cfg.sea)); fxReset(); storyQ = []; labels = []; say(D.TEXT.idle);
}
function go(spawn) {      // spawn: drop the berg right in front of her instead of where a lookout would first see it
  const was = !S && idle ? idle.body : null; if (S) fresh();
  S = newSim({ ...cfg, spawn: !!spawn }); S.sp.X = frame[0]; S.sp.Y = frame[1]; S.bg.X += frame[0]; S.bg.Y += frame[1]; if (was) { S.bodies[0].zc = was.zc; S.bodies[0].th = was.th; }
  running = true; idle = null; setWaves(S.hs); verdict = "";
  tell(fill(spawn ? D.TEXT.spawn : cfg.helm ? D.TEXT.sightHelm : D.TEXT.sightRam, { D: Math.round(S.sight), K: cfg.kn, T: Math.round(S.sight / (cfg.kn * D.KN)), H: cfg.helm ? "Helm hard over, for what it is worth." : "Holding course." }), true);
}
const stepSize = (S, budget) => { const sp = S.sp; if (S.phase === "hit" || (S.phase === "run" && Math.hypot(S.bg.X - sp.X, S.bg.Y - sp.Y) < S.bg.rmax + LOA * 0.62 + 5)) return 1 / 240; if (S.phase === "run") return 1 / 30; return budget >= 0.25 ? 0.25 : budget >= 0.05 ? 0.05 : 1 / 60; };
function advance(dt) {
  if (!S || hold) return;
  const sp = S.sp, b0 = S.bodies[0]; let rate = 1;
  const etaF = (xb, b) => etaW(sp.X + (b.X + (b.xcg - xb) * Math.cos(b.th)) * Math.cos(sp.psi), sp.Y + (b.X + (b.xcg - xb)) * Math.sin(sp.psi), seaT);
  const dk = dt * slowK();
  if (S.done) {      // the story is over, but the sea is not
    if (S.phase === "miss" && dk > 0) { sp.helm = 0; steer(sp, dk, S.t); sp.r += (-0.03 * sp.psi - sp.r) * Math.min(1, dk * 0.4); planStep(sp, S.bg, dk); S.t += dk; bodyStep(b0, Math.min(dk, 0.05), (xb) => etaF(xb, b0), false); }
    if (S.phase === "float" && dk > 0) { bodyStep(b0, Math.min(dk, 0.05), (xb) => etaF(xb, b0), false); }
    return;
  }
  if (S.phase === "run" && dk > 0) bodyStep(b0, Math.min(dk, 0.05), (xb) => etaF(xb, b0), false);
  if (S.phase === "run") { const gap = Math.hypot(S.bg.X - sp.X, S.bg.Y - sp.Y) - S.bg.rmax - b0.xcg, eta = gap / Math.max(1, sp.u); rate = clamp(eta / 8, 1, 12); if (S.t > S.sight / Math.max(1, sp.u0) + 4) rate = Math.max(rate, 3.5); }      // a long swing clear of it is not worth watching in real time
  else if (S.phase === "flood") { let om = 1e-9, vz = 1e-9; for (const b of S.bodies) if (!b.sunk) { om = Math.max(om, Math.abs(b.om)); vz = Math.max(vz, Math.abs(b.vz)); } rate = clamp(Math.min(0.02 / om, 1.6 / vz), 1, 900); if (S.tBreak > 0) rate = S.t - S.tBreak < 25 ? Math.min(rate, 3) : clamp(rate, 9, 40); }
  else if (S.phase === "plunge") rate = 1.6;
  if (S.slowUntil && now < S.slowUntil) rate = Math.min(rate, 30);
  if (S.phase === "flood" && S.slowBerg && now < S.slowBerg) rate = Math.min(rate, 5);      // let the berg slide astern at a speed you can watch
  if (manual()) simRate = RATES[rateIx]; else simRate += (rate - simRate) * Math.min(1, dt * (rate < simRate ? 6 : 1.2));
  S.realtime = simRate < 4;
  S.acc += dt * simRate; const eta = etaF;
  let n = 0, ne = S.events.length; while (n++ < 700 && !S.done) { const h = stepSize(S, dt * simRate); if (S.acc < h) break; simTick(S, h, eta); S.acc -= h; }
  if (S.acc > Math.max(2, dt * simRate * 1.5)) S.acc = Math.max(2, dt * simRate * 1.5);      // if the sums can't keep up with the dial, don't let the backlog build
  for (let i = ne; i < S.events.length; i++) onEvent(S.events[i]);
  if (S.tHit >= 0 && S.assessT !== lastAssess) { lastAssess = S.assessT; dmgRev++; }
}
function onEvent(e) { if (e.name === "assess") S.slowBerg = now + 4.5; fxEvent(e); }
// ---- the picture ----
function shipObjects(sim, out) {
  const sp = sim.sp, dm = sim.dm, crush = dm ? dm.crush : 0, xr = E.xrayOn;
  E.water.holes = [];
  for (const b of sim.bodies) {
    const xa = b.s0 * DXS, xb2 = b.s1 * DXS, lift = (!S || S.tHit < 0) ? Math.min(44, Math.max(0, sp.u / D.KN - 26)) : 0; b.th -= lift * 0.0022; b.zc += lift * 0.035; const m = bodyMatrix(b, sp, roll * (b.piece ? 0.4 : 1)); b.th += lift * 0.0022; b.zc -= lift * 0.035;      // past anything her engines could do she starts to plane. Don't ask.
    b.mat = m;
    out.push({ cache: "hull" + b.s0 + "_" + b.s1, rev: dmgRev * 4 + (lightsOn ? 1 : 0) + fallen.reduce((a, f, i) => a + (f ? 8 << i : 0), 0) * 1000, m, parts: () => [hullLoft(xa, xb2, dm, crush, b.s0 > 0, b.s1 < NS, true, E.xrayOn), ...topsides(Math.max(xa, crush > 3 ? crush + 1 : 0), xb2, lightsOn, fallen), ...sternGear(xa, xb2), ...innards(Math.max(xa, crush > 3 ? crush : 0), xb2)] });
    if (xr && !b.sunk) { const c = applyM(m, [-(xa + xb2) * 0.5 * U, 0, TD * U]); E.water.holes.push({ x: c[0], y: c[1], L: (xb2 - xa) * 0.5 * U * Math.cos(b.th), B: BH2 * U * 0.97, a: Math.atan2(m[3], m[0]) }); }
    if (xr) for (const c of b.comps) if (c.V > 1) out.push({ parts: [floodBox(b, c, m)] });
  }
}
// the water inside one compartment: level with the world, whatever the ship is doing
function floodBox(b, c, m) {
  const x0 = Math.max(c.x0, b.s0 * DXS) + 0.3, x1 = Math.min(c.x1, b.s1 * DXS) - 0.3, cs = Math.max(0.12, Math.cos(b.th)), P = [];
  for (const x of [x0, x1]) { const k = keelH(x), top = Math.min(deckH(x), Math.max(k + 0.05, (c.w - keelZ(b, x)) / cs)), bw = halfB(x, Math.max(k + 1, top * 0.6)) * 0.94; P.push([applyM(m, [-x * U, -bw * U, k * U]), applyM(m, [-x * U, bw * U, k * U]), applyM(m, [-x * U, bw * U, top * U]), applyM(m, [-x * U, -bw * U, top * U])]); }
  const [A, B] = P, q = (a, b2, c2, d) => [[a, b2, c2], [a, c2, d]];
  return tris([...q(A[0], A[1], A[2], A[3]), ...q(B[0], B[1], B[2], B[3]), ...q(A[0], B[0], B[3], A[3]), ...q(A[1], B[1], B[2], A[2]), ...q(A[3], A[2], B[2], B[3])], lightTheme ? "#2f8fd0" : "#3aa0e8", { mat: "water", opacity: 0.55, flat: true });
}
function drawFrame(dt) {
  const sim = S || idle, sp = sim.sp, b0 = sim.bodies ? sim.bodies[0] : sim.body;
  if (!S && dt > 0) { sp.u += (cfg.kn * D.KN - sp.u) * Math.min(1, dt); sp.X += sp.u * dt; bodyStep(idle.body, Math.min(dt, 0.05), (xb) => etaW(sp.X + (idle.body.xcg - xb), sp.Y, seaT), false); idle.bodies = [idle.body]; }
  // keep the ice in the picture: lean the view towards it while it is about
  let lean = 0; if (S && !S.bg.gone && (S.phase === "run" || S.phase === "hit" || S.phase === "miss") && Math.abs(S.bg.X - sp.X) < 330) { const edge = (sp.Y - S.bg.Y) * U + Math.sign(S.bg.Y - sp.Y) * S.bg.rmax * U * 0.5; lean = clamp(edge - (edge < 0 ? TK.y0 + 16 : TK.y1 - 16), -17, 17) * (edge < TK.y0 + 16 || edge > TK.y1 - 16 ? 1 : 0); }
  yLean += (lean - yLean) * Math.min(1, dt * 0.9);
  frame[0] = sp.X; frame[1] = sp.Y - yLean / U; axGoal = S && S.tHit >= 0 && S.phase !== "hit" ? (S.dm.crush > 8 && !S.cfg.helm ? 20 : 4) : D.TANK.ax0; TK.ax += (axGoal - TK.ax) * Math.min(1, dt * 0.5);
  const hs = S ? S.hs : seaHs(cfg.sea), wl = etaW(sp.X, sp.Y - 20, seaT) - etaW(sp.X, sp.Y + 20, seaT), heel = S && S.phase === "run" ? clamp(sp.r * sp.u * 0.55, -0.42, 0.42) : 0;      // she leans out of the turn
  roll += ((-wl * 0.02 + heel + (S ? listOf(S) : 0)) - roll) * Math.min(1, dt * 2);
  waterUniforms();
  const objs = [{ parts: seabed() }];
  if (S && !S.bg.gone) objs.push({ parts: bergParts(S.bg, [0, 0]) });
  shipObjects(sim, objs);
  fxDraw(dt, sim, objs);
  const svg = E.render(objs);
  sceneG.innerHTML = svg + hud(sim);
  drawTray(sim); readOut(sim);
}
const listOf = (S) => { if (S.tHit < 0 || !S.cfg.helm) return 0; const t = S.t - S.tHit; return 0.06 * Math.exp(-t / 2400) * Math.min(1, t / 30) * Math.min(1, (S.area || 1) / 1); };      // the starboard side fills first, so she leans that way for a while
function tick(t) {
  const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); last = t; now += dt; const dv = dt * slowK(); seaT += dv;      // slow motion and pause take the sea and the spray with them
  advance(dt); drawFrame(dv);
  requestAnimationFrame(tick);
}
