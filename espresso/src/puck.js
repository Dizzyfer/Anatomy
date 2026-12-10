// ===================== the puck: a bed of ground coffee in a 58 mm basket, solved live =====================
// A 2D slice through the puck's diameter: NX columns across, NZ rows through the bed. Water flows by Darcy's law
// through each cell's permeability; the top is fed from the water above the puck through the shower screen, the bottom
// drains through the basket's holes (or a single pinhole in a pressurised basket). The flow out is summed column by
// column, each standing for its half-ring of the round puck, so a uniform bed gives Darcy's law for the whole disc.
// Permeability is Kozeny-Carman from the porosity and an effective grain size set by the grind and its share of
// fines (finer grinds carry more fines, after Mo et al.). One factor (PK.CAL) is fitted so that a dialled 18 g shot
// passes about 2 ml/s at 9 bar, as real shots do; it sits far below dry-bed values because wet coffee swells, fines
// move and the bed is squashed (see the README).
const PK = {
  basketR: 0.029, NX: 40, NZ: 20, rhoBed: 0.60, rhoParticle: 1.2, dFinesUm: 40, noise: 0.08, CAL: 1.0e-4,
  // screen and basket conductances relative to a dialled bed's own (made up), and the pressurised pinhole
  screenRel: 20, basketRel: 30, pinholeMm: 0.32, pinholeCd: 0.62,
  // the gap from the basket floor to the shower screen (made up so an 18 g basket takes 18 g and 22 g touches)
  clearMm: { precision18: 15, precision20: 16.5, stock: 14, pressurised: 13 },
};
// water viscosity, Pa s (Vogel-type fit, standard)
const muWater = (Tc) => 2.414e-5 * Math.pow(10, 247.8 / (Tc + 273.15 - 140));
function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const finesShare = (um) => Math.max(0.05, Math.min(0.4, 0.3 - (0.2 * (um - 300)) / 350));
function kc(eps, dUm) { const d = dUm * 1e-6; return (PK.CAL * d * d * eps * eps * eps) / (180 * (1 - eps) * (1 - eps)); }

function makePuck(opts) {
  const o = Object.assign({ doseG: 18, grindUm: 300, tiltMm: 0, distribution: "good", basket: "precision18", screen: "stock", scaleMonths: 0, seed: 1, noise: PK.noise, ideal: false }, opts || {});
  const NX = PK.NX, NZ = PK.NZ, N = NX * NZ, R = PK.basketR, dx = (2 * R) / NX;
  const rnd = rng(o.seed);
  const f = finesShare(o.grindUm), dEff = 1 / ((1 - f) / o.grindUm + f / PK.dFinesUm);
  const eps0 = 1 - PK.rhoBed / PK.rhoParticle;
  const L0 = ((o.doseG / PK.rhoBed) / (Math.PI * R * R * 1e4)) * 10; // mm
  const xc = [], heightMm = [], wt = [];
  for (let i = 0; i < NX; i++) {
    const x = -R + (i + 0.5) * dx; xc.push(x);
    heightMm.push(Math.max(0.3 * L0, L0 + (o.tiltMm * x) / (2 * R)));
    const a = Math.abs(x) - dx / 2, b = Math.abs(x) + dx / 2; wt.push((Math.PI * (b * b - Math.max(0, a) * Math.max(0, a) * Math.sign(a + 1e-12) * (a > 0 ? 1 : 0))) / 2);
  }
  // the middle two columns share the centre disc
  // porosity: the packing, a little uneven (seeded), clumps and voids if the grounds were not distributed
  const eps = new Float64Array(N);
  for (let k = 0; k < N; k++) eps[k] = eps0 * (1 + o.noise * (rnd() * 2 - 1));
  if (o.noise > 0) { const e2 = eps.slice(); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && ii < NX && jj >= 0 && jj < NZ) { s += e2[jj * NX + ii]; n++; } } eps[j * NX + i] = s / n; } }
  if (o.distribution === "none") for (let b = 0; b < 7; b++) {
    const ci = Math.floor(rnd() * NX), cj = Math.floor(rnd() * NZ), r = 1.5 + rnd() * 2, d = (rnd() < 0.5 ? -1 : 1) * 0.07;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (Math.hypot(i - ci, (j - cj) * 1.5) < r) eps[j * NX + i] = Math.min(0.75, Math.max(0.3, eps[j * NX + i] + d));
  }
  const K = new Float64Array(N);
  const p = { o, NX, NZ, cellCount: N, xc, heightMm, wt, eps, K, eps0, dEff, finesShare: f, L0,
    P: new Float64Array(N), qz: new Float64Array(N), qx: new Float64Array(N + NZ), extracted: new Float64Array(N),
    Q: 0, G: 0, Pc: 0, bottomQ: new Float64Array(NX) };
  const updK = () => { for (let k = 0; k < N; k++) K[k] = kc(p.eps[k], dEff * (p.dScale ? p.dScale[k] : 1)); };
  updK();
  p.updK = updK;
  // screen: how freely water reaches the top of each column (a share of the full screen conductance)
  const blocked = o.screen === "scaled" ? Math.max(0.5, scaleScreenBlockP(o.scaleMonths || 24)) : scaleScreenBlockP(o.scaleMonths);
  p.screenShare = xc.map((x) => {
    let s = o.screen === "precision" ? 1 : o.screen === "stock" ? 0.75 + 0.25 * (1 - (x / R) * (x / R)) : o.screen === "bent" ? Math.max(0.1, 1 + (0.9 * x) / R) : 1;
    if (blocked > 0 && rnd() < blocked) s *= 0.15;
    return s;
  });
  p.basketShare = xc.map((x) => (o.basket === "stock" && Math.abs(x) > 0.85 * R ? 0.5 : 1));
  // reference conductance of a dialled bed column, so the screen and basket are sized against it
  const ref = kc(eps0, 1 / ((1 - finesShare(300)) / 300 + finesShare(300) / PK.dFinesUm)) / (muWater(93) * 0.0114);
  // the linear system: unknown pressures (Pa) in every cell; conductances per unit length of slice
  p.solve = (PtopBar, Tc) => solvePuck(p, PtopBar, Tc, ref);
  p.flowAt = (Pbar) => p.G * Math.max(0, Pbar);
  p.fields = () => { const speed = new Float64Array(N); for (let k = 0; k < N; k++) speed[k] = Math.hypot(p.qz[k], p.qx[k]); return { P: Array.from(p.P, (v) => v / 1e5), speed: Array.from(speed), extracted: Array.from(p.extracted) }; };
  p.bottomFlux = () => Array.from(p.bottomQ);
  return p;
}
const scaleScreenBlockP = (months) => Math.min(0.7, Math.max(0, months || 0) / 48);
function solvePuck(p, PtopBar, Tc, ref) {
  const { NX, NZ, K, heightMm, o } = p, mu = muWater(Tc), dx = (2 * PK.basketR) / NX, Pt = Math.max(0, PtopBar) * 1e5;
  const ideal = o.ideal, gS = ref * PK.screenRel, gB = ref * PK.basketRel, pinhole = o.basket === "pressurised";
  const P = p.P, idx = (i, j) => j * NX + i;
  // conductance between two cells: harmonic mean of K over the distance between their centres
  const dzOf = (i) => heightMm[i] / 1000 / NZ;
  // coefficients
  const N = NX * NZ, aE = new Float64Array(N), aW = new Float64Array(N), aN = new Float64Array(N), aS = new Float64Array(N), aP = new Float64Array(N), b = new Float64Array(N);
  const gTop = new Float64Array(NX), gBot = new Float64Array(NX);
  for (let i = 0; i < NX; i++) {
    const dz = dzOf(i);
    for (let j = 0; j < NZ; j++) {
      const k = idx(i, j), Kk = K[k] / mu;
      if (i < NX - 1) { const k2 = idx(i + 1, j), K2 = K[k2] / mu, dz2 = dzOf(i + 1), face = (dz + dz2) / 2, g = (face / dx) * (2 * Kk * K2) / (Kk + K2); aE[k] = g; aW[k2] = g; }
      if (j < NZ - 1) { const k2 = idx(i, j + 1), K2 = K[k2] / mu, g = (dx / dz) * (2 * Kk * K2) / (Kk + K2); aS[k] = g; aN[k2] = g; }
      if (j === 0) { const half = (Kk * dx) / (dz / 2); const gs = ideal ? Infinity : gS * p.screenShare[i] * dx; gTop[i] = ideal ? half : (half * gs) / (half + gs); }
      if (j === NZ - 1) { const half = (Kk * dx) / (dz / 2); const gb = ideal ? Infinity : gB * p.basketShare[i] * dx; gBot[i] = ideal ? half : (half * gb) / (half + gb); }
    }
  }
  // the pressurised basket: every column drains into one chamber that empties through the pinhole
  let Pc = pinhole ? Math.max(0, p.Pc || Pt * 0.9) : 0;
  const Ah = (Math.PI * Math.pow(PK.pinholeMm / 1000, 2)) / 4, rho = 965;
  for (let outer = 0; outer < (pinhole ? 30 : 1); outer++) {
    for (let k = 0; k < N; k++) { const i = k % NX, j = (k / NX) | 0; aP[k] = aE[k] + aW[k] + aN[k] + aS[k] + (j === 0 ? gTop[i] : 0) + (j === NZ - 1 ? gBot[i] : 0); b[k] = (j === 0 ? gTop[i] * Pt : 0) + (j === NZ - 1 ? gBot[i] * Pc : 0); }
    // SOR, warm-started from the last solution
    const w = 1.85;
    for (let it = 0; it < 400; it++) {
      let dmax = 0;
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const k = j * NX + i;
        let s = b[k];
        if (i > 0) s += aW[k] * P[k - 1];
        if (i < NX - 1) s += aE[k] * P[k + 1];
        if (j > 0) s += aN[k] * P[k - NX];
        if (j < NZ - 1) s += aS[k] * P[k + NX];
        const nv = P[k] + w * (s / aP[k] - P[k]), d = Math.abs(nv - P[k]);
        if (d > dmax) dmax = d;
        P[k] = nv;
      }
      if (dmax < 1e-3 * Math.max(1, Pt) * 1e-3) break;
    }
    if (!pinhole) break;
    // flow into the chamber against what the pinhole passes at Pc: adjust Pc toward balance
    let qIn = 0; for (let i = 0; i < NX; i++) qIn += gBot[i] * (P[(NZ - 1) * NX + i] - Pc) / dx * p.wt[i];
    const qOut = (Pc) => PK.pinholeCd * Ah * Math.sqrt((2 * Math.max(0, Pc)) / rho);
    // secant-free relaxation: find Pc in [0, Pt] so that qOut(Pc) matches the bed's flow at that Pc (monotone)
    const target = qIn, PcNew = Math.min(Pt, (rho / 2) * Math.pow(target / (PK.pinholeCd * Ah), 2));
    if (Math.abs(PcNew - Pc) < 1) { Pc = PcNew; break; }
    Pc = 0.5 * Pc + 0.5 * PcNew;
  }
  p.Pc = Pc;
  // fluxes: vertical (m/s) at each cell's lower face, sideways at its east face, and the flow out of each column
  let Q = 0;
  for (let i = 0; i < NX; i++) {
    const dz = dzOf(i);
    for (let j = 0; j < NZ; j++) {
      const k = j * NX + i;
      p.qz[k] = j < NZ - 1 ? (aS[k] * (P[k] - P[k + NX])) / dx : (gBot[i] * (P[k] - Pc)) / dx;
      p.qx[k] = i < NX - 1 ? (aE[k] * (P[k] - P[k + 1])) / dz : 0;
    }
    const qb = (gBot[i] * (P[(NZ - 1) * NX + i] - Pc)) / dx;
    p.bottomQ[i] = qb; Q += qb * p.wt[i];
  }
  p.Q = Q * 1e6; // ml/s
  p.G = PtopBar > 0 ? p.Q / PtopBar : p.G;
  return p.Q;
}
