// Everything around the level: colour themes, platform/ball materials
// (procedural shaders), the sky (also used as image-based lighting),
// a sea of clouds below and floating low-poly islands.

import * as THREE from 'three';
import { Rng } from './rng.js';

export const THEMES = [
  {
    name: 'Aube', skyTop: '#5f86c9', skyHorizon: '#ffcfae', skyBottom: '#f3b9a0', sun: '#fff1dc', sunElev: 14, sunAzim: 120, clouds: 0.55,
    fog: '#f6cdb4', top: '#f6f1e8', side: '#c8705f', accent: '#3fa7a8', crumble: '#e2a35f', bounce: '#7ed492', hazard: '#e2434b', bumper: '#ffb347',
    ball: '#ffb703', ball2: '#e85d04', grass: '#8fb27a', rock: '#a0806c', glow: 0,
  },
  {
    name: 'Midi', skyTop: '#2c79d6', skyHorizon: '#d2ebff', skyBottom: '#9cc7ee', sun: '#ffffff', sunElev: 55, sunAzim: 150, clouds: 0.45,
    fog: '#d2ebff', top: '#ffffff', side: '#5a88d6', accent: '#ff7f50', crumble: '#f2c14e', bounce: '#5ad17a', hazard: '#e63946', bumper: '#ff6fb5',
    ball: '#e63946', ball2: '#ffd166', grass: '#7cc46a', rock: '#8c8a83', glow: 0,
  },
  {
    name: 'Crépuscule', skyTop: '#2a1f55', skyHorizon: '#ff8d5c', skyBottom: '#7a3f6e', sun: '#ffb37a', sunElev: 5, sunAzim: 250, clouds: 0.6,
    fog: '#c4627a', top: '#f3e6ff', side: '#6b47b8', accent: '#ffbe0b', crumble: '#ff9f68', bounce: '#5ef2b5', hazard: '#ff3d6e', bumper: '#ffd23f',
    ball: '#00f5d4', ball2: '#3a0ca3', grass: '#b383d9', rock: '#5e4a7a', glow: 0,
  },
  {
    name: 'Néon', skyTop: '#03040c', skyHorizon: '#1d1446', skyBottom: '#090a1a', sun: '#a78bfa', sunElev: 20, sunAzim: 200, clouds: 0.0, stars: 1,
    fog: '#120d2e', top: '#1d1f33', side: '#121424', accent: '#f72585', crumble: '#ff9e00', bounce: '#06d6a0', hazard: '#ff2e63', bumper: '#ffd60a',
    ball: '#4cc9f0', ball2: '#7209b7', grass: '#3a2d7a', rock: '#1b1838', glow: 1, glowColor: '#4cc9f0',
  },
  {
    name: 'Menthe', skyTop: '#5fb8aa', skyHorizon: '#eafff8', skyBottom: '#bfe8de', sun: '#fffbe8', sunElev: 40, sunAzim: 90, clouds: 0.5,
    fog: '#dff7ef', top: '#fdfdf5', side: '#2a9d8f', accent: '#e76f51', crumble: '#f4a261', bounce: '#8ac926', hazard: '#d62828', bumper: '#ffb4a2',
    ball: '#264653', ball2: '#e9c46a', grass: '#90d39b', rock: '#7a9e94', glow: 0,
  },
  {
    name: 'Bonbon', skyTop: '#ff8fab', skyHorizon: '#fff1f4', skyBottom: '#ffc4d6', sun: '#fffaf0', sunElev: 35, sunAzim: 200, clouds: 0.65,
    fog: '#ffe3ea', top: '#fff7fa', side: '#ff5d8f', accent: '#3a86ff', crumble: '#ffbe0b', bounce: '#06d6a0', hazard: '#ef233c', bumper: '#8338ec',
    ball: '#8338ec', ball2: '#ffbe0b', grass: '#ffafcc', rock: '#cdb4db', glow: 0,
  },
];

export function themeForLevel(level) {
  return THEMES[(level - 1) % THEMES.length];
}

// ---------------------------------------------------------------------------
// Materials
function platformMaterial(top, side, { glow = 0, glowColor = '#ffffff', stripes = false, cracks = false } = {}) {
  const uniforms = {
    uTop: { value: new THREE.Color(top) },
    uSide: { value: new THREE.Color(side) },
    uGlow: { value: glow },
    uGlowColor: { value: new THREE.Color(glowColor) },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNorm;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uTop; uniform vec3 uSide; uniform float uGlow; uniform vec3 uGlowColor;
        varying vec3 vWPos; varying vec3 vWNorm;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 nW = normalize(vWNorm);
        float topness = smoothstep(0.55, 0.9, nW.y);
        vec2 g = vWPos.xz;
        vec2 f = abs(fract(g) - 0.5);
        float line = smoothstep(0.465, 0.49, max(f.x, f.y));
        float checker = mod(floor(g.x) + floor(g.y), 2.0);
        vec3 topC = uTop * (0.95 + 0.05 * checker) * (1.0 - 0.1 * line);
        float band = smoothstep(0.45, 0.5, fract(vWPos.y * 2.5)) * 0.06;
        vec3 sideC = uSide * (0.9 - band);
        ${stripes ? 'float st = step(0.5, fract((vWPos.x + vWPos.y + vWPos.z) * 1.6)); topC = mix(uTop, vec3(0.97), st); sideC = mix(uTop * 0.8, vec3(0.9), st);' : ''}
        ${cracks ? 'float ck = smoothstep(0.92, 0.97, h21(floor(vWPos.xz * 7.0))); topC *= 1.0 - 0.35 * ck;' : ''}
        diffuseColor.rgb = mix(sideC, topC, topness) * (nW.y < -0.5 ? 0.55 : 1.0);
        float glowLine = line * topness;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += uGlowColor * uGlow * (glowLine * 1.6 + (1.0 - topness) * 0.05);`
      );
  };
  return mat;
}

function ballMaterial(a, b, glow) {
  const uniforms = { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uGlow: { value: glow } };
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uA; uniform vec3 uB; uniform float uGlow;\nvarying vec3 vObj;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 o = normalize(vObj);
        float s = sin(atan(o.z, o.x) * 2.0 + o.y * 5.0 + 1.6 * sin(o.y * 3.0 + o.x * 2.0));
        float band = smoothstep(-0.25, 0.25, s);
        diffuseColor.rgb = mix(uA, uB, band);
        float seam = 1.0 - smoothstep(0.0, 0.08, abs(s));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), seam * 0.8);`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += (uA * 0.6 + vec3(seam)) * uGlow * 0.6;`
      );
  };
  return mat;
}

export function createMaterials(theme) {
  const glow = theme.glow || 0;
  const gc = theme.glowColor || '#ffffff';
  return {
    base: platformMaterial(theme.top, theme.side, { glow, glowColor: gc }),
    checkpoint: platformMaterial(new THREE.Color(theme.top).lerp(new THREE.Color(theme.accent), 0.12), theme.side, { glow, glowColor: gc }),
    accent: platformMaterial(theme.accent, new THREE.Color(theme.accent).multiplyScalar(0.7), { glow: glow * 0.8, glowColor: theme.accent }),
    crumble: platformMaterial(theme.crumble, new THREE.Color(theme.crumble).multiplyScalar(0.65), { cracks: true, glow: glow * 0.6, glowColor: theme.crumble }),
    bounce: platformMaterial(theme.bounce, new THREE.Color(theme.bounce).multiplyScalar(0.7), { glow: Math.max(0.35, glow), glowColor: theme.bounce }),
    hazard: platformMaterial(theme.hazard, new THREE.Color(theme.hazard).multiplyScalar(0.7), { stripes: true, glow: glow * 0.6, glowColor: theme.hazard }),
    bumper: new THREE.MeshPhysicalMaterial({ color: theme.bumper, roughness: 0.25, clearcoat: 1, emissive: theme.bumper, emissiveIntensity: 0.15 + glow * 0.5 }),
    pole: new THREE.MeshStandardMaterial({ color: 0xdedede, metalness: 0.6, roughness: 0.3 }),
    ringOff: new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.4, metalness: 0.4 }),
    ringOn: new THREE.MeshStandardMaterial({ color: theme.bounce, emissive: theme.bounce, emissiveIntensity: 1.6 }),
    portalRing: new THREE.MeshStandardMaterial({ color: theme.accent, emissive: theme.accent, emissiveIntensity: 1.4, metalness: 0.3, roughness: 0.3 }),
    portalDisc: new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.accent).lerp(new THREE.Color('#ffffff'), 0.5), transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
    gem: new THREE.MeshPhysicalMaterial({ color: theme.ball2, emissive: theme.ball2, emissiveIntensity: 0.55, roughness: 0.1, clearcoat: 1, flatShading: true }),
    gemGeo: new THREE.OctahedronGeometry(0.3, 0),
    ball: ballMaterial(theme.ball, theme.ball2, glow),
  };
}

// ---------------------------------------------------------------------------
// Sky
const SKY_FRAG = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform vec3 uSunDir; uniform vec3 uSun;
uniform float uClouds; uniform float uStars; uniform float uTime;
varying vec3 vDir;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p *= 2.07; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 c = mix(uHorizon, uTop, pow(max(y, 0.0), 0.5));
  c = mix(c, uBottom, smoothstep(0.0, -0.35, y));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSun * (pow(s, 8.0) * 0.35 + pow(s, 120.0) * 1.2 + smoothstep(0.9975, 0.999, s) * 6.0);
  if (uClouds > 0.0 && y > 0.0) {
    vec2 uv = d.xz / (y + 0.12) * 1.6 + vec2(uTime * 0.01, 0.0);
    float cl = smoothstep(0.55 - uClouds * 0.25, 0.85, fbm(uv));
    vec3 cc = mix(uHorizon, vec3(1.0), 0.6) + uSun * pow(s, 4.0) * 0.4;
    c = mix(c, cc, cl * smoothstep(0.0, 0.15, y) * 0.85);
  }
  if (uStars > 0.0 && y > 0.0) {
    vec3 q = floor(d * 300.0);
    float hh = fract(sin(dot(q, vec3(12.99, 78.23, 37.71))) * 43758.55);
    c += vec3(0.85, 0.9, 1.0) * step(0.998, hh) * uStars * smoothstep(0.0, 0.3, y);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSky() {
  const uniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() },
    uClouds: { value: 0.5 }, uStars: { value: 0 }, uTime: { value: 0 },
  };
  const mk = (radius) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 48, 24),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      })
    );
    m.frustumCulled = false;
    return m;
  };
  return { dome: mk(800), envDome: mk(50), uniforms };
}

export function sunDirection(theme) {
  const el = THREE.MathUtils.degToRad(theme.sunElev);
  const az = THREE.MathUtils.degToRad(theme.sunAzim);
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
}

// ---------------------------------------------------------------------------
// Floating islands + cloud sea
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

function islandGeometry(rng, theme) {
  const g = new THREE.IcosahedronGeometry(1, 2).toNonIndexed();
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const seed = rng.f(0, 100);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise3(v.x * 1.8 + seed, v.y * 1.8, v.z * 1.8) - 0.5;
    v.multiplyScalar(1 + n * 0.5);
    if (v.y > 0.25) v.y = 0.25 + (v.y - 0.25) * 0.15; // flat-ish top
    else v.y *= 1.7; // long rocky underside
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const colors = new Float32Array(p.count * 3);
  const grass = new THREE.Color(theme.grass);
  const rock = new THREE.Color(theme.rock);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const ny = (n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3;
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    if (ny > 0.55 && y > 0.1) c.copy(grass).multiplyScalar(0.9 + rng.f(0, 0.2));
    else c.copy(rock).multiplyScalar(0.75 + 0.25 * Math.sin(y * 6) * 0.5 + rng.f(0, 0.15));
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export function createScenery(level, theme) {
  const group = new THREE.Group();
  const rng = new Rng(level.minY * 13 + 7);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  const b = level.bounds;
  const islands = [];
  const count = 34;
  for (let i = 0; i < count; i++) {
    let x, z, y, ok = false;
    for (let tries = 0; tries < 20 && !ok; tries++) {
      x = rng.f(b.min.x - 60, b.max.x + 60);
      z = rng.f(b.min.z - 60, b.max.z + 60);
      y = rng.f(b.min.y - 40, b.max.y + 6);
      ok = level.pathPoints.every((pt) => (pt.x - x) ** 2 + (pt.z - z) ** 2 > 16 * 16 || Math.abs(pt.y - y) > 18);
    }
    if (!ok) continue;
    const s = rng.f(3, 12);
    const m = new THREE.Mesh(islandGeometry(rng, theme), mat);
    m.scale.set(s * rng.f(0.8, 1.4), s * rng.f(0.6, 1), s * rng.f(0.8, 1.4));
    m.position.set(x, y, z);
    m.rotation.y = rng.f(0, 6.28);
    m.receiveShadow = true;
    group.add(m);
    islands.push({ m, y, phase: rng.f(0, 6.28), amp: rng.f(0.2, 0.7) });
  }

  // Cloud sea far below.
  const seaU = { uColor: { value: new THREE.Color(theme.skyBottom).lerp(new THREE.Color('#ffffff'), theme.glow ? 0.05 : 0.5) }, uTime: { value: 0 } };
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { ...seaU, fogColor: { value: new THREE.Color(theme.fog) }, fogNear: { value: 40 }, fogFar: { value: 260 } },
      vertexShader: 'varying vec3 vW; varying float vDist; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform vec3 uColor; uniform float uTime; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec3 vW; varying float vDist;
        float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=0.5; } return s; }
        void main(){ vec2 uv = vW.xz * 0.025 + vec2(uTime * 0.01, uTime * 0.004);
          float c = fbm(uv) * 0.7 + fbm(uv * 2.7 - uTime * 0.01) * 0.3;
          vec3 col = uColor * (0.75 + 0.45 * c);
          col = mix(col, fogColor, smoothstep(fogNear, fogFar, vDist));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      fog: false,
    })
  );
  sea.position.y = b.min.y - 45;
  group.add(sea);

  return {
    group,
    update(t, focus) {
      for (const it of islands) it.m.position.y = it.y + Math.sin(t * 0.3 + it.phase) * it.amp;
      seaU.uTime.value = t;
      sea.position.x = focus.x;
      sea.position.z = focus.z;
    },
    dispose() {
      group.traverse((o) => o.geometry?.dispose());
    },
  };
}
