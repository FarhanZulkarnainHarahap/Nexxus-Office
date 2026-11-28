"""Modelling toolkit for custom Nexxus assets (Blender 5.x, headless).

Recovered from the batched mesh builder (`MB`) in ~/nexxus-backups/.../build_nexxus_tower.py and
extended with: real PBR materials from Poly Haven CC0 texture sets, world-space box UVs (so
textures keep real-world scale), curves/tubes, text, and generated screen textures.

Coordinates: metres, Z up, the asset's front faces -Y (glTF +Z).
"""
import bpy, bmesh, math, os
from mathutils import Matrix, Vector, Euler

TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.join(TOOLS, "source", "polyhaven", "textures")

_MATS = {}


# ───────────────────────── materials ─────────────────────────

def _srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)


def _img(path, non_color=False):
    img = bpy.data.images.load(path, check_existing=True)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    return img


def _tex_paths(tid):
    folder = os.path.join(TEX, tid)
    out = {}
    for f in os.listdir(folder):
        for key in ("Diffuse", "nor_gl", "Rough", "arm", "AO"):
            if f"_{key}_" in f:
                out[key] = os.path.join(folder, f)
    return out


def mat(name, color="#808080", rough=0.5, metal=0.0, tex=None, normal_only=False, emit=None, emit_strength=0.0,
        alpha=1.0, coat=0.0, normal_strength=1.0, emit_image=None):
    """Principled material. `tex` = Poly Haven texture id (Diffuse/Normal/Rough maps wired for glTF export).
    normal_only=True keeps `color` as base colour and uses only the texture's normal + roughness."""
    if name in _MATS:
        return _MATS[name]
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = _srgb(color)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if coat:
        p.inputs["Coat Weight"].default_value = coat
    if tex:
        maps = _tex_paths(tex)
        if "Diffuse" in maps and not normal_only:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = _img(maps["Diffuse"])
            nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
        if "Rough" in maps:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = _img(maps["Rough"], True)
            nt.links.new(t.outputs["Color"], p.inputs["Roughness"])
        if "nor_gl" in maps:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = _img(maps["nor_gl"], True)
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = normal_strength
            nt.links.new(t.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], p.inputs["Normal"])
    if emit or emit_image:
        p.inputs["Emission Strength"].default_value = emit_strength or 1.0
        if emit_image:
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = emit_image
            nt.links.new(t.outputs["Color"], p.inputs["Emission Color"])
            nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
        else:
            p.inputs["Emission Color"].default_value = _srgb(emit)
    if alpha < 1.0:
        p.inputs["Alpha"].default_value = alpha
        for attr, val in (("surface_render_method", "BLENDED"), ("blend_method", "BLEND")):
            try:
                setattr(m, attr, val)
            except Exception:
                pass
    m["uv_scale"] = 1.0
    _MATS[name] = m
    return m


def screen_image(name, kind="code", w=512, h=288):
    """Generated monitor content (no third-party imagery): code editor / dashboard / design canvas."""
    if name in bpy.data.images:
        return bpy.data.images[name]
    import random
    rnd = random.Random(hash(name) & 0xFFFF)
    img = bpy.data.images.new(name, w, h)
    px = [0.0] * (w * h * 4)

    def rect(x0, y0, x1, y1, c):
        for y in range(max(0, y0), min(h, y1)):
            row = y * w
            for x in range(max(0, x0), min(w, x1)):
                i = (row + x) * 4
                px[i:i + 4] = c

    bg = (0.035, 0.03, 0.07, 1)
    rect(0, 0, w, h, bg)
    purple, lav, green, amber, white = (0.33, 0.16, 0.9, 1), (0.55, 0.45, 0.95, 1), (0.1, 0.65, 0.3, 1), (0.85, 0.5, 0.08, 1), (0.8, 0.78, 0.9, 1)
    rect(0, h - 14, w, h, (0.08, 0.06, 0.15, 1))
    if kind == "code":
        rect(0, 0, 70, h - 14, (0.06, 0.05, 0.11, 1))
        y = h - 30
        while y > 8:
            indent = 80 + 16 * rnd.randint(0, 3)
            x = indent
            for _ in range(rnd.randint(1, 4)):
                ln = rnd.randint(12, 70)
                rect(x, y, min(x + ln, w - 10), y + 5, rnd.choice([purple, lav, green, amber, white, white]))
                x += ln + 8
            y -= 12
    elif kind == "dash":
        for i in range(3):
            rect(14 + i * 165, h - 90, 160 + i * 165, h - 26, (0.1, 0.08, 0.2, 1))
            rect(24 + i * 165, h - 50, 90 + i * 165, h - 40, white)
            rect(24 + i * 165, h - 76, 120 + i * 165, h - 62, [purple, green, amber][i])
        rect(14, 14, w - 14, h - 100, (0.08, 0.065, 0.16, 1))
        for i in range(24):
            bh = rnd.randint(20, 150)
            rect(30 + i * 19, 24, 42 + i * 19, 24 + bh, lav if i % 3 else purple)
    else:  # design canvas
        rect(0, 0, 60, h - 14, (0.07, 0.06, 0.12, 1))
        rect(w - 90, 0, w, h - 14, (0.07, 0.06, 0.12, 1))
        rect(100, 30, w - 130, h - 40, (0.93, 0.92, 0.96, 1))
        rect(120, h - 80, w - 150, h - 56, purple)
        for i in range(3):
            rect(120 + i * 95, 50, 200 + i * 95, 140, (0.85, 0.82, 0.95, 1))
    img.pixels = px
    img.pack()
    return img


def uv_box(bm, scale=1.0, offset=(0.0, 0.0)):
    """World-space box projection: 1 UV unit = `scale` metres (textures keep real scale)."""
    uv = bm.loops.layers.uv.verify()
    bm.normal_update()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = {0: (1, 2), 1: (0, 2), 2: (0, 1)}[ax]
        for l in f.loops:
            co = l.vert.co
            l[uv].uv = (co[a] / scale + offset[0], co[b] / scale + offset[1])


# ───────────────────────── mesh builder ─────────────────────────

class MB:
    """Batched mesh builder — one object per material group keeps draw calls low."""

    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []

    def _tag(self, faces, m, smooth):
        if m not in self.mats:
            self.mats.append(m)
        idx = self.mats.index(m)
        for f in faces:
            f.material_index = idx
            f.smooth = smooth

    def box(self, c, s, m, bev=0.0, seg=3, rot=(0, 0, 0)):
        """Box centred at c=(x,y,z) with size s=(sx,sy,sz)."""
        mtx = Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mtx)
        faces = {f for v in r["verts"] for f in v.link_faces}
        self._tag(faces, m, False)
        if bev > 0:
            bev = min(bev, *(x * 0.49 for x in s))
            edges = list({e for v in r["verts"] for e in v.link_edges})
            res = bmesh.ops.bevel(self.bm, geom=edges, offset=bev, segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
            self._tag(res.get("faces", []), m, seg > 1)
        return r

    def box2(self, mn, mx, m, bev=0.0, seg=3):
        c = tuple((a + b) / 2 for a, b in zip(mn, mx))
        s = tuple(abs(b - a) for a, b in zip(mn, mx))
        return self.box(c, s, m, bev, seg)

    def cyl(self, c, r, h, m, seg=24, r2=None, rot=(0, 0, 0), smooth=True, caps=True):
        """Cylinder/cone centred at c, axis Z (before rot)."""
        mtx = Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4()
        res = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r,
                                    radius2=(r if r2 is None else r2), depth=h, matrix=mtx)
        faces = {f for v in res["verts"] for f in v.link_faces}
        self._tag(faces, m, smooth)
        if smooth:
            for f in faces:
                if len(f.verts) > 4:
                    f.smooth = False

    def sph(self, c, r, m, scale=(1, 1, 1), sub=3, rot=(0, 0, 0)):
        mtx = Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=8 * sub, v_segments=4 * sub + 2, radius=r, matrix=mtx)
        self._tag({f for v in res["verts"] for f in v.link_faces}, m, True)

    def tube(self, pts, r, m, seg=12):
        """Swept circle along a polyline (for chair frames, lamp arcs, rails)."""
        pts = [Vector(p) for p in pts]
        rings = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            up = Vector((0, 0, 1)) if abs(t.z) < 0.95 else Vector((1, 0, 0))
            n1 = t.cross(up).normalized()
            n2 = t.cross(n1).normalized()
            rings.append([self.bm.verts.new(p + (n1 * math.cos(a) + n2 * math.sin(a)) * r)
                          for a in (2 * math.pi * k / seg for k in range(seg))])
        faces = []
        for a, b in zip(rings, rings[1:]):
            for k in range(seg):
                faces.append(self.bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k])))
        for ring in (rings[0], rings[-1][::-1]):
            faces.append(self.bm.faces.new(ring[::-1] if ring is rings[0] else ring))
        self._tag(faces, m, True)

    def to_object(self, name, uv_scale=1.0, collection=None):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        uv_box(self.bm, uv_scale)
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(name, me)
        (collection or bpy.context.scene.collection).objects.link(ob)
        return ob


def arc(c, r, a0, a1, n=24, plane="xz"):
    """Points on an arc (degrees) in the given plane around c."""
    out = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        if plane == "xz":
            out.append((c[0] + r * math.cos(a), c[1], c[2] + r * math.sin(a)))
        elif plane == "yz":
            out.append((c[0], c[1] + r * math.cos(a), c[2] + r * math.sin(a)))
        else:
            out.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a), c[2]))
    return out


def text_mesh(text, size, depth, m, loc=(0, 0, 0), align="CENTER", font_bold=True, name="Text"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = text
    cu.size = size
    cu.extrude = depth / 2
    cu.align_x = align
    cu.align_y = "CENTER"
    cu.space_character = 1.15
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (math.radians(90), 0, 0)  # stand upright, readable from -Y
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.view_layer.objects.active
    ob.data.materials.clear()
    ob.data.materials.append(m)
    return ob


def import_gltf_meshes(path, keep=None):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.context.scene.objects if o not in before]
    meshes = [o for o in new if o.type == "MESH" and (not keep or any(k in o.name for k in keep))]
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in new:
        if o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    return meshes
