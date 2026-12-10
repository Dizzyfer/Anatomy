// ===================== sound: the hum of the grid =====================
// Mains hum is at twice the line frequency (the iron in a transformer stretches twice a cycle), so 100 Hz at 50 Hz. Here
// its pitch follows the frequency: as the grid sags the hum drops, and in a blackout it stops. Each load shedding stage
// is a relay clunk. Off until the Sound button is pressed (browsers only allow audio after a click anyway).
function makeSound(AC) {
  const S = { ctx: null, hum: null, humGain: null, clunks: 0 };
  S.on = () => {
    if (S.ctx) { if (S.ctx.resume) S.ctx.resume(); S.master.gain.setTargetAtTime(0.9, S.ctx.currentTime, 0.05); return; }
    const C = AC && new AC();
    if (!C) return;
    S.ctx = C;
    S.master = C.createGain(); S.master.gain.value = 0.9; S.master.connect(C.destination);
    const lp = C.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; lp.connect(S.master);
    S.humGain = C.createGain(); S.humGain.gain.value = 0.06; S.humGain.connect(lp);
    S.hum = C.createOscillator(); S.hum.type = "sawtooth"; S.hum.frequency.value = 100; S.hum.connect(S.humGain); S.hum.start();
    S.hum2 = C.createOscillator(); S.hum2.type = "sine"; S.hum2.frequency.value = 200; const g2 = C.createGain(); g2.gain.value = 0.03; S.hum2.connect(g2); g2.connect(S.master); S.hum2.start();
    // a short burst of noise for the relays
    const n = Math.round(C.sampleRate * 0.12); S.noise = C.createBuffer(1, n, C.sampleRate); const d = S.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.15));
  };
  S.off = () => { if (S.ctx) S.master.gain.setTargetAtTime(0, S.ctx.currentTime, 0.05); };
  // f in Hz (0 when dark); events: "ufls" for each stage that just went
  S.update = (f, dark, events) => {
    if (!S.ctx) return;
    const t = S.ctx.currentTime;
    if (dark || !f) { S.humGain.gain.value = 0; S.humGain.gain.setTargetAtTime(0, t, 0.02); }
    else { S.hum.frequency.setTargetAtTime(2 * f, t, 0.03); S.hum2.frequency.setTargetAtTime(4 * f, t, 0.03); S.humGain.gain.setTargetAtTime(0.06, t, 0.1); S.hum.frequency.value = 2 * f; }
    for (const e of events) if (e === "ufls") {
      S.clunks++;
      const src = S.ctx.createBufferSource(), bp = S.ctx.createBiquadFilter(), g = S.ctx.createGain();
      src.buffer = S.noise; bp.type = "bandpass"; bp.frequency.value = 180; bp.Q.value = 3; g.gain.value = 0.7;
      src.connect(bp); bp.connect(g); g.connect(S.master); src.start(t);
    }
  };
  return S;
}
