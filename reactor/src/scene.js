// ===================== the scene: Unit 4 cut open, or a PWR in its containment. Metres, with the RBMK's core at its real size =====================
const A0 = Math.PI * 0.62, A1 = Math.PI * 1.88, CUT = "#d9c9a6", CZ = 2; // the wedge facing you is cut out of everything round; the core's bottom is at z = 2
const inWedge = (x, y) => { let f = Math.atan2(y, x); if (f < -0.12 * Math.PI) f += 2 * Math.PI; return f < 0.62 * Math.PI; };
const LID = [-3.2, -3.6, 12]; // where Gertie stands: on the 2,000 t upper shield
const COLS = { absorber: "#3d5a86", graphite: "#c08c46", water: "#46a6e6" };
const heatCol = (k) => { const C = [[34, 26, 24], [120, 34, 16], [226, 84, 20], [255, 176, 60], [255, 246, 214]], x = hclamp(k, 0, 0.999) * 4, i = Math.floor(x), f = x - i; return "#" + [0, 1, 2].map((j) => Math.round(C[i][j] + (C[i + 1][j] - C[i][j]) * f).toString(16).padStart(2, "0")).join(""); };
const heatOf = (n) => hclamp((Math.log10(Math.max(n, 1e-4)) + 2.2) / 3.4, 0, 1);
function makeModels(E) {
  const { box, lathe, tube, cyl } = E, Cn = { mat: "concrete" }, St = { mat: "steel" }, Pt = { mat: "paint" };
  const wedge = (pr, col, o) => lathe(pr, col, Object.assign({ a0: A0, a1: A1, cap: CUT, seg: 40 }, o || {}));
  const CHAN = []; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const x = i * 1.05 + (j % 2 ? 0.52 : 0), y = j * 0.95; if (Math.hypot(x, y) < 5.5 && inWedge(x, y)) CHAN.push({ x, y, rod: (i * 3 + j * 5 + 100) % 3 === 0 }); }
  const RODS = CHAN.filter((c) => c.rod), M = { CHAN, RODS };
  const win = lightTheme ? "#9fb4c4" : "#ffd58a", wall = lightTheme ? "#d2cdc1" : "#8f8b83", wall2 = lightTheme ? "#c3bdb0" : "#7a766f", roof = lightTheme ? "#8d8a84" : "#4c4b4a";
  // outside: the turbine hall along the back, the block between the units, and the striped stack
  M.outside = () => {
    const o = [box(-64, 64, -72, -26, 0, 19, wall2, Object.assign({ cap: roof }, Cn)), box(-64, -26, -25, 40, 0, 26, wall, Object.assign({ cap: roof }, Cn)), box(-60, -34, -20, 14, 26, 38, wall2, Object.assign({ cap: roof }, Cn))];
    for (let i = 0; i < 12; i++) o.push(box(-60 + i * 10, -56 + i * 10, -26, -25.8, 6, 14, win, { layer: 2, emit: lightTheme ? undefined : [win, 0.12] }));
    for (let i = 0; i < 9; i++) o.push(cyl(-52 + i * 13, -60, 1.6, 19, 21.4, "#6d7278", 14, St));
    for (let i = 0; i < 8; i++) o.push(cyl(-46, -6, 4.4 - i * 0.16, 38 + i * 11, 49 + i * 11, i % 2 ? "#c23b2c" : "#e9e6df", 24, Pt));
    for (const [x, y] of [[-49, -9], [-43, -3], [-49, -3], [-43, -9]]) o.push(tube([[x * 1.02 - 1, y, 38], [-46 + (x + 46) * 0.9, -6 + (y + 6) * 0.9, 112]], 0.3, "#8d8f92", { mat: "steel", seg: 5 }));
    return o;
  };
  M.hall = (gone) => {
    const o = [box(-21, 21, -21, 21, -0.6, 0, "#5f646a", Cn)], z1 = gone ? 21 : 36, z2 = gone ? 17 : 36;
    o.push(box(-21, -19.5, -21, 21, 0, z1, "#a9a49a", { mat: "concrete", cap: "#8c877d" }), box(-19.5, 21, -21, -19.5, 0, z2, "#b5b0a5", { mat: "concrete", cap: "#8c877d" }));
    if (gone) for (let i = 0; i < 9; i++) o.push(box(-21, -19.5, -20 + i * 4.4, -17.4 + i * 4.4, z1, z1 + 1 + ((i * 37) % 11) * 0.8, "#a19c92", Cn), box(-18 + i * 4.3, -15.6 + i * 4.3, -21, -19.5, z2, z2 + 1 + ((i * 53) % 13) * 0.7, "#ada89e", Cn));
    else { o.push(box(-21, 21, -21, -11, 36, 37.2, "#77726a", Cn), box(-21, -11, -11, 21, 36, 37.2, "#77726a", Cn)); for (let i = 0; i < 6; i++) o.push(box(-19.6, -19.3, -16 + i * 6, -13 + i * 6, 22, 30, win, { layer: 2, emit: lightTheme ? undefined : [win, 0.08] })); }
    o.push(box(-21, 21, 19.5, 21, 0, 0.8, "#6d6a64", { mat: "concrete", cap: "#8a857b" }), box(19.5, 21, -21, 19.5, 0, 0.8, "#6d6a64", { mat: "concrete", cap: "#8a857b" }));
    const drum = [[0, -8.6], [1.2, -8.6], [1.5, -8.1], [1.5, 8.1], [1.2, 8.6], [0, 8.6]];
    o.push(lathe(drum, "#9ca3aa", { c: [-3.5, -15, 15], axis: "x", mat: "paint", seg: 20 }), lathe(drum, "#9ca3aa", { c: [-15, -3.5, 15], axis: "y", mat: "paint", seg: 20 }));
    for (const d of [-6, 6]) o.push(box(-3.9 + d, -3.1 + d, -15.4, -14.6, 0, 13.6, "#6f757b", St), box(-15.4, -14.6, -3.9 + d, -3.1 + d, 0, 13.6, "#6f757b", St));
    for (const [x, y] of [[-17, -5], [-17, 0], [-17, 5], [-5, -17], [0, -17], [5, -17]]) o.push(lathe([[0, 0], [1.4, 0], [1.4, 3.2], [1.0, 3.5], [0.9, 4.6], [0, 4.7]], "#5e7f9a", { c: [x, y, 0], mat: "paint", seg: 16 }));
    if (!gone) { o.push(box(-19, 17, -16.5, -14.5, 27, 28.6, "#c9a43a", Pt), box(-12, -8, -17.5, -13.5, 22, 30, "#d9b54a", Pt), box(-10.8, -9.2, -16.3, -14.7, 15, 22, "#b8bcc0", St)); for (let i = 0; i < 14; i++) { const a = A0 + ((A1 - A0) * (i + 0.5)) / 14, r = 7.4, p0 = [r * Math.cos(a), r * Math.sin(a), 11.6], p1 = i % 2 ? [-15, -2 + (i % 5) * 1.5, 15] : [-2 + (i % 5) * 1.5, -15, 15]; o.push(tube([p0, [p0[0] * 1.1, p0[1] * 1.1, 13.4], [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 15.2], p1], 0.13, "#8d939b", { mat: "steel", seg: 5 })); } }
    o.push(wedge([[10, 0], [10, 14], [7.6, 14], [7.6, 0], [10, 0]], "#9b968c", { mat: "concrete", closed: true }), wedge([[0, 0], [7.6, 0], [7.6, CZ], [0, CZ]], "#a39d93", Cn));
    return o;
  };
  M.lid = (whole) => [whole ? lathe([[0, -1.5], [7.5, -1.5], [7.5, 1.5], [0, 1.5]], "#b9b3a8", { mat: "concrete", seg: 36 }) : wedge([[0, 9.1], [7.5, 9.1], [7.5, 12], [0, 12]], "#b9b3a8", Cn), ...(whole ? [] : [wedge([[5.9, CZ], [7.4, CZ], [7.4, 9.1], [5.9, 9.1], [5.9, CZ]], "#4a4540", { mat: "matte", closed: true, cap: "#5a534c" })])];
  // the graphite, slice by slice, each glowing as hard as its own neutrons are working
  M.core = (St8, boomed, t) => {
    const out = [], n = St8.n, N = n.length, G = 14;
    for (let g = 0; g < G; g++) { const i = Math.floor((g * N) / G), v = (n[i] + n[Math.min(N - 1, i + 1)]) / 2, k = boomed ? 0.55 + 0.25 * Math.sin(t * 2 + g) : heatOf(v), c = heatCol(k), z0 = CZ + g * 0.5; out.push(wedge([[0, z0], [5.8, z0], [5.8, z0 + 0.5], [0, z0 + 0.5]], c, { mat: "matte", cap: c, emit: [c, 0.15 + k * 0.85], bevel: 0 })); }
    if (boomed) return out;
    for (const c of CHAN) if (!c.rod) out.push(tube([[c.x, c.y, CZ], [c.x, c.y, CZ + 7]], 0.1, "#1b1715", { mat: "steel", seg: 5 }));
    // the control rods in the cut: absorber on top, the graphite displacer on its link below, and the water it leaves
    const T = St8.T, nIn = Math.round((RODS.length * St8.nin) / T.rods);
    RODS.forEach((c, j) => {
      const d = (j * 5) % RODS.length < nIn ? St8.inD : St8.outD, tip = CZ + 7 - 7 * d, seg = (z0, z1, r, col, o) => { const a = Math.max(CZ, z0), b = z1; if (b - a > 0.05) out.push(tube([[c.x, c.y, a], [c.x, c.y, b]], r, col, Object.assign({ seg: 7, mat: "satin" }, o || {}))); };
      seg(tip, tip + 7, 0.24, COLS.absorber); const lo = St8.o.rodFix ? CZ : CZ + 1.25 - 7 * d, hi = St8.o.rodFix ? tip : CZ + 5.75 - 7 * d;
      seg(lo, hi, 0.24, COLS.graphite); seg(hi, tip, 0.2, COLS.water, { emit: [COLS.water, 0.18] }); seg(CZ, Math.min(lo, CZ + 7), 0.2, COLS.water, { emit: [COLS.water, 0.18] });
    });
    return out;
  };
  // ---------- the PWR: fuel under water in a steel vessel, inside a steel-lined concrete containment ----------
  const ASSY = []; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = i * 0.72, y = j * 0.72; if (Math.hypot(x, y) < 3) ASSY.push({ x, y, rod: (i + j * 2 + 40) % 4 === 0 }); }
  const VZ = (z) => 4 + (z - 6.2) * 1.4;
  M.pwr = () => {
    const o = [], cOut = [[21.5, 0], [21.5, 30], [19.8, 36], [15.2, 41], [8.2, 44.5], [0.1, 46]], cIn = [[0.1, 44.5], [7.6, 43.2], [14.2, 40], [18.5, 35.5], [20, 30], [20, 0]];
    o.push(wedge(cOut.concat(cIn, [cOut[0]]), "#c9c4b9", { mat: "concrete", closed: true }), lathe([[0, 0], [20, 0], [20, 1.5], [0, 1.5]], "#8a8f94", { mat: "concrete", seg: 40 }));
    for (const [x, y] of [[-10, 3], [3, -10]]) { o.push(lathe([[0, 1.5], [2.2, 1.5], [2.2, 17.4], [3, 18.6], [3, 25.4], [2.5, 26.5], [1.2, 27.1], [0, 27.2]], "#c8ccd1", { c: [x, y, 0], mat: "paint", seg: 22 })); for (const dz of [0.7, -0.7]) o.push(tube([[0, 0, 13 + dz], [x * 0.45, y * 0.45, 9 + dz * 0.5], [x * 0.85, y * 0.85, 5.5 + dz]], 0.55, "#aab0b6", { mat: "steel", seg: 8 })); }
    o.push(lathe([[0, 6], [1.3, 6], [1.3, 21.2], [0.9, 22], [0, 22.3]], "#c8ccd1", { c: [-8, -8, 0], mat: "paint", seg: 18 }), box(-8.4, -7.6, -8.4, -7.6, 1.5, 6, "#6f757b", St));
    for (const [x, y] of [[-12, -2], [-2, -12]]) o.push(lathe([[0, 1.5], [1, 1.5], [1, 4.4], [0.7, 4.8], [0.7, 6.4], [0, 6.5]], "#5e7f9a", { c: [x, y, 0], mat: "paint", seg: 14 }));
    o.push(box(-14, 14, -15.5, -13, 32, 33.5, "#c9a43a", Pt), box(-15.5, -13, -14, 14, 32, 33.5, "#c9a43a", Pt));
    const vO = [[6.2, 0.1], [6.6, 1.2], [7.6, 2.1], [9, 2.3], [17, 2.3], [18.4, 2.1], [19.4, 1.3], [19.8, 0.1]], vI = [[19.4, 0.1], [19, 1.1], [18.1, 1.85], [17, 2.05], [9, 2.05], [7.9, 1.85], [7, 1], [6.6, 0.1]], mm = (a) => a.map(([z, r]) => [r * 1.6, VZ(z)]);
    o.push(wedge(mm(vO).concat(mm(vI), [mm(vO)[0]]), "#8f969d", { mat: "steel", closed: true, cap: "#b9bfc6" }));
    for (let i = 0; i < 9; i++) { const a = i * 0.7, r = i ? 1.5 : 0; o.push(tube([[Math.cos(a) * r, Math.sin(a) * r, 22.6], [Math.cos(a) * r, Math.sin(a) * r, 26.5]], 0.16, "#aeb4bb", { mat: "steel", seg: 5 })); }
    return o;
  };
  M.pwrCore = (C, dry, t) => {
    const out = [], melt = dry ? dry.melt : 0, hot = dry ? hclamp((dry.T - 500) / 2300, 0, 1) : 0, G = 7, N = C.n.length, z0 = 10.7 - melt * 1.5, top = 15.8 - melt * 4.6, water = dry ? dry.water : 1;
    if (melt < 0.92) for (const a of ASSY) {
      if (!inWedge(a.x, a.y) && Math.hypot(a.x, a.y) > 2.3) continue;
      for (let g = 0; g < G; g++) { const v = C.n[Math.floor(((g + 0.5) * N) / G)], k = dry ? 0.1 + hot * 0.75 : heatOf(v) * 0.68, c = heatCol(k), h = (top - z0) / G; out.push(box(a.x - 0.3, a.x + 0.3, a.y - 0.3, a.y + 0.3, z0 + g * h, z0 + (g + 1) * h, c, { mat: "metal", bevel: 0, emit: [c, 0.1 + 0.6 * k] })); }
      if (a.rod) { const zb = 15.8 - 5.1 * (C.scramAt === null ? (C.nin / C.T.rods) * 0.6 : C.outD); out.push(tube([[a.x, a.y, zb], [a.x, a.y, zb + 6.2]], 0.1, COLS.absorber, { mat: "satin", seg: 5 })); }
    }
    if (melt > 0.03) { const r = (0.6 + melt * 1.3) * 1.6; out.push(lathe([[0, 4.5], [r, 4.7], [r * 0.9, 4.7 + melt * 2.2], [0, 4.9 + melt * 2.4]], "#7a3a1a", { mat: "matte", emit: ["#ff7a2a", 0.75 + 0.2 * Math.sin(t * 4)], seg: 20 })); }
    if (water > 0.02) out.push(lathe([[0, 6.4], [3.2, 7.4], [3.2, 7.4 + 13.5 * water], [0, 7.4 + 13.5 * water]], "#3f8fe0", { mat: "glass", opacity: 0.32, seg: 28, emit: ["#3d8bff", 0.1 + 0.3 * heatOf(C.P)] }));
    return out;
  };
  M.ground = () => [box(-120, 110, -120, 110, -1.4, -0.6, lightTheme ? "#c9cfbf" : "#23282a", { mat: "matte" })];
  M.chunk = (s, gr) => [box(-s, s, -s, s, -s * 1.5, s * 1.5, gr ? "#2b2826" : "#8d887f", { mat: "matte", emit: gr ? ["#ff6a2a", 0.4] : undefined })];
  return M;
}
