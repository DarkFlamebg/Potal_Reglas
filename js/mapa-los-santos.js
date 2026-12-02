/* ==========================================================
   mapa-los-santos.js — Prototipo: mapa de Los Santos y personajes 3D

   1. Mapa      → Leaflet con los tiles de SanMap (satélite y mapa) en
                  coordenadas de SA-MP y la capa vectorial de OSAM.
   2. Foto      → se analiza la foto del skin (open.mp): silueta, marcas
                  del cuerpo (cuello, hombros, cintura, entrepierna, tobillos)
                  y color medido en cada zona. Nada se pone a ojo.
   3. Modelo    → si existe assets/models/<código>-cc0.glb se carga; si no,
                  se construye un proxy con las medidas y colores de la foto.
   4. Comparar  → render frontal del modelo a la misma escala que la foto,
                  superposición, diferencia de silueta (IoU) y diferencia
                  de color por zona (ΔE, CIE76).
   ========================================================== */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/* layout.js usa estas utilidades de app.js, que esta página no carga
   (app.js dibujaría una sección según data-page). */
if (typeof window.el !== "function") {
  window.el = function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
}
if (typeof window.link !== "function") {
  window.link = function link(text, href, className, external) {
    const a = window.el("a", text, className);
    a.href = href;
    if (external) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    return a;
  };
}

/* Skins de referencia. Foto: assets/skins/<id>.png · modelo: assets/models/<code>-cc0.glb
   notes describe la foto; accessory indica piezas que la silueta frontal no separa. */
const SKINS = {
  0: { code: "cj", name: 'Carl "CJ" Johnson', accessory: null,
    notes: "Camiseta de tirantes gris claro, brazos descubiertos, cinturón marrón, vaqueros anchos azul oscuro y zapatillas negras." },
  1: { code: "truth", name: "The Truth", accessory: "bandana",
    notes: "Bandana roja, pelo y barba grises, camisa abierta de cuadros rojos sobre camiseta beige, pantalón verde oliva oscuro." },
  271: { code: "ryder", name: "Ryder", accessory: "cap_shades",
    notes: "Gorra negra, gafas oscuras, chaqueta ancha verde oscuro con camiseta beige asomando, pantalón muy oscuro." }
};

// Umbrales de la comparación (explicados en docs/mapa-los-santos.md)
const MATCH = { iou: 0.8, deltaE: 10, deltaEClose: 20 };
const MODEL_HEIGHT = 1.75;   // altura del modelo normalizado, en metros

/* ----------------------------------------------------------
   1. MAPA (SanMap + OSAM)
   ---------------------------------------------------------- */
function popup(title, line) {
  const box = document.createElement("div");
  box.className = "ls-popup";
  const strong = document.createElement("strong");
  strong.textContent = title;
  box.append(strong, document.createElement("br"), document.createTextNode(line));
  return box;
}

async function initLosSantosMap() {
  if (typeof L !== "object") {
    document.getElementById("map-tile-status").textContent = "No se pudo cargar Leaflet (sin conexión al CDN)";
    return;
  }

  // Proyección de SanMap: el mundo (-3000…3000) ocupa un tile de 256 px en el zoom 0.
  // lat = Y del juego, lng = X del juego.
  const SanMapCRS = L.extend({}, L.CRS.Simple, {
    transformation: new L.Transformation(256 / 6000, 128, -256 / 6000, 128)
  });
  const WORLD = [[-3000, -3000], [3000, 3000]];
  const LOS_SANTOS = [[-2892, 44], [-768, 2997]];   // zona "Los Santos" de SA-MP

  const map = L.map("ls-map", {
    crs: SanMapCRS,
    center: [-1742, 1481],
    zoom: 3,
    minZoom: 0,
    maxZoom: 6,
    maxBounds: [[-3400, -3400], [3400, 3400]],
    maxBoundsViscosity: 0.75
  });

  const tiles = (prefix, ext, opts) => L.tileLayer(`assets/map/tiles/${prefix}.{z}.{x}.{y}.${ext}`,
    Object.assign({ tileSize: 256, noWrap: true, bounds: WORLD, maxZoom: 6 }, opts));

  // Satélite: todo el mapa hasta el zoom 3 y, encima, Los Santos con detalle (zoom 4-5)
  const satellite = L.layerGroup([
    tiles("sat", "jpg", { maxNativeZoom: 3 }),
    tiles("sat", "jpg", { minZoom: 4, minNativeZoom: 4, maxNativeZoom: 5, bounds: LOS_SANTOS })
  ]);
  const stylized = tiles("map", "png", { maxNativeZoom: 2 });

  const tileStatus = document.getElementById("map-tile-status");
  let loaded = 0;
  let errors = 0;
  const report = () => { tileStatus.textContent = `Tiles cargados: ${loaded}` + (errors ? ` · errores: ${errors}` : ""); };
  [...satellite.getLayers(), stylized].forEach((layer) => {
    layer.on("tileload", () => { loaded++; report(); });
    layer.on("tileerror", () => { errors++; report(); });
  });
  satellite.addTo(map);

  // Lugares de referencia (coordenadas de SA-MP)
  const places = L.layerGroup([
    { name: "Pershing Square · Ayuntamiento", x: 1481, y: -1742 },
    { name: "Grove Street · Ganton", x: 2495, y: -1687 },
    { name: "Aeropuerto Internacional de Los Santos", x: 1680, y: -2335 },
    { name: "Santa Maria Beach · Muelle", x: 375, y: -2060 }
  ].map((p) => L.circleMarker([p.y, p.x], { radius: 6, color: "#ff5cc6", weight: 2, fillColor: "#110d1c", fillOpacity: 0.9 })
    .bindPopup(popup(p.name, `SA-MP: X ${p.x}, Y ${p.y}`))));
  places.addTo(map);

  const control = L.control.layers({ "Satélite": satellite, "Mapa": stylized }, { "Lugares": places }, { collapsed: false }).addTo(map);

  // Capa vectorial de OpenSanAndreasMap
  const osamCount = document.getElementById("osam-count");
  try {
    const res = await fetch("assets/map/los-santos-osam.geojson");
    if (!res.ok) throw new Error(res.status);
    const geo = await res.json();
    const osam = L.geoJSON(geo, {
      style(feature) {
        const kind = feature.properties.kind;
        if (kind === "highway") return { color: "#ff5cc6", weight: 1.5, opacity: 0.75 };
        if (kind === "railway") return { color: "#e2b23e", weight: 1.4, dashArray: "4 4", opacity: 0.8 };
        if (kind === "building") return { color: "#8fbde8", weight: 1, fillColor: "#8fbde8", fillOpacity: 0.16 };
        if (kind === "aeroway") return { color: "#5fb552", weight: 1.6, opacity: 0.75 };
        if (kind === "water") return { color: "#4f8fd6", weight: 1, fillOpacity: 0.15 };
        return { color: "#a8a1bd", weight: 1, opacity: 0.35, fillOpacity: 0.05 };
      },
      pointToLayer: (feature, latlng) => L.circleMarker(latlng, { radius: 3.5, color: "#e2b23e", weight: 1, fillColor: "#e2b23e", fillOpacity: 0.85 }),
      onEachFeature(feature, layer) {
        const p = feature.properties;
        const name = p.name || (p.highway ? "Vía " + p.highway : null);
        if (name) layer.bindPopup(popup(name, "Tipo: " + (p.highway || p.amenity || p.kind)));
      }
    });
    control.addOverlay(osam, "Calles y edificios (OSAM)");
    osam.addTo(map);
    osamCount.textContent = `OSAM: ${geo.features.length} elementos`;
  } catch {
    osamCount.textContent = "OSAM: no se pudo cargar assets/map/los-santos-osam.geojson";
  }

  document.querySelectorAll("[data-fly]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [x, y, z] = btn.dataset.fly.split(",").map(Number);
      map.flyTo([y, x], z, { duration: 0.7 });
    });
  });

  const coordsHud = document.getElementById("map-coords");
  const updateHud = (e) => {
    coordsHud.textContent = `SA-MP: X ${e.latlng.lng.toFixed(1)} · Y ${e.latlng.lat.toFixed(1)} · zoom ${map.getZoom()}`;
  };
  map.on("mousemove click", updateHud);
  window.lsMap = map;   // para pruebas desde la consola
}

/* ----------------------------------------------------------
   2. ANÁLISIS DE LA FOTO DEL SKIN
   ---------------------------------------------------------- */
const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error("No se pudo cargar " + src));
  img.src = src;
});

/** Píxeles, máscara (alfa ≥ 128), caja y segmentos opacos de cada fila. */
function rasterize(source, w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  const box = { x0: w, y0: h, x1: -1, y1: -1 };
  const rows = [];
  for (let y = 0; y < h; y++) {
    const segs = [];
    let start = -1;
    for (let x = 0; x < w; x++) {
      const on = data[(y * w + x) * 4 + 3] >= 128;
      if (on) {
        mask[y * w + x] = 1;
        if (x < box.x0) box.x0 = x;
        if (x > box.x1) box.x1 = x;
        if (y < box.y0) box.y0 = y;
        if (y > box.y1) box.y1 = y;
        if (start < 0) start = x;
      } else if (start >= 0) { segs.push([start, x - 1]); start = -1; }
    }
    if (start >= 0) segs.push([start, w - 1]);
    rows.push(segs);
  }
  return { w, h, data, mask, box, rows };
}

const median = (arr) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[s.length >> 1];
};

/** Color mediano de los píxeles opacos dentro de un rectángulo. */
function sampleColor(P, x0, y0, x1, y1) {
  const r = [], g = [], b = [];
  for (let y = Math.max(0, Math.round(y0)); y <= Math.min(P.h - 1, Math.round(y1)); y++) {
    for (let x = Math.max(0, Math.round(x0)); x <= Math.min(P.w - 1, Math.round(x1)); x++) {
      const i = y * P.w + x;
      if (!P.mask[i]) continue;
      r.push(P.data[i * 4]); g.push(P.data[i * 4 + 1]); b.push(P.data[i * 4 + 2]);
    }
  }
  return r.length ? [median(r), median(g), median(b)] : null;
}

/* Color: sRGB → Lab y diferencia ΔE (CIE76) */
function toLab([r, g, b]) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const R = lin(r), G = lin(g), B = lin(b);
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047);
  const Y = f(R * 0.2126 + G * 0.7152 + B * 0.0722);
  const Z = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
const deltaE = (a, b) => { const A = toLab(a), B = toLab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");

/**
 * Marcas del cuerpo, detectadas en la silueta (filas en píxeles de la foto):
 * cuello = fila más estrecha bajo la cabeza; hombros = primera fila mucho más ancha;
 * brazos = filas con segmentos separados a los lados; entrepierna = el centro se vacía;
 * bajo = cambio de color en el centro entre la prenda de arriba y la de abajo;
 * tobillo = las piernas se ensanchan (calzado).
 */
function findLandmarks(P) {
  const { x0, x1, y0, y1 } = P.box;
  const H = y1 - y0 + 1;
  const at = (f) => Math.round(y0 + f * H);
  const cx = Math.round((x0 + x1) / 2);
  const width = (y) => { const s = P.rows[y]; return s.length ? s[s.length - 1][1] - s[0][0] + 1 : 0; };

  const headW = median(Array.from({ length: at(0.1) - at(0.03) }, (_, i) => width(at(0.03) + i)));
  let neck = at(0.08);
  for (let y = at(0.08); y <= at(0.2); y++) if (width(y) < width(neck)) neck = y;
  let shoulder = neck + 1;
  while (shoulder < at(0.3) && width(shoulder) < headW * 1.6) shoulder++;

  // Entrepierna: tres filas seguidas con el centro vacío por debajo de la mitad
  let crotch = at(0.6);
  for (let y = at(0.45); y < at(0.8); y++) {
    if (!P.mask[y * P.w + cx] && !P.mask[(y + 1) * P.w + cx] && !P.mask[(y + 2) * P.w + cx]) { crotch = y; break; }
  }

  // Brazos separados del cuerpo: filas con 3 segmentos o más (antes de las piernas)
  const split = [];
  for (let y = shoulder; y < crotch; y++) if (P.rows[y].length >= 3) split.push(y);
  const armSplit = split.length ? split[0] : at(0.3);
  const handEnd = split.length ? split[split.length - 1] : at(0.5);

  // Bajo de la prenda de arriba: mayor salto de color en la franja central
  let hem = Math.round((armSplit + crotch) / 2);
  let best = 0;
  for (let y = armSplit + 4; y < crotch - 4; y++) {
    const up = sampleColor(P, cx - 6, y - 4, cx + 6, y - 1);
    const down = sampleColor(P, cx - 6, y + 1, cx + 6, y + 4);
    if (!up || !down) continue;
    const d = deltaE(up, down);
    if (d > best) { best = d; hem = y; }
  }

  // Piernas: los dos segmentos más anchos de cada fila; tobillo = se ensanchan un 15 %
  const legsAt = (y) => [...P.rows[y]].sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 2).sort((a, b) => a[0] - b[0]);
  const legW = median(Array.from({ length: at(0.85) - (crotch + 5) }, (_, i) => {
    const l = legsAt(crotch + 5 + i);
    return l.length === 2 ? (l[0][1] - l[0][0] + l[1][1] - l[1][0]) / 2 : 0;
  }));
  let ankle = at(0.92);
  for (let y = at(0.85); y < y1; y++) {
    const l = legsAt(y);
    if (l.length === 2 && (l[0][1] - l[0][0] + l[1][1] - l[1][0]) / 2 > legW * 1.15) { ankle = y; break; }
  }

  return { y0, y1, H, cx, neck, shoulder, armSplit, handEnd, hem, crotch, ankle, legsAt };
}

/** Medidas en píxeles de cada pieza (x0, x1, y0, y1) y su color medido. */
function measureParts(P, M) {
  const parts = {};
  const rowsBetween = (a, b) => Array.from({ length: Math.max(1, b - a) }, (_, i) => a + i);
  const extent = (ys, pick) => {
    const lo = [], hi = [];
    ys.forEach((y) => { const s = pick(P.rows[y], y); if (s) { lo.push(s[0]); hi.push(s[1]); } });
    return [median(lo), median(hi)];
  };
  const central = (segs) => segs.find((s) => s[0] <= M.cx && s[1] >= M.cx) || null;

  // Cabeza (sin cuello)
  const [hx0, hx1] = extent(rowsBetween(M.y0 + 2, M.neck - 2), (s) => central(s) || s[0]);
  parts.head = { x0: hx0, x1: hx1, y0: M.y0, y1: M.neck };
  const headH = M.neck - M.y0;
  const hm = (hx1 - hx0) * 0.25;
  parts.head.top = sampleColor(P, hx0 + hm, M.y0, hx1 - hm, M.y0 + headH * 0.22);
  parts.head.face = sampleColor(P, hx0 + hm, M.y0 + headH * 0.55, hx1 - hm, M.y0 + headH * 0.8);
  parts.head.eyes = sampleColor(P, hx0 + hm, M.y0 + headH * 0.42, hx1 - hm, M.y0 + headH * 0.52);
  parts.head.band = sampleColor(P, hx0 + hm, M.y0 + headH * 0.18, hx1 - hm, M.y0 + headH * 0.32);

  // Torso: el segmento central donde los brazos ya están separados
  const [tx0, tx1] = extent(rowsBetween(M.armSplit, Math.min(M.armSplit + 12, M.hem)), central);
  parts.torso = { x0: tx0, x1: tx1, y0: M.shoulder, y1: M.hem };
  const tw = tx1 - tx0;
  parts.torso.side = sampleColor(P, tx0 + tw * 0.08, M.armSplit, tx0 + tw * 0.28, M.hem - 3);
  parts.torso.center = sampleColor(P, M.cx - tw * 0.1, M.armSplit, M.cx + tw * 0.1, M.hem - 3);
  parts.belt = { color: sampleColor(P, M.cx - tw * 0.3, M.hem, M.cx + tw * 0.3, M.hem + 3), y0: M.hem, y1: M.hem + Math.max(3, M.H * 0.02) };
  parts.hips = { x0: tx0, x1: tx1, y0: M.hem, y1: M.crotch + 6, color: sampleColor(P, M.cx - tw * 0.3, M.hem + 5, M.cx + tw * 0.3, M.crotch) };

  // Brazos: los segmentos de los extremos mientras están separados
  const armYs = rowsBetween(M.armSplit, M.handEnd);
  const elbow = Math.round((M.shoulder + M.handEnd) / 2);
  ["left", "right"].forEach((side) => {
    const pick = (segs) => (segs.length >= 3 ? (side === "left" ? segs[0] : segs[segs.length - 1]) : null);
    const [ax0, ax1] = extent(armYs, pick);
    const pad = (ax1 - ax0) * 0.2;
    parts[side + "Arm"] = {
      x0: ax0, x1: ax1, y0: M.shoulder, y1: M.handEnd, elbow,
      upper: sampleColor(P, ax0 + pad, M.armSplit, ax1 - pad, elbow) || parts.torso.side,
      lower: sampleColor(P, ax0 + pad, elbow + 2, ax1 - pad, M.handEnd - 2) || parts.head.face
    };
  });

  // Piernas y calzado
  ["left", "right"].forEach((side, k) => {
    const pick = (segs, y) => { const l = M.legsAt(y); return l.length === 2 ? l[k] : null; };
    const [lx0, lx1] = extent(rowsBetween(M.crotch + 4, M.ankle - 2), pick);
    const [sx0, sx1] = extent(rowsBetween(M.ankle + 1, M.y1), pick);
    const pad = (lx1 - lx0) * 0.2;
    parts[side + "Leg"] = { x0: lx0, x1: lx1, y0: M.crotch, y1: M.ankle, color: sampleColor(P, lx0 + pad, M.crotch + 6, lx1 - pad, M.ankle - 4) };
    parts[side + "Shoe"] = { x0: sx0, x1: sx1, y0: M.ankle, y1: M.y1 + 1, color: sampleColor(P, sx0, M.ankle + 2, sx1, M.y1) };
  });
  return parts;
}

/* ----------------------------------------------------------
   3. PROXY 3D A PARTIR DE LAS MEDIDAS DE LA FOTO
   La foto frontal da anchos y altos; la profundidad no se ve en ella,
   así que se usa una proporción fija de cada pieza (supuesto documentado).
   ---------------------------------------------------------- */
function buildMeasuredProxy(P, M, parts, spec) {
  const k = MODEL_HEIGHT / M.H;                       // metros por píxel
  const X = (px) => (px - M.cx) * k;
  const Y = (py) => (M.y1 + 1 - py) * k;
  const group = new THREE.Group();
  const color = (c) => new THREE.Color(hex(c || [128, 128, 128]));
  const mat = (c) => new THREE.MeshStandardMaterial({ color: color(c), roughness: 0.75, metalness: 0.05 });

  // Caja que ocupa exactamente [x0,x1] × [y0,y1] de la foto, con profundidad d y desplazamiento z
  const block = (x0, x1, y0, y1, c, depthRatio, z = 0) => {
    const w = Math.max(1, x1 - x0 + 1) * k;
    const h = Math.max(1, y1 - y0) * k;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * depthRatio), mat(c));
    m.position.set(X((x0 + x1 + 1) / 2), Y((y0 + y1) / 2), z);
    group.add(m);
    return m;
  };

  const { head, torso } = parts;
  const headH = head.y1 - head.y0;
  block(head.x0, head.x1, head.y0 + headH * 0.2, head.y1, head.face, 1);
  block(head.x0, head.x1, head.y0, head.y0 + headH * 0.24, head.top, 1.02);
  if (spec.accessory === "bandana") block(head.x0, head.x1, head.y0 + headH * 0.18, head.y0 + headH * 0.32, head.band, 1.06);
  if (spec.accessory === "cap_shades") {
    const w = (head.x1 - head.x0) * k;
    block(head.x0 + 2, head.x1 - 2, head.y0 + headH * 0.2, head.y0 + headH * 0.26, head.top, 1.5, w * 0.35);   // visera
    block(head.x0 + 2, head.x1 - 2, head.y0 + headH * 0.42, head.y0 + headH * 0.52, head.eyes, 0.2, w * 0.5);   // gafas
  }
  const neckW = (head.x1 - head.x0) * 0.55;
  block(M.cx - neckW / 2, M.cx + neckW / 2, head.y1 - 2, torso.y0 + 2, head.face, 0.9);

  // Torso: color de los lados; si el centro es otro color (camisa abierta), un panel delante
  block(torso.x0, torso.x1, torso.y0, torso.y1, torso.side, 0.55);
  if (torso.side && torso.center && deltaE(torso.side, torso.center) > 12) {
    const tw = torso.x1 - torso.x0;
    block(M.cx - tw * 0.14, M.cx + tw * 0.14, torso.y0 + (torso.y1 - torso.y0) * 0.12, torso.y1, torso.center, 0.2, (tw * 0.55 * k) / 2);
  }
  block(torso.x0, torso.x1, parts.hips.y0, parts.hips.y1, parts.hips.color, 0.55);
  block(torso.x0 - 1, torso.x1 + 1, parts.belt.y0, parts.belt.y1, parts.belt.color, 0.6);

  ["left", "right"].forEach((side) => {
    const a = parts[side + "Arm"];
    block(a.x0, a.x1, a.y0, a.elbow, a.upper, 1);
    block(a.x0, a.x1, a.elbow, a.y1, a.lower, 1);
    const l = parts[side + "Leg"];
    block(l.x0, l.x1, l.y0, l.y1, l.color, 1);
    const s = parts[side + "Shoe"];
    block(s.x0, s.x1, s.y0, s.y1, s.color, 1.7, (s.x1 - s.x0) * k * 0.3);
  });
  group.userData.kind = "proxy";
  return group;
}

/** Ajusta un .glb a 1,75 m de alto, centrado y con los pies en el suelo. */
function normalizeModel(root) {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  root.scale.setScalar(size.y > 0 ? MODEL_HEIGHT / size.y : 1);
  const b = new THREE.Box3().setFromObject(root);
  const c = b.getCenter(new THREE.Vector3());
  root.position.set(-c.x, -b.min.y, -c.z);
  const wrap = new THREE.Group();
  wrap.add(root);
  wrap.userData.kind = "glb";
  return wrap;
}

/* ----------------------------------------------------------
   4. COMPARACIÓN FRONTAL
   El modelo se dibuja de frente, sin luces (colores tal cual), con una
   cámara ortográfica encajada en la caja de la silueta de la foto.
   ---------------------------------------------------------- */
const compareRenderer = (() => {
  let r = null;
  return () => {
    if (!r) {
      r = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
      r.setPixelRatio(1);
      r.setClearColor(0x000000, 0);
    }
    return r;
  };
})();

function renderFront(model, P) {
  const renderer = compareRenderer();
  renderer.setSize(P.w, P.h, false);

  const scene = new THREE.Scene();
  const clone = model.clone(true);
  clone.rotation.set(0, 0, 0);
  // Materiales sin luz: el color o la textura base, sin sombreado
  clone.traverse((o) => {
    if (!o.isMesh) return;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    o.material = new THREE.MeshBasicMaterial({ color: src.color ? src.color.clone() : 0xffffff, map: src.map || null, transparent: false });
  });
  scene.add(clone);

  const box = new THREE.Box3().setFromObject(clone);
  const { x0, x1, y0, y1 } = P.box;
  const u = (box.max.y - box.min.y) / (y1 - y0 + 1);          // metros por píxel
  const top = box.max.y + y0 * u;
  const left = (box.min.x + box.max.x) / 2 - ((x0 + x1 + 1) / 2) * u;
  const cam = new THREE.OrthographicCamera(left, left + P.w * u, top, top - P.h * u, 0.01, 100);
  cam.position.set(0, 0, 10);   // mirando de frente (-Z); el encuadre lo dan left/right/top/bottom
  cam.lookAt(0, 0, 0);
  renderer.render(scene, cam);
  return rasterize(renderer.domElement, P.w, P.h);
}

function compare(P, R, M) {
  let inter = 0;
  let union = 0;
  for (let i = 0; i < P.mask.length; i++) {
    if (P.mask[i] && R.mask[i]) inter++;
    if (P.mask[i] || R.mask[i]) union++;
  }
  const iou = union ? inter / union : 0;

  // Zonas de color (rectángulos según las marcas del cuerpo)
  const { x0, x1 } = P.box;
  const tw = (x1 - x0) * 0.18;
  const zones = [
    { label: "Cabeza", r: [M.cx - tw * 0.6, M.y0, M.cx + tw * 0.6, M.neck] },
    { label: "Prenda superior", r: [M.cx - tw, M.armSplit, M.cx + tw, M.hem - 3] },
    { label: "Brazos", r: [x0, M.armSplit, x0 + tw * 0.8, M.handEnd] },
    { label: "Prenda inferior", r: [x0, M.crotch + 6, x1, M.ankle - 4] },
    { label: "Calzado", r: [x0, M.ankle + 2, x1, M.y1] }
  ].map((z) => {
    const a = sampleColor(P, ...z.r);
    const b = sampleColor(R, ...z.r);
    return Object.assign(z, { photo: a, model: b, dE: a && b ? deltaE(a, b) : null });
  });
  return { iou, zones };
}

/** Superposición de la foto y el render, y mapa de diferencias de silueta. */
function drawComparison(P, R, opacity) {
  const overlay = document.getElementById("cmp-overlay");
  const diff = document.getElementById("cmp-diff");
  const render = document.getElementById("cmp-render");
  [overlay, diff, render].forEach((c) => { c.width = P.w; c.height = P.h; });

  const toImage = (S) => new ImageData(new Uint8ClampedArray(S.data), S.w, S.h);
  render.getContext("2d").putImageData(toImage(R), 0, 0);

  const oc = overlay.getContext("2d");
  const tmp = document.createElement("canvas");
  tmp.width = P.w;
  tmp.height = P.h;
  tmp.getContext("2d").putImageData(toImage(R), 0, 0);
  oc.putImageData(toImage(P), 0, 0);
  oc.globalAlpha = opacity;
  oc.drawImage(tmp, 0, 0);
  oc.globalAlpha = 1;

  // Verde: coinciden · rosa: solo en la foto · azul: solo en el modelo
  const out = new ImageData(P.w, P.h);
  for (let i = 0; i < P.mask.length; i++) {
    const a = P.mask[i], b = R.mask[i];
    if (!a && !b) continue;
    const c = a && b ? [95, 181, 82] : a ? [255, 92, 198] : [80, 170, 255];
    out.data.set([...c, 255], i * 4);
  }
  diff.getContext("2d").putImageData(out, 0, 0);
}

/* ----------------------------------------------------------
   5. VISOR, CONTROLES Y GUÍA CON SCROLL
   ---------------------------------------------------------- */
function renderScrollSteps() {
  const container = document.getElementById("scroll-guide");
  const steps = (DATA.guide && DATA.guide.steps) || [];
  steps.forEach((step, i) => {
    const card = document.createElement("article");
    card.className = "scroll-step" + (i === 0 ? " is-active" : "");
    const num = document.createElement("span");
    num.className = "scroll-step-num";
    num.textContent = `Paso ${i + 1} de ${steps.length}`;
    const h3 = document.createElement("h3");
    h3.textContent = step.title;
    const p = document.createElement("p");
    p.textContent = step.text;
    card.append(num, h3, p);
    container.appendChild(card);
  });
  return steps.length;
}

function initCharacters() {
  const $ = (id) => document.getElementById(id);
  const canvas = $("three-canvas");
  const stage = $("three-stage");
  const status = $("model-status");
  const select = $("skin-select");
  const slider = $("cmp-opacity");

  const totalSteps = renderScrollSteps();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  camera.position.set(0.35, 1.3, 3.1);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.target.set(0, 0.9, 0);
  controls.minDistance = 1.4;
  controls.maxDistance = 6;
  scene.add(new THREE.HemisphereLight(0xf3ecff, 0x1b142d, 1.8));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(2.5, 4, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff5cc6, 0.9);
  rim.position.set(-2.5, 2.5, -2.5);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.06, 40), new THREE.MeshStandardMaterial({ color: 0x1a1529 }));
  floor.position.y = -0.03;
  scene.add(floor);

  const loader = new GLTFLoader();
  let current = null;
  let photo = null;
  let lastRender = null;
  let targetYaw = 0;
  let request = 0;

  function show(model, label) {
    if (current) scene.remove(current);
    current = model;
    scene.add(model);
    status.textContent = label;
    lastRender = renderFront(model, photo.P);
    drawComparison(photo.P, lastRender, Number(slider.value) / 100);
    showMetrics(compare(photo.P, lastRender, photo.M));
  }

  function showMetrics({ iou, zones }) {
    const list = $("cmp-metrics");
    list.replaceChildren();
    const row = (label, value, ok, swatches) => {
      const li = document.createElement("li");
      li.className = ok === true ? "ok" : ok === false ? "bad" : "close";
      const name = document.createElement("span");
      name.textContent = label;
      li.append(name);
      (swatches || []).forEach((c) => {
        const dot = document.createElement("span");
        dot.className = "swatch-dot";
        dot.style.background = c ? hex(c) : "transparent";
        dot.title = c ? hex(c) : "sin datos";
        li.append(dot);
      });
      const v = document.createElement("strong");
      v.textContent = value;
      li.append(v);
      list.appendChild(li);
    };
    row("Silueta (IoU)", (iou * 100).toFixed(1) + " %", iou >= MATCH.iou);
    zones.forEach((z) => {
      const verdict = z.dE === null ? false : z.dE <= MATCH.deltaE ? true : z.dE <= MATCH.deltaEClose ? null : false;
      row(z.label + " · ΔE", z.dE === null ? "sin datos" : z.dE.toFixed(1), verdict, [z.photo, z.model]);
    });
    const ok = iou >= MATCH.iou && zones.every((z) => z.dE !== null && z.dE <= MATCH.deltaEClose);
    $("cmp-verdict").textContent = (ok
      ? `Coincide: IoU ≥ ${MATCH.iou * 100} % y todas las zonas con ΔE ≤ ${MATCH.deltaEClose}.`
      : `No coincide todavía: revisa las zonas marcadas en rojo y las zonas rosas/azules de la diferencia.`)
      + (current && current.userData.kind === "proxy"
        ? " Ojo: el proxy toma sus colores de la foto, así que su ΔE solo comprueba el render; la prueba real es con un .glb."
        : "");
    $("cmp-verdict").className = "cmp-verdict " + (ok ? "ok" : "bad");
    window.lastComparison = { iou, zones: zones.map((z) => ({ zona: z.label, dE: z.dE && Number(z.dE.toFixed(1)) })) };
  }

  function showReference(id, spec, P, parts) {
    $("skin-ref-img").src = `assets/skins/${id}.png`;
    $("cmp-photo").src = `assets/skins/${id}.png`;
    $("skin-ref-img").alt = `Foto de referencia del skin ${id} (${spec.name}), open.mp`;
    $("ref-name").textContent = spec.name;
    $("ref-notes").textContent = spec.notes;
    $("ref-id-badge").textContent = `ID ${id} · ${spec.code}`;
    const sw = $("ref-swatches");
    sw.replaceChildren();
    [["Cara", parts.head.face], ["Pelo/cabeza", parts.head.top], ["Prenda superior", parts.torso.side],
      ["Centro", parts.torso.center], ["Brazo", parts.leftArm.lower], ["Prenda inferior", parts.leftLeg.color],
      ["Calzado", parts.leftShoe.color]].forEach(([label, c]) => {
      if (!c) return;
      const chip = document.createElement("span");
      chip.className = "swatch";
      const dot = document.createElement("span");
      dot.className = "swatch-dot";
      dot.style.background = hex(c);
      chip.append(dot, document.createTextNode(`${label} ${hex(c)}`));
      sw.appendChild(chip);
    });
  }

  async function loadSkin(id) {
    const mine = ++request;
    const spec = SKINS[id];
    status.textContent = "Analizando la foto…";
    const img = await loadImage(`assets/skins/${id}.png`);
    if (mine !== request) return;
    const P = rasterize(img, img.naturalWidth, img.naturalHeight);
    const M = findLandmarks(P);
    const parts = measureParts(P, M);
    photo = { P, M, parts, spec };
    showReference(id, spec, P, parts);

    const glb = `assets/models/${spec.code}-cc0.glb`;
    const head = await fetch(glb, { method: "HEAD" }).catch(() => null);
    if (mine !== request) return;
    if (head && head.ok) {
      loader.load(glb,
        (gltf) => { if (mine === request) show(normalizeModel(gltf.scene), `Modelo: ${glb}`); },
        undefined,
        () => { if (mine === request) show(buildMeasuredProxy(P, M, parts, spec), `No se pudo leer ${glb}: proxy medido`); });
    } else {
      show(buildMeasuredProxy(P, M, parts, spec), `Proxy medido de la foto (falta ${glb})`);
    }
  }

  select.addEventListener("change", () => loadSkin(select.value));
  slider.addEventListener("input", () => { if (lastRender) drawComparison(photo.P, lastRender, Number(slider.value) / 100); });
  $("glb-upload").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !photo) return;
    const url = URL.createObjectURL(file);
    status.textContent = `Cargando ${file.name}…`;
    loader.load(url,
      (gltf) => { show(normalizeModel(gltf.scene), `GLB local: ${file.name}`); URL.revokeObjectURL(url); },
      undefined,
      () => { status.textContent = `No se pudo leer ${file.name}`; URL.revokeObjectURL(url); });
  });

  // Guía: al bajar por los pasos, el personaje gira
  const cards = [...document.querySelectorAll(".scroll-step")];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function syncScroll() {
    if (!cards.length) return;
    let active = 0;
    cards.forEach((card, i) => { if (card.getBoundingClientRect().top < window.innerHeight * 0.68) active = i; });
    cards.forEach((card, i) => card.classList.toggle("is-active", i === active));
    $("scroll-stage-label").textContent = `Paso ${active + 1} / ${totalSteps}`;
    if (!reduceMotion) targetYaw = (active / Math.max(1, totalSteps - 1)) * Math.PI * 1.1 - 0.35;
  }
  window.addEventListener("scroll", syncScroll, { passive: true });
  syncScroll();

  function resize() {
    const w = stage.clientWidth || 480;
    const h = stage.clientHeight || 430;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  renderer.setAnimationLoop(() => {
    if (current && !reduceMotion) current.rotation.y += (targetYaw - current.rotation.y) * 0.06;
    controls.update();
    renderer.render(scene, camera);
  });

  loadSkin(select.value);
}

document.addEventListener("DOMContentLoaded", () => {
  if (typeof renderLayout === "function") renderLayout();
  initLosSantosMap();
  initCharacters();
});
