// Fig 38 Coal mine v2: the shift. Plain script (no imports, no exports): the page inlines it and the tests load it with
// new Function. Needs makeLayout (layout.js), makeParts and makeAlive (models.js) and makeVent (vent.js).
//
// The shift owns the clock of the working mine. Each step it:
//   1. decides what the machines may do: the miner cuts only while its methane monitor lets it (the monitor trips its power
//      at 1.25 % and gives it back under 1.0 %); with no power the miner stands, and the shuttle cars wait their turn;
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
  pocket: 0.15,   // m3/s from a gas pocket (a blower) at the face when the hazard is on (ours)
  trip: 0.0125,   // the monitor cuts the miner's power at 1.25 % ...
  reset: 0.010,   // ... and gives it back once the reading is under 1.0 % (ours)
  shotEvery: 600, // a stone shot at the face every 10 min of shift (ours)
  LEL: 0.044, UEL: 0.17,
};
function defaultSwitches() {
  return { fan: 1, brattice: true, monitor: "ok", drainage: true, dustOut: 0.85, dustIn: 0.85, explosive: "P5", pocket: false, sandstone: false, enclosure: false };
}
// the stone dust share at a cell: inbye is the face area, outbye everything else (for the explosion stage)
function dustAt(L, SW, i) { return L.cells[i].area === "face" ? SW.dustIn : SW.dustOut; }

function makeShift(L, P, A) {
  const st = A.st, D = L.dims, NC = L.cells.length, G = GAS;
  const heading = L.segs.find((s) => s.kind === "heading"), faceCell = heading.cells[heading.n - 1];
  const hx = (x) => heading.cells[Math.min(heading.n - 1, Math.max(0, Math.floor((x - heading.p0[0]) / heading.dx)))]; // the heading cell at x
  // the ribs give off gas along every roadway (the shafts are lined)
  const ribs = new Float64Array(NC);
  L.cells.forEach((c, i) => { if (L.segs[c.seg].kind !== "shaft") ribs[i] = G.rib * c.dx; });
  const emit = new Float64Array(NC);
  const FZ = heading.cells.slice(heading.n - VENT.bratticeEnd); // the face zone: the last 4 m, beyond the end of the brattice
  const S = { t: 0, tonnes: 0, tripped: false, power: true, lit: null, shotAt: G.shotEvery, shooting: 0, inSkip: [0, 0], reading: 0, last: 0, minerBack: false, cutting: false };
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
  const other = (C) => (C === st.cars[0] ? st.cars[1] : st.cars[0]);

  // one step of at most a second
  function chunk(dt, SW, out) {
    S.t += dt;
    // ---- the monitor and the miner's power ----
    const mc = monitorCell(), real = V.ch4[mc];
    S.reading = SW.monitor === "covered" ? 0 : real; // a bag over the head: it reads clean air
    if (!S.tripped && S.reading >= G.trip) { S.tripped = true; ev({ kind: "trip", reading: S.reading, bypassed: SW.monitor === "bypassed" }, out); }
    else if (S.tripped && S.reading < G.reset) { S.tripped = false; ev({ kind: "reset", reading: S.reading }, out); }
    const power = !(S.tripped && SW.monitor === "ok"); // bypassed: it reads, alarms, but can't cut the power
    if (power !== S.power) { S.power = power; ev({ kind: power ? "power" : "nopower" }, out); }
    st.miner.power = power ? 1 : 0;
    // ---- a stone shot at the face every so often: the miner backs off, the shot is fired, the miner goes back in ----
    S.shotAt -= dt;
    if (S.shotAt <= 0 && !S.shooting) { S.shooting = 8; S.shotAt = G.shotEvery; }
    if (S.shooting) {
      if (!S.minerBack && power) { A.setPhase("miner", "back"); S.minerBack = true; }
      const before = S.shooting; S.shooting = Math.max(0, S.shooting - dt);
      if (before > 2 && S.shooting <= 2) fire(SW, out);
      if (!S.shooting && S.minerBack) { A.free("miner"); S.minerBack = false; }
    }
    A.hold("miner", !power);
    const mph = A.phase(st.miner), cutting = power && !S.shooting && (mph === "sump" || mph === "shear");
    S.cutting = cutting;
    // ---- the shuttle cars: no coal comes off a stopped miner, so a loading car waits under it; a car in the cut-through
    // waits there until the other one has left the miner (so they never meet at the loading point) ----
    for (const C of st.cars) {
      const ph = A.phase(C), o = A.phase(other(C));
      const holdLoad = ph === "load" && (!power || S.shooting > 0);
      const holdWait = ph === "wait" && C.t >= C.cyc[C.k][1] - 0.05 - dt && (o === "load" || o === "go");
      A.hold(C.id, holdLoad || holdWait);
    }
    // ---- the fan ----
    st.fan.rev = MINE_RUN.fanRev * Math.max(0, +SW.fan || 0);
    // ---- the duty cycle, and the skips: one tips at the top each time the winder rolls into a loading dwell ----
    const k0 = W.k, h0 = st.hoisted;
    A.step(dt);
    if (W.k !== k0) {
      const ph = A.phase(W), loaded = st.hoisted - h0;
      if (ph === "load" || ph === "load2") {
        const top = ph === "load" ? 1 : 0, bottom = 1 - top; // in "load" skip A is at the bottom and B at the top
        if (S.inSkip[top] > 0) { S.tonnes += S.inSkip[top] / 1000; ev({ kind: "dump", t: S.t, kg: S.inSkip[top], tonnes: S.tonnes }, out); }
        S.inSkip[top] = 0; S.inSkip[bottom] += loaded;
      }
    }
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
      if (!S.lit && SW.enclosure && power) { const c = boxCell(); if (inRange(c)) ignite(c, "enclosure", out); }
    }
  }
  const BELT = new Float64Array(NC);
  S.refresh = 0;
  // a shot at the face: permitted explosive (P5) doesn't light methane; quarry explosive does, if the methane there is in range
  function fire(SW, out) {
    const c = faceCell, e = ev({ kind: "shot", cell: c, explosive: SW.explosive, ch4: V.ch4[c] }, out);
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
    reset() { S.t = 0; S.tonnes = 0; S.tripped = false; S.power = true; S.lit = null; S.shotAt = G.shotEvery; S.shooting = 0; S.inSkip = [0, 0]; if (S.minerBack) { A.free("miner"); S.minerBack = false; } st.miner.power = 1; for (const n of ["miner", "car1", "car2"]) A.hold(n, false); },
  };
}
