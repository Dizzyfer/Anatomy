// ===================== effects, each driven by a number from the physics =====================
// - Flow in the pipes: beads along each pipe's centre line, moving at a speed set by that pipe's flow (seen in cutaway).
// - The element glows from its own temperature (dull red from about 500 °C, as hot metal does).
// - The boiler's water level from its water mass, bubbles while the element is on (cutaway).
// - The coffee stream: its width from the flow (a jet of radius sqrt(Q / (pi v)), v about 0.35 m/s a short way below the
//   spout, made up), its colour from the
//   strength coming out (dark, then tiger-striped, then blonde); the cup fills by mass.
// - With the bottomless holder, each puck column whose bottom flow is over 1.5 times the average sprays a jet, placed
//   where that column is.
// - Steam puffs from the safety valve and the wand: drawn, not computed (labelled on the page).
// - The burst: the casing panels thrown, their speeds from a made-up share (0.5 %) of the flash energy, and a steam cloud.
const FX = { beadN: 14, streamV: 0.35, energyShare: 0.005, panelKg: 0.6, g: 9.81, jetAt: 1.5 };
// the colour of what comes out, by its strength: near black-brown at 18 % and over, caramel ("tiger") near 7 %,
// pale blonde by 2 % (looks, matched by eye to shot photos)
const COFFEE = [[0.18, [0.07, 0.03, 0.01]], [0.07, [0.30, 0.13, 0.04]], [0.02, [0.62, 0.42, 0.20]]];
function coffeeColour(tds) {
  if (tds >= COFFEE[0][0]) return COFFEE[0][1];
  for (let i = 0; i < COFFEE.length - 1; i++) { const [t0, c0] = COFFEE[i], [t1, c1] = COFFEE[i + 1]; if (tds >= t1) { const f = (tds - t1) / (t0 - t1); return c1.map((v, k) => v + (c0[k] - v) * f); } }
  return COFFEE[COFFEE.length - 1][1];
}
function makeFx(V) {
  const man = V.man, scene = V.scene, F = { V, beads: [], jets: [], puffs: [], panels: [], burstT: -1, jetCount: 0 };
  const mat = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c, transparent: true, depthWrite: false }, o || {}));
  // pipes: a curve through each path's points, beads along it
  const beadGeo = new THREE.SphereGeometry(0.0028, 8, 6);
  for (const [name, pts] of Object.entries(man.paths)) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const col = name === "path_safety" ? 0xdde6ee : name.startsWith("path_ts") ? 0xff8a3d : name === "path_opv_tank" ? 0x7fd0ff : 0x3fa9ff;
    const im = new THREE.InstancedMesh(beadGeo, mat(col, { opacity: 0.9 }), FX.beadN); im.visible = false; im.frustumCulled = false; scene.add(im);
    F.beads.push({ name, curve, len: curve.getLength(), im, phase: Math.random(), speed: 0 });
  }
  // element glow: its own material, emissive from temperature
  const el = V.node("boiler_element"); let elMats = [];
  if (el) el.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); elMats.push(m.material); } });
  // boiler water: a horizontal cylinder cut at the level (a box clipped to the drum would be exact; a scaled cylinder
  // reads well enough), shown in cutaway with the copper made see-through
  const B = man.boiler, bc = new THREE.Vector3(...B.center);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(B.r * 0.97, B.r * 0.97, B.length * 0.96, 40, 1), mat(0x4fa8e0, { opacity: 0.45 }));
  water.rotation.x = Math.PI / 2; water.position.copy(bc); water.visible = false; scene.add(water);
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0025, 6, 4), mat(0xeaf6ff, { opacity: 0.8 }), 40); bubbles.visible = false; bubbles.frustumCulled = false; scene.add(bubbles);
  const bub = Array.from({ length: 40 }, () => ({ x: (Math.random() - 0.5) * 0.08, z: (Math.random() - 0.5) * B.length * 0.8, y: Math.random() }));
  const boiler = V.node("boiler"); let boilerMats = [];
  if (boiler) boiler.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); boilerMats.push(m.material); } });
  // the stream(s) and the cup
  const streamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); streamGeo.translate(0, -0.5, 0);
  const streams = [0, 1].map(() => { const s = new THREE.Mesh(streamGeo, new THREE.MeshStandardMaterial({ color: 0x3a1e0a, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.92 })); s.visible = false; scene.add(s); return s; });
  const cupFloor = new THREE.Vector3(...man.cup.floor);
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(man.cup.r * 0.93, man.cup.r * 0.8, 1, 32), new THREE.MeshStandardMaterial({ color: 0x5a3318, roughness: 0.35 }));
  liquid.visible = false; scene.add(liquid);
  // bottomless spray jets: thin bright lines from under the basket
  const jetGeo = new THREE.CylinderGeometry(0.0006, 0.0011, 1, 6, 1, true); jetGeo.translate(0, -0.5, 0);
  for (let i = 0; i < 12; i++) { const j = new THREE.Mesh(jetGeo, mat(0x6b3a14, { opacity: 0.9 })); j.visible = false; scene.add(j); F.jets.push(j); }
  // steam puffs: soft round sprites
  const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d"), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const puffTex = new THREE.CanvasTexture(cv);
  for (let i = 0; i < 60; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); F.puffs.push({ s, life: 0, v: new THREE.Vector3() }); }
  const emit = (at, dir, spread, size, life) => { const p = F.puffs.find((q) => q.life <= 0); if (!p) return; p.s.position.copy(at); p.v.copy(dir).add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)); p.life = p.life0 = life; p.size = size; p.s.visible = true; };
  const safetyTop = new THREE.Vector3(...man.safetyTop), wandTip = new THREE.Vector3(...man.wandTip);
  // the casing panels, remembered so a reset can put them back
  for (const c of man.casing) { const n = V.node(c); if (n) F.panels.push({ n, p0: n.position.clone(), r0: n.rotation.clone(), v: new THREE.Vector3(), w: new THREE.Vector3() }); }
  F.burst = (J) => {
    if (F.burstT >= 0) return;
    F.burstT = 0;
    const each = (FX.energyShare * J) / F.panels.length, speed = Math.sqrt((2 * each) / FX.panelKg);
    for (const p of F.panels) {
      // each panel spins about its own middle: hang it on a pivot there for the flight
      const box = new THREE.Box3().setFromObject(p.n), c = box.getCenter(new THREE.Vector3()), dir = c.clone().sub(bc).normalize();
      p.parent = p.n.parent; p.pivot = new THREE.Object3D(); p.pivot.position.copy(c); scene.add(p.pivot); p.pivot.attach(p.n);
      dir.y = Math.abs(dir.y) + 0.35; dir.normalize();
      p.v.copy(dir).multiplyScalar(speed); p.w.set(Math.random() * 20 - 10, Math.random() * 20 - 10, Math.random() * 20 - 10);
    }
    F.speed = speed;
    for (let i = 0; i < 40; i++) emit(bc, new THREE.Vector3(0, 0.6, 0), 1.2, 0.25, 2.5);
  };
  F.reset = () => {
    F.burstT = -1;
    for (const p of F.panels) {
      if (p.pivot) { p.parent.attach(p.n); scene.remove(p.pivot); p.pivot = null; }
      p.n.position.copy(p.p0); p.n.rotation.copy(p.r0); p.n.visible = true; p.v.set(0, 0, 0);
    }
    for (const p of F.puffs) { p.life = 0; p.s.visible = false; }
    for (const s of streams) s.visible = false; liquid.visible = false; for (const j of F.jets) j.visible = false;
  };
  const tmp = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  // d: { m, shot, dt, cut, pf, basket, sim }
  F.update = (d) => {
    const { m, shot, dt, cut } = d, b = m.boiler, p = shot.p, r = shot.result;
    // pipes
    const ts = Math.max(0, (m.hx.T - m.group.T) / 20);
    const flows = { path_pump_hx: m.flow.Qin || 0, path_hx_group: m.flow.Qin || 0, path_ts_out: ts, path_ts_in: ts, path_opv_tank: m.flow.Qopv || 0, path_safety: b.safetyOpen ? 5 : 0 };
    for (const bd of F.beads) {
      const q = flows[bd.name] || 0; bd.speed = q; bd.im.visible = cut && q > 0.01;
      if (!bd.im.visible) continue;
      bd.phase = (bd.phase + (d.sim * Math.min(0.25, 0.02 + q * 0.02)) / bd.len * 2) % 1;
      for (let i = 0; i < FX.beadN; i++) { tmp.position.copy(bd.curve.getPointAt((bd.phase + i / FX.beadN) % 1)); tmp.updateMatrix(); bd.im.setMatrixAt(i, tmp.matrix); }
      bd.im.instanceMatrix.needsUpdate = true;
    }
    // element glow: from about 500 °C, dull red to orange at 900
    const glow = Math.max(0, Math.min(1, (b.elementC - 480) / 400));
    for (const mm of elMats) { mm.emissive.setRGB(1, 0.25 + 0.35 * glow, 0.05); mm.emissiveIntensity = glow * 3; }
    // boiler water and bubbles
    for (const mm of boilerMats) { mm.transparent = cut; mm.opacity = cut ? 0.28 : 1; mm.depthWrite = !cut; }
    const frac = b.burst ? 0 : Math.max(0, Math.min(1, b.waterKg / (B.volumeL * 0.96)));
    // the cylinder lies along Z; squashing its local Z (world Y after the turn) to the level leaves the water's surface flat enough
    water.visible = cut && frac > 0.01; water.scale.set(1, 1, Math.max(0.02, frac)); water.position.set(bc.x, bc.y - B.r + B.r * frac, bc.z);
    bubbles.visible = cut && b.on && !b.cutout && !b.elementBroken && !b.burst && frac > 0.05;
    if (bubbles.visible) {
      const top = bc.y - B.r + 2 * B.r * frac;
      bub.forEach((u, i) => { u.y += d.sim * (0.6 + (i % 5) * 0.15); if (u.y > 1) u.y = 0; tmp.position.set(bc.x + u.x, bc.y - B.r * 0.7 + (top - (bc.y - B.r * 0.7)) * u.y, bc.z + u.z); tmp.updateMatrix(); bubbles.setMatrixAt(i, tmp.matrix); });
      bubbles.instanceMatrix.needsUpdate = true;
    }
    // the stream: Q in ml/s split over the spouts, radius from Q = pi r^2 v
    const Q = shot.firstDropS !== null && !shot.done && shot.portafilterIn ? (m.flow.Qpuck || 0) : 0;
    const bottomless = d.pf === "bottomless", n = bottomless ? 1 : 2, col = coffeeColour(shot.lastTds || r.tdsPct / 100);
    F.streamR = Q > 0 ? Math.sqrt((Q / n) * 1e-6 / (Math.PI * FX.streamV)) : 0;
    const floorY = bottomless ? man.basketFloor[d.basket] - 0.004 : man.spoutTips[0][1];
    const liqTop = cupFloor.y + (r.yieldG * 1e-6) / (Math.PI * Math.pow(man.cup.r * 0.88, 2));
    streams.forEach((s, i) => {
      s.visible = Q > 0 && i < n;
      if (!s.visible) return;
      const from = bottomless ? new THREE.Vector3(man.groupAxis[0], floorY, man.groupAxis[2]) : new THREE.Vector3(...man.spoutTips[i]);
      const to = new THREE.Vector3(cupFloor.x + (from.x - cupFloor.x) * 0.5, Math.max(cupFloor.y, liqTop), cupFloor.z);
      const L = from.distanceTo(to); s.position.copy(from); s.quaternion.setFromUnitVectors(up, from.clone().sub(to).normalize()); s.scale.set(F.streamR, L, F.streamR);
      s.material.color.setRGB(...col);
    });
    liquid.visible = r.yieldG > 0.5 && !shot.idle && shot.portafilterIn !== undefined; liquid.position.set(cupFloor.x, (cupFloor.y + liqTop) / 2, cupFloor.z); liquid.scale.set(1, Math.max(0.0005, liqTop - cupFloor.y), 1);
    // bottomless jets: columns flowing over 1.5 times the average
    F.jetCount = 0; F.jetX = [];
    if (bottomless && Q > 0) {
      const u = p.bottomFlux(), mean = u.reduce((a, v) => a + Math.max(0, v), 0) / u.length, R = man.basketR;
      const hot = u.map((v, i) => [v / Math.max(1e-12, mean), i]).filter(([k]) => k > FX.jetAt).sort((a, b2) => b2[0] - a[0]).slice(0, F.jets.length);
      F.jets.forEach((j, k) => {
        const h = hot[k]; j.visible = !!h; if (!h) return;
        const x = p.xc[h[1]], from = new THREE.Vector3(man.groupAxis[0] + x * 0.9, floorY, man.groupAxis[2] + ((k % 2) - 0.5) * 0.01), out = new THREE.Vector3(x / R, -3, 0).normalize();
        const L = 0.02 + 0.015 * Math.min(4, h[0]); j.position.copy(from); j.quaternion.setFromUnitVectors(up, out.clone().negate()); j.scale.set(0.5 + h[0] * 0.15, L, 0.5 + h[0] * 0.15);
        j.material.color.setRGB(col[0] * 0.7, col[1] * 0.7, col[2] * 0.7); F.jetCount++; F.jetX.push(x);
      });
    } else F.jets.forEach((j) => (j.visible = false));
    // steam: the safety valve while it is open, the wand while it is open, and the burst cloud
    if (b.safetyOpen && Math.random() < 0.9) emit(safetyTop, new THREE.Vector3(0.05, 0.5, -0.1), 0.25, 0.06, 1.2);
    if (m.steamOpen && Math.random() < 0.8) emit(wandTip, new THREE.Vector3(-0.05, -0.25, 0.05), 0.2, 0.05, 0.9);
    for (const pf of F.puffs) {
      if (pf.life <= 0) continue;
      pf.life -= dt; if (pf.life <= 0) { pf.s.visible = false; continue; }
      const age = 1 - pf.life / pf.life0; pf.s.position.addScaledVector(pf.v, dt); pf.v.multiplyScalar(1 - dt * 0.8); pf.v.y += dt * 0.2;
      const sz = pf.size * (0.4 + age * 1.6); pf.s.scale.set(sz, sz, sz); pf.s.material.opacity = 0.55 * (1 - age);
    }
    // the burst: panels fly, spin, fall; out of sight after a few metres
    if (F.burstT >= 0) {
      F.burstT += d.sim;
      for (const pn of F.panels) {
        const o = pn.pivot; if (!o || !pn.n.visible) continue;
        pn.v.y -= FX.g * d.sim; o.position.addScaledVector(pn.v, d.sim);
        o.rotation.x += pn.w.x * d.sim; o.rotation.y += pn.w.y * d.sim; o.rotation.z += pn.w.z * d.sim;
        if (o.position.length() > 6) pn.n.visible = false;
      }
    }
  };
  return F;
}
