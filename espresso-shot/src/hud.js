// ===================== the meter: two dials and the shot's numbers =====================
// The brew dial reads the group (0 to 16 bar, 9 marked); the boiler dial reads the boiler (0 to 2.5 bar, the
// pressure switch's band in green, the safety valve's 1.8 in red). Then the temperatures, flow, time, cup, strength,
// extraction and the taste call (a labelled rule of thumb).
const HUD = { brewMax: 16, boilMax: 2.5, sweep: 240 };
function dialSvg(cls, max, marks) {
  const a0 = 90 + HUD.sweep / 2, R = 40, c = 50, pt = (v, r) => { const a = ((a0 + (v / max) * HUD.sweep) * Math.PI) / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)]; };
  const arc = (v0, v1, r) => { const [x0, y0] = pt(v0, r), [x1, y1] = pt(v1, r); return "M" + x0.toFixed(1) + " " + y0.toFixed(1) + "A" + r + " " + r + " 0 " + ((v1 - v0) / max * HUD.sweep > 180 ? 1 : 0) + " 1 " + x1.toFixed(1) + " " + y1.toFixed(1); };
  let s = '<svg class="es-dial ' + cls + '" viewBox="0 0 100 86" aria-hidden="true"><path class="es-track" d="' + arc(0, max, R) + '"/>';
  for (const m of marks) s += '<path class="' + m.cls + '" d="' + arc(m.from, m.to, R) + '"/>';
  for (let v = 0; v <= max + 1e-9; v += max > 5 ? 2 : 0.5) { const [x0, y0] = pt(v, R - 7), [x1, y1] = pt(v, R - 3), [xt, yt] = pt(v, R - 15); s += '<line class="es-tick" x1="' + x0.toFixed(1) + '" y1="' + y0.toFixed(1) + '" x2="' + x1.toFixed(1) + '" y2="' + y1.toFixed(1) + '"/>' + (max > 5 ? (v % 4 === 0 ? '<text class="es-num" x="' + xt.toFixed(1) + '" y="' + (yt + 3).toFixed(1) + '">' + v + "</text>" : "") : (v % 1 === 0 ? '<text class="es-num" x="' + xt.toFixed(1) + '" y="' + (yt + 3).toFixed(1) + '">' + v + "</text>" : "")); }
  s += '<line class="es-needle" x1="50" y1="50" x2="50" y2="16"/><circle class="es-hub" cx="50" cy="50" r="3.2"/></svg>';
  return s;
}
function makeHud(el) {
  el.innerHTML = '<div class="es-dials"><div class="es-dw">' + dialSvg("brew", HUD.brewMax, [{ cls: "es-ok", from: 8, to: 10 }, { cls: "es-hot", from: 12, to: 16 }])
    + '<span class="es-dv" data-m="bar">0.0</span><span class="es-dl">bar at the puck</span></div><div class="es-dw">'
    + dialSvg("boil", HUD.boilMax, [{ cls: "es-ok", from: 1.0, to: 1.3 }, { cls: "es-hot", from: 1.8, to: 2.5 }])
    + '<span class="es-dv" data-m="boil">0.0</span><span class="es-dl">bar in the boiler</span></div></div>'
    + '<div class="es-rows"><span>Water <b data-m="water">93</b> °C</span><span>Group <b data-m="group">93</b> °C</span><span>Flow <b data-m="flow">0.0</b> ml/s</span>'
    + '<span>Time <b data-m="time">0.0 s</b></span><span>Cup <b data-m="yield">0.0 g</b></span><span>Strength <b data-m="tds">0.0</b> % TDS</span>'
    + '<span>Extracted <b data-m="ey">0.0</b> %</span><span class="es-taste" data-m="taste">Ready</span><span class="es-milk" data-m="milk" hidden></span><span class="es-boilclock" data-m="clock" hidden>Boiler clock ×20</span></div>';
  const q = (k) => el.querySelector("[data-m=" + k + "]"), needles = el.querySelectorAll(".es-needle");
  const H = { el };
  const turn = (i, v, max) => needles[i].setAttribute("transform", "rotate(" + (-HUD.sweep / 2 + (Math.max(0, Math.min(1.04, v / max))) * HUD.sweep).toFixed(1) + " 50 50)");
  const set = (k, t) => { const n = q(k); if (n.textContent !== t) n.textContent = t; };
  H.update = (m, s, opts) => {
    const r = s.result, b = m.boiler;
    turn(0, m.groupP, HUD.brewMax); turn(1, b.burst ? 0 : b.Pbarg, HUD.boilMax);
    set("bar", m.groupP.toFixed(1)); set("boil", b.burst ? "0.0" : b.Pbarg.toFixed(2));
    set("water", m.brewOutC.toFixed(0)); set("group", m.group.T.toFixed(0)); set("flow", (m.flow.Qpuck || 0).toFixed(1));
    set("time", r.timeS.toFixed(1) + " s"); set("yield", r.yieldG.toFixed(1) + " g"); set("tds", r.tdsPct.toFixed(1)); set("ey", r.eyPct.toFixed(1));
    const ran = s.t > 0.5 && r.yieldG > 1;
    set("taste", !ran ? (m.lever === "rest" ? "Ready" : "Pulling") : (s.done || m.lever === "rest" ? r.taste[0].toUpperCase() + r.taste.slice(1) + (r.channel ? ", channelled" : "") : "Pulling, " + r.taste + " so far"));
    el.dataset.taste = ran ? r.taste : "";
    const c = q("clock"); c.hidden = !(opts && opts.boilerFast);
    const mk = q("milk"), mi = opts && opts.milk; mk.hidden = !mi; if (mi) set("milk", "Milk " + mi.T.toFixed(0) + " °C, " + mi.state());
    el.dataset.boil = b.burst ? "burst" : b.safetyOpen ? "lift" : b.Pbarg > 1.5 ? "high" : "";
  };
  return H;
}
