# The studio the machine is lit by: soft boxes and strip lights as glowing panels around a grey floor, seen from where
# the machine stands, rendered as an equirectangular HDR (assets/studio.hdr). Its own scene, Fig40_studio, so it never
# lands in the model. Then the Fig40 scene's world uses it, for the stills.
import os
from _lib import *
HDR = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "studio.hdr"))
st = bpy.data.scenes.get("Fig40_studio") or bpy.data.scenes.new("Fig40_studio")
c = col("Fig40_studio_set");
if c.name in [k.name for k in scene().collection.children]: scene().collection.children.unlink(c)
if c.name not in [k.name for k in st.collection.children]: st.collection.children.link(c)
def glow(name, mat, size, loc, look):
    drop(name)
    bm = bmesh.new(); bm_box(bm, (size[0], size[1], 0.001), (0, 0, 0)); o = put(name, bm, loc=loc, c=c)
    d = Vector(look) - Vector(loc); o.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); setmat(o, mat); return o
def emit(name, rgb, s):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = s
    nt.links.new(e.outputs[0], nt.nodes.new("ShaderNodeOutputMaterial").inputs[0])
emit("st_key", (1.0, 0.97, 0.92), 9.0); emit("st_strip", (0.95, 0.97, 1.0), 7.0); emit("st_top", (1, 1, 1), 2.2); emit("st_warm", (1.0, 0.85, 0.65), 3.0)
glow("st_key", "st_key", (1.4, 1.0), (-1.3, -1.5, 1.3), (0, 0, 0.25))
glow("st_strip_l", "st_strip", (0.22, 1.8), (-1.9, 0.3, 0.9), (0, 0.3, 0.9))
glow("st_strip_r", "st_strip", (0.22, 1.8), (1.9, -0.2, 0.9), (0, -0.2, 0.9))
glow("st_top", "st_top", (2.4, 2.4), (0, 0, 2.2), (0, 0, 0))
glow("st_rim", "st_warm", (2.0, 0.3), (0.4, 2.0, 1.1), (0, 0, 0.3))
bm = bmesh.new(); bm_cyl(bm, 6.0, 0.01, (0, 0, -0.005), segs=64); put("st_floor", bm, c=c, mat="st_floor")
m = bpy.data.materials.get("st_floor"); m.use_nodes = True; b = m.node_tree.nodes.get("Principled BSDF") or m.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
b.inputs["Base Color"].default_value = (0.12, 0.12, 0.125, 1); b.inputs["Roughness"].default_value = 0.8
w = bpy.data.worlds.get("Fig40_studio_world") or bpy.data.worlds.new("Fig40_studio_world"); st.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.012, 0.012, 0.014, 1)
cd = bpy.data.cameras.get("st_pano") or bpy.data.cameras.new("st_pano"); cd.type = "PANO"; cd.panorama_type = "EQUIRECTANGULAR"
co = bpy.data.objects.get("st_pano") or bpy.data.objects.new("st_pano", cd)
if co.name not in st.collection.objects: st.collection.objects.link(co)
co.location = (0, 0, 0.25); co.rotation_euler = (math.pi / 2, 0, math.pi / 2); st.camera = co  # forward = -X, the centre of a Blender equirect
st.render.engine = "CYCLES"; st.cycles.samples = 128; st.cycles.use_denoising = True; st.cycles.device = "CPU"
st.render.resolution_x, st.render.resolution_y, st.render.resolution_percentage = 1024, 512, 100
st.render.image_settings.file_format = "HDR"; st.view_settings.view_transform = "Standard"; st.render.filepath = HDR
os.makedirs(os.path.dirname(HDR), exist_ok=True)
if os.environ.get("FIG40_STUDIO", "1") == "1" or not os.path.exists(HDR):
    with bpy.context.temp_override(scene=st, view_layer=st.view_layers[0]):
        bpy.ops.render.render(write_still=True)
# the machine's own world: the studio image
sc = scene(); w2 = bpy.data.worlds.get("Fig40_world") or bpy.data.worlds.new("Fig40_world"); sc.world = w2; w2.use_nodes = True
nt = w2.node_tree; env = nt.nodes.get("env") or nt.nodes.new("ShaderNodeTexEnvironment"); env.name = "env"
env.image = bpy.data.images.load(HDR, check_existing=True); env.image.reload()
nt.links.new(env.outputs["Color"], nt.nodes["Background"].inputs["Color"]); nt.nodes["Background"].inputs["Strength"].default_value = 1.0
result = report(); result["hdr"] = HDR; result["hdr_bytes"] = os.path.getsize(HDR)
