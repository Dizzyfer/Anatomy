// ===================== water that behaves like water =====================
// Two solvers. Near the hit: the exact answer of linear wave theory for a hole let go in an ocean of one depth, every wavelength travelling at its own speed
// (the method Ward and Asphaug used for impact tsunami). Across the globe: the long-wave equation stepped on a half-degree grid of the real oceans.
const GRAVW = 9.81;
function besselJ0(x) {
  const ax = Math.abs(x);
  if (ax < 8) { const y = x * x; return (57568490574.0 + y * (-13362590354.0 + y * (651619640.7 + y * (-11214424.18 + y * (77392.33017 + y * -184.9052456))))) / (57568490411.0 + y * (1029532985.0 + y * (9494680.718 + y * (59272.64853 + y * (267.8532712 + y))))); }
  const z = 8 / ax, y = z * z, xx = ax - 0.785398164;
  return Math.sqrt(0.636619772 / ax) * (Math.cos(xx) * (1 + y * (-0.1098628627e-2 + y * (0.2734510407e-4 + y * (-0.2073370639e-5 + y * 0.2093887211e-6)))) - z * Math.sin(xx) * (-0.1562499995e-1 + y * (0.1430488765e-3 + y * (-0.6911147651e-5 + y * (0.7621095161e-6 - y * 0.934935152e-7)))));
}
// the hole: a parabolic bowl Dw across and dc deep, with the water it pushed aside piled in a lip round it, so no water is made or lost. H is the depth of the sea.
function makeHole(Dw, dc, H) {
  const Rc = Dw / 2, Rd = Math.SQRT2 * Rc, Dc = Math.min(dc, H), kmax = 26 / Rc, kt = 9 / Rc, NQ = 220;
  const eta0 = (r) => (r < Rd ? -Dc * (1 - (r * r) / (Rc * Rc)) : 0);
  const F = (k) => { let s = 0; const dr = Rd / NQ; for (let i = 0; i < NQ; i++) { const r = (i + 0.5) * dr; s += eta0(r) * besselJ0(k * r) * r; } return s * dr * Math.exp(-(k * k) / (kt * kt)); };      // its spectrum, with the sharp edge of the lip rounded off
  const om = (k) => Math.sqrt(GRAVW * k * Math.tanh(k * H));
  return { Rc, Rd, Dc, H, kmax, eta0, F, om };
}
// the surface out to rMax at any time after the hole is let go: a table of J0 once, then one sum per frame
function makeRadial(hole, rMax, NR, NK) {
  NR = NR || 360; NK = NK || 720; const dk = hole.kmax / NK, W = new Float64Array(NK), OM = new Float64Array(NK), J = new Float32Array(NK * NR), C = new Float64Array(NK);
  for (let i = 0; i < NK; i++) { const k = (i + 0.5) * dk; W[i] = hole.F(k) * k * dk; OM[i] = hole.om(k); for (let j = 0; j < NR; j++) J[i * NR + j] = besselJ0((k * j * rMax) / (NR - 1)); }
  return { NR, rMax, eval(t, out, scale) { for (let i = 0; i < NK; i++) C[i] = W[i] * Math.cos(OM[i] * t) * scale; for (let j = 0; j < NR; j++) { let s = 0; for (let i = 0; i < NK; i++) s += C[i] * J[i * NR + j]; out[j] = s; } return out; } };
}
// the biggest the wave gets as it passes a point r from the hole (the envelope, so a crest is not missed between samples)
function wavePeak(hole, r) {
  const NK = Math.min(40000, Math.max(700, Math.ceil((hole.kmax * 4 * r) / Math.PI))), dk = hole.kmax / NK, A = new Float64Array(NK), OM = new Float64Array(NK);
  for (let i = 0; i < NK; i++) { const k = (i + 0.5) * dk; A[i] = hole.F(k) * k * dk * besselJ0(k * r); OM[i] = hole.om(k); }
  const t0 = (0.8 * r) / Math.sqrt(GRAVW * hole.H), t1 = r / (0.5 * Math.sqrt((GRAVW * hole.Rc) / 7)) + 4 * Math.sqrt(hole.Rc / GRAVW), NT = 300; let best = 0, tb = t0;
  for (let n = 0; n <= NT; n++) { const t = t0 + ((t1 - t0) * n) / NT; let c = 0, s = 0; for (let i = 0; i < NK; i++) { const ph = OM[i] * t; c += A[i] * Math.cos(ph); s += A[i] * Math.sin(ph); } const e = Math.hypot(c, s); if (e > best) { best = e; tb = t; } }
  return { a: best, t: tb };
}
// height against distance: worked out to 150 hole radii, and carried on beyond that at the rate it was falling off (between 1/sqrt(r) for a long wave and 1/r for a short one)
function waveLaw(hole) {
  const pts = []; for (const m of [3, 5, 9, 16, 28, 50, 90, 150]) { const r = m * hole.Rc, p = wavePeak(hole, r); pts.push([r, p.a, p.t]); }
  const n = pts.length, slope = Math.min(-0.5, Math.max(-1.1, Math.log(pts[n - 1][1] / pts[n - 3][1]) / Math.log(pts[n - 1][0] / pts[n - 3][0])));
  const at = (r) => { if (r <= pts[0][0]) return pts[0][1]; if (r >= pts[n - 1][0]) return pts[n - 1][1] * Math.pow(r / pts[n - 1][0], slope); for (let i = 1; i < n; i++) if (r <= pts[i][0]) { const f = Math.log(r / pts[i - 1][0]) / Math.log(pts[i][0] / pts[i - 1][0]); return Math.exp(Math.log(pts[i - 1][1]) * (1 - f) + Math.log(pts[i][1]) * f); } return 0; };
  const speed = pts[n - 1][0] / pts[n - 1][2];      // how fast the biggest part of it travels
  return { pts, slope, at, speed };
}
// ---- the oceans: depth (m, 0 on land) on a W x H grid of latitude and longitude, north at the top ----
function makeOcean(depth, W, H, latMax) {
  const N = W * H, RE = 6371e3, dph = Math.PI / H, dla = (2 * Math.PI) / W, cE = new Float32Array(N), cW = new Float32Array(N), cN = new Float32Array(N), cS = new Float32Array(N), wet = new Uint8Array(N), j0 = Math.ceil(((90 - latMax) / 180) * H), j1 = H - j0;
  let dt = 1e9; const lat = (j) => Math.PI / 2 - (j + 0.5) * dph;
  for (let j = j0; j < j1; j++) for (let i = 0; i < W; i++) { const c = j * W + i, h = depth[c]; if (h > 0) { wet[c] = 1; const cp = Math.cos(lat(j)), v = 1 / Math.sqrt(GRAVW * h * (1 / Math.pow(RE * dph, 2) + 1 / Math.pow(RE * cp * dla, 2))); if (v < dt) dt = v; } }
  dt *= 0.7;
  for (let j = j0; j < j1; j++) { const cp = Math.cos(lat(j)), cn = Math.cos(lat(j) + dph / 2), cs = Math.cos(lat(j) - dph / 2), kx = (GRAVW * dt * dt) / Math.pow(RE * cp * dla, 2), ky = (GRAVW * dt * dt) / (RE * RE * cp * dph * dph);
    for (let i = 0; i < W; i++) { const c = j * W + i; if (!wet[c]) continue; const e = j * W + ((i + 1) % W), w = j * W + ((i + W - 1) % W), n = c - W, s = c + W, h = depth[c];
      if (wet[e]) cE[c] = kx * 0.5 * (h + depth[e]); if (wet[w]) cW[c] = kx * 0.5 * (h + depth[w]); if (j > j0 && wet[n]) cN[c] = ky * cn * 0.5 * (h + depth[n]); if (j < j1 - 1 && wet[s]) cS[c] = ky * cs * 0.5 * (h + depth[s]); } }
  let a = new Float32Array(N), b = new Float32Array(N), t = 0;
  return { W, H, N, dt, wet, j0, j1, get eta() { return a; }, get t() { return t; },
    reset() { a.fill(0); b.fill(0); t = 0; },
    damp(list, k) { for (const c of list) { a[c] *= k; b[c] *= k; } },      // a shore takes energy out of a wave; a wall would send it all back
    // a hump of height amp and width sigma (m) at a place, let go from rest
    hump(latDeg, lonDeg, sigma, amp) { const f0 = (latDeg * Math.PI) / 180, l0 = (lonDeg * Math.PI) / 180; for (let j = j0; j < j1; j++) { const f = lat(j); if (Math.abs(f - f0) * RE > 5 * sigma) continue; for (let i = 0; i < W; i++) { const c = j * W + i; if (!wet[c]) continue; const l = -Math.PI + (i + 0.5) * dla, d = RE * Math.acos(Math.min(1, Math.sin(f) * Math.sin(f0) + Math.cos(f) * Math.cos(f0) * Math.cos(l - l0))); if (d < 5 * sigma) { a[c] += amp * Math.exp((-0.5 * d * d) / (sigma * sigma)); b[c] = a[c]; } } } },
    step(rows) { const r0 = rows ? Math.max(j0, rows[0]) : j0, r1 = rows ? Math.min(j1, rows[1]) : j1; for (let j = r0; j < r1; j++) { const o = j * W; for (let i = 0; i < W; i++) { const c = o + i; if (!wet[c]) continue; const v = a[c], e = a[i === W - 1 ? o : c + 1], w = a[i === 0 ? o + W - 1 : c - 1]; b[c] = 2 * v - b[c] + cE[c] * (e - v) + cW[c] * (w - v) + cN[c] * (a[c - W] - v) + cS[c] * (a[c + W] - v); } } const q = a; a = b; b = q; t += dt; } };
}

