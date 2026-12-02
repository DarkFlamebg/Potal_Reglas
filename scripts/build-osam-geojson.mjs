/**
 * Convierte sanandreas.osm (OpenSanAndreasMap · OpenGameMaps/gtasagit, CC-BY-SA 3.0)
 * a GeoJSON en coordenadas del mundo de GTA:SA / SA-MP (de -3000 a 3000).
 *
 * OSAM está dibujado en JOSM sobre una "Tierra" en la que 1 unidad del juego
 * es 1 metro alrededor de lat/lon 0, así que basta multiplicar los grados por
 * los metros que mide un grado en el ecuador (WGS84 / Web Mercator).
 * Ejemplo comprobable: el nodo «Mount Chiliad» (lat -0.01455, lon -0.02185)
 * queda en X -2432, Y -1620, sobre el monte en los tiles de SanMap.
 *
 * Uso: node scripts/build-osam-geojson.mjs [entrada.osm] [salida.geojson]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INPUT_OSM = process.argv[2] || path.join(ROOT, ".cache/sources/gtasagit/sanandreas.osm");
const OUTPUT_GEOJSON = process.argv[3] || path.join(ROOT, "assets/map/los-santos-osam.geojson");

const METERS_PER_DEG = (2 * Math.PI * 6378137) / 360; // ≈ 111319.49 m por grado en el ecuador

const toSaCoords = (lat, lon) => [
  Number((lon * METERS_PER_DEG).toFixed(2)),
  Number((lat * METERS_PER_DEG).toFixed(2))
];

// Entidades XML que usa JOSM en los valores (&apos; &amp; &quot; &lt; &gt; y numéricas)
const ENTITIES = { amp: "&", apos: "'", quot: '"', lt: "<", gt: ">" };
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e] ?? m;
  });

const attr = (attrs, name) => attrs.match(new RegExp(`\\b${name}=(?:'([^']*)'|"([^"]*)")`))?.slice(1).find((v) => v !== undefined);

function parseTags(inner) {
  const tags = {};
  for (const m of inner.matchAll(/<tag\s+([^>]*?)\/?>/g)) {
    const k = attr(m[1], "k");
    const v = attr(m[1], "v");
    if (k !== undefined && v !== undefined) tags[decode(k)] = decode(v);
  }
  return tags;
}

if (!fs.existsSync(INPUT_OSM)) {
  console.error(`No se encontró ${INPUT_OSM}. Ejecuta antes scripts/fetch-sources.ps1.`);
  process.exit(1);
}
const xml = fs.readFileSync(INPUT_OSM, "utf8");

/* 1. Nodos. Un nodo es o bien <node …/> (sin etiquetas) o bien <node …> … </node>.
      Una sola expresión con alternativa: así un nodo sin etiquetas nunca se
      "come" las etiquetas del siguiente. */
const nodes = new Map();
const features = [];
for (const m of xml.matchAll(/<node\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/node>)/g)) {
  const attrs = m[1];
  const id = attr(attrs, "id");
  const lat = Number(attr(attrs, "lat"));
  const lon = Number(attr(attrs, "lon"));
  if (!id || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  const pt = toSaCoords(lat, lon);
  nodes.set(id, pt);

  if (m[2] === undefined) continue;   // nodo sin etiquetas: solo forma parte de líneas
  const tags = parseTags(m[2]);
  if (tags.name || tags.amenity || tags.place) {
    features.push({
      type: "Feature",
      properties: {
        kind: tags.place ? "place" : "poi",
        name: tags.name || tags.amenity || tags.place,
        amenity: tags.amenity || null,
        place: tags.place || null
      },
      geometry: { type: "Point", coordinates: pt }
    });
  }
}

/* 2. Vías: calles, edificios, vías de tren, aeropuertos, zonas y agua */
let missingRefs = 0;
for (const m of xml.matchAll(/<way\s+([^>]*?)>([\s\S]*?)<\/way>/g)) {
  const inner = m[2];
  const tags = parseTags(inner);
  const refs = [];
  for (const r of inner.matchAll(/<nd\s+([^>]*?)\/?>/g)) {
    const pt = nodes.get(attr(r[1], "ref"));
    if (pt) refs.push(pt);
    else missingRefs++;
  }
  if (refs.length < 2) continue;

  let kind = null;
  if (tags.highway) kind = "highway";
  else if (tags.building) kind = "building";
  else if (tags.railway) kind = "railway";
  else if (tags.aeroway) kind = "aeroway";
  else if (tags.place || tags.boundary || tags.landuse) kind = "zone";
  else if (tags.waterway || tags.natural === "water") kind = "water";
  if (!kind) continue;

  const first = refs[0];
  const last = refs[refs.length - 1];
  const isClosed = refs.length >= 4 && first[0] === last[0] && first[1] === last[1];
  const isPolygon = isClosed && (kind === "building" || kind === "zone" || kind === "water");

  features.push({
    type: "Feature",
    properties: {
      kind,
      highway: tags.highway || null,
      name: tags.name || null,
      bridge: tags.bridge || null,
      oneway: tags.oneway || null
    },
    geometry: { type: isPolygon ? "Polygon" : "LineString", coordinates: isPolygon ? [refs] : refs }
  });
}

const geojson = {
  type: "FeatureCollection",
  metadata: {
    source: "OpenSanAndreasMap (OpenGameMaps/gtasagit)",
    license: "CC-BY-SA 3.0",
    coordSystem: "GTA:SA / SA-MP world units [-3000, 3000]",
    featureCount: features.length
  },
  features
};

fs.mkdirSync(path.dirname(OUTPUT_GEOJSON), { recursive: true });
fs.writeFileSync(OUTPUT_GEOJSON, JSON.stringify(geojson));
const kb = (fs.statSync(OUTPUT_GEOJSON).size / 1024).toFixed(1);
const byKind = features.reduce((acc, f) => ((acc[f.properties.kind] = (acc[f.properties.kind] || 0) + 1), acc), {});
console.log(`GeoJSON generado: ${path.relative(ROOT, OUTPUT_GEOJSON)} (${features.length} elementos, ${kb} KB)`);
console.log("Por tipo:", JSON.stringify(byKind), missingRefs ? `· ${missingRefs} referencias a nodos inexistentes` : "");
