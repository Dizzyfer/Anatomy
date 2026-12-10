// ===================== what is under the pointer =====================
// pick(L, project, sx, sy): sx, sy in stage canvas pixels; project maps a map point [x, y, z] to the same pixels (the
// engine's own camera). A unit's lamp within 14 px wins, then a station's footprint, then a town block within 10 px.
function pick(L, project, sx, sy) {
  let best = null, bd = 14;
  for (const s of L.stations) for (const u of s.units) {
    const p = project([u.lamp[0], u.lamp[1], 0.3]), d = Math.hypot(p[0] - sx, p[1] - sy);
    if (d < bd) { bd = d; best = { kind: "unit", id: u.id }; }
  }
  if (best) return best;
  const inside = (poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > sy !== yj > sy && sx < ((xj - xi) * (sy - yi)) / (yj - yi) + xi) c = !c; } return c; };
  for (const s of L.stations) { const [x0, x1, y0, y1] = s.bb; if (inside([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((q) => project([q[0], q[1], 0])))) return { kind: "station", id: s.id }; }
  bd = 10;
  for (const t of L.towns) for (const sb of t.suburbs) for (const b of sb.blocks) {
    const p = project([(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4]]), d = Math.hypot(p[0] - sx, p[1] - sy);
    if (d < bd) { bd = d; best = { kind: "suburb", id: sb.id }; }
  }
  return best;
}
