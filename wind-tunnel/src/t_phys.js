const fs = require('fs'), g = __dirname + '/../gertie/';
const src = fs.readFileSync(g + 'patches.js', 'utf8') + fs.readFileSync(g + 'gertie.js', 'utf8') + fs.readFileSync(__dirname + '/phys.js', 'utf8');
const M = new Function(src + ';return { gertieKit, GERTIE, AIR, TUN, ballCd, outlineTable, tunnelForces, tunnelMarks };')();
const kmh = (v) => (isFinite(v) ? (v * 3.6).toFixed(0) : '-');
for (const pose of ['stand', 'brace', 'lie', 'ball']) {
  const kit = M.gertieKit(pose, 1), t0 = Date.now(), out = M.outlineTable(kit, false), outH = M.outlineTable(kit, true);
  console.log('\n' + pose, 'vol', out.vol.toFixed(3), 'area head-on', out.A[0].toFixed(2), '45', out.A[9].toFixed(2), 'side', out.A[18].toFixed(2), '| with hat', outH.A[0].toFixed(2), outH.A[18].toFixed(2), '| cp height', out.H[0].toFixed(2), out.H[18].toFixed(2), '| stance', JSON.stringify(kit.stance), Date.now() - t0, 'ms');
  for (const yaw of [0, 45, 90, 135, 180]) { const cfg = { pose, yaw, hat: 'on', out, stance: kit.stance, ball: kit.ball }, m = M.tunnelMarks(cfg, 1200 / 3.6), f = M.tunnelForces(cfg, 100 / 3.6); console.log('  yaw', yaw, 'hat off', kmh(m.hat), 'strap', kmh(m.strap), 'tips', kmh(m.tip), 'flies', kmh(m.fly), '3000N side', kmh(m.hand), '| at 100 km/h: drag', f.drag.toFixed(0), 'lift', f.lift.toFixed(0), 'over', f.over.toFixed(0), 'restore', f.restore.toFixed(0), f.roll ? 'roll' : 'pitch'); }
}
console.log('\nball Cd at 5, 10, 14, 16, 20, 50 km/h:', [5, 10, 14, 16, 20, 50].map((k) => M.ballCd(k / 3.6, 1.091).toFixed(2)).join(' '), 'Re at 15 km/h', (15 / 3.6 * 1.091 / M.AIR.NU).toExponential(2));
console.log('weight', (680 * 9.81).toFixed(0), 'N; q at 1000 km/h', (0.5 * 1.225 * (1000 / 3.6) ** 2).toFixed(0), 'Pa; lift area', (680 * 9.81 / (0.5 * 1.225 * (1000 / 3.6) ** 2)).toFixed(4), 'm2; Mach at 1000', (1000 / 3.6 / 340.3).toFixed(3), 'at 1200', (1200 / 3.6 / 340.3).toFixed(3));
