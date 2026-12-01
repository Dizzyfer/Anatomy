// ===================== guests in the wind tunnel =====================
// Things that are not Gertie. Same conventions as hers: metres, x towards the front, +y to the right, z up, origin on the floor.
// Each guest has a weight, a drag coefficient nose on (f), side on (s) and tail on (t), a lift area in m2 for each, what it stands on,
// meshes to draw and the same shape as a solid for the air. Where a figure has a source it is given; the rest are estimates.
const GUESTS = {
  car: { name: "city car", mass: 900, cd: { f: 0.35, s: 1.0, t: 0.4 }, cla: { f: 0.6, s: 0.7, t: 0.6 } },          // boxy vehicles run 0.35 to 0.45 (Wikipedia, Automobile drag coefficient); size and weight are a typical small car, not a particular one
  tuk: { name: "tuk-tuk", mass: 362, cd: { f: 0.6, s: 1.0, t: 0.7 }, cla: { f: 0.3, s: 0.3, t: 0.3 } },             // 2,635 x 1,300 x 1,700 mm, wheelbase 2,000 mm, kerb weight 362 kg: Bajaj RE petrol (Bajaj Auto)
  bike: { name: "motorbike", mass: 200, cd: { f: 0.9, s: 1.0, t: 0.9 }, cla: { f: 0.05, s: 0.05, t: 0.05 } },       // a naked middleweight, about 200 kg: estimate
  bin: { name: "wheelie bin", mass: 13, cd: { f: 1.1, s: 1.1, t: 1.1 }, cla: { f: 0, s: 0, t: 0 } },                // 240 litre: 1,100 max x 580 x 740 max mm (Test Valley Borough Council); empty weight is an estimate
  dunny: { name: "dunny", mass: 100, cd: { f: 1.2, s: 1.2, t: 1.2 }, cla: { f: 0.1, s: 0.1, t: 0.1 } },             // 88 to 92 in high, 43 to 47 in wide, 46 to 48 in deep, 200 to 250 lb empty (Satellite Industries)
  ply: { name: "sheet of ply", mass: 25, cd: { f: 1.28, s: 0.1, t: 1.28 }, cla: { f: 0, s: 0, t: 0 } },             // a flat plate face on to the wind: 1.28 (NASA Glenn, Shape effects on drag). 2.4 x 1.2 m; weight an estimate
  tramp: { name: "trampoline", mass: 40, cd: { f: 0.9, s: 0.9, t: 0.9 }, cla: { f: 1.4, s: 1.4, t: 1.4 } },         // 8 ft across; weight and lift are estimates
  duck: { name: "duck", mass: 6, cd: { f: 0.5, s: 0.5, t: 0.5 }, cla: { f: 0.15, s: 0.15, t: 0.15 } },              // an inflatable. All estimates
  drop: { name: "teardrop", mass: 680, cd: { f: 0.045, s: 1.0, t: 0.12 }, cla: { f: 0, s: 0, t: 0 } },              // a streamlined section: 0.045 (NASA Glenn). Gertie's weight, on purpose
};
// a box with its faces cut into squares no bigger than d, so that pressure paint has something to colour
function gSlab(x0, x1, y0, y1, z0, z1, d) {
  const P = [], N = [], I = [], lo = [x0, y0, z0], hi = [x1, y1, z1], dd = d || 0.2;
  for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, nu = Math.max(1, Math.ceil((hi[u] - lo[u]) / dd)), nv = Math.max(1, Math.ceil((hi[v] - lo[v]) / dd)), b = P.length, n = [0, 0, 0]; n[a] = s ? 1 : -1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = [0, 0, 0]; p[a] = s ? hi[a] : lo[a]; p[u] = lo[u] + ((hi[u] - lo[u]) * i) / nu; p[v] = lo[v] + ((hi[v] - lo[v]) * j) / nv; P.push(p); N.push(n); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = b + i * (nv + 1) + j; I.push(q, q + nv + 1, q + nv + 2, q, q + nv + 2, q + 1); }
  }
  return { P, N, I };
}
const gLerpRow = (rows, x) => { const n = rows.length; if (x <= rows[0][0]) return rows[0]; if (x >= rows[n - 1][0]) return rows[n - 1]; let i = 0; while (rows[i + 1][0] < x) i++; const a = rows[i], b = rows[i + 1], t = (x - a[0]) / (b[0] - a[0] || 1); return a.map((v, k) => v + (b[k] - v) * t); };
// a body laid along x: rows of [x, half width, bottom, top], each section a rounded box (pw = how square)
function gBodyX(rows, nu, nv, pw) {
  const x0 = rows[0][0], x1 = rows[rows.length - 1][0], e = 2 / pw;
  const g = gGrid(nu + 2, nv, (i, j) => { const k = Math.min(nu - 1, Math.max(0, i - 1)), x = x0 + ((x1 - x0) * k) / (nu - 1), r = gLerpRow(rows, x), end = i === 0 || i === nu + 1 ? 0 : 1, a = (j / nv) * Math.PI * 2, zm = (r[2] + r[3]) / 2; return [x, r[1] * end * gSgnPow(Math.cos(a), e), zm + ((r[3] - r[2]) / 2) * end * gSgnPow(Math.sin(a), e)]; }, true, (i) => { const k = Math.min(nu - 1, Math.max(0, i - 1)), x = x0 + ((x1 - x0) * k) / (nu - 1), r = gLerpRow(rows, x); return [x, 0, (r[2] + r[3]) / 2]; });
  g.inside = (x, y, z) => { if (x < x0 || x > x1) return false; const r = gLerpRow(rows, x), zm = (r[2] + r[3]) / 2; return Math.pow(Math.abs(y / r[1]), pw) + Math.pow(Math.abs((z - zm) / ((r[3] - r[2]) / 2)), pw) < 1; };
  return g;
}
// a body standing up: rows of [z, half depth, half width]
function gBodyZ(rows, nu, nv, pw, cx) {
  const z0 = rows[0][0], z1 = rows[rows.length - 1][0], e = 2 / pw;
  const g = gGrid(nu + 2, nv, (i, j) => { const k = Math.min(nu - 1, Math.max(0, i - 1)), z = z0 + ((z1 - z0) * k) / (nu - 1), r = gLerpRow(rows, z), end = i === 0 || i === nu + 1 ? 0 : 1, a = (j / nv) * Math.PI * 2; return [cx + r[1] * end * gSgnPow(Math.cos(a), e), r[2] * end * gSgnPow(Math.sin(a), e), z]; }, true, (i) => [cx, 0, z0 + ((z1 - z0) * Math.min(nu - 1, Math.max(0, i - 1))) / (nu - 1)]);
  g.inside = (x, y, z) => { if (z < z0 || z > z1) return false; const r = gLerpRow(rows, z); return Math.abs(x - cx) < r[1] && Math.abs(y) < r[2]; };
  return g;
}
const gBlob = (c, rx, ry, rz, nu, nv, warp) => { const g = gGrid(nu, nv, (i, j) => { const f = (i / (nu - 1)) * Math.PI, a = (j / nv) * Math.PI * 2, p = [c[0] - rx * Math.cos(f), c[1] + ry * Math.sin(f) * Math.cos(a), c[2] + rz * Math.sin(f) * Math.sin(a)]; return warp ? warp(p) : p; }, true, () => c); g.inside = (x, y, z) => { const dx = (x - c[0]) / rx, dy = (y - c[1]) / ry, dz = (z - c[2]) / rz; return dx * dx + dy * dy + dz * dz < 1; }; return g; };
const gWheel = (x, y, r, w) => gLimb([[x, y - w / 2, r], [x, y + w / 2, r]], [r, r], 20);

function guestKit(id, U) {
  const G = GUESTS[id], kit = { pose: id, U, guest: true, name: G.name, mass: G.mass, cd: G.cd, cla: G.cla, tip: { roll: Math.PI / 2, pitch: Math.PI / 2 } }, S = (p) => [p[0] * U, p[1] * U, p[2] * U];
  const skin = [], extra = [], tests = [];
  const paintable = (g, col, vcol, o) => { skin.push({ g, col, vcol, o: o || {} }); if (g.inside) tests.push(g.inside); };
  const fixed = (g, col, o) => extra.push({ g, col, o: o || {} });
  const boxT = (x0, x1, y0, y1, z0, z1) => tests.push((x, y, z) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1);
  const slab = (x0, x1, y0, y1, z0, z1, col, o, solid) => { const g = gSlab(x0, x1, y0, y1, z0, z1, 0.18); if (o && o.fixed) fixed(g, col, o); else paintable(g, col, null, o); if (solid !== false) boxT(x0, x1, y0, y1, z0, z1); };
  const tyre = (x, y, r, w) => { fixed(gWheel(x, y, r, w), "#1b1c1f", { mat: "rubber" }); fixed(gWheel(x, y, r * 0.58, w + 0.012), "#b9c0c7", { mat: "metal" }); boxT(x - r, x + r, y - w / 2 - 0.02, y + w / 2 + 0.02, 0, 2 * r); };
  let B = [-1, 1, -0.5, 0.5, 1];   // the box she fits in: x0, x1, y0, y1, top
  if (id === "car") {
    const rows = [[-1.35, 0.45, 0.45, 0.95], [-1.32, 0.68, 0.3, 1.3], [-1.2, 0.76, 0.24, 1.47], [-0.8, 0.79, 0.22, 1.54], [-0.2, 0.8, 0.22, 1.55], [0.3, 0.8, 0.22, 1.52], [0.55, 0.795, 0.22, 1.28], [0.8, 0.79, 0.22, 1.03], [1.1, 0.77, 0.24, 0.93], [1.28, 0.7, 0.28, 0.84], [1.35, 0.5, 0.4, 0.72]];
    const g = gBodyX(rows, 44, 40, 4), paint = "#16a0a6", glass = "#17212b";
    const vc = g.P.map((p) => { const r = gLerpRow(rows, p[0]), top = r[3], x = p[0], z = p[2], ay = Math.abs(p[1]); if (z > 1.04 && z < top - 0.075 && x > -1.08 && x < 0.66 && ay > 0.6 && Math.abs(x + 0.22) > 0.045) return glass; if (x > 0.34 && x < 0.76 && z > 1.08 && ay < 0.66 && z > top - 0.05) return glass; if (x < -1.2 && z > 1.02 && z < 1.4 && ay < 0.6) return glass; if (z < 0.36) return "#2a2e33"; return paint; });
    paintable(g, paint, vc, { mat: "gloss" });
    for (const sx of [-0.85, 0.85]) for (const sy of [-0.69, 0.69]) tyre(sx, sy, 0.28, 0.19);
    for (const s of [-1, 1]) { fixed(gBlob([1.3, s * 0.5, 0.72], 0.06, 0.13, 0.07, 6, 10), "#fff6d8", { mat: "gloss" }); fixed(gBlob([-1.33, s * 0.55, 0.9], 0.04, 0.1, 0.09, 6, 10), "#d3202a", { mat: "gloss" }); }
    kit.stance = { halfY: 0.785, xFront: 0.85, xRear: -0.85, comX: 0.1, comZ: 0.55 }; B = [-1.35, 1.35, -0.8, 0.8, 1.55]; kit.tip = { roll: Math.PI / 2, pitch: Math.PI };
  } else if (id === "tuk") {
    const tub = gBodyX([[-1.3, 0.5, 0.3, 0.9], [-1.25, 0.62, 0.26, 0.95], [0.2, 0.62, 0.26, 0.95], [0.6, 0.55, 0.26, 0.95], [0.95, 0.3, 0.3, 0.9], [1.22, 0.14, 0.42, 0.82], [1.26, 0.05, 0.5, 0.75]], 30, 32, 4);
    paintable(tub, "#1f8a4c", null, { mat: "gloss" });
    paintable(gBodyX([[-1.32, 0.58, 1.58, 1.66], [-1.26, 0.65, 1.56, 1.7], [0.7, 0.65, 1.56, 1.7], [0.82, 0.58, 1.58, 1.66]], 16, 24, 5), "#f4c20d", null, { mat: "satin" });
    slab(-1.31, -1.22, -0.6, 0.6, 0.9, 1.58, "#2a2d31", { mat: "matte" });
    slab(-0.78, -0.66, -0.55, 0.55, 0.95, 1.3, "#3a3128", { mat: "matte", fixed: true }, false);
    for (const s of [-1, 1]) fixed(gLimb([[0.95, s * 0.5, 0.92], [0.72, s * 0.56, 1.58]], [0.022, 0.022], 6), "#22252a", { mat: "satin" });
    fixed({ P: [[0.95, -0.5, 0.94], [0.95, 0.5, 0.94], [0.72, 0.56, 1.57], [0.72, -0.56, 1.57]], N: [[0.94, 0, 0.34], [0.94, 0, 0.34], [0.94, 0, 0.34], [0.94, 0, 0.34]], I: [0, 1, 2, 0, 2, 3] }, "#9fd0ea", { opacity: 0.34, mat: "glass" });
    tests.push((x, y, z) => z > 0.92 && z < 1.58 && Math.abs(y) < 0.56 && Math.abs(x - (0.95 - (z - 0.92) * 0.35)) < 0.07);
    fixed(gBlob([1.22, 0, 0.8], 0.06, 0.08, 0.08, 6, 10), "#fff6d8", { mat: "gloss" });
    tyre(1.0, 0, 0.2, 0.1); tyre(-1.0, -0.55, 0.2, 0.11); tyre(-1.0, 0.55, 0.2, 0.11);
    kit.stance = { halfY: 0.36, xFront: 1.0, xRear: -1.0, comX: -0.3, comZ: 0.6 }; B = [-1.32, 1.3, -0.66, 0.66, 1.7];   // three wheels: the line she tips about runs from the front wheel to a back one, 0.36 m from her centre of mass
  } else if (id === "bin") {
    paintable(gBodyZ([[0.1, 0.25, 0.21], [0.5, 0.3, 0.25], [0.97, 0.345, 0.285]], 12, 32, 7, 0.02), "#1f5c3a", null, { mat: "plastic" });
    slab(-0.37, 0.41, -0.3, 0.3, 0.97, 1.04, "#f2c21a", { mat: "plastic" });
    fixed(gLimb([[-0.39, -0.26, 1.0], [-0.39, 0.26, 1.0]], [0.022, 0.022], 8), "#16402a", { mat: "plastic" });
    tyre(-0.3, -0.265, 0.1, 0.05); tyre(-0.3, 0.265, 0.1, 0.05);
    kit.stance = { halfY: 0.27, xFront: 0.27, xRear: -0.38, comX: 0, comZ: 0.5 }; B = [-0.42, 0.42, -0.31, 0.31, 1.05];
  } else if (id === "dunny") {
    slab(-0.6, 0.6, -0.575, 0.575, 0.08, 2.15, "#2f7fc4", { mat: "plastic" });
    slab(-0.64, 0.64, -0.61, 0.61, 2.15, 2.27, "#eef2f4", { mat: "plastic" });
    slab(0.6, 0.615, -0.38, 0.38, 0.14, 2.0, "#56a0dd", { mat: "plastic", fixed: true }, false);
    slab(0.615, 0.635, 0.24, 0.3, 1.0, 1.18, "#dfe5ea", { mat: "metal", fixed: true }, false);
    fixed(gBlob([0.62, 0.27, 1.3], 0.012, 0.035, 0.035, 5, 10), "#3fbf5a", { mat: "gloss" });   // vacant
    for (const s of [-1, 1]) { slab(-0.35, 0.35, s * 0.577 - 0.004, s * 0.577 + 0.004, 1.85, 2.02, "#1c2530", { mat: "matte", fixed: true }, false); slab(-0.64, 0.64, s * 0.4 - 0.07, s * 0.4 + 0.07, 0, 0.08, "#3b3f45", { mat: "matte", fixed: true }); }
    fixed(gLimb([[-0.5, 0.45, 1.6], [-0.5, 0.45, 2.5]], [0.04, 0.04], 10), "#eef2f4", { mat: "plastic" });
    kit.stance = { halfY: 0.575, xFront: 0.6, xRear: -0.6, comX: 0, comZ: 1.0 }; B = [-0.64, 0.64, -0.61, 0.61, 2.27];
  } else if (id === "ply") {
    const g = gSlab(-0.01, 0.01, -1.2, 1.2, 0.07, 1.27, 0.16); paintable(g, "#d8b582", g.P.map((p, i) => ((Math.floor(p[1] * 4.2 + 9) + Math.floor(p[2] * 2.1)) % 3 === 0 ? "#cfa974" : "#d8b582")), { mat: "matte" });
    boxT(-0.04, 0.04, -1.2, 1.2, 0.07, 1.27);
    for (const s of [-1, 1]) slab(-0.22, 0.22, s * 0.88 - 0.07, s * 0.88 + 0.07, 0, 0.09, "#b98e56", { mat: "matte", fixed: true });
    kit.stance = { halfY: 0.95, xFront: 0.22, xRear: -0.22, comX: 0, comZ: 0.62 }; B = [-0.22, 0.22, -1.2, 1.2, 1.27];
  } else if (id === "tramp") {
    const ring = (r0, r1, z, n) => gGrid(n, 48, (i, j) => { const r = r0 + ((r1 - r0) * i) / (n - 1), a = (j / 48) * Math.PI * 2; return [r * Math.cos(a), r * Math.sin(a), z]; }, true, (i) => [0, 0, z - 1]);
    fixed(ring(0, 1.03, 0.615, 5), "#17181b", { mat: "matte" }); paintable(ring(1.02, 1.22, 0.63, 3), "#2b6fd6", null, { mat: "satin" });
    fixed(gGrid(49, 8, (i, j) => { const A = ((i % 48) / 48) * Math.PI * 2, a = (j / 8) * Math.PI * 2, r = 1.2 + 0.026 * Math.cos(a); return [r * Math.cos(A), r * Math.sin(A), 0.6 + 0.026 * Math.sin(a)]; }, true, (i) => { const A = ((i % 48) / 48) * Math.PI * 2; return [1.2 * Math.cos(A), 1.2 * Math.sin(A), 0.6]; }), "#9aa3ab", { mat: "metal" });
    kit.feet = [];
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, p = (d, z) => [1.19 * Math.cos(a + d), 1.19 * Math.sin(a + d), z]; fixed(gLimb([p(-0.3, 0.6), p(-0.3, 0.03), p(0.3, 0.03), p(0.3, 0.6)], [0.02, 0.02, 0.02, 0.02], 6), "#9aa3ab", { mat: "metal" }); kit.feet.push(p(-0.3, 0), p(0.3, 0)); }
    tests.push((x, y, z) => z > 0.53 && z < 0.69 && x * x + y * y < 1.22 * 1.22);
    kit.stance = { halfY: 0.9, xFront: 0.9, xRear: -0.9, comX: 0, comZ: 0.55 }; B = [-1.22, 1.22, -1.22, 1.22, 0.66]; kit.tip = { roll: Math.PI, pitch: Math.PI };
  } else if (id === "duck") {
    const yel = "#ffd21f";
    paintable(gBlob([0, 0, 0.48], 0.75, 0.52, 0.46, 20, 28, (p) => { const t = Math.max(0, (-p[0] - 0.25) / 0.5); return [p[0], p[1] * (1 - 0.35 * t * t), Math.max(0.03, p[2] + 0.36 * t * t)]; }), yel, null, { mat: "gloss" });
    paintable(gBlob([0.38, 0, 1.08], 0.34, 0.34, 0.34, 14, 22), yel, null, { mat: "gloss" });
    paintable(gBlob([0.72, 0, 1.02], 0.2, 0.17, 0.07, 8, 14), "#f47b20", null, { mat: "gloss" });
    for (const s of [-1, 1]) { fixed(gBlob([-0.05, s * 0.5, 0.56], 0.38, 0.09, 0.22, 10, 12), "#f7c40d", { mat: "gloss" }); fixed(gBlob([0.62, s * 0.2, 1.2], 0.045, 0.045, 0.055, 6, 10), "#111114", { mat: "gloss" }); }
    kit.stance = { halfY: 0.4, xFront: 0.5, xRear: -0.5, comX: 0, comZ: 0.5 }; B = [-0.78, 0.94, -0.6, 0.6, 1.43];
  } else if (id === "drop") {
    const th = (c) => 0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c; let tm = 0; for (let c = 0; c <= 1; c += 0.01) tm = Math.max(tm, th(c));
    const rad = (x) => { const c = Math.min(1, Math.max(0, (1.3 - x) / 2.6)); return (0.4 * Math.max(0, th(c))) / tm; }, zc = 0.78;
    const g = gGrid(42, 28, (i, j) => { const u = i / 41, x = 1.3 - 2.6 * u * u * (3 - 2 * u) * 0.5 - 2.6 * u * 0.5, r = rad(x), a = (j / 28) * Math.PI * 2; return [x, r * Math.cos(a), zc + r * Math.sin(a)]; }, true, (i) => { const u = i / 41; return [1.3 - 2.6 * u * u * (3 - 2 * u) * 0.5 - 2.6 * u * 0.5, 0, zc]; });
    g.inside = (x, y, z) => { if (x < -1.3 || x > 1.3) return false; const r = rad(x); return y * y + (z - zc) * (z - zc) < r * r; };
    paintable(g, "#cfd6dc", null, { mat: "chrome" });
    for (const sx of [-0.35, 0.75]) { slab(sx - 0.05, sx + 0.05, -0.2, 0.2, 0.04, zc - rad(sx) + 0.05, "#4a5058", { mat: "steel", fixed: true }); slab(sx - 0.12, sx + 0.12, -0.3, 0.3, 0, 0.04, "#4a5058", { mat: "steel", fixed: true }); }
    kit.stance = { halfY: 0.3, xFront: 0.87, xRear: -0.47, comX: 0.25, comZ: zc }; B = [-1.3, 1.3, -0.4, 0.4, zc + 0.4];
  } else if (id === "bike") {
    // built upright, then leant ten degrees onto its side stand
    const red = "#c8102e", dark = "#2b2d32", th = (10 * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th), lean = (p) => [p[0], p[1] * cs - p[2] * sn, p[1] * sn + p[2] * cs], unlean = (x, y, z) => [x, y * cs + z * sn, -y * sn + z * cs];
    const put = (g, col, o, paint) => { g.P = g.P.map(lean); g.N = g.N.map(lean); if (paint) skin.push({ g, col, vcol: null, o: o || {} }); else fixed(g, col, o); };
    for (const [x, w] of [[0.72, 0.11], [-0.72, 0.16]]) { put(gWheel(x, 0, 0.3, w), "#1b1c1f", { mat: "rubber" }); put(gWheel(x, 0, 0.2, w + 0.012), "#3a3d43", { mat: "metal" }); put(gWheel(x, 0, 0.15, w + 0.03), "#c5ccd3", { mat: "metal" }); }
    put(gSlab(-0.18, 0.3, -0.2, 0.2, 0.3, 0.62, 0.16), dark, { mat: "iron" }, true); put(gSlab(0.04, 0.33, -0.19, 0.19, 0.6, 0.74, 0.16), "#3a3d43", { mat: "iron" });
    put(gSlab(0.36, 0.4, -0.16, 0.16, 0.42, 0.72, 0.16), "#17181b", { mat: "matte" });
    put(gBlob([0.12, 0, 0.87], 0.33, 0.17, 0.135, 14, 18), red, { mat: "gloss" }, true);
    put(gBodyX([[-0.66, 0.05, 0.86, 0.9], [-0.56, 0.12, 0.81, 0.91], [-0.2, 0.15, 0.77, 0.87], [-0.1, 0.1, 0.77, 0.85]], 12, 14, 3), "#17181b", { mat: "matte" });
    put(gBodyX([[-0.64, 0.05, 0.78, 0.84], [-0.5, 0.1, 0.74, 0.82], [-0.25, 0.1, 0.72, 0.79]], 8, 12, 3), red, { mat: "gloss" });
    for (const s of [-1, 1]) { put(gLimb([[0.72, s * 0.1, 0.3], [0.47, s * 0.1, 1.0]], [0.026, 0.03], 8), "#c9a24a", { mat: "metal" }); put(gLimb([[0.45, s * 0.1, 0.95], [-0.08, s * 0.12, 0.74], [-0.12, s * 0.13, 0.42]], [0.026, 0.026, 0.026], 6), dark, { mat: "satin" }); put(gLimb([[-0.12, s * 0.13, 0.42], [-0.72, s * 0.13, 0.3]], [0.03, 0.026], 6), "#aab2ba", { mat: "metal" }); }
    put(gLimb([[0.44, -0.36, 1.03], [0.47, -0.1, 1.07], [0.47, 0.1, 1.07], [0.44, 0.36, 1.03]], [0.014, 0.014, 0.014, 0.014], 6), "#17181b", { mat: "satin" });
    put(gBlob([0.6, 0, 0.9], 0.07, 0.1, 0.1, 8, 14), "#fff6d8", { mat: "gloss" }); put(gBlob([0.56, 0, 0.9], 0.1, 0.11, 0.11, 8, 14), "#17181b", { mat: "satin" });
    for (let k = 0; k < 4; k++) { const y = (k - 1.5) * 0.09; put(gLimb([[0.32, y, 0.62], [0.44, y, 0.5], [0.4, y * 0.8, 0.3], [0.12, y * 0.4 + 0.06, 0.2], [-0.15, 0.1, 0.2]], [0.018, 0.018, 0.018, 0.018, 0.018], 6), "#b9b3a6", { mat: "metal" }); }   // four pipes: an inline four
    put(gLimb([[-0.15, 0.13, 0.22], [-0.5, 0.17, 0.31]], [0.05, 0.062], 10), "#2f3136", { mat: "metal" });
    put(gLimb([[-0.05, -0.12, 0.3], [-0.12, -0.36, 0.064]], [0.012, 0.012], 6), "#17181b", { mat: "satin" });
    const upright = [(x, y, z) => Math.abs(y) < 0.1 && ((x - 0.72) * (x - 0.72) + (z - 0.3) * (z - 0.3) < 0.1 || (x + 0.72) * (x + 0.72) + (z - 0.3) * (z - 0.3) < 0.1), (x, y, z) => x > -0.64 && x < 0.62 && Math.abs(y) < 0.2 && z > 0.26 && z < 1.0, (x, y, z) => x > 0.4 && x < 0.5 && Math.abs(y) < 0.37 && z > 0.98 && z < 1.09];
    tests.push((x, y, z) => { const q = unlean(x, y, z); return upright.some((t) => t(q[0], q[1], q[2])); });
    kit.stance = { halfY: 0.21, xFront: 0.72, xRear: -0.72, comX: 0, comZ: 0.5 }; B = [-1.02, 1.02, -0.62, 0.3, 1.1];   // 0.21 m: from her centre of mass to the line between the stand and a tyre
  }
  kit.bounds = B; kit.top = B[4]; kit.mid = [(B[0] + B[1]) / 2, (B[2] + B[3]) / 2, B[4] / 2]; kit.rad = Math.hypot(B[1] - B[0], B[3] - B[2], B[4]) / 2 + 0.2;
  kit.hull = kit.feet ? kit.feet.slice() : []; for (const x of [B[0], B[1]]) for (const y of [B[2], B[3]]) for (const z of [0, B[4]]) kit.hull.push([x, y, z]);
  if (id === "tramp") { kit.hull = kit.feet.slice(); for (let k = 0; k < 8; k++) kit.hull.push([1.22 * Math.cos(k * 0.785), 1.22 * Math.sin(k * 0.785), 0.63]); }
  const luts = {};
  kit.parts = (paint, k, ramp) => {
    const out = [], pk = paint ? Math.round((k || 0) * 20) / 20 : 0;
    const lut = (base, kk) => { const key = base + kk.toFixed(2); return luts[key] || (luts[key] = ramp.map((c) => gMix(base, c, kk))); };
    for (const s of skin) out.push(Object.assign({ mesh: s.meshU || (s.meshU = s.g.P.map(S)), idx: s.g.I, norm: s.g.N, col: s.col, vcol: pk > 0 ? s.g.P.map((p, i) => { const b = s.vcol ? s.vcol[i] : s.col, l = paint(p, s.g.N[i]); return l < 0 ? b : lut(b, pk * 0.62)[l]; }) : s.vcol || undefined }, s.o));
    for (const e of extra) out.push(Object.assign({ mesh: e.meshU || (e.meshU = e.g.P.map(S)), idx: e.g.I, norm: e.g.N, col: e.col }, e.o));
    return out;
  };
  kit.solid = (x, y, z) => { if (z < 0) return false; for (const t of tests) if (t(x, y, z)) return true; return false; };
  kit.hatSolid = () => false;
  return kit;
}
