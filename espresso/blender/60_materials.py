# Principled materials, all glTF-friendly (base colour, metal, roughness, transmission, clearcoat, emission,
# anisotropy, one image per dial). Values are looks, not measurements.
from _lib import *
M = {
    "chrome":         dict(c=(0.96, 0.96, 0.97), m=1.0, r=0.045),
    "steel_polished": dict(c=(0.90, 0.90, 0.91), m=1.0, r=0.10),
    "steel_brushed":  dict(c=(0.86, 0.86, 0.87), m=1.0, r=0.30),  # no anisotropy: with no UVs three.js draws it as noise
    "brass":          dict(c=(0.93, 0.74, 0.40), m=1.0, r=0.22),
    "copper":         dict(c=(0.96, 0.58, 0.42), m=1.0, r=0.28),
    "copper_dark":    dict(c=(0.70, 0.38, 0.26), m=1.0, r=0.38),
    "element":        dict(c=(0.35, 0.33, 0.32), m=1.0, r=0.45),
    "black_anod":     dict(c=(0.025, 0.025, 0.03), m=0.7, r=0.35),
    "black_plastic":  dict(c=(0.02, 0.02, 0.022), m=0.0, r=0.35),
    "grey_plastic":   dict(c=(0.35, 0.36, 0.37), m=0.0, r=0.5),
    "frame_black":    dict(c=(0.03, 0.03, 0.03), m=0.0, r=0.6),
    "rubber":         dict(c=(0.015, 0.015, 0.015), m=0.0, r=0.85),
    "walnut":         dict(c=(0.065, 0.03, 0.015), m=0.0, r=0.42, coat=0.6),
    "glass":          dict(c=(1.0, 1.0, 1.0), m=0.0, r=0.02, tr=1.0, ior=1.5),
    "plastic_clear":  dict(c=(0.92, 0.96, 1.0), m=0.0, r=0.08, tr=0.92, ior=1.49),
    "water":          dict(c=(0.80, 0.90, 0.97), m=0.0, r=0.02, tr=1.0, ior=1.33),
    "ceramic":        dict(c=(0.93, 0.93, 0.91), m=0.0, r=0.10, coat=0.8),
    "slate":          dict(c=(0.035, 0.036, 0.04), m=0.0, r=0.6),
    "scale_crust":    dict(c=(0.80, 0.77, 0.68), m=0.15, r=0.9),
    "needle_red":     dict(c=(0.80, 0.05, 0.03), m=0.0, r=0.3),
    "display":        dict(c=(0.01, 0.02, 0.015), m=0.0, r=0.2, em=(0.35, 1.0, 0.6), es=3.0),
    "flow":           dict(c=(0.15, 0.55, 1.0), m=0.0, r=0.3, em=(0.15, 0.55, 1.0), es=0.0),
}
def principled(name, c, m, r, an=0.0, tr=0.0, ior=1.45, coat=0.0, em=None, es=0.0, img=None):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial"); b = nt.nodes.new("ShaderNodeBsdfPrincipled"); b.location = (-300, 0)
    nt.links.new(b.outputs["BSDF"], out.inputs["Surface"])
    b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Metallic"].default_value = m; b.inputs["Roughness"].default_value = r
    b.inputs["Anisotropic"].default_value = an; b.inputs["Transmission Weight"].default_value = tr; b.inputs["IOR"].default_value = ior
    b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = 0.05
    if em: b.inputs["Emission Color"].default_value = (*em, 1); b.inputs["Emission Strength"].default_value = es
    if img:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images[img]; t.location = (-600, 0)
        nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if tr > 0: mat.surface_render_method = "BLENDED" if tr < 1 else "DITHERED"
    return mat
for k, v in M.items(): principled(k, **v)
for g in ("gauge_brew", "gauge_boiler"):
    m = bpy.data.materials.get("dial_" + g); img = m.get("dial_image") if m else None
    principled("dial_" + g, (1, 1, 1), 0.0, 0.35, img=img)
missing = sorted({s.material.name for o in scene().objects if o.type == "MESH" for s in o.material_slots if s.material} - set(M) - {"dial_gauge_brew", "dial_gauge_boiler"})
result = report(); result["materials_without_values"] = missing
