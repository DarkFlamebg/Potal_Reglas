/* ==========================================================
   guia3d.js — Guía de inicio en 3D (portada)

   Solo se carga en index.html. app.js dibuja los textos de la guía
   (DATA.guide) y luego llama a initGuide3D(section).

   Cómo funciona:
   - Una escena 3D fija (sticky) detrás de los textos. Al bajar con el
     scroll, la cámara recorre una carretera de Los Santos y se para en
     cada paso, donde hay un modelo que se anima según lo que has bajado.
   - Los modelos están hechos con código (figuras low poly), así que no
     hay que descargar archivos 3D. Cada uno es una función model<Nombre>
     y se elige con el campo "model" de cada paso en data.js.
   - Three.js se carga desde un CDN solo aquí, sin bloquear la página.

   Mejora progresiva: si el sistema pide menos movimiento, si está
   activado el ahorro de datos, si no hay WebGL o si Three.js no carga,
   no se hace nada más y la guía se ve como una lista normal.

   Para ajustar el comportamiento, cambia GUIDE_3D.
   ========================================================== */

"use strict";

const GUIDE_3D = {
  three: "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js",
  spacing: 16,                      // distancia entre escenas a lo largo de la carretera
  smooth: 0.09,                     // suavizado del scroll (0-1; más bajo = más suave)
  maxPixelRatio: 1.75,              // límite de resolución (rendimiento en pantallas retina)
  exampleName: "Nombre_Apellido"    // nombre que se escribe en el carnet del paso "cuenta"
};

const GUIDE_COLORS = {
  bg: 0x110d1c, ground: 0x15111f, road: 0x0b0813, curb: 0x2f2843,
  pink: 0xff5cc6, gold: 0xe2b23e, green: 0x5fb552, blue: 0x8fbde8, blurple: 0x5865f2,
  white: 0xece8f5, dark: 0x0b0813, panel: 0x1a1529, purple: 0x2c1d5e, mid: 0x3a2f52, skin: 0xc68a62
};

function initGuide3D(section) {
  if (!section) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (navigator.connection && navigator.connection.saveData) return;
  section.classList.add("is-3d");   // diseño a pantalla completa (styles.css)
  import(GUIDE_3D.three)
    .then((THREE) => buildGuideScene(THREE, section))
    .catch((err) => {
      console.warn("Guía 3D desactivada:", err);
      section.classList.remove("is-3d");   // vuelve a la lista normal
    });
}

/* ----------------------------------------------------------
   Utilidades
   ---------------------------------------------------------- */
const g3Clamp = (v) => Math.min(1, Math.max(0, v));
const g3Smooth = (a, b, v) => { const x = g3Clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };
const g3EaseOut = (x) => 1 - Math.pow(1 - x, 3);
const g3Back = (x) => (x <= 0 ? 0 : 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2));
function g3Seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function g3RoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** Kit de piezas: materiales compartidos, cajas, cilindros, sombras y texturas dibujadas en un canvas. */
function g3Kit(THREE) {
  const cache = {};
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const textures = [];

  const mat = (color, opts) => {
    const key = color + JSON.stringify(opts || {});
    return cache[key] || (cache[key] = new THREE.MeshStandardMaterial(
      Object.assign({ color, flatShading: true, roughness: 0.75, metalness: 0.05 }, opts)));
  };
  const glow = (color) => mat(color, { emissive: color, emissiveIntensity: 1, roughness: 1 });
  const mesh = (geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, typeof m === "number" ? mat(m) : m);
    o.position.set(x, y, z);
    return o;
  };
  const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (rt, rb, h, seg, m, x, y, z) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);

  // Sombra falsa: un círculo oscuro en el suelo (más barato que sombras reales)
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false });
  const shadow = (r, x = 0, z = 0) => {
    const s = new THREE.Mesh(new THREE.CircleGeometry(r, 28), shadowMat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(x, 0.03, z);
    return s;
  };

  const font = (weight, size) => weight + " " + size + "px " + family;
  // Ajusta el tamaño de letra para que el texto quepa en "max" píxeles
  const fit = (ctx, text, weight, size, max) => {
    ctx.font = font(weight, size);
    while (ctx.measureText(text).width > max && size > 10) { size -= 2; ctx.font = font(weight, size); }
  };

  // Textura dibujada con canvas 2D. draw(t) solo vuelve a dibujar si t ha cambiado.
  function canvasTex(w, h, paint) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    let last = null;
    let lastT = 0;
    const api = {
      tex,
      draw(t) {
        const key = Math.round(t * 200);
        if (key === last) return;
        last = key;
        lastT = t;
        ctx.clearRect(0, 0, w, h);
        paint(ctx, w, h, t);
        tex.needsUpdate = true;
      },
      redraw() { last = null; api.draw(lastT); }
    };
    textures.push(api);
    return api;
  }

  return { mat, glow, mesh, box, cyl, shadow, font, fit, canvasTex, textures };
}

/* ----------------------------------------------------------
   Escena: mundo, estaciones, cámara y bucle
   ---------------------------------------------------------- */
function buildGuideScene(THREE, section) {
  const C = GUIDE_COLORS;
  const wrap = section.querySelector(".guide-canvas");
  const stage = section.querySelector(".guide-stage");
  const panels = [...section.querySelectorAll(".guide-panel")];
  const steps = [...section.querySelectorAll(".guide-step")];
  const railLinks = [...section.querySelectorAll(".guide-rail-link")];
  const S = GUIDE_3D.spacing;

  const renderer = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio < 2, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, GUIDE_3D.maxPixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  wrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  scene.fog = new THREE.Fog(C.bg, 16, 48);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 220);

  // Luz de noche violeta, luz cálida principal y contraluz rosa
  scene.add(new THREE.HemisphereLight(0x9a7fe0, 0x110d1c, 2));
  const key = new THREE.DirectionalLight(0xffe2c6, 2.6);
  key.position.set(6, 12, 10);
  scene.add(key);
  const rim = new THREE.DirectionalLight(C.pink, 2);
  rim.position.set(-8, 5, -10);
  scene.add(rim);

  const K = g3Kit(THREE);
  g3World(THREE, K, scene, steps.length);

  // Estación 0: la ciudad (entrada). Estaciones 1…n: un modelo por paso.
  const city = g3ModelCiudad(THREE, K);
  scene.add(city.group);
  const builders = {
    juego: g3ModelJuego, pc: g3ModelPC, servidor: g3ModelServidor,
    cuenta: g3ModelCuenta, discord: g3ModelDiscord, normas: g3ModelNormas
  };
  const models = steps.map((li, i) => {
    const make = builders[li.dataset.model];
    if (!make) return null;
    const m = make(THREE, K);
    m.group.position.x = (i + 1) * S;
    m.lastT = -1;
    scene.add(m.group);
    return m;
  });

  // Dónde se pone la cámara en cada panel (entrada, pasos y final)
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // Un modelo puede pedir otro encuadre con view: { z, y, lookY }
  const stations = [{ pos: V(0, 6, 19), tgt: V(0, 5, -5) }];
  steps.forEach((_, i) => {
    const x = (i + 1) * S;
    const v = Object.assign({ z: 10, y: 3.2, lookY: 1.9 }, models[i] && models[i].view);
    stations.push({ pos: V(x, v.y, v.z), tgt: V(x, v.lookY, 0) });
  });
  const lastX = steps.length * S;
  stations.push({ pos: V(lastX + 9, 7.5, 13), tgt: V(lastX - 14, 1, -1) });
  while (stations.length > panels.length) stations.pop();

  /* --- Tamaño y encuadre --- */
  let distance = 1;   // en vertical la cámara se aleja para que el modelo quepa
  function resize() {
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.fov = aspect < 1 ? 50 : 40;
    // El modelo se desplaza para dejar sitio al texto:
    // a la derecha en pantallas anchas, hacia arriba en móvil.
    if (w >= 900) camera.setViewOffset(w, h, -w * 0.17, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    camera.updateProjectionMatrix();
    distance = aspect < 0.9 ? Math.min(1.5, 0.62 / aspect) : 1;
    measure();
  }

  /* --- Progreso del scroll: 0 = entrada, 1…n = pasos, n+1 = final --- */
  let centers = [];
  function measure() {
    const top = section.getBoundingClientRect().top;
    centers = panels.map((p) => { const r = p.getBoundingClientRect(); return r.top - top + r.height / 2; });
  }
  function scrollProgress() {
    const s = stage.getBoundingClientRect();
    const c = s.top + s.height / 2 - section.getBoundingClientRect().top;
    if (c <= centers[0]) return 0;
    for (let k = 0; k < centers.length - 1; k++) {
      if (c < centers[k + 1]) return k + (c - centers[k]) / (centers[k + 1] - centers[k]);
    }
    return centers.length - 1;
  }

  /* --- Ratón: un poco de paralaje en escritorio --- */
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  if (window.matchMedia("(hover: hover)").matches) {
    window.addEventListener("pointermove", (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  /* --- Bucle --- */
  const pos = new THREE.Vector3();
  const tgt = new THREE.Vector3();
  const t0 = performance.now();
  let p = 0;
  let current = -1;
  let raf = 0;
  let running = false;
  let visible = true;

  function updateUI(k) {
    if (k === current) return;
    current = k;
    panels.forEach((pn, i) => pn.classList.toggle("is-current", i === k));
    railLinks.forEach((a, i) => {
      if (i === k - 1) a.setAttribute("aria-current", "step");
      else a.removeAttribute("aria-current");
    });
  }

  let last = performance.now();
  let slowFrames = 0;
  let frames = 0;
  function frame(now = performance.now()) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    const time = (now - t0) / 1000;

    // PC lento: si los primeros fotogramas van a menos de ~25 FPS, baja la resolución
    if (frames < 90) {
      frames++;
      if (dt > 0.04) slowFrames++;
      if (frames === 90 && slowFrames > 45) renderer.setPixelRatio(1);
    }

    // Suavizado independiente de los FPS (en un PC lento no se queda atrás)
    const target = scrollProgress();
    p += (target - p) * (1 - Math.pow(1 - GUIDE_3D.smooth, dt * 60));
    if (Math.abs(target - p) < 0.0005) p = target;

    // Cámara: se queda quieta en cada paso mientras lees y viaja entre ellos
    const k = Math.min(Math.floor(p), stations.length - 2);
    const f = p - k;
    const m = g3Smooth(0.28, 0.72, f);
    pos.lerpVectors(stations[k].pos, stations[k + 1].pos, m);
    tgt.lerpVectors(stations[k].tgt, stations[k + 1].tgt, m);
    pos.sub(tgt).multiplyScalar(distance).add(tgt);
    pos.y += Math.sin(m * Math.PI) * 1.3;   // pequeño arco en cada viaje
    pointer.sx += (pointer.x - pointer.sx) * 0.05;
    pointer.sy += (pointer.y - pointer.sy) * 0.05;
    pos.x += pointer.sx * 0.5;
    pos.y -= pointer.sy * 0.3;
    camera.position.copy(pos);
    camera.lookAt(tgt);

    // Al final la niebla se aleja para ver la carretera entera
    const end = g3Smooth(stations.length - 2, stations.length - 1, p);
    scene.fog.near = 16 + end * 10;
    scene.fog.far = 48 + end * 30;

    // Cada modelo se anima con su propio progreso (0 → 1) al acercarte a su paso
    if (Math.abs(p) < 1.6) city.update(0, time);
    models.forEach((mdl, i) => {
      if (!mdl) return;
      const station = i + 1;
      const t = g3Clamp((p - station + 0.7) / 0.9);
      const near = Math.abs(p - station) < 1.6;
      if (near || t !== mdl.lastT) mdl.update(t, time);
      mdl.lastT = t;
    });

    section.style.setProperty("--guide-progress", g3Clamp((p - 1) / Math.max(1, steps.length - 1)).toFixed(4));
    updateUI(Math.round(p));
    renderer.render(scene, camera);
  }

  // Solo se dibuja si la guía está a la vista y la pestaña visible
  function sync() {
    const should = visible && !document.hidden;
    if (should && !running) { running = true; last = performance.now(); frame(); }
    else if (!should && running) { running = false; cancelAnimationFrame(raf); }
  }
  new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; sync(); }).observe(section);
  document.addEventListener("visibilitychange", sync);
  new ResizeObserver(resize).observe(wrap);
  window.addEventListener("load", measure);
  if (document.fonts) document.fonts.ready.then(() => { K.textures.forEach((tx) => tx.redraw()); measure(); });

  resize();
  p = scrollProgress();
  models.forEach((mdl) => mdl && mdl.update(0, 0));
  section.classList.add("is-ready");
  sync();
}

/** Suelo, carretera, farolas y el skyline de Los Santos al fondo. */
function g3World(THREE, K, scene, stepCount) {
  const C = GUIDE_COLORS;
  const S = GUIDE_3D.spacing;
  const from = -45;
  const to = (stepCount + 1) * S + 45;
  const len = to - from;
  const mid = (from + to) / 2;
  const rand = g3Seeded(11);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(len, 140), K.mat(C.ground, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(mid, 0, -30);
  scene.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.4), K.mat(C.road, { roughness: 1 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(mid, 0.01, 3.2);
  scene.add(road);
  scene.add(K.box(len, 0.14, 0.3, C.curb, mid, 0.07, 1.4));
  scene.add(K.box(len, 0.14, 0.3, C.curb, mid, 0.07, 5));

  // Línea discontinua dorada en el centro de la carretera
  const dummy = new THREE.Object3D();
  const n = Math.floor(len / 2.4);
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.02, 0.12), K.mat(C.gold, { emissive: C.gold, emissiveIntensity: 0.35 }), n);
  for (let i = 0; i < n; i++) {
    dummy.position.set(from + i * 2.4, 0.025, 3.2);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  scene.add(dashes);

  // Farolas entre escena y escena, con su charco de luz
  const poolMat = new THREE.MeshBasicMaterial({ color: C.gold, transparent: true, opacity: 0.07, depthWrite: false });
  for (let i = -1; i <= stepCount + 1; i++) {
    const x = i * S + S / 2;
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, 1.0);
    lamp.add(K.cyl(0.07, 0.1, 4.6, 6, 0x2f2843, 0, 2.3, 0));
    lamp.add(K.box(0.9, 0.08, 0.1, 0x2f2843, 0.4, 4.6, 0));
    lamp.add(K.box(0.42, 0.1, 0.24, K.glow(0xffd98a), 0.75, 4.52, 0));
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.2, 28), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0.75, 0.02, 1.6);
    lamp.add(pool);
    scene.add(lamp);
  }

  // Skyline: muchos edificios con una sola malla instanciada
  const tones = [0x1f1833, 0x251d3d, 0x2c2347, 0x1a1529].map((c) => new THREE.Color(c));
  const items = [];
  for (let x = from; x < to; x += 2.2 + rand() * 3) {
    const z = -14 - rand() * 18;
    items.push({ x, z, w: 2 + rand() * 3, h: 3 + rand() * 9 + (-z - 14) * 0.35 });
  }
  const sky = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), K.mat(0xffffff, { roughness: 0.9 }), items.length);
  items.forEach((b, i) => {
    dummy.position.set(b.x, b.h / 2, b.z);
    dummy.scale.set(b.w, b.h, b.w);
    dummy.updateMatrix();
    sky.setMatrixAt(i, dummy.matrix);
    sky.setColorAt(i, tones[i % tones.length]);
  });
  scene.add(sky);

  // Ventanas encendidas del skyline
  const winColors = [0xe2b23e, 0xff5cc6, 0x8fbde8].map((c) => new THREE.Color(c).multiplyScalar(0.55));
  const wins = [];
  items.forEach((b) => {
    for (let k = 0; k < 3; k++) if (rand() < 0.7) {
      wins.push({ x: b.x + (rand() - 0.5) * (b.w - 0.6), y: 1 + rand() * (b.h - 1.6), z: b.z + b.w / 2 + 0.02 });
    }
  });
  const winMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.5, 0.04), new THREE.MeshBasicMaterial({ color: 0xffffff }), wins.length);
  dummy.scale.set(1, 1, 1);
  wins.forEach((w, i) => {
    dummy.position.set(w.x, w.y, w.z);
    dummy.updateMatrix();
    winMesh.setMatrixAt(i, dummy.matrix);
    winMesh.setColorAt(i, winColors[i % winColors.length]);
  });
  scene.add(winMesh);
}

/* ----------------------------------------------------------
   Piezas reutilizables
   ---------------------------------------------------------- */
function g3Palm(THREE, K, h) {
  const g = new THREE.Group();
  const trunk = K.mat(0x5b4636);
  const segs = 5;
  let y = 0;
  let x = 0;
  for (let i = 0; i < segs; i++) {
    const s = K.cyl(0.12 - i * 0.012, 0.16 - i * 0.012, h / segs + 0.05, 6, trunk, x, y + h / segs / 2, 0);
    s.rotation.z = -0.05 * i;
    g.add(s);
    y += h / segs;
    x += 0.07 * i;
  }
  const crown = new THREE.Group();
  crown.position.set(x, y, 0);
  const leaf = K.mat(0x2f7a4a);
  for (let i = 0; i < 7; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / 7) * Math.PI * 2;
    pivot.rotation.z = -0.5;
    pivot.add(K.box(1.8, 0.05, 0.4, leaf, 0.9, 0, 0));
    crown.add(pivot);
  }
  g.add(crown);
  g.userData.crown = crown;
  return g;
}

function g3Car(THREE, K, color) {
  const car = new THREE.Group();
  car.add(K.box(2.4, 0.5, 1.15, color, 0, 0.55, 0));
  car.add(K.box(1.25, 0.45, 1.0, 0x1b1530, -0.15, 1.02, 0));
  car.add(K.box(1.3, 0.05, 1.05, color, -0.15, 1.27, 0));
  const wheels = [];
  [[0.78, 0.55], [0.78, -0.55], [-0.78, 0.55], [-0.78, -0.55]].forEach(([x, z]) => {
    const w = K.cyl(0.3, 0.3, 0.24, 10, 0x0b0813, x, 0.3, z);
    w.rotation.x = Math.PI / 2;
    car.add(w);
    wheels.push(w);
  });
  [0.36, -0.36].forEach((z) => {
    car.add(K.box(0.04, 0.14, 0.24, K.glow(0xfff1c8), 1.21, 0.62, z));
    car.add(K.box(0.04, 0.12, 0.22, K.glow(0xff3b5c), -1.21, 0.62, z));
  });
  const sh = K.shadow(1);
  sh.scale.set(1.4, 0.75, 1);
  car.add(sh);
  return { car, wheels };
}

/* ----------------------------------------------------------
   Modelos. Cada uno devuelve { group, update(t, time) }:
   t    = progreso del paso (0 al llegar, 1 cuando el texto está centrado)
   time = segundos desde que se cargó (para movimientos en bucle)
   ---------------------------------------------------------- */

/** Entrada: un trozo de Los Santos con palmeras y el cartel de neón. */
function g3ModelCiudad(THREE, K) {
  const C = GUIDE_COLORS;
  const g = new THREE.Group();
  const rand = g3Seeded(3);
  const tones = [0x241c3a, 0x2c2347, 0x1f1833, 0x332a52];
  const winMats = [K.glow(0x8a6a22), K.glow(0x9c3a7c), K.glow(0x4f6d92)];
  const spots = [[-6.2, -5, 2.4, 6], [-3.4, -4, 2.2, 8.5], [-0.4, -6, 3, 11], [2.7, -4.5, 2.4, 7],
    [5.5, -5.5, 2.6, 9.5], [-8.8, -7, 2.5, 5], [8.4, -7, 2.8, 6.5], [1.2, -9.5, 3.2, 14]];
  const buildings = spots.map(([x, z, w, h], i) => {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.add(K.box(w, h, w * 0.9, tones[i % tones.length], 0, h / 2, 0));
    for (let r = 1; r < h - 0.6; r += 1.1) {
      for (let c = -w / 2 + 0.45; c < w / 2 - 0.3; c += 0.6) {
        if (rand() < 0.28) b.add(K.box(0.28, 0.38, 0.04, winMats[(rand() * 3) | 0], c, r, w * 0.45 + 0.02));
      }
    }
    g.add(b);
    return b;
  });

  // Cartel de neón en lo alto del edificio central
  const neon = K.canvasTex(1024, 320, (ctx, w, h) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    K.fit(ctx, "DIXEL RP", 800, 220, w - 60);
    ctx.shadowColor = "#ff5cc6";
    ctx.shadowBlur = 40;
    ctx.fillStyle = "#ff8fd9";
    ctx.fillText("DIXEL RP", w / 2, h / 2);
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#ffe6f6";
    ctx.fillText("DIXEL RP", w / 2, h / 2);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.3), new THREE.MeshBasicMaterial({ map: neon.tex, transparent: true, depthWrite: false }));
  sign.position.set(0, 11.9, 1.4);
  buildings[2].add(sign);
  buildings[2].add(K.box(0.08, 0.9, 0.08, 0x2f2843, -1.4, 11.3, 1.38), K.box(0.08, 0.9, 0.08, 0x2f2843, 1.4, 11.3, 1.38));
  neon.draw(1);

  const palms = [[-4.6, 0.4, 4.3], [4.3, -0.2, 3.6], [7.6, 0.5, 4.7], [-8.2, 0.2, 3.8]].map(([x, z, h]) => {
    const pl = g3Palm(THREE, K, h);
    pl.position.set(x, 0, z);
    g.add(pl);
    return pl;
  });
  const { car } = g3Car(THREE, K, C.blue);
  car.position.set(-2.5, 0, 3.7);
  car.rotation.y = Math.PI;
  g.add(car);

  return {
    group: g,
    update(t, time) {
      // Los edificios "crecen" al cargar la página
      buildings.forEach((b, i) => { b.scale.y = Math.max(0.001, g3EaseOut(g3Clamp((time - 0.2 - i * 0.09) / 1.3))); });
      palms.forEach((pl, i) => { pl.userData.crown.rotation.z = Math.sin(time * 0.9 + i) * 0.06; });
    }
  };
}

/** Paso: consigue el juego. Una caja que se gira y saca el disco. */
function g3ModelJuego(THREE, K) {
  const C = GUIDE_COLORS;
  const g = new THREE.Group();
  g.add(K.shadow(1.7));
  const float = new THREE.Group();
  g.add(float);

  // Portada genérica: atardecer, palmeras y ciudad (sin logos oficiales)
  const cover = K.canvasTex(512, 680, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#160d2e");
    sky.addColorStop(0.55, "#7a2a7a");
    sky.addColorStop(1, "#ff8a5c");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // Sol a franjas
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, 450, 140, 0, Math.PI * 2);
    ctx.clip();
    const sun = ctx.createLinearGradient(0, 310, 0, 590);
    sun.addColorStop(0, "#ffd86b");
    sun.addColorStop(1, "#ff5cc6");
    ctx.fillStyle = sun;
    ctx.fillRect(0, 300, w, 300);
    ctx.fillStyle = "#7a2a7a";
    for (let y = 470; y < 600; y += 26) ctx.fillRect(0, y, w, 6 + (y - 470) / 12);
    ctx.restore();
    // Ciudad y palmeras en silueta
    ctx.fillStyle = "#0b0813";
    [[20, 520, 60, 160], [80, 560, 50, 120], [300, 500, 70, 180], [370, 540, 60, 140], [430, 470, 70, 210]].forEach(([x, y, bw, bh]) => ctx.fillRect(x, y, bw, bh));
    ctx.fillRect(0, 600, w, 80);
    [[150, 600], [400, 610]].forEach(([x, y]) => {
      ctx.fillRect(x - 5, y - 170, 10, 170);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.translate(x, y - 170);
        ctx.rotate((i / 6) * Math.PI * 2);
        ctx.beginPath();
        ctx.ellipse(36, 0, 40, 9, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });
    // Título
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    K.fit(ctx, "SAN ANDREAS", 800, 76, w - 60);
    ctx.fillText("SAN ANDREAS", w / 2, 110);
    ctx.fillStyle = "#ff5cc6";
    ctx.fillRect(w / 2 - 110, 140, 220, 44);
    ctx.fillStyle = "#0b0813";
    ctx.font = K.font(800, 28);
    ctx.fillText("PC · SA-MP", w / 2, 172);
  });

  const caseG = new THREE.Group();
  float.add(caseG);
  caseG.add(K.box(2.3, 3.0, 0.32, 0x15111f));
  caseG.add(K.box(0.06, 3.0, 0.34, C.pink, -1.16, 0, 0));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.9), new THREE.MeshStandardMaterial({ map: cover.tex, roughness: 0.45 }));
  front.position.z = 0.165;
  caseG.add(front);
  cover.draw(1);

  const discPivot = new THREE.Group();
  float.add(discPivot);
  const disc = new THREE.Group();
  disc.rotation.x = Math.PI / 2;   // de cara a la cámara
  discPivot.add(disc);
  disc.add(K.cyl(1.05, 1.05, 0.035, 48, K.mat(0xdcd6ee, { metalness: 0.85, roughness: 0.2, flatShading: false })));
  disc.add(K.cyl(0.5, 0.5, 0.04, 32, C.pink));
  disc.add(K.cyl(0.16, 0.16, 0.045, 20, 0x0b0813));
  disc.add(K.box(0.7, 0.042, 0.06, C.gold, 0, 0, 0.28));

  return {
    group: g,
    update(t, time) {
      const e = g3Smooth(0, 1, t);
      float.position.set(-e * 0.9, 2.1 + Math.sin(time * 1.4) * 0.08, 0);
      caseG.rotation.y = -0.75 + e * 0.5;
      discPivot.position.set(e * 1.95, e * 0.25, -0.02 + g3Smooth(0.5, 1, t) * 0.3);
      discPivot.rotation.y = -0.75 + e * 0.95;
      disc.rotation.y = time * 2.2 + t * 6;
    }
  };
}

/** Paso: instala SA-MP. Un PC cuya pantalla se enciende y muestra la instalación. */
function g3ModelPC(THREE, K) {
  const C = GUIDE_COLORS;
  const g = new THREE.Group();
  g.add(K.shadow(2.7));
  const desk = K.mat(0x3a2f52);
  g.add(K.box(4.6, 0.14, 1.9, desk, 0, 1.5, 0));
  [[-2.1, -0.8], [2.1, -0.8], [-2.1, 0.8], [2.1, 0.8]].forEach(([x, z]) => g.add(K.box(0.12, 1.5, 0.12, 0x241d36, x, 0.75, z)));

  const screen = K.canvasTex(640, 380, (ctx, w, h, t) => {
    const on = g3Clamp(t / 0.15);
    ctx.fillStyle = "#06040b";
    ctx.fillRect(0, 0, w, h);
    if (on <= 0) return;
    ctx.globalAlpha = on;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#2c1d5e");
    bg.addColorStop(1, "#110d1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Ventana del instalador
    g3RoundRect(ctx, 80, 60, 480, 260, 12);
    ctx.fillStyle = "#1a1529";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#ff5cc6";
    ctx.fillRect(80, 60, 480, 46);
    ctx.restore();
    ctx.fillStyle = "#0b0813";
    ctx.font = K.font(800, 24);
    ctx.textAlign = "left";
    ctx.fillText("SA-MP · Instalador", 104, 92);
    const prog = g3Clamp((t - 0.15) / 0.7);
    const done = prog >= 1;
    ctx.fillStyle = "#ece8f5";
    ctx.font = K.font(700, 30);
    ctx.fillText(done ? "Instalado" : "Instalando…", 112, 170);
    ctx.fillStyle = "#2f2843";
    ctx.fillRect(112, 200, 416, 22);
    ctx.fillStyle = done ? "#5fb552" : "#ff5cc6";
    ctx.fillRect(112, 200, 416 * prog, 22);
    ctx.fillStyle = "#a8a1bd";
    ctx.font = K.font(700, 24);
    ctx.fillText(Math.round(prog * 100) + " %", 112, 266);
    if (done) {
      ctx.fillStyle = "#5fb552";
      ctx.textAlign = "right";
      ctx.fillText("✓ Listo para jugar", 528, 266);
    }
    ctx.globalAlpha = 1;
  });

  const mon = new THREE.Group();
  mon.position.set(-0.45, 1.57, -0.35);
  g.add(mon);
  mon.add(K.box(0.6, 0.06, 0.45, 0x0b0813, 0, 0.03, 0));
  mon.add(K.box(0.14, 0.7, 0.1, 0x0b0813, 0, 0.4, -0.05));
  mon.add(K.box(2.75, 1.66, 0.1, 0x0b0813, 0, 1.45, 0));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 1.52), new THREE.MeshBasicMaterial({ map: screen.tex }));
  scr.position.set(0, 1.45, 0.055);
  mon.add(scr);

  // Teclado, ratón y torre con tira de luz rosa
  g.add(K.box(1.7, 0.06, 0.5, 0x241d36, -0.5, 1.6, 0.5));
  g.add(K.box(1.55, 0.02, 0.38, 0x4b4266, -0.5, 1.64, 0.5));
  g.add(K.box(0.22, 0.06, 0.32, 0x241d36, 0.7, 1.6, 0.55));
  const tower = new THREE.Group();
  tower.position.set(1.75, 1.57, -0.15);
  g.add(tower);
  tower.add(K.box(0.75, 1.65, 1.5, 0x1f1830, 0, 0.825, 0));
  const led = K.box(0.05, 1.35, 0.05, K.mat(C.pink, { emissive: C.pink, emissiveIntensity: 0 }), -0.25, 0.825, 0.76);
  tower.add(led);
  led.material = led.material.clone();

  return {
    group: g,
    update(t, time) {
      screen.draw(t);
      led.material.emissiveIntensity = g3Clamp(t / 0.15) * (0.8 + Math.sin(time * 3) * 0.2);
      g.rotation.y = -0.35 + g3Smooth(0, 1, t) * 0.25;
    }
  };
}

/** Paso: añade el servidor. Un coche llega hasta un cartel que se enciende con la IP. */
function g3ModelServidor(THREE, K) {
  const C = GUIDE_COLORS;
  const g = new THREE.Group();
  const srv = (typeof DATA !== "undefined" && DATA.site.server) || { host: "S1.DIXEL-RP.COM", port: 7777 };

  const board = new THREE.Group();
  board.position.set(1.3, 0, -0.6);
  g.add(board);
  board.add(K.shadow(2.5));
  [-1.7, 1.7].forEach((x) => board.add(K.cyl(0.09, 0.09, 2.4, 6, 0x2f2843, x, 1.2, 0)));
  board.add(K.box(4.8, 2.5, 0.16, 0x0b0813, 0, 3.4, 0));
  const face = K.canvasTex(1024, 512, (ctx, w, h, on) => {
    ctx.fillStyle = "#0b0813";
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.18 + 0.82 * on;
    ctx.strokeStyle = "#ff5cc6";
    ctx.lineWidth = 12;
    ctx.shadowColor = "#ff5cc6";
    ctx.shadowBlur = 30 * on;
    ctx.strokeRect(30, 30, w - 60, h - 60);
    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.fillStyle = "#a8a1bd";
    ctx.font = K.font(700, 44);
    ctx.fillText("IP DEL SERVIDOR", w / 2, 150);
    K.fit(ctx, srv.host, 800, 112, w - 150);
    ctx.fillStyle = "#ece8f5";
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 16 * on;
    ctx.fillText(srv.host, w / 2, 290);
    ctx.fillStyle = "#ff5cc6";
    ctx.shadowColor = "#ff5cc6";
    ctx.font = K.font(800, 84);
    ctx.fillText(":" + srv.port, w / 2, 410);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), new THREE.MeshBasicMaterial({ map: face.tex }));
  plane.position.set(0, 3.4, 0.085);
  board.add(plane);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x2f2843 });
  [-1.5, 0, 1.5].forEach((x) => {
    board.add(K.box(0.05, 0.3, 0.05, 0x2f2843, x, 4.8, 0.2));
    board.add(K.mesh(new THREE.BoxGeometry(0.4, 0.14, 0.2), lampMat, x, 4.92, 0.3));
  });
  const off = new THREE.Color(0x2f2843);
  const on = new THREE.Color(0xffd98a);

  const { car, wheels } = g3Car(THREE, K, C.pink);
  car.position.set(-9, 0, 3.2);
  g.add(car);

  return {
    group: g,
    view: { z: 14.5, y: 4.4, lookY: 2.7 },   // más lejos: el cartel es grande y el coche pasa cerca
    update(t, time) {
      const drive = g3EaseOut(g3Smooth(0, 0.75, t));
      car.position.x = -9 + 8.1 * drive;
      car.position.y = drive > 0 && drive < 1 ? Math.abs(Math.sin(time * 18)) * 0.025 : 0;
      wheels.forEach((w) => { w.rotation.y = -(car.position.x + 9) / 0.3; });
      const light = g3Smooth(0.55, 0.85, t);
      face.draw(light);
      lampMat.color.lerpColors(off, on, light);
    }
  };
}

/** Paso: crea tu cuenta. Un personaje aparece, se da la vuelta y saluda; su carnet se rellena. */
function g3ModelCuenta(THREE, K) {
  const C = GUIDE_COLORS;
  const g = new THREE.Group();
  const name = GUIDE_3D.exampleName;

  // Personaje low poly
  const who = new THREE.Group();
  who.position.x = -1.2;
  g.add(who);
  g.add(K.shadow(0.9, -1.2, 0));
  const jeans = 0x2b3a67;
  [-0.2, 0.2].forEach((x) => {
    who.add(K.box(0.34, 1.0, 0.36, jeans, x, 0.6, 0));
    who.add(K.box(0.36, 0.14, 0.48, 0x0b0813, x, 0.07, 0.05));
  });
  who.add(K.box(0.92, 1.0, 0.52, C.pink, 0, 1.6, 0));
  who.add(K.box(0.94, 0.12, 0.54, 0x0b0813, 0, 1.12, 0));
  const head = new THREE.Group();
  head.position.y = 2.45;
  who.add(head);
  head.add(K.box(0.56, 0.6, 0.56, C.skin));
  head.add(K.box(0.62, 0.2, 0.62, 0x1b1410, 0, 0.3, 0));
  head.add(K.box(0.62, 0.42, 0.14, 0x1b1410, 0, 0.1, -0.26));
  [-0.12, 0.12].forEach((x) => head.add(K.box(0.07, 0.09, 0.02, 0x0b0813, x, 0.02, 0.285)));
  const arms = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.6, 2.0, 0);
    pivot.add(K.box(0.26, 0.36, 0.3, C.pink, 0, -0.15, 0));
    pivot.add(K.box(0.22, 0.62, 0.24, C.skin, 0, -0.62, 0));
    who.add(pivot);
    return pivot;
  });

  // Carnet que se rellena
  const card = K.canvasTex(640, 400, (ctx, w, h, typed) => {
    g3RoundRect(ctx, 0, 0, w, h, 28);
    ctx.fillStyle = "#ece8f5";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#ff5cc6";
    ctx.fillRect(0, 0, w, 78);
    ctx.restore();
    ctx.textAlign = "left";
    ctx.fillStyle = "#0b0813";
    ctx.font = K.font(800, 32);
    ctx.fillText("DIXEL RP · DOCUMENTO", 32, 52);
    g3RoundRect(ctx, 32, 108, 170, 212, 14);
    ctx.fillStyle = "#2c1d5e";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#c68a62";
    ctx.beginPath();
    ctx.arc(117, 185, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff5cc6";
    g3RoundRect(ctx, 57, 240, 120, 100, 36);
    ctx.fill();
    ctx.restore();
    const label = (txt, x, y) => { ctx.fillStyle = "#6b6385"; ctx.font = K.font(700, 22); ctx.fillText(txt, x, y); };
    label("NOMBRE", 232, 136);
    const shown = name.slice(0, Math.round(name.length * typed));
    ctx.fillStyle = "#110d1c";
    K.fit(ctx, name + "|", 800, 40, w - 260);
    ctx.fillText(shown + (typed < 1 ? "|" : ""), 232, 182);
    label("NIVEL", 232, 236);
    label("CUENTA", 380, 236);
    ctx.fillStyle = "#110d1c";
    ctx.font = K.font(800, 34);
    ctx.fillText("1", 232, 276);
    ctx.fillStyle = typed >= 1 ? "#3d8a33" : "#a8a1bd";
    ctx.fillText(typed >= 1 ? "Creada" : "Creando…", 380, 276);
    ctx.fillStyle = "#110d1c";
    for (let i = 0, x = 232; x < w - 40; i++) {
      const bw = i % 3 === 0 ? 5 : 2;
      ctx.fillRect(x, 306, bw, 60);
      x += bw + 4 + (i % 4);
    }
  });
  const cardG = new THREE.Group();
  g.add(cardG);
  cardG.add(K.box(2.3, 1.44, 0.05, 0xd8d2e6));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 1.4), new THREE.MeshBasicMaterial({ map: card.tex, transparent: true }));
  face.position.z = 0.03;
  cardG.add(face);

  return {
    group: g,
    update(t, time) {
      const rise = g3EaseOut(g3Smooth(0, 0.45, t));
      who.position.y = -3.2 * (1 - rise);
      who.rotation.y = Math.PI * (1 - g3Smooth(0.1, 0.6, t)) + 0.25;
      const wave = g3Smooth(0.7, 0.9, t);
      arms[1].rotation.z = wave * (2.6 + Math.sin(time * 7) * 0.3);
      arms[0].rotation.z = Math.sin(time * 1.5) * 0.05 - 0.05;
      head.rotation.y = Math.sin(time * 0.8) * 0.15;

      const c = g3Back(g3Smooth(0.2, 0.55, t));
      cardG.scale.setScalar(Math.max(0.001, c));
      cardG.position.set(1.05, 2.4 + Math.sin(time * 1.3) * 0.08, 0.2);
      cardG.rotation.y = -0.35 + Math.sin(time * 0.7) * 0.06;
      card.draw(g3Clamp((t - 0.35) / 0.55));
    }
  };
}

/** Paso: entra al Discord. Un móvil con el chat y burbujas que van apareciendo. */
function g3ModelDiscord(THREE, K) {
  const C = GUIDE_COLORS;
  const g = new THREE.Group();
  g.add(K.shadow(1.6, -0.3, 0));
  const msgs = [
    { n: "Staff Dixel", c: "#ff5cc6", m: "¡Bienvenido a Dixel RP!" },
    { n: "Tú", c: "#8fbde8", m: "Hola, acabo de llegar" },
    { n: "Staff Dixel", c: "#ff5cc6", m: "Pon tu nombre IC como apodo en el servidor." },
    { n: "Tú", c: "#8fbde8", m: "¡Hecho! Nos vemos en la ciudad" }
  ];

  const screen = K.canvasTex(420, 840, (ctx, w, h, t) => {
    ctx.fillStyle = "#16131f";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#0b0813";
    ctx.fillRect(0, 0, w, 96);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ece8f5";
    ctx.font = K.font(800, 30);
    ctx.fillText("# bienvenida", 28, 62);
    const shown = Math.min(msgs.length, Math.floor(t * (msgs.length + 0.6)));
    let y = 136;
    for (let i = 0; i < shown; i++) {
      const msg = msgs[i];
      ctx.fillStyle = msg.c;
      ctx.beginPath();
      ctx.arc(50, y + 22, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = K.font(800, 22);
      ctx.fillText(msg.n, 86, y + 14);
      ctx.fillStyle = "#ece8f5";
      ctx.font = K.font(500, 23);
      // Ajuste de línea sencillo
      const words = msg.m.split(" ");
      let line = "";
      let ly = y + 46;
      words.forEach((word) => {
        const test = line ? line + " " + word : word;
        if (ctx.measureText(test).width > w - 110 && line) { ctx.fillText(line, 86, ly); line = word; ly += 30; }
        else line = test;
      });
      ctx.fillText(line, 86, ly);
      y = ly + 44;
    }
    g3RoundRect(ctx, 20, h - 86, w - 40, 60, 14);
    ctx.fillStyle = "#241d36";
    ctx.fill();
    ctx.fillStyle = "#6b6385";
    ctx.font = K.font(500, 22);
    ctx.fillText("Escribe un mensaje…", 42, h - 48);
  });

  const phone = new THREE.Group();
  g.add(phone);
  phone.add(K.box(1.62, 3.15, 0.16, 0x0b0813));
  phone.add(K.box(1.66, 3.19, 0.12, C.purple));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 2.88), new THREE.MeshBasicMaterial({ map: screen.tex }));
  scr.position.z = 0.085;
  phone.add(scr);

  // Burbujas 3D con los tres puntitos de "escribiendo"
  const dotMat = K.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.5 });
  const bubbles = [[C.blurple, 1.5, 0.75, 3.55], [C.pink, 1.3, 1.45, 2.6], [C.mid, 1.4, 0.85, 1.65]].map(([color, bw, x, y]) => {
    const b = new THREE.Group();
    b.position.set(x, y, 0.4);
    b.add(K.box(bw, 0.62, 0.18, color));
    const tail = K.box(0.26, 0.26, 0.18, color, -bw / 2 + 0.28, -0.3, 0);
    tail.rotation.z = Math.PI / 4;
    b.add(tail);
    const dots = [-0.28, 0, 0.28].map((dx) => {
      const d = K.mesh(new THREE.SphereGeometry(0.075, 8, 6), dotMat, dx, 0, 0.1);
      b.add(d);
      return d;
    });
    g.add(b);
    return { b, dots, y };
  });

  return {
    group: g,
    update(t, time) {
      const e = g3Smooth(0, 0.6, t);
      phone.position.set(-0.9, 2.2 + Math.sin(time * 1.2) * 0.07, 0);
      phone.rotation.set(0, 0.95 - 0.7 * e, -0.06);
      screen.draw(g3Clamp((t - 0.1) / 0.85));
      bubbles.forEach((bb, i) => {
        const s = g3Back(g3Smooth(0.2 + i * 0.17, 0.42 + i * 0.17, t));
        bb.b.scale.setScalar(Math.max(0.001, s));
        bb.b.position.y = bb.y + Math.sin(time * 1.6 + i * 1.3) * 0.08;
        bb.b.rotation.y = -0.25 + Math.sin(time * 0.9 + i) * 0.08;
        bb.dots.forEach((d, j) => { d.position.y = Math.max(0, Math.sin(time * 6 - j * 0.8)) * 0.09; });
      });
    }
  };
}

/** Paso: lee las normas. Un libro sobre un atril que se abre y pasa páginas. */
function g3ModelNormas(THREE, K) {
  const C = GUIDE_COLORS;
  const g = new THREE.Group();
  g.add(K.shadow(1.3));

  // Atril
  g.add(K.cyl(0.5, 0.6, 0.12, 8, 0x241d36, 0, 0.06, 0));
  g.add(K.cyl(0.1, 0.13, 1.5, 6, 0x2f2843, 0, 0.8, 0));
  const top = new THREE.Group();
  top.position.set(0, 1.62, 0);
  top.rotation.x = 0.55;   // inclinado hacia la cámara
  g.add(top);
  top.add(K.box(3.5, 0.08, 2.4, 0x241d36, 0, -0.04, 0));
  top.add(K.box(3.5, 0.18, 0.1, 0x241d36, 0, 0.05, 1.2));

  const pageTex = (title) => K.canvasTex(300, 400, (ctx, w, h) => {
    ctx.fillStyle = "#f3eef8";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ff5cc6";
    ctx.font = K.font(800, 34);
    ctx.textAlign = "left";
    ctx.fillText(title, 26, 58);
    ctx.fillStyle = "#c9c2d8";
    for (let y = 96, i = 0; y < h - 30; y += 26, i++) {
      if (i % 4 === 0) {
        ctx.fillStyle = "#ff5cc6";
        ctx.fillRect(26, y, 22, 12);
        ctx.fillStyle = "#c9c2d8";
        ctx.fillRect(56, y, w - 96 - (i * 13) % 50, 12);
      } else ctx.fillRect(26, y, w - 60 - (i * 29) % 70, 10);
    }
  });
  const leftTex = pageTex("NORMAS");
  const rightTex = pageTex("ROL");
  leftTex.draw(1);
  rightTex.draw(1);
  const paper = K.mat(0xf3eef8, { side: THREE.DoubleSide, roughness: 0.9 });
  const cover = K.mat(C.pink, { roughness: 0.55 });
  const T = 0.22;   // grosor de cada mitad

  const book = new THREE.Group();
  book.position.y = 0.01;
  top.add(book);
  // Mitad derecha (fija)
  book.add(K.box(1.55, 0.06, 2.1, cover, 0.775, 0.03, 0));
  book.add(K.box(1.45, 0.16, 1.95, paper, 0.74, 0.14, 0));
  const rightFace = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.92), new THREE.MeshStandardMaterial({ map: rightTex.tex, roughness: 0.9 }));
  rightFace.rotation.x = -Math.PI / 2;
  rightFace.position.set(0.74, T + 0.001, 0);
  book.add(rightFace);
  const spine = K.cyl(0.12, 0.12, 2.1, 8, cover, 0, 0.11, 0);
  spine.rotation.x = Math.PI / 2;
  book.add(spine);

  // Mitad izquierda: gira sobre el lomo (cerrada = encima de la derecha)
  const left = new THREE.Group();
  left.position.y = T;
  book.add(left);
  left.add(K.box(1.55, 0.06, 2.1, cover, -0.775, -T + 0.03, 0));
  left.add(K.box(1.45, 0.16, 1.95, paper, -0.74, -T + 0.14, 0));
  left.add(K.box(1.1, 0.012, 0.1, C.gold, -0.8, -T - 0.004, 0.5));
  left.add(K.box(1.1, 0.012, 0.1, C.gold, -0.8, -T - 0.004, -0.5));
  left.add(K.box(0.4, 0.012, 0.4, C.gold, -0.8, -T - 0.004, 0));
  const leftFace = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 1.92), new THREE.MeshStandardMaterial({ map: leftTex.tex, roughness: 0.9 }));
  leftFace.rotation.x = -Math.PI / 2;
  leftFace.position.set(-0.74, 0.001, 0);
  left.add(leftFace);

  // Hojas que pasan de derecha a izquierda
  const pages = [0, 1, 2].map((i) => {
    const pivot = new THREE.Group();
    pivot.position.y = T + 0.004 + i * 0.004;
    const geo = new THREE.PlaneGeometry(1.4, 1.9);
    geo.translate(0.72, 0, 0);
    const sheet = new THREE.Mesh(geo, paper);
    sheet.rotation.x = -Math.PI / 2;
    pivot.add(sheet);
    book.add(pivot);
    return pivot;
  });

  return {
    group: g,
    update(t, time) {
      left.rotation.z = -Math.PI * (1 - g3EaseOut(g3Smooth(0, 0.45, t)));
      pages.forEach((pg, i) => {
        const f = g3Smooth(0.45 + i * 0.13, 0.68 + i * 0.13, t);
        pg.rotation.z = Math.PI * f * 0.985;
        pg.visible = t > 0.4;
      });
      g.rotation.y = Math.sin(time * 0.5) * 0.08;
      top.position.y = 1.62 + Math.sin(time * 1.1) * 0.03;
    }
  };
}
