# -*- coding: utf-8 -*-
"""渲染 Debug Probe 外壳：装配图与开盖图，顶板带丝印与金色螺丝。

用法：
    blender --background --python render_enclosure.py -- <STL 目录> <输出目录> [board.json]

FreeCAD 导出的 STL 单位是毫米，这里统一缩放到米再布光，
否则灯光功率要按 1000 倍量级给，极易过曝。
丝印文字与螺丝位置全部取自 board.json，不写死在脚本里。
"""
import json
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
# Blender 会把相对路径解析到盘符根目录，必须先转成绝对路径
stl_dir = os.path.abspath(argv[0])
out_dir = os.path.abspath(argv[1])
board_path = os.path.abspath(argv[2]) if len(argv) > 2 else None
os.makedirs(out_dir, exist_ok=True)

cfg = json.load(open(board_path, encoding='utf-8')) if board_path else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 96
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.view_settings.exposure = -1.9

world = bpy.data.worlds.new('world')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs[0].default_value = (0.05, 0.055, 0.06, 1.0)
bg.inputs[1].default_value = 1.0


def import_stl(path, name):
    before = set(bpy.data.objects)
    try:
        bpy.ops.wm.stl_import(filepath=path)
    except Exception:
        bpy.ops.import_mesh.stl(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    obj = new[0]
    obj.name = name
    obj.scale = (0.001, 0.001, 0.001)
    return obj


def material(name, color, rough=0.45, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metallic
    return m


mat_bottom = material('shell', (0.10, 0.10, 0.11), rough=0.5)
mat_top = material('plate', (0.02, 0.02, 0.025), rough=0.55)
mat_gold = material('gold', (0.83, 0.62, 0.22), rough=0.28, metallic=1.0)

bottom = import_stl(os.path.join(stl_dir, 'bottom.stl'), 'bottom')
top = import_stl(os.path.join(stl_dir, 'top.stl'), 'top')
bottom.data.materials.append(mat_bottom)
top.data.materials.append(mat_top)

bpy.context.view_layer.update()

# 地面：放在模型实际最低点之下
min_z = min((obj.matrix_world @ Vector(corner)).z for obj in (bottom, top) for corner in obj.bound_box)
bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, min_z - 0.0002))
ground = bpy.context.active_object
ground.scale = (0.4, 0.4, 1)
ground.data.materials.append(material('ground', (0.16, 0.17, 0.19), rough=0.8))

# ---- 顶板丝印与螺丝（跟随顶板，开盖图里一起抬起）----
decor = []
if cfg:
    b = cfg['board']
    c = cfg['components']
    e = cfg['enclosure']
    wall, clr = e['wall'], e['clearance']
    ox = wall + clr
    oy = wall + clr
    cavity_h = e['standoff'] + b['thickness'] + e['tallestComponent'] + 1.0
    z_top_mm = e['bottomThickness'] + cavity_h + e['topThickness']

    def to_scene(x_mm, y_mm, z_mm):
        return Vector(((ox + x_mm) * 0.001, (oy + y_mm) * 0.001, z_mm * 0.001))

    def add_text(body, x_mm, y_mm, size_mm, rot_deg=0.0):
        bpy.ops.object.text_add(location=to_scene(x_mm, y_mm, z_top_mm + 0.02))
        t = bpy.context.active_object
        t.data.body = body
        t.data.size = size_mm * 0.001
        t.data.align_x = 'CENTER'
        t.data.align_y = 'CENTER'
        t.data.extrude = 0.00002
        t.rotation_euler = (0, 0, rot_deg * 3.14159265 / 180.0)
        t.data.materials.append(mat_gold)
        decor.append(t)
        return t

    # LED 标签：原板是竖排丝印，标签写在孔的下方（上排）或上方（下排），
    # 竖排才不会和 4 mm 的灯距互相压字
    leds = c['leds']
    y_mid = b['height'] / 2.0
    for led in leds:
        offset = -4.4 if led['y'] > y_mid else 4.4
        add_text(led['label'], led['x'], led['y'] + offset, 1.3, -90.0)

    add_text('Flipper One', 43.8, 18.5, 1.5, 90.0)
    add_text('Debug Probe V1', 41.4, 15.0, 1.5, 90.0)

    # 四角金色螺丝
    for p in cfg['mountingHoles']['positions']:
        loc = to_scene(p['x'], p['y'], z_top_mm)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.0024, depth=0.0009, location=loc + Vector((0, 0, 0.00045)))
        s = bpy.context.active_object
        s.data.materials.append(mat_gold)
        decor.append(s)


def bbox(objs):
    pts = [(obj.matrix_world @ Vector(c)) for obj in objs for c in obj.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def add_light(name, loc, target, power, size):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = power
    data.size = size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = loc
    direction = Vector(target) - Vector(loc)
    obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    return obj


lo, hi = bbox([bottom, top])
center = (lo + hi) / 2
radius = (hi - lo).length / 2

add_light('key', center + Vector((-0.12, -0.14, 0.16)), center, 2.2, 0.10)
add_light('fill', center + Vector((0.16, -0.10, 0.06)), center, 0.7, 0.14)
add_light('rim', center + Vector((0.02, 0.18, 0.10)), center, 1.6, 0.08)

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 60
cam_data.clip_start = 0.001
cam_data.clip_end = 10
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam


def aim(direction, distance):
    d = Vector(direction).normalized()
    cam.location = center + d * distance
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()


def render(path, direction, distance):
    aim(direction, distance)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('渲染：%s' % path)


# 1) 装配图
bpy.context.view_layer.update()
lo, hi = bbox([bottom, top] + decor)
center = (lo + hi) / 2
render(os.path.join(out_dir, 'enclosure-assembled.png'), (-0.55, -0.75, 0.55), radius * 5.0)

# 2) 开盖图：顶板连同丝印、螺丝一起抬起
lift = 0.026
top.location = (0, 0, lift)
for d in decor:
    d.location.z += lift
bpy.context.view_layer.update()
lo, hi = bbox([bottom, top] + decor)
center = (lo + hi) / 2
render(os.path.join(out_dir, 'enclosure-open.png'), (-0.50, -0.80, 0.38), radius * 5.6)
