// ===================== the meter: the clock, the climb, the joint, the engineers' chart =====================
function chartSvg() {
  const X = (f) => 14 + ((f - 25) / (85 - 25)) * 150, Y = (d) => 62 - d * 22;
  let s = '<svg class="ch-chart" viewBox="0 0 176 80" aria-hidden="true"><line class="ch-ax" x1="14" y1="64" x2="166" y2="64"/>';
  for (const t of [30, 40, 50, 60, 70, 80]) s += '<text class="ch-tn" x="' + X(t).toFixed(1) + '" y="75">' + t + "</text>";
  for (const f of FLIGHTS) s += '<circle class="ch-pt' + (f.damage ? " dmg" : "") + '" cx="' + X(f.tempF).toFixed(1) + '" cy="' + Y(f.damage).toFixed(1) + '" r="2.6"/>';
  s += '<line class="ch-today" x1="0" y1="8" x2="0" y2="64"/><text class="ch-tl" x="0" y="7">today</text></svg>';
  return s;
}
// the first 80 s on a square-root scale (the first three seconds matter as much as the last minute): the real flight's
// events above the line, this run's below, and now
const TL_REAL = [[0.678, "smoke"], [2.733, "glaze"], [37, "shear"], [58.788, "flame"], [73.124, "lost"]];
const tlX = (t) => 8 + 160 * Math.sqrt(Math.max(0, Math.min(80, t)) / 80);
const TL_COL = { smoke: "#9a948d", sealed: "#f2c45a", glaze: "#f2c45a", shear: "#7fa7d9", flame: "#ff8a66", lost: "#ff5a4a", flight: "#ff5a4a", pad: "#ff5a4a", maxq: "#ff5a4a", lift: "#7fe0a0", sep: "#9ad1ff", drop: "#9ad1ff", dry: "#ff8a66", "engine-out": "#ff8a66", orbit: "#7fe0a0" };
function timelineSvg() {
  let s = '<svg class="ch-tline" viewBox="0 0 176 30" aria-hidden="true"><line class="ch-ax" x1="8" y1="15" x2="168" y2="15"/>';
  for (const t of [0, 1, 3, 10, 30, 60, 80]) s += '<text class="ch-tn" x="' + tlX(t).toFixed(1) + '" y="29">' + t + "</text>";
  for (const [t, k] of TL_REAL) s += '<path d="M' + tlX(t).toFixed(1) + ' 13 l-2.5 -5 h5 z" fill="' + TL_COL[k] + '"><title>1986: ' + k + " at " + t + ' s</title></path>';
  return s + '<g class="ch-tl-run"></g><line class="ch-now" x1="8" y1="4" x2="8" y2="22"/></svg>';
}
function makeHud(el) {
  el.innerHTML = '<div class="ch-clock"><span>T+</span><b data-m="t">0.0</b><small data-m="warp"></small></div>'
    + '<div class="ch-rows"><span>Height <b data-m="alt">0.0</b> km</span><span>Speed <b data-m="mach">0.00</b> Mach</span><span>Air load <b data-m="q">0</b> kPa</span><span>Joint <b data-m="joint">0</b> °F</span></div>'
    + '<div class="ch-seal" data-m="seal">On the pad</div>'
    + '<div class="ch-tlw"><span class="ch-ct">1986 ▲ this run ▼ (first 80 s)</span>' + timelineSvg() + "</div>"
    + '<div class="ch-chartw"><span class="ch-ct">Earlier flights: joint damage by launch temperature (°F)</span>' + chartSvg() + "</div>";
  const q = (k) => el.querySelector("[data-m=" + k + "]"), today = el.querySelector(".ch-today"), tl = el.querySelector(".ch-tl");
  const set = (k, t) => { const n = q(k); if (n.textContent !== t) n.textContent = t; };
  const H = { el }, run = el.querySelector(".ch-tl-run"), now = el.querySelector(".ch-now"); let nEv = -1;
  H.update = (st) => {
    set("t", st.t.toFixed(1)); set("warp", st.warp > 1 ? " ×" + st.warp + " time" : "");
    set("alt", (st.alt / 1000).toFixed(1)); set("mach", st.mach.toFixed(2)); set("q", (st.q / 1000).toFixed(0)); set("joint", st.jointF.toFixed(0));
    set("seal", st.seal); el.dataset.seal = st.sealKind;
    const ev = st.events || [];
    if (ev.length !== nEv) { nEv = ev.length; run.innerHTML = ev.filter((e) => e.t <= 80).map((e) => '<circle cx="' + tlX(e.t).toFixed(1) + '" cy="19.5" r="2.4" fill="' + (TL_COL[e.kind] || "#ccc") + '"><title>' + e.kind + " at " + e.t + ' s</title></circle>').join(""); }
    const nx = tlX(st.t).toFixed(1); now.setAttribute("x1", nx); now.setAttribute("x2", nx);
    const airF = st.airF, x = 14 + ((Math.max(25, Math.min(85, airF)) - 25) / 60) * 150;
    today.setAttribute("x1", x.toFixed(1)); today.setAttribute("x2", x.toFixed(1)); tl.setAttribute("x", (x - 10).toFixed(1));
  };
  return H;
}
