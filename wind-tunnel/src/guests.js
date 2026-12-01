// ===================== guests in the wind tunnel =====================
// Things that are not Gertie. Same conventions as hers: metres, x towards the front, +y to the right, z up, origin on the floor.
// Each guest has a weight, a drag coefficient nose on (f), side on (s) and tail on (t), a lift area in m2 for each (negative
// presses it down), what it stands on, meshes to draw and the same shape as a solid for the air. Where a figure has a source it is given.
const GUESTS = {
  f1: { name: "F1 model", mass: 99, cd: { f: 1.0, s: 1.1, t: 1.0 }, cla: { f: -1.83, s: 0.5, t: 0.7 } },             // half scale. A full-size car makes its own weight (795 kg) in downforce at about 150 km/h (Mercedes-AMG F1): that fixes the nose-on figure. Weight scaled by volume. The rest are estimates
  car: { name: "city car", mass: 900, cd: { f: 0.35, s: 1.0, t: 0.4 }, cla: { f: 0.6, s: 0.7, t: 0.6 } },          // boxy vehicles run 0.35 to 0.45 (Wikipedia, Automobile drag coefficient); size and weight are a typical small car, not a particular one
  tuk: { name: "tuk-tuk", mass: 362, cd: { f: 0.6, s: 1.0, t: 0.7 }, cla: { f: 0.3, s: 0.3, t: 0.3 } },             // 2,635 x 1,300 x 1,700 mm, wheelbase 2,000 mm, kerb weight 362 kg: Bajaj RE petrol (Bajaj Auto)
  bike: { name: "motorbike", mass: 200, cd: { f: 0.9, s: 1.0, t: 0.9 }, cla: { f: 0.05, s: 0.05, t: 0.05 } },       // a naked middleweight, about 200 kg: estimate
  bin: { name: "wheelie bin", mass: 13, cd: { f: 1.1, s: 1.1, t: 1.1 }, cla: { f: 0, s: 0, t: 0 } },                // 240 litre: 1,100 max x 580 x 740 max mm (Test Valley Borough Council); empty weight is an estimate
  dunny: { name: "dunny", mass: 100, cd: { f: 1.2, s: 1.2, t: 1.2 }, cla: { f: 0.1, s: 0.1, t: 0.1 } },             // 88 to 92 in high, 43 to 47 in wide, 46 to 48 in deep, 200 to 250 lb empty (Satellite Industries)
  ply: { name: "sheet of ply", mass: 25, cd: { f: 1.28, s: 0.1, t: 1.28 }, cla: { f: 0, s: 0, t: 0 } },             // a flat plate face on to the wind: 1.28 (NASA Glenn, Shape effects on drag). 2.4 x 1.2 m; weight an estimate
  duck: { name: "duck", mass: 6, cd: { f: 0.5, s: 0.5, t: 0.5 }, cla: { f: 0.15, s: 0.15, t: 0.15 } },              // an inflatable. All estimates
  drop: { name: "teardrop", mass: 680, cd: { f: 0.045, s: 1.0, t: 0.12 }, cla: { f: 0, s: 0, t: 0 } },              // a streamlined section: 0.045 (NASA Glenn). Gertie's weight, on purpose
};
// ---- a small modelling kit: boxes, bodies, outlines pushed through like biscuit dough, and shapes turned on a lathe ----
function gSlab(x0, x1, y0, y1, z0, z1, d) {
  const P = [], N = [], I = [], lo = [x0, y0, z0], hi = [x1, y1, z1], dd = d || 0.2;
  for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, nu = Math.max(1, Math.ceil((hi[u] - lo[u]) / dd)), nv = Math.max(1, Math.ceil((hi[v] - lo[v]) / dd)), b = P.length, n = [0, 0, 0]; n[a] = s ? 1 : -1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = [0, 0, 0]; p[a] = s ? hi[a] : lo[a]; p[u] = lo[u] + ((hi[u] - lo[u]) * i) / nu; p[v] = lo[v] + ((hi[v] - lo[v]) * j) / nv; P.push(p); N.push(n); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = b + i * (nv + 1) + j; I.push(q, q + nv + 1, q + nv + 2, q, q + nv + 2, q + 1); }
  }
  const g = { P, N, I }; g.inside = (x, y, z) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1; return g;
}
const gLerpRow = (rows, x) => { const n = rows.length; if (x <= rows[0][0]) return rows[0]; if (x >= rows[n - 1][0]) return rows[n - 1]; let i = 0; while (rows[i + 1][0] < x) i++; const a = rows[i], b = rows[i + 1], t = (x - a[0]) / (b[0] - a[0] || 1), s = t * t * (3 - 2 * t) * 0.5 + t * 0.5; return a.map((v, k) => v + ((b[k] === undefined ? 0 : b[k]) - (v || 0)) * (k ? s : t)); };
// a body laid along x: rows of [x, half width, bottom, top, off-centre], each section a rounded box (pw = how square)
function gBodyX(rows, nu, nv, pw) {
  const R = rows.map((r) => [r[0], r[1], r[2], r[3], r[4] || 0]), x0 = R[0][0], x1 = R[R.length - 1][0], e = 2 / pw, xAt = (i) => x0 + ((x1 - x0) * Math.min(nu - 1, Math.max(0, i - 1))) / (nu - 1);
  const g = gGrid(nu + 2, nv, (i, j) => { const x = xAt(i), r = gLerpRow(R, x), end = i === 0 || i === nu + 1 ? 0 : 1, a = (j / nv) * Math.PI * 2, zm = (r[2] + r[3]) / 2; return [x, r[4] + r[1] * end * gSgnPow(Math.cos(a), e), zm + ((r[3] - r[2]) / 2) * end * gSgnPow(Math.sin(a), e)]; }, true, (i) => { const r = gLerpRow(R, xAt(i)); return [xAt(i), r[4], (r[2] + r[3]) / 2]; });
  g.inside = (x, y, z) => { if (x < x0 || x > x1) return false; const r = gLerpRow(R, x), zm = (r[2] + r[3]) / 2; return Math.pow(Math.abs((y - r[4]) / r[1]), pw) + Math.pow(Math.abs((z - zm) / ((r[3] - r[2]) / 2)), pw) < 1; };
  return g;
}
// a body standing up: rows of [z, half depth, half width]
function gBodyZ(rows, nu, nv, pw, cx) {
  const z0 = rows[0][0], z1 = rows[rows.length - 1][0], e = 2 / pw, zAt = (i) => z0 + ((z1 - z0) * Math.min(nu - 1, Math.max(0, i - 1))) / (nu - 1);
  const g = gGrid(nu + 2, nv, (i, j) => { const z = zAt(i), r = gLerpRow(rows, z), end = i === 0 || i === nu + 1 ? 0 : 1, a = (j / nv) * Math.PI * 2; return [cx + r[1] * end * gSgnPow(Math.cos(a), e), r[2] * end * gSgnPow(Math.sin(a), e), z]; }, true, (i) => [cx, 0, zAt(i)]);
  g.inside = (x, y, z) => { if (z < z0 || z > z1) return false; const r = gLerpRow(rows, z); return Math.abs(x - cx) < r[1] && Math.abs(y) < r[2]; };
  return g;
}
const gBlob = (c, rx, ry, rz, nu, nv, warp) => { const g = gGrid(nu, nv, (i, j) => { const f = (i / (nu - 1)) * Math.PI, a = (j / nv) * Math.PI * 2, p = [c[0] - rx * Math.cos(f), c[1] + ry * Math.sin(f) * Math.cos(a), c[2] + rz * Math.sin(f) * Math.sin(a)]; return warp ? warp(p) : p; }, true, () => c); g.inside = (x, y, z) => { const dx = (x - c[0]) / rx, dy = (y - c[1]) / ry, dz = (z - c[2]) / rz; return dx * dx + dy * dy + dz * dz < 1; }; return g; };
const gPolyArea = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const gInPoly = (poly, u, v) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > v !== b[1] > v && u < ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
// an outline with some of its corners rounded: points are [u, v] or [u, v, how far back along each side the curve starts]
function gRound(pts, k) {
  const out = [], n = pts.length, kk = k || 5;
  for (let i = 0; i < n; i++) { const p = pts[i], r = p[2] || 0, a = pts[(i + n - 1) % n], b = pts[(i + 1) % n]; if (!r) { out.push([p[0], p[1]]); continue; }
    const l1 = Math.hypot(a[0] - p[0], a[1] - p[1]), l2 = Math.hypot(b[0] - p[0], b[1] - p[1]), r1 = Math.min(r, l1 * 0.48), r2 = Math.min(r, l2 * 0.48), s = [p[0] + ((a[0] - p[0]) / l1) * r1, p[1] + ((a[1] - p[1]) / l1) * r1], e = [p[0] + ((b[0] - p[0]) / l2) * r2, p[1] + ((b[1] - p[1]) / l2) * r2];
    for (let j = 0; j <= kk; j++) { const t = j / kk, m = 1 - t; out.push([m * m * s[0] + 2 * m * t * p[0] + t * t * e[0], m * m * s[1] + 2 * m * t * p[1] + t * t * e[1]]); } }
  return out;
}
const gArcPts = (cx, cy, r, a0, a1, n) => { const out = []; for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return out; };
const G_AX = { x: (u, v, w) => [w, u, v], y: (u, v, w) => [u, w, v], z: (u, v, w) => [u, v, w] }, G_UN = { x: (x, y, z) => [y, z, x], y: (x, y, z) => [x, z, y], z: (x, y, z) => [x, y, z] };
// push an outline along an axis. axis "y": the outline is a side view (x, z); "z": a plan (x, y); "x": an end view (y, z). bevel softens the two rims
function gExtrude(profile, w0, w1, axis, o) {
  const op = o || {}; let poly = profile.map((p) => [p[0], p[1]]); if (gPolyArea(poly) < 0) poly.reverse();
  const dd = op.d || 0.14, dense = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / dd)); for (let k = 0; k < m; k++) dense.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]); }
  poly = dense; const n = poly.length, map = G_AX[axis], un = G_UN[axis], bv = Math.min(op.bevel || 0, (w1 - w0) * 0.45), sm = Math.cos(((op.smooth || 40) * Math.PI) / 180), P = [], N = [], I = [];
  const en = poly.map((p, i) => { const q = poly[(i + 1) % n], du = q[0] - p[0], dv = q[1] - p[1], l = Math.hypot(du, dv) || 1; return [dv / l, -du / l]; });
  const vn = (i, edge) => { const a = en[(i + n - 1) % n], c = en[i % n]; if (a[0] * c[0] + a[1] * c[1] > sm) { const l = Math.hypot(a[0] + c[0], a[1] + c[1]) || 1; return [(a[0] + c[0]) / l, (a[1] + c[1]) / l]; } return en[edge]; };
  const ins = poly.map((p, i) => { const a = en[(i + n - 1) % n], c = en[i], mx = a[0] + c[0], my = a[1] + c[1], l = Math.hypot(mx, my) || 1, m = [mx / l, my / l], k = bv / Math.max(0.45, m[0] * a[0] + m[1] * a[1]); return [p[0] - m[0] * k, p[1] - m[1] * k]; });
  const nW = Math.max(1, Math.ceil((w1 - w0 - 2 * bv) / dd)), quad = (a, b, c, d) => I.push(a, b, c, a, c, d), V = (u, v, w, nu, nv, nw) => { P.push(map(u, v, w)); N.push(gNorm(map(nu, nv, nw))); return P.length - 1; };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = poly[i], q = poly[j], n0 = vn(i, i), n1 = vn(j, i); let prev = null;
    for (let k = 0; k <= nW; k++) { const w = w0 + bv + ((w1 - w0 - 2 * bv) * k) / nW, a = V(p[0], p[1], w, n0[0], n0[1], 0), b = V(q[0], q[1], w, n1[0], n1[1], 0); if (prev) quad(prev[0], prev[1], b, a); prev = [a, b]; }
    if (bv > 0) for (const s of [0, 1]) { const wS = s ? w1 - bv : w0 + bv, wC = s ? w1 : w0, nw = s ? 0.75 : -0.75, ip = ins[i], iq = ins[j]; quad(V(p[0], p[1], wS, n0[0], n0[1], nw * 0.5), V(q[0], q[1], wS, n1[0], n1[1], nw * 0.5), V(iq[0], iq[1], wC, n1[0] * 0.5, n1[1] * 0.5, nw), V(ip[0], ip[1], wC, n0[0] * 0.5, n0[1] * 0.5, nw)); } }
  const cap = gPatchTris(bv > 0 ? ins : poly, Math.max(dd, 0.1));
  for (const s of [0, 1]) for (const t of cap) I.push(V(t[0][0], t[0][1], s ? w1 : w0, 0, 0, s ? 1 : -1), V(t[1][0], t[1][1], s ? w1 : w0, 0, 0, s ? 1 : -1), V(t[2][0], t[2][1], s ? w1 : w0, 0, 0, s ? 1 : -1));
  const g = { P, N, I }; g.inside = (x, y, z) => { const q = un(x, y, z); return q[2] > w0 && q[2] < w1 && gInPoly(poly, q[0], q[1]); }; return g;
}
// turn an outline of [radius, y] round an axle that runs across the car at (cx, cz)
function gLathe(prof, cx, cz, seg) {
  const g = gGrid(prof.length, seg, (i, j) => { const a = (j / seg) * Math.PI * 2; return [cx + prof[i][0] * Math.cos(a), prof[i][1], cz + prof[i][0] * Math.sin(a)]; }, true, null);
  let im = 0; for (let i = 0; i < prof.length; i++) if (prof[i][0] > prof[im][0]) im = i; if (g.N[im * seg][0] < 0) g.N = g.N.map((n) => [-n[0], -n[1], -n[2]]);
  return g;
}
// a wheel: tyre, rim and hub in one piece, spokes painted on. Returns the mesh and its colours
function gWheelPro(x, y, R, w, o) {
  const op = o || {}, h = w / 2, rr = R * (op.rim || 0.62), tyre = "#1a1b1e", rim = op.rimCol || "#c3cad1", gap = op.gapCol || "#2a2d32", hub = op.hubCol || "#8f979f";
  const prof = [[0.001, -h + 0.03], [rr * 0.28, -h + 0.026], [rr * 0.9, -h + 0.04], [rr, -h + 0.012], [rr + 0.012, -h + 0.01], [R - 0.035, -h], [R - 0.008, -h + 0.02], [R, -h + 0.045], [R, h - 0.045], [R - 0.008, h - 0.02], [R - 0.035, h], [rr + 0.012, h - 0.01], [rr, h - 0.012], [rr * 0.9, h - 0.04], [rr * 0.28, h - 0.026], [0.001, h - 0.03]].map((p) => [p[0], p[1] + y]);
  const seg = 30, g = gLathe(prof, x, R, seg), role = [1, 1, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 1, 1];
  g.vcol = g.P.map((_, k) => { const i = Math.floor(k / seg), j = k % seg; return role[i] === 0 ? tyre : role[i] === 1 ? hub : op.band && (i === 3 || i === 12) ? op.band : op.cover ? op.cover : Math.floor(((j + 1) % seg) / 3) % 2 ? gap : rim; });
  g.inside = (px, py, pz) => Math.abs(py - y) < h && (px - x) * (px - x) + (pz - R) * (pz - R) < R * R;
  return g;
}

function guestKit(id, U) {
  const G = GUESTS[id], kit = { pose: id, U, guest: true, name: G.name, mass: G.mass, cd: G.cd, cla: G.cla, tip: { roll: Math.PI / 2, pitch: Math.PI / 2 } }, S = (p) => [p[0] * U, p[1] * U, p[2] * U];
  const skin = [], extra = [], tests = [];
  let move = null;   // set to lean a whole model over
  const prep = (g) => { if (move) { g.P = g.P.map(move); g.N = g.N.map(move); } return g; };
  const paintable = (g, col, vcol, o, solid) => { skin.push({ g: prep(g), col, vcol, o: o || {} }); if (g.inside && solid !== false && !move) tests.push(g.inside); return g; };
  const fixed = (g, col, o, solid) => { extra.push({ g: prep(g), col, o: Object.assign(g.vcol ? { vcol: g.vcol } : {}, o || {}) }); if (g.inside && solid && !move) tests.push(g.inside); return g; };
  const wheel = (x, y, R, w, o) => fixed(gWheelPro(x, y, R, w, o), "#1a1b1e", { mat: "satin" }, true);
  let B = [-1, 1, -0.5, 0.5, 1];   // the box it fits in: x0, x1, y0, y1, top
  if (id === "f1") {
    // a half-scale open-wheeler in the team's colours: Holstein, with hi-vis trim
    const W = "#f3f0e8", K = "#1d1c20", OR = "#ff6a12", carbon = "#1b1c1f";
    const spots = [[1.12, 0.03, 0.2, 0.13], [0.62, -0.1, 0.26, 0.17], [0.2, 0.26, 0.3, 0.2], [-0.25, -0.3, 0.22, 0.2], [-0.5, 0.06, 0.42, 0.17], [-0.88, 0.02, 0.26, 0.15], [0.3, -0.33, 0.2, 0.13], [-0.62, 0.3, 0.16, 0.14], [0.86, 0.1, 0.24, 0.09]];
    const cow = (p) => { let m = 9; for (const s of spots) { const dx = (p[0] - s[0]) / (s[3] * 1.5), dy = (p[1] - s[1]) / s[3], dz = (p[2] - s[2]) / s[3]; m = Math.min(m, dx * dx + dy * dy + dz * dz - 1 - 0.22 * Math.sin(p[0] * 21 + p[1] * 17 + p[2] * 27)); } return m < -0.12 ? K : m > 0.12 ? W : gMix(K, W, (m + 0.12) / 0.24); };   // soft-edged, so the patches do not show the mesh
    const hide = (g) => paintable(g, W, g.P.map(cow), { mat: "gloss" });
    fixed(gExtrude(gRound([[0.5, -0.16], [0.3, -0.42, 0.06], [-0.72, -0.44, 0.05], [-1.02, -0.26, 0.05], [-1.02, 0.26, 0.05], [-0.72, 0.44, 0.05], [0.3, 0.42, 0.06], [0.5, 0.16]], 3), 0.028, 0.052, "z", { d: 0.2 }), carbon, { mat: "satin" }, true);
    hide(gBodyX([[1.42, 0.03, 0.1, 0.13], [1.3, 0.06, 0.09, 0.165], [1.0, 0.09, 0.09, 0.215], [0.7, 0.13, 0.08, 0.265], [0.45, 0.17, 0.06, 0.31], [0.1, 0.2, 0.05, 0.33], [-0.15, 0.19, 0.05, 0.36], [-0.3, 0.15, 0.05, 0.47], [-0.6, 0.12, 0.05, 0.41], [-0.9, 0.08, 0.06, 0.31], [-1.14, 0.05, 0.08, 0.2], [-1.22, 0.02, 0.1, 0.16]].reverse(), 96, 40, 3));
    for (const s of [-1, 1]) hide(gBodyX([[0.3, 0.02, 0.16, 0.2, s * 0.3], [0.22, 0.11, 0.1, 0.3, s * 0.3], [-0.1, 0.13, 0.08, 0.31, s * 0.3], [-0.5, 0.11, 0.07, 0.25, s * 0.26], [-0.85, 0.06, 0.07, 0.16, s * 0.18], [-0.97, 0.015, 0.08, 0.12, s * 0.14]].reverse(), 64, 32, 3.2));
    for (const s of [-1, 1]) fixed(gBlob([0.265, s * 0.3, 0.2], 0.03, 0.085, 0.075, 6, 12), "#0b0b0d", { mat: "matte" });   // the mouths of the side pods
    fixed(gBlob([0.1, 0, 0.332], 0.2, 0.105, 0.03, 8, 14), "#0b0b0d", { mat: "matte" }); fixed(gBlob([-0.2, 0, 0.36], 0.07, 0.09, 0.05, 6, 12), "#26262b", { mat: "satin" });
    fixed(gBlob([-0.262, 0, 0.44], 0.03, 0.06, 0.035, 6, 12), "#0b0b0d", { mat: "matte" });
    // the halo
    fixed(gLimb([[0.4, 0, 0.31], [0.32, 0, 0.395]], [0.016, 0.014], 8), OR, { mat: "satin" });
    for (const s of [-1, 1]) fixed(gLimb([[0.32, 0, 0.395], [0.2, s * 0.1, 0.405], [0.02, s * 0.165, 0.4], [-0.16, s * 0.175, 0.385], [-0.24, s * 0.15, 0.37]], [0.014, 0.014, 0.014, 0.014, 0.014], 8), OR, { mat: "satin" });
    // wings: each element is a little aerofoil pushed across the car
    const foil = (xl, zl, c, th, deg) => { const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), pt = (u, w) => [xl - u * ca - w * sa, zl + u * sa - w * ca + 2 * w * ca]; const top = [0, 0.08, 0.3, 0.6, 1].map((t) => pt(t * c, th * 2.4 * Math.sqrt(t) * (1 - t) + 0.004)), bot = [1, 0.6, 0.3, 0.08].map((t) => pt(t * c, -th * 0.9 * Math.sqrt(t) * (1 - t) - 0.004)); return top.concat(bot); };
    const wing = (xl, zl, c, th, deg, y0, y1, col) => paintable(gExtrude(foil(xl, zl, c, th, deg), y0, y1, "y", { d: 0.12, smooth: 60 }), col, null, { mat: "gloss" });
    wing(1.41, 0.05, 0.17, 0.02, 3, -0.46, 0.46, K); wing(1.27, 0.066, 0.12, 0.016, 13, -0.46, 0.46, W); wing(1.17, 0.092, 0.1, 0.014, 24, -0.46, 0.46, K);
    for (const s of [-1, 1]) paintable(gExtrude(gRound([[1.43, 0.03], [1.08, 0.03], [1.06, 0.17, 0.03], [1.3, 0.13, 0.03]], 3), s * 0.466 - 0.006, s * 0.466 + 0.006, "y", { d: 0.12 }), OR, null, { mat: "gloss" });
    wing(-1.03, 0.4, 0.19, 0.022, 9, -0.25, 0.25, K); wing(-1.19, 0.452, 0.1, 0.016, 32, -0.25, 0.25, W); wing(-1.08, 0.2, 0.1, 0.014, 12, -0.25, 0.25, carbon);
    for (const s of [-1, 1]) paintable(gExtrude(gRound([[-1.0, 0.15], [-1.31, 0.15, 0.02], [-1.31, 0.51, 0.02], [-1.0, 0.47, 0.04]], 3), s * 0.256 - 0.006, s * 0.256 + 0.006, "y", { d: 0.12 }), OR, null, { mat: "gloss" });
    fixed(gLimb([[-0.98, 0, 0.3], [-1.07, 0, 0.36], [-1.1, 0, 0.41]], [0.016, 0.012, 0.01], 6), carbon, { mat: "satin" });
    fixed(gExtrude([[-0.98, 0.052], [-1.22, 0.052], [-1.22, 0.15], [-1.0, 0.09]], -0.27, 0.27, "y", { d: 0.2 }), carbon, { mat: "matte" }, true);
    // wheels and what holds them on
    const fx = 0.78, rx = -0.92, R = 0.18;
    for (const s of [-1, 1]) { wheel(fx, s * 0.405, R, 0.14, { rim: 0.6, cover: "#26272c", band: OR }); wheel(rx, s * 0.38, R, 0.19, { rim: 0.6, cover: "#26272c", band: OR });
      for (const [ax, x0, x1, zi, zo, yo] of [[fx, 0.93, 0.6, 0.235, 0.25, 0.33], [fx, 0.95, 0.6, 0.1, 0.115, 0.33], [rx, -0.72, -1.02, 0.25, 0.25, 0.28], [rx, -0.7, -1.04, 0.1, 0.115, 0.28]]) for (const xx of [x0, x1]) fixed(gLimb([[xx, s * (ax === fx ? 0.11 : 0.09), zi], [ax, s * yo, zo]], [0.008, 0.008], 5), carbon, { mat: "satin" });
      fixed(gLimb([[0.26, s * 0.2, 0.33], [0.27, s * 0.26, 0.365]], [0.006, 0.006], 5), carbon, { mat: "satin" }); fixed(gSlab(0.245, 0.285, s * 0.275 - 0.035, s * 0.275 + 0.035, 0.355, 0.385, 0.1), K, { mat: "gloss" }); }
    kit.stance = { halfY: 0.475, xFront: fx, xRear: rx, comX: -0.1, comZ: 0.15 }; B = [-1.31, 1.43, -0.48, 0.48, 0.51]; kit.tip = { roll: Math.PI, pitch: Math.PI };
  } else if (id === "car") {
    const paint = "#19a2a8", roof = "#f4f1ea", glass = "#131a22", trim = "#22252a", yw = 0.77, ar = 0.33, ax = 0.86, az = 0.29;
    const lower = gRound([[-1.33, 0.36, 0.05], [-1.36, 0.56, 0.05], [-1.33, 0.93, 0.06], [0.62, 0.93, 0.02], [1.05, 0.85, 0.1], [1.31, 0.74, 0.08], [1.36, 0.56, 0.06], [1.33, 0.32, 0.05], [1.2, 0.25]], 4).concat(gArcPts(ax, az, ar, -7, 187, 12), [[-0.53, 0.25]], gArcPts(-ax, az, ar, -7, 187, 12), [[-1.2, 0.27]]);
    paintable(gExtrude(lower, -yw, yw, "y", { bevel: 0.055, d: 0.13 }), paint, null, { mat: "gloss" });
    const gh = [[-1.24, 0.92], [-1.15, 1.4, 0.07], [-0.92, 1.5, 0.08], [0.12, 1.52, 0.1], [0.3, 1.46, 0.06], [0.68, 0.92]];
    fixed(gExtrude(gRound(gh, 4), -0.69, 0.69, "y", { bevel: 0.07, d: 0.13 }), glass, { mat: "gloss" }, true);
    paintable(gExtrude(gRound([[-1.13, 1.41, 0.05], [-0.92, 1.505, 0.08], [0.12, 1.525, 0.1], [0.3, 1.465, 0.04], [0.26, 1.43], [0.1, 1.475, 0.08], [-0.9, 1.455, 0.06], [-1.09, 1.375]], 3), -0.7, 0.7, "y", { bevel: 0.05, d: 0.13 }), roof, null, { mat: "gloss" }, false);
    for (const s of [-1, 1]) {   // pillars: body colour over the glass, at the sides only
      const side = (poly) => paintable(gExtrude(poly, s > 0 ? 0.6 : -0.705, s > 0 ? 0.705 : -0.6, "y", { bevel: 0.03, d: 0.13 }), paint, null, { mat: "gloss" }, false);
      side([[0.69, 0.92], [0.31, 1.465], [0.22, 1.45], [0.58, 0.92]]); side([[-1.25, 0.92], [-1.16, 1.4], [-0.98, 1.47], [-1.0, 0.92]]); side([[-0.24, 0.92], [-0.24, 1.47], [-0.16, 1.47], [-0.16, 0.92]]);
      fixed(gSlab(-0.205, -0.195, s * 0.772 - 0.004, s * 0.772 + 0.004, 0.36, 0.92, 0.3), "#0f6c70", { mat: "matte" }); fixed(gSlab(-0.36, -0.24, s * 0.775 - 0.008, s * 0.775 + 0.008, 0.8, 0.83, 0.3), "#c3cad1", { mat: "metal" });
      fixed(gBlob([0.56, s * 0.8, 0.97], 0.05, 0.035, 0.045, 6, 10), paint, { mat: "gloss" });
      fixed(gBlob([1.325, s * 0.52, 0.68], 0.045, 0.14, 0.07, 6, 12), "#fff6d8", { mat: "gloss" }); fixed(gSlab(-1.365, -1.345, s * 0.6 - 0.09, s * 0.6 + 0.09, 0.66, 0.84, 0.3), "#d3202a", { mat: "gloss" });
      wheel(ax, s * 0.675, az, 0.19); wheel(-ax, s * 0.675, az, 0.19);
    }
    fixed(gSlab(1.345, 1.365, -0.34, 0.34, 0.4, 0.52, 0.3), trim, { mat: "matte" }); fixed(gSlab(1.36, 1.37, -0.16, 0.16, 0.56, 0.63, 0.3), "#f4f1ea", { mat: "matte" }); fixed(gSlab(-1.37, -1.36, -0.16, 0.16, 0.5, 0.57, 0.3), "#f4f1ea", { mat: "matte" });
    fixed(gSlab(-1.2, 1.2, -0.72, 0.72, 0.2, 0.3, 0.4), trim, { mat: "matte" });
    kit.stance = { halfY: 0.77, xFront: ax, xRear: -ax, comX: 0.1, comZ: 0.55 }; B = [-1.36, 1.37, -0.8, 0.8, 1.53]; kit.tip = { roll: Math.PI / 2, pitch: Math.PI };
  } else if (id === "tuk") {
    const green = "#1f8a4c", yel = "#f4c20d", dark = "#22252a", canvas = "#2d3036";
    // the cab behind, the cowl in front, both pushed out from a side view
    const tub = gRound([[0.78, 0.3], [0.78, 0.5, 0.03], [-0.22, 0.5, 0.03], [-0.25, 0.72, 0.04], [-0.72, 0.72, 0.04], [-0.8, 1.06, 0.04], [-1.22, 1.06, 0.08], [-1.32, 0.9, 0.06], [-1.33, 0.36, 0.05], [-1.26, 0.3]], 3).concat(gArcPts(-1.0, 0.2, 0.27, 170, 10, 8));
    paintable(gExtrude(tub, -0.63, 0.63, "y", { bevel: 0.05, d: 0.13 }), green, null, { mat: "gloss" });
    paintable(gExtrude(gRound([[0.7, 0.32], [1.24, 0.3, 0.05], [1.32, 0.6, 0.12], [1.2, 0.88, 0.1], [1.02, 0.97, 0.05], [0.82, 0.97, 0.03], [0.76, 0.5]], 4), -0.36, 0.36, "y", { bevel: 0.13, d: 0.12 }), green, null, { mat: "gloss" });
    for (const s of [-1, 1]) fixed(gSlab(-1.29, 0.74, s * 0.634 - 0.005, s * 0.634 + 0.005, 0.4, 0.445, 0.3), yel, { mat: "gloss" });
    // roof, back and the corner posts
    const rp = []; for (let i = 0; i <= 12; i++) { const t = i / 12; rp.push([0.98 - 2.3 * t, 1.61 + 0.09 * Math.sin(t * Math.PI)]); } for (let i = 12; i >= 0; i--) { const t = i / 12; rp.push([0.98 - 2.3 * t, 1.55 + 0.085 * Math.sin(t * Math.PI)]); }
    paintable(gExtrude(rp, -0.66, 0.66, "y", { bevel: 0.035, d: 0.13, smooth: 60 }), yel, null, { mat: "satin" });
    paintable(gSlab(-1.33, -1.28, -0.62, 0.62, 1.04, 1.58, 0.16), canvas, null, { mat: "matte" }); fixed(gSlab(-1.336, -1.326, -0.3, 0.3, 1.2, 1.42, 0.3), "#8fa6b8", { mat: "gloss" });
    for (const s of [-1, 1]) { fixed(gSlab(-1.3, -0.8, s * 0.632 - 0.012, s * 0.632 + 0.012, 1.04, 1.58, 0.2), canvas, { mat: "matte" }, true); fixed(gLimb([[1.02, s * 0.33, 0.96], [0.9, s * 0.5, 1.58]], [0.02, 0.02], 6), dark, { mat: "satin" }); fixed(gLimb([[-0.25, s * 0.61, 0.72], [-0.2, s * 0.62, 1.58]], [0.018, 0.018], 6), dark, { mat: "satin" }); }
    fixed(gLimb([[0.9, -0.5, 1.56], [0.9, 0.5, 1.56]], [0.02, 0.02], 6), dark, { mat: "satin" });
    fixed({ P: [[1.02, -0.33, 0.97], [1.02, 0.33, 0.97], [0.9, 0.5, 1.56], [0.9, -0.5, 1.56]], N: [[0.98, 0, 0.2], [0.98, 0, 0.2], [0.98, 0, 0.2], [0.98, 0, 0.2]], I: [0, 1, 2, 0, 2, 3] }, "#9fd0ea", { opacity: 0.32, mat: "glass" });
    tests.push((x, y, z) => z > 0.96 && z < 1.58 && Math.abs(y) < 0.5 && Math.abs(x - (1.02 - (z - 0.96) * 0.19)) < 0.07);
    // seats, handlebar, lamp, wheels
    fixed(gSlab(-0.78, -0.3, -0.56, 0.56, 0.72, 0.8, 0.3), "#7a3b2a", { mat: "matte" }); fixed(gSlab(-0.84, -0.76, -0.56, 0.56, 0.8, 1.2, 0.3), "#7a3b2a", { mat: "matte" }); fixed(gSlab(0.2, 0.5, -0.2, 0.2, 0.5, 0.72, 0.3), "#7a3b2a", { mat: "matte" });
    fixed(gLimb([[0.86, -0.28, 1.04], [0.92, 0, 1.0], [0.86, 0.28, 1.04]], [0.014, 0.014, 0.014], 6), dark, { mat: "satin" });
    fixed(gBlob([1.3, 0, 0.74], 0.04, 0.085, 0.085, 6, 12), "#fff6d8", { mat: "gloss" }); fixed(gBlob([1.285, 0, 0.74], 0.05, 0.1, 0.1, 6, 12), "#c3cad1", { mat: "metal" });
    fixed(gExtrude(gArcPts(1.0, 0.2, 0.25, 20, 165, 10).concat(gArcPts(1.0, 0.2, 0.225, 165, 20, 10)), -0.075, 0.075, "y", { d: 0.2, smooth: 60 }), green, { mat: "gloss" });
    wheel(1.0, 0, 0.2, 0.1); wheel(-1.0, -0.56, 0.2, 0.11); wheel(-1.0, 0.56, 0.2, 0.11);
    kit.stance = { halfY: 0.36, xFront: 1.0, xRear: -1.0, comX: -0.3, comZ: 0.6 }; B = [-1.34, 1.33, -0.66, 0.66, 1.7];   // three wheels: the line it tips about runs from the front wheel to a back one, 0.36 m from its centre of mass
  } else if (id === "bike") {
    // built upright, then leant ten degrees onto its side stand
    const red = "#c8102e", dark = "#26282d", blk = "#141518", th = (10 * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th), unlean = (x, y, z) => [x, y * cs + z * sn, -y * sn + z * cs];
    move = (p) => [p[0], p[1] * cs - p[2] * sn, p[1] * sn + p[2] * cs];
    const fw = 0.72, rw = -0.7, R = 0.3;
    wheel(fw, 0, R, 0.11, { rim: 0.7, rimCol: "#2b2d32", gapCol: "#0e0f11" }); wheel(rw, 0, R, 0.16, { rim: 0.7, rimCol: "#2b2d32", gapCol: "#0e0f11" });
    for (const s of [-1, 1]) fixed(gLathe([[0.05, s * 0.062], [0.15, s * 0.062], [0.15, s * 0.068], [0.05, s * 0.068]], fw, R, 20), "#c9d0d6", { mat: "metal" });
    // engine: crankcase and a bank of cylinders leaning forward
    paintable(gExtrude(gRound([[-0.22, 0.3, 0.04], [0.26, 0.28, 0.05], [0.34, 0.42, 0.03], [0.4, 0.7, 0.03], [0.18, 0.76, 0.03], [0.08, 0.56], [-0.2, 0.58, 0.04]], 3), -0.19, 0.19, "y", { bevel: 0.03, d: 0.14 }), dark, null, { mat: "iron" });
    fixed(gLathe([[0.001, 0.2], [0.09, 0.2], [0.1, 0.19], [0.1, 0.17]], -0.02, 0.4, 16), "#8f979f", { mat: "metal" });
    fixed(gSlab(0.4, 0.44, -0.17, 0.17, 0.4, 0.74, 0.3), blk, { mat: "matte" });
    // tank, seat, tail
    paintable(gExtrude(gRound([[0.44, 0.84, 0.05], [0.4, 0.97, 0.06], [0.2, 1.02, 0.1], [-0.04, 0.99, 0.08], [-0.14, 0.9, 0.05], [-0.14, 0.8, 0.03], [0.14, 0.76, 0.06]], 5), -0.165, 0.165, "y", { bevel: 0.07, d: 0.12 }), red, null, { mat: "gloss" });
    fixed(gExtrude(gRound([[-0.14, 0.8], [-0.14, 0.9, 0.03], [-0.42, 0.87, 0.06], [-0.6, 0.93, 0.03], [-0.7, 0.92, 0.03], [-0.62, 0.84, 0.03], [-0.3, 0.79, 0.04]], 3), -0.13, 0.13, "y", { bevel: 0.04, d: 0.14 }), blk, { mat: "matte" });
    fixed(gExtrude(gRound([[-0.3, 0.78], [-0.62, 0.83, 0.02], [-0.74, 0.9, 0.02], [-0.76, 0.86], [-0.6, 0.76, 0.04], [-0.3, 0.72]], 3), -0.1, 0.1, "y", { bevel: 0.03, d: 0.14 }), red, { mat: "gloss" });
    fixed(gSlab(-0.78, -0.755, -0.06, 0.06, 0.84, 0.88, 0.3), "#d3202a", { mat: "gloss" });
    // frame, swingarm, forks, bars, lamp
    for (const s of [-1, 1]) { fixed(gLimb([[0.5, s * 0.07, 0.98], [0.1, s * 0.15, 0.74], [-0.14, s * 0.15, 0.74], [-0.22, s * 0.14, 0.42]], [0.024, 0.024, 0.024, 0.024], 6), dark, { mat: "satin" }); fixed(gLimb([[-0.14, s * 0.15, 0.74], [-0.56, s * 0.1, 0.84]], [0.018, 0.016], 6), dark, { mat: "satin" });
      fixed(gLimb([[-0.2, s * 0.13, 0.42], [rw, s * 0.125, R]], [0.034, 0.028], 6), "#aab2ba", { mat: "metal" });
      fixed(gLimb([[fw, s * 0.095, R], [0.6, s * 0.095, 0.66]], [0.03, 0.03], 8), "#3a3d43", { mat: "metal" }); fixed(gLimb([[0.6, s * 0.095, 0.66], [0.5, s * 0.095, 1.04]], [0.024, 0.024], 8), "#c9a24a", { mat: "metal" });
      fixed(gLimb([[0.5, s * 0.06, 1.05], [0.47, s * 0.3, 1.09], [0.43, s * 0.36, 1.07]], [0.013, 0.013, 0.015], 6), blk, { mat: "satin" }); }
    fixed(gSlab(0.46, 0.54, -0.12, 0.12, 1.02, 1.06, 0.3), "#3a3d43", { mat: "metal" });
    fixed(gLathe([[0.001, 0], [0.095, 0], [0.105, 0.03], [0.105, 0.1], [0.06, 0.15], [0.001, 0.16]].map((p) => [p[0], p[1]]), 0, 0, 18), "#fff6d8", { mat: "gloss" });
    { const g = extra[extra.length - 1].g, v = g.P.length / 18; g.vcol = g.P.map((_, k) => (Math.floor(k / 18) < 2 ? "#fff6d8" : blk)); extra[extra.length - 1].o.vcol = g.vcol; const cx = 0.69, cz = 0.93; for (let k = 0; k < g.P.length; k++) { const q = unlean(g.P[k][0], g.P[k][1], g.P[k][2]), n = unlean(g.N[k][0], g.N[k][1], g.N[k][2]); g.P[k] = move([cx - q[1], q[0], cz + q[2]]); g.N[k] = move([-n[1], n[0], n[2]]); } }   // a round lamp, turned to face forward
    fixed(gExtrude(gArcPts(fw, R, 0.335, 25, 115, 8).concat(gArcPts(fw, R, 0.315, 115, 25, 8)), -0.065, 0.065, "y", { d: 0.2, smooth: 60 }), blk, { mat: "satin" });
    // four pipes into one: an inline four
    for (let k = 0; k < 4; k++) { const y = (k - 1.5) * 0.085; fixed(gLimb([[0.38, y, 0.66], [0.47, y, 0.52], [0.42, y * 0.8, 0.3], [0.14, y * 0.4 + 0.07, 0.2], [-0.16, 0.12, 0.2]], [0.018, 0.018, 0.018, 0.018, 0.018], 6), "#b9b3a6", { mat: "metal" }); }
    fixed(gLimb([[-0.16, 0.14, 0.2], [-0.3, 0.17, 0.24], [-0.52, 0.19, 0.33]], [0.03, 0.055, 0.06], 12), "#33363b", { mat: "metal" });
    fixed(gLimb([[-0.04, -0.13, 0.3], [-0.12, -0.36, 0.064]], [0.012, 0.012], 6), blk, { mat: "satin" });
    move = null;
    const upright = [(x, y, z) => Math.abs(y) < 0.1 && ((x - fw) * (x - fw) + (z - R) * (z - R) < R * R || (x - rw) * (x - rw) + (z - R) * (z - R) < R * R), (x, y, z) => x > -0.72 && x < 0.62 && Math.abs(y) < 0.2 && z > 0.26 && z < 1.02, (x, y, z) => x > 0.4 && x < 0.52 && Math.abs(y) < 0.37 && z > 1.0 && z < 1.1];
    tests.push((x, y, z) => { const q = unlean(x, y, z); return upright.some((t) => t(q[0], q[1], q[2])); });
    kit.stance = { halfY: 0.21, xFront: fw, xRear: rw, comX: 0, comZ: 0.5 }; B = [-1.0, 1.02, -0.62, 0.3, 1.12];   // 0.21 m: from its centre of mass to the line between the stand and a tyre
  } else if (id === "bin") {
    const green = "#236b43", lid = "#f2c21a", dk = "#184a2f";
    paintable(gBodyZ([[0.1, 0.25, 0.2], [0.5, 0.3, 0.245], [0.93, 0.34, 0.28]], 14, 36, 8, 0.02), green, null, { mat: "plastic" });
    paintable(gBodyZ([[0.9, 0.355, 0.295], [0.97, 0.362, 0.3]], 3, 36, 9, 0.02), green, null, { mat: "plastic" });   // the rim
    paintable(gExtrude(gRound([[0.44, 0.955], [0.45, 0.99, 0.02], [0.2, 1.045, 0.06], [-0.3, 1.045, 0.04], [-0.37, 1.0, 0.02], [-0.37, 0.97]], 3), -0.315, 0.315, "y", { bevel: 0.03, d: 0.13 }), lid, null, { mat: "plastic" });
    fixed(gLimb([[-0.39, -0.24, 0.99], [-0.39, 0.24, 0.99]], [0.022, 0.022], 8), dk, { mat: "plastic" });
    for (const s of [-1, 1]) { fixed(gLimb([[-0.36, s * 0.2, 0.93], [-0.45, s * 0.2, 0.95], [-0.45, s * 0.2, 0.98]], [0.016, 0.016, 0.016], 6), dk, { mat: "plastic" }); fixed(gSlab(-0.2, -0.17, s * 0.262, s * 0.262 + s * 0.012, 0.2, 0.86, 0.3), dk, { mat: "plastic" }); fixed(gSlab(0.1, 0.13, s * 0.27, s * 0.27 + s * 0.012, 0.2, 0.86, 0.3), dk, { mat: "plastic" }); wheel(-0.3, s * 0.265, 0.1, 0.05, { rim: 0.5, rimCol: "#4a4f55", gapCol: "#4a4f55", hubCol: "#6a7078" }); }
    fixed(gLimb([[-0.45, -0.22, 0.98], [-0.45, 0.22, 0.98]], [0.016, 0.016], 8), dk, { mat: "plastic" }); fixed(gLimb([[-0.3, -0.26, 0.1], [-0.3, 0.26, 0.1]], [0.012, 0.012], 6), "#6a7078", { mat: "metal" });
    fixed(gSlab(0.345, 0.352, -0.13, 0.13, 0.62, 0.8, 0.3), "#2f8456", { mat: "plastic" });
    kit.stance = { halfY: 0.27, xFront: 0.27, xRear: -0.38, comX: 0, comZ: 0.5 }; B = [-0.46, 0.45, -0.32, 0.32, 1.05];
  } else if (id === "dunny") {
    const blue = "#2f7fc4", lt = "#58a2de", dk = "#215f96", wht = "#eef2f4";
    paintable(gSlab(-0.58, 0.58, -0.555, 0.555, 0.08, 2.14, 0.18), blue, null, { mat: "plastic" });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) fixed(gSlab(sx * 0.6 - 0.035, sx * 0.6 + 0.035, sy * 0.575 - 0.035, sy * 0.575 + 0.035, 0.06, 2.16, 0.4), dk, { mat: "plastic" });
    const arch = []; for (let i = 0; i <= 10; i++) { const t = i / 10; arch.push([-0.63 + 1.26 * t, 2.14 + 0.13 * Math.sin(t * Math.PI)]); } arch.push([0.63, 2.1], [-0.63, 2.1]);
    paintable(gExtrude(arch.map((p) => [p[0], p[1]]), -0.66, 0.66, "x", { bevel: 0.02, d: 0.16, smooth: 60 }), wht, null, { mat: "plastic" });
    fixed(gSlab(0.58, 0.6, -0.4, 0.4, 0.12, 2.02, 0.3), lt, { mat: "plastic" });
    for (const z of [0.4, 1.7]) fixed(gSlab(0.6, 0.625, -0.44, -0.38, z, z + 0.14, 0.3), "#3a3f45", { mat: "metal" });
    fixed(gSlab(0.6, 0.63, 0.24, 0.31, 1.0, 1.2, 0.3), "#dfe5ea", { mat: "metal" });
    fixed(gLathe([[0.001, 0.602], [0.05, 0.602], [0.05, 0.612], [0.001, 0.612]], 0, 0, 14), "#3fbf5a", { mat: "gloss" });
    { const g = extra[extra.length - 1].g; for (let k = 0; k < g.P.length; k++) { const p = g.P[k], n = g.N[k]; g.P[k] = [p[1], 0.275 + p[0], 1.34 + p[2]]; g.N[k] = [n[1], n[0], n[2]]; } }   // the vacant sign
    for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) fixed(gSlab(-0.34, 0.34, s * 0.557, s * 0.557 + s * 0.004, 1.78 + k * 0.06, 1.81 + k * 0.06, 0.4), "#16324a", { mat: "matte" }); fixed(gSlab(-0.66, 0.66, s * 0.4 - 0.07, s * 0.4 + 0.07, 0, 0.08, 0.4), "#3b3f45", { mat: "matte" }, true); }
    fixed(gLimb([[-0.46, 0.42, 1.9], [-0.46, 0.42, 2.52]], [0.04, 0.04], 10), wht, { mat: "plastic" }); fixed(gLimb([[-0.46, 0.42, 2.5], [-0.46, 0.42, 2.56]], [0.055, 0.055], 10), wht, { mat: "plastic" });
    tests.push((x, y, z) => Math.abs(x) < 0.63 && Math.abs(y) < 0.61 && z < 2.26);
    kit.stance = { halfY: 0.575, xFront: 0.6, xRear: -0.6, comX: 0, comZ: 1.0 }; B = [-0.64, 0.64, -0.61, 0.61, 2.27];
  } else if (id === "ply") {
    const g = gSlab(-0.009, 0.009, -1.2, 1.2, 0.09, 1.29, 0.12), face = "#dcb988";
    paintable(g, face, g.P.map((p, i) => (Math.abs(g.N[i][0]) < 0.5 ? (Math.floor((p[0] + 0.009) / 0.0036) % 2 ? "#8a6a43" : "#e3c79c") : (Math.sin(p[1] * 9 + Math.sin(p[2] * 3.1) * 2.2) > 0.72 ? "#cda671" : face))), { mat: "matte" }, false);
    tests.push((x, y, z) => Math.abs(x) < 0.04 && Math.abs(y) < 1.2 && z > 0.09 && z < 1.29);
    for (const s of [-1, 1]) { fixed(gExtrude([[-0.24, 0], [0.24, 0], [0.24, 0.05], [0.05, 0.16], [0.012, 0.16], [0.012, 0.09], [-0.012, 0.09], [-0.012, 0.16], [-0.05, 0.16], [-0.24, 0.05]], s * 0.85 - 0.05, s * 0.85 + 0.05, "y", { bevel: 0.006, d: 0.3 }), "#b98e56", { mat: "matte" }, true); }
    kit.stance = { halfY: 0.9, xFront: 0.24, xRear: -0.24, comX: 0, comZ: 0.62 }; B = [-0.24, 0.24, -1.2, 1.2, 1.29];
  } else if (id === "duck") {
    const yel = "#ffd21f", org = "#f47b20";
    paintable(gBlob([0, 0, 0.5], 0.74, 0.54, 0.48, 26, 32, (p) => { const t = Math.max(0, (-p[0] - 0.2) / 0.54), u = Math.max(0, (p[0] - 0.1) / 0.64); return [p[0] - 0.06 * t * t, p[1] * (1 - 0.45 * t * t) * (1 - 0.12 * u * u), Math.max(0.03, p[2] + 0.42 * t * t * t + 0.05 * u)]; }), yel, null, { mat: "gloss" });
    paintable(gBlob([0.36, 0, 1.1], 0.35, 0.35, 0.34, 18, 26), yel, null, { mat: "gloss" });
    paintable(gBlob([0.72, 0, 1.045], 0.2, 0.16, 0.055, 10, 16, (p) => [p[0], p[1] * (1 + 0.25 * Math.max(0, (p[0] - 0.72) / 0.2)), p[2] + 0.03 * Math.max(0, (p[0] - 0.7) / 0.2)]), org, null, { mat: "gloss" });
    fixed(gBlob([0.68, 0, 0.995], 0.15, 0.12, 0.035, 8, 14), "#e06a12", { mat: "gloss" });
    for (const s of [-1, 1]) { fixed(gBlob([-0.08, s * 0.5, 0.58], 0.36, 0.1, 0.2, 12, 14, (p) => [p[0], p[1], p[2] + 0.12 * Math.max(0, (-p[0] - 0.1) / 0.34)]), "#f6c20c", { mat: "gloss" }); fixed(gBlob([0.61, s * 0.2, 1.22], 0.05, 0.045, 0.06, 8, 12), "#101013", { mat: "gloss" }); fixed(gBlob([0.645, s * 0.21, 1.245], 0.016, 0.016, 0.02, 5, 8), "#ffffff", { mat: "gloss" }); }
    kit.stance = { halfY: 0.4, xFront: 0.5, xRear: -0.5, comX: 0, comZ: 0.5 }; B = [-0.8, 0.94, -0.6, 0.6, 1.45];
  } else if (id === "drop") {
    const th = (c) => 0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c; let tm = 0; for (let c = 0; c <= 1; c += 0.01) tm = Math.max(tm, th(c));
    const rad = (x) => { const c = Math.min(1, Math.max(0, (1.3 - x) / 2.6)); return (0.4 * Math.max(0, th(c))) / tm; }, zc = 0.78, xu = (u) => 1.3 - 2.6 * (u * u * (3 - 2 * u) * 0.5 + u * 0.5);
    const g = gGrid(46, 32, (i, j) => { const x = xu(i / 45), r = rad(x), a = (j / 32) * Math.PI * 2; return [x, r * Math.cos(a), zc + r * Math.sin(a)]; }, true, (i) => [xu(i / 45), 0, zc]);
    g.inside = (x, y, z) => { if (x < -1.3 || x > 1.3) return false; const r = rad(x); return y * y + (z - zc) * (z - zc) < r * r; };
    paintable(g, "#cfd6dc", null, { mat: "chrome" });
    for (const sx of [-0.35, 0.75]) { const r = rad(sx), top = zc - r * 0.72, cr = []; for (let i = 0; i <= 8; i++) { const a = ((-136 + 92 * (i / 8)) * Math.PI) / 180; cr.push([(r + 0.012) * Math.cos(a), zc + (r + 0.012) * Math.sin(a)]); } fixed(gExtrude([[-0.3, 0], [0.3, 0], [0.3, 0.05], [0.12, 0.05]].concat([[cr[8][0], top]], cr.slice().reverse(), [[cr[0][0], top], [-0.12, 0.05], [-0.3, 0.05]]), sx - 0.04, sx + 0.04, "x", { bevel: 0.008, d: 0.3 }), "#4a5058", { mat: "steel" }, true); }
    kit.stance = { halfY: 0.3, xFront: 0.79, xRear: -0.39, comX: 0.25, comZ: zc }; B = [-1.3, 1.3, -0.4, 0.4, zc + 0.4];
  }
  kit.bounds = B; kit.top = B[4]; kit.mid = [(B[0] + B[1]) / 2, (B[2] + B[3]) / 2, B[4] / 2]; kit.rad = Math.hypot(B[1] - B[0], B[3] - B[2], B[4]) / 2 + 0.2;
  kit.hull = []; for (const x of [B[0], B[1]]) for (const y of [B[2], B[3]]) for (const z of [0, B[4]]) kit.hull.push([x, y, z]);
  const luts = {};
  kit.parts = (paint, k, ramp) => {
    const out = [], pk = paint ? Math.round((k || 0) * 20) / 20 : 0;
    // a guest keeps its own colours where the air is doing nothing much, and is tinted blue or red only as far as the air pulls or pushes
    const lut = (base, kk) => { const key = base + kk.toFixed(2); return luts[key] || (luts[key] = ramp.map((c, i) => { const cp = -1.5 + (2.5 * i) / 63; return gMix(base, cp < 0 ? "#2a6fe0" : "#e0382c", kk * 0.85 * Math.pow(Math.min(1, Math.abs(cp) / 1.3), 0.9)); })); };
    for (const s of skin) out.push(Object.assign({ mesh: s.meshU || (s.meshU = s.g.P.map(S)), idx: s.g.I, norm: s.g.N, col: s.col, vcol: pk > 0 ? s.g.P.map((p, i) => { const b = s.vcol ? s.vcol[i] : s.col, l = paint(p, s.g.N[i]); return l < 0 ? b : lut(b, pk)[l]; }) : s.vcol || undefined }, s.o));
    for (const e of extra) out.push(Object.assign({ mesh: e.meshU || (e.meshU = e.g.P.map(S)), idx: e.g.I, norm: e.g.N, col: e.col }, e.o));
    return out;
  };
  kit.solid = (x, y, z) => { if (z < 0) return false; for (const t of tests) if (t(x, y, z)) return true; return false; };
  kit.hatSolid = () => false;
  return kit;
}
