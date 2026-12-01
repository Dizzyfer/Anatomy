// ===================== the ship as something to look at =====================
const C_RED = "#8a2f27", C_BLK = "#17181b", C_WHT = lightTheme ? "#f2f0ea" : "#e9e6de", C_WOOD = "#b48d5c", C_BUFF = "#d8a15a", C_GUT = "#2b2622", C_LAMP = "#ffd58a";
const riseAt = (xb) => (xb < 46 || xb > 238 || (xb > 60 && xb < 207) ? 2.76 : 1.05);        // forecastle, poop and bridge deck stand a deck higher than the wells
const hash1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const RINGX = (() => { const a = [0.35, 1.4, 2.8]; for (let x = 4.5; x < LOA - 1; x += 2.5) a.push(x); a.push(LOA - 0.6); return a; })();
// one cross-section of the hull at xb, as [y, z] points in metres with a colour each. Starboard is positive y here (the stage's y runs to starboard).
function section(xb, dm, crush) {
  const k = keelH(xb), dC = deckH(xb), top = dC + riseAt(xb), lv = [], ib = Math.min(NB, Math.max(0, Math.round(xb)));
  [k + 0.5, k + 1.7, 3.6, 6, 8.4, TD - 0.25, TD + 0.75, 13.2, dC - 0.06, dC + 0.06, top].forEach((z0, i) => { const z = Math.min(top, Math.max(z0, k + 0.12 * (i + 1), lv.length ? lv[lv.length - 1][0] + 0.02 : 0)); lv.push([z, z <= TD - 0.2 ? C_RED : i < 9 ? C_BLK : C_WHT]); });      // always the same number of points, so the sections line up
  const pts = [[0, k, C_RED]], n = lv.length, side = (sg) => lv.map(([z, c]) => { let b = halfB(xb, Math.min(z, dC)); if (dm) { const s = sg > 0 ? 0 : 1, d0 = dm.d[0][s][ib], d1 = dm.d[1][s][ib]; b -= Math.min(b * 0.9, d0 * Math.exp(-Math.pow((z - ZLO) / 3.2, 2)) + d1 * Math.exp(-Math.pow((z - ZHI) / 4, 2))); } return [sg * b, z, c]; });
  const st = side(-1), pt = side(1), bt = Math.max(0.05, Math.abs(st[n - 1][0]));
  for (const q of st) pts.push(q); pts.push([-Math.max(0, bt - 0.3), top + 0.02, C_WOOD], [Math.max(0, bt - 0.3), top + 0.02, C_WOOD]); for (let i = n - 1; i >= 0; i--) pts.push(pt[i]);
  return pts;
}
// the hull between two stations, folded where the bow has been crushed
function hullLoft(xa, xb2, dm, crush, capA, capB, shell, coarse) {
  const xs = RINGX.filter((x, i) => x > xa + 0.4 && x < xb2 - 0.4 && (!coarse || i % 5 === 0 || x < crush * 1.4)); if (xa > 0.5) xs.unshift(xa); if (xb2 < LOA - 1) xs.push(xb2);
  const rings = [], vcol = [];
  xs.forEach((x, r) => {
    let sec = section(x, dm, crush), xd = x;
    if (crush > 0 && x < crush) {        // folded: pushed back against the fold line, mushroomed out past the width the hull has there, torn and wrinkled
      const f = section(crush, null, 0), h = hash1(r * 3.1), w = (0.9 + 0.9 * hash1(r * 7.7)) * (1 + Math.min(0.5, crush / 240)), n2 = f.length;
      xd = crush - (crush - x) * PH.ICE_SHARE * 0.85 - (h - 0.5) * 1.6;      // what is left of the bow is a wad of steel sitting in the hollow it punched in the ice sec = sec.map((q, i) => { const j2 = hash1(r * 1.3 + i * 0.7), edge = i > 1 && i < n2 - 2; return [f[i][0] * w * (0.7 + 0.7 * j2) + (edge ? (j2 - 0.5) * 3 : 0), Math.max(keelH(crush), q[1] * 0.55 + f[i][1] * 0.45 + (edge ? (hash1(r * 5.3 + i * 2.1) - 0.5) * 5.5 : 0) + (h - 0.5) * 1.6), hash1(r * 2.9 + i) > 0.6 ? "#5a4a40" : hash1(r + i * 4.1) > 0.5 ? "#2a2523" : q[2]]; });
    } else if (crush > 0 && x < crush * 1.34) { const a = 1 - (x - crush) / (crush * 0.34 + 0.01); sec = sec.map((q, i) => [q[0] * (1 + 0.07 * a * Math.sin(x * 1.7 + i)), q[1] + 0.35 * a * Math.sin(x * 2.3 + i * 1.3), q[2]]); }
    if ((capA && r === 0) || (capB && r === xs.length - 1)) sec = sec.map((q, i) => [q[0] * (0.9 + 0.12 * hash1(i * 3.3 + x)), q[1], q[2]]);
    rings.push(sec.map((q) => [-xd * U, q[0] * U, q[1] * U])); vcol.push(sec.map((q) => q[2]));
  });
  return loft(rings, C_BLK, { vcol, cap: C_GUT, crease: 0.55, mat: "paint", shell });
}
const FUNNELS = [75.3, 110, 145.7, 181.2];
// everything bolted on top, for the stretch of ship between xa and xb2
function topsides(xa, xb2, lightsOn, fallen) {
  const o = [], W = { mat: "paint", xhide: true }, seg = (x0, x1, fn) => { for (let x = Math.max(x0, xa); x < Math.min(x1, xb2) - 0.5; x += 11) { const e = Math.min(x + 11, x1, xb2); fn(x, e, (x + e) / 2); } };
  const dk = (x) => deckH(x) + 2.76;
  seg(58, 206, (x, e, m) => o.push(box(-e * U, -x * U, -(halfB(m, 20) - 0.5) * U, (halfB(m, 20) - 0.5) * U, dk(m) * U, (dk(m) + 2.8) * U, C_WHT, W)));
  seg(61, 200, (x, e, m) => o.push(box(-e * U, -x * U, -(BH2 - 1.6) * U, (BH2 - 1.6) * U, (dk(m) + 2.8) * U, (dk(m) + 5.6) * U, C_WHT, { ...W, cap: C_WOOD })));
  seg(64, 192, (x, e, m) => o.push(box(-e * U, -x * U, -(BH2 - 5.2) * U, (BH2 - 5.2) * U, (dk(m) + 5.6) * U, (dk(m) + 8.1) * U, C_WHT, W)));
  if (xa < 62 && xb2 > 62) o.push(box(-66 * U, -61.5 * U, -(BH2 + 0.6) * U, (BH2 + 0.6) * U, (dk(62) + 5.6) * U, (dk(62) + 8.4) * U, C_WHT, W));      // the bridge and its wings
  for (const [x0, x1] of [[70, 92], [166, 190]]) for (let x = x0; x < x1; x += 6) if (x > xa && x + 5 < xb2) for (const sg of [-1, 1]) o.push(box(-(x + 4.6) * U, -x * U, (sg * (BH2 - 1.4) - 0.7) * U, (sg * (BH2 - 1.4) + 0.7) * U, (dk(x) + 5.9) * U, (dk(x) + 6.9) * U, "#f4f1e8", { mat: "paint", bevel: 0.12, xhide: true }));      // boats
  for (const [x, h] of [[38, 62], [213, 60]]) if (x > xa && x < xb2) o.push(tube([[-x * U, 0, dk(x) * U], [-(x + 4.5) * U, 0, h * U]], [0.42, 0.16], "#8a6a3c", { seg: 7, mat: "satin", xhide: true }));
  FUNNELS.forEach((x, i) => { if (x > xa && x < xb2 && !fallen[i]) o.push(...funnelParts(x)); });
  if (lightsOn) for (const [z, x0, x1, inset] of [[TD + 3.6, 20, 250, 0], [TD + 6.3, 14, 255, 0], [23.9, 60, 204, 0.42], [26.8, 63, 198, 1.52]]) for (let x = Math.max(x0, xa + 1); x < Math.min(x1, xb2 - 4); x += 5.5) for (const sg of [-1, 1]) { const b = (z < 20 ? halfB(x + 1.5, z) : halfB(x + 1.5, 20)) - inset; o.push(box(-(x + 3.4) * U, -x * U, (sg * b - 0.06) * U + (sg > 0 ? 0 : -0.03), (sg * b + 0.06) * U + (sg > 0 ? 0.03 : 0), (z - 0.22) * U, (z + 0.22) * U, C_LAMP, { flat: true, bevel: 0, emit: [C_LAMP, lightTheme ? 0.15 : 0.9], xhide: true })); }
  return o;
}
function funnelParts(x, own) {
  const z0 = (deckH(x) + 2.76 + 7.6) * U, z1 = SH.FUN * U, rk = 4.2 * U, xb = own ? 0 : -x * U, sh = { shell: !own };
  return [tube([[xb, 0, z0], [xb - rk * 0.74, 0, z0 + (z1 - z0) * 0.74]], 3.3 * U, C_BUFF, { seg: 16, mat: "paint", ...sh }), tube([[xb - rk * 0.74, 0, z0 + (z1 - z0) * 0.74], [xb - rk, 0, z1]], 3.36 * U, "#141416", { seg: 16, mat: "paint", ...sh })];
}
// rudder and the three screws
function sternGear(xa, xb2) {
  const o = []; if (xb2 < LOA - 2) return o;
  o.push(prism([[-(LOA - 9) * U, 0.3 * U], [-(LOA - 2.5) * U, 0.3 * U], [-(LOA - 2.2) * U, 9.5 * U], [-(LOA - 8.4) * U, 9.5 * U]], "y", -0.35 * U, 0.35 * U, C_RED, { mat: "paint" }));
  for (const [x, y, z, r] of [[LOA - 11, 0, 2.6, 2.5], [LOA - 21, -5.4, 3.6, 3.5], [LOA - 21, 5.4, 3.6, 3.5]]) { o.push(lathe([[0, 0], [0.55 * U, 0.3 * U], [0.55 * U, 1.4 * U], [0, 1.7 * U]], "#b08d3c", { c: [-(x + 1.2) * U, y * U, z * U], axis: "x", seg: 8, mat: "gold" })); for (let b = 0; b < 3; b++) { const a = b * 2.094 + x; o.push(tris([[[-(x) * U, y * U, z * U], [-(x - 0.5) * U, (y + r * Math.cos(a - 0.35)) * U, (z + r * Math.sin(a - 0.35)) * U], [-(x + 0.5) * U, (y + r * Math.cos(a + 0.35)) * U, (z + r * Math.sin(a + 0.35)) * U]]], "#c9a24a", { mat: "gold" })); } }
  return o;
}
// inside, for the x-ray: the fifteen bulkheads, each to its own height, and the boilers
function innards(xa, xb2) {
  const o = [];
  for (const bk of BULK) if (bk.xb > xa + 1 && bk.xb < xb2 - 1 && !bk.gone) {
    const k = keelH(bk.xb), zs = [k + 0.5, k + 1.7, 3.6, 6, 8.4, 11, 13.5].filter((z) => z > k + 0.3 && z < bk.top - 0.4), ring = [[0, k * U]];
    for (const z of zs) ring.push([-halfB(bk.xb, z) * 0.98 * U, z * U]); ring.push([-halfB(bk.xb, bk.top) * 0.98 * U, bk.top * U], [halfB(bk.xb, bk.top) * 0.98 * U, bk.top * U]); for (let q = zs.length - 1; q >= 0; q--) ring.push([halfB(bk.xb, zs[q]) * 0.98 * U, zs[q] * U]);
    if (halfB(bk.xb, bk.top) > 0.5) o.push(prism(ring, "x", -(bk.xb + 0.22) * U, -(bk.xb - 0.22) * U, bk.deck === "E" ? "#e2b24c" : "#9aa3ad", { mat: "steel", bevel: 0 }));
  }
  for (let i = 4; i <= 9; i++) { const c = COMP[i]; if (c.xm < xa || c.xm > xb2) continue; const n = i === 9 ? 1 : 2; for (let r = 0; r < n; r++) for (const y of [-7.6, -2.6, 2.6, 7.6]) { const x = c.x0 + (c.x1 - c.x0) * ((r + 0.5) / n) + (S && S.boilersLoose ? -Math.min(6, S.boilerSlide || 0) : 0); o.push(lathe([[0, 0], [2.3 * U, 0.2 * U], [2.3 * U, 5.6 * U], [0, 5.8 * U]], "#4a4744", { c: [-(x + 2.9) * U, y * U, 4.4 * U], axis: "x", seg: 10, mat: "iron" })); } }
  for (const [x0, x1, col] of [[162, 175, "#5b6068"], [181, 190, "#6a6258"]]) if ((x0 + x1) / 2 > xa && (x0 + x1) / 2 < xb2) for (const y of [-5.5, 5.5]) o.push(box(-x1 * U, -x0 * U, (y - 3) * U, (y + 3) * U, 2.2 * U, 12.5 * U, col, { mat: "iron", bevel: 0.2 }));
  return o;
}
// 3x4 matrix that puts a body's local mesh (x = -xb, y to starboard, z above keel, all in stage units) into the tank. Positive roll puts the starboard rail down.
function bodyMatrix(b, sp, roll) {
  const th = b.th, ps = sp.psi + (b.yaw || 0), ph = roll + (b.rollX || 0), ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ps), sp2 = Math.sin(ps), cr = Math.cos(ph), sr = Math.sin(ph);
  // local (x, y, z) -> forward f = x, then roll about x, pitch (bow down), yaw
  const m = [ct * cp, sr * st * cp - cr * sp2, cr * st * cp + sr * sp2, ct * sp2, sr * st * sp2 + cr * cp, cr * st * sp2 - sr * cp, -st, sr * ct, cr * ct, 0, 0, 0];
  m[1] = -m[1]; m[3] = -m[3]; m[5] = -m[5]; m[7] = -m[7];      // the stage's y runs to starboard, the sums' Y to port: same turn, seen the right way round
  const cg = toStage(sp.X + b.X * Math.cos(sp.psi), sp.Y + b.X * Math.sin(sp.psi), b.zc), fx = b.xcg * U;
  m[9] = cg[0] + m[0] * fx; m[10] = cg[1] + m[3] * fx; m[11] = cg[2] + m[6] * fx;
  return m;
}
const applyM = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[9], m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[10], m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[11]];
// the iceberg: slices stacked from the keel of the ice up to its peaks. Rings in metres about its own centre.
// Where the hull has bitten in (bg.cr) or a slab has come away (bg.cal) the ice is cut back to that face, top to bottom: what was above a gouge falls.
const winMax = (a, k, w) => { let m = 0; for (let j = -w; j <= w; j++) m = Math.max(m, a[(k + j + NK) % NK]); return m; };
function bergParts(bg, tilt) {
  const NP = 90, rings = [], vcol = [], dd = Math.min(bg.draft, PH.DEPTH - 9), rn2 = mulberry(77 + Math.round(bg.size * 10)), peaks = [0, 1, 2].map(() => [rn2() * 6.283, 0.5 + rn2() * 0.5]);
  const lv = [[-dd, 0.35, 0], [-dd * 0.8, 0.72, 0], [-dd * 0.5, 0.98, 0], [-dd * 0.22, 1.02, 0], [-Math.min(dd * 0.1, 9), 1, 0], [-0.8, 1, 0], [0.9, 1, 1], [bg.hgt * 0.3, 0.86, 1], [bg.hgt * 0.62, 0.6, 1], [bg.hgt * 0.86, 0.33, 1], [bg.hgt, 0.1, 1]];
  const cb = Math.cos(bg.psi), sb = Math.sin(bg.psi), c0 = toStage(bg.X, bg.Y, bg.bob || 0), rU = bg.rmax * U, inside = Math.min(c0[0] - TK.x0, TK.x1 - c0[0]), lm = 0.2 + 0.8 * sstep(-0.7 * rU, 0.45 * rU, inside);      // it looms up out of the dark as it comes into the tank
  if (inside < -0.75 * rU) return [];
  const xr = E.xrayOn, cal = bg.cal, crk = new Set((bg.cracks || []).map((k) => Math.round((k / NK) * NP) % NP));
  const put = (lx, ly, z) => [Math.min(TK.x1 - 0.05, Math.max(TK.x0 + 0.05, c0[0] + (lx * cb - ly * sb) * U * lm + z * lm * U * tilt[0])), Math.min(TK.y1 - 0.05, Math.max(TK.y0 + 0.05, c0[1] - (lx * sb + ly * cb) * U * lm + z * lm * U * tilt[1])), Math.max(ZF + 0.3, c0[2] + z * lm * U)];
  lv.forEach(([z, f, up], li) => {
    const ring = [], cols = [];
    for (let p = 0; p < NP; p++) {
      const k = Math.round((p / NP) * NK) % NK, a = (k / NK) * 6.283, slab = cal ? cal[k] * (z < -dd * 0.6 ? 0.5 : 1) : 0;
      let ff = f; if (up && li > 6) { for (const [pa, ph2] of peaks) ff += 0.28 * ph2 * Math.max(0, Math.cos(a - pa)) * (li - 6) * 0.25; ff *= 0.9 + 0.25 * hash1(p * 3.7 + li * 1.9); } else if (!up) ff *= 0.92 + 0.16 * hash1(p * 2.3 + li * 5.1);
      const base = up ? bg.R[k] : bg.R[k] + bg.ext[k] * (z > -14 ? 1 : Math.max(0, 1 + (z + 14) / 30)), bite = (up ? winMax(bg.cr[1], k, 2) : z > -13 ? winMax(bg.cr[0], k, 2) : 0) + slab;
      let r = base * ff, cut = 0; if (bite > 0.25) { const face = base - bite; if (face < r) { cut = r - face; r = face - Math.min(2.2, cut * 0.35) * hash1(p * 5.9 + li * 3.3); } }
      const crack = crk.has(p) && li > 2; if (crack) r *= 0.955;
      r = Math.max(0.3, r); const q = put(r * Math.cos(a), r * Math.sin(a), z);
      ring.push(q); cols.push(crack ? (up ? "#7fb9d8" : "#4f93b8") : cut > 0.3 ? (up ? (hash1(p * 1.3 + li * 2.7) > 0.5 ? "#a8dcf4" : "#c2e9fa") : "#69b3d8") : up ? (hash1(p * 1.7 + li) > 0.5 ? "#eef6fb" : "#dcebf5") : "#8fc4dc");
    }
    rings.push(ring.reverse()); vcol.push(cols.reverse());
  });
  const out = [loft(rings, "#e8f2f8", { vcol, crease: 0.985, mat: "satin", rough: 0.5, cap: "#eef6fb", shell: true })];
  if (xr) {      // glass, with what the hit has done to the inside of it: the bruise where it was struck and the cracks running in from there
    const sheet = (k, depth, col, op) => { const a = (k / NK) * 6.283, ca = Math.cos(a), sa = Math.sin(a), R = bg.R[k], r1 = R * 0.97, r0 = Math.max(0.1, 1 - depth) * R, zt = bg.hgt * 0.55, zb = -Math.min(dd * 0.55, 60), A = put(r1 * ca, r1 * sa, 1), B = put(r1 * 0.75 * ca, r1 * 0.75 * sa, zt), C = put(r0 * ca, r0 * sa, zt * 0.7), Dd = put(r0 * ca, r0 * sa, zb), Ee = put(r1 * ca, r1 * sa, zb * 0.8); out.push(tris([[A, B, C], [A, C, Dd], [A, Dd, Ee]], col, { flat: true, opacity: op, emit: [col, 0.8], mat: "matte" })); };
    for (const k of bg.cracks || []) sheet(k, 0.35 + 0.5 * hash1(k * 0.37), "#8fe9ff", 0.42);
    let kc = -1, best = 0.3; for (let k = 0; k < NK; k++) { const v = Math.max(bg.cr[0][k], bg.cr[1][k]); if (v > best) { best = v; kc = k; } }
    if (kc >= 0) { const a = (kc / NK) * 6.283, R = bg.R[kc] - best, rr = Math.min(R * 0.6, 4 + best * 2.2), o = [(R - rr * 0.4) * Math.cos(a), (R - rr * 0.4) * Math.sin(a)], pts = [], n = 9; for (let i = 0; i < n; i++) { const t = (i / n) * 6.283, w = rr * (0.7 + 0.5 * hash1(i * 3.1 + kc)); pts.push([put(o[0] + Math.cos(t) * w * Math.cos(a + 1.5708), o[1] + Math.cos(t) * w * Math.sin(a + 1.5708), Math.sin(t) * w * 0.7 - 2), put(o[0] - rr * 1.3 * Math.cos(a), o[1] - rr * 1.3 * Math.sin(a), -2)]); }
      const fan = [], tip = put(o[0] + rr * 0.4 * Math.cos(a), o[1] + rr * 0.4 * Math.sin(a), -2); for (let i = 0; i < n; i++) { const q0 = pts[i][0], q1 = pts[(i + 1) % n][0]; fan.push([tip, q0, q1], [pts[i][1], q1, q0]); } out.push(tris(fan, "#ffffff", { flat: true, opacity: 0.5, emit: ["#dff6ff", bg.F > 0 ? 0.9 : 0.4], mat: "matte" })); }
  }
  return out;
}
// a lump of ice that has come away: a rough rounded block, most of it under the water
function lumpParts(seed, r) {
  const rings = [], vcol = [], NPL = 9, prof = [[-0.95, 0.3], [-0.6, 0.8], [-0.15, 1], [0.2, 0.9], [0.45, 0.55], [0.6, 0.15]];
  prof.forEach(([z, f], li) => { const ring = [], cols = []; for (let p = 0; p < NPL; p++) { const a = (p / NPL) * 6.283, rr = r * f * (0.72 + 0.5 * hash1(seed * 1.7 + p * 3.3 + li * 0.9)); ring.push([rr * Math.cos(a) * 1.25, rr * Math.sin(a), z * r * 0.8]); cols.push(z > 0.15 ? (hash1(seed + p + li * 2.1) > 0.5 ? "#eef6fb" : "#d4e9f5") : "#9fd0e6"); } rings.push(ring); vcol.push(cols); });
  return [loft(rings, "#e8f2f8", { vcol, crease: 0.985, mat: "satin", cap: "#eef6fb" })];
}
