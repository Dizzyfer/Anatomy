// ===================== one voyage: sight the berg, turn or don't, hit or miss, flood, float or founder =====================
const seaHs = (s) => { const k = Math.min(5, Math.floor(s)), f = s - k; return lerp(D.SEA.HS[k], D.SEA.HS[k + 1], f); };
// how far off the berg is spotted: further for a tall berg, further again with a little sea breaking round its foot, shorter in spray
const sightDist = (cfg) => { const h = bergDims(cfg.berg).hgt, s = cfg.sea, seaF = s <= 3 ? 1 + 0.12 * s : Math.max(0.7, 1.36 - 0.22 * (s - 3)); return PH.SIGHT * Math.min(1.6, Math.max(0.3, Math.sqrt(h / 23))) * seaF * (cfg.berg < 1.5 && s > 3 ? 0.6 : 1); };
const BSEED = [11, 5, 19, 7, 23, 31];
function newSim(cfg) {
  for (const c of COMP) { c.V = 0; c.holes = []; c.w = -1e9; c.over = false; c.spill = 0; c.inflow = 0; } for (const k of BULK) k.gone = false;
  const body = makeBody(0, NS), sp = makeShipPlan(cfg.kn), bg = makeBerg(cfg.berg, BSEED[Math.round(cfg.berg)]), dm = newDamage();
  const [ylo, yhi] = bergHalfY(bg, 0); let rmin = 0; for (let k = 0; k < NK; k++) if (Math.abs(bg.sn[k]) < 0.2 && bg.cs[k] < 0) rmin = Math.max(rmin, bergR(bg, 0, k));
  const sight = cfg.spawn ? PH.SPAWN : sightDist(cfg);      // spawned: dropped in front of her, close enough to see at once
  bg.X = body.xcg + sight + rmin; bg.Y = cfg.helm && !cfg.spawn ? PH.AIM * (yhi - ylo) - yhi : -(ylo + yhi) / 2; sp.helm = cfg.helm ? 1 : 0;
  return { cfg, t: 0, phase: "run", sp, bg, dm, bodies: [body], sight, rmin, tHit: -1, tLast: 0, acc: 0, hs: seaHs(cfg.sea), events: [], tSunk: -1, tFloat: -1, tBreak: -1, breakXb: 0, breakAng: 0, peakG: 0, uHit: 0, stable: 0, assessT: 0, done: false, maxTrim: 0, floodT: 0, tMiss: -1, missBy: 0, dmin: 1e9, vLast: 0, vT: 0, spilled: {} };
}
const ev = (S, name, data) => S.events.push({ name, t: S.t, ...(data || {}) });
// advance the plan motion (the ship and the berg on the sea) by exactly h seconds
function planTick(S, h) {
  const sp = S.sp, bg = S.bg, xcg = S.bodies[0].xcg;
  steer(sp, h, S.t); const touched = collideStep(sp, bg, S.dm, h, xcg); planStep(sp, bg, h);
  if (touched) { S.tLast = S.t; if (S.tHit < 0) { S.tHit = S.t; S.uHit = sp.u; S.phase = "hit"; if (S.cfg.helm) sp.helm = -1; ev(S, "hit"); } }
  if (bg.broken && !bg.gone) { bg.gone = true; ev(S, "bergbreak"); }
  if (S.tHit >= 0) { sp.u -= 0.0016 * sp.u * Math.abs(sp.u) * h; if (sp.helm < 0 && S.t - S.tHit > 25) sp.helm = 0; }      // engines stopped: she coasts
  if (sp.g > S.peakG) S.peakG = sp.g;
}
function breakBody(S, b, xb) {
  const k = Math.max(b.s0 + 6, Math.min(b.s1 - 6, Math.round(xb / DXS))), A = makeBody(b.s0, k), B = makeBody(k, b.s1);
  for (const n of [A, B]) { n.th = b.th; n.zc = keelZ(b, n.xcg); n.vz = b.vz; n.om = b.om; n.X = b.X + (b.xcg - n.xcg) * Math.cos(b.th); n.vx = b.vx; n.piece = true; }
  for (const c of COMP) if (c.x0 < k * DXS + 6 && c.x1 > k * DXS - 6) c.holes.push({ xb: k * DXS, z: 2, a: 90 }, { xb: k * DXS, z: 12, a: 90 });
  for (const bk of BULK) if (Math.abs(bk.xb - k * DXS) < 34) bk.gone = true;      // the tear takes the nearest bulkheads with it
  for (const c of B.comps) c.holes.push({ xb: c.xm, z: 6, a: 3 });      // and everything behind the tear leaks: shaft tunnels, pipes, sprung decks
  A.aft = true; B.fore = true; return [A, B];
}
// the vertical life of the ship: flooding, sinking, trimming, breaking. dt in sim seconds; calm = time-lapse, so no wave-by-wave motion
function floatTick(S, dt, eta, calm) {
  const lap = 0.45 * S.hs, out = [];
  for (const b of S.bodies) {
    if (b.down) { out.push(b); continue; }
    if (b.sunk) {      // on her way to the bottom, then settling onto it
      const lowOf = () => Math.min(keelZ(b, b.s0 * DXS), keelZ(b, b.s1 * DXS));
      if (!b.land) {
        const vt = b.fore ? 7 : 10, tgt = b.fore ? 0.72 : 0.42; b.vz += ((-vt - b.vz) * 0.5) * dt; b.zc += b.vz * dt; b.th += (tgt - b.th) * Math.min(1, 0.35 * dt); b.X += (b.fore ? -1 : 2.5) * Math.sin(b.th) * dt * 2;
        if (lowOf() < -PH.DEPTH + 2) { b.land = S.t; b.vz = 0; ev(S, "bottom", { fore: !!b.fore, aft: !!b.aft, s0: b.s0 }); }
      } else {
        const tgt = b.fore ? -0.04 : 0.05; b.th += (tgt - b.th) * Math.min(1, 0.22 * dt); b.zc += -PH.DEPTH + 2 - lowOf();
        if (Math.abs(b.th - tgt) < 0.035) { b.down = S.t; ev(S, "settle", { s0: b.s0 }); }
      }
      out.push(b); continue;
    }
    floodStep(b, dt, (xb) => (eta && !calm ? eta(xb, b) : 0), lap);
    bodyStep(b, dt, eta && !calm ? (xb) => eta(xb, b) : null, calm);
    // is any of her still above water? (A broken piece standing on end counts as gone: nothing is left to hold the air in.)
    let top = -1e9; for (let i = b.s0; i < b.s1; i += 2) { const s = STRIP[i]; top = Math.max(top, keelZ(b, s.xb) + s.d * Math.cos(b.th)); }
    if (top < -3 || (b.th > 1.2 && top < 12) || b.zc < -75 || (b.piece && Math.abs(b.th) > 1.0)) { b.sunk = true; ev(S, "under", { fore: !!b.fore, aft: !!b.aft }); out.push(b); continue; }
    // does she break?
    if (!b.piece && Math.abs(b.th) > 0.03) { const bm = bending(b); b.bm = bm.M; if (Math.abs(bm.M) > PH.M_ULT) { S.tBreak = S.t; S.breakXb = bm.xb; S.breakAng = b.th; ev(S, "break", { xb: bm.xb }); const [A, B] = breakBody(S, b, bm.xb); out.push(A, B); continue; } }
    out.push(b);
  }
  S.bodies = out;
}
// everything for one small step. Returns nothing; read S.
function simTick(S, h, eta) {
  const sp = S.sp, moving = S.phase === "run" || S.phase === "hit";
  if (moving) planTick(S, h); else if (S.tHit >= 0 && Math.abs(sp.u) > 0.05) { sp.u -= 0.004 * sp.u * Math.abs(sp.u) * h + (sp.u < 0 ? 0.03 : 0.004) * sp.u * h; sp.r += ((-0.02 * sp.psi - sp.r) * Math.min(1, h * 0.5)); sp.v *= 1 - Math.min(1, h * 0.3); planStep(sp, S.bg, h); }      // she runs on for a while after the ice has gone astern
  if (S.tHit >= 0 && S.t - S.assessT > 0.1 && S.t - S.tLast < 0.3) { S.assessT = S.t; const holes = assess(S.dm, S.bg); for (const c of COMP) c.holes = holes[c.i].concat(c.holes.filter((q) => q.a === 90)); }
  S.t += h;
  if (S.phase === "run") {
    const dist = Math.hypot(S.bg.X - sp.X, S.bg.Y - sp.Y); if (dist < S.dmin) S.dmin = dist; if (sp.psi > 0.7) sp.helm = 0;      // far enough round: steady her
    const aft = (S.bg.X - sp.X) * Math.cos(sp.psi) + (S.bg.Y - sp.Y) * Math.sin(sp.psi) < -(LOA - S.bodies[0].xcg) - 15;      // the ice is behind the stern
    if (dist > S.dmin + 30 || aft) { S.phase = "miss"; S.tMiss = S.t; S.done = true; ev(S, "miss"); }
  } else if (S.phase === "hit") {
    if ((S.t - S.tLast > 3 && sp.g < 0.01) || S.bg.gone || S.t - S.tHit > 24 || (Math.abs(sp.u) < 0.6 && S.t - S.tHit > 5)) { if (S.dm.crush > 6 && !S.bg.gone && Math.abs(sp.u) < 1.5) sp.u = -1.1;      // what is left of the bow springs back off the ice
      S.phase = "flood"; const holes = assess(S.dm, S.bg); for (const c of COMP) c.holes = holes[c.i]; S.nOpen = COMP.filter((c) => c.holes.length).length; S.area = COMP.reduce((a, c) => a + c.holes.reduce((q, hh) => q + hh.a, 0), 0); ev(S, "assess"); if (!S.nOpen) { S.phase = "float"; S.tFloat = S.t; S.done = true; } }
  }
  if (S.tHit >= 0 && S.phase !== "miss") {
    const live = S.bodies.filter((b) => !b.down).length;
    if (live) floatTick(S, h, eta, S.phase !== "hit" && !S.realtime);
    const b0 = S.bodies[0]; S.maxTrim = Math.max(S.maxTrim, Math.abs(b0.th));
    for (const c of COMP) if (c.i >= 5 && c.spill > 0.4 && !S.spilled[c.i] && c.holes.reduce((q, hh) => q + hh.a, 0) < 0.2) { S.spilled[c.i] = true; ev(S, "spill", { into: c.i }); }      // only the ones nothing holed: those are the story
    if (S.phase === "flood") {
      if (S.bodies.every((b) => b.sunk || b.down)) { S.phase = "plunge"; S.tSunk = S.t; ev(S, "gone"); }
      else if (S.bodies.length === 1 && S.t - S.vT > 600) { let v = 0; for (const c of COMP) v += c.V; if (Math.abs(v - S.vLast) < 25 && S.t - S.tHit > 900) { S.phase = "float"; S.tFloat = S.t; S.done = true; ev(S, "afloat"); } S.vLast = v; S.vT = S.t; }      // nothing more coming in: she has found her level
    } else if (S.phase === "plunge") { if (S.bodies.every((b) => b.down)) { S.phase = "down"; S.done = true; ev(S, "rest"); } }
  }
}
