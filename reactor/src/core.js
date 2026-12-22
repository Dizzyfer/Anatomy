// ===================== the core: neutrons, xenon, steam and rods, from the bottom of the core to the top =====================
// One dimension, in slices 0.25 m thick for the RBMK. Every slice has its own neutron level, six groups of delayed neutrons,
// iodine and xenon, fuel temperature, water enthalpy and steam. Neutrons leak from slice to slice (one-group diffusion,
// stepped implicitly). Reactivity is counted in dollars: one dollar is the share of neutrons that come late.
// Nothing in here knows what is supposed to happen: a positive scram, or a runaway, is only ever the sum of the slices.
const KIN = { // six delayed groups for U-235 (Keepin): share of the total, and decay constant per second
  b: [0.033, 0.219, 0.196, 0.395, 0.115, 0.042], l: [0.0124, 0.0305, 0.111, 0.301, 1.14, 3.01] };
const XE = { lI: 2.93e-5, lX: 2.11e-5, gI: 0.0639, gX: 0.00237 }; // iodine-135 and xenon-135 decay and fission yields
const HSAT = { hf: 1262, hfg: 1511, rl: 742, rg: 36, cp: 5.3 }; // water at 6.9 MPa: kJ/kg, kg/m3, kJ/kg K
const CORES = {
  rbmk: { name: "RBMK-1000", NZ: 28, H: 7, ext: 0.5, P0: 3200, beta: 0.0048, gen: 0.17, M2: 0.019, W0: 10400, hin0: 1262 - 78, tin: 270, area: 3.5,
    voidB: 4.7, dopp: -0.0025, fuelC: 65, tau: 10, xeB: 5.2, burn: 1.6e-4, slip: 1.5, rods: 187, inD: 0.64, rodW: 0.1, waterW: 0.06, scramT: 18, disp: [1.25, 5.75], orm0: 29, peak: 2 },
  pwr: { name: "PWR", NZ: 28, H: 3.66, ext: 0.1, P0: 3400, beta: 0.0065, gen: 0.0035, M2: 0.006, W0: 17500, hin0: 1300, tin: 292, area: 5.0,
    voidB: -26, modB: -0.075, dopp: -0.0042, fuelC: 39, tau: 4.5, xeB: 4.0, burn: 7e-5, slip: 1.2, rods: 53, inD: 0.6, rodW: 0.25, waterW: 0, scramT: 2.2, disp: null, orm0: 4, peak: 1.7 },
};
const cclamp = (v, a, b) => Math.min(b, Math.max(a, v));
// what a rod does to each slice when its absorber is in by d (0 to 1 of the core's height): the share of the slice that
// holds absorber, and the share that holds water where the graphite displacer has left (or not yet reached)
function rodSlices(T, d, fix) {
  const N = T.NZ, H = T.H, dz = H / N, tip = H - d * H, ab = new Float64Array(N), wa = new Float64Array(N);
  const cover = (z0, z1, a, b) => Math.max(0, Math.min(z1, b) - Math.max(z0, a)) / dz;
  for (let i = 0; i < N; i++) {
    const z0 = i * dz, z1 = z0 + dz; ab[i] = cover(z0, z1, tip, H + 9);
    if (T.disp) { // the displacer hangs under the absorber: with the rod right out it sits centred, with water above and below
      const lo = fix ? -9 : T.disp[0] - d * H, hi = fix ? tip : T.disp[1] - d * H;
      wa[i] = cclamp(1 - ab[i] - cover(z0, z1, lo, hi), 0, 1);
    }
  }
  return { ab, wa };
}
function makeCore(kind, o) {
  o = Object.assign({ void: null, rodFix: false, fast: false, scramT: null }, o || {});
  const T = CORES[kind], N = T.NZ, dz = T.H / N, voidB = o.void === null ? T.voidB : o.void;
  const F = () => new Float64Array(N), S = { kind, T, o, n: F(), C: KIN.b.map(F), I: F(), X: F(), Tf: F(), h: F(), a: F(), k: F(), t: 0, nin: 40, inD: 0, outD: 0, fastD: 0, flow: 1, hin: T.hin0, k0: 0, P: 1, rho: 0, scramAt: null, Tw: F() };
  const L = T.M2 / T.beta / (dz * dz), edge = 1 / (0.5 + T.ext / dz); // leakage, and what gets out of the two ends
  const A = F(), B = F(), G = F(), Dv = F(), tmp = F();
  // reactivity of each slice in dollars, apart from leakage
  const rodAt = (nb, inD, outD) => {
    const b = rodSlices(T, inD, o.rodFix), u = rodSlices(T, outD, o.rodFix), nu = T.rods - nb, r = F();
    for (let i = 0; i < N; i++) r[i] = -(nb * (b.ab[i] * T.rodW + b.wa[i] * T.waterW) + nu * (u.ab[i] * T.rodW + u.wa[i] * T.waterW)) - (o.fast ? 24 * T.rodW * S.fastD : 0);
    return r;
  };
  S.inD = T.inD; let rodR = rodAt(40, T.inD, 0), rodKey = "";
  S.reactivity = () => {
    const key = S.nin.toFixed(4) + "|" + S.inD.toFixed(5) + "|" + S.outD.toFixed(5) + "|" + S.fastD.toFixed(4); if (key !== rodKey) { rodKey = key; rodR = rodAt(S.nin, S.inD, S.outD); }
    for (let i = 0; i < N; i++) S.k[i] = S.k0 + rodR[i] + voidB * S.a[i] + (T.modB ? T.modB * (S.Tw[i] - 308) : 0) + T.dopp * (S.Tf[i] - 700) - T.xeB * S.X[i];
    return S.k;
  };
  const tri = (diag, rhs, out) => { // solve diag*x - L*neighbours = rhs
    let cp = 0; for (let i = 0; i < N; i++) { const m = diag[i] - (i ? L * G[i - 1] : 0); G[i] = L / m; Dv[i] = (rhs[i] + (i ? L * Dv[i - 1] : 0)) / m; }
    out[N - 1] = Dv[N - 1]; for (let i = N - 2; i >= 0; i--) out[i] = Dv[i] + G[i] * out[i + 1]; return cp;
  };
  const lap = (i) => L * ((i ? 1 : edge) + (i < N - 1 ? 1 : edge));
  const quality = (h) => Math.max(0, (h - HSAT.hf) / HSAT.hfg);
  const voidOf = kind === "pwr" ? (h) => { const x = Math.max(0, (h - 1620) / 980); return x <= 0 ? 0 : 1 / (1 + ((1 - Math.min(x, 0.99)) / Math.min(x, 0.99)) * 0.17 * T.slip); }
    : (h) => { const x = Math.min(0.99, quality(h)); return x <= 0 ? 0 : 1 / (1 + ((1 - x) / x) * (HSAT.rg / HSAT.rl) * T.slip); };
  S.meanPower = () => { let s = 0; for (let i = 0; i < N; i++) s += S.n[i]; return s / N; };
  // everything but the neutrons settled at power p for the present shape
  const settle = (p) => {
    const m = S.meanPower() || 1; let h = S.hin;
    for (let i = 0; i < N; i++) { S.n[i] *= p / m; h += (S.n[i] * T.P0 * 1000) / N / (T.W0 * S.flow); S.h[i] = h; S.a[i] = voidOf(h); S.Tw[i] = T.tin + (h - S.hin) / HSAT.cp; S.Tf[i] = Math.min(T.tin + 15, 285) + ((S.n[i] * T.P0) / T.fuelC) * T.tau; }
  };
  // the reactivity of the whole core as it stands (dollars above critical), by inverse iteration on the shape
  S.eigen = (iters) => {
    let mu = 0; S.reactivity();
    let shift = -1e9; for (let i = 0; i < N; i++) shift = Math.max(shift, S.k[i]); shift += 0.5;
    for (let q = 0; q < (iters || 12); q++) { for (let i = 0; i < N; i++) A[i] = lap(i) + shift - S.k[i]; tri(A, S.n, tmp); let s0 = 0, s1 = 0; for (let i = 0; i < N; i++) { s0 += S.n[i] * tmp[i]; s1 += tmp[i] * tmp[i]; } mu = shift - s0 / s1; const p = S.meanPower(); let m = 0; for (let i = 0; i < N; i++) m += tmp[i]; m /= N; for (let i = 0; i < N; i++) S.n[i] = (tmp[i] / m) * p; }
    return mu;
  };
  // pull or push in as many rods as it takes for the core to be exactly critical at power p with the xenon it has. Returns how many are in, or -1 if it can't be done
  S.balance = (p) => {
    let lo = 0, hi = T.rods, e = 0;
    const at = (d) => { S.nin = d; for (let q = 0; q < 10; q++) { settle(p); e = S.eigen(6); } return e; };
    if (at(0) < 0) { S.nin = 0; return -1; }
    for (let q = 0; q < 22; q++) { const m = (lo + hi) / 2; if (at(m) > 0) lo = m; else hi = m; }
    settle(p); S.steady(p); return S.nin;
  };
  S.steady = (p) => { settle(p); for (let j = 0; j < 6; j++) for (let i = 0; i < N; i++) S.C[j][i] = (KIN.b[j] * S.n[i]) / KIN.l[j]; S.P = p; S.reactivity(); };
  S.xeSteady = () => { if (kind === "pwr") { S.I.fill(1); S.X.fill(1); return; } for (let i = 0; i < N; i++) { S.I[i] = S.n[i]; S.X[i] = ((XE.gI + XE.gX) * S.n[i]) / ((XE.lX + T.burn * S.n[i]) * XNORM); } };
  // xenon in units of what a slice at full power settles to
  const XNORM = (XE.gI + XE.gX) / (XE.lX + T.burn);
  S.xeStep = (dt) => { if (kind === "pwr") return; const m = Math.max(1, Math.ceil(dt / 120)), d = dt / m; for (let q = 0; q < m; q++) for (let i = 0; i < N; i++) { S.X[i] += d * ((XE.gI * XE.lI * (S.I[i] / XE.lI) + XE.gX * S.n[i]) / XNORM - (XE.lX + T.burn * S.n[i]) * S.X[i]); S.I[i] += d * XE.lI * (S.n[i] - S.I[i]); } };
  // the operating reactivity margin: how many fully inserted rods the regulating rods are worth where they stand
  S.orm = () => { // each slice of rod counts by the square of the neutron level there, as it does in a real core
    const b = rodSlices(T, S.inD, o.rodFix); let s = 0, w = 0; for (let i = 0; i < N; i++) { const z = Math.sin((Math.PI * (i + 0.5 + T.ext / dz)) / (N + (2 * T.ext) / dz)), q = z * z; s += b.ab[i] * q; w += q; } return (S.nin * s) / w; };
  S.enth = () => { let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, S.Tf[i]); return 0.3 * (285 + (m - 285) * T.peak); }; // J/g in the hottest pellet
  // one step of real time: neutrons (implicit), delayed neutrons, fuel, water
  S.step = (dt) => {
    S.reactivity(); const g = T.gen / dt;
    for (let i = 0; i < N; i++) { let s = 0; for (let j = 0; j < 6; j++) s += KIN.l[j] * S.C[j][i]; A[i] = g + 1 - S.k[i] + lap(i); B[i] = g * S.n[i] + s + 1e-9; }
    tri(A, B, S.n);
    for (let i = 0; i < N; i++) {
      const n = (S.n[i] = Math.max(1e-12, S.n[i])); for (let j = 0; j < 6; j++) S.C[j][i] = (S.C[j][i] + dt * KIN.b[j] * n) / (1 + dt * KIN.l[j]);
    }
    // heat: 95 % made in the fuel, the rest straight into the graphite and water; the fuel passes it on with its own time constant
    let hi = S.hin; const W = T.W0 * Math.max(0.02, S.flow), QN = (T.P0 * 1000) / N, base = Math.min(T.tin + 15, 285), dec = S.decay || 0;
    for (let i = 0; i < N; i++) {
      const q = ((S.Tf[i] - base) * T.fuelC) / (T.tau * (1 + 9 * cclamp((S.a[i] - 0.86) / 0.08, 0, 1))) / T.P0, qw = QN * (q * 0.95 + S.n[i] * 0.05);
      S.Tf[i] += (dt * (S.n[i] + dec - q) * T.P0) / T.fuelC; S.q = q;
      const M = T.area * dz * (HSAT.rl * (1 - S.a[i]) + HSAT.rg * S.a[i]), r = (dt * W) / M;
      S.h[i] = (S.h[i] + r * hi + (dt * qw) / M) / (1 + r); hi = S.h[i]; S.a[i] = voidOf(S.h[i]); S.Tw[i] = T.tin + Math.min(kind === "pwr" ? 60 : 15, (S.h[i] - S.hin) / HSAT.cp);
    }
    const p0 = S.P; S.P = S.meanPower(); S.t += dt; S.period = S.P > p0 * 1.000001 ? dt / Math.log(S.P / p0) : Infinity; return S;
  };
  // rods on the move: the button sends every rod down together
  S.scram = () => { if (S.scramAt === null) S.scramAt = S.t; };
  S.moveRods = (dt) => { if (S.scramAt === null) return; const v = dt / (o.scramT || T.scramT); S.inD = Math.min(1, S.inD + v); S.outD = Math.min(1, S.outD + v); if (o.fast) S.fastD = Math.min(1, S.fastD + dt / 2.4); };
  // a fresh core at full power: xenon settled, rods at their normal margin, and k0 (the fuel's own excess) set so that it is critical
  S.fresh = () => {
    for (let i = 0; i < N; i++) S.n[i] = Math.sin((Math.PI * (i + 0.5)) / N); S.nin = 1; settle(1); S.nin = T.orm0 / S.orm();
    for (let q = 0; q < 40; q++) { settle(1); S.xeSteady(); const e = S.eigen(kind === "pwr" ? 60 : 6); S.k0 -= e; }
    S.steady(1); return S;
  };
  S.fresh(); return S;
}
