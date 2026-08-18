// ---------------------------------------------------------------------------
// Third-person orbit camera: mouse-relative look, scroll zoom, terrain
// clearance, shake. Owns the renderer camera.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { damp, clamp, lerp } from '../core/utils.js';

export class Camera {
  constructor(camera, terrain) {
    this.cam = camera;
    this.terrain = terrain;
    this.yaw = 0;
    this.pitch = 0.32;
    this.dist = 7.5;
    this.target = new THREE.Vector3();
    this.shake = 0;
    this.aiming = false;
    this.smoothing = 10;
  }

  update(dt, input, playerPos, aiming) {
    this.aiming = aiming;
    const sens = aiming ? 0.0016 : 0.0028;
    this.yaw -= input.mouse.dx * sens;
    this.pitch = clamp(this.pitch + input.mouse.dy * sens, -0.25, 1.25);
    if (input.mouse.wheel !== 0) {
      this.dist = clamp(this.dist + input.mouse.wheel * 1.2, 2.5, 16);
    }

    const targetDist = aiming ? 3.4 : this.dist;
    const targetPitch = aiming ? 0.12 : this.pitch;
    const pitch = damp(this._pitch ?? targetPitch, targetPitch, 8, dt);
    const dist = damp(this._dist ?? targetDist, targetDist, 8, dt);
    this._pitch = pitch;
    this._dist = dist;

    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(pitch) * dist,
      Math.sin(pitch) * dist,
      Math.cos(this.yaw) * Math.cos(pitch) * dist,
    );
    const eye = playerPos.clone().add(new THREE.Vector3(0, 1.65, 0)).add(offset);

    // keep camera above terrain (never clip through ground)
    const gh = this.terrain.heightAt(eye.x, eye.z);
    if (eye.y < gh + 0.35) eye.y = gh + 0.35;

    // smooth follow
    if (!this._eye) this._eye = eye.clone();
    const k = 1 - Math.exp(-this.smoothing * dt);
    this._eye.lerp(eye, k);
    this.cam.position.copy(this._eye);

    const look = playerPos.clone().add(new THREE.Vector3(0, 1.35, 0));
    this.cam.lookAt(look);

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.2);
      const s = this.shake * this.shake * 0.18;
      this.cam.position.x += (Math.random() - 0.5) * s;
      this.cam.position.y += (Math.random() - 0.5) * s;
    }

    // store camera-relative basis for player movement
    this.forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /** ray from camera through screen center (for bow aiming) */
  screenRay(clientX, clientY) {
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.cam);
    return ray;
  }
}
