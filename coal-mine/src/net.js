// Coal mine roadway network: 1D cells along roadways, cut-throughs, face stubs and two shafts.
// Frame: x along the roadways (0 at the shafts, L at the faces), intake y = 0, return y = W, z up.
function buildNet(opts) {
  var o = opts || {};
  var dx = o.dx || 2;
  var L = o.L || 400;            // roadway length, shafts to last cut-through end
  var stub = o.stub || 10;       // face stub beyond x = L
  var W = o.W || 40;             // intake-to-return spacing
  var H = o.H || 200;            // shaft depth
  var cuts = o.cuts || [100, 200, 300, 390];
  var stopX = o.stopX || [100, 200, 300];   // cut-throughs closed by stoppings
  var area = 5.2 * 3.3, perim = 2 * (5.2 + 3.3);
  var sArea = Math.PI * 9, sPerim = Math.PI * 6;   // 6 m diameter shaft

  var segs = [], nodes = [], key = {};
  function node(k, kind, x, y, z) {
    if (!(k in key)) { key[k] = nodes.length; nodes.push({ id: nodes.length, kind: kind, segs: [], p: [x, y, z] }); }
    return key[k];
  }
  function seg(kind, na, nb, ar, pm, stopping) {
    var A = nodes[na].p, B = nodes[nb].p;
    var len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    var s = { id: segs.length, kind: kind, a: na, b: nb, len: len, area: ar, perim: pm, c0: 0, c1: 0, stopping: !!stopping };
    segs.push(s); nodes[na].segs.push(s.id); nodes[nb].segs.push(s.id);
  }
  function jn(x, y) { return node(x + "," + y + ",0", "junction", x, y, 0); }

  var xs = [0].concat(cuts, [L]).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (p, q) { return p - q; });
  [["intake", 0], ["return", W]].forEach(function (r) {
    for (var i = 0; i + 1 < xs.length; i++) seg(r[0], jn(xs[i], r[1]), jn(xs[i + 1], r[1]), area, perim, false);
    seg("face", jn(L, r[1]), node("face" + r[1], "face", L + stub, r[1], 0), area, perim, false);
  });
  cuts.forEach(function (x) { seg("xcut", jn(x, 0), jn(x, W), area, perim, stopX.indexOf(x) >= 0); });
  seg("shaftW", node("cw", "collar", 0, 0, H), jn(0, 0), sArea, sPerim, false);
  seg("shaftF", node("cf", "collar", 0, W, H), jn(0, W), sArea, sPerim, false);
  // shafts run pit bottom (z = 0) to collar (z = H): flip so a is the pit bottom
  segs.forEach(function (s) {
    if (s.kind === "shaftW" || s.kind === "shaftF") { var t = s.a; s.a = s.b; s.b = t; }
  });

  var n = 0;
  segs.forEach(function (s) { s.c0 = n; n += Math.max(1, Math.round(s.len / dx)); s.c1 = n - 1; });
  var cell = new Int16Array(n), sc = new Float32Array(n);
  segs.forEach(function (s) {
    var m = s.c1 - s.c0 + 1;
    for (var i = s.c0; i <= s.c1; i++) { cell[i] = s.id; sc[i] = (i - s.c0 + 0.5) * s.len / m; }
  });
  function pos(i) {
    var s = segs[cell[i]], A = nodes[s.a].p, B = nodes[s.b].p, f = sc[i] / s.len;
    return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f];
  }
  function cellAt(id, s) {
    var g = segs[id], m = g.c1 - g.c0 + 1, k = Math.floor(s / (g.len / m));
    return g.c0 + Math.max(0, Math.min(m - 1, k));
  }
  return { dx: dx, n: n, segs: segs, nodes: nodes, seg: cell, s: sc, pos: pos, cellAt: cellAt };
}
