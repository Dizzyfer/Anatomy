// Australia and Africa as simplified outlines (degrees), from Natural Earth via world-atlas (countries-50m)
const topo = require('world-atlas/countries-50m.json'), tj = require('topojson-client'), fs = require('fs');
const geoms = topo.objects.countries.geometries;
const AFRICA = ['Algeria','Angola','Benin','Botswana','Burkina Faso','Burundi','Cameroon','Central African Rep.','Chad','Congo','Dem. Rep. Congo','Djibouti','Egypt','Eq. Guinea','Eritrea','eSwatini','Ethiopia','Gabon','Gambia','Ghana','Guinea','Guinea-Bissau',"Côte d'Ivoire",'Kenya','Lesotho','Liberia','Libya','Madagascar','Malawi','Mali','Mauritania','Morocco','Mozambique','Namibia','Niger','Nigeria','Rwanda','S. Sudan','Senegal','Sierra Leone','Somalia','Somaliland','South Africa','Sudan','Tanzania','Togo','Tunisia','Uganda','W. Sahara','Zambia','Zimbabwe'];
const names = geoms.map((g) => g.properties.name);
console.log('missing from atlas:', AFRICA.filter((n) => !names.includes(n)));
const area = (r) => { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return Math.abs(a / 2); };
function dp(pts, eps) { // Douglas-Peucker on an open run
  if (pts.length < 3) return pts; let dm = 0, im = 0; const a = pts[0], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / l; if (d > dm) { dm = d; im = i; } }
  if (dm <= eps) return [a, b]; return dp(pts.slice(0, im + 1), eps).slice(0, -1).concat(dp(pts.slice(im), eps));
}
function simp(ring, eps) { const r = ring.slice(0, -1), n = r.length; let far = 0, fd = 0; for (let i = 0; i < n; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > fd) { fd = d; far = i; } } const A = dp(r.slice(0, far + 1), eps), B = dp(r.slice(far).concat([r[0]]), eps); return A.slice(0, -1).concat(B.slice(0, -1)); }
function rings(mp, minArea, eps) { const out = []; for (const poly of mp.coordinates) { const r = poly[0]; if (area(r) < minArea) continue; out.push(simp(r, eps).map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)])); } return out.sort((a, b) => b.length - a.length); }
const af = tj.merge(topo, geoms.filter((g) => AFRICA.includes(g.properties.name)));
const au = tj.feature(topo, geoms.find((g) => g.properties.name === 'Australia')).geometry;
const AF = rings(af, 8, 0.28), AU = rings(au, 3, 0.16);
console.log('Africa rings', AF.map((r) => r.length), 'Australia rings', AU.map((r) => r.length));
const bb = (rs) => { let a = [1e9, 1e9, -1e9, -1e9]; for (const r of rs) for (const p of r) { a[0] = Math.min(a[0], p[0]); a[1] = Math.min(a[1], p[1]); a[2] = Math.max(a[2], p[0]); a[3] = Math.max(a[3], p[1]); } return a; };
console.log('bbox AF', bb(AF), 'AU', bb(AU));
fs.writeFileSync(__dirname + '/../gertie/patches.js', '// Outlines of Africa (with Madagascar) and Australia (with Tasmania), in degrees [lon, lat]: Natural Earth 1:50m, simplified\nconst D_AFRICA = ' + JSON.stringify(AF) + ';\nconst D_AUSTRALIA = ' + JSON.stringify(AU) + ';\n');
// a picture to check them by eye
let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="450" viewBox="0 0 900 450"><rect width="900" height="450" fill="#fff"/>';
const draw = (rs, ox, oy, k, c) => { for (const r of rs) svg += '<path d="M' + r.map((p) => (ox + p[0] * k * c).toFixed(1) + ' ' + (oy - p[1] * k).toFixed(1)).join('L') + 'Z" fill="#111"/>'; };
draw(AF, 120, 225, 5.2, 1); draw(AU, -560, 60, 8.5, Math.cos(27 * Math.PI / 180)); svg += '</svg>'; fs.writeFileSync(__dirname + '/patches.svg', svg);
