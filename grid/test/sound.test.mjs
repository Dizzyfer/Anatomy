import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

const { makeSound } = load(["sound.js"], ["makeSound"]);
// a stand-in AudioContext that records what is asked of it
function StubAC() {
  const rec = { osc: [], gains: [], started: 0 };
  const param = (v) => ({ value: v, setTargetAtTime(x) { this.value = x; }, setValueAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; }, exponentialRampToValueAtTime(x) { this.value = x; } });
  const node = (extra) => Object.assign({ connect() { return this; }, disconnect() {} }, extra);
  this.currentTime = 0; this.sampleRate = 48000; this.destination = node({}); this.state = "running"; this.rec = rec;
  this.resume = () => Promise.resolve();
  this.createOscillator = () => { const o = node({ type: "sine", frequency: param(440), start() { rec.started++; }, stop() {} }); rec.osc.push(o); return o; };
  this.createGain = () => { const g = node({ gain: param(1) }); rec.gains.push(g); return g; };
  this.createBiquadFilter = () => node({ type: "lowpass", frequency: param(1000), Q: param(1) });
  this.createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(n) });
  this.createBufferSource = () => node({ buffer: null, start() {}, stop() {} });
}

test("off until switched on", () => {
  const S = makeSound(StubAC);
  S.update(50, false, []);
  assert.equal(S.ctx, null);
});

test("hum follows twice the frequency", () => {
  const S = makeSound(StubAC);
  S.on(); S.update(49.2, false, []);
  assert.ok(S.ctx.rec.osc.length >= 1);
  assert.ok(Math.abs(S.hum.frequency.value - 98.4) < 1e-9, "hum at " + S.hum.frequency.value);
});

test("silent in a blackout", () => {
  const S = makeSound(StubAC);
  S.on(); S.update(50, false, []); S.update(0, true, []);
  assert.equal(S.humGain.gain.value, 0);
});

test("a relay clunk for each load shedding action", () => {
  const S = makeSound(StubAC);
  S.on(); S.update(49.1, false, ["ufls", "ufls"]);
  assert.equal(S.clunks, 2);
});
