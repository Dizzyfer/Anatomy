// ===================== the scene: the valley cut open along y = 90, the dam in ten blocks, the town, and the water as it is solved =====================
const CUTC = lightTheme ? "#c9b48a" : "#b09c74", EARTH = lightTheme ? "#a08c6c" : "#6d5d47", CONC = lightTheme ? "#d8d4ca" : "#b7b2a8";
const mixc = (a, b, t) => { const h = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), A = h(a), B = h(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * hclamp(t, 0, 1)).toString(16).padStart(2, "0")).join(""); };
const PALW = (() => { const calm = lightTheme ? ["#5fa3c9", "#2d709f"] : ["#4c8fb5", "#1f5a86"], mud = lightTheme ? ["#a89470", "#83704f"] : ["#8f7a57", "#655339"], foam = "#f2f6f7", out = []; for (let m = 0; m < 2; m++) for (let f = 0; f < 8; f++) for (let d = 0; d < 4; d++) out.push(mixc(mixc((m ? mud : calm)[0], (m ? mud : calm)[1], d / 3), foam, f / 7.5)); return out; })();
const TREES = (() => { let s = 77; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, out = []; while (out.length < 230) { const x = 130 + r() * 1330, y = VG.y0 + 6 + r() * 292, c = river(x); if (Math.abs(y - c) < 34 || y > 84) continue; if (Math.abs(y - c) < floorHalf(x) - 4 && r() < 0.72) continue; if (HOMES.some((h) => Math.hypot(h.x - x, h.y - y) < 15)) continue; out.push({ x, y, z: groundAt(x, y) - 0.5, s: 0.75 + r() * 0.7, k: r() < 0.6 ? 0 : 1, gone: null, a: r() * 6 }); } return out; })();
function makeModels(E) {
  const { box, prism, tube, cyl, lathe } = E, M = {}, Cn = { mat: "concrete" };
  M.terrain = () => {
    const nx = VG.NX, ny = VG.NY, P = [], Nn = [], C = [], I = [], id = (i, j) => j * (nx + 1) + i, X = (i) => VG.x0 + i * VG.dx, Y = (j) => VG.y0 + j * VG.dx;
    const g1 = lightTheme ? "#a3b57f" : "#5d7349", g2 = lightTheme ? "#b9c493" : "#71875a", rock = lightTheme ? "#b5a98f" : "#71675a", bed = lightTheme ? "#a89c80" : "#5f584b";
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = X(i), y = Y(j), z = groundAt(x, y), a = groundAt(x + 3, y) - groundAt(x - 3, y), b = groundAt(x, y + 3) - groundAt(x, y - 3), l = Math.hypot(a / 6, b / 6, 1), sl = Math.hypot(a, b) / 6, rel = z + 0.006 * Math.max(0, x - 80); P.push([x, y, z]); Nn.push([-a / 6 / l, -b / 6 / l, 1 / l]); C.push(x < 20 || rel < 3.6 ? bed : mixc(mixc(g1, g2, 0.5 + 0.5 * vnoise(x * 1.7, y * 1.7)), rock, (sl - 0.75) * 1.7)); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) I.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
    const T = [], q4 = (a, b, c, d) => T.push([a, b, c], [a, c, d]), low = -26, yc = VG.cut;
    for (let i = 0; i < nx; i++) { const x0 = X(i), x1 = X(i + 1), z0 = groundAt(x0, yc), z1 = groundAt(x1, yc); q4([x0, yc, low], [x1, yc, low], [x1, yc, z1], [x0, yc, z0]); }
    for (let j = 0; j < ny; j++) for (const x of [X(0), X(nx)]) { const y0 = Y(j), y1 = Y(j + 1); q4([x, y0, low], [x, y1, low], [x, y1, groundAt(x, y1)], [x, y0, groundAt(x, y0)]); }
    const strata = []; for (let k = 0; k < 3; k++) strata.push(tube([[X(0), yc + 0.4, -8 - k * 6], [X(nx), yc + 0.4, -10 - k * 6]], 0.5, mixc(EARTH, "#000000", 0.16), { seg: 4 }));
    return [{ mesh: P, idx: I, norm: Nn, vcol: C, col: g1, mat: "matte" }, E.tris(T, EARTH, { mat: "matte" }), ...strata];
  };
  const prof = (b, B0) => { const f = (HD.crest - b.z0) / HD.crest, B = B0 * f, t = Math.min(HD.top, B), T = b.spill ? HD.spill : HD.crest; return b.spill ? [[0, b.z0 - 2], [0, T], [4, T + 1.4], [9, T], [t + 6, T - 9], [B - 9, b.z0 + 5], [B + 7, b.z0 + 1], [B + 7, b.z0 - 2]] : [[0, b.z0 - 2], [0, T], [t, T], [t, Math.max(b.z0, T - HD.chute)], [B, b.z0], [B, b.z0 - 2]]; };
  M.block = (b, B0) => {
    const y0 = BY0 + b.b * BW, y1 = y0 + BW, o = [prism(prof(b, B0), "y", y0 + 0.25, y1 - 0.25, CONC, { mat: "concrete", cap: CUTC, bevel: 0.4 })];
    if (b.spill) { o.push(box(-2, 13, y0, y0 + 3.4, HD.spill - 3, HD.crest + 5, "#a5a096", Cn)); if (b.b === SPILLS[2]) o.push(box(-2, 13, y1 - 3.4, y1, HD.spill - 3, HD.crest + 5, "#a5a096", Cn)); o.push(box(0, 8, y0, y1, HD.crest + 4, HD.crest + 5.6, "#8f8a80", Cn)); }
    else { if (HD.crest - b.z0 > 8) o.push(box(-0.6, 0.4, y0, y1, HD.crest, HD.crest + 2, "#8f8a80", Cn), box(HD.top - 0.8, HD.top + 0.2, y0, y1, HD.crest, HD.crest + 2, "#8f8a80", Cn)); if (b.b >= 8) for (const yy of [y0 + 7, y0 + 17]) o.push(tube([[18, yy, 74], [70, yy, 13], [86, yy, 6]], 2.6, "#8d99a3", { mat: "paint", seg: 10 })); }
    return o;
  };
  M.gate = () => [box(-1, 1, -10, 10, 0, 14.4, "#c0562c", { mat: "paint" }), box(1, 2.2, -10, 10, 3, 4, "#8a3d1e"), box(1, 2.2, -10, 10, 9, 10, "#8a3d1e")];
  M.power = (dead) => { const o = [box(84, 116, 44, 84, -2, 17, dead ? "#7d7770" : "#c7c2b6", { mat: "concrete", cap: dead ? "#3c3936" : "#77736b" })]; for (let i = 0; i < 4; i++) o.push(box(116, 116.4, 48 + i * 9, 53 + i * 9, 5, 12, "#ffd58a", { layer: 2, emit: dead ? undefined : ["#ffd58a", 0.5] })); return o; };
  const WALLS = [["#c9b48f", "#b5bfc4", "#d1c39f", "#a8b69d"], ["#a4583f", "#96503a", "#ad6448", "#8c4a37"]], ROOFS = ["#7a3327", "#4f5962", "#6b4230", "#3e4a44"];
  M.home = (h) => { const w = h.big ? 11 : 7.5, d = h.big ? 8 : 6, z = h.big ? 9 : 5.6; return [box(-w, w, -d, d, -3, z, WALLS[h.brick ? 1 : 0][h.k], { mat: "satin" }), prism([[-d - 1.2, z], [0, z + 6], [d + 1.2, z]], "x", -w - 1, w + 1, ROOFS[h.k], { mat: "matte" }), box(-w * 0.6, -w * 0.25, d, d + 0.3, 1, 3.6, "#ffd58a", { layer: 2, emit: lightTheme ? undefined : ["#ffd58a", 0.7] }), box(w * 0.25, w * 0.6, d, d + 0.3, 1, 3.6, "#ffd58a", { layer: 2, emit: lightTheme ? undefined : ["#ffd58a", 0.7] })]; };
  M.tree = (k) => (k ? [cyl(0, 0, 0.9, 0, 4, "#5a4632", 5), E.sphere([0, 0, 8], 5.2, lightTheme ? "#7f9a5a" : "#4d6a3c", { lat: 4, lon: 7, mat: "matte" })] : [cyl(0, 0, 0.8, 0, 3, "#5a4632", 5), lathe([[0, 2.4], [4.4, 2.4], [0, 16]], lightTheme ? "#5f8456" : "#37573b", { seg: 7, mat: "matte" })]);
  M.bridge = (x) => { const c = river(x), z = groundAt(x, c) + 13; return [box(x - 5, x + 5, c - 62, c + 62, z, z + 2, "#9a958c", Cn), box(x - 5, x - 4.3, c - 62, c + 62, z + 2, z + 3.6, "#77736b", Cn), box(x + 4.3, x + 5, c - 62, c + 62, z + 2, z + 3.6, "#77736b", Cn), ...[-36, 36].map((q2) => box(x - 3, x + 3, c + q2 - 2.5, c + q2 + 2.5, z - 20, z, "#8b867d", Cn))]; };
  // the water, one vertex to a corner, coloured by how fast and how foamy it is
  M.water = (V, broke, front, t) => {
    const { NX, NY, h, z, qx, qy } = V, dx = VG.dx, P = [], C = [], I = [], idx = new Int32Array((NX + 1) * (NY + 1)).fill(-1), wet = (i, j) => i >= 0 && j >= 0 && i < NX && j < NY && h[j * NX + i] > 0.25;
    const lakeEnd = V.iDam0, corner = (i, j) => { const k = j * (NX + 1) + i; if (idx[k] >= 0) return idx[k]; let s = 0, n = 0, sp = 0, dp = 0, zm = 0; for (let a = -1; a <= 0; a++) for (let b = -1; b <= 0; b++) if (wet(i + a, j + b)) { const c = (j + b) * NX + i + a, hh = h[c]; s += hh + z[c]; sp += Math.hypot(qx[c], qy[c]) / hh; dp += hh; n++; } if (n) { s /= n; sp /= n; dp /= n; }
      const x = VG.x0 + i * dx, mud = broke && i > lakeEnd ? 32 : 0, fr = sp / Math.sqrt(9.81 * Math.max(dp, 0.3)), y = VG.y0 + j * dx, grain = vnoise(x * 1.9 - t * sp * 1.1, y * 2.3) + 0.6 * vnoise(x * 4.1 - t * sp * 2, y * 4.7), foam = hclamp(Math.round((i > lakeEnd ? hclamp((fr - 0.95) * 1.7, 0, 3.4) + (fr > 0.7 ? grain * 1.5 : 0) : hclamp((sp - 9) * 0.3, 0, 4)) + (broke && x > front - 60 ? 3.5 * (1 - Math.max(0, front - x) / 60) + grain : 0)), 0, 7), dd = hclamp(Math.floor(dp / (i <= lakeEnd ? 26 : 4)), 0, 3);
      P.push([x, VG.y0 + j * dx, s]); C.push(PALW[mud + foam * 4 + dd]); return (idx[k] = P.length - 1); };
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { if (!wet(i, j)) continue; const a = corner(i, j), b = corner(i + 1, j), c = corner(i + 1, j + 1), d = corner(i, j + 1); I.push(a, b, c, a, c, d); }
    const Nn = P.map(() => [0, 0, 0]); for (let t2 = 0; t2 < I.length; t2 += 3) { const a = P[I[t2]], b = P[I[t2 + 1]], c = P[I[t2 + 2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (let q2 = 0; q2 < 3; q2++) { const n = Nn[I[t2 + q2]]; n[0] += nx; n[1] += ny; n[2] += nz; } } for (const n of Nn) { const l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
    const F = [], face = (p, r, z0, z1) => F.push([[p[0], p[1], z0], [r[0], r[1], z1], r], [[p[0], p[1], z0], r, p]);
    for (let i = 0; i < NX; i++) if (wet(i, NY - 1)) { const a = idx[NY * (NX + 1) + i], b = idx[NY * (NX + 1) + i + 1]; face([P[a][0], P[a][1] + 0.3, P[a][2]], [P[b][0], P[b][1] + 0.3, P[b][2]], Math.min(P[a][2], z[(NY - 1) * NX + i]), Math.min(P[b][2], z[(NY - 1) * NX + i])); }
    for (let j = 0; j < NY; j++) if (wet(0, j)) { const a = idx[j * (NX + 1)], b = idx[(j + 1) * (NX + 1)]; face(P[a], P[b], Math.min(P[a][2], z[j * NX]), Math.min(P[b][2], z[j * NX])); }
    return P.length ? [{ mesh: P, idx: I, norm: Nn, vcol: C, col: "#4c8fb5", mat: [0, 0.18] }, E.tris(F, broke ? "#4a5a5c" : lightTheme ? "#3f83ad" : "#1b4d74", { mat: [0, 0.3] })] : [];
  };
  return M;
}
