// ---------------------------------------------------------------------------
// Water plane with animated wave shader + sun glint.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { WORLD_HALF, WATER_LEVEL } from './terrain.js';

export class Water {
  constructor(scene) {
    this.mesh = this._build();
    scene.add(this.mesh);
  }

  _build() {
    const geo = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, 80, 80);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uDeep: { value: new THREE.Color(0x1a4a6e) },
        uShallow: { value: new THREE.Color(0x3f8fae) },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorld;
        varying vec2 vUv;
        void main(){
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w = sin(wp.x * 0.16 + uTime * 0.7) * 0.22
                  + sin(wp.z * 0.21 + uTime * 0.9) * 0.22;
          wp.y += w;
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform vec3 uDeep, uShallow;
        uniform float uTime;
        varying vec3 vWorld;
        varying vec2 vUv;
        void main(){
          vec3 n = normalize(vec3(
            sin(vWorld.x * 0.2 + uTime * 0.8) * 0.5,
            1.0,
            sin(vWorld.z * 0.25 + uTime * 1.1) * 0.5
          ));
          vec3 view = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(n, view), 0.0), 2.0);
          vec3 col = mix(uShallow, uDeep, fres * 0.85);
          vec3 refl = reflect(-uSunDir, n);
          float glint = pow(max(dot(refl, view), 0.0), 120.0);
          col += vec3(1.0, 0.92, 0.7) * glint * 1.6;
          float spark = pow(max(dot(n, view), 0.0), 8.0) * 0.08;
          col += vec3(0.7, 0.85, 1.0) * spark;
          gl_FragColor = vec4(col, 0.88);
        }`,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = WATER_LEVEL;
    mesh.name = 'water';
    return mesh;
  }

  update(dt, sunDir) {
    this.mesh.material.uniforms.uTime.value += dt;
    this.mesh.material.uniforms.uSunDir.value.copy(sunDir);
  }
}
