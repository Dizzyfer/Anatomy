# Export the machine (the Fig40_machine collection only: no cameras, lights or studio) as a Draco-compressed glTF
# binary with the baked "ao" colour attribute, and a manifest the page and the tests read: every node's name and
# triangle count, the file sizes, and the few numbers the page needs to move parts (in glTF space: Y up, the
# machine's front facing +Z, metres).
import os, json
from _lib import *
ASSETS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets"))
GLB, MAN = os.path.join(ASSETS, "machine.glb"), os.path.join(ASSETS, "manifest.json")
sc = scene(); C = bpy.data.collections["Fig40_machine"]; objs = [o for o in C.objects]
for o in objs:
    if o.type == "MESH" and "ao" in o.data.color_attributes: o.data.color_attributes.active_color = o.data.color_attributes["ao"]
# The glTF exporter works on the context scene (overriding the scene crashes it), so: with a window (Blender's UI)
# show Fig40 in it for the export and put the user's scene back; headless, link the collection into the context scene
# for the export and unlink it after. Selection is put back either way.
win = bpy.context.window
was_scene = win.scene if win else None
if win: win.scene = sc
ctx = bpy.context.scene; linked = False
if ctx != sc and C.name not in ctx.collection.children: ctx.collection.children.link(C); linked = True
sel = {o.name: o.select_get() for o in ctx.objects}
for o in ctx.objects: o.select_set(o.name in C.objects)
try:
    bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
        export_draco_mesh_compression_enable=False, export_vertex_color="ACTIVE", export_cameras=False, export_lights=False,
        export_extras=False, export_animations=False)
finally:
    for o in ctx.objects: o.select_set(sel.get(o.name, False))
    if linked: ctx.collection.children.unlink(C)
    if win: win.scene = was_scene
# Draco compression is done after, by gltf-transform (the pip build of Blender has no Draco library)
g = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]  # Blender (x, y, z) to glTF (x, z, -y)
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons) if o.type == "MESH" else 0
man = {
    "nodes": sorted(o.name for o in objs), "triangles": {o.name: tri(o) for o in objs}, "trianglesTotal": sum(tri(o) for o in objs),
    "glbBytes": os.path.getsize(GLB), "hdrBytes": os.path.getsize(os.path.join(ASSETS, "studio.hdr")) if os.path.exists(os.path.join(ASSETS, "studio.hdr")) else 0,
    "units": "metres; glTF Y up; the machine's front faces +Z",
    "lever": {"node": "group_lever", "axis": "z", "restDeg": -25, "preDeg": 20, "brewDeg": 65, "note": "rotation about the glTF Z axis (front to back), arm points to +X; positive lifts it"},
    "needles": {"gauge_brew_needle": {"axis": "z", "minDeg": 135, "maxDeg": -135, "max": 16}, "gauge_boiler_needle": {"axis": "z", "minDeg": 135, "maxDeg": -135, "max": 3}},
    "tankWater": {"node": "tank_water", "fullScaleY": 0.24, "note": "origin on the tank floor; scale Y for the level"},
    "groupAxis": g((0.0, -0.225, 0.215)), "puckTop": g((0.0, -0.225, 0.214)),
    "casing": ["casing_top", "casing_left", "casing_right", "casing_back", "casing_front", "cup_tray"],
    "oneOf": {"screen": ["screen_stock", "screen_precision", "screen_scaled", "screen_bent"], "pf": ["pf_spouted", "pf_bottomless"],
              "basket": ["basket_precision18", "basket_precision20", "basket_stock", "basket_pressurised"], "pump": ["pump_vibe", "pump_rotary"]},
}
json.dump(man, open(MAN, "w"), indent=1)
result = report(); result.update({"glb": GLB, "glbBytes": man["glbBytes"], "tris": man["trianglesTotal"]})
