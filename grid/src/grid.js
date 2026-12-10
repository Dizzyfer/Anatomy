// ===================== the grid: one frequency, the swing equation, the governors =====================
// One frequency for the whole grid. No power flows and no voltages: every unit sees the same frequency, which is what
// the textbook frequency model does. The swing equation, in MW and MW·s:
//   (2 H_sys / f0) df/dt = P_gen - P_load,   H_sys = sum of H_i S_i over the synchronous units online.
// Load eases off as frequency falls: P_load = P_base (1 + D (f - f0) / f0).
// Governors (the instantaneous reserve): outside 49.85 to 50.15 Hz they push towards their droop line, 4 %, through a
// first-order lag that gets 95 % of the way in 10 s, capped at the contracted reserve (and, going up, at the headroom
// the online units have). Above 50.15 Hz they back off, at most a share of the thermal output. Then the regulating
// reserve (AGC) brings frequency back to 50 Hz over minutes.
const swing = (HS, dP, f, dt) => f + ((dP * GRIDC.F0) / (2 * HS)) * dt;

function makeGrid(scene, day) {
  const C = GRIDC;
  const g = {
    t: 0, f: C.F0, rocof: 0, genMW: 0, loadMW: 0, inertiaGWs: 0, govMW: 0, regMW: 0, dark: false, log: [],
    fleet: makeFleet(scene, day), scene, out: 0, regClock: 0,
    // the protection and the operator's levers
    relays: makeRelays(C), stagesFired: [], sheddedMW: 0, scheduledMW: 0, pumpCut: false, battOn: false, battActive: false, battMW: 0, battMWh: C.BATT.MWh, battEmpty: false, gasOn: false, gtClock: 0, spareMW: 0,
    lostMW: 0, manualShedMW: 0, cloudLeft: 0,
  };
  const sync = () => g.fleet.units.filter((u) => u.online);
  g.base = () => g.fleet.loadMW - g.sheddedMW - g.manualShedMW - g.scheduledMW - (g.pumpCut ? g.fleet.pumpMW : 0);
  g.HS = () => sync().reduce((s, u) => s + u.H * u.S, 0);
  // power that is not the synchronous units' scheduled output: wind, solar, the interconnector; later tasks add to this
  g.extraMW = () => g.fleet.windMW + g.fleet.solarMW + g.fleet.importMW + g.battMW;
  const govTarget = () => {
    const S = sync().filter((u) => u.kind !== "nuclear").reduce((s, u) => s + u.S, 0), f = g.f;
    if (f < C.DB_LO) {
      const head = sync().reduce((s, u) => s + Math.max(0, u.S - u.P), 0);
      return Math.min(g.fleet.day.fastMW + g.spareMW, head, ((C.DB_LO - f) / (C.F0 * C.DROOP)) * S);
    }
    if (f > C.DB_HI) {
      const thermal = sync().reduce((s, u) => s + u.P, 0);
      return -Math.min(C.BACKOFF * thermal, ((f - C.DB_HI) / (C.F0 * C.DROOP)) * S);
    }
    return 0;
  };
  const measure = () => {
    g.genMW = sync().reduce((s, u) => s + u.P, 0) + g.govMW + g.regMW + g.extraMW();
    g.loadMW = g.base() * (1 + (C.D * (g.f - C.F0)) / C.F0);
    g.inertiaGWs = g.HS() / 1000;
  };
  g.blackout = (why) => {
    if (g.dark) return;
    g.dark = true;
    for (const u of g.fleet.units) { u.online = false; u.P = 0; }
    g.govMW = 0; g.regMW = 0; g.f = 0; g.rocof = 0;
    g.log.push({ t: g.t, kind: "blackout", what: why || "no generation left" });
  };
  g.hooks = []; // per-step extras from later tasks (relays, gas turbines, batteries): fn(g, dt)
  function one() {
    const dt = C.DT;
    g.t += dt;
    if (g.dark) { measure(); g.f = 0; g.genMW = 0; g.loadMW = 0; return; }
    const HS = g.HS();
    if (HS <= 0) { g.blackout(); measure(); g.f = 0; return; }
    // governors and AGC move first, on the frequency they see now
    g.govMW += (govTarget() - g.govMW) * (dt / C.TG);
    if (Math.abs(g.f - C.F0) > C.REG.band) g.regClock += dt; else g.regClock = 0;
    if (g.regClock > C.REG.delay) g.regMW = Math.max(-C.REG.MW, Math.min(C.REG.MW, g.regMW + Math.sign(C.F0 - g.f) * C.REG.ramp * dt));
    for (const h of g.hooks) h(g, dt);
    if (g.dark) { measure(); g.f = 0; return; }
    measure();
    const dP = g.genMW - g.loadMW, f1 = swing(HS, dP, g.f, dt);
    g.rocof = (f1 - g.f) / dt; g.f = f1;
  }
  g.step = (n = 1) => { const k = Math.min(n, C.MAXSTEPS); for (let i = 0; i < k; i++) one(); };
  g.advance = (s) => { const k = Math.round(s / C.DT); for (let i = 0; i < k; i++) one(); };
  g.trip = (id) => {
    if (g.dark) return false;
    const u = g.fleet.units.find((x) => x.id === id);
    if (!u || !u.online) return false;
    const mw = u.P;
    u.online = false; u.P = 0; g.lostMW += mw;
    g.log.push({ t: g.t, kind: "trip", what: id, mw });
    measure();
    return mw;
  };
  // one click that trips several units: each is logged, then one entry with the total
  g.tripMany = (ids) => {
    let mw = 0; const done = [];
    for (const id of ids) { const m = g.trip(id); if (m) { mw += m; done.push(id); } }
    if (done.length) g.log.push({ t: g.t, kind: "tripMany", what: done, mw });
    return mw;
  };
  // what is covering the generation lost in this event, right now: load easing off as frequency falls, the governors,
  // the regulating reserve, the batteries, and load shed (by the relays or by hand)
  g.contrib = () => ({ lostMW: g.lostMW, dampMW: g.dark ? 0 : g.base() - g.loadMW, govMW: g.govMW, regMW: g.regMW, battMW: g.battMW, shedMW: g.sheddedMW + g.manualShedMW });
  // a cloud bank over the solar farms: 3 GW lost over 30 s (the ramp is made up). Only when there is that much sun.
  g.cloud = () => {
    if (g.dark || g.cloudLeft > 0 || g.fleet.solarMW < C.CLOUD.MW - 1e-9) return false;
    g.cloudLeft = C.CLOUD.MW; g.log.push({ t: g.t, kind: "cloud", what: "cloud" });
    return true;
  };
  g.tripBiggest = (n) => {
    const on = sync().slice().sort((a, b) => b.P - a.P || (a.id < b.id ? -1 : 1));
    for (const u of on.slice(0, n)) g.trip(u.id);
  };
  // the whole state as plain data, and back: the units are the only nested part
  const KEYS = ["t", "f", "rocof", "genMW", "loadMW", "inertiaGWs", "govMW", "regMW", "dark", "out", "regClock", "stagesFired", "sheddedMW", "scheduledMW", "pumpCut", "battOn", "battActive", "battMW", "battMWh", "battEmpty", "gasOn", "gtClock", "spareMW", "lostMW", "manualShedMW", "cloudLeft"];
  g.snapExtra = () => ({ relays: g.relays.snapshot(), importMW: g.fleet.importMW, solarMW: g.fleet.solarMW });
  g.restoreExtra = (o) => { g.relays.restore(o.relays); g.fleet.importMW = o.importMW; if (o.solarMW !== undefined) g.fleet.solarMW = o.solarMW; };
  g.snapshot = () => { const s = { units: g.fleet.units.map((u) => ({ ...u })), log: g.log.map((e) => ({ ...e })), ext: g.snapExtra ? g.snapExtra() : null }; for (const k of KEYS) s[k] = g[k]; return JSON.parse(JSON.stringify(s)); };
  g.restore = (s0) => {
    const s = JSON.parse(JSON.stringify(s0));
    for (const k of KEYS) g[k] = s[k];
    s.units.forEach((u, i) => Object.assign(g.fleet.units[i], u));
    g.log = s.log;
    if (g.restoreExtra) g.restoreExtra(s.ext);
  };
  // ---- the relays act, and the operator's levers ----
  g.hooks.push((g, dt) => {
    for (const a of g.relays.update(g.f, dt)) {
      if (a.startsWith("ufls")) {
        const n = +a.slice(4), pre = g.fleet.loadMW - g.scheduledMW;
        g.stagesFired.push(n); g.sheddedMW += (C.UFLS[n - 1].pct / 100) * pre;
        g.log.push({ t: g.t, kind: "ufls", what: n });
      } else if (a === "tie") { if (g.fleet.importMW > 0) { g.lostMW += g.fleet.importMW; g.fleet.importMW = 0; g.log.push({ t: g.t, kind: "tie", what: "interconnector tripped" }); } }
      else if (a === "pumps") { if (g.fleet.pumpMW > 0) { g.pumpCut = true; g.log.push({ t: g.t, kind: "pumps", what: "pumps stopped" }); } }
      else if (a === "gt") { g.gasOn = true; g.gtClock = 0; g.log.push({ t: g.t, kind: "gt", what: "gas turbines started" }); }
      else if (a === "tripLo" || a === "tripHi") g.blackout(a === "tripLo" ? "frequency fell below " + C.TRIP_LO + " Hz" : "frequency rose above " + C.TRIP_HI + " Hz");
    }
    if (g.dark) return;
    // batteries: full output below 49.8 Hz within half a second, tapering to nothing at 49.95 Hz, from a 250 MWh store
    // (all made up, labelled); when the store is empty they stop
    const B = C.BATT;
    if (g.battOn && !g.battActive && g.f < B.f) { g.battActive = true; g.log.push({ t: g.t, kind: "batt", what: "batteries" }); }
    if (g.battActive) {
      const want = g.battMWh > 0 ? B.MW * Math.max(0, Math.min(1, (B.fOff - g.f) / (B.fOff - B.f))) : 0, rate = (B.MW / B.t) * dt;
      g.battMW += Math.max(-rate, Math.min(rate, want - g.battMW));
      if (g.battMWh <= 0) g.battMW = 0;
      g.battMWh = Math.max(0, g.battMWh - (g.battMW * dt) / 3600);
      if (g.battMWh <= 0 && !g.battEmpty) { g.battEmpty = true; g.battMW = 0; g.log.push({ t: g.t, kind: "battEmpty", what: "batteries empty" }); }
    }
    // gas turbines: started at 49.4 Hz, they spin and synchronise after GT.syncS (made up), then load up over GT.rampS
    if (g.gasOn) {
      g.gtClock += dt;
      for (const u of g.fleet.units) if (u.kind === "gas") {
        if (!u.online && g.gtClock >= C.GT.syncS) { u.online = true; u.P = 0; }
        if (u.online) u.P = Math.min(u.S, u.P + (u.S / C.GT.rampS) * dt);
      }
    }
    // a passing cloud takes solar away at a steady rate
    if (g.cloudLeft > 0) { const d = Math.min(g.cloudLeft, (C.CLOUD.MW / C.CLOUD.s) * dt); g.cloudLeft -= d; g.fleet.solarMW -= d; g.lostMW += d; }
  });
  // Scheduled load shedding is what the operator sets hours ahead, so it can only be set while all is calm: nothing has
  // tripped, nothing shed, no cloud since the grid was set up. Then demand drops, every unit backs off evenly, and the
  // margin is held as spinning reserve on governor (an assumption, labelled), so the next trip finds more reserve waiting.
  const EVENTS = ["trip", "tie", "tieManual", "cloud", "ufls", "shed"];
  g.calm = () => !g.dark && !g.log.some((e) => EVENTS.includes(e.kind));
  g.setStage = (n) => {
    if (!g.calm()) return false;
    const want = Math.max(0, Math.min(8, Math.round(n))) * C.STAGE_MW, d = want - g.scheduledMW;
    g.scheduledMW = want;
    const on = sync(), tot = on.reduce((s, u) => s + u.P, 0);
    for (const u of on) u.P *= (tot - d) / tot;
    g.spareMW = want;
    measure();
    return true;
  };
  // Shed now: the operator drops load by hand in the middle of an event, a block at a time. It can never shed more than
  // the event has lost (less what is already shed); shedding more than the governors need still pushes frequency up.
  g.shedNow = (MW = C.SHED_STEP) => {
    if (g.dark) return 0;
    const mw = Math.max(0, Math.min(MW, g.lostMW - g.manualShedMW - g.sheddedMW));
    if (mw <= 1e-9) return 0;
    g.manualShedMW += mw; g.log.push({ t: g.t, kind: "shed", what: "by hand", mw });
    measure();
    return mw;
  };
  g.setUfls = (on) => g.relays.arm(on);
  g.setBatteries = (on) => { g.battOn = !!on; if (!on) { g.battActive = false; g.battMW = 0; } };
  g.loseTie = () => { if (g.dark || g.fleet.importMW <= 0) return false; const mw = g.fleet.importMW; g.lostMW += mw; g.fleet.importMW = 0; g.log.push({ t: g.t, kind: "tieManual", what: "interconnector lost", mw }); return mw; };
  measure();
  return g;
}
