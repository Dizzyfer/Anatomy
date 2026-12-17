// ===================== what an impact does, from the size, speed, angle and stuff of the thing and what it lands on =====================
const KE = D.K, PI = Math.PI;
const clampN = (x, a, b) => Math.min(b, Math.max(a, x)), lerpN = (a, b, t) => a + (b - a) * t, sstepN = (a, b, x) => { const t = clampN((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rhoAir = (z) => KE.ATM_RHO0 * Math.exp(-z / KE.ATM_H);
// kinetic energy with Einstein's correction, written so it stays accurate at ordinary speeds
const kinetic = (m, v) => { const b2 = Math.min(0.999999999, (v / KE.C_LIGHT) * (v / KE.C_LIGHT)), q = Math.sqrt(1 - b2); return (m * KE.C_LIGHT * KE.C_LIGHT * b2) / (q * (1 + q)); };
// peak overpressure (Pa) at ground distance r (m) from a burst of energy E (J) at height zb (m; 0 = on the ground)
function overpressure(E, zb, r) {
  const k = Math.cbrt(E / 4.184e12), r1 = Math.max(1, r / k), z1 = zb / k;
  if (z1 > 1) { const rm = z1 < 550 ? (550 * z1) / (1.2 * (550 - z1)) : Infinity; if (r1 < rm) return 3.14e11 * Math.pow(z1, -2.6) * Math.exp(-34.87 * Math.pow(z1, -1.73) * r1); const rx = 289 + 0.65 * z1; return ((KE.PX * rx) / (4 * r1)) * (1 + 3 * Math.pow(rx / r1, 1.3)); }
  return ((KE.PX * KE.RX) / (4 * r1)) * (1 + 3 * Math.pow(KE.RX / r1, 1.3));
}
const windOf = (p) => ((5 * p) / (7 * KE.P_ATM)) * KE.C0 / Math.sqrt(1 + (6 * p) / (7 * KE.P_ATM));
// furthest ground distance at which a decreasing function still reaches a level (0 if it never does)
function reach(f, level, rMax) { if (f(1) < level && f(rMax * 1e-4) < level) { let any = false; for (let r = 10; r < rMax; r *= 1.3) if (f(r) >= level) { any = true; break; } if (!any) return 0; } let lo = 0, hi = rMax; if (f(hi) >= level) return hi; for (let r = rMax; r > 1; r /= 1.15) { if (f(r) >= level) { lo = r; hi = r * 1.15; break; } } if (!lo) return 0; for (let i = 0; i < 40; i++) { const mid = 0.5 * (lo + hi); if (f(mid) >= level) lo = mid; else hi = mid; } return lo; }
// p: { L (m), v (m/s), ang (degrees from the horizontal), rho (kg/m3), land (bool), depth (m of water) }
function impact(p) {
  const L = p.L, v0 = Math.min(p.v, 0.999 * KE.C_LIGHT), s = Math.sin((clampN(p.ang, 5, 90) * PI) / 180), rho = p.rho, H = KE.ATM_H, CD = KE.CD_AIR;
  const m = (PI / 6) * rho * L * L * L, E0 = kinetic(m, v0), o = { L, v0, ang: p.ang, rho, m, E0, mt: E0 / KE.MT, land: !!p.land, depth: p.land ? 0 : p.depth };
  // ---- the air ----
  const Y = Math.pow(10, KE.Y_A + KE.Y_B * Math.sqrt(rho)), If = (4.07 * CD * H * Y) / (rho * L * v0 * v0 * s);
  o.strength = Y; o.zStar = -1; o.zBurst = -1; o.airburst = false; o.spread = L;
  if (If >= 1) o.vG = v0 * Math.exp((-3 * KE.ATM_RHO0 * CD * H) / (4 * rho * L * s));
  else {
    const zs = Math.max(0, -H * (Math.log(Y / (KE.ATM_RHO0 * v0 * v0)) + 1.308 - 0.314 * If - 1.303 * Math.sqrt(1 - If))), ra = rhoAir(zs), vs = v0 * Math.exp((-3 * ra * CD * H) / (4 * rho * L * s));
    const l = L * s * Math.sqrt(rho / (CD * ra)), zb = zs - 2 * H * Math.log(1 + (l / (2 * H)) * Math.sqrt(KE.PANCAKE * KE.PANCAKE - 1));
    const L2 = (z) => L * L * (1 + Math.pow(((2 * H) / l) * (Math.exp((zs - z) / (2 * H)) - 1), 2));
    const vAt = (ze) => { let I = 0; const n = 400, dz = (zs - ze) / n; for (let i = 0; i < n; i++) { const z = ze + (i + 0.5) * dz; I += Math.exp((zs - z) / H) * L2(z) * dz; } return vs * Math.exp(((-0.75 * CD * ra) / (rho * L * L * L * s)) * I); };
    o.zStar = zs; o.vStar = vs;
    if (zb > 0) { o.airburst = true; o.zBurst = zb; o.vBurst = vAt(zb); o.vG = 0; o.spread = L * KE.PANCAKE; }
    else { o.vG = vAt(0); o.spread = Math.sqrt(L2(0)); }
  }
  o.Eg = o.airburst ? 0 : kinetic(m, o.vG);
  const Eb = o.airburst ? E0 : o.Eg, zb = o.airburst ? o.zBurst : 0; o.Eblast = Eb;
  // ---- the ground or the sea ----
  o.crater = null; o.sea = null;
  if (!o.airburst) {
    const cr = (coef, rt, vv) => coef * Math.cbrt(rho / rt) * Math.pow(L, 0.78) * Math.pow(vv, 0.44) * Math.pow(KE.G, -0.22) * Math.cbrt(s);
    const shape = (Dtc) => { const dtc = Dtc / 2.828; if (Dtc < KE.SIMPLE_MAX) { const Dfr = 1.25 * Dtc, hfr = (0.07 * Math.pow(Dtc, 4)) / Math.pow(Dfr, 3), Vbr = 0.032 * Dfr * Dfr * Dfr, tbr = (2.8 * Vbr * (dtc + hfr)) / (dtc * Dfr * Dfr); return { Dtc, dtc, Dfr, depth: dtc + hfr - tbr, rim: hfr, complex: false }; } const Dfr = (1.17 * Math.pow(Dtc / 1000, 1.13)) / Math.pow(KE.D_COMPLEX / 1000, 0.13) * 1000; return { Dtc, dtc, Dfr, depth: 294 * Math.pow(Dfr / 1000, 0.301), rim: (0.07 * Math.pow(Dtc, 4)) / Math.pow(Dfr, 3), complex: true }; };
    if (o.land) o.crater = shape(cr(KE.CR_LAND, KE.RHO_ROCK, o.vG));
    else {
      const Hs = o.depth, Dw = cr(KE.CR_WATER, KE.RHO_WATER, o.vG), vsf = o.vG * Math.exp((-3 * KE.RHO_WATER * KE.CD_WATER * Hs) / (2 * rho * L * s)), sea = { Dw, dw: Dw / 2.828, vSeabed: vsf, depth: Hs };
      const Dsf = cr(KE.CR_LAND, KE.RHO_SEABED, vsf); if (Dsf > 30 && vsf > 100) o.crater = shape(Dsf);
      sea.rimA = Math.min(Dw / 14.1, Hs); sea.rimR = 0.75 * Dw; sea.colA = Hs > 2 * L ? 0.06 * Math.min(sea.dw, Hs) : 0; sea.colR = 2.5 * Dw; sea.q = 3 * Math.exp((-0.8 * L) / Hs);
      sea.wave = (r) => Math.max(r > sea.rimR ? (sea.rimA * sea.rimR) / r : sea.rimA, sea.colA > 0 ? (r > sea.colR ? sea.colA * Math.pow(sea.colR / r, sea.q) : 0) : 0);
      sea.speed = Math.sqrt(1.56 * Dw * Math.tanh((6.28 * Hs) / Dw));
      o.sea = sea;
    }
  }
  // ---- light and heat: only from a body that reaches the surface faster than 15 km/s ----
  o.fireball = 0; o.burn = [];
  if (!o.airburst && o.vG > KE.V_FIREBALL) { o.fireball = KE.FIREBALL * Math.cbrt(o.Eg); const sc = Math.pow(o.Eg / KE.MT, 1 / 6); const seen = (r) => { const h = (1 - Math.cos(Math.min(PI, r / KE.R_EARTH))) * KE.R_EARTH; if (h >= o.fireball) return 0; const g = Math.acos(h / o.fireball); return (2 / PI) * (g - Math.sin(g) * Math.cos(g)); }; o.heat = (r) => ((KE.LUM * o.Eg) / (2 * PI * r * r)) * seen(r); for (const [name, phi] of KE.IGNITE) o.burn.push({ name, r: reach(o.heat, phi * sc, PI * KE.R_EARTH) }); }
  o.rFire = o.burn.length ? o.burn[4].r : 0;        // trees
  // ---- the blast ----
  o.press = (r) => (Eb > 0 ? overpressure(Eb, zb, r) : 0); o.blast = KE.BLAST.map(([name, pp]) => ({ name, p: pp, r: reach(o.press, pp, PI * KE.R_EARTH) }));
  o.pZero = o.press(1); o.rGlass = o.blast[4].r; o.rTimber = o.blast[3].r; o.rBrick = o.blast[2].r;
  { let pt = 100; for (let i = 0; i < 60; i++) { const w = windOf(pt); if (w >= KE.WIND_TREES) break; pt *= 1.12; } o.rTrees = reach(o.press, pt, PI * KE.R_EARTH); }
  // ---- the shake, and how often ----
  { const Es = o.sea ? kinetic(m, o.sea.vSeabed) : o.Eg; o.quake = Es > 1 ? KE.SEIS_A * Math.log10(Es) - KE.SEIS_B : -9; } o.every = KE.RECUR_A * Math.pow(o.mt, KE.RECUR_B);
  o.ejecta = (r) => (o.crater && o.land ? Math.pow(o.crater.Dtc, 4) / (112 * r * r * r) : 0);
  // ---- the planet ----
  o.fate = E0 >= KE.E_BIND ? "gone" : E0 >= KE.E_MELT ? "melted" : E0 >= KE.E_OCEANS ? "boiled" : E0 >= KE.E_KT_EXTINCT ? "extinction" : "local";
  return o;
}

