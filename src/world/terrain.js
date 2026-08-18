// ---------------------------------------------------------------------------
// Procedural island terrain: Great Plateau, mountain, lake, desert, cliffs.
// Builds a heightfield + indexed BufferGeometry with vertex colors.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { createNoise2D, fbm, ridged, clamp, sat, smoothstep } from '../core/utils.js';

export const WORLD_HALF = 800;
export const WATER_LEVEL = 8;
export const CELL = 5;

export class Terrain {
  constructor() {
    this.noise = createNoise2D(20260818);
    this.N = Math.floor((WORLD_HALF * 2) / CELL) + 1; // 321
    this.heights = new Float32Array(this.N * this.N);
    this.normals = new Float32Array(this.N * this.N * 3);
    this._sampleAll();
    this._computeNormals();
    this.mesh = this._buildMesh();
  }

  // -------- height function (pure, deterministic) --------
  rawHeight(x, z) {
    const n = this.noise;
    let h = 11 * fbm(n, x * 0.0032 + 40, z * 0.0032 + 40, 4);
    h += 26 * Math.pow(ridged(n, x * 0.0016 + 9, z * 0.0016 + 9, 3), 2.2);

    // Mountain (north-west): tall peak with snow
    const md = Math.hypot(x - (-430), z - 330);
    h += 125 * Math.exp(-(md * md) / (2 * 150 * 150)) * (0.78 + 0.22 * fbm(n, x * 0.012, z * 0.012, 2));
    // sub-peaks on the mountain ridge
    h += 22 * Math.exp(-((x + 300) * (x + 300) + (z - 420) * (z - 420)) / (2 * 110 * 110));

    // Great Plateau (center-ish): flat top ~55, steep cliff ring
    const px = 70, pz = -10;
    const pd = Math.hypot(x - px, z - pz);
    const top = 1 - smoothstep(170, 198, pd);       // plateau body (sharp drop = cliffs)
    const rim = 1 - Math.abs(pd - 182) / 17;         // cliff ring boost
    h += 52 * top * (0.92 + 0.08 * fbm(n, x * 0.02, z * 0.02, 2)) + 12 * sat(rim);

    // Lake (south-east): bowl below water level
    const ld = Math.hypot(x - 160, z + 430);
    h -= 9 * Math.exp(-(ld * ld) / (2 * 130 * 130));
    // desert (east): drier lowland
    const dd = Math.hypot(x - 430, z - 470);
    h -= 8 * Math.exp(-(dd * dd) / (2 * 170 * 170));
    // small valley stream south
    const sd = Math.hypot(x - 60, z + 620);
    h -= 5 * Math.exp(-(sd * sd) / (2 * 60 * 60));

    h += 1.6 * fbm(n, x * 0.03, z * 0.03, 2);
    return clamp(h, 1.2, 170);
  }

  _sampleAll() {
    const N = this.N, off = WORLD_HALF;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const x = -off + j * CELL, z = -off + i * CELL;
        this.heights[i * N + j] = this.rawHeight(x, z);
      }
    }
  }

  _computeNormals() {
    const N = this.N, hs = this.heights, ns = this.normals;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const l = hs[i * N + Math.max(0, j - 1)];
        const r = hs[i * N + Math.min(N - 1, j + 1)];
        const u = hs[Math.max(0, i - 1) * N + j];
        const d = hs[Math.min(N - 1, i + 1) * N + j];
        const nx = (l - r) / (2 * CELL);
        const nz = (u - d) / (2 * CELL);
        let ny = 1;
        const inv = 1 / Math.hypot(nx, ny, nz);
        ns[(i * N + j) * 3] = nx * inv;
        ns[(i * N + j) * 3 + 1] = ny * inv;
        ns[(i * N + j) * 3 + 2] = nz * inv;
      }
    }
  }

  // -------- biome color --------
  _colorAt(x, z, h, nx, ny, nz) {
    const n = this.noise;
    const slope = 1 - ny; // 0 flat, 1 vertical
    const lakeDist = Math.hypot(x - 160, z + 430);
    const desertDist = Math.hypot(x - 430, z - 470);
    const plateauDist = Math.hypot(x - 70, z + 10);
    const c = new THREE.Color();

    if (h > 78) c.setHSL(0.58, 0.12, 0.93);                                   // snow
    else if (slope > 0.16) c.setHSL(0.08, 0.06, 0.34 + 0.1 * fbm(n, x * 0.02, z * 0.02, 2)); // rock
    else if (h < WATER_LEVEL + 1.8) c.setHSL(0.11, 0.35, 0.62);               // sand shore
    else if (desertDist < 220 && h < 20) c.setHSL(0.1, 0.4, 0.52);            // desert
    else {
      const g = 0.3 + 0.1 * fbm(n, x * 0.012, z * 0.012, 3);
      const forest = fbm(n, x * 0.006 + 55, z * 0.006 + 55, 3);
      const plat = smoothstep(120, 230, plateauDist);
      let hue = 0.27 + (forest - 0.5) * 0.05 - plat * 0.02;
      let sat2 = 0.42 - plat * 0.06;
      let li = 0.38 + g * 0.28 - sat(forest - 0.72) * 0.1 - plat * 0.05;
      // sprinkle variation
      if (forest > 0.68) { hue += 0.03; li -= 0.08; }
      if (lakeDist < 150) { hue += 0.02; li += 0.04; }
      c.setHSL(hue, sat2, li);
    }
    // subtle noise darkening for texture
    const dk = 0.94 + 0.1 * fbm(n, x * 0.05, z * 0.05, 2);
    c.multiplyScalar(dk);
    return c;
  }

  _buildMesh() {
    const N = this.N, off = WORLD_HALF;
    const pos = new Float32Array(N * N * 3);
    const col = new Float32Array(N * N * 3);
    const idx = [];
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const x = -off + j * CELL, z = -off + i * CELL;
        const h = this.heights[i * N + j];
        const k = (i * N + j) * 3;
        pos[k] = x; pos[k + 1] = h; pos[k + 2] = z;
        const nx = this.normals[k], ny = this.normals[k + 1], nz = this.normals[k + 2];
        const c = this._colorAt(x, z, h, nx, ny, nz);
        col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
        if (i < N - 1 && j < N - 1) {
          const a = i * N + j, b = a + 1, c2 = a + N, d2 = a + N + 1;
          idx.push(a, c2, b, b, c2, d2);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  // -------- sampling API --------
  heightAt(x, z) {
    const N = this.N, off = WORLD_HALF;
    const fx = (x + off) / CELL, fz = (z + off) / CELL;
    if (fx < 0 || fz < 0 || fx > N - 1 || fz > N - 1) return -50;
    const i = Math.floor(fz), j = Math.floor(fx);
    const tx = fx - j, tz = fz - i;
    const i0 = clamp(i, 0, N - 2), j0 = clamp(j, 0, N - 2);
    const h00 = this.heights[i0 * N + j0];
    const h10 = this.heights[i0 * N + j0 + 1];
    const h01 = this.heights[(i0 + 1) * N + j0];
    const h11 = this.heights[(i0 + 1) * N + j0 + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  normalAt(x, z) {
    const N = this.N, off = WORLD_HALF;
    const fx = (x + off) / CELL, fz = (z + off) / CELL;
    const i = clamp(Math.floor(fz), 0, N - 2), j = clamp(Math.floor(fx), 0, N - 2);
    const tx = clamp(fx - j, 0, 1), tz = clamp(fz - i, 0, 1);
    const g = (i, j) => {
      const k = (i * N + j) * 3;
      return [this.normals[k], this.normals[k + 1], this.normals[k + 2]];
    };
    const a = g(i, j), b = g(i, j + 1), c = g(i + 1, j), d = g(i + 1, j + 1);
    const out = new THREE.Vector3();
    out.set(
      (a[0] * (1 - tx) + b[0] * tx) * (1 - tz) + (c[0] * (1 - tx) + d[0] * tx) * tz,
      (a[1] * (1 - tx) + b[1] * tx) * (1 - tz) + (c[1] * (1 - tx) + d[1] * tx) * tz,
      (a[2] * (1 - tx) + b[2] * tx) * (1 - tz) + (c[2] * (1 - tx) + d[2] * tx) * tz,
    );
    return out.normalize();
  }

  slopeAt(x, z) {
    const n = this.normalAt(x, z);
    return Math.acos(clamp(n.y, -1, 1));
  }

  /** Raycast against the heightfield (used for climb detection & arrow impact). */
  raycast(origin, dir, maxDist) {
    const steps = Math.max(4, Math.ceil(maxDist / 2.5));
    const step = maxDist / steps;
    let t = 0;
    let above = true;
    for (let s = 0; s <= steps; s++) {
      const x = origin.x + dir.x * t;
      const z = origin.z + dir.z * t;
      const h = this.heightAt(x, z);
      const y = origin.y + dir.y * t;
      const nowAbove = y >= h;
      if (!nowAbove && s === 0) {
        // starts underground — hit at start
        return { point: new THREE.Vector3(x, h, z), distance: 0 };
      }
      if (!nowAbove && above) {
        // crossed: binary refine between previous step and now
        let lo = Math.max(0, t - step), hi = t;
        for (let k = 0; k < 7; k++) {
          const mid = (lo + hi) / 2;
          const ym = origin.y + dir.y * mid;
          const hm = this.heightAt(origin.x + dir.x * mid, origin.z + dir.z * mid);
          if (ym >= hm) lo = mid; else hi = mid;
        }
        return {
          point: new THREE.Vector3(origin.x + dir.x * lo, origin.y + dir.y * lo, origin.z + dir.z * lo),
          distance: lo,
        };
      }
      above = nowAbove;
      t += step;
    }
    return null;
  }
}
