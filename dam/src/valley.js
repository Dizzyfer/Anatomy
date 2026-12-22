// ===================== the valley and the water in it: the shallow-water equations on an 8 m grid, in two dimensions =====================
// The lake at the dam, the breach, the bore and the town are all the same water. HLL fluxes, with the bed handled so that still water stays
// still (Audusse), and Manning friction. The near side of the valley is cut away along y = 90, and nothing crosses the cut.
const VG = { NX: 225, NY: 38, dx: 8, x0: -320, y0: -214, cut: 90, n: 0.04 };
const vnoise = (x, y) => Math.sin(x * 0.021 + 1.3) * Math.cos(y * 0.027 - 0.4) + 0.5 * Math.sin(x * 0.047 - y * 0.039 + 2) + 0.25 * Math.sin(x * 0.11 + y * 0.093);
const river = (x) => { const k = Math.max(0, x - 140) / 1200, r = Math.min(1, Math.max(0, x - 140) / 260); return 12 - 46 * r * Math.sin(k * 7.4) - 26 * r; };
const floorHalf = (x) => (x < 90 ? 82 : 82 + 34 * Math.min(1, (x - 90) / 330));
// the ground, metres above the foot of the dam
function groundAt(x, y) {
  const bed = -0.006 * Math.max(0, x - 80), c = x < 90 ? 8 : river(x), d = y - c, ad = Math.abs(d), cut2 = Math.max(0, Math.min(1, (ad - 17) / 9)), ch = x < 80 ? 0 : 5.5 * cut2; // the river's bed, then its banks
  const w = d < 0 ? Math.max(0, -d - floorHalf(x)) : Math.max(0, d - floorHalf(x) - 60), cap = (x < 60 ? 150 : 150 - 78 * Math.min(1, (x - 60) / 700)) + 9 * vnoise(x, y), rise = w * (1.36 - 0.55 * Math.min(1, Math.max(0, x - 90) / 420));
  return bed + ch + Math.min(cap, rise + (w > 0 ? 2.2 * vnoise(x * 2, y * 2) * Math.min(1, w / 25) : 0));
}
function makeValley() {
  const { NX, NY, dx } = VG, N = NX * NY, F = () => new Float64Array(N), V = { NX, NY, z: F(), h: F(), qx: F(), qy: F(), peak: F(), t: 0, lake: 96, src: [], i0: 0 };
  const at = (i, j) => j * NX + i; V.at = at; V.X = (i) => VG.x0 + (i + 0.5) * dx; V.Y = (j) => VG.y0 + (j + 0.5) * dx;
  V.cell = (x, y) => at(Math.max(0, Math.min(NX - 1, Math.floor((x - VG.x0) / dx))), Math.max(0, Math.min(NY - 1, Math.floor((y - VG.y0) / dx))));
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) V.z[at(i, j)] = groundAt(V.X(i), V.Y(j));
  const base = V.z.slice(), dh = F(), dqx = F(), dqy = F(), g = 9.81;
  V.iDam0 = Math.round((0 - VG.x0) / dx); V.iDam1 = V.iDam0 + 10; V.base = base;
  V.wall = (j0, j1, up) => { for (let j = j0; j < j1; j++) for (let i = V.iDam0; i < V.iDam1; i++) V.z[at(i, j)] = up ? 400 : base[at(i, j)] + 6 + 5 * (vnoise(i * 40, j * 55) + 1); };
  V.fill = (L) => { V.lake = L; for (let j = 0; j < NY; j++) for (let i = 0; i < V.iDam0; i++) { const k = at(i, j); V.h[k] = Math.max(0, L - V.z[k]); V.qx[k] = V.qy[k] = 0; } };
  V.dry = () => { V.h.fill(0); V.qx.fill(0); V.qy.fill(0); V.peak.fill(0); for (let j = 0; j < NY; j++) for (let i = V.iDam1; i < NX; i++) { const k = at(i, j), x = V.X(i), bed = -0.006 * Math.max(0, x - 80); V.h[k] = Math.max(0, bed + 3 - V.z[k]); V.qx[k] = V.h[k] > 1 ? V.h[k] * 2 : 0; } };
  const flux = (hl, ul, vl, hr, ur, vr, o) => { // HLL across one face: water, momentum along it, momentum across it
    if (hl < 1e-4 && hr < 1e-4) { o[0] = o[1] = o[2] = 0; return; }
    const cl = Math.sqrt(g * hl), cr = Math.sqrt(g * hr), sl = hl < 1e-4 ? ur - 2 * cr : Math.min(ul - cl, ur - cr), sr = hr < 1e-4 ? ul + 2 * cl : Math.max(ul + cl, ur + cr);
    const f0 = hl * ul, f1 = hl * ul * ul + 0.5 * g * hl * hl, g0 = hr * ur, g1 = hr * ur * ur + 0.5 * g * hr * hr;
    if (sl >= 0) { o[0] = f0; o[1] = f1; } else if (sr <= 0) { o[0] = g0; o[1] = g1; } else { const d = 1 / (sr - sl); o[0] = (sr * f0 - sl * g0 + sl * sr * (hr - hl)) * d; o[1] = (sr * f1 - sl * g1 + sl * sr * (hr * ur - hl * ul)) * d; }
    o[2] = o[0] > 0 ? o[0] * vl : o[0] * vr;
  };
  const o3 = [0, 0, 0]; let smax = 30;
  const sub = (dt) => {
    const { z, h, qx, qy } = V, k0 = dt / dx; dh.fill(0); dqx.fill(0); dqy.fill(0); let s = 1;
    for (let j = 0; j < NY; j++) for (let i = V.i0; i <= NX; i++) { // faces across the valley
      const r = i < NX ? at(i, j) : -1, l = i > V.i0 ? at(i - 1, j) : -1; let zl, hl, ul, vl, zr, hr, ur, vr;
      if (r >= 0) { hr = h[r]; zr = z[r]; ur = hr > 1e-3 ? qx[r] / hr : 0; vr = hr > 1e-3 ? qy[r] / hr : 0; } if (l >= 0) { hl = h[l]; zl = z[l]; ul = hl > 1e-3 ? qx[l] / hl : 0; vl = hl > 1e-3 ? qy[l] / hl : 0; }
      if (l < 0) { zl = zr; vl = 0; if (V.i0) { hl = hr; ul = -ur; } else { hl = Math.max(0, V.lake - zr); ul = ur; } } if (r < 0) { zr = zl; hr = hl; ur = Math.max(0, ul); vr = vl; }
      if (hl < 1e-4 && hr < 1e-4) continue; const zf = Math.max(zl, zr), a = Math.max(0, hl + zl - zf), b = Math.max(0, hr + zr - zf); flux(a, ul, vl, b, ur, vr, o3);
      if (l >= 0) { dh[l] -= o3[0]; dqx[l] -= o3[1] + 0.5 * g * (hl * hl - a * a); dqy[l] -= o3[2]; } if (r >= 0) { dh[r] += o3[0]; dqx[r] += o3[1] + 0.5 * g * (hr * hr - b * b); dqy[r] += o3[2]; }
      if (hl > 0.05 && l >= 0) s = Math.max(s, Math.abs(ul) + Math.sqrt(g * hl));
    }
    for (let j = 0; j <= NY; j++) for (let i = V.i0; i < NX; i++) { // faces along it; the two long edges are walls
      const r = j < NY ? at(i, j) : -1, l = j > 0 ? at(i, j - 1) : -1; let zl, hl, ul, vl, zr, hr, ur, vr;
      if (r >= 0) { hr = h[r]; zr = z[r]; ur = hr > 1e-3 ? qy[r] / hr : 0; vr = hr > 1e-3 ? qx[r] / hr : 0; } if (l >= 0) { hl = h[l]; zl = z[l]; ul = hl > 1e-3 ? qy[l] / hl : 0; vl = hl > 1e-3 ? qx[l] / hl : 0; }
      if (l < 0) { zl = zr; hl = hr; ul = -ur; vl = vr; } if (r < 0) { zr = zl; hr = hl; ur = -ul; vr = vl; }
      if (hl < 1e-4 && hr < 1e-4) continue; const zf = Math.max(zl, zr), a = Math.max(0, hl + zl - zf), b = Math.max(0, hr + zr - zf); flux(a, ul, vl, b, ur, vr, o3);
      if (l >= 0) { dh[l] -= o3[0]; dqy[l] -= o3[1] + 0.5 * g * (hl * hl - a * a); dqx[l] -= o3[2]; } if (r >= 0) { dh[r] += o3[0]; dqy[r] += o3[1] + 0.5 * g * (hr * hr - b * b); dqx[r] += o3[2]; }
      if (hl > 0.05 && l >= 0) s = Math.max(s, Math.abs(ul) + Math.sqrt(g * hl));
    }
    for (let k = 0; k < N; k++) { if (h[k] === 0 && dh[k] === 0) continue; const h1 = Math.max(0, h[k] + k0 * dh[k]); let a = qx[k] + k0 * dqx[k], b = qy[k] + k0 * dqy[k];
      if (h1 < 1e-3) { a = b = 0; } else { const u = Math.hypot(a, b) / h1, f = 1 + (dt * g * VG.n * VG.n * u) / Math.pow(h1, 4 / 3), m = u > 45 ? 45 / u : 1; a = (a * m) / f; b = (b * m) / f; } h[k] = h1; qx[k] = a; qy[k] = b; if (h1 > V.peak[k]) V.peak[k] = h1; }
    for (const q of V.src) { const add = (dt * q.Q) / (q.cells.length * dx * dx); for (const k of q.cells) { h[k] += add; qx[k] += add * (q.v || 4); } }
    smax = s; V.t += dt;
  };
  V.step = (dt) => { let left = dt, n = 0; while (left > 1e-9 && n++ < 60) { const d = Math.min(left, (0.45 * dx) / smax); sub(d); left -= d; } };
  // the flow through the line of the dam, m3/s
  V.through = () => { let q = 0; for (let j = 0; j < NY; j++) q += Math.max(0, V.qx[at(V.iDam1 - 1, j)]) * (V.z[at(V.iDam1 - 1, j)] < 300 ? dx : 0); return q; };
  V.depth = (x, y) => { const k = V.cell(x, y), hh = V.h[k]; return { h: hh, z: V.z[k], u: hh > 0.05 ? V.qx[k] / hh : 0, v: hh > 0.05 ? V.qy[k] / hh : 0 }; };
  V.volume = () => { let s = 0; for (let k = 0; k < N; k++) s += V.h[k]; return s * dx * dx; };
  return V;
}
