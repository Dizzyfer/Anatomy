// ===================== the wave coming ashore =====================
// The shallow-water equations in one line across the shore, solved so that steep fronts turn into breaking walls of water (bores), dry land can get wet and
// drain again, and rough ground slows the flow. This is the standard way a tsunami's run-up is worked out. The shore itself is a plain one: see makeShore.
// A shore to run it on: flat sea bed at depth d0, shelving up at one in 50 to the waterline, then land rising steadily. Lengths in metres, x from the seaward edge.
// The slopes do not change with how much of it is shown, so the answer does not depend on the size of the picture.
const SEA_SLOPE = 1 / 50, LAND_SLOPE = 1 / 150;
function makeShore(W, d0, landSlope, N) {
  const dx = W / N, z = new Float64Array(N), x0 = (0.15 * d0) / SEA_SLOPE, xs = x0 + d0 / SEA_SLOPE;
  for (let i = 0; i < N; i++) { const x = (i + 0.5) * dx; z[i] = x < x0 ? -d0 : x < xs ? -d0 * (1 - (x - x0) / (xs - x0)) : (x - xs) * landSlope; }
  return { W, N, dx, z, xs, d0, landSlope };
}
function makeSurf(shore, nSea, nLand) {
  const N = shore.N, dx = shore.dx, z = shore.z, g = 9.81, h = new Float64Array(N), hu = new Float64Array(N), Fh = new Float64Array(N + 1), FmL = new Float64Array(N + 1), FmR = new Float64Array(N + 1), maxD = new Float64Array(N), maxU = new Float64Array(N), EPS = 1e-3;
  for (let i = 0; i < N; i++) h[i] = Math.max(0, -z[i]);
  const S = { h, hu, maxD, maxU, t: 0, reach: 0, runup: 0, in0: 0,
    // one step of at most dtMax; wave(t) is the height of the sea at the seaward edge
    step(dtMax, wave) {
      let sm = 1e-6; for (let i = 0; i < N; i++) if (h[i] > EPS) { const c = Math.abs(hu[i] / h[i]) + Math.sqrt(g * h[i]); if (c > sm) sm = c; }
      const dt = Math.min(dtMax, (0.45 * dx) / sm), eta = wave(S.t + dt), d0 = shore.d0; h[0] = Math.max(0.05, d0 + eta); hu[0] = h[0] * eta * Math.sqrt(g / d0);      // the wave is fed in at the seaward edge
      for (let i = 0; i < N - 1; i++) {
        const zs = Math.max(z[i], z[i + 1]), hl = Math.max(0, h[i] + z[i] - zs), hr = Math.max(0, h[i + 1] + z[i + 1] - zs), ul = h[i] > EPS ? hu[i] / h[i] : 0, ur = h[i + 1] > EPS ? hu[i + 1] / h[i + 1] : 0;
        let fh = 0, fm = 0;
        if (hl > 0 || hr > 0) { const cl = Math.sqrt(g * hl), cr = Math.sqrt(g * hr), sl = hl > 0 ? (hr > 0 ? Math.min(ul - cl, ur - cr) : ul - cl) : ur - 2 * cr, sr = hr > 0 ? (hl > 0 ? Math.max(ul + cl, ur + cr) : ur + cr) : ul + 2 * cl, f1l = hl * ul, f2l = hl * ul * ul + 0.5 * g * hl * hl, f1r = hr * ur, f2r = hr * ur * ur + 0.5 * g * hr * hr;
          if (sl >= 0) { fh = f1l; fm = f2l; } else if (sr <= 0) { fh = f1r; fm = f2r; } else { const k = 1 / (sr - sl); fh = (sr * f1l - sl * f1r + sl * sr * (hr - hl)) * k; fm = (sr * f2l - sl * f2r + sl * sr * (hr * ur - hl * ul)) * k; } }
        Fh[i + 1] = fh; FmL[i + 1] = fm + 0.5 * g * (h[i] * h[i] - hl * hl); FmR[i + 1] = fm + 0.5 * g * (h[i + 1] * h[i + 1] - hr * hr);
      }
      Fh[N] = 0; FmL[N] = 0.5 * g * h[N - 1] * h[N - 1]; const k = dt / dx; let far = -1;
      for (let i = 1; i < N; i++) {
        h[i] -= k * (Fh[i + 1] - Fh[i]); hu[i] -= k * (FmL[i + 1] - FmR[i]);
        if (h[i] < EPS) { if (h[i] < 0) h[i] = 0; hu[i] = 0; continue; }
        const u = hu[i] / h[i], n = z[i] > 0 ? nLand : nSea; hu[i] /= 1 + (dt * g * n * n * Math.abs(u)) / Math.pow(h[i], 4 / 3);
        if (z[i] > 0) { if (h[i] > maxD[i]) maxD[i] = h[i]; const au = Math.abs(hu[i] / h[i]); if (h[i] > 0.3 && au > maxU[i]) maxU[i] = au; if (h[i] > 0.05) far = i; }
      }
      if (far >= 0) { const x = (far + 0.5) * dx - shore.xs; if (x > S.reach) { S.reach = x; S.runup = z[far] + h[far]; } }
      S.t += dt; return dt;
    } };
  return S;
}
// what arrives: a short train of waves of period T, building to height A and dying away, crest first
const waveTrain = (A, T) => (t) => A * Math.exp(-Math.pow((t - 2.2 * T) / (1.3 * T), 2)) * Math.sin((2 * Math.PI * (t - 2.2 * T)) / T + Math.PI / 2);
// lay out a shore and a block to show it in, for a wave of height Ac (m) arriving in water hc deep with period T
function planCoast(Ac, hc, T) {
  let d0 = Math.max(8, hc); for (let i = 0; i < 6; i++) d0 = Math.max(8, 3 * Ac * Math.pow(hc / d0, 0.25)); if (d0 > hc) d0 = Math.max(hc, 2.2 * Ac);
  const A0 = Ac * Math.pow(hc / d0, 0.25), slope = LAND_SLOPE, Rest = 3 * A0, Xest = Rest / slope, lam = T * Math.sqrt(9.81 * d0), xs = (1.15 * d0) / SEA_SLOPE;
  const up = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m <= 1 ? 1 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 3 ? 3 : m <= 5 ? 5 : m <= 7.5 ? 7.5 : 10) * e; };
  return { W: xs + Math.max(400, Xest), d0, A0, slope, T, lam, Rest, xs, up };
}

