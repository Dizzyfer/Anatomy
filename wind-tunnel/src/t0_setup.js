// ===================== the wind tunnel: set-up =====================
// The tunnel is worked in metres: x down the tunnel from the inlet, y across, z up. U stage units to the metre.
const U = 16, CELL = 0.12, NX = 62, NY = 30, NZ = 25, LX = NX * CELL, LY = NY * CELL, LZ = NZ * CELL, OX = 3.6, CX = 2.7, NET = LX - 0.45;
const ST = (p) => [(p[0] - OX) * U, p[1] * U, p[2] * U];
const TXT = D.TXT, VMAX = 1200;
const lb = makeLBM(NX, NY, NZ);
const kits = {}, outs = {};
const kitOf = (pose) => kits[pose] || (kits[pose] = GUESTS[pose] ? guestKit(pose, U) : gertieKit(pose, U));
const midOf = (kit) => kit.mid || (kit.ball ? kit.ball.c : [0.25, 0, 0.9 + (G_POSE[kit.pose].dz || 0)]), radOf = (kit) => kit.rad || (kit.ball ? 0.8 : 1.75);
const outOf = (pose, hat) => { const k = pose + (hat ? "h" : ""); return outs[k] || (outs[k] = outlineTable(kitOf(pose), hat)); };
// what the tunnel is doing. v is what the dial asks for (km/h), vNow what the fan has got to
const S = { v: 30, vNow: 30, yaw: 90, pose: "stand", hat: "on", post: false, smoke: true, paint: true, wake: true, phase: "up", tipA: 0, tipW: 0, tipKind: "roll", slide: 0, slideV: 0, hover: 0, vTip: 0, hats: 0, t: 0, flew: false, handSaid: false, crisisSaid: false };
try { S.hats = +(localStorage.getItem("gertie-hats") || 0) || 0; } catch (e) { S.hats = 0; }
const saveHats = () => { try { localStorage.setItem("gertie-hats", String(S.hats)); } catch (e) { /* private window: the count just does not carry over */ } };
const fmtN = (n) => { const s = String(Math.round(n)); let out = ""; for (let i = 0; i < s.length; i++) { if (i && (s.length - i) % 3 === 0) out += ","; out += s[i]; } return out; };
const cfgNow = (hat) => { const kit = kitOf(S.pose), down = S.phase === "down" && !kit.ball && !kit.guest; if (kit.guest) return { pose: S.pose, yaw: S.yaw, hat: "none", out: outOf(S.pose, false), stance: kit.stance, mass: kit.mass, cd: kit.cd, cla: kit.cla }; return { pose: down ? "lie" : S.pose, yaw: S.yaw, hat: hat || S.hat, out: outOf(down ? "lie" : S.pose, false), stance: kitOf(down ? "lie" : S.pose).stance, ball: kit.ball }; };
let marks = null;
const marksNow = () => marks || (marks = tunnelMarks(Object.assign(cfgNow(S.hat === "none" ? "none" : "on"), { pose: S.pose, out: outOf(S.pose, false), stance: kitOf(S.pose).stance }), VMAX / 3.6));
// when a guest is in the tunnel, Gertie supervises from the desk on the far side
const BOSS = { R: [0, -1, 0, 1, 0, 0, 0, 0, 1], t: [4.75, -LY / 2 - 1.15, 0.1] };

// ---- where she is: a turn on the turntable, then (if she has gone over) a turn about her downwind feet, a slide to the net, or a rise up the post ----
const rodrigues = (a, t) => { const c = Math.cos(t), s = Math.sin(t), k = 1 - c, x = a[0], y = a[1], z = a[2]; return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k]; };
const mul3 = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
const app3 = (R, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
function bodyXf() {
  const kit = kitOf(S.pose), ph = Math.PI - (S.yaw * Math.PI) / 180, c = Math.cos(ph), s = Math.sin(ph), st = kit.stance;
  let R = [c, -s, 0, s, c, 0, 0, 0, 1], t = [CX, 0, S.hover];
  if (kit.ball) { if (S.tipA > 0) { const roll = S.tipA, R2 = kit.ball.R; R = mul3(rodrigues([0, 1, 0], roll), R); const zc = kit.ball.c[2], drop = Math.min(0.07, roll * R2 * 0.25), cw = [CX + roll * R2, 0, zc - drop], rc = app3(R, [0, 0, zc]); t = [cw[0] - rc[0], cw[1] - rc[1], cw[2] - rc[2]]; } return { R, t }; }
  const tipA = S.tipA > 0 ? S.tipA : S.rock || 0;
  if (tipA > 0) {
    let ax, pv;
    if (S.tipKind === "roll") { ax = [c, s, 0]; pv = [0, (-s > 0 ? 1 : -1) * st.halfY, 0]; } else { ax = [-s, c, 0]; pv = [c > 0 ? st.xFront : st.xRear, 0, 0]; }
    if (ax[1] < 0) ax = [-ax[0], -ax[1], 0];
    const P = app3(R, pv); P[0] += t[0]; P[1] += t[1];
    const Q = rodrigues(ax, tipA), R1 = mul3(Q, R), d = app3(Q, [t[0] - P[0], t[1] - P[1], t[2] - P[2]]);
    R = R1; t = [d[0] + P[0] + S.slide, d[1] + P[1], d[2] + P[2]];
    let lo = 0; for (const h of kit.hull) { const w = app3(R, h); if (w[2] + t[2] < lo) lo = w[2] + t[2]; }
    t[2] -= lo;
  }
  return { R, t };
}
const toWorld = (X, p) => { const w = app3(X.R, p); return [w[0] + X.t[0], w[1] + X.t[1], w[2] + X.t[2]]; };
const stageM = (X) => { const R = X.R, t = ST(X.t); return [R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8], t[0], t[1], t[2]]; };
// the furthest downstream any part of her has got
const reachX = (X) => { const kit = kitOf(S.pose); if (kit.ball) return toWorld(X, kit.ball.c)[0] + kit.ball.R; let hi = -9; for (const h of kit.hull) hi = Math.max(hi, toWorld(X, h)[0]); return hi; };
