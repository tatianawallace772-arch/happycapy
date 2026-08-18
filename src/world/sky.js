// ---------------------------------------------------------------------------
// Day / night cycle: gradient sky dome, sun, moon, stars, drifting clouds,
// dynamic directional light + fog. One day = DAY_LENGTH minutes.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { clamp, lerp, sat, smoothstep, createNoise2D, randRange, pick } from '../core/utils.js';
import { WORLD_HALF } from './terrain.js';

export const DAY_LENGTH = 5; // minutes per full day

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.time = 9.5; // hours, 0-24
    this.sunDir = new THREE.Vector3();
    this.nightFactor = 0;

    this.hemi = new THREE.HemisphereLight(0xbfd9ff, 0x5d6a3f, 1.0);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d0, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 20;
    this.sun.shadow.camera.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.fog = new THREE.Fog(0xcfe3f2, 60, 430);
    scene.fog = this.fog;

    this._buildDome();
    this._buildStars();
    this._buildCelestial();
    this._buildClouds();
  }

  _buildDome() {
    const geo = new THREE.SphereGeometry(WORLD_HALF * 1.6, 24, 12);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3f7fd0) },
        midColor: { value: new THREE.Color(0xa8d4ef) },
        botColor: { value: new THREE.Color(0xe8f2e2) },
        sunDir: { value: new THREE.Vector3(0, 1, 0) },
        sunColor: { value: new THREE.Color(0xfff0c0) },
        horizonGlow: { value: 1 },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main(){
          vec4 wp = modelMatrix * vec4(position,1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform vec3 topColor, midColor, botColor, sunDir, sunColor;
        uniform float horizonGlow;
        varying vec3 vWorld;
        void main(){
          vec3 dir = normalize(vWorld);
          float h = clamp(dir.y, -0.12, 1.0);
          vec3 col = mix(botColor, midColor, smoothstep(-0.12, 0.25, h));
          col = mix(col, topColor, smoothstep(0.2, 0.9, h));
          float sunAmt = pow(max(dot(dir, normalize(sunDir)), 0.0), 900.0) * 1.2;
          col += sunColor * sunAmt * horizonGlow;
          float glow = pow(max(dot(dir, normalize(sunDir)), 0.0), 14.0) * 0.35 * horizonGlow;
          col += sunColor * glow;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.dome.renderOrder = -10;
    this.scene.add(this.dome);
  }

  _buildStars() {
    const N = 1400;
    const pos = new Float32Array(N * 3);
    const rnd = createNoise2D(99);
    for (let i = 0; i < N; i++) {
      const theta = rnd(i * 3.7, i * 1.3) * Math.PI * 2;
      const phi = Math.acos(rnd(i * 2.1, i * 5.2) * 0.98);
      const r = WORLD_HALF * 1.5;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * 0.9 + 20;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false,
    }));
    this.stars.renderOrder = -9;
    this.scene.add(this.stars);
  }

  _buildCelestial() {
    const mk = (color, glow) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      grad.addColorStop(0, color);
      grad.addColorStop(glow ? 0.35 : 1, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, fog: false, depthWrite: false });
      const s = new THREE.Sprite(mat);
      s.scale.setScalar(60);
      return s;
    };
    this.sunSprite = mk('#fff3c4', true);
    this.sunSprite.position.set(0, 0, 0);
    this.scene.add(this.sunSprite);
    this.moonSprite = mk('#dfe8ff', true);
    this.moonSprite.scale.setScalar(34);
    this.moonSprite.visible = false;
    this.scene.add(this.moonSprite);
  }

  _buildClouds() {
    this.clouds = [];
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, flatShading: true });
    const rnd = createNoise2D(1234);
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const n = 2 + Math.floor(rnd(i, 5) * 3);
      for (let j = 0; j < n; j++) {
        const m = new THREE.Mesh(geo, mat);
        const s = 14 + rnd(i + j, j * 7) * 26;
        m.scale.set(s, s * 0.32, s * (0.7 + rnd(i, j) * 0.6));
        m.position.set((rnd(i + j * 3, 8) - 0.5) * s * 1.4, (rnd(j, i) - 0.5) * 3, (rnd(i, j * 11) - 0.5) * s);
        g.add(m);
      }
      g.position.set((rnd(i, 3) - 0.5) * WORLD_HALF * 1.7, 150 + rnd(i, 9) * 70, (rnd(i, 4) - 0.5) * WORLD_HALF * 1.7);
      this.scene.add(g);
      this.clouds.push({ group: g, speed: 1.5 + rnd(i, 2) * 3 });
    }
  }

  advance(dt) {
    this.time = (this.time + (dt / 60) * (24 / DAY_LENGTH)) % 24;
  }

  update() {
    const t = this.time;
    // sun elevation: rises 5:30, sets 18:30
    const theta = ((t - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(theta);
    const az = Math.cos(theta);
    this.sunDir.set(az, elev, 0.35).normalize();

    const day = sat(elev);
    const dusk = smoothstep(0.0, 0.12, Math.abs(elev)) * (1 - day);
    this.nightFactor = 1 - sat(day + dusk * 0.3);

    // ---- lighting intensities ----
    const sunI = Math.max(0, day) * 2.6 + dusk * 1.1;
    this.sun.intensity = sunI;
    this.sun.color.setHSL(0.09, sat(0.5 - day * 0.2), 0.7 + day * 0.3);
    this.sun.position.copy(this.sunDir).multiplyScalar(300);
    this.sun.target.position.set(0, 0, 0);
    this.hemi.intensity = 0.25 + day * 0.75 + dusk * 0.3;
    this.hemi.color.setHSL(0.58, 0.5 - day * 0.25, 0.55 + day * 0.3);
    this.hemi.groundColor.setHSL(0.25, 0.4, 0.12 + day * 0.16);

    // ---- sky colors ----
    const top = new THREE.Color(0x0b1026).lerp(new THREE.Color(0x3f7fd0), day).lerp(new THREE.Color(0x6a4a7a), dusk * 0.7);
    const mid = new THREE.Color(0x1a2244).lerp(new THREE.Color(0xa8d4ef), day).lerp(new THREE.Color(0xe08a5a), dusk);
    const bot = new THREE.Color(0x0c1020).lerp(new THREE.Color(0xe8f2e2), day).lerp(new THREE.Color(0xf0b060), dusk);
    const dom = this.dome.material.uniforms;
    dom.topColor.value.copy(top);
    dom.midColor.value.copy(mid);
    dom.botColor.value.copy(bot);
    dom.sunColor.value.setHSL(0.09, 0.6, 0.8 + day * 0.2);
    dom.horizonGlow.value = 0.6 + dusk * 2.4 + day * 0.5;

    // fog color: matches horizon-ish
    const fogC = new THREE.Color(0x0a0e1c).lerp(new THREE.Color(0xbfd9e8), day).lerp(new THREE.Color(0xd8925e), dusk);
    this.fog.color.copy(fogC);
    this.fog.near = 40 + day * 30;
    this.fog.far = 320 + day * 160;

    // ---- celestial sprites ----
    const sr = WORLD_HALF * 1.35;
    this.sunSprite.position.copy(this.sunDir).multiplyScalar(sr);
    this.sunSprite.visible = day > 0.02;
    this.sunSprite.material.opacity = clamp(day * 1.4, 0, 1);
    this.moonSprite.position.set(-az, -elev * 0.8, -0.5).normalize().multiplyScalar(sr);
    this.moonSprite.visible = this.nightFactor > 0.15;
    this.moonSprite.material.opacity = clamp(this.nightFactor * 1.5, 0, 1);
    this.stars.material.opacity = this.nightFactor * 0.9 * sat(elev + 0.1);

    // clouds tinted by light
    const cloudCol = new THREE.Color(0x223).lerp(new THREE.Color(0xffffff), day * 0.85).lerp(new THREE.Color(0xffb070), dusk * 0.8);
    for (const c of this.clouds) {
      c.group.children.forEach(m => { m.material.color.copy(cloudCol); });
    }
  }

  driftClouds(dt) {
    for (const c of this.clouds) {
      c.group.position.x += dt * c.speed * 0.7;
      if (c.group.position.x > WORLD_HALF * 1.8) c.group.position.x = -WORLD_HALF * 1.8;
    }
  }
}
