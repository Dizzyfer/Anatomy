# Build the machine (all numbered scripts) and render one still:  python render.py CAMERA OUT.png W H SAMPLES [hide,...] [show,...]
import sys, os, glob, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
for f in sorted(glob.glob(os.path.join(HERE, "[0-8][0-9]_*.py"))):
    exec(compile(open(f).read(), f, "exec"), {"__name__": "__fig40__", "__file__": f})
from _lib import scene
cam, out, W, H, spp = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
hide = sys.argv[6].split(",") if len(sys.argv) > 6 and sys.argv[6] else []
sc = scene(); sc.camera = bpy.data.objects[cam]
for o in sc.objects: o.hide_render = any(o.name == h or (h.endswith("*") and o.name.startswith(h[:-1])) for h in hide)
r = sc.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.device = "CPU"
r.image_settings.file_format = "PNG"; r.filepath = out; r.film_transparent = False
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
with bpy.context.temp_override(scene=sc, view_layer=sc.view_layers[0]):
    bpy.ops.render.render(write_still=True)
print("wrote", out)
