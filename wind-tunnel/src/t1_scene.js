// ===================== the wind tunnel: the building =====================
const PALT = lightTheme
  ? { floor: "#c9cdd0", floor2: "#b9bec2", table: "#d9dcde", tick: "#7f878e", steel: "#9aa3aa", dark: "#5d666e", glass: "#9fc4dd", net: "#59626a", fan: "#6a747c", smoke: "#2f3a47", wake: "#5b3fb5", pipe: "#aeb6bc" }
  : { floor: "#30343b", floor2: "#262a30", table: "#3c414a", tick: "#8a94a0", steel: "#5b636d", dark: "#1f2227", glass: "#7fb6e0", net: "#8f99a4", fan: "#6d7783", smoke: "#eaf2f8", wake: "#8f7bff", pipe: "#7f8893" };
const bx = (x0, x1, y0, y1, z0, z1, col, o) => { const a = ST([x0, y0, z0]), b = ST([x1, y1, z1]); return box(a[0], b[0], a[1], b[1], a[2], b[2], col, o); };
function buildingParts() {
  const p = [], hy = LY / 2, T = 0.05;
  p.push(bx(-1.15, LX + 1.05, -hy - 0.3, hy + 0.3, -0.16, 0, PALT.floor2, { mat: "concrete" }));
  p.push(bx(0, LX, -hy, hy, 0, 0.006, PALT.floor, { mat: "satin" }));
  // the frame of the working section, with glass down both sides
  for (const x of [0, LX - T]) for (const y of [-hy, hy - T]) p.push(bx(x, x + T, y, y + T, 0, LZ, PALT.steel, { mat: "steel" }));
  for (const y of [-hy, hy - T]) p.push(bx(0, LX, y, y + T, LZ, LZ + T, PALT.steel, { mat: "steel" }));
  for (const x of [0, LX - T]) p.push(bx(x, x + T, -hy, hy, LZ, LZ + T, PALT.steel, { mat: "steel" }));
  for (const y of [-hy + 0.02, hy - 0.02]) p.push(bx(T, LX - T, y - 0.004, y + 0.004, 0.006, LZ, PALT.glass, { opacity: 0.055, mat: "glass" }));
  // the mouth: a flare that gathers the air, and a honeycomb that straightens it
  const fl = 0.28, x0 = -0.5, q = (x, y, z) => ST([x, y, z]);
  p.push(tris([[q(0, -hy, 0), q(x0, -hy - fl, 0), q(x0, -hy - fl, LZ + fl)], [q(0, -hy, 0), q(x0, -hy - fl, LZ + fl), q(0, -hy, LZ)], [q(0, hy, 0), q(x0, hy + fl, LZ + fl), q(x0, hy + fl, 0)], [q(0, hy, 0), q(0, hy, LZ), q(x0, hy + fl, LZ + fl)], [q(0, -hy, LZ), q(x0, -hy - fl, LZ + fl), q(x0, hy + fl, LZ + fl)], [q(0, -hy, LZ), q(x0, hy + fl, LZ + fl), q(0, hy, LZ)]], PALT.steel, { mat: "steel" }));
  for (let y = -hy + 0.2; y < hy - 0.05; y += 0.2) p.push(bx(-0.05, 0, y - 0.006, y + 0.006, 0, LZ, PALT.net, { mat: "matte", opacity: 0.3 }));
  for (let z = 0.2; z < LZ - 0.05; z += 0.2) p.push(bx(-0.05, 0, -hy, hy, z - 0.006, z + 0.006, PALT.net, { mat: "matte", opacity: 0.3 }));
  // the catch net: mesh 300 mm. It stops cows. It does not stop hats.
  for (let y = -hy + 0.3; y < hy - 0.05; y += 0.3) p.push(bx(NET, NET + 0.012, y - 0.006, y + 0.006, 0, LZ, PALT.net, { mat: "matte" }));
  for (let z = 0.3; z < LZ - 0.05; z += 0.3) p.push(bx(NET, NET + 0.012, -hy, hy, z - 0.006, z + 0.006, PALT.net, { mat: "matte" }));
  // the far side: a platform and a control desk, where Gertie stands when something else is in the tunnel
  p.push(bx(3.7, 6.7, -hy - 2.0, -hy - 0.3, -0.16, 0.1, PALT.floor2, { mat: "concrete" }));
  p.push(bx(5.5, 6.3, -hy - 1.05, -hy - 0.6, 0.1, 0.92, PALT.steel, { mat: "steel", bevel: 0.3 }), bx(5.53, 6.27, -hy - 1.02, -hy - 0.63, 0.92, 0.96, PALT.dark, { mat: "satin" }));
  { const c = ST([5.75, -hy - 0.82, 0.96]); p.push(cyl(c[0], c[1], 0.07 * U, c[2], c[2] + 0.05 * U, "#d3202a", 16, { mat: "gloss" })); const d = ST([6.07, -hy - 0.82, 0.96]); p.push(cyl(d[0], d[1], 0.018 * U, d[2], d[2] + 0.2 * U, PALT.pipe, 8, { mat: "metal" }), sphere([d[0], d[1], d[2] + 0.22 * U], 0.04 * U, "#17181b", { lat: 6, lon: 10 })); }
  // the fan housing
  const c = ST([LX + 0.55, 0, 1.5]), ro = 1.5 * U, ri = 1.38 * U;
  p.push(lathe([[ri, -0.42 * U], [ro, -0.42 * U], [ro, 0.42 * U], [ri, 0.42 * U], [ri, -0.42 * U]], PALT.steel, { c, axis: "x", seg: 40, mat: "steel", closed: true }));
  p.push(bx(LX + 0.2, LX + 0.9, -0.5, 0.5, 0, 0.1, PALT.dark, { mat: "matte" }));
  return p;
}
function fanParts() { // about its own middle, facing along x
  const p = [lathe([[0, -0.3 * U], [0.2 * U, -0.22 * U], [0.24 * U, 0.1 * U], [0.24 * U, 0.3 * U], [0, 0.3 * U]], PALT.dark, { axis: "x", seg: 20, mat: "satin" })];
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r0 = 0.22 * U, r1 = 1.32 * U, w0 = 0.2 * U, w1 = 0.34 * U, t = 0.16 * U; const P = (r, w, x) => [x, ca * r - sa * w, sa * r + ca * w]; p.push(tris([[P(r0, -w0, -t), P(r1, -w1, -t * 0.4), P(r1, w1, t * 0.4)], [P(r0, -w0, -t), P(r1, w1, t * 0.4), P(r0, w0, t)]], PALT.fan, { mat: "metal" })); }
  return p;
}
function tableParts() { // the turntable she stands on: about its own middle
  const R = 1.55 * U, p = [cyl(0, 0, R, 0.006 * U, 0.02 * U, PALT.table, 56, { mat: "satin" })];
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, long = k % 6 === 0, r0 = R - (long ? 0.3 : 0.16) * U, w = (long ? 0.02 : 0.012) * U, ca = Math.cos(a), sa = Math.sin(a), z = 0.0215 * U, P = (r, s) => [ca * r - sa * s, sa * r + ca * s, z]; p.push(tris([[P(r0, -w), P(R - 0.04 * U, -w), P(R - 0.04 * U, w)], [P(r0, -w), P(R - 0.04 * U, w), P(r0, w)]], PALT.tick, { mat: "matte" })); }
  const a = [-(R - 0.5 * U), 0, 0.0215 * U]; p.push(tris([[[a[0] - 0.22 * U, 0, a[2]], [a[0] + 0.1 * U, -0.09 * U, a[2]], [a[0] + 0.1 * U, 0.09 * U, a[2]]]], PALT.tick, { mat: "matte" }));   // an arrow that says which way she faces
  return p;
}
// the smoke rake: one pipe up the middle and one across at flank height, a nozzle for every thread of smoke
const NOZ = [];
for (let k = 0; k < 9; k++) NOZ.push([0.16, 0, 0.2 + k * 0.245]);
for (const y of [-1.35, -1.05, -0.78, -0.52, -0.26, 0.26, 0.52, 0.78, 1.05, 1.35]) NOZ.push([0.16, y, 0.98]);
function rakeParts() {
  const p = [cyl(ST([0.1, 0, 0])[0], 0, 0.022 * U, 0, LZ * U, PALT.pipe, 10, { mat: "metal" })];
  p.push(tube([ST([0.1, -LY / 2, 0.98]), ST([0.1, LY / 2, 0.98])], 0.02 * U, PALT.pipe, { seg: 8, mat: "metal" }));
  for (const n of NOZ) p.push(tube([ST([0.1, n[1], n[2]]), ST([0.17, n[1], n[2]])], 0.014 * U, PALT.pipe, { seg: 6, mat: "metal" }));
  return p;
}
const postParts = () => [cyl(ST([CX, 0, 0])[0], 0, 0.035 * U, 0, LZ * U, "#c9d2da", 16, { mat: "chrome" }), cyl(ST([CX, 0, 0])[0], 0, 0.12 * U, 0, 0.05 * U, PALT.steel, 20, { mat: "steel" }), cyl(ST([CX, 0, 0])[0], 0, 0.12 * U, (LZ - 0.05) * U, LZ * U, PALT.steel, 20, { mat: "steel" })];
const ringParts = () => [lathe([[0.26 * U, 0], [0.34 * U, 0], [0.34 * U, 0.05 * U], [0.31 * U, 0.075 * U], [0.27 * U, 0.075 * U], [0.26 * U, 0]], PALT.steel, { c: ST([CX, 0, 0.02]), axis: "z", seg: 32, mat: "steel", closed: true })];
