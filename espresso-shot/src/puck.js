// ===================== the puck: a bed of ground coffee in a 58 mm basket, solved live =====================
// A slice through the puck's diameter: NX columns across, NZ rows through the bed. Each cell stands for its piece of
// the round puck (a half-ring), so flows add up to the whole disc. Water flows by Darcy's law through each cell's
// permeability; the top is fed through the shower screen from the water above the puck, the bottom drains through
// the basket's holes (or one pinhole in a pressurised basket).
// - Permeability: Kozeny-Carman from the porosity and an effective grain size set by the grind and its share of fines
//   (finer grinds carry more fines, after Mo et al.). One factor (PK.CAL) is fitted so a dialled 18 g shot passes
//   about 2 ml/s at 9 bar, as real shots do.
// - Squashing: the water's drag loads the bed; the deeper you go the more it carries (the pressure already lost above).
//   The bed is treated as a spring (PK.E, fitted), so its pores close and flow stops rising with pressure above about
//   5 bar, as Waszkiewicz et al. (2025) measured.
// - Extraction: each cell holds the coffee's solubles (30 % of the dose) in a fast pool (fines and
//   surfaces, half of them, fitted) and a slow pool (inside the grains, its rate going as one over the grain size squared,
//   since it diffuses out of the grain), after Cameron et al. (2020); they dissolve into the water in the
//   pores until it nears saturation (PK.csat, fitted so the first drops are about 25 % strong, as measured by
//   Waszkiewicz et al.), and the water carries them down and out.
// - Channels: a cell that gives up its solubles gains some pore space (a quarter of what dissolves, made up: most
//   comes from inside the grains), which raises its permeability, so more water goes
//   through it and it extracts faster still. A tilted tamp packs one side tighter (the same coffee in a thinner layer),
//   so the loose side runs fast from the start; a bent screen's jet digs into the top of the bed (made up); clumps and
//   voids from poor distribution do the rest.
const PK = {
  basketR: 0.029, NX: 40, NZ: 20, rhoBed: 0.60, rhoParticle: 1.2, dFinesUm: 30, noise: 0.08, CAL: 3.0e-4,
  screenRel: 20, basketRel: 30, pinholeMm: 0.26, pinholeCd: 0.62,
  clearMm: { precision18: 15, precision20: 16.5, stock: 14, pressurised: 13 },
  E: 25e5, soluble: 0.30, fastShare: 0.50, kf: 1.0, ks: 0.02, ksExp: 2, csat: 0.40, retain: 1.0, poreShare: 0.25, keJet: 1.0, dMax: 3, Tref: 93,
};
const muWater = (Tc) => 2.414e-5 * Math.pow(10, 247.8 / (Tc + 273.15 - 140));
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// share of fines by grind (made up, steeper than linear, after the trend Mo et al. measured): 45 % at 200 um, 30 % at 300, 10 % at 600
const finesShare = (um) => Math.max(0.06, Math.min(0.5, um <= 300 ? 0.45 - (0.15 * (um - 200)) / 100 : 0.30 - (0.20 * (um - 300)) / 300));
const dEffOf = (um) => { const f = finesShare(um); return 1 / ((1 - f) / um + f / PK.dFinesUm); };
function kc(eps, dUm) { const d = dUm * 1e-6; return (PK.CAL * d * d * eps * eps * eps) / (180 * (1 - eps) * (1 - eps)); }
const HEADSPACE = { swell: 0.15, dent: 0.25 };
const scaleScreenBlockP = (months) => Math.min(0.7, Math.max(0, months || 0) / 48);

const touchMm = (p) => p.touchMm;
function makePuck(opts) {
  const o = Object.assign({ doseG: 18, grindUm: 300, tiltMm: 0, distribution: "good", basket: "precision18", screen: "stock", scaleMonths: 0, seed: 1, noise: PK.noise, ideal: false }, opts || {});
  const NX = PK.NX, NZ = PK.NZ, N = NX * NZ, R = PK.basketR, dx = (2 * R) / NX, rnd = rng(o.seed);
  const dEff = dEffOf(o.grindUm), eps0 = 1 - PK.rhoBed / PK.rhoParticle;
  const L0 = (o.doseG / PK.rhoBed / (Math.PI * R * R * 1e4)) * 10; // mm
  const xc = [], heightMm = [], wt = [];
  for (let i = 0; i < NX; i++) {
    const x = -R + (i + 0.5) * dx, a = Math.abs(x) - dx / 2, b = Math.abs(x) + dx / 2;
    xc.push(x); heightMm.push(Math.max(0.3 * L0, L0 + (o.tiltMm * x) / (2 * R)));
    wt.push((Math.PI * (b * b - (a > 0 ? a * a : 0))) / 2 / (a > 0 ? 1 : 1));
  }
  // the two centre columns each take half of the centre disc
  const sumW = wt.reduce((s, w) => s + w, 0); for (let i = 0; i < NX; i++) wt[i] *= (Math.PI * R * R) / sumW;
  const dz = heightMm.map((h) => h / 1000 / NZ), V = new Float64Array(N);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) V[j * NX + i] = wt[i] * dz[i];
  // porosity: the packing a little uneven (seeded, smoothed), clumps and voids if the grounds were not distributed
  // a tilted tamp leaves the same coffee in every column (it was level before tamping), so the thin side is packed
  // tighter: each column's porosity follows its height
  const epsCol = heightMm.map((h) => Math.min(0.75, Math.max(0.3, 1 - (PK.rhoBed * L0) / h / PK.rhoParticle)));
  const epsB = new Float64Array(N);
  for (let k = 0; k < N; k++) epsB[k] = epsCol[k % NX] * (1 + o.noise * (rnd() * 2 - 1));
  if (o.noise > 0) { const e2 = epsB.slice(); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && ii < NX && jj >= 0 && jj < NZ) { s += e2[jj * NX + ii]; n++; } } epsB[j * NX + i] = s / n; } }
  if (o.distribution === "none") for (let b = 0; b < 7; b++) {
    const ci = Math.floor(rnd() * NX), cj = Math.floor(rnd() * NZ), r = 1.5 + rnd() * 2, d = (rnd() < 0.5 ? -1 : 1) * 0.07;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (Math.hypot(i - ci, (j - cj) * 1.5) < r) epsB[j * NX + i] = Math.min(0.75, Math.max(0.3, epsB[j * NX + i] + d));
  }
  const blocked = o.screen === "scaled" ? Math.max(0.5, scaleScreenBlockP(o.scaleMonths || 24)) : scaleScreenBlockP(o.scaleMonths);
  let nBlocked = 0;
  const screenShare = xc.map((x) => {
    let s = o.screen === "precision" ? 1 : o.screen === "stock" ? 0.75 + 0.25 * (1 - (x / R) * (x / R)) : o.screen === "bent" ? Math.max(0.1, 1 + (0.9 * x) / R) : 1;
    if (blocked > 0 && rnd() < blocked) { s *= 0.15; nBlocked++; }
    return s;
  });
  // no headspace: the wet grounds swell (HEADSPACE.swell, made up) and, if that reaches the screen, the screen presses
  // into the top of the puck: its centre screw dents the middle tighter, and with no gap above the bed the water
  // cannot spread out, so it goes in only where the holes happen to sit on loose grounds (seeded, made up)
  const touch = L0 * (1 + HEADSPACE.swell) - (PK.clearMm[o.basket] || PK.clearMm.precision18);
  if (touch > 0) {
    const f = Math.min(1, touch);
    for (let j = 0; j < Math.ceil(NZ / 3); j++) for (let i = 0; i < NX; i++) if (Math.abs(xc[i]) < 0.35 * R) epsB[j * NX + i] = Math.max(0.3, epsB[j * NX + i] * (1 - HEADSPACE.dent * f));
    for (let i = 0; i < NX; i++) if (rnd() < 0.4) screenShare[i] *= 1 - 0.85 * f;
  }
  const basketShare = xc.map((x) => (o.basket === "stock" && Math.abs(x) > 0.85 * R ? 0.5 : 1));
  const total = o.doseG * PK.soluble, sumV = V.reduce((s, v) => s + v, 0);
  const mf = new Float64Array(N), ms = new Float64Array(N);
  for (let k = 0; k < N; k++) { mf[k] = (total * PK.fastShare * V[k]) / sumV; ms[k] = (total * (1 - PK.fastShare) * V[k]) / sumV; }
  // a dialled bed's conductance per square metre, to size the screen and basket, and its pore speed, for erosion
  const refG = kc(eps0, dEffOf(300)) / (muWater(PK.Tref) * 0.0114), vRef = 2e-6 / (Math.PI * R * R) / eps0;
  const p = {
    o, NX, NZ, cellCount: N, xc, heightMm, wt, dz, V, epsB, eps: epsB.slice(), dScale: new Float64Array(N).fill(1), K: new Float64Array(N),
    mf, ms, m0f: mf.slice(), m0s: ms.slice(), sm: new Float64Array(N), P: new Float64Array(N), Fz: new Float64Array(N), Fx: new Float64Array(N),
    Fb: new Float64Array(NX), Ft: new Float64Array(NX), screenShare, basketShare, screenBlocked: nBlocked / NX, touchMm: touch, touching: touch > 0, dEff, eps0, L0, refG, vRef, wetG: 0, Q: 0, G: 0, Pc: 0, t: 0,
  };
  p.meanShare = screenShare.reduce((a, v, i) => a + v * wt[i], 0) / (Math.PI * R * R);
  p.ks = PK.ks * Math.pow(300 / o.grindUm, PK.ksExp);
  p.updK = () => { for (let k = 0; k < N; k++) p.K[k] = kc(p.eps[k], dEff * p.dScale[k]); };
  p.updK();
  p.solve = (Pbar, Tc) => { if (!o.rigid) for (let it = 0; it < 8; it++) { solvePuck(p, Pbar, Tc); compact(p, Pbar); } solvePuck(p, Pbar, Tc); return p.Q; };
  p.flowAt = (Pbar) => p.G * Math.max(0, Pbar);
  p.step = (dt, Pbar, Tc) => stepPuck(p, dt, Pbar, Tc);
  p.solublesLeft = () => { let s = 0; for (let k = 0; k < N; k++) s += p.mf[k] + p.ms[k]; return s; };
  p.dissolvedInPores = () => { let s = 0; for (let k = 0; k < N; k++) s += p.sm[k]; return s; };
  p.wetFrac = () => Math.min(1, p.wetG / (PK.retain * o.doseG));
  p.channel = () => { const u = Array.from(p.Fb, (f, i) => Math.max(0, f) / wt[i]); const mean = u.reduce((s, v) => s + v, 0) / NX; let at = 0; for (let i = 1; i < NX; i++) if (u[i] > u[at]) at = i; return { ratio: mean > 0 ? u[at] / mean : 1, at }; };
  p.fields = () => { const speed = new Float64Array(N), ex = new Float64Array(N); for (let k = 0; k < N; k++) { const i = k % NX; speed[k] = Math.abs(p.Fz[k]) / wt[i] / Math.max(0.05, p.eps[k]); ex[k] = 1 - (p.mf[k] + p.ms[k]) / (p.m0f[k] + p.m0s[k]); } return { P: Array.from(p.P, (v) => v / 1e5), speed: Array.from(speed), extracted: Array.from(ex) }; };
  p.bottomFlux = () => Array.from(p.Fb, (f, i) => f / wt[i]);
  return p;
}
// the bed carries the drag of the water through it: the effective stress at a cell is the pressure already lost above it
function compact(p, Pbar) {
  if (p.o.rigid) return;
  const Pt = Math.max(0, Pbar) * 1e5;
  // relaxed toward the new porosity (half way each time) so squash and flow settle together instead of oscillating
  for (let k = 0; k < p.cellCount; k++) { const strain = Math.min(0.35, Math.max(0, Pt - p.P[k]) / PK.E), target = Math.max(0.12, 1 - (1 - p.epsB[k]) / (1 - strain)); p.eps[k] += 0.5 * (target - p.eps[k]); }
  p.updK();
}
function solvePuck(p, Pbar, Tc) {
  const { NX, NZ, K, wt, dz, o } = p, N = NX * NZ, mu = muWater(Tc), dx = (2 * PK.basketR) / NX, Pt = Math.max(0, Pbar) * 1e5;
  const ideal = o.ideal, pinhole = o.basket === "pressurised", P = p.P;
  const aE = new Float64Array(N), aW = new Float64Array(N), aN = new Float64Array(N), aS = new Float64Array(N), aP = new Float64Array(N), b = new Float64Array(N);
  const gTop = new Float64Array(NX), gBot = new Float64Array(NX);
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const k = j * NX + i, Kk = K[k] / mu;
    if (i < NX - 1) { const k2 = k + 1, K2 = K[k2] / mu, xf = Math.max(Math.abs(p.xc[i] + dx / 2), dx / 2), area = Math.PI * xf * (dz[i] + dz[i + 1]) / 2, g = (area / dx) * (2 * Kk * K2) / (Kk + K2); aE[k] = g; aW[k2] = g; }
    if (j < NZ - 1) { const k2 = k + NX, K2 = K[k2] / mu, g = (wt[i] / dz[i]) * (2 * Kk * K2) / (Kk + K2); aS[k] = g; aN[k2] = g; }
    if (j === 0) { const half = (Kk * wt[i]) / (dz[i] / 2), gs = p.refG * PK.screenRel * p.screenShare[i] * wt[i]; gTop[i] = ideal ? half : (half * gs) / (half + gs); }
    if (j === NZ - 1) { const half = (Kk * wt[i]) / (dz[i] / 2), gb = p.refG * PK.basketRel * p.basketShare[i] * wt[i]; gBot[i] = ideal ? half : (half * gb) / (half + gb); }
  }
  const Ah = (Math.PI * Math.pow(PK.pinholeMm / 1000, 2)) / 4, rho = 965, qOut = (Pc) => PK.pinholeCd * Ah * Math.sqrt((2 * Math.max(0, Pc)) / rho);
  const sor = (Pc) => {
    for (let k = 0; k < N; k++) { const i = k % NX, j = (k / NX) | 0; aP[k] = aE[k] + aW[k] + aN[k] + aS[k] + (j === 0 ? gTop[i] : 0) + (j === NZ - 1 ? gBot[i] : 0); b[k] = (j === 0 ? gTop[i] * Pt : 0) + (j === NZ - 1 ? gBot[i] * Pc : 0); }
    const w = 1.85, tol = Math.max(1, Pt) * 2e-6;
    for (let it = 0; it < 400; it++) {
      let dmax = 0;
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const k = j * NX + i; let s = b[k];
        if (i > 0) s += aW[k] * P[k - 1];
        if (i < NX - 1) s += aE[k] * P[k + 1];
        if (j > 0) s += aN[k] * P[k - NX];
        if (j < NZ - 1) s += aS[k] * P[k + NX];
        const nv = P[k] + w * (s / aP[k] - P[k]), d = Math.abs(nv - P[k]); if (d > dmax) dmax = d; P[k] = nv;
      }
      if (dmax < tol) break;
    }
    let q = 0; for (let i = 0; i < NX; i++) q += gBot[i] * (P[(NZ - 1) * NX + i] - Pc); return q;
  };
  // a pressurised basket: the chamber under the bed settles where what the bed passes equals what the pinhole passes
  let Pc = 0;
  if (!pinhole) sor(0);
  else { let lo = 0, hi = Pt; for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; if (sor(mid) > qOut(mid)) lo = mid; else hi = mid; } Pc = (lo + hi) / 2; sor(Pc); }
  p.Pc = Pc;
  let Q = 0;
  for (let i = 0; i < NX; i++) {
    for (let j = 0; j < NZ; j++) { const k = j * NX + i; p.Fz[k] = j < NZ - 1 ? aS[k] * (P[k] - P[k + NX]) : gBot[i] * (P[k] - Pc); p.Fx[k] = i < NX - 1 ? aE[k] * (P[k] - P[k + 1]) : 0; }
    p.Ft[i] = gTop[i] * (Pt - P[i]); p.Fb[i] = gBot[i] * (P[(NZ - 1) * NX + i] - Pc); Q += p.Fb[i];
  }
  p.Q = Math.max(0, Q * 1e6);
  if (Pbar > 0.05) p.G = p.Q / Pbar;
  return p.Q;
}
// one step of a shot at group pressure Pbar and water temperature Tc: the flow, then what dissolves, where it goes,
// and how the bed changes. Until the grounds have soaked up their fill (PK.retain g per g), nothing comes out.
function stepPuck(p, dt, Pbar, Tc) {
  const { NX, NZ, V, wt } = p, N = NX * NZ;
  // quasi-static: one squash update per step on the last pressures, then the flow
  compact(p, Pbar); solvePuck(p, Pbar, Tc);
  // a dry bed fills from the top: water is pushed only through the wetted depth (the Green-Ampt picture), so it
  // goes in faster while the front is shallow (capped at ten times the full bed's flow)
  if (p.wetFrac() < 1) { p.Q /= Math.max(0.1, p.wetFrac()); if (Pbar > 0.05) p.G = p.Q / Pbar; }
  const fT = Math.exp((Tc - PK.Tref) / 30);
  const inG = p.Q * dt; // water in = water out at steady flow (g, as ml)
  const wasWet = p.wetFrac() >= 1;
  if (!wasWet) p.wetG += inG;
  let outQ = 0, outSol = 0;
  // substeps so no cell's water is replaced more than about once per substep
  let rate = 0;
  for (let k = 0; k < N; k++) { const W = p.eps[k] * V[k]; const outF = Math.max(0, p.Fz[k]) + Math.max(0, p.Fx[k]) + (k % NX > 0 ? Math.max(0, -p.Fx[k - 1]) : 0) + ((k / NX | 0) > 0 ? Math.max(0, -p.Fz[k - NX]) : 0); rate = Math.max(rate, outF / W); }
  const nSub = wasWet ? Math.min(400, Math.max(1, Math.ceil(rate * dt * 1.2))) : 1, h = dt / nSub;
  const dm = new Float64Array(N), W = new Float64Array(N);
  for (let sub = 0; sub < nSub; sub++) {
    for (let k = 0; k < N; k++) {
      W[k] = p.eps[k] * V[k] * 1e6; // g of water in the pores
      const room = Math.max(0, 1 - p.sm[k] / W[k] / PK.csat);
      const df = Math.min(p.mf[k], PK.kf * fT * p.mf[k] * room * h), ds = Math.min(p.ms[k], p.ks * fT * p.ms[k] * room * h);
      p.mf[k] -= df; p.ms[k] -= ds; p.sm[k] += df + ds;
      p.epsB[k] = Math.min(0.85, p.epsB[k] + (PK.poreShare * (df + ds)) / (PK.rhoParticle * 1e6 * V[k]));
    }
    if (!wasWet) continue;
    dm.fill(0);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, fz = p.Fz[k] * 1e6, fx = p.Fx[k] * 1e6; // g of water per second
      if (j < NZ - 1) { const k2 = k + NX, m = fz > 0 ? fz * (p.sm[k] / W[k]) : fz * (p.sm[k2] / W[k2]); dm[k] -= m; dm[k2] += m; }
      else { const m = Math.max(0, fz) * (p.sm[k] / W[k]); dm[k] -= m; outSol += m * h; outQ += Math.max(0, fz) * h; }
      if (i < NX - 1) { const k2 = k + 1, m = fx > 0 ? fx * (p.sm[k] / W[k]) : fx * (p.sm[k2] / W[k2]); dm[k] -= m; dm[k2] += m; }
    }
    for (let k = 0; k < N; k++) p.sm[k] = Math.max(0, p.sm[k] + dm[k] * h);
  }
  // where the screen throws a jet harder than the top of the bed can take (the jets speed up as holes block: the same
  // flow through fewer holes), it digs in: fines are washed out of the top
  // cells under it (made up: above a dialled bed's own speed, at PK.keJet per second)
  // once a cell is washed out the jet works on the one below it: a crater digs down
  for (let i = 0; i < NX; i++) {
    const v = Math.max(0, p.Ft[i]) / wt[i] / Math.max(0.05, p.eps[i]), drive = (v / p.vRef) * (p.screenShare[i] / p.meanShare);
    if (drive <= 1) continue;
    let j = 0; while (j < NZ - 1 && p.dScale[j * NX + i] >= PK.dMax) j++;
    const k = j * NX + i; p.dScale[k] = Math.min(PK.dMax, p.dScale[k] + PK.keJet * (drive - 1) * dt);
  }
  p.t += dt;
  const Qml = wasWet ? outQ / dt : 0, sol = wasWet ? outSol : 0;
  return { Qml, tdsOut: Qml > 0 ? sol / dt / Qml / (1 + sol / dt / Qml) : 0, solublesOutG: sol };
}
