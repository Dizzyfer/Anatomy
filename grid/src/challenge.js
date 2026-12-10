// ===================== Save the grid: five fixed rounds =====================
// The automatic load shedding relays are off in every round. You get five seconds' warning, then the event, then sixty
// seconds. Your levers are Shed now (500 MW a press, never more than the event has lost) and the batteries, once. You
// keep the grid if, at the end, it has not gone dark and frequency is above 49.5 Hz. The rounds are the same for
// everyone and nothing in them is tuned: they are the model's own physics at five settings (made up, labelled).
// Score for a round you keep: 200, plus up to 800 for how little you shed, 800 x (1 - MW-minutes shed / (MW lost x 1 min)).
// A blackout scores 0.
const CH = { WARN_S: 5, RUN_S: 60, PASS_HZ: 49.5 };
const ROUNDS = [
  { title: "One unit, at night", day: "night", set: {}, events: [{ t: 0, do: "trip", arg: ["C1-1"] }] },
  { title: "Two units, evening peak", day: "evening", set: {}, events: [{ t: 0, do: "trip", arg: ["C2-1", "C2-2"] }] },
  { title: "Three units, midday", day: "midday", set: {}, events: [{ t: 0, do: "trip", arg: ["C3-1", "C3-2", "C3-3"] }] },
  { title: "A cloud, then the interconnector", day: "midday", set: { solarMW: 9000 }, events: [{ t: 0, do: "cloud" }, { t: 4, do: "tie" }] },
  { title: "A whole station, windy night", day: "night", set: { windMW: 6000 }, events: [{ t: 0, do: "trip", arg: ["C1-1", "C1-2", "C1-3", "C1-4", "C1-5", "C1-6"] }] },
];
function makeRound(i) {
  const R0 = ROUNDS[i], g = makeGrid(R0.day, R0.set);
  g.setUfls(false);
  const r = { i, g, t: 0, phase: "warn", nadir: 99, peak: 0, mwMin: 0, battUsed: false, result: null, fired: 0 };
  const ev = R0.events.map((e) => ({ ...e, at: CH.WARN_S + e.t }));
  r.shed = () => (r.phase === "run" ? g.shedNow() : 0);
  r.batt = () => { if (r.battUsed || r.phase === "done") return false; r.battUsed = true; g.setBatteries(true); return true; };
  r.step = (dt) => {
    if (r.phase === "done") return;
    // whole 5 ms steps, the remainder carried to the next call (rounding each call would run the clock slow)
    r.acc = (r.acc || 0) + dt; const n = Math.floor(r.acc / GRIDC.DT + 1e-9); r.acc -= n * GRIDC.DT;
    for (let k = 0; k < n && r.phase !== "done"; k++) {
      r.t += GRIDC.DT;
      while (r.fired < ev.length && r.t >= ev[r.fired].at - 1e-9) {
        const e = ev[r.fired++];
        if (e.do === "trip") g.tripMany(e.arg); else if (e.do === "cloud") g.cloud(); else if (e.do === "tie") g.loseTie();
        r.phase = "run";
      }
      g.step(1);
      if (r.phase === "run") {
        r.mwMin += ((g.manualShedMW + g.sheddedMW) * GRIDC.DT) / 60;
        if (!g.dark) { r.nadir = Math.min(r.nadir, g.f); r.peak = Math.max(r.peak, g.f); }
      }
      if (g.dark || r.t >= CH.WARN_S + CH.RUN_S) r.finish();
    }
  };
  r.finish = () => {
    const g0 = r.g, survived = !g0.dark && g0.f > CH.PASS_HZ;
    const hi = g0.log.some((e) => e.kind === "blackout" && /rose/.test(e.what));
    const why = survived ? "Kept. " + Math.round(r.mwMin).toLocaleString("en-GB") + " MW-minutes shed for " + Math.round(g0.lostMW).toLocaleString("en-GB") + " MW lost."
      : g0.dark ? (hi ? "You shed more than was lost: frequency rose past 51.5 Hz and the generators protected themselves." : "Too little, too late: frequency fell through 47.5 Hz and the generators protected themselves.")
      : "Still standing, but stuck at " + g0.f.toFixed(2) + " Hz: not enough shed to get back above 49.5 Hz.";
    r.result = { survived, mwMin: r.mwMin, lostMW: g0.lostMW, nadir: r.nadir, peak: r.peak, dark: g0.dark, why };
    r.phase = "done";
  };
  return r;
}
function scoreOf(results) {
  let s = 0;
  for (const x of results) if (x && x.survived) s += 200 + Math.round(800 * Math.max(0, 1 - x.mwMin / Math.max(1, (x.lostMW * CH.RUN_S) / 60)));
  return s;
}
