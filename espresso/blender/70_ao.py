# Ambient occlusion baked into a colour attribute "ao" on every mesh (Cycles bake to vertices, no UVs needed). The
# page multiplies it in, so creases and the inside of the box read darker without real-time GI. Parts shown one at a
# time are baked with their alternatives hidden; the insides are baked with the casing off (that is when they show).
from _lib import *
sc = scene()
ALT = {"screen_": ["screen_stock", "screen_precision", "screen_scaled", "screen_bent"], "pf_": ["pf_spouted", "pf_bottomless"],
       "basket_": ["basket_precision18", "basket_precision20", "basket_stock", "basket_pressurised"], "pump_": ["pump_vibe", "pump_rotary"]}
CASING = ["casing_top", "casing_left", "casing_right", "casing_back", "casing_front", "cup_tray"]
INSIDE = ["boiler", "boiler_element", "hx_tube", "thermosiphon_in", "thermosiphon_out", "pump_vibe", "pump_rotary", "opv", "pstat", "safety_valve", "vacuum_breaker", "tank", "tank_water", "frame"]
meshes = [o for o in sc.objects if o.type == "MESH"]
for o in meshes: apply_mods(o)
sc.render.engine = "CYCLES"; sc.cycles.samples = 64; sc.cycles.device = "CPU"
w = sc.world or bpy.data.worlds.new("Fig40_world"); sc.world = w
w.light_settings.distance = 0.06
done, errs = 0, []
for o in meshes:
    if o.name.startswith("path_"): continue
    for o2 in sc.objects: o2.hide_render = False
    for key, alts in ALT.items():
        keep = o.name if o.name in alts else alts[0]
        for a in alts:
            if a != keep and a in bpy.data.objects: bpy.data.objects[a].hide_render = True
    if o.name in INSIDE:
        for c in CASING: bpy.data.objects[c].hide_render = True
    for p in sc.objects:
        if p.name.startswith("path_"): p.hide_render = True
    me = o.data
    a = me.color_attributes.get("ao") or me.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = a
    for p in sc.objects: p.select_set(False) if p.name in sc.view_layers[0].objects else None
    try:
        o.select_set(True, view_layer=sc.view_layers[0]); sc.view_layers[0].objects.active = o
        with bpy.context.temp_override(scene=sc, view_layer=sc.view_layers[0], active_object=o, object=o, selected_objects=[o], selected_editable_objects=[o]):
            bpy.ops.object.bake(type="AO", target="VERTEX_COLORS", margin=0)
        done += 1
    except Exception as e: errs.append(o.name + ": " + str(e)[:200])
    o.select_set(False, view_layer=sc.view_layers[0])
    # soften: a quarter of the light always gets in (the page has the studio's light on top of this)
    import numpy as np
    v = np.empty(len(a.data) * 4, np.float32); a.data.foreach_get("color", v); v = v.reshape(-1, 4)
    v[:, :3] = 0.25 + 0.75 * v[:, :3]; v[:, 3] = 1; a.data.foreach_set("color", v.ravel())
for o2 in sc.objects: o2.hide_render = False
result = report(); result["baked"] = done; result["errors"] = errs[:5]
