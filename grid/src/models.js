// ===================== what everything looks like =====================
// makeParts(L, K, theme): static() is the land, the stations and the lines; unitParts(id, running) a unit's lamp;
// suburbParts(id, lit) a suburb's houses, windows glowing when it has power; plumes lists where each unit's steam rises.
function makeParts(L, K, theme) {
  const lt = theme === "light", { box, cyl, prism, lathe, tube, sphere } = K;
  const COL = {
    land: lt ? "#66704f" : "#1b231e", land2: lt ? "#727c58" : "#232c25", rock: lt ? "#8b8376" : "#3b3a38", rock2: lt ? "#a29a8b" : "#4a4844",
    sea: lt ? "#5f87a0" : "#14243a", water: lt ? "#6f97b0" : "#1b3350", concrete: lt ? "#c9c5bc" : "#8a877f", tower: lt ? "#d8d4ca" : "#a19d94",
    hall: lt ? "#b7b2a7" : "#6f6c66", roof: lt ? "#7b7a78" : "#3e3e40", steel: lt ? "#8d949a" : "#5f666c", dome: lt ? "#e4e1d8" : "#b9b5ab",
    panel: lt ? "#2f4a6a" : "#1a2c44", house: lt ? "#7a6f62" : "#3a3029", houseDark: lt ? "#59544d" : "#1b1a18", glow: "#ffb45a", glowCold: "#cfe3ff",
    blade: lt ? "#f0efea" : "#c9c7c0", road: lt ? "#6f6b63" : "#2a2927", line: lt ? "#4a4f55" : "#7c8590",
  };
  const parts = [];
  const S = (id) => L.stations.find((s) => s.id === id);
  // ---- land: the sea along the south, hills under the wind farm, mountains behind the dam, a strip of road ----
  parts.push(box(L.plinth[0], L.plinth[1], L.plinth[2], L.seaY, -0.02, 0.03, COL.sea, { mat: "water", bevel: 0 }));
  parts.push(box(L.plinth[0], L.plinth[1], L.seaY, L.seaY + 0.5, 0, 0.12, lt ? "#c9b98f" : "#4d4836", { mat: "matte", bevel: 0 }));
  const hill = (x, y, r, h, col) => parts.push(lathe([[0, h], [r * 0.45, h * 0.8], [r * 0.85, h * 0.3], [r, 0]], col, { c: [x, y, 0], axis: "z", seg: 16, mat: "matte" }));
  for (const [x, y, r, h] of [[-21, 23, 5, 1.6], [-12, 21, 5.5, 1.2], [-8, 25, 3.5, 0.8]]) hill(x, y, r, h, COL.land2);
  const P = S("P");
  for (const [x, y, r, h, c] of [[-40, 21, 6, 7, COL.rock], [-31, 24, 7, 6, COL.rock2], [-26, 25, 5, 4.5, COL.rock], [-42, 12, 4.5, 4, COL.rock2]]) hill(x, y, r, h, c);
  // pumped storage: the upper reservoir on the mountain, the dam wall across its lip, the penstock down to the powerhouse,
  // and the lower reservoir at the foot
  parts.push(box(-38, -29, 14, 21, 4.6, 5.0, COL.rock2, { mat: "concrete" }), box(-37.4, -29.6, 14.6, 20.4, 5.0, 5.15, COL.water, { mat: "water", bevel: 0 }));
  parts.push(box(-38, -29, 13.4, 14.2, 0, 5.4, COL.concrete, { mat: "concrete" }));
  parts.push(tube([[-33.5, 13.6, 4.8], [-33.5, 11, 2.4], [-33.5, 9.6, 0.8]], 0.35, COL.steel, { seg: 10, mat: "steel" }));
  parts.push(box(-38, -30, 7.6, 9.6, 0, 1.6, COL.hall, { mat: "concrete" }), box(-38.2, -29.8, 7.4, 9.8, 1.6, 1.85, COL.roof, { mat: "matte" }));
  parts.push(box(-39.5, -28.5, 2, 6.6, -0.02, 0.06, COL.water, { mat: "water", bevel: 0 }));
  void P;
  // ---- coal stations: three cooling towers, a boiler house, two chimneys, a coal yard ----
  for (const s of L.stations.filter((q) => q.kind === "coal")) {
    const { x, y } = s;
    for (let t = 0; t < 3; t++) { const cx = x - 2.6 + t * 2.6, cy = y + 1.6; parts.push(lathe([[1.15, 0], [0.82, 2.4], [0.72, 3.3], [0.8, 4.1], [0.74, 4.1]], COL.tower, { c: [cx, cy, 0], axis: "z", seg: 22, mat: "concrete" })); }
    parts.push(box(x - 3.8, x + 3.8, y - 2.2, y - 0.4, 0, 2.6, COL.hall, { mat: "concrete" }), box(x - 3.9, x + 3.9, y - 2.3, y - 0.3, 2.6, 2.8, COL.roof, { mat: "matte" }));
    for (const cx of [x - 1.2, x + 1.2]) parts.push(cyl(cx, y - 1.3, 0.28, 2.8, 6.4, COL.concrete, 14, { mat: "concrete" }), cyl(cx, y - 1.3, 0.3, 6.2, 6.5, "#9c4130", 14, { mat: "paint" }));
    parts.push(prism([[x - 4.2, y - 3.4], [x - 2.2, y - 3.4], [x - 3.2, y - 2.6]], "z", 0, 0.5, "#141416", { mat: "matte" }));
  }
  // ---- nuclear: two domed containments, a turbine hall, a breakwater ----
  { const s = S("N"); for (const u of s.units) { parts.push(cyl(u.x, u.y, 1.6, 0, 2.2, COL.dome, 26, { mat: "concrete" }), lathe([[1.6, 0], [1.45, 0.7], [1.0, 1.35], [0, 1.6]], COL.dome, { c: [u.x, u.y, 2.2], axis: "z", seg: 26, mat: "satin" })); }
    parts.push(box(s.x - 5, s.x + 5, s.y - 4.2, s.y - 2.4, 0, 1.6, COL.hall, { mat: "concrete" }), box(s.x - 5.1, s.x + 5.1, s.y - 4.3, s.y - 2.3, 1.6, 1.8, COL.roof, { mat: "matte" }));
    parts.push(box(s.x - 6, s.x + 6, L.seaY - 2.6, L.seaY - 2.0, -0.02, 0.4, COL.concrete, { mat: "concrete" })); }
  // ---- gas turbines: four packages with exhaust stacks ----
  for (const u of S("G").units) parts.push(box(u.x - 0.6, u.x + 0.6, u.y - 1.4, u.y + 0.8, 0, 1.0, COL.hall, { mat: "satin" }), cyl(u.x, u.y + 1.1, 0.3, 0, 2.4, COL.steel, 12, { mat: "steel" }));
  // ---- solar: rows of panels tilted to the north (it is the southern hemisphere) ----
  { const s = S("Q") || S("S"); for (let r = 0; r < 7; r++) for (let c = 0; c < 2; c++) { const x0 = s.bb[0] + 0.4 + c * 4.9, y0 = s.bb[2] + 0.5 + r * 0.95; parts.push(prism([[y0, 0.25], [y0 + 0.6, 0.55], [y0 + 0.6, 0.6], [y0, 0.3]], "x", x0, x0 + 4.4, COL.panel, { mat: "glass" })); } }
  // ---- transmission lines: a pylon every so often, the wires drawn by the page (they sag between pylons) ----
  for (const [x, y, a] of L.pylons) {
    const c = Math.cos(a + Math.PI / 2) * 0.55, s = Math.sin(a + Math.PI / 2) * 0.55;
    parts.push(tube([[x - c * 0.5, y - s * 0.5, 0], [x, y, 2.4], [x + c * 0.5, y + s * 0.5, 0]], 0.05, COL.steel, { seg: 4, mat: "steel" }));
    parts.push(tube([[x - c, y - s, 2.2], [x + c, y + s, 2.2]], 0.05, COL.steel, { seg: 4, mat: "steel" }));
  }
  // the interconnector's last pylon and a sign at the edge
  parts.push(box(42.6, 43.8, 0.2, 1.8, 0, 0.6, COL.concrete, { mat: "concrete" }));
  const unitById = {};
  for (const s of L.stations) for (const u of s.units) unitById[u.id] = { s, u };
  const subById = {};
  for (const t of L.towns) for (const sb of t.suburbs) subById[sb.id] = sb;
  return {
    COL,
    static: () => parts,
    // a unit's status lamp: green running, red tripped, amber standing by
    unitParts: (id, state) => {
      const { u } = unitById[id], col = state === true || state === "run" ? "#46d17a" : state === "standby" ? "#f2b13a" : "#ff4b3e";
      return [cyl(u.lamp[0], u.lamp[1], 0.28, 0, 0.55, col, 12, { mat: "plastic", glow: [col, 0.9] })];
    },
    // a suburb: houses with their windows lit, or dark
    suburbParts: (id, lit) => {
      const out = [];
      for (const [x0, x1, y0, y1, h] of subById[id].blocks) {
        out.push(box(x0, x1, y0, y1, 0, h, lit ? COL.house : COL.houseDark, lit ? { mat: "matte", glow: [COL.glow, lt ? 0.6 : 0.85] } : { mat: "matte" }));
        out.push(box(x0 - 0.03, x1 + 0.03, y0 - 0.03, y1 + 0.03, h, h + 0.08, lit ? "#5b5148" : "#1c1b19", { mat: "matte" }));
      }
      return out;
    },
    // wind turbines: the tower and nacelle; the page turns the blades (none when the grid is dark)
    turbines: () => { const W = S("W"), out = []; for (let i = 0; i < 9; i++) { const x = W.bb[0] + 1 + (i % 5) * 3, y = W.bb[2] + 1 + Math.floor(i / 5) * 4 + (i % 2) * 0.8; out.push({ x, y, z: 4.4 + (i % 3) * 0.3 }); } return out; },
    plumes: L.stations.flatMap((s) => s.units.filter(() => s.kind === "coal").map((u) => ({ unitId: u.id, p: [u.x, u.y, 4.3] }))),
  };
}
