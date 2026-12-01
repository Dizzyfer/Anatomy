const topo = require("topojson-client"), w = require("world-atlas/land-50m.json"), fs = require("fs");
const land = topo.feature(w, w.objects.land), W = 720, Hh = 360, bits = new Uint8Array(W * Hh), rings = [];
const geoms = land.type === "FeatureCollection" ? land.features.map((f) => f.geometry) : [land.geometry];
for (const g of geoms) { const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates; for (const p of polys) for (const r of p) rings.push(r); }
for (let j = 0; j < Hh; j++) { const lat = 90 - (j + 0.5) * (180 / Hh), xs = []; for (const r of rings) for (let i = 0; i < r.length - 1; i++) { const [x0, y0] = r[i], [x1, y1] = r[i + 1]; if ((y0 > lat) !== (y1 > lat)) xs.push(x0 + ((lat - y0) / (y1 - y0)) * (x1 - x0)); } xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) { const a = Math.ceil((xs[k] + 180) / (360 / W) - 0.5), b = Math.floor((xs[k + 1] + 180) / (360 / W) - 0.5); for (let i = Math.max(0, a); i <= Math.min(W - 1, b); i++) bits[j * W + i] = 1; } }
let runs = [], cur = 0, n = 0; for (let i = 0; i < bits.length; i++) { if (bits[i] === cur) n++; else { runs.push(n); cur = bits[i]; n = 1; } } runs.push(n);
const rle = runs.map((r) => r.toString(36)).join(","); let landN = 0; for (const b of bits) landN += b;
fs.writeFileSync(__dirname + "/../mask.js", "// land and sea on a half-degree grid, run-length packed: from Natural Earth's 1:50m land (public domain), by way of the world-atlas package\nconst MASK_W = " + W + ", MASK_H = " + Hh + ", MASK_RLE = \"" + rle + "\";\n");
console.log("runs", runs.length, "chars", rle.length, "land cells", (landN / bits.length * 100).toFixed(1) + "%");
// area-weighted land fraction (should be about 29%)
let aw = 0, at = 0; for (let j = 0; j < Hh; j++) { const c = Math.cos(((90 - (j + 0.5) * 0.5) * Math.PI) / 180); for (let i = 0; i < W; i++) { at += c; aw += c * bits[j * W + i]; } } console.log("land by area", (aw / at * 100).toFixed(1) + "%");
for (let j = 20; j < Hh - 40; j += 8) { let s = ""; for (let i = 0; i < W; i += 5) s += bits[j * W + i] ? "#" : "."; console.log(s); }
