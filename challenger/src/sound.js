// ===================== sound =====================
// The roar of the boosters and main engines (filtered noise, louder with thrust, thinner as the air thins), and the bang.
// Off until the Sound button is pressed.
function makeSound(AC) {
  const S = { ctx: null };
  S.on = () => {
    if (S.ctx) { if (S.ctx.resume) S.ctx.resume(); S.master.gain.setTargetAtTime(0.8, S.ctx.currentTime, 0.05); return; }
    const C = AC && new AC(); if (!C) return;
    S.ctx = C; S.master = C.createGain(); S.master.gain.value = 0.8; S.master.connect(C.destination);
    const n = C.sampleRate * 2, buf = C.createBuffer(1, n, C.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    S.noise = buf;
    const src = C.createBufferSource(); src.buffer = buf; src.loop = true;
    S.lp = C.createBiquadFilter(); S.lp.type = "lowpass"; S.lp.frequency.value = 300;
    S.roar = C.createGain(); S.roar.gain.value = 0; src.connect(S.lp); S.lp.connect(S.roar); S.roar.connect(S.master); src.start();
  };
  S.off = () => { if (S.ctx) S.master.gain.setTargetAtTime(0, S.ctx.currentTime, 0.05); };
  S.bang = () => { if (!S.ctx) return; const C = S.ctx, src = C.createBufferSource(), g = C.createGain(), f = C.createBiquadFilter(), t = C.currentTime; src.buffer = S.noise; f.type = "lowpass"; f.frequency.value = 500; g.gain.setValueAtTime(1.4, t); g.gain.exponentialRampToValueAtTime(1e-3, t + 3); src.connect(f); f.connect(g); g.connect(S.master); src.start(t); src.stop(t + 3.1); };
  // level 0 to 1 (thrust), air 0 to 1 (how thick the air is)
  S.update = (level, air) => { if (!S.ctx) return; const t = S.ctx.currentTime; S.roar.gain.setTargetAtTime(0.5 * level * (0.2 + 0.8 * air), t, 0.08); S.lp.frequency.setTargetAtTime(120 + 500 * air, t, 0.1); };
  return S;
}
