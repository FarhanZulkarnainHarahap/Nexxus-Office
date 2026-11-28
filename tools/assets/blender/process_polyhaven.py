"""Import Poly Haven glTF sources, normalise them and export web GLBs + thumbnails.

blender.exe -b --python process_polyhaven.py -- <assets.json> [ids...]
"""
import bpy, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nx_common as nx

args = sys.argv[sys.argv.index("--") + 1:]
SPEC = args[0]
ONLY = set(args[1:])
TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(TOOLS, "source", "polyhaven")
BUILD = os.path.join(TOOLS, "build")
spec = json.load(open(SPEC))

for a in spec["assets"]:
    if not a["source"].startswith("polyhaven:") or (ONLY and a["id"] not in ONLY):
        continue
    ph = a["source"].split(":", 1)[1]
    folder = os.path.join(SRC, ph)
    entry = next(f for f in os.listdir(folder) if f.endswith(".gltf"))
    nx.clear_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.join(folder, entry))
    objs = nx.mesh_objects()
    keep = a.get("keepMeshes")
    if keep:
        for o in list(objs):
            if not any(k in o.name for k in keep):
                bpy.data.objects.remove(o, do_unlink=True)
        objs = nx.mesh_objects()
    for o in list(bpy.context.scene.objects):
        if o.type not in ("MESH",) and not any(ch in objs for ch in o.children_recursive):
            bpy.data.objects.remove(o, do_unlink=True)
    mn, mx = nx.bake_and_normalize(objs, a.get("rotZ", 0), a.get("scale", 1.0), a.get("fit"))
    for o in list(bpy.context.scene.objects):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o, do_unlink=True)
    size = mx - mn
    tris = nx.tri_count(objs)
    raw = os.path.join(BUILD, "raw", a["id"] + ".glb")
    nx.render_thumbnail(objs, os.path.join(BUILD, "thumbnails", a["id"] + ".png"))
    nx.export_glb(objs, raw, a["id"])
    nx.write_report(os.path.join(BUILD, "report.json"), {
        "id": a["id"], "source": a["source"], "triangles": tris,
        "dimensions": {"width": round(size.x, 3), "depth": round(size.y, 3), "height": round(size.z, 3)},
        "meshes": len(objs), "materials": len({m for o in objs for m in o.data.materials if m}),
    })
    print(f"NX_DONE {a['id']} tris={tris} size={size.x:.2f}x{size.y:.2f}x{size.z:.2f}")
