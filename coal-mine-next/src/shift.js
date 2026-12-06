// Fig 38 Coal mine v2: the shift. Plain script (no imports, no exports): the page inlines it and the tests load it with
// new Function. Needs makeLayout (layout.js), makeParts and makeAlive (models.js) and makeVent (vent.js).
//
// The shift owns the clock of the working mine. Each step it:
//   1. decides what the machines may do: the miner cuts only while its methane monitor lets it (the monitor warns at 1.0 %,
//      cuts its power at 2.0 % and gives it back under 1.0 %); with no power the miner stands, and the car under it waits;
//   2. steps the duty cycle (models.js), which moves the coal: miner to shuttle car to feeder to belt to pocket to skip;
//   3. counts the tonnes when a skip tips at the surface;
//   4. lets the methane off (the cut face, the fresh face, the ribs, the broken coal on the belt, a gas pocket if asked)
//      and steps the air and gas (vent.js);
//   5. checks the ignition sources, which fire only where the methane at the source is between 4.4 and 17 %.
// The switches (defaultSwitches) are the sabotage: fan, brattice, monitor, drainage, stone dust, explosive, hazards.
const GAS = {
  cut: 0.08,      // m3/s of methane off the face while the miner cuts (sump and shear), no drainage (ours, see the README)
  face: 0.04,     // m3/s off the freshly exposed face all the time, no drainage (ours)
  drain: 0.5,     // gas drainage takes this share of the face's gas before it is mined (ours)
  rib: 2e-5,      // m3/s per metre of roadway, off the ribs (ours)
  belt: 2e-4,     // m3/s per tonne of broken coal on the belt (ours)
  pocket: 0.25,   // m3/s from a gas pocket (a blower) at the face when the hazard is on (ours)
  warn: 0.010,    // the machine-mounted monitor warns at 1.0 % ...
  trip: 0.020,    // ... and cuts the miner's power at 2.0 % (30 CFR 75.342) ...
  reset: 0.010,   // ... and gives it back once the reading is under 1.0 % (ours)
  shotLimit: 0.010, // no shot is fired where there is 1.0 % methane or more, tested just before firing (30 CFR 75.1324)
  shotFirst: 3600, shotEvery: 7200, // the odd stone shot at the face: an hour into the shift, then every 2 h (ours)
  shotWindow: 60, // the miner stands de-energised for a minute while the shot is fired (ours)
  LEL: 0.044, UEL: 0.17,
};
function defaultSwitches() {
  // seal50: the old workings' seal is a 50 psi one whose sealed area is no longer monitored and kept inert (the sabotage);
  // otherwise it is the 120 psi seal the rule asks for an area that is not kept inert (30 CFR 75.335(a)(1) and (a)(2))
  return { fan: 1, brattice: true, monitor: "ok", drainage: true, dustOut: 0.85, dustIn: 0.85, explosive: "P5", pocket: false, sandstone: false, enclosure: false, seal50: false };
}
// the stone dust share at a cell: inbye is the face area, outbye everything else (for the explosion stage)
function dustAt(L, SW, i) { return L.cells[i].area === "face" ? SW.dustIn : SW.dustOut; }

function makeShift(L, P, A) {
  const st = A.st, D = L.dims, NC = L.cells.length, G = GAS;
  const heading = L.segs.find((s) => s.kind === "heading"), faceCell = heading.cells[heading.n - 1];
  const hx = (x) => heading.cells[Math.min(heading.n - 1, Math.max(0, Math.floor((x - heading.p0[0]) / heading.dx)))]; // the heading cell at x
  // the ribs give off gas along every roadway (the shafts are lined)
  const ribs = new Float64Array(NC);
  L.cells.forEach((c, i) => { if (L.segs[c.seg].kind !== "shaft" && !L.segs[c.seg].sealed) ribs[i] = G.rib * c.dx; }); // (not the sealed old workings: the ventilation leaves them out)
  const emit = new Float64Array(NC);
  const FZ = heading.cells.slice(heading.n - VENT.bratticeEnd); // the face zone: the last 4 m, beyond the end of the brattice
  const S = { t: 0, tonnes: 0, tripped: false, warned: false, power: true, lit: null, shotAt: G.shotFirst, shooting: 0, inSkip: [0, 0], reading: 0, cutting: false, lastK: 0, lastHoisted: 0 };
  const W = st.winder;
  let V = null;
  // the belt's coal, by the cell under it (kg)
  function beltCoal(out) {
    const B = st.belt, NS = B.load.length, RL = NS * B.du, X1 = P.beltX[1], X0 = P.beltX[0];
    for (let j = 0; j < NS; j++) {
      const kg = B.load[j]; if (kg <= 0) continue;
      const x = X1 - ((((j * B.du + B.off) % RL) + RL) % RL); if (x < X0) continue;
      const c = beltCell(x); if (c >= 0) out[c] += kg;
    }
  }
  const intake = L.segs.filter((s) => s.kind === "intake").concat([heading]);
  function beltCell(x) { for (const s of intake) if (x >= s.p0[0] && x < s.p1[0]) return s.cells[Math.min(s.n - 1, Math.floor((x - s.p0[0]) / s.dx))]; return -1; }
  const minerX = () => P.byId.miner.m[9];
  const monitorCell = () => hx(minerX() + 1.82); // the monitor head on the miner, near the drum
  const drumCell = () => hx(minerX() + MINER_G.pivot[0] + MINER_G.boom * Math.cos(st.miner.a) + 0.4);
  const boxCell = () => hx(minerX() - 0.25); // the pump and motor housing: the miner's electrical enclosure
  const inRange = (c) => V && V.ch4[c] >= G.LEL && V.ch4[c] <= G.UEL;
  const ev = (o, out) => { o.t = S.t; out.push(o); return o; };
  function ignite(cell, source, out) {
    if (S.lit) return null;
    S.lit = { cell, source, ch4: V.ch4[cell], t: S.t };
    return ev({ kind: "ignite", cell, source, ch4: V.ch4[cell], x: L.cells[cell].x }, out);
  }

  // the winder's rolls since we last looked (it may have been cued): the skip setting off took what the pocket gave it,
  // the skip arriving at the top tips. In "load" skip A is at the bottom and B at the top; in "load2" the other way round.
  function skips(out) {
    let k = S.lastK, loaded = st.hoisted - S.lastHoisted;
    while (k !== W.k) {
      k = (k + 1) % W.cyc.length;
      const ph = W.cyc[k][0];
      if (ph === "wind" || ph === "wind2") { S.inSkip[ph === "wind" ? 0 : 1] += loaded; loaded = 0; }
      else { const top = ph === "load" ? 1 : 0; if (S.inSkip[top] > 0) { S.tonnes += S.inSkip[top] / 1000; ev({ kind: "dump", kg: S.inSkip[top], tonnes: S.tonnes }, out); } S.inSkip[top] = 0; }
    }
    S.inSkip[W.k === 0 || W.k === 1 ? 0 : 1] += loaded; // a take without a roll (a cue): it's in the skip that set off
    S.lastK = W.k; S.lastHoisted = st.hoisted;
  }
  // one step of at most a second
  function chunk(dt, SW, out) {
    S.t += dt;
    skips(out);
    // ---- the monitor and the miner's power ----
    const mc = monitorCell(), real = V.ch4[mc];
    S.reading = SW.monitor === "covered" ? 0 : real; // a bag over the head: it reads clean air
    if (!S.warned && S.reading >= G.warn) { S.warned = true; ev({ kind: "warn", reading: S.reading }, out); }
    if (!S.tripped && S.reading >= G.trip) { S.tripped = true; ev({ kind: "trip", reading: S.reading, bypassed: SW.monitor === "bypassed" }, out); }
    else if ((S.tripped || S.warned) && S.reading < G.reset) { if (S.tripped) ev({ kind: "reset", reading: S.reading }, out); S.tripped = false; S.warned = false; }
    const power = !(S.tripped && SW.monitor === "ok"); // bypassed: it reads, alarms, but can't cut the power
    if (power !== S.power) { S.power = power; ev({ kind: power ? "power" : "nopower" }, out); }
    // ---- the odd stone shot at the face: the miner stands de-energised for a minute, and halfway through it the shot is
    // fired (or held, if the shotfirer finds gas) ----
    S.shotAt -= dt;
    if (S.shotAt <= 0 && !S.shooting) { S.shooting = G.shotWindow; S.shotAt = G.shotEvery; }
    if (S.shooting) { const before = S.shooting; S.shooting = Math.max(0, S.shooting - dt); if (before > G.shotWindow / 2 && S.shooting <= G.shotWindow / 2) fire(SW, out); }
    const live = power && !S.shooting; // the miner is energised
    st.miner.power = live ? 1 : 0;
    // ---- the fan ----
    st.fan.rev = MINE_RUN.fanRev * Math.max(0, +SW.fan || 0);
    // ---- the duty cycle (the coal: miner to car to feeder to belt to pocket to skip), then the skips ----
    A.step(dt);
    skips(out);
    const cutting = st.miner.cutting >= 0.99;
    S.cutting = cutting;
    // ---- the gas off the coal ----
    emit.set(ribs);
    const drained = SW.drainage ? 1 - G.drain : 1;
    // the face's gas comes off in the face zone, the last few metres the brattice's air sweeps
    const fz = (G.face * drained + (cutting ? G.cut * drained : 0) + (SW.pocket ? G.pocket : 0)) / FZ.length;
    for (const c of FZ) emit[c] += fz;
    BELT.fill(0); beltCoal(BELT);
    for (let i = 0; i < NC; i++) if (BELT[i]) emit[i] += (BELT[i] / 1000) * G.belt;
    S.refresh -= dt; if (S.refresh <= 0) { V.refresh(); S.refresh = 5; } // the machines have moved: the blockage has changed
    V.step(dt, SW, emit);
    // ---- the ignition sources (only in 4.4 to 17 % methane at the source) ----
    if (!S.lit) {
      if (SW.sandstone && cutting) { const c = drumCell(); if (inRange(c)) ignite(c, "sandstone", out); }
      if (!S.lit && SW.enclosure && live) { const c = boxCell(); if (inRange(c)) ignite(c, "enclosure", out); }
    }
  }
  const BELT = new Float64Array(NC);
  S.refresh = 0;
  // a shot at the face. With permitted explosive (P5) the shotfirer tests the gas first and holds the shot at 1.0 % or more;
  // permitted explosive is made not to light methane anyway. Quarry explosive is the cowboy shotfirer: no gas test, and an
  // explosive that lights methane in its range.
  function fire(SW, out) {
    const c = faceCell, ch4 = V.ch4[c];
    if (SW.explosive !== "quarry" && ch4 >= G.shotLimit) return ev({ kind: "shotheld", cell: c, ch4 }, out);
    const e = ev({ kind: "shot", cell: c, explosive: SW.explosive, tested: SW.explosive !== "quarry", ch4 }, out);
    if (SW.explosive === "quarry" && inRange(c)) ignite(c, "shot", out);
    return e;
  }
  return {
    S, emit, faceCell,
    get tonnes() { return S.tonnes; },
    get lit() { return S.lit; },
    get reading() { return S.reading; },
    get tripped() { return S.tripped; },
    get power() { return S.power; },
    get cutting() { return S.cutting; },
    monitorCell, drumCell, boxCell,
    // step the shift dt seconds (any length; it goes in steps of at most a second) and return what happened
    step(dt, SW, VV) {
      V = VV; const out = [];
      let left = dt;
      while (left > 1e-9) { const h = Math.min(1, left); chunk(h, SW, out); left -= h; }
      return out;
    },
    ignitable: (c) => inRange(c),
    // the manual "light it": lights the gas where it is most explosive (nearest 9.5 %), if there is any in range anywhere
    lightIt(VV) {
      V = VV || V; const out = [];
      if (S.lit) { ev({ kind: "burning", cell: S.lit.cell }, out); return out; } // it is already alight
      let best = -1, bd = Infinity;
      for (let i = 0; i < NC; i++) if (inRange(i)) { const d = Math.abs(V.ch4[i] - 0.095); if (d < bd) { bd = d; best = i; } }
      if (best < 0) { ev({ kind: "nofuel", max: Math.max(...V.ch4) }, out); return out; }
      ignite(best, "light", out);
      return out;
    },
    // fire a shot now (the demo uses it)
    shot(SW, VV) { V = VV || V; const out = []; fire(SW, out); return out; },
    // after the explosion stage is done with it (for now: after the placeholder flash), the sources can light again
    rearm() { S.lit = null; },
    reset() { S.t = 0; S.tonnes = 0; S.tripped = false; S.warned = false; S.power = true; S.lit = null; S.shotAt = G.shotFirst; S.shooting = 0; S.lastK = W.k; S.lastHoisted = st.hoisted; st.miner.power = 1; for (const n of ["miner", "car1", "car2"]) A.hold(n, false); },
    get warned() { return S.warned; },
    get shooting() { return S.shooting > 0; },
  };
}
