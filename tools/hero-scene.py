# 3D-сцена главного баннера WoodLasercut Qazaqstan (Blender: pip install bpy). Кадры лежат в images/hero.
# Картинки сцены: hero-textures.py, logo.png (логотип магазина), clock.png (фото часов магазина).
# Запуск: WLC_FONT=шрифт.ttf WLC_TEX=папка python hero-scene.py <праздник|base> <wide|tall> <масштаб %> <сэмплы> <файл.png>
import bpy, sys, math, random, os
from mathutils import Vector
HOL, VIEW, PCT, SPP, OUT = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
FONT, TEX = os.environ.get('WLC_FONT', 'm.ttf'), os.environ.get('WLC_TEX', 'tex')
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def rgb(h):
    c = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]
    return [x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c] + [1]
def mat(name, col, rough=.45, metal=0, emit=0, wood=None, scale=(1, 14, 14)):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = rgb(col); b.inputs['Emission Strength'].default_value = emit
    if wood:
        tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale
        no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 2.2; no.inputs['Detail'].default_value = 6; no.inputs['Distortion'].default_value = .6
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72
        r.color_ramp.elements[0].color = rgb(wood); r.color_ramp.elements[1].color = rgb(col)
        l.new(tc.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], no.inputs['Vector']); l.new(no.outputs['Fac'], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color'])
    return m
WALL = {'base': '#2a221c', 'newyear': '#1b2f28', 'nauryz': '#26361f', 'may7': '#2a3321', 'may9': '#3d1714', 'republic': '#12363f', 'independence': '#15304a'}[HOL]
M = dict(
    wall=mat('wall', WALL, .75), black=mat('black', '#14110f', .28), matte=mat('matte', '#1d1916', .55), gold=mat('gold', '#f0b040', .22, 1), brass=mat('brass', '#d79a34', .3, 1), orange=mat('orange', '#ff8a1c', .4), led=mat('led', '#ffa22e', .5, emit=16), ledw=mat('ledw', '#ffd9a0', .5, emit=5), beam=mat('beam', '#ff5a14', .5, emit=26), spark=mat('spark', '#ffc255', .5, emit=16),
    ply=mat('ply', '#e2bd88', .5, wood='#c99a62'), edge=mat('edge', '#7a4a22', .6), oak=mat('oak', '#c98a4e', .45, wood='#a5672f'), oakv=mat('oakv', '#c98a4e', .45, wood='#a5672f', scale=(14, 14, 1)),
    white=mat('white', '#f7f5f1', .35), cream=mat('cream', '#f4eee6', .5), red=mat('red', '#b3202a', .35), yellow=mat('yellow', '#ffd21f', .4), coral=mat('coral', '#e9683f', .45), leaf=mat('leaf', '#2f7440', .5), leaf2=mat('leaf2', '#4b9357', .5), sky=mat('sky', '#22a9c4', .4), sun=mat('sun', '#fbd24e', .4), blue=mat('blue', '#1f63b4', .4),
    globe=mat('globe', '#ffe9bd', .4, emit=2), bulb=mat('bulb', '#ffc766', .4, emit=7), pink=mat('pink', '#ffc4d3', .6), pink2=mat('pink2', '#fff0f3', .6), bark=mat('bark', '#6b4630', .8), wax=mat('wax', '#fff3dc', .5), flame=mat('flame', '#ffb84a', .5, emit=12), glass=mat('glass', '#2c3034', .3, .6), fir=mat('fir', '#1d6b43', .7))
def pic(name, emit=0, rough=.7):  # материал с картинкой
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.abspath(f'{TEX}/{name}.png'), check_existing=True); b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Specular IOR Level'].default_value = .1; l.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emit
    else: l.new(t.outputs[0], b.inputs['Base Color'])
    return m
def sheet(w, h, m, f, nx=60, ny=20):  # ткань или картинка: f(u, v) даёт точку
    vs = [f(i/nx, j/ny) for j in range(ny+1) for i in range(nx+1)]; fs = [(j*(nx+1)+i, j*(nx+1)+i+1, (j+1)*(nx+1)+i+1, (j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    me = bpy.data.meshes.new('s'); me.from_pydata(vs, [], fs); uv = me.uv_layers.new()
    for lp in me.loops: k = lp.vertex_index; uv.data[lp.index].uv = ((k % (nx+1))/nx, (k//(nx+1))/ny)
    o = bpy.data.objects.new('s', me); sc.collection.objects.link(o); return fin(o, m)
def fin(o, m, bev=0, seg=3):
    o.data.materials.append(M[m] if isinstance(m, str) else m)
    if bev:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
    if bev: o.modifiers.new('n', 'WEIGHTED_NORMAL')
    return o
def box(x, y, z, w, d, h, m, bev=.008, rot=0):  # x,y: центр; z: низ
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z+h/2), rotation=(0, 0, rot)); o = bpy.context.object
    o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return fin(o, m, bev)
def cyl(p, q, r1, r2, m, bev=0, v=40):
    p, q = Vector(p), Vector(q); d = q-p
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r1, radius2=r2, depth=d.length, location=(p+q)/2, rotation=d.to_track_quat('Z', 'Y').to_euler()); return fin(bpy.context.object, m, bev)
def ball(x, y, z, r, m, s=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=r, location=(x, y, z)); o = bpy.context.object; o.scale = s; return fin(o, m)
def lathe(x, y, z, prof, m, v=48):
    vs = [(r*math.cos(2*math.pi*i/v), r*math.sin(2*math.pi*i/v), h) for r, h in prof for i in range(v)]
    fs = [(k*v+i, k*v+(i+1) % v, (k+1)*v+(i+1) % v, (k+1)*v+i) for k in range(len(prof)-1) for i in range(v)]
    me = bpy.data.meshes.new('l'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('l', me); sc.collection.objects.link(o); o.location = (x, y, z); return fin(o, m)
def flat(pts, x, y, z, depth, m, bev=.01):  # плоская фигура на стене
    n = len(pts); vs = [(a, 0, b) for a, b in pts] + [(a, -depth, b) for a, b in pts]
    fs = [tuple(range(n)), tuple(range(2*n-1, n-1, -1))] + [(i, i+n, (i+1) % n+n, (i+1) % n) for i in range(n)]
    me = bpy.data.meshes.new('f'); me.from_pydata(vs, [], fs); me.validate(); o = bpy.data.objects.new('f', me); sc.collection.objects.link(o); o.location = (x, y, z)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    return fin(o, m, bev)
def leaf(x, y, z, yaw, pitch, L, W, m):
    vs = []; fs = []; n = 10
    for i in range(n+1):
        t = i/n; w = W*math.sin(math.pi*min(1, t**.75))*.5; a = pitch-1.1*t*t; 
        px = L*t*math.cos(pitch-.5*t); pz = L*t*math.sin(pitch-.5*t)
        vs += [(px, -w, pz+w*.25), (px, 0, pz), (px, w, pz+w*.25)]
    for i in range(n):
        k = i*3; fs += [(k, k+1, k+4, k+3), (k+1, k+2, k+5, k+4)]
    me = bpy.data.meshes.new('leaf'); me.from_pydata(vs, [], fs); o = bpy.data.objects.new('leaf', me); sc.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (0, 0, yaw)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .004; return fin(o, m)


# --- Стена с золотыми рейками и тёмный глянцевый пол
box(0, .1, 0, 40, .2, 14, 'wall', 0)
for i in range(15): box(3.05+i*.085, -.02, 0, .035, .05, 14, 'black', .004)
box(2.99, -.02, 0, .012, .05, 14, 'gold', .002)
fl = mat('floor', '#1a1411', .16); bpy.ops.mesh.primitive_plane_add(size=40, location=(0, -20, 0)); fin(bpy.context.object, fl)
box(0, -.012, 0, 40, .03, .03, 'gold', .003)
def disc(name, x, z, r, d=.05, rim='edge', back=.022):  # круглое изделие на стене с подсветкой сзади
    cyl((x, -.06, z), (x, -.06-d, z), r, r, rim, .003, 128)
    vs = [(0, 0, 0)]+[(r*.995*math.cos(a), 0, r*.995*math.sin(a)) for a in [2*math.pi*i/128 for i in range(128)]]; me = bpy.data.meshes.new('d'); me.from_pydata(vs, [], [(0, i+1, (i+1) % 128+1) for i in range(128)]); uv = me.uv_layers.new()
    for lp in me.loops: v = vs[lp.vertex_index]; uv.data[lp.index].uv = (.5+v[0]/r/2, .5+v[2]/r/2)
    o = bpy.data.objects.new('d', me); sc.collection.objects.link(o); o.location = (x, -.0615-d, z); fin(o, pic(name, rough=.35))
    bpy.ops.mesh.primitive_torus_add(major_radius=r*.93, minor_radius=back, major_segments=96, location=(x, -.035, z), rotation=(math.pi/2, 0, 0)); fin(bpy.context.object, 'led')
disc('clock', .9, 1.6, .43, .05, 'edge', .03)
disc('logo', 2.1, 1.63, .52, .05, 'gold', .034)

# --- Чёрный шкаф с золотым орнаментом
cx, cw, cd, cb, ch = 1.62, 2.72, .62, .1, .56; cy = -.4; f = cy-cd/2; top = cb+ch+.03
box(cx, cy, cb, cw, cd, ch, 'black', .012); box(cx, cy, cb+ch, cw+.05, cd+.05, .03, 'gold', .006); box(cx, cy+.03, .02, cw-.2, cd-.12, .08, 'matte', .004)
sheet(0, 0, pic('band', rough=.3), lambda u, v: (cx-cw/2+.06+u*(cw-.12), f-.004, cb+.06+v*(cw-.12)/6), 2, 2)
b = pic('band', rough=.24); n = b.node_tree.nodes; b.node_tree.links.new(n['Image Texture'].outputs[0], n['Principled BSDF'].inputs['Metallic'])
sheet(0, 0, b, lambda u, v: (cx-cw/2+.06+u*(cw-.12), f-.006, cb+.06+v*(cw-.12)/6), 2, 2)
box(cx, f+.03, .075, cw-.24, .02, .012, 'led', 0)

# --- Лазерный станок режет узор на фанере
lx, ly = .92, cy-.02
sm = pic('sheet', rough=.55); n = sm.node_tree.nodes; e = n.new('ShaderNodeTexImage'); e.image = bpy.data.images.load(os.path.abspath(f'{TEX}/hot.png')); sm.node_tree.links.new(e.outputs[0], n['Principled BSDF'].inputs['Emission Color']); n['Principled BSDF'].inputs['Emission Strength'].default_value = 7
sheet(0, 0, sm, lambda u, v: (lx-.42+u*.84, ly-.25+v*.5, top+.062), 2, 2); box(lx, ly, top+.045, .86, .52, .015, 'ply', .002); box(lx, ly, top, .94, .58, .04, 'matte', .01)
hx, hy = lx+.125, ly-.06
for x in (lx-.5, lx+.5): box(x, hy+.05, top, .05, .1, .47, 'black', .008); box(x, hy-.004, top+.04, .012, .012, .4, 'gold', .002)
box(lx, hy+.05, top+.4, 1.02, .07, .07, 'black', .008); box(lx, hy+.012, top+.43, .98, .01, .012, 'gold', .002)
box(hx, hy, top+.3, .13, .13, .2, 'matte', .014); box(hx, hy-.068, top+.36, .09, .008, .09, 'orange', .004); cyl((hx, hy, top+.3), (hx, hy, top+.22), .045, .035, 'gold', .003); cyl((hx, hy, top+.22), (hx, hy, top+.15), .032, .008, 'gold')
cyl((hx, hy, top+.155), (hx, hy, top+.064), .0045, .0025, 'beam', 0, 12); ball(hx, hy, top+.068, .011, 'beam')
for i in range(80):
    a = random.uniform(0, 2*math.pi); t = random.random()**1.4; v = random.uniform(.05, .3); q = lambda k: (hx+v*k*math.cos(a), hy+v*k*math.sin(a), top+.068+v*1.25*k*(1.05-k)); cyl(q(t), q(min(1, t+.05)), .0016, .0009, 'spark', 0, 5)

# --- Готовые изделия: круглая шкатулка, светильник, красная шкатулка, подарки
def around(x, y, z, r, h, m):
    sheet(0, 0, m, lambda u, v: (x-r*math.cos(u*2*math.pi+1.2), y+r*math.sin(u*2*math.pi+1.2)*-1, z+v*h), 96, 1)
rx, ry = 1.72, cy-.08; cyl((rx, ry, top), (rx, ry, top+.2), .178, .178, 'ply', .003, 96); around(rx, ry, top+.012, .18, .176, pic('round')); cyl((rx, ry, top+.2), (rx, ry, top+.225), .195, .195, 'edge', .004, 96); cyl((rx, ry, top+.225), (rx, ry, top+.24), .188, .188, 'ply', .003, 96); ball(rx, ry, top+.262, .026, 'gold')
def cube(x, y, z, s, h, m, rot, body, lid=None, e=0):
    c, k = math.cos(rot), math.sin(rot); W = lambda a, b: (x+a*c-b*k, y+a*k+b*c); box(x, y, z, s, s, h, body, .005, rot)
    for side in ((0, -1), (-1, 0), (1, 0)):
        def g(u, v, d=side): t = (u-.5)*s*.96; q = s/2+.002; a, b = (t, -q) if d[1] else ((-q, -t) if d[0] < 0 else (q, t)); p = W(a, b); return (*p, z+h*.02+v*h*.96)
        sheet(0, 0, m, g, 2, 2)
    if lid: sheet(0, 0, lid, lambda u, v: (*W((u-.5)*s*.97, (v-.5)*s*.97), z+h+.002), 2, 2)
cube(2.2, cy-.03, top, .23, .33, pic('lantern', 7), .32, 'oakv'); box(2.2, cy-.03, top+.33, .25, .25, .018, 'oak', .004, .32)
d = bpy.data.lights.new('lan', 'POINT'); d.energy = 6; d.color = rgb('#ffb45a')[:3]; d.shadow_soft_size = .12; o = bpy.data.objects.new('lan', d); sc.collection.objects.link(o); o.location = (2.2, cy-.32, top+.22)
cube(2.64, cy-.06, top, .32, .13, pic('lid'), -.22, 'red', pic('redlid')); box(2.64, cy-.06, top+.05, .326, .326, .012, 'gold', .002, -.22)
def balloon(x, y, z, r, m, base):
    o = ball(x, y, z, r, m, (1, 1, 1.18)); cyl((x, y, z-r*1.3), (x, y, z-r*1.16), r*.16, r*.03, m, 0, 16); cyl(base, (x, y, z-r*1.28), .003, .003, 'cream', 0, 6)
def candle(x, y, h):
    box(x, y, 0, .15, .15, .02, 'glass', .004); box(x, y, h+.13, .15, .15, .02, 'glass', .004); cyl((x, y, h+.15), (x, y, h+.2), .05, .015, 'glass', 0, 16)
    for a in (-1, 1):
        for b in (-1, 1): box(x+a*.066, y+b*.066, .02, .012, .012, h+.11, 'glass', 0)
    cyl((x, y, .02), (x, y, h), .04, .04, 'wax'); ball(x, y, h+.035, .014, 'flame', (1, 1, 2)); d = bpy.data.lights.new('c', 'POINT'); d.energy = 2.2; d.color = rgb('#ffb45a')[:3]; d.shadow_soft_size = .05; o = bpy.data.objects.new('c', d); sc.collection.objects.link(o); o.location = (x, y-.02, h+.09)


def star(x, z, r, m, y=-.0, d=.05): flat([((r if i % 2 == 0 else r*.42)*math.sin(i*math.pi/5), (r if i % 2 == 0 else r*.42)*math.cos(i*math.pi/5)) for i in range(10)], x, y, z, d, m, .008)
def gift(x, y, s, h, m, m2, r=0):
    box(x, y, 0, s, s, h, m, .008, r); box(x, y, 0, s+.006, .05, h+.004, m2, .002, r); box(x, y, 0, .05, s+.006, h+.004, m2, .002, r)
    for a in (-1, 1): 
        bpy.ops.mesh.primitive_torus_add(major_radius=.045, minor_radius=.012, location=(x+a*.045*math.cos(r), y+a*.045*math.sin(r), h+.03), rotation=(math.pi/2, .5*a, r)); fin(bpy.context.object, m2)
def flowers(x, y, z, kind, n, hh):
    lathe(x, y, z, [(0, 0), (.06, 0), (.085, .08), (.07, .19), (.055, .24), (.065, .26), (.052, .255), (0, .2)], 'white')
    for i in range(n):
        a = i*2.4; r = .035+.15*(i/n)**.5; q = (x+r*math.cos(a), y+r*math.sin(a)*.8, z+hh-.35*r+.05*(i % 3)); cyl((x+.02*math.cos(a), y+.02*math.sin(a), z+.15), q, .006, .006, 'leaf2', 0, 8)
        if kind == 'tulip':
            m = ['red', 'yellow', 'coral'][i % 3]; c = lathe(*q, [(0, -.01), (.03, .0), (.042, .035), (.036, .075), (.02, .1), (.012, .09), (0, .06)], m)
        else:
            for j in range(9): b = j*2.4; ball(q[0]+.022*math.cos(b)*(j % 3)*.6, q[1]+.022*math.sin(b)*(j % 3)*.6, q[2]+.02+.008*(j % 2), .02, 'red', (1, 1, .8))
        if i % 2 == 0: leaf(x, y, z+.22, a+1, 1.05, .26, .05, 'leaf')
px, py = 3.3, -.5

def gift0(x, y, s, h, r, m='black', m2='gold'): gift(x, y, s, h, m, m2, r)
gift0(.42, -1.25, .3, .28, .3); gift0(.78, -1.42, .2, .15, -.25, 'orange', 'white')
def number(t, x, y, z, size=.5):
    cu = bpy.data.curves.new('n', 'FONT'); cu.body = t; cu.font = bpy.data.fonts.load(os.path.abspath(FONT), check_existing=True); cu.size = size; cu.extrude = .05; cu.bevel_depth = .008; cu.align_x = 'CENTER'
    o = bpy.data.objects.new('n', cu); sc.collection.objects.link(o); o.rotation_euler = (math.pi/2, 0, 0); o.location = (x, y, z); cu.materials.append(M['gold'])
def swag(a, b, sag, n, item, m='gold'):
    P = lambda t: Vector((a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t-sag*4*t*(1-t)))
    for i in range(30): cyl(P(i/30), P((i+1)/30), .005, .005, m, 0, 6)
    for i in range(n): item(P((i+.5)/n), i)
def pennant(cols):
    def f(p, i):
        w, h = .07, .16; me = bpy.data.meshes.new('p'); me.from_pydata([(-w, 0, 0), (w, 0, 0), (0, 0, -h)], [], [(0, 1, 2)]); o = bpy.data.objects.new('p', me); sc.collection.objects.link(o); o.location = (p.x, p.y-.006, p.z); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .006; fin(o, cols[i % len(cols)])
    return f
A, B, SAG = (-.2, -.12, 2.36), (3.8, -.12, 2.38), .1
if HOL == 'newyear':
    cyl((px, py, 0), (px, py, .25), .05, .05, 'oakv'); T = [(.24, .43, .62), (.6, .36, .58), (.95, .28, .52), (1.28, .19, .44)]
    for z, r, h in T:
        v = 44; o = lathe(px, py, z, [(0, .05), (r*.9, -.02), (r, 0), (r*.62, h*.36), (r*.28, h*.72), (0, h)], 'fir', v)
        for i, q in enumerate(o.data.vertices):
            if v <= i < 3*v and i % 4 in (0, 1): q.co.x *= .87; q.co.y *= .87; q.co.z += .035
    k = 0
    for z, r, h in T:
        for i in range(9): a = -math.pi/2+(i-4)*.42+(k % 2)*.2; rr = r*.83; ball(px+rr*math.cos(a), py+rr*math.sin(a), z+h*.16, .034, ['gold', 'orange', 'cream', 'gold'][k % 4]); k += 1
        for i in range(12): a = -math.pi/2+(i-6)*.3; rr = r*.6; ball(px+rr*math.cos(a), py+rr*math.sin(a), z+h*.42, .012, 'bulb')
    star(px, 1.82, .14, 'gold', py+.025); swag(A, B, SAG, 30, lambda p, i: ball(p.x, p.y-.01, p.z-.03, .02, ['bulb', 'gold'][i % 2], (1, 1, 1.35)))
    gift(2.92, -1.12, .29, .26, 'red', 'gold', .3); gift(2.56, -1.3, .2, .15, 'gold', 'black', .1)
if HOL == 'base': gift(2.95, -1.15, .3, .26, 'black', 'gold', .3); gift(2.58, -1.32, .2, .15, 'gold', 'black', -.1); gift(3.3, -1.0, .24, .4, 'orange', 'black', -.2)
if HOL == 'nauryz':
    swag(A, B, SAG, 23, pennant(['yellow', 'orange', 'white', 'leaf2'])); flowers(2.98, -.95, 0, 'tulip', 15, .62)
    lathe(px+.1, py, 0, [(0, 0), (.13, 0), (.18, .26), (.185, .3), (.165, .3), (.16, .26), (0, .26)], 'black')
    for i in range(9):
        a = i*2.4; r0 = .07+.3*(i % 5)/4; X, Y = px+.1, py; q = [Vector((X, Y, .24)), Vector((X+.05*math.cos(a), Y+.05*math.sin(a), .75)), Vector((X+r0*.75*math.cos(a), Y+r0*.5*math.sin(a), 1.05+.06*(i % 3))), Vector((X+r0*math.cos(a), Y+r0*.7*math.sin(a), 1.35+.12*(i % 4)))]
        for k in range(3): cyl(q[k], q[k+1], .02-.005*k, .015-.005*k, 'bark', 0, 10)
        for k in range(26): u = q[1+(k % 2)].lerp(q[2+(k % 2)], random.random()); ball(u.x+random.uniform(-.06, .06), u.y+random.uniform(-.06, .06), u.z+random.uniform(-.05, .06), random.uniform(.02, .036), ['pink', 'pink2', 'pink'][k % 3])
if HOL == 'may7':
    swag(A, B, SAG, 23, pennant(['leaf', 'gold', 'sky'])); number('7', 3.12, -.95, .02, .85); star(3.12, .95, .17, 'gold', -.93)
    for a in range(-1, 2, 2):
        for i in range(7): t = .35+i*.33; leaf(3.12+a*.27*math.sin(t), -.95, .95-.22*math.cos(t), 0 if a > 0 else math.pi, .3+t*.75, .13, .06, 'gold')
    gift(2.62, -1.25, .24, .2, 'leaf', 'gold', .3)
if HOL == 'may9':
    swag(A, B, SAG, 21, lambda p, i: star(p.x, p.z-.06, .065, ['gold', 'cream', 'gold'][i % 3], p.y, .012)); number('9', 2.78, -1.05, .02, .8)
    X, Y = 3.28, -.8; lathe(X, Y, 0, [(0, 0), (.1, 0), (.15, .12), (.12, .4), (.08, .52), (.1, .56), (.08, .555), (0, .45)], 'black')
    for i in range(21):
        a = i*2.4; r0 = .05+.27*(i/21)**.5; q = (X+r0*math.cos(a), Y+r0*math.sin(a)*.8, 1.12-.5*r0+.07*(i % 3)); cyl((X+.04*math.cos(a), Y+.04*math.sin(a), .45), q, .007, .007, 'leaf2', 0, 8)
        for j in range(16): b = j*2.4; w0 = .012*j**.5; ball(q[0]+w0*math.cos(b), q[1]+w0*math.sin(b), q[2]+.03-.006*(j % 4), .02, 'red', (1, 1, .7))
        if i % 3 == 0: leaf(X, Y, .5, a+.6, 1.15, .42, .05, 'leaf')
    candle(2.35, -1.42, .16); candle(2.12, -1.3, .1)
if HOL == 'republic':
    swag(A, B, SAG, 23, pennant(['sky', 'sun', 'white'])); number('25', 2.95, -1.05, .02, .6); K = (3.34, -.75, .1)
    for x, y, z, q, m in ((3.12, -.7, 1.42, .16, 'sky'), (3.46, -.65, 1.5, .16, 'sun'), (3.3, -.55, 1.78, .165, 'white'), (3.2, -.82, 1.12, .15, 'sun'), (3.5, -.78, 1.15, .15, 'sky')): balloon(x, y, z, q, m, K)
if HOL == 'independence':
    swag(A, B, SAG, 23, pennant(['sky', 'sun', 'white'])); number('16', 2.95, -1.05, .02, .6); X, Y = 3.3, -.72
    cyl((X, Y, 0), (X, Y, .2), .27, .27, 'white', .008, 64); lathe(X, Y, .19, [(.29, 0), (.285, .02), (.2, .13), (.08, .19), (.075, .2), (0, .215)], 'cream', 64); cyl((X, Y, .17), (X, Y, .2), .278, .278, 'gold', 0, 64); cyl((X, Y, .385), (X, Y, .4), .08, .07, 'gold', 0, 32); box(X, Y-.27, 0, .13, .02, .15, 'orange', .004)

# --- Свет: тёплый ключевой, золотой контровой
def area(loc, aim, size, power, col='#ffffff'):
    d = bpy.data.lights.new('a', 'AREA'); d.size = size; d.energy = power; d.color = rgb(col)[:3]; o = bpy.data.objects.new('a', d); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-1.6, -4.4, 4.4), (1.8, -.3, .9), 1.5, 260, '#ffe9c8'); area((5.2, -4.2, 2.6), (2, -.3, .8), 2, 120, '#ffb866'); area((1.5, -6.5, 1.6), (1.8, -.4, 1), 4, 90, '#fff2df')
s = bpy.data.lights.new('s', 'SPOT'); s.energy = 1500; s.spot_size = 1.5; s.spot_blend = 1; s.color = rgb('#ffb14a')[:3]; o = bpy.data.objects.new('s', s); sc.collection.objects.link(o); o.location = (-3.3, -1.5, 3.2); o.rotation_euler = (Vector((-2.2, .1, 1.7))-Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = rgb('#ffdcae'); w.node_tree.nodes['Background'].inputs[1].default_value = .22
# --- Камера: вертикали без наклона
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; co.rotation_euler = (math.pi/2, 0, 0); cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36
W, H, cxm, width, bottom, camx = (2000, 900, .28, 6.7, -.62, .1) if VIEW == 'wide' else (860, 1500, 1.8, 3.62, -.66, 1.35)
D = 7.6; cz = 2.3; yref = -.3
co.location = (camx, yref-D, cz); cam.lens = 36*D/width; cam.shift_x = (cxm-camx)/width; cam.shift_y = (bottom+width*H/W/2-cz)/width
r = sc.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, PCT
sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.cycles.adaptive_threshold = .03; sc.cycles.sample_clamp_indirect = 4
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = float(os.environ.get('EXPO', 0))
r.image_settings.file_format = 'PNG'; r.filepath = os.path.abspath(OUT); bpy.ops.render.render(write_still=True)
