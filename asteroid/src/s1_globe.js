// ===================== the Earth as something to look at, and to break =====================
const inBox = (lat, lon, a0, a1, o0, o1) => lat >= a0 && lat <= a1 && lon >= o0 && lon <= o1;
const DESERTS = [[15, 31, -16, 34], [14, 32, 35, 58], [28, 45, 50, 75], [37, 46, 88, 110], [-31, -19, 117, 146], [-28, -18, 13, 25], [24, 36, -116, -102], [-30, -18, -71, -68]];
// colour of the ground at a place. st: 0 as it is, 1 oceans gone (sea bed showing)
function earthCol(lat, lon, st) {
  const land = isLand(lat, lon), cl = Math.cos(lat * DEG), px = cl * Math.cos(lon * DEG), py = cl * Math.sin(lon * DEG), pz = Math.sin(lat * DEG), n = vnoise(px * 7 + 40 + pz * 3, py * 7 + 40 - pz * 2), n2 = vnoise(px * 26 + 9 * pz + 60, py * 26 + 13 * pz + 60);
  if (!land) {
    if (st >= 1) return mixHex("#6b5a48", "#8a7860", n);
    if (lat > 76 + 5 * n || lat < -66 - 4 * n) return mixHex("#e6eef3", "#d3e1ea", n2);
    const coast = isLand(lat + 1.2, lon) || isLand(lat - 1.2, lon) || isLand(lat, lon + 1.5) || isLand(lat, lon - 1.5);
    return coast ? mixHex("#1f6aa3", "#2a7fb8", n2) : mixHex("#0f3566", "#164a85", n);
  }
  if (lat < -62 || lat > 79 || (inBox(lat, lon, 60, 84, -73, -12) && n > 0.18)) return mixHex("#eef2f5", "#dbe4ea", n2);
  if (lat > 66 + 4 * n) return mixHex("#8d9779", "#c9cfc2", n);
  const dj = (n - 0.5) * 7, dk = (n2 - 0.5) * 5; for (const d of DESERTS) if (inBox(lat + dj, lon + dk, d[0], d[1], d[2], d[3])) return mixHex("#cfae74", "#b8905a", n2);
  const a = Math.abs(lat); return a < 14 ? mixHex("#2c6a34", "#3d8040", n2) : a < 36 ? mixHex("#5d8a3e", "#8a9a52", n) : a < 56 ? mixHex("#4c7c3a", "#6f8f4a", n2) : mixHex("#56705a", "#7d8a5a", n);
}
const PAL6 = ["#0b2a5a", "#1f5f9f", "#3d6b35", "#b59a63", "#e8eef2", "#6b6a4a"], PAL6V = PAL6.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
// nearest of six plain colours to the picture at a place: what the pieces of a broken Earth are painted with
function palAt(lat, lon) { if (!EPIX) return isLand(lat, lon) ? 2 : 0; const c = cellOf(lat, lon) * 4, r = EPIX[c], g = EPIX[c + 1], b = EPIX[c + 2]; let best = 0, bd = 1e9; for (let i = 0; i < 6; i++) { const d = Math.pow(r * 1.6 - PAL6V[i][0], 2) + Math.pow(g * 1.6 - PAL6V[i][1], 2) + Math.pow(b * 1.6 - PAL6V[i][2], 2); if (d < bd) { bd = d; best = i; } } return best; }
function globeParts(st) {
  if (earthOK) return [sphere([0, 0, 0], RG, "#164a85", { tex: true, lat: 56, lon: 112, mat: "satin" })];
  const rings = [], vcol = [], NLAT = 120, NLON = 240;
  for (let j = 0; j <= NLAT; j++) { const lat = 90 - (j / NLAT) * 180, ring = [], cols = [], la = clamp(lat, -89.5, 89.5); for (let i = 0; i < NLON; i++) { const lon = -180 + (i / NLON) * 360; ring.push(g2x(lat, lon, RG)); cols.push(earthCol(la, lon, st)); } rings.push(ring); vcol.push(cols); }
  return [loft(rings, "#164a85", { vcol, crease: 0.2, mat: "satin", rough: 0.6 })];
}
// a cap on the globe round frame f, out to angle a (radians), lifted to radius r. col(k, i) gives the colour at ring fraction k
function capParts(f, a, r, col, o) {
  a = Math.min(a, Math.PI * 0.999); const NR = Math.max(8, Math.ceil(a / 0.075)), NS = a > 0.5 ? 72 : 40, rings = [], vcol = [];
  for (let k = 0; k <= NR; k++) { const ak = Math.max(0.0005, (a * k) / NR), ring = [], cols = []; for (let i = 0; i < NS; i++) { ring.push(around(f, ak, -(i / NS) * 6.2832, r)); cols.push(typeof col === "function" ? col(k / NR, i) : col); } rings.push(ring); vcol.push(cols); }
  return loft(rings, typeof col === "function" ? "#888888" : col, { vcol, crease: 0.2, ...o });
}
// a line on the globe at ground distance a (radians) from f; keep(lat, lon) can drop parts of it (a wave only runs on water)
function ringParts(f, a, r, col, thick, keep, o) {
  const N = 96, out = []; let run2 = [];
  const flush = () => { if (run2.length > 1) out.push(tube(run2, thick, col, { seg: 5, mat: "matte", ...o })); run2 = []; };
  for (let i = 0; i <= N; i++) { const p = around(f, a, (i / N) * 6.2832, r); if (keep) { const g = x2g(p); if (!keep(g[0], g[1])) { flush(); continue; } } run2.push(p); }
  flush(); return out;
}
// ---- the thing that hits it: a lump, cached once per kind and moved about ----
function rockParts(kind) {
  const rings = [], vcol = [], NR = 9, NS = 14, pal = kind === 0 ? ["#dcecf5", "#b9d4e4"] : kind === 2 ? ["#5a5e68", "#3d4048"] : ["#7a6f63", "#584f47"];
  for (let j = 0; j <= NR; j++) { const th = (j / NR) * Math.PI, ring = [], cols = []; for (let i = 0; i < NS; i++) { const ph = (i / NS) * 6.2832, rr = 0.78 + 0.34 * vnoise(Math.cos(ph) * 1.6 + 5 + kind, th * 1.9 + Math.sin(ph) * 1.6) + 0.08 * hash2(i, j), sn = Math.max(0.02, Math.sin(th)); ring.push([rr * sn * Math.cos(ph) * 1.15, rr * sn * Math.sin(ph) * 0.92, rr * Math.cos(th) * 0.85]); cols.push(hash2(i * 3, j * 5 + kind) > 0.5 ? pal[0] : pal[1]); } rings.push(ring); vcol.push(cols); }
  return [loft(rings, pal[0], { vcol, crease: 0.9, mat: kind === 2 ? "iron" : "matte" })];
}
const rockObj = (p, r, spin, kind) => { const c = Math.cos(spin), s = Math.sin(spin), c2 = Math.cos(spin * 0.6), s2 = Math.sin(spin * 0.6); return { cache: "rock" + kind, rev: 0, m: [r * c, -r * s * c2, r * s * s2, r * s, r * c * c2, -r * c * s2, 0, r * s2, r * c2, p[0], p[1], p[2]], parts: () => rockParts(kind) }; };
// ---- the Earth in pieces ----
let FRAGS = null;
function buildFragments() {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(vnorm);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((f) => f.map((i) => V[i]));
  const split = (fs) => fs.flatMap(([a, b, c]) => { const ab = vnorm(vadd(a, b)), bc = vnorm(vadd(b, c)), ca = vnorm(vadd(c, a)); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  F = split(F); const RI = RG * 0.52;
  FRAGS = F.map(([a, b, c], n) => {
    const cdir = vnorm(vadd(vadd(a, b), c)), c0 = vmul(cdir, RG * 0.78), loc = (p) => vsub(p, c0), small = split(split(split(split([[a, b, c]])))), grp = PAL6.map(() => []);
    for (const [p, q, r] of small) { const g = x2g(vadd(vadd(p, q), r)); grp[palAt(clamp(g[0], -89, 89), g[1])].push([loc(vmul(p, RG)), loc(vmul(q, RG)), loc(vmul(r, RG))]); }
    const side = [], inner = [loc(vmul(a, RI)), loc(vmul(b, RI)), loc(vmul(c, RI))]; for (const [p, q] of [[a, b], [b, c], [c, a]]) { side.push([loc(vmul(p, RG)), loc(vmul(q, RG)), loc(vmul(q, RI))], [loc(vmul(p, RG)), loc(vmul(q, RI)), loc(vmul(p, RI))]); }
    const parts = []; grp.forEach((g, i) => { if (g.length) parts.push(tris(g, PAL6[i], { mat: i < 2 ? "satin" : "matte" })); });
    parts.push(tris(side, "#b23c12", { flat: true, emit: ["#ff5a14", 0.1], mat: "matte" }), tris([inner], "#f0903a", { flat: true, emit: ["#ff9a3a", 0.22], mat: "matte" }));
    return { parts, c0, dir: cdir, ax: vnorm([hash1(n * 3.1) - 0.5, hash1(n * 5.7) - 0.5, hash1(n * 9.3) - 0.5]), w: (hash1(n * 2.3) - 0.5) * 2.4, k: 0.55 + 0.9 * hash1(n * 7.7) };
  });
}
// a piece of it, d stage units out from where it started and turned by angle th about its own axis
function fragObj(fr, n, pos, th) {
  const [x, y, z] = fr.ax, c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  return { cache: "frag" + n, rev: 0, m: [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C, pos[0], pos[1], pos[2]], parts: fr.parts };
}
