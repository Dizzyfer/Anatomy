# Shared helpers for the Fig 40 machine. Every script works only in the scene "Fig40" (never touches other scenes,
# never reads or saves over the open file; the save is a copy). Units: metres, Z up, the machine's front faces -Y.
import bpy, bmesh, math
from mathutils import Vector, Matrix

SCENE = "Fig40"

def scene():
    sc = bpy.data.scenes.get(SCENE) or bpy.data.scenes.new(SCENE)
    sc.unit_settings.system = "METRIC"; sc.unit_settings.scale_length = 1.0
    return sc

def col(name="Fig40_machine"):
    sc = scene(); c = bpy.data.collections.get(name)
    if c is None: c = bpy.data.collections.new(name)
    if c.name not in [k.name for k in sc.collection.children]: sc.collection.children.link(c)
    return c

def drop(name):
    o = bpy.data.objects.get(name)
    if o is not None:
        me = o.data if o.type == "MESH" else None
        bpy.data.objects.remove(o, do_unlink=True)
        if me is not None and me.users == 0: bpy.data.meshes.remove(me)

def put(name, bm, loc=(0, 0, 0), rot=(0, 0, 0), smooth=None, c=None, mat=None, recalc=True):
    """Make (or remake) a mesh object from a bmesh. smooth: None = per-face flags as built, True/False = all."""
    drop(name)
    if recalc: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth is not None:
        for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot
    (c or col()).objects.link(o)
    if mat: setmat(o, mat)
    return o

def setmat(o, m):
    mm = bpy.data.materials.get(m) if isinstance(m, str) else m
    if mm is None: mm = bpy.data.materials.new(m)
    o.data.materials.clear(); o.data.materials.append(mm)

def bevel(o, w=0.002, seg=3, limit="ANGLE"):
    b = o.modifiers.new("bevel", "BEVEL"); b.width = w; b.segments = seg; b.limit_method = limit; b.harden_normals = False
    return b

# ---------- primitives into a bmesh (so parts can be joined into one object) ----------
def bm_box(bm, size, c=(0, 0, 0)):
    m = Matrix.Translation(Vector(c)) @ Matrix.Diagonal((size[0], size[1], size[2], 1))
    r = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    for f in {f for v in r["verts"] for f in v.link_faces}: f.smooth = False
    return r

def bm_cyl(bm, r, depth, c=(0, 0, 0), axis="Z", segs=48, r2=None, caps=True):
    m = Matrix.Translation(Vector(c)) @ _ROT(axis)
    res = bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=segs, radius1=r, radius2=(r if r2 is None else r2), depth=depth, matrix=m)
    vs = set(res["verts"])
    for f in {f for v in vs for f in v.link_faces}: f.smooth = len(f.verts) == 4
    return res

_ROT = lambda axis: {"Z": Matrix.Identity(4), "X": Matrix.Rotation(math.pi / 2, 4, "Y"), "Y": Matrix.Rotation(-math.pi / 2, 4, "X")}[axis]

def _spin(prof, segs, close):
    tb = bmesh.new()
    vs = [tb.verts.new((r, 0, h)) for r, h in prof]
    es = [tb.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    if close: es.append(tb.edges.new((vs[-1], vs[0])))
    bmesh.ops.spin(tb, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi, steps=segs, use_merge=True, use_duplicate=False)
    bmesh.ops.remove_doubles(tb, verts=tb.verts, dist=1e-7)
    return tb

def bm_lathe(bm, prof, c=(0, 0, 0), axis="Z", segs=64, close=False, crease=40):
    """Revolve a profile [(r, h), ...] about the axis through c, into bm (smooth, sharp at creases)."""
    tb = _spin(prof, segs, close)
    bmesh.ops.transform(tb, matrix=Matrix.Translation(Vector(c)) @ _ROT(axis), verts=tb.verts)
    smooth_by_angle(tb, crease)
    me = bpy.data.meshes.new("_tmp"); tb.to_mesh(me); tb.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)

def lathe(name, prof, c=(0, 0, 0), axis="Z", segs=64, close=False, mat=None):
    bm = bmesh.new(); bm_lathe(bm, prof, axis=axis, segs=segs, close=close)
    return put(name, bm, loc=c, mat=mat)

def smooth_by_angle(bm, deg):
    """Smooth faces, but split normals at creases sharper than deg (marks sharp edges)."""
    bm.normal_update()
    for f in bm.faces: f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(deg): e.smooth = False

def tube(name, pts, r, segs=16, mat=None, c=None, cap=True, handles="AUTO"):
    """A pipe of radius r along a smooth path through pts (a Bezier through the points, auto handles)."""
    drop(name); cu = bpy.data.curves.get(name + "_cu")
    if cu: bpy.data.curves.remove(cu)
    cu = bpy.data.curves.new(name + "_cu", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = max(2, segs // 4); cu.resolution_u = 12
    cu.use_fill_caps = cap
    sp = cu.splines.new("BEZIER"); sp.bezier_points.add(len(pts) - 1)
    for p, q in zip(sp.bezier_points, pts):
        p.co = q; p.handle_left_type = p.handle_right_type = handles
    tmp = bpy.data.objects.new(name + "_tmp", cu); scene().collection.objects.link(tmp)
    dg = scene().view_layers[0].depsgraph; dg.update()
    ev = tmp.evaluated_get(dg); me = bpy.data.meshes.new_from_object(ev)
    bpy.data.objects.remove(tmp, do_unlink=True); bpy.data.curves.remove(cu)
    for p in me.polygons: p.use_smooth = True
    me.name = name
    o = bpy.data.objects.new(name, me); (c or col()).objects.link(o)
    if mat: setmat(o, mat)
    return o

def join(name, parts, mat=None, c=None):
    """Join existing objects (by name) into one named object, keeping each part's material."""
    objs = [bpy.data.objects[p] for p in parts]
    bm = bmesh.new(); mats = []
    for o in objs:
        me = o.data.copy(); me.transform(o.matrix_basis)
        for m in o.data.materials:
            if m not in mats: mats.append(m)
        idx = {i: mats.index(m) for i, m in enumerate(o.data.materials)}
        tb = bmesh.new(); tb.from_mesh(me)
        for f in tb.faces: f.material_index = idx.get(f.material_index, 0)
        tb.to_mesh(me); tb.free()
        bm.from_mesh(me); bpy.data.meshes.remove(me)
    for o in objs: drop(o.name)
    o = put(name, bm, c=c)
    for m in mats: o.data.materials.append(m)
    if mat and not mats: setmat(o, mat)
    return o

def apply_mods(o):
    if o.type != "MESH" or not o.modifiers: return
    dg = scene().view_layers[0].depsgraph; dg.update()
    old = o.data; old.name = old.name + "_pre"; me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear(); o.data = me; me.name = o.name
    if old.users == 0: bpy.data.meshes.remove(old)

def report():
    sc = scene()
    return {"scene": sc.name, "objects": len([o for o in sc.objects]), "names": sorted(o.name for o in sc.objects)}
