// ===================== Gertie in three.js =====================
// The same blocky Gertie as every figure (gertie.js, pasted whole from Fig 39), her parts turned into three.js
// meshes. Her own frame is x to her nose, z up and +y her right (left-handed), so (x, y, z) goes to three.js
// (x, z, y), which mirrors, so each triangle is turned over too. Here she is a figurine on the bench (U = 0.13,
// about 19 cm at the shoulder) on the bench to the right: she supplies the milk. Supercow. The one made-up joke.
const G3 = { U: 0.11, at: [0.34, 0, -0.12], yaw: -1.0 };
function partsToGroup(parts) {
  const grp = new THREE.Group(), mats = {};
  const matFor = (col, kind) => { const key = col + (kind || ""); if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial({ color: new THREE.Color(col), roughness: kind === "gloss" ? 0.2 : kind === "plastic" ? 0.35 : 0.6, metalness: kind === "steel" ? 0.8 : 0 }); return mats[key]; };
  for (const p of parts) {
    if (!p.mesh || !p.idx) continue;
    const pos = new Float32Array(p.mesh.length * 3), nor = new Float32Array(p.mesh.length * 3);
    p.mesh.forEach((q, i) => { pos[i * 3] = q[0]; pos[i * 3 + 1] = q[2]; pos[i * 3 + 2] = q[1]; });
    if (p.norm) p.norm.forEach((n, i) => { nor[i * 3] = n[0]; nor[i * 3 + 1] = n[2]; nor[i * 3 + 2] = n[1]; });
    const idx = []; for (let i = 0; i < p.idx.length; i += 3) idx.push(p.idx[i], p.idx[i + 2], p.idx[i + 1]);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
    if (!p.norm) g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, matFor(p.col || "#ffffff", p.mat)); mesh.castShadow = true; grp.add(mesh);
  }
  return grp;
}
function makeGertie3(scene) {
  const kit = gertieKit("stand", G3.U), G = { kit };
  G.body = partsToGroup(gertieAll(kit, { hat: false })); G.body.name = "gertie";
  G.hat = partsToGroup(gertieHat(G3.U)); G.hat.name = "gertie_hat";
  const h = kit.hatSeat; G.hatHome = new THREE.Vector3(h.o[0] * G3.U, h.o[2] * G3.U, h.o[1] * G3.U);
  G.root = new THREE.Group(); G.root.name = "gertie_root"; G.root.position.set(...G3.at); G.root.rotation.y = G3.yaw;
  G.root.add(G.body); G.root.add(G.hat); G.hat.position.copy(G.hatHome); scene.add(G.root);
  G.flying = false; G.v = new THREE.Vector3(); G.w = 0;
  // the hat goes on the burst: thrown up and away from the boiler, spinning, and lands on the bench
  G.blow = (from, speed) => {
    if (G.flying) return; G.flying = true;
    const world = G.hat.getWorldPosition(new THREE.Vector3()); G.root.remove(G.hat); scene.add(G.hat); G.hat.position.copy(world);
    G.v.copy(world).sub(from).setY(0).normalize().multiplyScalar(speed * 0.6).setY(speed * 0.8); G.w = 14;
  };
  G.update = (dt) => {
    if (!G.flying) return;
    G.v.y -= 9.81 * dt; G.hat.position.addScaledVector(G.v, dt); G.hat.rotation.x += G.w * dt; G.hat.rotation.z += G.w * 0.6 * dt;
    if (G.hat.position.y < 0.0 && G.v.y < 0) { G.hat.position.y = 0; G.v.set(0, 0, 0); G.w = 0; G.hat.rotation.set(Math.PI, 0, 0.4); }
  };
  G.reset = () => { if (G.flying) { scene.remove(G.hat); G.root.add(G.hat); } G.flying = false; G.hat.position.copy(G.hatHome); G.hat.rotation.set(0, 0, 0); G.v.set(0, 0, 0); };
  return G;
}
