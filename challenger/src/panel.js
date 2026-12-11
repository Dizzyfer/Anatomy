// ===================== the joint, cut through =====================
// One booster joint cut across, drawn so it reads without a diagram key: the hot gas inside on the left, a slot through
// the steel to the outside on the right, and the rubber rings plugging the slot. At ignition the pressure bends the joint
// and the slot opens; each ring has to spring back fast enough to keep filling it. Where a ring falls short, a sliver
// shows above it and the gas gets past. The slot and the rings' movement are drawn 500 times larger than life (0.033 in,
// 0.84 mm, becomes about 16 px). Under the picture, one plain sentence says what is happening, and the race in numbers.
const PNL = { k: 500, h0: 16, ring: [100, 148, 194], slotL: 56, slotR: 234, floor: 66 };
function makePanel(el) {
  el.innerHTML = '<div class="ch-pk-head"><span class="ch-pk-t">The leaking joint, cut open</span><span class="ch-pk-x">slot drawn 500× wider</span></div>'
    + '<canvas class="ch-pk-c" width="560" height="200"></canvas>'
    + '<p class="ch-pk-say" data-pk="say"></p><p class="ch-pk-num" data-pk="num"></p>';
  const cv = el.querySelector("canvas"), g = cv.getContext("2d"), say = el.querySelector("[data-pk=say]"), num = el.querySelector("[data-pk=num]");
  g.scale(2, 2);
  const P = { el, last: -1, said: "" };
  const text = (t, x, y, col, size, align, weight) => { g.fillStyle = col; g.font = (weight || 600) + " " + size + "px ui-sans-serif,system-ui,sans-serif"; g.textAlign = align || "left"; g.fillText(t, x, y); };
  P.draw = (m, now) => {
    if (now - P.last < 0.05 && P.last >= 0) return; P.last = now;
    const W = 280, H = 100, j = m ? m.joint : null, light = document.body.dataset.theme === "light", lit = m && m.t > 0.02;
    const steel = light ? "#a3a9b1" : "#7a818b", steelD = light ? "#868c95" : "#5f656e", ink = light ? "#1d2026" : "#eef1f5", mute = light ? "#4a4f57" : "#b6bcc6";
    const flame = m && m.flameAt !== null, hot = "#ff7a2e";
    const gapIn = j ? j.gap + (m.flex ? m.flex() : 0) : 0, slot = PNL.h0 + Math.min(34, gapIn * PNL.k), top = PNL.floor - slot;
    const nRing = m && m.o.third ? 3 : 2;
    g.clearRect(0, 0, W, H);
    // the outside: open air on the right
    g.fillStyle = light ? "#cfe3f5" : "#1b2a3d"; g.fillRect(PNL.slotR, 0, W - PNL.slotR, H);
    // the steel above and below the slot
    g.fillStyle = steel; g.fillRect(PNL.slotL, 0, PNL.slotR - PNL.slotL, top); g.fillRect(PNL.slotL, PNL.floor, PNL.slotR - PNL.slotL, H - PNL.floor);
    g.fillStyle = steelD; g.fillRect(PNL.slotL, top - 1.5, PNL.slotR - PNL.slotL, 1.5);
    text("steel", 150, 12, light ? "#2b2f36" : "#e3e6ea", 8, "center", 500);
    text("steel", 150, H - 4, light ? "#2b2f36" : "#e3e6ea", 8, "center", 500);
    // the inside: the burning propellant's gas, glowing once lit
    g.fillStyle = lit ? (flame ? "#ffb347" : hot) : light ? "#c9c3b8" : "#3a3631"; g.fillRect(0, 0, PNL.slotL, H);
    text("INSIDE", 28, 40, lit ? "#2a1206" : mute, 8.5, "center", 700);
    text(lit ? "hot gas" : "not lit", 28, 51, lit ? "#2a1206" : mute, 8, "center", 500);
    text(lit ? "1,000 psi" : "", 28, 61, "#2a1206", 8, "center", 500);
    text("OUT-", PNL.slotR + 23, 14, ink, 8, "center", 700); text("SIDE", PNL.slotR + 23, 24, ink, 8, "center", 700);
    // the slot: empty (dark) where the gas hasn't got to
    g.fillStyle = light ? "#dcdfe4" : "#3b4049"; g.fillRect(PNL.slotL, top, PNL.slotR - PNL.slotL, slot);
    // how far the gas has got: up to the first ring still sealing, or right through
    let reach = PNL.slotL;
    if (lit) {
      reach = PNL.slotL + 26;
      if (j.rings[0].gas) reach = j.rings[0].seated ? PNL.ring[0] - 12 : j.rings[1].gas ? (j.rings[1].seated ? PNL.ring[1] - 12 : nRing > 2 ? PNL.ring[2] - 12 : PNL.slotR) : PNL.ring[0] + 14;
      if (m.plug === "sealed") reach = Math.min(reach, PNL.ring[0] + 2);
      if (flame) reach = PNL.slotR;
    }
    if (reach > PNL.slotL) {
      g.fillStyle = flame ? "#ffcf5a" : hot; g.fillRect(PNL.slotL, top, reach - PNL.slotL, slot);
      // arrows showing which way it pushes
      g.fillStyle = "rgba(60,20,0,.55)";
      for (let x = PNL.slotL + 8; x < reach - 6; x += 22) { const y = top + slot / 2; g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + 6, y); g.lineTo(x, y + 3); g.fill(); }
    }
    // the putty at the slot's mouth
    g.fillStyle = light ? "#8c8577" : "#6b655b"; g.fillRect(PNL.slotL + 6, top, 10, slot);
    // the rings: each as tall as the rubber has sprung back; a sliver above one that's fallen short
    for (let i = 0; i < nRing; i++) {
      // a ring fills the slot by its squeeze plus however far it has sprung back since; once gas pressure has seated it, it fills it
      const r = i < 2 && j ? j.rings[i] : null, x = PNL.ring[i], fill = r && !r.seated ? PNL.h0 + Math.max(0, r.pos) * PNL.k : slot;
      const hRing = Math.max(4, Math.min(slot, fill)), short = slot - hRing > 1.5;
      g.fillStyle = r && r.gas && !r.seated ? "#7a2018" : "#0b0b0c";
      const y0 = PNL.floor - hRing; g.beginPath(); g.roundRect(x - 9, y0, 18, hRing, Math.min(9, hRing / 2)); g.fill();
      g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 0.8; g.stroke();
      text("ring " + (i + 1), x, PNL.floor + 12, ink, 8, "center", 700);
      if (lit && short && (!r || !r.seated) && reach > x - 14) { g.strokeStyle = "#ff4d3a"; g.lineWidth = 1.2; g.strokeRect(x - 10, top + 0.5, 20, slot - hRing - 0.5); text("gap!", x, top - 3, "#ff4d3a", 8, "center", 800); }
      else if (lit && r && r.seated) text("✓", x, top - 3, "#3fcf7a", 10, "center", 800);
    }
    // the glaze of burnt propellant plugging the gap at ring 1, and its crack
    if (m && (m.plug === "sealed" || m.plug === "broken")) {
      g.fillStyle = "#e9e4d8"; g.fillRect(PNL.ring[0] - 11, top, 22, Math.max(3, slot - 10));
      text("plug", PNL.ring[0], top + 9, "#3a3326", 7.5, "center", 800);
      if (m.plug === "broken") { g.strokeStyle = "#ff4d3a"; g.lineWidth = 2; g.beginPath(); g.moveTo(PNL.ring[0] - 6, top); g.lineTo(PNL.ring[0] + 2, top + 6); g.lineTo(PNL.ring[0] - 2, top + 12); g.stroke(); }
    }
    // what comes out: smoke, then flame
    if (m && m.smoking()) { g.fillStyle = light ? "#4a4642" : "#a39d96"; for (let i = 0; i < 4; i++) { const a = ((now * 1.6 + i * 0.25) % 1); g.beginPath(); g.arc(PNL.slotR + 6 + a * 22, PNL.floor - slot / 2 - a * 18, 3 + a * 5, 0, Math.PI * 2); g.fill(); } }
    if (flame) { g.fillStyle = "#ffcf5a"; g.beginPath(); g.moveTo(PNL.slotR, top); g.lineTo(W, top - 12); g.lineTo(W, PNL.floor + 12); g.lineTo(PNL.slotR, PNL.floor); g.fill(); text("FLAME", PNL.slotR + 23, PNL.floor - slot / 2 + 3, "#5a1b00", 8, "center", 800); }
    // one plain sentence, and the race in numbers
    const r0 = j ? j.rings[0] : null, mm = (x) => (x * 25.4).toFixed(2) + " mm";
    let s, kind = "ok";
    if (!m) s = "Before launch: the rings are squeezed tight in the slot, so nothing can get out.";
    else if (m.outcome && m.outcome !== "orbit" && m.outcome !== "short" && m.outcome !== "maxq") { s = "The flame burnt through to the big orange tank."; kind = "bad"; }
    else if (flame) { s = m.plug === "broken" ? "The wind bent the booster and cracked the plug. Flame straight out of the joint." : "The slot is too wide to plug. Flame straight out of the joint."; kind = "bad"; }
    else if (m.plug === "sealed") { s = "Burnt propellant has jammed the gap like a cork. Holding, for now."; kind = "warn"; }
    else if (m.smoking()) { s = "Hot gas got past both rings: black smoke outside."; kind = "bad"; }
    else if (r0 && r0.gas && !r0.seated) { s = "Ring 1 is too cold and slow to fill the gap: hot gas is squeezing past it."; kind = "bad"; }
    else if (r0 && r0.seated) s = "The rings kept up with the slot opening: sealed. Nothing gets out.";
    else if (m.t < 0.05) s = "Ignition. The pressure is about to bend the joint and open the slot.";
    else { s = "The pressure is bending the joint open. The rubber rings must spring back to keep the slot filled."; kind = "warn"; }
    if (s !== P.said) { P.said = s; say.textContent = s; say.dataset.kind = kind; }
    const n = !j ? "The rings start squeezed 0.91 mm. Cold rubber springs back slowly." : "Slot opened " + mm(gapIn) + ". Ring 1 has sprung back " + mm(Math.max(0, r0.pos)) + (r0.seated ? "." : ": it needs to match the slot.");
    if (num.textContent !== n) num.textContent = n;
  };
  return P;
}
