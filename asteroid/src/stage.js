// ===================== the stage: a globe to aim at, and a block of ground or sea to watch it land on =====================
const KK = D.K, RG = 56, BW = 80, DEG = Math.PI / 180;
const cfg = { L: 55, v: 15300, ang: 45, stuff: 1, lat: 48, lon: 12 };
let ZOFF = 16, scene = "globe", run = null, now = 0, nowP = 0, simRate = 1, lastShot = "", shakeA = 0;
const say = (t) => { if (t !== lastShot) { lastShot = t; document.querySelector("#shot").textContent = t; } };
const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = mulberry(2013), rn = () => rnd();
const hash1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hash2 = (a, b) => hash1(a * 1.37 + b * 71.93 + 0.11);
const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy); return lerpN(lerpN(hash2(xi, yi), hash2(xi + 1, yi), u), lerpN(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), w); };
// ---- land and sea ----
const MASK_W = D.MASK_W, MASK_H = D.MASK_H, MASK_RLE = D.MASK_RLE;
const MASK = (() => { const m = new Uint8Array(MASK_W * MASK_H); let i = 0, v = 0; for (const s of MASK_RLE.split(",")) { const n = parseInt(s, 36); if (v) m.fill(1, i, i + n); i += n; v = 1 - v; } return m; })();
const isLand = (lat, lon) => { const j = clamp(Math.floor((90 - lat) * (MASK_H / 180)), 0, MASK_H - 1), i = ((Math.floor((lon + 180) * (MASK_W / 360)) % MASK_W) + MASK_W) % MASK_W; return MASK[j * MASK_W + i] === 1; };
// where you get to from (lat, lon) going d metres on bearing b (radians, clockwise from north)
const walk = (lat, lon, b, d) => { const a = d / KK.R_EARTH, f = lat * DEG, l = lon * DEG, f2 = Math.asin(clamp(Math.sin(f) * Math.cos(a) + Math.cos(f) * Math.sin(a) * Math.cos(b), -1, 1)), l2 = l + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(f), Math.cos(a) - Math.sin(f) * Math.sin(f2)); return [f2 / DEG, ((l2 / DEG + 540) % 360) - 180]; };
// how far to the nearest coast (m): the first ring of sample points on which the map changes from what is under the target
let coastAt = null;      // where that nearest coast is
const coastDist = (lat, lon) => { const here = isLand(lat, lon); for (let d = 30e3; d < 6000e3; d *= 1.18) for (let k = 0; k < 24; k++) { const q = walk(lat, lon, (k / 24) * 6.2832, d); if (isLand(q[0], q[1]) !== here) { coastAt = q; return d; } } coastAt = null; return 6000e3; };
// ---- the picture of the Earth, and the depth of the sea read off it ----
// NASA's Blue Marble has the sea floor shaded in: pale blue on the shelves, near black over the abyss. That shade is the only chart in here.
// It is pinned to a handful of typical depths (shelf seas about 100 m, mid-ocean ridges about 2,800 m, abyssal plains about 5,500 m), so trust it to a factor of two.
const LUM_DEPTH = [[0, 6500], [6, 5500], [18, 3800], [27, 2800], [39, 2000], [62, 100], [90, 40]];
const depthOfLum = (l) => { for (let i = 1; i < LUM_DEPTH.length; i++) if (l <= LUM_DEPTH[i][0]) { const a = LUM_DEPTH[i - 1], b = LUM_DEPTH[i]; return a[1] + ((b[1] - a[1]) * (l - a[0])) / (b[0] - a[0]); } return 40; };
let DEPTH = null, EPIX = null, earthOK = false, dryCanvas = null;
const earthImg = new Image(), overCv = document.createElement("canvas"); overCv.width = MASK_W; overCv.height = MASK_H; const overCx = overCv.getContext("2d"), overPix = overCx.createImageData(MASK_W, MASK_H);
earthImg.onload = () => {
  const cv = document.createElement("canvas"); cv.width = MASK_W; cv.height = MASK_H; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(earthImg, 0, 0, MASK_W, MASK_H); EPIX = cx.getImageData(0, 0, MASK_W, MASK_H).data;
  DEPTH = new Float32Array(MASK_W * MASK_H);
  for (let c = 0; c < MASK_W * MASK_H; c++) { if (MASK[c]) continue; const r = EPIX[c * 4], g = EPIX[c * 4 + 1], b = EPIX[c * 4 + 2]; DEPTH[c] = Math.min(r, g, b) > 120 ? KK.OCEAN_DEPTH : b < Math.max(r, g) ? 60 : depthOfLum(0.3 * r + 0.6 * g + 0.1 * b); }      // under sea ice there is no reading: the mean is used
  earthOK = true; globeRev++; E.globe = { img: earthImg, rev: 1, over: overCv, overRev: 0, c: [0, 0, ZOFF], glow: 1.2 }; if (!run) aimText();
};
earthImg.src = D.EARTH;
const cellOf = (lat, lon) => clamp(Math.floor((90 - lat) * (MASK_H / 180)), 0, MASK_H - 1) * MASK_W + ((((Math.floor((lon + 180) * (MASK_W / 360)) % MASK_W) + MASK_W) % MASK_W));
const seaDepth = (lat, lon) => { if (!DEPTH) return KK.OCEAN_DEPTH; let s = 0, n = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const d = DEPTH[cellOf(lat + dj * 0.5, lon + di * 0.5)]; if (d > 0) { s += d; n++; } } return n ? Math.round(s / n / 10) * 10 : 60; };
// the Earth with its seas boiled off: the same picture with the blue taken out, so the sea floor shows as rock
function dryEarth() { if (dryCanvas || !earthOK) return dryCanvas; const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 512; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(earthImg, 0, 0, 1024, 512); const im = cx.getImageData(0, 0, 1024, 512), d = im.data; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if (b > Math.max(r, g) * 1.15 && Math.min(r, g, b) < 120) { const l = 0.3 * r + 0.6 * g + 0.1 * b; d[i] = 58 + l * 1.5; d[i + 1] = 44 + l * 1.2; d[i + 2] = 34 + l * 0.9; } else { d[i] = r * 0.62 + 30; d[i + 1] = g * 0.5 + 22; d[i + 2] = b * 0.45 + 16; } } cx.putImageData(im, 0, 0); dryCanvas = cv; return cv; }
const placeName = (lat, lon, land) => {
  const B = (a0, a1, o0, o1) => lat >= a0 && lat <= a1 && lon >= o0 && lon <= o1;
  if (land) {
    if (lat < -60) return "Antarctica";
    if (lat > 59 && lon > -55 - (lat - 60) * 0.75 && lon < (lat > 70 ? -11 : -25)) return "Greenland";
    if (B(-56, 13, -82, -34)) return "South America";
    if (B(7, 84, -170, -52)) return "North America";
    if (B(-36, 38, -19, 52) && !(lat > 30 && lon > 35)) return "Africa";
    if (B(-48, -9, 110, 180)) return "Australia or its neighbours";
    if (B(35, 72, -12, 45) && !(lat < 42 && lon > 26)) return "Europe";
    if (B(-11, 82, 25, 180) || lon < -168) return "Asia";
    return "an island";
  }
  if (lat > 66) return "the Arctic Ocean";
  if (lat < -58) return "the Southern Ocean";
  if (B(30, 46, -6, 36) && !(lat > 40.5 && lon > 27)) return "the Mediterranean";
  if (B(8, 31, -98, -60)) return "the Caribbean or the Gulf of Mexico";
  if (lon > -70 && lon < 20) return lat > 0 ? "the North Atlantic" : "the South Atlantic";
  if (lon >= 20 && lon < 147 && lat < 30 && (lon < 100 || lat < -8)) return "the Indian Ocean";
  if (lon >= 20 && lon < 100) return "an inland sea";
  return lat > 0 ? "the North Pacific" : "the South Pacific";
};
const fmtLL = (lat, lon) => Math.abs(lat).toFixed(0) + "°" + (lat >= 0 ? "N" : "S") + " " + Math.abs(lon).toFixed(0) + "°" + (lon >= 0 ? "E" : "W");
// ---- the globe's own geometry. North is up the stage's z; y is turned over so that east comes out on the right ----
const g2x = (lat, lon, r) => { const c = Math.cos(lat * DEG); return [r * c * Math.cos(lon * DEG), -r * c * Math.sin(lon * DEG), r * Math.sin(lat * DEG)]; };
const x2g = (p) => { const r = Math.hypot(p[0], p[1], p[2]); return [Math.asin(clamp(p[2] / r, -1, 1)) / DEG, Math.atan2(-p[1], p[0]) / DEG]; };
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], vlen = (a) => Math.hypot(a[0], a[1], a[2]), vnorm = (a) => vmul(a, 1 / (vlen(a) || 1));
// the frame at a place on the globe: up, east, north (unit vectors on the stage)
const frameAt = (lat, lon) => { const up = vnorm(g2x(lat, lon, 1)), e = vnorm(vsub(g2x(lat, lon + 0.5, 1), g2x(lat, lon - 0.5, 1))), n = vcross(e, up); return { up, e, n: vdot(n, [0, 0, 1]) >= 0 ? n : vmul(n, -1) }; };
// a point at ground distance a (radians) on bearing b round a centre frame f
const around = (f, a, b, r) => { const h = vadd(vmul(f.n, Math.cos(b)), vmul(f.e, Math.sin(b))); return vmul(vadd(vmul(f.up, Math.cos(a)), vmul(h, Math.sin(a))), r); };
// where a tap on the stage meets the globe, as [lat, lon], or null
function pickGlobe(ev) {
  const r = stage.getBoundingClientRect(), sx = ((ev.clientX - r.left) / r.width) * D.W, sy = ((ev.clientY - r.top) / r.height) * D.H, c = E.cam(), X = (sx - c.ox) / c.k, Y = -(sy - c.oy) / c.k;
  const p0 = vsub(vadd(vmul(c.r, X), vmul(c.u, Y)), [0, 0, ZOFF]), b = vdot(p0, c.t), q = vdot(p0, p0) - RG * RG, disc = b * b - q; if (disc < 0) return null;
  return x2g(vadd(p0, vmul(c.t, -b + Math.sqrt(disc))));
}
// ---- sizes and speeds as people say them ----
const fmtLen = (m) => (m < 1 ? (m * 100).toFixed(0) + " cm" : m < 10 ? m.toFixed(1) + " m" : m < 1000 ? Math.round(m) + " m" : m < 1e4 ? (m / 1000).toFixed(1) + " km" : Math.round(m / 1000).toLocaleString("en-AU") + " km");
const fmtDist = (m) => (m < 950 ? Math.round(m / 10) * 10 + " m" : m < 9500 ? (m / 1000).toFixed(1) + " km" : m < 95e3 ? Math.round(m / 1000) + " km" : (Math.round(m / 1e4) * 10).toLocaleString("en-AU") + " km");
const fmtH = (m) => (m < 0.1 ? "under 10 cm" : m < 1 ? Math.round(m * 100) + " cm" : m < 10 ? m.toFixed(1) + " m" : m < 1000 ? Math.round(m) + " m" : fmtDist(m));
const fmtV = (v) => (v < 1e6 ? (v / 1000).toFixed(v < 1e5 ? 1 : 0) + " km/s" : v < 0.1 * KK.C_LIGHT ? Math.round(v / 1000).toLocaleString("en-AU") + " km/s" : (v / KK.C_LIGHT).toFixed(2) + " c");
const fmtE = (j) => { const mt = j / KK.MT; if (mt < 1e-3) return (mt * 1e6).toFixed(mt < 1e-5 ? 1 : 0) + " tonnes of TNT"; if (mt < 1) return Math.round(mt * 1000) + " kilotons"; if (mt < 1000) return mt.toFixed(mt < 10 ? 1 : 0) + " megatons"; if (mt < 1e6) return (mt / 1000).toFixed(mt < 1e4 ? 1 : 0) + " thousand megatons"; if (mt < 1e9) return (mt / 1e6).toFixed(mt < 1e7 ? 1 : 0) + " million megatons"; if (mt < 1e12) return (mt / 1e9).toFixed(mt < 1e10 ? 1 : 0) + " billion megatons"; const e = Math.floor(Math.log10(mt)); return (mt / Math.pow(10, e)).toFixed(1) + " × 10^" + e + " megatons"; };
const fmtEvery = (y) => (y < 1 / 52 ? "several times a week" : y < 0.2 ? "about every " + Math.max(1, Math.round(y * 52)) + " weeks" : y < 1.5 ? "about once a year" : y < 1000 ? "about every " + (y < 20 ? Math.round(y) : Math.round(y / 10) * 10) + " years" : y < 1e6 ? "about every " + Math.round(y / 1000).toLocaleString("en-AU") + " thousand years" : y < 4.5e9 ? "about every " + (y / 1e6).toFixed(y < 1e7 ? 1 : 0) + " million years" : "less often than the Earth is old");
const sizeLike = (m) => (m < 2 ? "a boulder" : m < 8 ? "a car" : m < 30 ? "a house" : m < 120 ? "an office block" : m < 600 ? "a stadium" : m < 3000 ? "a small town" : m < 2e4 ? "a mountain" : m < 1.5e5 ? "a city and everything round it" : m < 1.2e6 ? "a country" : m < 4e6 ? "the Moon, near enough" : m < 9e6 ? "Mars, near enough" : "another Earth");

