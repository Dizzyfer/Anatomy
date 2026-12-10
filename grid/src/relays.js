// ===================== protection: who acts on the frequency, and when =====================
// Each relay watches the frequency and acts once it has been past its setting for its time. Settings from the South
// African Grid Code, System Operation Code v10.1, 9.2 Table 1: the 13 load shedding stages (0.2 s each), the tie line
// (49.0 Hz, 0.5 s), pumped storage pumps stopped (49.5 Hz, 10 s), gas turbines started (49.4 Hz, 20 s). Assumed and
// labelled: the batteries (below 49.8 Hz, straight away) and the generators giving up (below 47.5 or above 51.5 Hz, 0.2 s).
// Every relay acts once, until reset. arm(false) disarms the load shedding stages only.
function makeRelays(C) {
  const list = [];
  const add = (name, f, t, above, ufls) => list.push({ name, f, t, above: !!above, ufls: !!ufls, clock: 0, done: false });
  C.UFLS.forEach((s, i) => add("ufls" + (i + 1), s.f, C.UFLS_DELAY, false, true));
  add("tie", C.TIE.f, C.TIE.t);
  add("pumps", C.PUMPS.f, C.PUMPS.t);
  add("gt", C.GT.f, C.GT.t);
  add("batt", C.BATT.f, 0);
  add("tripLo", C.TRIP_LO, C.TRIP_T);
  add("tripHi", C.TRIP_HI, C.TRIP_T, true);
  const R = { armed: true, list };
  R.update = (f, dt) => {
    const out = [];
    for (const r of list) {
      if (r.done || (r.ufls && !R.armed)) { r.clock = 0; continue; }
      if (r.above ? f > r.f : f < r.f) { r.clock += dt; if (r.clock >= r.t - 1e-9) { r.done = true; out.push(r.name); } } else r.clock = 0;
    }
    return out;
  };
  R.arm = (on) => { R.armed = !!on; };
  R.reset = () => { for (const r of list) { r.clock = 0; r.done = false; } };
  R.snapshot = () => ({ armed: R.armed, s: list.map((r) => [r.clock, r.done]) });
  R.restore = (o) => { R.armed = o.armed; o.s.forEach((v, i) => { list[i].clock = v[0]; list[i].done = v[1]; }); };
  return R;
}
