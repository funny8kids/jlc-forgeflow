# 渲染嘉立创 EDA 导出的真实 3D 模型（OBJ + MTL）。
# 用法：
#   blender --background --python render-eda3d.py -- \
#     [--azimuth 0] [--elevation 42] [--samples 96] [--scale 100] [--out render-eda3d.png]

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('--python') + 1]))
OBJ = os.path.join(HERE, 'eda3d', 'BreathingLED-3D.obj.obj')

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default, cast=float):
    return cast(ARGS[ARGS.index(name) + 1]) if name in ARGS else default


AZIMUTH = arg('--azimuth', 90.0)
ELEVATION = arg('--elevation', 50.0)
EXPOSURE = arg('--exposure', -2.8)
SAMPLES = arg('--samples', 96, int)
SCALE_PCT = arg('--scale', 100, int)
OUT = os.path.abspath(arg('--out', os.path.join(HERE, 'render-eda3d.png'), str))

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
me = obj.data
print('网格:', obj.name, '| 顶点:', len(me.vertices), '| 面:', len(me.polygons), '| 材质槽:', len(me.materials))

# ---- 材质：基板改绿色阻焊，其余保留嘉立创给的基色 ----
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


# ---- 归一化：把板面放平到 XY 平面，厚度方向朝 +Z ----
def world_verts(o):
    bpy.context.view_layer.update()
    mw = o.matrix_world
    return [mw @ v.co for v in o.data.vertices]


def bounds(verts):
    mn = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    mx = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    return mn, mx


mn, mx = bounds([v.co for v in me.vertices])
raw = mx - mn
ext = {'X': raw.x, 'Y': raw.y, 'Z': raw.z}
thin = min(ext, key=ext.get)
print('原始包围盒:', {k: round(v, 2) for k, v in ext.items()}, '| 厚度轴:', thin)

SCALE = 0.001  # 嘉立创导出单位是 mm
obj.scale = (SCALE, SCALE, SCALE)
obj.rotation_euler = {'Z': (0, 0, 0), 'Y': (math.pi / 2, 0, 0), 'X': (0, -math.pi / 2, 0)}[thin]
obj.location = (0, 0, 0)
verts = world_verts(obj)
mn, mx = bounds(verts)
obj.location = -(mn + mx) / 2
verts = world_verts(obj)
mn, mx = bounds(verts)
size = mx - mn
board_size = max(size.x, size.y)
print('放平后尺寸(m):', tuple(round(v, 4) for v in size), '| 板面长边:', round(board_size, 4))

# ---- 渲染设置（取景要用到分辨率，先定） ----
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.render.resolution_percentage = SCALE_PCT
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = EXPOSURE

# ---- 相机 ----
cam_data = bpy.data.cameras.new('Cam')
cam_data.lens = 72
# 板子只有几厘米，默认 0.1 m 的近裁剪面会把模型切掉大半
cam_data.clip_start = 0.001
cam_data.clip_end = 10.0
cam = bpy.data.objects.new('Cam', cam_data)
bpy.context.collection.objects.link(cam)
scene.camera = cam

az, el = math.radians(AZIMUTH), math.radians(ELEVATION)
back = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el))).normalized()
# 显式构造 look-at 基向量：+Z 指向相机，+Y 尽量朝世界上方
right = Vector((0, 0, 1)).cross(back).normalized()
up = back.cross(right).normalized()
rot = Matrix((right, up, back)).transposed().to_quaternion()

# camera.angle 是横向视场；竖向更窄，取景必须按竖向算，否则上下会裁掉
half_h = cam_data.angle / 2.0
half_v = math.atan(math.tan(half_h) * scene.render.resolution_y / scene.render.resolution_x)
tan_h, tan_v = math.tan(half_h), math.tan(half_v)


def project(cam_loc):
    xs, ys = [], []
    for v in verts:
        r = v - cam_loc
        depth = -r.dot(back)
        if depth <= 1e-9:
            return None
        xs.append(r.dot(right) / (depth * tan_h))
        ys.append(r.dot(up) / (depth * tan_v))
    return xs, ys


# 迭代取景：把投影包围盒挪到画面正中，再缩放距离让它刚好填满
target = Vector((0, 0, 0))
dist = max(v.length for v in verts) / min(tan_h, tan_v)
for _ in range(60):
    cam_loc = target + back * dist
    p = project(cam_loc)
    if p is None:
        dist *= 1.5
        continue
    xs, ys = p
    cx, cy = (min(xs) + max(xs)) / 2.0, (min(ys) + max(ys)) / 2.0
    half = max(max(abs(min(xs)), abs(max(xs))), max(abs(min(ys)), abs(max(ys))))
    target = target + right * (cx * dist * tan_h) + up * (cy * dist * tan_v)
    dist *= half / 0.88

cam.location = target + back * dist
cam.rotation_euler = rot.to_euler()
fx, fy = project(cam.location)
print('方位角:', AZIMUTH, '| 仰角:', ELEVATION, '| 距离(m):', round(dist, 4))
print('取景结果: x %.2f..%.2f  y %.2f..%.2f  (应在 ±0.88 内)' % (min(fx), max(fx), min(fy), max(fy)))


# ---- 三点布光：跟随相机方位，主光在左前上 ----
def add_area(name, pos, energy, size_, color=(1, 1, 1)):
    light = bpy.data.lights.new(name, type='AREA')
    light.energy = energy
    light.size = size_
    light.color = color
    o = bpy.data.objects.new(name, light)
    o.location = pos
    # 面光沿自身 -Z 出射，所以让 +Z 指向「光源 → 目标」的反方向
    o.rotation_euler = (Vector(pos) - target).to_track_quat('Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)


add_area('Key', target + back * (board_size * 0.9) - right * (board_size * 0.7) + up * (board_size * 0.8), 1.2, board_size * 1.0)
add_area('Fill', target + back * (board_size * 0.8) + right * (board_size * 0.9) + up * (board_size * 0.2), 0.22, board_size * 1.3, (0.75, 0.85, 1.0))
add_area('Rim', target - back * (board_size * 0.9) - right * (board_size * 0.3) + up * (board_size * 0.5), 0.5, board_size * 0.9, (1.0, 0.92, 0.8))

# ---- 世界 ----
world = bpy.data.worlds.new('World')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.03, 0.038, 0.048, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
scene.world = world

scene.render.filepath = OUT
print('开始渲染 →', OUT)
bpy.ops.render.render(write_still=True)
print('渲染完成:', os.path.exists(OUT), os.path.getsize(OUT) if os.path.exists(OUT) else 0)
