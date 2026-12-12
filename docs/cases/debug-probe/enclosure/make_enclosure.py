# -*- coding: utf-8 -*-
"""参数化生成 Debug Probe 外壳（底壳 + 顶板）。

用法（freecadcmd 把脚本名放在 argv[1]，真参数从 argv[2] 开始）：
    freecadcmd make_enclosure.py <board.json> <输出目录>

所有尺寸都从 board.json 读，脚本里不写死板子尺寸；板子定稿后只改 JSON。
坐标：外壳原点在外框左下角，板子原点平移 (wall + clearance, wall + clearance)。
"""
import json
import os
import sys

import FreeCAD
import Mesh
import Part
from FreeCAD import Vector

argv = sys.argv
if len(argv) < 4:
    raise SystemExit('用法：freecadcmd make_enclosure.py <board.json> <输出目录>')

board_path = argv[2]
out_dir = argv[3]
os.makedirs(out_dir, exist_ok=True)

with open(board_path, encoding='utf-8') as fh:
    cfg = json.load(fh)

b = cfg['board']
c = cfg['components']
e = cfg['enclosure']
holes = cfg['mountingHoles']

W, H, T = b['width'], b['height'], b['thickness']
wall, clr = e['wall'], e['clearance']
tB, tT = e['bottomThickness'], e['topThickness']
standoff = e['standoff']
tall = e['tallestComponent']
top_margin = 1.0

outer_w = W + 2 * clr + 2 * wall
outer_h = H + 2 * clr + 2 * wall
ox = wall + clr
oy = wall + clr

board_z = tB + standoff
board_top = board_z + T
cavity_h = standoff + T + tall + top_margin
plate_z = tB + cavity_h

print('外壳外形 %.1f x %.1f x %.1f mm' % (outer_w, outer_h, plate_z + tT))
print('板子底面 z=%.2f，顶面 z=%.2f，顶板底面 z=%.2f' % (board_z, board_top, plate_z))


def pierce_wall(shape, side, cx, cy, length, height):
    """在侧壁上开一个贯穿壁厚的矩形孔。cx/cy 是板坐标下的孔中心。"""
    z0 = board_top - 0.3
    if side == 'right':
        box = Part.makeBox(wall + 1.0, length, height, Vector(outer_w - wall - 0.5, oy + cy - length / 2.0, z0))
    elif side == 'left':
        box = Part.makeBox(wall + 1.0, length, height, Vector(-0.5, oy + cy - length / 2.0, z0))
    elif side == 'back':
        box = Part.makeBox(length, wall + 1.0, height, Vector(ox + cx - length / 2.0, outer_h - wall - 0.5, z0))
    elif side == 'front':
        box = Part.makeBox(length, wall + 1.0, height, Vector(ox + cx - length / 2.0, -0.5, z0))
    else:
        raise ValueError('未知侧边：%s' % side)
    return shape.cut(box)


# ---- 底壳 ----
outer = Part.makeBox(outer_w, outer_h, plate_z, Vector(0, 0, 0))
cavity = Part.makeBox(W + 2 * clr, H + 2 * clr, cavity_h + 1.0, Vector(ox - clr, oy - clr, tB))
bottom = outer.cut(cavity)

# 安装柱：顶面正好托住板子底面
post_r = e['screwHeadDiameter'] / 2.0
hole_r = e['screwDiameter'] / 2.0
for p in holes['positions']:
    px, py = ox + p['x'], oy + p['y']
    post = Part.makeCylinder(post_r, standoff, Vector(px, py, tB))
    bottom = bottom.fuse(post)
for p in holes['positions']:
    px, py = ox + p['x'], oy + p['y']
    drill = Part.makeCylinder(hole_r, standoff + tB + 1.0, Vector(px, py, -0.5))
    bottom = bottom.cut(drill)

# 侧壁开孔
usb = c['usbC']
bottom = pierce_wall(bottom, usb['side'], usb['centerX'], usb['centerY'], usb['width'], usb['height'])
dbg = c['debugPort']
bottom = pierce_wall(bottom, dbg['side'], dbg['centerX'], dbg['centerY'], dbg['length'], dbg['height'])
btn = c['mcuResetBootButton']
bottom = pierce_wall(bottom, btn['side'], btn['centerX'], btn['centerY'], btn['width'], btn['height'])

# ---- 顶板 ----
top = Part.makeBox(outer_w, outer_h, tT, Vector(0, 0, plate_z))

led_r = c['ledDiameter'] / 2.0
for led in c['leds']:
    cut = Part.makeCylinder(led_r, tT + 1.0, Vector(ox + led['x'], oy + led['y'], plate_z - 0.5))
    top = top.cut(cut)

sw = c['cpuResetButton']
top = top.cut(Part.makeCylinder(sw['diameter'] / 2.0, tT + 1.0, Vector(ox + sw['centerX'], oy + sw['centerY'], plate_z - 0.5)))

fp = c['fivePin']
slot = Part.makeBox(fp['width'], fp['length'], tT + 1.0,
                    Vector(ox + fp['centerX'] - fp['width'] / 2.0, oy + fp['centerY'] - fp['length'] / 2.0, plate_z - 0.5))
top = top.cut(slot)

for p in holes['positions']:
    px, py = ox + p['x'], oy + p['y']
    top = top.cut(Part.makeCylinder(hole_r, tT + 1.0, Vector(px, py, plate_z - 0.5)))
    head = Part.makeCylinder(post_r, e['screwHeadDepth'] + 0.5, Vector(px, py, plate_z + tT - e['screwHeadDepth']))
    top = top.cut(head)

# ---- 导出 ----
doc = FreeCAD.newDocument('probe_enclosure')


def add(name, shape):
    obj = doc.addObject('Part::Feature', name)
    obj.Shape = shape
    return obj


o_bottom = add('bottom', bottom)
o_top = add('top', top)
o_asm = add('assembled', Part.makeCompound([bottom, top]))
doc.recompute()

for obj, name in ((o_bottom, 'bottom'), (o_top, 'top'), (o_asm, 'assembled')):
    Part.export([obj], os.path.join(out_dir, name + '.step'))
    Mesh.export([obj], os.path.join(out_dir, name + '.stl'))
    print('导出 %s：体积 %.1f mm^3' % (name, obj.Shape.Volume))

print('完成：%s' % out_dir)
