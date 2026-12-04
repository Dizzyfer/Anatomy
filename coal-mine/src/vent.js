// Ventilation: where the air goes. Steady 1D airflow through the roadway network by Hardy Cross.
// Sign convention: V.solve(sw) returns q, a Float32Array per segment in m3/s; positive = flow in the segment's a->b
// direction (so up the fan shaft is positive, down the winding shaft negative, along the return towards the shafts negative).
// Every number marked "ours" is chosen for this figure, not taken from a site.
// Dead ends: the face stubs and the roadway pieces beyond the x=390 junction carry no net 1D flow (q = 0 there), so the
// brattice is modelled as an exchange flow. V.exchange (recomputed by every solve) is a list of
// { face: "miner"|"drill", cells, from, to, q }: cells are the dead-end cells ordered from the x=390 junction to the face;
// q (m3/s) is the air ducted along the brattice from node "from" to the face end, mixing at the face and returning along
// the same cells to node "to". Miner: from the intake x=390 junction, to the return x=390 junction (it leaves into the open
// cut-through). Drill: from and to are both the return x=390 junction (the return heading is a dead end fed from its own
// junction). Task 5 should advect gas along cells with this q out and back, not use q per segment there.
// q = max(floor, fraction x air through the x=390 cut-through) with brattice up, = floor (diffusion only) with it down.
// The fraction is ours and applies to each face, so both together take 60% of the cut-through air; the drill value is a
// simple choice for this figure, not a design figure. V.faceQ = { miner, drill } repeats the two q values.
// V.iters and V.resid (largest last loop correction, m3/s) report the Hardy Cross convergence.
// Natural ventilation (buoyancy from rock and air temperature) is ignored, so with the fan off every flow is zero.
function makeVent(NET, p) {
  var o = p || {};
  var segs = NET.segs, nodes = NET.nodes;
  var P = {
    k: o.k || 0.012,          // Atkinson friction factor, N s2/m4: typical for a bolted coal roadway (ours)
    rStop: o.rStop || 3.0,    // extra resistance of a stopped cut-through, N s2/m8 (ours): each stopping leaks a few m3/s
    p0: o.p0 || 300,          // fan shut-off pressure at full speed, Pa (ours)
    qMax: o.qMax || 70,       // fan free-delivery flow at full speed, m3/s (ours): a small development section moves tens of m3/s
    frac: o.frac || 0.3,      // brattice up: share of the air arriving at the x=390 junction sent to a face (ours)
    diff: o.diff || 0.2,      // brattice down: diffusion-only exchange with a dead-end face, m3/s (ours)
    lin: 1e-3                 // tiny linear term so a loop at rest still has a finite slope
  };
  var V = { P: P, q: new Float32Array(segs.length), faceQ: { miner: 0, drill: 0 } };

  // Merge the two collars into one atmosphere node, then prune dead ends (face stubs and the roadway pieces beyond
  // the last cut-through): they carry no net 1D flow because the brattice exchange is modelled separately below.
  var rep = {}, i, j;
  nodes.forEach(function (n) { rep[n.id] = n.kind === "collar" ? -1 : n.id; });
  var live = segs.map(function (s) { return s.kind !== "face"; });
  for (var again = true; again; ) {
    again = false;
    var deg = {};
    segs.forEach(function (s) { if (live[s.id]) { deg[rep[s.a]] = (deg[rep[s.a]] || 0) + 1; deg[rep[s.b]] = (deg[rep[s.b]] || 0) + 1; } });
    segs.forEach(function (s) {
      if (live[s.id] && (deg[rep[s.a]] < 2 || deg[rep[s.b]] < 2)) { live[s.id] = false; again = true; }
    });
  }
  var E = segs.filter(function (s) { return live[s.id]; });

  // Edge resistance R = k L perim / area^3 (Atkinson), plus the stopping leakage for the stopped cut-throughs.
  var R = {};
  E.forEach(function (s) { R[s.id] = P.k * s.len * s.perim / (s.area * s.area * s.area) + (s.stopping ? P.rStop : 0); });
  var fanSeg = E.filter(function (s) { return s.kind === "shaftF"; })[0];

  // Independent loops: breadth-first spanning tree, one loop per non-tree edge (tree path between its ends).
  var adj = {};
  E.forEach(function (s) { [rep[s.a], rep[s.b]].forEach(function (n) { (adj[n] = adj[n] || []).push(s); }); });
  var root = rep[E[0].a], par = {}, depth = {}, tree = {}, queue = [root];
  par[root] = null; depth[root] = 0;
  while (queue.length) {
    var u = queue.shift();
    adj[u].forEach(function (s) {
      var w = rep[s.a] === u ? rep[s.b] : rep[s.a];
      if (!(w in depth)) { depth[w] = depth[u] + 1; par[w] = { seg: s, from: u }; tree[s.id] = true; queue.push(w); }
    });
  }
  // a loop is a list of [segment, +1/-1]: +1 when the loop runs a->b through it
  var loops = [];
  E.forEach(function (s) {
    if (tree[s.id]) return;
    var x = rep[s.b], y = rep[s.a], up = [], dn = [];   // loop: s a->b, then tree path from b back to a
    while (x !== y) {
      if (depth[x] >= depth[y]) { var e = par[x]; up.push([e.seg, rep[e.seg.b] === x ? -1 : 1]); x = e.from; }
      else { var f = par[y]; dn.push([f.seg, rep[f.seg.b] === y ? 1 : -1]); y = f.from; }
    }
    loops.push([[s, 1]].concat(up, dn.reverse()));
  });

  // Pressure rise needed to push q through a segment (Pa); the fan segment has the fan curve subtracted:
  // p_fan = s^2 p0 (1 - (Q / (s Qmax))^2) = s^2 p0 - p0 Q^2 / Qmax^2 for a fan at speed fraction s.
  function drop(s, q, fan) {
    var d = R[s.id] * q * Math.abs(q) + P.lin * q;
    if (s === fanSeg) d -= fan * fan * P.p0 - P.p0 * q * Math.abs(q) / (P.qMax * P.qMax);
    return d;
  }
  function slope(s, q) { return 2 * R[s.id] * Math.abs(q) + P.lin + (s === fanSeg ? 2 * P.p0 * Math.abs(q) / (P.qMax * P.qMax) : 0); }

  // dead-end cells beyond a junction node, from the junction outward (non-live segments only)
  function deadCells(node) {
    var cells = [], more = true;
    while (more) {
      more = false;
      for (var m = 0; m < segs.length; m++) {
        var s = segs[m];
        if (!live[s.id] && s.a === node) {
          for (var c = s.c0; c <= s.c1; c++) cells.push(c);
          node = s.b; more = true; break;
        }
      }
    }
    return cells;
  }
  var cutX = E.filter(function (s) { return s.kind === "xcut"; }).sort(function (a, b) { return nodes[b.a].p[0] - nodes[a.a].p[0]; })[0];
  V.exchange = [
    { face: "miner", cells: deadCells(cutX.a), from: cutX.a, to: cutX.b, q: 0 },
    { face: "drill", cells: deadCells(cutX.b), from: cutX.b, to: cutX.b, q: 0 }
  ];
  V.iters = 0; V.resid = 0;

  V.solve = function (sw) {
    var fan = Math.max(0, Math.min(1, sw.fan)), q = {}, it, L, k, dq, worst;
    E.forEach(function (s) { q[s.id] = 0; });
    for (it = 0; it < 300; it++) {
      worst = 0;
      for (L = 0; L < loops.length; L++) {          // Hardy Cross: correct each loop by -sum(drop) / sum(slope)
        var num = 0, den = 0, lp = loops[L];
        for (k = 0; k < lp.length; k++) { num += lp[k][1] * drop(lp[k][0], q[lp[k][0].id], fan); den += slope(lp[k][0], q[lp[k][0].id]); }
        dq = Math.max(-10, Math.min(10, -num / den));  // clamp the early steps
        for (k = 0; k < lp.length; k++) q[lp[k][0].id] += lp[k][1] * dq;
        worst = Math.max(worst, Math.abs(dq));
      }
      if (worst < 1e-5) break;
    }
    var out = V.q = new Float32Array(segs.length);
    E.forEach(function (s) { out[s.id] = fan > 0 ? q[s.id] : 0; });
    // Brattice exchange, see the header. The open cut-through is the live cut-through furthest from the shafts.
    var cut = E.filter(function (s) { return s.kind === "xcut"; }).sort(function (a, b) { return nodes[b.a].p[0] - nodes[a.a].p[0]; })[0];
    var air = Math.abs(out[cut.id]);
    var fq = sw.brattice ? Math.max(P.diff, P.frac * air) : P.diff;
    if (!(fan > 0)) fq = 0;
    V.exchange[0].q = V.exchange[1].q = fq;
    V.exchange[0].from = cut.a; V.exchange[0].to = cut.b; V.exchange[1].from = cut.b; V.exchange[1].to = cut.b;
    V.faceQ = { miner: fq, drill: fq };
    V.iters = it; V.resid = worst;
    return out;
  };
  return V;
}
