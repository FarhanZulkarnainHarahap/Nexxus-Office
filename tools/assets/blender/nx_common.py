"""Shared Blender helpers for the Nexxus asset pipeline (Blender 5.x, run headless).

Conventions (match the web app):
  * metres; origin = centre of the footprint on the floor (min Z = 0)
  * the "front" of an asset (where a person sits/stands/uses it) faces -Y in Blender,
    which is +Z in glTF / three.js
"""
import bpy, math, os, json
from mathutils import Vector, Matrix


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.objects):
        for d in list(coll):
            try:
                coll.remove(d)
            except Exception:
                pass


def mesh_objects(objs=None):
    return [o for o in (objs or bpy.context.scene.objects) if o.type == "MESH"]


def world_bounds(objs):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mn = Vector(map(min, mn, w))
            mx = Vector(map(max, mx, w))
    return mn, mx


def bake_and_normalize(objs, rot_z_deg=0.0, scale=1.0, target=None):
    """Apply all transforms into mesh data, rotate/scale, then put footprint centre at origin, floor at Z=0.
    `target` = (width, depth, height) in metres to fit (uniform scale, by the largest ratio deviation)."""
    for o in objs:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    R = Matrix.Rotation(math.radians(rot_z_deg), 4, "Z") @ Matrix.Scale(scale, 4)
    for o in objs:
        o.data.transform(R)
        o.data.update()
    bpy.context.view_layer.update()
    mn, mx = world_bounds(objs)
    if target:
        size = mx - mn
        s = min(target[0] / max(size.x, 1e-6), target[1] / max(size.y, 1e-6), target[2] / max(size.z, 1e-6))
        for o in objs:
            o.data.transform(Matrix.Scale(s, 4))
            o.data.update()
        bpy.context.view_layer.update()
        mn, mx = world_bounds(objs)
    off = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    for o in objs:
        o.data.transform(Matrix.Translation(-off))
        o.data.update()
    bpy.context.view_layer.update()
    return world_bounds(objs)


def tri_count(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    n = 0
    for o in objs:
        me = o.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        n += len(me.loop_triangles)
        o.evaluated_get(dg).to_mesh_clear()
    return n


def export_glb(objs, path, root_name):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    root = bpy.data.objects.new(root_name, None)
    bpy.context.scene.collection.objects.link(root)
    for o in objs:
        o.parent = root
    bpy.ops.object.select_all(action="DESELECT")
    root.select_set(True)
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_extras=True, export_animations=False,
                              export_image_format="AUTO")
    return path


def render_thumbnail(objs, path, size=384):
    """Front-right three-quarter view on a transparent background (the 'front' is -Y)."""
    sc = bpy.context.scene
    try:
        sc.render.engine = "BLENDER_EEVEE"
    except TypeError:
        sc.render.engine = "BLENDER_EEVEE_NEXT"
    try:
        sc.eevee.use_raytracing = False
    except Exception:
        pass
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    if not sc.world:
        sc.world = bpy.data.worlds.new("ThumbWorld")
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.55, 0.52, 0.62, 1)
    bg.inputs[1].default_value = 0.45
    mn, mx = world_bounds(objs)
    c = (mn + mx) / 2
    r = max((mx - mn).length / 2, 0.05)
    tmp = []
    for name, d, e in (("K", Vector((1.2, -1.6, 2.0)), 320), ("F", Vector((-2.0, -1.0, 0.8)), 110), ("R", Vector((0.4, 2.2, 1.6)), 200)):
        L = bpy.data.lights.new(f"thumb_{name}", "AREA")
        L.energy = e * r * r
        L.size = r * 2
        lo = bpy.data.objects.new(f"thumb_{name}", L)
        lo.location = c + d.normalized() * r * 4
        lo.rotation_euler = (c - lo.location).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(lo)
        tmp.append(lo)
    cam = bpy.data.objects.new("thumb_cam", bpy.data.cameras.new("thumb_cam"))
    sc.collection.objects.link(cam)
    cam.data.lens = 50
    d = Vector((0.85, -1.25, 0.85)).normalized()
    cam.location = c + d * (r / math.tan(math.radians(18)))
    cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.filepath = path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    for o in tmp + [cam]:
        bpy.data.objects.remove(o, do_unlink=True)


def write_report(path, entry):
    data = json.load(open(path)) if os.path.exists(path) else {}
    data[entry["id"]] = entry
    json.dump(data, open(path, "w"), indent=2)
