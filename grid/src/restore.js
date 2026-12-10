// ===================== what the black start lights up, and in what order =====================
// makeRestore(L): the island grows along real lines on the map, from the pumped storage station P to the town T4 and on
// to coal station C4. pathSegs are those wires, cut the way the page cuts every line (a pylon about every 4 map units),
// in order from P. T4's houses come back centre first, so housesLit(MW) says how many of them the restored MW lights.
// After the first town the rest of the country follows in a wave outward from P along the lines (waveOrder, by distance
// along the network), compressed into a few seconds here.
function makeRestore(L) {
  const S = (id) => L.stations.find((s) => s.id === id), T = (id) => L.towns.find((t) => t.id === id);
  const cut = (a, b) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)), out = []; for (let i = 0; i < n; i++) out.push([[a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n]]); return out; };
  const xy = (o) => [o.x, o.y];
  const pathSegs = cut(xy(S("P")), xy(T("T4"))).concat(cut(xy(T("T4")), xy(S("C4"))));
  const pathLit = (frac) => Math.round(Math.max(0, Math.min(1, frac)) * pathSegs.length);
  // T4's houses: the centre suburb first, then the rest nearest the middle first
  const t4 = T("T4"), centre = t4.suburbs.find((sb) => sb.stage === 0), rest = [];
  for (const sb of t4.suburbs) if (sb !== centre) sb.blocks.forEach((b, k) => rest.push([sb.id, k, Math.hypot((b[0] + b[1]) / 2 - t4.x, (b[2] + b[3]) / 2 - t4.y)]));
  rest.sort((a, b) => a[2] - b[2]);
  const t4Order = centre.blocks.map((b, k) => [centre.id, k]).concat(rest.map(([id, k]) => [id, k]));
  const housesLit = (MW) => Math.round((Math.max(0, Math.min(ISLAND.TOWN_MW, MW)) / ISLAND.TOWN_MW) * t4Order.length);
  // the network: stations and towns are nodes, lines the edges; shortest distance from P along the lines
  const nodes = L.stations.map((s) => ({ kind: "station", id: s.id, p: xy(s) })).concat(L.towns.map((t) => ({ kind: "town", id: t.id, p: xy(t) })));
  const at = (p) => nodes.find((n) => Math.hypot(n.p[0] - p[0], n.p[1] - p[1]) < 1e-6);
  const edges = [];
  for (const [a, b] of L.lines) { const na = at(a), nb = at(b); if (na && nb && na !== nb) edges.push([na, nb, Math.hypot(a[0] - b[0], a[1] - b[1])]); }
  const d = new Map(nodes.map((n) => [n, Infinity])), done = new Set();
  d.set(nodes.find((n) => n.id === "P"), 0);
  for (;;) {
    let u = null; for (const n of nodes) if (!done.has(n) && d.get(n) < Infinity && (!u || d.get(n) < d.get(u))) u = n;
    if (!u) break;
    done.add(u);
    for (const [a, b, w] of edges) { const v = a === u ? b : b === u ? a : null; if (v && d.get(u) + w < d.get(v)) d.set(v, d.get(u) + w); }
  }
  const waveOrder = nodes.map((n) => ({ kind: n.kind, id: n.id, d: d.get(n) === Infinity ? 0 : d.get(n) })).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  const dMax = waveOrder[waveOrder.length - 1].d || 1;
  const waveAt = (u) => new Set(waveOrder.filter((w) => w.d <= Math.max(0, u) * dMax + 1e-9).map((w) => w.id));
  return { pathSegs, pathLit, t4Order, housesLit, waveOrder, waveAt };
}
