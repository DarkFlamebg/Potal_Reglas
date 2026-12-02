# Prototipo: mapa de Los Santos y personajes 3D

Página: `mapa-los-santos.html` (no está en el menú y lleva `noindex`).

1. **Mapa:** visor web con los tiles de SanMap (satélite y mapa estilizado), en coordenadas de SA-MP, con la capa vectorial de OpenSanAndreasMap (OSAM).
2. **Personajes:** compara un modelo 3D con la foto de su skin de open.mp, con la silueta y los colores medidos en la foto.

No se usa ningún archivo del juego (`.img`, `.dff`, `.txd`…).

---

## Estado

| | Estado | Cómo se comprobó |
|---|---|---|
| Descarga de las fuentes en versiones fijas | Hecho | `fetch-sources.ps1` en un clon nuevo: los tres SHA-256 coinciden |
| Tiles con la rejilla de TileCutter.exe | Hecho | `compare-tiles.ps1`: diferencia media ≤ 1,31 sobre 255 en los 16 tiles del zoom 2 |
| Mapa con zoom y desplazamiento | Hecho | Chrome: zoom 1, 3 y 5; Grove Street y el muelle de Santa Maria con detalle |
| Capa OSAM alineada con los tiles | Hecho | Calles de OSAM sobre las calles del satélite; Mount Chiliad en (−2432, −1620) |
| Comparación foto ↔ modelo | Hecho con el **proxy** | IoU 80,4 % (CJ), 84,3 % (The Truth), 84,0 % (Ryder) |
| Modelo CC0 de CJ de Meshy.ai | **Pendiente (manual)** | meshy.ai responde 403 a las peticiones automáticas: no se ha podido comprobar que exista ni su licencia |
| Script de Blender | **Sin probar** | En este equipo no hay Blender ni Python |

---

## Estructura

```
mapa-los-santos.html              Página del prototipo
css/mapa-los-santos.css           Estilos del prototipo
js/mapa-los-santos.js             Mapa (Leaflet) y comparación de personajes (Three.js)
assets/
├── map/
│   ├── tiles/                    sat.<z>.<x>.<y>.jpg y map.<z>.<x>.<y>.png (256 px)
│   └── los-santos-osam.geojson   Calles, edificios y lugares de OSAM (todo San Andreas)
├── skins/<id>.png                Fotos de referencia (open.mp)
└── models/<código>-cc0.glb       Modelos finales (no hay ninguno todavía)
scripts/
├── fetch-sources.ps1             Descarga SanMap, OSAM y las fotos, y comprueba los SHA-256
├── cut-sanmap-tiles.ps1          Corta los tiles (equivale a TileCutter.exe)
├── compare-tiles.ps1             Compara los tiles con los de SanMap
├── build-osam-geojson.mjs        sanandreas.osm → GeoJSON en coordenadas de SA-MP
├── blender_skin_reference.py     Blender: modelo base + foto del skin a la misma escala
└── serve-local.mjs               Servidor local sin dependencias
.cache/sources/                   Repositorios descargados (no se suben a git)
```

## Requisitos

- Windows 10/11 con **Windows PowerShell 5.1** (los scripts de tiles usan `System.Drawing`, incluido en Windows).
- **git**.
- **Node.js 18 o superior** (probado con 26.13).
- Navegador con **WebGL** (Chrome, Edge o Firefox).
- Conexión a internet al abrir la página: Leaflet 1.9.4 (unpkg) y Three.js 0.170.0 (jsDelivr) se cargan desde CDN.
- Para el pipeline de personajes: **Blender 4.x**.

---

## Paso a paso

Todos los comandos se ejecutan desde la carpeta del proyecto.

### 1. Descargar las fuentes

```powershell
powershell -ExecutionPolicy Bypass -File scripts\fetch-sources.ps1
```

Clona los dos repositorios en `.cache\sources`, en estos commits:

| Fuente | Commit | Archivo usado | SHA-256 |
|---|---|---|---|
| SanMap | `fc75ad114656b130a0e470c617920489960d7df2` | `js_src/tiles/sat.jpg` (6000×6000) | `efb8607142e0f4a42d4ca64830d49c259c550c03a2d754017a31cda7cca29eff` |
| SanMap | (el mismo) | `js_src/tiles/map.png` (1536×1536) | `0a254cdbabb18f6ed9beb3d0e168d25d651a19820a942c0b12f1dca09294b42b` |
| gtasagit | `8efec0cce8b4561938ea1c902aa89d17fc6e0c2c` | `sanandreas.osm` | `2fb7e86f495b8d2c4869f2823293a281c9735c1ee06b8e66fb235a4fa760715c` |

Después descarga las fotos `https://assets.open.mp/assets/images/skins/<id>.png` de los skins 0, 1 y 271 en `assets\skins`. Para otros skins: `-Skins 0,1,271,105`.

Si un SHA-256 no coincide, el script se detiene: la fuente ha cambiado y hay que revisarla.

### 2. Cortar los tiles

```powershell
# Mapa estilizado: zoom 0-2, la resolución nativa de map.png (1536 px)
powershell -ExecutionPolicy Bypass -File scripts\cut-sanmap-tiles.ps1 -Source .cache\sources\SanMap\js_src\tiles\map.png -Prefix map -MaxZoom 2

# Satélite: todo el mapa hasta el zoom 3, y Los Santos en los zooms 4 y 5
powershell -ExecutionPolicy Bypass -File scripts\cut-sanmap-tiles.ps1 -Source .cache\sources\SanMap\js_src\tiles\sat.jpg -Prefix sat -Format jpg -MaxZoom 5 -Region "44,-2892,2997,-768" -RegionFromZoom 4
```

- **Resultado:** 21 tiles `map` y 325 tiles `sat` en `assets\map\tiles` (7,3 MB).
- **Zona `44,-2892,2997,-768`:** son los límites de la zona «Los Santos» de SA-MP. Con `-RegionFromZoom 4`, los zooms 4 y 5 solo se cortan ahí (48 y 192 tiles, en vez de 256 y 1024).
- **Por qué zoom 5:** a zoom 5 la imagen mide 8192 px y el satélite tiene 6000 px (1 píxel por unidad del juego). Más zoom solo ampliaría la imagen.

**Sobre TileCutter.exe.** SanMap trae `build_tool\TileCutter\TileCutter.exe`. Es una aplicación de ventanas y no se puede ejecutar desde un script, así que `cut-sanmap-tiles.ps1` hace lo mismo:
- Divide la imagen en 2^z × 2^z tiles por zoom.
- Los nombra `<prefijo>.<z>.<x>.<y>`, donde x es la columna e y la fila.

Para comprobar que coinciden con los tiles que SanMap cortó con TileCutter:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\cut-sanmap-tiles.ps1 -Source .cache\sources\SanMap\js_src\tiles\map.png -Prefix map -MaxZoom 2 -OutDir .cache\cmp
powershell -ExecutionPolicy Bypass -File scripts\compare-tiles.ps1 -Generated .cache\cmp -Reference .cache\sources\SanMap\js_src\tiles -Prefix map -Zoom 2
```

Resultado esperado: `Peor tile: 1,31 de 255. 0 de 16 tiles por encima de 8.` La pequeña diferencia viene del remuestreo. Si la rejilla o el nombre estuvieran mal, cada tile mostraría otra zona del mapa y la diferencia sería de decenas.

### 3. Generar la capa OSAM

```powershell
node scripts\build-osam-geojson.mjs
```

Resultado esperado: `1776 elementos` (1243 calles, 263 edificios, 142 zonas, 61 vías de tren, 33 lugares, 20 de agua, 14 de aeropuerto), 580 KB.

**Conversión de coordenadas.** OSAM está dibujado en JOSM con 1 unidad del juego = 1 metro alrededor de lat/lon 0. Por eso X = lon × 111319,49 e Y = lat × 111319,49, que son los metros de un grado en el ecuador. Con coordenadas tan pequeñas (menos de 0,03°), la diferencia con la fórmula exacta de Mercator es despreciable.

### 4. Abrir el visor

```powershell
node scripts\serve-local.mjs
```

Abre <http://127.0.0.1:4173/mapa-los-santos.html>. Hace falta un servidor, porque desde `file://` el navegador bloquea la lectura del GeoJSON y de los píxeles de las fotos.

**Proyección del visor.** Es la de SanMap, en Leaflet (`L.CRS.Simple`):

```
píxel_x = 2^zoom × (256/6000 × X + 128)
píxel_y = 2^zoom × (−256/6000 × Y + 128)
```

El mundo (−3000…3000) ocupa un tile de 256 px en el zoom 0. En Leaflet, `lat` es la Y del juego y `lng` es la X.

---

## Pipeline de personajes

### Qué hace la página con la foto

Al elegir un skin, `js/mapa-los-santos.js` analiza su foto (tiene fondo transparente):

1. **Silueta:** píxeles con alfa ≥ 128.
2. **Marcas del cuerpo**, detectadas en la silueta:
   - **cuello:** la fila más estrecha bajo la cabeza;
   - **hombros:** la primera fila 1,6 veces más ancha que la cabeza;
   - **brazos:** filas con segmentos separados a los lados;
   - **entrepierna:** el centro se vacía;
   - **bajo de la prenda:** el mayor cambio de color en el centro;
   - **tobillo:** las piernas se ensanchan un 15 %.
3. **Colores:** el color mediano de cada zona. Son los que aparecen en «Colores medidos en la foto»; no hay ningún color puesto a mano.
4. **Modelo:** si existe `assets/models/<código>-cc0.glb` (`cj`, `truth`, `ryder`), se carga ese archivo. Si no, se construye un **proxy de cajas** con esas medidas y colores.
   - La profundidad del proxy no se ve en una foto frontal, así que se usa una proporción fija por pieza. Es un supuesto, no una medida.
5. **Comparación frontal:** el modelo se dibuja de frente, sin luces y a la misma escala que la foto (encajado en la caja de la silueta). Se muestran:
   - **Superposición**, con un deslizador.
   - **Diferencia de silueta:** verde = coinciden, rosa = solo en la foto, azul = solo en el modelo.
   - **IoU:** la parte común de las dos siluetas dividida entre su unión.
   - **ΔE (CIE76)** en cinco zonas: cabeza, prenda superior, brazos, prenda inferior y calzado.

**Umbrales** (constante `MATCH`): IoU ≥ 80 %, ΔE ≤ 10 coincide y ΔE ≤ 20 aproximado. Son un criterio de este prototipo, no un estándar. Súbelos si quieres más exigencia.

**Limitación importante:** el proxy toma sus colores de la foto, así que su ΔE bajo solo demuestra que el render no altera los colores. La prueba real del color es con un modelo propio (`.glb`).

### Crear un modelo a partir de un modelo base libre

1. **Foto de referencia.** Ya está en `assets\skins\<id>.png` (paso 1). Contrástala con la ficha del skin en GamerX.mp o en la lista de open.mp (<https://open.mp/docs/scripting/resources/skins>).
2. **Modelo base (manual).** Descárgalo desde tu navegador, con tu sesión:
   - **Meshy.ai:** el modelo de CJ con licencia **CC0**, si existe. Comprueba en su página que la licencia es CC0 y guarda una captura o el enlace junto al archivo. Si no aparece como CC0, no lo uses.
   - Si no está disponible, usa cualquier modelo humano con licencia CC0 y ajústalo con la foto.
   - **The Models Resource:** sus `.obj` y `.dae` sirven **solo** para comparar a ojo en Blender. No se exportan ni se suben al repositorio.
3. **Abrirlo en Blender con la foto detrás, a la misma escala:**

   ```powershell
   blender --python scripts\blender_skin_reference.py -- --model C:\ruta\modelo_base.glb --skin 0
   ```

   El script importa el modelo (`.glb`, `.gltf`, `.obj` o `.fbx`), lo escala a 1,75 m con los pies en Z = 0 y pone la foto detrás. La foto se ajusta para que su silueta mida 1,75 m y sus pies queden en Z = 0. **No se ha podido probar aquí** (no hay Blender instalado); si falla, el mismo encuadre se consigue a mano con una imagen de referencia (`Add > Image > Reference`).
4. **Ajustar en la vista frontal** (tecla 1 del teclado numérico) hasta que el contorno coincida con la foto:
   - **Proporciones:** escala por partes (cabeza, torso, brazos, piernas).
   - **Ropa:** que cada prenda empiece y acabe donde en la foto.
   - **Colores:** los hex que muestra la página en «Colores medidos en la foto».
5. **Exportar** a `assets\models\<código>-cc0.glb` con File > Export > glTF 2.0 (.glb). Exporta solo el modelo, sin la foto: marca «Selected Objects» y no la selecciones.
   - Un personaje que en Blender mira hacia −Y queda mirando hacia +Z en glTF, que es lo que espera el visor.
   - Para probar el visor con el modelo base **sin ajustar**, el script también exporta directamente:

     ```powershell
     blender --background --python scripts\blender_skin_reference.py -- --model C:\ruta\modelo_base.glb --skin 0 --export
     ```
6. **Comprobar:** recarga la página. El estado del visor debe decir `Modelo: assets/models/cj-cc0.glb` y la comparación frontal debe dar IoU ≥ 80 % y todas las zonas con ΔE ≤ 20. Sin copiarlo al proyecto, se puede probar cualquier `.glb` con el botón «Probar un .glb».

---

## Cómo verificar

1. **Mapa**
   - En el pie del mapa aparece «Tiles cargados: N» sin «errores».
   - La rueda o los botones +/− llegan hasta el zoom 5 con detalle en Los Santos.
   - El mapa se arrastra.
   - El botón «Grove Street» lleva al callejón sin salida de Ganton.
   - Al pasar el ratón, el pie muestra las coordenadas de SA-MP. Pershing Square está cerca de X 1481, Y −1742.
2. **Capa OSAM**
   - Con «Calles y edificios (OSAM)» activada, las líneas rosas siguen las calles del satélite.
   - El pie muestra «OSAM: 1776 elementos».
3. **Personaje**
   - Para cada skin se ven la foto, el render del modelo, la superposición y la diferencia de silueta.
   - Aparecen el IoU y el ΔE de cada zona.
   - Valores obtenidos con el proxy (Chrome, 2 de diciembre de 2026):

   | Skin | IoU | ΔE cabeza | ΔE prenda sup. | ΔE brazos | ΔE prenda inf. | ΔE calzado |
   |---|---|---|---|---|---|---|
   | 0 · CJ | 80,4 % | 1,5 | 1,3 | 0,7 | 1,0 | 0,5 |
   | 1 · The Truth | 84,3 % | 5,0 | 2,9 | 1,5 | 0,0 | 3,4 |
   | 271 · Ryder | 84,0 % | 9,9 | 1,8 | 12,6 | 0,4 | 0,3 |

4. **Reproducible:** borrar `.cache` y `assets\map` y repetir los pasos 1 a 3 debe dar los mismos números de archivos y elementos.

---

## Fuentes y licencias

| Fuente | URL | Licencia | Uso |
|---|---|---|---|
| SanMap | <https://github.com/RenanMsV/SanMap> | The Unlicense | Proyección, imágenes del mapa, TileCutter |
| OpenSanAndreasMap | <https://github.com/OpenGameMaps/gtasagit> | CC BY-SA 3.0 | Calles, edificios y lugares |
| Fotos de skins | <https://assets.open.mp/assets/images/skins/> · <https://open.mp/docs/scripting/resources/skins> | (no indicada) | Solo como referencia visual |
| GamerX.mp | <https://gamerx.mp/> | (no indicada) | Referencia de los skins (no se descarga nada) |
| Meshy.ai | <https://www.meshy.ai/3d-models> | CC0 según el modelo | Modelo base (pendiente, manual) |
| The Models Resource | <https://www.models-resource.com/> | (no indicada) | Solo para comparar a ojo |
| Leaflet 1.9.4 | <https://unpkg.com/leaflet@1.9.4/> | BSD-2-Clause | Visor del mapa |
| Three.js 0.170.0 | <https://cdn.jsdelivr.net/npm/three@0.170.0/> | MIT | Visor 3D |

URLs comprobadas el 2 de diciembre de 2026: todas responden 200, salvo meshy.ai y models-resource.com, que devuelven 403 a peticiones automáticas. Hay que abrirlas desde el navegador.

**Avisos:**

- **Imágenes del mapa (SanMap):** son vistas del mapa del juego. La Unlicense cubre el trabajo de SanMap, no los derechos de Rockstar / Take-Two sobre San Andreas.
- **Fotos de los skins y personajes:** las fotos son renders de los personajes del juego. Los personajes (CJ, Ryder…) son propiedad de Rockstar. Una etiqueta «CC0» en un modelo de CJ hecho por terceros no cambia eso. Úsalo como proyecto de fans, sin fines comerciales.
- **OSAM (CC BY-SA 3.0):** `los-santos-osam.geojson` es una obra derivada. Si se publica, debe citar OpenSanAndreasMap y mantener la misma licencia.

---

## Lista de verificación

- [x] `fetch-sources.ps1` descarga las fuentes y los tres SHA-256 coinciden.
- [x] `compare-tiles.ps1` da 0 de 16 tiles distintos (peor tile ≤ 1,31).
- [x] `build-osam-geojson.mjs` genera 1776 elementos; Mount Chiliad cae en el monte.
- [x] El visor carga los tiles, hace zoom hasta 5 y se desplaza.
- [x] La capa OSAM coincide con las calles del satélite.
- [x] Comparación lado a lado de foto y modelo con IoU y ΔE para los skins 0, 1 y 271 (con el proxy).
- [ ] Descargar el modelo base CC0 (Meshy.ai u otro) y guardar la prueba de su licencia.
- [ ] Probar `blender_skin_reference.py` en Blender 4.x.
- [ ] Exportar `assets/models/cj-cc0.glb` y conseguir IoU ≥ 80 % y ΔE ≤ 20 en todas las zonas.
- [ ] Repetir con The Truth y Ryder.
