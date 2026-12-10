// ===================== the page: the three.js stage, the physics on it, the controls =====================
const S = { t: 0 };
const stage = document.querySelector(".es-stage"), cv = stage.querySelector(".es-gl");
const light = D.theme === "light";
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(light ? 0xe9e6df : 0x15171a);
const camera = new THREE.PerspectiveCamera(30, D.W / D.H, 0.05, 50);
camera.position.set(0.9, 0.6, 1.2); camera.lookAt(0, 0.2, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.2));
const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(1, 2, 1.5); scene.add(key);
const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.8), new THREE.MeshStandardMaterial({ color: light ? 0xcfc8bb : 0x2b2722, roughness: 0.7 }));
bench.position.y = -0.02; scene.add(bench);
function size() { const r = stage.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
new ResizeObserver(size).observe(stage); size();
let last = null;
function tick(now) {
  const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000); last = now;
  S.t += dt;
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
window.__fig = { S, three: { scene, camera, renderer }, ok: true };
