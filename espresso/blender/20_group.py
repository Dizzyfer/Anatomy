# The E61 group: the brew chamber and its bayonet ring, the mushroom head, the neck into the front panel, the lever
# (pivot at the top; local +X is the arm, rotate about local Y), and four shower screens (shown one at a time).
from _lib import *
GX, GY, G0 = 0.0, -0.225, 0.215   # the group's axis and the face the portafilter seals against
prof = [(0.0, 0.0), (0.031, 0.0), (0.031, 0.004), (0.040, 0.004), (0.041, 0.009), (0.041, 0.026), (0.036, 0.030), (0.033, 0.036),
        (0.033, 0.066), (0.036, 0.070), (0.046, 0.074), (0.047, 0.082), (0.044, 0.088), (0.030, 0.092), (0.022, 0.100), (0.020, 0.110),
        (0.016, 0.116), (0.0, 0.118)]
bm = bmesh.new(); bm_lathe(bm, [(r, G0 + h) for r, h in prof], (GX, GY, 0), segs=72)
bm_cyl(bm, 0.026, 0.05, (GX, GY + 0.03, G0 + 0.05), axis="Y", segs=48)          # the neck
bm_cyl(bm, 0.011, 0.03, (GX, GY, G0 + 0.112), axis="Y", segs=32)               # the cam housing
bm_cyl(bm, 0.006, 0.012, (GX + 0.03, GY - 0.022, G0 + 0.03), axis="Y", segs=24)  # the relief valve outlet stub
put("group_e61", bm, mat="chrome")
# the lever: hub, arm, black ball
bm = bmesh.new(); bm_cyl(bm, 0.009, 0.026, (0, 0, 0), axis="Y", segs=32)
bm_lathe(bm, [(0.0, 0.0), (0.0045, 0.0), (0.0040, 0.07), (0.0, 0.07)], (0.004, 0, 0), axis="X", segs=24)
lv = put("group_lever", bm, mat="chrome")
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=0.013, matrix=Matrix.Translation((0.085, 0, 0)))
for f in bm.faces: f.smooth = True
put("group_lever_ball", bm, mat="black_plastic")
join("group_lever", ["group_lever", "group_lever_ball"])
lv = bpy.data.objects["group_lever"]; lv.location = (GX, GY, G0 + 0.112); lv.rotation_euler = (0, math.radians(25), 0)
# the shower screens, a hair inside the group face
def disc(name, mat, t=0.0012, bump=True, warp=0.0):
    bm = bmesh.new(); bm_cyl(bm, 0.0295, t, (0, 0, 0), segs=64)
    if bump: bm_cyl(bm, 0.005, 0.003, (0, 0, -0.0015), segs=24)
    if warp:
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges], cuts=3, use_grid_fill=True)
        for v in bm.verts: v.co.z -= warp * max(0.0, v.co.x / 0.0295) ** 2
    o = put(name, bm, loc=(GX, GY, G0 - 0.0008 - t / 2), mat=mat); return o
disc("screen_stock", "chrome"); disc("screen_precision", "steel_brushed", t=0.0008, bump=False)
disc("screen_scaled", "scale_crust"); disc("screen_bent", "chrome", warp=0.0035)
result = report()
