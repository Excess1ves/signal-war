# PROTOTYPE - NOT FOR PRODUCTION
# Reduce one Tripo sculpt to a game-size model for Signal War, in Blender, headless:
#   blender -b -P tools/reduce_tripo.py -- <in.glb> <out.glb> <target_triangles> <texture_px>
# Joins the meshes, decimates to the target, scales every texture down, and writes a GLB with
# JPEG textures, plus <out>.json with the triangle count and bounds (metres, glTF Y-up axes).
import bpy, sys, json

argv = sys.argv[sys.argv.index('--') + 1:]
src, out, target, tex = argv[0], argv[1], int(argv[2]), int(argv[3])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.context.scene.objects):
    if o != obj: bpy.data.objects.remove(o, do_unlink=True)

tris0 = sum(len(p.vertices) - 2 for p in obj.data.polygons)
if tris0 > target:
    m = obj.modifiers.new('dec', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'; m.ratio = target / tris0; m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
tris1 = sum(len(p.vertices) - 2 for p in obj.data.polygons)

for img in bpy.data.images:
    if img.size[0] > tex: img.scale(tex, tex)
    img.pack()

xs = [v.co for v in obj.data.vertices]
mn = [min(c[i] for c in xs) for i in range(3)]; mx = [max(c[i] for c in xs) for i in range(3)]
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=88,
                          export_apply=True, export_yup=True, use_selection=False, export_animations=False)
# bounds in glTF axes: x, y(up) = blender z, z = -blender y
info = {'source': src, 'triangles_in': tris0, 'triangles_out': tris1, 'texture_px': tex,
        'min': [mn[0], mn[2], -mx[1]], 'max': [mx[0], mx[2], -mn[1]]}
open(out[:-4] + '.json', 'w').write(json.dumps(info, indent=1))
print('REDUCED', json.dumps(info))
