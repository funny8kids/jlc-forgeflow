# -*- coding: utf-8 -*-
"""读取官方 Flipper One 外壳 STEP，导出零件清单、整体尺寸与逐零件 STL。

用法：
    STEP_PATH=<.stp> OUT_DIR=<目录> freecadcmd.exe analyze_official_enclosure.py

freecadcmd 会把命令行里除脚本外的参数当成文件打开，所以路径走环境变量。
"""
import os

import FreeCAD
import Import
import MeshPart
import Part


def emit(text):
    """Windows 控制台默认 GBK，路径与上标字符会抛异常，降级成 ASCII 输出。"""
    try:
        print(text)
    except UnicodeEncodeError:
        print(text.encode('ascii', 'replace').decode('ascii'))

step = os.environ['STEP_PATH']
out = os.environ['OUT_DIR']
os.makedirs(out, exist_ok=True)

doc = FreeCAD.newDocument('flipper')
Import.insert(step, doc.Name)
doc.recompute()

rows = []
overall = FreeCAD.BoundBox()
for obj in doc.Objects:
    if not hasattr(obj, 'Shape') or obj.Shape.isNull():
        continue
    if not obj.Shape.Solids:
        continue
    shape = obj.Shape.copy()
    try:
        shape.Placement = obj.getGlobalPlacement()
    except Exception:
        pass
    bb = shape.BoundBox
    overall.add(bb)
    rows.append({
        'label': obj.Label,
        'type': obj.TypeId,
        'solids': len(shape.Solids),
        'faces': len(shape.Faces),
        'x': bb.XLength,
        'y': bb.YLength,
        'z': bb.ZLength,
        'volume': shape.Volume,
    })
    safe = ''.join(c if (c.isalnum() or c in '-_') else '_' for c in obj.Label)
    path = os.path.join(out, safe + '.stl')
    if obj.Label == 'Flipper One':
        continue  # 顶层装配体是子零件的并集，导出会重复
    try:
        mesh = MeshPart.meshFromShape(Shape=shape, LinearDeflection=0.05, AngularDeflection=0.35)
        mesh.write(path)
    except Exception as exc:
        emit('STL fail %s: %s' % (obj.Label, exc))

lines = ['| 零件 | 实体数 | 面数 | X (mm) | Y (mm) | Z (mm) | 体积 (mm³) |',
         '| --- | --- | --- | --- | --- | --- | --- |']
for r in sorted(rows, key=lambda r: -r['volume']):
    lines.append('| %s | %d | %d | %.2f | %.2f | %.2f | %.1f |' % (
        r['label'], r['solids'], r['faces'], r['x'], r['y'], r['z'], r['volume']))
lines.append('')
lines.append('整体包围盒：%.2f × %.2f × %.2f mm' % (overall.XLength, overall.YLength, overall.ZLength))
lines.append('零件数：%d' % len(rows))

with open(os.path.join(out, 'parts.md'), 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(lines) + '\n')

emit('\n'.join(lines))
emit('OUT: ' + out)
