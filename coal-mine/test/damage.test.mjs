// Damage: the explosion breaks things where the solver's own pressure and wind say (damage.js on blast.js).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./load.mjs";

const { buildNet, makeBlast, makeDamage } = load(["net.js", "blast.js", "damage.js"], ["buildNet", "makeBlast", "makeDamage"]);
const NET = buildNet();
const P0 = 101325;
const seg = (kind, y) => NET.segs.find((s) => s.kind === kind && (y === undefined || NET.nodes[s.a].p[1] === y));
const minerFace = seg("face", 0), shaftF = seg("shaftF");
const xOf = (c) => NET.pos(c)[0];
const stopX = (B, k) => NET.nodes[NET.segs[B.stopCells[k].seg].a].p[0];

// 20 m of 9.5% methane at the miner face (the face stub and the last 10 m of the intake), as in burn.test
function faceGas(X) {
  const ch4 = new Float32Array(NET.n);
  for (let c = 0; c < NET.n; c++) { const s = NET.segs[NET.seg[c]]; if (s === minerFace || (s.kind === "intake" && xOf(c) > 390)) ch4[c] = X; }
  return ch4;
}
// a blast lit at the miner face: dust 85% (the page's default: gas only, the dust lifts but will not burn) or 50% (full dust)
function lit(inc) {
  const B = makeBlast(NET);
  B.load({ ch4: faceGas(0.095), dustInc: inc, dustLoad: B.P.dustLoad });
  B.ignite(minerFace.c1);
  return B;
}
// step B and DM together, as the page does (B first, then DM.update), collecting the events; check every step if asked
function run(B, DM, T, h, each) {
  const ev = [];
  for (let t = 0; t < T - 1e-9; t += h) { B.step(Math.min(h, T - t)); const e = DM.update(B); for (const x of e) ev.push(x); if (each) each(B, DM); }
  return ev;
}
const finiteBody = (b) => [b.p, b.v, b.w, b.q].every((a) => a.every(Number.isFinite));
const say = (ev) => ev.map((e) => e.kind + (e.id !== undefined ? "#" + e.id : "") + "@" + e.t.toFixed(3)).join(" ");

test("damage.js is LIVE-safe (no backticks, dollar-brace, backslashes, import or export)", () => {
  const src = readFileSync(new URL("../src/damage.js", import.meta.url), "utf8");
  assert.ok(!src.includes(String.fromCharCode(96)), "backtick");
  assert.ok(!src.includes("$" + "{"), "dollar-brace");
  assert.ok(!src.includes(String.fromCharCode(92)), "backslash");
  assert.ok(!/^\s*(import|export)\b/m.test(src), "import/export");
});

test("the interface: makeDamage(NET, thr) -> DM with update, reset, items, bodies, labelled thresholds", () => {
  const DM = makeDamage(NET);
  for (const k of ["update", "reset", "inside", "matrix"]) assert.equal(typeof DM[k], "function", k);
  for (const k of ["stopP", "bratticeQ", "beltQ", "rollerQ", "fanP", "skipQ", "mu", "rest", "cap"]) assert.ok(DM.T[k] > 0, k);
  assert.equal(DM.T.mu, 0.6); assert.equal(DM.T.rest, 0.25);
  const kinds = new Set(DM.items.map((i) => i.kind));
  for (const k of ["stopping", "brattice", "belt", "roller", "miner", "shuttle", "drill", "doors", "fanHousing", "skip"]) assert.ok(kinds.has(k), k);
  assert.equal(DM.items.filter((i) => i.kind === "stopping").length, 3);
  assert.equal(DM.bodies.length, 0);
  assert.equal(makeDamage(NET, { stopP: 1234 }).T.stopP, 1234, "thr overrides");
});

// a still pocket against the x = 200 stopping on its intake side: the pressure across it is the pocket's, and never more
function pocketOn(frac) {
  const B = makeBlast(NET); B.load({});
  const DM = makeDamage(NET); DM.reset();
  const k = [0, 1, 2].find((q) => stopX(B, q) === 200), sc = B.stopCells[k], s = NET.segs[sc.seg];
  const side = []; for (let c = s.c0; c <= sc.a; c++) side.push(c);
  B.pocket(side, frac * DM.T.stopP);
  const ev = run(B, DM, 0.3, 0.005);
  return { B, DM, k, ev, peak: B.stopMax[k] };
}
test("a stopping 30% below its threshold stands; 30% above it fails, opens in the solver and fires once", () => {
  const lo = pocketOn(0.7), hi = pocketOn(1.3);
  console.log("  threshold " + lo.DM.T.stopP + " Pa; 0.7: peak across " + lo.peak.toFixed(0) + " Pa, events [" + say(lo.ev) + "]; 1.3: peak " + hi.peak.toFixed(0) + " Pa, events [" + say(hi.ev) + "]");
  assert.equal(lo.ev.filter((e) => e.kind === "stopping").length, 0);
  assert.equal(lo.B.U.stopShut[lo.B.stopCells[lo.k].seg], 1, "still shut in the solver");
  const st = hi.ev.filter((e) => e.kind === "stopping");
  assert.equal(st.length, 1); assert.equal(st[0].id, hi.k);
  assert.ok(st[0].dp > hi.DM.T.stopP, "dp " + st[0].dp);
  for (const f of ["kind", "cell", "dp", "q", "t"]) assert.ok(f in st[0], f);
  assert.equal(hi.B.U.stopShut[hi.B.stopCells[hi.k].seg], 0, "B.openStopping was called");
  assert.ok(hi.DM.bodies.filter((b) => b.kind === "stopping").length >= 12, "it broke into pieces");
});

test("explosion doors: the event fires when blast.js opens them at 5 kPa, not below; the lid swings on its hinge", () => {
  for (const [dp, want] of [[2e3, false], [30e3, true]]) {
    const B = makeBlast(NET); B.load({});
    const DM = makeDamage(NET); DM.reset();
    const cells = []; for (let c = shaftF.c1 - 24; c <= shaftF.c1 - 0; c++) cells.push(c);   // the top 50 m of the fan shaft
    B.pocket(cells, dp);
    let amax = 0;
    const ev = run(B, DM, 1.5, 0.005, (b, d) => { amax = Math.max(amax, d.lid.a); }).filter((e) => e.kind === "doors");
    console.log("  pocket " + dp / 1e3 + " kPa: doors " + B.doorsOpen + " at " + B.doorsT + ", events " + ev.length + (ev[0] ? " dp " + ev[0].dp.toFixed(0) + " Pa" : "") + ", most lid angle " + (amax * 180 / Math.PI).toFixed(1) + " deg");
    assert.equal(B.doorsOpen, want);
    assert.equal(ev.length, want ? 1 : 0);
    if (want) { assert.ok(ev[0].dp >= 5000, "opened at 5 kPa or more: " + ev[0].dp); assert.equal(ev[0].t, B.doorsT); }
    else assert.equal(amax, 0, "the lid never moved");
  }
  // a short pocket vents in a moment and barely lifts the 4.7 t lid; a strong, long one flings it over onto the drift roof
  const B = makeBlast(NET); B.load({});
  const DM = makeDamage(NET); DM.reset();
  const cells = []; for (let c = shaftF.c1 - 99; c <= shaftF.c1; c++) cells.push(c);   // the top 200 m
  B.pocket(cells, 100e3);
  run(B, DM, 4, 0.005);
  console.log("  100 kPa in the whole fan shaft: lid at " + (DM.lid.a * 180 / Math.PI).toFixed(0) + " deg");
  assert.ok(DM.lid.a > Math.PI / 2, "flung open: " + DM.lid.a);
});

// the two runs the brief names, shared by the tests below (each about 10 s of CPU)
let GAS = null, DUST = null;
function fullRun(inc) {
  const B = lit(inc), DM = makeDamage(NET); DM.reset({}, B);
  let bad = null, nMax = 0, steps = 0, ms = 0, lidMax = 0, lidAt = [], held = 0, lifted = false, areaBad = null, samples = 0;
  const top = NET.segs.find((s) => s.kind === "shaftF").c1;
  const ev = run(B, DM, 8, 0.002, (b, d) => {
    steps++; nMax = Math.max(nMax, d.bodies.length);
    // the door: the most gauge held at the collar before the lid first lifts; every 10 ms, the collar's open share is the
    // one the lid's angle gives (0 while shut, max(0.05, sin a) under 90 deg, 1 past it)
    if (!lifted && b.lid.a > 0) lifted = true;
    if (!lifted) held = Math.max(held, b.p[top] - 101325);
    if (steps % 5 === 0) {
      samples++;
      const a = b.lid.a, want = !b.doorsOpen ? 0 : a >= Math.PI / 2 ? 1 : Math.max(b.P.lid.leak, Math.sin(a));
      if (!areaBad && (Math.abs(b.lidF - want) > 1e-9 || Math.abs(d.lid.a - a) > 1e-12)) areaBad = b.t.toFixed(3) + " s: angle " + a + ", share " + b.lidF + ", want " + want + ", drawn " + d.lid.a;
    }
    if (b.doorsOpen) { lidMax = Math.max(lidMax, d.lid.a); if (Math.round(b.t * 500) % 250 === 0) lidAt.push(b.t.toFixed(1) + " s " + (d.lid.a * 180 / Math.PI).toFixed(0)); }
    if (bad) return;
    for (const x of d.bodies) { if (!finiteBody(x)) { bad = "not finite: " + JSON.stringify(x.p); break; } if (!d.inside(x.p, -0.02)) { bad = x.kind + "/" + x.shape + " outside at " + x.p.map((v) => v.toFixed(2)).join(","); break; } }
  });
  // what one update costs, debris and all, from a clone at 3 s (timed separately from the checks above)
  // the door as the run ends (later tests load B again)
  const door = { liftP: B.lid.liftP, weightP: B.lid.weightP, flung: B.lid.flung, a: B.lid.a, drawn: DM.lid.a };
  return { B, DM, ev, bad, nMax, steps, lidMax, lidAt, held, areaBad, samples, door };
}
const gasRun = () => GAS || (GAS = fullRun(0.85));
const dustRun = () => DUST || (DUST = fullRun(0.5));
function summary(name, r) {
  const by = {}; for (const e of r.ev) { by[e.kind] = by[e.kind] || []; by[e.kind].push(e.t); }
  console.log("  " + name + ": " + Object.keys(by).map((k) => k + " x" + by[k].length + " from " + Math.min(...by[k]).toFixed(2) + " s").join(", ") + "; bodies " + r.DM.bodies.length + " (most " + r.nMax + ", cap " + r.DM.T.cap + ")");
  for (const m of ["miner", "shuttle", "drill"]) { const M = r.DM.mach[m]; console.log("    " + m + ": moved " + ((M.s - M.s0) * 1000).toFixed(1) + " mm, most force " + (M.fMax / 1e3).toFixed(0) + " kN = " + M.gMax.toFixed(2) + " of its weight"); }
  console.log("    lid after the doors opened (deg): " + r.lidAt.join(", ") + "; most " + (r.lidMax * 180 / Math.PI).toFixed(0));
  console.log("    stoppings: " + r.DM.items.filter((i) => i.kind === "stopping").map((i) => "x" + i.x + (i.gone ? " gone at " + i.t.toFixed(3) + " s" : " standing")).join(", ") + "; lid " + (r.DM.lid.a * 180 / Math.PI).toFixed(0) + " deg; skip up " + r.DM.skip.dz.toFixed(2) + " m");
}

test("a gas-only blast (stone dust 85%) leaves the outbye stoppings standing", { timeout: 300000 }, () => {
  const r = gasRun(); summary("gas only", r);
  const st = r.DM.items.filter((i) => i.kind === "stopping");
  for (const i of st) if (i.x <= 200) assert.equal(i.gone, false, "x" + i.x + " stands");
  for (let k = 0; k < 3; k++) if (stopX(r.B, k) <= 200) assert.equal(r.B.U.stopShut[r.B.stopCells[k].seg], 1);
  // the solver opened the fan collar: the lid is drawn open while the gas comes out under it (at least 20 deg, ours: clearly
  // open on screen), lifted by the outflow, not balanced on the edge of its opening pressure
  assert.ok(r.B.doorsOpen, "doors open in the solver");
  assert.ok(r.lidMax >= 20 * Math.PI / 180, "lid open by " + (r.lidMax * 180 / Math.PI).toFixed(1) + " deg");
});

test("a full dust run (stone dust 50%) takes every stopping, throws the belt and flings the door lid open", { timeout: 300000 }, () => {
  const r = dustRun(); summary("full dust", r);
  const st = r.DM.items.filter((i) => i.kind === "stopping");
  assert.ok(st.every((i) => i.gone), "every stopping gone");
  for (let k = 0; k < 3; k++) assert.equal(r.B.U.stopShut[r.B.stopCells[k].seg], 0, "opened in the solver");
  const belt = r.DM.items.filter((i) => i.kind === "belt");
  assert.ok(belt.filter((i) => i.gone).length > 0.8 * belt.length, "most of the belt thrown");
  assert.ok(r.DM.lid.a > Math.PI / 2, "lid flung open: " + r.DM.lid.a);
  assert.ok(r.ev.some((e) => e.kind === "fanHousing") && r.ev.some((e) => e.kind === "skip"), "fan housing and skip");
  // and the gas-only run broke less: fewer belt sections, no stoppings. (Since the door is coupled to the solver the gas-only
  // run holds 42 kPa under the lid and blows the fan off too: reported, not compensated)
  const g = gasRun();
  console.log("  gas only, fan housing " + (g.ev.some((e) => e.kind === "fanHousing") ? "blown off" : "stays") + " at " + (g.B.pMax[g.DM.items.find((i) => i.kind === "fanHousing").cell] / 1e3).toFixed(1) + " kPa");
  assert.ok(g.DM.items.filter((i) => i.kind === "belt" && i.gone).length < belt.filter((i) => i.gone).length);
});

test("events fire once per item, and only where the solver's pressure or wind passed the item's threshold", { timeout: 300000 }, () => {
  for (const r of [gasRun(), dustRun()]) {
    const seen = new Set();
    for (const e of r.ev) {
      const key = e.kind + "#" + e.id;
      assert.ok(!seen.has(key), "twice: " + key); seen.add(key);
      for (const f of ["cell", "dp", "q", "t"]) assert.ok(Number.isFinite(e[f]), key + " " + f);
      const it = r.DM.items.find((i) => i.kind === e.kind && i.id === e.id);
      assert.ok(it && it.gone, key + " marked gone");
      if (e.kind === "belt") assert.ok(e.q > r.DM.T.beltQ && r.B.qMax[e.cell] > r.DM.T.beltQ, key + " q " + e.q);
      if (e.kind === "brattice") assert.ok(e.q > r.DM.T.bratticeQ, key);
      if (e.kind === "stopping") assert.ok(e.dp > r.DM.T.stopP, key);
      if (["miner", "shuttle", "drill"].includes(e.kind)) assert.ok(Math.abs(r.DM.mach[e.kind].s - r.DM.mach[e.kind].s0) >= r.DM.T.shoved, key + " moved under " + r.DM.T.shoved);
    }
    // items still standing never saw their threshold
    for (const it of r.DM.items) if (!it.gone && it.kind === "belt") assert.ok(it.cells.every((c) => r.B.qMax[c] <= r.DM.T.beltQ), "belt #" + it.id);
    assert.deepEqual(r.DM.update(r.B), [], "nothing new on a second look");
  }
});

test("debris stays finite and inside the roadways, shafts and the open air over the surface through a full dust run, under the cap", { timeout: 300000 }, () => {
  const r = dustRun();
  assert.equal(r.bad, null);
  assert.ok(r.nMax <= r.DM.T.cap && r.nMax > 100, "bodies " + r.nMax);
  const up = r.DM.bodies.filter((b) => b.p[2] > 3.4 && b.p[1] > -4 && b.p[1] < 44 && Math.hypot(b.p[0], b.p[1] - (b.p[1] > 20 ? 40 : 0)) < 3.1);
  const out = r.DM.bodies.filter((b) => b.p[2] >= 200);
  console.log("  bodies in a shaft at 8 s: " + up.length + ", out on the surface: " + out.length + "; furthest up " + Math.max(...r.DM.bodies.map((b) => b.zMax)).toFixed(0) + " m");
  assert.ok(r.DM.bodies.every((b) => b.zMax !== undefined));
  // the wreck rests: after the wind has gone, nothing is still flying
  const B = r.B, DM = r.DM;
  B.load({}); DM.update(B);
  let t = 0; while (t < 150) { B.step(0.1); DM.update(B); t += 0.1; }
  const moving = DM.bodies.filter((b) => Math.hypot(b.v[0], b.v[1], b.v[2]) > 0.05);
  assert.equal(moving.length, 0, "still moving with no wind: " + moving.length);
});

test("reset() puts every item back, clears the debris and puts the machines where it is told", { timeout: 300000 }, () => {
  const B = lit(0.5), DM = makeDamage(NET); DM.reset({ miner: 400, shuttle: 370 });
  assert.equal(DM.mach.miner.s, 400); assert.equal(DM.mach.shuttle.s, 370);
  run(B, DM, 4, 0.004);
  assert.ok(DM.bodies.length > 0 && DM.items.some((i) => i.gone));
  DM.reset();
  assert.equal(DM.bodies.length, 0);
  assert.ok(DM.items.every((i) => !i.gone && i.t === null));
  assert.equal(DM.lid.a, 0); assert.equal(DM.skip.dz, 0); assert.equal(DM.fan.off, false);
  for (const m of ["miner", "shuttle", "drill"]) assert.equal(DM.mach[m].s, DM.mach[m].s0);
  // a fresh blast after reset breaks things again, from scratch
  const B2 = lit(0.5); const ev = run(B2, DM, 3, 0.004);
  assert.ok(ev.some((e) => e.kind === "stopping"));
});

test("brattice down: nothing to tear", () => {
  const B = lit(0.5), DM = makeDamage(NET); DM.reset({ brattice: false });
  const ev = run(B, DM, 1.5, 0.004);
  assert.equal(ev.filter((e) => e.kind === "brattice").length, 0);
});

test("budget: DM.update on a full dust run at its busiest costs under 8 ms a 0.1 s frame", { timeout: 300000 }, () => {
  const B = lit(0.5), DM = makeDamage(NET); DM.reset();
  run(B, DM, 3, 0.004);
  let worst = 0;
  for (let i = 0; i < 10; i++) { B.step(0.1); const t0 = performance.now(); DM.update(B); worst = Math.max(worst, performance.now() - t0); }
  console.log("  DM.update for 0.1 s of explosion with " + DM.bodies.length + " bodies: worst " + worst.toFixed(2) + " ms");
  assert.ok(worst < 8, "worst " + worst);
});

// the machines are moved every solver substep (B.watch), so how often DM looks does not change how far they go
test("machine displacement agrees within 20% whether DM updates every 2 ms or every 100 ms (the page at x1)", { timeout: 300000 }, () => {
  // B always stepped at 2 ms; DM looks every bStep x every ms. A third run steps B itself at 100 ms (the page's x1 frames)
  const go = (h, every) => {
    const B = lit(0.5), DM = makeDamage(NET); DM.reset({}, B);
    let n = 0;
    for (let t = 0; t < 4 - 1e-9; t += h) { B.step(h); if (++n % every === 0) DM.update(B); }
    DM.update(B);
    const o = {}; for (const m of ["miner", "shuttle", "drill"]) o[m] = { d: DM.mach[m].s - DM.mach[m].s0, imp: DM.mach[m].abs, g: DM.mach[m].gMax };
    return o;
  };
  // imp here is the gross push, the time integral of |F| (the drill's net push nearly cancels)
  const r2 = go(0.002, 1), r100 = go(0.002, 50), rB = go(0.1, 1);
  const within = (a, b, f, floor) => Math.abs(a - b) <= Math.max(f * Math.max(Math.abs(a), Math.abs(b)), floor);
  for (const m of ["miner", "shuttle", "drill"]) {
    const a = r2[m], b = r100[m], c = rB[m];
    console.log("  " + m + ": DM every 2 ms " + (a.d * 1000).toFixed(2) + " mm (impulse " + (a.imp / 1e3).toFixed(1) + " kN s, peak " + a.g.toFixed(2) + " of its weight); every 100 ms " + (b.d * 1000).toFixed(2) + " mm; B itself stepped at 100 ms " + (c.d * 1000).toFixed(2) + " mm (impulse " + (c.imp / 1e3).toFixed(1) + " kN s)");
    // within 20%, or within 0.1 mm for a machine that barely stirs
    assert.ok(within(a.d, b.d, 0.2, 1e-4), m + ": " + a.d + " vs " + b.d);
    assert.ok(within(a.imp, b.imp, 0.2, 0), m + " impulse");
    // stepped at 100 ms the solver itself gives a slightly different explosion (it is forced below its own CFL step at
    // 2 ms): the push on each machine still agrees within 20%
    assert.ok(within(a.imp, c.imp, 0.2, 0), m + " impulse, B at 100 ms: " + a.imp + " vs " + c.imp);
  }
  assert.ok(Math.abs(r2.drill.d) > 0.5e-3, "the drill rig does move: " + r2.drill.d);
});

// Ruling 18: the solver's fan collar and the drawn lid are one door
test("the coupled door: a shut lid holds the collar pressure up to at least its weight before it lifts, and the open share follows the lid", { timeout: 300000 }, () => {
  for (const [name, r] of [["gas only", gasRun()], ["full dust", dustRun()]]) {
    const L = r.door;
    console.log("  " + name + ": held " + (r.held / 1e3).toFixed(1) + " kPa at the collar before the lid lifted (solver: " + (L.liftP / 1e3).toFixed(1) + " kPa; the lid's weight is " + (L.weightP / 1e3).toFixed(2) + " kPa over the shaft); " + r.samples + " samples every 10 ms, first mismatch " + r.areaBad + "; lid at 8 s " + (L.a * 180 / Math.PI).toFixed(0) + " deg, flung " + L.flung);
    // (held is sampled every 2 ms; liftP is the solver's own, every substep)
    assert.ok(r.held >= L.weightP && L.liftP >= L.weightP, name + ": held " + r.held + ", solver " + L.liftP);
    assert.equal(r.areaBad, null);
    assert.ok(r.samples >= 790);
  }
  assert.ok(dustRun().door.flung && dustRun().door.a > Math.PI / 2 && dustRun().door.drawn === dustRun().door.a, "the dust run flings the lid over, drawn so");
});
