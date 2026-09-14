/**
 * KantorBot mark, in 3D, as a framework-agnostic controller.
 *
 * THREE is INJECTED rather than imported, so the one file works both here (a
 * plain page with three's UMD build from a CDN and no build step) and inside the
 * portfolio's Next app (`import * as THREE from "three"` in a client component).
 * Nothing in here knows about React, Next or the DOM beyond one canvas element.
 *
 * It parses the shipped GLB itself. That is not a preference -- it is what keeps
 * the preview honest. A loader would let this page render its own idea of the
 * mark; parsing the asset means what you see is the asset. In the Next app, use
 * three's own GLTFLoader from npm instead: it is the same file either way, and
 * the parser below exists only because this page has no bundler.
 *
 *   const mark = createMark(THREE, { canvas, glbUrl, manifestUrl, paletteUrl });
 *   await mark.load();
 *   mark.set({ hover: true, colour: 0.6, highlight: 0.8 });
 *   mark.start();   // ... mark.dispose() when the component unmounts
 */

const COMPONENT = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array };
const COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TARGETS = ["ripple_cos", "ripple_sin", "inflate"];

/* ---- GLB ---------------------------------------------------------------- */

export function parseGLB(buffer) {
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error("not a GLB");
  let offset = 12, json = null, bin = null;
  while (offset < view.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    if (type === 0x4e4f534a) {
      json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset + 8, length)));
    } else if (type === 0x004e4942) {
      bin = buffer.slice(offset + 8, offset + 8 + length);
    }
    offset += 8 + length;
  }
  return { json, bin };
}

function accessor(glb, index) {
  const a = glb.json.accessors[index];
  const v = glb.json.bufferViews[a.bufferView];
  return new COMPONENT[a.componentType](glb.bin, v.byteOffset || 0, a.count * COUNT[a.type]);
}

function viewBytes(glb, index) {
  const v = glb.json.bufferViews[index];
  return new Uint8Array(glb.bin, v.byteOffset || 0, v.byteLength);
}

function dataURL(bytes, mime) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return `data:${mime};base64,${btoa(s)}`;
}

/* ---- colour ------------------------------------------------------------- */

function hexToRGB(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The same cyclic ramp the SVG samples and the mesh's texture bakes. */
export function makeRamp(stops) {
  const table = stops.map((s) => ({ p: s.position, rgb: hexToRGB(s.hex) }));
  return function ramp(position) {
    const p = ((position % 1) + 1) % 1;
    for (let i = 0; i < table.length - 1; i++) {
      const a = table[i], b = table[i + 1];
      if (p >= a.p && p <= b.p) {
        const k = b.p === a.p ? 0 : (p - a.p) / (b.p - a.p);
        return [0, 1, 2].map((c) => a.rgb[c] + (b.rgb[c] - a.rgb[c]) * k);
      }
    }
    return table[table.length - 1].rgb;
  };
}

/**
 * How strongly a crossing should read as "active".
 *
 * The brief asks for crossings to brighten when the active colour signals
 * OVERLAP there. Each crossing already knows the ramp position each of its two
 * strands carries -- `over_colour_u` / `under_colour_u`, straight out of the
 * canonical spec -- so the question is answerable exactly: shift both by the
 * current travel, look up both colours, and measure how close they are. No
 * pixel sampling, no hand-placed markers.
 */
export function crossingIntensity(ramp, crossing, travel, tolerance = 70) {
  const a = ramp(crossing.over_colour_u - travel);
  const b = ramp(crossing.under_colour_u - travel);
  const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const match = Math.max(0, 1 - d / tolerance);
  return match * match;
}

/* ---- the mark ----------------------------------------------------------- */

export function createMark(THREE, options) {
  const {
    canvas,
    glbUrl,
    manifestUrl,
    paletteUrl,
    background = null,
    maxCrossings = 16,
    // Grab-to-orbit. On a hero or a demo you want this; on a header lockup you
    // do not, because a logo that swallows drags is a logo that breaks scrolling
    // on touch. Off means the canvas is inert and the page keeps every gesture.
    interactive = true,
    // PORTFOLIO DELTA: wheel-zoom, separable from drag. The lab wants both; a
    // hero does not. Zooming re-frames the mark against a composition built
    // around one camera distance, and it hijacks the page's scroll while the
    // cursor is over the canvas. Drag is the interaction worth having.
    zoom = true,
    // PORTFOLIO DELTA: the dolly range. The lab hardcodes 2.0-12.0, which lets
    // a visitor push the mark closer than its composed framing as well as
    // further away. A hero wants an asymmetric range: the resting distance IS
    // the closest it should ever be, and zoom only ever takes it away.
    zoomMin = 2.0,
    zoomMax = 12,
    // Overrides the canonical resting attitude from the manifest. Pass
    // { lean: 0 } for a mark that sits square to the viewer -- correct when the
    // mark is a flat centrepiece rather than an object presenting itself.
    attitude: attitudeOverride = null,
  } = options;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !background });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  if (background) scene.background = new THREE.Color(background);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

  scene.add(new THREE.HemisphereLight(0xf2effa, 0x2a2a34, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(2.4, 3.4, 4.2);
  const fill = new THREE.DirectionalLight(0xcfe0c4, 0.85); fill.position.set(-3.4, -1.2, 2.0);
  const rim = new THREE.DirectionalLight(0xc9b4ee, 1.15); rim.position.set(-1.0, 2.2, -3.6);
  scene.add(key, fill, rim);

  const root = new THREE.Group();      // hover
  const spin = new THREE.Group();      // rotation
  root.add(spin); scene.add(root);

  const state = {
    hover: true, rotate: true, pulse: true, colour: 0.6, highlight: 0.9,
    ripple: 0.0, speed: 1.0,
  };
  // Face on. The lean that makes the mark present itself is a rotation of the
  // OBJECT, not of the camera, so it survives the viewer orbiting away and back.
  const view = { theta: 0, phi: 0, dist: 3.95 };
  const HOME = { ...view };
  // Overwritten from the manifest on load; this is only the fallback for a host
  // that fetches the GLB without it. See logo_spec.PRESENTATION_LEAN.
  let attitude = attitudeOverride || { lean: 0.15, yaw: 0.0 };

  let meshes = [], materials = [], ramp = null, crossings = [], texture = null;
  let uniforms = null, running = false, raf = 0, clock = 0, last = 0;

  /* --- highlight ---------------------------------------------------------
     Injected into the standard material rather than replacing it, so the mark
     keeps its real PBR shading and the highlight is additive emission. The
     crossing positions are object-space constants; only their intensities
     change per frame. */
  function attachHighlight(material) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uCrossingPos = uniforms.uCrossingPos;
      shader.uniforms.uCrossingAmp = uniforms.uCrossingAmp;
      shader.uniforms.uCrossingCount = uniforms.uCrossingCount;
      shader.uniforms.uCrossingRadius = uniforms.uCrossingRadius;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vKbLocal;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n  vKbLocal = transformed;`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>
varying vec3 vKbLocal;
uniform vec3 uCrossingPos[${maxCrossings}];
uniform float uCrossingAmp[${maxCrossings}];
uniform int uCrossingCount;
uniform float uCrossingRadius;`)
        .replace("#include <dithering_fragment>", `#include <dithering_fragment>
  float kbGlow = 0.0;
  for (int i = 0; i < ${maxCrossings}; i++) {
    if (i >= uCrossingCount) break;
    float d = distance(vKbLocal, uCrossingPos[i]);
    kbGlow += uCrossingAmp[i] * (1.0 - smoothstep(0.0, uCrossingRadius, d));
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), clamp(kbGlow, 0.0, 0.92));`);
    };
    material.needsUpdate = true;
  }

  async function load() {
    const [glbBuf, manifest, palette] = await Promise.all([
      fetch(glbUrl).then((r) => r.arrayBuffer()),
      fetch(manifestUrl).then((r) => r.json()),
      fetch(paletteUrl).then((r) => r.json()),
    ]);
    const glb = parseGLB(glbBuf);
    ramp = makeRamp(palette.ramp);
    crossings = manifest.crossings;
    if (manifest.presentation && !attitudeOverride) attitude = manifest.presentation;

    const scale = 1 / 500;                       // logo_spec.SCENE_SCALE
    const centre = [500, 500];
    uniforms = {
      uCrossingPos: { value: crossings.slice(0, maxCrossings).map((c) =>
        new THREE.Vector3((c.x - centre[0]) * scale, (centre[1] - c.y) * scale, 0)) },
      uCrossingAmp: { value: new Array(maxCrossings).fill(0) },
      uCrossingCount: { value: Math.min(crossings.length, maxCrossings) },
      uCrossingRadius: { value: 0.11 },
    };
    while (uniforms.uCrossingPos.value.length < maxCrossings) {
      uniforms.uCrossingPos.value.push(new THREE.Vector3());
    }

    const image = glb.json.images[0];
    texture = new THREE.TextureLoader().load(dataURL(viewBytes(glb, image.bufferView), image.mimeType));
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;

    glb.json.meshes.forEach((m) => {
      const prim = m.primitives[0];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(accessor(glb, prim.attributes.POSITION), 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(accessor(glb, prim.attributes.NORMAL), 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(accessor(glb, prim.attributes.TEXCOORD_0), 2));
      geo.setIndex(new THREE.BufferAttribute(accessor(glb, prim.indices), 1));
      geo.morphTargetsRelative = true;
      geo.morphAttributes.position = prim.targets.map((t) =>
        new THREE.BufferAttribute(accessor(glb, t.POSITION), 3));
      geo.morphAttributes.normal = prim.targets.map((t) =>
        new THREE.BufferAttribute(accessor(glb, t.NORMAL), 3));
      const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.42, metalness: 0.0 });
      attachHighlight(material);
      materials.push(material);
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = m.name;
      mesh.morphTargetInfluences = TARGETS.map(() => 0);
      spin.add(mesh);
      meshes.push(mesh);
    });
    place();
    resize();
    frame(performance.now(), true);
    return { strands: meshes.map((m) => m.name), crossings: crossings.length };
  }

  function place() {
    const phi = Math.max(-1.35, Math.min(1.35, view.phi));
    camera.position.set(
      view.dist * Math.cos(phi) * Math.sin(view.theta),
      view.dist * Math.sin(phi),
      view.dist * Math.cos(phi) * Math.cos(view.theta));
    camera.lookAt(0, 0, 0);
  }

  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame(now, once) {
    const dt = Math.min(0.05, (now - last) / 1000) * state.speed;
    last = now;
    if (!once) clock += dt;

    // `pulse` is a fullness in 0..1, the same number the lab calls Fullness.
    // `true` keeps the old subtle default so existing callers do not change.
    const fullness = typeof state.pulse === "number" ? state.pulse : (state.pulse ? 0.22 : 0);
    const breath = 0.5 - 0.5 * Math.cos((2 * Math.PI * clock) / 3.2);
    const phase = (2 * Math.PI * clock) / 4.0;
    const w0 = state.ripple * Math.cos(phase);
    const w1 = -state.ripple * Math.sin(phase);
    const w2 = fullness * breath;
    meshes.forEach((m) => { m.morphTargetInfluences = [w0, w1, w2]; });

    root.position.y = state.hover ? 0.052 * Math.sin((2 * Math.PI * clock) / 5.0) : 0;
    root.rotation.x = attitude.lean
      + (state.hover ? 0.07 * Math.cos((2 * Math.PI * clock) / 5.0) : 0);
    spin.rotation.y = attitude.yaw
      + (state.rotate ? (2 * Math.PI * clock) / 26.0 : 0);

    const travel = state.colour * clock * 0.16;
    if (texture) texture.offset.x = -travel;
    if (uniforms) {
      for (let i = 0; i < uniforms.uCrossingCount.value; i++) {
        uniforms.uCrossingAmp.value[i] =
          crossingIntensity(ramp, crossings[i], travel) * state.highlight;
      }
    }

    renderer.render(scene, camera);
    if (running && !once) raf = requestAnimationFrame(frame);
  }

  /* --- orbit, mouse and touch -------------------------------------------- */
  let drag = null;
  const onDown = (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); };
  const onMove = (e) => {
    if (!drag) return;
    view.theta -= (e.clientX - drag.x) * 0.0072;
    view.phi += (e.clientY - drag.y) * 0.006;
    drag = { x: e.clientX, y: e.clientY };
    place();
  };
  const onUp = () => { drag = null; };
  const onWheel = (e) => {
    e.preventDefault();
    view.dist = Math.max(zoomMin, Math.min(zoomMax, view.dist * (1 + e.deltaY * 0.0011)));
    place();
  };
  if (interactive) {
    // Without this a touch-drag scrolls the page instead of turning the mark,
    // and pointermove never fires because the browser took the gesture.
    canvas.style.touchAction = "none";
    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    if (zoom) canvas.addEventListener("wheel", onWheel, { passive: false });
  }
  window.addEventListener("resize", resize);

  return {
    load,
    start() { if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    set(next) { Object.assign(state, next); if (!running) frame(performance.now(), true); },
    get state() { return { ...state }; },
    resetView() { Object.assign(view, HOME); place(); if (!running) frame(performance.now(), true); },

    /* ── PORTFOLIO DELTA — upstream this back into the lab ────────────────
       The lab's own controls never needed to *read* the camera, so `view` is
       closed over and `resetView()` is a snap. /bot/soon needs more:

         1. It asks for the approved presentation distance (3.10) rather than
            the module default of 3.95, and there is no setter for it.
         2. Releasing the mark must leave it where you put it and then EASE it
            home after a pause. `resetView()` teleports, which is the one
            thing the landing-page brief rules out.

       Three accessors, no behaviour change unless a caller uses them, so the
       lab's own preview page is unaffected.
       ──────────────────────────────────────────────────────────────────── */
    get view() { return { ...view }; },
    get home() { return { ...HOME }; },
    setView(next) { Object.assign(view, next); place(); if (!running) frame(performance.now(), true); },
    resize,
    dispose() {
      this.stop();
      if (interactive) {
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("pointerup", onUp);
        canvas.removeEventListener("pointercancel", onUp);
        if (zoom) canvas.removeEventListener("wheel", onWheel);
      }
      window.removeEventListener("resize", resize);
      meshes.forEach((m) => m.geometry.dispose());
      materials.forEach((m) => m.dispose());
      if (texture) texture.dispose();
      renderer.dispose();
    },
  };
}
