# Plan de implementación: Guía de inicio 3D con scroll y modelos reales del juego (`.dff` / `.txd`)

Objetivo: reemplazar o evolucionar la portada de [index.html](../index.html) para que, al entrar al portal de **Dixel RP**, el usuario recorra una **guía de inicio del servidor en 3D controlada por el scroll**, construida con modelos reales de GTA San Andreas (`.dff` y `.txd`) convertidos a `.glb` optimizados para web.

> [!NOTE]
> Este plan se apoya en la arquitectura estática actual del proyecto (`data.js`, `layout.js`, `app.js`, `styles.css`) y en la base ya iniciada en `scripts/gta/img.mjs`, `scripts/blender_skin_reference.py` y `mapa-los-santos.html`.

---

## 1. Alcance y experiencia de usuario

1. **Portada (`index.html`):**
   - Mantener el encabezado de bienvenida (`DATA.home` en `js/data.js`), el estado del servidor y la barra rápida con la IP (`S1.DIXEL-RP.COM:7777` + botones **Conectar** y **Copiar IP**) visibles desde el primer pantallazo sobre el escenario 3D.
   - A medida que el usuario hace **scroll**, la página avanza por los **6 pasos reales de `DATA.pages.empezar`** (`js/data.js`), mientras la cámara 3D realiza un recorrido continuo por una mini-escena nocturna de Los Santos con los modelos reales del juego.
   - Al terminar el recorrido de los 6 pasos, el escenario 3D se disuelve suavemente hacia el bloque `#portal` (cifras del portal e índice completo de secciones).
2. **Página `empezar.html`:**
   - Se conserva intacta como guía de consulta rápida sin 3D (accesible desde el menú «Primeros pasos» y ideal para conexiones lentas o usuarios con `prefers-reduced-motion`).

### Guion visual por cada paso de `DATA.pages.empezar`

| Paso (`data.js`) | Enfoque de la escena 3D | Modelos sugeridos (`.img` de GTA:SA) | Movimiento de cámara al hacer scroll |
|---|---|---|---|
| **0. Portada** | Vista general nocturna de Los Santos con neón rosa (`#ff5cc6`) y título | Silueta urbana + palmeras (`veg_palm*`) + farola | Plano amplio que desciende al empezar el scroll |
| **1. Consigue el juego** | Entorno callejero clásico de Ganton / Grove Street | Vehículo clásico (`greenwoo.dff`) + skin Grove (`fam1.dff`) | Travelling lateral acercándose a la calle |
| **2. Instala SA-MP** | Vehículo deportivo/moto junto a punto de conexión | Moto (`nrg500.dff` o `sanchez.dff`) + señal luminosa | Órbita media de 45° alrededor del vehículo |
| **3. Añade el servidor** | Terreno/plano de Los Santos con baliza en Pershing Square | Edificio/ayuntamiento o mapa base + marcador 3D rosa | Cámara se eleva en ángulo cenital inclinado |
| **4. Crea tu cuenta** | Presentación del personaje (`Nombre_Apellido`) | Skin icónico completo (`ryder.dff`, `truth.dff` o CJ ensamblado) | Plano medio frontal girando 180° en torno al skin |
| **5. Entra al Discord** | Punto de reunión comunitario nocturno | Personajes en grupo (`fam1.dff`, `fam2.dff`) + foco azul Discord (`#5865f2`) | Paneo suave mostrando el grupo |
| **6. Lee las normas** | Control policial y llamada final a reglas/descargas | Patrulla de Los Santos (`copcarla.dff`) + oficial (`lapd1.dff`) | Alejamiento final hacia `#portal` |

---

## 2. Pipeline de extracción y conversión (`.img` / `.dff` + `.txd` → `.glb`)

> [!IMPORTANT]
> Los archivos originales del juego (`.img`, `.dff`, `.txd`) son propiedad de Rockstar Games / Take-Two. Deben permanecer **fuera de Git** (`.cache/gta-raw/` en `.gitignore`), subiendo al proyecto únicamente los `.glb` optimizados si el despliegue lo contempla como proyecto de fans no comercial, o generando los `.glb` en el entorno de build/desarrollo local.

### Requisitos previos de entorno
- Copia local limpia de **GTA San Andreas** (para leer `models/gta3.img` y `models/player.img`).
- **Node.js 18+** (ya presente en el equipo: `v26.13`).
- **Blender 4.x** con el complemento **DragonFF** (importación nativa de `.dff` y `.txd` de RenderWare).
- Opcional: `@gltf-transform/cli` para compresión **Draco** y reducción de texturas a WebP/PNG en un solo paso.

### Fases del pipeline de modelos

1. **Extracción desde `.img` (`scripts/gta/extract.mjs`):**
   - Reutilizar la clase `ImgArchive` ya creada en `scripts/gta/img.mjs` (lectura de archivos `VER2`).
   - Leer un manifiesto `scripts/gta/manifest.json` con la lista exacta de modelos (`fam1`, `lapd1`, `greenwoo`, `copcarla`, `nrg500`, `veg_palm01`, etc.) y extraer sus pares `<nombre>.dff` y `<nombre>.txd` a `.cache/gta-raw/`.
   - **Nota sobre CJ (`player.img`):** en GTA:SA, CJ se compone de piezas separadas (`torso`, `legs`, `head`, `feet`). Si se quiere incluir exactamente a CJ, es necesario unir esas piezas en Blender sobre su esqueleto o partir de un ped completo de `gta3.img` (p. ej. `fam1`, `ryder`, `truth`) para los primeros pasos.

2. **Conversión automatizada en Blender (`scripts/gta/convert_dff_to_glb.py`):**
   - Evolucionar `scripts/blender_skin_reference.py` para ejecutarlo en modo `--background` con **DragonFF**:
     - Importar `.dff` y cargar las texturas del `.txd` correspondiente.
     - Normalizar escala (1 unidad GTA = 1 metro; personajes a `1.75 m` con los pies en `Z = 0`, mirando hacia `+Z` en glTF).
     - Corregir materiales heredados de RenderWare (bajar brillo especular por defecto, configurar canales alfa de palmeras/parabrisas en `CLIP`/`BLEND`, aplicar transformaciones).
     - Exportar a `assets/models/game/<nombre>.glb` con compresión Draco activa (`export_draco_mesh_compression_enable=True`).

3. **Optimización web:**
   - Redimensionar texturas incrustadas a un máximo de `512×512` px.
   - Meta de presupuesto total: **≤ 5 MB** sumando todos los `.glb` de la guía para que la portada siga cargando rápido.
   - Validar cada `.glb` individualmente usando el botón «Probar un .glb» de `mapa-los-santos.html` antes de integrarlo en la portada.

---

## 3. Arquitectura web del scroll 3D (`index.html` + `js/home3d.js`)

### Cambios en archivos existentes
- **`index.html`:**
  - Añadir `<script type="importmap">` apuntando a Three.js (`three`, `three/addons/` con `GLTFLoader` y `DRACOLoader`).
  - Cargar `css/home3d.css` y sustituir (o complementar) `js/home.js` por `<script type="module" src="js/home3d.js"></script>`.
- **`js/app.js`:**
  - En `renderHome(main)`, en lugar de construir solo el carrusel estático `.home-hero`, montar el contenedor `.guide-3d-shell` alimentado directamente por `DATA.home` y `DATA.pages.empezar` (`js/data.js`), de modo que editar textos o enlaces en `data.js` siga actualizando la portada automáticamente.
  - Pausar el canvas 2D `#bg` (`initBackground`) mientras `.guide-3d-shell` esté en pantalla para evitar doble consumo de GPU.
- **`css/styles.css` / `css/home3d.css`:**
  - En escritorio (`≥ 960px`): layout de dos capas con `<canvas id="guide-3d-canvas">` fijado mediante `position: sticky; top: var(--topbar-h); height: calc(100svh - var(--topbar-h));` a pantalla completa de fondo, y columna lateral izquierda de tarjetas de paso (`min-height: 85svh` cada paso) con fondo oscuro translúcido (`rgba(17, 13, 28, .86)`) y borde `--accent` al activarse.
  - En móvil (`320px–959px`): el canvas ocupa el fondo o la mitad superior (`45svh`) y las tarjetas de texto se apilan debajo con alto contraste y sin scroll horizontal.

### Lógica de `js/home3d.js`

1. **Escena e iluminación coherente con Dixel RP:**
   - Fondo y niebla (`THREE.FogExp2(0x110d1c, 0.035)`) igualando `--asphalt` (`#110d1c`) para que no haya cortes al llegar a `#portal`.
   - Iluminación nocturna de Los Santos: `HemisphereLight` violácea (`#9b8ec4` / `#140e24`), luz direccional cálida simulando farola (`#ffd678`) y luz de recorte rosa (`#ff5cc6`) alineada con la identidad del portal.
2. **Curva de cámara y sincronización con el scroll:**
   - Calcular el progreso normalizado `progress ∈ [0, 1]` según la posición de `.guide-3d-shell` respecto al viewport (`getBoundingClientRect()`).
   - Definir una `THREE.CatmullRomCurve3` con los puntos de cámara de los 6 pasos y otra curva suave para el `lookAt` (`camTarget`), interpolando en cada frame con amortiguación (`lerp`) para que el movimiento sea sedoso incluso al mover la rueda del ratón a saltos.
   - Resaltar la tarjeta del paso activo (`.is-active`), actualizar un indicador lateral de progreso (`01`–`06`) y permitir saltar a cualquier paso haciendo clic en el índice.
3. **Carga progresiva, rendimiento y accesibilidad:**
   - Cargar primero el escenario base y el modelo del Paso 1; descargar los `.glb` de los pasos 2–6 en segundo plano para no bloquear el primer render.
   - Limitar `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`.
   - Usar `IntersectionObserver` + evento `visibilitychange` para detener el bucle `requestAnimationFrame` cuando el usuario baja a `#portal` o cambia de pestaña.
   - **Mejora progresiva (`prefers-reduced-motion: reduce` o sin WebGL):** si el navegador no soporta WebGL o el usuario prefiere menos movimiento, ocultar el canvas 3D y mostrar la portada actual con las capturas `.webp` de `img/hero/` y los pasos en lista normal.

---

## 4. Cronograma por fases

| Fase | Entregables | Criterio de validación |
|---|---|---|
| **1. Extracción `.img`** | `scripts/gta/manifest.json` + `scripts/gta/extract.mjs` | Extracción sin errores de los pares `.dff` y `.txd` elegidos desde `gta3.img`/`player.img` |
| **2. Conversión `.glb`** | `scripts/gta/convert_dff_to_glb.py` + `assets/models/game/*.glb` | Todos los `.glb` cargan en `mapa-los-santos.html` con texturas correctas, escala real y peso total ≤ 5 MB |
| **3. Escena 3D base** | `js/home3d.js` + `css/home3d.css` | Render WebGL estable a 60 FPS en escritorio, iluminación nocturna y carga progresiva funcionando |
| **4. Scrollytelling** | Integración con `renderHome` (`js/app.js`) y `DATA.pages.empezar` | Transición fluida entre los 6 pasos con el scroll, botones de IP/Conectar operativos y salto por índice |
| **5. Pulido y QA** | Pruebas responsive (`320px`–`1568px`) y accesibilidad | Sin scroll horizontal, pausa fuera de viewport verificada y fallback funcional con `prefers-reduced-motion` |

---

## 5. Siguiente paso recomendado

Para empezar la **Fase 1 y Fase 2**, necesitas tener en tu equipo:
1. **Blender 4.x** instalado junto con el addon **DragonFF**.
2. La ruta local a tu carpeta `models/` de GTA San Andreas (`gta3.img` / `player.img`) y definir qué 4–6 modelos exactos quieres mostrar en los pasos (por ejemplo: skin principal, moto/coche de entrada, patrulla `copcarla` y palmera/farola).

Con eso listo, el siguiente paso es escribir `scripts/gta/extract.mjs` y `scripts/gta/convert_dff_to_glb.py` para generar los primeros `.glb` reales del juego y conectar el scrollytelling 3D en `index.html`.
