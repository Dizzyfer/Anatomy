// ===================== the frequency meter: dial, chart, what is holding it up, stage lamps =====================
// makeHud(el) fills a div over the stage. update(g, island, t, extra) moves the needle, adds to the 60 s trace, sizes the
// contribution bar (what is covering the MW lost: load easing off, governors, AGC, batteries, shed load), shows the
// synchroscope while the coal unit is synchronised to the black start island, the restored bar after it, and lights
// the 13 stage lamps. The dial runs 45 to 51 Hz; the chart shows the 47.5 to 50.5 Hz that matters.
function makeHud(el) {
  const F0 = 50, FMIN = 45, FMAX = 51, R = 52, CX = 64, CY = 62, A0 = Math.PI * 1.15, A1 = -Math.PI * 0.15;
  const ang = (f) => A0 + ((Math.max(FMIN, Math.min(FMAX, f)) - FMIN) / (FMAX - FMIN)) * (A1 - A0);
  const pt = (a, r) => (CX + Math.cos(a) * r).toFixed(1) + " " + (CY - Math.sin(a) * r).toFixed(1);
  const arc = (f0, f1, r) => "M" + pt(ang(f0), r) + " A" + r + " " + r + " 0 " + (Math.abs(ang(f1) - ang(f0)) > Math.PI ? 1 : 0) + " 1 " + pt(ang(f1), r);
  let svg = '<svg class="gr-dial" viewBox="0 0 128 84" aria-hidden="true">';
  svg += '<path d="' + arc(FMIN, FMAX, R) + '" class="gr-track"/>';
  svg += '<path d="' + arc(49.85, 50.15, R) + '" class="gr-ok"/>';
  svg += '<path d="' + arc(47.8, 49.2, R) + '" class="gr-shed"/>';
  svg += '<path d="' + arc(FMIN, 47.5, R) + '" class="gr-cliff"/>';
  for (const s of GRIDC.UFLS) svg += '<path d="M' + pt(ang(s.f), R - 7) + " L" + pt(ang(s.f), R + 3) + '" class="gr-tick"/>';
  for (const f of [45, 47, 49, 50, 51]) svg += '<text x="' + (CX + Math.cos(ang(f)) * (R - 15)).toFixed(1) + '" y="' + (CY - Math.sin(ang(f)) * (R - 15) + 3).toFixed(1) + '" class="gr-num">' + f + "</text>";
  svg += '<line x1="' + CX + '" y1="' + CY + '" x2="' + CX + '" y2="' + (CY - R + 4) + '" class="gr-needle"/><circle cx="' + CX + '" cy="' + CY + '" r="3.5" class="gr-hub"/></svg>';
  // the chart: 60 s of frequency between 47.5 and 50.5 Hz, the lines labelled
  const W = 240, H = 70, CMIN = 47.4, CMAX = 50.6;
  const y = (f) => (H - ((Math.max(CMIN, Math.min(CMAX, f)) - CMIN) / (CMAX - CMIN)) * H).toFixed(1);
  const pct = (f) => ((+y(f) / H) * 100).toFixed(1) + "%";
  let chart = '<div class="gr-chart"><svg class="gr-plot" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true">';
  chart += '<line x1="0" x2="' + W + '" y1="' + y(50) + '" y2="' + y(50) + '" class="gr-l50"/><line x1="0" x2="' + W + '" y1="' + y(49.2) + '" y2="' + y(49.2) + '" class="gr-lshed"/><line x1="0" x2="' + W + '" y1="' + y(47.5) + '" y2="' + y(47.5) + '" class="gr-lcliff"/>';
  chart += '<polyline class="gr-trace" points=""/></svg>';
  chart += '<span class="gr-cl" style="top:' + pct(50) + '">50</span><span class="gr-cl gr-cl-shed" style="top:' + pct(49.2) + '">49.2 first stage</span><span class="gr-cl gr-cl-cliff" style="top:' + pct(47.5) + '">47.5 trip</span></div>';
  // what is covering the loss
  const PARTS = [["damp", "load easing off"], ["gov", "governors"], ["agc", "AGC"], ["batt", "batteries"], ["shed", "shed"]];
  let contrib = '<div class="gr-contrib"><div class="gr-cbar">' + PARTS.map(([k, n]) => '<i data-c="' + k + '" title="' + n + '"></i>').join("") + '</div><div class="gr-cleg"></div></div>';
  // the synchroscope: the incoming machine's phase against the island's; the breaker closes near twelve o'clock
  const sync = '<div class="gr-sync"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26" class="gr-sy-ring"/><path d="M30 4 L30 12" class="gr-sy-zero"/><line x1="30" y1="30" x2="30" y2="8" class="gr-sy-needle"/><circle cx="30" cy="30" r="3" class="gr-hub"/></svg><div><b>Synchronising</b><span class="gr-sy-txt"></span><i class="gr-sy-lamp"></i></div></div>';
  const restored = '<div class="gr-restored"><div class="gr-rbar"><i></i></div><span></span></div>';
  let lamps = '<div class="gr-lamps">';
  for (let i = 1; i <= 13; i++) lamps += '<i data-st="' + i + '" title="Stage ' + i + ": " + GRIDC.UFLS[i - 1].f + ' Hz">' + i + "</i>";
  lamps += "</div>";
  el.innerHTML = '<div class="gr-top">' + svg + '<div class="gr-nums"><span class="gr-fl"><b class="gr-f">50.00</b> Hz</span><span class="gr-df"></span><span class="gr-rocof"></span><span class="gr-bal"></span><span class="gr-use"></span><span class="gr-inert"></span><span class="gr-head"></span></div></div>' + chart + contrib + sync + restored + lamps;
  const $ = (s) => el.querySelector(s);
  const needle = $(".gr-needle"), fEl = $(".gr-f"), dfEl = $(".gr-df"), rocofEl = $(".gr-rocof"), balEl = $(".gr-bal"), useEl = $(".gr-use"), inEl = $(".gr-inert"), headEl = $(".gr-head"), trace = $(".gr-trace"), lampEls = [...el.querySelectorAll(".gr-lamps i")];
  const cEl = $(".gr-contrib"), cLeg = $(".gr-cleg"), cSeg = Object.fromEntries(PARTS.map(([k]) => [k, el.querySelector('[data-c="' + k + '"]')]));
  const syEl = $(".gr-sync"), syNeedle = $(".gr-sy-needle"), syTxt = $(".gr-sy-txt"), syLamp = $(".gr-sy-lamp"), rEl = $(".gr-restored"), rFill = $(".gr-rbar i"), rTxt = $(".gr-restored span");
  const hist = []; // [t, f]
  let lastText = 0;
  const fmt = (n) => Math.round(n).toLocaleString("en-GB");
  const show = (e, on) => { e.style.display = on ? "" : "none"; };
  show(cEl, false); show(syEl, false); show(rEl, false);
  return {
    reset() { hist.length = 0; },
    update(g, island, t, extra) {
      const X = extra || {};
      const isl = island && island.units.length > 0 && !island.tripped && g.dark, f = isl ? island.f : g.dark ? 0 : g.f;
      const a = ang(f || FMIN);
      needle.setAttribute("x2", (CX + Math.cos(a) * (R - 4)).toFixed(1)); needle.setAttribute("y2", (CY - Math.sin(a) * (R - 4)).toFixed(1));
      el.dataset.state = g.dark && !isl ? "dark" : f < 47.5 ? "cliff" : f < 49.2 ? "shed" : f < 49.85 || f > 50.15 ? "off" : "ok";
      if (!hist.length || t - hist[hist.length - 1][0] > 0.1 || t < hist[hist.length - 1][0]) { if (hist.length && t < hist[hist.length - 1][0]) hist.length = 0; hist.push([t, f || CMIN]); while (hist.length && hist[0][0] < t - 60) hist.shift(); }
      trace.setAttribute("points", hist.map((h) => ((W * (h[0] - (t - 60))) / 60).toFixed(1) + "," + y(h[1])).join(" "));
      // synchroscope: only while the coal unit is being brought onto the island
      const sy = island && !island.tripped && island.phase === "coal" && island.sync;
      show(syEl, !!sy);
      if (sy) {
        const s = island.sync, ra = (s.angle * Math.PI) / 180;
        syNeedle.setAttribute("x2", (30 + Math.sin(ra) * 22).toFixed(1)); syNeedle.setAttribute("y2", (30 - Math.cos(ra) * 22).toFixed(1));
        syLamp.classList.toggle("ok", s.closed || (s.slipHz < ISLAND.SYNC.closeSlip && Math.abs(s.angle) < ISLAND.SYNC.closeDeg));
      }
      const rf = X.restored;
      show(rEl, !!rf);
      if (rf) { rFill.style.width = (Math.max(0, Math.min(1, rf.frac)) * 100).toFixed(1) + "%"; }
      if (t - lastText > 0.08 || t < lastText) {
        lastText = t;
        fEl.textContent = f ? f.toFixed(2) : "0.00";
        if (rf) rTxt.textContent = rf.text;
        if (sy) syTxt.textContent = (island.sync.closed ? "breaker closed" : "slip " + island.sync.slipHz.toFixed(2) + " Hz, angle " + Math.round(island.sync.angle) + "°");
        headEl.textContent = "";
        if (isl) { dfEl.textContent = "black start island"; rocofEl.textContent = (island.rocof >= 0 ? "+" : "") + island.rocof.toFixed(2) + " Hz/s"; balEl.textContent = "load " + fmt(island.loadMW) + " MW"; useEl.textContent = "machines " + fmt(island.capMW) + " MW"; inEl.textContent = "inertia " + (island.H_S / 1000).toFixed(1) + " GW·s"; }
        else if (g.dark) { dfEl.textContent = "no frequency"; rocofEl.textContent = ""; balEl.textContent = "made 0 MW"; useEl.textContent = "used 0 MW"; inEl.textContent = "inertia 0"; }
        else {
          const d = g.f - F0;
          dfEl.textContent = (Math.abs(d) < 0.005 ? "on 50 Hz" : (d > 0 ? "+" : "−") + Math.abs(d).toFixed(2) + " Hz from 50");
          rocofEl.textContent = (g.rocof >= 0 ? "+" : "") + g.rocof.toFixed(2) + " Hz/s";
          balEl.textContent = "made " + fmt(g.genMW) + " MW"; useEl.textContent = "used " + fmt(g.loadMW) + " MW";
          inEl.textContent = "inertia " + g.inertiaGWs.toFixed(0) + " GW·s";
          const head = Math.min(fleetHeadroomMW(g.fleet), g.fleet.day.fastMW + g.spareMW), big = Math.max(g.fleet.importMW, ...g.fleet.units.filter((u) => u.online).map((u) => u.P));
          headEl.textContent = "fast reserve " + fmt(head) + " MW · biggest loss " + fmt(big) + " MW";
        }
        for (const l of lampEls) l.classList.toggle("on", g.stagesFired.includes(+l.dataset.st));
        // the contribution bar
        const c = g.dark ? null : g.contrib();
        show(cEl, !!(c && c.lostMW > 1));
        if (c && c.lostMW > 1) {
          const v = { damp: Math.max(0, c.dampMW), gov: Math.max(0, c.govMW), agc: Math.max(0, c.regMW), batt: c.battMW, shed: c.shedMW };
          for (const [k] of PARTS) cSeg[k].style.width = ((v[k] / c.lostMW) * 100).toFixed(1) + "%";
          cLeg.textContent = "Covering " + fmt(c.lostMW) + " MW lost: " + PARTS.filter(([k]) => v[k] >= 0.5).map(([k, n]) => n + " " + fmt(v[k])).join(" · ");
        }
      }
    },
  };
}
