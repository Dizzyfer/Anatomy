// ===================== sound: the machine =====================
// The vibration pump buzzes at the mains frequency's double (a solenoid pulled twice a cycle, 100 Hz), louder and
// lower as it labours against the puck; the rotary pump hums. The element ticks, the boiler hisses when steam goes,
// the safety valve roars, and drips tick into the cup. Off until the Sound button is pressed.
function makeSound(AC) {
  const S = { ctx: null, drips: 0 };
  S.on = () => {
    if (S.ctx) { if (S.ctx.resume) S.ctx.resume(); S.master.gain.setTargetAtTime(0.8, S.ctx.currentTime, 0.05); return; }
    const C = AC && new AC(); if (!C) return;
    S.ctx = C; S.master = C.createGain(); S.master.gain.value = 0.8; S.master.connect(C.destination);
    const lp = C.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; lp.connect(S.master);
    S.pumpG = C.createGain(); S.pumpG.gain.value = 0; S.pumpG.connect(lp);
    S.pump = C.createOscillator(); S.pump.type = "sawtooth"; S.pump.frequency.value = 100; S.pump.connect(S.pumpG); S.pump.start();
    const n = C.sampleRate * 2, buf = C.createBuffer(1, n, C.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    S.noise = buf;
    const hiss = C.createBufferSource(); hiss.buffer = buf; hiss.loop = true; const hp = C.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2500;
    S.hissG = C.createGain(); S.hissG.gain.value = 0; hiss.connect(hp); hp.connect(S.hissG); S.hissG.connect(S.master); hiss.start();
    const roar = C.createBufferSource(); roar.buffer = buf; roar.loop = true; const bp = C.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    S.roarG = C.createGain(); S.roarG.gain.value = 0; roar.connect(bp); bp.connect(S.roarG); S.roarG.connect(S.master); roar.start();
  };
  S.off = () => { if (S.ctx) S.master.gain.setTargetAtTime(0, S.ctx.currentTime, 0.05); };
  S.blip = (f, len, gain) => {
    const C = S.ctx, o = C.createOscillator(), g = C.createGain(), t = C.currentTime; o.type = "sine"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + len);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(g); g.connect(S.master); o.start(t); o.stop(t + len + 0.02);
  };
  S.bang = () => { if (!S.ctx) return; const C = S.ctx, src = C.createBufferSource(), g = C.createGain(), t = C.currentTime; src.buffer = S.noise; g.gain.setValueAtTime(1.2, t); g.gain.exponentialRampToValueAtTime(1e-3, t + 1.6); src.connect(g); g.connect(S.master); src.start(t); src.stop(t + 1.7); };
  // m: the machine; dripsPerS from the cup's flow
  S.update = (m, dt, dripsPerS) => {
    if (!S.ctx) return;
    const t = S.ctx.currentTime, running = m.flow.Qpump > 0;
    const load = Math.min(1, m.flow.Ppump / 12);
    S.pumpG.gain.setTargetAtTime(running ? (m.pump === "rotary" ? 0.025 : 0.05 + 0.05 * load) : 0, t, 0.04);
    S.pump.type = m.pump === "rotary" ? "sine" : "sawtooth";
    S.pump.frequency.setTargetAtTime(m.pump === "rotary" ? 48 : 100 - 8 * load, t, 0.05);
    S.hissG.gain.setTargetAtTime(m.steamOpen ? 0.12 : 0, t, 0.08);
    S.roarG.gain.setTargetAtTime(m.boiler.safetyOpen ? 0.35 : 0, t, 0.05);
    S.drips += dripsPerS * dt; if (S.drips >= 1) { S.drips = 0; S.blip(1400 + Math.random() * 500, 0.06, 0.08); }
  };
  return S;
}
