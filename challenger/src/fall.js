// ===================== Gertie's way down =====================
// Supercow. The one made-up joke: she rides the external tank's nose, and when it goes she kicks off, falls with her own
// drag (680 kg, 2.0 m2 of drag area, as Fig 37 has her) through the real atmosphere (atmos() from flight.js), and opens
// her canopy at 3 km. Unlike the little Fig 37 canopy, this one is sized for a 680 kg cow to land at about 6.6 m/s: 20 m
// across with a drag coefficient of 0.8 (2 m g / (rho v^2 Cd) for the area). Her hat goes in the bang, as always.
// The canopy's look (her face, in squares) is Fig 37's, copied from the coal mine figure.
const FALL = { mass: 680, cda: 2.0, chute: { D: 20, CD: 0.8, at: 3000, open: 2.0 }, g: 9.81 };
function makeFall(o) {
  const g = { t: 0, pos: (o.from || [0, 0, 0]).slice(), v: (o.v0 || [0, 0, 0]).slice(), canopy: false, open: 0, landed: false, vLand: null, hatOff: true, spin: 0 };
  if (o.kick) g.v[2] += o.kick;
  const area = Math.PI * Math.pow(FALL.chute.D / 2, 2) * FALL.chute.CD;
  g.step = (dt) => {
    if (g.landed) return g;
    g.t += dt;
    if (!g.canopy && g.pos[2] <= FALL.chute.at && g.v[2] < 0) g.canopy = true;
    if (g.canopy) g.open = Math.min(1, g.open + dt / FALL.chute.open);
    const rho = atmos(g.pos[2]).rho, sp = Math.hypot(g.v[0], g.v[1], g.v[2]);
    const cda = FALL.cda + area * g.open * g.open, k = (0.5 * rho * cda * sp) / FALL.mass;
    // drag, then gravity; the drag term is taken implicitly so a fast canopy opening stays stable
    for (let i = 0; i < 3; i++) g.v[i] = g.v[i] / (1 + k * dt);
    g.v[2] -= FALL.g * dt;
    for (let i = 0; i < 3; i++) g.pos[i] += g.v[i] * dt;
    g.spin += dt * (g.canopy ? 0.3 : 3);
    if (g.pos[2] <= 0) { g.pos[2] = 0; g.landed = true; g.vLand = Math.hypot(g.v[0], g.v[1], g.v[2]); g.v = [0, 0, 0]; }
    return g;
  };
  return g;
}
// her canopy (Fig 37's, copied: hindenburg/ is never touched): white with Holstein patches and her face on one side, in squares
// like the rest of her. open 0 (a bundle) to 1; D0 across, opened
const G_CAN_FACE = ["BBBBBBWBBBBBB", "BBBBBWWWBBBBB", "BLLLBWWWBLLLB", "BEKEBWWWBEKEB", "BEEEBWWWBEEEB", "BBBBBWWWBBBBB", "BBBBBBWBBBBBB", "PPPPPPPPPPPPP", "PPNNPPPPPNNPP", "PPPPPPPPPPPPP", "PPPMMMMMMMPPP", "PPPPPPPPPPPPP"];
const G_CAN_COL = { B: G_COL.black, W: G_COL.white, P: G_COL.pink, E: G_COL.eye, K: "#0c0c0e", L: G_COL.lid, N: G_COL.nostril, M: G_COL.mouth };
const gHash = (a, b) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = ((h ^ (h >>> 13)) * 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function gertieCanopy(open, D0) {
  const NA = 48, NR = 16, D = D0 || FALL.chute.D, R = (D / 2) * (0.18 + 0.82 * open), Hh = (D / 2) * (1.3 - 0.42 * open), P = [], N = [], Cc = [], I = [];
  const at = (u, a) => { const ang = Math.pow(u, 0.6) * Math.PI * 0.5, sc = 1 + 0.05 * Math.cos(12 * a) * Math.sin(Math.PI * u), rr = R * Math.sin(ang) * (1 + 0.06 * Math.sin(Math.PI * u)) * sc; return [rr * Math.cos(a), rr * Math.sin(a), Hh * Math.cos(ang)]; };
  for (let i = 0; i < NR; i++) for (let g = 0; g < NA; g++) {
    const d = ((g + NA / 2) % NA) - NA / 2, col0 = d + 6, row = i - 3;
    let col = gHash(g >> 2, i >> 2) > 0.7 || gHash((g + 9) >> 3, (i + 3) >> 3) > 0.8 ? G_COL.black : G_COL.white;
    if (col0 >= 0 && col0 < 13 && row >= 0 && row < G_CAN_FACE.length) col = G_CAN_COL[G_CAN_FACE[row][col0]];
    else if (i < 2) col = G_COL.white;
    const a0 = (g / NA) * Math.PI * 2, a1 = ((g + 1) / NA) * Math.PI * 2, u0 = i / NR, u1 = (i + 1) / NR;
    const am = (a0 + a1) / 2, um2 = Math.pow((u0 + u1) / 2, 0.6) * 1.5708, nn = [Math.cos(am) * Math.sin(um2), Math.sin(am) * Math.sin(um2), Math.cos(um2)], b = P.length;
    P.push(at(u0, a0), at(u1, a0), at(u1, a1), at(u0, a1)); N.push(nn, nn, nn, nn); Cc.push(col, col, col, col); I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return { mesh: P, idx: I, norm: N, vcol: Cc, col: G_COL.white, mat: "satin", skirt: R * 1.03, h: Hh };
}
