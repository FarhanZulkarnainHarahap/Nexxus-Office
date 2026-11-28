"""Head-and-shoulders portraits from the processed character GLBs (master prompt §8)."""
# Usage: blender -b --python tools/characters/portrait.py -- <web/public/models/characters> <out_dir>
import bpy, sys, os, math, mathutils, json
argv = sys.argv[sys.argv.index("--") + 1:]
models_dir, out_dir = argv[0], argv[1]
ids = sorted(d for d in os.listdir(models_dir) if os.path.isfile(os.path.join(models_dir, d, d + ".glb")))
report = {}
for cid in ids:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(models_dir, cid, cid + ".glb"))
    arm = next(o for o in sc.objects if o.type == "ARMATURE")
    bpy.context.view_layer.update()
    # lower both arms from the T-pose (rotate about world Y around each upper-arm pivot)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    for side, sign in (("Left", 1), ("Right", -1)):
        pb = arm.pose.bones.get(f"mixamorig:{side}Arm")
        if not pb: continue
        piv = pb.head.copy()
        # armature space: model faces -Y; the arm on world +X lowers by rotating about Y
        side_x = (arm.matrix_world @ pb.head).x
        ang = math.radians(68) * (1 if side_x > 0 else -1)
        R = mathutils.Matrix.Translation(piv) @ mathutils.Matrix.Rotation(ang, 4, (arm.matrix_world.inverted().to_3x3() @ mathutils.Vector((0, 1, 0))).normalized()) @ mathutils.Matrix.Translation(-piv)
        pb.matrix = R @ pb.matrix
        bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()
    head = arm.pose.bones["mixamorig:Head"]; top = arm.pose.bones.get("mixamorig:HeadTop_End") or head
    hz = (arm.matrix_world @ head.head); tz = (arm.matrix_world @ top.head)
    h = max(tz.z - hz.z, 1e-3)
    upper = tz.z + 0.22 * h; lower = hz.z - 1.15 * h
    cz = (upper + lower) / 2; size = upper - lower
    cx, cy = hz.x, hz.y
    cam_d = bpy.data.cameras.new("cam"); cam_d.type = "ORTHO"; cam_d.ortho_scale = size
    cam = bpy.data.objects.new("cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
    yaw = math.radians(12)
    d = mathutils.Vector((math.sin(yaw), -math.cos(yaw), 0.08)).normalized()
    cam.location = mathutils.Vector((cx, cy, cz)) + d * 10 * h
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    # soft studio lighting: key, fill, rim
    for name, energy, rot, size_l in (("key", 260, (math.radians(55), 0, math.radians(-35)), 6), ("fill", 110, (math.radians(70), 0, math.radians(40)), 8), ("rim", 220, (math.radians(-60), 0, math.radians(180)), 4)):
        L = bpy.data.lights.new(name, "AREA"); L.energy = energy * h * h * 4; L.size = size_l * h
        o = bpy.data.objects.new(name, L); sc.collection.objects.link(o)
        o.rotation_euler = rot
        o.location = mathutils.Vector((cx, cy, cz)) + (o.rotation_euler.to_matrix() @ mathutils.Vector((0, 0, 1))) * 8 * h
    sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.25
    sc.render.engine = "BLENDER_EEVEE"
    try: sc.eevee.use_raytracing = False
    except Exception: pass
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 512
    sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items] else "Standard"
    sc.render.filepath = os.path.join(out_dir, cid + ".png")
    bpy.ops.render.render(write_still=True)
    report[cid] = {"head_height": round(h, 3), "frame": round(size, 3)}
with open(os.path.join(out_dir, "report.json"), "w") as fh: json.dump(report, fh, indent=1)
print("DONE", len(report))
