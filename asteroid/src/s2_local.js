// ===================== ground zero: a block of country or of sea, to a scale that fits what is about to happen to it =====================
const NGX = 56, SLAB_C = "#4a3d30", SOIL_C = "#6b5540";
const baseZ = (x, y) => 0.9 * (vnoise(x * 0.045 + 7, y * 0.045 + 3) - 0.5) + 0.35 * (vnoise(x * 0.17, y * 0.17) - 0.5);
// shape of the hole (metres, negative down) at distance r (m) from the middle. c: 0 to 1 while it is being dug, 1 to 2 while it settles; e: how much of the thrown rock has landed
function craterZ(r, cr, c, e) {
  if (!cr || c <= 0) return 0;
  const g = Math.pow(Math.min(1, c), 0.35), s = sstepN(1, 2, c), R = lerpN((cr.Dtc / 2) * g, cr.Dfr / 2, s), depth = lerpN(cr.dtc * g, cr.depth, s), rimH = lerpN((cr.Dtc / 14.1) * g, cr.rim, s), x = r / R;
  let z = 0;
  if (x < 1) { const bowl = 1 - x * x; z = -depth * (cr.complex ? Math.min(1, bowl * (1 + 2.2 * s)) : bowl); if (cr.complex) z += s * 0.3 * depth * Math.exp(-Math.pow(x / 0.14, 2)); }
  z += rimH * Math.exp(-Math.pow((x - 1) / 0.22, 2)) * (x > 1 ? 1 : Math.pow(x, 4));
  if (x > 1) z += Math.min(rimH, Math.pow(cr.Dtc, 4) / (112 * r * r * r)) * e;
  return z;
}
const craterR = (cr, c) => (!cr || c <= 0 ? 0 : lerpN((cr.Dtc / 2) * Math.pow(Math.min(1, c), 0.35), cr.Dfr / 2, sstepN(1, 2, c)));
const groundZ = (x, y, R) => baseZ(x, y) + (R.o.crater && R.land ? craterZ(Math.hypot(x, y) * R.sc, R.o.crater, R.cProg, R.eProg) / R.sc : 0);
function terrainParts(R) {
  const o = R.o, cr = R.land ? o.crater : null, sc = R.sc, rings = [], vcol = [], T = R.slab, Rc = craterR(cr, R.cProg), burnR = o.rFire, fbR = o.fireball, bk = R.burnK;
  for (let j = 0; j <= NGX; j++) {
    const y = -BW + (j / NGX) * 2 * BW, ring = [], cols = [];
    for (let i = 0; i <= NGX; i++) {
      const x = -BW + (i / NGX) * 2 * BW, r = Math.hypot(x, y) * sc, n = vnoise(x * 0.09 + 11, y * 0.09 + 5), n2 = vnoise(x * 0.31, y * 0.31);
      let z = baseZ(x, y), col = n > 0.56 ? mixHex("#35622f", "#44733a", n2) : n > 0.4 ? mixHex("#6d8f45", "#84a052", n2) : mixHex("#a39f5c", "#8f9a4e", n2);
      if (bk > 0 && burnR > 0 && r < burnR) col = mixHex(col, n2 > 0.35 ? "#1d1a17" : "#3a2c20", bk * (r < fbR ? 1 : 0.55 + 0.4 * n2));
      if (cr && R.cProg > 0) { z += craterZ(r, cr, R.cProg, R.eProg) / sc; if (r < Rc * 1.03) col = mixHex("#6e6257", "#8d7d6c", n2); else if (r < Rc * 3.2 && R.eProg > 0) col = mixHex(col, "#a8987f", R.eProg * clamp(1.5 - r / (Rc * 2.2), 0, 1)); }
      ring.push([x, y, z]); cols.push(col);
    }
    const zr = ring[NGX][2], zl = ring[0][2]; ring.push([BW, y, zr - 0.7]); cols.push(SOIL_C);
    for (let i = NGX; i >= 0; i--) { ring.push([-BW + (i / NGX) * 2 * BW, y, -T]); cols.push(SLAB_C); }
    ring.push([-BW, y, zl - 0.7]); cols.push(SOIL_C);
    rings.push(ring); vcol.push(cols);
  }
  return [loft(rings, SOIL_C, { vcol, cap: SOIL_C, crease: 0.6, mat: "matte" })];
}
// ---- the things standing on it. Not to scale with the block: they are there so you can see what burns and what falls ----
const TREE_OK = () => [lathe([[0, 0], [0.07, 0], [0.07, 0.26], [0.34, 0.26], [0.2, 0.55], [0.26, 0.55], [0, 1]], "#2f5f2c", { c: [0, 0, 0], axis: "z", seg: 6, mat: "matte" })];
const TREE_FIRE = () => [lathe([[0, 0], [0.07, 0], [0.07, 0.26], [0.34, 0.26], [0.2, 0.55], [0.26, 0.55], [0, 1]], "#ff8a1f", { c: [0, 0, 0], axis: "z", seg: 6, mat: "matte", emit: ["#ff7a12", 1.5] })];
const TREE_DEAD = () => [lathe([[0, 0], [0.06, 0], [0.05, 0.5], [0.1, 0.55], [0, 0.95]], "#1b1815", { c: [0, 0, 0], axis: "z", seg: 5, mat: "matte" })];
const BLD = [
  { key: "house", w: 2.3, d: 2.0, h: 1.6, col: "#e8dcc4", roof: "#a4523a", stand: 3 },      // timber: index into the blast table of what brings it down
  { key: "block", w: 3.0, d: 3.0, h: 4.0, col: "#b06a4e", roof: "#6d6a66", stand: 2 },      // brick
  { key: "tower", w: 2.5, d: 2.5, h: 9.5, col: "#7f93a8", roof: "#4f5b68", stand: 1 }       // steel frame
];
const bldParts = (b, st) => st === 2 ? [box(-b.w * 0.6, b.w * 0.6, -b.d * 0.6, b.d * 0.6, 0, 0.22 + b.h * 0.05, "#5b534b", { mat: "concrete", bevel: 0.05 }), box(-b.w * 0.3, b.w * 0.2, -b.d * 0.2, b.d * 0.35, 0.2, 0.45 + b.h * 0.06, "#6b6259", { mat: "concrete", bevel: 0.05 })]
  : [box(-b.w / 2, b.w / 2, -b.d / 2, b.d / 2, 0, b.h, st === 1 ? "#ff8a2a" : b.col, { mat: "matte", bevel: 0.06, cap: st === 1 ? "#ffb347" : b.roof, ...(st === 1 ? { emit: ["#ff7a12", 1.3] } : {}) })];
function makeTokens(R) {
  const rr = mulberry(77), trees = [], blds = [];
  for (let n = 0; n < 2600 && trees.length < 300; n++) { const x = (rr() - 0.5) * 2 * (BW - 3), y = (rr() - 0.5) * 2 * (BW - 3); if (vnoise(x * 0.09 + 11, y * 0.09 + 5) < 0.5 + 0.2 * rr()) continue; trees.push({ x, y, h: 2.6 + rr() * 2.2, r: Math.hypot(x, y), k: rr(), st: 0, t: 0 }); }
  const put = (cx, cy, spread, type, n) => { for (let i = 0; i < n; i++) { const a = rr() * 6.283, q = Math.sqrt(rr()) * spread, x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q; if (Math.abs(x) > BW - 3 || Math.abs(y) > BW - 3 || blds.some((b) => Math.hypot(b.x - x, b.y - y) < 3.9)) continue; blds.push({ x, y, type, rot: Math.floor(rr() * 4) * 1.5708 + (rr() - 0.5) * 0.3, r: Math.hypot(x, y), k: rr(), st: 0, t: 0 }); } };
  put(-40, 34, 6, 2, 4); put(-40, 34, 14, 1, 12); put(-40, 34, 24, 0, 26); put(30, -22, 11, 0, 12); put(30, -22, 5, 1, 3); put(52, 48, 8, 0, 6); put(-20, -52, 8, 0, 6); put(8, 16, 6, 0, 4);
  R.trees = trees.filter((t) => !blds.some((b) => Math.hypot(b.x - t.x, b.y - t.y) < 3.2)); R.blds = blds;
}
// what has happened to each thing by sim time t (s after the burst or the hit)
function tokenStep(R, dtWall) {
  const o = R.o, sc = R.sc, t = R.t, Rc = craterR(R.land ? o.crater : null, R.cProg) * 1.5, zb = o.airburst ? o.zBurst : 0, front = t > 0 ? Math.sqrt(Math.max(0, Math.pow(KK.C0 * t, 2) - zb * zb)) : -1, rWind40 = R.rWind40;
  for (const q of R.trees) {
    const r = q.r * sc; if (q.st === 4) continue; q.t += dtWall;
    if (t >= 0 && (r < Rc || (o.fireball > 0 && r < o.fireball * 0.9))) { q.st = 4; continue; }
    if (q.st === 0 && t >= 0 && o.rFire > 0 && r < o.rFire * (0.85 + 0.3 * q.k)) { q.st = 1; q.t = 0; }
    if (q.st === 1 && q.t > 5 + q.k * 6) { q.st = 2; q.t = 0; }
    if (q.st < 3 && front > r && (r < o.rTrees || (r < rWind40 && q.k < 0.3))) { q.burnt = q.st > 0; q.st = 3; q.t = 0; }
  }
  for (const b of R.blds) {
    const r = b.r * sc, B = BLD[b.type]; if (b.st === 4) continue; b.t += dtWall;
    if (t >= 0 && (r < Rc || (o.fireball > 0 && r < o.fireball * 0.9))) { b.st = 4; continue; }
    if (b.st === 0 && t >= 0 && b.type === 0 && o.burn.length && r < o.burn[1].r) { b.st = 1; b.t = 0; }
    if (b.st < 2 && front > r && r < o.blast[B.stand].r) { b.st = 2; b.t = 0; R.fell = (R.fell || 0) + 1; }
    if (b.st === 1 && b.t > 9) { b.st = 2; b.t = 0; }
  }
}
function tokenObjs(R, out) {
  for (const q of R.trees) {
    if (q.st === 4) continue; const z = groundZ(q.x, q.y, R), h = q.h;
    if (q.st === 3) { const d = q.r > 0.01 ? [q.x / q.r, q.y / q.r] : [1, 0], f = Math.min(1, q.t * 2.5), a = f * 1.5, ca = Math.cos(a), sa = Math.sin(a); out.push({ cache: q.burnt ? "treeD" : "treeG", rev: 0, m: [-d[1] * h, d[0] * ca * h, d[0] * sa * h, d[0] * h, d[1] * ca * h, d[1] * sa * h, 0, -sa * h, ca * h, q.x, q.y, z + 0.08], parts: q.burnt ? TREE_DEAD : TREE_OK }); continue; }
    out.push({ cache: q.st === 1 ? "treeF" : q.st === 2 ? "treeD" : "treeG", rev: 0, m: [h, 0, 0, 0, h, 0, 0, 0, h, q.x, q.y, z], parts: q.st === 1 ? TREE_FIRE : q.st === 2 ? TREE_DEAD : TREE_OK });
  }
  for (const b of R.blds) { if (b.st === 4) continue; const B = BLD[b.type], c = Math.cos(b.rot), s = Math.sin(b.rot), z = groundZ(b.x, b.y, R), st = b.st; out.push({ cache: B.key + st, rev: 0, m: [c, -s, 0, s, c, 0, 0, 0, 1, b.x, b.y, z - 0.05], parts: () => bldParts(B, st) }); }
}
// ---- the sea, when it lands in one ----
const SEA_PAL = lightTheme
  ? { Deep: [0.05, 0.25, 0.4], Shal: [0.16, 0.56, 0.68], SkyA: [0.62, 0.78, 0.93], SkyB: [0.86, 0.92, 0.97], Sun: [1.0, 0.95, 0.8], Abs: [0.03, 0.012, 0.009], FoamCol: [0.97, 0.99, 1] }
  : { Deep: [0.012, 0.055, 0.105], Shal: [0.05, 0.25, 0.34], SkyA: [0.05, 0.08, 0.15], SkyB: [0.22, 0.3, 0.42], Sun: [0.75, 0.82, 0.95], Abs: [0.032, 0.014, 0.01], FoamCol: [0.82, 0.9, 0.97] };
const SWELL = [[1, 0.2, 0.22, 0.16, 0.9, 0, 0.3], [0.5, 0.86, 0.35, 0.1, 1.2, 1.7, 0.3], [-0.7, 0.7, 0.6, 0.06, 1.7, 3.1, 0.3]];
function seaSetup(R, seaT) {
  const o = R.o, s = o.sea, sc = R.sc, t = R.t, rings = [];
  if (s && t > 0) {
    const Tw = R.Tw, g = Math.min(1, t / Tw), fall = sstepN(1.1, 2.4, t / Tw), amp = (Math.min(s.dw, s.depth * 1.02) / sc) * Math.pow(g, 0.4) * (1 - fall), w = Math.max(0.8, ((s.Dw / 2) * 0.72 * Math.pow(g, 0.35)) / sc);
    if (amp > 0.01) rings.push([0, 0, 0, -Math.min(amp, R.floorU * 0.98), w, 0]);
    if (t > Tw * 1.2) { const tt = t - Tw * 1.2, bob = Math.exp(-tt / (Tw * 2.2)) * Math.cos((tt / Tw) * 2.1); rings.push([0, 0, 0, ((0.28 * Math.min(s.dw, s.depth)) / sc) * bob, w * 0.45, 0.6]); }
    const cw = s.speed, launch = Tw * 0.55, wr = Math.max(1.4, (s.Dw * 0.3) / sc);
    if (t > launch) { const r = s.rimR + cw * (t - launch), a = (r > s.rimR ? (s.rimA * s.rimR) / r : s.rimA) * Math.min(1, (t - launch) / (Tw * 0.4)); if (r / sc < BW * 1.6) { rings.push([0, 0, r / sc, a / sc, wr, 0.35]); rings.push([0, 0, r / sc - wr * 1.9, (-0.45 * a) / sc, wr * 1.2, 0]); } R.waveR = r; R.waveA = a; }
    const l2 = Tw * 2.6; if (t > l2 && s.colA > 0) { const r = cw * 0.8 * (t - l2), a = r > s.colR ? s.colA * Math.pow(s.colR / r, s.q) : s.colA * Math.min(1, r / s.colR); if (r / sc < BW * 1.6) rings.push([0, 0, r / sc, a / sc, wr * 0.9, 0.35]); }
  }
  E.water = { on: true, x0: -BW, x1: BW, y0: -BW, y1: BW, floor: -R.floorU, nx: 120, ny: 120, pal: SEA_PAL, waves: SWELL.map((q) => [q[0], q[1], q[2], q[3] * R.swell, q[4], q[5], q[6]]), t: seaT, off: [0, 0], rip: 0.16, crest: 0.62, holes: [], rings };
}
function seabedParts(R) {
  const o = [prism(rrect(-BW, BW, -BW, BW, 1.5, 4), "z", -R.floorU - 5, -R.floorU, lightTheme ? "#a8966f" : "#4b4538", { cap: lightTheme ? "#c9b78f" : "#6f6654", mat: "concrete", bevel: 0.4 })];
  if (R.o.crater && R.cProg > 0) { const rc = Math.min(BW * 0.9, (craterR(R.o.crater, R.cProg)) / R.sc); if (rc > 0.4) o.push(lathe([[0, 0.02], [rc * 0.85, 0.02], [rc, 0.5], [rc * 1.15, 0.02]], "#3a332b", { c: [0, 0, -R.floorU], axis: "z", seg: 28, mat: "concrete" })); }
  return o;
}
