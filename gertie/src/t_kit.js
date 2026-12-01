const fs = require('fs'); const src = fs.readFileSync(__dirname + '/patches.js', 'utf8') + fs.readFileSync(__dirname + '/gertie.js', 'utf8');
const G = new Function(src + ';return { gertieKit, gertieHat, gertieTail, gertieTailRest, gertieHatM, GERTIE };')();
for (const pose of ['stand', 'brace', 'lie', 'ball']) {
  const t0 = Date.now(), kit = G.gertieKit(pose, 1), parts = kit.parts(null, 0); let tris = 0, bad = 0, lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of parts) { if (p.mesh) { tris += p.idx.length / 3; for (const q of p.mesh) for (let k = 0; k < 3; k++) { if (!isFinite(q[k])) bad++; lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } for (const n of p.norm) if (!isFinite(n[0] + n[1] + n[2])) bad++; } }
  // volume and outline from the solid, sampled every 2.5 cm
  let vol = 0; const h = 0.025; const side = new Set(), front = new Set(), topv = new Set();
  for (let x = -1.2; x < 1.8; x += h) for (let y = -0.8; y < 0.8; y += h) for (let z = h / 2; z < 1.9; z += h) if (kit.solid(x, y, z)) { vol += h * h * h; side.add(Math.round(x / h) + ',' + Math.round(z / h)); front.add(Math.round(y / h) + ',' + Math.round(z / h)); topv.add(Math.round(x / h) + ',' + Math.round(y / h)); }
  console.log(pose, 'parts', parts.length, 'tris', tris, 'bad', bad, 'box', lo.map((v) => v.toFixed(2)).join(' '), '..', hi.map((v) => v.toFixed(2)).join(' '), 'vol', vol.toFixed(3), 'm3 side', (side.size * h * h).toFixed(2), 'front', (front.size * h * h).toFixed(2), 'plan', (topv.size * h * h).toFixed(2), 'm2', Date.now() - t0, 'ms', 'seat', kit.hatSeat.o.map((v) => v.toFixed(2)).join(' '));
}
