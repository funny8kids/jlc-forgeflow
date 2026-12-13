# 渲染官方 65x50 PCB 3D（STEP → Blender，双视角）
import bpy
import math
from mathutils import Vector

STEP = r'H:\游戏\嘉立创\jlc-forgeflow\docs\cases\flipper-one\official-pcb\Official65x50_3D.step'
OUT_DIR = r'H:\游戏\嘉立创\jlc-forgeflow\docs\cases\flipper-one\official-pcb\renders'

import os
os.makedirs(OUT_DIR, exist_ok=True)

# 清空场景
bpy.ops.wm.read_factory_settings(use_empty=True)

BOARD_STL = 'H:/游戏/嘉立创/jlc-forgeflow/docs/cases/flipper-one/official-pcb/board.stl'
PARTS_STL = 'H:/游戏/嘉立创/jlc-forgeflow/docs/cases/flipper-one/official-pcb/parts.stl'
print('importing STLs...', flush=True)
bpy.ops.wm.stl_import(filepath=BOARD_STL)
board_ob = bpy.context.active_object
board_ob.name = 'board'
bpy.ops.wm.stl_import(filepath=PARTS_STL)
parts_ob = bpy.context.active_object
parts_ob.name = 'parts'
print('imported objects:', len(bpy.context.scene.objects), flush=True)
mat_board = bpy.data.materials.new('pcb_board')
mat_board.use_nodes = True
mb = mat_board.node_tree.nodes['Principled BSDF']
mb.inputs['Base Color'].default_value = (0.012, 0.065, 0.04, 1)
mb.inputs['Roughness'].default_value = 0.35
mat_parts = bpy.data.materials.new('pcb_parts')
mat_parts.use_nodes = True
mp = mat_parts.node_tree.nodes['Principled BSDF']
mp.inputs['Base Color'].default_value = (0.45, 0.46, 0.48, 1)
mp.inputs['Roughness'].default_value = 0.45
mp.inputs['Metallic'].default_value = 0.35
board_ob.data.materials.append(mat_board)
parts_ob.data.materials.append(mat_parts)

# 计算包围盒
mn = Vector((1e18, 1e18, 1e18))
mx = Vector((-1e18, -1e18, -1e18))
for ob in bpy.context.scene.objects:
    if ob.type != 'MESH':
        continue
    for c in ob.bound_box:
        w = ob.matrix_world @ Vector(c)
        mn = Vector((min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)))
        mx = Vector((max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)))
center = (mn + mx) / 2
size = (mx - mn)
diag = size.length
print('bounds', tuple(mn), tuple(mx), 'diag', diag, flush=True)

# 地面阴影板
bpy.ops.mesh.primitive_plane_add(size=diag * 6, location=(center.x, center.y, mn.z - diag * 0.02))
floor = bpy.context.active_object
mat_floor = bpy.data.materials.new('floor')
mat_floor.use_nodes = True
mat_floor.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.08, 0.085, 0.09, 1)
mat_floor.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
floor.data.materials.append(mat_floor)

# 灯光
def add_area(loc, energy, size_):
    bpy.ops.object.light_add(type='AREA', location=loc)
    L = bpy.context.active_object
    L.data.energy = energy
    L.data.size = size_
    L.rotation_euler = (math.radians(35), 0, math.radians(20))
    return L

add_area((center.x + diag, center.y - diag, mn.z + diag), 2600, diag)
add_area((center.x - diag, center.y + diag * 0.8, mn.z + diag * 0.7), 1400, diag * 0.8)
sun = bpy.data.lights.new('sun', 'SUN')
sun.energy = 4.5
sun_ob = bpy.data.objects.new('sun', sun)
bpy.context.scene.collection.objects.link(sun_ob)
sun_ob.rotation_euler = (math.radians(45), math.radians(15), math.radians(35))

# 世界光
world = bpy.data.worlds.new('World')
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.72, 0.76, 0.82, 1)
bg.inputs['Strength'].default_value = 0.8

# 相机
def add_cam(loc, target, lens=50):
    cam_data = bpy.data.cameras.new('cam')
    cam_data.lens = lens
    cam = bpy.data.objects.new('cam', cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    d = (Vector(target) - Vector(loc)).normalized()
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return cam

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1800
scene.render.resolution_y = 1300
scene.render.film_transparent = False
try:
    scene.eevee.taa_render_samples = 64
except Exception:
    pass

views = {
    'top-iso': (center + Vector((diag * 0.72, -diag * 0.9, diag * 0.95)), 50),
    'front-iso': (center + Vector((-diag * 0.85, -diag * 0.85, diag * 0.55)), 50),
    'top': (center + Vector((0.001, -0.02 * diag, diag * 1.35)), 55),
}
for name, (loc, lens) in views.items():
    cam = add_cam(loc, center, lens)
    scene.camera = cam
    scene.render.filepath = os.path.join(OUT_DIR, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', name, flush=True)
print('DONE', flush=True)
