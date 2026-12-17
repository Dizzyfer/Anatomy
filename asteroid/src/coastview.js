// ===================== the shore: the wave arriving, the land it covers and what is left standing =====================
// Depth of water that wrecks each kind of building, from the surveys after the 2004 and 2011 tsunami (Shuto 1993; Valencia and others 2011; Suppasri and others 2013).
// The tree figure is a guess.
const WRECK = [2, 7, 8], TREE_DOWN = 4, REAL_H = [6, 12, 30]; let SHORE_U = 0;
function startCoast(R, Ac, hc, T, where) {
  const p = planCoast(Ac, hc, T);
  { const sh = makeShore(p.W, p.d0, p.slope, 220), s = makeSurf(sh, 0.025, 0.035), wv = waveTrain(p.A0, T), Te = 5.5 * T + (2.5 * p.W) / Math.sqrt(9.81 * p.d0 * 0.5); let n = 0; while (s.t < Te && n++ < 120000) s.step(Te / 200, wv); p.W = niceUp(p.xs + Math.max(300, s.reach * 1.7)); p.run0 = s.runup; }      // a quick run first, to size the block to what the water does
  const sh = makeShore(p.W, p.d0, p.slope, 480), sc = p.W / (2 * BW), C = { p, sh, s: makeSurf(sh, 0.025, 0.035), wv: waveTrain(p.A0, T), Tend: 5.5 * T + (2.5 * p.W) / Math.sqrt(9.81 * p.d0 * 0.5), sc, where, Ac, hc, T, prof: new Float32Array(320), tc: 0, rev: 0, lost: [0, 0, 0], count: [0, 0, 0], treesDown: 0, sea: 0 };
  SHORE_U = -BW + sh.xs / sc; C.shoreU = SHORE_U; C.ve = clamp((11 * sc) / Math.max(p.run0, 0.45 * p.d0, 1), 1, Math.max(1, (2 * sc) / 6)); C.k = C.ve / sc; C.slab = p.d0 * C.k + 4;
  const rr = mulberry(404), blds = [], trees = [], land = BW - SHORE_U;
  const put = (f0, f1, type, n) => { for (let i = 0; i < n * 6 && n > 0; i++) { const x = SHORE_U + land * (f0 + (f1 - f0) * rr()), y = (rr() - 0.5) * 2 * (BW - 5); if (blds.some((b) => Math.hypot(b.x - x, b.y - y) < 4.2)) continue; blds.push({ x, y, type, rot: (rr() - 0.5) * 0.25, st: 0, t: 0, k: rr() }); n--; } };
  put(0.05, 0.3, 2, 4); put(0.04, 0.5, 1, 12); put(0.03, 0.9, 0, 44);
  for (let n = 0; n < 900 && trees.length < 150; n++) { const x = SHORE_U + land * (0.02 + 0.96 * rr()), y = (rr() - 0.5) * 2 * (BW - 3); if (vnoise(x * 0.11 + 3, y * 0.11 + 9) < 0.52 || blds.some((b) => Math.hypot(b.x - x, b.y - y) < 3.4)) continue; trees.push({ x, y, h: 0.8 + rr() * 0.5, st: 0, t: 0, k: rr() }); }
  for (const b of blds) C.count[b.type]++;
  C.blds = blds; C.trees = trees; R.C = C;
}
const coastCell = (C, xu) => clamp(Math.floor(((xu + BW) * C.sc) / C.sh.dx), 0, C.sh.N - 1);
const coastZ = (C, xu) => C.sh.z[coastCell(C, xu)] * C.k;
function coastStep(R, dtw) {
  const C = R.C, s = C.s; C.tc += dtw * simRate; let n = 0; while (s.t < C.tc && n++ < 500) s.step(C.tc - s.t, C.wv);
  for (const b of C.blds) { b.t += dtw; if (b.st === 0 && s.maxD[coastCell(C, b.x)] >= WRECK[b.type] * (0.85 + 0.3 * b.k)) { b.st = 2; b.t = 0; C.lost[b.type]++; burst([b.x, b.y, coastZ(C, b.x) + 1], 10, 4, { col: DUST, r: 1.4, max: 1.6, drag: 2, a: 0.5 }); } }
  for (const q of C.trees) { q.t += dtw; if (q.st === 0 && s.maxD[coastCell(C, q.x)] >= TREE_DOWN * (0.8 + 0.4 * q.k)) { q.st = 3; q.t = 0; C.treesDown++; } }
}
function coastTerrain(C) {
  const NX = 120, NY = 8, rings = [], vcol = [], s = C.s, sh = C.sh;
  for (let j = 0; j <= NY; j++) { const y = -BW + (j / NY) * 2 * BW, ring = [], cols = [];
    for (let i = 0; i <= NX; i++) { const x = -BW + (i / NX) * 2 * BW, c = coastCell(C, x), z = sh.z[c], n2 = vnoise(x * 0.3, y * 0.3 + 7), n = vnoise(x * 0.09 + 11, y * 0.09 + 5), d = (x - SHORE_U) * C.sc;
      let col = z < 0 ? mixHex("#b9a67c", "#8f815f", clamp(-z / sh.d0, 0, 1)) : d < Math.max(30, 1.2 * C.sc) ? mixHex("#d8c690", "#c9b47c", n2) : n > 0.55 ? mixHex("#3f6b34", "#4b7a3d", n2) : mixHex("#7b9a4b", "#93a659", n2);
      if (z >= 0 && s.maxD[c] > 0.08) col = mixHex(col, n2 > 0.5 ? "#5d4d3a" : "#6f5f48", clamp(0.35 + s.maxD[c] / 3, 0, 0.92));
      ring.push([x, y, z * C.k]); cols.push(col); }
    ring.push([BW, y, ring[NX][2] - 0.8]); cols.push(SOIL_C); for (let i = NX; i >= 0; i--) { ring.push([-BW + (i / NX) * 2 * BW, y, -C.slab]); cols.push(SLAB_C); } ring.push([-BW, y, ring[0][2] - 0.8]); cols.push(SOIL_C);
    rings.push(ring); vcol.push(cols); }
  return [loft(rings, SOIL_C, { vcol, cap: SOIL_C, crease: 0.6, mat: "matte" })];
}
function drawCoast(dtw, objs) {
  const R = run, C = R && R.C; if (!C) return ""; SHORE_U = C.shoreU; const s = C.s, sh = C.sh, k = C.k, h = C.prof, NP = h.length; let hud = "";
  objs.push({ cache: "shore", rev: C.p.W + "_" + Math.round(s.reach / sh.dx / 2) + "_" + Math.round(C.tc / C.Tend * 40), m: null, parts: () => coastTerrain(C) });
  // the water: its surface across the shore, handed to the sea as a profile. Where the ground is dry the surface is put under it.
  let front = -1; for (let j = 0; j < NP; j++) { const c = Math.min(sh.N - 1, Math.floor(((j + 0.5) / NP) * sh.N)), d = s.h[c]; h[j] = d > (sh.z[c] > 0 ? 0.15 : 0.03) ? (sh.z[c] + d) * k : sh.z[c] * k - 0.3; if (sh.z[c] > 0 && d > 0.15) front = j; }
  seaT += dtw; const R0 = 60000, IN = 0.2;
  E.water = { on: true, x0: -BW + IN, x1: BW - IN, y0: -BW + IN, y1: BW - IN, floor: -C.slab + 0.5, nx: 240, ny: 24, pal: SEA_PAL, waves: SWELL.map((q) => [q[0], q[1], q[2], q[3] * 0.12, q[4], q[5], q[6]]), t: seaT, off: [0, 0], rip: 0.14, crest: 0.5, holes: [], rings: [], prof: { x: -BW - R0, y: 0, rMin: R0, rMax: R0 + 2 * BW, h } };
  // spray where the front is, and where a bore is standing up
  if (front >= 0 && C.tc < C.Tend) { const xf = -BW + ((front + 0.5) / NP) * 2 * BW, c = coastCell(C, xf), u = s.h[c] > 0.05 ? s.hu[c] / s.h[c] : 0; if (u > 0.5) for (let i = 0; i < 3; i++) { const y = (rn() - 0.5) * 2 * (BW - 2); puff([xf, y, sh.z[c] * k + 0.3], [1.5 + rn() * 2, (rn() - 0.5), 1.5 + rn() * 2.5], { max: 0.7 + rn() * 0.5, r: 0.9 + rn() * 1.2, col: STEAMC, a: 0.6, gr: -6, drag: 1 }); } }
  for (let j = 2; j < NP - 2; j += 2) { const dz = h[j - 2] - h[j + 2]; if (dz > 1.1 && h[j] > -0.5 && rn() < 0.5) { const x = -BW + ((j + 0.5) / NP) * 2 * BW; puff([x, (rn() - 0.5) * 2 * (BW - 2), h[j - 2] + 0.2], [1 + rn() * 2, 0, 1 + rn() * 2], { max: 0.6 + rn() * 0.4, r: 0.8 + dz * 0.5, col: STEAMC, a: 0.55, gr: -5, drag: 1.2 }); } }
  // what stands on it
  for (const q of C.trees) { const z = coastZ(C, q.x), hh = Math.max(0.9, 9 * k) * q.h; if (q.st === 3) { const f = Math.min(1, q.t * 2.5), a = f * 1.5, ca = Math.cos(a), sa = Math.sin(a); objs.push({ cache: "treeG", rev: 0, m: [0, ca * hh, sa * hh, hh, 0, 0, 0, -sa * hh, ca * hh, q.x, q.y, z + 0.08], parts: TREE_OK }); } else objs.push({ cache: "treeG", rev: 0, m: [hh, 0, 0, 0, hh, 0, 0, 0, hh, q.x, q.y, z], parts: TREE_OK }); }
  for (const b of C.blds) { const B = BLD[b.type], sc2 = clamp((REAL_H[b.type] * k) / B.h, 0.5, 1.5), c = Math.cos(b.rot) * sc2, sn = Math.sin(b.rot) * sc2, st = b.st; objs.push({ cache: B.key + st, rev: 0, m: [c, -sn, 0, sn, c, 0, 0, 0, sc2, b.x, b.y, coastZ(C, b.x) - 0.05], parts: () => bldParts(B, st) }); }
  // the measures
  const bar = nice(34 * C.sc), bu = bar / C.sc; hud += svgLine([-BW + 4, -BW, 0.4], [-BW + 4 + bu, -BW, 0.4], "bar") + svgText([-BW + 4 + bu / 2, -BW - 5, 0.4], fmtDist(bar), "scale");
  const stp = nice((18 / k)), top = Math.floor(40 / (stp * k)); hud += svgLine([BW, BW, 0], [BW, BW, Math.max(1, top) * stp * k], "bar"); for (let n = 1; n <= Math.max(1, top); n++) hud += svgLine([BW, BW, n * stp * k], [BW - 2.5, BW, n * stp * k], "bar") + svgText([BW + 4, BW, n * stp * k - 1], fmtH(n * stp), "scale", "start");
  hud += svgLabel([SHORE_U, -BW, 0.3], "the shore", "aim", 14);
  if (s.reach > 1) { const xr = SHORE_U + s.reach / C.sc; hud += svgLabel([Math.min(BW - 2, xr), -BW, coastZ(C, Math.min(BW - 2, xr)) + 0.3], "water got to here: " + fmtDist(s.reach) + " inland, " + fmtH(s.runup) + " above the sea", "wave", 30); }
  return hud;
}

