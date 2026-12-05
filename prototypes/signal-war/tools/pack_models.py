# PROTOTYPE - NOT FOR PRODUCTION
# Pack each assets/models/<name>.glb into assets/models/<name>.js, a plain script that puts the
# model in window.MODEL_DATA as base64, so a double-clicked index.html can load it (browsers block
# reading local files any other way). Run from the game's folder: python tools/pack_models.py
import base64, glob, os

for glb in sorted(glob.glob('assets/models/*.glb')):
    name = os.path.splitext(os.path.basename(glb))[0]
    b64 = base64.b64encode(open(glb, 'rb').read()).decode('ascii')
    with open(glb[:-4] + '.js', 'w', encoding='ascii') as f:
        f.write('// PROTOTYPE - NOT FOR PRODUCTION\n// Packed by tools/pack_models.py from %s.glb (a Tripo model reduced in Blender).\n' % name)
        f.write("(window.MODEL_DATA = window.MODEL_DATA || {})['%s'] = '%s';\n" % (name, b64))
    print(name, os.path.getsize(glb), 'bytes')
