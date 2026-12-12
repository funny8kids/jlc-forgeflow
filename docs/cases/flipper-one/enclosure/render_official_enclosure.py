# -*- coding: utf-8 -*-
"""渲染官方 Flipper One 外壳（B.1）：四个视角 + 爆炸图。

用法：
    blender --background --python render_official_enclosure.py -- <STL 目录> <输出目录>

STL 单位是毫米，统一缩放到米；灯光按包围盒半径等比摆放。
零件按名称上色，爆炸图按"零件中心 − 机身中心"方向拉开。
"""
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
stl_dir = os.path.abspath(argv[0])
out_dir = os.path.abspath(argv[1])
os.makedirs(out_dir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 128
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.view_settings.exposure = -1.6

world = bpy.data.worlds.new('world')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs[0].default_value = (0.06, 0.065, 0.075, 1.0)
bg.inputs[1].default_value = 1.0


def material(name, color, rough=0.45, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metallic
    return m


MATS = {
    'flipper-one-body': material('body', (0.035, 0.035, 0.04), rough=0.42),
    'back-plate': material('backplate', (0.07, 0.07, 0.075), rough=0.5),
    'antenna-rail': material('rail', (0.85, 0.28, 0.04), rough=0.45),
    'm2-module': material('m2', (0.03, 0.22, 0.10), rough=0.5),
    'sma-connector': material('sma', (0.83, 0.62, 0.22), rough=0.3, metallic=1.0),
    'screw-M2_5': material('screw', (0.75, 0.76, 0.78), rough=0.3, metallic=1.0),
    'nut-insert': material('nut', (0.80, 0.66, 0.30), rough=0.35, metallic=1.0),
}

parts = {}
for fn in sorted(os.listdir(stl_dir)):
    if not fn.lower().endswith('.stl'):
        continue
    key = fn[:-4]
    before = set(bpy.data.objects)
    try:
        bpy.ops.wm.stl_import(filepath=os.path.join(stl_dir, fn))
    except Exception:
        bpy.ops.import_mesh.stl(filepath=os.path.join(stl_dir, fn))
    new = [o for o in bpy.data.objects if o not in before]
    if not new:
        continue
    obj = new[0]
    obj.name = key
    obj.scale = (0.001, 0.001, 0.001)
    obj.data.materials.append(MATS.get(key, material(key, (0.5, 0.5, 0.5))))
    parts[key] = obj

bpy.context.view_layer.update()


def bbox(objs):
    pts = [obj.matrix_world @ Vector(c) for obj in objs for c in obj.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


lo, hi = bbox(parts.values())
center = (lo + hi) / 2
radius = (hi - lo).length / 2
print('整体包围盒(mm): %.2f x %.2f x %.2f' % ((hi.x - lo.x) * 1000, (hi.y - lo.y) * 1000, (hi.z - lo.z) * 1000))
for key, obj in parts.items():
    plo, phi = bbox([obj])
    c = (plo + phi) / 2
    print('%-18s 中心(mm) %7.2f %7.2f %7.2f  尺寸 %7.2f %7.2f %7.2f' % (
        key, c.x * 1000, c.y * 1000, c.z * 1000,
        (phi.x - plo.x) * 1000, (phi.y - plo.y) * 1000, (phi.z - plo.z) * 1000))

bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, lo.z - 0.0005))
ground = bpy.context.active_object
ground.scale = (1.2, 1.2, 1)
ground.data.materials.append(material('ground', (0.14, 0.15, 0.17), rough=0.85))


def add_light(name, offset, power, size):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = power * (radius / 0.09) ** 2
    data.size = size * radius
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = center + Vector(offset) * radius
    obj.rotation_euler = (center - obj.location).to_track_quat('-Z', 'Y').to_euler()
    return obj


add_light('key', (-1.6, -1.9, 2.2), 2.6, 1.2)
add_light('fill', (2.2, -1.3, 0.9), 0.9, 1.6)
add_light('rim', (0.3, 2.4, 1.4), 2.0, 0.9)

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 70
cam_data.clip_start = 0.001
cam_data.clip_end = 20
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam


def aim_lights(c, r):
    for name, offset in (('key', (-1.6, -1.9, 2.2)), ('fill', (2.2, -1.3, 0.9)), ('rim', (0.3, 2.4, 1.4))):
        obj = bpy.data.objects[name]
        obj.location = c + Vector(offset) * r
        obj.rotation_euler = (c - obj.location).to_track_quat('-Z', 'Y').to_euler()


def render(name, direction, distance):
    d = Vector(direction).normalized()
    cam.location = center + d * distance
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out_dir, name)
    bpy.ops.render.render(write_still=True)
    print('渲染: %s' % name)


def reframe():
    global center, radius, lo
    bpy.context.view_layer.update()
    lo, hi2 = bbox(parts.values())
    center = (lo + hi2) / 2
    radius = (hi2 - lo).length / 2
    ground.location.z = lo.z - 0.0005
    aim_lights(center, radius)


reframe()
render('front-iso.png', (0.55, -0.70, 0.45), radius * 5.2)

# 背面视图：整机绕 X 轴翻 180°，后盖与天线导轨朝上
import math
for obj in parts.values():
    obj.rotation_euler = (math.pi, 0, 0)
reframe()
render('back-iso.png', (0.55, -0.70, 0.45), radius * 5.2)

# 爆炸图：除机身外，各零件沿"自身中心 − 机身中心"方向拉开
body_lo, body_hi = bbox([parts['flipper-one-body']])
body_center = (body_lo + body_hi) / 2
for key, obj in parts.items():
    if key == 'flipper-one-body':
        continue
    plo, phi = bbox([obj])
    delta = (plo + phi) / 2 - body_center
    if delta.length < 1e-6:
        continue
    obj.location = obj.location + delta.normalized() * radius * 0.55

reframe()
render('exploded.png', (0.45, -0.60, 0.62), radius * 5.2)
