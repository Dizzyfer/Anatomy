// ===================== the puck panel: a slice through the coffee =====================
// The 2D slice the physics solves (40 across the basket, 20 down the bed), coloured by the pressure in the water, by
// how fast it moves, or by how much of each cell's coffee has dissolved. The screen is at the top, the basket floor at
// the bottom; a tilted tamp shows as the bed's top sloping.
const PANEL_VIEWS = { pressure: { label: "Pressure", unit: "bar" }, flow: { label: "Flow", unit: "speed" }, extraction: { label: "Extracted", unit: "%" } };
function ramp(t, view) {
  t = Math.max(0, Math.min(1, t));
  const stops = view === "extraction" ? [[46, 30, 20], [120, 72, 36], [214, 160, 80], [255, 232, 170]] : view === "flow" ? [[16, 24, 48], [24, 90, 170], [80, 190, 255], [235, 250, 255]] : [[30, 20, 60], [120, 40, 110], [230, 90, 60], [255, 210, 90]];
  const x = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i, a = stops[i], b = stops[i + 1];
  return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * f) + "," + Math.round(a[1] + (b[1] - a[1]) * f) + "," + Math.round(a[2] + (b[2] - a[2]) * f) + ")";
}
function makePanel(el) {
  el.innerHTML = '<div class="es-pk-head"><span class="es-pk-t">The puck</span><span class="es-pk-v">'
    + Object.entries(PANEL_VIEWS).map(([k, v], i) => '<button type="button" data-view="' + k + '" aria-pressed="' + (i === 0) + '">' + v.label + "</button>").join("")
    + '</span></div><canvas class="es-pk-c" width="240" height="120"></canvas><div class="es-pk-l"><span data-pk="lo"></span><span data-pk="note"></span><span data-pk="hi"></span></div>';
  const cv = el.querySelector("canvas"), g = cv.getContext("2d");
  const P = { el, view: "pressure", last: 0 };
  for (const b of el.querySelectorAll("[data-view]")) b.addEventListener("click", () => { P.view = b.dataset.view; for (const o of el.querySelectorAll("[data-view]")) o.setAttribute("aria-pressed", String(o === b)); P.last = 0; });
  const lab = (k, t) => { const n = el.querySelector("[data-pk=" + k + "]"); if (n.textContent !== t) n.textContent = t; };
  P.draw = (p, Pbar, now) => {
    if (now - P.last < 0.1 && P.last) return; P.last = now || 1e-6;
    const W = cv.width, Hh = cv.height, NX = p.NX, NZ = p.NZ, f = p.fields(), maxH = Math.max(...p.heightMm), clear = 18;
    g.clearRect(0, 0, W, Hh);
    const pad = 8, sx = (W - 2 * pad) / NX, sy = (Hh - 2 * pad) / clear;
    let vmax = 0; if (P.view === "flow") for (const v of f.speed) vmax = Math.max(vmax, v);
    for (let i = 0; i < NX; i++) {
      const h = p.heightMm[i], top = Hh - pad - h * sy, dz = (h * sy) / NZ;
      for (let j = 0; j < NZ; j++) {
        const k = j * NX + i, v = P.view === "pressure" ? f.P[k] / Math.max(9, Pbar || 0) : P.view === "flow" ? (vmax > 0 ? Math.sqrt(f.speed[k] / vmax) : 0) : f.extracted[k] / 0.35;
        g.fillStyle = ramp(v, P.view); g.fillRect(pad + i * sx, top + j * dz, sx + 0.6, dz + 0.6);
      }
    }
    g.strokeStyle = "rgba(200,200,210,.55)"; g.lineWidth = 1; g.strokeRect(pad - 1, pad - 1 + (clear - Math.max(clear, maxH)) * sy, W - 2 * pad + 2, Hh - 2 * pad + 2);
    g.fillStyle = "rgba(200,200,210,.8)"; g.fillRect(pad, pad - 3, W - 2 * pad, 2);
    if (P.view === "pressure") { lab("lo", "0"); lab("hi", Math.max(9, Pbar || 0).toFixed(0) + " bar"); lab("note", "screen above, basket below"); }
    else if (P.view === "flow") { lab("lo", "still"); lab("hi", "fastest"); const c = p.channel(); lab("note", c.ratio > 1.5 ? "channel: " + c.ratio.toFixed(1) + "× the average" : "even"); }
    else { lab("lo", "0 %"); lab("hi", "35 %"); lab("note", "of each bit's coffee dissolved"); }
  };
  return P;
}
