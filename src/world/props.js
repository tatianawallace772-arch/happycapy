// ---------------------------------------------------------------------------
// Environment props: instanced trees, rocks, grass, flowers, stumps, ruins,
// torches. Also exposes circle colliders for physics.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { createNoise2D, clamp, sat, pick } from '../core/utils.js';
import { WORLD_HALF, WATER_LEVEL } from './terrain.js';
import { CAMP_SITES } from './sites.js';

export class Props {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.colliders = []; // {x, z, r}
    this.noise = createNoise2D(4242);
    this._place();
    this._buildTrees();
    this._buildRocks();
    this._buildGrass();
    this._buildFlowers();
    this._buildStumps();
    this._buildRuins();
    this._buildCamps();
  }

  _good(x, z, minSlope = 1.05) {
    const h = this.terrain.heightAt(x, z);
    if (h < WATER_LEVEL + 1.2) return false;
    if (this.terrain.slopeAt(x, z) > minSlope) return false;
    // keep clear of the resurrection chamber area on plateau interior
    return true;
  }

  _place() {
    this.treeSpots = [];
    this.rockSpots = [];
    this.grassSpots = [];
    this.flowerSpots = [];
    this.stumpSpots = [];
    const n = this.noise;
    const cell = 9;
    for (let x = -WORLD_HALF + 10; x < WORLD_HALF - 10; x += cell) {
      for (let z = -WORLD_HALF + 10; z < WORLD_HALF - 10; z += cell) {
        const jx = x + (n(x, z) - 0.5) * 6;
        const jz = z + (n(z, x) - 0.5) * 6;
        const h = this.terrain.heightAt(jx, jz);
        const slope = this.terrain.slopeAt(jx, jz);
        if (h < WATER_LEVEL + 1.5 || slope > 1.05) continue;
        const forest = n(jx * 0.008 + 55, jz * 0.008 + 55);
        const desertDist = Math.hypot(jx - 430, jz - 470);
        const r = n(jx * 0.5, jz * 0.5);
        if (desertDist < 180 && h < 22) {
          if (r > 0.72 && this.rockSpots.length < 130) this.rockSpots.push([jx, jz, h, 1]);
          continue;
        }
        if (forest > 0.62 && this.treeSpots.length < 620) {
          this.treeSpots.push([jx, jz, h, forest]);
          if (forest > 0.8 && this.grassSpots.length < 2400) this.grassSpots.push([jx, jz, h]);
        } else if (slope < 0.55) {
          if (this.grassSpots.length < 2600) this.grassSpots.push([jx, jz, h]);
          if (r > 0.82 && this.flowerSpots.length < 420) this.flowerSpots.push([jx, jz, h]);
          if (r > 0.93 && this.rockSpots.length < 260) this.rockSpots.push([jx, jz, h, 0.5]);
        }
      }
    }
    // random stumps in meadows
    for (let i = 0; i < 60 && this.stumpSpots.length < 30; i++) {
      const x = (n(i * 7, 3) - 0.5) * 1200, z = (n(i * 3, 7) - 0.5) * 1200;
      if (this._good(x, z, 0.5)) this.stumpSpots.push([x, z, this.terrain.heightAt(x, z)]);
    }
  }

  _instanced(geo, mat, spots, scaleFn, yOff = 0, castShadow = true) {
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const dummy = new THREE.Object3D();
    spots.forEach((s, i) => {
      dummy.position.set(s[0], s[2] + yOff, s[1]);
      const scl = scaleFn(s, i);
      dummy.scale.set(scl, scl, scl);
      dummy.rotation.y = s[0] * 0.7 + i;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (mesh.instanceColor) {
        // tint via color later if needed
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
    return mesh;
  }

  _buildTrees() {
    const n = this.noise;
    const leafGeo = new THREE.IcosahedronGeometry(1, 0);
    const coneGeo = new THREE.ConeGeometry(1, 1.9, 7);
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 1.3, 5);
    const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const coneMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5230 });

    const leafy = new THREE.InstancedMesh(leafGeo, leafMat, this.treeSpots.length);
    const cony = new THREE.InstancedMesh(coneGeo, coneMat, this.treeSpots.length);
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, this.treeSpots.length);
    const dummy = new THREE.Object3D();
    this.treeSpots.forEach((s, i) => {
      const [x, z, h, f] = s;
      const size = 2.6 + (n(x * 0.3, z * 0.3) - 0.5) * 1.6;
      const isPine = n(x * 0.21, z * 0.21) > 0.52;
      dummy.position.set(x, h, z);
      dummy.rotation.y = n(x, z) * 6.28;
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      if (isPine) {
        const c = 0.22 + 0.12 * (n(x * 0.11, z * 0.11) + 1) * 0.5;
        coneMat.color.setHSL(0.32, 0.55, c);
        dummy.position.y = h + 1.7 * size * 0.75;
        dummy.scale.set(size * 0.85, size, size * 0.85);
      } else {
        leafMat.color.setHSL(0.27, 0.5, 0.24 + 0.08 * f);
        dummy.position.y = h + 1.4 * size * 0.75;
        dummy.scale.set(size, size * 0.9, size);
      }
      dummy.updateMatrix();
      leafy.setMatrixAt(i, dummy.matrix);
      dummy.position.y = h + 0.75;
      dummy.scale.set(size * 0.24, size * 0.75, size * 0.24);
      dummy.updateMatrix();
      cony.setMatrixAt(i, dummy.matrix);
    });
    leafy.instanceMatrix.needsUpdate = true;
    cony.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    [leafy, cony, trunks].forEach(m => { m.castShadow = true; this.scene.add(m); });
    this.treeSpots.forEach(s => this.colliders.push({ x: s[0], z: s[1], r: 0.55 }));
  }

  _buildRocks() {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0x8d8d96, flatShading: true });
    const mesh = this._instanced(geo, mat, this.rockSpots, s => 0.7 + (this.noise(s[0], s[1]) - 0.5) * 0.8, 0.15);
    this.rockSpots.forEach(s => this.colliders.push({ x: s[0], z: s[1], r: 0.75 }));
  }

  _buildGrass() {
    const n = this.noise;
    // two crossed planes per tuft via a small triangle-ish blade mesh
    const bladeGeo = new THREE.PlaneGeometry(0.16, 0.6);
    bladeGeo.translate(0, 0.3, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(bladeGeo, mat, this.grassSpots.length * 2);
    const dummy = new THREE.Object3D();
    this.grassSpots.forEach((s, i) => {
      const [x, z, h] = s;
      const c = 0.28 + 0.14 * n(x * 0.4, z * 0.4);
      mat.color.setHSL(0.27, 0.5, c);
      const tufts = 2;
      for (let t = 0; t < tufts; t++) {
        const ii = i * tufts + t;
        dummy.position.set(x + (n(x + t, z) - 0.5) * 0.4, h + 0.05, z + (n(x, z + t) - 0.5) * 0.4);
        dummy.rotation.set((n(x * 3, z) - 0.5) * 0.5, t * Math.PI / 2, 0);
        dummy.scale.setScalar(0.8 + n(x, z * 2) * 0.5);
        dummy.updateMatrix();
        mesh.setMatrixAt(ii, dummy.matrix);
      }
    });
    mesh.count = this.grassSpots.length * 2;
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
  }

  _buildFlowers() {
    const geo = new THREE.IcosahedronGeometry(0.16, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, this.flowerSpots.length);
    const dummy = new THREE.Object3D();
    const palette = [0.02, 0.55, 0.95, 0.85, 0.65];
    this.flowerSpots.forEach((s, i) => {
      mat.color.setHSL(palette[i % palette.length], 0.75, 0.62);
      dummy.position.set(s[0], s[2] + 0.25, s[1]);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
  }

  _buildStumps() {
    const geo = new THREE.CylinderGeometry(0.7, 0.85, 0.5, 8);
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a6238 });
    const mesh = this._instanced(geo, mat, this.stumpSpots, () => 1, 0.25, false);
    this.stumpSpots.forEach(s => this.colliders.push({ x: s[0], z: s[1], r: 0.6 }));
  }

  _buildRuins() {
    // Old plaza ruin near the lake shore
    const stoneMat = new THREE.MeshLambertMaterial({ color: 0xb7b2a4, flatShading: true });
    const archGeo = new THREE.TorusGeometry(4.2, 1.5, 6, 10, Math.PI);
    const pillarGeo = new THREE.CylinderGeometry(1.1, 1.4, 6.5, 8);
    const capGeo = new THREE.BoxGeometry(4.2, 1, 1.1);
    const base = { x: 205, z: -330 };
    const angles = [0, Math.PI / 2.6, Math.PI * 1.4];
    angles.forEach((a, i) => {
      const g = new THREE.Group();
      const arch = new THREE.Mesh(archGeo, stoneMat);
      arch.rotation.z = Math.PI;
      arch.rotation.y = a;
      arch.scale.set(1, 1.3, 1);
      g.add(arch);
      const p1 = new THREE.Mesh(pillarGeo, stoneMat);
      p1.position.set(Math.cos(a) * 3.4, 3.2, Math.sin(a) * 3.4);
      const p2 = p1.clone();
      p2.position.multiplyScalar(-1);
      g.add(p1, p2);
      const cap = new THREE.Mesh(capGeo, stoneMat);
      cap.position.y = 7.4;
      cap.rotation.y = a;
      g.add(cap);
      g.position.set(base.x + (i - 1) * 13, this.terrain.heightAt(base.x + (i - 1) * 13, base.z), base.z);
      g.rotation.y = pick([0, Math.PI / 2, Math.PI]);
      this.scene.add(g);
      this.colliders.push({ x: g.position.x, z: g.position.z, r: 5.5 });
    });
    // scattered broken pillars
    const n = this.noise;
    for (let i = 0; i < 8; i++) {
      const x = base.x + (n(i * 5, 2) - 0.5) * 90;
      const z = base.z + (n(i * 2, 5) - 0.5) * 70;
      const h = this.terrain.heightAt(x, z);
      if (h < WATER_LEVEL + 1) continue;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 2 + n(i, 7) * 3.5, 7), stoneMat);
      pil.position.set(x, h + 1, z);
      pil.rotation.z = (n(i, 9) - 0.5) * 0.4;
      this.scene.add(pil);
      this.colliders.push({ x, z, r: 1 });
    }
  }

  _buildCamps() {
    const logMat = new THREE.MeshLambertMaterial({ color: 0x6e4a2b });
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff9a30 });
    const glowMat = new THREE.SpriteMaterial({
      map: this._glowTexture('#ffb45c'),
      transparent: true, depthWrite: false,
    });
    this.campLights = [];
    CAMP_SITES.forEach((c, ci) => {
      const h = this.terrain.heightAt(c.x, c.z);
      // fire pit
      const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 0.5, 7), logMat);
      pit.position.set(c.x, h + 0.2, c.z);
      this.scene.add(pit);
      for (let i = 0; i < 5; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 5), logMat);
        log.position.set(c.x + Math.cos(i * 1.3) * 1.1, h + 0.42, c.z + Math.sin(i * 1.3) * 1.1);
        log.rotation.z = Math.PI / 2 + (i % 2) * 0.4;
        log.rotation.y = i * 1.3;
        this.scene.add(log);
      }
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.8, 5), fireMat);
      fire.position.set(c.x, h + 0.55, c.z);
      this.scene.add(fire);
      this.campFires = this.campFires || [];
      this.campFires.push({ fire, base: h + 0.55 });
      // light
      const light = new THREE.PointLight(0xff9a40, 0, 16, 2);
      light.position.set(c.x, h + 1.4, c.z);
      this.scene.add(light);
      this.campLights.push(light);
      const glow = new THREE.Sprite(glowMat);
      glow.scale.setScalar(3.4);
      glow.position.set(c.x, h + 0.9, c.z);
      this.scene.add(glow);
      // watch tower at some camps
      if (ci % 2 === 0) {
        const tw = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.2, 5), logMat);
          leg.position.set((i < 2 ? -1 : 1) * 0.9, 1.5, (i % 2 === 0 ? -1 : 1) * 0.9);
          tw.add(leg);
        }
        const plat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 2.6), logMat);
        plat.position.y = 3.1;
        tw.add(plat);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2, 1.2, 4), logMat);
        roof.position.y = 4.3;
        roof.rotation.y = Math.PI / 4;
        tw.add(roof);
        tw.position.set(c.x + 3.5, h, c.z + 1);
        this.scene.add(tw);
        this.colliders.push({ x: tw.position.x, z: tw.position.z, r: 1.6 });
      }
    });
  }

  _glowTexture(hex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, hex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  /** animate campfires + lights at night */
  update(dt, nightFactor) {
    if (!this.campFires) return;
    for (const f of this.campFires) {
      f.fire.position.y = f.base + Math.sin(performance.now() * 0.012 + f.base) * 0.12;
      f.fire.scale.y = 0.8 + Math.sin(performance.now() * 0.02 + f.base * 2) * 0.4;
    }
    if (this.campLights) {
      for (const l of this.campLights) l.intensity = 2.2 + nightFactor * 7;
    }
  }
}
