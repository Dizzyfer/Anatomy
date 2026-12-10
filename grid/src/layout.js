// ===================== where everything is =====================
// A made-up country on the plinth, in map units (about a kilometre each; the buildings are drawn far bigger than that so
// you can see them). x runs east, y north. The coalfield is in the north-east, the nuclear station on the coast to the
// south-west, the pumped storage scheme in the western mountains, and the interconnector leaves the east edge.
function makeLayout() {
  const L = { plinth: [-44, 44, -28, 28], seaY: -24.5, stations: [], towns: [], lines: [], pylons: [], cam: {} };
  const st = (id, kind, cx, cy, hw, hd, name) => { const s = { id, kind, name, x: cx, y: cy, bb: [cx - hw, cx + hw, cy - hd, cy + hd], units: [] }; L.stations.push(s); return s; };
  // ---- coal: six stations, six units each, three cooling towers (two units to a tower) ----
  const coalAt = [[15, 9.5], [26, 9.5], [37, 9.5], [15, 20], [26, 20], [37, 20]];
  coalAt.forEach(([cx, cy], k) => {
    const s = st("C" + (k + 1), "coal", cx, cy, 4.5, 3.5, "Coal station " + (k + 1));
    for (let i = 0; i < 6; i++) { const tw = Math.floor(i / 2); s.units.push({ id: s.id + "-" + (i + 1), x: cx - 2.6 + tw * 2.6, y: cy + 1.6, tower: tw, lamp: [cx - 3.2 + i * 1.28, cy - 2.9] }); }
  });
  // ---- nuclear: two units on the coast ----
  { const s = st("N", "nuclear", -32, -19.5, 6.5, 5, "Nuclear station"); for (let i = 0; i < 2; i++) s.units.push({ id: "N-" + (i + 1), x: -35 + i * 5, y: -18.5, lamp: [-34 + i * 4, -23.6] }); }
  // ---- pumped storage in the mountains: four units at the foot of the dam (the black start station) ----
  { const s = st("P", "pumped", -34, 15, 8, 9, "Pumped storage"); for (let i = 0; i < 4; i++) s.units.push({ id: "P-" + (i + 1), x: -36.5 + i * 1.7, y: 8.6, lamp: [-36.5 + i * 1.7, 7.2] }); }
  // ---- gas turbines, standing by near the coast ----
  { const s = st("G", "gas", 14, -18.5, 4, 3.5, "Gas turbines"); for (let i = 0; i < 4; i++) s.units.push({ id: "G-" + (i + 1), x: 11.6 + i * 1.6, y: -18.5, lamp: [11.6 + i * 1.6, -21.4] }); }
  // ---- wind and solar (no units: no inertia, nothing to trip one at a time) ----
  st("W", "wind", -15, 22, 7, 4, "Wind farm");
  st("S", "solar", -15, 8, 5, 3.5, "Solar farm");
  // ---- towns, split into suburbs. Every UFLS stage and every scheduled stage has a suburb; the centres never go dark ----
  const town = (id, cx, cy, hw, hd, stages, dense) => {
    const t = { id, x: cx, y: cy, bb: [cx - hw, cx + hw, cy - hd, cy + hd], suburbs: [] };
    // cut the town into a grid of patches, the middle one the centre, the rest in turn to the stages
    let nx = Math.max(2, Math.round(hw / 2.2)), ny = Math.max(2, Math.round(hd / 2.2));
    while (nx * ny < stages.length + 1) { if (nx * hd <= ny * hw) nx++; else ny++; }
    const cells = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x0 = cx - hw + (2 * hw * i) / nx, y0 = cy - hd + (2 * hd * j) / ny, d = Math.hypot(x0 + hw / nx - cx, y0 + hd / ny - cy);
      cells.push({ x0, x1: x0 + (2 * hw) / nx, y0, y1: y0 + (2 * hd) / ny, d });
    }
    cells.sort((a, b) => a.d - b.d);
    const groups = [0].concat(stages); // 0: the centre
    cells.forEach((c, k) => {
      const stage = groups[k % groups.length], sid = id + "-" + (k < groups.length ? stage : stage + "b");
      let sub = t.suburbs.find((s) => s.stage === stage);
      if (!sub) { sub = { id: id + "-" + stage, stage, blocks: [] }; t.suburbs.push(sub); }
      // blocks: a deterministic scatter, taller towards the middle
      let seed = (c.x0 * 73.1 + c.y0 * 19.7) | 0;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      const n = dense ? 9 : 7, tall = stage === 0 ? (dense ? 3.4 : 1.5) : dense ? 0.9 : 0.55;
      for (let b = 0; b < n; b++) {
        const w = 0.35 + rnd() * 0.45, dd = 0.35 + rnd() * 0.45, x = c.x0 + 0.3 + rnd() * (c.x1 - c.x0 - 0.6 - w), y = c.y0 + 0.3 + rnd() * (c.y1 - c.y0 - 0.6 - dd);
        sub.blocks.push([x, x + w, y, y + dd, 0.25 + rnd() * tall]);
      }
      void sid;
    });
    L.towns.push(t);
    return t;
  };
  town("T1", 0, -4, 8, 6, [1, 2, 6, 7, 10, 13, "sched1", "sched2", "sched5"], true);
  town("T2", -22, -4, 5, 5, [3, 8, 11, "sched3", "sched6"]);
  town("T3", 28, -10, 6, 6, [4, 9, 12, "sched4", "sched7"]);
  town("T4", -1, 18.5, 5, 4.5, [5, "sched8"]);
  // ---- transmission: each station to the nearest towns, pylons along the way, and the interconnector east ----
  const S = (id) => L.stations.find((s) => s.id === id), T = (id) => L.towns.find((t) => t.id === id);
  const link = (a, b) => L.lines.push([[a.x, a.y], [b.x, b.y]]);
  for (const c of ["C1", "C2", "C3", "C4", "C5", "C6"]) link(S(c), T(+c[1] <= 3 ? "T3" : "T4"));
  link(S("C1"), T("T1")); link(S("C4"), T("T1")); link(S("N"), T("T2")); link(S("N"), T("T1")); link(S("P"), T("T2")); link(S("P"), T("T4"));
  link(S("G"), T("T1")); link(S("G"), T("T3")); link(S("W"), T("T4")); link(S("S"), T("T2")); link(T("T1"), T("T3")); link(T("T2"), T("T1"));
  L.tie = [[37, 9.5], [43.5, 1]];
  L.lines.push(L.tie);
  for (const [a, b] of L.lines) { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let i = 1; i < n; i++) L.pylons.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, Math.atan2(b[1] - a[1], b[0] - a[0])]); }
  // ---- cameras: the whole country, and each station close up ----
  L.cam.all = { off: [3, 10, 0], zoom: 0.93 }; // nudged so the coalfield clears the meter in the top left
  for (const s of L.stations) L.cam[s.id] = { off: [s.x, s.y, 0], zoom: 2.4 };
  for (const t of L.towns) L.cam[t.id] = { off: [t.x, t.y, 0], zoom: 2.2 };
  return L;
}
