// ===================== the plant as rooms: gas, dust in the air, dust on the floor, and a flame that has to find both =====================
// Every room has its own air, heat, pressure, dust hanging in the air and dust lying about. Gas goes through the openings between them
// at the speed the pressures give it (compressible orifice flow) and takes dust and flame along. The wind it makes lifts the
// dust off the floors. A flame only crosses into a room whose air has enough dust in it to burn, and a wall only goes
// when the pressure on it passes what that wall can take. Whether there is a second explosion is up to those sums.
const GD = { P0: 101325, T0: 293, R: 287, g: 1.4, bulk: 550, lhv: 15.5e6, eff: 0.64, o2: 0.235, lift: 12, dt: 1e-4 }; // layer density kg/m3; heat of burning J/kg; the share that shows up as pressure; kg of dust a m3 of air can burn; wind that starts to lift a layer, m/s
const DUSTS = { // Kst (bar m/s), leanest that burns (g/m3), highest pressure (bar), layer ignition (degC)
  corn: { name: "Corn dust", kst: 130, mec: 60, tl: 250 }, wheat: { name: "Wheat flour", kst: 90, mec: 100, tl: 300 }, sugar: { name: "Sugar", kst: 150, mec: 60, tl: 360 }, stone: { name: "Limestone", kst: 0, mec: 1e9, tl: 9999 } };
// V volume m3, A floor and ledge area that holds dust m2, hold bar over before the walls go, open the area that leaves m2, leak always open m2
const ROOMS = [
  { id: "shed", name: "Receiving shed", V: 2100, A: 420, hold: 0.07, open: 240, leak: 34 },
  { id: "pit", name: "Boot pit", V: 420, A: 130, hold: 0.9, open: 0, leak: 0.2 },
  { id: "leg1", name: "Bucket elevator, lower", V: 26, A: 4, hold: 0.3, open: 9, leak: 0.02, into: "head1" },
  { id: "leg2", name: "Bucket elevator, upper", V: 26, A: 4, hold: 0.3, open: 9, leak: 0.02, into: "head2" },
  { id: "head1", name: "Headhouse, lower", V: 2500, A: 420, hold: 0.12, open: 190, leak: 1.4 },
  { id: "head2", name: "Headhouse, middle", V: 2500, A: 420, hold: 0.12, open: 190, leak: 1.4 },
  { id: "head3", name: "Headhouse, top", V: 1900, A: 360, hold: 0.12, open: 170, leak: 1.4 },
  { id: "gal1", name: "Gallery, near end", V: 1050, A: 400, hold: 0.07, open: 150, leak: 1.2 },
  { id: "gal2", name: "Gallery, far end", V: 1050, A: 400, hold: 0.07, open: 150, leak: 1.2 },
  { id: "tun1", name: "Tunnel, near end", V: 380, A: 170, hold: 1.6, open: 0, leak: 0.1 },
  { id: "tun2", name: "Tunnel, far end", V: 380, A: 170, hold: 1.6, open: 0, leak: 1.6 },
  { id: "silo1", name: "Silos 1", V: 2600, A: 100, hold: 0.35, open: 78, leak: 0.1 }, { id: "silo2", name: "Silos 2", V: 2600, A: 100, hold: 0.35, open: 78, leak: 0.1 },
  { id: "silo3", name: "Silos 3", V: 2600, A: 100, hold: 0.35, open: 78, leak: 0.1 }, { id: "silo4", name: "Silos 4", V: 2600, A: 100, hold: 0.35, open: 78, leak: 0.1 },
];
const RI = {}; ROOMS.forEach((r, i) => (RI[r.id] = i));
// openings: from, to, area m2, whether an isolation valve can shut it
const DOORS = [["shed", "pit", 3, 0], ["shed", "head1", 5, 0], ["pit", "leg1", 0.35, 1], ["leg1", "leg2", 1.0, 0], ["leg2", "head3", 0.35, 1], ["pit", "head1", 2.5, 0], ["head1", "head2", 5, 0], ["head2", "head3", 5, 0], ["head3", "gal1", 7, 0], ["gal1", "gal2", 38, 0], ["pit", "tun1", 6, 0], ["tun1", "tun2", 13, 0],
  ["gal1", "silo1", 0.8, 1], ["gal1", "silo2", 0.8, 1], ["gal2", "silo3", 0.8, 1], ["gal2", "silo4", 0.8, 1], ["tun1", "silo1", 0.12, 1], ["tun1", "silo2", 0.12, 1], ["tun2", "silo3", 0.12, 1], ["tun2", "silo4", 0.12, 1]];
const KSU = 105, STIR = 0.06; // how much each m/s of wind in a room speeds the flame up
const BDEF = { dust: "corn", layer: 2, swept: {}, start: "leg2", vents: false, isolate: false, sensor: false, inLeg: 180, inSilo: 90 };
// gas through a hole of area A from (P1, T1) to P2: kg/s, and the speed it comes out at
function orifice(P1, T1, P2, A) {
  const g = GD.g, r = Math.max(P2 / P1, 0.528), v = Math.sqrt(((2 * g) / (g - 1)) * GD.R * T1 * (1 - Math.pow(r, (g - 1) / g))), rho = (P1 / (GD.R * T1)) * Math.pow(r, 1 / g); return { m: 0.7 * A * rho * v, v };
}
function makeBlast(o) {
  o = Object.assign({}, BDEF, o || {}); const D = DUSTS[o.dust], n = ROOMS.length, su = D.kst / KSU; // burning velocity from Kst by the cubic law
  const R = ROOMS.map((c) => { const mm = o.swept[c.id.replace(/[0-9]/g, "")] ? 0.1 : o.layer, leg = c.id.startsWith("leg"), silo = c.id.startsWith("silo"), M = (GD.P0 * c.V) / (GD.R * GD.T0); return { c, M, U: (GD.P0 * c.V) / (GD.g - 1), D: ((leg ? o.inLeg : silo ? o.inSilo : 0) * c.V) / 1000, L: leg || silo ? 0 : c.A * (mm / 1000) * GD.bulk, burnt: 0, fuel: 0, lit: null, wind: 0, P: 0, peak: 0, gone: null, cmax: 0, out: 0, vb: 0, y: 0, stir: silo && o.inSilo >= 60 ? 7 : 0, dead: false }; });
  const B = { o, R, t: 0, lit: null, shut: null, valve: 0, events: [], doors: DOORS.map((d) => ({ a: RI[d[0]], b: RI[d[1]], A: d[2], iso: !!d[3], v: 0, flame: null })), lost: 0, quietAt: null, impulse: 0 };
  const ev = (kind, x) => B.events.push({ t: B.t, kind, x });
  const conc = (r) => (r.D / r.c.V) * 1000; B.conc = conc; const T = (r) => (r.U * (GD.g - 1)) / (r.M * GD.R); B.T = T;
  B.ignite = (id) => { const r = R[RI[id || o.start]]; if (D.kst === 0 || conc(r) < D.mec) { ev("nolight", RI[id || o.start]); return false; } r.lit = B.t; r.vb = r.c.V * 0.002; r.y = 0.0005; B.lit = B.t; ev("lit", RI[id || o.start]); return true; };
  B.step = () => {
    const dt = GD.dt; B.t += dt; let busy = false;
    for (const r of R) { r.P = (r.U * (GD.g - 1)) / r.c.V; r.wind = Math.max(r.wind * Math.exp(-dt / 0.22), r.lit === null || !r.dead ? r.stir : 0); r.T = T(r); }
    // through every opening (and grain falling into a silo keeps its air stirred)
    for (const d of B.doors) {
      const a = R[d.a], b = R[d.b], A = d.A * (d.iso ? 1 - B.valve : 1); if (A < 1e-4 || Math.abs(a.P - b.P) < 20) { d.v = 0; continue; } const up = a.P > b.P ? a : b, dn = up === a ? b : a, f = orifice(up.P, up.T, dn.P, A), m = Math.min(f.m * dt, up.M * 0.02), k = m / up.M;
      const dD = up.D * k, cpT = (GD.g / (GD.g - 1)) * GD.R * up.T * m; up.M -= m; dn.M += m; up.U -= cpT; dn.U += cpT; up.D -= dD; dn.D += dD; d.v = up === a ? f.v : -f.v;
      // the jet stirs the room it lands in, and fire goes with it once there is fire at the opening
      dn.y = (dn.y * (dn.M - m) + up.y * m) / dn.M; dn.wind += (Math.sqrt(A / 3) * f.v * dt * 60) / Math.cbrt(dn.c.V); d.jet = f.v;
      if (up.lit !== null && dn.lit === null && !dn.dead && up.vb > up.c.V * 0.25 && conc(dn) > D.mec) { dn.lit = B.t; dn.vb = dn.c.V * 0.004; dn.y = Math.max(dn.y, 0.001); d.flame = B.t; ev("cross", RI[dn.c.id]); }
    }
    for (const r of R) {
      const c = r.c, out = c.leak + (r.gone ? c.open * Math.min(1, (B.t - r.gone) / 0.03) : 0) + (o.vents && c.id.startsWith("leg") && r.vent ? 2.4 * Math.min(1, (B.t - r.vent) / 0.008) : 0), p = r.P - GD.P0; r.out = 0;
      if (Math.abs(p) > 20) { if (p > 0) { const f = orifice(r.P, r.T, GD.P0, out), m = Math.min(f.m * dt, r.M * 0.03), k = m / r.M; r.M -= m; r.U -= (GD.g / (GD.g - 1)) * GD.R * r.T * m; r.outD = r.D * k; r.D -= r.D * k; r.out = f.v * Math.min(1, out / 5); if (r.gone || r.vent) r.wind += (f.v * dt * 6 * Math.sqrt(out)) / Math.cbrt(c.V); } else { const f = orifice(GD.P0, GD.T0, Math.max(r.P, 1), out), m = f.m * dt; r.y *= r.M / (r.M + m); r.M += m; r.U += (GD.g / (GD.g - 1)) * GD.R * GD.T0 * m; } }
      r.wind = Math.min(r.wind, 120);
      // wind over the floor lifts the layer
      if (r.wind > GD.lift && r.L > 0) { const up = Math.min(r.L, c.A * 0.05 * (r.wind - GD.lift) * dt); r.L -= up; r.D += up; } const cc = conc(r); r.cmax = Math.max(r.cmax, cc);
      // the flame: a ball that grows until it fills the room, faster the more the air is stirred
      if (r.lit !== null && !r.dead) {
        const ru = 1.2 * Math.pow(r.P / GD.P0, 1 / GD.g), mu = r.M * (1 - r.y); r.vb = c.V * Math.min(1, Math.max(0.002, 1 - mu / ru / c.V)); // the burnt gas takes up whatever room the unburnt doesn't
        const cu = mu > 0 ? r.D / mu : 0, cg = cu * 1200; // kg of dust to a kg of air ahead of the flame, and the same as g/m3
        if (cg < D.mec * 0.8) r.thin = (r.thin || 0) + dt; else r.thin = 0; if (mu < r.M * 0.01 || r.thin > 0.06) { r.dead = true; r.outAt = B.t; } // too thin for a twentieth of a second and it goes out
        else {
          const rich = Math.min(1, Math.max(0.12, (cg - D.mec * 0.5) / (D.mec * 4))) * (cg > 1500 ? Math.max(0.25, 1500 / cg) : 1), S = su * rich * (0.35 + STIR * r.wind) * Math.pow(r.P / GD.P0, 0.25), rad = Math.min(Math.cbrt((3 * r.vb) / 12.566), Math.cbrt(c.V) * 0.62), stretch = c.id.startsWith("leg") ? 3 : 1;
          const dm = Math.min(mu * 0.05, ru * 12.566 * rad * rad * Math.min(1, (1 - r.vb / c.V) * 3 + 0.05) * S * stretch * dt), use = Math.min(r.D, dm * Math.min(cu, GD.o2 / 1.2)); r.y = Math.min(1, r.y + dm / r.M); r.D -= use; r.fuel += use; r.U += use * GD.lhv * GD.eff;
        }
      }
      if (r.T > 600) r.U -= r.M * 717 * (r.T - 600) * dt * (r.gone ? 1.6 : 0.5); // heat into the walls and out through the hole
      r.over = p / 1e5; r.peak = Math.max(r.peak, r.over); if (r.over > 0.004) busy = true; 
      if (o.vents && c.id.startsWith("leg") && !r.vent && r.over > 0.1) { r.vent = B.t; ev("vent", RI[c.id]); }
      if (!r.gone && c.open > 0 && r.over > c.hold) { r.gone = B.t; if (c.into) { B.doors.push({ a: RI[c.id], b: RI[c.into], A: c.open * 0.5, iso: false, v: 0, flame: null }); r.c = Object.assign({}, c, { open: 0 }); r.torn = true; } else B.lost++; ev("wall", RI[c.id]); }
      if (r.over > 0.02) B.impulse = Math.max(B.impulse, r.over);
    }
    // the isolation valves: a detector sees 0.035 bar in the leg, and they need 60 ms to shut
    if (o.isolate) { if (B.shut === null && (R[RI.leg1].over > 0.035 || R[RI.leg2].over > 0.035)) { B.shut = B.t; ev("detect"); } if (B.shut !== null && B.valve < 1) { B.valve = Math.min(1, Math.max(0, (B.t - B.shut - 0.01) / 0.05)); if (B.valve === 1) ev("shut"); } }
    if (B.lit !== null) { if (busy) B.quietAt = null; else if (B.quietAt === null) B.quietAt = B.t; } B.busy = busy; B.over = B.lit !== null && ((B.quietAt !== null && B.t - B.quietAt > 0.35 && (B.t - B.lit > 1.6 || R.every((r) => r.lit === null || r.dead))) || B.t - B.lit > 6); return B;
  };
  return B;
}
// ---------- before any of that: a bearing running dry at the head of the elevator ----------
const BR = { warp: 60, amb: 25, heat: 0.55, loss: 0.0014, trip: 80 }; // degrees a second it gains at full rubbing, what it loses, and where the sensor stops the belt
function makeBearing(tl) { const b = { s: 0, T: 45, stopped: false, lit: false }; b.step = (dt) => { const h = dt * BR.warp; b.s += h; b.T += h * ((b.stopped ? 0 : BR.heat * Math.min(1, 0.25 + b.s / 900)) - BR.loss * (b.T - BR.amb)); if (b.T >= tl && !b.stopped) b.lit = true; return b; }; return b; }
