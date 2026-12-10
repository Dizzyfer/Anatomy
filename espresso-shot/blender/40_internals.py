# Inside the box (seen with the casing cut away): a horizontal copper boiler with its heating element, the heat
# exchanger tube through it, the thermosiphon loop to the group, the two pumps (shown one at a time), the
# over-pressure valve, the pressure switch, the safety valve and vacuum breaker, the water tank and its water, the
# boiler sight glass, the two gauges (needles pivot at the dial centre, rotate about local Y), the wands and the knob.
# Flow paths are thin tubes the page lights up.
from _lib import *
BY0, BY1, BZ, BR = -0.04, 0.13, 0.245, 0.065
# the boiler: a copper drum along Y with domed ends
cap = [(BR * math.cos(a), 0.018 * math.sin(a)) for a in [i * math.pi / 2 / 8 for i in range(9)]]
prof = [(r, BY0 - h) for r, h in cap[::-1]] + [(r, BY1 + h) for r, h in cap]
bm = bmesh.new(); bm_lathe(bm, prof, (0, 0, BZ), axis="Y", segs=64, crease=60)
for y in (BY0 + 0.02, BY1 - 0.02): bm_lathe(bm, [(BR, y - 0.004), (BR + 0.002, y - 0.003), (BR + 0.002, y + 0.003), (BR, y + 0.004)], (0, 0, BZ), axis="Y", segs=64)
put("boiler", bm, mat="copper")
tube("boiler_element", [(0.02, BY1 + 0.012, BZ - 0.035), (0.02, BY0 + 0.03, BZ - 0.040), (0.0, BY0 + 0.012, BZ - 0.042), (-0.02, BY0 + 0.03, BZ - 0.040), (-0.02, BY1 + 0.012, BZ - 0.035)], 0.004, mat="element")
bm = bmesh.new(); bm_cyl(bm, 0.020, BY1 - BY0 + 0.01, (0, (BY0 + BY1) / 2, BZ + 0.03), axis="Y", segs=40)
put("hx_tube", bm, mat="copper_dark")
GY, G0 = -0.225, 0.215
tube("thermosiphon_out", [(0, BY0 - 0.012, BZ + 0.045), (0, -0.10, BZ + 0.062), (0, -0.175, BZ + 0.058), (0, GY + 0.012, G0 + 0.085)], 0.004, mat="copper")
tube("thermosiphon_in", [(0, GY + 0.015, G0 + 0.022), (0, -0.175, G0 + 0.030), (0, -0.10, BZ + 0.0), (0, BY0 - 0.012, BZ + 0.018)], 0.004, mat="copper")
# the vibration pump: a black coil body with brass ends, lying along X; the rotary pump: a motor with a brass head
bm = bmesh.new(); bm_cyl(bm, 0.021, 0.055, (-0.085, 0.05, 0.07), axis="X", segs=40)
put("pv_coil", bm, mat="black_plastic")
bm = bmesh.new(); bm_cyl(bm, 0.008, 0.035, (-0.1305, 0.05, 0.07), axis="X", segs=24); bm_cyl(bm, 0.009, 0.02, (-0.048, 0.05, 0.07), axis="X", segs=24)
put("pv_brass", bm, mat="brass")
bm = bmesh.new(); bm_box(bm, (0.05, 0.05, 0.004), (-0.085, 0.05, 0.044)); put("pv_bracket", bm, mat="frame_black")
join("pump_vibe", ["pv_coil", "pv_brass", "pv_bracket"])
bm = bmesh.new(); bm_cyl(bm, 0.04, 0.10, (0.065, 0.065, 0.065), axis="Y", segs=48)
for i in range(10): bm_cyl(bm, 0.0415, 0.003, (0.065, 0.025 + i * 0.009, 0.065), axis="Y", segs=48)
put("pr_motor", bm, mat="black_anod")
bm = bmesh.new(); bm_cyl(bm, 0.026, 0.03, (0.065, 0.0, 0.065), axis="Y", segs=40); bm_cyl(bm, 0.008, 0.018, (0.065, -0.012, 0.094), segs=20)
put("pr_head", bm, mat="brass")
join("pump_rotary", ["pr_motor", "pr_head"])
# the over-pressure valve: a brass body, adjusting cap and lock nut
bm = bmesh.new(); bm_cyl(bm, 0.009, 0.024, (-0.03, 0.0, 0.07), segs=6); bm_cyl(bm, 0.006, 0.03, (-0.03, 0.0, 0.095), segs=24); bm_cyl(bm, 0.008, 0.006, (-0.03, 0.0, 0.112), segs=6)
put("opv", bm, mat="brass")
# the pressure switch: a grey box with a black cap and an adjusting screw, on a brass stalk from the boiler top
bm = bmesh.new(); bm_box(bm, (0.032, 0.05, 0.038), (0.112, 0.03, 0.31)); put("ps_box", bm, mat="grey_plastic")
bm = bmesh.new(); bm_cyl(bm, 0.012, 0.006, (0.112, 0.03, 0.332), segs=32); put("ps_cap", bm, mat="black_plastic")
tube("ps_stalk", [(0.03, 0.06, BZ + BR - 0.002), (0.06, 0.05, BZ + BR + 0.012), (0.095, 0.03, 0.30)], 0.003, mat="brass")
join("pstat", ["ps_box", "ps_cap", "ps_stalk"])
bm = bmesh.new(); bm_cyl(bm, 0.008, 0.022, (0.025, 0.10, BZ + BR + 0.008), segs=6); bm_cyl(bm, 0.006, 0.016, (0.025, 0.10, BZ + BR + 0.026), segs=24); bm_cyl(bm, 0.0035, 0.01, (0.025, 0.112, BZ + BR + 0.026), axis="Y", segs=16)
put("safety_valve", bm, mat="brass")
bm = bmesh.new(); bm_cyl(bm, 0.0065, 0.018, (-0.025, 0.10, BZ + BR + 0.006), segs=6); bm_cyl(bm, 0.004, 0.01, (-0.025, 0.10, BZ + BR + 0.019), segs=20)
put("vacuum_breaker", bm, mat="brass")
# the tank: clear plastic at the back, the water inside (its origin on the floor of the tank, scale Z for level)
bm = bmesh.new(); bm_box(bm, (0.26, 0.058, 0.25), (0, 0.175, 0.175))
o = put("tank", bm, mat="plastic_clear"); s = o.modifiers.new("shell", "SOLIDIFY"); s.thickness = 0.002; s.offset = -1; bevel(o, 0.003, 3)
bm = bmesh.new(); bm_box(bm, (0.254, 0.052, 1.0), (0, 0, 0.5)); o = put("tank_water", bm, loc=(0, 0.175, 0.052), mat="water"); o.scale = (1, 1, 0.18)
# the sight glass: a glass tube with chrome ends, on the front panel at the left
bm = bmesh.new(); bm_cyl(bm, 0.0045, 0.06, (-0.12, -0.177, 0.245), segs=24); put("sg_glass", bm, mat="glass")
bm = bmesh.new()
for z in (0.212, 0.278): bm_cyl(bm, 0.0065, 0.008, (-0.12, -0.177, z), segs=24)
put("sg_ends", bm, mat="chrome"); join("sight_glass", ["sg_glass", "sg_ends"])
# gauges: a chrome bezel, a printed dial, a glass front; the needles are separate, origin at the dial centre
def dial(name, top, red_from):
    import numpy as np
    W = 512; img = bpy.data.images.get(name) or bpy.data.images.new(name, W, W, alpha=False)
    yy, xx = np.mgrid[0:W, 0:W]; cx = (W - 1) / 2; r = np.hypot(xx - cx, yy - cx) / cx; th = np.degrees(np.arctan2(yy - cx, xx - cx))
    px = np.ones((W, W, 4), np.float32); px[..., :3] = 0.93
    ang = (225 - th) % 360  # 0 at the lower left (225 deg), sweeping clockwise through 270 deg
    major = top; step = 270 / major
    def ring(r0, r1, mask): return (r > r0) & (r < r1) & mask
    red = ring(0.70, 0.86, (ang >= red_from / top * 270) & (ang <= 270)); px[red, :3] = (0.75, 0.08, 0.05)
    for i in range(major * 5 + 1):
        a = i * step / 5; big = i % 5 == 0
        m = ring(0.74 if big else 0.80, 0.9, np.abs(((ang - a + 180) % 360) - 180) < (1.1 if big else 0.6))
        px[m, :3] = 0.05
    px[ring(0.9, 1.0, np.ones_like(r, bool)), :3] = 0.1
    px[r < 0.06, :3] = 0.1
    img.pixels.foreach_set(px.ravel()); img.pack()
    return img
for name, x, top, red in (("gauge_brew", -0.085, 16, 12), ("gauge_boiler", 0.085, 3, 2)):
    c = (x, -0.1725, 0.322)
    bm = bmesh.new(); bm_lathe(bm, [(0.0, 0.0), (0.024, 0.0), (0.028, -0.002), (0.029, -0.008), (0.027, -0.012), (0.024, -0.012)], c, axis="Y", segs=64)
    put(name + "_bezel", bm, mat="chrome")
    bm = bmesh.new(); bm_cyl(bm, 0.024, 0.001, (0, 0, 0), axis="Y", segs=64)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops: l[uv].uv = (0.5 + l.vert.co.x / 0.048, 0.5 + l.vert.co.z / 0.048)
    o = put(name + "_face", bm, loc=(x, -0.1725 - 0.0015, 0.322), mat="dial_" + name)
    m = bpy.data.materials.get("dial_" + name); m["dial_image"] = dial("dial_" + name, top, red).name
    bm = bmesh.new(); bm_lathe(bm, [(0.0, -0.0105), (0.024, -0.0100), (0.024, -0.0095), (0.0, -0.0095)], c, axis="Y", segs=48)
    put(name + "_glass", bm, mat="glass")
    join(name, [name + "_bezel", name + "_face", name + "_glass"])
    bm = bmesh.new(); bm_box(bm, (0.0015, 0.0008, 0.021), (0, 0, 0.0085)); bm_cyl(bm, 0.0025, 0.0015, (0, 0, 0), axis="Y", segs=16)
    o = put(name + "_needle", bm, loc=(x, -0.1725 - 0.004, 0.322), mat="needle_red"); o.rotation_euler = (0, math.radians(-135), 0)
# knobs and wands: steam on the left, hot water on the right
for nm, x in (("steam_knob", -0.12), ("water_knob", 0.12)):
    bm = bmesh.new(); bm_cyl(bm, 0.012, 0.006, (x, -0.173, 0.31), axis="Y", segs=40)
    put(nm + "_base", bm, mat="chrome")
    bm = bmesh.new(); bm_lathe(bm, [(0.0, 0.0), (0.016, 0.0), (0.017, 0.006), (0.0165, 0.022), (0.014, 0.026), (0.0, 0.027)], (x, -0.176, 0.31), axis="Y", segs=48)
    bmesh.ops.scale(bm, vec=(1, -1, 1), space=Matrix.Translation((-x, 0.176, -0.31)), verts=bm.verts); bmesh.ops.reverse_faces(bm, faces=bm.faces)
    put(nm + "_wood", bm, mat="walnut")
    join(nm, [nm + "_base", nm + "_wood"])
tube("steam_wand", [(-0.12, -0.172, 0.27), (-0.12, -0.205, 0.27), (-0.128, -0.222, 0.255), (-0.14, -0.232, 0.13)], 0.0045, mat="chrome")
tube("water_wand", [(0.12, -0.172, 0.27), (0.12, -0.200, 0.27), (0.124, -0.212, 0.255), (0.128, -0.218, 0.175)], 0.0045, mat="chrome")
bm = bmesh.new(); bm_cyl(bm, 0.007, 0.012, (-0.12, -0.18, 0.27), axis="Y", segs=24); bm_cyl(bm, 0.007, 0.012, (0.12, -0.18, 0.27), axis="Y", segs=24)
put("wand_joints", bm, mat="chrome")
# flow paths (thin, the page lights them)
P = [("path_pump_hx", [(-0.045, 0.05, 0.07), (-0.04, 0.145, 0.10), (-0.01, 0.142, BZ + 0.03), (0, BY1 + 0.006, BZ + 0.03)]),
     ("path_hx_group", [(0, BY0 - 0.006, BZ + 0.03), (0, -0.12, BZ + 0.032), (0, -0.175, G0 + 0.06), (0, GY + 0.01, G0 + 0.055)]),
     ("path_ts_out", [(0, BY0 - 0.012, BZ + 0.045), (0, -0.10, BZ + 0.062), (0, -0.175, BZ + 0.058), (0, GY + 0.012, G0 + 0.085)]),
     ("path_ts_in", [(0, GY + 0.015, G0 + 0.022), (0, -0.175, G0 + 0.030), (0, -0.10, BZ + 0.0), (0, BY0 - 0.012, BZ + 0.018)]),
     ("path_opv_tank", [(-0.03, 0.0, 0.118), (-0.03, 0.06, 0.12), (-0.03, 0.15, 0.30), (-0.03, 0.175, 0.29)]),
     ("path_safety", [(0.025, 0.112, BZ + BR + 0.026), (0.05, 0.05, 0.34), (0.135, -0.05, 0.30), (0.135, -0.12, 0.10), (0.12, -0.14, 0.05)])]
for n, pts in P: o = tube(n, pts, 0.0022, segs=8, mat="flow"); o["pts"] = [c for p in pts for c in p]
result = report()
