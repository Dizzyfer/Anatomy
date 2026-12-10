# The still cameras (front three-quarter, cutaway, group close-up) and one soft key light on top of the studio world.
from _lib import *
sc = scene()
def cam(name, loc, look, lens=50):
    cd = bpy.data.cameras.get(name) or bpy.data.cameras.new(name); cd.lens = lens
    o = bpy.data.objects.get(name) or bpy.data.objects.new(name, cd)
    if o.name not in sc.collection.objects: sc.collection.objects.link(o)
    o.location = loc; d = Vector(look) - Vector(loc); o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler(); return o
def light(name, loc, look, power, size):
    ld = bpy.data.lights.get(name) or bpy.data.lights.new(name, "AREA"); ld.energy = power; ld.size = size
    o = bpy.data.objects.get(name) or bpy.data.objects.new(name, ld)
    if o.name not in sc.collection.objects: sc.collection.objects.link(o)
    o.location = loc; d = Vector(look) - Vector(loc); o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
cam("cam_front34", (-0.62, -0.95, 0.42), (0.0, 0.0, 0.18), 50)
cam("cam_cutaway", (0.80, -0.72, 0.56), (0.0, 0.02, 0.17), 42)
cam("cam_group", (-0.17, -0.50, 0.085), (0.0, -0.225, 0.185), 60)
light("key", (-0.8, -0.9, 1.0), (0, 0, 0.2), 40, 1.0)
sc.camera = bpy.data.objects["cam_front34"]
result = report()
