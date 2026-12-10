# Two 58 mm portafilters (spouted and bottomless) locked in the group, with walnut handles pointing out to the front,
# and four baskets (shown one at a time). Basket floors sit their clearance below the screen (15, 16.5, 14, 13 mm).
from _lib import *
GX, GY, G0 = 0.0, -0.225, 0.215
def body(bm, bottomless):
    # the holder: a cup with a thick rim and two bayonet ears; bottomless is a ring
    if bottomless: prof = [(0.026, G0 - 0.036), (0.038, G0 - 0.036), (0.039, G0 - 0.030), (0.039, G0 - 0.006), (0.041, G0 - 0.004), (0.041, G0 - 0.001), (0.031, G0 - 0.001), (0.0305, G0 - 0.030), (0.026, G0 - 0.031)]
    else: prof = [(0.0, G0 - 0.040), (0.016, G0 - 0.040), (0.030, G0 - 0.038), (0.038, G0 - 0.032), (0.039, G0 - 0.006), (0.041, G0 - 0.004), (0.041, G0 - 0.001), (0.031, G0 - 0.001), (0.0305, G0 - 0.034), (0.0, G0 - 0.035)]
    bm_lathe(bm, prof, (GX, GY, 0), segs=72, close=True)
    for s in (-1, 1): bm_box(bm, (0.014, 0.010, 0.006), (GX + s * 0.044, GY, G0 - 0.005))
def handle(name):
    # the stem, a chrome collar and a turned walnut handle, out to the front and a little down
    bm = bmesh.new()
    bm_lathe(bm, [(0.0, 0.0), (0.009, 0.0), (0.008, 0.030), (0.0, 0.030)], (0, 0, 0), axis="Y", segs=32)
    bm_lathe(bm, [(0.0, 0.030), (0.0105, 0.030), (0.0105, 0.038), (0.0, 0.038)], (0, 0, 0), axis="Y", segs=32)
    o = put(name + "_stem", bm, mat="chrome")
    bm = bmesh.new()
    bm_lathe(bm, [(0.0, 0.038), (0.012, 0.038), (0.014, 0.060), (0.0145, 0.090), (0.0135, 0.115), (0.010, 0.124), (0.0, 0.126)], (0, 0, 0), axis="Y", segs=40)
    put(name + "_wood", bm, mat="walnut")
    for n in (name + "_stem", name + "_wood"):
        o = bpy.data.objects[n]; o.rotation_euler = (math.radians(180 + 8), 0, 0); o.location = (GX, GY - 0.034, G0 - 0.018)
for kind in ("spouted", "bottomless"):
    bm = bmesh.new(); body(bm, kind == "bottomless")
    put("pf_" + kind + "_body", bm, mat="chrome")
    handle("pf_" + kind)
    parts = ["pf_" + kind + "_body", "pf_" + kind + "_stem", "pf_" + kind + "_wood"]
    if kind == "spouted":
        bm = bmesh.new(); bm_cyl(bm, 0.013, 0.014, (GX, GY, G0 - 0.046), segs=40)
        for s in (-1, 1):
            bm_lathe(bm, [(0.0, 0.0), (0.0055, 0.0), (0.0045, 0.020), (0.0035, 0.022), (0.0025, 0.022), (0.0025, 0.004), (0.0, 0.004)], (0, 0, 0), axis="Z", segs=24)
        o = put("pf_spouts_tmp", bm, mat="chrome")
        # move the two spout lathes (the last two shells built at the origin) under the block, angled out
        me = o.data; bm = bmesh.new(); bm.from_mesh(me)
        verts = [v for v in bm.verts if v.co.z < 0.03 and abs(v.co.x) < 0.006 and abs(v.co.y) < 0.006]
        half = len(verts) // 2
        for i, v in enumerate(verts):
            s = -1 if i < half else 1
            p = Matrix.Translation((GX + s * 0.011, GY, G0 - 0.053)) @ Matrix.Rotation(math.radians(180 + s * 12), 4, "Y")
            v.co = p @ v.co
        bm.to_mesh(me); bm.free()
        parts.append("pf_spouts_tmp")
    join("pf_" + kind, parts)
# baskets: thin steel shells, floor at the clearance below the screen; the pressurised one has a single pinhole
for name, clear, r in (("precision18", 0.015, 0.0290), ("precision20", 0.0165, 0.0290), ("stock", 0.014, 0.0285), ("pressurised", 0.013, 0.0285)):
    fl = G0 - 0.0008 - clear
    prof = [(0.0, fl), (r - 0.004, fl), (r - 0.001, fl + 0.003), (r, G0 - 0.004), (r + 0.003, G0 - 0.002), (r + 0.003, G0 - 0.0012), (r - 0.0007, G0 - 0.0012),
            (r - 0.0007, G0 - 0.004), (r - 0.0017, fl + 0.003), (r - 0.0045, fl + 0.0007), (0.0, fl + 0.0007)]
    bm = bmesh.new(); bm_lathe(bm, prof, (GX, GY, 0), segs=64, close=True)
    put("basket_" + name, bm, mat="steel_brushed")
result = report()
