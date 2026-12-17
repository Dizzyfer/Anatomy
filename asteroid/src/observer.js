// ===================== Gertie, watching from the corner of the block: the made-up joke, in every run =====================
// She stands near the corner of the block (on land) or on a little raft (at sea), drawn far bigger than she is, as the
// houses and trees are. When the blast (or the wave) reaches her, her hat goes, however weak it is by then. Anything that
// starts inside the crater or the fireball throws her clear instead, and she gets up again. She always survives:
// Supercow. The one made-up joke. On runs too big for a block (the ones that wreck the planet) she sits it out.
const GW = { x: 54, y: -60, U: 4.2, raft: "#ff7a1a" };
const GK = { stand: gertieKit("stand", GW.U), brace: gertieKit("brace", GW.U), ball: gertieKit("ball", GW.U) };
const gertieRaft = () => [box(-1.4 * GW.U, 1.4 * GW.U, -0.8 * GW.U, 0.8 * GW.U, -0.35, 0.05, GW.raft, { mat: "matte", bevel: 0.08 })];
function gertieInit(R) {
  const r = Math.hypot(GW.x, GW.y);
  R.g = { x: GW.x, y: GW.y, pose: "stand", hatGone: false, hat: null, flung: null, t: 0, r, rm: r * R.sc };
}
// the sea's height (block units) at distance r (block units) from the middle, from the wave profile the water is drawn with
const gSeaZ = (r) => { const p = E.water && E.water.prof; if (!p) return 0; const n = p.h.length, f = Math.min(n - 1.001, (r / p.rMax) * (n - 1)), i = Math.floor(f); return f < 0 ? 0 : p.h[i] + (p.h[i + 1] - p.h[i]) * (f - i); };
function gertieLocal(R, dtw, objs) {
  if (!R.g) gertieInit(R);
  const g = R.g, o = R.o, t = R.t, dir = [GW.x / g.r, GW.y / g.r];
  g.t += dtw;
  // what reaches her: the blast front on land, the wave at sea; inside the crater or the fireball, she is thrown clear
  const zb = o.airburst ? o.zBurst : 0, front = t > 0 ? Math.sqrt(Math.max(0, Math.pow(KK.C0 * t, 2) - zb * zb)) : -1;
  const engulf = t >= 0 && R.land && ((o.crater && g.rm < (o.crater.Dfr / 2) * 1.5) || (o.fireball > 0 && g.rm < o.fireball * 0.9));
  const reached = R.land ? front > g.rm : R.waveR >= g.rm && R.waveA > 0.05;
  if (!g.hatGone && (engulf || reached)) {
    g.hatGone = true; g.pose = engulf ? "ball" : "brace"; g.braceT = 0;
    const p = R.land ? o.press(g.rm) : 0, sp = 5 + 18 * clamp(p / 20000, 0, 1);
    g.hat = { p: [g.x, g.y, 1.9 * GW.U], v: [dir[0] * sp, dir[1] * sp, 6 + sp * 0.4], a: 0, w: 5 + rn() * 4 };
    if (engulf) g.flung = { from: [g.x, g.y], to: [dir[0] * (BW - 5), dir[1] * (BW - 5)], k: 0 };
  }
  // her: braced while it passes, then back on her feet; flung ones tumble to the edge of the block and stand up
  let pos = [g.x, g.y, R.land ? groundZ(g.x, g.y, R) : gSeaZ(g.r) + 0.05], spin = 0;
  if (g.flung) {
    const F = g.flung; F.k = Math.min(1, F.k + dtw / 2.6); const k = F.k;
    pos = [lerpN(F.from[0], F.to[0], k), lerpN(F.from[1], F.to[1], k), (R.land ? groundZ(F.to[0], F.to[1], R) : 0) + 26 * k * (1 - k) * 4 * 0.5];
    spin = k * 9; if (k >= 1 && g.pose === "ball") { g.pose = "stand"; g.flung = null; g.x = F.to[0]; g.y = F.to[1]; }
  } else if (g.pose === "brace") { g.braceT += dtw; if (g.braceT > 2.4) g.pose = "stand"; }
  const kit = GK[g.pose], c = Math.cos(spin), s = Math.sin(spin), face = Math.atan2(-dir[1], -dir[0]), fc = Math.cos(face), fs = Math.sin(face);
  // she faces the middle; a flung one rolls about her own axis
  const m = [fc * c, -fs, fc * s, fs * c, fc, fs * s, -s, 0, c, pos[0], pos[1], pos[2]];
  objs.push({ cache: "gertie_" + g.pose + (g.hatGone ? "_bare" : ""), rev: 0, m, parts: () => gertieAll(kit, { hat: !g.hatGone }) });
  if (!R.land) objs.push({ cache: "graft", rev: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, pos[0], pos[1], pos[2] - 0.05], parts: gertieRaft });
  // the hat, on its own, until it is off the block
  if (g.hat) {
    const h = g.hat; h.v[2] -= 22 * dtw; for (let i = 0; i < 3; i++) h.p[i] += h.v[i] * dtw; h.a += h.w * dtw;
    if (h.p[2] < -30 || Math.abs(h.p[0]) > BW * 1.6 || Math.abs(h.p[1]) > BW * 1.6) g.hat = null;
    else { const ca = Math.cos(h.a), sa = Math.sin(h.a); objs.push({ cache: "ghat", rev: 0, m: [ca, -sa, 0, sa, ca, 0, 0, 0, 1, h.p[0], h.p[1], h.p[2]], parts: () => gertieHat(GW.U) }); }
  }
  return svgLabel([pos[0], pos[1], pos[2] + 2.6 * GW.U], g.hatGone ? "Gertie: hat gone" : "Gertie", "cow", 14);
}
