// ===================== the models: the stack, the pad, the plumes, the fireball =====================
// Stack-local metres, z up, the boosters' nozzle exits at z = 0, the tank's axis at x = y = 0, the orbiter on the +x
// side (belly to the tank), the right booster (the one with the joint) at +y. Real sizes: tank 46.9 m long and 8.4 m
// across, boosters 45.5 m long and 3.71 m across, orbiter 37.24 m long with a 23.79 m span, the stack about 56 m tall.
// The field joints' heights are approximate, the pad simplified, and the tower stands to one side so you can see the
// joint (on the real pad it stands by the orbiter).
const DIM = {
  tank: { r: 4.2, bottom: 9.2, top: 56.1 }, srb: { r: 1.855, len: 45.5, y: 6.66, joints: [13, 20.6, 28.2], aft: 13 },
  orb: { x: 7.4, r: 2.7, z0: 4.5, z1: 41.8, span: 23.79 }, seat: [0, 0, 56.1], pad: { top: 0, base: -7.6 },
};
function coreParts(E, theme) {
  const T = DIM.tank, O = DIM.orb, white = "#eeede8", black = "#1d1d20", grey = "#8d8f94", foam = theme === "light" ? "#c8702f" : "#c06a2c";
  const p = [];
  p.push(E.lathe([[0, T.bottom], [2.6, T.bottom + 0.3], [3.8, T.bottom + 1], [T.r, T.bottom + 1.8], [T.r, 44], [3.9, 47], [3.2, 50], [2.2, 53], [1.0, 55.2], [0.15, 56.0], [0, T.top]], foam, { seg: 40 }));
  p.push(E.lathe([[T.r + 0.04, 30.2], [T.r + 0.04, 33.4]], "#a95c26", { seg: 40 }));
  // the orbiter: a round-ish fuselage, a black belly strip, delta wings, the fin, three main engine bells
  p.push(E.lathe([[0, O.z0], [2.3, O.z0], [O.r, 6], [O.r, 33], [2.5, 36], [2.0, 39], [1.2, 41], [0, O.z1]], white, { c: [O.x, 0, 0], seg: 28 }));
  p.push(E.box(O.x - O.r - 0.05, O.x - O.r + 0.35, -2.1, 2.1, 6, 39.5, black));
  for (const s of [1, -1]) p.push(E.prism([[2.4 * s, 25], [11.9 * s, 8.2], [11.9 * s, 5.6], [2.4 * s, 5.4]], "x", O.x - 2.4, O.x - 1.8, "#dcdcd6"));
  p.push(E.prism([[O.x + 2.4, 11], [O.x + 9.2, 4.8], [O.x + 9.2, 3.5], [O.x + 2.4, 5]], "y", -0.3, 0.3, white));
  for (const [x, y] of [[O.x + 1.2, 0], [O.x - 0.6, 1.3], [O.x - 0.6, -1.3]]) p.push(E.lathe([[0.45, O.z0], [1.15, 1.7]], grey, { c: [x, y, 0], seg: 16 }));
  // the struts that hold the boosters on
  for (const s of [1, -1]) for (const z of [11, 41]) p.push(E.tube([[0, s * (T.r - 0.2), z], [0, s * (DIM.srb.y - DIM.srb.r + 0.1), z]], 0.25, grey));
  return p;
}
// side 1 is the right booster (+y), -1 the left
function srbParts(E, side, theme) {
  const S = DIM.srb, y = side * S.y, white = theme === "light" ? "#f2f1ec" : "#e9e8e2", p = [];
  p.push(E.lathe([[1.9, 0], [1.25, 2.6], [1.0, 3.4]], "#3d3e42", { c: [0, y, 0], seg: 24 }));
  p.push(E.lathe([[2.6, 2.4], [2.6, 3.2], [S.r, 5.6]], white, { c: [0, y, 0], seg: 28 }));
  p.push(E.cyl(0, y, S.r, 5.6, 40.6, white, 28));
  p.push(E.lathe([[S.r, 40.6], [1.6, 42.4], [1.0, 44.2], [0.2, 45.3], [0, S.len]], white, { c: [0, y, 0], seg: 28 }));
  for (const z of S.joints) p.push(Object.assign(E.cyl(0, y, S.r + 0.05, z - 0.18, z + 0.18, "#b9b6ab", 28), { joint: z }));
  return p;
}
function padParts(E, theme) {
  const lt = theme === "light", p = [], rust = lt ? "#a24a2e" : "#8a3e28";
  p.push(E.box(-26, 26, -22, 22, DIM.pad.base, DIM.pad.top, lt ? "#9b9a95" : "#55565a"));
  p.push(E.box(-130, 130, -130, 130, DIM.pad.base - 0.6, DIM.pad.base, lt ? "#c9c3ad" : "#3b3a35"));
  p.push(E.box(-170, 170, 120, 170, DIM.pad.base - 1.4, DIM.pad.base - 0.9, lt ? "#4f86b8" : "#163552"));
  p.push(E.box(-170, 170, -170, 120, DIM.pad.base - 1.2, DIM.pad.base - 0.65, lt ? "#d9cfae" : "#4a4538"));
  // the service tower: four corner posts, a floor every 6 m, cross braces, a lightning mast
  const x0 = -5, x1 = 5, y0 = -26, y1 = -16, top = 75;
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) p.push(E.box(x - 0.4, x + 0.4, y - 0.4, y + 0.4, 0, top, rust));
  for (let z = 6; z <= top; z += 6) { p.push(E.box(x0, x1, y0 - 0.3, y0 + 0.3, z - 0.3, z + 0.3, rust)); p.push(E.box(x0, x1, y1 - 0.3, y1 + 0.3, z - 0.3, z + 0.3, rust)); p.push(E.box(x0 - 0.3, x0 + 0.3, y0, y1, z - 0.3, z + 0.3, rust)); p.push(E.box(x1 - 0.3, x1 + 0.3, y0, y1, z - 0.3, z + 0.3, rust)); }
  for (let z = 0; z < top; z += 12) { p.push(E.tube([[x0, y1, z], [x1, y1, z + 6]], 0.15, rust)); p.push(E.tube([[x1, y1, z + 6], [x0, y1, z + 12]], 0.15, rust)); }
  p.push(E.cyl(0, (y0 + y1) / 2, 0.35, top, top + 24, rust, 8));
  // the access arm reaching to the tank's top
  p.push(E.box(-1, 1, y1, -4.4, 52, 54, rust));
  return p;
}
// the plumes, stack-local (below the nozzles): the boosters' long and bright, the main engines' faint and blue
function plumeParts(E, o) {
  const p = [], O = DIM.orb;
  if (o.boosters > 0) for (const s of [1, -1]) {
    const L = 26 + 40 * (o.long || 0);
    p.push(E.lathe([[1.0, 0], [3.2, -L * 0.3], [4.8, -L]], "#fff1c4", { c: [0, s * DIM.srb.y, 0], seg: 18, emit: ["#ffd27a", 0.95 * o.boosters], opacity: 0.92 }));
    p.push(E.lathe([[0.8, 0], [1.6, -L * 0.5]], "#ffffff", { c: [0, s * DIM.srb.y, 0], seg: 12, emit: ["#ffffff", 1], opacity: 0.95 }));
  }
  if (o.mains > 0) for (const [x, y] of [[O.x + 1.2, 0], [O.x - 0.6, 1.3], [O.x - 0.6, -1.3]]) p.push(E.lathe([[1.0, 1.7], [1.5, -10 - 14 * (o.long || 0)]], "#bcd3ff", { c: [x, y, 0], seg: 12, emit: ["#9ec0ff", 0.6 * o.mains], opacity: 0.45 }));
  return p;
}
// the fireball where the stack was: a flash, a ball, then a cloud of smoke and vapour, gone after 12 s (no debris)
function bangParts(E, at, age) {
  if (!(age >= 0) || age > 12) return [];
  // opaque balls (the engine draws see-through spheres as rims only): hot orange cooling to grey, shrinking away at the end
  const p = [], fade = age > 8 ? 1 - (age - 8) / 4 : 1, ball = 34 * (1 - Math.exp(-age / 0.5)) * fade, heat = Math.max(0, 1 - age / 2.5);
  const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
  const offs = [[0, 0, 0], [14, 6, 8], [-12, 9, 4], [6, -13, 12], [-8, -8, -6], [10, 12, -10], [-15, -2, 16]];
  offs.forEach((o, i) => {
    const r = ball * (0.55 + 0.1 * (i % 3)), k = ball / 34 / Math.max(0.05, fade), c = [at[0] + o[0] * k * 1.4, at[1] + o[1] * k * 1.4, at[2] + o[2] * k * 1.4 + age * 2.5];
    if (r > 0.05) p.push(E.sphere(c, r, mix("#ffb25a", i % 2 ? "#8d8a86" : "#a9a6a1", Math.min(1, age / 3)), { emit: ["#ff9a3a", 0.6 * heat], lat: 10, lon: 16 }));
  });
  return p;
}
