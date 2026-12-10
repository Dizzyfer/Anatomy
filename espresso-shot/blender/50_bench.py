# The bench: a slate top, a small black scale with its display on the drip grate under the group, a white espresso
# cup on it, and a steel milk jug on the bench to the left.
from _lib import *
bm = bmesh.new(); bm_box(bm, (1.4, 0.8, 0.04), (0, 0.05, -0.02)); o = put("bench", bm, mat="slate"); bevel(o, 0.004, 3)
bm = bmesh.new(); bm_box(bm, (0.105, 0.105, 0.012), (0, -0.215, 0.0655)); o = put("scale", bm, mat="black_plastic"); bevel(o, 0.003, 3)
bm = bmesh.new(); bm_box(bm, (0.05, 0.0015, 0.007), (0, -0.2675, 0.0655)); put("scale_display", bm, mat="display")
prof = [(0.0, 0.0), (0.020, 0.0), (0.021, 0.003), (0.024, 0.006), (0.031, 0.020), (0.034, 0.040), (0.0345, 0.056), (0.0335, 0.057), (0.0315, 0.055), (0.031, 0.040), (0.028, 0.022), (0.021, 0.010), (0.0, 0.009)]
bm = bmesh.new(); bm_lathe(bm, prof, (0, -0.225, 0.0715), segs=64, close=True, crease=70)
put("cup_body", bm, mat="ceramic")
tube("cup_handle", [(0.03, -0.225, 0.118), (0.047, -0.225, 0.116), (0.050, -0.225, 0.098), (0.033, -0.225, 0.088)], 0.004, mat="ceramic")
join("cup", ["cup_body", "cup_handle"])
prof = [(0.0, 0.0), (0.036, 0.0), (0.037, 0.003), (0.038, 0.060), (0.036, 0.095), (0.039, 0.105), (0.0385, 0.106), (0.0355, 0.095), (0.0365, 0.060), (0.0355, 0.0015), (0.0, 0.0015)]
bm = bmesh.new(); bm_lathe(bm, prof, (-0.30, -0.12, 0.0), segs=64, close=True, crease=70); put("jug_body", bm, mat="steel_brushed")
tube("jug_handle", [(-0.263, -0.12, 0.085), (-0.245, -0.12, 0.08), (-0.243, -0.12, 0.04), (-0.263, -0.12, 0.025)], 0.005, mat="steel_brushed")
join("jug", ["jug_body", "jug_handle"])
result = report()
