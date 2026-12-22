// ===================== the site: ten blocks, a lake, a river in flood, gates, drains, machines, and a town below =====================
const BLOCKS = 10, BW = 24, BY0 = -150, SPILLS = [5, 6, 7]; // blocks 24 m wide from y = -150 to the cut at y = 90; three of them are the spillway
const ST = { area: 4.2e6, dt: 0.05, gateH: 14, spillL: 72, seam: [3, 8], quakeT: 14 }; // the lake's surface, m2
const SDEF = { inflow: 1200, gates: "auto", gateOpen: 0, jam: false, drains: 1, rock: 45, seam: 0, clog: false, close: 6, level: 96, B0: 82 };
const HOMES = (() => { const out = []; let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let x = 560; x < 1330; x += 34) for (const side of [-1, 1]) for (let q = 0; q < 2; q++) { const c = river(x), y = c + side * (44 + q * 27 + r() * 6), xx = x + r() * 10 - 5; if (y > 74 || y < c - floorHalf(x) + 6 || r() < 0.22) continue; out.push({ x: xx, y, brick: r() < 0.45, big: r() < 0.16, a: (r() - 0.5) * 0.5 + (side > 0 ? Math.PI : 0), k: Math.floor(r() * 4) }); } for (let x = 600; x < 1300; x += 62) { const c = river(x), y = c - floorHalf(x) - 9 - r() * 16; if (y > VG.y0 + 12) out.push({ x: x + r() * 12, y, brick: r() < 0.6, big: false, a: r() * 0.4, k: Math.floor(r() * 4) }); } return out; })();
let RIVER0 = null;
function makeSite(o) {
  o = Object.assign({}, SDEF, o || {}); const V = makeValley(), N = { o, V, t: 0, hours: 0, L: o.level, rate: 240, events: [], blocks: [], homes: HOMES.map((h) => Object.assign({ gone: null, wet: 0 }, h)), gateOpen: 0, Q: { in: o.inflow, turb: 0, spill: 0, over: 0, breach: 0 }, mw: 0, FS: 9, peakQ: 0, breachAt: null, front: 80, arrive: null, lost: 0, quake: null, drains: o.drains, grid: true, trip: null, burst: null, wreck: null, scour: 0, slipMax: 0, outcome: null, going: false };
  for (let b = 0; b < BLOCKS; b++) { const y = BY0 + (b + 0.5) * BW, w = Math.max(0, -y + 8 - 82), z0 = Math.min(98, w * 1.36); N.blocks.push({ b, y, z0, spill: SPILLS.includes(b), slip: 0, v: 0, gone: null, FS: 9, j0: Math.round((BY0 + b * BW - VG.y0) / VG.dx) }); V.wall(Math.round((BY0 + b * BW - VG.y0) / VG.dx), Math.round((BY0 + (b + 1) * BW - VG.y0) / VG.dx), true); }
  for (let j = 0; j < Math.round((BY0 - VG.y0) / VG.dx); j++) for (let i = V.iDam0; i < V.iDam1; i++) V.z[V.at(i, j)] = 400;
  V.dry(); V.fill(N.L);
  const toe = (y0, y1) => { const c = []; for (let y = y0; y < y1; y += VG.dx) c.push(V.cell(92, y), V.cell(100, y)); return c; }, SP = { cells: toe(BY0 + 5 * BW + 4, BY0 + 8 * BW), Q: 0, v: 8 }, TB = { cells: toe(46, 70), Q: 0, v: 3 }, OV = { cells: toe(-66, 88), Q: 0, v: 5 }; V.src = [SP, TB, OV];
  V.i0 = V.iDam1; // the lake is only a level until something lets go
  if (RIVER0) { V.h.set(RIVER0[0]); V.qx.set(RIVER0[1]); V.qy.set(RIVER0[2]); V.fill(N.L); } else { TB.Q = PS.Qmax; for (let q = 0; q < 120; q++) V.step(1); RIVER0 = [V.h.slice(), V.qx.slice(), V.qy.slice()]; } // the river at its everyday level
  V.t = 0; V.peak.fill(0);
  N.ev = (kind, x) => N.events.push({ t: N.t, kind, x });
  const params = (b, kh) => ({ L: N.L, z0: b.z0, spill: b.spill, tail: 3, drains: N.drains, phi: o.seam && b.b >= ST.seam[0] && b.b < ST.seam[1] ? o.seam : o.rock, kh: kh || 0, scour: N.scour, B0: o.B0 });
  N.check = (b, kh) => hold(params(b, kh));
  N.tripGrid = () => { if (!N.grid || N.burst || N.wreck || N.breachAt !== null) return; N.grid = false; N.trip = { t: 0, w: 1, head: 0, gate: 1, peakW: 1, peakH: 0 }; N.rate = 1; N.ev("trip"); };
  N.shake = (a) => { if (N.quake) return; N.quake = { t: 0, a, kh: 0, v: 0, slip: 0 }; N.rate = 1; N.ev("quake"); };
  N.step = (dt) => {
    const T = dt * N.rate; N.t += dt; N.hours += T / 3600; const live = N.breachAt === null, head = Math.max(0, N.L - HD.tail);
    // the river in, the machines, the gates and whatever goes over the top
    N.Q.in += (o.inflow - N.Q.in) * Math.min(1, T / 5400);
    if (N.trip) { const m = N.trip; m.t += T; m.gate = Math.max(0, 1 - m.t / o.close); m.w += (T * (m.gate * Math.sqrt(head / PS.H) - (m.w - 1) * 0.08 - (m.gate === 0 ? 0.55 * m.w : 0))) / PS.Tm; m.w = Math.max(0, m.w); m.head = m.gate > 0 ? hammer(o.close) * Math.min(1, m.t / Math.min(1, o.close)) : m.head * Math.exp(-T * 2); m.peakW = Math.max(m.peakW, m.w); m.peakH = Math.max(m.peakH, m.head / head);
      if (!N.burst && m.head / head > 0.9) { N.burst = { t: N.t, head: m.head }; m.gate = 0; N.ev("burst"); } if (!N.wreck && m.w > 1.8) { N.wreck = { t: N.t, w: m.w }; N.ev("wreck"); } if (!m.done && m.gate === 0 && m.w < 0.35) { m.done = true; if (!N.burst && !N.wreck) N.ev("stopped"); } }
    const plant = live && !N.burst && !N.wreck; N.Q.turb = plant ? PS.Qmax * Math.sqrt(head / PS.H) * (N.trip ? N.trip.gate : N.L > 60 ? 1 : 0) : N.burst && live ? 420 : 0; N.mw = plant && N.grid ? (HD.g * N.Q.turb * head * 0.92) / 1000 : 0;
    const want = o.gates === "auto" ? hclamp0((N.L - 96) / 2.5, 0, 1) : o.gateOpen; if (!o.jam) N.gateOpen += hclamp0(want - N.gateOpen, -T / 900, T / 900);
    const a = N.gateOpen * ST.gateH, hs = Math.max(0, N.L - HD.spill), std = N.blocks.filter((b) => b.spill && !b.gone).length / 3, len = ST.spillL * std; let Qs = hs <= 0 || a <= 0.01 ? 0 : hs <= a * 1.5 ? 2.1 * len * Math.pow(hs, 1.5) * Math.min(1, a / (hs * 0.67)) : 0.62 * len * a * Math.sqrt(2 * HD.g * Math.max(0, hs - a / 2));
    const ov = Math.max(0, N.L - HD.crest); N.Q.spill = Qs; N.Q.over = ov > 0 ? 1.7 * 190 * Math.pow(ov, 1.5) : 0; if (ov > 0 && o.gates !== "none" && N.gateOpen < 0.98) N.Q.over += 1.7 * len * Math.pow(ov, 1.5);
    SP.Q = N.Q.spill; TB.Q = N.Q.turb; OV.Q = N.Q.over; N.Q.breach = live ? 0 : V.through(); N.peakQ = Math.max(N.peakQ, N.Q.breach);
    N.L += (T * (N.Q.in - N.Q.turb - N.Q.spill - N.Q.over - N.Q.breach)) / ST.area; V.lake = N.L; if (live && Math.abs(N.L - (N.Lf || 0)) > 0.01) { N.Lf = N.L; for (let j = 0; j < V.NY; j++) for (let i = 0; i < V.iDam0; i++) { const k = V.at(i, j); V.h[k] = Math.max(0, N.L - V.z[k]); } }
    if (ov > 0) N.scour = Math.min(30, N.scour + (T / 3600) * 2.2 * ov); // rock torn out at the toe, metres an hour per metre over the top (made up)
    if (!N.over && ov > 0.05) { N.over = true; N.ev("over"); }
    // an earthquake: twelve seconds of shaking, and any time the push beats the grip the dam creeps
    let kh = 0; if (N.quake) { const e = N.quake; e.t += T; if (e.t < ST.quakeT) { const env = Math.sin((Math.PI * e.t) / ST.quakeT); kh = e.kh = e.a * env * (0.7 * Math.sin(e.t * 12.6) + 0.3 * Math.sin(e.t * 20.1 + 1)); } else { e.kh = 0; if (!e.done) { e.done = true; if (N.slipMax > 0.05) N.drains = Math.min(N.drains, 0.05); N.ev("settled"); } } }
    if (o.clog && live && N.drains > 0) { N.years = (N.years || 0) + dt * 2.5; N.drains = Math.max(0, 1 - N.years / 40); if (N.years >= 40) N.ev("clogged"); } // forty years of lime and silt in sixteen seconds
    // every block on its own footing
    let worst = 99; for (const b of N.blocks) {
      if (b.gone) continue; const c = N.check(b, kh); b.FS = c.FS; worst = Math.min(worst, kh ? N.check(b, 0).FS : c.FS); const m = (c.W * 1e6) / HD.g + 0.54 * HD.rw * c.h * c.h; // with the water that moves with it
      if (c.FS < 1 || b.v > 0) { const grip = c.grip * (b.slip > 0.3 ? 0.8 : 1), sub = N.rate > 1 ? 0 : 1; if (N.rate > 1) { N.rate = 1; N.ev("slip", b.b); } b.v = Math.max(0, b.v + sub * dt * ((c.push - grip) * 1e6) / m); b.slip += b.v * dt * sub; N.slipMax = Math.max(N.slipMax, b.slip); }
      if (b.slip > 9) { b.gone = { t: 0 }; V.wall(b.j0, b.j0 + 3, false); if (N.breachAt === null) { N.breachAt = N.t; V.i0 = 0; N.ev("breach"); N.goneAt = N.t; } else N.ev("block", b.b); }
    } N.FS = worst; for (const b of N.blocks) if (b.gone) b.gone.t += dt;
    // the water downstream: at its real pace once something has let go, and as a settled river while the hours fly past
    if (N.breachAt !== null || N.burst) V.step(T); else if ((N.k = (N.k || 0) + 1) % 4 === 0) V.step(Math.min(T * 4, 0.25));
    if (N.breachAt !== null) {
      for (let x = N.front + 8; x < 1470; x += 8) { const c = river(x), k = V.cell(x, c); if (V.peak[k] > 0 && V.h[k] + V.z[k] > -0.006 * (x - 80) + 9) N.front = x; else break; }
      if (N.arrive === null && N.front > 560) { N.arrive = N.t - N.breachAt; N.ev("town"); }
      for (const h of N.homes) { const d = V.depth(h.x, h.y), sp = Math.hypot(d.u, d.v); h.wet = d.h; if (!h.gone && ((d.h * sp > (h.brick ? 7 : 4) && sp > 2) || d.h > (h.brick ? 9 : 6))) { h.gone = { t: 0 }; N.lost++; } if (h.gone) h.gone.t += dt; }
      if (!N.outcome && N.front >= 1462 && N.t - N.breachAt > 60) { N.outcome = "flood"; N.ev("through"); }
    }
    return N;
  };
  N.FS = Math.min(...N.blocks.map((b) => N.check(b, 0).FS)); return N;
}
