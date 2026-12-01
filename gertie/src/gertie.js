// ===================== Gertie: Dame Gertrude Brisket-Kilolitre III, Chief Safety Officer, GBKL =====================
// One model, the same in every figure. Everything is in metres in her own frame: x towards her nose, z up, and (the stage
// being left-handed) +y is her RIGHT side. The origin is on the ground between her four feet.
const GERTIE = {
  MASS: 680, WITHERS: 1.47,            // a mature Holstein: about 1,500 lb and 58 in at the shoulder (Oklahoma State University, Breeds of Livestock)
  LENGTH: 2.43,                        // nose to rump on this model: an estimate, not a measured Holstein
  COM: [0.04, 0, 0.95],                // centre of mass: a little ahead of the middle (cattle carry more on the front feet) and below mid-barrel. Estimate.
  HOOF_R: 0.065, HAT_MASS: 0.4,
};
const G_COL = { white: "#f3f0e8", black: "#1d1c20", pink: "#eea0aa", udder: "#f2b3b6", hoof: "#2b2622", hat: "#f8f8f3", vest: "#ff6a12", strip: "#e6ecef", tag: "#ffd31c", ink: "#16161a", eye: "#f6f4ee", lid: "#4b4753" };
const G_N = 2.3; // how square her cross-section is (2 would be an ellipse)
// the barrel, tail end to chest: x, height of the centre, half width, half height
const G_TORSO = [[-0.93, 1.23, 0.04, 0.06], [-0.905, 1.21, 0.12, 0.16], [-0.84, 1.17, 0.2, 0.26], [-0.74, 1.12, 0.255, 0.335], [-0.57, 1.08, 0.29, 0.385], [-0.32, 1.04, 0.34, 0.42], [-0.05, 1.03, 0.36, 0.42], [0.23, 1.04, 0.335, 0.41], [0.46, 1.07, 0.275, 0.4], [0.64, 1.09, 0.24, 0.375], [0.76, 1.11, 0.18, 0.29], [0.82, 1.13, 0.1, 0.17], [0.845, 1.14, 0.035, 0.06]];
const G_NECK = [[0, 0.16, 0.27], [0.35, 0.145, 0.22], [0.7, 0.125, 0.165], [1, 0.11, 0.125]];           // along the neck: how far, half width, half height
const G_HEAD = [[0, 0.03, 0.03], [0.05, 0.1, 0.09], [0.14, 0.125, 0.115], [0.3, 0.13, 0.125], [0.52, 0.108, 0.108], [0.74, 0.088, 0.088], [0.9, 0.092, 0.082], [0.975, 0.075, 0.066], [1, 0.03, 0.028]];
const G_POSE = {
  stand: { dz: 0, low: 1, hoofY: 0.2, poll: [1.06, 1.4], muz: [1.5, 1.12] },
  brace: { dz: -0.065, low: 1, hoofY: 0.5, poll: [1.1, 1.27], muz: [1.56, 1.03] },
  lie: { dz: -0.673, low: 0.85, hoofY: 0.3, poll: [1.02, 1.02], muz: [1.46, 0.76], lie: true },
  ball: { ball: true, R: 0.5455, zc: 0.5455 + 0.07 },   // the spherical cow: 680 kg at the density of water is a ball 1.09 m across
};
const gSgnPow = (c, e) => (c < 0 ? -Math.pow(-c, e) : Math.pow(c, e));
const gMix = (a, b, t) => { const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, "0")).join(""); };
const gSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], gAdd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const gCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const gNorm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
// smooth interpolation down a table of rows whose first entry is the thing looked up
function gRow(T, x) {
  const n = T.length; if (x <= T[0][0]) return T[0]; if (x >= T[n - 1][0]) return T[n - 1];
  let i = 0; while (T[i + 1][0] < x) i++;
  const p0 = T[Math.max(0, i - 1)], p1 = T[i], p2 = T[i + 1], p3 = T[Math.min(n - 1, i + 2)], h = p2[0] - p1[0], t = (x - p1[0]) / h, t2 = t * t, t3 = t2 * t, out = [x];
  for (let k = 1; k < p1.length; k++) { const m1 = ((p2[k] - p0[k]) / (p2[0] - p0[0])) * h, m2 = ((p3[k] - p1[k]) / (p3[0] - p1[0])) * h; out.push(Math.max(0.01, (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2)); }
  return out;
}
// a mesh from a grid of points fn(i, j): smooth normals from the neighbours, turned to face away from the middle of each row
function gGrid(nu, nv, fn, wrap, mid) {
  const P = [], N = [], I = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) P.push(fn(i, j));
  const at = (i, j) => P[Math.min(nu - 1, Math.max(0, i)) * nv + (wrap ? (j + nv) % nv : Math.min(nv - 1, Math.max(0, j)))];
  for (let i = 0; i < nu; i++) { const c = mid ? mid(i) : null; for (let j = 0; j < nv; j++) { if (!c) { N.push(gNorm(gCross(gSub(at(i + 1, j), at(i - 1, j)), gSub(at(i, j + 1), at(i, j - 1))))); continue; } const cr = gCross(gSub(at(i + 1, j), at(i - 1, j)), gSub(at(i, j + 1), at(i, j - 1))); let n = gNorm(cr); const p = P[i * nv + j], d = gSub(p, c); if (Math.hypot(d[0], d[1], d[2]) < 1e-6) n = gNorm(gSub(c, mid(i === 0 ? 1 : i - 1))); else if (Math.hypot(cr[0], cr[1], cr[2]) < 1e-12) n = gNorm(d); else if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) n = [-n[0], -n[1], -n[2]]; N.push(n); } }
  const jn = wrap ? nv : nv - 1;
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < jn; j++) { const a = i * nv + j, b = i * nv + ((j + 1) % nv), c = (i + 1) * nv + ((j + 1) % nv), d = (i + 1) * nv + j; I.push(a, b, c, a, c, d); }
  return { P, N, I };
}
// a limb: rings round a bent line, closed at both ends
function gLimb(pts, rad, seg) {
  const m = pts.length, F = []; let t0 = gNorm(gSub(pts[1], pts[0])), nn = Math.abs(t0[2]) < 0.9 ? gNorm(gCross(t0, [0, 0, 1])) : gNorm(gCross(t0, [1, 0, 0]));
  for (let i = 0; i < m; i++) { const t = gNorm(gSub(pts[Math.min(m - 1, i + 1)], pts[Math.max(0, i - 1)])), d = nn[0] * t[0] + nn[1] * t[1] + nn[2] * t[2]; nn = gNorm([nn[0] - t[0] * d, nn[1] - t[1] * d, nn[2] - t[2] * d]); F.push([nn, gCross(t, nn)]); }
  return gGrid(m + 2, seg, (i, j) => { const k = Math.min(m - 1, Math.max(0, i - 1)), r = i === 0 || i === m + 1 ? 0 : rad[k], a = (j / seg) * Math.PI * 2, f = F[k]; return gAdd(gAdd(pts[k], f[0], Math.cos(a) * r), f[1], Math.sin(a) * r); }, true, (i) => pts[Math.min(m - 1, Math.max(0, i - 1))]);
}
// ear clipping, then keep halving any edge longer than lmax so that the patch can follow a curved hide
function gPatchTris(poly, lmax) {
  const n = poly.length, cz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0, idx = poly.map((_, i) => i), tris = []; let guard = n * n;
  while (idx.length > 3 && guard-- > 0) {
    let found = false;
    for (let k = 0; k < idx.length; k++) {
      const m = idx.length, ia = idx[(k + m - 1) % m], ib = idx[k], ic = idx[(k + 1) % m], a = poly[ia], b = poly[ib], c = poly[ic], z = cz(a, b, c);
      if (ccw ? z <= 1e-12 : z >= -1e-12) continue;
      let inside = false;
      for (let j = 0; j < m && !inside; j++) { const q = idx[j]; if (q === ia || q === ib || q === ic) continue; const p = poly[q], d1 = cz(a, b, p), d2 = cz(b, c, p), d3 = cz(c, a, p); if (ccw ? d1 >= 0 && d2 >= 0 && d3 >= 0 : d1 <= 0 && d2 <= 0 && d3 <= 0) inside = true; }
      if (inside) continue;
      tris.push([a, b, c]); idx.splice(k, 1); found = true; break;
    }
    if (!found) { tris.push([poly[idx[0]], poly[idx[1]], poly[idx[2]]]); idx.splice(1, 1); }
  }
  if (idx.length === 3) tris.push([poly[idx[0]], poly[idx[1]], poly[idx[2]]]);
  const out = [], l2 = lmax * lmax, d2 = (a, b) => (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]);
  while (tris.length) { const t = tris.pop(), e = [d2(t[0], t[1]), d2(t[1], t[2]), d2(t[2], t[0])], k = e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2; if (e[k] <= l2) { out.push(t); continue; } const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; tris.push([a, mid, c], [mid, b, c]); }
  return out;
}
// flat 2D triangles laid on a surface: map(u, v) gives [point, normal]
function gDecal(tris, map, off) {
  const P = [], N = [], I = [];
  for (const t of tris) for (const q of t) { const r = map(q[0], q[1]); I.push(P.length); P.push(gAdd(r[0], r[1], off)); N.push(r[1]); }
  return { P, N, I };
}
// a line of a given width as 2D triangles (for the lettering)
function gStroke(pts, hw) { const out = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * hw, ny = (dx / l) * hw, ex = (dx / l) * hw * 0.5, ey = (dy / l) * hw * 0.5; const p0 = [a[0] - ex + nx, a[1] - ey + ny], p1 = [a[0] - ex - nx, a[1] - ey - ny], p2 = [b[0] + ex - nx, b[1] + ey - ny], p3 = [b[0] + ex + nx, b[1] + ey + ny]; out.push([p0, p1, p2], [p0, p2, p3]); } return out; }
const gArc = (cx, cy, rx, ry, a0, a1, step) => { const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step)), out = []; for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return out; };
// "CSO" as strokes in a box 1 wide and 1.5 high per letter
const G_CSO = [[gArc(0.5, 0.75, 0.46, 0.7, 48, 312, 14)], [gArc(0.5, 1.1, 0.4, 0.36, 15, 270, 14), gArc(0.5, 0.39, 0.42, 0.36, 90, -168, 14)], [gArc(0.5, 0.75, 0.46, 0.7, 0, 360, 14)]];
const G_FONT = { G: ".###.#...##....#.####...##...#.###.", B: "####.#...##...#####.#...##...#####.", K: "#...##..#.#.#..##...#.#..#..#.#...#", L: "#....#....#....#....#....#....#####", 0: ".###.#...##..###.#.###..##...#.###.", 3: "####.....#....#.###.....#....#####." };
// text as little squares, for the ear tag: returns 2D triangles with the text centred on (0, 0), px = size of one square
function gPixelText(str, px) {
  const out = [], w = str.length * 6 - 1; let x0 = (-w * px) / 2;
  for (const ch of str) { const g = G_FONT[ch]; if (g) for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r * 5 + c] === "#") { const x = x0 + c * px, y = (3.5 - r) * px; out.push([[x, y], [x + px, y], [x + px, y - px]], [[x, y], [x + px, y - px], [x, y - px]]); } x0 += 6 * px; }
  return out;
}

// everything about one pose: where the parts are, the meshes, and the same shape as a solid for the wind tunnel
function gertieKit(poseName, U) {
  const ps = G_POSE[poseName], kit = { pose: poseName, U }, S = (p) => [p[0] * U, p[1] * U, p[2] * U];
  const skin = [], extra = [];   // skin takes the pressure paint; extra (kit, eyes, hooves) keeps its own colours
  const addSkin = (g, col, vcol, o) => skin.push({ g, col, vcol, o: o || {} });
  const part = (g, col, o) => Object.assign({ mesh: g.P.map(S), idx: g.I, norm: g.N, col }, o || {});
  const prims = [];              // capsules [a, b, ra, rb] and ellipsoids [c, rx, ry, rz] for the solid
  let torsoF = null, flank = null, back = null;
  if (ps.ball) {
    const R = ps.R, zc = ps.zc, C = [0, 0, zc];
    kit.ball = { R, c: C };
    const g = gGrid(33, 48, (i, j) => { const f = (i / 32) * Math.PI, a = (j / 48) * Math.PI * 2; return [-R * Math.cos(f), R * Math.sin(f) * Math.cos(a), zc + R * Math.sin(f) * Math.sin(a)]; }, true, () => C);
    addSkin(g, G_COL.white);
    torsoF = (x, y, z) => (x * x + y * y + (z - zc) * (z - zc)) / (R * R) - 1;
    flank = (x, z, side) => { const q = R * R - x * x - (z - zc) * (z - zc), y = side * Math.sqrt(Math.max(0.0004, q)), p = [x, y, z]; return [p, gNorm(gSub(p, C))]; };
    back = (x, y) => { const q = R * R - x * x - y * y, p = [x, y, zc + Math.sqrt(Math.max(0.0004, q))]; return [p, gNorm(gSub(p, C))]; };
    kit.front = (y, z) => { const q = R * R - y * y - (z - zc) * (z - zc), p = [Math.sqrt(Math.max(0.0004, q)), y, z]; return [p, gNorm(gSub(p, C))]; };
    kit.hatSeat = { o: [0.06, 0, zc + R - 0.005], ex: gNorm([1, 0, -0.11]), ey: [0, 1, 0], ez: gNorm([0.11, 0, 1]) };
    kit.tailRoot = [-R + 0.01, 0, zc + 0.12];
    kit.stance = { halfY: 0.3, xFront: 0.3, xRear: -0.3, comX: 0, comZ: zc };   // she sits in a ring 0.6 m across
    kit.top = zc + R;
  } else {
    const dz = ps.dz, low = ps.low;
    const tor = (x) => { const r = gRow(G_TORSO, x); return [r[1] + dz, r[2], r[3]]; };
    const X0 = G_TORSO[0][0], X1 = G_TORSO[G_TORSO.length - 1][0];
    torsoF = (x, y, z) => { if (x < X0 || x > X1) return 1; const t = tor(x), b = z < t[0] ? t[2] * low : t[2]; return Math.pow(Math.abs(y / t[1]), G_N) + Math.pow(Math.abs((z - t[0]) / b), G_N) - 1; };
    const grad = (p) => { const h = 0.002, f = torsoF; return gNorm([f(p[0] + h, p[1], p[2]) - f(p[0] - h, p[1], p[2]), f(p[0], p[1] + h, p[2]) - f(p[0], p[1] - h, p[2]), f(p[0], p[1], p[2] + h) - f(p[0], p[1], p[2] - h)]); };
    flank = (x, z, side) => { const xx = Math.min(X1 - 0.02, Math.max(X0 + 0.02, x)), t = tor(xx), b = z < t[0] ? t[2] * low : t[2], q = Math.min(0.97, Math.abs((z - t[0]) / b)), p = [x, side * t[1] * Math.pow(1 - Math.pow(q, G_N), 1 / G_N), t[0] + (z < t[0] ? -1 : 1) * q * b]; return [p, grad(p)]; };
    back = (x, y) => { const xx = Math.min(X1 - 0.02, Math.max(X0 + 0.02, x)), t = tor(xx), q = Math.min(0.97, Math.abs(y / t[1])), p = [x, (y < 0 ? -1 : 1) * q * t[1], t[0] + t[2] * Math.pow(1 - Math.pow(q, G_N), 1 / G_N)]; return [p, grad(p)]; };
    const torsoPt = (x, a) => { const t = tor(x), c = Math.cos(a), s = Math.sin(a); return [x, t[1] * gSgnPow(c, 2 / G_N), t[0] + (s < 0 ? t[2] * low : t[2]) * gSgnPow(s, 2 / G_N)]; };
    kit.torsoPt = torsoPt;
    const NU = 46, xs = []; for (let i = 0; i < NU; i++) { const u = i / (NU - 1), e = 0.5 - 0.5 * Math.cos(u * Math.PI); xs.push(X0 + (X1 - X0) * (0.55 * u + 0.45 * e)); }
    addSkin(gGrid(NU, 44, (i, j) => torsoPt(xs[i], (j / 44) * Math.PI * 2), true, (i) => [xs[i], 0, tor(xs[i])[0]]), G_COL.white);
    // neck and head
    const A = [0.7, 0, 1.16 + dz], P0 = [ps.poll[0], 0, ps.poll[1]], P1 = [ps.muz[0], 0, ps.muz[1]];
    const axisMesh = (a, b, T, nu, nv, upSign) => { const d = gSub(b, a), len = Math.hypot(d[0], d[1], d[2]), e = gNorm(d), up = [-e[2] * upSign, 0, e[0] * upSign]; return { len, e, up, g: gGrid(nu, nv, (i, j) => { const t = T[0][0] + ((T[T.length - 1][0] - T[0][0]) * i) / (nu - 1), r = gRow(T, t), f = (j / nv) * Math.PI * 2, c = gAdd(a, e, t * len); return gAdd(gAdd(c, [0, 1, 0], r[1] * gSgnPow(Math.cos(f), 0.9)), up, r[2] * gSgnPow(Math.sin(f), 0.9)); }, true, (i) => gAdd(a, e, ((T[0][0] + ((T[T.length - 1][0] - T[0][0]) * i) / (nu - 1)) * len))) }; };
    const neck = axisMesh(A, P0, G_NECK, 8, 22, 1); addSkin(neck.g, G_COL.black);
    const head = axisMesh(P0, P1, G_HEAD, 22, 26, 1), hNU = 22, hNV = 26, hcol = [];
    for (let i = 0; i < hNU; i++) for (let j = 0; j < hNV; j++) { const t = i / (hNU - 1), f = (j / hNV) * 360, off = Math.abs(f - 90), w = t < 0.12 ? 0 : 13 + 34 * Math.min(1, Math.max(0, (t - 0.12) / 0.6)); hcol.push(t > 0.86 ? G_COL.pink : off < w ? G_COL.white : G_COL.black); }
    addSkin(head.g, G_COL.black, hcol);
    const hp = (t, f, out) => { const r = gRow(G_HEAD, t), a = (f * Math.PI) / 180, c = gAdd(P0, head.e, t * head.len), p = gAdd(gAdd(c, [0, 1, 0], r[1] * gSgnPow(Math.cos(a), 0.9)), head.up, r[2] * gSgnPow(Math.sin(a), 0.9)); return gAdd(p, gNorm(gSub(p, c)), out || 0); };
    kit.headPt = hp;
    prims.push({ cap: [A, P0, 0.2, 0.12] }, { cap: [gAdd(P0, head.e, 0.1), gAdd(P0, head.e, head.len - 0.09), 0.125, 0.085] });
    // eyes with heavy lids, nostrils, ears
    for (const s of [-1, 1]) {
      const f = s > 0 ? 36 : 144, eye = hp(0.37, f, -0.012), outw = gNorm(gSub(hp(0.37, f, 0.05), eye));
      extra.push({ sphere: S(eye), r: 0.04 * U, col: G_COL.eye, lat: 10, lon: 14, mat: "gloss" });
      (kit.eyes = kit.eyes || []).push({ c: eye, up: head.up, r: 0.0445 });
      extra.push({ sphere: S(gAdd(gAdd(eye, outw, 0.019), head.e, 0.005)), r: 0.024 * U, col: "#0c0c0e", lat: 8, lon: 12, mat: "gloss" });
      extra.push({ sphere: S(gAdd(eye, head.up, 0.03)), r: 0.0445 * U, col: G_COL.lid, lat: 10, lon: 14 });           // the lid: well down, always
      extra.push({ sphere: S(hp(0.985, s > 0 ? 35 : 145, -0.012)), r: 0.016 * U, col: "#5a2e36", lat: 5, lon: 8 });
      const er = hp(0.07, s > 0 ? 18 : 162, -0.02), tip = gAdd(gAdd(er, [0, s, 0], 0.17), [-0.5, 0, 0.12], 0.14), mid = gAdd(gAdd(er, [0, s, 0], 0.1), [-0.5, 0, 0.12], 0.07);
      const ear = gLimb([er, mid, tip], [0.045, 0.06, 0.02], 10); for (const p of ear.P) { const d = gSub(p, mid), k = d[0] * 0.82 + d[1] * s * 0.57; p[0] -= 0.82 * k * 0.55; p[1] -= s * 0.57 * k * 0.55; }
      addSkin(ear, G_COL.black);
      if (s < 0) kit.tagAt = { o: gAdd(mid, [0, 0, 1], -0.085), n: gNorm([0.82, -0.57, 0]), top: mid };
    }
    // legs and feet
    const hy = ps.hoofY, legs = [];
    for (const s of [-1, 1]) {
      if (ps.lie) { legs.push([[0.58, s * 0.2, 0.3], [0.98, s * 0.25, 0.1], [0.66, s * 0.31, 0.07], [0.58, s * 0.32, 0.06]], [[-0.5, s * 0.3, 0.3], [-0.12, s * 0.43, 0.11], [-0.5, s * 0.47, 0.07], [-0.58, s * 0.47, 0.06]]); continue; }
      const sh = [0.6, s * 0.17, 0.82 + dz], hf = [0.6, s * hy, 0];
      legs.push([sh, gAdd(sh, gSub(hf, sh), 0.5), gAdd(sh, gSub(hf, sh), 0.84), gAdd(hf, [0, 0, 1], 0.09)]);
      const hip = [-0.55, s * 0.2, 0.9 + dz], hh = [-0.64, s * hy, 0];
      legs.push([hip, [-0.75, s * (0.2 + (hy - 0.2) * 0.45), 0.52 + dz * 0.5], [-0.665, s * (0.2 + (hy - 0.2) * 0.86), 0.15], gAdd(hh, [0, 0, 1], 0.09)]);
    }
    legs.forEach((L, k) => { const hind = k % 2 === 1, rad = hind ? [0.105, 0.062, 0.05, 0.058] : [0.095, 0.06, 0.048, 0.058]; addSkin(gLimb(L, rad, 12), G_COL.white); for (let i = 0; i < 3; i++) prims.push({ cap: [L[i], L[i + 1], rad[i], rad[i + 1]], limb: 1 }); const f = L[3], g = ps.lie ? gAdd(f, gNorm(gSub(L[3], L[2])), 0.09) : [f[0], f[1], 0]; extra.push(part(gLimb([f, g], [0.062, 0.07], 12), G_COL.hoof, { mat: "satin" })); prims.push({ cap: [f, g, 0.066, 0.07], limb: 1 }); });
    // udder
    const ud = [-0.4, 0, 0.6 + dz + (ps.lie ? 0.1 : 0)];
    if (!ps.lie) { addSkin(gGrid(11, 16, (i, j) => { const f = (i / 10) * Math.PI, a = (j / 16) * Math.PI * 2; return [ud[0] - 0.24 * Math.cos(f), ud[1] + 0.19 * Math.sin(f) * Math.cos(a), ud[2] + 0.17 * Math.sin(f) * Math.sin(a)]; }, true, () => ud), G_COL.udder); for (const sx of [-0.09, 0.09]) for (const sy of [-0.08, 0.08]) extra.push(part(gLimb([[ud[0] + sx, sy, ud[2] - 0.13], [ud[0] + sx, sy, ud[2] - 0.215]], [0.022, 0.017], 8), G_COL.pink)); prims.push({ ell: [ud, 0.24, 0.19, 0.17] }); }
    { const t = 0.05, o = gAdd(gAdd(P0, head.e, t * head.len), head.up, 0.092), ex = gNorm([head.e[0] + (1 - head.e[0]) * 0.65, 0, head.e[2] * 0.35]); kit.hatSeat = { o, ex, ey: [0, 1, 0], ez: [-ex[2], 0, ex[0]] }; }   // on her poll, tipped a third as far forward as her face
    kit.tailRoot = [-0.915, 0, 1.36 + dz];
    kit.stance = { halfY: hy + GERTIE.HOOF_R, xFront: 0.6 + GERTIE.HOOF_R, xRear: -0.64 - GERTIE.HOOF_R, comX: GERTIE.COM[0], comZ: GERTIE.COM[2] + dz * (ps.lie ? 0.86 : 1) };
    kit.top = ps.poll[1] + 0.1;
    kit.head = { P0, P1, e: head.e, up: head.up, len: head.len };
  }
  kit.flank = flank; kit.back = back; kit.torsoF = torsoF;
  kit.hull = ps.ball ? [] : [[-0.9, 0, 1.45 + ps.dz], [-0.3, 0, 1.46 + ps.dz], [0.5, 0, 1.47 + ps.dz], [ps.poll[0], 0, ps.poll[1] + 0.13], [ps.muz[0] + 0.02, 0, ps.muz[1]], [-0.05, 0.36, 1.03 + ps.dz], [-0.05, -0.36, 1.03 + ps.dz], [0.5, 0.28, 1.07 + ps.dz], [0.5, -0.28, 1.07 + ps.dz], [-0.6, 0.29, 1.08 + ps.dz], [-0.6, -0.29, 1.08 + ps.dz], [0.66, ps.hoofY + 0.07, 0], [0.66, -ps.hoofY - 0.07, 0], [-0.7, ps.hoofY + 0.07, 0], [-0.7, -ps.hoofY - 0.07, 0], [-0.93, 0, 1.2 + ps.dz]];
  // ---- her markings: Africa on the right flank, Australia on the left, and a black saddle over the rump ----
  const marks = [];
  const k1 = ps.ball ? 0.0079 : 0.0097, k2 = ps.ball ? 0.0166 : 0.0205, cx = ps.ball ? -0.06 : -0.26, cz2 = ps.ball ? ps.zc : 1.04 + ps.dz * (ps.lie ? 0.86 : 1), c27 = Math.cos((27 * Math.PI) / 180), zk = ps.lie ? 0.9 : 1;
  const afr = (lo, la) => [cx + (lo - 17) * k1, cz2 + (la - 1.3) * k1 * zk], aus = (lo, la) => [cx - (lo - 133.4) * c27 * k2, cz2 + (la + 26.4) * k2 * zk];
  for (const r of D_AFRICA) marks.push({ g: gDecal(gPatchTris(r.map((q) => afr(q[0], q[1])), 0.055), (u, v) => flank(u, v, 1), 0.004), col: G_COL.black });
  for (const r of D_AUSTRALIA) marks.push({ g: gDecal(gPatchTris(r.map((q) => aus(q[0], q[1])), 0.055), (u, v) => flank(u, v, -1), 0.004), col: G_COL.black });
  const dot = (c, side, col) => { const pts = []; for (let i = 0; i < 10; i++) pts.push([c[0] + 0.011 * Math.cos(i * 0.628), c[1] + 0.011 * Math.sin(i * 0.628)]); return { g: gDecal(gPatchTris(pts, 0.05), (u, v) => flank(u, v, side), 0.0065), col, fixed: true }; };
  marks.push(dot(afr(28.05, -26.2), 1, G_COL.white), dot(aus(115.86, -31.95), -1, G_COL.white));    // Joburg and Perth
  if (!ps.ball) { const blob = []; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, r = 0.2 + 0.035 * Math.sin(3 * a + 0.6) + 0.025 * Math.sin(5 * a); blob.push([-0.7 + r * 0.95 * Math.cos(a), r * 0.98 * Math.sin(a)]); } marks.push({ g: gDecal(gPatchTris(blob, 0.05), back, 0.004), col: G_COL.black }); }
  // ---- her kit: the hi-vis vest with two reflective strips and CSO on each side, and the yellow ear tag ----
  const vest = [];
  if (!ps.ball) {
    const band = (x0, x1, off, nx) => gGrid(nx, 40, (i, j) => { const x = x0 + ((x1 - x0) * i) / (nx - 1), a = ((-52 + (284 * j) / 39) * Math.PI) / 180, p = kit.torsoPt(x, a), t = gRow(G_TORSO, x); return gAdd(p, gNorm([0, p[1] / (t[2] * t[2]), (p[2] - t[1] - ps.dz) / (t[3] * t[3])]), off); }, false, (i) => { const x = x0 + ((x1 - x0) * i) / (nx - 1); return [x, 0, gRow(G_TORSO, x)[1] + ps.dz]; });
    vest.push(part(band(0.265, 0.775, 0.013, 14), G_COL.vest, { mat: "matte" }), part(band(0.3, 0.352, 0.017, 3), G_COL.strip, { mat: "gloss" }), part(band(0.675, 0.727, 0.017, 3), G_COL.strip, { mat: "gloss" }));
    for (const s of [-1, 1]) { const lw = 0.072, lh = 0.108, gap = 0.024, x0 = 0.513 - s * (1.5 * lw + gap), zb = 1.07 + ps.dz * (ps.lie ? 0.86 : 1) - lh / 2; let tr = []; G_CSO.forEach((strokes, k) => { for (const st of strokes) tr = tr.concat(gStroke(st.map((q) => [x0 + s * (k * (lw + gap) + q[0] * lw), zb + (q[1] * lh) / 1.5 * (ps.lie ? 0.9 : 1)]), 0.0095)); }); vest.push(part(gDecal(tr, (u, v) => flank(u, v, s), 0.0185), G_COL.ink, { mat: "matte" })); }
  } else {
    const R = ps.R, zc = ps.zc, band = (x0, x1, off, nx) => gGrid(nx, 48, (i, j) => { const x = x0 + ((x1 - x0) * i) / (nx - 1), a = (j / 48) * Math.PI * 2, r = Math.sqrt(R * R - x * x) + off; return [x, r * Math.cos(a), zc + r * Math.sin(a)]; }, true, (i) => [x0 + ((x1 - x0) * i) / (nx - 1), 0, zc]);
    vest.push(part(band(0.2, 0.42, 0.012, 8), G_COL.vest, { mat: "matte" }), part(band(0.215, 0.25, 0.016, 2), G_COL.strip, { mat: "gloss" }), part(band(0.37, 0.405, 0.016, 2), G_COL.strip, { mat: "gloss" }));
    for (const s of [-1, 1]) { const lw = 0.03, lh = 0.05, gap = 0.012, x0 = 0.31 - s * (1.5 * lw + gap), zb = zc + 0.06; let tr = []; G_CSO.forEach((strokes, k) => { for (const st of strokes) tr = tr.concat(gStroke(st.map((q) => [x0 + s * (k * (lw + gap) + q[0] * lw), zb + (q[1] * lh) / 1.5]), 0.0045)); }); vest.push(part(gDecal(tr, (u, v) => flank(u, v, s), 0.0175), G_COL.ink, { mat: "matte" })); }
    // the spherical cow keeps her face: eyes, lids, a pink nose
    const R2 = ps.R, nose = []; for (let i = 0; i < 22; i++) nose.push([0.15 * Math.cos(i * 0.2856), ps.zc - 0.13 + 0.085 * Math.sin(i * 0.2856)]);
    marks.push({ g: gDecal(gPatchTris(nose, 0.05), (u, v) => kit.front(u, v), 0.005), col: G_COL.pink, fixed: true });
    for (const s of [-1, 1]) { const e = kit.front(s * 0.16, ps.zc + 0.13)[0]; (kit.eyes = kit.eyes || []).push({ c: gAdd(e, [-1, 0, 0], 0.008), up: [0, 0, 1], r: 0.0405 }); extra.push({ sphere: S(gAdd(e, [-1, 0, 0], 0.008)), r: 0.036 * U, col: G_COL.eye, lat: 8, lon: 12, mat: "gloss" }, { sphere: S(gAdd(e, [1, 0, 0], 0.008)), r: 0.022 * U, col: "#0c0c0e", lat: 6, lon: 10, mat: "gloss" }, { sphere: S(gAdd(gAdd(e, [-1, 0, 0], 0.008), [0, 0, 1], 0.028)), r: 0.04 * U, col: G_COL.lid, lat: 8, lon: 12 }, { sphere: S(kit.front(s * 0.055, ps.zc - 0.125)[0]), r: 0.017 * U, col: "#5a2e36", lat: 5, lon: 8 });
      const er = [0.18, s * (R2 - 0.14), ps.zc + R2 - 0.2], mid = gAdd(er, [-0.1, s * 0.75, 0.45], 0.13), tip = gAdd(er, [-0.1, s * 0.75, 0.45], 0.25); addSkin(gLimb([er, mid, tip], [0.045, 0.06, 0.02], 10), G_COL.black); if (s < 0) kit.tagAt = { o: gAdd(mid, [0, 0, 1], -0.09), n: gNorm([0.82, -0.57, 0]), top: mid }; }
  }
  if (kit.tagAt) { const t = kit.tagAt, n = t.n, rt = [n[1], -n[0], 0], to3 = (u, v, off) => [t.o[0] + rt[0] * u + n[0] * off, t.o[1] + rt[1] * u + n[1] * off, t.o[2] + v + n[2] * off];
    const plate = [[-0.036, -0.047], [0.036, -0.047], [0.036, 0.03], [0.014, 0.047], [-0.014, 0.047], [-0.036, 0.03]], face = gPatchTris(plate, 1);
    for (const o of [0.003, -0.003]) vest.push(part(gDecal(face, (u, v) => [to3(u, v, 0), o > 0 ? n : [-n[0], -n[1], -n[2]]], Math.abs(o)), G_COL.tag, { mat: "plastic" }));
    vest.push(part(gLimb([gAdd(t.top, [0, 0, 1], -0.03), to3(0, 0.04, 0)], [0.007, 0.007], 6), G_COL.tag));
    const txt = gPixelText("GBKL", 0.0026).map((tr) => tr.map((q) => [q[0], q[1] + 0.012])).concat(gPixelText("003", 0.0037).map((tr) => tr.map((q) => [q[0], q[1] - 0.019])));
    vest.push(part(gDecal(txt, (u, v) => [to3(u, v, 0), n], 0.0042), G_COL.ink, { mat: "matte", flat: true }));
  }
  // the parts to draw. paint(p, n) gives a step on the colour ramp (or -1) for a point of her hide (metres, her own frame); k says how strongly it shows
  const luts = {};
  kit.parts = (paint, k, ramp) => {
    const out = [], pk = paint ? Math.round((k || 0) * 20) / 20 : 0;
    const lut = (base, kk) => { const key = base + kk.toFixed(2); return luts[key] || (luts[key] = ramp.map((c) => gMix(base, c, kk))); };
    const tint = (g, base, col, kk) => g.P.map((p, i) => { const b = base ? base[i] : col, l = paint(p, g.N[i]); return l < 0 ? b : lut(b, kk)[l]; });
    for (const s of skin) out.push(Object.assign({ mesh: s.meshU || (s.meshU = s.g.P.map(S)), idx: s.g.I, norm: s.g.N, col: s.col, vcol: pk > 0 ? tint(s.g, s.vcol, s.col, pk) : s.vcol || undefined }, s.o));
    for (const m of marks) out.push({ mesh: m.meshU || (m.meshU = m.g.P.map(S)), idx: m.g.I, norm: m.g.N, col: m.col, vcol: pk > 0 && !m.fixed ? tint(m.g, null, m.col, pk * 0.8) : undefined });
    for (const e of extra) out.push(e);
    for (const v of vest) out.push(v);
    return out;
  };
  // the same shape as a solid, for the wind tunnel and for measuring her outline
  // fat: extra thickness for her legs, so that a coarse grid cannot miss them
  kit.solid = (x, y, z, fat) => {
    if (z < 0) return false;
    if (torsoF(x, y, z) < 0) return true;
    for (const q of prims) {
      if (q.ell) { const c = q.ell[0], dx = (x - c[0]) / q.ell[1], dy = (y - c[1]) / q.ell[2], dzz = (z - c[2]) / q.ell[3]; if (dx * dx + dy * dy + dzz * dzz < 1) return true; continue; }
      const a = q.cap[0], b = q.cap[1], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], l2 = ex * ex + ey * ey + ez * ez; let t = ((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - a[0] - ex * t, dy = y - a[1] - ey * t, dzz = z - a[2] - ez * t, r = q.cap[2] + (q.cap[3] - q.cap[2]) * t + (fat && q.limb ? fat : 0); if (dx * dx + dy * dy + dzz * dzz < r * r) return true;
    }
    return false;
  };
  kit.hatSolid = (x, y, z) => { const h = kit.hatSeat, d = [x - h.o[0], y - h.o[1], z - h.o[2]], u = d[0] * h.ex[0] + d[2] * h.ex[2], v = d[1], w = d[0] * h.ez[0] + d[2] * h.ez[2]; return w > -0.02 && (u * u) / 0.0256 + (v * v) / 0.0196 + (w * w) / 0.0169 < 1; };
  return kit;
}
// the hard hat, in its own frame: origin at the middle of the rim, x towards the peak, z up through the crown
function gertieHat(U, strap) {
  const S = (p) => [p[0] * U, p[1] * U, p[2] * U], part = (g, col, o) => Object.assign({ mesh: g.P.map(S), idx: g.I, norm: g.N, col }, o || {}), out = [];
  out.push(part(gGrid(9, 28, (i, j) => { const el = (i / 8) * Math.PI * 0.5, a = (j / 28) * Math.PI * 2; return [0.142 * Math.cos(el) * Math.cos(a) + 0.006, 0.118 * Math.cos(el) * Math.sin(a), 0.118 * Math.sin(el)]; }, true, () => [0, 0, 0.02]), G_COL.hat, { mat: "plastic" }));
  out.push(part(gGrid(4, 28, (i, j) => { const a = (j / 28) * Math.PI * 2, c = Math.cos(a), ext = [0, 0.018 + 0.04 * Math.pow(Math.max(0, c), 3), 0.018 + 0.04 * Math.pow(Math.max(0, c), 3), 0][i], z = [0.006, 0.001, -0.006, -0.006][i]; return [(0.142 + ext) * c + 0.006, (0.118 + ext * 0.8) * Math.sin(a), z]; }, true, () => [0, 0, 0]), G_COL.hat, { mat: "plastic" }));
  const ridge = []; for (let i = 0; i <= 10; i++) { const el = ((22 + 136 * (i / 10)) * Math.PI) / 180; ridge.push([-0.146 * Math.cos(el) + 0.006, 0, 0.121 * Math.sin(el)]); }
  out.push(part(gLimb(ridge, ridge.map(() => 0.011), 8), G_COL.hat, { mat: "plastic" }));
  if (strap !== false) for (const s of [-1, 1]) out.push(part(gLimb([[0.0, s * 0.114, 0.0], [0.012, s * 0.127, -0.1], [0.028, s * 0.1, -0.2], [0.034, s * 0.045, -0.255], [0.035, 0, -0.266]], [0.0065, 0.0065, 0.0065, 0.0065, 0.0065], 6), "#26262b", { mat: "rubber" }));
  return out;
}
// the tail: white, with a black tuft; pts run from the root to the tip, in whatever frame the caller draws them
function gertieTail(pts, U) {
  const S = (p) => [p[0] * U, p[1] * U, p[2] * U], n = pts.length, cut = Math.max(1, n - 4), out = [];
  const a = gLimb(pts.slice(0, cut + 1), pts.slice(0, cut + 1).map((_, i) => 0.032 - 0.016 * (i / cut)), 8), b = gLimb(pts.slice(cut), [0.02, 0.04, 0.036, 0.018].slice(0, n - cut), 8);
  out.push({ mesh: a.P.map(S), idx: a.I, norm: a.N, col: G_COL.white }, { mesh: b.P.map(S), idx: b.I, norm: b.N, col: G_COL.black });
  return out;
}
// 3x4 matrix that puts the hat on her head (her frame, scaled), for a cached object
function gertieHatM(kit) { const h = kit.hatSeat, U = kit.U; return [h.ex[0], h.ey[0], h.ez[0], h.ex[1], h.ey[1], h.ez[1], h.ex[2], h.ey[2], h.ez[2], h.o[0] * U, h.o[1] * U, h.o[2] * U]; }
// where her tail hangs when nothing is blowing it about
function gertieTailRest(kit) { const r = kit.tailRoot, out = [], n = 10, len = kit.ball ? 0.5 : 1.0; for (let i = 0; i < n; i++) { const t = i / (n - 1); out.push([r[0] - 0.05 * Math.sin(t * 2.2) - 0.03 * t, 0, Math.max(0.03, r[2] - len * t * (0.25 + 0.75 * t) - 0.02)]); } return out; }
