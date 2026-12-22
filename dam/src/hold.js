// ===================== what holds the dam up: weight, the lake's push, and the water that gets underneath =====================
// Per metre of width, for one block of a concrete gravity dam: the standard gravity method. The push is half rho g H squared.
// The uplift runs from the lake's head at the heel to the river's at the toe, cut down at the line of drains. If the
// heel lifts, the crack fills with water at full pressure and the sum is done again.
const HD = { g: 9.81, rw: 1000, rc: 2400, crest: 102, top: 10, chute: 10, B: 82, drainX: 8, spill: 88, tail: 3 };
// the block's outline from its own foundation z0 up, heel at x = 0: area and the arm of its weight back from the toe
function section(z0, spill, B0) {
  const f = (HD.crest - z0) / HD.crest, B = (B0 || HD.B) * f, T = spill ? HD.spill : HD.crest, H = T - z0, t = Math.min(HD.top, B), n = 40; let A = 0, M = 0;
  for (let i = 0; i < n; i++) { const z = ((i + 0.5) * H) / n, zc = Math.max(0, H - (spill ? 4 : HD.chute)), w = z > zc ? t : t + (B - t) * (1 - z / Math.max(zc, 1e-6)), dA = (w * H) / n; A += dA; M += dA * (B - w / 2); }
  return { A, B, H, arm: A > 0 ? M / A : 0 };
}
// o: L lake level, z0 foundation level, tail river level, drains 0 to 1 (how well they work), phi friction angle (degrees), kh quake (g), scour m lost at the toe
function hold(o) {
  const g = HD.g, s = section(o.z0, o.spill, o.B0), B = Math.max(4, s.B - (o.scour || 0)), h = Math.max(0, o.L - o.z0), ht = Math.max(0, (o.tail === undefined ? HD.tail : o.tail) - o.z0), kh = o.kh || 0;
  const W = (HD.rc * g * s.A) / 1e6, P = (0.5 * HD.rw * g * (h * h - ht * ht)) / 1e6; // MN per metre
  const inert = kh * W, slosh = (kh * (7 / 12) * HD.rw * g * h * h) / 1e6; // Westergaard's added push in an earthquake
  let crack = 0, U = 0, Mu = 0, R = 0, xr = 0;
  for (let q = 0; q < 24; q++) {
    // head under the base, from the heel: full in any crack, then straight lines through the drains to the toe
    const xd = HD.drainX, hd = ht + (h - ht) * (1 - (o.drains === undefined ? 1 : o.drains) * 0.66) * (1 - xd / B), useD = crack < xd, n = 60; U = 0; Mu = 0;
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) * B) / n; let p; if (x < crack) p = h; else if (useD && x < xd) p = h + ((hd - h) * (x - crack)) / Math.max(1e-6, xd - crack); else { const x0 = useD ? xd : crack, p0 = useD ? hd : h; p = p0 + ((ht - p0) * (x - x0)) / Math.max(1e-6, B - x0); } const d = (HD.rw * g * p * B) / n / 1e6; U += d; Mu += d * (B - x); }
    R = W - U; const lost = o.scour || 0, M = W * (s.arm - lost) - Mu - (P * h) / 3 - inert * s.H * 0.38 - slosh * h * 0.4; xr = R > 0 ? M / R : 0;
    if (kh) break; /* shaking comes and goes too fast for the water to follow a crack */ const c2 = hclamp0(B - 3 * xr, 0, B); if (Math.abs(c2 - crack) < 0.05) break; crack += (c2 - crack) * 0.6;
  }
  const push = P + inert + slosh, grip = Math.max(0, R) * Math.tan((o.phi * Math.PI) / 180);
  return { W, U, P, push, grip, FS: push > 0 ? grip / push : 99, xr, B, crack, H: s.H, h };
}
const hclamp0 = (v, a, b) => Math.min(b, Math.max(a, v));
// ---------- the machines: a breaker opens, the turbines have nothing to push, and the gates have to close at some speed ----------
const PS = { L: 180, v: 7, a: 1000, Tm: 7, H: 93, Qmax: 1200 }; // penstock length and water speed, the speed of sound in it, the machine's own run-up time, seconds
const hammer = (Tc) => Math.min((2 * PS.L * PS.v) / (HD.g * Tc), (PS.a * PS.v) / HD.g); // metres of extra head: Michaud, never more than Joukowsky's instant closure
function overspeed(Tc) { let w = 1, m = 1; for (let t = 0; t < Tc + 5; t += 0.01) { const gate = Math.max(0, 1 - t / Tc); w += (0.01 * (gate - (w - 1) * 0.08)) / PS.Tm; m = Math.max(m, w); } return m; }
