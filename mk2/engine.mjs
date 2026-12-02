// Mark II renderer: a small WebGL2 engine for the figures. Same camera as the Anatomy kit (so iso(p, P) still lands on
// the right pixel for labels), but real geometry: a depth buffer, soft shadows, ambient occlusion, ink outlines, bloom,
// drag to rotate, and an x-ray mode that turns the parts marked "shell" to glass.
// Immediate mode: every frame the page hands over its parts (prisms, lathes, tubes, spheres) and they are meshed and drawn.
export function mk2(stage, P, opt = {}) {
  const W = opt.W, H = opt.H, RAD = Math.PI / 180, UNIT = Math.sqrt(1.6), TAU = Math.PI * 2;
  const cv = document.createElement("canvas");
  cv.className = "mk-gl";
  stage.insertBefore(cv, stage.firstChild);
  const gl = cv.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
  const light = () => document.body.dataset.theme === "light";

  // ---------------- camera: the kit's projection, with azimuth, elevation and zoom that can change ----------------
  const base = { origin: [P.origin[0], P.origin[1]], scale: P.scale, az: P.azimuth ?? 45, el: P.elevation ?? 30 };
  const view = { az: base.az, el: base.el, zoom: 1 }, goal = { az: base.az, el: base.el, zoom: 1 };
  const pivot = opt.pivot || [0, 0, 0];
  const flat = (p, az, el, k) => { const a = az * RAD, e = el * RAD; return [(p[0] * Math.sin(a) - p[1] * Math.cos(a)) * k, ((p[0] * Math.cos(a) + p[1] * Math.sin(a)) * Math.sin(e) - p[2] * Math.cos(e)) * k]; };
  let cam = null;
  function applyView() {
    const s0 = flat(pivot, base.az, base.el, base.scale * UNIT), ax = base.origin[0] + s0[0], ay = base.origin[1] + s0[1];
    P.azimuth = view.az; P.elevation = view.el; P.scale = base.scale * view.zoom;
    const s1 = flat(pivot, view.az, view.el, P.scale * UNIT);
    P.origin = [W / 2 + (ax - W / 2) * view.zoom - s1[0], H / 2 + (ay - H / 2) * view.zoom - s1[1]];
    // an optional pan, in world units: the point view.off is brought to where the world origin was (figures that follow something)
    if (view.off) { const so = flat(view.off, view.az, view.el, P.scale * UNIT); P.origin = [P.origin[0] - so[0], P.origin[1] - so[1]]; }
    const a = view.az * RAD, e = view.el * RAD, sA = Math.sin(a), cA = Math.cos(a), sE = Math.sin(e), cE = Math.cos(e);
    cam = { sA, cA, sE, cE, k: P.scale * UNIT, ox: P.origin[0], oy: P.origin[1], r: [sA, -cA, 0], u: [-cA * sE, -sA * sE, cE], t: [cA * cE, sA * cE, sE] };
  }
  applyView();
  const project = (p) => [cam.ox + (p[0] * cam.sA - p[1] * cam.cA) * cam.k, cam.oy + ((p[0] * cam.cA + p[1] * cam.sA) * cam.sE - p[2] * cam.cE) * cam.k];
  const depthOf = (p) => (p[0] * cam.cA + p[1] * cam.sA) * cam.cE + p[2] * cam.sE;

  // ---------------- colour ----------------
  const linCache = new Map();
  const s2l = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  function lin(h) {
    if (typeof h !== "string") return h;
    let c = linCache.get(h);
    if (!c) { const x = h.length === 4 ? "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h; c = [1, 3, 5].map((i) => s2l(parseInt(x.slice(i, i + 2), 16) / 255)); linCache.set(h, c); }
    return c;
  }
  const srgb = (h) => (typeof h === "string" ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) : h);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const MATS = { matte: [0, 0.9], satin: [0, 0.55], paint: [0, 0.26], gloss: [0, 0.16], plastic: [0, 0.45], metal: [1, 0.36], steel: [1, 0.46], iron: [0.85, 0.62], chrome: [1, 0.1], gold: [1, 0.24], copper: [1, 0.3], carbon: [0.45, 0.36], rubber: [0, 0.96], glass: [0, 0.05], concrete: [0, 1], water: [0, 0.04] };

  // ---------------- part constructors (same shape as the old painter, plus lathe, tube and sphere) ----------------
  const prism = (ring, axis, w0, w1, col, o = {}) => ({ ring, axis, w0, w1, col, ...o });
  const box = (x0, x1, y0, y1, z0, z1, col, o) => prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], "z", z0, z1, col, o);
  const circle = (cu, cv2, r, n = 24, a0 = 0) => { const a = Array.from({ length: n }, (_, i) => [cu + r * Math.cos(a0 + (i / n) * TAU), cv2 + r * Math.sin(a0 + (i / n) * TAU)]); a.round = true; return a; };
  const cyl = (cx, cy, r, z0, z1, col, n = 24, o) => prism(circle(cx, cy, r, n), "z", z0, z1, col, o);
  const rrect = (x0, x1, y0, y1, r, n = 5) => { const out = []; r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2); for (const [cx, cy, a0] of [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 0.25], [x0 + r, y0 + r, 0.5], [x1 - r, y0 + r, 0.75]]) for (let i = 0; i <= n; i++) { const a = (a0 + (i / n) * 0.25) * TAU; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return out; };
  const lathe = (profile, col, o = {}) => ({ lathe: profile, col, ...o });
  const tube = (pts, r, col, o = {}) => ({ tube: pts, r, col, ...o });
  const sphere = (c, r, col, o = {}) => ({ sphere: c, r, col, ...o });
  const tris = (list, col, o = {}) => ({ tris: list, col, ...o });
  // loft: a skin over a row of cross-sections (each a ring of 3D points, all the same length)
  const loft = (rings, col, o = {}) => ({ loft: rings, col, ...o });
  // a ready-made mesh: points, triangle indices, and optionally a normal and a colour for every point
  const mesh = (pts, idx, col, o = {}) => ({ mesh: pts, idx, col, ...o });
  // polygon with rounded corners; r is one radius or one per corner. Always (n + 1) points per corner, so sections line up for a loft.
  function roundPoly(pts, r, n = 4) {
    const m = pts.length, out = [];
    for (let i = 0; i < m; i++) {
      const a = pts[(i + m - 1) % m], b = pts[i], c = pts[(i + 1) % m], rr = typeof r === "number" ? r : r[i];
      const ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1], lu = Math.hypot(ux, uy) || 1, lv = Math.hypot(vx, vy) || 1;
      const cosT = Math.max(-0.999, Math.min(0.999, (ux * vx + uy * vy) / (lu * lv))), half = Math.acos(cosT) / 2;
      const t = Math.min(rr / Math.max(0.05, Math.tan(half)), lu * 0.48, lv * 0.48);
      const p0 = [b[0] + (ux / lu) * t, b[1] + (uy / lu) * t], p1 = [b[0] + (vx / lv) * t, b[1] + (vy / lv) * t];
      for (let k = 0; k <= n; k++) { const f = k / n, g = 1 - f; out.push([g * g * p0[0] + 2 * g * f * b[0] + f * f * p1[0], g * g * p0[1] + 2 * g * f * b[1] + f * f * p1[1]]); }
    }
    return out;
  }

  // ---------------- meshing ----------------
  const ST = 16; // pos3 nrm3 col4 emi3 mat3
  const mkBuf = (stride) => ({ a: new Float32Array(1 << 15), n: 0, stride });
  const need = (b, k) => { if (b.n + k > b.a.length) { const a = new Float32Array(Math.max(b.a.length * 2, b.n + k)); a.set(b.a.subarray(0, b.n)); b.a = a; } };
  let bufO = mkBuf(ST), bufS = mkBuf(ST), bufT = mkBuf(ST), bufL = mkBuf(13), noTrack = false;
  const bufP = mkBuf(12);
  let tRanges = [], sprites = [];
  const bb = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
  let cr = 1, cg = 1, cb = 1, ca = 1, er = 0, eg = 0, eb = 0, m0 = 0, m1 = 0.55, m2 = 0, track = true;
  function vtx(b, p, nx, ny, nz) {
    const a = b.a, i = b.n;
    a[i] = p[0]; a[i + 1] = p[1]; a[i + 2] = p[2]; a[i + 3] = nx; a[i + 4] = ny; a[i + 5] = nz;
    a[i + 6] = cr; a[i + 7] = cg; a[i + 8] = cb; a[i + 9] = ca; a[i + 10] = er; a[i + 11] = eg; a[i + 12] = eb; a[i + 13] = m0; a[i + 14] = m1; a[i + 15] = m2;
    b.n = i + ST;
    if (track && !noTrack) { if (p[0] < bb.lo[0]) bb.lo[0] = p[0]; if (p[1] < bb.lo[1]) bb.lo[1] = p[1]; if (p[2] < bb.lo[2]) bb.lo[2] = p[2]; if (p[0] > bb.hi[0]) bb.hi[0] = p[0]; if (p[1] > bb.hi[1]) bb.hi[1] = p[1]; if (p[2] > bb.hi[2]) bb.hi[2] = p[2]; }
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
  const faceN = (a, b, c) => nrm(crs(sub(b, a), sub(c, a)));
  function newell(pts) { let x = 0, y = 0, z = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; x += (p[1] - q[1]) * (p[2] + q[2]); y += (p[2] - q[2]) * (p[0] + q[0]); z += (p[0] - q[0]) * (p[1] + q[1]); } return nrm([x, y, z]); }
  function flatTri(b, p0, p1, p2, n) { need(b, ST * 3); vtx(b, p0, n[0], n[1], n[2]); vtx(b, p1, n[0], n[1], n[2]); vtx(b, p2, n[0], n[1], n[2]); }
  function tri3(b, p0, p1, p2, n0, n1, n2) { need(b, ST * 3); vtx(b, p0, n0[0], n0[1], n0[2]); vtx(b, p1, n1[0], n1[1], n1[2]); vtx(b, p2, n2[0], n2[1], n2[2]); }
  // triangulate a simple polygon (ear clipping; convex ones are a fan)
  function triangulate(r) {
    const n = r.length, out = [];
    if (n < 3) return out;
    let area = 0, pos = 0, neg = 0;
    for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n], c = r[(i + 2) % n]; area += a[0] * b[1] - b[0] * a[1]; const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (z > 1e-10) pos++; else if (z < -1e-10) neg++; }
    if (!pos || !neg) { for (let i = 1; i < n - 1; i++) out.push(0, i, i + 1); return out; }
    const ccw = area > 0, idx = Array.from({ length: n }, (_, i) => i);
    const cz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let guard = n * n;
    while (idx.length > 3 && guard-- > 0) {
      let found = false;
      for (let k = 0; k < idx.length; k++) {
        const m = idx.length, ia = idx[(k + m - 1) % m], ib = idx[k], ic = idx[(k + 1) % m], a = r[ia], b = r[ib], c = r[ic];
        const z = cz(a, b, c);
        if (ccw ? z <= 1e-12 : z >= -1e-12) continue;
        let inside = false;
        for (let j = 0; j < m && !inside; j++) { const q = idx[j]; if (q === ia || q === ib || q === ic) continue; const p = r[q]; const d1 = cz(a, b, p), d2 = cz(b, c, p), d3 = cz(c, a, p); if (ccw ? d1 >= 0 && d2 >= 0 && d3 >= 0 : d1 <= 0 && d2 <= 0 && d3 <= 0) inside = true; }
        if (inside) continue;
        out.push(ia, ib, ic); idx.splice(k, 1); found = true; break;
      }
      if (!found) { out.push(idx[0], idx[1], idx[2]); idx.splice(1, 1); }
    }
    if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
    return out;
  }
  function setMat(part, ob, isCap) {
    let c = lin(isCap && part.cap ? part.cap : part.col);
    if (part.glow) { const g = lin(part.glow[0]), t = part.glow[1]; c = [c[0] + (g[0] - c[0]) * t, c[1] + (g[1] - c[1]) * t, c[2] + (g[2] - c[2]) * t]; }
    er = eg = eb = 0;
    if (part.emit && part.emit[1] > 0) { const g = lin(part.emit[0]), t = part.emit[1], k = part.emitK ?? 1.6; c = [c[0] + (g[0] - c[0]) * t * 0.7, c[1] + (g[1] - c[1]) * t * 0.7, c[2] + (g[2] - c[2]) * t * 0.7]; er = g[0] * t * k; eg = g[1] * t * k; eb = g[2] * t * k; }
    cr = c[0]; cg = c[1]; cb = c[2];
    const m = part.mat ?? ob.mat ?? E.mat, mm = typeof m === "string" ? MATS[m] || MATS.satin : m;
    m0 = part.metal ?? mm[0]; m1 = part.rough ?? mm[1]; m2 = part.tex ? 2 : part.flat ? 1 : 0;
    ca = part.opacity ?? (m === "glass" ? 0.22 : m === "water" ? 0.55 : 1);
  }
  const SM = Math.cos(0.62); // corners sharper than about 35 degrees stay crisp
  function ringInfo(ring) {
    const n = ring.length, sm = new Array(n);
    let area = 0, minE = 1e9, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const d = new Array(n);
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); d[i] = l > 1e-12 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l] : [1, 0, 0]; x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]); }
    for (let i = 0; i < n; i++) { const p = d[(i + n - 1) % n], q = d[i]; sm[i] = ring.round || (ring.smooth !== false && n >= 8 && p[0] * q[0] + p[1] * q[1] > SM); if (!sm[i]) minE = Math.min(minE, p[2], q[2]); }
    return { sm, d, sgn: area > 0 ? 1 : -1, minE, size: Math.min(x1 - x0, y1 - y0) };
  }
  function inset(ring, info, b) {
    const n = ring.length, out = new Array(n), s = info.sgn;
    for (let i = 0; i < n; i++) { const p = info.d[(i + n - 1) % n], q = info.d[i]; const n1 = [-p[1] * s, p[0] * s], n2 = [-q[1] * s, q[0] * s]; const k = b / Math.max(0.25, 1 + n1[0] * n2[0] + n1[1] * n2[1]); out[i] = [ring[i][0] + (n1[0] + n2[0]) * k, ring[i][1] + (n1[1] + n2[1]) * k]; }
    return out;
  }
  function band(b, Ra, Rb, sm) {
    const n = Ra.length, qn = new Array(n);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; let c = crs(sub(Ra[j], Ra[i]), sub(Rb[i], Ra[i])); if (c[0] * c[0] + c[1] * c[1] + c[2] * c[2] < 1e-18) c = crs(sub(Rb[j], Rb[i]), sub(Rb[i], Ra[i])); qn[i] = nrm(c); }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, h = (i + n - 1) % n;
      const ni = sm[i] ? nrm([qn[h][0] + qn[i][0], qn[h][1] + qn[i][1], qn[h][2] + qn[i][2]]) : qn[i];
      const nj = sm[j] ? nrm([qn[i][0] + qn[j][0], qn[i][1] + qn[j][1], qn[i][2] + qn[j][2]]) : qn[i];
      tri3(b, Ra[i], Ra[j], Rb[j], ni, nj, nj); tri3(b, Ra[i], Rb[j], Rb[i], ni, nj, ni);
    }
  }
  const edgeCol = () => (light() ? [0.1, 0.36, 0.86] : [0.45, 0.85, 1]);
  function emitPrism(b, part, xf, ob, edges) {
    const ring = part.ring, n = ring.length, ax = part.axis;
    if (n < 3) return;
    const at = (q, w) => xf(ax === "z" ? [q[0], q[1], w] : ax === "y" ? [q[0], w, q[1]] : [w, q[0], q[1]]);
    const lo = Math.min(part.w0, part.w1), hi = Math.max(part.w0, part.w1), th = hi - lo, ix = triangulate(ring);
    if (th < 1e-9) { const pts = ring.map((q) => at(q, lo)), nn = newell(pts); setMat(part, ob, true); for (let i = 0; i < ix.length; i += 3) flatTri(b, pts[ix[i]], pts[ix[i + 1]], pts[ix[i + 2]], nn); return; }
    const info = ringInfo(ring);
    let bv = part.bevel ?? ob.bevel ?? E.bevel;
    if (ca < 1 || part.flat) bv = 0;
    if (bv > 0) { bv = Math.min(bv, th * 0.3, info.size * 0.22, info.minE * 0.4); if (bv < E.bevel * 0.3) bv = 0; }
    const levels = bv > 0 ? [[inset(ring, info, bv), lo], [ring, lo + bv], [ring, hi - bv], [inset(ring, info, bv), hi]] : [[ring, lo], [ring, hi]];
    const L3 = levels.map(([r, w]) => r.map((q) => at(q, w)));
    setMat(part, ob, true);
    for (const pts of [L3[0], L3[L3.length - 1]]) { const nn = newell(pts); for (let i = 0; i < ix.length; i += 3) flatTri(b, pts[ix[i]], pts[ix[i + 1]], pts[ix[i + 2]], nn); }
    setMat(part, ob, false);
    for (let l = 0; l < L3.length - 1; l++) band(b, L3[l], L3[l + 1], info.sm);
    if (edges) { const A = L3[bv > 0 ? 1 : 0], B = L3[bv > 0 ? 2 : 1]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; edgeLine(A[i], A[j]); edgeLine(B[i], B[j]); if (!info.sm[i]) edgeLine(A[i], B[i]); } }
  }
  function emitLathe(b, part, xf, ob, edges) {
    const pr = part.lathe, m = pr.length, c = part.c || [0, 0, 0], ax = part.axis || "z", a0 = part.a0 ?? 0, a1 = part.a1 ?? TAU, full = a1 - a0 >= TAU - 1e-6;
    const seg = part.seg || 32, steps = full ? seg : Math.max(2, Math.ceil((seg * (a1 - a0)) / TAU));
    const at = (r, h, f) => { const x = r * Math.cos(f), y = r * Math.sin(f); return xf(ax === "z" ? [c[0] + x, c[1] + y, c[2] + h] : ax === "x" ? [c[0] + h, c[1] + x, c[2] + y] : [c[0] + x, c[1] + h, c[2] + y]); };
    const G = pr.map(([r, h]) => { const row = new Array(steps + 1); for (let i = 0; i <= steps; i++) row[i] = at(r, h, a0 + ((a1 - a0) * i) / steps); return row; });
    const psm = new Array(m).fill(false);
    for (let s = 1; s < m - 1; s++) { const u = [pr[s][0] - pr[s - 1][0], pr[s][1] - pr[s - 1][1]], v = [pr[s + 1][0] - pr[s][0], pr[s + 1][1] - pr[s][1]]; const lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]); psm[s] = part.smooth === true || (part.smooth !== false && lu > 0 && lv > 0 && (u[0] * v[0] + u[1] * v[1]) / (lu * lv) > SM); }
    const qn = [];
    for (let s = 0; s < m - 1; s++) { const row = new Array(steps); for (let i = 0; i < steps; i++) { let cc = crs(sub(G[s][i + 1], G[s][i]), sub(G[s + 1][i], G[s][i])); if (cc[0] * cc[0] + cc[1] * cc[1] + cc[2] * cc[2] < 1e-18) cc = crs(sub(G[s + 1][i + 1], G[s + 1][i]), sub(G[s + 1][i], G[s][i])); row[i] = nrm(cc); } qn.push(row); }
    const wrap = (i) => (full ? (i + steps) % steps : Math.min(steps - 1, Math.max(0, i)));
    const vn = (s, e, i) => { // normal at profile point s+e, angle step i, seen from segment s
      let x = 0, y = 0, z = 0; const add = (q) => { x += q[0]; y += q[1]; z += q[2]; };
      add(qn[s][wrap(i - 1)]); add(qn[s][wrap(i)]);
      const k = s + e; if (psm[k]) { const o = e ? s + 1 : s - 1; if (o >= 0 && o < m - 1) { add(qn[o][wrap(i - 1)]); add(qn[o][wrap(i)]); } }
      return nrm([x, y, z]);
    };
    setMat(part, ob, false);
    for (let s = 0; s < m - 1; s++) for (let i = 0; i < steps; i++) {
      const p00 = G[s][i], p01 = G[s][i + 1], p10 = G[s + 1][i], p11 = G[s + 1][i + 1], n00 = vn(s, 0, i), n01 = vn(s, 0, i + 1), n10 = vn(s, 1, i), n11 = vn(s, 1, i + 1);
      if (pr[s][0] > 1e-9) tri3(b, p00, p01, p11, n00, n01, n11);
      if (pr[s + 1][0] > 1e-9) tri3(b, p00, p11, p10, n00, n11, n10);
    }
    if (!full && part.caps !== false) { // the cut faces
      const poly = pr.map((q) => [q[0], q[1]]); if (part.closed) poly.pop(); else { if (pr[m - 1][0] > 1e-9) poly.push([0, pr[m - 1][1]]); if (pr[0][0] > 1e-9) poly.push([0, pr[0][1]]); }
      const ix = triangulate(poly); setMat(part, ob, true);
      for (const f of [a0, a1]) { const pts = poly.map(([r, h]) => at(r, h, f)), nn = newell(pts); for (let i = 0; i < ix.length; i += 3) flatTri(b, pts[ix[i]], pts[ix[i + 1]], pts[ix[i + 2]], nn); }
    }
    if (edges) { edgeK = 0.6; for (let s = 0; s < m; s++) if (!psm[s] && pr[s][0] > 1e-9) for (let i = 0; i < steps; i++) edgeLine(G[s][i], G[s][i + 1]); edgeK = 1; }
  }
  function emitTube(b, part, xf, ob) {
    const pts = part.tube, m = pts.length, seg = part.seg || 8;
    if (m < 2) return;
    const rad = (i) => (typeof part.r === "number" ? part.r : part.r[i]);
    let t0 = nrm(sub(pts[1], pts[0])), nn = Math.abs(t0[2]) < 0.9 ? nrm(crs(t0, [0, 0, 1])) : nrm(crs(t0, [1, 0, 0]));
    const C = [], Rg = [];
    for (let i = 0; i < m; i++) {
      const t = nrm(sub(pts[Math.min(m - 1, i + 1)], pts[Math.max(0, i - 1)]));
      const d = nn[0] * t[0] + nn[1] * t[1] + nn[2] * t[2]; nn = nrm([nn[0] - t[0] * d, nn[1] - t[1] * d, nn[2] - t[2] * d]);
      const bn = crs(t, nn), r = rad(i), row = new Array(seg);
      for (let j = 0; j < seg; j++) { const a = (j / seg) * TAU, cx = Math.cos(a) * r, sx = Math.sin(a) * r; row[j] = xf([pts[i][0] + nn[0] * cx + bn[0] * sx, pts[i][1] + nn[1] * cx + bn[1] * sx, pts[i][2] + nn[2] * cx + bn[2] * sx]); }
      Rg.push(row); C.push(xf(pts[i]));
    }
    setMat(part, ob, false);
    const N = (i, j) => nrm(sub(Rg[i][j], C[i]));
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; tri3(b, Rg[i][j], Rg[i][k], Rg[i + 1][k], N(i, j), N(i, k), N(i + 1, k)); tri3(b, Rg[i][j], Rg[i + 1][k], Rg[i + 1][j], N(i, j), N(i + 1, k), N(i + 1, j)); }
    for (const [i, o] of [[0, 1], [m - 1, m - 2]]) { const n2 = nrm(sub(C[i], C[o])); for (let j = 1; j < seg - 1; j++) flatTri(b, Rg[i][0], Rg[i][j], Rg[i][j + 1], n2); }
  }
  function emitSphere(b, part, xf, ob) {
    const c = part.sphere, r = part.r, sq = part.squash || [1, 1, 1], la = part.lat || 8, lo = part.lon || 14, C = xf(c), G = [];
    for (let i = 0; i <= la; i++) { const f = (i / la) * Math.PI, row = []; for (let j = 0; j <= lo; j++) { const a = (j / lo) * TAU; row.push(xf([c[0] + r * sq[0] * Math.sin(f) * Math.cos(a), c[1] + r * sq[1] * Math.sin(f) * Math.sin(a), c[2] + r * sq[2] * Math.cos(f)])); } G.push(row); }
    setMat(part, ob, false);
    const N = (p) => nrm(sub(p, C));
    for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) { const a = G[i][j], b2 = G[i][j + 1], c2 = G[i + 1][j + 1], d = G[i + 1][j]; if (i > 0) tri3(b, a, b2, c2, N(a), N(b2), N(c2)); if (i < la - 1) tri3(b, a, c2, d, N(a), N(c2), N(d)); }
  }
  function emitLoft(b, part, xf, ob, edges) {
    const R = part.loft.map((ring) => ring.map(xf)), m = R.length, n = R[0].length, qn = [];
    for (let s = 0; s < m - 1; s++) { const row = new Array(n); for (let i = 0; i < n; i++) { const j = (i + 1) % n; let c = crs(sub(R[s][j], R[s][i]), sub(R[s + 1][i], R[s][i])); if (c[0] * c[0] + c[1] * c[1] + c[2] * c[2] < 1e-18) c = crs(sub(R[s + 1][j], R[s + 1][i]), sub(R[s + 1][i], R[s][i])); row[i] = nrm(c); } qn.push(row); }
    const SMC = part.crease ?? 0.72;
    const vn = (s, i, ps, pi) => { // normal at grid point (ps, pi) as seen from quad (s, i): average the neighbours that are not across a crease
      const me = qn[s][i]; let x = 0, y = 0, z = 0;
      for (const ds of [-1, 0]) for (const di of [-1, 0]) { const a = ps + ds, c = (pi + di + n) % n; if (a < 0 || a >= m - 1) continue; const q = qn[a][c]; if (q[0] * me[0] + q[1] * me[1] + q[2] * me[2] > SMC) { x += q[0]; y += q[1]; z += q[2]; } }
      return nrm([x, y, z]);
    };
    setMat(part, ob, false);
    const vc = part.vcol, put = (s, i, nn) => { if (vc) { const c = lin(vc[s][i]); cr = c[0]; cg = c[1]; cb = c[2]; } vtx(b, R[s][i], nn[0], nn[1], nn[2]); };
    for (let s = 0; s < m - 1; s++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; const n00 = vn(s, i, s, i), n01 = vn(s, i, s, j), n10 = vn(s, i, s + 1, i), n11 = vn(s, i, s + 1, j); need(b, ST * 6); put(s, i, n00); put(s, j, n01); put(s + 1, j, n11); put(s, i, n00); put(s + 1, j, n11); put(s + 1, i, n10); }
    if (part.caps !== false) { setMat(part, ob, true); for (const ring of [R[0], R[m - 1]]) { const c = [0, 1, 2].map((k) => ring.reduce((t, p) => t + p[k], 0) / n), nn = newell(ring); for (let i = 0; i < n; i++) flatTri(b, c, ring[i], ring[(i + 1) % n], nn); } }
    if (edges) { const q = Math.max(1, Math.round(n / 4)); for (let s = 0; s < m; s++) for (let i = 0; i < n; i++) { if (s === 0 || s === m - 1 || s % 2 === 0) edgeLine(R[s][i], R[s][(i + 1) % n]); if (s < m - 1 && i % q === 0) edgeLine(R[s][i], R[s + 1][i]); } }
  }
  function emitMesh(b, part, xf, ob) {
    setMat(part, ob, false);
    const P0 = part.mesh, P = xf === ID ? P0 : P0.map(xf), N0 = part.norm, I = part.idx, vc = part.vcol, e = part.eps || 1e-3;
    const N = !N0 ? null : xf === ID ? N0 : N0.map((n, k) => { const q = P0[k]; return nrm(sub(xf([q[0] + n[0] * e, q[1] + n[1] * e, q[2] + n[2] * e]), P[k])); });
    const C = vc ? vc.map(lin) : null;
    for (let t = 0; t < I.length; t += 3) {
      const i0 = I[t], i1 = I[t + 1], i2 = I[t + 2], fn = N ? null : faceN(P[i0], P[i1], P[i2]);
      need(b, ST * 3);
      for (const k of [i0, i1, i2]) { if (C) { const c = C[k]; cr = c[0]; cg = c[1]; cb = c[2]; } const n = N ? N[k] : fn; vtx(b, P[k], n[0], n[1], n[2]); }
    }
  }
  function emitTris(b, part, xf, ob) { setMat(part, ob, false); for (const t of part.tris) { const p0 = xf(t[0]), p1 = xf(t[1]), p2 = xf(t[2]); flatTri(b, p0, p1, p2, faceN(p0, p1, p2)); } }
  const ID = (p) => p;
  function emitBlob(part) { // flat patch with its own per-vertex alpha (soft shadows on the table)
    const c = lin(part.col), start = bufT.n; cr = c[0]; cg = c[1]; cb = c[2]; er = eg = eb = 0; m0 = 0; m1 = 1; m2 = 1; track = false;
    for (const t of part.blob) { need(bufT, ST * 3); for (let k = 0; k < 3; k++) { ca = t[3 + k]; vtx(bufT, t[k], 0, 0, 1); } }
    tRanges.push({ start: start / ST, count: (bufT.n - start) / ST, d: -1e9 });
  }
  function emitPart(part, ob) {
    if (part.blob) return emitBlob(part);
    const xf = ob.xf || ID, shell = part.shell ?? ob.shell, xr = E.xray;
    if (part.xhide && xr > 0.01) return; // detail that would only clutter the x-ray
    setMat(part, ob, false);
    const glassy = ca < 1;
    const b = shell && xr > 0.01 && !glassy ? bufS : glassy ? bufT : bufO, start = b.n, edges = b === bufS;
    track = b !== bufT;
    if (part.ring) emitPrism(b, part, xf, ob, edges); else if (part.lathe) emitLathe(b, part, xf, ob, edges); else if (part.loft) emitLoft(b, part, xf, ob, edges); else if (part.tube) emitTube(b, part, xf, ob); else if (part.sphere) emitSphere(b, part, xf, ob); else if (part.tris) emitTris(b, part, xf, ob); else if (part.mesh) emitMesh(b, part, xf, ob);
    if (b === bufT && b.n > start) { const a = b.a; let d = 0, k = 0; for (let i = start; i < b.n; i += ST * 3) { d += depthOf([a[i], a[i + 1], a[i + 2]]); k++; } tRanges.push({ start: start / ST, count: (b.n - start) / ST, d: d / k }); }
  }
  // lines (screen-space width, in stage pixels) and sprites (soft round blobs, world-space radius)
  function line(a, b, w, col, alpha = 1, add = false, glow = 0) {
    const c = srgb(col), B = bufL; need(B, 13 * 6); const A = B.a;
    for (const [t, s] of [[0, -1], [0, 1], [1, 1], [0, -1], [1, 1], [1, -1]]) { let i = B.n; A[i] = a[0]; A[i + 1] = a[1]; A[i + 2] = a[2]; A[i + 3] = b[0]; A[i + 4] = b[1]; A[i + 5] = b[2]; A[i + 6] = t; A[i + 7] = s; A[i + 8] = w; A[i + 9] = c[0]; A[i + 10] = c[1]; A[i + 11] = c[2]; A[i + 12] = alpha * (add ? -1 : 1) + (glow ? 0 : 0); B.n = i + 13; }
  }
  let edgeK = 1;
  const edgeLine = (a, b) => { const x = Math.min(1, E.xray * 1.4); if (x > 0.02) line(a, b, 1, edgeCol(), (light() ? 0.55 : 0.36) * x * edgeK, !light()); };
  // kind: 0 soft smoke, 1 hot core (fire, sparks, glows)
  const sprite = (p, r, col, alpha = 1, add = false, kind = 0) => { sprites.push({ p: [p[0], p[1], p[2]], r, c: srgb(col), a: alpha, add, kind, d: depthOf(p) }); };

  // labelled leader lines for the overlay: parts on the left of the figure get a label down the left edge, the rest down the right
  let fsNow = 1;
  function callouts(items, alpha = 1, o = {}) {
    if (alpha < 0.02) return "";
    const f = (v) => v.toFixed(1), sides = [[], []], ts = Math.max(1, 0.8 / fsNow), small = fsNow < 0.62;
    for (const it of items) { const s = project(it.p); sides[s[0] < W / 2 ? 0 : 1].push({ s, it }); }
    let out = "";
    sides.forEach((list, k) => {
      list.sort((a, b) => a.s[1] - b.s[1]);
      const dir = k ? 1 : -1, edge = k ? W - 16 : 16, gap = (small ? 17 : 31) * ts, top = (k ? o.topR ?? 64 : o.topL ?? 64), bot = H - (k ? o.botR ?? 150 : o.botL ?? 84);
      let y = -1e9; const ys = list.map((p) => (y = Math.max(p.s[1] - 14, y + gap, top)));
      if (ys.length && ys[ys.length - 1] > bot) for (let i = ys.length - 1, lim = bot; i >= 0; i--) { ys[i] = Math.min(ys[i], lim); lim = ys[i] - gap; }
      list.forEach((p, i) => {
        const ly = ys[i], sub = small ? "" : p.it.sub || "", wEst = Math.max(p.it.text.length * 6.9, sub.length * 6.2) * ts, ex = edge - dir * (wEst + 8);
        out += '<path d="M' + f(p.s[0]) + " " + f(p.s[1]) + "L" + f(ex - dir * 14) + " " + f(ly) + "L" + f(ex) + " " + f(ly) + '"/><circle cx="' + f(p.s[0]) + '" cy="' + f(p.s[1]) + '" r="' + f(2.2 * ts) + '"/><text x="' + f(edge) + '" y="' + f(ly + 3.5 * ts) + '" text-anchor="' + (k ? "end" : "start") + '">' + p.it.text + "</text>" + (sub ? '<text class="sub" x="' + f(edge) + '" y="' + f(ly + 15.5 * ts) + '" text-anchor="' + (k ? "end" : "start") + '">' + sub + "</text>" : "");
      });
    });
    return '<g class="mk-co" opacity="' + alpha.toFixed(2) + '">' + out + "</g>";
  }

  // an SVG transform that lays overlay content flat on a plane in the scene: origin o, u = one unit to the right, v = one unit down.
  // Returns "" when the plane is seen from behind (so text on the back of a box doesn't show through the front).
  function faceMatrix(o, u, v) {
    const p0 = project(o), p1 = project([o[0] + u[0], o[1] + u[1], o[2] + u[2]]), p2 = project([o[0] + v[0], o[1] + v[1], o[2] + v[2]]);
    const a = p1[0] - p0[0], b = p1[1] - p0[1], c = p2[0] - p0[0], d = p2[1] - p0[1];
    if (a * d - b * c <= 1e-9) return "";
    return "matrix(" + [a, b, c, d, p0[0], p0[1]].map((n) => n.toFixed(4)).join(" ") + ")";
  }
  // ---------------- frame bookkeeping ----------------
  let open = false, pending = false, haveFrame = false;
  function begin() {
    open = true; bufO.n = bufS.n = bufT.n = bufL.n = bufP.n = 0; tRanges = []; sprites = [];
    bb.lo = [1e9, 1e9, 1e9]; bb.hi = [-1e9, -1e9, -1e9];
    stepView();
    if (E.plate) addObjects([{ cache: "__plate", rev: (light() ? "l" : "d") + E.plate.col, parts: () => plateParts().flatMap((o) => o.parts) }]);
  }
  function addObjects(objects) { let s = ""; for (const ob of objects) { if (ob.svg !== undefined) { s += ob.svg; continue; } if (ob.hidden) continue; if (ob.cache) { addCached(ob); continue; } for (const part of ob.parts) if (part) emitPart(part, ob); } return s; }
  // cached objects: meshed once in their own space (parts may be a function, called only when the cache misses), then just
  // moved by the 3x4 matrix m each frame. rev changes when the shape does. Anything that changes colour or glow stays uncached.
  const cache = new Map();
  function addCached(ob) {
    const xr = E.xray > 0.01, key = ob.cache + (xr ? "|x" : "|o");
    let c = cache.get(key);
    if (!c || c.rev !== ob.rev) {
      const save = [bufO, bufS, bufT, bufL, tRanges], xs = E.xray;
      bufO = mkBuf(ST); bufS = mkBuf(ST); bufT = mkBuf(ST); bufL = mkBuf(13); tRanges = []; noTrack = true; if (xr) E.xray = 1;
      const parts = typeof ob.parts === "function" ? ob.parts() : ob.parts, o2 = { ...ob, xf: ID };
      for (const part of parts) if (part) emitPart(part, o2);
      E.xray = xs; noTrack = false;
      const T = bufT.a.slice(0, bufT.n);
      c = { rev: ob.rev, O: bufO.a.slice(0, bufO.n), S: bufS.a.slice(0, bufS.n), T, L: bufL.a.slice(0, bufL.n), tr: tRanges.map((t) => { let x = 0, y = 0, z = 0; for (let i = 0; i < t.count; i++) { const q = (t.start + i) * ST; x += T[q]; y += T[q + 1]; z += T[q + 2]; } return { start: t.start, count: t.count, c: [x / t.count, y / t.count, z / t.count] }; }) };
      [bufO, bufS, bufT, bufL, tRanges] = save; cache.set(key, c);
    }
    const m = ob.m;
    copyMesh(bufO, c.O, m, true); copyMesh(bufS, c.S, m, true);
    if (c.T.length) { const base = bufT.n / ST; copyMesh(bufT, c.T, m, false); for (const t of c.tr) { const q = t.c, w = m ? [m[0] * q[0] + m[1] * q[1] + m[2] * q[2] + m[9], m[3] * q[0] + m[4] * q[1] + m[5] * q[2] + m[10], m[6] * q[0] + m[7] * q[1] + m[8] * q[2] + m[11]] : q; tRanges.push({ start: base + t.start, count: t.count, d: depthOf(w) }); } }
    if (c.L.length) { const src = c.L, k = Math.min(1, E.xray * 1.4); need(bufL, src.length); const a = bufL.a; let o = bufL.n; for (let i = 0; i < src.length; i += 13, o += 13) { for (let j = 0; j < 6; j += 3) { const x = src[i + j], y = src[i + j + 1], z = src[i + j + 2]; if (m) { a[o + j] = m[0] * x + m[1] * y + m[2] * z + m[9]; a[o + j + 1] = m[3] * x + m[4] * y + m[5] * z + m[10]; a[o + j + 2] = m[6] * x + m[7] * y + m[8] * z + m[11]; } else { a[o + j] = x; a[o + j + 1] = y; a[o + j + 2] = z; } } for (let j = 6; j < 12; j++) a[o + j] = src[i + j]; a[o + 12] = src[i + 12] * k; } bufL.n = o; }
  }
  function copyMesh(dst, src, m, tr) {
    const n = src.length; if (!n) return; need(dst, n); const a = dst.a; let o = dst.n; const lo = bb.lo, hi = bb.hi;
    a.set(src, o);
    for (let i = 0; i < n; i += ST, o += ST) {
      let x = src[i], y = src[i + 1], z = src[i + 2];
      if (m) { const nx = src[i + 3], ny = src[i + 4], nz = src[i + 5]; const X = m[0] * x + m[1] * y + m[2] * z + m[9], Y = m[3] * x + m[4] * y + m[5] * z + m[10], Z = m[6] * x + m[7] * y + m[8] * z + m[11]; x = X; y = Y; z = Z; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = m[0] * nx + m[1] * ny + m[2] * nz; a[o + 4] = m[3] * nx + m[4] * ny + m[5] * nz; a[o + 5] = m[6] * nx + m[7] * ny + m[8] * nz; }
      if (tr) { if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z; if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z; }
    }
    dst.n = o;
  }
  function render(objects) {
    if (!gl || window.__mk2skip) { if (gl) stepView(); let s = ""; for (const ob of objects) if (ob.svg !== undefined) s += ob.svg; return s; }
    if (!open) begin();
    const t0 = performance.now(), s = addObjects(objects); E.cpu = E.cpu * 0.9 + (performance.now() - t0) * 0.1; E.triCount = bufO.n / ST / 3 + bufS.n / ST / 3 + bufT.n / ST / 3;
    if (!pending) { pending = true; queueMicrotask(flush); }
    return s;
  }
  function touch() { if (!gl || window.__mk2skip) return false; if (!open) begin(); if (!pending) { pending = true; queueMicrotask(flush); } return true; }
  function flush() { pending = false; open = false; for (const s of sprites.sort((a, b) => a.d - b.d)) pushSprite(s); upload(); drawFrame(); haveFrame = true; lastFlush = performance.now(); }
  function pushSprite(s) { const B = bufP; need(B, 12 * 6); const A = B.a; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { let i = B.n; A[i] = s.p[0]; A[i + 1] = s.p[1]; A[i + 2] = s.p[2]; A[i + 3] = x; A[i + 4] = y; A[i + 5] = s.r; A[i + 6] = s.c[0]; A[i + 7] = s.c[1]; A[i + 8] = s.c[2]; A[i + 9] = s.a; A[i + 10] = s.add ? 1 : 0; A[i + 11] = s.kind; B.n = i + 12; } }
  function plateParts() {
    const p = E.plate, h = p.h ?? 0.45, f = p.foot ?? 0.25, lt = light(), top = p.col || (lt ? "#f1f1ee" : "#1c1d20"), side = p.side || (lt ? "#deded9" : "#141518");
    const ring = rrect(p.x, p.x + p.w, p.y, p.y + p.d, p.r ?? 0.5, 6), parts = [prism(ring, "z", -h, 0, side, { cap: top, mat: p.mat || "satin", bevel: E.bevel * 2.5 })];
    const fr = Math.min(p.w, p.d) * 0.035;
    for (const [x, y] of [[p.x + 0.8, p.y + 0.8], [p.x + p.w - 0.8, p.y + 0.8], [p.x + p.w - 0.8, p.y + p.d - 0.8], [p.x + 0.8, p.y + p.d - 0.8]]) parts.push(cyl(x, y, fr, -h - f, -h, lt ? "#c9c9c4" : "#0e0f11", 20, { mat: "rubber" }));
    // soft shadow on the table under the plate
    const cx = p.x + p.w / 2, cy = p.y + p.d / 2, z = -h - f, R = [0, 0.55, 0.8, 1.0], Al = [lt ? 0.3 : 0.6, lt ? 0.24 : 0.5, lt ? 0.1 : 0.22, 0];
    const blob = [];
    for (let k = 0; k < 3; k++) for (let i = 0; i < 28; i++) { const a0 = (i / 28) * TAU, a1 = ((i + 1) / 28) * TAU; const q = (r, a) => [cx + Math.cos(a) * r * p.w * 0.72, cy + Math.sin(a) * r * p.d * 0.78, z]; blob.push([q(R[k], a0), q(R[k], a1), q(R[k + 1], a1), Al[k], Al[k], Al[k + 1]], [q(R[k], a0), q(R[k + 1], a1), q(R[k + 1], a0), Al[k], Al[k + 1], Al[k + 1]]); }
    return [{ parts, noEdge: true }, { parts: [{ blob, col: "#000000" }] }];
  }

  // ---------------- GL ----------------
  let lastFlush = 0;
  if (!gl) {
    stage.classList.add("mk-nogl");
    const E0 = { ok: false, prism, box, cyl, circle, rrect, lathe, tube, sphere, tris, loft, mesh, roundPoly, callouts, faceMatrix, render, line() {}, sprite() {}, project, depthOf, px: () => cam.k, rgb, xray: 0, setXray() {}, view, bevel: 0, mat: "satin", bindTools() {}, VIEW: [0, 0, 1] };
    return E0;
  }
  const VS_CAM = `uniform vec4 uCam;uniform vec3 uOK;uniform vec4 uScr;uniform vec2 uDep;
vec3 scr(vec3 p){float h=p.x*uCam.y+p.y*uCam.x;return vec3(uOK.x+(p.x*uCam.x-p.y*uCam.y)*uOK.z,uOK.y+(h*uCam.z-p.z*uCam.w)*uOK.z,h*uCam.w+p.z*uCam.z);}
vec4 clip(vec3 s){return vec4((s.x-uScr.x)*uScr.z,(s.y-uScr.y)*uScr.w,-(s.z-uDep.x)/uDep.y,1.);}
`;
  const VS_MAIN = `#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNrm;layout(location=2) in vec4 aCol;layout(location=3) in vec3 aEmi;layout(location=4) in vec3 aMat;
${VS_CAM}out vec3 vPos;out vec3 vNrm;out vec4 vCol;out vec3 vEmi;out vec3 vMat;
void main(){vPos=aPos;vNrm=aNrm;vCol=aCol;vEmi=aEmi;vMat=aMat;gl_Position=clip(scr(aPos));}`;
  const VS_SHADOW = `#version 300 es
layout(location=0) in vec3 aPos;uniform vec3 uLX,uLY,uLZ,uLC;uniform float uLR;
void main(){vec3 q=aPos-uLC;gl_Position=vec4(dot(q,uLX)/uLR,dot(q,uLY)/uLR,-dot(q,uLZ)/uLR,1.);}`;
  const FS_SHADOW = `#version 300 es
precision mediump float;void main(){}`;
  const FS_MAIN = `#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 vPos;in vec3 vNrm;in vec4 vCol;in vec3 vEmi;in vec3 vMat;
uniform vec3 uR,uU,uT,uL,uLX,uLY,uLZ,uLC;uniform float uLR,uShT;uniform sampler2DShadow uSh;
uniform vec3 uSky,uGnd,uKey,uXcol;uniform float uXray,uLightT,uXfill;uniform int uMode;uniform sampler2D uEarth,uOver;uniform vec4 uGc;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec4 o2;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float shadow(vec3 p,vec3 n,float nl){
  vec3 q=p+n*uLR*uShT*3.-uLC;vec3 s=vec3(dot(q,uLX),dot(q,uLY),-dot(q,uLZ))/uLR*.5+.5;
  if(s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.)return 1.;
  float z=s.z-(.001+.004*(1.-clamp(nl,0.,1.))),rot=ign(gl_FragCoord.xy)*6.2831,t=uShT*1.25,a=0.;
  for(int i=0;i<10;i++){float fi=float(i)+.5;float an=fi*2.39996+rot;a+=texture(uSh,vec3(s.xy+vec2(cos(an),sin(an))*sqrt(fi/10.)*t,z));}
  return a/10.;
}
vec3 env(vec3 r,float rough){
  vec3 c=mix(uGnd,uSky,smoothstep(-.35,.55,r.z));
  float key=smoothstep(mix(.93,.35,rough),1.,dot(r,uL));
  float fill=smoothstep(mix(.9,.3,rough),1.,dot(r,normalize(uR*.85+uT*.25+vec3(0.,0.,.45))))*.3;
  float strip=smoothstep(.0,.06,r.z-.55)*smoothstep(.0,.25,.95-r.z)*.28;
  return c+uKey*(key*1.5+fill+strip);
}
vec3 tone(vec3 c){vec3 x=max(c-.72,0.);c=min(c,.72)+.28*(1.-exp(-x*3.2));return pow(max(c,0.),vec3(1./2.2));}
void main(){
  vec3 N=normalize(vNrm);if(dot(N,uT)<0.)N=-N;
  vec3 base=vCol.rgb;float metal=vMat.x,rough=clamp(vMat.y,.05,1.),nv=max(dot(N,uT),0.);
  vec3 gEm=vec3(0.);float gOn=0.;
  if(vMat.z>1.5){vec3 q=normalize(vPos-uGc.xyz);vec2 uv=vec2(atan(-q.y,q.x)*.15915494+.5,.5-asin(clamp(q.z,-1.,1.))*.31830989);
    vec3 tx=pow(textureLod(uEarth,uv,0.).rgb,vec3(2.2));vec4 ov=textureLod(uOver,uv,0.);vec3 oc=pow(ov.rgb,vec3(2.2));
    float wt=smoothstep(0.,.02,tx.b-max(tx.r,tx.g)*1.2);tx+=wt*vec3(.0,.006,.022);rough=mix(.85,.34,wt);metal=0.;
    base=mix(tx,oc,ov.a*.8);gEm=oc*ov.a*uGc.w;gOn=1.;}
  vec3 surf,gloss=vec3(0.);
  if(vMat.z>.5&&vMat.z<1.5){surf=base;}else{
    float nl=dot(N,uL),sh=nl>0.?shadow(vPos,N,nl):0.,dif=max(nl,0.)*sh;
    vec3 amb=mix(uGnd,uSky,N.z*.5+.5);
    vec3 Hh=normalize(uL+uT);float nh=max(dot(N,Hh),0.);
    float a2=rough*rough;a2*=a2;float dd=nh*nh*(a2-1.)+1.;float D=min(a2/(3.14159*dd*dd),24.);
    vec3 F0=mix(vec3(.04),base,metal);
    vec3 F=F0+(1.-F0)*pow(1.-max(dot(Hh,uT),0.),5.);
    vec3 Fr=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
    gloss=F*D*.25*dif*uKey*1.6+env(reflect(-uT,N),rough)*Fr*mix(.4,1.,sh)*(1.-rough*.55);
    surf=base*(1.-metal)*(amb+uKey*dif);
  }
  if(gOn>.5){float rim=pow(1.-nv,2.6);surf+=vec3(.16,.4,.95)*rim*.5+gEm;}
  vec3 nvw=vec3(dot(N,uR),dot(N,uU),nv);
  if(uMode==0){
    o0=vec4(tone(surf+gloss+vEmi),1.);
    o1=vec4(tone(vEmi*.9)+max(gloss-1.1,0.)*.25,1.);
    o2=vec4(nvw.xy*.5+.5,0.,1.);
  }else if(uMode==1){
    float a=vCol.a;vec3 g=tone(gloss);
    float gk=vMat.z>.5?0.:.55;o0=vec4(tone(surf+vEmi)*a+g*gk,clamp(a+dot(g,vec3(.33))*gk,0.,1.));
    o1=vec4(tone(vEmi)*a,a*.5);o2=vec4(0.);
  }else{
    float fr=pow(1.-nv,2.2);float a=mix(1.,.03+.3*fr,uXray);
    vec3 c=mix(tone(surf+gloss+vEmi),mix(uXcol*(.3+.9*fr),vec3(.82,.9,1.),uXfill),uXray*.9);
    o0=vec4(c*a,a);o1=vec4(uXcol*fr*uXray*uLightT*.45,0.);o2=vec4(0.);
  }
}`;
  const VS_LINE = `#version 300 es
layout(location=0) in vec3 aA;layout(location=1) in vec3 aB;layout(location=2) in vec2 aTS;layout(location=3) in float aW;layout(location=4) in vec4 aCol;
${VS_CAM}out vec4 vCol;out vec2 vS;
void main(){vec3 a=scr(aA),b=scr(aB);vec2 d=b.xy-a.xy;float l=length(d);d=l>1e-5?d/l:vec2(1.,0.);vec3 p=mix(a,b,aTS.x);p.xy+=vec2(-d.y,d.x)*aTS.y*(aW*.5+.7);vCol=aCol;vS=vec2(aTS.y*(aW*.5+.7),aW*.5);gl_Position=clip(p);}`;
  const FS_LINE = `#version 300 es
precision highp float;in vec4 vCol;in vec2 vS;uniform float uAddOK;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
void main(){float a=abs(vCol.a)*clamp(vS.y+.5-abs(vS.x),0.,1.);bool add=vCol.a<0.&&uAddOK>.5;o0=vec4(vCol.rgb*a,add?0.:a);o1=vec4(vCol.rgb*a*(vCol.a<0.?.45:0.),0.);}`;
  const VS_SPR = `#version 300 es
layout(location=0) in vec3 aC;layout(location=1) in vec3 aQ;layout(location=2) in vec4 aCol;layout(location=3) in vec2 aK;
${VS_CAM}out vec4 vCol;out vec2 vQ;out vec2 vK;out vec2 vSeed;
void main(){vec3 s=scr(aC);bool fl=aK.y>1.5;s.xy+=vec2(aQ.x,fl?aQ.y*1.6-.45:aQ.y)*aQ.z*uOK.z;vCol=aCol;vQ=aQ.xy;vK=aK;vSeed=fract(aC.xy*3.17+aC.z*1.91)*17.;gl_Position=clip(s);}`;
  const FS_SPR = `#version 300 es
precision highp float;in vec4 vCol;in vec2 vQ;in vec2 vK;in vec2 vSeed;uniform float uAddOK;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
void main(){float d=length(vQ);if(d>1.)discard;float f;
if(vK.y>1.5){float n=n2(vQ*vec2(2.6,1.7)+vSeed)*.65+n2(vQ*vec2(5.5,3.6)+vSeed*1.7)*.35;float taper=1.-smoothstep(-.9,.25,-vQ.y)*abs(vQ.x)*1.5;f=smoothstep(.42,.8,(1.-d)*taper*.9+n*.5);}
else if(vK.y>.5)f=exp(-d*d*5.)*(1.-d);else f=pow(1.-d,1.6);
float a=vCol.a*f;bool add=vK.x>.5&&uAddOK>.5;
o0=vec4(vCol.rgb*a,add?0.:a);o1=vec4(vCol.rgb*a*(vK.x>.5?.85:0.),add?0.:a*.6);}`;
  const VS_FS = `#version 300 es
out vec2 vUv;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
  const FS_AO = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uD,uN;uniform vec2 uPU;uniform float uRange,uRad;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec4 nm=texture(uN,vUv);if(nm.a<.5){o=vec4(1.);return;}
vec2 nxy=nm.xy*2.-1.;vec3 n=vec3(nxy,sqrt(max(0.,1.-dot(nxy,nxy))));float zc=texture(uD,vUv).r,occ=0.,rot=ign(gl_FragCoord.xy)*6.2831;
for(int i=0;i<12;i++){float fi=float(i)+.5;float r=sqrt(fi/12.)*uRad;float a=fi*2.39996+rot;vec2 d=vec2(cos(a),sin(a))*r;
float zs=texture(uD,vUv+d*uPU).r;vec3 v=vec3(d,(zc-zs)*uRange);float l=length(v);occ+=max(0.,dot(n,v)/l-.12)/(1.+l*l/(uRad*uRad*.6));}
o=vec4(clamp(1.-occ/12.*2.6,0.,1.));}`;
  const FS_RES = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uC,uN,uD,uA;uniform vec2 uTx,uTa;uniform vec4 uInk;uniform float uAo,uEd,uEw;
vec3 dn(vec4 m){vec2 q=m.xy*2.-1.;return vec3(q,sqrt(max(0.,1.-dot(q,q))));}
void main(){vec4 c=texture(uC,vUv);vec4 m=texture(uN,vUv);
float ao=(texture(uA,vUv+uTa*vec2(.5,.5)).r+texture(uA,vUv+uTa*vec2(-.5,.5)).r+texture(uA,vUv+uTa*vec2(.5,-.5)).r+texture(uA,vUv+uTa*vec2(-.5,-.5)).r)*.25;
c.rgb*=mix(1.,ao,m.a*uAo);
vec2 t=uTx*uEw;float d0=texture(uD,vUv).r,dl=texture(uD,vUv-vec2(t.x,0.)).r,dr=texture(uD,vUv+vec2(t.x,0.)).r,du=texture(uD,vUv+vec2(0.,t.y)).r,db=texture(uD,vUv-vec2(0.,t.y)).r;
float ed=smoothstep(uEd,uEd*2.5,abs(dl+dr-2.*d0)+abs(du+db-2.*d0));
vec4 ml=texture(uN,vUv-vec2(t.x,0.)),mr=texture(uN,vUv+vec2(t.x,0.)),mu=texture(uN,vUv+vec2(0.,t.y)),mb=texture(uN,vUv-vec2(0.,t.y));
vec3 n0=dn(m);float en=1.-min(min(dot(n0,dn(ml)),dot(n0,dn(mr))),min(dot(n0,dn(mu)),dot(n0,dn(mb))));en=smoothstep(.12,.5,en)*m.a*ml.a*mr.a*mu.a*mb.a;
float any=max(m.a,max(max(ml.a,mr.a),max(mu.a,mb.a)));float e=max(ed*.9,en*.55)*any*uInk.a;
o=mix(c,vec4(uInk.rgb,1.),e);}`;
  const FS_BLUR = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uC;uniform vec2 uDir;
void main(){vec4 c=texture(uC,vUv)*.227;c+=(texture(uC,vUv+uDir*1.385)+texture(uC,vUv-uDir*1.385))*.316;c+=(texture(uC,vUv+uDir*3.231)+texture(uC,vUv-uDir*3.231))*.0703;o=c;}`;
  const FS_FIN = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uC,uB1,uB2,uB3;uniform vec2 uTx;uniform float uBloom;
float lu(vec4 c){return dot(c.rgb,vec3(.299,.587,.114))*.6+c.a*.4;}
void main(){vec4 M=texture(uC,vUv);float lM=lu(M),lNW=lu(texture(uC,vUv+vec2(-1.,-1.)*uTx)),lNE=lu(texture(uC,vUv+vec2(1.,-1.)*uTx)),lSW=lu(texture(uC,vUv+vec2(-1.,1.)*uTx)),lSE=lu(texture(uC,vUv+vec2(1.,1.)*uTx));
float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE))),lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),((lNW+lSW)-(lNE+lSE)));float red=max((lNW+lNE+lSW+lSE)*.03125,1./128.);dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+red),-8.,8.)*uTx;
vec4 A=.5*(texture(uC,vUv+dir*(1./3.-.5))+texture(uC,vUv+dir*(2./3.-.5)));vec4 B=A*.5+.25*(texture(uC,vUv-dir*.5)+texture(uC,vUv+dir*.5));float lB=lu(B);
vec4 c=(lB<lMin||lB>lMax)?A:B;
vec3 bl=(texture(uB1,vUv).rgb*.55+texture(uB2,vUv).rgb*.8+texture(uB3,vUv).rgb*1.)*uBloom;
o=vec4(c.rgb+bl,clamp(c.a+max(bl.r,max(bl.g,bl.b))*1.1,0.,1.));}`;
  // ---- water: a block of sea with a moving surface. The scene behind it is read back and tinted by how much water the eye looks through ----
  const VS_WATER = `#version 300 es
layout(location=0) in vec2 aUV;layout(location=1) in vec3 aKN;
${VS_CAM}uniform vec4 uBox;uniform float uZf,uTime;uniform vec2 uOff;uniform vec4 uW[8];uniform vec4 uWq[8];uniform vec4 uRing[6];uniform vec4 uRing2[6];uniform sampler2D uProf;uniform vec4 uProfI;uniform float uProfR;
out vec3 vP;out vec3 vN;out float vKind;out float vCrest;out float vSurf;
void main(){vec2 xy=mix(uBox.xy,uBox.zw,aUV),w=xy+uOff;vec3 d=vec3(0.),n=vec3(0.,0.,1.);float cr=0.;
for(int i=0;i<8;i++){float a=uW[i].z;if(a<=0.)continue;float th=dot(uW[i].xy,w)-uW[i].w*uTime+uWq[i].x,s=sin(th),c=cos(th),kk=length(uW[i].xy);vec2 dir=uW[i].xy/kk;
d.z+=a*s;d.xy+=uWq[i].y*a*dir*c;n.xy-=uW[i].xy*a*c;n.z-=uWq[i].y*kk*a*s;cr+=kk*a*s;}
for(int i=0;i<6;i++){float w=uRing2[i].x;if(w<=0.)continue;vec2 q=xy-uRing[i].xy;float rr=length(q),dd=rr-uRing[i].z,g=uRing[i].w*exp(-dd*dd/(w*w));d.z+=g;if(rr>1e-4)n.xy+=(q/rr)*g*2.*dd/(w*w);cr+=max(g,0.)*uRing2[i].y;}
if(uProfI.w>1.5){vec2 q=xy-uProfI.xy;float rr=length(q),f=clamp((rr-uProfR)/(uProfI.z-uProfR),0.,1.)*(uProfI.w-1.),i0=floor(f);float h0=texelFetch(uProf,ivec2(int(i0),0),0).r,h1=texelFetch(uProf,ivec2(int(min(i0+1.,uProfI.w-1.)),0),0).r,sl=(h1-h0)*(uProfI.w-1.)/(uProfI.z-uProfR);d.z+=mix(h0,h1,f-i0);if(rr>1e-4)n.xy-=(q/rr)*sl;cr+=abs(sl)*.22;}
float e=min(min(aUV.x,1.-aUV.x),min(aUV.y,1.-aUV.y));d.xy*=smoothstep(0.,.05,e);
vec3 p=vec3(xy+d.xy,d.z);vSurf=d.z;if(aKN.x>1.5)p.z=uZf;
vKind=aKN.x>.5?1.:0.;vN=vKind>.5?vec3(aKN.yz,0.):n;vCrest=cr;vP=p;gl_Position=clip(scr(p));}`;
  const FS_WATER = `#version 300 es
precision highp float;
in vec3 vP;in vec3 vN;in float vKind;in float vCrest;in float vSurf;
uniform sampler2D uPre,uD,uFoam;uniform vec2 uRes,uDep,uOff;uniform vec3 uT,uL,uR,uU;uniform vec4 uBox,uFoamRect;uniform float uZf,uTime,uRip,uCrest,uHoleOn,uFoamOn;
uniform vec3 uDeep,uShal,uSkyA,uSkyB,uSun,uAbs,uFoamCol;uniform vec4 uHole[3];uniform vec4 uHole2[3];
layout(location=0) out vec4 o0;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
void main(){
vec2 suv=gl_FragCoord.xy*uRes;float d=texture(uD,suv).r,zw=uDep.x-(gl_FragCoord.z*2.-1.)*uDep.y,zs=uDep.x-(d*2.-1.)*uDep.y;
if(zs>zw+.03)discard;
bool top=vKind<.5;vec3 N=normalize(vN);
if(!top&&dot(N,uT)<=0.)discard;
vec2 wxy=vP.xy+uOff;
if(top&&uHoleOn>.5){for(int i=0;i<3;i++){if(uHole[i].z<=0.)continue;vec2 q=vP.xy-uHole[i].xy,l=vec2(q.x*uHole2[i].x+q.y*uHole2[i].y,-q.x*uHole2[i].y+q.y*uHole2[i].x);l.x-=uHole2[i].z;float f=abs(l.x)/uHole[i].z;if(f<1.&&abs(l.y)<uHole[i].w*(1.-f*f*f*f))discard;}}
float thick=d>=.99999?1e4:zw-zs;
vec3 rd=-uT;float tx=1e4;if(rd.z<0.)tx=min(tx,(uZf-vP.z)/rd.z);
if(rd.x>1e-4)tx=min(tx,(uBox.z-vP.x)/rd.x);else if(rd.x<-1e-4)tx=min(tx,(uBox.x-vP.x)/rd.x);
if(rd.y>1e-4)tx=min(tx,(uBox.w-vP.y)/rd.y);else if(rd.y<-1e-4)tx=min(tx,(uBox.y-vP.y)/rd.y);
float path=min(thick,max(tx,0.));
if(top){float r1=n2(wxy*.9+vec2(uTime*.7,uTime*.4)),r2=n2(wxy*2.3-vec2(uTime*.9,uTime*1.3));N=normalize(N+vec3((r1-.5),(r2-.5),0.)*uRip);}
vec2 off=vec2(dot(N,uR),-dot(N,uU))*.012*clamp(path*.08,0.,1.)*(top?1.:.25);
vec2 s2=suv+off;float d2=texture(uD,s2).r;if(uDep.x-(d2*2.-1.)*uDep.y>zw)s2=suv;
vec4 sc=texture(uPre,s2);
vec3 Tr=exp(-path*uAbs);float below=top?0.:max(vSurf-vP.z,0.);
vec3 deep=mix(uShal,uDeep,1.-exp(-(path*.022+below*.03)));
vec3 body=sc.rgb*Tr+deep*(1.-Tr*sc.a);
vec3 col;
if(top){
float nv=max(dot(N,uT),0.),F=.02+.98*pow(1.-nv,5.);vec3 R=reflect(-uT,N);
vec3 sky=mix(uSkyB,uSkyA,clamp(R.z*1.4,0.,1.));
col=mix(body,sky,F)+uSun*pow(max(dot(R,uL),0.),160.)+uShal*.1*(dot(N.xy,uL.xy));
float ns=n2(wxy*1.7+uTime*.3)*.6+n2(wxy*4.1-uTime*.5)*.4;
float shore=d>=.99999?0.:smoothstep(1.1,0.,thick)*smoothstep(.25,.75,ns+.25);
float crest=smoothstep(uCrest,uCrest+.3,vCrest+ns*.25-.12)*smoothstep(.3,.7,ns);
float fm=0.;if(uFoamOn>.5){vec2 fu=(vP.xy-uFoamRect.xy)/uFoamRect.zw;if(fu.x>0.&&fu.x<1.&&fu.y>0.&&fu.y<1.){float f=texture(uFoam,fu).r;fm=smoothstep(.12,.6,f*(.55+ns*.9));}}
col=mix(col,uFoamCol,clamp(max(max(shore,crest),fm),0.,1.)*.95);
}else{
col=body+uSkyB*.035;col+=uFoamCol*.5*smoothstep(.55,0.,below);col*=mix(1.,.72,smoothstep(0.,1.,below/max(1.,vSurf-uZf)));
}
o0=vec4(col,1.);}`;
  let pWater = null, gW = null, foamTex = null, foamRev = -1, profTex = null;
  function waterMesh(nx, ny) {
    const a = []; const q = (u0, v0, u1, v1) => { a.push(u0, v0, 0, 0, 0, u1, v0, 0, 0, 0, u1, v1, 0, 0, 0, u0, v0, 0, 0, 0, u1, v1, 0, 0, 0, u0, v1, 0, 0, 0); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) q(i / nx, j / ny, (i + 1) / nx, (j + 1) / ny);
    const wall = (u0, v0, u1, v1, nxx, nyy) => { a.push(u0, v0, 1, nxx, nyy, u1, v1, 1, nxx, nyy, u1, v1, 2, nxx, nyy, u0, v0, 1, nxx, nyy, u1, v1, 2, nxx, nyy, u0, v0, 2, nxx, nyy); };
    for (let i = 0; i < nx; i++) { wall(i / nx, 0, (i + 1) / nx, 0, 0, -1); wall(i / nx, 1, (i + 1) / nx, 1, 0, 1); }
    for (let j = 0; j < ny; j++) { wall(0, j / ny, 0, (j + 1) / ny, -1, 0); wall(1, j / ny, 1, (j + 1) / ny, 1, 0); }
    const g = mkVao([2, 3], 5); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); g.count = a.length / 5; g.key = nx + "x" + ny; return g;
  }
  function drawWater(r, lt, Ld) {
    const w = E.water; if (!w || !w.on) return;
    if (!pWater) pWater = prog(VS_WATER, FS_WATER);
    const key = (w.nx || 120) + "x" + (w.ny || 48); if (!gW || gW.key !== key) gW = waterMesh(w.nx || 120, w.ny || 48);
    // copy what has been drawn so far, so the water can look through itself at it
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.fB0); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fPre); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fW); gl.viewport(0, 0, T.w, T.h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
    const p = pWater; gl.useProgram(p.p); camUniforms(p, r);
    bindTex(0, T.pre); gl.uniform1i(p.u("uPre"), 0); bindTex(1, T.dep); gl.uniform1i(p.u("uD"), 1);
    if (w.foam) { if (!foamTex) { foamTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, foamTex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); } bindTex(2, foamTex); if (w.foamRev !== foamRev) { foamRev = w.foamRev; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, w.foam); } gl.uniform1i(p.u("uFoam"), 2); }
    gl.uniform1f(p.u("uFoamOn"), w.foam ? 1 : 0); const fr = w.foamRect || [w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0]; gl.uniform4f(p.u("uFoamRect"), fr[0], fr[1], fr[2], fr[3]);
    gl.uniform2f(p.u("uRes"), 1 / T.w, 1 / T.h); gl.uniform4f(p.u("uBox"), w.x0, w.y0, w.x1, w.y1); gl.uniform1f(p.u("uZf"), w.floor); gl.uniform1f(p.u("uTime"), w.t || 0); gl.uniform2f(p.u("uOff"), w.off ? w.off[0] : 0, w.off ? w.off[1] : 0); { const rg = new Float32Array(24), rg2 = new Float32Array(24); (w.rings || []).slice(0, 6).forEach((q, n) => { rg[n * 4] = q[0]; rg[n * 4 + 1] = q[1]; rg[n * 4 + 2] = q[2]; rg[n * 4 + 3] = q[3]; rg2[n * 4] = q[4]; rg2[n * 4 + 1] = q[5] || 0; }); gl.uniform4fv(p.u("uRing"), rg); gl.uniform4fv(p.u("uRing2"), rg2); }
    { const pf = w.prof; if (!profTex) { profTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, profTex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array(1)); }
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, profTex); if (pf && pf.h) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, pf.h.length, 1, 0, gl.RED, gl.FLOAT, pf.h); gl.uniform1i(p.u("uProf"), 5); gl.uniform4f(p.u("uProfI"), pf ? pf.x : 0, pf ? pf.y : 0, pf ? pf.rMax : 1, pf && pf.h ? pf.h.length : 0); gl.uniform1f(p.u("uProfR"), pf ? pf.rMin || 0 : 0); gl.activeTexture(gl.TEXTURE0); }
    const W8 = new Float32Array(32), Q8 = new Float32Array(32); (w.waves || []).slice(0, 8).forEach((v, i) => { W8[i * 4] = v[0] * v[2]; W8[i * 4 + 1] = v[1] * v[2]; W8[i * 4 + 2] = v[3]; W8[i * 4 + 3] = v[4]; Q8[i * 4] = v[5] || 0; Q8[i * 4 + 1] = v[6] ?? 0.4; });
    for (let i = 0; i < 8; i++) if (W8[i * 4] === 0 && W8[i * 4 + 1] === 0) W8[i * 4] = 1;
    gl.uniform4fv(p.u("uW"), W8); gl.uniform4fv(p.u("uWq"), Q8);
    gl.uniform3fv(p.u("uT"), cam.t); gl.uniform3fv(p.u("uR"), cam.r); gl.uniform3fv(p.u("uU"), cam.u); gl.uniform3fv(p.u("uL"), Ld);
    const c = lt ? w.light || w.pal : w.pal; for (const k of ["Deep", "Shal", "SkyA", "SkyB", "Sun", "Abs", "FoamCol"]) gl.uniform3fv(p.u("u" + k), c[k]);
    gl.uniform1f(p.u("uRip"), w.rip ?? 0.25); gl.uniform1f(p.u("uCrest"), w.crest ?? 0.5);
    const H = new Float32Array(12), H2 = new Float32Array(12); (w.holes || []).slice(0, 3).forEach((h, i) => { H[i * 4] = h.x; H[i * 4 + 1] = h.y; H[i * 4 + 2] = h.L; H[i * 4 + 3] = h.B; H2[i * 4] = Math.cos(h.a || 0); H2[i * 4 + 1] = Math.sin(h.a || 0); H2[i * 4 + 2] = h.c || 0; });
    gl.uniform4fv(p.u("uHole"), H); gl.uniform4fv(p.u("uHole2"), H2); gl.uniform1f(p.u("uHoleOn"), (w.holes || []).length ? 1 : 0);
    gl.bindVertexArray(gW.vao); gl.drawArrays(gl.TRIANGLES, 0, gW.count);
  }
  function prog(vs, fs) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error("mk2 shader", gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error("mk2 link", gl.getProgramInfoLog(p));
    const loc = {}; return { p, u: (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n))) };
  }
  const pMain = prog(VS_MAIN, FS_MAIN), pShadow = prog(VS_SHADOW, FS_SHADOW), pLine = prog(VS_LINE, FS_LINE), pSpr = prog(VS_SPR, FS_SPR), pAO = prog(VS_FS, FS_AO), pRes = prog(VS_FS, FS_RES), pBlur = prog(VS_FS, FS_BLUR), pFin = prog(VS_FS, FS_FIN);
  function mkVao(layout, stride) {
    const vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    let off = 0; layout.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, off * 4); off += n; });
    gl.bindVertexArray(null); return { vao, vb, count: 0 };
  }
  const gO = mkVao([3, 3, 4, 3, 3], ST), gS = mkVao([3, 3, 4, 3, 3], ST), gT = mkVao([3, 3, 4, 3, 3], ST), gL = mkVao([3, 3, 2, 1, 4], 13), gP = mkVao([3, 3, 4, 2], 12), gFS = gl.createVertexArray();
  function upload() { for (const [g, b] of [[gO, bufO], [gS, bufS], [gT, bufT], [gL, bufL], [gP, bufP]]) { gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.bufferData(gl.ARRAY_BUFFER, b.a.subarray(0, b.n), gl.DYNAMIC_DRAW); g.count = b.n / b.stride; } }
  const tex = (w, h, fmt, ifmt, type, filt) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const fbo = (cols, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); cols.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers(cols.length ? cols.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]); if (!cols.length) gl.readBuffer(gl.NONE); return f; };
  const SH = opt.shadowSize || 2048;
  const shTex = tex(SH, SH, gl.DEPTH_COMPONENT, gl.DEPTH_COMPONENT24, gl.UNSIGNED_INT, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shFbo = fbo([], shTex);
  let T = null, pw = 0, ph = 0, ss = 0;
  function targets(w, h) {
    if (T) { for (const t of T.all) gl.deleteTexture(t); for (const f of T.fbos) gl.deleteFramebuffer(f); }
    const R8 = (ww, hh, f = gl.LINEAR) => tex(ww, hh, gl.RGBA, gl.RGBA8, gl.UNSIGNED_BYTE, f);
    const col = R8(w, h), emi = R8(w, h), nor = R8(w, h, gl.NEAREST), dep = tex(w, h, gl.DEPTH_COMPONENT, gl.DEPTH_COMPONENT24, gl.UNSIGNED_INT, gl.NEAREST), res = R8(w, h);
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), ao = R8(hw, hh);
    const bl = [1, 2, 3].map((i) => { const bw = Math.max(1, w >> i), bh = Math.max(1, h >> i); const a = R8(bw, bh), b = R8(bw, bh); return { w: bw, h: bh, a, b, fa: fbo([a]), fb: fbo([b]) }; });
    const pre = R8(w, h, gl.NEAREST), wrb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, wrb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    const fW = fbo([res]); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, wrb);
    if (T && T.wrb) gl.deleteRenderbuffer(T.wrb);
    T = { w, h, hw, hh, col, emi, nor, dep, res, pre, wrb, ao, bl, fA: fbo([col, emi, nor], dep), fAO: fbo([ao]), fB0: fbo([res]), fB1: fbo([res, emi], dep), fPre: fbo([pre]), fW };
    T.all = [col, emi, nor, dep, res, pre, ao, ...bl.flatMap((b) => [b.a, b.b])]; T.fbos = [T.fA, T.fAO, T.fB0, T.fB1, T.fPre, T.fW, ...bl.flatMap((b) => [b.fa, b.fb])];
  }
  let quality = opt.quality || 1, slowFrames = 0, fastFrames = 0;
  function resize() {
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    ss = Math.min(2, Math.max(dpr, 1.5)) * quality;
    const w = Math.max(2, Math.round(r.width * ss)), h = Math.max(2, Math.round(r.height * ss));
    if (w !== pw || h !== ph) { pw = w; ph = h; cv.width = w; cv.height = h; targets(w, h); }
    return r;
  }
  const bindTex = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  // a picture wrapped round a sphere (E.globe = { img, rev, over, overRev, c: [x, y, z], glow }): parts made with tex: true take their colour from it
  let blankTex = null, gTex = null, gRev = null, oTex = null, oRev = null;
  const picTex = (t, src, rep) => { t = t || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, rep ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  function globeTextures() {
    if (!blankTex) { blankTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, blankTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); }
    const G = E.globe;
    if (G && G.img) { if (!gTex || gRev !== G.rev) { gTex = picTex(gTex, G.img, true); gRev = G.rev; } if (G.over && (!oTex || oRev !== G.overRev)) { oTex = picTex(oTex, G.over, true); oRev = G.overRev; } }
    bindTex(5, G && G.img && gTex ? gTex : blankTex); bindTex(6, G && G.over && oTex ? oTex : blankTex); gl.uniform1i(pMain.u("uEarth"), 5); gl.uniform1i(pMain.u("uOver"), 6);
    const c = (G && G.c) || [0, 0, 0]; gl.uniform4f(pMain.u("uGc"), c[0], c[1], c[2], G ? G.glow ?? 1 : 0); gl.activeTexture(gl.TEXTURE0);
  }
  function camUniforms(p, r) {
    const s = Math.min(r.width / W, r.height / H);
    gl.uniform4f(p.u("uCam"), cam.sA, cam.cA, cam.sE, cam.cE); gl.uniform3f(p.u("uOK"), cam.ox, cam.oy, cam.k);
    gl.uniform4f(p.u("uScr"), W / 2, H / 2, (2 * s) / r.width, (-2 * s) / r.height); gl.uniform2f(p.u("uDep"), dMid, dHalf);
  }
  let dMid = 0, dHalf = 10;
  function drawFrame() {
    const t0 = performance.now(), r = resize(), lt = light();
    if (r.width < 4 || r.height < 4) return;
    const fs = Math.min(r.width / W, r.height / H); if (fs !== fsNow) { fsNow = fs; stage.style.setProperty("--mk-fw", W * fs + "px"); stage.style.setProperty("--mk-fh", H * fs + "px"); stage.style.setProperty("--mk-ts", String(Math.max(1, 0.8 / fs))); }
    // depth range and the shadow frustum from what is in the frame
    const lo = bb.lo[0] > bb.hi[0] ? [-1, -1, -1] : bb.lo, hi = bb.lo[0] > bb.hi[0] ? [1, 1, 1] : bb.hi;
    let dl = 1e9, dh = -1e9; for (let i = 0; i < 8; i++) { const d = depthOf([i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]]); dl = Math.min(dl, d); dh = Math.max(dh, d); }
    dMid = (dl + dh) / 2; dHalf = (dh - dl) / 2 + 0.5; dHalf *= 2.2;
    const sb = E.shadowBox, slo = sb ? [Math.max(lo[0], sb[0]), Math.max(lo[1], sb[1]), Math.max(lo[2], sb[2])] : lo, shi = sb ? [Math.min(hi[0], sb[3]), Math.min(hi[1], sb[4]), Math.min(hi[2], sb[5])] : hi;
    const LC = [(slo[0] + shi[0]) / 2, (slo[1] + shi[1]) / 2, (slo[2] + shi[2]) / 2], LR = Math.hypot(shi[0] - slo[0], shi[1] - slo[1], shi[2] - slo[2]) / 2 + 0.01;
    const tH = [cam.cA, cam.sA, 0], Ld = nrm([-0.62 * cam.r[0] + 0.22 * tH[0], -0.62 * cam.r[1] + 0.22 * tH[1], 0.95]);
    const LX = nrm(crs([0, 0, 1], Ld)), LY = crs(Ld, LX);
    const lightU = (p) => { gl.uniform3fv(p.u("uLX"), LX); gl.uniform3fv(p.u("uLY"), LY); gl.uniform3fv(p.u("uLZ"), Ld); gl.uniform3fv(p.u("uLC"), LC); gl.uniform1f(p.u("uLR"), LR); };
    gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    // 1 shadow map
    gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pShadow.p); lightU(pShadow); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    gl.bindVertexArray(gO.vao); gl.drawArrays(gl.TRIANGLES, 0, gO.count);
    if (E.xray < 0.35 && gS.count) { gl.bindVertexArray(gS.vao); gl.drawArrays(gl.TRIANGLES, 0, gS.count); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // 2 opaque geometry: colour, glow, normals, depth
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fA); gl.viewport(0, 0, T.w, T.h);
    gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 2, [0.5, 0.5, 0, 0]); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(pMain.p); camUniforms(pMain, r); lightU(pMain); globeTextures();
    gl.uniform3fv(pMain.u("uR"), cam.r); gl.uniform3fv(pMain.u("uU"), cam.u); gl.uniform3fv(pMain.u("uT"), cam.t); gl.uniform3fv(pMain.u("uL"), Ld);
    gl.uniform1f(pMain.u("uShT"), 2 / SH); bindTex(0, shTex); gl.uniform1i(pMain.u("uSh"), 0);
    const L = E.light;
    gl.uniform3fv(pMain.u("uSky"), lt ? L.skyL : L.sky); gl.uniform3fv(pMain.u("uGnd"), lt ? L.gndL : L.gnd); gl.uniform3fv(pMain.u("uKey"), lt ? L.keyL : L.key);
    gl.uniform3fv(pMain.u("uXcol"), lt ? [0.12, 0.42, 0.95] : [0.4, 0.82, 1]); gl.uniform1f(pMain.u("uXray"), E.xray); gl.uniform1f(pMain.u("uLightT"), lt ? 0.25 : 0.75); gl.uniform1f(pMain.u("uXfill"), lt ? 0.7 : 0);
    gl.uniform1i(pMain.u("uMode"), 0); gl.bindVertexArray(gO.vao); gl.drawArrays(gl.TRIANGLES, 0, gO.count);
    // 3 ambient occlusion at half size
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(gFS);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fAO); gl.viewport(0, 0, T.hw, T.hh); gl.useProgram(pAO.p);
    bindTex(0, T.dep); gl.uniform1i(pAO.u("uD"), 0); bindTex(1, T.nor); gl.uniform1i(pAO.u("uN"), 1);
    const sc = Math.min(r.width / W, r.height / H) * cam.k; // css pixels per world unit
    gl.uniform2f(pAO.u("uPU"), sc / r.width, sc / r.height); gl.uniform1f(pAO.u("uRange"), dHalf * 2); gl.uniform1f(pAO.u("uRad"), E.aoRadius);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 4 resolve: occlusion and ink lines over the colour
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fB0); gl.viewport(0, 0, T.w, T.h); gl.useProgram(pRes.p);
    bindTex(0, T.col); gl.uniform1i(pRes.u("uC"), 0); bindTex(1, T.nor); gl.uniform1i(pRes.u("uN"), 1); bindTex(2, T.dep); gl.uniform1i(pRes.u("uD"), 2); bindTex(3, T.ao); gl.uniform1i(pRes.u("uA"), 3);
    gl.uniform2f(pRes.u("uTx"), 1 / T.w, 1 / T.h); gl.uniform2f(pRes.u("uTa"), 1 / T.hw, 1 / T.hh);
    gl.uniform4f(pRes.u("uInk"), lt ? 0.16 : 0, lt ? 0.16 : 0, lt ? 0.19 : 0, E.ink * (lt ? 0.75 : 1)); gl.uniform1f(pRes.u("uAo"), E.ao);
    gl.uniform1f(pRes.u("uEd"), (E.inkDepth / cam.k) / (dHalf * 2)); // depth edges: a step of about 1.5 px worth of world, whatever the scene's scale gl.uniform1f(pRes.u("uEw"), Math.max(1, ss * 0.75));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 4b the sea, if the figure has one
    drawWater(r, lt, Ld);
    // 5 see-through things on top: x-ray shells, glass, lines, sprites
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fB1); gl.viewport(0, 0, T.w, T.h); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(pMain.p); bindTex(0, shTex); globeTextures();
    if (gS.count) { gl.uniform1i(pMain.u("uMode"), 2); gl.bindVertexArray(gS.vao); gl.drawArrays(gl.TRIANGLES, 0, gS.count); }
    if (tRanges.length) { gl.uniform1i(pMain.u("uMode"), 1); gl.bindVertexArray(gT.vao); for (const t of tRanges.sort((a, b) => a.d - b.d)) gl.drawArrays(gl.TRIANGLES, t.start, t.count); }
    if (gL.count) { gl.useProgram(pLine.p); camUniforms(pLine, r); gl.uniform1f(pLine.u("uAddOK"), 1); gl.bindVertexArray(gL.vao); gl.drawArrays(gl.TRIANGLES, 0, gL.count); }
    if (gP.count) { gl.useProgram(pSpr.p); camUniforms(pSpr, r); gl.uniform1f(pSpr.u("uAddOK"), lt ? 0 : 1); gl.bindVertexArray(gP.vao); gl.drawArrays(gl.TRIANGLES, 0, gP.count); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    // 6 bloom
    gl.bindVertexArray(gFS); gl.useProgram(pBlur.p); gl.uniform1i(pBlur.u("uC"), 0);
    let src = T.emi, sw = T.w, sh2 = T.h;
    for (const b of T.bl) {
      gl.viewport(0, 0, b.w, b.h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fa); bindTex(0, src); gl.uniform2f(pBlur.u("uDir"), 1 / b.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); bindTex(0, b.a); gl.uniform2f(pBlur.u("uDir"), 0, 1 / b.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      src = b.b;
    }
    // 7 anti-alias and add the bloom
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, pw, ph); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pFin.p); bindTex(0, T.res); gl.uniform1i(pFin.u("uC"), 0); bindTex(1, T.bl[0].b); gl.uniform1i(pFin.u("uB1"), 1); bindTex(2, T.bl[1].b); gl.uniform1i(pFin.u("uB2"), 2); bindTex(3, T.bl[2].b); gl.uniform1i(pFin.u("uB3"), 3);
    gl.uniform2f(pFin.u("uTx"), 1 / T.w, 1 / T.h); gl.uniform1f(pFin.u("uBloom"), E.bloom * (lt ? 0.7 : 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    // drop the resolution if the machine can't keep up, raise it again if it can
    const ms = performance.now() - t0;
    if (!window.__mk2fixed) { if (ms > 22) { fastFrames = 0; if (++slowFrames > 20 && quality > 0.55) { quality = Math.max(0.55, quality - 0.15); slowFrames = 0; } } else if (ms < 9) { slowFrames = 0; if (++fastFrames > 240 && quality < (opt.quality || 1)) { quality = Math.min(opt.quality || 1, quality + 0.15); fastFrames = 0; } } }
    E.ms = ms;
  }

  // ---------------- view control: drag to rotate, pinch or ctrl-wheel to zoom, double click to reset ----------------
  let xrGoal = 0;
  function stepView() {
    const k = 0.28;
    view.az += (goal.az - view.az) * k; view.el += (goal.el - view.el) * k; view.zoom += (goal.zoom - view.zoom) * k;
    if (goal.off) { if (!view.off) view.off = [0, 0, 0]; for (let i = 0; i < 3; i++) view.off[i] += (goal.off[i] - view.off[i]) * (goal.offK || k); }
    E.xray += (xrGoal - E.xray) * 0.16; if (Math.abs(xrGoal - E.xray) < 0.004) E.xray = xrGoal;
    applyView();
  }
  const moving = () => Math.abs(goal.az - view.az) > 0.02 || Math.abs(goal.el - view.el) > 0.02 || Math.abs(goal.zoom - view.zoom) > 0.002 || Math.abs(xrGoal - E.xray) > 0.004 || (goal.off && view.off && Math.hypot(goal.off[0] - view.off[0], goal.off[1] - view.off[1], goal.off[2] - view.off[2]) > 0.05);
  let idleOn = false;
  function idle() { idleOn = false; if (!moving()) return; if (performance.now() - lastFlush > 60 && haveFrame && !open) { stepView(); drawFrame(); if (E.onIdle) E.onIdle(); } kick(); }
  function kick() { if (!idleOn) { idleOn = true; requestAnimationFrame(idle); } }
  const ptrs = new Map(); let pinch = 0, used = false;
  const noDrag = (t) => t.closest && t.closest("button,input,a,select,.mk-tools,[data-nodrag]");
  stage.addEventListener("pointerdown", (ev) => { if (noDrag(ev.target) || (ev.pointerType === "mouse" && ev.button !== 0)) return; ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } stage.classList.add("mk-drag"); });
  window.addEventListener("pointermove", (ev) => {
    const p = ptrs.get(ev.pointerId); if (!p) return;
    const dx = ev.clientX - p[0], dy = ev.clientY - p[1]; ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (ptrs.size === 1) { goal.az += dx * 0.42; if (ev.pointerType !== "touch") goal.el = Math.min(82, Math.max(8, goal.el + dy * 0.3)); }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch > 0) goal.zoom = Math.min(3.2, Math.max(0.6, goal.zoom * (d / pinch))); pinch = d; }
    if (!used) { used = true; stage.classList.add("mk-used"); }
    kick();
  });
  const up = (ev) => { ptrs.delete(ev.pointerId); if (!ptrs.size) stage.classList.remove("mk-drag"); pinch = 0; };
  window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  stage.addEventListener("wheel", (ev) => { if (!ev.ctrlKey && !ev.metaKey && !document.fullscreenElement) return; ev.preventDefault(); goal.zoom = Math.min(3.2, Math.max(0.6, goal.zoom * Math.exp(-ev.deltaY * 0.004))); kick(); }, { passive: false });
  stage.addEventListener("dblclick", (ev) => { if (noDrag(ev.target)) return; home(); });
  function home() { goal.az = base.az + Math.round((view.az - base.az) / 360) * 360; goal.el = base.el; goal.zoom = 1; kick(); }
  function setXray(on) { xrGoal = on ? 1 : 0; kick(); }
  function bindTools(root) {
    const q = (n) => root.querySelector('[data-mk="' + n + '"]');
    const x = q("xray"); if (x) x.addEventListener("click", () => { setXray(!xrGoal); x.setAttribute("aria-pressed", String(!!xrGoal)); });
    const h = q("home"); if (h) h.addEventListener("click", home);
    const zi = q("zin"); if (zi) zi.addEventListener("click", () => { goal.zoom = Math.min(3.2, goal.zoom * 1.25); kick(); });
    const zo = q("zout"); if (zo) zo.addEventListener("click", () => { goal.zoom = Math.max(0.6, goal.zoom / 1.25); kick(); });
    const f = q("full"); if (f) { const host = stage.closest("[data-mk-full]") || stage; if (!document.fullscreenEnabled || !host.requestFullscreen) f.hidden = true; else f.addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else host.requestFullscreen().catch(() => {}); }); }
  }
  new ResizeObserver(() => { if (haveFrame && !open && !window.__mk2skip) { drawFrame(); } }).observe(cv);

  const E = {
    ok: true, prism, box, cyl, circle, rrect, lathe, tube, sphere, tris, loft, mesh, roundPoly, callouts, faceMatrix, render, line: (...a) => { if (touch()) line(...a); }, sprite: (...a) => { if (touch()) sprite(...a); },
    project, depthOf, px: () => cam.k, rgb, lin, view, goal, home, setXray, bindTools, get xrayOn() { return !!xrGoal; },
    xray: 0, mat: opt.mat || "satin", bevel: opt.bevel ?? 1.2 / (base.scale * UNIT), ao: opt.ao ?? 0.85, aoRadius: opt.aoRadius ?? 26 / (base.scale * UNIT), ink: opt.ink ?? 0.5, inkDepth: opt.inkDepth ?? 1.5, bloom: opt.bloom ?? 1,
    plate: opt.plate || null, shadowBox: opt.shadowBox || null, water: null, ms: 0, cpu: 0, triCount: 0, get fs() { return fsNow; }, cam: () => cam,
    light: { sky: [0.4, 0.43, 0.48], gnd: [0.15, 0.145, 0.14], key: [0.98, 0.94, 0.88], skyL: [0.6, 0.61, 0.64], gndL: [0.34, 0.33, 0.32], keyL: [0.78, 0.76, 0.72] },
    get VIEW() { return cam.t; },
  };
  return E;
}
