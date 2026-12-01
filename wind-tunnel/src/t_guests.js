const fs = require('fs'), g = __dirname + '/../gertie/';
const src = fs.readFileSync(g + 'patches.js', 'utf8') + fs.readFileSync(g + 'gertie.js', 'utf8') + fs.readFileSync(__dirname + '/phys.js', 'utf8') + fs.readFileSync(__dirname + '/guests.js', 'utf8');
const M = new Function(src + ';return { gertieKit, guestKit, GUESTS, outlineTable, tunnelForces, tunnelMarks };')();
const kmh = (v) => (isFinite(v) ? (v * 3.6).toFixed(0) : '-');
for (const id of Object.keys(M.GUESTS)) {
  const t0 = Date.now(), kit = M.guestKit(id, 1), parts = kit.parts(null, 0); let tris = 0, bad = 0;
  for (const p of parts) { tris += p.idx.length / 3; for (const q of p.mesh) if (!isFinite(q[0] + q[1] + q[2])) bad++; for (const n of p.norm) if (!isFinite(n[0] + n[1] + n[2])) bad++; }
  const out = M.outlineTable(kit, false);
  console.log('\n' + id, 'tris', tris, 'bad', bad, 'vol', out.vol.toFixed(2), 'area nose', out.A[0].toFixed(2), 'side', out.A[18].toFixed(2), 'cp h', out.H[0].toFixed(2), out.H[18].toFixed(2), Date.now() - t0, 'ms');
  for (const yaw of [0, 90, 180]) { const cfg = { pose: id, yaw, hat: 'none', out, stance: kit.stance, mass: kit.mass, cd: kit.cd, cla: kit.cla }, m = M.tunnelMarks(cfg, 1200 / 3.6), f = M.tunnelForces(cfg, m.tip < 400 ? m.tip : 100 / 3.6); console.log('  yaw', yaw, 'tips', kmh(m.tip), f.roll ? 'roll' : 'pitch', 'push', f.drag.toFixed(0), 'N | flies', kmh(m.fly)); }
}
