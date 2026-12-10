// ===================== the frequency meter: dial, strip chart, numbers, stage lamps =====================
// makeHud(el) fills a div over the stage. update(g, island, t) moves the needle, adds to the 60 s trace and lights the lamps.
// The dial runs 47 to 51 Hz; the red ticks are the 13 load shedding settings, the dashed line the 47.5 Hz cliff.
function makeHud(el) {
  const F0 = 50, FMIN = 47, FMAX = 51, R = 52, CX = 64, CY = 62, A0 = Math.PI * 1.15, A1 = -Math.PI * 0.15;
  const ang = (f) => A0 + ((Math.max(FMIN, Math.min(FMAX, f)) - FMIN) / (FMAX - FMIN)) * (A1 - A0);
  const pt = (a, r) => (CX + Math.cos(a) * r).toFixed(1) + " " + (CY - Math.sin(a) * r).toFixed(1);
  const arc = (f0, f1, r) => "M" + pt(ang(f0), r) + " A" + r + " " + r + " 0 " + (Math.abs(ang(f1) - ang(f0)) > Math.PI ? 1 : 0) + " 1 " + pt(ang(f1), r);
  let svg = '<svg class="gr-dial" viewBox="0 0 128 84" aria-hidden="true">';
  svg += '<path d="' + arc(FMIN, FMAX, R) + '" class="gr-track"/>';
  svg += '<path d="' + arc(49.85, 50.15, R) + '" class="gr-ok"/>';
  svg += '<path d="' + arc(47.8, 49.2, R) + '" class="gr-shed"/>';
  svg += '<path d="' + arc(FMIN, 47.5, R) + '" class="gr-cliff"/>';
  for (const s of GRIDC.UFLS) svg += '<path d="M' + pt(ang(s.f), R - 7) + " L" + pt(ang(s.f), R + 3) + '" class="gr-tick"/>';
  for (const f of [47, 48, 49, 50, 51]) svg += '<text x="' + (CX + Math.cos(ang(f)) * (R - 15)).toFixed(1) + '" y="' + (CY - Math.sin(ang(f)) * (R - 15) + 3).toFixed(1) + '" class="gr-num">' + f + "</text>";
  svg += '<line x1="' + CX + '" y1="' + CY + '" x2="' + CX + '" y2="' + (CY - R + 4) + '" class="gr-needle"/><circle cx="' + CX + '" cy="' + CY + '" r="3.5" class="gr-hub"/></svg>';
  const W = 168, H = 64;
  const y = (f) => (H - ((Math.max(FMIN, Math.min(FMAX, f)) - FMIN) / (FMAX - FMIN)) * H).toFixed(1);
  let chart = '<svg class="gr-chart" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true">';
  chart += '<line x1="0" x2="' + W + '" y1="' + y(50) + '" y2="' + y(50) + '" class="gr-l50"/><line x1="0" x2="' + W + '" y1="' + y(49.2) + '" y2="' + y(49.2) + '" class="gr-lshed"/><line x1="0" x2="' + W + '" y1="' + y(47.5) + '" y2="' + y(47.5) + '" class="gr-lcliff"/>';
  chart += '<polyline class="gr-trace" points=""/></svg>';
  let lamps = '<div class="gr-lamps" aria-hidden="true">';
  for (let i = 1; i <= 13; i++) lamps += '<i data-st="' + i + '" title="Stage ' + i + ": " + GRIDC.UFLS[i - 1].f + ' Hz">' + i + "</i>";
  lamps += "</div>";
  el.innerHTML = '<div class="gr-top">' + svg + '<div class="gr-nums"><span class="gr-fl"><b class="gr-f">50.00</b> Hz</span><span class="gr-rocof"></span><span class="gr-bal"></span><span class="gr-use"></span><span class="gr-inert"></span></div></div>' + chart + lamps;
  const needle = el.querySelector(".gr-needle"), fEl = el.querySelector(".gr-f"), rocofEl = el.querySelector(".gr-rocof"), balEl = el.querySelector(".gr-bal"), useEl = el.querySelector(".gr-use"), inEl = el.querySelector(".gr-inert"), trace = el.querySelector(".gr-trace"), lampEls = [...el.querySelectorAll(".gr-lamps i")];
  const hist = []; // [t, f]
  let lastText = 0;
  const fmt = (n) => Math.round(n).toLocaleString("en-GB");
  return {
    reset() { hist.length = 0; },
    update(g, island, t) {
      const isl = island && island.units.length > 0 && !island.tripped && g.dark, f = isl ? island.f : g.dark ? 0 : g.f;
      const a = ang(f || FMIN);
      needle.setAttribute("x2", (CX + Math.cos(a) * (R - 4)).toFixed(1)); needle.setAttribute("y2", (CY - Math.sin(a) * (R - 4)).toFixed(1));
      el.dataset.state = g.dark && !isl ? "dark" : f < 47.5 ? "cliff" : f < 49.2 ? "shed" : f < 49.85 || f > 50.15 ? "off" : "ok";
      if (!hist.length || t - hist[hist.length - 1][0] > 0.1) { hist.push([t, f || FMIN]); while (hist.length && hist[0][0] < t - 60) hist.shift(); }
      trace.setAttribute("points", hist.map((h) => ((W * (h[0] - (t - 60))) / 60).toFixed(1) + "," + y(h[1])).join(" "));
      if (t - lastText > 0.08 || t < lastText) {
        lastText = t;
        fEl.textContent = f ? f.toFixed(2) : "0.00";
        if (isl) { rocofEl.textContent = "black start island"; balEl.textContent = "load " + fmt(island.loadMW) + " MW"; useEl.textContent = "machines " + fmt(island.capMW) + " MW"; inEl.textContent = "inertia " + (island.H_S / 1000).toFixed(1) + " GW·s"; }
        else if (g.dark) { rocofEl.textContent = "no frequency"; balEl.textContent = "made 0 MW"; useEl.textContent = "used 0 MW"; inEl.textContent = "inertia 0"; }
        else {
          rocofEl.textContent = (g.rocof >= 0 ? "+" : "") + g.rocof.toFixed(2) + " Hz/s";
          balEl.textContent = "made " + fmt(g.genMW) + " MW"; useEl.textContent = "used " + fmt(g.loadMW) + " MW";
          inEl.textContent = "inertia " + g.inertiaGWs.toFixed(0) + " GW·s";
        }
        for (const l of lampEls) l.classList.toggle("on", g.stagesFired.includes(+l.dataset.st));
      }
    },
  };
}
