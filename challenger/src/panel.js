// ===================== the joint, cut through =====================
// One booster field joint, cut across: the hot gas inside on the left, the putty, the primary and secondary O-rings in
// their grooves in the clevis (below), the tang (above) lifting away as the joint opens, and the outside on the right.
// The gap and the rubber's movement are drawn 500 times larger than life (0.033 in becomes about 16 px): the rings
// themselves are not to that scale.
const PNL = { k: 500, ringH: 30, ringW: 28 };
function makePanel(el) {
  el.innerHTML = '<div class="ch-pk-head"><span class="ch-pk-t">The joint, cut through</span><span class="ch-pk-s" data-pk="state"></span></div><canvas class="ch-pk-c" width="280" height="120"></canvas><div class="ch-pk-l"><span>inside</span><span>gap ×500</span><span>outside</span></div>';
  const cv = el.querySelector("canvas"), g = cv.getContext("2d"), st = el.querySelector("[data-pk=state]");
  const P = { el, last: -1 };
  P.draw = (m, now) => {
    if (now - P.last < 0.05 && P.last >= 0) return; P.last = now;
    const W = cv.width, H = cv.height, j = m ? m.joint : null, light = document.body.dataset.theme === "light";
    const steel = light ? "#9aa0a8" : "#6d737c", steel2 = light ? "#b8bdc4" : "#8a9099", gas = "#ff8a3d", base = 78, gapPx = j ? Math.min(40, (j.gap + (m.flex ? m.flex() : 0)) * PNL.k) : 0;
    g.clearRect(0, 0, W, H);
    // the clevis below with two grooves, the tang above lifted by the gap
    g.fillStyle = steel; g.fillRect(0, base, W, H - base);
    const rx = [120, 190, 240];
    g.fillStyle = light ? "#e9e6df" : "#1a1c20";
    for (const x of rx.slice(0, m && m.o.third ? 3 : 2)) g.fillRect(x - PNL.ringW / 2 - 3, base, PNL.ringW + 6, 14);
    const tangY = base - PNL.ringH + 0.036 * PNL.k - gapPx; // the tang's underside: the rings start squeezed 0.036 in
    g.fillStyle = steel2; g.fillRect(40, 0, W - 40, tangY);
    // gas in the gap: in from the left, as far as the first ring that holds
    let reach = 40;
    if (m && m.t > 0.05) {
      reach = 95;
      if (j.rings[0].gas) reach = j.rings[0].seated ? rx[0] - 14 : j.rings[1].gas ? (j.rings[1].seated ? rx[1] - 14 : m.o.third ? rx[2] - 14 : W) : rx[0] + 14;
      if (m.plug === "sealed") reach = Math.min(reach, rx[1] + 20);
    }
    g.fillStyle = m && m.flameAt !== null ? "#ffd36a" : gas; g.globalAlpha = m && m.t > 0.05 ? 0.85 : 0;
    g.fillRect(0, tangY, reach, base - tangY); g.globalAlpha = 1;
    // the putty: a grey slug at the gap's mouth
    g.fillStyle = light ? "#8c8577" : "#5b564d"; g.fillRect(60, tangY, 22, base - tangY);
    // the rings: each squashed to the gap or, if it has lost touch, short of the tang
    const ringN = m && m.o.third ? 3 : 2;
    for (let i = 0; i < ringN; i++) {
      const r = i < 2 && j ? j.rings[i] : null, h = PNL.ringH - 0.036 * PNL.k + (r ? r.pos : 0.036) * PNL.k, top = base + 12 - Math.min(h + 12, base + 12 - tangY);
      g.fillStyle = r && r.gas && !r.seated ? "#c84a3a" : light ? "#2c2c30" : "#1f1f23";
      g.beginPath(); g.ellipse(rx[i], (top + base + 12) / 2, PNL.ringW / 2, (base + 12 - top) / 2, 0, 0, Math.PI * 2); g.fill();
    }
    // the glaze of burnt propellant over the gap, and its crack
    if (m && (m.plug === "sealed" || m.plug === "broken")) { g.fillStyle = "#cfcac0"; g.fillRect(rx[1] + 18, tangY, 16, base - tangY); if (m.plug === "broken") { g.strokeStyle = "#ffd36a"; g.lineWidth = 2; g.beginPath(); g.moveTo(rx[1] + 20, tangY); g.lineTo(rx[1] + 30, base); g.stroke(); } }
    g.fillStyle = light ? "#2a2a2e" : "#d9d9dd"; g.font = "600 9px ui-monospace,Menlo,monospace";
    g.fillText("putty", 58, H - 6); g.fillText("primary", rx[0] - 18, H - 6); g.fillText("secondary", rx[1] - 24, H - 6); if (ringN > 2) g.fillText("third", rx[2] - 12, H - 6);
    const s = !m || m.t < 0.05 ? "waiting for ignition" : m.flameAt !== null ? "flame" : m.plug === "sealed" ? "glazed shut" : m.smoking() ? "gas getting by" : j.rings[0].seated ? "sealed" : "opening";
    if (st.textContent !== s) st.textContent = s;
  };
  return P;
}
