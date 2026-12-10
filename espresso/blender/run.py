# Run the Fig 40 Blender scripts in order:  python run.py 00 10 20 ...  (or no arguments for all).
# In Blender's own Python (the Blender connection), exec this file's steps the same way.
import sys, os, glob, json, traceback
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
pick = sys.argv[1:]
out = {}
for f in sorted(glob.glob(os.path.join(HERE, "[0-9][0-9]_*.py"))):
    k = os.path.basename(f)[:2]
    if pick and k not in pick and not any(p.endswith(".blend") for p in pick if p == k): continue
    g = {"__name__": "__fig40__", "__file__": f}
    try:
        exec(compile(open(f).read(), f, "exec"), g); r = g.get("result", {})
        out[os.path.basename(f)] = {"objects": r.get("objects"), **{k2: v for k2, v in r.items() if k2 not in ("names", "objects")}}
    except Exception: out[os.path.basename(f)] = {"error": traceback.format_exc()[-1500:]}
print(json.dumps(out, indent=1))
