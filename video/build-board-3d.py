# 用 FreeCAD 把 555 呼吸灯板建成实体模型，导出 STEP 与分组 STL。
# 用法：freecadcmd.exe build-board-3d.py [board.json 路径]
#
# 坐标：PCB 数据里 y 轴向上、范围约 -50.8..0，这里平移到 0..50.8。
# 单位：JSON 里已经是 mm。

import json
import math
import os
import sys

import FreeCAD
import Part
import Mesh

HERE = os.path.dirname(os.path.abspath(__file__))
# freecadcmd 会把脚本名放在 sys.argv[1]，真正的参数从 argv[2] 开始
JSON_PATH = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, 'board.json')

if not os.path.exists(JSON_PATH):
    raise SystemExit('找不到数据文件：%s' % JSON_PATH)

with open(JSON_PATH, 'r', encoding='utf-8') as f:
    data = json.load(f)

BOARD = data['board']
W = BOARD['width']
H = BOARD['height']
T = BOARD['thickness']

# PCB 的 y 是负值向下，平移到 0..H
OFFSET_Y = H

def P(x, y, z=0.0):
    return FreeCAD.Vector(x, y + OFFSET_Y, z)

doc = FreeCAD.newDocument('BreathingLED')

print('板框 %.2f x %.2f x %.2f mm' % (W, H, T))

# ---- 板子本体 ----
board_shape = Part.makeBox(W, H, T)

# ---- 焊盘（顶层薄片，带孔的做成环形）----
pad_shapes = []
for pad in data['pads']:
    w = pad['w']
    h = pad['h']
    if int(pad.get('rotation', 0)) % 180 == 90:
        w, h = h, w
    hole = pad.get('hole', 0)
    z = T
    if hole and hole > 0.1:
        outer = Part.makeCylinder(max(w, h) / 2.0, 0.06)
        inner = Part.makeCylinder(hole / 2.0, 0.06)
        ring = outer.cut(inner)
        ring.translate(P(pad['x'], pad['y'], z))
        pad_shapes.append(ring)
    else:
        b = Part.makeBox(w, h, 0.06)
        b.translate(P(pad['x'] - w / 2.0, pad['y'] - h / 2.0, z))
        pad_shapes.append(b)

# ---- 走线（顶层铜箔）----
track_shapes = []
for t in data['tracks']:
    dx = t['x2'] - t['x1']
    dy = t['y2'] - t['y1']
    length = math.hypot(dx, dy)
    if length < 1e-6:
        continue
    width = t['width']
    seg = Part.makeBox(length, width, 0.035)
    seg.translate(FreeCAD.Vector(-length / 2.0, -width / 2.0, 0))
    angle = math.degrees(math.atan2(dy, dx))
    seg.rotate(FreeCAD.Vector(0, 0, 0), FreeCAD.Vector(0, 0, 1), angle)
    seg.translate(P((t['x1'] + t['x2']) / 2.0, (t['y1'] + t['y2']) / 2.0, T))
    track_shapes.append(seg)

# ---- 过孔 ----
via_shapes = []
for v in data['vias']:
    outer = Part.makeCylinder(v['diameter'] / 2.0, T + 0.12)
    inner = Part.makeCylinder(max(v['hole'] / 2.0, 0.1), T + 0.14)
    ring = outer.cut(inner)
    ring.translate(P(v['x'], v['y'], -0.06))
    via_shapes.append(ring)

# ---- 器件本体（按焊盘包围盒 + 封装高度），按类型分组便于上不同材质 ----
def comp_class(fp):
    fp = str(fp or '')
    if fp.startswith('DIP') or fp.startswith('ESOP'):
        return 'components_ic'
    if fp.startswith('USB-C') or fp.startswith('CONN'):
        return 'components_conn'
    return 'components_passive'

comp_groups = {'components_ic': [], 'components_conn': [], 'components_passive': []}
for c in data['components']:
    body = Part.makeBox(c['w'], c['h'], c['height'])
    body.translate(P(c['x'] - c['w'] / 2.0, c['y'] - c['h'] / 2.0, T + 0.06))
    comp_groups[comp_class(c.get('footprint'))].append(body)
comp_shapes = comp_groups['components_ic'] + comp_groups['components_conn'] + comp_groups['components_passive']

GROUPS = [
    ('board', [board_shape]),
    ('pads', pad_shapes),
    ('tracks', track_shapes),
    ('vias', via_shapes),
    ('components_ic', comp_groups['components_ic']),
    ('components_conn', comp_groups['components_conn']),
    ('components_passive', comp_groups['components_passive']),
]

objs = []
for name, shapes in GROUPS:
    if not shapes:
        continue
    compound = shapes[0] if len(shapes) == 1 else Part.makeCompound(shapes)
    obj = doc.addObject('Part::Feature', name)
    obj.Shape = compound
    objs.append(obj)
    print('%-12s 图元 %3d' % (name, len(shapes)))

doc.recompute()

# 导出 STEP（整体实体）与分组 STL（供渲染上材质）
step_path = os.path.join(HERE, 'BreathingLED-3D.step')
Part.export(objs, step_path)
print('STEP: %s' % step_path)

for name, _ in GROUPS:
    stl_path = os.path.join(HERE, 'stl_%s.stl' % name)
    target = doc.getObject(name)
    if target is None:
        continue
    Mesh.export([target], stl_path)
    size = os.path.getsize(stl_path)
    print('STL : %s (%d bytes)' % (stl_path, size))

FreeCAD.closeDocument(doc.Name)
print('完成')
