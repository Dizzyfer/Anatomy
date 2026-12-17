// ===================== the tour, replay and sound =====================
// On load (unless the reader asked for less motion) the tour runs five hits one after another: Chelyabinsk, Tunguska,
// Meteor Crater, 300 m of stone into the open Atlantic, and Chicxulub, then starts again. Anything but Sound takes over.
// Replay sends the same thing again: the sums are the same, so it does exactly the same.
const TS = { touring: false, t: 0, i: -1, step: 0, tourLoops: 0, tourSeen: [], tourSeenLast: null, tourLoopS: 0, noRender: false, sound: false };
const TOUR = [{ key: "chel" }, { key: "tung" }, { key: "barr" }, { key: "sea", cfg: { L: 300, v: 17000, ang: 45, stuff: 1, lat: 20, lon: -55 }, say: "Next: 300 m of stone into the open Atlantic, east of the Caribbean." }, { key: "chix" }];
const snd = makeSound(window.AudioContext || window.webkitAudioContext);
const demo = document.createElement("div"); demo.className = "as-demo"; demo.textContent = "Tour running. Press anything to take over."; demo.hidden = true; stage.appendChild(demo);
function syncRun() { $("tour").setAttribute("aria-pressed", String(TS.touring)); $("sound").setAttribute("aria-pressed", String(TS.sound)); demo.hidden = !TS.touring; }
function tourCase(i) {
  TS.i = i; TS.step = 0; TS.caseT = TS.t; const c = TOUR[i], ev = D.EVENTS.find((e) => e.key === c.key), q = ev ? { L: ev.L, v: ev.v, ang: ev.ang, stuff: ev.stuff, lat: ev.lat, lon: ev.lon } : c.cfg;
  setCfg(q); lookAt(q.lat, q.lon); tell(ev ? "Next: " + ev.name + ", with the published size and speed." : c.say, true); TS.tourSeen.push(c.key);
}
function tourStart() { TS.touring = true; TS.loopT0 = TS.t; TS.tourSeen = []; tourCase(0); syncRun(); }
function takeOver() { if (!TS.touring) return; TS.touring = false; TS.i = -1; syncRun(); }
function tourTick(dt) {
  TS.t += dt;
  // the sound: a roar on the way in, a rumble while the ground still shakes
  if (TS.sound) snd.update(run && run.phase === "entry" ? 0.7 : clamp(shakeA / 10, 0, 0.8), run && run.phase === "entry" ? 0.6 : 1);
  if (!TS.touring) return;
  const ct = TS.t - TS.caseT;
  const next = () => { if (TS.i + 1 < TOUR.length) tourCase(TS.i + 1); else { TS.tourLoops++; TS.tourLoopS = TS.t - TS.loopT0; TS.tourSeenLast = TS.tourSeen; TS.loopT0 = TS.t; TS.tourSeen = []; tourCase(0); } };
  if (TS.step === 0 && ct > 2.5) { launch(); TS.step = 1; }
  else if (TS.step === 1 && run && run.phase === "done" && !storyQ.length) { TS.step = 2; TS.doneT = TS.t; }
  else if ((TS.step === 2 && TS.t - TS.doneT > 4) || ct > 75) next();
}
// the buttons, and taking over: any control but Sound (and the Tour button itself), any touch on the stage, any key
$("replay").addEventListener("click", () => { takeOver(); lookAt(cfg.lat, cfg.lon); launch(); });
$("tour").addEventListener("click", () => { if (TS.touring) takeOver(); else tourStart(); });
$("sound").addEventListener("click", () => { TS.sound = !TS.sound; if (TS.sound) snd.on(); else snd.off(); syncRun(); });
document.querySelector(".ctl").addEventListener("pointerdown", (e) => { if (!e.target.closest("#sound, #tour, button[data-tab]")) takeOver(); }, true);
document.querySelector(".ctl").addEventListener("input", () => takeOver(), true);
stage.addEventListener("pointerdown", () => takeOver(), true);
document.addEventListener("keydown", () => takeOver(), true);
// the tabs (the container's own attribute is data-show, so a test clicking a tab never lands on the container)
const setTab = (k) => { document.querySelector(".ctl").dataset.show = k; for (const b of document.querySelectorAll("button[data-tab]")) b.setAttribute("aria-pressed", String(b.dataset.tab === k)); };
for (const b of document.querySelectorAll("button[data-tab]")) b.addEventListener("click", () => setTab(b.dataset.tab));
Object.assign(window.__fig, { S: TS, tour: tourStart, takeOver });
if (!still.matches) tourStart(); else syncRun();
