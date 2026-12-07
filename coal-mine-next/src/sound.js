// Fig 38 Coal mine v2: the sound. Plain script (no imports, no exports): the page inlines it. Everything is synthesised
// with WebAudio, from noise and oscillators: nothing is recorded or loaded. No AudioContext exists until the visitor
// presses Sound (browsers only let a page make sound after a press, and a page that makes none shouldn't ask).
//
// The loops follow what is running where the camera is: the mine's hum (the transformers and the air), the belt (its
// rollers), the machines at the face (the miner's drum cutting) and the fan and winder on the surface. The blast's sounds
// are told by the page when they reach the camera (it works out the delay: the blast's own pressure arrival inside the
// mine, or distance / 343 m/s in the open air): a boom by how hard the pressure hit (banded), the crack of a detonation,
// the rumble that goes on while the gas is moving, and the clatter of debris.
function makeSound() {
  const S = { on: false, ctx: null, made: 0 };
  let master = null, noise = null, loops = null, rumbleG = null, lastClat = 0;
  const AC = () => window.AudioContext || window.webkitAudioContext;
  function noiseBuf(ctx, secs, brown) {
    const n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let seed = 22222, last = 0;
    for (let i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; const w = seed / 2147483648 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    return b;
  }
  function src(buf) { const s = S.ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s; }
  // a looping noise through a band-pass filter into its own gain (the loop's level), started at nothing
  function band(buf, f, q) { const c = S.ctx, s = src(buf), fl = c.createBiquadFilter(), g = c.createGain(); fl.type = "bandpass"; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(master); s.start(); return { s, fl, g }; }
  function make() {
    const C = AC(); if (!C) return false;
    const c = (S.ctx = new C()); S.made++;
    // (a compressor, then a hard limiter just under full scale, before the speakers: a detonation's crack can't clip)
    master = c.createGain(); master.gain.value = 0.55;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 8;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
    master.connect(comp); comp.connect(lim); lim.connect(c.destination);
    noise = { w: noiseBuf(c, 2, false), b: noiseBuf(c, 3, true) };
    loops = {};
    // the hum: 50 Hz mains and its harmonic (the transformers), with the low roar of the air
    const hum = c.createGain(); hum.gain.value = 0; hum.connect(master);
    for (const [f, a] of [[50, 0.5], [100, 0.25], [150, 0.08]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = a; o.connect(g); g.connect(hum); o.start(); }
    const air = band(noise.b, 180, 0.6); air.g.disconnect(); air.g.connect(hum); air.g.gain.value = 0.6;
    loops.hum = { g: hum };
    // the belt: the rollers' rumble, beating as the idlers go round
    loops.belt = band(noise.w, 420, 1.4);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 7.3; lg.gain.value = 0.35; lfo.connect(lg); lg.connect(loops.belt.fl.frequency); lfo.start();
    // the machines: the miner's drum, a grinding band of noise with a low motor under it
    loops.cut = band(noise.w, 1100, 2.2);
    const mo = c.createOscillator(), mg = c.createGain(), mf = c.createBiquadFilter(); mo.type = "sawtooth"; mo.frequency.value = 74; mf.type = "lowpass"; mf.frequency.value = 300; mg.gain.value = 0; mo.connect(mf); mf.connect(mg); mg.connect(master); mo.start();
    loops.motor = { g: mg };
    // the fan's roar on the surface, and the winder's whine
    loops.fan = band(noise.w, 300, 0.8);
    const wo = c.createOscillator(), wg = c.createGain(); wo.type = "triangle"; wo.frequency.value = 140; wg.gain.value = 0; wo.connect(wg); wg.connect(master); wo.start();
    loops.wind = { g: wg, o: wo };
    // the blast's rumble: deep noise, its level set every frame by the page
    const rb = band(noise.b, 60, 0.5); rumbleG = rb.g;
    return true;
  }
  const level = (g, v, tc) => { if (g) g.gain.setTargetAtTime(Math.max(0, v), S.ctx.currentTime, tc || 0.15); };
  // the Sound button: the first press makes the context; later ones suspend and resume it
  S.toggle = function (on) {
    const want = on === undefined ? !S.on : !!on;
    if (want && !S.ctx && !make()) return false;
    S.on = want;
    if (S.ctx) { if (want) S.ctx.resume(); else S.ctx.suspend(); }
    return S.on;
  };
  // the loops' levels, 0 to 1 (the page works them out from what runs where the camera is)
  S.mix = function (m) {
    if (!S.ctx || !S.on) return;
    level(loops.hum.g, 0.22 * (m.hum || 0)); level(loops.belt.g, 0.9 * (m.belt || 0)); level(loops.cut.g, 0.7 * (m.cut || 0)); level(loops.motor.g, 0.25 * (m.cut || 0));
    level(loops.fan.g, 0.8 * (m.fan || 0)); level(loops.wind.g, 0.08 * (m.wind || 0)); loops.wind.o.frequency.setTargetAtTime(90 + 80 * (m.wind || 0), S.ctx.currentTime, 0.3);
    level(rumbleG, 2.2 * (m.rumble || 0), 0.08);
  };
  // a boom: band 1 (a thump, about 5 to 20 kPa) to 5 (over a megapascal); a deep falling tone with a burst of low noise,
  // longer and louder the harder the hit; delay in seconds before it starts
  S.boom = function (bandN, delay) {
    if (!S.ctx || !S.on) return;
    const c = S.ctx, t = c.currentTime + Math.max(0, delay || 0), k = Math.min(5, Math.max(1, bandN)), len = 0.8 + 0.7 * k;
    const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = noise.w; f.type = "lowpass"; f.frequency.setValueAtTime(260 + 260 * k, t); f.frequency.exponentialRampToValueAtTime(70, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 * k, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(f); f.connect(g); g.connect(master); n.start(t); n.stop(t + len + 0.1);
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(28, t + len);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.35 * k, t + 0.02); og.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + len + 0.1);
  };
  // a detonation's crack: a very short, very loud burst of bright noise ahead of its boom
  S.crack = function (delay) {
    if (!S.ctx || !S.on) return;
    const c = S.ctx, t = c.currentTime + Math.max(0, delay || 0), n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = noise.w; f.type = "highpass"; f.frequency.value = 1500;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.2, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    n.connect(f); f.connect(g); g.connect(master); n.start(t); n.stop(t + 0.15);
    S.boom(5, (delay || 0) + 0.01);
  };
  // debris: short knocks of band-passed noise at random over about a second, up to a dozen at once
  S.clatter = function (n) {
    if (!S.ctx || !S.on || n <= 0) return;
    const c = S.ctx, now = c.currentTime;
    if (now - lastClat < 0.05) return;
    lastClat = now;
    for (let i = 0; i < Math.min(12, n); i++) {
      const t = now + Math.random() * 0.9, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noise.w; f.type = "bandpass"; f.frequency.value = 600 + Math.random() * 2400; f.Q.value = 6;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07 + Math.random() * 0.08);
      s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 0.2);
    }
  };
  return S;
}
