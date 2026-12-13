# -*- coding: utf-8 -*-
"""把 PCB 的 3D STEP 转成 STL（粗网格），供 Blender 渲染。"""
import os

import FreeCAD
import Import
import MeshPart

step = os.environ['STEP_PATH']
out = os.environ['OUT_DIR']
os.makedirs(out, exist_ok=True)

doc = FreeCAD.newDocument('pcb3d')
Import.insert(step, doc.Name)
doc.recompute()

n = 0
for obj in doc.Objects:
    if not hasattr(obj, 'Shape') or obj.Shape.isNull() or not obj.Shape.Solids:
        continue
    shape = obj.Shape.copy()
    try:
        shape.Placement = obj.getGlobalPlacement()
    except Exception:
        pass
    mesh = MeshPart.meshFromShape(Shape=shape, LinearDeflection=0.12, AngularDeflection=0.5)
    safe = ''.join(c if (c.isalnum() or c in '-_') else '_' for c in (obj.Label or ('part' + str(n))))
    path = os.path.join(out, safe + '.stl')
    mesh.write(path)
    n += 1
print('exported', n, 'parts')
