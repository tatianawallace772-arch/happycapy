// ---------------------------------------------------------------------------
// Player controller: ground / air / climb / glide / swim states, stamina,
// hearts, sword & bow combat, interactions.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { clamp, sat, damp, angleLerp } from '../core/utils.js';
import { audio } from '../core/audio.js';
import { WATER_LEVEL } from '../world/terrain.js';

export const CLIMB_STAMINA_PER_S = 13;
export const SPRINT_STAMINA_PER_S = 16;
export const AIM_STAMINA_PER_S = 11;

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.radius = 0.45;
    this.state = 'ground';
    this.onGround = true;
    this.invuln = 0;
    this.attackT = 0;
    this.combo = 0;
    this.comboWindow = 0;
    this.aiming = false;
    this.animT = 0;
    this.stepT = 0;
    this.climbStepT = 0;
    this.staminaDelay = 0;
    this.staminaOutWarn = false;
    this.swimSplashPlayed = false;
    this.isInside = false; // in a sanctuary interior

    // stats come from save
    const s = game.save;
    this.hearts = s.hearts;
    this.maxHearts = s.maxHearts;
    this.stamina = s.stamina;
    this.maxStamina = s.maxStamina;
    this.arrows = s.arrows;

    this._build();
    this.dead = false;
  }

  _build() {
    const g = new THREE.Group();
    const mat = (color, flat = true) => new THREE.MeshLambertMaterial({ color, flatShading: flat });
    const green = mat(0x2f7d3c), greenDark = mat(0x245c2e), skin = mat(0xf2c9a0), brown = mat(0x5b3a1e), white = mat(0xf4f4f4);
    const blade = mat(0xcfd8e0), gold = mat(0xd9a441), dark = mat(0x2a2a30);

    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.62, 6), green);
    legL.position.set(-0.16, 0.28, 0);
    const legR = legL.clone();
    legR.position.x = 0.16;
    const bootL = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.16, 6), brown);
    bootL.position.y = -0.3;
    legL.add(bootL); legR.add(bootL.clone());
    g.add(legL, legR);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.6, 8), green);
    torso.position.y = 0.78;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 8), brown);
    belt.position.y = 0.52;
    torso.add(belt);
    g.add(torso);

    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.52, 6), green);
    armL.position.set(-0.36, 0.82, 0);
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), skin);
    handL.position.y = -0.27;
    armL.add(handL);
    const armR = armL.clone();
    armR.position.x = 0.36;
    armR.add(handL.clone());
    g.add(armL, armR);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), skin);
    head.position.y = 1.28;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), mat(0xe8b13c));
    hair.scale.set(1.02, 0.95, 1.02);
    hair.position.y = 0.04;
    head.add(hair);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 7), green);
    hat.position.y = 0.28;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 8), greenDark);
    brim.position.y = 0.1;
    hat.add(brim);
    head.add(hat);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), dark);
    eyeL.position.set(-0.09, 0.02, 0.2);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.09;
    head.add(eyeL, eyeR);
    g.add(head);

    // --- weapons on back ---
    const sword = new THREE.Group();
    const swBlade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.85, 0.025), blade);
    swBlade.position.y = 0.45;
    const swGuard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), gold);
    swGuard.position.y = 0.06;
    const swHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.14, 6), dark);
    swHilt.position.y = -0.03;
    sword.add(swBlade, swGuard, swHilt);
    sword.position.set(0.2, 1.05, 0.26);
    sword.rotation.z = 0.35;
    g.add(sword);

    const shield = new THREE.Group();
    const shFace = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.05, 8), mat(0x7a4a2b));
    shFace.rotation.x = Math.PI / 2;
    const shEmblem = new THREE.Mesh(new THREE.CircleGeometry(0.13, 6), gold);
    shEmblem.rotation.x = Math.PI / 2;
    shEmblem.position.z = -0.03;
    shield.add(shFace, shEmblem);
    shield.position.set(-0.24, 1.0, 0.28);
    shield.rotation.y = Math.PI;
    g.add(shield);

    const bow = new THREE.Group();
    const bowArc = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.02, 5, 12, Math.PI), brown);
    bowArc.rotation.z = Math.PI;
    const bowStr = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 3), white);
    bowStr.rotation.z = Math.PI / 2;
    bow.add(bowArc, bowStr);
    bow.position.set(0, 1.15, 0.3);
    g.add(bow);

    this.mesh = g;
    this.limbs = { legL, legR, armL, armR, torso, head, sword, shield, bow };
    this.game.scene.add(this.mesh);
  }

  syncSave() {
    const s = this.game.save;
    s.hearts = this.hearts;
    s.maxHearts = this.maxHearts;
    s.stamina = this.stamina;
    s.maxStamina = this.maxStamina;
    s.arrows = this.arrows;
    s.pos = [this.pos.x, this.pos.y, this.pos.z];
    s.yaw = this.yaw;
  }

  spawn(x, z) {
    const h = this.game.terrain.heightAt(x, z);
    this.pos.set(x, Math.max(h, WATER_LEVEL) + 0.3, z);
    this.vel.set(0, 0, 0);
    this.state = 'ground';
    this.onGround = true;
  }

  teleport(x, y, z, yaw) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.state = 'ground';
  }

  restoreHealth(n) { this.hearts = clamp(this.hearts + n, 0, this.maxHearts); }
  addMaxHeart() { this.maxHearts = clamp(this.maxHearts + 1, 3, 12); this.hearts = this.maxHearts; }
  addMaxStamina() { this.maxStamina += 25; this.stamina = this.maxStamina; }

  damage(n, from) {
    if (this.invuln > 0 || this.dead || this.game.mode !== 'play') return;
    this.hearts -= n;
    this.invuln = 1.6;
    audio.hurt();
    this.game.camera.shake = 1.2;
    this.game.flashDamage();
    if (from) {
      const k = this.pos.clone().sub(from).normalize().multiplyScalar(6);
      this.vel.set(k.x, 4, k.z);
    }
    this.syncSave();
    if (this.hearts <= 0) {
      this.hearts = 0;
      this.dead = true;
      this.state = 'dead';
      this.game.onPlayerDeath();
    }
  }

  // -------------------------------------------------------------------------
  update(dt) {
    this.animT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.dead) { this._deadUpdate(dt); return; }

    const g = this.game, inp = g.input;
    const groundedFeet = this.groundHeight();

    // ---- water check ----
    const inWater = this.groundHeight() < WATER_LEVEL - 0.5 && this.pos.y < WATER_LEVEL - 0.3;

    // ---- stamina regen ----
    this.staminaDelay = Math.max(0, this.staminaDelay - dt);
    const draining = this.aiming || this.state === 'climb' || (inp.isDown('shift') && (this.state === 'ground' || this.state === 'swim'));
    if (!draining && this.staminaDelay <= 0 && !this.aiming) {
      this.stamina = clamp(this.stamina + 26 * dt, 0, this.maxStamina);
    }
    if (this.stamina <= 0.001 && this.staminaOutWarn) {
      this.staminaOutWarn = false;
    }

    // ---- interact target ----
    g.updateInteractables(this);

    // ---- attack / aim input ----
    if (this.attackT > 0) this._attackUpdate(dt);
    else if (inp.mouse.lmbPressed && !this.aiming && g.mode === 'play') this._startAttack();

    if (inp.mouse.rmb && this.arrows > 0 && !inp.isDown('tab') && g.mode === 'play') {
      if (!this.aiming) { this.aiming = true; audio.bowDraw(); g.startBulletTime(); }
    }
    if (this.aiming) this._aimUpdate(dt);
    if (this.aiming && (!inp.mouse.rmb || inp.mouse.lmbPressed || this.arrows <= 0 || this.stamina <= 0.001)) {
      this._fireArrow();
    }

    // ---- movement states ----
    const wish = this._wishDir();

    if (inWater && this.state !== 'climb') {
      this._swim(dt, wish);
    } else if (this.state === 'climb') {
      this._climb(dt, inp, wish);
    } else if (this.state === 'swim') {
      // exiting water
      this.state = 'ground'; this.vel.y = 0;
    } else if (!this.onGround && this.state !== 'dead') {
      this._air(dt, wish, inp);
    } else {
      this._ground(dt, wish, inp, groundedFeet);
    }

    // ---- climb check (from ground or air) ----
    if (this.state === 'ground' || this.state === 'air') {
      const climbHit = this._climbCandidate();
      if (climbHit && this.stamina > 1) {
        this.state = 'climb';
        this.climbHit = climbHit;
        this.onGround = false;
        audio.climbGrab();
        this.game.notifyHint('climb');
      }
    }

    // ---- prop collisions ----
    this._propCollide();

    // ---- sync mesh ----
    this._animate(dt);

    // footsteps
    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && this.state !== 'climb' && speed > 2) {
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = speed > 8 ? 0.28 : 0.45;
        audio.footsteps(speed > 8);
      }
    }
    this.syncSave();
  }

  _wishDir() {
    const inp = this.game.input;
    let ix = 0, iz = 0;
    if (inp.isDown('w') || inp.isDown('arrowup')) iz -= 1;
    if (inp.isDown('s') || inp.isDown('arrowdown')) iz += 1;
    if (inp.isDown('a') || inp.isDown('arrowleft')) ix -= 1;
    if (inp.isDown('d') || inp.isDown('arrowright')) ix += 1;
    const f = this.game.camera.forward, r = this.game.camera.right;
    const v = new THREE.Vector3().addScaledVector(f, iz).addScaledVector(r, ix);
    if (v.lengthSq() > 1) v.normalize();
    return v;
  }

  groundHeight() {
    const g = this.game;
    if (g.room) {
      const rh = g.room.groundHeight(this.pos.x, this.pos.z);
      return rh;
    }
    return g.terrain.heightAt(this.pos.x, this.pos.z);
  }

  _ground(dt, wish, inp, groundH) {
    const sprint = inp.isDown('shift');
    const target = sprint ? 10.4 : 6.0;
    const accel = 14;
    // horizontal
    this.vel.x = damp(this.vel.x, wish.x * target, accel, dt);
    this.vel.z = damp(this.vel.z, wish.z * target, accel, dt);
    if (wish.lengthSq() < 0.01) {
      this.vel.x = damp(this.vel.x, 0, 12, dt);
      this.vel.z = damp(this.vel.z, 0, 12, dt);
    }
    // align yaw to movement
    if (wish.lengthSq() > 0.01) {
      const targetYaw = Math.atan2(wish.x, wish.z);
      this.yaw = angleLerp(this.yaw, targetYaw, 1 - Math.exp(-10 * dt));
    }

    // ground snap
    this.pos.y = groundH + 0.01;
    this.vel.y = 0;
    this.onGround = true;

    if (sprint) { this.stamina = Math.max(0, this.stamina - SPRINT_STAMINA_PER_S * dt); this.staminaDelay = 0.5; }

    // jump
    if (inp.pressed(' ')) {
      this.vel.y = 9.4;
      this.onGround = false;
      this.state = 'air';
      audio.jump();
      this.game.effects.burst(this.pos.x, this.pos.y + 0.1, this.pos.z, { count: 6, color: 0xbfa06a, speed: 1.2, life: 0.4, size: 0.3, up: 0.6 });
    }
  }

  _air(dt, wish, inp) {
    const control = 3.0;
    this.vel.x = damp(this.vel.x, wish.x * 7.5, control, dt);
    this.vel.z = damp(this.vel.z, wish.z * 7.5, control, dt);
    this.vel.y -= 27 * dt;
    this.pos.addScaledVector(this.vel, dt);

    // landing
    const gh = this.groundHeight();
    if (this.pos.y <= gh) {
      const impact = -this.vel.y;
      this.pos.y = gh;
      this.vel.y = 0;
      this.onGround = true;
      this.state = 'ground';
      if (impact > 8) { audio.land(true); this.game.effects.burst(this.pos.x, this.pos.y, this.pos.z, { count: 12, color: 0xb8a080, speed: 2.5, life: 0.5, size: 0.4, up: 1 }); }
      else if (impact > 3) audio.land(false);
      return;
    }

    // glider
    if (inp.isDown(' ') && this.vel.y < 0) {
      this.state = 'glide';
      this._glide(dt, wish);
      return;
    }
    this.state = 'air';
  }

  _glide(dt, wish) {
    this.vel.y = Math.max(this.vel.y, -3.6);
    this.vel.x = damp(this.vel.x, wish.x * 9.5, 2.2, dt);
    this.vel.z = damp(this.vel.z, wish.z * 9.5, 2.2, dt);
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y <= this.groundHeight()) {
      this.pos.y = this.groundHeight();
      this.onGround = true;
      this.state = 'ground';
      audio.land(this.vel.y < -3);
      return;
    }
    // cancel on space release
    if (!this.game.input.isDown(' ')) { this.state = 'air'; }
    // little forward auto-drift
    this.pos.addScaledVector(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), dt * 0.8);
  }

  _climbCandidate() {
    const fwd = this.game.camera.forward;
    const origin = this.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
    const hit = this.game.terrain.raycast(origin, fwd, 1.7);
    if (!hit) return null;
    const n = this.game.terrain.normalAt(hit.point.x, hit.point.z);
    // steep enough?
    if (n.y > 0.55) return null;
    // surface near chest height or above feet
    if (hit.point.y < this.pos.y - 0.1 && n.y < 0.85) return null;
    // don't climb when we could just walk up
    const slope = this.game.terrain.slopeAt(this.pos.x, this.pos.z);
    if (slope < 0.85 && hit.point.y < this.pos.y + 0.6) return null;
    return { point: hit.point, normal: n };
  }

  _climb(dt, inp, wish) {
    // surface normal at current position
    let n = this.game.terrain.normalAt(this.pos.x, this.pos.z);
    if (n.y > 0.6) {
      // try the hit surface normal we stored
      if (this.climbHit) n = this.climbHit.normal;
    }
    if (n.y > 0.6) { this.state = 'air'; return; } // lost the wall

    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n).normalize();
    const screenUp = new THREE.Vector3().crossVectors(n, right).normalize();
    if (screenUp.y < 0) screenUp.negate();

    // camera-relative control: W moves up the wall, S down, A/D lateral
    const ix = (inp.isDown('a') || inp.isDown('arrowleft') ? -1 : 0) + (inp.isDown('d') || inp.isDown('arrowright') ? 1 : 0);
    const iz = (inp.isDown('w') || inp.isDown('arrowup') ? -1 : 0) + (inp.isDown('s') || inp.isDown('arrowdown') ? 1 : 0);
    const move = new THREE.Vector3();
    move.addScaledVector(right, ix);
    move.addScaledVector(screenUp, -iz);

    const spd = 4.1;
    const dx = move.x * spd * dt, dy = move.y * spd * dt, dz = move.z * spd * dt;
    this.pos.x += dx; this.pos.z += dz;

    // snap to surface
    const probe = this.pos.clone().add(new THREE.Vector3(0, 2.6, 0));
    const down = new THREE.Vector3(0, -1, 0);
    const hit = this.game.terrain.raycast(probe, down, 5.2);
    if (hit) {
      this.pos.y = hit.point.y + 0.5;
    } else {
      // top of wall reached: mantle up
      this.pos.y += dy;
      const aheadH = this.groundHeight() + 0.1;
      const topH = this.game.terrain.heightAt(this.pos.x, this.pos.z);
      if (this.pos.y >= topH - 0.4) {
        this.pos.y = topH + 0.05;
        this.state = 'ground';
        this.onGround = true;
        audio.land(false);
      }
      return;
    }

    // check if we reached the top (flat ground ahead at/above our y)
    const ahead = this.pos.clone().addScaledVector(this.game.camera.forward, 0.7);
    const aheadH = this.game.terrain.heightAt(ahead.x, ahead.z);
    if (aheadH >= this.pos.y - 0.35 && this.game.terrain.slopeAt(ahead.x, ahead.z) < 0.9 && dy >= 0) {
      this.pos.y = aheadH + 0.02;
      this.state = 'ground';
      this.onGround = true;
      audio.land(false);
      return;
    }

    // stamina
    this.stamina = Math.max(0, this.stamina - CLIMB_STAMINA_PER_S * dt);
    this.staminaDelay = 0.4;
    if (this.stamina <= 0.001 && !this.staminaOutWarn) {
      this.staminaOutWarn = true;
      audio.staminaOut();
      this.game.notify('You are out of stamina!');
    }
    if (this.stamina <= 0.001) {
      this.state = 'air';
      this.vel.set(0, -3, 0);
      return;
    }

    // climb sounds + particles
    this.climbStepT -= dt;
    if (this.climbStepT <= 0) { this.climbStepT = 0.7; audio.climbGrab(); this.game.effects.burst(this.pos.x, this.pos.y, this.pos.z, { count: 3, color: 0x9a8a6a, speed: 0.7, life: 0.35, size: 0.22, up: 0.4, gravity: 4 }); }

    // jump off
    if (inp.pressed(' ')) {
      const f = this.game.camera.forward;
      this.vel.set(f.x * 3.5, 6.5, f.z * 3.5);
      this.state = 'air';
      this.onGround = false;
      audio.jump();
    }
  }

  _swim(dt, wish) {
    this.state = 'swim';
    if (!this.swimSplashPlayed) {
      this.swimSplashPlayed = true;
      audio.waterSplash();
      this.game.effects.ring(this.pos.x, WATER_LEVEL, this.pos.z, 0x7fc4e8, 2.4);
    }
    const sprint = this.game.input.isDown('shift');
    const speed = sprint ? 8.2 : 4.6;
    this.vel.x = damp(this.vel.x, wish.x * speed, 4, dt);
    this.vel.z = damp(this.vel.z, wish.z * speed, 4, dt);
    this.pos.y = damp(this.pos.y, WATER_LEVEL - 0.5, 8, dt);
    this.pos.addScaledVector(this.vel, dt);
    if (sprint) { this.stamina = Math.max(0, this.stamina - 9 * dt); this.staminaDelay = 0.5; }
    // ripple
    if (Math.random() < 0.5) this.game.effects.sparkle(this.pos.x, WATER_LEVEL - 0.2, this.pos.z, 0x9fd4f0);
    // jump out toward shore
    if (this.game.input.pressed(' ')) {
      const f = this.game.camera.forward;
      const ahead = this.pos.clone().addScaledVector(f, 1.2);
      const ah = this.groundHeight();
      const aheadH = this.game.terrain.heightAt(ahead.x, ahead.z);
      if (aheadH > WATER_LEVEL - 0.2 || this.pos.y > WATER_LEVEL - 0.2) {
        this.vel.set(f.x * 5, 6.5, f.z * 5);
        this.state = 'air';
        this.swimSplashPlayed = false;
        audio.jump();
      }
    }
    // reached shallow
    const gh = this.groundHeight();
    if (gh > WATER_LEVEL - 0.45 && this.pos.y <= gh + 0.05) {
      this.state = 'ground';
      this.onGround = true;
      this.pos.y = gh;
      this.swimSplashPlayed = false;
    }
  }

  // -------------------------------------------------------------------------
  // combat
  // -------------------------------------------------------------------------
  _startAttack() {
    this.attackT = this.combo > 0 ? 0.3 : 0.26;
    this.attackPhase = 'wind';
    this.combo = (this.combo % 3) + 1;
    this.comboWindow = 0.55;
    audio.swordSwing(this.combo);
    const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.game.effects.slashFlash(this.pos.clone().add(dir.multiplyScalar(1.1)).add(new THREE.Vector3(0, 1.15, 0)), this.yaw, this.combo === 3);
    if (this.combo === 3) audio.swordSwing(3);
    this._attackHit(this.combo === 3 ? 2 : 1, this.combo === 3 ? 3.2 : 2.6);
  }

  _attackHit(dmg, range) {
    const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const origin = this.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
    for (const e of this.game.enemies) {
      if (e.dead) continue;
      const to = e.pos.clone().sub(origin);
      to.y = 0;
      const dist = to.length();
      if (dist < range && dir.angleTo(to.normalize()) < 1.25) {
        e.damage(dmg, this.pos.clone(), dir.clone());
      }
    }
    // watcher
    const w = this.game.watcher;
    if (w && !w.dead) {
      const to = w.pos.clone().sub(origin); to.y = 0;
      if (to.length() < range + 1.5 && dir.angleTo(to.normalize()) < 1.3) {
        w.damage(dmg * 0.5, this.pos.clone());
      }
    }
  }

  _attackUpdate(dt) {
    this.attackT -= dt;
    this.comboWindow -= dt;
    if (this.comboWindow <= 0) this.combo = 0;
    if (this.attackT <= 0) { this.attackT = 0; this.combo = 0; }
  }

  _aimUpdate(dt) {
    this.stamina = Math.max(0, this.stamina - AIM_STAMINA_PER_S * dt);
    this.staminaDelay = 0.5;
    if (this.stamina <= 0.001 && !this.staminaOutWarn) {
      this.staminaOutWarn = true;
      audio.staminaOut();
      this.game.notify('You are out of stamina!');
    }
  }

  _fireArrow() {
    this.aiming = false;
    this.game.endBulletTime();
    if (this.arrows <= 0) return;
    this.arrows -= 1;
    audio.arrowShot();
    const cam = this.game.camera.cam;
    const dir = cam.getWorldDirection(new THREE.Vector3()).normalize();
    const start = cam.position.clone().add(dir.clone().multiplyScalar(1.2));
    this.game.spawnArrow(start, dir, 62);
    this.syncSave();
  }

  // -------------------------------------------------------------------------
  // physics helpers
  // -------------------------------------------------------------------------
  _propCollide() {
    const colliders = this.game.colliders;
    if (!colliders) return;
    const r = this.radius;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.skip) continue;
      const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
      const rr = c.r + r;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (rr - d) / d;
        this.pos.x += dx * push;
        this.pos.z += dz * push;
      }
    }
  }

  _deadUpdate(dt) {
    this.vel.y -= 20 * dt;
    this.pos.addScaledVector(this.vel, dt);
    this.mesh.rotation.z += dt * 3;
    this.mesh.position.copy(this.pos).add(new THREE.Vector3(0, 0.6, 0));
  }

  // -------------------------------------------------------------------------
  // animation (procedural, no keyframes)
  // -------------------------------------------------------------------------
  _animate(dt) {
    const L = this.limbs;
    const t = this.animT;
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const moving = speed > 0.5;
    const runFactor = clamp(speed / 10, 0, 1);
    const phase = t * (moving ? 7 + runFactor * 5 : 0);

    // look direction
    this.mesh.rotation.y = this.yaw;

    if (this.state === 'climb') {
      const c = Math.sin(t * 6) * 0.35;
      L.armL.rotation.x = -1.6 + c;
      L.armR.rotation.x = -1.6 - c;
      L.legL.rotation.x = 0.7 + c;
      L.legR.rotation.x = 0.7 - c;
      L.torso.rotation.x = 0.25;
    } else if (this.state === 'glide') {
      L.armL.rotation.x = -2.4; L.armR.rotation.x = -2.4;
      L.armL.rotation.z = 0.9; L.armR.rotation.z = -0.9;
      L.legL.rotation.x = 0.3; L.legR.rotation.x = -0.3;
      L.torso.rotation.x = 0.18;
    } else if (this.state === 'swim') {
      const s = Math.sin(t * 8) * 0.7;
      L.armL.rotation.x = -1.8 + s; L.armR.rotation.x = -1.8 - s;
      L.legL.rotation.x = s; L.legR.rotation.x = -s;
    } else if (this.aiming) {
      L.armL.rotation.x = -1.7; L.armR.rotation.x = -1.7;
      L.armL.rotation.z = 0.35; L.armR.rotation.z = -0.35;
      L.torso.rotation.x = 0.12;
      L.head.rotation.y = 0;
    } else if (this.attackT > 0) {
      const prog = 1 - this.attackT / 0.28;
      const swing = Math.sin(prog * Math.PI);
      L.armR.rotation.x = -1.8 - swing * 2.2;
      L.armR.rotation.z = -0.5 + swing;
      L.armL.rotation.x = -0.2;
      L.torso.rotation.x = -swing * 0.4;
    } else {
      L.armR.rotation.x = Math.sin(phase) * 0.7 * runFactor;
      L.armL.rotation.x = Math.sin(phase + Math.PI) * 0.7 * runFactor;
      L.legR.rotation.x = Math.sin(phase + Math.PI) * 0.75 * runFactor;
      L.legL.rotation.x = Math.sin(phase) * 0.75 * runFactor;
      L.torso.rotation.x = 0;
      L.head.rotation.y = 0;
      L.armR.rotation.z = 0;
      L.armL.rotation.z = 0;
    }

    // bob
    const bob = moving && (this.state === 'ground') ? Math.abs(Math.sin(phase)) * 0.06 * runFactor : 0;
    this.mesh.position.set(this.pos.x, this.pos.y + bob + 0.12, this.pos.z);

    // invulnerability flicker
    this.mesh.visible = this.invuln > 0 ? Math.floor(t * 18) % 2 === 0 : true;
    // sword/bow visibility
    L.sword.visible = this.attackT > 0 || this.aiming;
    L.bow.visible = this.aiming;
    if (this.aiming) {
      // put bow in front of player
      L.bow.position.set(0.25, 1.35, 0.45);
      L.bow.rotation.set(0.15, 0.4, 0);
    } else {
      L.bow.position.set(0, 1.15, 0.3);
      L.bow.rotation.set(0, 0, 0);
    }
  }
}
