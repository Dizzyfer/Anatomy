// Coal mine operations: the shift. A continuous miner cuts the intake heading into a shuttle car, the shuttle trams the coal
// back to the feeder-breaker, the feeder meters it onto the belt, the belt carries it outbye to a loading pocket at pit bottom,
// and a skip winds it up the winding shaft. The return heading is drilled and blasted. The tonnes counter counts coal tipped
// out of the skip at the top of the shaft.
// Methane: step() also returns the gas the shift makes, emit = [{ cell, m3s }] (m3 of methane per second, averaged over the
// step), summed substep by substep so the make is the same at any time speed: a background make from the exposed coal at
// each face, a cutting make per tonne the miner cuts (less the share gas drainage takes, when it is on), and a burst from the
// blast face after each shot. vent.js carries it (V.stepGas). No sourced specific-emission figure is used: the gas values
// are ours, set so that with everything safe the miner's monitor stays under its trip line, with drainage off it trips
// again and again while cutting, and with the brattice down the faces pass 5% within half an hour.
// Ignition: step() also returns sources = [{ cell, kind }], each kind at most once per call, where a real ignition source
// meets methane between 4.4% and 17% by volume (IEC 60079-20-1), read with the same gas(cell) function:
// - "sandstone": SW.sandstone, the miner cutting (picks striking sandstone throw sparks), gas in range at the drum's cell;
// - "enclosure": SW.enclosure (the damaged flameproof enclosure on the miner, its flamepath open), gas in range at the
//   miner's cell (the sensor head's), while the miner is powered: a working monitor's trip cuts its power, so a slow
//   build-up trips it at 1.25% and never reaches the enclosure; gas that jumps into range within one substep (0.25 s,
//   the monitor's response time, ours) still does; a covered or bypassed monitor never cuts it;
// - "shot": a shot fires with quarry explosive and the gas at the shot cell is in range, or dust(cell) (an optional 4th
//   argument: would the dust the shot throws up there burn; the page asks the explosion solver) is true there. P5 permitted explosive never
//   lights it: that is what it is tested not to do (the real tests fire it into gas).
// "manual" ("Light it") comes from the page, not from here.
// Plain script: pasted into the page as it is, and loaded the same way by the tests. Positions along a heading are metres
// from the shafts (the x of the mine frame; roadways run low x to high x, face stubs junction to face).

// The safety switches, all at their safe values. Only monitor matters to the shift itself; the rest are read by later stages.
// dust: incombustible fraction of the roadway dust in each 50 m stretch along each roadway (8 stretches, 0 to 400 m).
function defaultSwitches() {
  return { fan: 1, brattice: true, monitor: "ok", drainage: true, dust: new Float32Array(8).fill(0.85), explosive: "P5", sandstone: false, enclosure: false };
}

function makeOps(NET, p) {
  var o = p || {};
  var segs = NET.segs, nodes = NET.nodes;
  var Y_IN = nodes[segs.filter(function (s) { return s.kind === "intake"; })[0].a].p[1];
  var stubs = segs.filter(function (s) { return s.kind === "face" && nodes[s.b].kind === "face"; });
  var inStub = stubs.filter(function (s) { return nodes[s.b].p[1] === Y_IN; })[0];
  var retStub = stubs.filter(function (s) { return nodes[s.b].p[1] !== Y_IN; })[0];
  var shaftW = segs.filter(function (s) { return s.kind === "shaftW"; })[0];
  var X0 = nodes[inStub.a].p[0], FACE = nodes[inStub.b].p[0], RFACE = nodes[retStub.b].p[0];

  // every value here is ours unless the comment says otherwise
  var P = {
    cutLen: 1.0,            // m sumped per cut (the face is not re-meshed: metres advanced is a counted stat)
    rho: 1.35,              // t/m3, in-situ bituminous coal (USGS Circular 891 uses 1.32; 1.35 allows a little ash)
    cutRate: 20 / 60,       // t/s: 20 t/min, within the up-to-40 t/min of real continuous miners (Mining Monthly)
    boltPerM: 360,          // s of roof bolting per metre advanced: 6 min/m
    tramV: 0.25,            // m/s, the miner backing out of the cut
    minerHome: FACE - 0.15, // where the front of the drum sits between cuts
    shuttleCap: 12,         // t per shuttle car load
    shuttleV: 2.0,          // m/s, about 7 km/h along the heading
    tipRate: 0.5,           // t/s, the shuttle's own conveyor discharging into the feeder
    tail: 15.3,             // m from the front of the drum to the middle of the shuttle while it loads under the tail boom
    tipX: 357.2,            // middle of the shuttle while it tips into the feeder
    binCap: 24,             // t the feeder-breaker's hopper holds
    feedRate: 0.08,         // t/s, feeder-breaker onto the belt (4.8 t/min): slow enough to keep coal on the belt between shuttle loads
    beltV: 3.0,             // m/s belt speed
    tailX: 344, headX: 4.6, // belt tail (under the feeder) and head (over the shaft)
    parcel: 1.5,            // m of belt per drawn parcel of coal
    pocketCap: 48,          // t in the loading pocket at pit bottom; a full pocket stops the belt
    skipCap: 12,            // t per skip
    windV: 10,              // m/s winding speed
    windA: 1,               // m/s2 winding acceleration and braking
    travel: shaftW.len,     // m the skip winds from loading to tipping (the page passes its own)
    loadT: 10, dumpT: 10,   // s to load the skip at the bottom and tip it at the top
    drillT: 600, chargeT: 300, clearT: 900,   // blast face cycle: drill 10 min, charge 5 min, fire, clear 15 min
    pull: 1.5,              // m advanced per blast
    rigHome: RFACE - 0.25,  // the front of the drill rig while it drills
    rigBack: 15, rigV: 0.5, // the rig backs this far out for the shot, at this speed
    tripOn: 0.0125,         // methane fraction that trips a working monitor (1.25 %, the NSW hazardous-zone line)
    tripOff: 0.010,         // and below which it lets the miner start again
    latch: 60,              // s a trip holds the miner stopped at the least, however fast the gas clears (ours)
    lfl: 0.044, ufl: 0.17,  // methane burns between these volume fractions (IEC 60079-20-1)
    faceGas: 0.02,          // m3/s of methane from the exposed coal at each face, all the time (ours)
    cutGas: 0.9,            // m3 of methane freed per tonne the miner cuts, with no gas drainage (ours)
    drain: 0.7,             // share of that cutting make taken by gas drainage ahead of the face, when it is on (ours)
    shotGas: 20,            // m3 of methane from the broken coal and the fresh face after a shot (ours)
    shotT: 60,              // s over which that comes off (ours)
    h: 0.25,                // s, the longest internal step
  };
  for (var k in o) if (k in P) P[k] = o[k];
  var cutTonnes = inStub.area * P.cutLen * P.rho;
  var blastTonnes = retStub.area * P.pull * P.rho;
  var blastCell = NET.cellAt(retStub.id, retStub.len - 0.01);
  var minerFace = NET.cellAt(inStub.id, inStub.len - 0.01);

  // the winding profile: accelerate, run at speed, brake
  var wind = (function () {
    var V = P.windV, A = P.windA, L = P.travel, ta = V / A, da = 0.5 * A * ta * ta;
    if (L < 2 * da) { ta = Math.sqrt(L / A); V = A * ta; da = L / 2; }
    var tc = (L - 2 * da) / V;
    return { T: 2 * ta + tc, at: function (t) {
      if (t <= 0) return 0;
      if (t >= 2 * ta + tc) return L;
      if (t < ta) return 0.5 * A * t * t;
      if (t < ta + tc) return da + V * (t - ta);
      var u = 2 * ta + tc - t; return L - 0.5 * A * u * u;
    } };
  })();

  var st;
  function fresh() {
    st = {
      t: 0, tonnes: 0, cut: 0, blasted: 0, metres: 0, blastMetres: 0, blasts: 0, cuts: 0,
      miner: { s: P.minerHome, phase: "cut", cutT: 0, boltT: 0, tripped: false, tripT: 0, cutting: false },
      shuttle: { s: P.minerHome - P.tail, load: 0, phase: "load" },
      bin: 0,
      belt: { parcels: [], acc: 0, cur: 0, id: 0, running: true },
      pocket: 0,
      skip: { h: 0, load: 0, phase: "wait", t: 0 },
      drill: { phase: "drill", t: 0, s: P.rigHome, left: 0, gasT: 0 },
      blast: null,
    };
    emC = []; emV = []; src = [];
  }
  // ignition sources found over one call of step(), one of each kind
  var src = [];
  function spark(cell, kind) { for (var i = 0; i < src.length; i++) if (src[i].kind === kind) return; src.push({ cell: cell, kind: kind }); }
  function inRange(g) { return g >= P.lfl && g <= P.ufl; }
  // the gas made over one call of step(): m3 per cell, added substep by substep
  var emC = [], emV = [];
  function make(cell, m3) {
    if (!(m3 > 0)) return;
    var i = emC.indexOf(cell);
    if (i < 0) { emC.push(cell); emV.push(m3); } else emV[i] += m3;
  }
  function drumCell() { return NET.cellAt(inStub.id, Math.max(0, Math.min(inStub.len - 0.01, st.miner.s - X0))); }
  fresh();

  // the cell the miner's methane monitor reads: the sensor head on the boom, about 2.5 m behind the front of the drum
  function minerCell() { return NET.cellAt(inStub.id, Math.max(0, Math.min(inStub.len - 0.01, st.miner.s - 2.5 - X0))); }

  function depart() { var S = st.shuttle; if (S.phase === "load" && S.load > 0) S.phase = "out"; }

  function sub(h, sw, gas, dust) {
    var M = st.miner, S = st.shuttle, B = st.belt, K = st.skip, R = st.drill;
    st.t += h;
    // ---- the methane monitor on the miner: a working one trips at tripOn and resets below tripOff; covered or bypassed never stops it
    // the miner is powered unless a working monitor has tripped; read before this substep's reading, so gas jumping
    // from under the trip line into range within one substep (up to P.h, the monitor's response time, ours) still
    // finds it powered
    var live = !M.tripped;
    // a trip latches for P.latch seconds at the least, so the miner does not flicker on and off
    if (sw.monitor === "ok") {
      var g = gas(minerCell());
      if (!M.tripped && g >= P.tripOn) { M.tripped = true; M.tripT = 0; }
      else if (M.tripped) { M.tripT += h; if (g < P.tripOff && M.tripT >= P.latch - 1e-9) M.tripped = false; }
    } else M.tripped = false;
    // ---- the miner
    M.cutting = false;
    if (!M.tripped) {
      if (M.phase === "cut") {
        if (S.phase === "load") {
          var c = Math.min(P.cutRate * h, cutTonnes - M.cutT, P.shuttleCap - S.load);
          if (c > 0) { M.cutT += c; S.load += c; st.cut += c; M.cutting = true; make(drumCell(), c * P.cutGas * (sw.drainage ? 1 - P.drain : 1)); }
          M.s = P.minerHome + P.cutLen * Math.min(1, M.cutT / cutTonnes);
          if (M.cutT >= cutTonnes - 1e-9) { M.cutT = cutTonnes; st.metres += P.cutLen; st.cuts++; M.phase = "tram"; depart(); }
          else if (S.load >= P.shuttleCap - 1e-9) { S.load = P.shuttleCap; depart(); }
        }
      } else if (M.phase === "tram") {
        M.s = Math.max(P.minerHome, M.s - P.tramV * h);
        if (M.s <= P.minerHome) { M.phase = "bolt"; M.boltT = 0; }
      } else if (M.phase === "bolt") {
        M.boltT += h;
        if (M.boltT >= P.boltPerM * P.cutLen - 1e-9) { M.phase = "cut"; M.cutT = 0; }
      }
    }
    // ---- ignition at the miner: picks on sandstone while cutting, the damaged flameproof enclosure
    if (sw.sandstone && M.cutting && inRange(gas(drumCell()))) spark(drumCell(), "sandstone");
    if (sw.enclosure && live && inRange(gas(minerCell()))) spark(minerCell(), "enclosure");
    // ---- the shuttle car
    if (S.phase === "load") S.s = M.s - P.tail;
    else if (S.phase === "out") { S.s = Math.max(P.tipX, S.s - P.shuttleV * h); if (S.s <= P.tipX) S.phase = "tip"; }
    else if (S.phase === "tip") {
      var d = Math.min(P.tipRate * h, S.load, P.binCap - st.bin);
      S.load -= d; st.bin += d;
      if (S.load <= 1e-9) { st.bin += S.load; S.load = 0; S.phase = "back"; }
    } else if (S.phase === "back") {
      var to = M.s - P.tail;
      S.s = Math.min(to, S.s + P.shuttleV * h);
      if (S.s >= to) S.phase = "load";
    }
    // ---- the blast face
    st.blast = null;
    R.t += h;
    if (R.phase === "drill") {
      if (R.t >= P.drillT - 1e-9) { R.phase = "charge"; R.t = 0; }
    } else if (R.phase === "charge") {
      R.s = Math.max(P.rigHome - P.rigBack, R.s - P.rigV * h);
      if (R.t >= P.chargeT - 1e-9) {
        st.blast = { cell: blastCell, explosive: sw.explosive };
        if (sw.explosive === "quarry" && (inRange(gas(blastCell)) || (dust && dust(blastCell)))) spark(blastCell, "shot");
        st.blasts++; st.blastMetres += P.pull; st.blasted += blastTonnes; R.left += blastTonnes; R.gasT = P.shotT;
        R.phase = "clear"; R.t = 0;
      }
    } else if (R.phase === "clear") {
      // the shot coal is loaded out over the clear and joins the belt at the feeder (the loader is not drawn)
      var l = Math.min(R.left, blastTonnes / P.clearT * h, P.binCap - st.bin);
      R.left -= l; st.bin += l;
      if (R.left < 1e-9) { st.bin += R.left; R.left = 0; }
      if (P.clearT - R.t <= P.rigBack / P.rigV) R.s = Math.min(P.rigHome, R.s + P.rigV * h);
      if (R.t >= P.clearT - 1e-9 && R.left === 0) { R.phase = "drill"; R.t = 0; R.s = P.rigHome; }
    }
    // ---- methane: the background make at both faces, and the burst after a shot
    make(minerFace, P.faceGas * h); make(blastCell, P.faceGas * h);
    if (R.gasT > 0) { var g2 = Math.min(h, R.gasT); make(blastCell, P.shotGas / P.shotT * g2); R.gasT -= g2; }
    // ---- the belt: runs while the pocket has room; the feeder meters coal onto its tail in parcels
    B.running = st.pocket < P.pocketCap;
    if (B.running) {
      var run = P.beltV * h, q = B.parcels;
      for (var i = 0; i < q.length; i++) q[i].x -= run;
      while (q.length && q[0].x <= P.headX) st.pocket += q.shift().t;
      var f = Math.min(P.feedRate * h, st.bin);
      st.bin -= f; B.cur += f;
      B.acc += run;
      while (B.acc >= P.parcel - 1e-9) {
        B.acc -= P.parcel;
        if (B.cur > 1e-9) { q.push({ id: ++B.id, x: P.tailX - B.acc, t: B.cur }); B.cur = 0; }
      }
    }
    // ---- the skip and the counterweight
    if (K.phase === "wait") { if (st.pocket >= P.skipCap - 1e-9) { st.pocket -= P.skipCap; K.load = P.skipCap; K.phase = "load"; K.t = 0; } }
    else {
      K.t += h;
      if (K.phase === "load") { if (K.t >= P.loadT - 1e-9) { K.phase = "up"; K.t = 0; } }
      else if (K.phase === "up") { K.h = wind.at(K.t); if (K.t >= wind.T - 1e-9) { K.h = P.travel; K.phase = "dump"; K.t = 0; st.tonnes += K.load; K.load = 0; } }
      else if (K.phase === "dump") { if (K.t >= P.dumpT - 1e-9) { K.phase = "down"; K.t = 0; } }
      else if (K.phase === "down") { K.h = P.travel - wind.at(K.t); if (K.t >= wind.T - 1e-9) { K.h = 0; K.phase = "wait"; K.t = 0; } }
    }
  }

  function step(dt, sw, gas, dust) {
    sw = sw || defaultSwitches(); gas = gas || function () { return 0; };
    var n = Math.ceil(dt / P.h - 1e-9), blast = null, cut = false;
    emC = []; emV = []; src = [];
    for (var i = 0; i < n; i++) { sub(dt / n, sw, gas, dust); if (st.blast) blast = st.blast; if (st.miner.cutting) cut = true; }
    var emit = [];
    for (var e = 0; e < emC.length; e++) emit.push({ cell: emC[e], m3s: emV[e] / dt });
    var M = st.miner, S = st.shuttle, B = st.belt, K = st.skip, R = st.drill, onBelt = B.cur;
    for (var j = 0; j < B.parcels.length; j++) onBelt += B.parcels[j].t;
    var state = M.tripped ? "gas" : M.phase === "cut" ? (M.cutting ? "cut" : "wait") : M.phase;
    return {
      t: st.t, tonnes: st.tonnes, cutting: cut, bolting: !M.tripped && M.phase === "bolt",
      cut: st.cut, blasted: st.blasted, metres: st.metres, cuts: st.cuts, blastMetres: st.blastMetres, blasts: st.blasts,
      miner: { s: M.s, state: state, cell: minerCell() },
      shuttle: { s: S.s, load: S.load, phase: S.phase },
      feeder: { bin: st.bin },
      belt: { running: B.running, parcels: B.parcels.map(function (q) { return { id: q.id, x: q.x, t: q.t }; }), tonnes: onBelt },
      pocket: st.pocket,
      skip: { h: K.h, load: K.load, phase: K.phase },
      drill: { s: R.s, phase: R.phase, t: R.t, left: R.left },
      blast: blast,
      emit: emit,
      sources: src.slice(),
    };
  }

  return {
    P: P, cutTonnes: cutTonnes, blastTonnes: blastTonnes,
    step: step, minerCell: minerCell,
    reset: fresh,
    get tonnes() { return st.tonnes; },
  };
}
