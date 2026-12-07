// Fig 38 Coal mine v2: the blast's frame state and its recording, for the drawing and the slow-motion replay. Plain script
// (no imports, no exports): the page inlines it after wreck.js and the tests load it with new Function.
//
// gasState(N): one frame of what the drawing reads, per blast cell (2 m): the overpressure (Pa), the temperature (K), the
//   burnt share, the lifted coal dust (kg/m3), the methane (volume share), the speed along the segment (m/s), burning now
//   and detonating now (0 to 1), the char and the coke (0 to 1).
// liveGas(B, WK, G): fills it from the blast as it is now.
// makeRecorder(B, WK, P, o): records the blast as it runs (called after every substep, on the blast's own clock B.t, so the
//   recording is the same however the frames fall) and plays it back at any blast time: the gas by linear interpolation
//   between snapshots, the bodies and the doors the same, each piece of debris along its own track. Quantised to bytes
//   (the gas) and 32-bit floats (the rest), in buffers of a fixed size taken once at the first blast (the debris's tracks
//   grow, to a fixed number of records in all); past them it stops recording (and says so in R.full) rather than grow.
const RECORD = {
  gasDt: [[2.5, 0.005], [Infinity, 0.04]], // s of blast time between gas snapshots: every 5 ms to 2.5 s (the run-up, the
                                           // detonation, the pressure through the mine), every 40 ms after
  maxGas: 800,      // gas snapshots at most (9 bytes a blast cell: 6.0 MB for the mine's 827 cells; a full blast takes about 780)
  bodyDt: 0.02,     // s between the bodies' and the doors' records
  maxBody: 1000,    // body records at most (13 floats a body)
  debDt: 0.04,      // s between the debris's records (a piece only while it is awake)
  maxDeb: 100000,   // debris records at most, all pieces together (14 floats each: 5.6 MB, held in tracks that grow by half)
  GB: 9,            // bytes a blast cell in a gas snapshot
};
function gasState(N) {
  const f = () => new Float32Array(N);
  return { N, dp: f(), T: f(), burnt: f(), dust: f(), X: f(), u: f(), flame: f(), det: f(), char: f(), coke: f(), t: 0 };
}
// the methane's volume share from its mass share
function ch4X(Y) { const a = Y / 16.04, b = (1 - Y) / 28.96; return a / (a + b); }
// the char of a blast cell from its temperature integral (as wreck.js has it)
function liveGas(B, WK, G, withChar) {
  const c = B.cells, N = B.N, p0 = B.consts.p0, U0 = c.U0, Us = c.Us, burn = c.burnNow, det = c.detNow, r = c.r, M = B.members;
  for (let b = 0; b < N; b++) {
    const m = U0[b];
    G.dp[b] = c.p[b] - p0; G.T[b] = c.T[b]; G.burnt[b] = Us[4][b] / m; G.dust[b] = (Us[1][b] / m) * r[b]; G.X[b] = ch4X(Math.max(0, Us[0][b] / m)); G.u[b] = c.u[b];
    G.flame[b] = burn[b]; G.det[b] = det[b];
  }
  if (withChar && WK) for (let b = 0; b < N; b++) { const i = M[b][0]; G.char[b] = WK.char(i); G.coke[b] = WK.coke(i); }
  G.t = B.t;
  return G;
}
// one byte each: the overpressure on a log scale (up to about 2.6 GPa: never reached), the temperature in 12 K steps from 250 K,
// the burnt share, the dust (square root, to 1 kg/m3), the methane (0.1 % steps to 25.5 %), the speed (8 m/s steps, either
// way), burning and detonating (bits), the char and the coke
const qP = (dp) => (dp <= 0 ? 0 : Math.min(255, Math.round(40 * Math.log10(1 + dp / 1000))));
const dP = (q) => (Math.pow(10, q / 40) - 1) * 1000;
function makeRecorder(B, WK, P, o) {
  const C = Object.assign({}, RECORD, o || {}), N = B.N, GB = C.GB, M = B.members;
  let gas = null, gT = null, nG = 0, nextG = 0, body = null, bT = null, nB = 0, nextB = 0, nextD = 0, nD = 0, ids = [], tEnd = 0;
  const tracks = []; // per piece of debris (by its index in WK.debris): { t0, n, a: Float32Array of [t, x, y, z, R0..R8, I] }
  const R = { C, full: { gas: false, body: false, deb: false }, active: false, gertie: null };
  const gasStep = (t) => { for (const [until, dt] of C.gasDt) if (t < until) return dt; return C.gasDt[C.gasDt.length - 1][1]; };
  // start recording a blast (from its ignition): the buffers are taken once, the first time
  R.start = function () {
    if (!gas) { gas = new Uint8Array(C.maxGas * N * GB); gT = new Float64Array(C.maxGas); }
    ids = WK.bodies.map((bd) => bd.id);
    const per = ids.length * 13 + 2;
    if (!body || body.length !== C.maxBody * per) { body = new Float32Array(C.maxBody * per); bT = new Float64Array(C.maxBody); }
    nG = 0; nB = 0; nD = 0; nextG = 0; nextB = 0; nextD = 0; tracks.length = 0; tEnd = 0;
    R.gertie = null; // (Gertie's launch, if the blast gives her one: the page notes it here, { t, v0, how, tBrace })
    R.full = { gas: false, body: false, deb: false }; R.active = true; R.per = per;
    R.onSub();
  };
  R.clear = function () { nG = 0; nB = 0; nD = 0; tracks.length = 0; tEnd = 0; R.active = false; R.gertie = null; };
  // after every substep: whatever is due on the blast's clock
  R.onSub = function () {
    if (!R.active) return;
    const t = B.t;
    if (t >= nextG) { if (nG < C.maxGas) { recGas(t); nextG = t + gasStep(t); } else R.full.gas = true; }
    if (t >= nextB) { if (nB < C.maxBody) { recBody(t); nextB = t + C.bodyDt; } else R.full.body = true; }
    if (t >= nextD) { recDeb(t); nextD = t + C.debDt; }
    tEnd = t;
  };
  function recGas(t) {
    const c = B.cells, p0 = B.consts.p0, U0 = c.U0, Us = c.Us, r = c.r, o0 = nG * N * GB;
    for (let b = 0; b < N; b++) {
      const m = U0[b], k = o0 + b * GB;
      gas[k] = qP(c.p[b] - p0);
      gas[k + 1] = Math.max(0, Math.min(255, Math.round((c.T[b] - 250) / 12)));
      gas[k + 2] = Math.max(0, Math.min(255, Math.round((Us[4][b] / m) * 255)));
      gas[k + 3] = Math.min(255, Math.round(Math.sqrt(Math.max(0, Math.min(1, (Us[1][b] / m) * r[b]))) * 255));
      gas[k + 4] = Math.min(255, Math.round(ch4X(Math.max(0, Us[0][b] / m)) * 1000));
      gas[k + 5] = Math.max(0, Math.min(255, 128 + Math.round(c.u[b] / 8)));
      gas[k + 6] = (c.burnNow[b] ? 1 : 0) | (c.detNow[b] ? 2 : 0);
      const i = M[b][0];
      gas[k + 7] = Math.round(WK.char(i) * 255); gas[k + 8] = Math.round(WK.coke(i) * 255);
    }
    gT[nG++] = t;
  }
  function recBody(t) {
    const per = R.per, o0 = nB * per;
    for (let j = 0; j < ids.length; j++) { const m = P.byId[ids[j]].m, k = o0 + j * 13; for (let q = 0; q < 12; q++) body[k + q] = m[q]; body[k + 12] = WK.char(ids[j]); }
    body[o0 + ids.length * 13] = WK.doors.a[0]; body[o0 + ids.length * 13 + 1] = WK.doors.a[1];
    bT[nB++] = t;
  }
  function recDeb(t) {
    const D = WK.debris;
    for (let k = 0; k < D.length; k++) {
      const f = D[k];
      let tr = tracks[k];
      if (!tr) tr = tracks[k] = { t0: f.t0 !== undefined ? f.t0 : t, n: 0, a: new Float32Array(14 * 16) };
      if (f.sleep && tr.n) continue; // asleep: it holds its last pose
      if (nD >= C.maxDeb) { R.full.deb = true; return; }
      if (tr.n * 14 >= tr.a.length) { const a = new Float32Array(14 * Math.ceil(tr.n * 1.5 + 8)); a.set(tr.a); tr.a = a; }
      const a = tr.a, i = tr.n * 14;
      a[i] = t; a[i + 1] = f.pos[0]; a[i + 2] = f.pos[1]; a[i + 3] = f.pos[2];
      for (let q = 0; q < 9; q++) a[i + 4 + q] = f.R[q];
      a[i + 13] = f.I; tr.n++; nD++;
    }
  }
  // the bracket of a time in a sorted list of n times: [i, j, w] with the value at t = (1 - w) v[i] + w v[j]
  function bracket(T, n, t) {
    if (n === 0) return null;
    if (t <= T[0]) return [0, 0, 0];
    if (t >= T[n - 1]) return [n - 1, n - 1, 0];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (T[mid] <= t) lo = mid; else hi = mid; }
    return [lo, hi, (t - T[lo]) / Math.max(1e-9, T[hi] - T[lo])];
  }
  // (once the gas has filled its buffer, the recording ends at its last snapshot)
  R.tEnd = () => (R.full.gas && nG ? Math.min(tEnd, gT[nG - 1]) : tEnd);
  R.n = () => ({ gas: nG, body: nB, deb: nD, pieces: tracks.length });
  // memory held, bytes: the buffers as taken, and the debris's tracks as they have grown
  R.bytes = function () { let d = 0; for (const tr of tracks) if (tr) d += tr.a.byteLength; return (gas ? gas.byteLength + gT.byteLength : 0) + (body ? body.byteLength + bT.byteLength : 0) + d; };
  // the gas at blast time t, into G
  R.gasAt = function (t, G) {
    const br = bracket(gT, nG, t); if (!br) return null;
    const [i, j, w] = br, a = i * N * GB, b2 = j * N * GB, v = 1 - w;
    for (let b = 0; b < N; b++) {
      const k = a + b * GB, l = b2 + b * GB;
      G.dp[b] = v * dP(gas[k]) + w * dP(gas[l]);
      G.T[b] = 250 + 12 * (v * gas[k + 1] + w * gas[l + 1]);
      G.burnt[b] = (v * gas[k + 2] + w * gas[l + 2]) / 255;
      const d = (v * gas[k + 3] + w * gas[l + 3]) / 255; G.dust[b] = d * d;
      G.X[b] = (v * gas[k + 4] + w * gas[l + 4]) / 1000;
      G.u[b] = 8 * (v * (gas[k + 5] - 128) + w * (gas[l + 5] - 128));
      G.flame[b] = v * (gas[k + 6] & 1) + w * (gas[l + 6] & 1);
      G.det[b] = v * ((gas[k + 6] >> 1) & 1) + w * ((gas[l + 6] >> 1) & 1);
      G.char[b] = (v * gas[k + 7] + w * gas[l + 7]) / 255; G.coke[b] = (v * gas[k + 8] + w * gas[l + 8]) / 255;
    }
    G.t = t;
    return G;
  };
  // a body's 3x4 matrix and its char at blast time t (out: a 12-array, filled), or null if it isn't recorded
  R.bodyAt = function (id, t, out) {
    const j = ids.indexOf(id); if (j < 0) return null;
    const br = bracket(bT, nB, t); if (!br) return null;
    const [i, k, w] = br, per = R.per, a = i * per + j * 13, b = k * per + j * 13;
    for (let q = 0; q < 12; q++) out[q] = body[a + q] * (1 - w) + body[b + q] * w;
    return body[a + 12] * (1 - w) + body[b + 12] * w;
  };
  R.doorsAt = function (t) { const br = bracket(bT, nB, t); if (!br) return [0, 0]; const [i, k, w] = br, per = R.per, a = i * per + ids.length * 13, b = k * per + ids.length * 13; return [body[a] * (1 - w) + body[b] * w, body[a + 1] * (1 - w) + body[b + 1] * w]; };
  // how many pieces of debris there were at blast time t (they are never taken away, only added)
  R.nDebrisAt = function (t) { let n = 0; for (let k = 0; k < tracks.length; k++) if (tracks[k] && tracks[k].t0 <= t) n = k + 1; return n; };
  // a piece's pose at blast time t: out.pos (3), out.R (9), out.I; false if it had not come away yet
  R.debrisAt = function (k, t, out) {
    const tr = tracks[k]; if (!tr || tr.t0 > t || !tr.n) return false;
    const a = tr.a, n = tr.n;
    let lo = 0, hi = n - 1;
    if (t <= a[0]) hi = 0; else if (t >= a[(n - 1) * 14]) lo = hi = n - 1; else while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (a[mid * 14] <= t) lo = mid; else hi = mid; }
    const i = lo * 14, j = hi * 14, w = hi === lo ? 0 : (t - a[i]) / Math.max(1e-9, a[j] - a[i]), v = 1 - w;
    for (let q = 0; q < 3; q++) out.pos[q] = v * a[i + 1 + q] + w * a[j + 1 + q];
    for (let q = 0; q < 9; q++) out.R[q] = v * a[i + 4 + q] + w * a[j + 4 + q];
    out.I = v * a[i + 13] + w * a[j + 13];
    return true;
  };
  return R;
}
