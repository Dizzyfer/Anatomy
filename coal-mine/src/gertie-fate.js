// Gertie in the explosion: what the wind up the winding shaft does to a 680 kg cow standing at its bottom, from the
// solver's own numbers. Nothing here is tuned towards any outcome.
//
// She is a particle on the shaft's axis (z up from the pit bottom floor, 0, to the collar, depth). Each step the air at
// her height is the solver's cell there (blast.js: B.u, positive up the shaft; B.rho; B.flame), and she feels drag and
// gravity only: m dv/dt = 0.5 rho CdA (u - v) |u - v| - m g. The floor holds her up (she cannot go below z = 0 and
// stands still there until the drag beats her weight). Values: m 680 kg (a mature Holstein, as in every figure she is
// in); CdA 1.6 m2 (ours: a blocky cow tumbling, about 1.5 m2 at Cd about 1.05); g 9.81 m/s2. She hovers where
// 0.5 rho CdA u^2 = m g: about 83 m/s of air at 1.2 kg/m3, 72 m/s at 1.6 kg/m3.
//
// Her fate (gertieFate), decided from when the pressure front first reaches pit bottom (the page takes the copy when it
// lights, and the copy runs on to that moment first, o.wait): a copy of the solver (B.clone(), never the live B) runs on
// ahead with her in it, nothing drawn, until one of these happens:
// - she clears the collar with no flame ever in the cell she is in: "fly";
// - the flame reaches the cell she is in first (in the shaft, or at the pit bottom where she stands: the shaft's bottom
//   cell and the intake cells within GPIT_X of the shaft): "refuge" (she is in the refuge chamber before it arrives);
// - neither, by the time the flame is no longer coming (nothing burns, or B.reach has not grown for 2 s), she has been
//   resting on the floor for 2 s with the wind there under half what would lift her (or the 30 s cap):
//   "knocked". If the wind never lifts her 2 m she is knocked over where she stands; the result also says how high it
//   did take her (zMax), as a wind that lifts her part way up the shaft drops her back to the bottom (also "knocked").
// The rules are the brief's; the only numbers in them are hers, the shaft's and the stop rules' (GPIT_X, the quiet times
// and the cap, ours).
//
// API (plain script, as the other physics files):
// - hoverSpeed(rho, CdA?, m?) -> m/s of air that holds her up.
// - gertieStart() -> a state { z, v, t, zMax, out, tOut, vOut, caught, tCaught }; gertieStep(g, f, h, depth) moves it
//   on h seconds in the air f = { u, rho, burning } at her height (sets caught if f.burning, out once z >= depth).
// - rideShaft(field, depth?, o?) -> { out, tOut, vOut, zMax, caught, tCaught }: she rides field(z, t) -> { u, rho,
//   burning } from rest at the floor, 1 ms steps, until out, caught, or o.tMax (20 s).
// NET is optional wherever it is asked for: B.NET (the network B was made on) by default.
// - shaftField(B, NET) -> field(z) reading B's arrays as they are now (the winding shaft's cells, 2 m each).
// - pitArrived(B, NET) -> true once the gauge pressure at the shaft's bottom cell has passed GPIT_DP.
// - fateJob(B, NET, o?) -> J: J.run(budgetMs) steps a clone of B on, o.dt (0.01 s) at a time, for at most budgetMs of
//   real time, and returns true when J.fate is known ("fly", "refuge", "knocked"); J.info: { fate, zMax, tOut, vOut,
//   tCaught, t0, tEnd, tLift (when the wind first lifts her off the floor), ms (real time spent), steps }; J.track her ride in the clone, J.at(t) -> { z, v } on it at
//   sim time t. Only the clone moves.
//   o.wait: the clone may be taken before the pressure front has reached pit bottom (the page takes it when it lights). It
//   is stepped on until pitArrived(clone), and her ride starts there (t0, J.arrived true), with the same rules as a job
//   taken at the front. If the front never gets there (the clone's field goes quiet, or o.tWait, 60 s, passes first; ours)
//   the job ends with J.none true and no fate.
// - gertieFate(B, NET, o?) -> the fate string (a fateJob run to the end in one go).
// - flyStep(F, air, h): her flight in the open air over the collar, F = { p, v, open } (open: the canopy, 0 to 1) in
//   the air velocity air = [x, y, z] (m/s) at density 1.2: drag on her own CdA plus the canopy's, gravity. The canopy is
//   the one from Fig 37: 2.4 m across, Cd 0.8 on its area (GCANOPY), far too small for a cow.
var GFATE = { m: 680, CdA: 1.6, g: 9.81, depth: 200, climb: 2 };
var GCANOPY = { D: 2.4, Cd: 0.8, A: Math.PI * 1.2 * 1.2, open: 0.6 };      // open: seconds to open fully
var GPIT_X = 8, GPIT_DP = 2000;   // m: the intake cells by the shaft count as where she stands; Pa: the front has arrived (ours)

function hoverSpeed(rho, CdA, m) {
  var k = CdA || GFATE.CdA, mm = m || GFATE.m;
  return Math.sqrt(2 * mm * GFATE.g / (rho * k));
}

function gertieStart() { return { z: 0, v: 0, t: 0, zMax: 0, out: false, tOut: null, vOut: null, caught: false, tCaught: null }; }

// one step of her ride; semi-implicit in the drag (stable for any h she is given), the floor at z = 0
function gertieStep(g, f, h, depth) {
  if (g.out || g.caught) return g;
  if (f.burning) { g.caught = true; g.tCaught = g.t; return g; }
  var d = depth || GFATE.depth, rel = f.u - g.v, k = 0.5 * f.rho * GFATE.CdA * Math.abs(rel) / GFATE.m;
  // dv = (k rel - g) h with the drag taken at the new speed: v' = (v + h (k u - g)) / (1 + h k)
  var v = (g.v + h * (k * f.u - GFATE.g)) / (1 + h * k);
  if (g.z <= 0 && v < 0) v = 0;
  g.z += v * h; g.v = v; g.t += h;
  if (g.z <= 0) { g.z = 0; if (g.v < 0) g.v = 0; }
  if (g.z > g.zMax) g.zMax = g.z;
  if (g.z >= d) { g.out = true; g.tOut = g.t; g.vOut = g.v; }
  return g;
}

function rideShaft(field, depth, o) {
  var q = o || {}, d = depth || GFATE.depth, h = q.dt || 1e-3, tMax = q.tMax || 20, g = gertieStart();
  while (!g.out && !g.caught && g.t < tMax) gertieStep(g, field(g.z, g.t), h, d);
  return { out: g.out, tOut: g.tOut, vOut: g.vOut, zMax: g.zMax, caught: g.caught, tCaught: g.tCaught };
}

// the winding shaft's cells: c0 at the pit bottom (z 0 to 2 m) up to c1 at the collar
// the shaft's cells for a network, worked out once per network (a module-level cache, nothing stored on NET)
var gShaftCache = { net: null, s: null };
function gShaft(NET) {
  if (gShaftCache.net !== NET) { gShaftCache.net = NET; gShaftCache.s = gShaftOf(NET); }
  return gShaftCache.s;
}
function gShaftOf(NET) {
  var s = null, i;
  for (i = 0; i < NET.segs.length; i++) if (NET.segs[i].kind === "shaftW") s = NET.segs[i];
  var pit = [], a = NET.nodes[s.a].p;
  for (i = 0; i < NET.n; i++) {
    var sg = NET.segs[NET.seg[i]], p;
    if (sg.kind !== "intake") continue;
    p = NET.pos(i);
    if (Math.abs(p[0] - a[0]) <= GPIT_X && Math.abs(p[1] - a[1]) < 1e-6) pit.push(i);
  }
  return { c0: s.c0, c1: s.c1, m: s.c1 - s.c0 + 1, dz: s.len / (s.c1 - s.c0 + 1), depth: s.len, pit: pit };
}
function shaftField(B, NET) {
  NET = NET || B.NET;
  var S = gShaft(NET), f = { u: 0, rho: 1.2, burning: false };
  return function (z) {
    var k = Math.floor(z / S.dz), c, i, burn;
    if (k < 0) k = 0; if (k > S.m - 1) k = S.m - 1;
    c = S.c0 + k; burn = B.flame[c] === 1;
    // standing at the pit bottom (under the roadway's roof) she is also in the intake beside the shaft
    if (!burn && z < 3.3) for (i = 0; i < S.pit.length; i++) if (B.flame[S.pit[i]]) { burn = true; break; }
    f.u = B.u[c]; f.rho = B.rho[c]; f.burning = burn;
    return f;
  };
}
function pitArrived(B, NET) {
  NET = NET || B.NET;
  var S = gShaft(NET);
  return Math.abs(B.p[S.c0] - 101325) > GPIT_DP;
}

var gNowMs = function () { return typeof performance !== "undefined" ? performance.now() : Date.now(); };
function fateJob(B, NET, o) {
  NET = NET || B.NET;
  var q = o || {}, C = B.clone(), S = gShaft(NET), field = shaftField(C, NET);
  var dt = q.dt || 0.01, sub = q.sub || 0.002, tMax = q.tMax || 30, g = gertieStart(), quiet = 0, t0 = C.t, reach0 = C.reach, still = 0;
  var wait = !!q.wait, tWait = q.tWait || 60, tIgn = C.t;
  var J = { fate: null, done: false, none: false, arrived: !wait, g: g, C: C, info: { fate: null, zMax: 0, tOut: null, vOut: null, tCaught: null, t0: t0, tEnd: null, tLift: null, ms: 0, steps: 0 } };
  function finish(f) {
    J.fate = f; J.done = true;
    var I = J.info; I.fate = f; I.zMax = g.zMax; I.tOut = g.tOut === null ? null : t0 + g.tOut; I.vOut = g.vOut;
    I.tCaught = g.tCaught === null ? null : t0 + g.tCaught; I.tEnd = C.t;
  }
  // her ride in the clone, every step: [t, z, v, ...]; J.at(t) -> { z, v } there (the last one once past its end)
  J.track = [t0, 0, 0];
  J.at = function (t) {
    var T = J.track, i = 0, m = T.length / 3, f;
    if (t <= T[0]) return { z: T[1], v: T[2] };
    while (i + 1 < m && T[(i + 1) * 3] < t) i++;
    if (i + 1 >= m) return { z: T[i * 3 + 1], v: T[i * 3 + 2] };
    f = (t - T[i * 3]) / (T[(i + 1) * 3] - T[i * 3]);
    return { z: T[i * 3 + 1] + f * (T[(i + 1) * 3 + 1] - T[i * 3 + 1]), v: T[i * 3 + 2] + f * (T[(i + 1) * 3 + 2] - T[i * 3 + 2]) };
  };
  J.run = function (budget) {
    if (J.done) return true;
    var start = gNowMs(), lim = budget === undefined ? Infinity : budget, k, n, h, f, burning, c, hv;
    // taken before the front got to pit bottom: the clone runs on to it first, and her ride starts there
    while (!J.arrived) {
      if (pitArrived(C, NET)) { J.arrived = true; t0 = C.t; reach0 = C.reach; J.info.t0 = t0; J.track = [t0, 0, 0]; break; }
      if (!C.active || C.t - tIgn >= tWait) { J.done = true; J.none = true; J.info.tEnd = C.t; J.info.ms += gNowMs() - start; return true; }
      C.step(dt); J.info.steps++;
      if (gNowMs() - start >= lim) { J.info.ms += gNowMs() - start; return false; }
    }
    // she rests until the air moves her, so the first air she feels is the clone's state as it is now
    f = field(g.z);
    if (f.burning) { gertieStep(g, f, 0, S.depth); finish("refuge"); J.info.ms += gNowMs() - start; return true; }
    while (!J.done) {
      C.step(dt); J.info.steps++;
      n = Math.max(1, Math.round(dt / sub)); h = dt / n;
      for (k = 0; k < n && !g.out && !g.caught; k++) gertieStep(g, field(g.z), h, S.depth);
      J.track.push(C.t, g.z, g.v);
      if (J.info.tLift === null && g.z > 0) J.info.tLift = C.t;
      if (g.caught) { finish("refuge"); break; }
      if (g.out) { finish("fly"); break; }
      // the flame is no longer coming: nothing burns, or the furthest it has got (B.reach) has not grown for 2 s
      burning = false;
      for (c = 0; c < C.n; c++) if (C.flame[c]) { burning = true; break; }
      if (C.reach > reach0 + 0.5) { reach0 = C.reach; still = 0; } else still += dt;
      f = field(g.z); hv = hoverSpeed(f.rho);
      if ((!burning || still >= 2) && g.z === 0 && g.v === 0 && Math.abs(f.u) < 0.5 * hv) quiet += dt; else quiet = 0;
      if (quiet >= 2 || !C.active || C.t - t0 >= tMax) { finish("knocked"); break; }
      if (gNowMs() - start >= lim) break;
    }
    J.info.ms += gNowMs() - start;
    return J.done;
  };
  return J;
}
function gertieFate(B, NET, o) { NET = NET || B.NET; var J = fateJob(B, NET, o); J.run(); return J.fate; }

// her flight in the open air: drag on her own CdA plus the canopy's (Cd x area x open^2), gravity; implicit in the drag
function flyStep(F, air, h) {
  var cda = GFATE.CdA + GCANOPY.Cd * GCANOPY.A * F.open * F.open, r0 = F.v[0] - air[0], r1 = F.v[1] - air[1], r2 = F.v[2] - air[2];
  var k = 0.5 * 1.2 * cda * Math.sqrt(r0 * r0 + r1 * r1 + r2 * r2) / GFATE.m, a;
  for (a = 0; a < 3; a++) F.v[a] = (F.v[a] + h * k * air[a] - (a === 2 ? h * GFATE.g : 0)) / (1 + h * k);
  for (a = 0; a < 3; a++) F.p[a] += F.v[a] * h;
  return F;
}
