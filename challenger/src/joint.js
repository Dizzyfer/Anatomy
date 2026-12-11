// ===================== the joint: one booster field joint, two O-rings, the cold =====================
// At ignition the booster's chamber pressure rises to about 1,000 psi in about 0.6 s, the joint bends ("rotates") and
// the gap the O-rings seal opens: 0.028 to 0.042 in, 0.033 in on average for the flight set-up. Hot gas reaches the
// primary O-ring through the putty in about 0.17 s (the commission's sealing window: contact held 0 to 170 ms, doubtful
// 170 to 330 ms). If the ring has sprung back far enough to still touch both sides when the gas arrives, the pressure
// pushes it into the gap and it seals. If not, gas gets by. The secondary ring gets the same test a little later.
// How fast the rubber springs back is the cold's whole story: squeezed 0.036 in, it recovers about 0.020 in in 0.6 s at
// room temperature, 0.010 in at 30 °F and only 0.002 to 0.003 in at 22 °F (the presidential commission, vol. 2, appendix L).
// The recovery curve is a stretched exponential whose time constant is fitted to those three points (fitted).
const JT = {
  squeeze: 0.036, gapMax: 0.033, captureGap: 0.005, // in; the capture latch's limit is made up
  pRise: 0.6, gasAt: [0.17, 0.22], third: 0.27, tol: 0.0005, // s: gas reaches the primary, then the secondary
  beta: 0.5, fit: [[22, 4.761], [30, 1.732], [75, -0.092]], // °F, ln(time constant in s): fitted to the three points
};
// ln tau by straight lines through the fitted points (and on past them)
function lnTau(Tf) {
  const p = JT.fit, seg = Tf < p[1][0] ? [p[0], p[1]] : [p[1], p[2]];
  return seg[0][1] + ((seg[1][1] - seg[0][1]) * (Tf - seg[0][0])) / (seg[1][0] - seg[0][0]);
}
function springback(Tf, t) {
  if (!(t > 0)) return 0;
  const tau = Math.exp(Math.min(30, lnTau(Tf)));
  return JT.squeeze * (1 - Math.exp(-Math.pow(t / tau, JT.beta)));
}
// the seal gap during the pressure rise (in), held by the capture latch if fitted
// scale: the boosters' chamber pressure as a fraction of the real one (the joint opens in proportion to it)
function gapAt(t, capture, scale) {
  const x = Math.max(0, Math.min(1, t / JT.pRise)), g = JT.gapMax * (scale || 1) * x * x * (3 - 2 * x);
  return capture ? Math.min(g, JT.captureGap) : g;
}
function makeJoint(o) {
  o = Object.assign({ jointF: 60, capture: false, third: false, pressure: 1 }, o || {});
  const j = { o, t: 0, gap: 0, blowby: false, leak: 0, smoke: 0, rings: [0, 1].map(() => ({ pos: 0, contact: true, seated: false, eroded: 0, gas: false })) };
  // flexIn: extra gap from the booster bending (wind shear), in
  j.step = (dt, flexIn) => {
    j.t += dt;
    j.gap = gapAt(j.t, o.capture, o.pressure) + Math.max(0, flexIn || 0);
    j.rings.forEach((r, i) => {
      r.pos = springback(o.jointF, j.t);
      if (!r.seated) r.contact = r.pos >= j.gap - JT.tol;
      const gasHere = j.t >= JT.gasAt[i] && (i === 0 || j.rings[0].gas && !j.rings[0].seated);
      if (gasHere && !r.gas) { r.gas = true; if (r.contact) r.seated = true; }
    });
    j.blowby = j.rings[0].gas && !j.rings[0].seated;
    const past = j.rings[0].gas && !j.rings[0].seated && j.rings[1].gas && !j.rings[1].seated;
    j.leak = past && !o.third ? 1 : 0;
    return j;
  };
  return j;
}
