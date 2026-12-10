# The body: polished side panels, back, front, the top with its cup rail, an inner black frame, rubber feet, the
# drip tray and grate. About 310 wide, 425 deep with the group and tray, 380 high (generic E61 heat-exchanger size).
from _lib import *
X, Y0, Y1, Z0, Z1 = 0.155, -0.17, 0.21, 0.015, 0.378
def panel(name, size, c, mat, w=0.0015):
    bm = bmesh.new(); bm_box(bm, size, c); o = put(name, bm, mat=mat); bevel(o, w, 3); return o
panel("casing_left", (0.005, Y1 - Y0, Z1 - Z0), (-X + 0.0025, (Y0 + Y1) / 2, (Z0 + Z1) / 2), "steel_polished")
panel("casing_right", (0.005, Y1 - Y0, Z1 - Z0), (X - 0.0025, (Y0 + Y1) / 2, (Z0 + Z1) / 2), "steel_polished")
panel("casing_back", (2 * X - 0.01, 0.005, Z1 - Z0), (0, Y1 - 0.0025, (Z0 + Z1) / 2), "steel_brushed")
panel("casing_front", (2 * X - 0.002, 0.005, Z1 - Z0 - 0.06), (0, Y0 + 0.0025, (Z0 + 0.06 + Z1) / 2), "steel_brushed")
panel("casing_top", (2 * X, Y1 - Y0, 0.004), (0, (Y0 + Y1) / 2, Z1 + 0.002), "steel_brushed", 0.001)
# the cup tray: a rail on four posts around the top
bm = bmesh.new()
rx, ry0, ry1, rz = X - 0.012, Y0 + 0.012, Y1 - 0.012, Z1 + 0.026
for x in (-rx, rx):
    for y in (ry0, ry1): bm_cyl(bm, 0.004, 0.024, (x, y, Z1 + 0.014), segs=20)
o = put("cup_tray_posts", bm, mat="chrome")
tube("cup_tray_rail", [(-rx, ry0, rz), (rx, ry0, rz), (rx, ry1, rz), (-rx, ry1, rz), (-rx, ry0, rz)], 0.004, mat="chrome", handles="VECTOR")
bm = bmesh.new()
for i in range(13): bm_box(bm, (2 * rx - 0.02, 0.003, 0.002), (0, ry0 + 0.018 + i * (ry1 - ry0 - 0.036) / 12, Z1 + 0.006))
put("cup_tray_bars", bm, mat="chrome")
join("cup_tray", ["cup_tray_posts", "cup_tray_rail", "cup_tray_bars"])
# the inner frame: base plate, corner posts, a top ring
bm = bmesh.new(); bm_box(bm, (2 * X - 0.012, Y1 - Y0 - 0.012, 0.004), (0, (Y0 + Y1) / 2, Z0 + 0.004))
for x in (-X + 0.014, X - 0.014):
    for y in (Y0 + 0.014, Y1 - 0.014): bm_box(bm, (0.014, 0.014, Z1 - Z0 - 0.01), (x, y, (Z0 + Z1) / 2))
for y in (Y0 + 0.014, Y1 - 0.014): bm_box(bm, (2 * X - 0.03, 0.014, 0.014), (0, y, Z1 - 0.012))
for x in (-X + 0.014, X - 0.014): bm_box(bm, (0.014, Y1 - Y0 - 0.03, 0.014), (x, (Y0 + Y1) / 2, Z1 - 0.012))
o = put("frame", bm, mat="frame_black"); bevel(o, 0.001, 2)
bm = bmesh.new()
for x in (-0.125, 0.125):
    for y in (Y0 + 0.03, Y1 - 0.03): bm_cyl(bm, 0.018, 0.015, (x, y, 0.0075), segs=32, r2=0.015)
put("feet", bm, mat="rubber")
# the drip tray: an open steel tray sliding in under the front; the grate is a set of chrome bars
bm = bmesh.new(); bm_box(bm, (0.28, 0.20, 0.046), (0, -0.16, Z0 + 0.023))
top = [f for f in bm.faces if f.normal.z > 0.9]; bmesh.ops.delete(bm, geom=top, context="FACES")
o = put("drip_tray", bm, mat="steel_brushed"); s = o.modifiers.new("shell", "SOLIDIFY"); s.thickness = 0.0015; s.offset = -1; bevel(o, 0.001, 2)
bm = bmesh.new()
for i in range(15): bm_box(bm, (0.004, 0.188, 0.003), (-0.126 + i * 0.018, -0.16, Z0 + 0.044))
bm_box(bm, (0.272, 0.006, 0.004), (0, -0.257, Z0 + 0.044)); bm_box(bm, (0.272, 0.006, 0.004), (0, -0.063, Z0 + 0.044))
put("drip_grate", bm, mat="chrome")
result = report()
