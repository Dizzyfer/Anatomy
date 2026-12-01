// ===================== spray, smoke, wreckage, one cow, the tray diagram, the words =====================
let parts = [], debris = [], shakeA = 0, foamCv = null, foamCx = null, lastFrame = [0, 0], crushSeen = 0, cow = null, funnelBits = [], lightsT = 0, steamT = 0, story = { key: "", t: 0 };
const FW = 256, FH = 110;
function fxReset() {
  parts = []; debris = []; funnelBits = []; shakeA = 0; crushSeen = 0; lastFrame = [frame[0], frame[1]]; lastAx = TK.ax; cow = { mode: "aboard", p: [0, 0, 0], v: [0, 0, 0], floe: 0, face: 0 };
  if (!foamCv) { foamCv = document.createElement("canvas"); foamCv.width = FW; foamCv.height = FH; foamCx = foamCv.getContext("2d"); E.water.foam = foamCv; E.water.foamRev = 0; }
  foamCx.fillStyle = "#000"; foamCx.fillRect(0, 0, FW, FH);
}
let fdt = 0.033, lastAx = 0;
const foamAt = (x, y, r, a) => foamHit(x, y, r, a * fdt * 3.2);      // steady sources: a is how hard it foams, not how much per frame
const foamHit = (x, y, r, a) => { const px = ((x - TK.x0) / (TK.x1 - TK.x0)) * FW, py = ((y - TK.y0) / (TK.y1 - TK.y0)) * FH, rr = (r / (TK.x1 - TK.x0)) * FW; if (px < -rr || px > FW + rr || py < -rr || py > FH + rr) return; const g = foamCx.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, "rgba(255,255,255," + Math.min(1, a).toFixed(3) + ")"); g.addColorStop(1, "rgba(255,255,255,0)"); foamCx.fillStyle = g; foamCx.fillRect(px - rr, py - rr, rr * 2, rr * 2); };
const puff = (p, v, o) => { if (parts.length < 900) parts.push({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], life: 0, max: o.max || 1.5, r: o.r || 1, gr: o.gr ?? 0, drag: o.drag ?? 1, col: o.col || "#ffffff", a: o.a ?? 0.8, add: !!o.add, kind: o.kind || 0, grow: o.grow || 0, wet: !!o.wet }); };
const chunk = (p, v, size, col, o) => { if (debris.length < 170) debris.push({ p: [p[0], p[1], p[2]], v: [v[0], v[1], v[2]], s: size, col, rot: [rn() * 6, rn() * 6], w: [(rn() - 0.5) * 5, (rn() - 0.5) * 5], rho: o.rho, mat: o.mat || "satin", life: 0, max: o.max || 60, rest: false, lump: o.lump ? lumpParts(Math.floor(rn() * 999), size[0]) : null }); if (o.lump) { const q = debris[debris.length - 1]; q.w = [(rn() - 0.5) * 0.8, (rn() - 0.5) * 0.7]; q.rot[1] = (rn() - 0.5) * 0.6; } };
const burst = (p, n, sp2, o) => { for (let i = 0; i < n; i++) { const a = rn() * 6.283, e = rn() * 1.3, s = sp2 * (0.3 + rn() * 0.9); puff([p[0] + (rn() - 0.5) * (o.spread || 2), p[1] + (rn() - 0.5) * (o.spread || 2), p[2] + rn() * 1.5], [Math.cos(a) * Math.cos(e) * s + (o.vx || 0), Math.sin(a) * Math.cos(e) * s, Math.sin(e) * s * (o.up || 1)], { max: (o.max || 1.6) * (0.6 + rn() * 0.8), r: (o.r || 1) * (0.6 + rn() * 0.9), gr: o.gr ?? -18, drag: o.drag ?? 0.6, col: o.col, a: o.a, grow: o.grow, wet: o.wet }); } };
const SPRAY = lightTheme ? "#ffffff" : "#dcecff", SMOKE = lightTheme ? "#3b3b3f" : "#6b6f78", STEAM = lightTheme ? "#ffffff" : "#c9d3de";
function fxEvent(e) {
  if (!S) return; const sp = S.sp, bg = S.bg;
  if (e.name === "hit") { shakeA = Math.min(14, 2 + sp.u * 0.5 * (S.cfg.helm ? 0.3 : 1)); }
  if (e.name === "bergbreak") { const c = toStage(bg.X, bg.Y, 0), n = Math.min(60, 10 + bg.len * 0.5); for (let i = 0; i < n; i++) { const a = rn() * 6.283, r = rn() * bg.len * 0.4 * U; chunk([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, (rn() - 0.3) * bg.hgt * U * 0.6], [Math.cos(a) * (2 + rn() * 7) + sp.u * U * 0.5, Math.sin(a) * (2 + rn() * 7), 3 + rn() * 9], [0.5 + rn() * bg.len * 0.07, 0.5 + rn() * bg.len * 0.06, 0.4 + rn() * bg.hgt * 0.12], rn() > 0.5 ? "#eaf4fb" : "#cfe6f3", { rho: 0.9, max: 200 }); } const req = Math.cbrt(bg.mass / 900 / 4.19) * U, nl = Math.round(5 + Math.min(9, req * 0.8)); for (let i = 0; i < nl; i++) { const a = rn() * 6.283, r = rn() * bg.len * 0.3 * U, s = req * (0.2 + 0.28 * rn()); chunk([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, -s * 0.3], [Math.cos(a) * (1 + rn() * 3) + sp.u * U * 0.35, Math.sin(a) * (1 + rn() * 3), 1 + rn() * 3], [s, s, s], "#eaf4fb", { rho: 0.9, max: 400, lump: true }); } burst(c, 70, 16, { col: SPRAY, r: 2.2, max: 2.2, spread: bg.len * U * 0.5 }); shakeA = Math.max(shakeA, 6); }
  if (e.name === "break") { lightsOn = false; dmgRev++; const b = S.bodies[0], m = b.mat || bodyMatrix(b, sp, 0), c = applyM(m, [-e.xb * U, 0, 14 * U]); burst(c, 60, 12, { col: SPRAY, r: 2, max: 2 }); for (let i = 0; i < 36; i++) chunk([c[0] + (rn() - 0.5) * 6, c[1] + (rn() - 0.5) * 12, c[2] + (rn() - 0.5) * 8], [(rn() - 0.5) * 10, (rn() - 0.5) * 12, 2 + rn() * 9], [0.6 + rn() * 2.4, 0.5 + rn() * 1.8, 0.12 + rn() * 0.3], rn() > 0.6 ? C_WHT : rn() > 0.5 ? C_RED : C_BLK, { rho: 7.8, mat: "paint", max: 300 }); shakeA = Math.max(shakeA, 8); FUNNELS.forEach((x, i) => { if (Math.abs(x - e.xb) < 28) dropFunnel(i, [(rn() - 0.5) * 3, (rn() > 0.5 ? 1 : -1) * (2 + rn() * 2), 1]); }); }
  if (e.name === "bottom" || e.name === "settle") { const b = S.bodies.find((q) => q.s0 === e.s0) || S.bodies[0], m = b.mat; if (m) for (let i = 0; i < 46; i++) { const x = b.s0 * DXS + rn() * (b.s1 - b.s0) * DXS, c = applyM(m, [-x * U, (rn() - 0.5) * 14, 0]); puff([c[0], c[1], ZF + 0.5], [(rn() - 0.5) * 6, (rn() - 0.5) * 6, 0.6 + rn() * 1.6], { max: 5 + rn() * 5, r: 3 + rn() * 4, drag: 0.5, col: lightTheme ? "#b7a37a" : "#8a7d63", a: 0.5, grow: 1.4, wet: true }); } shakeA = Math.max(shakeA, 5); }
  if (e.name === "under") { lightsOn = false; dmgRev++; }
  storyEvent(e);
}
function dropFunnel(i, v) { if (fallen[i] || !S) return; fallen[i] = true; dmgRev++; const b = S.bodies.find((q) => FUNNELS[i] >= q.s0 * DXS && FUNNELS[i] < q.s1 * DXS) || S.bodies[0], m = b.mat || bodyMatrix(b, S.sp, 0), base = applyM(m, [-FUNNELS[i] * U, 0, (deckH(FUNNELS[i]) + 10.3) * U]); funnelBits.push({ p: base, v, tilt: [0, 0], w: [v[0] * 0.25, v[1] * 0.25], yaw: -S.sp.psi, t: 0 }); burst(base, 10, 5, { col: SMOKE, r: 2, max: 2, gr: 2 }); }
function shiftAll(dx, dy) { for (const q of parts) { q.p[0] -= dx; q.p[1] -= dy; } for (const q of debris) { q.p[0] -= dx; q.p[1] -= dy; } for (const q of funnelBits) { q.p[0] -= dx; q.p[1] -= dy; } if (cow && cow.mode !== "aboard") { cow.p[0] -= dx; cow.p[1] -= dy; } }
const seaAt = (x, y) => etaW((x - TK.ax) / U + frame[0], frame[1] - y / U, seaT) * U;
function fxDraw(dt, sim, objs) {
  const sp = sim.sp, dxs = (frame[0] - lastFrame[0]) * U - (TK.ax - lastAx), dys = -(frame[1] - lastFrame[1]) * U; lastFrame = [frame[0], frame[1]]; lastAx = TK.ax;
  shiftAll(dxs, dys);
  // ---- foam on the water: slide it with the sea, let it fade, stamp new ----
  fdt = dt; const sx = (dxs / (TK.x1 - TK.x0)) * FW, sy = (dys / (TK.y1 - TK.y0)) * FH;
  foamCx.globalCompositeOperation = "copy"; foamCx.drawImage(foamCv, -sx, -sy); foamCx.globalCompositeOperation = "source-over"; foamCx.fillStyle = "rgba(0,0,0," + Math.min(1, dt * 0.45).toFixed(3) + ")"; foamCx.fillRect(0, 0, FW, FH); foamCx.globalCompositeOperation = "lighter";
  const hs = S ? S.hs : seaHs(cfg.sea), kn = sp.u / D.KN, rt = S ? Math.min(1, 4 / Math.max(1, simRate)) : 1;
  for (const b of sim.bodies || []) {
    const m = b.mat; if (!m || b.sunk) continue; const xa = b.s0 * DXS, xb2 = b.s1 * DXS;
    if (kn > 1.5 && !b.piece) { const k = Math.min(1, kn / 24) * rt, hot = Math.min(1.7, Math.max(0, kn - 26) / 24); if (hot > 0 && rt > 0.5) for (let i = 0; i < 4; i++) { const sg = rn() > 0.5 ? 1 : -1, q = applyM(m, [-(6 + rn() * 30) * U, sg * (2 + rn() * 5) * U, TD * U]); puff([q[0], q[1], 0.5], [(rn() - 0.3) * 6, sg * (4 + rn() * 9) * hot, 6 + rn() * 16 * hot], { max: 1.2 + rn(), r: 1.5 + rn() * 2.5 * hot, gr: -16, col: SPRAY, a: 0.75 }); const w = applyM(m, [-(LOA + rn() * 12) * U, (rn() - 0.5) * 8 * U, TD * U]); puff([w[0], w[1], 0.5], [-(4 + rn() * 8) * hot * Math.cos(sp.psi), (rn() - 0.5) * 4, 8 + rn() * 22 * hot], { max: 1.4 + rn(), r: 1.6 + rn() * 2.6 * hot, gr: -15, col: SPRAY, a: 0.8 }); foamAt(w[0], w[1], 9, 1); } for (const sg of [-1, 1]) { const q = applyM(m, [-(4 + rn() * 14) * U, sg * (1.5 + rn() * 3) * U, TD * U]); foamAt(q[0], q[1], 3 + k * 5, 0.25 + 0.5 * k); if (rn() < k * 0.9) puff([q[0], q[1], 0.3], [sp.u * U * 0.15 * Math.cos(sp.psi) + (rn() - 0.5) * 3, sg * (2 + rn() * 4) * k - (rn() - 0.5), 2 + rn() * 5 * k + kn * 0.06], { max: 0.9 + rn() * 0.6, r: 0.8 + k * 1.6 + kn * 0.02, gr: -16, col: SPRAY, a: 0.7 }); }
      for (let i = 0; i < 3; i++) { const q = applyM(m, [-(LOA - 4 + rn() * 10) * U, (rn() - 0.5) * 9 * U, TD * U]); foamAt(q[0], q[1], 4 + k * 4, 0.3 + 0.5 * k); } for (let i = 0; i < 2; i++) { const x = 20 + rn() * 230, sg = rn() > 0.5 ? 1 : -1, q = applyM(m, [-x * U, sg * halfB(x, TD) * U, TD * U]); foamAt(q[0], q[1], 2.5, 0.18 * k); } }
    // where a deck is going under, the sea boils
    if (S && S.tHit >= 0 && (S.phase === "plunge" || b.piece || b.th > 0.05) && rt > 0.2) for (let i = 0; i < 5; i++) { const x = xa + rn() * (xb2 - xa), top = applyM(m, [-x * U, (rn() - 0.5) * 2 * halfB(x, 18) * U, (deckH(x) + 2) * U]), sea = seaAt(top[0], top[1]); if (top[2] < sea + 1.2 && top[2] > sea - 9) { foamAt(top[0], top[1], 5, 0.5 * rt); if (rn() < 0.5 * rt) puff([top[0], top[1], sea + 0.2], [(rn() - 0.5) * 3, (rn() - 0.5) * 3, 2 + rn() * 5], { max: 0.8 + rn(), r: 1 + rn() * 1.6, gr: -14, col: SPRAY, a: 0.7 }); if (rn() < 0.6) puff([top[0], top[1], top[2]], [(rn() - 0.5), (rn() - 0.5), 3 + rn() * 3], { max: 2 + rn() * 2, r: 0.5 + rn() * 0.8, gr: 0, drag: 0.2, col: "#bfe4ff", a: 0.5, wet: true }); } }
  }
  if (S && !S.bg.gone) { const bg = S.bg, c = toStage(bg.X, bg.Y, 0); if (hs > 0.6 || kn > 2) for (let i = 0; i < 3; i++) { const k = Math.floor(rn() * NK), r = (bg.R[k] + 1) * U; foamAt(c[0] + r * (bg.cs[k] * Math.cos(bg.psi) - bg.sn[k] * Math.sin(bg.psi)), c[1] - r * (bg.cs[k] * Math.sin(bg.psi) + bg.sn[k] * Math.cos(bg.psi)), 3 + hs, 0.1 + hs * 0.06); } }
  // slabs of ice letting go: lumps in the water where each came away
  if (S && !S.bg.gone) { const bg = S.bg; bg.slabSeen = bg.slabSeen || 0; while (bg.slabSeen < bg.slabs.length) { const sl = bg.slabs[bg.slabSeen++], a = (sl.k / NK) * 6.283, R = Math.max(1, bg.R[sl.k] - bg.cal[sl.k] * 0.5), lx = R * Math.cos(a), ly = R * Math.sin(a), cb = Math.cos(bg.psi), sb = Math.sin(bg.psi), c = toStage(bg.X + lx * cb - ly * sb, bg.Y + lx * sb + ly * cb, 0), n = Math.max(1, Math.min(4, Math.round(sl.V / 500))), rl = Math.min(12, Math.max(1.2, Math.cbrt(sl.V / n / 2.1))) * U, ox = c[0] - toStage(bg.X, bg.Y, 0)[0], oy = c[1] - toStage(bg.X, bg.Y, 0)[1], ol = Math.hypot(ox, oy) || 1;
      if (debris.length < 150) for (let i = 0; i < n; i++) chunk([c[0] + (rn() - 0.5) * 3, c[1] + (rn() - 0.5) * 3, 0.5 + rn() * Math.min(8, bg.hgt * U * 0.5)], [(ox / ol) * (1 + rn() * 3) + (rn() - 0.5) * 2, (oy / ol) * (1 + rn() * 3) + (rn() - 0.5) * 2, rn() * 2], [rl * (0.7 + 0.5 * rn()), rl, rl], "#eaf4fb", { rho: 0.9, max: 400, lump: true });
      burst([c[0], c[1], 1], 8 + n * 5, 7 + rl, { col: SPRAY, r: 1 + rl * 0.5, max: 1.6, spread: 3 + rl }); foamHit(c[0], c[1], 5 + rl * 3, 0.8); shakeA = Math.max(shakeA, Math.min(5, 1 + rl)); } }
  // ---- the hit itself: ice and steel in the air while the two are grinding ----
  if (S && S.phase === "hit" && S.bg.F > 0) { const bg = S.bg, c = toStage(bg.cx, bg.cy, 0), pw = Math.min(1, bg.work / 3e8), n = Math.ceil(pw * 14 * Math.min(1, dt * 30)); foamAt(c[0], c[1], 5 + pw * 10, 0.6);
    for (let i = 0; i < n + 1; i++) puff([c[0] + (rn() - 0.5) * 4, c[1] + (rn() - 0.5) * 4, rn() * 6 * pw], [(rn() - 0.5) * 16 * pw + sp.u * U * 0.3 * Math.cos(sp.psi), (rn() - 0.5) * 16 * pw, 3 + rn() * 22 * pw], { max: 1 + rn() * 1.4, r: 0.8 + rn() * 2.4 * (0.4 + pw), gr: -18, col: SPRAY, a: 0.8 });
    const big = Math.min(1, bg.hgt / 40); for (let i = 0; i < 1 + Math.floor(pw * 3 * big); i++) if (rn() < 0.25 + pw * 0.75) chunk([c[0] + (rn() - 0.5) * 4, c[1] + (rn() - 0.5) * 4, 1 + rn() * 5], [(rn() - 0.5) * 14 * (0.3 + pw) + sp.u * U * 0.4 * Math.cos(sp.psi), (rn() - 0.5) * 14 * (0.3 + pw), 4 + rn() * 14 * (0.3 + pw)], [0.4 + rn() * (1 + pw * 3 + big * 4), 0.4 + rn() * (1 + pw * 2.5 + big * 3), 0.3 + rn() * (0.8 + pw * 2 + big * 2)], rn() > 0.4 ? "#eaf4fb" : "#cfe6f3", { rho: 0.9, max: 240 });
    // a tall berg sheds its face onto whatever is underneath it
    if (bg.hgt > 15 && pw > 0.35 && rn() < dt * 5 * pw) { const b = S.bodies[0], q = b.mat ? applyM(b.mat, [-(S.dm.crush + 6 + rn() * 34) * U, (rn() - 0.5) * 20 * U, 0]) : c; chunk([q[0], q[1], (10 + rn() * bg.hgt * 0.7) * U * 2 * 0.5 + 12], [(rn() - 0.5) * 2, (rn() - 0.5) * 2, -2], [3 + rn() * 7 * big, 2.5 + rn() * 6 * big, 2 + rn() * 4 * big], "#f1f8fc", { rho: 0.9, max: 300 }); }
    shakeA = Math.max(shakeA, Math.min(10, sp.g * 22)); }
  if (S && S.dm.crush > crushSeen + 1.5) { const b = S.bodies[0], m = b.mat; crushSeen = S.dm.crush; if (m) { const c = applyM(m, [-S.dm.crush * U, 0, 12 * U]); for (let i = 0; i < 5; i++) chunk([c[0] + (rn() - 0.5) * 5, c[1] + (rn() - 0.5) * 12, c[2] + (rn() - 0.5) * 8], [sp.u * U * 0.5 + (rn() - 0.3) * 8, (rn() - 0.5) * 16, 3 + rn() * 12], [0.8 + rn() * 2.6, 0.6 + rn() * 2, 0.12 + rn() * 0.25], rn() > 0.55 ? C_BLK : rn() > 0.4 ? C_RED : C_WHT, { rho: 7.8, mat: "paint", max: 400 }); } }
  if (S && sp.g > PH.BOILER_G && !S.boilersLoose) { S.boilersLoose = true; S.boilerSlide = 0; dmgRev++; FUNNELS.forEach((x, i) => dropFunnel(i, [6 + rn() * 5, (rn() - 0.5) * 5, 2])); storyEvent({ name: "boilers" }); }
  if (S && S.boilersLoose && S.boilerSlide < 6) { S.boilerSlide += dt * 5; if (S.boilerSlide >= 6) dmgRev++; }
  // funnels go when the sea reaches their feet
  if (S && S.tHit >= 0) FUNNELS.forEach((x, i) => { if (fallen[i]) return; const b = S.bodies.find((q) => x >= q.s0 * DXS && x < q.s1 * DXS); if (!b || !b.mat) return; const base = applyM(b.mat, [-x * U, 0, (deckH(x) + 8) * U]); if (base[2] < seaAt(base[0], base[1]) + 0.5 && !b.down) dropFunnel(i, [1 + rn() * 2, (rn() > 0.5 ? 1 : -1) * (1.5 + rn() * 2), 0.5]); });
  // ---- smoke while she is steaming, steam blowing off once she has stopped ----
  const steaming = !S || S.tHit < 0, venting = S && S.tHit >= 0 && S.t - S.tHit < 1500 && !S.bodies[0].sunk && S.bodies.length === 1;
  if ((steaming || venting) && rt > 0.15) for (let i = 0; i < 3; i++) if (!fallen[i] && rn() < (steaming ? 0.5 : 0.35)) { const b = sim.bodies[0], m = b.mat; if (!m) break; const q = applyM(m, [-(FUNNELS[i] + 4.2) * U, 0, SH.FUN * U]); puff(q, [-sp.u * U * 0.85 * Math.cos(sp.psi) + (rn() - 0.5), sp.u * U * 0.85 * Math.sin(sp.psi) + (rn() - 0.5), 2.2 + rn() * 1.5], { max: 3 + rn() * 2.5, r: 1.2 + rn(), gr: 0.6, drag: 0.25, col: steaming ? SMOKE : STEAM, a: steaming ? 0.45 : 0.28, grow: steaming ? 1.4 : 1 }); }
  // ---- move and draw the bits ----
  for (const q of parts) { q.life += dt; const k = Math.exp(-q.drag * dt); q.v[0] *= k; q.v[1] *= k; q.v[2] = q.v[2] * k + q.gr * dt; q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; q.r += q.grow * dt; if (!q.wet && q.gr < 0 && q.p[2] < seaAt(q.p[0], q.p[1]) && q.v[2] < 0) { foamHit(q.p[0], q.p[1], 1.5 + q.r, 0.25); q.life = q.max; } if (q.wet && q.p[2] > seaAt(q.p[0], q.p[1])) q.life = q.max; }
  parts = parts.filter((q) => q.life < q.max && inTank(q.p, -6));
  for (const q of parts) { const t = q.life / q.max; E.sprite(q.p, q.r, q.col, q.a * Math.min(1, t * 8) * (1 - t), q.add, q.kind); }
  for (const q of debris) {
    q.life += dt; if (q.rest) continue; const sea = seaAt(q.p[0], q.p[1]), under = q.p[2] < sea;
    if (under) { const up = (1 / q.rho - 1) * 9.8 * U * 2; q.v[2] += up * dt; const k = Math.exp(-(q.rho < 1 ? 2.2 : 1.1) * dt); q.v[0] *= k; q.v[1] *= k; q.v[2] *= k; if (q.rho < 1 && q.p[2] > sea - 0.4) { q.v[2] *= 0.8; q.w[0] *= 0.96; q.w[1] *= 0.96; } if (!q.wetted) { q.wetted = true; foamHit(q.p[0], q.p[1], 3 + q.s[0], 0.6); burst([q.p[0], q.p[1], sea], 4, 5, { col: SPRAY, r: 0.9, max: 0.9 }); } if (q.rho > 1) { q.v[0] += Math.sin(q.life * 2 + q.rot[0]) * 0.6 * dt; q.w[0] = Math.sin(q.life * 1.3) * 1.2; } }
    else q.v[2] -= 9.8 * U * 2.2 * dt;
    q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; q.rot[0] += q.w[0] * dt; q.rot[1] += q.w[1] * dt;
    if (q.p[2] < ZF + q.s[2] * 0.5) { q.p[2] = ZF + q.s[2] * 0.5; q.rest = true; q.rot[1] = 0; }
  }
  debris = debris.filter((q) => q.life < q.max && inTank(q.p, -3));
  for (const q of debris) { const c0 = Math.cos(q.rot[0]), s0 = Math.sin(q.rot[0]), c1 = Math.cos(q.rot[1]), s1 = Math.sin(q.rot[1]), p = q.p; objs.push({ xf: (v) => { const x = v[0] * c0 - v[1] * s0, y = v[0] * s0 + v[1] * c0, z = v[2]; return [p[0] + x, p[1] + y * c1 - z * s1, p[2] + y * s1 + z * c1]; }, parts: q.lump || [box(-q.s[0] / 2, q.s[0] / 2, -q.s[1] / 2, q.s[1] / 2, -q.s[2] / 2, q.s[2] / 2, q.col, { mat: q.mat, bevel: 0 })] }); }
  for (const f of funnelBits) {
    f.t += dt; const sea = seaAt(f.p[0], f.p[1]); f.tilt[0] += f.w[0] * dt; f.tilt[1] += f.w[1] * dt; f.w[0] += Math.sign(f.w[0] || 1) * dt * 1.2 * (Math.abs(f.tilt[0]) < 1.5 ? 1 : 0); f.w[1] += Math.sign(f.w[1] || 1) * dt * 1.2 * (Math.abs(f.tilt[1]) < 1.5 ? 1 : 0);
    if (Math.abs(f.tilt[0]) > 1.55) { f.tilt[0] = 1.55 * Math.sign(f.tilt[0]); f.w[0] = 0; } if (Math.abs(f.tilt[1]) > 1.55) { f.tilt[1] = 1.55 * Math.sign(f.tilt[1]); f.w[1] = 0; }
    if (f.p[2] > sea - 1) f.v[2] -= 9.8 * U * 1.6 * dt; else { f.v[2] += (-1.6 - f.v[2]) * Math.min(1, dt * 2); f.v[0] *= 1 - Math.min(1, dt * 1.5); f.v[1] *= 1 - Math.min(1, dt * 1.5); if (!f.wet) { f.wet = true; foamHit(f.p[0], f.p[1], 12, 0.9); burst([f.p[0], f.p[1], sea], 26, 9, { col: SPRAY, r: 1.8, max: 1.6 }); } }
    f.p[0] += f.v[0] * dt; f.p[1] += f.v[1] * dt; f.p[2] = Math.max(ZF + 1.6, f.p[2] + f.v[2] * dt);
    const cy = Math.cos(f.yaw), sy2 = Math.sin(f.yaw), a = f.tilt[0], bb = f.tilt[1], ca = Math.cos(a), sa = Math.sin(a), cb2 = Math.cos(bb), sb2 = Math.sin(bb), p = f.p, z0 = (deckH(100) + 10.36) * U;
    objs.push({ xf: (v) => { let x = v[0], y = v[1], z = v[2] - z0; const x1 = x * ca + z * sa, z1 = -x * sa + z * ca, y1 = y * cb2 - z1 * sb2, z2 = y * sb2 + z1 * cb2; return [p[0] + x1 * cy - y1 * sy2, p[1] + x1 * sy2 + y1 * cy, p[2] + z2]; }, parts: funnelParts(100, true) });
  }
  funnelBits = funnelBits.filter((f) => inTank(f.p, -8));
  drawCow(dt, sim, objs);
  if (shakeA > 0.2) { setShake((rn() - 0.5) * shakeA, (rn() - 0.5) * shakeA); shakeA *= Math.exp(-dt * 5); } else if (shakeA) { shakeA = 0; setShake(0, 0); }
  E.water.foamRev++;
}
// ---- the cow. About four times life size so you can see her. She always comes through it. ----
const COW_S = 1.5;
function cowParts() {
  const o = [], B = (x0, x1, y0, y1, z0, z1, c, m) => o.push(box(x0, x1, y0, y1, z0, z1, c, { mat: m || "matte", bevel: 0.08 }));
  B(-1.8, 1.5, -0.75, 0.75, 1.3, 2.9, "#f3f1ea"); B(-1.0, -0.1, -0.78, 0.2, 1.9, 2.93, "#1c1c1f"); B(0.5, 1.2, -0.2, 0.78, 1.6, 2.5, "#1c1c1f"); B(-1.82, -1.3, -0.4, 0.5, 2.2, 2.93, "#1c1c1f");
  B(1.4, 2.5, -0.5, 0.5, 2.3, 3.4, "#f3f1ea"); B(2.4, 2.9, -0.38, 0.38, 2.35, 2.95, "#f0b8b0"); B(1.7, 2.2, -0.52, 0.1, 2.9, 3.42, "#1c1c1f");
  for (const y of [-0.6, 0.6]) { o.push(tube([[1.75, y * 0.8, 3.35], [1.85, y * 1.3, 3.9]], [0.12, 0.04], "#e9dfc6", { seg: 5 })); B(1.55, 1.85, y - 0.28 * Math.sign(y) - 0.14, y - 0.28 * Math.sign(y) + 0.14, 3.0, 3.3, "#f3f1ea"); }
  for (const [x, y] of [[-1.4, -0.5], [-1.4, 0.5], [1.1, -0.5], [1.1, 0.5]]) B(x - 0.2, x + 0.2, y - 0.2, y + 0.2, 0, 1.35, x < 0 && y < 0 ? "#1c1c1f" : "#f3f1ea");
  B(-0.9, -0.2, -0.35, 0.35, 0.95, 1.32, "#f0b8b0"); o.push(tube([[-1.8, 0, 2.7], [-2.15, 0, 1.9], [-2.1, 0, 1.2]], 0.08, "#f3f1ea", { seg: 5 }));
  return o;
}
function drawCow(dt, sim, objs) {
  if (!cow) return; const sp = sim.sp, b = (sim.bodies || [])[0];
  if (cow.mode === "aboard" && b && b.mat) {
    const xb = 22, zd = (deckH(xb) + 2.78) * U, at = applyM(b.mat, [-xb * U, 0, zd]), sea = seaAt(at[0], at[1]);
    if (S && S.tHit >= 0 && (sp.g > 0.22 || S.dm.crush > 14)) { cow.mode = "fly"; cow.p = at; cow.v = [S.uHit * U * 0.55 * Math.cos(sp.psi), -S.uHit * U * 0.55 * Math.sin(sp.psi) - 4, 7 + S.uHit * U * 0.5]; cow.spin = 0; cow.face = -sp.psi; }
    else if (S && (at[2] < sea + 0.3 || b.sunk)) { cow.mode = "afloat"; cow.p = [at[0], at[1], sea]; cow.v = [0, -3, 0]; cow.face = -sp.psi; cow.floe = 0; }
    else { objs.push({ cache: "cow", rev: 0, m: (() => { const m = b.mat.map((v, i) => (i < 9 ? v * COW_S : v)); const o2 = applyM(b.mat, [-xb * U, 0, zd]); m[9] = o2[0]; m[10] = o2[1]; m[11] = o2[2]; return m; })(), parts: cowParts }); return; }
  }
  if (cow.mode === "fly") { cow.v[2] -= 9.8 * U * 1.5 * dt; for (let i = 0; i < 3; i++) cow.p[i] += cow.v[i] * dt; cow.spin += dt * 5; const sea = seaAt(cow.p[0], cow.p[1]); if (cow.p[2] < sea && cow.v[2] < 0) { cow.mode = "afloat"; cow.floe = 0; cow.v = [cow.v[0] * 0.15, cow.v[1] * 0.15 - 1.5, 0]; foamHit(cow.p[0], cow.p[1], 9, 1); burst([cow.p[0], cow.p[1], sea], 30, 9, { col: SPRAY, r: 1.6, max: 1.5 }); } }
  if (cow.mode === "afloat") { cow.floe = Math.min(1, cow.floe + dt * 0.6); cow.v[0] *= 1 - Math.min(1, dt * 0.6); cow.v[1] += (-0.5 - cow.v[1]) * Math.min(1, dt * 0.5); cow.p[0] += cow.v[0] * dt; cow.p[1] = Math.max(TK.y0 + 8, cow.p[1] + cow.v[1] * dt); cow.p[0] = clamp(cow.p[0], TK.x0 + 8, TK.x1 - 8); cow.p[2] = seaAt(cow.p[0], cow.p[1]); cow.spin = 0; }
  const p = cow.p, cf = Math.cos(cow.face), sf = Math.sin(cow.face), sn2 = Math.sin(cow.spin || 0), cn2 = Math.cos(cow.spin || 0), lift = cow.mode === "afloat" ? 0.45 * cow.floe - 2.6 * (1 - cow.floe) : 0;
  if (cow.mode === "afloat") objs.push({ parts: [prism(roundPoly([[-5.6, -3.4], [4.8, -4.0], [6.0, 1.6], [1.6, 4.3], [-4.8, 3.2]], 0.9, 2).map((q) => [p[0] + q[0], p[1] + q[1]]), "z", p[2] - 1.4 + lift * 0.4, p[2] + lift, "#eaf4fb", { mat: "satin", bevel: 0.2 })] });
  objs.push({ xf: (v) => { const z = (v[2] * cn2 - v[0] * sn2) * COW_S, x = (v[0] * cn2 + v[2] * sn2) * COW_S, y = v[1] * COW_S; return [p[0] + x * cf - y * sf, p[1] + x * sf + y * cf, p[2] + lift + z + (cow.mode === "fly" ? 2 : 0)]; }, parts: cowParts() });
}
// ---- the words ----
let storyQ = [], storyAt = -9, labels = [];
const clockOf = (S) => { const m = Math.floor(23 * 60 + 40 + (S.t - S.tHit) / 60), h = Math.floor(m / 60) % 24, mm = m % 60; return (h < 10 ? "0" : "") + h + ":" + (mm < 10 ? "0" : "") + mm; };
const durOf = (s) => { const m = Math.round(s / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60 < 10 ? "0" : "") + (m % 60) + " min"; };
const fill = (t, o) => { for (const k in o) t = t.split("#" + k).join(o[k]); return t; };
const tell = (t, now2) => { if (now2) { storyQ = []; storyAt = now; say(t); } else storyQ.push(t); };
const isNight = () => cfg.kn === D.NIGHT.kn && cfg.sea === D.NIGHT.sea && cfg.berg === D.NIGHT.berg && cfg.helm === D.NIGHT.helm;
function storyEvent(e) {
  const T = D.TEXT, sp = S.sp;
  if (e.name === "hit") tell(S.cfg.helm ? (S.cfg.kn > 32 ? fill(T.grazeHard, { K: S.cfg.kn }) : T.graze) : T.ram, true);
  if (e.name === "boilers") tell(fill(T.boilers, { B: PH.BOILER_G.toFixed(2) }));
  if (e.name === "bergbreak") tell(fill(T.bergbreak, { M: Math.round(S.bg.mass / 1000).toLocaleString("en-AU") }));
  if (e.name === "assess") { const open = COMP.filter((c) => c.holes.length), names = open.map((c) => c.name.toLowerCase()), n = open.length; if (S.dm.crush > 3) tell(fill(T.crush, { C: S.dm.crush.toFixed(0), F: Math.round(S.dm.crush / D.FT), G: S.peakG.toFixed(2) })); { const bg = S.bg; let g = 0; for (let k = 0; k < NK; k++) g = Math.max(g, bg.cr[0][k], bg.cr[1][k]); const sh = Math.min(0.5, 0.5 * bg.q), tons = (sh * bg.mass) / 1000; if (!bg.gone && (g >= 1 || tons >= 50)) tell(fill(isNight() ? T.iceNight : T.ice, { G: g.toFixed(g < 10 ? 1 : 0), T: (tons < 1000 ? Math.round(tons / 10) * 10 : Math.round(tons / 100) * 100).toLocaleString("en-AU"), P: sh < 0.001 ? "under a tenth of one per cent" : (sh * 100).toFixed(sh < 0.1 ? 1 : 0) + " per cent" })); }
    if (n) tell(fill(n >= 5 ? T.open5 : T.open, { N: names.length > 6 ? names.slice(0, 5).join(", ") + " and " + (names.length - 5) + " more" : names.join(", ").replace(/, ([^,]*)$/, " and $1"), Q: n })); else tell(T.dent); }
  if (e.name === "spill") { const bk = BULK[Math.min(14, e.into - 1 >= 0 && COMP[e.into].spillFrom !== undefined ? COMP[e.into].spillFrom : e.into - 1)], c = COMP[e.into]; if (bk) { tell(fill(c.holes.length ? T.spillLeak : S.nSpill ? T.spill2 : T.spill, { L: bk.letter, N: c.name.toLowerCase(), E: bk.deck })); S.nSpill = (S.nSpill || 0) + 1; S.slowUntil = now + 2.2; const b = S.bodies[0]; if (b.mat) labels.push({ p: [-bk.xb * U, 0, (bk.top + 6) * U], b, text: "over bulkhead " + bk.letter, t: now }); } }
  if (e.name === "break") { const f = FUNNELS.findIndex((x) => x > e.xb), where = f <= 0 ? "ahead of the first funnel" : f < 0 ? "abaft the fourth funnel" : "between funnels " + f + " and " + (f + 1); tell(fill(T.brk, { X: e.xb.toFixed(0), W: f < 0 ? "abaft the fourth funnel" : where }), true); }
  if (e.name === "gone") tell(fill(isNight() ? T.goneNight : T.gone, { C: clockOf(S), H: durOf(S.tSunk - S.tHit) }), true);
  if (e.name === "rest") tell(fill(T.rest, { D: PH.DEPTH }));
  if (e.name === "afloat") { const b = S.bodies[0], n = COMP.filter((c) => c.V > 0.03 * c.cap).length, bow = -(keelZ(b, 2) + TD); tell(fill(n ? T.afloat : T.dry, { Q: n, F: bow.toFixed(1) }), true); tell(T.cow); }
  if (e.name === "miss") { tell(fill(T.miss, { M: (Math.round(Math.max(5, S.dmin - S.bg.rmax * 0.85 - BH2) / 5) * 5).toFixed(0) }), true); }
}
function storyTick() { if (storyQ.length && now - storyAt > 4.2) { storyAt = now; say(storyQ.shift()); } }
function hud(sim) {
  let s = ""; labels = labels.filter((l) => now - l.t < 4.5);
  // a tag on the ice while it is still coming, pinned to the edge of the tank if it has not got there yet: small ice is easy to lose
  if (S && !S.bg.gone && (S.phase === "run" || S.phase === "miss")) { const bg = S.bg, c = toStage(bg.X, bg.Y, 0), out = Math.min(c[0] - TK.x0, TK.x1 - c[0], c[1] - TK.y0, TK.y1 - c[1]) < -0.7 * bg.rmax * U, q = [clamp(c[0], TK.x0 + 3, TK.x1 - 3), clamp(c[1], TK.y0 + 3, TK.y1 - 3), (out ? 2 : bg.hgt * U + 5)], p = iso(q), d = Math.max(0, Math.hypot(bg.X - S.sp.X, bg.Y - S.sp.Y) - bg.rmax * 0.8 - S.bodies[0].xcg);
    s += '<g><path class="lead ice" d="M' + p[0].toFixed(1) + " " + (p[1] - 4).toFixed(1) + "V" + (p[1] - 24).toFixed(1) + '"/><text class="tag ice" x="' + p[0].toFixed(1) + '" y="' + (p[1] - 30).toFixed(1) + '" text-anchor="middle">' + bg.name + (S.phase === "run" ? " " + d.toFixed(0) + " m" : "") + (out ? " (off the edge)" : "") + "</text></g>"; }
  for (const l of labels) { if (!l.b.mat) continue; const p = iso(applyM(l.b.mat, l.p)), a = Math.min(1, (4.5 - (now - l.t)) * 1.5); s += '<g opacity="' + a.toFixed(2) + '"><path class="lead" d="M' + p[0].toFixed(1) + " " + (p[1] + 26).toFixed(1) + "V" + (p[1] + 4).toFixed(1) + '"/><text class="tag" x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '" text-anchor="middle">' + l.text + "</text></g>"; }
  return s;
}
function readOut(sim) {
  const sp = sim.sp; let t;
  if (!S) t = cfg.kn.toFixed(1) + " kn · " + D.SEA.NAME[cfg.sea].toLowerCase() + " · " + D.BERG.NAME[cfg.berg].toLowerCase();
  else if (S.tHit < 0) { const gap = Math.max(0, Math.hypot(S.bg.X - sp.X, S.bg.Y - sp.Y) - S.bg.rmax * 0.8 - S.bodies[0].xcg); t = S.phase === "miss" ? "missed" : "iceberg " + gap.toFixed(0) + " m ahead · " + (sp.u / D.KN).toFixed(1) + " kn"; }
  else { const b = S.bodies[0]; t = clockOf(S) + " · " + durOf(S.t - S.tHit) + " after the hit" + (S.phase === "flood" && !b.piece ? " · bow down " + (b.th * 57.3).toFixed(1) + "°" : S.phase === "float" ? " · afloat" : S.phase === "plunge" || S.phase === "down" ? " · gone" : "") + (rateTxt() ? " · " + rateTxt() : ""); }
  if (readout.textContent !== t) readout.textContent = t; storyTick();
}
// ---- the tray: the ship from the side, sixteen compartments, fifteen walls, and the water finding its way over them ----
function drawTray(sim) {
  const cv = $("tray"); if (!cv) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
  const bodies = sim.bodies || [], b0 = bodies[0], sx = (W - 36) / LOA, maxTh = bodies.reduce((a, b) => Math.max(a, Math.abs(b.th)), 0), kz = lerp(1.25, 1, sstep(0.1, 0.35, maxTh)), y0 = H * 0.62, X0 = makeXcg();
  const P = (b, xb, zl) => { const cs = Math.cos(b.th), sn = Math.sin(b.th), hx = b.X + (b.xcg - xb) * cs + zl * sn, z = b.zc - (b.xcg - xb) * sn + zl * cs; return [W - 18 - (hx + (LOA - X0)) * sx, y0 - z * sx * kz]; };
  const INK = lightTheme ? "#1d2430" : "#dfe7f2", SEAc = lightTheme ? "rgba(40,120,190,0.16)" : "rgba(70,150,230,0.16)", WAT = lightTheme ? "#2a86d6" : "#3fa2f0";
  g.fillStyle = SEAc; g.fillRect(0, y0, W, H - y0); g.strokeStyle = lightTheme ? "rgba(30,100,170,0.6)" : "rgba(120,190,255,0.55)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, y0); g.lineTo(W, y0); g.stroke();
  for (const b of bodies) {
    const xa = b.s0 * DXS, xb2 = b.s1 * DXS, cs = Math.max(0.12, Math.cos(b.th));
    g.beginPath(); for (let x = xa; x <= xb2 + 0.1; x += 3) { const p = P(b, Math.min(x, xb2), keelH(Math.min(x, xb2))); if (x === xa) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } for (let x = xb2; x >= xa - 0.1; x -= 3) { const xx = Math.max(x, xa), p = P(b, xx, deckH(xx) + riseAt(xx)); g.lineTo(p[0], p[1]); } g.closePath(); g.fillStyle = lightTheme ? "#c9ced6" : "#23272e"; g.fill();
    for (const c of b.comps) { if (c.V < 1) continue; const xs = [Math.max(c.x0, xa), c.xm, Math.min(c.x1, xb2)]; g.beginPath(); xs.forEach((x, i) => { const p = P(b, x, keelH(x)); if (!i) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); }); for (let i = 2; i >= 0; i--) { const x = xs[i], zl = Math.min(deckH(x) + riseAt(x), Math.max(keelH(x), (c.w - keelZ(b, x)) / cs)), p = P(b, x, zl); g.lineTo(p[0], p[1]); } g.closePath(); g.fillStyle = WAT; g.globalAlpha = 0.85; g.fill(); g.globalAlpha = 1; }
    g.beginPath(); for (let x = xa; x <= xb2 + 0.1; x += 3) { const p = P(b, Math.min(x, xb2), keelH(Math.min(x, xb2))); if (x === xa) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); } for (let x = xb2; x >= xa - 0.1; x -= 3) { const xx = Math.max(x, xa), p = P(b, xx, deckH(xx) + riseAt(xx)); g.lineTo(p[0], p[1]); } g.closePath(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    for (let x = Math.max(60, xa); x < Math.min(206, xb2); x += 8) { const a = P(b, x, deckH(x) + 2.76), c2 = P(b, Math.min(x + 8, 206, xb2), deckH(x) + 2.76), d = P(b, Math.min(x + 8, 206, xb2), deckH(x) + 8.3), e = P(b, x, deckH(x) + 8.3); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c2[0], c2[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.closePath(); g.fillStyle = lightTheme ? "#eef0f3" : "#4a505a"; g.fill(); }
    FUNNELS.forEach((x, i) => { if (fallen[i] || x < xa || x > xb2) return; const a = P(b, x - 3, deckH(x) + 8.3), c2 = P(b, x + 3, deckH(x) + 8.3), d = P(b, x + 7, SH.FUN), e = P(b, x + 1, SH.FUN); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c2[0], c2[1]); g.lineTo(d[0], d[1]); g.lineTo(e[0], e[1]); g.closePath(); g.fillStyle = "#c9954f"; g.fill(); });
    for (const bk of BULK) { if (bk.gone || bk.xb <= xa + 0.5 || bk.xb >= xb2 - 0.5) continue; const a = P(b, bk.xb, keelH(bk.xb)), c2 = P(b, bk.xb, bk.top); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c2[0], c2[1]); g.strokeStyle = bk.deck === "E" ? "#f0b545" : lightTheme ? "#5d6672" : "#aab4c0"; g.lineWidth = 3; g.stroke(); }
    for (const c of b.comps) {
      if (c.holes.length) { const a = c.holes.reduce((q, h) => q + h.a, 0), p = P(b, c.xm, keelH(c.xm)), r = 4 + Math.min(9, Math.log10(1 + a * 20) * 3.2); g.fillStyle = "#ff5a3c"; g.beginPath(); g.moveTo(p[0], p[1] + 3); g.lineTo(p[0] - r * 0.7, p[1] + 3 + r * 1.4); g.lineTo(p[0] + r * 0.7, p[1] + 3 + r * 1.4); g.closePath(); g.fill(); }
      if (c.spill > 0.3 && c.i > 0) { const bk = BULK[c.i - 1], up = COMP[c.i - 1].w > c.w, bk2 = up ? bk : BULK[c.i]; if (bk2 && !bk2.gone) { const p = P(b, bk2.xb, bk2.top + 2.5), dir = up ? 1 : -1, ph = (now * 2) % 1; g.strokeStyle = "#7fe3ff"; g.lineWidth = 3; g.beginPath(); g.arc(p[0], p[1] + 4, 9, Math.PI, 0); g.stroke(); g.fillStyle = "#7fe3ff"; g.beginPath(); g.moveTo(p[0] + dir * 9 - 5, p[1] + 3); g.lineTo(p[0] + dir * 9 + 5, p[1] + 3); g.lineTo(p[0] + dir * 9, p[1] + 12 + ph * 4); g.closePath(); g.fill(); } }
    }
  }
  g.font = "600 34px ui-monospace, SFMono-Regular, Menlo, monospace"; g.fillStyle = INK; g.textAlign = "left"; g.fillText(S && S.tHit >= 0 ? clockOf(S) : "23:40", 14, 38);
  g.font = "500 24px ui-monospace, SFMono-Regular, Menlo, monospace"; g.globalAlpha = 0.75; g.fillText(S && S.tHit >= 0 ? "+" + durOf(S.t - S.tHit) + (rateTxt() ? "  " + rateTxt() : "") : "ship's time", 130, 36);
  g.textAlign = "right"; g.fillStyle = "#f0b545"; g.globalAlpha = 1; g.fillText("stops at E deck", W - 14, 30); g.fillStyle = lightTheme ? "#5d6672" : "#aab4c0"; g.fillText("stops at D deck", W - 14, 58);
  if (S && S.tHit >= 0) { const n = COMP.filter((c) => c.V > 0.03 * c.cap).length; g.textAlign = "left"; g.fillStyle = INK; g.globalAlpha = 0.8; g.fillText(n + " of 16 flooded", 14, H - 14); g.globalAlpha = 1; }
}
const makeXcg = () => XCG0; const XCG0 = makeBody(0, NS).xcg;
