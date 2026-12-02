# Modelos 3D base (Licencia CC0 / Referencias de comunidad)

Esta carpeta recibe los modelos `.glb` finales de personajes para el visor 3D (`mapa-los-santos.html`).

## Convención de archivos esperados
- `assets/models/cj-cc0.glb` — Skin ID 0 (`cj`, Carl Johnson)
- `assets/models/truth-cc0.glb` — Skin ID 1 (`truth`, The Truth)
- `assets/models/ryder-cc0.glb` — Skin ID 271 (`ryder`, Ryder)

## Flujo

Los pasos completos, con comandos, están en [docs/mapa-los-santos.md](../../docs/mapa-los-santos.md#pipeline-de-personajes). En resumen:

1. Foto de referencia: `assets/skins/<id>.png` (se descarga con `scripts/fetch-sources.ps1`).
2. Modelo base con licencia CC0, descargado a mano (por ejemplo, de Meshy.ai), guardando la prueba de la licencia. Los modelos de The Models Resource solo sirven para comparar a ojo; no van aquí.
3. Blender: `scripts/blender_skin_reference.py` pone el modelo y la foto a la misma escala. Ajusta proporciones, ropa y colores, y exporta a `.glb` en esta carpeta.
4. Comprueba en `mapa-los-santos.html` que la comparación frontal da IoU ≥ 80 % y ΔE ≤ 20 en todas las zonas.

Mientras no exista el `.glb`, el visor muestra un proxy hecho con las medidas y los colores de la foto.
