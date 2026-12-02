"""Build the original pharmacy miniature. Run with Blender --background --python."""
from collections import defaultdict
from functools import lru_cache
from math import cos, pi, sin
from pathlib import Path
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Vector


OUT = Path(__file__).resolve().parents[1] / "public" / "models"
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

COLORS = {
    "porcelain": "F2F4DF", "cream": "FFF2CD", "ivory": "F8F5E7",
    "mint": "97D7BE", "mintlight": "C4E9CF", "seagreen": "3A8E7C",
    "teal": "22756B", "deep": "1F524D", "navy": "374953",
    "wood": "C48754", "honey": "E6B67F", "oak": "F2CEA0",
    "terra": "D47753", "peach": "F6AF88", "coral": "ED866E",
    "yellow": "F5C75A", "blue": "7CA8BB", "lilac": "B6A6C6",
    "leaf": "568762", "lime": "A0BE73", "forest": "306C5A",
    "aqua": "ADDED9", "sky": "C7E8E5", "pavement": "E0CFB8",
    "grout": "B9BCA9", "silver": "9FB8AF", "darkwood": "805B47",
    "hair": "513E38", "skin": "E6AF8D", "skin2": "C8896B",
    "denim": "5F788A", "white": "FAF8EE", "shadow": "B6B6A2",
    "umber": "8C5D39", "blush": "DD9880", "gold": "DCA54B",
}
materials = {}
parts = defaultdict(lambda: [[], [], []])
group = "Interior"
rng = random.Random(429)
pivots = {}


def linear(c):
    c = int(c, 16) / 255
    return c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4


for name, color in COLORS.items():
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*[linear(color[i:i+2]) for i in (0, 2, 4)], 1)
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = .78
    materials[name] = mat


def put(points, faces, pos, color, rotation=None):
    vertices, polygons, shades = parts[group]
    start = len(vertices)
    origin = Vector(pos)
    matrix = Euler(rotation).to_matrix() if rotation else None
    vertices.extend(tuple(origin + (matrix @ Vector(v) if matrix else Vector(v))) for v in points)
    polygons.extend(tuple(start + i for i in f) for f in faces)
    shades.extend([color] * len(faces))


@lru_cache(maxsize=None)
def bevel_box(size, radius):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        for i, s in enumerate(size):
            v.co[i] *= s
    if radius:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(radius, min(size) * .42),
                        segments=2 if radius > .04 else 1, affect="EDGES")
    bm.verts.index_update()
    result = ([tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces])
    bm.free()
    return result


def box(pos, size, color, r=.02, rot=None):
    put(*bevel_box(tuple(round(x, 3) for x in size), r), pos, color, rot)


def cyl(pos, bottom, top, height, color, sides=12, rot=None):
    points = [(radius*cos(i*2*pi/sides), radius*sin(i*2*pi/sides), z)
              for radius, z in ((bottom, -height/2), (top, height/2)) for i in range(sides)]
    faces = [tuple(reversed(range(sides))), tuple(range(sides, 2*sides))]
    faces += [(i, (i+1) % sides, (i+1) % sides+sides, i+sides) for i in range(sides)]
    put(points, faces, pos, color, rot)


def oval(pos, size, color, rot=None, rings=6, n=12):
    points = [(0, 0, -size[2])]
    for j in range(1, rings):
        t = pi*j/rings-pi/2
        for i in range(n):
            a = 2*pi*i/n
            points.append((size[0]*cos(t)*cos(a), size[1]*cos(t)*sin(a), size[2]*sin(t)))
    end = len(points)
    points.append((0, 0, size[2]))
    faces = [(0, 1+(i+1)%n, 1+i) for i in range(n)]
    for j in range(rings-2):
        for i in range(n):
            a=1+j*n+i
            b=1+j*n+(i+1)%n
            faces.append((a, b, b+n, a+n))
    faces.extend((end-n+i, end-n+(i+1)%n, end) for i in range(n))
    put(points, faces, pos, color, rot)


def cross(x, y, z, scale, color):
    box((x,y,z),(scale,.095,scale*.33),color,.025)
    box((x,y,z),(scale*.33,.10,scale),color,.025)


def plant(x, y, z, s=1):
    cyl((x,y,z+.23*s),.20*s,.29*s,.46*s,"terra")
    cyl((x,y,z+.44*s),.30*s,.30*s,.07*s,"peach")
    cyl((x,y,z+.48*s),.25*s,.25*s,.025*s,"darkwood")
    for i in range(10):
        a = i*2.399
        size = (.105*s,.11*s,(.31 + .08*(i%3))*s)
        oval((x+cos(a)*.17*s, y+sin(a)*.17*s,z+(.68+.065*(i%3))*s),
             size,["leaf","lime","forest"][i%3],(0,.48,a),rings=5,n=7)


# Layered foundation and a grouted terrazzo floor.
box((0,0,-.39),(7.96,6.28,.24),"deep",.15)
box((0,0,-.22),(7.94,6.26,.26),"honey",.13)
box((0,0,-.09),(7.88,6.20,.16),"grout",.09)
for ix in range(9):
    for iy in range(7):
        x, y = (ix-4)*.86, (iy-3)*.86
        box((x,y,.007),(.847,.847,.09),("porcelain","ivory")[(ix+iy)%2],.014)
for x in (-2.6,-.9,.9,2.6):
    box((x,-3.122,-.27),(.28,.022,.045),"oak",.008)

# Two cutaway walls have thick, painted trim and a real shop window.
box((0,2.88,1.57),(7.84,.19,3.15),"mintlight",.06)
box((-3.81,0,1.57),(.18,5.88,3.15),"mintlight",.06)
box((0,2.83,3.18),(7.93,.31,.16),"teal",.04)
box((-3.79,-.065,3.174),(.30,5.81,.15),"teal",.04)
box((0,2.74,.21),(7.75,.12,.34),"seagreen",.025)
box((-3.68,-.03,.21),(.12,5.7,.34),"seagreen",.025)
for wy in (-2.76,1.48):
    box((-3.68,wy,1.55),(.15,.18,3.04),"seagreen",.02)
box((-3.65,-.72,1.83),(.17,3.66,1.78),"wood",.06)
box((-3.54,-.72,1.83),(.08,3.40,1.52),"aqua",.025)
for y in (-1.83,-.70,.43):
    box((-3.49,y,1.83),(.08,.055,1.48),"ivory",.009)
box((-3.47,-.72,1.98),(.10,3.4,.065),"ivory",.012)
box((-3.44,-.72,.91),(.42,3.83,.13),"oak",.03)
# Striped outside valance trim around the window.
for i in range(11):
    box((-3.45,-2.40+i*.34,2.83),(.41,.342,.16),"teal" if i%2==0 else "white",.015)
    box((-3.24,-2.40+i*.34,2.74),(.08,.32,.17),"seagreen" if i%2==0 else "cream",.04)

group="Shelf"
box((-.16,2.45,.48),(6.89,.69,.84),"oak",.055)
for i in range(9):
    x=-3.18+i*.756
    group="Drawer" if i==5 else "Shelf"
    box((x,2.083,.48),(.703,.09,.67),"honey" if i%3 else "mint",.027)
    box((x,2.024,.68),(.19,.045,.038),"gold",.008)
group="Shelf"
for left,right in [(-3.46,-1.40),(-1.34,.72),(.78,3.33)]:
    middle=(left+right)/2
    width=right-left
    box((middle,2.67,1.67),(width,.12,1.64),"mint",.01)
    for x in (left+.03,right-.03):
        box((x,2.40,1.60),(.095,.52,1.40),"oak",.018)
    for level in range(3):
        z=.94+level*.46
        box((middle,2.38,z),(width,.60,.075),"ivory",.012)
        # Tidy, differently printed medicine cartons with stripe and label.
        x=left+.15
        while x < right-.23:
            w=rng.choice([.18,.22,.26])
            h=rng.choice([.25,.30,.33])
            color=rng.choice(["seagreen","peach","yellow","lilac","blue","coral"])
            if rng.random()<.23:
                cyl((x+.10,2.32,z+.045+h*.39),w*.42,w*.43,h*.76,"umber",10)
                cyl((x+.10,2.32,z+.046+h*.85),w*.42,w*.42,h*.18,"cream",10)
                cyl((x+.10,2.32,z+.04+h*.38),w*.435,w*.435,h*.36,color,10)
            else:
                box((x+w*.5,2.33,z+.04+h*.5),(w,.235,h),"white",.012)
                box((x+w*.5,2.202,z+.04+h*.35),(w*.93,.022,h*.30),color,.002)
                box((x+w*.46,2.200,z+.04+h*.76),(w*.57,.023,.016),"teal",.002)
            x += w+.047
box((-.13,2.68,2.78),(5.12,.20,.55),"teal",.10)
# Small hand-built logotype keeps the asset independent of installed fonts.
letters={"P":["110","101","110","100","100"],"H":["101","101","111","101","101"],
         "A":["010","101","111","101","101"],"R":["110","101","110","101","101"],
         "M":["10001","11011","10101","10001","10001"],"C":["011","100","100","100","011"],
         "Y":["101","101","010","010","010"]}
cx=-1.56
for ch in "PHARMACY":
    rows=letters[ch]
    for j,row in enumerate(rows):
        for i,bit in enumerate(row):
            if bit=='1':
                box((cx+i*.090,2.559,2.923-j*.076),(.090,.028,.078),"cream",.009)
    cx += (len(rows[0])+1)*.090
cross(-2.32,2.554,2.78,.35,"mintlight")
cross(2.02,2.554,2.78,.35,"mintlight")

# Clock on the right end of the back wall.
group="Interior"
for radius, y, color in [(.34,2.68,"honey"),(.28,2.61,"cream")]:
    cyl((3.28,y,2.65),radius,radius,.08,color,24,(pi/2,0,0))
box((3.28,2.548,2.72),(.038,.02,.15),"deep",.006)
box((3.35,2.542,2.65),(.17,.026,.035),"deep",.006)

group="Counter"
box((-.77,-.12,.13),(3.60,1.00,.20),"wood",.06)
box((-.77,-.13,.66),(3.72,1.03,1.05),"teal",.12)
box((-.77,-.14,1.22),(3.96,1.15,.17),"oak",.11)
box((-.77,-.14,1.31),(3.89,1.10,.07),"cream",.08)
for i in range(22):
    box((-2.43+i*.158,-.648,.67),(.061,.057,.77),"seagreen",.018)
cyl((-.78,-.70,.69),.37,.37,.085,"ivory",24,(pi/2,0,0))
cross(-.78,-.76,.69,.46,"teal")
box((.13,-.13,1.39),(.49,.34,.06),"navy",.02)
box((.13,-.07,1.48),(.13,.13,.22),"silver",.02)
box((.13,-.04,1.69),(.61,.10,.37),"navy",.027,(-.13,0,0))
box((.13,-.098,1.69),(.50,.018,.275),"aqua",.012,(-.13,0,0))
for i,width in enumerate((.28,.18,.25)):
    box((.10,-.126,1.76-i*.055),(width,.012,.016),"teal",.001)
box((-.46,-.32,1.36),(.51,.24,.03),"navy",.01)
box((.75,-.31,1.40),(.30,.19,.12),"terra",.03)
box((-1.47,-.18,1.37),(.46,.33,.024),"white",.008,(0,0,-.14))
plant(-2.21,.03,1.35,.60)

group="Order"
box((2.82,1.40,.13),(1.40,.91,.12),"teal",.035)
for x,y in ((2.25,1.1),(3.38,1.1),(2.25,1.70),(3.38,1.70)):
    cyl((x,y,.10),.085,.085,.095,"navy",10,(pi/2,0,0))
for x,y,z,w,d,h in [(2.72,1.37,.42,1.04,.70,.44),(2.62,1.34,.79,.77,.54,.30)]:
    box((x,y,z),(w,d,h),"honey",.025)
    box((x,y,z+h/2+.007),(.16,d*.99,.022),"cream",.002)
    box((x,y-d/2-.006,z),(.16,.017,h*.95),"cream",.002)
    box((x+w*.25,y-d/2-.016,z),(.21,.014,.11),"white",.002)
    for k in range(4):
        box((x+w*.21+k*.025,y-d/2-.027,z),(.014,.008,.07),"darkwood",.001)
box((3.46,1.40,.57),(.065,.83,1.00),"teal",.015)

group="Interior"
# Timber waiting bench, leaves, and counter-side display complete the room.
for xx in (-3.10,-2.57):
    for yy in (-2.17,-1.09):
        box((xx,yy,.22),(.10,.10,.38),"deep",.02)
for xx in (-3.11,-2.92,-2.73,-2.54):
    box((xx,-1.62,.43),(.167,1.43,.12),"honey",.025)
box((-3.15,-1.62,.69),(.12,1.43,.26),"oak",.025)
plant(-3.17,-2.56,.05,1.13)
plant(3.26,2.29,.05,.92)
# Floor mat and its woven stripes.
box((1.62,-2.27,.075),(2.02,.85,.035),"seagreen",.06)
for i in range(6):
    box((.85+i*.30,-2.27,.096),(.024,.71,.008),"mint",.004)


def person(name,x,y,coat,hair,skin,apron=False,hat=False,glasses=False):
    global group
    group=name
    pivots[name] = (x,y,0)
    # Centered local geometry lets the renderer reuse this pose and animate the group.
    for side in (-1,1):
        box((x+side*.115,y,.37),(.19,.21,.53),"denim",.055)
        box((x+side*.115,y-.05,.13),(.218,.31,.145),"navy",.055)
    box((x,y,.85),(.49,.335,.60),coat,.12)
    for side in (-1,1):
        oval((x+side*.273,y-.018,.84),(.102,.111,.236),coat,(0,-side*.14,0))
        oval((x+side*.285,y-.06,.65),(.082,.085,.095),skin)
    if apron:
        box((x,y-.17,.88),(.28,.032,.43),"seagreen",.035)
        box((x+.12,y-.196,1.02),(.11,.016,.070),"cream",.01)
    cyl((x,y,1.18),.095,.09,.13,skin)
    oval((x,y,1.39),(.263,.235,.285),skin,rings=9,n=16)
    oval((x,y+.027,1.55),(.27,.233,.16),hair,rings=7,n=14)
    oval((x-.145,y-.168,1.49),(.136,.071,.09),hair,(0,-.27,0))
    for side in (-1,1):
        oval((x+side*.091,y-.221,1.394),(.022,.015,.027),"hair",rings=4,n=8)
        oval((x+side*.15,y-.186,1.338),(.036,.012,.018),"blush",rings=4,n=8)
        if glasses:
            box((x+side*.09,y-.232,1.402),(.12,.017,.022),"deep",.006)
    oval((x,y-.229,1.342),(.031,.025,.027),skin)
    if hat:
        oval((x,y+.012,1.61),(.275,.235,.139),"terra")
        box((x,y-.16,1.55),(.44,.30,.059),"terra",.028)


person("Pharmacist",-1.46,.64,"white","hair","skin",apron=True,glasses=True)
person("Guest1",-.70,-1.26,"peach","hair","skin",hat=True)
person("Guest2",.51,-1.71,"blue","darkwood","skin2")
person("Guest3",1.87,-1.82,"yellow","hair","skin",glasses=True)
person("Guest4",2.94,-1.34,"lilac","umber","skin2")

for name,(vertices,faces,shades) in parts.items():
    pivot = Vector(pivots.get(name,(0,0,0)))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(v)-pivot for v in vertices],[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=pivot
    if name=="Pharmacist":
        obj.location.z+=.24
    if name.startswith("Guest"):
        obj.rotation_euler.z=-2.24 if name=="Guest1" else -.95
    palette=list(dict.fromkeys(shades))
    for shade in palette:
        obj.data.materials.append(materials[shade])
    mesh.polygons.foreach_set("material_index",[palette.index(s) for s in shades])

bpy.ops.export_scene.gltf(filepath=str(OUT/"pharmacy.glb"), export_format="GLB",
                          export_yup=True, export_extras=False, export_cameras=False,
                          export_lights=False, export_texcoords=False, export_normals=True)

if "--preview" in sys.argv:
    scene=bpy.context.scene
    scene.render.engine="CYCLES"
    scene.cycles.samples=12
    scene.cycles.use_denoising=True
    world=bpy.data.worlds.new("Daylight")
    scene.world=world
    world.use_nodes=True
    world.node_tree.nodes["Background"].inputs[0].default_value=(.88,.96,1,1)
    world.node_tree.nodes["Background"].inputs[1].default_value=.75
    for xyz,power,scale in [((-3,-5,9),1200,7),((4,-2,6),420,4)]:
        lamp=bpy.data.lights.new("Softbox","AREA")
        lamp.energy=power; lamp.shape="DISK"; lamp.size=scale
        obj=bpy.data.objects.new("Softbox",lamp);scene.collection.objects.link(obj)
        obj.location=xyz;obj.rotation_euler=(Vector((0,0,0))-obj.location).to_track_quat("-Z","Y").to_euler()
    cam=bpy.data.cameras.new("Miniature"); obj=bpy.data.objects.new("Miniature",cam)
    scene.collection.objects.link(obj);scene.camera=obj
    obj.location=(6.3,-11.7,7.8)
    obj.rotation_euler=(Vector((0,0,1.06))-obj.location).to_track_quat("-Z","Y").to_euler()
    cam.type="ORTHO"; cam.ortho_scale=10.95
    scene.render.resolution_x=880;scene.render.resolution_y=670;scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    scene.render.image_settings.file_format="WEBP"
    scene.render.image_settings.color_mode="RGBA"
    scene.render.image_settings.quality=85
    scene.render.filepath=str(OUT/"pharmacy.webp")
    bpy.ops.render.render(write_still=True)
