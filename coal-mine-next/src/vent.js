// Fig 38 Coal mine v2: the ventilation and the gas. Plain script (no imports, no exports): the page inlines it and the
// tests load it with new Function. Needs makeLayout (layout.js).
//
// 1. The air: a steady network solved by Hardy Cross. Each segment of the layout is a branch with an Atkinson resistance
//    R = k per L / A^3 (summed cell by cell, with each cell's flow area A0 (1 - blockage)), so p = R Q|Q|. A closed stopping
//    adds a high resistance in series with its cut-through (it leaks a little, as real ones do); a blown one is just an open
//    cut-through. The fan sits on the upcast collar; the atmosphere closes the circuit from that collar to the downcast one.
//    The heading past the last cut-through is a dead end, so it carries no through-flow: the brattice carries air to the face
//    instead, as an exchange between the last junction and the face cells.
// 2. The gas: methane carried cell by cell with that air (upwind, finite volume), with a little turbulent mixing along the
//    roadways, perfect mixing at the junctions, sources from the shift (the face, the ribs, the coal on the belt), and out to
//    the sky at the collars. It is conservative: what is in the mine equals what was emitted less what left by the collars.
//    ch4[] is a volume fraction (0.05 = 5 %).
const VENT = {
  kRoad: 0.012,    // Atkinson friction factor of a bolted, stone-dusted roadway, kg/m3 (ours, textbook range for unlined roadways)
  kShaft: 0.025,   // of a shaft with buntons, guides, ropes and pipes, kg/m3 (ours)
  rStop: 4700,     // a closed stopping, Ns2/m8: the measured average for a concrete block stopping (SRK-hosted paper, cited in the README)
  rDrift: 0.01,    // the fan drift, casing and evasé, Ns2/m8 (ours)
  fanP0: 120,      // fan curve p = n^2 p0 - a Q|Q|, Pa, with n the fan's speed share (ours: a small fan for a small, short mine)
  fanA: 0.09,      // Pa per (m3/s)^2 (ours)
  fb: 0.3,         // brattice: the share of the air reaching the last junction that it carries to the face (ours)
  fbDown: 0.003,   // what still swirls in and out of the heading with the brattice down (ours)
  bratticeEnd: 4,  // the brattice ends this many metres from the face; its air comes out over the last 4 cells (ours)
  D: 0.1,          // turbulent mixing along a roadway or shaft, m2/s (ours)
  LEL: 0.044, UEL: 0.17, // methane's flammable range in air (IEC 60079-20-1)
};

function makeVent(L) {
  const cells = L.cells, segs = L.segs.filter((s) => !s.sealed), nodes = L.nodes, NC = cells.length, C = VENT, D = L.dims;
  const ch4 = new Float64Array(NC), q = new Float64Array(NC), vol = new Float64Array(NC);
  for (let i = 0; i < NC; i++) vol[i] = cells[i].A0 * cells[i].dx; // storage: the gross volume (machines don't change it)
  const per = (s) => (s.kind === "shaft" ? Math.PI * D.shaftD : 2 * (D.roadW + D.roadH));
  const heading = segs.find((s) => s.kind === "heading"), iEnd = heading.a; // the dead-end heading and its junction (i5)
  const intakeLast = segs.find((s) => s.kind === "intake" && s.b === iEnd);
  const node = (name) => nodes.find((n) => n.name === name).id;
  const collarW = node("collarW"), collarF = node("collarF");
  // stoppings: cut-throughs 1 to 4 are closed; the last one (the face's) is open
  const cuts = segs.filter((s) => s.kind === "cut"), stop = cuts.map((s, k) => k < cuts.length - 1);

  // ---- the network for Hardy Cross: every segment but the heading, and the atmosphere (upcast collar to downcast collar) ----
  const br = segs.filter((s) => s !== heading).map((s) => ({ seg: s, a: s.a, b: s.b, R: 0, fan: false }));
  br.push({ seg: null, a: collarF, b: collarW, R: C.rDrift, fan: true });
  const Q = new Float64Array(br.length);
  // the loops: a spanning tree of the least resistant branches (so each stopping is a chord and sits in a loop of its own,
  // which keeps Hardy Cross well conditioned); every branch left out closes one loop through the tree. Rebuilt each solve.
  let loops = [];
  function buildLoops() {
    const order = br.map((b, j) => j).sort((x, y) => br[x].R - br[y].R), root = nodes.map((n) => n.id), inTree = new Array(br.length).fill(false);
    const find = (x) => { while (root[x] !== x) { root[x] = root[root[x]]; x = root[x]; } return x; };
    for (const j of order) { const ra = find(br[j].a), rb = find(br[j].b); if (ra !== rb) { root[ra] = rb; inTree[j] = true; } }
    // walk the tree from the downcast collar to give every node its parent branch and depth
    const parent = new Map([[collarW, -1]]), depth = new Map([[collarW, 0]]), queue = [collarW];
    while (queue.length) {
      const n = queue.shift();
      br.forEach((b, j) => { if (!inTree[j]) return; const o = b.a === n ? b.b : b.b === n ? b.a : -1; if (o < 0 || parent.has(o)) return; parent.set(o, j); depth.set(o, depth.get(n) + 1); queue.push(o); });
    }
    const up = (n) => { const j = parent.get(n); return [j, br[j].a === n ? br[j].b : br[j].a]; };
    loops = [];
    br.forEach((b, j) => {
      if (inTree[j]) return;
      // the chord a to b, then back from b to a through the tree
      const fromB = [], fromA = [];
      let x = b.b, y = b.a;
      while (x !== y) {
        if (depth.get(x) >= depth.get(y)) { const [e, p] = up(x); fromB.push([e, br[e].a === x ? 1 : -1]); x = p; }
        else { const [e, p] = up(y); fromA.push([e, br[e].a === y ? -1 : 1]); y = p; }
      }
      loops.push([[j, 1]].concat(fromB, fromA.reverse()));
    });
  }
  let primed = false;
  const blownFlags = () => stop.map((v) => !v);
  function resistances() {
    for (const b of br) {
      if (!b.seg) continue;
      const s = b.seg, k = s.kind === "shaft" ? C.kShaft : C.kRoad, P = per(s);
      let R = 0;
      // (every obstacle in the airway, the machines too: in the blast they are a drag sink, not a step in the flow area, Ruling
      // 28, but to the steady ventilation they are the same resistance as before)
      for (const i of s.cells) { const A = s.A0 * (1 - (L.turbBlockage ? L.turbBlockage(i) : L.blockage(i))); R += (k * P * s.dx) / (A * A * A); }
      if (s.kind === "cut") { const n = cuts.indexOf(s); if (stop[n]) R += C.rStop; }
      b.R = R;
    }
  }
  let fanN = 1, Qb = 0, iters = 0, resid = 0, converged = true;
  // solve the steady flows for the switches: Hardy Cross (Newton on each loop in turn), warm-started from the last answer
  function solve(SW) {
    fanN = SW && SW.fan !== undefined ? Math.max(0, +SW.fan) : 1;
    resistances(); buildLoops();
    if (!primed && fanN > 0) { for (const lp of loops) for (const [j, s] of lp) Q[j] += s; primed = true; } // a small flow round every loop to start (continuity holds for any loop flows)
    const p0 = fanN * fanN * C.fanP0;
    // nothing drives the air (no natural ventilation is modelled): it stands still
    if (p0 === 0) { Q.fill(0); primed = false; iters = 0; }
    else for (iters = 0; iters < 400; iters++) {
      let worst = 0;
      for (const lp of loops) {
        let F = 0, dF = 0;
        for (const [j, s] of lp) {
          const b = br[j], Qj = Q[j], a = b.fan ? C.fanA : 0;
          F += s * ((b.R + a) * Qj * Math.abs(Qj) - (b.fan ? p0 : 0));
          dF += 2 * (b.R + a) * Math.max(Math.abs(Qj), 0.01);
        }
        const d = -F / dF;
        for (const [j, s] of lp) Q[j] += s * d;
        worst = Math.max(worst, Math.abs(d));
      }
      if (worst < 1e-9) break;
    }
    // how well the loops balance: the largest pressure left over round any loop (Pa), and whether that is converged
    resid = 0;
    for (const lp of loops) { let F = 0; for (const [j, s] of lp) { const b = br[j], Qj = Q[j]; F += s * ((b.R + (b.fan ? C.fanA : 0)) * Qj * Math.abs(Qj) - (b.fan ? p0 : 0)); } resid = Math.max(resid, Math.abs(F)); }
    converged = resid < 1e-6;
    // the flows into the cells (along each segment, a to b), and the brattice's exchange with the heading
    for (const b of br) if (b.seg) for (const i of b.seg.cells) q[i] = Q[br.indexOf(b)];
    const reach = Math.max(0, qSeg(intakeLast)); // air arriving at the last junction along the intake
    Qb = reach * (SW && SW.brattice === false ? C.fbDown : C.fb);
    headingFlows();
    return V;
  }
  const brOf = new Map(br.map((b, j) => [b.seg, j]));
  const qSeg = (s) => Q[brOf.get(s)];

  // the heading: air comes out of the brattice over the last cells and flows back outbye to the junction. qf[k] is the
  // outbye flow through interface k (k = 0 at the junction, k = n at the face, where it is 0)
  const nH = heading.n, qf = new Float64Array(nH + 1), nDel = Math.min(nH, Math.max(1, Math.round(C.bratticeEnd / heading.dx)));
  function headingFlows() {
    qf[nH] = 0;
    for (let k = nH - 1; k >= 0; k--) qf[k] = qf[k + 1] + (k >= nH - nDel ? Qb / nDel : 0);
    for (let k = 0; k < nH; k++) q[heading.cells[k]] = -qf[k];
  }

  // ---- the gas ----
  let cB = 0; // the methane in the air the brattice carries
  // the way out from the heading's junction: the last cut-through, the return from its inbye end to the fan shaft, the fan shaft
  const qx = new Float64Array(segs.length), ROUTE = [], onRoute = new Uint8Array(segs.length);
  { let at = iEnd; const take = (s) => { ROUTE.push([s, s.a === at ? 1 : -1]); at = s.a === at ? s.b : s.a; };
    take(cuts[cuts.length - 1]);
    for (const r of segs.filter((s) => s.kind === "return").sort((x, y) => segs[y.id].p1[0] - segs[x.id].p1[0])) take(r);
    take(segs.find((s) => s.kind === "shaft" && s.b === collarF));
    for (const [s] of ROUTE) onRoute[s.id] = 1; }
  const inHeading = new Uint8Array(NC); for (const i of heading.cells) inHeading[i] = 1;
  const NN = nodes.length, num = new Float64Array(NN), den = new Float64Array(NN), cN = new Float64Array(NN);
  const Gend = (s) => (C.D * s.A0) / (s.dx / 2), Gin = (s) => (C.D * s.A0) / s.dx;
  const bal = { emitted: 0, out: 0, displaced: 0, m0: 0 };
  const COLLARS = [collarW, collarF].map((n) => [n, segs.find((s) => s.kind === "shaft" && s.b === n)]);
  const mass = () => { let m = 0; for (let i = 0; i < NC; i++) m += ch4[i] * vol[i]; return m; };
  // the longest stable substep: no cell may lose more than it holds
  // (extra: the face's gas, which flows out of the heading and on along its route to the fan shaft on top of the air)
  function dtMax(extra) {
    const e = extra || 0;
    let h = Infinity;
    for (const s of segs) {
      const ge = Gend(s), gi = Gin(s), n = s.n;
      for (let k = 0; k < n; k++) {
        const i = s.cells[k], qq = (s === heading ? qf[k] : Math.abs(q[i])) + (s === heading || onRoute[s.id] ? e : 0);
        const g = (k === 0 ? ge : gi) + (k === n - 1 ? (s === heading ? 0 : ge) : gi);
        h = Math.min(h, vol[i] / (qq + g));
      }
    }
    return 0.9 * h;
  }
  function substep(h, emit) {
    // the heading: the gas coming off the face is a flow of its own (pure methane), so it pushes the heading's air outbye
    // with it rather than piling up in a fixed volume
    if (emit) { qf[nH] = 0; for (let k = nH - 1; k >= 0; k--) qf[k] = qf[k + 1] + (k >= nH - nDel ? Qb / nDel : 0) + emit[heading.cells[k]]; }
    // and that flow goes on the way the air goes, across the last cut-through, out along the return and up the fan shaft
    // (the same way with the fan stopped: it is gas pushing its own way out), so every junction keeps its volumes
    qx.fill(0);
    if (emit) { const e = qf[0] - Qb; for (const [s, sg] of ROUTE) qx[s.id] = sg * e; }
    num.fill(0); den.fill(0);
    // the junctions: what flows in, mixed, is what flows out; the mixing at the cells' ends counts as flowing in and out
    for (const s of segs) {
      const c0 = s.cells[0], c1 = s.cells[s.n - 1], ge = Gend(s);
      if (s === heading) { num[s.a] += qf[0] * ch4[c0] + ge * ch4[c0]; den[s.a] += ge + Qb; continue; }
      const qq = q[c0] + qx[s.id];
      if (qq < 0) num[s.a] += -qq * ch4[c0]; else den[s.a] += qq;
      if (qq > 0) num[s.b] += qq * ch4[c1]; else den[s.b] += -qq;
      num[s.a] += ge * ch4[c0]; den[s.a] += ge; num[s.b] += ge * ch4[c1]; den[s.b] += ge;
    }
    // the collars: air out to the sky (or in from it, clean), and mixing with the clean air above
    for (const [n, s] of COLLARS) den[n] += Math.max(0, q[s.cells[s.n - 1]] + qx[s.id]) + Gend(s);
    // the brattice takes its air off the intake side, before the face's air comes back into the junction (no recirculation):
    // its share at the arriving intake air's methane, and the rest of the junction mixes as usual
    const inC = intakeLast.cells[intakeLast.n - 1], arriving = q[inC] > 0;
    cB = arriving ? ch4[inC] : 0;
    if (arriving && Qb > 0) { num[iEnd] -= Qb * cB; den[iEnd] -= Qb; }
    for (let n = 0; n < NN; n++) cN[n] = den[n] > 0 ? num[n] / den[n] : 0;
    if (!arriving) cB = cN[iEnd];
    for (const [n, s] of COLLARS) bal.out += h * cN[n] * (Math.max(0, q[s.cells[s.n - 1]] + qx[s.id]) + Gend(s));
    // the cells: flux through each interface (positive a to b), upwind plus mixing
    for (const s of segs) {
      const n = s.n, cs = s.cells, ge = Gend(s), gi = Gin(s), ca = cN[s.a], cb = cN[s.b];
      if (s === heading) {
        let Fl = -qf[0] * ch4[cs[0]] + ge * (ca - ch4[cs[0]]);
        for (let k = 0; k < n; k++) {
          const i = cs[k], Fr = k === n - 1 ? 0 : -qf[k + 1] * ch4[cs[k + 1]] + gi * (ch4[i] - ch4[cs[k + 1]]);
          const src = (k >= n - nDel ? (Qb / nDel) * cB : 0) + (emit ? emit[i] : 0);
          ch4[i] = (ch4[i] * vol[i] + h * (Fl - Fr + src)) / vol[i];
          Fl = Fr;
        }
        continue;
      }
      const qq = q[cs[0]] + qx[s.id];
      let Fl = (qq > 0 ? qq * ca : qq * ch4[cs[0]]) + ge * (ca - ch4[cs[0]]);
      for (let k = 0; k < n; k++) {
        const i = cs[k];
        const Fr = k === n - 1 ? (qq > 0 ? qq * ch4[i] : qq * cb) + ge * (ch4[i] - cb) : (qq > 0 ? qq * ch4[i] : qq * ch4[cs[k + 1]]) + gi * (ch4[i] - ch4[cs[k + 1]]);
        ch4[i] = (ch4[i] * vol[i] + h * (Fl - Fr)) / vol[i];
        Fl = Fr;
      }
    }
    // the other sources (the ribs, the belt): new gas displaces the same volume of the cell's mixture, which carries its share
    // of methane off with it (counted out as "displaced"; a sliver, as these cells stay lean), so the net gain is emit (1 - c)
    // and a cell can fill towards pure methane but never past it. The heading's sources are in its flow, above.
    if (emit) for (const i of heading.cells) bal.emitted += h * emit[i];
    if (emit) for (let i = 0; i < NC; i++) if (emit[i] && !inHeading[i]) {
      const add = h * emit[i], k = Math.min(1, add / vol[i]), c = ch4[i];
      ch4[i] = c + k * (1 - c);
      bal.emitted += add; bal.displaced += add - k * (1 - c) * vol[i];
    }
  }
  let hMax = 1, hE = 0;
  function step(dt, SW, emit) {
    // the face's gas flow, rounded up to the next 0.05 m3/s, sizes the substep along with the air
    let e = 0; if (emit) for (const i of heading.cells) e += emit[i];
    const eR = Math.ceil(e / 0.05) * 0.05;
    if (SW && (SW.fan !== fanN || SW.brattice !== lastBrattice)) { lastBrattice = SW.brattice; solve(SW); hE = eR; hMax = dtMax(hE); }
    else if (eR !== hE) { hE = eR; hMax = dtMax(hE); }
    const n = Math.max(1, Math.ceil(dt / hMax)), h = dt / n;
    for (let k = 0; k < n; k++) substep(h, emit);
    return n;
  }
  let lastBrattice = true;
  // a later stage blows a stopping out (by its number 1 to 4, "cut2", or a breakable with n): it becomes an open cut-through
  function blowStopping(id) {
    const n = typeof id === "number" ? id : typeof id === "string" ? parseInt(id.replace(/[^0-9]/g, ""), 10) : id && id.n;
    if (!(n >= 1 && n <= stop.length) || !stop[n - 1]) return false;
    stop[n - 1] = false; resolve(); return true;
  }
  let lastSW = null;
  const resolve = () => { solve(lastSW); hMax = dtMax(hE); };
  function reset() { ch4.fill(0); for (let k = 0; k < stop.length; k++) stop[k] = k < stop.length - 1; bal.emitted = 0; bal.out = 0; bal.displaced = 0; bal.m0 = 0; resolve(); }
  const V = {
    q, ch4, vol, Q, br, get loops() { return loops; }, cuts, heading, nDel,
    solve(SW) { lastSW = SW || null; lastBrattice = SW ? SW.brattice : true; solve(SW); hMax = dtMax(hE); return V; },
    // re-solve the flows (the machines have moved, so the blockage has changed); the switches are the last ones solved for
    refresh: resolve,
    step(dt, SW, emit) { if (SW) lastSW = SW; return step(dt, SW, emit); },
    blowStopping, reset, mass, bal,
    get Qb() { return Qb; }, get iters() { return iters; }, get resid() { return resid; }, get converged() { return converged; }, get hMax() { return hMax; },
    qSeg, stopped: () => stop.slice(), blown: blownFlags,
    // the flow through the fan, and the air reaching the last junction
    get Qfan() { return Q[br.length - 1]; }, get Qface() { return Math.max(0, qSeg(intakeLast)); },
    // is the methane at a cell in the flammable range?
    inRange: (i) => ch4[i] >= C.LEL && ch4[i] <= C.UEL,
    cN,
  };
  V.solve(null);
  return V;
}
