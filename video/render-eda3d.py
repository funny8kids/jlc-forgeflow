# 渲染嘉立创 EDA 导出的真实 3D 模型（OBJ + MTL）。
# 注意：该 OBJ 是 Y 轴朝上，所以相机与灯光的「上方向」都按 +Y 处理，不改网格。
# 用法：blender --background --python render-eda3d.py

import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('--python') + 1]))
OBJ = os.path.join(HERE, 'eda3d', 'BreathingLED-3D.obj.obj')
OUT = os.path.join(HERE, 'render-eda3d.png')

if not os.path.exists(OBJ):
    raise SystemExit('找不到 OBJ：%s' % OBJ)

bpy.ops.wm.read_factory_settings(use_empty=True)

bpy.ops.wm.obj_import(filepath=OBJ)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('没有导入到任何网格')

bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.active_object
obj.name = 'Board'
print('网格:', obj.name, '| 顶点:', len(obj.data.vertices), '| 面:', len(obj.data.polygons), '| 材质槽:', len(obj.data.materials))

# ---- 材质：基板改绿色阻焊，其余保留嘉立创给的基色 ----
me = obj.data
area = {}
for poly in me.polygons:
    area[poly.material_index] = area.get(poly.material_index, 0.0) + poly.area
board_idx = max(area, key=area.get) if area else -1
print('基板材质疑为索引:', board_idx)

for mi, mat in enumerate(me.materials):
    if not mat:
        continue
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if not bsdf:
        continue
    r, g, b = bsdf.inputs['Base Color'].default_value[:3]
    if mi == board_idx:
        # 嘉立创导出的基板是通用黄绿，按真实阻焊改深绿
        bsdf.inputs['Base Color'].default_value = (0.016, 0.082, 0.050, 1.0)
        bsdf.inputs['Metallic'].default_value = 0.0
        bsdf.inputs['Roughness'].default_value = 0.42
        continue
    # 金色（焊盘/铜）给高金属度
    if r > 0.4 and g > 0.28 and b < 0.22:
        bsdf.inputs['Metallic'].default_value = 0.9
        bsdf.inputs['Roughness'].default_value = 0.3
    # 白色（丝印）保持哑光
    elif r > 0.88 and g > 0.88 and b > 0.88:
        bsdf.inputs['Metallic'].default_value = 0.0
        bsdf.inputs['Roughness'].default_value = 0.55
    # 深色（器件本体）
    elif max(r, g, b) < 0.35:
        bsdf.inputs['Metallic'].default_value = 0.05
        bsdf.inputs['Roughness'].default_value = 0.5
    else:
        bsdf.inputs['Metallic'].default_value = 0.15
        bsdf.inputs['Roughness'].default_value = 0.5

# ---- 包围盒：直接读顶点，Y 是上方向 ----
xs = [v.co.x for v in obj.data.vertices]
ys = [v.co.y for v in obj.data.vertices]
zs = [v.co.z for v in obj.data.vertices]
min_v = Vector((min(xs), min(ys), min(zs)))
max_v = Vector((max(xs), max(ys), max(zs)))
center = (min_v + max_v) / 2.0
size = max_v - min_v
print('包围盒:', tuple(round(v, 2) for v in size), '| 中心:', tuple(round(v, 2) for v in center))

SCALE = 0.001
obj.scale = (SCALE, SCALE, SCALE)
obj.location = (-center.x * SCALE, -center.y * SCALE, -center.z * SCALE)

board_size = max(size.x, size.z) * SCALE
# 判断上方向：板面应占两个大轴，厚度轴最小
axes = [('X', size.x), ('Y', size.y), ('Z', size.z)]
axes.sort(key=lambda a: a[1])
UP = axes[0][0]          # 最小的是厚度方向
PLANE = [axes[1][0], axes[2][0]]
print('尺寸:', tuple(round(v, 2) for v in size), '| 判定上方向:', UP, '| 板面轴:', PLANE)
board_size = max(axes[1][1], axes[2][1]) * SCALE
print('板面尺寸(m):', round(board_size, 4))

# ---- 相机：斜上方俯视，上方向 +Y ----
cam_data = bpy.data.cameras.new('Cam')
cam_data.lens = 72
cam = bpy.data.objects.new('Cam', cam_data)
bpy.context.collection.objects.link(cam)
bpy.context.scene.camera = cam

# 先定方向，再用相机自身把它拟合到模型包围盒
d = Vector((0.62, -0.72, 0.62)).normalized()
cam.location = d * max(size) * SCALE * 2.0
cam.rotation_euler = (-d).to_track_quat('-Z', 'Z').to_euler()
bpy.context.view_layer.update()

corners = []
for c in obj.bound_box:
    w = obj.matrix_world @ Vector(c)
    corners.extend([w.x, w.y, w.z])
try:
    loc, _scale = cam.camera_fit_coords(bpy.context.evaluated_depsgraph_get(), corners)
    cam.location = Vector(loc) + d * max(size) * SCALE * 0.35
    print('相机位置:', tuple(round(v, 4) for v in cam.location))
except Exception as e:
    print('取景失败，用默认距离:', e)

# ---- 地面：法线朝 +Y ----
floor_y = (min_v.y - center.y) * SCALE - 0.0004
bpy.ops.mesh.primitive_plane_add(size=board_size * 12, location=(0, floor_y, 0))
floor = bpy.context.active_object
floor.rotation_euler = (math.radians(90), 0, 0)
fm = bpy.data.materials.new('Floor')
fm.use_nodes = True
fb = fm.node_tree.nodes.get('Principled BSDF')
fb.inputs['Base Color'].default_value = (0.014, 0.016, 0.02, 1)
fb.inputs['Roughness'].default_value = 0.8
floor.data.materials.append(fm)

# ---- 三点布光 ----
def add_area(name, loc, energy, size_, color=(1, 1, 1)):
    light = bpy.data.lights.new(name, type='AREA')
    light.energy = energy
    light.size = size_
    light.color = color
    o = bpy.data.objects.new(name, light)
    o.location = loc
    d = Vector((0, 0, 0)) - Vector(loc)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)

add_area('Key', (board_size * 0.85, board_size * 1.2, board_size * 0.75), 1.2, board_size * 1.0)
add_area('Fill', (-board_size * 1.0, board_size * 0.55, board_size * 0.55), 0.45, board_size * 1.3, (0.75, 0.85, 1.0))
add_area('Rim', (board_size * 0.1, board_size * 0.9, -board_size * 1.0), 0.8, board_size * 0.9, (1.0, 0.92, 0.8))

# ---- 世界 ----
world = bpy.data.worlds.new('World')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.03, 0.038, 0.048, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
bpy.context.scene.world = world

# ---- 渲染 ----
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.render.resolution_x = 1920
scene.render.resolution_y = 1280
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = -1.8

scene.render.filepath = OUT
print('开始渲染 →', OUT)
bpy.ops.render.render(write_still=True)
print('渲染完成:', os.path.exists(OUT), os.path.getsize(OUT) if os.path.exists(OUT) else 0)
