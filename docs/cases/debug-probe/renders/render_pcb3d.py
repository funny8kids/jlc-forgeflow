# -*- coding: utf-8 -*-
"""渲染修正版 PCB 的 3D 模型（STEP→STL 零部件）。

用法：blender --background --python render_pcb3d.py -- <STL目录> <输出目录>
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
scene.cycles.samples = 96
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.view_settings.exposure = -0.2

world = bpy.data.worlds.new('world')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs[0].default_value = (0.05, 0.055, 0.06, 1.0)


def material(name, color, rough=0.45, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metallic
    return m


MATS = {
    'board': material('board', (0.03, 0.045, 0.03), rough=0.55),
    'cap': material('cap', (0.62, 0.52, 0.36), rough=0.5),
    'res': material('res', (0.03, 0.03, 0.03), rough=0.4),
    'led': material('led', (0.75, 0.2, 0.15), rough=0.35),
    'gold': material('gold', (0.83, 0.62, 0.22), rough=0.3, metallic=1.0),
    'chip': material('chip', (0.12, 0.12, 0.14), rough=0.45),
    'other': material('other', (0.25, 0.25, 0.27), rough=0.5),
}

objs = []
for fn in sorted(os.listdir(stl_dir)):
    if not fn.lower().endswith('.stl'):
        continue
    before = set(bpy.data.objects)
    try:
        bpy.ops.wm.stl_import(filepath=os.path.join(stl_dir, fn))
    except Exception:
        bpy.ops.import_mesh.stl(filepath=os.path.join(stl_dir, fn))
    new = [o for o in bpy.data.objects if o not in before]
    if not new:
        continue
    obj = new[0]
    obj.scale = (0.001, 0.001, 0.001)
    key = 'other'
    if fn.startswith('Board'):
        key = 'board'
    elif fn.startswith('C'):
        key = 'cap'
    elif fn.startswith('R'):
        key = 'res'
    elif fn.startswith('LED'):
        key = 'led'
    elif fn.startswith(('U', 'J', 'SW', 'Y', 'L', 'TP')):
        key = 'chip'
    obj.data.materials.append(MATS[key])
    objs.append(obj)

bpy.context.view_layer.update()
pts = [obj.matrix_world @ Vector(c) for obj in objs for c in obj.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center = (lo + hi) / 2
radius = (hi - lo).length / 2
print('bbox(mm) %.1f x %.1f x %.1f' % ((hi.x - lo.x) * 1000, (hi.y - lo.y) * 1000, (hi.z - lo.z) * 1000))

bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, lo.z - 0.0003))
ground = bpy.context.active_object
ground.scale = (0.25, 0.25, 1)
ground.data.materials.append(material('ground', (0.12, 0.13, 0.15), rough=0.8))


def add_light(name, offset, power):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = power * (radius / 0.04) ** 2
    data.size = radius * 1.4
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = center + Vector(offset) * radius
    obj.rotation_euler = (center - obj.location).to_track_quat('-Z', 'Y').to_euler()


add_light('key', (-1.6, -1.8, 2.2), 2.4)
add_light('fill', (2.0, -1.2, 1.0), 0.8)
add_light('rim', (0.4, 2.2, 1.2), 1.6)

cam_data = bpy.data.cameras.new('cam')
cam_data.lens = 70
cam_data.clip_start = 0.0005
cam_data.clip_end = 10
cam = bpy.data.objects.new('cam', cam_data)
scene.collection.objects.link(cam)
scene.camera = cam


def render(name, direction, distance):
    d = Vector(direction).normalized()
    cam.location = center + d * distance
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out_dir, name)
    bpy.ops.render.render(write_still=True)
    print('render', name)


render('pcb3d-top.png', (0.55, -0.7, 0.75), radius * 3.4)
# 翻面看背面
for o in objs:
    o.rotation_euler = (3.14159265, 0, 0)
bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center2 = (lo + hi) / 2
ground.location.z = lo.z - 0.0003
for nm, off in (('key', (-1.6, -1.8, 2.2)), ('fill', (2.0, -1.2, 1.0)), ('rim', (0.4, 2.2, 1.2))):
    o = bpy.data.objects[nm]
    o.location = center2 + Vector(off) * radius
    o.rotation_euler = (center2 - o.location).to_track_quat('-Z', 'Y').to_euler()
render('pcb3d-bottom.png', (0.55, -0.7, 0.75), radius * 3.6)
