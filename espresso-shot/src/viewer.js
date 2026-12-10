// ===================== the viewer: the Blender model in three.js =====================
// The machine (assets/machine.glb, Draco-compressed, with ambient occlusion baked into its vertex colours) lit by the
// studio it was rendered in (assets/studio.hdr, through PMREM), ACES tone mapping, one soft shadow-casting key light.
// Orbit by dragging, zoom with the wheel or a pinch. If the model cannot load the page carries on without it.
const VIEW = {
  presets: {
    all: { t: [0, 0.19, 0.0], d: 1.25, az: 32, el: 14 },
    group: { t: [0, 0.22, 0.2], d: 0.5, az: 22, el: 8 },
    puck: { t: [0, 0.195, 0.225], d: 0.3, az: 8, el: -6 },
    cup: { t: [0, 0.11, 0.22], d: 0.42, az: 18, el: 10 },
    boiler: { t: [0, 0.24, -0.02], d: 0.72, az: 68, el: 24, cut: true },
    pump: { t: [0, 0.08, -0.05], d: 0.62, az: 74, el: 16, cut: true },
  },
  elMin: -12, elMax: 80, dMin: 0.22, dMax: 2.6,
};
function makeViewer(stageEl, opts) {
  const o = Object.assign({ glb: "./assets/machine.glb", hdr: "./assets/studio.hdr", manifest: "./assets/manifest.json", light: false }, opts || {});
  const cv = stageEl.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(o.light ? 0xe8e5df : 0x121416);
  const camera = new THREE.PerspectiveCamera(30, 1.6, 0.02, 20);
  const key = new THREE.DirectionalLight(0xfff6ea, 1.4);
  key.position.set(-0.9, 1.4, 1.1); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 4; key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.6, bottom: -0.3, near: 0.5, far: 3.5 });
  scene.add(key);
  const V = { renderer, scene, camera, root: null, man: null, ok: false, failed: false, error: "", cut: 0, cutTo: 0, nodes: {} };
  // camera: spherical about a target, eased toward a goal
  const cam = { t: new THREE.Vector3(), d: 1, az: 0, el: 0 }, goal = { t: new THREE.Vector3(), d: 1, az: 0, el: 0 };
  const setGoal = (p) => { goal.t.fromArray(p.t); goal.d = p.d; goal.az = p.az; goal.el = p.el; };
  setGoal(VIEW.presets.all); cam.t.copy(goal.t); Object.assign(cam, { d: goal.d, az: goal.az, el: goal.el });
  const place = () => {
    const a = THREE.MathUtils.degToRad(cam.az), e = THREE.MathUtils.degToRad(cam.el);
    camera.position.set(cam.t.x + cam.d * Math.cos(e) * Math.sin(a), cam.t.y + cam.d * Math.sin(e), cam.t.z + cam.d * Math.cos(e) * Math.cos(a));
    camera.lookAt(cam.t);
  };
  V.camTo = (name) => { const p = VIEW.presets[name]; if (!p) return false; setGoal(p); if (p.cut !== undefined) V.setCutaway(p.cut); V.preset = name; return true; };
  V.orbit = (dAz, dEl) => { goal.az += dAz; goal.el = THREE.MathUtils.clamp(goal.el + dEl, VIEW.elMin, VIEW.elMax); };
  V.zoom = (f) => { goal.d = THREE.MathUtils.clamp(goal.d * f, VIEW.dMin, VIEW.dMax); };
  V.size = () => {
    const r = stageEl.getBoundingClientRect(); renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(1, r.height); camera.fov = camera.aspect < 0.9 ? 42 : 30; camera.updateProjectionMatrix();
  };
  V.node = (n) => V.nodes[n] || null;
  // the casing fades out for the cutaway (its materials are cloned per panel so the drip tray keeps its own)
  V.setCutaway = (on) => { V.cutTo = on ? 1 : 0; };
  V.isCut = () => V.cutTo === 1;
  // show one of a set of alternatives (screen, portafilter, basket, pump)
  V.oneOf = (set, name) => { const list = V.man && V.man.oneOf[set]; if (!list) return false; for (const n of list) if (V.nodes[n]) V.nodes[n].visible = n === name; return true; };
  // moving parts, from the manifest's numbers
  V.setLever = (deg) => { const n = V.nodes.group_lever; if (n) n.rotation.set(0, 0, THREE.MathUtils.degToRad(deg)); };
  V.setNeedle = (name, value) => {
    const n = V.nodes[name], g = V.man && V.man.needles[name]; if (!n || !g) return;
    const f = THREE.MathUtils.clamp(value / g.max, 0, 1.06); n.rotation.set(0, 0, THREE.MathUtils.degToRad(g.minDeg + (g.maxDeg - g.minDeg) * f));
  };
  V.setTank = (frac) => { const n = V.nodes.tank_water, t = V.man && V.man.tankWater; if (n && t) { n.scale.y = Math.max(0.001, t.fullScaleY * frac); n.visible = frac > 0.002; } };
  V.load = async () => {
    try {
      const pm = new THREE.PMREMGenerator(renderer);
      const [hdr, gltf, man] = await Promise.all([
        new RGBELoader().loadAsync(o.hdr),
        (() => { const dl = new DRACOLoader(); dl.setDecoderPath("./vendor/draco/"); const gl = new GLTFLoader(); gl.setDRACOLoader(dl); return gl.loadAsync(o.glb); })(),
        fetch(o.manifest).then((r) => { if (!r.ok) throw new Error("manifest " + r.status); return r.json(); }),
      ]);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose();
      scene.environmentRotation = new THREE.Euler(0, Math.PI, 0); // Blender puts an equirect's centre at -X, three.js at +X
      V.man = man; V.root = gltf.scene; scene.add(V.root);
      V.root.traverse((n) => {
        if (n.name) V.nodes[n.name] = n;
        if (n.isMesh) { n.castShadow = true; n.receiveShadow = false; }
      });
      // only the flat things below catch the key light's shadow (on polished metal it reads as a black stain)
      for (const nm of ["bench", "drip_grate", "drip_tray", "scale"]) if (V.nodes[nm]) V.nodes[nm].traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
      // the casing: own materials, so it can fade alone
      for (const c of man.casing) {
        const n = V.nodes[c]; if (!n) continue;
        n.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.userData.base = m.material.opacity; } });
      }
      // the flow paths start dark and hidden (the page lights them), the tank water at 18 %
      for (const n of man.nodes) if (n.startsWith("path_") && V.nodes[n]) V.nodes[n].visible = false;
      for (const [set, list] of Object.entries(man.oneOf)) V.oneOf(set, list[0]);
      V.setLever(man.lever.restDeg); V.setNeedle("gauge_brew_needle", 0); V.setNeedle("gauge_boiler_needle", 0);
      V.ok = true;
    } catch (e) { V.failed = true; V.error = String((e && e.message) || e); }
    return V;
  };
  V.render = (dt) => {
    const k = 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * 6);
    cam.t.lerp(goal.t, k); cam.d += (goal.d - cam.d) * k; cam.az += (goal.az - cam.az) * k; cam.el += (goal.el - cam.el) * k;
    place();
    if (V.root && Math.abs(V.cut - V.cutTo) > 1e-3) {
      V.cut += (V.cutTo - V.cut) * Math.min(1, k * 1.5); if (Math.abs(V.cut - V.cutTo) < 0.01) V.cut = V.cutTo;
      for (const c of V.man.casing) {
        const n = V.nodes[c]; if (!n) continue;
        n.visible = V.cut < 0.99;
        n.traverse((m) => { if (m.isMesh) { m.material.transparent = V.cut > 0.001; m.material.opacity = 1 - V.cut; m.material.depthWrite = V.cut < 0.5; m.castShadow = V.cut < 0.5; } });
      }
    }
    renderer.render(scene, camera);
  };
  // drag to orbit, wheel or pinch to zoom
  const ptr = new Map(); let pinch = 0;
  cv.addEventListener("pointerdown", (e) => { ptr.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); stageEl.classList.add("es-drag"); });
  cv.addEventListener("pointermove", (e) => {
    const p = ptr.get(e.pointerId); if (!p) return;
    if (ptr.size === 1) V.orbit(-(e.clientX - p[0]) * 0.35, (e.clientY - p[1]) * 0.25);
    ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) V.zoom(pinch / d); pinch = d; }
  });
  const up = (e) => { ptr.delete(e.pointerId); pinch = 0; if (!ptr.size) stageEl.classList.remove("es-drag"); };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); V.zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  new ResizeObserver(V.size).observe(stageEl); V.size(); place();
  return V;
}
