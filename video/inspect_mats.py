import os, sys, bpy
from mathutils import Vector
i = sys.argv.index('--python')
HERE = os.path.dirname(os.path.abspath(sys.argv[i+1]))
OBJ = os.path.join(HERE, 'eda3d', 'BreathingLED-3D.obj.obj')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=OBJ)
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active=meshes[0]
if len(meshes)>1: bpy.ops.object.join()
obj=bpy.context.active_object
me=obj.data
stats={}
for poly in me.polygons:
    mi=poly.material_index
    s=stats.setdefault(mi,{'n':0,'area':0.0,'zsum':0.0})
    s['n']+=1
    s['area']+=poly.area
    s['zsum']+=poly.center.z
zs=[v.co.z for v in me.vertices]
zmin,zmax=min(zs),max(zs)
print('Z 范围:', round(zmin,2), round(zmax,2))
print('%-4s %-22s %-8s %-6s %-10s %-8s %s' % ('idx','name','polys','area%','avgZ','baseR,G,B',''))
total=sum(s['area'] for s in stats.values()) or 1
for mi in sorted(stats, key=lambda k:-stats[k]['area']):
    s=stats[mi]
    mat=me.materials[mi] if mi < len(me.materials) else None
    name=mat.name if mat else '(none)'
    col=(0,0,0)
    if mat and mat.use_nodes:
        b=mat.node_tree.nodes.get('Principled BSDF')
        if b: col=b.inputs['Base Color'].default_value[:3]
    print('%-4d %-22s %-8d %-6.1f %-10.2f %s' % (mi, name[:22], s['n'], s['area']/total*100, s['zsum']/s['n'], tuple(round(c,2) for c in col)))
