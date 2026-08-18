// ---------------------------------------------------------------------------
// Particle pool (GPU points) + transient meshes (sword arcs, rings).
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { randRange } from '../core/utils.js';

const MAX = 900;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.parts = new Float32Array(MAX * 4); // x y z life
    this.vels = new Float32Array(MAX * 3);
    this.sizes = new Float32Array(MAX);
    this.colors = new Float32Array(MAX * 3);
    this.cursor = 0;
    for (let i = 0; i < MAX; i++) this.parts[i * 4 + 3] = 0;

    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.parts, 4);
    this.colAttr = new THREE.BufferAttribute(this.colors, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('color', this.colAttr);
    geo.setAttribute('size', this.sizeAttr);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 1, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    scene.add(this.points);

    this.meshes = [];
  }

  spawn(p) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX;
    this.parts[i * 4] = p.x;
    this.parts[i * 4 + 1] = p.y;
    this.parts[i * 4 + 2] = p.z;
    this.parts[i * 4 + 3] = p.life;
    this.vels[i * 3] = p.vx || 0;
    this.vels[i * 3 + 1] = p.vy || 0;
    this.vels[i * 3 + 2] = p.vz || 0;
    this.sizes[i] = p.size || 1;
    const c = new THREE.Color(p.color || 0xffffff);
    this.colors[i * 3] = c.r;
    this.colors[i * 3 + 1] = c.g;
    this.colors[i * 3 + 2] = c.b;
  }

  burst(x, y, z, { count = 12, color = 0xffd45c, speed = 4, life = 0.7, size = 0.8, spread = 1, gravity = 9, up = 2 } = {}) {
    for (let i = 0; i < count; i++) {
      this.spawn({
        x: x + randRange(-0.2, 0.2) * spread,
        y: y + randRange(-0.2, 0.2) * spread,
        z: z + randRange(-0.2, 0.2) * spread,
        vx: randRange(-1, 1) * speed, vy: randRange(0, 1) * speed * up, vz: randRange(-1, 1) * speed,
        life: randRange(life * 0.5, life), size: randRange(size * 0.6, size * 1.4),
        color, gravity,
      });
    }
  }

  sparkle(x, y, z, color = 0x7dffb0) {
    this.spawn({
      x, y, z,
      vx: randRange(-0.4, 0.4), vy: randRange(0.2, 0.9), vz: randRange(-0.4, 0.4),
      life: randRange(0.5, 1.1), size: randRange(0.25, 0.55), color, gravity: -1.5,
    });
  }

  slashFlash(pos, dirYaw, big = false) {
    const geo = new THREE.ConeGeometry(big ? 2.2 : 1.5, big ? 3.4 : 2.4, 4, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff4c8, transparent: true, opacity: 0.95, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    m.rotation.y = dirYaw;
    m.rotation.z = -Math.PI / 2;
    this.scene.add(m);
    this.meshes.push({ mesh: m, life: big ? 0.28 : 0.18, max: big ? 0.28 : 0.18, scale: 1 });
  }

  ring(x, y, z, color = 0xffd45c, size = 2) {
    const geo = new THREE.RingGeometry(0.6, 0.85, 24);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = -Math.PI / 2;
    this.scene.add(m);
    this.meshes.push({ mesh: m, life: 0.5, max: 0.5, scale: size });
  }

  beamLine(from, to, color = 0xff3340, width = 0.06, life = 0.25) {
    const dir = to.clone().sub(from);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(width, width, len, 4, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.scene.add(m);
    this.meshes.push({ mesh: m, life, max: life });
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < MAX; i++) {
      const life = this.parts[i * 4 + 3];
      if (life > 0) {
        any = true;
        this.parts[i * 4 + 3] = life - dt;
        this.vels[i * 3 + 1] -= 9.8 * dt * 0.6;
        this.parts[i * 4] += this.vels[i * 3] * dt;
        this.parts[i * 4 + 1] += this.vels[i * 3 + 1] * dt;
        this.parts[i * 4 + 2] += this.vels[i * 3 + 2] * dt;
        // ground clamp-ish
        const h = this._groundAt ? this._groundAt(this.parts[i * 4], this.parts[i * 4 + 2]) : -100;
        if (this.parts[i * 4 + 1] < h) { this.parts[i * 4 + 1] = h; this.vels[i * 3 + 1] *= -0.3; this.vels[i * 3] *= 0.7; this.vels[i * 3 + 2] *= 0.7; }
      }
    }
    if (any) {
      this.posAttr.needsUpdate = true;
      this.colAttr.needsUpdate = true;
      this.sizeAttr.needsUpdate = true;
    }
    this.points.material.opacity = 0.95;

    for (let i = this.meshes.length - 1; i >= 0; i--) {
      const m = this.meshes[i];
      m.life -= dt;
      const t = Math.max(0, m.life / m.max);
      if (m.life <= 0) {
        this.scene.remove(m.mesh);
        m.mesh.geometry.dispose();
        m.mesh.material.dispose();
        this.meshes.splice(i, 1);
      } else {
        if (m.mesh.geometry.type === 'RingGeometry') {
          const s = 1 + (1 - t) * 2.5;
          m.mesh.scale.setScalar(s);
        } else {
          m.mesh.scale.setScalar(1 + (1 - t) * 0.4);
        }
        m.mesh.material.opacity = t;
      }
    }
  }

  setGroundSampler(fn) { this._groundAt = fn; }
}
