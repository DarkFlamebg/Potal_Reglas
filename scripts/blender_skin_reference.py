"""
Prepara en Blender la comparación de un modelo base con la foto de su skin
y exporta el resultado como .glb para el visor (mapa-los-santos.html).

  1. Importa el modelo base (.glb, .gltf, .obj o .fbx).
  2. Lo escala a 1,75 m de alto, con los pies en el suelo y centrado.
  3. Pone la foto del skin detrás, en la vista frontal, a la misma escala:
     la silueta de la foto mide lo mismo que el modelo y sus pies están en Z = 0.
  4. Con --export, guarda assets/models/<código>-cc0.glb (mirando hacia +Z en glTF).

Uso (Blender 4.x; NO probado en este equipo, que no tiene Blender instalado):

  blender --python scripts/blender_skin_reference.py -- --model ruta/al/modelo.glb --skin 0
  blender --background --python scripts/blender_skin_reference.py -- --model ruta/al/modelo.glb --skin 0 --export

Después de ajustar a mano proporciones y colores (vista frontal: tecla 1 del
teclado numérico), exporta con File > Export > glTF 2.0 (.glb) a la misma ruta,
o vuelve a ejecutar con --export sobre el .blend guardado.
"""
import argparse
import os
import sys

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CODES = {0: "cj", 1: "truth", 271: "ryder"}
HEIGHT = 1.75


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--model", required=True, help="modelo base (.glb/.gltf/.obj/.fbx)")
    p.add_argument("--skin", type=int, required=True, help="ID del skin (foto en assets/skins/<id>.png)")
    p.add_argument("--export", action="store_true", help="exportar a assets/models/<código>-cc0.glb")
    return p.parse_args(argv)


def import_model(path):
    before = set(bpy.data.objects)
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    else:
        raise SystemExit(f"Formato no soportado: {ext}")
    return [o for o in bpy.data.objects if o not in before]


def world_bounds(objs):
    import mathutils
    pts = [o.matrix_world @ mathutils.Vector(c) for o in objs if o.type == "MESH" for c in o.bound_box]
    if not pts:
        raise SystemExit("El modelo no tiene mallas")
    mn = mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


def normalize(objs):
    """Agrupa el modelo bajo un vacío, lo escala a 1,75 m y pone los pies en Z = 0."""
    root = bpy.data.objects.new("ModeloBase", None)
    bpy.context.scene.collection.objects.link(root)
    for o in objs:
        if o.parent is None:
            o.parent = root
    bpy.context.view_layer.update()
    mn, mx = world_bounds(objs)
    s = HEIGHT / (mx.z - mn.z)
    root.scale = (s, s, s)
    bpy.context.view_layer.update()
    mn, mx = world_bounds(objs)
    root.location.x -= (mn.x + mx.x) / 2
    root.location.y -= (mn.y + mx.y) / 2
    root.location.z -= mn.z
    return root


def photo_box(img):
    """Caja de la silueta (alfa >= 0.5) en píxeles, con la fila 0 arriba."""
    w, h = img.size
    px = img.pixels[:]   # RGBA en flotantes, filas de abajo arriba
    x0, y0, x1, y1 = w, h, -1, -1
    for row in range(h):
        y = h - 1 - row
        base = row * w * 4
        for x in range(w):
            if px[base + x * 4 + 3] >= 0.5:
                x0, x1 = min(x0, x), max(x1, x)
                y0, y1 = min(y0, y), max(y1, y)
    return w, h, x0, y0, x1, y1


def add_reference(skin_id):
    path = os.path.join(ROOT, "assets", "skins", f"{skin_id}.png")
    img = bpy.data.images.load(path, check_existing=True)
    w, h, x0, y0, x1, y1 = photo_box(img)
    u = HEIGHT / (y1 - y0 + 1)                      # metros por píxel de la foto

    ref = bpy.data.objects.new(f"Foto skin {skin_id}", None)
    ref.empty_display_type = "IMAGE"
    ref.data = img
    ref.empty_display_size = max(w, h) * u          # tamaño del lado mayor de la imagen
    ref.empty_image_offset = (-0.5, 0.0)            # origen en el centro del borde inferior
    ref.empty_image_depth = "BACK"
    ref.rotation_euler = (1.5708, 0, 0)             # de pie, de cara a la vista frontal (-Y)
    # Centro de la silueta en X = 0 y pies (fila y1) en Z = 0
    ref.location = (-((x0 + x1 + 1) / 2 - w / 2) * u, 1.0, -(h - 1 - y1) * u)
    bpy.context.scene.collection.objects.link(ref)
    print(f"Foto {path}: silueta {x1 - x0 + 1}x{y1 - y0 + 1} px, {u * 1000:.2f} mm por píxel")
    return ref


def main():
    args = parse_args()
    if args.skin not in CODES:
        raise SystemExit(f"Skin sin código en CODES: {args.skin}")
    objs = import_model(os.path.abspath(args.model))
    root = normalize(objs)
    ref = add_reference(args.skin)

    if args.export:
        out = os.path.join(ROOT, "assets", "models", f"{CODES[args.skin]}-cc0.glb")
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs + [root]:   # también el vacío, que lleva la escala y la posición
            o.select_set(True)
        ref.select_set(False)
        # Blender: el personaje mira a -Y → en glTF mira a +Z, que es lo que espera el visor
        bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_yup=True)
        print(f"Exportado: {out}")


main()
