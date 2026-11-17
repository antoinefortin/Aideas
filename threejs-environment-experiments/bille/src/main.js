import * as THREE from 'three';
import { Ball, collide } from './physics.js';
import { buildLevel } from './level.js';
import { THEMES, themeForLevel, createMaterials, createSky, sunDirection, createScenery } from './world.js';
import { seedForLevel } from './rng.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Particles } from './fx.js';

const query = new URLSearchParams(location.search);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Feel
const R = 0.5;
const GRAVITY = 30;
const JUMP_V = 10.8;
const MAX_SPEED = 12;
const ACC_GROUND = 34;
const ACC_AIR = 12;

// ---------------------------------------------------------------------------
// Renderer & scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1500);

const sky = createSky();
scene.add(sky.dome);
const envScene = new THREE.Scene();
envScene.add(sky.envDome);
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;

const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 90 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const ball = new Ball(R);
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 32));
ballMesh.castShadow = true;
scene.add(ballMesh);
const dust = new Particles(scene, { max: 600 });
const sparks = new Particles(scene, { max: 600, additive: true });

const input = new Input(renderer.domElement);
const sound = new Sound();

// ---------------------------------------------------------------------------
// Save data
const save = (() => {
  try {
    return JSON.parse(localStorage.getItem('bille.save')) || { unlocked: 1, best: {} };
  } catch {
    return { unlocked: 1, best: {} };
  }
})();
function persist() {
  try {
    localStorage.setItem('bille.save', JSON.stringify(save));
  } catch {}
}

// ---------------------------------------------------------------------------
// Level lifecycle
const state = {
  mode: 'title', // title | play | pause | done
  level: 1,
  seed: seedForLevel(1),
  random: false,
  time: 0,
  started: false,
  gems: 0,
  falls: 0,
  respawn: { pos: V(), heading: 0 },
  dead: 0,
  theme: THEMES[0],
};
let L = null;
let scenery = null;
let mats = null;
let clockT = 0;

const cam = { yaw: 0, pitch: 0.42, dist: 8.5, target: V() };

function loadLevel(level, seed = seedForLevel(level), random = false) {
  if (L) {
    scene.remove(L.group);
    L.dispose();
  }
  if (scenery) {
    scene.remove(scenery.group);
    scenery.dispose();
  }
  state.level = level;
  state.seed = seed;
  state.random = random;
  const theme = random ? THEMES[seed % THEMES.length] : themeForLevel(level);
  state.theme = theme;
  mats = createMaterials(theme);
  L = buildLevel({ level, seed, mats });
  scene.add(L.group);
  scenery = createScenery(L, theme);
  scene.add(scenery.group);
  ballMesh.material = mats.ball;

  // Sky, fog and light follow the theme; the sky also lights the scene.
  const u = sky.uniforms;
  u.uTop.value.set(theme.skyTop);
  u.uHorizon.value.set(theme.skyHorizon);
  u.uBottom.value.set(theme.skyBottom);
  u.uSun.value.set(theme.sun);
  u.uClouds.value = theme.clouds;
  u.uStars.value = theme.stars || 0;
  const sd = sunDirection(theme);
  u.uSunDir.value.copy(sd);
  sun.color.set(theme.sun);
  sun.intensity = theme.glow ? 0.9 : 2.6;
  hemi.color.set(theme.skyTop).lerp(new THREE.Color('#ffffff'), 0.5);
  hemi.groundColor.set(theme.skyBottom);
  hemi.intensity = theme.glow ? 0.5 : 0.9;
  scene.fog = new THREE.Fog(theme.fog, 40, 260);
  envRT?.dispose();
  envRT = pmrem.fromScene(envScene, 0.03);
  scene.environment = envRT.texture;
  scene.environmentIntensity = theme.glow ? 0.6 : 0.85;

  state.respawn = { pos: L.start.clone(), heading: 0 };
  restartLevel();
  toast(`Niveau ${level} · ${theme.name}`);
  updateHud(true);
}

function restartLevel() {
  L.reset();
  state.time = 0;
  state.started = false;
  state.gems = 0;
  state.falls = 0;
  state.respawn = { pos: L.start.clone(), heading: 0 };
  dust.clear();
  sparks.clear();
  spawn();
}

function spawn() {
  ball.pos.copy(state.respawn.pos).add(V(0, 0.3, 0));
  ball.vel.set(0, 0, 0);
  ball.lastGroundT = -10;
  carry.c = null;
  cam.yaw = state.respawn.heading;
  cam.target.copy(ball.pos);
}

// ---------------------------------------------------------------------------
// Ball control
const carry = { c: null, pv: V() };
const events = [];
let jumpT = -10;
const _pv = V();
const _tmp = V();
const _rel = V();
const _q = new THREE.Quaternion();
const omega = V();

function stepBall(dt) {
  const now = clockT;
  const grounded = now - ball.lastGroundT < 0.08;
  const n = grounded ? ball.groundN : UP;

  // Surface velocity under the ball; inherit changes so moving platforms carry it.
  _pv.set(0, 0, 0);
  if (grounded && ball.ground) ball.ground.pointVelocity(_tmp.copy(ball.pos).addScaledVector(n, -R), _pv);
  if (grounded && ball.ground?.motion) {
    if (carry.c === ball.ground) ball.vel.add(_tmp.subVectors(_pv, carry.pv));
    carry.c = ball.ground;
    carry.pv.copy(_pv);
  } else carry.c = null;

  // Input relative to the camera.
  const m = input.move();
  const fwd = V(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
  const right = V(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
  const wish = fwd.multiplyScalar(m.y).addScaledVector(right, m.x);
  const wishLen = wish.length();
  if (wishLen > 0.01 && !state.started) state.started = true;

  if (wishLen > 0.01) {
    const dir = wish.clone().divideScalar(wishLen);
    const push = dir.clone();
    if (grounded) push.addScaledVector(n, -push.dot(n)).normalize();
    _rel.subVectors(ball.vel, _pv);
    const along = _rel.x * dir.x + _rel.z * dir.z;
    if (along < MAX_SPEED) ball.vel.addScaledVector(push, (grounded ? ACC_GROUND : ACC_AIR) * wishLen * dt);
  }

  if (grounded) {
    _rel.subVectors(ball.vel, _pv);
    const vn = _rel.dot(n);
    const t = _rel.clone().addScaledVector(n, -vn);
    if (wishLen > 0.1) {
      // keep most momentum, but bleed sideways drift so turns feel responsive
      const dir = wish.clone().divideScalar(wishLen);
      const side = t.clone().addScaledVector(dir, -t.dot(dir));
      t.addScaledVector(side, -(1 - Math.exp(-2.2 * dt)));
      t.multiplyScalar(Math.exp(-0.25 * dt));
    } else {
      t.multiplyScalar(Math.exp(-1.9 * dt)); // rolling resistance / brake
    }
    ball.vel.copy(_pv).add(t).addScaledVector(n, vn);
  }

  // Jump (coyote time + buffered press).
  if (now - ball.lastGroundT < 0.12 && now - jumpT > 0.25 && input.takeJump()) {
    _rel.subVectors(ball.vel, _pv);
    if (_rel.y < 0) _rel.y = 0;
    const jd = n.clone().multiplyScalar(0.3).addScaledVector(UP, 0.7).normalize();
    ball.vel.copy(_pv).add(_rel).addScaledVector(jd, JUMP_V);
    ball.lastGroundT = -10;
    carry.c = null;
    jumpT = now;
    sound.jump();
    dust.emit(ball.pos.clone().add(V(0, -R, 0)), 6, { color: dustColor(), speed: 1.5, up: 0.4, size: 0.25, life: 0.5, gravity: 1 });
    if (!state.started) state.started = true;
  }

  // Gravity: lighter at the top of a held jump, heavier on the way down.
  let g = GRAVITY;
  if (ball.vel.y > 0 && !input.jump && now - jumpT < 0.6) g *= 1.9;
  else if (ball.vel.y < 0) g *= 1.12;

  const wasGrounded = grounded;
  const N = 4;
  const h = dt / N;
  events.length = 0;
  for (let i = 0; i < N; i++) {
    ball.vel.y -= g * h;
    ball.pos.addScaledVector(ball.vel, h);
    collide(ball, L.colliders, now, events);
  }

  // Events → feedback.
  let landed = false;
  for (const e of events) {
    if (e.type === 'impact' && !landed) {
      landed = true;
      sound.land(e.speed);
      if (e.n.y > 0.5 && e.speed > 6) dust.emit(ball.pos.clone().add(V(0, -R * 0.9, 0)), Math.round(e.speed), { color: dustColor(), speed: e.speed * 0.25, up: 0.6, size: 0.3, life: 0.6, gravity: 1 });
    } else if (e.type === 'bounce') {
      sound.bounce();
      sparks.emit(ball.pos.clone(), 24, { color: new THREE.Color(state.theme.bounce), speed: 4, up: 3, size: 0.18, life: 0.7, gravity: 6 });
    } else if (e.type === 'bumper') {
      sound.bumper();
      sparks.emit(ball.pos.clone(), 12, { color: new THREE.Color(state.theme.bumper), speed: 3, up: 1, size: 0.15, life: 0.4 });
    }
  }
  if (!wasGrounded && now - ball.lastGroundT < 0.01 && !landed) {
    /* soft landing: nothing */
  }

  // Roll the mesh: rolling without slipping on the ground, keep spinning in the air.
  const onGround = clockT - ball.lastGroundT < 0.08;
  if (onGround) {
    _rel.subVectors(ball.vel, ball.groundPV);
    omega.crossVectors(ball.groundN, _rel).divideScalar(R);
  } else omega.multiplyScalar(Math.exp(-0.3 * dt));
  const w = omega.length();
  if (w > 1e-4) {
    _q.setFromAxisAngle(_tmp.copy(omega).divideScalar(w), w * dt);
    ballMesh.quaternion.premultiply(_q);
  }
  ballMesh.position.copy(ball.pos);

  // Speed trail at high speed.
  const sp = Math.hypot(ball.vel.x, ball.vel.z);
  if (sp > 9 && Math.random() < dt * 30) sparks.emit(ball.pos.clone(), 1, { color: new THREE.Color(state.theme.ball), speed: 0.3, up: 0.2, size: 0.22, life: 0.45, gravity: 0 });
  sound.roll(Math.hypot(ball.vel.x - ball.groundPV.x, ball.vel.z - ball.groundPV.z), onGround);
}

function dustColor() {
  return new THREE.Color(state.theme.top).lerp(new THREE.Color(state.theme.side), 0.3);
}

// ---------------------------------------------------------------------------
// Triggers
function checkTriggers() {
  for (const g of L.gems) {
    if (g.taken) continue;
    if (g.mesh.position.distanceToSquared(ball.pos) < (R + 0.45) ** 2) {
      g.taken = true;
      g.mesh.visible = false;
      state.gems++;
      sound.gem(state.gems);
      sparks.emit(g.mesh.position, 18, { color: new THREE.Color(state.theme.ball2), speed: 3, up: 2, size: 0.16, life: 0.6, gravity: 3 });
    }
  }
  for (const cp of L.checkpoints) {
    if (cp.active) continue;
    const dx = cp.pos.x - ball.pos.x;
    const dz = cp.pos.z - ball.pos.z;
    if (dx * dx + dz * dz < 9 && Math.abs(cp.pos.y - ball.pos.y) < 2.5) {
      cp.active = true;
      cp.ring.material = mats.ringOn;
      state.respawn = { pos: cp.pos.clone().add(V(0, R + 0.05, 0)), heading: -cp.heading };
      sound.checkpoint();
      toast('Point de contrôle');
      sparks.emit(cp.pos.clone().add(V(0, 1.5, 0)), 30, { color: new THREE.Color(state.theme.bounce), speed: 3, up: 3, size: 0.18, life: 0.8, gravity: 4 });
    }
  }
  if (L.goal.pos.distanceToSquared(ball.pos) < L.goal.radius ** 2) complete();
  if (ball.pos.y < L.minY - 25 && state.dead <= 0) {
    state.dead = 0.45;
    state.falls++;
    sound.fall();
    document.body.classList.add('fading');
  }
}

function complete() {
  state.mode = 'done';
  sound.goal();
  const key = state.random ? null : String(state.level);
  let record = false;
  if (key) {
    if (!save.best[key] || state.time < save.best[key]) {
      save.best[key] = state.time;
      record = true;
    }
    save.unlocked = Math.max(save.unlocked, state.level + 1);
    persist();
  }
  document.getElementById('doneTitle').textContent = state.random ? 'Niveau aléatoire terminé !' : `Niveau ${state.level} terminé !`;
  document.getElementById('doneStats').innerHTML = `
    <div><b>${fmt(state.time)}</b><span>temps${record ? ' · record !' : key && save.best[key] ? ` · record ${fmt(save.best[key])}` : ''}</span></div>
    <div><b>${state.gems}/${L.gems.length}</b><span>gemmes</span></div>
    <div><b>${state.falls}</b><span>chute${state.falls === 1 ? '' : 's'}</span></div>`;
  show('done');
}

// ---------------------------------------------------------------------------
// HUD & menus
const $ = (id) => document.getElementById(id);
const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
let hudT = 0;
function updateHud(force = false) {
  hudT -= 1 / 60;
  if (!force && hudT > 0) return;
  hudT = 0.1;
  $('hudLevel').textContent = state.random ? `Aléatoire · niveau ${state.level}` : `Niveau ${state.level}`;
  $('hudTheme').textContent = `${state.theme.name} · graine ${state.seed}`;
  $('hudTime').textContent = fmt(state.time);
  $('hudGems').textContent = `${state.gems}/${L ? L.gems.length : 0}`;
  $('hudFalls').textContent = state.falls;
}

let toastTimer = 0;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  toastTimer = 1.8;
}

function show(id) {
  for (const o of document.querySelectorAll('.overlay')) o.classList.toggle('open', o.id === id);
  document.body.classList.toggle('menu', !!id);
}

function setMode(mode) {
  state.mode = mode;
  show(mode === 'pause' ? 'pause' : mode === 'title' ? 'title' : mode === 'done' ? 'done' : null);
  if (mode === 'pause') {
    $('prevLevel').disabled = state.level <= 1;
    $('nextLevel').disabled = state.level + 1 > save.unlocked && !state.random;
    $('soundBtn').textContent = sound.enabled ? 'Son : activé' : 'Son : coupé';
  }
}

function startGame() {
  sound.start();
  cam.yaw = state.respawn.heading; // the title screen orbits; face down the path again
  setMode('play');
}

$('playBtn').addEventListener('click', startGame);
$('resumeBtn').addEventListener('click', () => setMode('play'));
$('restartBtn').addEventListener('click', () => {
  restartLevel();
  setMode('play');
});
$('prevLevel').addEventListener('click', () => {
  loadLevel(Math.max(1, state.level - 1));
  setMode('play');
});
$('nextLevel').addEventListener('click', () => {
  loadLevel(state.level + 1);
  setMode('play');
});
$('randomBtn').addEventListener('click', () => {
  loadLevel(state.level, (Math.random() * 1e9) >>> 0, true);
  setMode('play');
});
$('soundBtn').addEventListener('click', () => {
  sound.setEnabled(!sound.enabled);
  $('soundBtn').textContent = sound.enabled ? 'Son : activé' : 'Son : coupé';
});
$('nextBtn').addEventListener('click', () => {
  loadLevel(state.random ? state.level : state.level + 1, state.random ? (Math.random() * 1e9) >>> 0 : undefined, state.random);
  setMode('play');
});
$('replayBtn').addEventListener('click', () => {
  restartLevel();
  setMode('play');
});
$('pauseBtn').addEventListener('click', () => setMode(state.mode === 'pause' ? 'play' : 'pause'));

input.onKey = (k) => {
  if (state.mode === 'title') {
    if (k === 'enter' || k === ' ') startGame();
    return;
  }
  if (k === 'escape' || k === 'p') setMode(state.mode === 'pause' ? 'play' : state.mode === 'play' ? 'pause' : state.mode);
  else if (state.mode === 'done' && k === 'enter') $('nextBtn').click();
  else if (state.mode === 'play' && k === 'r') {
    state.falls++;
    spawn();
  } else if (state.mode === 'play' && k === 'n') $('randomBtn').click();
};

renderer.domElement.addEventListener('wheel', (e) => {
  cam.dist = clamp(cam.dist * (1 + Math.sign(e.deltaY) * 0.08), 4.5, 16);
}, { passive: true });

// ---------------------------------------------------------------------------
// Camera
function updateCamera(dt) {
  const d = input.takeDrag();
  cam.yaw -= d.dx * 0.006;
  cam.pitch = clamp(cam.pitch + d.dy * 0.004, 0.08, 1.2);
  cam.yaw -= (input.gpCam || 0) * dt * 2.6;
  const sp = Math.hypot(ball.vel.x, ball.vel.z);
  if (performance.now() / 1000 - input.lastDragAt > 1.2 && sp > 2.5 && state.mode === 'play') {
    const target = Math.atan2(-ball.vel.x, -ball.vel.z);
    cam.yaw += wrap(target - cam.yaw) * (1 - Math.exp(-dt * 1.3)) * clamp((sp - 2.5) / 6, 0, 1);
  }
  const k = 1 - Math.exp(-dt * 10);
  cam.target.x += (ball.pos.x - cam.target.x) * k;
  cam.target.z += (ball.pos.z - cam.target.z) * k;
  cam.target.y += (ball.pos.y + 0.6 - cam.target.y) * (1 - Math.exp(-dt * 5));
  const cp = Math.cos(cam.pitch);
  camera.position.set(
    cam.target.x + Math.sin(cam.yaw) * cp * cam.dist,
    cam.target.y + Math.sin(cam.pitch) * cam.dist,
    cam.target.z + Math.cos(cam.yaw) * cp * cam.dist
  );
  camera.lookAt(cam.target);
}

// ---------------------------------------------------------------------------
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const scale = (h * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  dust.material.uniforms.uScale.value = scale;
  sparks.material.uniforms.uScale.value = scale;
}
window.addEventListener('resize', onResize);
onResize();

const clock = new THREE.Clock();
function frame(dt) {
  if (state.mode === 'play' || state.mode === 'title') {
    clockT += dt;
    L.update(clockT, dt);
    if (state.mode === 'play') {
      if (state.dead > 0) {
        state.dead -= dt;
        if (state.dead <= 0) {
          spawn();
          document.body.classList.remove('fading');
        }
      } else {
        stepBall(dt);
        checkTriggers();
      }
      if (state.started && state.mode === 'play') state.time += dt;
    } else {
      // Title screen: slow orbit around the start.
      cam.yaw += dt * 0.15;
      ballMesh.position.copy(ball.pos);
    }
  }
  if (state.mode !== 'play') sound.roll(0, false);
  dust.update(dt);
  sparks.update(dt);
  scenery.update(clockT, cam.target);
  sky.uniforms.uTime.value = clockT;
  updateCamera(dt);
  sky.dome.position.copy(camera.position);
  sun.target.position.copy(ball.pos);
  sun.position.copy(ball.pos).addScaledVector(sky.uniforms.uSunDir.value, 40);
  sun.target.updateMatrixWorld();

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').classList.remove('show');
  }
  updateHud();
  renderer.render(scene, camera);
}

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 1 / 30);
  frame(window.bille?.paused ? 0 : dt);
});

// Start
const startLevel = clamp(parseInt(query.get('level') || '1', 10) || 1, 1, 999);
loadLevel(startLevel, query.get('seed') ? parseInt(query.get('seed'), 10) >>> 0 : undefined, !!query.get('seed'));
setMode('title');

window.bille = {
  state, ball, cam, input, loadLevel, setMode, startGame,
  get level() {
    return L;
  },
  step: (n = 60, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) frame(dt);
  },
};
