const fs = require('fs'); const makeLBM = new Function(fs.readFileSync(__dirname + '/lbm.js', 'utf8') + ';return makeLBM;')();
const NX = 62, NY = 30, NZ = 25, U = +process.argv[2] || 0.17, tau = +process.argv[3] || 0.52;
const L = makeLBM(NX, NY, NZ);
const cx = 20, cy = NY / 2, cz = +process.argv[4] || 12.5, R = 5.5;   // a sphere in mid-stream: blockage 13 per cent
L.setSolid((x, y, z) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy, z + 0.5 - cz) < R);
L.reset(U); L.wantForce = true; L.tau = tau;
const A = Math.PI * R * R, q = 0.5 * U * U, Re = U * 2 * R / ((tau - 0.5) / 3);
console.log('Re', Re.toFixed(0), 'blockage', (A / (NY * NZ)).toFixed(3));
const t0 = Date.now(), n = 1500; let cd = 0, k = 0;
for (let s = 1; s <= n; s++) { L.step(); if (s > 900) { cd += L.force[0] / (q * A); k++; } if (s % 300 === 0) { let mx = 0, bad = 0; for (let i = 0; i < L.N; i++) { const v = Math.abs(L.ux[i]) + Math.abs(L.uy[i]) + Math.abs(L.uz[i]); if (!(v < 10)) bad++; else if (v > mx) mx = v; } const ref = L.pressureAt(3, 3, NZ - 3); console.log(s, 'umax', mx.toFixed(3), 'bad', bad, 'Cd', (L.force[0] / (q * A)).toFixed(3), 'Cz', (L.force[2] / (q * A)).toFixed(3), 'Cp front', ((L.pressureAt(cx - R - 0.6, cy, cz) - ref) / 3 / q).toFixed(2), 'top', ((L.pressureAt(cx, cy, cz + R + 0.6) - ref) / 3 / q).toFixed(2), 'back', ((L.pressureAt(cx + R + 0.6, cy, cz) - ref) / 3 / q).toFixed(2), 'ref', ref.toFixed(5)); } }
console.log('mean Cd', (cd / k).toFixed(3), 'ms/step', ((Date.now() - t0) / n).toFixed(2));
const o = [0, 0, 0]; console.log('upstream', L.sample(4, NY / 2, NZ / 2, o).map((v) => v.toFixed(3)).join(' '), 'wake', L.sample(cx + 9, cy, cz, o).map((v) => v.toFixed(3)).join(' '), 'far wake', L.sample(cx + 30, cy, cz, o).map((v) => v.toFixed(3)).join(' '));
