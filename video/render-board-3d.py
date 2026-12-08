# 在 Blender 里渲染 FreeCAD 导出的板子实体（分组 STL，按组上材质）。
# 用法：blender --background --python render-board-3d.py

import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(bpy.data.filepath)) if bpy.data.filepath else None
if not HERE:
    # --python 运行时没有 blend 文件，退回脚本所在目录
    HERE = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('--python') + 1]))

OUT = os.path.join(HERE, 'render-3d.png')

# ---- 清空默认场景 ----
bpy.ops.wm.read_factory_settings(use_empty=True)

def import_stl(path):
    if not os.path.exists(path):
        print('缺少文件:', path)
        return None
    before = set(bpy.data.objects)
    try:
        bpy.ops.wm.stl_import(filepath=path)
    except AttributeError:
        bpy.ops.import_mesh.stl(filepath=path)
    new = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    return new[0] if new else None

def make_material(name, color, metallic, roughness, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = alpha
    return mat

MATERIALS = {
    'board': make_material('PCB', (0.012, 0.075, 0.048), 0.0, 0.45),
    'pads': make_material('Gold', (0.90, 0.66, 0.24), 0.9, 0.28),
    'tracks': make_material('Copper', (0.62, 0.36, 0.12), 0.8, 0.40),
    'vias': make_material('Via', (0.88, 0.64, 0.22), 0.9, 0.30),
    'components_ic': make_material('ICBody', (0.010, 0.011, 0.014), 0.0, 0.38),
    'components_conn': make_material('ConnBody', (0.16, 0.165, 0.175), 0.35, 0.45),
    'components_passive': make_material('Passive', (0.022, 0.024, 0.028), 0.0, 0.55),
}

loaded = []
for group, mat in MATERIALS.items():
    obj = import_stl(os.path.join(HERE, 'stl_%s.stl' % group))
    if not obj:
        continue
    obj.name = group
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = False
    # 器件方块加倒角，避免一眼看过去像纯方盒
    if group.startswith('components'):
        bev = obj.modifiers.new('Bevel', 'BEVEL')
        bev.width = 0.00025
        bev.segments = 2
        bev.limit_method = 'ANGLE'
    loaded.append(group)

print('已载入:', loaded)
if not loaded:
    raise SystemExit('没有载入任何几何体')

# ---- 居中并统一缩放（STL 单位是 mm，缩到 Blender 的米制更自然）----
SCALE = 0.001
min_v = Vector((1e9, 1e9, 1e9))
max_v = Vector((-1e9, -1e9, -1e9))
for group in loaded:
    obj = bpy.data.objects[group]
    for corner in obj.bound_box:
        v = obj.matrix_world @ Vector(corner)
        min_v = Vector((min(min_v[i], v[i]) for i in range(3)))
        max_v = Vector((max(max_v[i], v[i]) for i in range(3)))

center = (min_v + max_v) / 2.0
size = max_v - min_v
print('包围盒(mm):', tuple(round(v, 2) for v in size))

for group in loaded:
    obj = bpy.data.objects[group]
    obj.scale = (SCALE, SCALE, SCALE)
    obj.location = (-center.x * SCALE, -center.y * SCALE, -center.z * SCALE)

board_size = max(size.x, size.y) * SCALE

# ---- 板面丝印位号 ----
import json as _json
with open(os.path.join(HERE, 'board.json'), 'r', encoding='utf-8') as _f:
    _data = _json.load(_f)

silk = bpy.data.materials.new('Silk')
silk.use_nodes = True
_bsdf = silk.node_tree.nodes.get('Principled BSDF')
_bsdf.inputs['Base Color'].default_value = (0.88, 0.90, 0.92, 1.0)
_bsdf.inputs['Roughness'].default_value = 0.55

# 网格最终位置是 (p - center) * SCALE，丝印要用同一套变换
_board_h_mm = _data['board']['height']
_silk_count = 0
for comp in _data['components']:
    curve = bpy.data.curves.new(type='FONT', name='t_' + comp['designator'])
    curve.body = comp['designator']
    curve.size = 0.0024
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    obj = bpy.data.objects.new('silk_' + comp['designator'], curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(silk)

    x_mm = comp['x']
    y_mm = comp['y'] + _board_h_mm        # FreeCAD 里的平移
    z_mm = 1.6 + comp['height'] + 0.05

    obj.location = (
        (x_mm - center.x) * SCALE,
        (y_mm - center.y) * SCALE,
        (z_mm - center.z) * SCALE,
    )
    # Blender 文字默认就平躺在 XY 面、朝向 +Z，不要再转，否则会立起来
    obj.rotation_euler = (0, 0, 0)
    _silk_count += 1

print('丝印位号:', _silk_count)

# ---- 相机：3/4 俯视 ----
cam_data = bpy.data.cameras.new('Cam')
cam_data.lens = 62
cam = bpy.data.objects.new('Cam', cam_data)
bpy.context.collection.objects.link(cam)
bpy.context.scene.camera = cam

dist = board_size * 1.95
cam.location = (dist * 0.58, -dist * 0.68, dist * 0.52)
direction = Vector((0, board_size * 0.02, 0)) - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

# ---- 地面：接住投影（必须放在平移后模型的最低点之下）----
scene_min_z = (min_v.z - center.z) * SCALE
bpy.ops.mesh.primitive_plane_add(size=board_size * 10, location=(0, 0, scene_min_z - 0.0006))
floor = bpy.context.active_object
floor_mat = make_material('Floor', (0.016, 0.018, 0.022), 0.0, 0.8)
floor.data.materials.append(floor_mat)
print('地面 z =', round(scene_min_z - 0.0006, 5))

# ---- 灯光：三点布光 ----
def add_area(name, loc, energy, size, color=(1, 1, 1)):
    light = bpy.data.lights.new(name, type='AREA')
    light.energy = energy
    light.size = size
    light.color = color
    obj = bpy.data.objects.new(name, light)
    obj.location = loc
    d = Vector((0, 0, 0)) - Vector(loc)
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(obj)

# 灯光功率要按场景尺度算：板子只有 7cm，几瓦就足够，
# 距离约 0.1m 时 120W 会把画面直接打爆。
add_area('Key', (board_size * 0.9, -board_size * 0.8, board_size * 1.5), 1.0, board_size * 1.1)
add_area('Fill', (-board_size * 1.1, -board_size * 0.4, board_size * 0.7), 0.35, board_size * 1.3, (0.75, 0.85, 1.0))
add_area('Rim', (0.0, board_size * 1.2, board_size * 1.0), 1.1, board_size * 0.8, (1.0, 0.9, 0.75))

# ---- 背景：深色 ----
world = bpy.data.worlds.new('World')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.035, 0.045, 0.055, 1.0)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
bpy.context.scene.world = world

# ---- 渲染设置 ----
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 64
scene.cycles.use_denoising = True
scene.render.resolution_x = 1920
scene.render.resolution_y = 1280
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False
# 板子只有 7cm，面积光在 0.1m 距离上非常亮，用曝光补偿压到正常亮度
scene.view_settings.exposure = -1.9

# 优先用 AgX：高光滚降自然，不会把金属打成纯白
available = [t.identifier for t in bpy.types.ColorManagedViewSettings.bl_rna.properties['view_transform'].enum_items]
for want in ('AgX', 'Filmic', 'Standard'):
    if want in available:
        scene.view_settings.view_transform = want
        print('色彩变换:', want)
        break

scene.render.filepath = OUT
print('开始渲染 →', OUT)
bpy.ops.render.render(write_still=True)
print('渲染完成:', os.path.exists(OUT), os.path.getsize(OUT) if os.path.exists(OUT) else 0)
