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
const latticeU = (kmh) => (kmh < 0.5 ? 0 : 0.035 + 0.095 * Math.sqrt(Math.min(1, kmh / VMAX)));

// ---- smoke: a thread from each nozzle, made of beads let go one after another and carried along by the air ----
// How fast the smoke and dust cross the screen: slowed down so that you can follow it, but always quicker for more wind.
// In cells per sixtieth of a second: a breeze drifts, a gale streaks, and flat out it crosses the tunnel in under half a second.
const visSpeed = (kmh) => (kmh < 0.3 ? 0 : 0.06 + 2.4 * Math.pow(kmh / VMAX, 0.6));
const slowMo = (kmh) => { const v = visSpeed(kmh) * CELL * 60; return v > 0 ? kmh / 3.6 / v : 1; };
const BEADS = 130, GAP = 0.6, NN = NOZ.length, sm = { p: new Float32Array(NN * BEADS * 3), age: new Float32Array(NN * BEADS).fill(-1), sp: new Float32Array(NN * BEADS), head: 0, still: 0, gap: 0, run: 0 }, vv = [0, 0, 0];
// dust: flecks let in all over the mouth of the tunnel and carried by the same air. Each is drawn as the streak it made this frame
const DUST = 170, du = { p: new Float32Array(DUST * 3), d: new Float32Array(DUST * 3), sp: new Float32Array(DUST), on: 0 };
let dseed = 7; const drand = () => { dseed = (dseed * 16807) % 2147483647; return dseed / 2147483647; };
const dustSpawn = (i, anywhere) => { const j = i * 3; du.p[j] = anywhere ? 1 + drand() * (NX - 3) : 0.6 + drand(); du.p[j + 1] = 0.6 + drand() * (NY - 1.2); du.p[j + 2] = 0.4 + Math.pow(drand(), 1.25) * (NZ - 1); du.d[j] = du.d[j + 1] = du.d[j + 2] = 0; };
for (let i = 0; i < DUST; i++) dustSpawn(i, true);
function smokeStep(dt) {
  const P = sm.p, A = sm.age, SP = sm.sp, n = NN * BEADS, vis = visSpeed(S.vNow) * dt * 60, ur = 1 / Math.max(lb.U, 0.012);
  if (vis <= 0) { sm.still += dt; if (sm.still > 2.5) A.fill(-1); du.on = 0; return; }
  sm.still = 0;
  const N = Math.max(1, Math.ceil(vis / GAP)), h = (vis / N) * ur; sm.run += vis;
  for (let s = 0; s < N; s++) {
    for (let i = 0; i < n; i++) { if (A[i] < 0) continue; const j = i * 3; lb.sample(P[j], P[j + 1], P[j + 2], vv, false); P[j] += vv[0] * h; P[j + 1] += vv[1] * h; P[j + 2] += vv[2] * h; A[i]++; SP[i] = Math.sqrt(vv[0] * vv[0] + vv[1] * vv[1] + vv[2] * vv[2]) * ur; if (P[j] > NX - 0.6 || P[j] < 0 || lb.isSolid(P[j], P[j + 1], P[j + 2])) A[i] = -1; }
    sm.gap += vis / N; if (sm.gap < GAP) continue; sm.gap -= GAP;   // a new bead from each nozzle every 0.6 of a cell of travel
    sm.head = (sm.head + 1) % BEADS;
    for (let k = 0; k < NN; k++) { const i = k * BEADS + sm.head, j = i * 3, c = NOZ[k]; P[j] = c[0] / CELL + 0.4; P[j + 1] = (c[1] + LY / 2) / CELL; P[j + 2] = c[2] / CELL; A[i] = 0; SP[i] = 1; }
  }
  // the dust: more of it the harder it blows
  const D = du.p, DD = du.d; du.on = Math.round(Math.min(DUST, 40 + 130 * Math.min(1, S.vNow / 300)));
  for (let i = 0; i < du.on; i++) {
    const j = i * 3, x0 = D[j], y0 = D[j + 1], z0 = D[j + 2]; let sp = 0;
    for (let s = 0; s < N; s++) { lb.sample(D[j], D[j + 1], D[j + 2], vv, false); D[j] += vv[0] * h; D[j + 1] += vv[1] * h; D[j + 2] += vv[2] * h; sp = Math.sqrt(vv[0] * vv[0] + vv[1] * vv[1] + vv[2] * vv[2]) * ur; }
    DD[j] = D[j] - x0; DD[j + 1] = D[j + 1] - y0; DD[j + 2] = D[j + 2] - z0; du.sp[i] = sp;
    if (D[j] > NX - 0.8 || D[j] < 0.3 || lb.isSolid(D[j], D[j + 1], D[j + 2]) || (sp < 0.06 && drand() < 0.02)) dustSpawn(i, false);
  }
}
// smoke colours by how fast the air it is in is going, against the air coming down the tunnel: wake, ordinary, squeezed and speeding
const SMK = []; for (let i = 0; i < 24; i++) { const r = (i / 23) * 1.8; SMK.push(lightTheme ? (r < 1.25 ? gMix("#6a44c9", "#2c3744", Math.min(1, r / 0.8)) : gMix("#2c3744", "#c2410c", Math.min(1, (r - 1.25) / 0.45))) : (r < 1.25 ? gMix("#8d74ff", "#eef5fa", Math.min(1, r / 0.8)) : gMix("#eef5fa", "#ffb651", Math.min(1, (r - 1.25) / 0.45)))); }
const smkCol = (r) => SMK[Math.max(0, Math.min(23, Math.round((r / 1.8) * 23)))];
function smokeDraw(alpha) {
  if (alpha < 0.02) return;
  const P = sm.p, A = sm.age, s = CELL * U, ox = -OX * U, oy = (-LY / 2) * U, a = [0, 0, 0], b = [0, 0, 0], al = alpha * Math.max(0, 1 - sm.still / 2.5), wide = 1.9 + 1.1 * Math.min(1, S.vNow / 500);
  for (let k = 0; k < NN; k++) {
    for (let m = 0; m < BEADS - 1; m++) {
      const i0 = k * BEADS + ((sm.head - m + BEADS * 2) % BEADS), i1 = k * BEADS + ((sm.head - m - 1 + BEADS * 2) % BEADS);
      if (A[i0] < 0 || A[i1] < 0) continue;
      const j0 = i0 * 3, j1 = i1 * 3, dx = P[j0] - P[j1], dy = P[j0 + 1] - P[j1 + 1], dz = P[j0 + 2] - P[j1 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > 4) continue;
      const fade = Math.min(1, (BEADS - m) / 30) * Math.min(1, (m + 2) / 6) * (1 - Math.min(0.7, Math.max(0, d - 0.7) / 3.4)), col = smkCol(sm.sp[i0]);
      a[0] = ox + P[j0] * s; a[1] = oy + P[j0 + 1] * s; a[2] = P[j0 + 2] * s; b[0] = ox + P[j1] * s; b[1] = oy + P[j1 + 1] * s; b[2] = P[j1 + 2] * s;
      E.line(a, b, wide, col, al * fade * (lightTheme ? 0.72 : 0.78), false);
      E.line(a, b, wide * 3.2, col, al * fade * (lightTheme ? 0.07 : 0.085), !lightTheme);   // a soft edge, so that it reads as smoke and not as wire
    }
  }
}
function dustDraw(alpha) {
  if (alpha < 0.02 || !du.on) return;
  const D = du.p, DD = du.d, s = CELL * U, ox = -OX * U, oy = (-LY / 2) * U, a = [0, 0, 0], b = [0, 0, 0], col = lightTheme ? "#5b4a2c" : "#ffe9bf", trail = 1.9;
  for (let i = 0; i < du.on; i++) {
    const j = i * 3; let dx = DD[j] * trail, dy = DD[j + 1] * trail, dz = DD[j + 2] * trail; const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 0.18) { const k = 0.18 / (l || 1); if (l < 1e-4) { dx = 0.18; dy = dz = 0; } else { dx *= k; dy *= k; dz *= k; } }
    const edge = Math.min(1, D[j] / 3, (NX - D[j]) / 3);
    a[0] = ox + D[j] * s; a[1] = oy + D[j + 1] * s; a[2] = D[j + 2] * s; b[0] = a[0] - dx * s; b[1] = a[1] - dy * s; b[2] = a[2] - dz * s;
    E.line(a, b, 1.1 + (i % 3) * 0.3, col, alpha * edge * (lightTheme ? 0.42 : 0.4) * (0.45 + 0.55 * ((i * 7) % 10) / 10), !lightTheme);
  }
}
// ---- near the speed of sound: mist where the pressure on her has dropped furthest (moist air turns to cloud when it is stretched) ----
let mistPts = [];
function mistFind() {
  mistPts = []; const mach = S.vNow / 3.6 / AIR.SOUND; if (mach < 0.7 || uEff < 0.03) return;
  const X = bodyXf(), kit = kitOf(S.pose), c = toWorld(X, kit.ball ? kit.ball.c : [0.2, 0, 0.9 + (G_POSE[S.pose].dz || 0)]), i0 = Math.round(c[0] / CELL), j0 = Math.round((c[1] + LY / 2) / CELL), k0 = Math.round(c[2] / CELL), q2 = 1.5 * uEff * uEff, ref = lb.pressureAt(2.5, 2.5, NZ - 2.5) || 0;
  let lo = 0; const hit = [];
  for (let k = Math.max(1, k0 - 9); k <= Math.min(NZ, k0 + 10); k++) for (let j = Math.max(1, j0 - 12); j <= Math.min(NY, j0 + 12); j++) for (let i = Math.max(1, i0 - 13); i <= Math.min(NX, i0 + 15); i++) {
    if ((i + j + k) % 2) continue; const q = lb.idx(i, j, k); if (lb.solid[q]) continue; const cp = (lb.pAvg[q] - ref) / q2; if (cp < -1) { hit.push(i, j, k, cp); if (cp < lo) lo = cp; }
  }
  const cut = Math.min(-1.1, lo * 0.8);   // only the deepest of the low pressure: the edges the air is whipping round
  for (let n = 0; n < hit.length && mistPts.length < 260; n += 4) if (hit[n + 3] < cut) mistPts.push([(hit[n] - 0.5) * CELL, -LY / 2 + (hit[n + 1] - 0.5) * CELL, (hit[n + 2] - 0.5) * CELL, Math.min(1, (cut - hit[n + 3]) / (cut - lo + 1e-6) + 0.25)]);
}
function mistDraw() { const mach = S.vNow / 3.6 / AIR.SOUND, k = Math.min(1, Math.max(0, (mach - 0.7) / 0.2)); if (k < 0.02) return; for (const w of mistPts) E.sprite(ST(w), 0.17 * U, lightTheme ? "#ffffff" : "#eaf4ff", k * w[3] * (lightTheme ? 0.45 : 0.09), !lightTheme, 0); }
// ---- puffs of floor dust kicked up when something lands, whisked off down the tunnel ----
let puffs = [];
function puffAt(w, n, big) { for (let i = 0; i < n; i++) puffs.push({ p: [w[0] + (drand() - 0.5) * 0.9 * big, w[1] + (drand() - 0.5) * 0.9 * big, 0.08 + drand() * 0.25], v: [(drand() - 0.3) * 2.5, (drand() - 0.5) * 3, 0.6 + drand() * 1.8], r: (0.16 + drand() * 0.2) * big, a: 0.75 + drand() * 0.25 }); }
function puffStep(dt) { const blow = visSpeed(S.vNow) * CELL * 60 * 0.7; for (const q of puffs) { q.v[0] += (blow - q.v[0]) * Math.min(1, dt * 2.5); q.v[2] -= q.v[2] * dt * 1.5; for (let k = 0; k < 3; k++) q.p[k] += q.v[k] * dt; q.r += dt * 0.35; q.a -= dt * (0.55 + blow * 0.12); } puffs = puffs.filter((q) => q.a > 0 && q.p[0] < LX + 1); }
function puffDraw() { for (const q of puffs) E.sprite(ST(q.p), q.r * U, lightTheme ? "#a39a88" : "#cbbfa6", q.a * (lightTheme ? 0.4 : 0.3), false, 0); }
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
function wakeDraw(alpha) { if (alpha < 0.02) return; for (const w of wakePts) E.sprite(ST(w), 0.22 * U, PALT.wake, alpha * w[3] * (lightTheme ? 0.11 : 0.07), !lightTheme, 0); }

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
function flowStep(dt) {
  frameNo++;
  if (voxDirty && frameNo - voxAt >= 2) voxelise();
  const target = latticeU(S.vNow);
  const n = window.__mk2fixed ? 2 : stepsPer >= 1 ? stepsPer : frameNo % 2, t0 = performance.now();   // on a slow machine: one step every other frame, and the smoke just moves more slowly
  for (let s = 0; s < n; s++) { lb.U += Math.max(-0.0012, Math.min(0.0009, target - lb.U)); lb.gy = lb.U * 0.03 * Math.sin(lb.steps * 0.011); lb.gz = lb.U * 0.02 * Math.sin(lb.steps * 0.0077 + 1); lb.step(); uEff += (lb.U - uEff) * 0.03; }
  if (n > 0) { const ms = (performance.now() - t0) / n; stepMs += (ms - stepMs) * 0.08; }
  if (frameNo % 30 === 0) stepsPer = stepMs > 15 ? 0.5 : stepMs > 8 ? 1 : stepMs < 3.2 ? 3 : 2;
  if (S.wake && frameNo % 6 === 0) wakeFind();
  if (frameNo % 6 === 3) mistFind();
}
