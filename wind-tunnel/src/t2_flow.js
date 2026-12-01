// ===================== the wind tunnel: the air =====================
// Everything drawn about the air comes out of the solver: the smoke is carried by its velocities, the colours on her hide
// are its pressures, the haze behind her is where its air has slowed, and her tail is pushed by the air it finds there.
let voxDirty = true, voxAt = 0, uEff = 0, stepMs = 5, stepsPer = 2, frameNo = 0;
const w2c = (w, o) => { o[0] = w[0] / CELL; o[1] = (w[1] + LY / 2) / CELL; o[2] = w[2] / CELL; return o; };
function voxelise() {
  const kit = kitOf(S.pose), X = bodyXf(), R = X.R, t = X.t, hat = S.hat === "on", mid = toWorld(X, kit.ball ? kit.ball.c : [0.25, 0, 0.9 + (G_POSE[S.pose].dz || 0)]), rr = kit.ball ? 0.8 : 1.75;
  lb.setSolid((i, j, k) => {
    const wx = (i + 0.5) * CELL, wy = -LY / 2 + (j + 0.5) * CELL, wz = (k + 0.5) * CELL, ax = wx - mid[0], ay = wy - mid[1], az = wz - mid[2];
    if (ax * ax + ay * ay + az * az > rr * rr) return false;
    const dx = wx - t[0], dy = wy - t[1], dz = wz - t[2], x = R[0] * dx + R[3] * dy + R[6] * dz, y = R[1] * dx + R[4] * dy + R[7] * dz, z = R[2] * dx + R[5] * dy + R[8] * dz;
    return kit.solid(x, y, z, 0.035) || (hat && kit.hatSolid(x, y, z));
  });
  voxDirty = false; voxAt = frameNo;
}
// how fast the toy air moves for a given dial speed: slow enough to watch at a breeze, as fast as the method allows in a gale
const latticeU = (kmh) => (kmh < 0.5 ? 0 : 0.04 + 0.085 * Math.sqrt(Math.min(1, kmh / 420)));

// ---- smoke: a thread from each nozzle, made of beads let go one after another and carried along by the air ----
const BEADS = 170, NN = NOZ.length, sm = { p: new Float32Array(NN * BEADS * 3), age: new Float32Array(NN * BEADS).fill(-1), head: 0, wait: 0 }, vv = [0, 0, 0];
function smokeStep() {
  const P = sm.p, A = sm.age, n = NN * BEADS;
  for (let i = 0; i < n; i++) { if (A[i] < 0) continue; const j = i * 3; lb.sample(P[j], P[j + 1], P[j + 2], vv, false); P[j] += vv[0]; P[j + 1] += vv[1]; P[j + 2] += vv[2]; A[i]++; if (P[j] > NX - 0.6 || P[j] < 0 || lb.isSolid(P[j], P[j + 1], P[j + 2])) A[i] = -1; }
  if (lb.U < 0.004) return;
  sm.wait -= lb.U; if (sm.wait > 0) return; sm.wait += 0.42;
  sm.head = (sm.head + 1) % BEADS;
  for (let k = 0; k < NN; k++) { const i = k * BEADS + sm.head, j = i * 3, c = NOZ[k]; P[j] = c[0] / CELL + 0.4; P[j + 1] = (c[1] + LY / 2) / CELL; P[j + 2] = c[2] / CELL; A[i] = 0; }
}
function smokeDraw(alpha) {
  if (alpha < 0.02) return;
  const P = sm.p, A = sm.age, col = PALT.smoke, s = CELL * U, ox = -OX * U, oy = (-LY / 2) * U, a = [0, 0, 0], b = [0, 0, 0];
  for (let k = 0; k < NN; k++) {
    for (let m = 0; m < BEADS - 1; m++) {
      const i0 = k * BEADS + ((sm.head - m + BEADS * 2) % BEADS), i1 = k * BEADS + ((sm.head - m - 1 + BEADS * 2) % BEADS);
      if (A[i0] < 0 || A[i1] < 0) continue;
      const j0 = i0 * 3, j1 = i1 * 3, dx = P[j0] - P[j1], dy = P[j0 + 1] - P[j1 + 1], dz = P[j0 + 2] - P[j1 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > 3.2) continue;
      const fade = Math.min(1, (BEADS - m) / 30) * Math.min(1, (m + 2) / 6) * (1 - Math.min(0.75, Math.max(0, d - 0.6) / 3.4));
      a[0] = ox + P[j0] * s; a[1] = oy + P[j0 + 1] * s; a[2] = P[j0 + 2] * s; b[0] = ox + P[j1] * s; b[1] = oy + P[j1 + 1] * s; b[2] = P[j1 + 2] * s;
      E.line(a, b, 1.7, col, alpha * fade * (lightTheme ? 0.6 : 0.55), false);
    }
  }
}
// ---- the wake: wherever the air (averaged over a little while) has lost more than half its speed ----
let wakePts = [];
function wakeFind() {
  wakePts = []; if (lb.U < 0.02) return;
  const X = bodyXf(), xc = Math.max(4, Math.floor((X.t[0] - 1.6) / CELL));
  for (let i = xc; i < NX - 2; i += 2) {
    const free = Math.max(lb.uxA[lb.idx(i + 1, 2, NZ - 1)], lb.uxA[lb.idx(i + 1, NY - 1, NZ - 1)]); if (free < 0.012) continue;   // the air well clear of her at this point along the tunnel
    for (let k = 1; k < NZ; k += 2) for (let j = 1; j < NY; j += 2) { const q = lb.idx(i + 1, j + 1, k + 1); if (lb.solid[q]) continue; const d = 1 - lb.uxA[q] / free; if (d > 0.55) wakePts.push([(i + 0.5) * CELL, -LY / 2 + (j + 0.5) * CELL, (k + 0.5) * CELL, Math.min(1, (d - 0.55) / 0.6)]); }
  }
  if (wakePts.length > 900) wakePts = [];   // the whole tunnel is not a wake: the air is still getting going
}
function wakeDraw(alpha) { if (alpha < 0.02) return; for (const w of wakePts) E.sprite(ST(w), 0.21 * U, PALT.wake, alpha * w[3] * (lightTheme ? 0.09 : 0.045), !lightTheme, 0); }

// ---- pressure paint: blue where the air pulls (suction), red where it pushes ----
const RAMP = []; for (let i = 0; i < 64; i++) { const cp = -1.5 + (2.5 * i) / 63; RAMP.push(cp < 0 ? gMix("#f2efe9", "#1f5fbf", Math.pow(-cp / 1.5, 0.8)) : gMix("#f2efe9", "#d1261f", Math.pow(cp, 0.8))); }
let paintX = null, pRef = 0; const pc = [0, 0, 0];
const paintFn = (p, n) => {
  const X = paintX, R = X.R, t = X.t, o = 0.11, x = p[0] + n[0] * o, y = p[1] + n[1] * o, z = p[2] + n[2] * o;
  const wx = R[0] * x + R[1] * y + R[2] * z + t[0], wy = R[3] * x + R[4] * y + R[5] * z + t[1], wz = R[6] * x + R[7] * y + R[8] * z + t[2];
  const v = lb.pressureAt(wx / CELL, (wy + LY / 2) / CELL, Math.max(0.3, wz / CELL));
  if (!(v === v)) return -1;
  const cp = ((v - pRef) * 2) / (3 * uEff * uEff), l = Math.round(((cp + 1.5) / 2.5) * 63);
  return l < 0 ? 0 : l > 63 ? 63 : l;
};
function paintStart() { paintX = bodyXf(); pRef = lb.pressureAt(2.5, 2.5, NZ - 2.5); if (!(pRef === pRef)) pRef = 0; }

// ---- her tail, and her hat when it is hanging by its strap: beads on a string, pushed by the air they are in ----
const TAILN = 10; let tail = null, tailV = null, bob = null, bobV = [0, 0, 0];
function tailReset() { const kit = kitOf(S.pose), X = bodyXf(); tail = gertieTailRest(kit).map((p) => toWorld(X, p)); tailV = tail.map(() => [0, 0, 0]); }
const windAt = (w, out) => { lb.sample(w[0] / CELL, (w[1] + LY / 2) / CELL, w[2] / CELL, out, false); const k = lb.U > 0.004 ? S.vNow / 3.6 / lb.U : 0; out[0] *= k; out[1] *= k; out[2] *= k; return out; };
function stringStep(pts, vel, root, seg, kd, dt, X, kit) {
  const w = [0, 0, 0], n = pts.length;
  pts[0][0] = root[0]; pts[0][1] = root[1]; pts[0][2] = root[2];
  for (let i = 1; i < n; i++) {
    const p = pts[i], v = vel[i]; windAt(p, w);
    const rx = w[0] - v[0], ry = w[1] - v[1], rz = w[2] - v[2], sp = Math.sqrt(rx * rx + ry * ry + rz * rz); let ax = kd * sp * rx, ay = kd * sp * ry, az = kd * sp * rz - 9.81;
    const am = Math.sqrt(ax * ax + ay * ay + az * az), lim = 420; if (am > lim) { ax *= lim / am; ay *= lim / am; az *= lim / am; }
    v[0] = (v[0] + ax * dt) * 0.93; v[1] = (v[1] + ay * dt) * 0.93; v[2] = (v[2] + az * dt) * 0.93;
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
  }
  for (let it = 0; it < 6; it++) for (let i = 1; i < n; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = seg / d; b[0] = a[0] + dx * k; b[1] = a[1] + dy * k; b[2] = a[2] + dz * k; if (b[2] < 0.035) b[2] = 0.035; if (b[0] > NET - 0.03) b[0] = NET - 0.03; }
  // keep it out of her: if a bead has ended up inside, put it back on the outside along the way it came
  if (kit) for (let i = 1; i < n; i++) { const b = pts[i], dx = b[0] - X.t[0], dy = b[1] - X.t[1], dz = b[2] - X.t[2], R = X.R, x = R[0] * dx + R[3] * dy + R[6] * dz, y = R[1] * dx + R[4] * dy + R[7] * dz, z = R[2] * dx + R[5] * dy + R[8] * dz; if (kit.solid(x, y, z, 0.03)) { const c = toWorld(X, kit.ball ? kit.ball.c : [x, 0, Math.min(1.25, Math.max(0.75, z)) + (G_POSE[S.pose].dz || 0)]), ox = b[0] - c[0], oy = b[1] - c[1], oz = b[2] - c[2], ol = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1e-6; b[0] += (ox / ol) * 0.03; b[1] += (oy / ol) * 0.03; b[2] += (oz / ol) * 0.03; vel[i][0] *= 0.5; vel[i][1] *= 0.5; vel[i][2] *= 0.5; } }
  for (let i = 1; i < n; i++) { const v = vel[i]; for (let k = 0; k < 3; k++) if (!(Math.abs(v[k]) < 80)) v[k] = Math.sign(v[k] || 0) * 80; }
}
function tailStep(dt) {
  const kit = kitOf(S.pose), X = bodyXf(), root = toWorld(X, kit.tailRoot);
  if (!tail || !(tail[TAILN - 1][0] === tail[TAILN - 1][0])) tailReset();
  const seg = (kit.ball ? 0.5 : 1.0) / (TAILN - 1), h = dt / 3;
  for (let s = 0; s < 3; s++) stringStep(tail, tailV, root, seg, 0.027, h, X, kit);
}
// where the strap is fixed: under her chin
const chinAt = (X) => { const kit = kitOf(S.pose), h = kit.hatSeat; return toWorld(X, [h.o[0] + h.ex[0] * 0.035 - h.ez[0] * 0.25, 0, h.o[2] + h.ex[2] * 0.035 - h.ez[2] * 0.25]); };
function bobStep(dt) {
  const X = bodyXf(), chin = chinAt(X);
  if (!bob) { bob = [chin.slice(), [chin[0] + 0.05, chin[1], chin[2] - 0.3]]; bobV = [[0, 0, 0], [1.5, 0, 1]]; }
  for (let s = 0; s < 3; s++) stringStep(bob, bobV, chin, 0.32, 0.107, dt / 3, X, null);
}
// one frame of air: as many solver steps as the machine can spare
function flowStep() {
  frameNo++;
  if (voxDirty && frameNo - voxAt >= 2) voxelise();
  const target = latticeU(S.vNow);
  const n = window.__mk2fixed ? 2 : stepsPer >= 1 ? stepsPer : frameNo % 2, t0 = performance.now();   // on a slow machine: one step every other frame, and the smoke just moves more slowly
  for (let s = 0; s < n; s++) { lb.U += Math.max(-0.0012, Math.min(0.0009, target - lb.U)); lb.gy = lb.U * 0.03 * Math.sin(lb.steps * 0.011); lb.gz = lb.U * 0.02 * Math.sin(lb.steps * 0.0077 + 1); lb.step(); smokeStep(); uEff += (lb.U - uEff) * 0.03; }
  if (n > 0) { const ms = (performance.now() - t0) / n; stepMs += (ms - stepMs) * 0.08; }
  if (frameNo % 30 === 0) stepsPer = stepMs > 15 ? 0.5 : stepMs > 8 ? 1 : stepMs < 3.2 ? 3 : 2;
  if (S.wake && frameNo % 6 === 0) wakeFind();
}
