"""Custom Nexxus furniture & architecture assets (original work, modelled procedurally in Blender).

blender.exe -b --python build_custom.py -- [ids...]
Exports build/raw/<id>.glb + build/thumbnails/<id>.png and appends to build/report.json.
"""
import bpy, sys, os, math, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import nx_common as nx
import nx_model as nm
from nx_model import MB, mat, arc

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(TOOLS, "build")
PH = os.path.join(TOOLS, "source", "polyhaven")
PI = math.pi


def M():
    """Material palette (created lazily per scene reset)."""
    return {
        "oak": mat("Oak", tex="oak_veneer_01", rough=0.45),
        "walnut": mat("Walnut", tex="walnut_veneer", rough=0.4),
        "darkwood": mat("DarkWood", color="#3a2c24", tex="walnut_veneer", normal_only=True, rough=0.42),
        "marble": mat("Marble", tex="marble_01", rough=0.18, coat=0.3),
        "leather": mat("LeatherBrown", tex="brown_leather", rough=0.5),
        "leather_black": mat("LeatherBlack", color="#17151c", tex="fabric_leather_02", normal_only=True, rough=0.42),
        "fabric_grey": mat("FabricGrey", tex="fabric_pattern_05", rough=0.9),
        "fabric_dark": mat("FabricDark", color="#2a2735", tex="fabric_pattern_05", normal_only=True, rough=0.9),
        "velvet": mat("VelvetPurple", color="#4b2f8f", tex="velour_velvet", normal_only=True, rough=0.75),
        "felt": mat("FeltPurple", color="#3a3354", tex="poly_wool_herringbone", normal_only=True, rough=0.95),
        "felt_green": mat("BilliardFelt", color="#1d5c45", tex="poly_wool_herringbone", normal_only=True, rough=0.95, normal_strength=0.3),
        "black_metal": mat("BlackMetal", color="#1b1a21", rough=0.32, metal=1.0),
        "steel": mat("BrushedSteel", color="#b9b8c2", rough=0.3, metal=1.0),
        "chrome": mat("Chrome", color="#e9e8f0", rough=0.06, metal=1.0),
        "gold": mat("Brass", color="#c9a35b", rough=0.25, metal=1.0),
        "white": mat("WhiteLacquer", color="#efeef3", rough=0.32, coat=0.2),
        "grey": mat("GreyLaminate", color="#8a8796", rough=0.5),
        "plastic_black": mat("PlasticBlack", color="#121116", rough=0.45),
        "plastic_white": mat("PlasticWhite", color="#f1f0f4", rough=0.4),
        "rubber": mat("Rubber", color="#0c0b0e", rough=0.85),
        "glass": mat("Glass", color="#cfd4ec", rough=0.04, alpha=0.22),
        "glass_frost": mat("FrostedGlass", color="#e6e4f2", rough=0.35, alpha=0.55),
        "mirror": mat("Mirror", color="#dfe2ea", rough=0.02, metal=1.0),
        "led": mat("LEDPurple", color="#a78bfa", emit="#8b5cf6", emit_strength=2.2),
        "led_white": mat("LEDWhite", color="#ffffff", emit="#fff4e0", emit_strength=2.0),
        "logo": mat("LogoGlow", color="#f5f3ff", emit="#ddd6fe", emit_strength=2.6),
        "shade": mat("LampShade", color="#f4ead8", emit="#ffd9a0", emit_strength=1.5, rough=0.8),
        "screen_off": mat("ScreenOff", color="#08070c", rough=0.08),
        "ceramic": mat("Ceramic", color="#eceae6", rough=0.25),
        "concrete": mat("Concrete", tex="concrete_tiles_02", rough=0.8),
        "planter": mat("PlanterBlack", color="#1d1c22", rough=0.6),
        "soil": mat("Soil", color="#2e2219", rough=1.0),
        # modern upholstery palette (office: warm grey, charcoal, teal, sage, mustard)
        "fab_warm": mat("FabricWarmGrey", color="#a8a197", tex="fabric_pattern_05", normal_only=True, rough=0.93),
        "fab_char": mat("FabricCharcoal", color="#3f4147", tex="fabric_pattern_05", normal_only=True, rough=0.93),
        "fab_teal": mat("FabricTeal", color="#4f7a80", tex="fabric_pattern_05", normal_only=True, rough=0.93),
        "fab_sage": mat("FabricSage", color="#8d9f88", tex="fabric_pattern_05", normal_only=True, rough=0.93),
        "fab_mustard": mat("FabricMustard", color="#c39a43", tex="fabric_pattern_05", normal_only=True, rough=0.93),
        "shell": mat("ShellMatte", color="#ebe5db", rough=0.55),
    }


def screen(kind):
    return mat(f"Screen_{kind}", color="#000000", emit_image=nm.screen_image(f"scr_{kind}", kind), emit_strength=1.6, rough=0.15)


# ═══════════════════════════ RECEPTION (reference room) ═══════════════════════════

def desk_reception():
    m = M()
    W, D, H = 2.8, 0.95, 1.08
    a, b = MB(), MB()
    # fluted oak front: vertical rounded slats
    n = 46
    for i in range(n):
        x = -W / 2 + 0.05 + (W - 0.1) * (i + 0.5) / n
        a.box((x, -D / 2 + 0.03, 0.1 + (H - 0.16) / 2), ((W - 0.1) / n * 0.82, 0.04, H - 0.16), m["oak"], bev=0.012, seg=3)
    a.box2((-W / 2, -D / 2 + 0.05, 0.1), (W / 2, -D / 2 + 0.09, H - 0.06), m["darkwood"])
    # side returns in oak
    for s in (-1, 1):
        a.box((s * (W / 2 - 0.03), 0, 0.1 + (H - 0.16) / 2), (0.06, D - 0.02, H - 0.16), m["oak"], bev=0.01)
    obj_a = a.to_object("ReceptionBody", uv_scale=1.0)
    # marble transaction top + lower work surface + recessed plinth + LED
    b.box((0, -D / 2 + 0.16, H - 0.03), (W + 0.06, 0.38, 0.06), m["marble"], bev=0.008, seg=2)
    b.box((0, 0.12, 0.74), (W - 0.14, D - 0.34, 0.04), m["marble"], bev=0.006, seg=2)
    b.box((0, 0.0, 0.05), (W - 0.12, D - 0.14, 0.1), m["black_metal"])
    b.box((0, -D / 2 + 0.02, H - 0.075), (W - 0.06, 0.012, 0.012), m["led"])
    b.box((0, -D / 2 + 0.095, 0.11), (W - 0.12, 0.01, 0.01), m["led"])
    # back panel / cable management + brass trim
    b.box((0, D / 2 - 0.03, 0.4), (W - 0.12, 0.03, 0.7), m["darkwood"])
    b.box((0, -D / 2 + 0.025, H - 0.003), (W + 0.04, 0.006, 0.006), m["gold"])
    obj_b = b.to_object("ReceptionTops", uv_scale=1.2)
    return [obj_a, obj_b]


def sign_nexxus():
    """Illuminated NEXXUS wall logo on a walnut slat panel (wall-mounted, back at y=+0.05)."""
    m = M()
    W, H = 3.2, 1.5
    p = MB()
    for i in range(32):
        x = -W / 2 + W * (i + 0.5) / 32
        p.box((x, 0.03, H / 2), (W / 32 * 0.78, 0.04, H), m["walnut"], bev=0.008, seg=2)
    p.box((0, 0.06, H / 2), (W, 0.02, H), m["darkwood"])
    # dark brushed plate behind the letters with a thin LED outline (backlit halo)
    p.box((0, -0.004, H * 0.58), (2.3, 0.016, 0.44), m["black_metal"], bev=0.004, seg=1)
    for zz in (H * 0.58 - 0.225, H * 0.58 + 0.225):
        p.box((0, -0.006, zz), (2.3, 0.012, 0.008), m["led"])
    for xx in (-1.155, 1.155):
        p.box((xx, -0.006, H * 0.58), (0.008, 0.012, 0.458), m["led"])
    p.box((0, -0.02, 0.12), (W - 0.1, 0.012, 0.012), m["led"])
    panel = p.to_object("SignPanel", uv_scale=1.0)
    t1 = nm.text_mesh("NEXXUS", 0.34, 0.05, m["logo"], loc=(0, -0.05, H * 0.58), name="SignText")
    t2 = nm.text_mesh("VIRTUAL  AI  OFFICE", 0.08, 0.015, m["gold"], loc=(0, -0.03, H * 0.33), name="SignTag")
    return [panel, t1, t2]


def lamp_floor_arc():
    m = M()
    g = MB()
    g.box((0.0, 0.0, 0.04), (0.34, 0.24, 0.08), m["marble"], bev=0.01, seg=3)
    pts = [(0, 0, 0.08), (0, 0, 0.6)] + arc((0.75, 0, 1.25), 1.0, 175, 70, n=28)[1:]
    g.tube([(x - 0.0, y, z) for (x, y, z) in pts], 0.014, m["chrome"])
    g.cyl((1.09, 0, 2.08), 0.03, 0.08, m["chrome"])
    sh = MB()
    sh.sph((1.09, 0, 1.95), 0.23, m["black_metal"], scale=(1, 1, 0.62), sub=4)
    sh.cyl((1.09, 0, 1.83), 0.2, 0.012, m["shade"], seg=32)
    return [g.to_object("ArcLamp"), sh.to_object("ArcShade")]


def planter_tree_tall():
    m = M()
    g = MB()
    g.cyl((0, 0, 0.35), 0.3, 0.7, m["planter"], seg=40, r2=0.27)
    g.cyl((0, 0, 0.69), 0.28, 0.02, m["soil"], seg=40)
    g.cyl((0, 0, 0.705), 0.3, 0.012, m["gold"], seg=40, caps=False)
    pot = g.to_object("Planter")
    tree = nm.import_gltf_meshes(os.path.join(PH, "pachira_aquatica_01", "pachira_aquatica_01_1k.gltf"), keep=["_bark_d", "_leaves_d"])
    mn, mx = nx.world_bounds(tree)
    s = 1.55 / max(mx.z - mn.z, 1e-3)
    c = (mn + mx) / 2
    from mathutils import Matrix, Vector
    for o in tree:
        o.matrix_world = Matrix.Translation(Vector((0, 0, 0.68))) @ Matrix.Scale(s, 4) @ Matrix.Translation(Vector((-c.x, -c.y, -mn.z))) @ o.matrix_world
    return [pot] + tree


def rug_lounge():
    m = M()
    g = MB()
    g.box((0, 0, 0.006), (3.0, 2.0, 0.012), m["felt"], bev=0.004, seg=1)
    g.box((0, 0, 0.0125), (2.7, 1.7, 0.002), m["fabric_grey"])
    return [g.to_object("Rug", uv_scale=0.8)]


def led_strip():
    m = M()
    g = MB()
    g.box((0, 0.01, 0.02), (1.2, 0.02, 0.025), m["black_metal"])
    g.box((0, -0.002, 0.02), (1.18, 0.006, 0.012), m["led"])
    return [g.to_object("LEDStrip")]


# ═══════════════════════════ WORKSTATIONS ═══════════════════════════

def _desk_frame(g, m, W, D, H, T):
    for s in (-1, 1):
        x = s * (W / 2 - 0.08)
        g.box((x, 0, 0.015), (0.06, D - 0.06, 0.03), m["black_metal"], bev=0.006, seg=2)       # foot
        g.box((x, 0, (H - T) / 2), (0.06, 0.06, H - T - 0.03), m["black_metal"], bev=0.006, seg=2)  # column
        g.box((x, 0, H - T - 0.02), (0.05, D - 0.1, 0.04), m["black_metal"], bev=0.005, seg=2)  # top arm
        for yy in (-1, 1):
            g.cyl((x, yy * (D / 2 - 0.05), 0.004), 0.016, 0.008, m["rubber"], seg=12)
    g.box((0, 0, H - T - 0.06), (W - 0.2, 0.04, 0.04), m["black_metal"])                    # beam


def desk_standard():
    m = M()
    W, D, H, T = 1.6, 0.8, 0.75, 0.028
    top, fr = MB(), MB()
    top.box((0, 0, H - T / 2), (W, D, T), m["oak"], bev=0.01, seg=3)
    fr_obj = None
    _desk_frame(fr, m, W, D, H, T)
    # acoustic modesty panel + cable tray
    fr.box((0, D / 2 - 0.05, H - 0.3), (W - 0.24, 0.02, 0.36), m["felt"], bev=0.008, seg=2)
    fr.box((0, D / 2 - 0.18, H - T - 0.09), (W - 0.4, 0.16, 0.06), m["black_metal"])
    # mobile pedestal with three drawers
    px = W / 2 - 0.32
    fr.box((px, -0.02, 0.32), (0.42, 0.56, 0.58), m["white"], bev=0.01, seg=3)
    for z in (0.16, 0.36, 0.53):
        fr.box((px, -0.302, z + 0.07), (0.4, 0.004, 0.004), m["grey"])
        fr.box((px, -0.31, z - 0.02), (0.16, 0.014, 0.012), m["steel"], bev=0.004, seg=2)
    for xx in (-0.17, 0.17):
        for yy in (-0.22, 0.2):
            fr.cyl((px + xx, yy, 0.02), 0.02, 0.03, m["rubber"], seg=12)
    return [top.to_object("DeskTop", uv_scale=1.0), fr.to_object("DeskFrame")]


def desk_standing():
    m = M()
    W, D, H = 1.6, 0.8, 1.05
    top, fr = MB(), MB()
    top.box((0, 0, H - 0.014), (W, D, 0.028), m["oak"], bev=0.01, seg=3)
    for s in (-1, 1):
        x = s * (W / 2 - 0.15)
        fr.box((x, 0, 0.02), (0.07, D - 0.08, 0.04), m["black_metal"], bev=0.008, seg=2)
        fr.box((x, 0, 0.3), (0.08, 0.06, 0.5), m["black_metal"], bev=0.006, seg=2)
        fr.box((x, 0, 0.73), (0.065, 0.048, 0.6), m["steel"], bev=0.005, seg=2)
        fr.box((x, 0, H - 0.04), (0.06, D - 0.12, 0.04), m["black_metal"])
    fr.box((0, 0, H - 0.06), (W - 0.3, 0.06, 0.04), m["black_metal"])
    fr.box((W / 2 - 0.25, -D / 2 + 0.01, H - 0.045), (0.12, 0.03, 0.025), m["plastic_black"], bev=0.006, seg=2)
    fr.box((W / 2 - 0.25, -D / 2 - 0.004, H - 0.045), (0.05, 0.004, 0.01), m["led_white"])
    return [top.to_object("StandTop"), fr.to_object("StandFrame")]


def desk_executive():
    m = M()
    W, D, H = 2.2, 1.0, 0.76
    a, b = MB(), MB()
    a.box((0, 0, H - 0.025), (W, D, 0.05), m["walnut"], bev=0.012, seg=3)
    a.box((-W / 2 + 0.03, 0, (H - 0.05) / 2), (0.06, D, H - 0.05), m["walnut"], bev=0.01)           # waterfall
    a.box((W / 2 - 0.33, 0.02, (H - 0.05) / 2), (0.6, D - 0.08, H - 0.05), m["walnut"], bev=0.01)   # credenza
    a.box((-0.3, D / 2 - 0.06, H - 0.27), (W - 0.75, 0.03, 0.4), m["walnut"])
    obj = a.to_object("ExecBody", uv_scale=1.0)
    b.box((W / 2 - 0.33, -D / 2 + 0.035, 0.37), (0.56, 0.012, 0.62), m["marble"], bev=0.004, seg=2)
    b.box((0, -D / 2 + 0.002, H - 0.052), (W - 0.06, 0.006, 0.006), m["gold"])
    b.box((-0.45, -0.1, H + 0.004), (0.6, 0.4, 0.008), m["leather_black"], bev=0.003, seg=2)
    return [obj, b.to_object("ExecDetail", uv_scale=1.2)]


def chair_office(leather=False):
    m = M()
    up = m["leather_black"] if leather else m["fabric_dark"]
    base, seat = MB(), MB()
    for i in range(5):
        a = 2 * PI * i / 5
        cx, cy = math.sin(a), -math.cos(a)
        base.tube([(0, 0, 0.1), (cx * 0.17, cy * 0.17, 0.09), (cx * 0.3, cy * 0.3, 0.07)], 0.018, m["chrome" if leather else "black_metal"], seg=10)
        base.cyl((cx * 0.3, cy * 0.3, 0.055), 0.012, 0.03, m["black_metal"], seg=10)
        base.cyl((cx * 0.3, cy * 0.3, 0.026), 0.026, 0.03, m["plastic_black"], seg=16, rot=(0, PI / 2, a))
    base.cyl((0, 0, 0.12), 0.045, 0.08, m["plastic_black"])
    base.cyl((0, 0, 0.27), 0.022, 0.24, m["chrome"])
    base.box((0, 0, 0.405), (0.26, 0.24, 0.04), m["black_metal"], bev=0.008, seg=2)
    seat.box((0, -0.03, 0.46), (0.5, 0.48, 0.08), up, bev=0.035, seg=4)
    # backrest: curved shell + upholstery + lumbar + headrest
    for k in range(6):
        t = k / 5
        z = 0.58 + t * 0.56
        y = 0.22 + 0.06 * math.sin(t * PI * 0.9) - 0.03 * t
        seat.box((0, y, z), (0.46 - 0.06 * abs(t - 0.45), 0.05, 0.12), up, bev=0.024, seg=3, rot=(-0.12 + 0.1 * t, 0, 0))
    seat.box((0, 0.27, 0.86), (0.36, 0.03, 0.6), m["black_metal"], bev=0.012, seg=2, rot=(-0.1, 0, 0))
    seat.box((0, 0.27, 0.46), (0.06, 0.05, 0.25), m["black_metal"], rot=(-0.3, 0, 0))
    seat.box((0, 0.24, 1.22), (0.3, 0.07, 0.13), up, bev=0.03, seg=3, rot=(-0.25, 0, 0))
    for s in (-1, 1):
        seat.box((s * 0.27, 0.02, 0.56), (0.035, 0.035, 0.2), m["black_metal"], bev=0.008, seg=2)
        seat.box((s * 0.27, -0.03, 0.665), (0.075, 0.26, 0.03), m["plastic_black"], bev=0.012, seg=3)
    return [base.to_object("ChairBase"), seat.to_object("ChairSeat", uv_scale=0.6)]


def chair_visitor():
    m = M()
    fr, up = MB(), MB()
    for s in (-1, 1):
        x = s * 0.23
        fr.tube([(x, -0.25, 0.01), (x, 0.22, 0.01), (x, 0.24, 0.03), (x, 0.0, 0.43), (x, 0.02, 0.45), (x, 0.2, 0.47), (x, 0.24, 0.85)], 0.011, m["chrome"])
    fr.tube([(-0.23, -0.25, 0.01), (0.23, -0.25, 0.01)], 0.011, m["chrome"])
    up.box((0, -0.03, 0.47), (0.48, 0.46, 0.06), m["leather"], bev=0.025, seg=3)
    up.box((0, 0.24, 0.72), (0.48, 0.05, 0.32), m["leather"], bev=0.022, seg=3, rot=(-0.15, 0, 0))
    return [fr.to_object("VisitorFrame"), up.to_object("VisitorSeat", uv_scale=0.6)]


def _monitor(g, m, x, y, z0, rotz, scr):
    import mathutils
    R = mathutils.Matrix.Rotation(rotz, 3, "Z")
    def P(dx, dy, dz):
        v = R @ mathutils.Vector((dx, dy, 0))
        return (x + v.x, y + v.y, z0 + dz)
    g.box(P(0, 0.03, 0.006), (0.24, 0.18, 0.012), m["steel"], bev=0.006, seg=2, rot=(0, 0, rotz))
    g.box(P(0, 0.07, 0.17), (0.05, 0.025, 0.3), m["steel"], bev=0.008, seg=2, rot=(0, 0, rotz))
    g.box(P(0, 0.035, 0.38), (0.62, 0.03, 0.37), m["plastic_black"], bev=0.008, seg=2, rot=(0, 0, rotz))
    g.box(P(0, 0.019, 0.385), (0.6, 0.004, 0.34), scr, rot=(0, 0, rotz))


def computer_setup(n=1):
    """Monitors behind (+Y), keyboard/mouse in front (-Y, the user's side)."""
    m = M()
    g = MB()
    kinds = ["code", "dash", "design"]
    if n == 1:
        _monitor(g, m, 0, 0.1, 0, 0, screen("code"))
    else:
        offs = [-0.32, 0.32] if n == 2 else [-0.64, 0, 0.64]
        rots = [0.2, -0.2] if n == 2 else [0.38, 0, -0.38]
        for i, (o, r) in enumerate(zip(offs, rots)):
            _monitor(g, m, o, 0.1 - abs(r) * 0.3, 0, r, screen(kinds[i % 3]))
    g.box((0, -0.17, 0.008), (0.44, 0.14, 0.014), m["plastic_white"], bev=0.004, seg=2)
    for r in range(5):
        for c in range(15):
            g.box((-0.2 + c * 0.0285, -0.22 + r * 0.024, 0.017), (0.024, 0.02, 0.006), m["plastic_white"], bev=0.002, seg=1)
    g.box((0.36, -0.16, 0.0015), (0.26, 0.22, 0.003), m["fabric_dark"], bev=0.002, seg=1)
    g.sph((0.36, -0.16, 0.012), 0.032, m["plastic_white"], scale=(0.75, 1.25, 0.45))
    return [g.to_object("Computer")]


def desktop_pc():
    m = M()
    g = MB()
    g.box((0, 0, 0.23), (0.21, 0.45, 0.46), m["plastic_black"], bev=0.01, seg=3)
    g.box((0.106, 0.02, 0.25), (0.004, 0.36, 0.36), m["glass"])
    g.box((0, -0.226, 0.43), (0.16, 0.004, 0.006), m["led"])
    g.cyl((0, -0.228, 0.38), 0.008, 0.004, m["led_white"], rot=(PI / 2, 0, 0), seg=12)
    return [g.to_object("DesktopPC")]


def laptop_modern():
    m = M()
    g = MB()
    g.box((0, 0, 0.008), (0.32, 0.22, 0.014), m["steel"], bev=0.005, seg=3)
    g.box((0, -0.03, 0.0155), (0.28, 0.1, 0.002), m["plastic_black"])
    g.box((0, -0.075 + 0.11, 0.0155), (0.1, 0.06, 0.001), m["grey"])
    g.box((0, 0.115, 0.115), (0.32, 0.008, 0.21), m["steel"], bev=0.004, seg=2, rot=(-0.2, 0, 0))
    g.box((0, 0.11, 0.117), (0.3, 0.002, 0.19), screen("dash"), rot=(-0.2, 0, 0))
    return [g.to_object("Laptop")]


def headphones():
    m = M()
    g = MB()
    g.tube(arc((0, 0, 0.02), 0.09, 0, 180, n=20, plane="xz"), 0.008, m["plastic_black"])
    for s in (-1, 1):
        g.cyl((s * 0.09, 0, 0.03), 0.045, 0.035, m["plastic_black"], rot=(0, PI / 2, 0))
        g.cyl((s * 0.072, 0, 0.03), 0.04, 0.012, m["leather_black"], rot=(0, PI / 2, 0))
    ob = g.to_object("Headphones")
    ob.data.transform(__import__("mathutils").Matrix.Rotation(PI / 2, 4, "X"))
    return [ob]


def trash_bin():
    m = M()
    g = MB()
    g.cyl((0, 0, 0.17), 0.13, 0.34, m["black_metal"], r2=0.14, seg=32)
    g.cyl((0, 0, 0.345), 0.14, 0.012, m["steel"], seg=32)
    return [g.to_object("Bin")]


# ═══════════════════════════ MEETING ═══════════════════════════

def table_meeting():
    m = M()
    W, D, H = 3.6, 1.3, 0.75
    a, b = MB(), MB()
    # boat-shaped top approximated by 9 tapered slices
    for i in range(9):
        t = (i - 4) / 4
        w = W / 9 + 0.002
        d = D * (1 - 0.22 * t * t)
        a.box((t * (W / 2 - w / 2), 0, H - 0.025), (w, d, 0.05), m["walnut"], bev=0.01, seg=2)
    a.box((0, 0, H + 0.001), (W - 1.0, 0.3, 0.003), m["marble"])
    for s in (-1, 1):
        b.box((s * 0.95, 0, (H - 0.05) / 2), (0.12, 0.5, H - 0.05), m["black_metal"], bev=0.01, seg=2)
        b.box((s * 0.95, 0, 0.012), (0.16, 0.8, 0.024), m["black_metal"], bev=0.008, seg=2)
    b.box((0, 0, H + 0.006), (0.36, 0.12, 0.012), m["plastic_black"], bev=0.004, seg=2)
    return [a.to_object("MeetTop", uv_scale=1.0), b.to_object("MeetBase")]


def whiteboard():
    m = M()
    g = MB()
    g.box((0, 0.02, 1.4), (1.8, 0.02, 1.0), m["glass"], bev=0.006, seg=2)
    g.box((0, 0.033, 1.4), (1.8, 0.006, 1.0), m["white"])
    for z in (0.92, 1.88):
        for s in (-1, 1):
            g.cyl((s * 0.85, 0.0, z), 0.012, 0.03, m["chrome"], rot=(PI / 2, 0, 0))
    g.box((0, -0.01, 0.88), (0.6, 0.06, 0.02), m["steel"])
    # sketched content
    for i, (w, x, z) in enumerate([(0.7, -0.4, 1.75), (0.5, -0.5, 1.62), (0.6, -0.45, 1.5), (0.35, 0.45, 1.7), (0.35, 0.45, 1.25)]):
        g.box((x, 0.0045, z), (w, 0.002, 0.012), m["led" if i == 0 else "plastic_black"])
    g.box((0.45, 0.0045, 1.48), (0.4, 0.002, 0.3), m["fabric_grey"])
    return [g.to_object("Whiteboard")]


def display_presentation():
    m = M()
    g = MB()
    g.box((0, 0.03, 1.45), (1.7, 0.04, 0.98), m["plastic_black"], bev=0.006, seg=2)
    g.box((0, 0.009, 1.45), (1.66, 0.003, 0.94), screen("dash"))
    g.box((0, 0.0, 0.85), (1.0, 0.09, 0.07), m["fabric_dark"], bev=0.02, seg=3)  # soundbar
    return [g.to_object("Display")]


# ═══════════════════════════ RECREATION & KITCHEN ═══════════════════════════

def billiard_table():
    m = M()
    W, D, H = 2.7, 1.5, 0.82
    body, felt, extra = MB(), MB(), MB()
    body.box((0, 0, H - 0.17), (W - 0.18, D - 0.18, 0.2), m["walnut"], bev=0.02, seg=3)
    for s in (-1, 1):
        body.box((0, s * (D / 2 - 0.07), H - 0.04), (W, 0.14, 0.09), m["walnut"], bev=0.03, seg=4)
        body.box((s * (W / 2 - 0.07), 0, H - 0.04), (0.14, D, 0.09), m["walnut"], bev=0.03, seg=4)
        for xx in (-1, 1):
            body.cyl((xx * (W / 2 - 0.32), s * (D / 2 - 0.3), (H - 0.27) / 2), 0.08, H - 0.27, m["walnut"], r2=0.11, seg=24)
    # diamonds on rails
    for i in range(1, 8):
        for s in (-1, 1):
            extra.box((-W / 2 + W * i / 8, s * (D / 2 - 0.04), H + 0.006), (0.02, 0.02, 0.004), m["gold"], rot=(0, 0, PI / 4))
    felt.box((0, 0, H - 0.055), (W - 0.24, D - 0.24, 0.02), m["felt_green"])
    for s in (-1, 1):
        felt.box((0, s * (D / 2 - 0.135), H - 0.035), (W - 0.36, 0.04, 0.04), m["felt_green"], bev=0.015, seg=3)
        felt.box((s * (W / 2 - 0.135), 0, H - 0.035), (0.04, D - 0.36, 0.04), m["felt_green"], bev=0.015, seg=3)
    for x in (-1, 0, 1):
        for y in (-1, 1):
            extra.cyl((x * (W / 2 - 0.12), y * (D / 2 - 0.12), H - 0.03), 0.055, 0.06, m["leather_black"], seg=20)
    cols = ["#f5f3ff", "#f59e0b", "#2563eb", "#ef4444", "#7c3aed", "#f97316", "#16a34a", "#7f1d1d", "#111111"]
    k = 0
    for row in range(5):
        for j in range(row + 1):
            extra.sph((-0.55 - row * 0.05, (j - row / 2) * 0.058, H - 0.017), 0.028, mat(f"Ball{(k % 8) + 1}", cols[(k % 8) + 1], rough=0.12, coat=1.0), sub=2)
            k += 1
    extra.sph((0.6, 0, H - 0.017), 0.028, mat("BallCue", cols[0], rough=0.12, coat=1.0), sub=2)
    extra.tube([(0.2, 0.36, H + 0.03), (1.25, 0.2, H + 0.015)], 0.009, m["oak"], seg=8)
    return [body.to_object("BilliardBody", uv_scale=1.0), felt.to_object("BilliardFelt", uv_scale=0.5), extra.to_object("BilliardBalls")]


def cue_rack():
    m = M()
    g = MB()
    g.box((0, 0.03, 0.9), (0.6, 0.04, 1.4), m["walnut"], bev=0.01, seg=2)
    for i in range(5):
        x = -0.22 + i * 0.11
        g.tube([(x, -0.02, 0.25), (x, -0.02, 1.62)], 0.011 - 0.002 * 0, m["oak"], seg=10)
        g.cyl((x, -0.02, 1.63), 0.007, 0.03, m["white"], seg=10)
    g.box((0, -0.01, 0.2), (0.58, 0.1, 0.04), m["walnut"])
    return [g.to_object("CueRack")]


def counter_kitchen():
    m = M()
    W, D, H = 2.6, 0.65, 0.92
    a, b = MB(), MB()
    a.box((0, 0.02, 0.05), (W - 0.04, D - 0.1, 0.1), m["black_metal"])
    for i in range(4):
        x = -W / 2 + W * (i + 0.5) / 4
        a.box((x, -D / 2 + 0.05, 0.5), (W / 4 - 0.006, 0.02, 0.76), m["darkwood"], bev=0.004, seg=2)
        b.box((x, -D / 2 + 0.035, 0.84), (W / 4 * 0.6, 0.012, 0.014), m["gold"], bev=0.004, seg=2)
    a.box((0, 0.03, 0.5), (W, D - 0.06, 0.76), m["darkwood"])
    b.box((0, 0, H - 0.02), (W + 0.02, D + 0.02, 0.04), m["marble"], bev=0.006, seg=2)
    b.box((0.7, 0.02, H - 0.025), (0.5, 0.38, 0.03), m["steel"], bev=0.01, seg=2)
    b.tube([(0.7, 0.24, H), (0.7, 0.24, H + 0.3), (0.7, 0.12, H + 0.33), (0.7, 0.06, H + 0.26)], 0.011, m["chrome"])
    b.box((0, -D / 2 + 0.06, 0.12), (W - 0.1, 0.006, 0.006), m["led_white"])
    return [a.to_object("KitchenBase", uv_scale=1.0), b.to_object("KitchenTop", uv_scale=1.2)]


def kitchen_upper():
    m = M()
    g = MB()
    W = 2.6
    for i in range(4):
        x = -W / 2 + W * (i + 0.5) / 4
        g.box((x, -0.16, 0.36), (W / 4 - 0.006, 0.02, 0.7), m["white"], bev=0.004, seg=2)
        g.box((x, -0.175, 0.03), (W / 4 * 0.5, 0.012, 0.01), m["gold"])
    g.box((0, 0.01, 0.36), (W, 0.32, 0.72), m["white"])
    g.box((0, -0.0, -0.005), (W - 0.04, 0.3, 0.01), m["led_white"])
    return [g.to_object("UpperCabinets")]


def refrigerator():
    m = M()
    g = MB()
    g.box((0, 0, 0.93), (0.72, 0.7, 1.84), m["steel"], bev=0.02, seg=3)
    g.box((0, -0.352, 1.28), (0.71, 0.004, 0.006), m["black_metal"])
    for z0, z1 in ((0.15, 1.2), (1.35, 1.75)):
        g.box((0.3, -0.38, (z0 + z1) / 2), (0.02, 0.03, z1 - z0), m["chrome"], bev=0.006, seg=2)
    g.box((-0.2, -0.353, 1.5), (0.14, 0.004, 0.2), m["screen_off"])
    return [g.to_object("Fridge")]


def microwave_modern():
    m = M()
    g = MB()
    g.box((0, 0, 0.15), (0.5, 0.4, 0.3), m["black_metal"], bev=0.012, seg=3)
    g.box((-0.06, -0.2, 0.15), (0.34, 0.004, 0.24), m["screen_off"])
    g.box((0.18, -0.201, 0.22), (0.07, 0.004, 0.03), screen("dash"))
    g.box((0.11, -0.215, 0.15), (0.015, 0.02, 0.2), m["steel"])
    return [g.to_object("Microwave")]


def coffee_machine():
    m = M()
    g = MB()
    g.box((0, 0.04, 0.04), (0.42, 0.42, 0.08), m["steel"], bev=0.01, seg=3)
    g.box((0, 0.12, 0.27), (0.42, 0.22, 0.4), m["steel"], bev=0.02, seg=3)
    g.box((0, 0.04, 0.5), (0.42, 0.42, 0.12), m["steel"], bev=0.02, seg=3)
    g.box((-0.08, -0.172, 0.5), (0.16, 0.004, 0.06), screen("dash"))
    for x in (-0.09, 0.09):
        g.cyl((x, -0.06, 0.41), 0.04, 0.05, m["chrome"])
        g.box((x, -0.16, 0.39), (0.025, 0.16, 0.02), m["plastic_black"], bev=0.008, seg=2)
        g.cyl((x, -0.07, 0.125), 0.035, 0.08, m["ceramic"], r2=0.042)
    g.tube([(0.17, -0.05, 0.43), (0.19, -0.1, 0.3), (0.19, -0.11, 0.2)], 0.006, m["chrome"], seg=8)
    g.box((0, -0.02, 0.085), (0.4, 0.26, 0.01), m["black_metal"])
    for i in range(4):
        g.cyl((-0.15 + i * 0.1, 0.12, 0.65), 0.035, 0.06, m["ceramic"], r2=0.04)
    return [g.to_object("Espresso")]


def water_dispenser():
    m = M()
    g = MB()
    g.box((0, 0, 0.5), (0.32, 0.32, 1.0), m["white"], bev=0.02, seg=3)
    g.box((0, -0.15, 0.68), (0.24, 0.04, 0.24), m["plastic_black"], bev=0.01, seg=2)
    g.cyl((0, 0, 1.2), 0.14, 0.38, m["glass"], seg=32)
    g.box((0, -0.16, 0.56), (0.2, 0.02, 0.01), m["steel"])
    return [g.to_object("Water")]


def server_rack():
    m = M()
    g = MB()
    g.box((0, 0, 1.0), (0.6, 1.0, 2.0), m["black_metal"], bev=0.01, seg=2)
    for i in range(14):
        z = 0.18 + i * 0.125
        g.box((0, -0.49, z), (0.5, 0.02, 0.1), m["plastic_black"], bev=0.003, seg=1)
        for j in range(3):
            g.box((0.18 - j * 0.03, -0.5005, z + 0.02), (0.01, 0.002, 0.01), m["led" if (i + j) % 3 else "led_white"])
        g.box((-0.12, -0.5005, z), (0.18, 0.002, 0.05), m["grey"])
    g.box((0, -0.505, 1.0), (0.56, 0.01, 1.9), m["glass"])
    return [g.to_object("Rack")]


# ═══════════════════════════ ARCHITECTURE ═══════════════════════════

def elevator():
    m = M()
    g = MB()
    W, D, H = 2.2, 0.3, 2.8
    g.box((0, 0.05, H / 2), (W, D, H), m["marble"], bev=0.01, seg=2)
    g.box((0, -0.11, 1.12), (1.24, 0.04, 2.24), m["black_metal"], bev=0.01, seg=2)
    for s in (-1, 1):
        g.box((s * 0.29, -0.135, 1.1), (0.57, 0.02, 2.16), m["steel"], bev=0.004, seg=2)
    g.box((0, -0.11, 2.42), (0.5, 0.02, 0.12), m["plastic_black"])
    g.box((0, -0.122, 2.42), (0.3, 0.004, 0.06), m["led"])
    g.box((0.85, -0.11, 1.2), (0.1, 0.02, 0.22), m["steel"], bev=0.005, seg=2)
    for z in (1.15, 1.25):
        g.cyl((0.85, -0.122, z), 0.016, 0.01, m["led_white"], rot=(PI / 2, 0, 0), seg=16)
    return [g.to_object("Elevator", uv_scale=1.0)]


def staircase():
    m = M()
    g = MB()
    W, L, H, n = 1.2, 4.2, 3.6, 20
    for i in range(n):
        y = -L / 2 + (i + 0.5) * L / n
        z = (i + 1) * H / n
        g.box((0, y, z - 0.025), (W, L / n + 0.02, 0.05), m["oak"], bev=0.006, seg=2)
        g.box((0, y + L / n / 2 - 0.005, z - 0.11), (W - 0.02, 0.01, 0.13), m["white"])
    for s in (-1, 1):
        pts = [(s * W / 2, -L / 2, 0.1), (s * W / 2, L / 2, H)]
        g.box((s * (W / 2 + 0.03), 0, H / 2), (0.04, 0.04, 0.04), m["black_metal"])
        g.tube([(s * (W / 2 - 0.02), -L / 2 - 0.1, 0.95), (s * (W / 2 - 0.02), L / 2, H + 0.95)], 0.02, m["walnut"], seg=12)
        # glass balustrade panels
        for i in range(4):
            y0 = -L / 2 + i * L / 4
            g.box((s * (W / 2 - 0.02), y0 + L / 8, H * (i + 0.5) / 4 + 0.45), (0.012, L / 4 - 0.04, 0.9), m["glass"], rot=(math.atan2(H, L), 0, 0))
    # stringers
    import mathutils
    ang = math.atan2(H, L)
    for s in (-1, 1):
        g.box((s * (W / 2 + 0.01), 0, H / 2 - 0.1), (0.03, math.hypot(L, H), 0.25), m["black_metal"], rot=(ang, 0, 0))
    return [g.to_object("Stair", uv_scale=1.0)]


def door_glass():
    m = M()
    g = MB()
    W, H = 1.0, 2.2
    for s in (-1, 1):
        g.box((s * (W / 2 + 0.03), 0, H / 2), (0.06, 0.14, H), m["black_metal"], bev=0.004, seg=2)
    g.box((0, 0, H + 0.03), (W + 0.12, 0.14, 0.06), m["black_metal"], bev=0.004, seg=2)
    g.box((0, 0, H / 2), (W - 0.02, 0.02, H - 0.02), m["glass"])
    g.box((0, 0, 1.05), (W - 0.04, 0.022, 0.08), m["glass_frost"])
    g.tube([(W / 2 - 0.12, -0.06, 0.6), (W / 2 - 0.12, -0.06, 1.5)], 0.014, m["steel"])
    g.tube([(W / 2 - 0.12, 0.06, 0.6), (W / 2 - 0.12, 0.06, 1.5)], 0.014, m["steel"])
    return [g.to_object("Door")]


def restroom_vanity():
    m = M()
    g = MB()
    W = 1.8
    g.box((0, 0.05, 0.85), (W, 0.5, 0.06), m["marble"], bev=0.008, seg=2)
    g.box((0, 0.1, 0.6), (W - 0.1, 0.4, 0.44), m["walnut"])
    for x in (-0.45, 0.45):
        g.cyl((x, 0.04, 0.9), 0.2, 0.08, m["ceramic"], r2=0.17, seg=32)
        g.tube([(x, 0.25, 0.88), (x, 0.25, 1.1), (x, 0.13, 1.12)], 0.01, m["chrome"])
    g.box((0, 0.29, 1.5), (W - 0.1, 0.02, 0.8), m["mirror"])
    g.box((0, 0.27, 1.92), (W - 0.1, 0.03, 0.02), m["led_white"])
    return [g.to_object("Vanity", uv_scale=1.0)]


def restroom_stall():
    m = M()
    g = MB()
    W, D, H = 1.0, 1.5, 2.0
    for s in (-1, 1):
        g.box((s * W / 2, 0, H / 2 + 0.15), (0.025, D, H), m["oak"], bev=0.004, seg=2)
        g.cyl((s * W / 2, -D / 2 + 0.05, 0.075), 0.02, 0.15, m["steel"])
    g.box((0, -D / 2, H / 2 + 0.15), (W - 0.03, 0.025, H), m["oak"], bev=0.004, seg=2)
    g.box((0.3, -D / 2 - 0.02, 1.15), (0.1, 0.02, 0.02), m["steel"])
    # wall-hung toilet
    g.box((0, D / 2 - 0.1, 0.55), (0.4, 0.12, 0.7), m["white"])
    g.sph((0, D / 2 - 0.33, 0.38), 0.2, m["ceramic"], scale=(0.9, 1.3, 0.55))
    g.box((0, D / 2 - 0.12, 1.0), (0.24, 0.02, 0.16), m["steel"])
    return [g.to_object("Stall", uv_scale=1.0)]


def bookshelf_wall():
    m = M()
    g, books = MB(), MB()
    W, D, H = 1.6, 0.38, 2.2
    for s in (-1, 1):
        g.box((s * (W / 2 - 0.015), 0, H / 2), (0.03, D, H), m["walnut"])
    g.box((0, 0.0, H / 2), (0.03, D, H), m["walnut"])
    for i in range(6):
        g.box((0, 0, 0.02 + i * (H - 0.04) / 5), (W, D, 0.03), m["walnut"])
    g.box((0, D / 2 - 0.01, H / 2), (W, 0.02, H), m["darkwood"])
    import random
    rnd = random.Random(7)
    pal = ["#4b2f8f", "#efeef3", "#2b2342", "#a78bfa", "#8a8796", "#c9a35b", "#1b1a21"]
    for shelf in range(5):
        z0 = 0.035 + shelf * (H - 0.04) / 5
        for half in (-1, 1):
            x = half * 0.03 + (0.02 if half > 0 else -W / 2 + 0.05)
            end = x + W / 2 - 0.12
            while x < end:
                if rnd.random() < 0.1:
                    x += 0.12
                    continue
                w = 0.025 + rnd.random() * 0.03
                h = 0.22 + rnd.random() * 0.12
                books.box((x + w / 2, -0.02, z0 + h / 2), (w, 0.24, h), mat(f"Book{pal.index(c) if (c := rnd.choice(pal)) else 0}", c, rough=0.6), bev=0.003, seg=1)
                x += w + 0.002
    return [g.to_object("Bookshelf", uv_scale=1.0), books.to_object("Books")]


def cabinet_filing():
    m = M()
    g = MB()
    g.box((0, 0, 0.36), (0.8, 0.5, 0.72), m["white"], bev=0.008, seg=2)
    for z in (0.18, 0.54):
        g.box((0, -0.251, z), (0.78, 0.004, 0.34), m["white"])
        g.box((0, -0.262, z + 0.12), (0.22, 0.016, 0.012), m["steel"], bev=0.004, seg=2)
    g.box((0, 0, 0.725), (0.82, 0.52, 0.012), m["oak"])
    return [g.to_object("Filing", uv_scale=1.0)]


def lamp_floor():
    m = M()
    g = MB()
    g.cyl((0, 0, 0.012), 0.17, 0.024, m["marble"], seg=40)
    g.cyl((0, 0, 0.75), 0.011, 1.45, m["gold"], seg=12)
    g.cyl((0, 0, 1.5), 0.21, 0.32, m["shade"], r2=0.15, seg=40, caps=False)
    g.cyl((0, 0, 1.36), 0.05, 0.03, m["gold"], seg=16)
    return [g.to_object("FloorLamp")]


def rug_prayer():
    m = M()
    g = MB()
    red = mat("RugRed", color="#6e2433", tex="poly_wool_herringbone", normal_only=True, rough=1.0)
    gold = mat("RugGold", color="#b8924a", tex="poly_wool_herringbone", normal_only=True, rough=1.0)
    g.box((0, 0, 0.005), (0.8, 1.3, 0.01), red, bev=0.003, seg=1)
    g.box((0, 0, 0.0105), (0.7, 1.2, 0.001), gold)
    g.box((0, 0, 0.0115), (0.62, 1.12, 0.001), red)
    for i in range(3):
        g.box((0, -0.35 + i * 0.12, 0.0125), (0.4 - i * 0.1, 0.03, 0.001), gold)
    g.box((0, 0.4, 0.0125), (0.22, 0.22, 0.001), gold, rot=(0, 0, PI / 4))
    return [g.to_object("PrayerRug", uv_scale=0.5)]


def cabinet_low():
    m = M()
    g = MB()
    g.box((0, 0, 0.42), (1.2, 0.48, 0.72), m["walnut"], bev=0.008, seg=2)
    g.box((0, 0, 0.8), (1.22, 0.5, 0.03), m["marble"], bev=0.004, seg=2)
    for x in (-0.3, 0.3):
        g.box((x, -0.241, 0.42), (0.59, 0.004, 0.68), m["walnut"])
        g.box((x + (0.26 if x < 0 else -0.26), -0.252, 0.46), (0.012, 0.016, 0.22), m["gold"], bev=0.004, seg=2)
    for x in (-0.55, 0.55):
        for y in (-0.19, 0.19):
            g.box((x, y, 0.03), (0.03, 0.03, 0.06), m["black_metal"])
    return [g.to_object("CabinetLow", uv_scale=1.0)]


def art_image(name, palette, seed):
    """Original abstract artwork (layered soft circles + bands), generated procedurally."""
    import random
    if name in bpy.data.images:
        return bpy.data.images[name]
    W, H = 384, 512
    rnd = random.Random(seed)
    img = bpy.data.images.new(name, W, H)
    bg = palette[0]
    px = [0.0] * (W * H * 4)
    circles = [(rnd.uniform(0.15, 0.85) * W, rnd.uniform(0.15, 0.85) * H, rnd.uniform(60, 170), palette[1 + i % (len(palette) - 1)]) for i in range(5)]
    for y in range(H):
        for x in range(W):
            t = y / H
            c = [bg[k] * (0.85 + 0.25 * t) for k in range(3)]
            for cx, cy, r, col in circles:
                d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
                if d < r:
                    a = 0.55 * (1 - d / r) ** 0.6
                    c = [c[k] * (1 - a) + col[k] * a for k in range(3)]
            if abs(y - H * 0.62) < 2:
                c = [0.85, 0.75, 0.55]
            i = (y * W + x) * 4
            px[i:i + 4] = [c[0], c[1], c[2], 1.0]
    img.pixels = px
    img.pack()
    return img


def art_frame(variant=1):
    m = M()
    pal = {1: [(0.05, 0.04, 0.1), (0.45, 0.25, 0.95), (0.8, 0.65, 1.0), (0.2, 0.12, 0.45)],
           2: [(0.92, 0.89, 0.84), (0.55, 0.36, 0.95), (0.85, 0.6, 0.35), (0.25, 0.2, 0.35)]}[variant]
    canvas = mat(f"Artwork{variant}", color="#ffffff", rough=0.8, emit_image=art_image(f"art_{variant}", pal, 11 * variant), emit_strength=0.08)
    g = MB()
    W, H = (0.8, 1.05) if variant == 1 else (1.2, 0.85)
    g.box((0, 0.02, H / 2), (W, 0.035, H), m["black_metal"] if variant == 1 else m["oak"], bev=0.004, seg=2)
    g.box((0, 0.0, H / 2), (W - 0.06, 0.006, H - 0.06), m["white"])
    ob = g.to_object("Frame")
    c = MB()
    c.box((0, -0.004, H / 2), (W - 0.16, 0.004, H - 0.16), canvas)
    cv = c.to_object("Canvas")
    # map UVs of the canvas to the full image (box UV is world-scaled)
    me = cv.data
    uv = me.uv_layers.active.data
    xs = [v.co.x for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = ((v.x - min(xs)) / (max(xs) - min(xs)), (v.z - min(zs)) / (max(zs) - min(zs)))
    return [ob, cv]


# ───────────────────────── modern seating & tables (replace the classic Poly Haven pieces) ─────────────────────────
# Same asset ids so existing office layouts keep working; seat heights match the seat metadata (0.45 m sofas).
# Blender space: front = -Y (exports as glTF +Z, the seats' facing 0).

def _sofa(W, D, H, n, fabric, legs="oak"):
    m = M()
    g, up = MB(), MB()
    lh, arm, back = 0.13, 0.15, 0.17
    up.box2((-W / 2, -D / 2, lh), (W / 2, D / 2, 0.30), m[fabric], bev=0.02, seg=3)  # base
    for s in (-1, 1):  # slim straight arms
        up.box((s * (W / 2 - arm / 2), 0, (lh + 0.60) / 2), (arm, D, 0.60 - lh), m[fabric], bev=0.035, seg=4)
    inner = W - 2 * arm
    up.box((0, D / 2 - back / 2, (0.30 + H) / 2), (inner, back, H - 0.30), m[fabric], bev=0.04, seg=4)
    cw = inner / n
    for k in range(n):  # seat + back cushions
        x = -inner / 2 + cw * (k + 0.5)
        up.box((x, -0.02 - back / 2 + 0.02, 0.375), (cw - 0.012, D - back - 0.02, 0.15), m[fabric], bev=0.045, seg=4)
        up.box((x, D / 2 - back - 0.055, 0.45 + (H - 0.52) / 2), (cw - 0.03, 0.12, H - 0.52), m[fabric], bev=0.05, seg=4, rot=(-0.14, 0, 0))
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * (W / 2 - 0.07), sy * (D / 2 - 0.07)
            if legs == "oak":
                g.cyl((x, y, lh / 2), 0.022, lh, m["oak"], seg=16, r2=0.016)
            else:
                g.cyl((x, y, lh / 2), 0.012, lh, m["black_metal"], seg=12)
    return [up.to_object("SofaUpholstery", uv_scale=0.5), g.to_object("SofaLegs")]


def sofa_modern_2seat():
    return _sofa(1.60, 0.70, 0.80, 2, "fab_warm", "oak")


def sofa_modern_low():
    return _sofa(1.80, 0.82, 0.74, 2, "fab_teal", "oak")


def sofa_modular_3seat():
    return _sofa(2.72, 0.92, 0.82, 3, "fab_char", "metal")


def ottoman_block():
    m = M()
    up, g = MB(), MB()
    up.box((0, 0, 0.25), (0.86, 0.60, 0.36), m["fab_mustard"], bev=0.06, seg=5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.cyl((sx * 0.36, sy * 0.23, 0.035), 0.02, 0.07, m["oak"], seg=14, r2=0.016)
    return [up.to_object("OttomanTop", uv_scale=0.5), g.to_object("OttomanLegs")]


def lounge_armchair():
    """Low modern lounge chair: oak side frames, teal cushions, gentle recline."""
    m = M()
    wood, up = MB(), MB()
    W, D = 0.80, 0.76
    for s in (-1, 1):
        x = s * (W / 2 - 0.03)
        wood.tube([(x, -D / 2 + 0.04, 0.0), (x, -D / 2 + 0.06, 0.58), (x, D / 2 - 0.10, 0.58)], 0.022, m["oak"], seg=12)
        wood.tube([(x, D / 2 - 0.04, 0.0), (x, D / 2 - 0.08, 0.30)], 0.022, m["oak"], seg=12)
        wood.tube([(x, -D / 2 + 0.05, 0.22), (x, D / 2 - 0.06, 0.22)], 0.018, m["oak"], seg=10)
    up.box((0, -0.03, 0.34), (W - 0.12, D - 0.16, 0.14), m["fab_teal"], bev=0.045, seg=4)
    up.box((0, D / 2 - 0.13, 0.66), (W - 0.12, 0.13, 0.62), m["fab_teal"], bev=0.05, seg=4, rot=(-0.22, 0, 0))
    return [wood.to_object("ArmchairFrame"), up.to_object("ArmchairCushions", uv_scale=0.5)]


def chair_shell():
    """Modern upholstered dining chair: sage seat and back pad on a slim oak frame."""
    m = M()
    up, wood = MB(), MB()
    for sx in (-1, 1):
        wood.tube([(sx * 0.20, -0.20, 0.0), (sx * 0.19, -0.19, 0.42)], 0.016, m["oak"], seg=12)  # front legs
        wood.tube([(sx * 0.20, 0.22, 0.0), (sx * 0.19, 0.19, 0.42), (sx * 0.19, 0.23, 0.84)], 0.016, m["oak"], seg=12)  # back legs → posts
    wood.box((0, 0.225, 0.80), (0.40, 0.024, 0.07), m["oak"], bev=0.008, seg=2, rot=(-0.12, 0, 0))  # top rail
    wood.box((0, 0.0, 0.405), (0.40, 0.40, 0.03), m["oak"], bev=0.006, seg=2)  # seat frame
    up.box((0, -0.01, 0.445), (0.46, 0.44, 0.06), m["fab_sage"], bev=0.025, seg=4)  # seat pad (top 0.475)
    up.box((0, 0.205, 0.64), (0.42, 0.05, 0.26), m["fab_sage"], bev=0.022, seg=4, rot=(-0.12, 0, 0))  # back pad
    return [up.to_object("DiningChairPads", uv_scale=0.5), wood.to_object("DiningChairFrame", uv_scale=0.6)]


def table_round_modern():
    """Round dining table: oak top on a black tulip pedestal (seats four)."""
    m = M()
    top, base = MB(), MB()
    top.cyl((0, 0, 0.742), 0.66, 0.036, m["oak"], seg=64)
    base.cyl((0, 0, 0.012), 0.30, 0.024, m["black_metal"], seg=48)
    base.cyl((0, 0, 0.36), 0.05, 0.68, m["black_metal"], seg=24, r2=0.035)
    base.cyl((0, 0, 0.705), 0.16, 0.03, m["black_metal"], seg=32)
    return [top.to_object("TableTop", uv_scale=0.7), base.to_object("TableBase")]


def bar_stool_modern():
    """Counter stool: round upholstered seat, black splayed legs, footrest ring."""
    m = M()
    up, met = MB(), MB()
    up.cyl((0, 0, 0.735), 0.19, 0.05, m["fab_char"], seg=40)
    met.cyl((0, 0, 0.70), 0.17, 0.02, m["black_metal"], seg=32)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        met.tube([(math.cos(a) * 0.22, math.sin(a) * 0.22, 0.0), (math.cos(a) * 0.13, math.sin(a) * 0.13, 0.70)], 0.013, m["black_metal"], seg=10)
    ring = [(math.cos(t) * 0.185, math.sin(t) * 0.185, 0.27) for t in (2 * math.pi * i / 32 for i in range(33))]
    met.tube(ring, 0.009, m["black_metal"], seg=8)
    return [up.to_object("StoolSeat", uv_scale=0.4), met.to_object("StoolFrame")]


def books_modern():
    """Row of contemporary hardcovers in the office palette with a black metal bookend."""
    m = M()
    cols = ["#1f3a5f", "#4f7a80", "#c39a43", "#b4553f", "#ebe5db", "#5b5f68", "#8d9f88", "#2b2f36"]
    g = MB()
    x, i = -0.26, 0
    rnd = [0.21, 0.235, 0.19, 0.225, 0.2, 0.24, 0.215, 0.185, 0.23, 0.205, 0.22, 0.195]
    thick = [0.03, 0.042, 0.026, 0.036, 0.03, 0.045, 0.028, 0.034, 0.038, 0.027, 0.032, 0.04]
    for h, t in zip(rnd, thick):
        c = cols[i % len(cols)]
        g.box((x + t / 2, 0, h / 2), (t - 0.002, 0.15, h), mat(f"Book{i}", color=c, rough=0.6), bev=0.003, seg=1)
        x += t; i += 1
    g.box((x + 0.004, 0, 0.09), (0.008, 0.14, 0.18), m["black_metal"])
    g.box((x + 0.045, 0, 0.003), (0.09, 0.14, 0.006), m["black_metal"])
    return [g.to_object("Books")]


# ───────────────────────── new modern pieces: phone booth, bean bag, pendant lamp ─────────────────────────

def phone_booth():
    """Single-person acoustic booth: charcoal felt shell, teal lining, glass door, oak shelf, LED ceiling panel, stool."""
    m = M()
    shell, lining, glass, frame, wood, led = MB(), MB(), MB(), MB(), MB(), MB()
    W, D, H, t = 1.0, 1.0, 2.2, 0.06
    shell.box((0, D / 2 - t / 2, H / 2), (W, t, H), m["fab_char"], bev=0.012, seg=2)  # back
    for s in (-1, 1):
        shell.box((s * (W / 2 - t / 2), 0, H / 2), (t, D, H), m["fab_char"], bev=0.012, seg=2)  # sides
    shell.box((0, 0, H - 0.05), (W, D, 0.10), m["fab_char"], bev=0.015, seg=2)  # roof
    frame.box((0, 0, 0.025), (W, D, 0.05), m["black_metal"])  # plinth
    lining.box((0, D / 2 - t - 0.012, 1.15), (W - 2 * t - 0.02, 0.024, 1.9), m["fab_teal"], bev=0.006, seg=2)
    for s in (-1, 1):
        lining.box((s * (W / 2 - t - 0.012), 0.02, 1.15), (0.024, D - t - 0.06, 1.9), m["fab_teal"], bev=0.006, seg=2)
    # glass door with black frame + vertical bar handle
    glass.box((0, -D / 2 + 0.02, 1.1), (W - 2 * t - 0.02, 0.012, 2.0), m["glass"])
    for z in (0.08, 2.11):
        frame.box((0, -D / 2 + 0.02, z), (W - 2 * t, 0.04, 0.04), m["black_metal"])
    for s in (-1, 1):
        frame.box((s * (W / 2 - t - 0.01), -D / 2 + 0.02, 1.1), (0.03, 0.04, 2.06), m["black_metal"])
    frame.cyl((W / 2 - t - 0.09, -D / 2 - 0.01, 1.05), 0.012, 0.55, m["black_metal"], seg=12)
    wood.box((0, D / 2 - t - 0.16, 1.02), (W - 2 * t - 0.04, 0.30, 0.035), m["oak"], bev=0.008, seg=2)  # shelf desk
    wood.cyl((0, -0.05, 0.24), 0.17, 0.05, m["oak"], seg=32)  # stool seat
    frame.cyl((0, -0.05, 0.11), 0.025, 0.2, m["black_metal"], seg=12)
    frame.cyl((0, -0.05, 0.06), 0.14, 0.012, m["black_metal"], seg=24)
    led.box((0, 0.0, H - 0.105), (W - 2 * t - 0.12, D - t - 0.2, 0.012), m["led_white"])
    return [shell.to_object("BoothShell", uv_scale=0.5), lining.to_object("BoothLining", uv_scale=0.5), glass.to_object("BoothGlass"),
            frame.to_object("BoothFrame"), wood.to_object("BoothWood", uv_scale=0.6), led.to_object("BoothLight")]


def bean_bag():
    """Soft bean bag; colour via the BeanFabric material option (cream base, tinted per choice)."""
    m = M()
    fab = mat("BeanFabric", color="#efe9dc", tex="fabric_pattern_05", normal_only=True, rough=0.95)
    g = MB()
    g.sph((0, -0.02, 0.22), 0.43, fab, scale=(1.0, 1.06, 0.52), sub=4)  # seat
    g.sph((0, 0.17, 0.38), 0.4, fab, scale=(0.98, 0.62, 0.92), sub=4)  # back, merged into the seat
    g.sph((0, -0.05, 0.3), 0.3, fab, scale=(1.0, 0.9, 0.35), sub=3)  # sunken seat cushion
    del m
    return [g.to_object("BeanBag", uv_scale=0.4)]


def lamp_pendant():
    """Pendant: black dome shade with brass inside, warm bulb, cord and ceiling canopy (hangs 0.95 m)."""
    m = M()
    g, glow = MB(), MB()
    g.cyl((0, 0, 0.94), 0.06, 0.02, m["black_metal"], seg=24)  # canopy
    g.cyl((0, 0, 0.6), 0.004, 0.68, m["black_metal"], seg=8)  # cord
    g.cyl((0, 0, 0.25), 0.035, 0.04, m["black_metal"], seg=16)  # socket cap
    g.cyl((0, 0, 0.11), 0.24, 0.2, m["black_metal"], r2=0.05, seg=48, caps=False)  # dome (outside)
    g.cyl((0, 0, 0.112), 0.236, 0.196, m["gold"], r2=0.047, seg=48, caps=False)  # brass lining
    glow.sph((0, 0, 0.1), 0.055, m["shade"], sub=3)
    return [g.to_object("PendantLamp"), glow.to_object("PendantBulb")]


# ───────────────────────── modern replacements for the remaining vintage Poly Haven pieces ─────────────────────────

def lounge_tub_chair():
    """Tub lounge chair: cream boucle barrel shell wrapping a deep seat cushion, slim black legs (seat top 0.42)."""
    m = M()
    up, leg = MB(), MB()
    R, n = 0.37, 13
    for i in range(n):
        th = math.radians(-112 + 224 * i / (n - 1))
        x, y = R * math.sin(th), R * math.cos(th) + 0.02
        h = 0.60 + 0.17 * max(0.0, math.cos(th)) ** 0.8  # taller at the back, lower arms
        up.box((x, y, (0.2 + h) / 2), (2 * R * math.sin(math.radians(224 / (n - 1)) / 2) + 0.05, 0.12, h - 0.2), m["fab_warm"], bev=0.05, seg=4, rot=(0, 0, -th))
    up.cyl((0, 0.0, 0.27), 0.36, 0.14, m["fab_warm"], seg=48)  # seat base
    up.cyl((0, -0.03, 0.385), 0.31, 0.07, m["fab_warm"], seg=48)  # seat cushion (top ≈ 0.42)
    for sx in (-1, 1):
        for sy in (-1, 1):
            leg.cyl((sx * 0.24, sy * 0.24 + 0.01, 0.1), 0.014, 0.2, m["black_metal"], seg=12, r2=0.01)
    return [up.to_object("TubChairUpholstery", uv_scale=0.5), leg.to_object("TubChairLegs")]


def side_table_round():
    """Round side table: oak top on a black steel pedestal with a disc foot."""
    m = M()
    top, base = MB(), MB()
    top.cyl((0, 0, 0.515), 0.24, 0.03, m["oak"], seg=48)
    base.cyl((0, 0, 0.26), 0.018, 0.5, m["black_metal"], seg=16)
    base.cyl((0, 0, 0.008), 0.17, 0.016, m["black_metal"], seg=40)
    base.cyl((0, 0, 0.492), 0.08, 0.016, m["black_metal"], seg=24)
    return [top.to_object("SideTableTop", uv_scale=0.6), base.to_object("SideTableBase")]


def coffee_table_marble_modern():
    """Low square coffee table: bevelled white stone slab on a black steel sled frame with an oak lower shelf."""
    m = M()
    top, frame, wood = MB(), MB(), MB()
    W, H = 1.05, 0.38
    stone = mat("WhiteStone", color="#e9e6e0", rough=0.22, coat=0.35)
    top.box((0, 0, H - 0.02), (W, W, 0.04), stone, bev=0.012, seg=3)
    for s in (-1, 1):
        x = s * (W / 2 - 0.06)
        frame.tube([(x, -W / 2 + 0.06, 0.01), (x, W / 2 - 0.06, 0.01)], 0.012, m["black_metal"], seg=10)  # runners
        for sy in (-1, 1):
            frame.tube([(x, sy * (W / 2 - 0.06), 0.01), (x, sy * (W / 2 - 0.06), H - 0.04)], 0.012, m["black_metal"], seg=10)
        frame.tube([(x, -W / 2 + 0.06, H - 0.04), (x, W / 2 - 0.06, H - 0.04)], 0.012, m["black_metal"], seg=10)
    for sy in (-1, 1):
        frame.tube([(-W / 2 + 0.06, sy * (W / 2 - 0.06), H - 0.04), (W / 2 - 0.06, sy * (W / 2 - 0.06), H - 0.04)], 0.012, m["black_metal"], seg=10)
    wood.box((0, 0, 0.12), (W - 0.16, W - 0.2, 0.025), m["oak"], bev=0.006, seg=2)
    for s in (-1, 1):
        frame.tube([(s * (W / 2 - 0.06), 0, 0.12), (s * (W / 2 - 0.08), 0, 0.12)], 0.01, m["black_metal"], seg=8)
    return [top.to_object("CoffeeTableTop", uv_scale=0.8), frame.to_object("CoffeeTableFrame"), wood.to_object("CoffeeTableShelf", uv_scale=0.6)]


def coffee_station_cart():
    """Mobile coffee station: white lacquer cabinet with oak worktop on black castors, espresso machine,
    grinder, cup stack and a black back panel with a small menu screen. Baristas stand at the front (−Y)."""
    m = M()
    cab, wood, met, app, cer = MB(), MB(), MB(), MB(), MB()
    W, D, H = 1.5, 0.6, 0.9
    cab.box((0, 0, 0.09 + (H - 0.12) / 2), (W, D, H - 0.12), m["white"], bev=0.012, seg=2)
    for x in (-W / 4, W / 4):  # door split + slim black pulls
        cab.box((x + (0.01 if x < 0 else -0.01), -D / 2 - 0.001, 0.5), (0.004, 0.004, 0.62), m["grey"])
        met.box((x - 0.06 if x < 0 else x + 0.06, -D / 2 - 0.012, 0.62), (0.012, 0.02, 0.2), m["black_metal"])
    wood.box((0, 0, H - 0.015), (W + 0.04, D + 0.04, 0.03), m["oak"], bev=0.006, seg=2)
    met.box((0, 0, 0.075), (W - 0.02, D - 0.02, 0.03), m["black_metal"])
    for sx in (-1, 1):
        for sy in (-1, 1):
            met.cyl((sx * (W / 2 - 0.08), sy * (D / 2 - 0.08), 0.03), 0.03, 0.035, m["rubber"], seg=16)
    # back panel with menu screen and a rail for cups
    met.box((0, D / 2 - 0.02, H + 0.28), (W, 0.03, 0.56), m["black_metal"], bev=0.004, seg=1)
    met.box((0.42, D / 2 - 0.04, H + 0.36), (0.5, 0.004, 0.28), screen("dash"))
    met.cyl((-0.2, D / 2 - 0.08, H + 0.44), 0.008, 0.9, m["steel"], seg=8, rot=(0, PI / 2, 0))
    # espresso machine
    z0 = H
    app.box((-0.3, 0.02, z0 + 0.2), (0.5, 0.4, 0.4), m["steel"], bev=0.025, seg=3)
    app.box((-0.3, -0.18, z0 + 0.34), (0.44, 0.01, 0.08), m["plastic_black"])
    for x in (-0.4, -0.2):
        app.cyl((x, -0.12, z0 + 0.27), 0.04, 0.05, m["chrome"])
        app.box((x, -0.22, z0 + 0.255), (0.025, 0.14, 0.02), m["plastic_black"], bev=0.008, seg=2)
        cer.cyl((x, -0.13, z0 + 0.05), 0.035, 0.08, m["ceramic"], r2=0.042)
    app.box((-0.3, -0.12, z0 + 0.01), (0.46, 0.2, 0.02), m["black_metal"])
    # grinder
    app.box((0.12, 0.05, z0 + 0.14), (0.16, 0.2, 0.28), m["plastic_black"], bev=0.02, seg=2)
    app.cyl((0.12, 0.05, z0 + 0.36), 0.07, 0.16, m["glass_frost"], r2=0.05)
    # cups and a small plant
    for i in range(3):
        for j in range(2):
            cer.cyl((0.38 + i * 0.1, -0.12 + j * 0.1, z0 + 0.045), 0.04, 0.09, m["ceramic"], r2=0.034)
    cer.cyl((0.62, 0.12, z0 + 0.07), 0.06, 0.14, m["planter"], seg=20)
    g = MB()
    g.sph((0.62, 0.12, z0 + 0.2), 0.08, mat("Leaf", color="#4f7f4a", rough=0.8), sub=2)
    return [cab.to_object("CartCabinet", uv_scale=0.6), wood.to_object("CartTop", uv_scale=0.6), met.to_object("CartMetal"),
            app.to_object("CartAppliances"), cer.to_object("CartCups"), g.to_object("CartPlant")]


ASSETS = {
    # id: (builder, name, category)
    "desk-reception": (desk_reception, "Marble Reception Desk", "desks"),
    "sign-nexxus": (sign_nexxus, "Nexxus Illuminated Wall Logo", "decorations"),
    "lamp-floor-arc": (lamp_floor_arc, "Arc Floor Lamp", "lighting"),
    "planter-tree": (planter_tree_tall, "Indoor Tree Planter", "plants"),
    "rug-lounge": (rug_lounge, "Lounge Rug", "decorations"),
    "led-strip": (led_strip, "LED Wall Strip", "lighting"),
    "desk-standard": (desk_standard, "Oak Workstation Desk", "desks"),
    "desk-standing": (desk_standing, "Standing Desk", "desks"),
    "desk-executive": (desk_executive, "Walnut Executive Desk", "desks"),
    "chair-office": (chair_office, "Ergonomic Office Chair", "chairs"),
    "chair-conference": (lambda: chair_office(True), "Leather Conference Chair", "chairs"),
    "chair-visitor": (chair_visitor, "Cantilever Visitor Chair", "chairs"),
    "computer-setup": (lambda: computer_setup(1), "27\" Monitor, Keyboard & Mouse", "computers"),
    "computer-dual": (lambda: computer_setup(2), "Dual-Monitor Setup", "computers"),
    "computer-triple": (lambda: computer_setup(3), "Triple-Monitor Setup", "computers"),
    "desktop-pc": (desktop_pc, "Desktop Tower PC", "computers"),
    "laptop-modern": (laptop_modern, "Laptop", "computers"),
    "headphones": (headphones, "Headphones", "electronics"),
    "trash-bin": (trash_bin, "Trash Bin", "storage"),
    "table-meeting": (table_meeting, "Conference Table", "desks"),
    "whiteboard": (whiteboard, "Glass Whiteboard", "decorations"),
    "display-presentation": (display_presentation, "Presentation Display", "electronics"),
    "billiard-table": (billiard_table, "Billiard Table", "entertainment"),
    "cue-rack": (cue_rack, "Billiard Cue Rack", "entertainment"),
    "counter-kitchen": (counter_kitchen, "Kitchen Counter with Sink", "kitchen"),
    "kitchen-upper": (kitchen_upper, "Upper Kitchen Cabinets", "kitchen"),
    "refrigerator": (refrigerator, "Refrigerator", "kitchen"),
    "microwave": (microwave_modern, "Microwave", "kitchen"),
    "coffee-machine": (coffee_machine, "Espresso Machine", "kitchen"),
    "water-dispenser": (water_dispenser, "Water Dispenser", "kitchen"),
    "server-rack": (server_rack, "Server Rack", "electronics"),
    "elevator": (elevator, "Elevator Doors", "architecture"),
    "staircase": (staircase, "Staircase", "architecture"),
    "door-glass": (door_glass, "Glass Door", "doors"),
    "restroom-vanity": (restroom_vanity, "Restroom Vanity", "architecture"),
    "restroom-stall": (restroom_stall, "Restroom Stall", "architecture"),
    "bookshelf": (bookshelf_wall, "Walnut Bookshelf", "storage"),
    "cabinet-filing": (cabinet_filing, "Filing Cabinet", "storage"),
    "lamp-floor": (lamp_floor, "Brass Floor Lamp", "lighting"),
    "rug-prayer": (rug_prayer, "Prayer Rug", "decorations"),
    "cabinet-low": (cabinet_low, "Walnut Credenza", "storage"),
    "art-abstract-1": (lambda: art_frame(1), "Framed Abstract Art (Portrait)", "decorations"),
    "art-abstract-2": (lambda: art_frame(2), "Framed Abstract Art (Landscape)", "decorations"),
    # modern replacements for the former classic Poly Haven pieces (same ids → layouts unchanged)
    "sofa-classic": (sofa_modern_2seat, "Fabric Sofa (2-seat)", "sofas"),
    "sofa-modern": (sofa_modern_low, "Low Teal Sofa", "sofas"),
    "sofa-lounge": (sofa_modular_3seat, "Modular Sofa (3-seat)", "sofas"),
    "ottoman": (ottoman_block, "Upholstered Ottoman", "sofas"),
    "armchair-classic": (lounge_armchair, "Oak Lounge Armchair", "chairs"),
    "chair-dining": (chair_shell, "Upholstered Dining Chair", "chairs"),
    "table-dining-round": (table_round_modern, "Round Oak Dining Table", "tables"),
    "bar-stool": (bar_stool_modern, "Counter Stool", "chairs"),
    "books-encyclopedia": (books_modern, "Book Set", "decorations"),
    "phone-booth": (phone_booth, "Acoustic Phone Booth", "architecture"),
    "bean-bag": (bean_bag, "Bean Bag", "sofas"),
    "lamp-pendant": (lamp_pendant, "Pendant Lamp", "lighting"),
    # second pass: the remaining vintage-looking Poly Haven pieces (same ids → layouts unchanged)
    "armchair-midcentury": (lounge_tub_chair, "Boucle Tub Lounge Chair", "chairs"),
    "table-side": (side_table_round, "Round Side Table", "tables"),
    "table-coffee-marble": (coffee_table_marble_modern, "Stone-Top Coffee Table", "tables"),
    "coffee-cart": (coffee_station_cart, "Coffee Station Cart", "kitchen"),
}

if __name__ == "__main__":
    only = set(ARGS)
    for aid, (fn, name, cat) in ASSETS.items():
        if only and aid not in only:
            continue
        nx.clear_scene()
        nm._MATS.clear()
        objs = fn()
        objs = [o for o in objs if o.type == "MESH"]
        mn, mx = nx.bake_and_normalize(objs)
        size = mx - mn
        tris = nx.tri_count(objs)
        nx.render_thumbnail(objs, os.path.join(BUILD, "thumbnails", aid + ".png"))
        nx.export_glb(objs, os.path.join(BUILD, "raw", aid + ".glb"), aid)
        nx.write_report(os.path.join(BUILD, "report.json"), {
            "id": aid, "source": "custom", "name": name, "category": cat, "triangles": tris,
            "dimensions": {"width": round(size.x, 3), "depth": round(size.y, 3), "height": round(size.z, 3)},
            "meshes": len(objs), "materials": len({m for o in objs for m in o.data.materials if m}),
        })
        print(f"NX_DONE {aid} tris={tris} size={size.x:.2f}x{size.y:.2f}x{size.z:.2f}")
