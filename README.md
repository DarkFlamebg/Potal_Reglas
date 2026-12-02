# Dixel RP · Portal de información

Portal web de **Dixel RP**, servidor de rol de GTA San Andreas (SA:MP). Reúne en un solo sitio todo lo que necesita un jugador: cómo empezar, normas, conceptos de rol, sanciones, facciones, descargas, Staff y enlaces de la comunidad.

Es una web **estática** (HTML, CSS y JavaScript sin frameworks ni compilación): se sube tal cual a cualquier hosting.

![Portada del portal](docs/capturas/01-inicio-portada.jpg)

---

## Índice

1. [Qué se ha hecho](#qué-se-ha-hecho)
   - [Estructura y navbar compartido](#1-estructura-y-navbar-compartido)
   - [SEO](#2-seo)
   - [Navbar por categorías y botón de Discord](#3-navbar-por-categorías-y-botón-de-discord)
   - [Contenido nuevo de «Cómo empezar»](#4-contenido-nuevo-de-cómo-empezar)
   - [Portada con capturas y anime.js](#5-portada-con-capturas-y-animejs)
   - [Páginas de sección rediseñadas](#6-páginas-de-sección-rediseñadas)
   - [Sanciones: buscador, filtros y colores](#7-sanciones-buscador-filtros-y-colores)
   - [Responsive](#8-responsive)
   - [Accesibilidad y rendimiento](#9-accesibilidad-y-rendimiento)
   - [Guía de inicio en 3D](#10-guía-de-inicio-en-3d)
2. [Estructura de carpetas](#estructura-de-carpetas)
3. [Cómo editar el contenido](#cómo-editar-el-contenido)
4. [Probar en local](#probar-en-local)
5. [Pendiente antes de publicar](#pendiente-antes-de-publicar)

---

## Qué se ha hecho

### 1. Estructura y navbar compartido

- Cada sección es su propio archivo `.html` (`rol.html`, `sanciones.html`…) con una dirección propia, buena para compartir y para buscadores.
- Los HTML son solo un «esqueleto»: dicen qué página son con `<body data-page="...">` y el contenido se dibuja desde `js/data.js`.
- **La barra superior, el menú y el pie se generan desde un único archivo** (`js/layout.js`). Para cambiar un enlace del menú se toca un solo sitio y se actualiza en todas las páginas.

### 2. SEO

- Título, descripción y dirección canónica propios en cada página.
- Etiquetas Open Graph para que el enlace se vea bien al compartirlo en Discord, WhatsApp o redes.
- `sitemap.xml` y `robots.txt`.
- Datos estructurados (JSON-LD) generados automáticamente:
  - **Inicio:** `WebSite` y `Organization` con las redes oficiales.
  - **Secciones:** `BreadcrumbList` (la ruta Inicio › Sección).
  - **FAQ:** `FAQPage`, que permite que Google muestre las preguntas directamente en los resultados.

### 3. Navbar por categorías y botón de Discord

Las 11 secciones se agrupan en tres categorías con desplegables que incluyen una breve descripción de cada página:

| Categoría | Secciones |
|---|---|
| **Primeros pasos** | Cómo empezar · Descargas · Preguntas frecuentes |
| **Normas** | Normas del servidor · Conceptos de rol · Sanciones · Reglas de Discord · Ciberacoso |
| **Comunidad** | Facciones · Staff y contacto · Enlaces |

A la derecha está el botón **Discord**, con el color oficial de Discord para distinguirlo del resto. La categoría de la página actual queda subrayada en rosa.

![Desplegable de la categoría Normas](docs/capturas/03-navbar-categorias.jpg)

### 4. Contenido nuevo de «Cómo empezar»

Se revisó la antigua guía de rol.dixel-rp.com y se incorporó lo útil:

- Recuadro con la **IP del servidor** y botones para **Conectar** (abre SA-MP directamente) y **Copiar IP**.
- Pasos en orden para entrar por primera vez, unidos por una línea, cada uno con su título y enlaces a donde toca.
- Sobre SA-MP solo se recomienda usar una versión actualizada; cualquier versión compatible permite entrar.
- **Requisitos del PC:** los mismos del juego original, o incluso menores gracias a los GTA optimizados de la sección Descargas.
- Apartado «Recluta a un amigo» y enlace al Discord (`discord.gg/D8T9nZ4`).
- Se quitaron el launcher (desactualizado) y la versión de Android (no disponible).
- Cinco preguntas nuevas en la FAQ.

![Página Cómo empezar con el recuadro del servidor](docs/capturas/07-empezar-servidor.jpg)

### 5. Portada con capturas y anime.js

La portada usa **capturas reales del servidor** (carpeta `img/background`), recortadas, convertidas a WebP y con los **nombres de jugadores difuminados**. **anime.js** solo se usa en la portada.

- **Entrada animada:** primero se dibujan las esquinas de visor, después el título sube línea a línea y el resto aparece en cascada.
- **Carrusel de 5 capturas** con una cortinilla y una línea rosa que cruza la imagen, más un zoom lento mientras se ve cada una.
- **Índice de capturas** a la derecha: barra de progreso y salto a cualquier captura.
- **Barra inferior** con el estado del servidor (punto que late), la IP con botón de copiar y el indicador «Explorar».
- **Fundido inferior:** la captura se disuelve en el fondo animado de la ciudad, sin cortes entre la portada y el contenido.
- El carrusel **se detiene** cuando la portada no está a la vista o la pestaña está oculta.

Debajo de la portada están las **cifras del portal** (se calculan solas a partir del contenido y cuentan al aparecer) y el **índice completo**, con una fila por categoría.

![Cifras e índice de la portada](docs/capturas/02-inicio-portal.jpg)

### 6. Páginas de sección rediseñadas

Todas las secciones comparten el mismo lenguaje visual de la portada.

**Cabecera.** Muestra la ruta (Inicio / Categoría / Sección), el título y la entradilla. Al fondo lleva una captura difuminada que cambia según la categoría:

| Categoría | Captura |
|---|---|
| Primeros pasos | Autopista |
| Normas | Zona restringida |
| Comunidad | Ejército |

![Cabecera de la sección Sanciones](docs/capturas/04-seccion-cabecera.jpg)

**Índice «En esta página».** Aparece en las páginas con 3 apartados o más.

- En escritorio va fijo a la derecha y **marca en rosa el apartado que se está leyendo**; en móvil es un desplegable.
- Cada título tiene un enlace `#` para compartir un punto concreto, por ejemplo `rol.html#vehiculos`. Al abrir ese enlace, la página baja directamente a ese apartado.

![Conceptos de rol con el índice lateral marcando «Vehículos»](docs/capturas/06-rol-indice.jpg)

**Anterior / Siguiente y Volver arriba.** Al final de cada página hay enlaces a la sección anterior y a la siguiente, en el orden del menú. En las páginas largas aparece además el botón **Volver arriba**.

![Enlaces anterior/siguiente al final de Facciones](docs/capturas/10-anterior-siguiente.jpg)

**Otras secciones.** Facciones muestra las bases (HQ) con su foto ampliable y el color de cada banda. Descargas presenta cada versión de GTA con su vídeo, que solo se carga al pulsar *play*.

![Bases de bandas y mafias](docs/capturas/09-facciones-bases.jpg)

![Fichas de descarga](docs/capturas/08-descargas.jpg)

### 7. Sanciones: buscador, filtros y colores

- **Buscador** de faltas, igual que el del glosario de Conceptos de rol. No distingue mayúsculas ni acentos.
- Mientras buscas, se ocultan los apartados vacíos y el índice lateral se actualiza.
- El buscador y los filtros **quedan fijos arriba** al bajar por la lista. Pulsando `/` se va al buscador (también en el glosario y en la FAQ, que ahora tiene buscador).
- **Cada duración lleva un color según su peso.** Los botones de debajo del buscador sirven de leyenda y de filtro (se pueden marcar varios):
  - dorado: advertencia;
  - blanco: menos de 200 min;
  - naranja: de 200 a 499 min;
  - rojo: 500 min o más, y el ban.

![Buscador de sanciones filtrando «dm»](docs/capturas/05-sanciones-buscador.jpg)

### 8. Responsive

Todas las páginas se han revisado entre 320 px y 1568 px de ancho, sin scroll horizontal.

- En móvil el menú es una lista agrupada por categorías. En pantallas muy estrechas, el botón de Discord pasa al final del menú.
- Las tablas se convierten en fichas apiladas, en las que cada dato muestra el nombre de su columna.
- El índice «En esta página» se pliega y los botones ocupan todo el ancho.

![Portada, menú y sección en móvil](docs/capturas/11-movil.jpg)

### 9. Accesibilidad y rendimiento

- **Teclado y lectores de pantalla:** enlace «Saltar al contenido», foco visible, menús que se cierran con Escape y textos alternativos.
- **Menos movimiento:** si el sistema lo pide, la portada se muestra fija, sin carrusel ni animaciones.
- **Mejora progresiva:** si anime.js no carga, la web se ve completa y el índice de capturas sigue permitiendo cambiar de imagen (sin transición).
- **Imágenes:** WebP en dos tamaños (800 y 1600 px). La primera captura se pide con prioridad y el resto se carga después. anime.js se carga con verificación de integridad (SRI).
- **Ahorro de recursos:** el fondo animado y el carrusel se pausan con la pestaña oculta.

### 10. Guía de inicio en 3D

Lo primero que se ve en la portada es una guía de 6 pasos en 3D (**Three.js**, solo en Inicio). Al bajar con el scroll, la cámara recorre una carretera de Los Santos y se para en cada paso, donde hay un modelo que se anima según lo que has bajado:

| Paso | Modelo |
|---|---|
| Entrada | La ciudad con palmeras y el cartel de neón «DIXEL RP» |
| Consigue el juego | Una caja que gira y saca el disco |
| Instala SA-MP | Un PC cuya pantalla se enciende y muestra la instalación |
| Añade el servidor | Un coche llega hasta un cartel que se ilumina con la IP |
| Crea tu cuenta | Un personaje aparece, se da la vuelta y saluda; su carnet se rellena |
| Entra al Discord | Un móvil con el chat y burbujas que van apareciendo |
| Lee las normas | Un libro sobre un atril que se abre y pasa páginas |
| Final | Vista de la carretera recorrida, con **Conectar** y **Copiar IP** |

- Los modelos están **hechos con código** (figuras low poly), así que no hay archivos 3D que descargar. Solo se baja Three.js (unos 170 KB comprimido) desde un CDN, sin bloquear la página.
- A la derecha hay una barra con los pasos para saltar a cualquiera, y arriba el botón **Saltar la guía**, que lleva a la portada de siempre.
- En móvil el modelo queda arriba y el texto abajo.
- **Mejora progresiva:** sin WebGL, con «reducir movimiento» o con el ahorro de datos activado, la guía se muestra como tarjetas normales.
- **Rendimiento:** solo se dibuja mientras la guía está a la vista. Si el PC va lento, baja la resolución sola.
- La entrada animada de la portada ahora se reproduce al llegar a ella, no al cargar la página.

---

## Estructura de carpetas

```
Potal_Reglas/
├── index.html, empezar.html, rol.html …   Una página por sección (+ 404.html)
├── robots.txt, sitemap.xml                SEO
├── css/
│   └── styles.css                         Todos los estilos
├── js/
│   ├── data.js                            CONTENIDO: textos, menú, IP, redes…
│   ├── layout.js                          Barra superior, menú y pie (compartidos)
│   ├── app.js                             Dibuja las páginas a partir de data.js
│   ├── home.js                            Animaciones de la portada (anime.js)
│   └── guia3d.js                          Guía de inicio en 3D (Three.js) y sus modelos
├── img/
│   ├── background/                        Capturas originales (sin usar en la web)
│   ├── hero/                              Capturas de la portada en WebP (800/1600)
│   ├── bases/                             Fotos de las HQ de bandas y mafias
│   └── dixel-logo.png
└── docs/capturas/                         Imágenes de este README
```

## Cómo editar el contenido

Casi todo se cambia en **`js/data.js`**, sin tocar HTML:

| Quiero cambiar… | Dónde, en `data.js` |
|---|---|
| IP, puerto, Discord, redes sociales | `site` |
| Textos y capturas de la portada | `home` |
| Textos y orden de la guía 3D | `guide` |
| Menú y categorías | `nav` |
| Captura de la cabecera de cada categoría | `groupImages` |
| Contenido de una sección | `pages.<id>.blocks` |

Cada sección es una lista de **bloques**: `intro`, `heading`, `rules`, `cards`, `table`, `faq`, `glossary`, `sanctions`, `downloads`, `bases` o `server`. El formato de cada tipo está explicado al principio de `data.js`.

- **Índice lateral:** se genera solo a partir de los bloques `heading`.
- **Anterior / Siguiente:** sigue el orden de `nav`.

Para ajustar los tiempos de la portada (duración de cada captura, cortinilla, zoom), cambia `HOME_MOTION` en `js/home.js`.

En la guía 3D, cada paso de `guide.steps` elige su modelo con `model` (`juego`, `pc`, `servidor`, `cuenta`, `discord` o `normas`). Para retocar un modelo, la distancia entre escenas, la suavidad del scroll o el nombre de ejemplo del carnet, ve a `js/guia3d.js` (`GUIDE_3D` y las funciones `g3Model…`).

## Probar en local

Hace falta un servidor local (abriendo el archivo directamente algunas funciones no van):

```bash
python -m http.server 8765
```

y abrir <http://localhost:8765>.

## Prototipo: mapa de Los Santos y personajes 3D

`mapa-los-santos.html` es un prototipo aparte: no está en el menú y lleva `noindex`. Incluye:
- un mapa navegable de Los Santos con los tiles de SanMap y las calles de OpenSanAndreasMap;
- una comparación de personajes 3D con las fotos de los skins de open.mp.

Fuentes, comandos y cómo verificarlo: [docs/mapa-los-santos.md](docs/mapa-los-santos.md).

## Pendiente antes de publicar

- [ ] Sustituir `https://TU-DOMINIO` por el dominio real en los `.html`, `sitemap.xml` y `robots.txt`.
- [ ] Indicar el formato de nombre de personaje (paso 4 de «Cómo empezar»). Si no es `Nombre_Apellido`, cambia también `exampleName` en `js/guia3d.js`, que es el nombre que se escribe en el carnet de la guía 3D.
- [ ] Escribir las descripciones de las facciones legales (SAAR, CNN, Mecánicos).
- [ ] Revisar los textos marcados entre corchetes `[...]` en `data.js`.
