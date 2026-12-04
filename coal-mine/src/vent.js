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
// junction). stepGas (below) carries the gas through the dead ends with this q, not with q per segment.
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
  // ===================== methane: made in the coal, carried by the air =====================
  // V.ch4 is the methane volume fraction in each cell (Float32Array). V.stepGas(dt, emit) moves it on by dt seconds:
  // emit = [{ cell, m3s }] (m3 of methane per second, from the shift: ops.js), plus a small make from every metre of coal rib
  // (ours) and any pocket still blowing (V.pocket). Transport is upwind along each segment with the air (V.q, from the last
  // solve), perfect mixing at junctions, the brattice exchange through the dead ends (V.exchange: the air enters at the face
  // end and flows back along the dead-end cells to node "to"; where "to" differs from "from" that air is taken out of the
  // cut-through it bypasses, so every junction still balances), and a small diffusion along the roadways (ours). dt is cut into
  // equal substeps so that no cell passes more than 0.85 of its volume in one (V.cfl reports the largest share).
  // Collars are the open air: air coming down is fresh, and methane carried up a shaft leaves the mine (V.lost). V.made counts
  // every m3 put in, so V.made = V.lost + V.total() up to rounding. A cell never goes past 100%: methane that would is pushed on
  // into the next cell towards the shafts (gas displacing air), and out of the mine past the collar.
  P.D = "D" in o ? o.D : 0.05;          // m2/s diffusion along a roadway: small, so a dead end with no air through it fills (ours)
  P.rib = "rib" in o ? o.rib : 2e-5;    // m3/s of methane per metre of coal roadway, from the ribs (ours)
  P.pocketRate = o.pocketRate || 4;     // m3/s a pocket blows out at, until it is spent (ours)
  P.courant = 0.85;                     // the largest share of a cell's volume moved in one substep
  P.hMax = 5;                           // s, the longest substep
  var n = NET.n, vol = new Float64Array(n), rib = new Float64Array(n), gD = new Float64Array(n);
  segs.forEach(function (s) {
    var m = s.c1 - s.c0 + 1, dxs = s.len / m, coal = s.kind !== "shaftW" && s.kind !== "shaftF";
    for (var c = s.c0; c <= s.c1; c++) { vol[c] = s.area * dxs; rib[c] = coal ? P.rib * dxs : 0; gD[c] = P.D * s.area / dxs; }
  });
  // the cells either side of each node: the end cell of every segment that meets it
  var ends = nodes.map(function (nd) {
    return nd.segs.map(function (id) { var s = segs[id]; return s.a === nd.id ? s.c0 : s.c1; });
  });
  // where methane is pushed when a cell is full: the neighbour one step nearer a collar (-1: out of the mine)
  var nb = [];
  for (i = 0; i < n; i++) nb.push([]);
  segs.forEach(function (s) { for (var c = s.c0; c < s.c1; c++) { nb[c].push(c + 1); nb[c + 1].push(c); } });
  ends.forEach(function (e) { for (var p = 0; p < e.length; p++) for (var r = 0; r < e.length; r++) if (p !== r) nb[e[p]].push(e[r]); });
  var dist = new Int32Array(n).fill(-1), spill = new Int32Array(n).fill(-1), bfs = [];
  nodes.forEach(function (nd, id) { if (nd.kind === "collar") ends[id].forEach(function (c) { dist[c] = 0; bfs.push(c); }); });
  for (var h0 = 0; h0 < bfs.length; h0++) {
    var cc = bfs[h0];
    nb[cc].forEach(function (w) { if (dist[w] < 0) { dist[w] = dist[cc] + 1; spill[w] = cc; bfs.push(w); } });
  }
  var pocketCell = V.exchange[0].cells[V.exchange[0].cells.length - 1];

  V.ch4 = new Float32Array(n);
  V.made = 0; V.lost = 0; V.pend = 0; V.cfl = 0;
  var Qt = new Float64Array(segs.length), vin = new Float64Array(nodes.length), min = new Float64Array(nodes.length),
    cn = new Float64Array(nodes.length), nc = new Float64Array(n), dd = new Float64Array(n);

  V.total = function () { var t = 0; for (var c = 0; c < n; c++) t += V.ch4[c] * vol[c]; return t; };
  V.pocket = function (m3) { if (m3 > 0) V.pend += m3; };
  V.resetGas = function () { V.ch4.fill(0); V.made = 0; V.lost = 0; V.pend = 0; };
  V.vol = vol;

  // put m3 of methane into cell c of nc, pushing what will not fit on towards the shafts
  function add(c, m3) {
    V.made += m3;
    while (m3 > 0) {
      var room = Math.max(0, (1 - nc[c]) * vol[c]);
      if (m3 <= room) { nc[c] += m3 / vol[c]; return; }
      nc[c] = 1; m3 -= room; c = spill[c];
      if (c < 0) { V.lost += m3; return; }
    }
  }

  V.stepGas = function (dt, emit) {
    if (!(dt > 0)) return;
    var c = V.ch4, ex = V.exchange, k, s, e, j, Q;
    // the air the gas rides on: the solved flows, less the exchange air where it bypasses a cut-through
    for (k = 0; k < segs.length; k++) Qt[k] = V.q[k];
    for (e = 0; e < ex.length; e++) {
      if (ex[e].from === ex[e].to || !(ex[e].q > 0)) continue;
      for (k = 0; k < E.length; k++) {
        s = E[k];
        if (s.a === ex[e].from && s.b === ex[e].to) { Qt[s.id] -= ex[e].q; break; }
        if (s.b === ex[e].from && s.a === ex[e].to) { Qt[s.id] += ex[e].q; break; }
      }
    }
    // substeps: the fastest cell moves no more than P.courant of its volume per substep
    var rate = 0;
    for (k = 0; k < segs.length; k++) { s = segs[k]; if (Qt[k]) rate = Math.max(rate, Math.abs(Qt[k]) / vol[s.c0]); }
    for (e = 0; e < ex.length; e++) for (j = 0; j < ex[e].cells.length; j++) rate = Math.max(rate, ex[e].q / vol[ex[e].cells[j]]);
    var m = Math.max(1, Math.ceil(dt * rate / P.courant - 1e-9), Math.ceil(dt / P.hMax - 1e-9)), h = dt / m;
    V.cfl = h * rate;
    for (var it = 0; it < m; it++) {
      // junctions: mix everything flowing in
      vin.fill(0); min.fill(0);
      for (k = 0; k < segs.length; k++) {
        Q = Qt[k]; s = segs[k];
        if (Q > 0) { vin[s.b] += Q; min[s.b] += Q * c[s.c1]; } else if (Q < 0) { vin[s.a] -= Q; min[s.a] -= Q * c[s.c0]; }
      }
      for (e = 0; e < ex.length; e++) if (ex[e].q > 0) { vin[ex[e].to] += ex[e].q; min[ex[e].to] += ex[e].q * c[ex[e].cells[0]]; }
      for (k = 0; k < nodes.length; k++) {
        if (nodes[k].kind === "collar") { V.lost += min[k] * h; cn[k] = 0; }
        else cn[k] = vin[k] > 1e-12 ? min[k] / vin[k] : 0;
      }
      // upwind along every segment, and through the dead ends with the brattice air
      for (k = 0; k < n; k++) nc[k] = c[k];
      for (k = 0; k < segs.length; k++) {
        Q = Qt[k]; s = segs[k];
        var up, f;
        if (Q > 0) { up = cn[s.a]; for (j = s.c0; j <= s.c1; j++) { f = h * Q / vol[j]; nc[j] += f * (up - c[j]); up = c[j]; } }
        else if (Q < 0) { up = cn[s.b]; for (j = s.c1; j >= s.c0; j--) { f = -h * Q / vol[j]; nc[j] += f * (up - c[j]); up = c[j]; } }
      }
      for (e = 0; e < ex.length; e++) {
        var q = ex[e].q, cl = ex[e].cells;
        if (!(q > 0)) continue;
        up = cn[ex[e].from];
        for (j = cl.length - 1; j >= 0; j--) { nc[cl[j]] += h * q / vol[cl[j]] * (up - c[cl[j]]); up = c[cl[j]]; }
      }
      // what the coal gives off: the shift's emissions, the ribs, a pocket
      if (emit) for (k = 0; k < emit.length; k++) add(emit[k].cell, emit[k].m3s * h);
      for (k = 0; k < n; k++) if (rib[k] > 0) add(k, rib[k] * h);
      if (V.pend > 0) { var r = Math.min(V.pend, P.pocketRate * h); V.pend -= r; if (V.pend < 1e-9) V.pend = 0; add(pocketCell, r); }
      // diffusion: between neighbours along a segment, and through each junction (each end cell with the junction's mean)
      dd.fill(0);
      for (k = 0; k < segs.length; k++) {
        s = segs[k];
        for (j = s.c0; j < s.c1; j++) { f = gD[j] * (nc[j] - nc[j + 1]) * h; dd[j] -= f; dd[j + 1] += f; }
      }
      for (k = 0; k < nodes.length; k++) {
        var en = ends[k];
        if (en.length < 2 || nodes[k].kind === "collar") continue;
        var gs = 0, gc = 0;
        for (j = 0; j < en.length; j++) { gs += 2 * gD[en[j]]; gc += 2 * gD[en[j]] * nc[en[j]]; }
        var mean = gc / gs;
        for (j = 0; j < en.length; j++) dd[en[j]] += 2 * gD[en[j]] * (mean - nc[en[j]]) * h;
      }
      for (k = 0; k < n; k++) c[k] = nc[k] + dd[k] / vol[k];
    }
  };
  return V;
}
