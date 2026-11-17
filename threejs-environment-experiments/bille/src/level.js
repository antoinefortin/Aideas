// Procedural level generator. A "cursor" walks forward through the sky
// laying down segments — slabs, gaps, beams, ramps, stairs, stepping
// stones, shuttles, lifts, turntables, sweeping bars, bumpers, crumbling
// tiles and bounce pads — chosen by a seeded RNG from a pool that grows
// with the level number, with checkpoints, gems and an exit portal.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Rng } from './rng.js';
import { Collider } from './physics.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const fwd = (h) => V(Math.sin(h), 0, -Math.cos(h));
const rightOf = (h) => V(Math.cos(h), 0, Math.sin(h));
const lerp = (a, b, t) => a + (b - a) * t;

// [name, weight, first level it can appear]
const POOL = [
  ['straight', 2.5, 1],
  ['gap', 4, 1],
  ['turn', 3, 1],
  ['ramp', 2.2, 1],
  ['stairs', 1.4, 1],
  ['stones', 2.6, 1],
  ['beam', 2.6, 1],
  ['mover', 2.2, 2],
  ['bounce', 1.6, 2],
  ['bumpers', 1.6, 2],
  ['crumble', 2.2, 3],
  ['elevator', 1.6, 3],
  ['sweeper', 2.2, 4],
  ['turntable', 1.6, 5],
];

export function buildLevel({ level, seed, mats }) {
  const rng = new Rng(seed);
  const diff = Math.min(1, (level - 1) / 10);
  const group = new THREE.Group();
  const colliders = [];
  const gems = [];
  const checkpoints = [];
  const crumbles = [];
  const spinners = [];

  let p = V(0, 0, 4); // top-centre of the front edge of the last piece
  let h = 0; // heading, 0 = towards -z
  const laneWidth = () => lerp(5.2, 3.4, diff) * rng.f(0.9, 1.1);

  // --- primitives -----------------------------------------------------------
  function box({ center, size, heading = h, pitch = 0, mat = mats.base, kind = 'solid', motion = null, data = {} }) {
    const radius = Math.min(0.16, Math.min(size.x, size.y, size.z) * 0.3);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(size.x, size.y, size.z, 2, radius), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, -heading, 0, 'YXZ'));
    mesh.position.copy(center);
    mesh.quaternion.copy(quat);
    group.add(mesh);
    const c = new Collider({ half: size.clone().multiplyScalar(0.5), pos: center, quat, kind, mesh, motion, data });
    colliders.push(c);
    return c;
  }

  /** A flat piece starting at the cursor, extending `len` forward. */
  function slab(len, w, { mat = mats.base, thick = 0.8, kind = 'solid' } = {}) {
    const center = p.clone().addScaledVector(fwd(h), len / 2);
    center.y = p.y - thick / 2;
    const c = box({ center, size: V(w, thick, len), mat, kind });
    p.addScaledVector(fwd(h), len);
    return c;
  }

  function gem(pos) {
    const mesh = new THREE.Mesh(mats.gemGeo, mats.gem);
    mesh.position.copy(pos);
    mesh.castShadow = true;
    group.add(mesh);
    gems.push({ mesh, pos: pos.clone(), taken: false, phase: rng.f(0, 6.28) });
  }

  function gemsAlong(from, len, n, y = 0.75) {
    for (let i = 0; i < n; i++) gem(from.clone().addScaledVector(fwd(h), ((i + 1) / (n + 1)) * len).add(V(0, y, 0)));
  }

  // --- segments -------------------------------------------------------------
  const S = {
    straight() {
      const len = rng.f(5, 10);
      const start = p.clone();
      slab(len, laneWidth());
      if (rng.chance(0.6)) gemsAlong(start, len, rng.i(1, 3));
    },

    gap() {
      let g = rng.f(1.4, 2.4 + 2.0 * diff);
      const dy = rng.f(-1.6, 1.0 + 0.3 * diff);
      if (dy > 0.4) g *= 0.8;
      if (rng.chance(0.5)) gem(p.clone().addScaledVector(fwd(h), g / 2).add(V(0, Math.max(dy, 0) + 1.5, 0)));
      p.addScaledVector(fwd(h), g);
      p.y += dy;
      slab(rng.f(4, 7), laneWidth());
    },

    turn() {
      const options = [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]
        .map((d) => h + d)
        .filter((nh) => nh >= -Math.PI / 2 - 1e-3 && nh <= Math.PI / 2 + 1e-3);
      const nh = rng.pick(options);
      const s = Math.max(4, laneWidth());
      const center = p.clone().addScaledVector(fwd(h), s / 2);
      slab(s, s);
      h = nh;
      p.copy(center).addScaledVector(fwd(h), s / 2);
      slab(rng.f(3, 6), laneWidth());
    },

    ramp() {
      const L = rng.f(6, 10);
      const rise = (p.y < -6 ? 1 : p.y > 8 ? -1 : rng.sign()) * rng.f(1.5, 3.2);
      const thick = 0.8;
      const pitch = Math.atan2(rise, L);
      const slopeLen = Math.hypot(L, rise);
      const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, -h, 0, 'YXZ'));
      const up = V(0, 1, 0).applyQuaternion(quat);
      const midTop = p.clone().addScaledVector(fwd(h), L / 2).add(V(0, rise / 2, 0));
      box({ center: midTop.clone().addScaledVector(up, -thick / 2), size: V(laneWidth(), thick, slopeLen + 0.1), pitch });
      if (rng.chance(0.5)) gem(midTop.clone().add(V(0, 0.8, 0)));
      p.addScaledVector(fwd(h), L);
      p.y += rise;
      slab(rng.f(3, 5), laneWidth());
    },

    stairs() {
      const n = rng.i(4, 7);
      const rise = rng.sign() * 0.26;
      const w = laneWidth();
      for (let i = 0; i < n; i++) {
        slab(1.3, w, { thick: 0.8 + Math.abs(rise) });
        p.y += rise;
      }
      slab(3, w);
    },

    stones() {
      const n = rng.i(3, 4 + Math.round(2 * diff));
      const size = lerp(2.7, 1.7, diff);
      for (let i = 0; i < n; i++) {
        p.addScaledVector(fwd(h), rng.f(0.9, 1.5 + 1.3 * diff));
        p.addScaledVector(rightOf(h), rng.f(-1.4, 1.4) * (0.5 + diff));
        p.y += rng.f(-0.4, 0.5);
        const start = p.clone();
        slab(size, size, { thick: 0.7 });
        if (rng.chance(0.35)) gem(start.addScaledVector(fwd(h), size / 2).add(V(0, 0.75, 0)));
      }
      p.addScaledVector(fwd(h), rng.f(0.9, 1.6));
      slab(4, laneWidth());
    },

    beam() {
      const w = lerp(1.7, 0.95, diff) * rng.f(0.92, 1.08);
      const len = rng.f(6, 9 + 3 * diff);
      const start = p.clone();
      slab(len, w, { thick: 0.5 });
      gemsAlong(start, len, rng.i(1, 3), 0.7);
      if (rng.chance(0.35 + 0.35 * diff)) {
        const turn = rng.sign() * Math.PI / 6;
        if (Math.abs(h + turn) <= Math.PI / 2) {
          const center = p.clone().addScaledVector(fwd(h), 0.9);
          slab(1.8, 1.8, { thick: 0.5 });
          h += turn;
          p.copy(center).addScaledVector(fwd(h), 0.9);
          slab(rng.f(5, 8), w, { thick: 0.5 });
        }
      }
      slab(3, laneWidth());
    },

    mover() {
      const gapLen = rng.f(5, 7 + 3 * diff);
      const size = 3;
      const f = fwd(h);
      const A = p.clone().addScaledVector(f, size / 2 + 0.15).add(V(0, -0.4, 0));
      const B = p.clone().addScaledVector(f, gapLen - size / 2 - 0.15).add(V(0, -0.4, 0));
      const T = rng.f(3.6, 2.4 - 0.4 * diff);
      const phase = rng.f(0, 1);
      const heading = h;
      box({
        center: A.clone(),
        size: V(size, 0.8, size),
        mat: mats.accent,
        motion: (t, pos) => {
          const s = 0.5 - 0.5 * Math.cos(2 * Math.PI * (t / T + phase));
          pos.lerpVectors(A, B, s);
        },
        heading,
      });
      if (rng.chance(0.6)) gem(A.clone().lerp(B, 0.5).add(V(0, 1.3, 0)));
      p.addScaledVector(f, gapLen);
      slab(5, laneWidth());
    },

    elevator() {
      const H = rng.f(3, 4.5 + 1.5 * diff);
      const f = fwd(h);
      const size = 3;
      const base = p.clone().addScaledVector(f, size / 2 + 0.15).add(V(0, -0.4, 0));
      const T = rng.f(4.5, 5.5);
      const phase = rng.f(0, 1);
      box({
        center: base.clone(),
        size: V(size, 0.8, size),
        mat: mats.accent,
        motion: (t, pos) => {
          const c = Math.cos(2 * Math.PI * (t / T + phase));
          const s = Math.min(1, Math.max(0, 0.5 - 0.65 * c)); // dwell at both ends
          pos.copy(base).y += s * H;
        },
      });
      gem(base.clone().add(V(0, H + 1.4, 0)));
      p.addScaledVector(f, size + 0.3);
      p.y += H;
      slab(5, laneWidth());
    },

    turntable() {
      const size = 6.5;
      const f = fwd(h);
      const center = p.clone().addScaledVector(f, 0.3 + size / 2).add(V(0, -0.4, 0));
      const w = rng.sign() * rng.f(0.45, 0.8 + 0.6 * diff);
      const h0 = h;
      box({
        center: center.clone(),
        size: V(size, 0.8, size),
        mat: mats.accent,
        motion: (t, pos, quat) => quat.setFromEuler(new THREE.Euler(0, -h0 + w * t, 0, 'YXZ')),
      });
      gem(center.clone().add(V(0, 1.2, 0)));
      p.addScaledVector(f, size + 0.6);
      slab(4, laneWidth());
    },

    sweeper() {
      const len = 8;
      const w = 7;
      const start = p.clone();
      slab(len, w);
      const center = start.clone().addScaledVector(fwd(h), len / 2).add(V(0, 0.33, 0));
      const speed = rng.sign() * rng.f(1.3, 1.9 + 1.1 * diff);
      const h0 = h;
      const bar = box({
        center: center.clone(),
        size: V(6.4, 0.62, 0.45),
        mat: mats.hazard,
        kind: 'sweeper',
        motion: (t, pos, quat) => quat.setFromEuler(new THREE.Euler(0, -h0 + speed * t, 0, 'YXZ')),
      });
      spinners.push(bar);
      gemsAlong(start, len, 2);
      slab(3, laneWidth());
    },

    bumpers() {
      const len = 10;
      const w = 7;
      const start = p.clone();
      slab(len, w);
      const n = rng.i(3, 4 + Math.round(2 * diff));
      for (let i = 0; i < n; i++) {
        const along = rng.f(2, len - 2);
        const side = rng.f(-w / 2 + 1, w / 2 - 1);
        const c = start.clone().addScaledVector(fwd(h), along).addScaledVector(rightOf(h), side).add(V(0, 0.6, 0));
        const moving = diff > 0.4 && rng.chance(0.4);
        const T = rng.f(2, 3.5);
        const r = rightOf(h);
        box({
          center: c.clone(),
          size: V(1, 1.2, 1),
          mat: mats.bumper,
          kind: 'bumper',
          motion: moving ? (t, pos) => pos.copy(c).addScaledVector(r, Math.sin((t / T) * Math.PI * 2) * 1.6) : null,
        });
      }
      gemsAlong(start, len, 2);
      slab(3, laneWidth());
    },

    crumble() {
      const n = rng.i(3, 5);
      const w = lerp(4, 2.4, diff);
      for (let i = 0; i < n; i++) {
        const start = p.clone();
        const c = slab(2.4, w, { mat: mats.crumble, kind: 'crumble' });
        p.addScaledVector(fwd(h), 0.12);
        crumbles.push({ c, home: c.pos.clone(), homeQ: c.quat.clone(), state: 'idle', t0: 0, vy: 0 });
        c.onContact = (time) => {
          const cr = crumbles.find((x) => x.c === c);
          if (cr.state === 'idle') {
            cr.state = 'shaking';
            cr.t0 = time;
          }
        };
        if (i === Math.floor(n / 2)) gem(start.addScaledVector(fwd(h), 1.2).add(V(0, 0.75, 0)));
      }
      slab(4, laneWidth());
    },

    bounce() {
      const f = fwd(h);
      p.addScaledVector(f, 0.15);
      const padStart = p.clone();
      slab(3, 3, { mat: mats.bounce, kind: 'bounce' }).data.launch = 17;
      const g = rng.f(3, 4.5);
      const dy = rng.f(3.0, 4.2);
      gem(padStart.addScaledVector(f, 1.5 + g * 0.6).add(V(0, 5.2, 0)));
      p.addScaledVector(f, g);
      p.y += dy;
      slab(5, laneWidth());
    },
  };

  function checkpoint() {
    const w = Math.max(laneWidth(), 5.5);
    const start = p.clone();
    slab(6, w, { mat: mats.checkpoint });
    const pos = start.addScaledVector(fwd(h), 3);
    const flag = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 12), mats.pole);
    pole.position.set(w / 2 - 0.6, 1.2, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 12, 40), mats.ringOff);
    ring.position.set(w / 2 - 0.6, 2.4, 0);
    flag.add(pole, ring);
    flag.position.copy(pos);
    flag.rotation.y = -h;
    flag.traverse((o) => (o.castShadow = true));
    group.add(flag);
    checkpoints.push({ pos: pos.clone(), heading: h, ring, active: false });
  }

  // --- assemble ---------------------------------------------------------------
  slab(8, 8, { mat: mats.checkpoint });
  const start = V(0, 0.55, 0);
  const count = Math.min(32, 7 + level * 2);
  let last = '';
  for (let i = 0; i < count; i++) {
    const pool = POOL.filter(([name, , min]) => level >= min && name !== last && !(name === 'turn' && last === 'turn'));
    const name = rng.weighted(pool.map(([n, w]) => [n, w]));
    S[name]();
    last = name;
    if ((i + 1) % 4 === 0 && i < count - 1) checkpoint();
  }

  // Exit: platform + portal.
  const goalStart = p.clone();
  slab(8, 8, { mat: mats.checkpoint });
  const goalPos = goalStart.addScaledVector(fwd(h), 4).add(V(0, 1.7, 0));
  const portal = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.16, 20, 64), mats.portalRing);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), mats.portalDisc);
  portal.add(torus, disc);
  portal.position.copy(goalPos);
  portal.rotation.y = -h;
  group.add(portal);

  // Bounds, lowest point (for the kill plane and the scenery).
  const box3 = new THREE.Box3();
  for (const c of colliders) box3.expandByPoint(c.pos);
  const pathPoints = colliders.map((c) => c.pos.clone());

  const BOARD_G = 22;
  function update(t, dt) {
    for (const c of colliders) c.update(t, dt);
    for (const cr of crumbles) {
      const c = cr.c;
      if (cr.state === 'shaking') {
        const e = t - cr.t0;
        c.mesh.position.copy(cr.home).add(V((Math.random() - 0.5) * 0.06, 0, (Math.random() - 0.5) * 0.06));
        if (e > 0.55) {
          cr.state = 'falling';
          c.enabled = false;
          cr.vy = 0;
        }
      } else if (cr.state === 'falling') {
        cr.vy -= BOARD_G * dt;
        c.mesh.position.y += cr.vy * dt;
        c.mesh.rotation.x += dt * 0.8;
        if (t - cr.t0 > 5) {
          cr.state = 'idle';
          c.enabled = true;
          c.mesh.position.copy(cr.home);
          c.mesh.quaternion.copy(cr.homeQ);
          c.mesh.scale.setScalar(0.01);
        }
      } else if (c.mesh.scale.x < 1) {
        c.mesh.scale.setScalar(Math.min(1, c.mesh.scale.x + dt * 3));
      }
    }
    for (const g of gems) {
      if (g.taken) continue;
      g.mesh.rotation.y += dt * 2;
      g.mesh.position.y = g.pos.y + Math.sin(t * 2.5 + g.phase) * 0.12;
    }
    torus.rotation.z += dt * 0.6;
    disc.material.opacity = 0.55 + 0.2 * Math.sin(t * 3);
  }

  function reset() {
    for (const g of gems) {
      g.taken = false;
      g.mesh.visible = true;
    }
    for (const cp of checkpoints) {
      cp.active = false;
      cp.ring.material = mats.ringOff;
    }
    for (const cr of crumbles) {
      cr.state = 'idle';
      cr.c.enabled = true;
      cr.c.mesh.position.copy(cr.home);
      cr.c.mesh.quaternion.copy(cr.homeQ);
      cr.c.mesh.scale.setScalar(1);
    }
  }

  return {
    group,
    colliders,
    gems,
    checkpoints,
    goal: { pos: goalPos, radius: 1.7 },
    start,
    bounds: box3,
    minY: box3.min.y,
    pathPoints,
    update,
    reset,
    dispose() {
      group.traverse((o) => o.geometry && o.geometry !== mats.gemGeo && o.geometry.dispose());
    },
  };
}
