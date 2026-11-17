// Small custom physics: one sphere against many oriented boxes. Boxes can be
// kinematic (moving / rotating platforms, sweeping bars); their surface
// velocity is used for the contact so they push and carry the ball.

import * as THREE from 'three';

const _qi = new THREE.Quaternion();
const _l = new THREE.Vector3();
const _n = new THREE.Vector3();
const _pv = new THREE.Vector3();
const _rel = new THREE.Vector3();
const _cp = new THREE.Vector3();
const _r = new THREE.Vector3();
const _dq = new THREE.Quaternion();

export class Collider {
  constructor({ half, pos, quat, kind = 'solid', mesh = null, motion = null, data = {} }) {
    this.half = half.clone();
    this.pos = pos.clone();
    this.quat = quat ? quat.clone() : new THREE.Quaternion();
    this.kind = kind;
    this.mesh = mesh;
    this.motion = motion; // (t, pos, quat) => void
    this.data = data;
    this.enabled = true;
    this.vel = new THREE.Vector3();
    this.angVel = new THREE.Vector3();
    this.prevPos = this.pos.clone();
    this.prevQuat = this.quat.clone();
    this.bound = this.half.length();
    this.onContact = null;
  }

  update(t, dt) {
    if (!this.motion || dt <= 0) return;
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.motion(t, this.pos, this.quat);
    this.vel.subVectors(this.pos, this.prevPos).divideScalar(dt);
    _dq.copy(this.quat).multiply(_qi.copy(this.prevQuat).invert());
    if (_dq.w < 0) _dq.set(-_dq.x, -_dq.y, -_dq.z, -_dq.w);
    const angle = 2 * Math.acos(Math.min(1, _dq.w));
    const s = Math.sqrt(Math.max(1e-12, 1 - _dq.w * _dq.w));
    this.angVel.set(_dq.x / s, _dq.y / s, _dq.z / s).multiplyScalar(angle > 1e-6 ? angle / dt : 0);
    if (this.mesh) {
      this.mesh.position.copy(this.pos);
      this.mesh.quaternion.copy(this.quat);
    }
  }

  pointVelocity(p, out) {
    return out.copy(this.angVel).cross(_r.subVectors(p, this.pos)).add(this.vel);
  }
}

export class Ball {
  constructor(radius = 0.5) {
    this.r = radius;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.groundN = new THREE.Vector3(0, 1, 0);
    this.ground = null;
    this.lastGroundT = -10;
    this.groundPV = new THREE.Vector3();
  }
}

/**
 * Resolves sphere-vs-box contacts. Pushes events: {type:'impact', speed, n},
 * {type:'bounce'}, {type:'bumper'}.
 */
export function collide(ball, colliders, time, events) {
  const r = ball.r;
  for (const c of colliders) {
    if (!c.enabled) continue;
    const reach = c.bound + r;
    if (ball.pos.distanceToSquared(c.pos) > reach * reach) continue;

    _qi.copy(c.quat).invert();
    _l.subVectors(ball.pos, c.pos).applyQuaternion(_qi);
    const h = c.half;
    const cx = Math.max(-h.x, Math.min(h.x, _l.x));
    const cy = Math.max(-h.y, Math.min(h.y, _l.y));
    const cz = Math.max(-h.z, Math.min(h.z, _l.z));
    let dx = _l.x - cx;
    let dy = _l.y - cy;
    let dz = _l.z - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    let pen;
    if (d2 > 1e-10) {
      if (d2 >= r * r) continue;
      const d = Math.sqrt(d2);
      _n.set(dx / d, dy / d, dz / d);
      pen = r - d;
    } else {
      // Centre inside the box: leave by the shallowest face.
      const px = h.x - Math.abs(_l.x);
      const py = h.y - Math.abs(_l.y);
      const pz = h.z - Math.abs(_l.z);
      if (py <= px && py <= pz) {
        _n.set(0, Math.sign(_l.y) || 1, 0);
        pen = r + py;
      } else if (px <= pz) {
        _n.set(Math.sign(_l.x) || 1, 0, 0);
        pen = r + px;
      } else {
        _n.set(0, 0, Math.sign(_l.z) || 1);
        pen = r + pz;
      }
    }
    _n.applyQuaternion(c.quat);
    ball.pos.addScaledVector(_n, pen);

    _cp.copy(ball.pos).addScaledVector(_n, -r);
    c.pointVelocity(_cp, _pv);
    _rel.subVectors(ball.vel, _pv);
    const vn = _rel.dot(_n);
    if (vn < 0) {
      let e = 0;
      if (c.kind === 'bumper') e = 1.25;
      else if (vn < -10) e = 0.22;
      _rel.addScaledVector(_n, -(1 + e) * vn);
      if (c.kind === 'bumper') {
        _rel.addScaledVector(_n, 4);
        events.push({ type: 'bumper', n: _n.clone() });
      } else if (-vn > 4) events.push({ type: 'impact', speed: -vn, n: _n.clone() });
    }
    if (c.kind === 'bounce' && _n.y > 0.6) {
      _rel.y = Math.max(_rel.y, c.data.launch || 17);
      events.push({ type: 'bounce' });
    }
    ball.vel.addVectors(_pv, _rel);

    if (_n.y > 0.55) {
      ball.lastGroundT = time;
      ball.groundN.copy(_n);
      ball.ground = c;
      ball.groundPV.copy(_pv);
      c.onContact?.(time);
    }
  }
}
