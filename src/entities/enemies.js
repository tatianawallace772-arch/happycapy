// ---------------------------------------------------------------------------
// Wildlings (goblin scouts) + the Watcher (mountain sentinel).
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { clamp, sat, randRange, pick } from '../core/utils.js';
import { audio } from '../core/audio.js';
import { WATER_LEVEL } from '../world/terrain.js';

// ===========================================================================
// Wildling
// ===========================================================================
export class Wildling {
  constructor(game, x, z, campCenter = null) {
    this.game = game;
    this.pos = new THREE.Vector3(x, 0, z);
    this.vel = new THREE.Vector3();
    this.hp = 3;
    this.maxHp = 3;
    this.dead = false;
    this.state = 'idle';
    this.stateT = 0;
    this.attackCd = 0;
    this.alertT = 0;
    this.animT = Math.random() * 10;
    this.campCenter = campCenter || new THREE.Vector3(x, 0, z);
    this.wpIdx = 0;
    this.growlT = 0;
    this._build();
    this.y = this.groundH();
    this.pos.y = this.y;
    this.game.scene.add(this.mesh);
    this.game.enemies.push(this);
  }

  _build() {
    const g = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: 0xb8483a, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: 0x7e2d24, flatShading: true });
    const bone = new THREE.MeshLambertMaterial({ color: 0xddd3b8, flatShading: true });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), skin);
    body.scale.set(1, 1.1, 0.9);
    body.position.y = 0.85;
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), skin);
    head.position.y = 1.55;
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 5), dark);
    earL.position.set(-0.22, 1.75, 0);
    earL.rotation.z = 0.4;
    const earR = earL.clone();
    earR.position.x = 0.22;
    earR.rotation.z = -0.4;
    g.add(head, earL, earR);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe14d }));
    eye.position.set(0, 1.58, 0.26);
    this.eye = eye;
    g.add(eye);

    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.4, 6), dark);
    legL.position.set(-0.18, 0.2, 0);
    const legR = legL.clone();
    legR.position.x = 0.18;
    g.add(legL, legR);
    this.legL = legL; this.legR = legR;

    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.5, 5), skin);
    armR.position.set(0.4, 0.95, 0);
    const club = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.8, 5), bone);
    club.position.y = -0.4;
    armR.add(club);
    g.add(armR);
    this.armR = armR;

    // hp bar sprite
    const c = document.createElement('canvas');
    c.width = 64; c.height = 8;
    this.hpCtx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    this.hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    this.hpSprite.scale.set(1.3, 0.16, 1);
    this.hpSprite.position.y = 2.15;
    this.hpSprite.visible = false;
    g.add(this.hpSprite);

    this.mesh = g;
  }

  groundH() {
    if (this.game.room) {
      const h = this.game.room.groundHeight(this.pos.x, this.pos.z);
      if (h > -1000) return h;
    }
    return this.game.terrain.heightAt(this.pos.x, this.pos.z);
  }

  losToPlayer() {
    const p = this.game.player.pos;
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = this.pos.x + (p.x - this.pos.x) * t;
      const z = this.pos.z + (p.z - this.pos.z) * t;
      const h = this.game.terrain.heightAt(x, z);
      const y = this.pos.y + (p.y - this.pos.y) * t;
      if (h > y + 0.6) return false;
    }
    return true;
  }

  damage(dmg, from, knockDir) {
    if (this.dead) return;
    this.hp -= dmg;
    this.alertT = 8;
    this.state = 'stagger';
    this.stateT = 0.5;
    audio.enemyHit();
    this.game.effects.burst(this.pos.x, this.pos.y + 1, this.pos.z, { count: 6, color: 0xff8060, speed: 2.5, life: 0.4, size: 0.3 });
    if (knockDir) {
      this.vel.x = knockDir.x * 3; this.vel.z = knockDir.z * 3; this.vel.y = 2;
    }
    this.game.save.wildlingsKilled = this.game.save.wildlingsKilled || 0;
    if (this.hp <= 0) {
      this.dead = true;
      this.state = 'dead';
      this.deathAt = this.animT;
      audio.enemyDie();
      this.game.save.wildlingsKilled += 1;
      this.game.effects.burst(this.pos.x, this.pos.y + 0.9, this.pos.z, { count: 22, color: 0xd0503a, speed: 4, life: 0.8, size: 0.45 });
      this.game.effects.burst(this.pos.x, this.pos.y + 0.9, this.pos.z, { count: 12, color: 0xffe8a0, speed: 2.5, life: 0.6, size: 0.3 });
      this.game.notify('Wildling defeated', 'enemy');
      // drops
      const r = Math.random();
      if (r < 0.35) this.game.spawnHeart(this.pos.x, this.pos.y + 1, this.pos.z);
      else if (r < 0.6) this.game.spawnRupee(this.pos.x, this.pos.y + 1, this.pos.z);
    }
  }

  update(dt) {
    if (this.dead) {
      this.animT += dt;
      this.mesh.rotation.z += dt * 4;
      const sink = Math.min(1.2, Math.max(0, this.animT - this.deathAt) * 0.5);
      this.mesh.position.y = this.pos.y - sink;
      this.mesh.position.x = this.pos.x;
      this.mesh.position.z = this.pos.z;
      return;
    }
    this.animT += dt;
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.stateT -= dt;
    this.growlT -= dt;

    const p = this.game.player;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const canSee = dist < 24 && this.losToPlayer();

    if (canSee) {
      this.alertT = Math.max(this.alertT, 6);
      if (this.growlT <= 0 && dist > 6) { this.growlT = 3 + Math.random() * 3; audio.enemyGrowl(); }
    }
    this.alertT = Math.max(0, this.alertT - dt);

    if (this.state === 'stagger') {
      this.vel.y -= 16 * dt;
      this.pos.addScaledVector(this.vel, dt);
      this.pos.y = Math.max(this.groundH(), this.pos.y);
      if (this.stateT <= 0) this.state = this.alertT > 0 ? 'chase' : 'idle';
      this._syncMesh();
      return;
    }

    const target = this.alertT > 0 && !this.game.player.dead ? p.pos : null;

    if (target && dist > 1.8) {
      // chase
      this.state = 'chase';
      const dir = new THREE.Vector2(dx, dz).normalize();
      const spd = 3.4;
      this.pos.x += dir.x * spd * dt;
      this.pos.z += dir.y * spd * dt;
      this._face(this.pos.x + dir.x, this.pos.z + dir.y);
      if (dist < 2.4 && this.attackCd <= 0) {
        this.state = 'windup';
        this.stateT = 0.5;
      }
    } else if (target && dist <= 1.8) {
      this.state = 'windup';
      this.stateT = 0.5;
    } else {
      // patrol
      this.state = 'patrol';
      const wp = this._waypoint();
      const wx = wp.x - this.pos.x, wz = wp.z - this.pos.z;
      const wd = Math.hypot(wx, wz);
      if (wd > 0.8) {
        const dir = new THREE.Vector2(wx, wz).normalize();
        const spd = 1.1;
        this.pos.x += dir.x * spd * dt;
        this.pos.z += dir.y * spd * dt;
        this._face(this.pos.x + dir.x, this.pos.z + dir.y);
      } else if (Math.random() < dt * 0.4) {
        this.wpIdx = (this.wpIdx + 1) % 4;
        this._waypoint(true);
      }
    }

    // windup → strike
    if (this.state === 'windup' && this.stateT <= 0) {
      this.state = 'strike';
      this.stateT = 0.35;
      audio.swordSwing(1);
    }
    if (this.state === 'strike') {
      if (this.stateT <= 0) {
        this.state = 'chase';
        this.attackCd = 1.5;
      } else if (this.stateT < 0.3) {
        // strike moment: once
        if (!this._struck) {
          this._struck = true;
          const pd = p.pos.clone().sub(this.pos);
          pd.y = 0;
          if (pd.length() < 2.3) {
            p.damage(1, this.pos.clone());
          }
        }
      } else {
        this._struck = false;
      }
    }

    // gravity/ground
    this.pos.y = this.groundH();
    // stay inside sanctuary rooms
    if (this.game.room) this.game.room.resolveCircle(this.pos, 0.5);
    if (this.game.player.pos.y > this.pos.y + 20 && Math.random() < dt * 0.2) {
      this.pos.set(this.campCenter.x + randRange(-6, 6), this.groundH(), this.campCenter.z + randRange(-6, 6));
    }
    this._syncMesh();
  }

  _waypoint(force = false) {
    const a = this.wpIdx * Math.PI / 2;
    const wp = new THREE.Vector3(this.campCenter.x + Math.cos(a) * 6, 0, this.campCenter.z + Math.sin(a) * 6);
    return wp;
  }

  _face(x, z) {
    const t = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.mesh.rotation.y = t;
  }

  _syncMesh() {
    this.mesh.position.set(this.pos.x, this.pos.y, this.pos.z);
    const t = this.animT;
    if (this.state === 'patrol') {
      const ph = Math.sin(t * 4) * 0.4;
      this.legL.rotation.x = ph; this.legR.rotation.x = -ph;
      this.armR.rotation.x = -ph * 0.6;
    } else if (this.state === 'chase') {
      const ph = Math.sin(t * 9) * 0.6;
      this.legL.rotation.x = ph; this.legR.rotation.x = -ph;
      this.armR.rotation.x = 1.4 + Math.sin(t * 9) * 0.3;
    } else if (this.state === 'windup') {
      this.armR.rotation.x = -2.4;
      this.eye.material.color.setHex(0xff3333);
    } else if (this.state === 'strike') {
      this.armR.rotation.x = 2.6;
      this.eye.material.color.setHex(0xffe14d);
    } else {
      this.armR.rotation.x = -0.6;
    }
    // hp bar
    if (this.hp < this.maxHp && this.state !== 'idle') {
      this.hpSprite.visible = true;
      const c = this.hpCtx;
      c.clearRect(0, 0, 64, 8);
      c.fillStyle = '#222';
      c.fillRect(0, 0, 64, 8);
      c.fillStyle = '#e04040';
      c.fillRect(1, 1, 62 * (this.hp / this.maxHp), 6);
      this.hpSprite.material.map.needsUpdate = true;
      this.hpSprite.material.rotation = this.mesh.rotation.y;
    }
  }
}

// ===========================================================================
// The Watcher — a guardian-like sentinel with a sweeping laser eye
// ===========================================================================
export class Watcher {
  constructor(game, site) {
    this.game = game;
    this.pos = new THREE.Vector3(site.x, 0, site.z);
    this.pos.y = game.terrain.heightAt(site.x, site.z);
    this.hp = 14;
    this.maxHp = 14;
    this.dead = false;
    this.state = 'idle'; // idle -> lock -> fire -> recover
    this.stateT = 2;
    this.headYaw = 0;
    this.beams = [];
    this._build();
    game.scene.add(this.mesh);
  }

  _build() {
    const g = new THREE.Group();
    const stone = new THREE.MeshLambertMaterial({ color: 0x3f4a56, flatShading: true });
    const glowM = new THREE.MeshBasicMaterial({ color: 0x66e0ff });

    // legs
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.6, 6), stone);
      leg.position.set(Math.cos(a) * 1.4, 1.3, Math.sin(a) * 1.4);
      leg.rotation.z = Math.cos(a) * 0.35;
      leg.rotation.x = Math.sin(a) * -0.35;
      g.add(leg);
    }
    // body
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), stone);
    body.position.y = 3.1;
    body.scale.set(1, 0.75, 1);
    g.add(body);
    // head
    const head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), stone);
    skull.scale.set(1, 1.25, 1);
    head.add(skull);
    // eye
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), glowM);
    eye.position.set(0, 0.1, 0.62);
    this.eye = eye;
    head.add(eye);
    head.position.y = 4.9;
    this.head = head;
    g.add(head);

    this.mesh = g;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = Math.PI * 0.3;

    // hp bar canvas sprite (big)
    const c = document.createElement('canvas');
    c.width = 256; c.height = 12;
    this.hpCtx = c.getContext('2d');
    this.hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false,
    }));
    this.hpSprite.scale.set(3.4, 0.16, 1);
    this.hpSprite.position.y = 6.6;
    this.hpSprite.visible = false;
    g.add(this.hpSprite);
  }

  losToPlayer() {
    const p = this.game.player.pos;
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = this.pos.x + (p.x - this.pos.x) * t;
      const z = this.pos.z + (p.z - this.pos.z) * t;
      const h = this.game.terrain.heightAt(x, z);
      const y = 3.6 + (p.y - 3.6) * t;
      if (h > y - 0.4) return false;
    }
    return true;
  }

  damage(dmg, from) {
    if (this.dead) return;
    this.hp -= dmg;
    audio.enemyHit();
    this.game.effects.burst(this.pos.x, this.pos.y + 4.6, this.pos.z, { count: 8, color: 0x66e0ff, speed: 3, life: 0.5, size: 0.35 });
    if (this.hp <= 0) {
      this.dead = true;
      this.state = 'dead';
      audio.guardianDeath();
      this.game.save.watcherDead = true;
      this.game.effects.burst(this.pos.x, this.pos.y + 3.5, this.pos.z, { count: 60, color: 0x66e0ff, speed: 6, life: 1.4, size: 0.6 });
      this.game.effects.burst(this.pos.x, this.pos.y + 3.5, this.pos.z, { count: 30, color: 0xffaa40, speed: 5, life: 1.2, size: 0.5 });
      this.game.spawnChest(this.pos.x + 1.5, this.pos.y + 0.4, this.pos.z, 'watcher');
      this.game.checkEnding();
    }
  }

  update(dt) {
    this.stateT -= dt;
    if (this.dead) {
      this.mesh.rotation.x += dt * 0.6;
      this.mesh.position.y = this.pos.y - Math.min(1.5, -this.stateT * 0.2);
      return;
    }

    const p = this.game.player;
    const toP = new THREE.Vector3(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z);
    const dist = toP.length();
    const angleToP = Math.atan2(toP.x, toP.z);
    const canSee = dist < 90 && this.losToPlayer();

    if (this.state === 'idle') {
      // slow scan
      this.headYaw = Math.sin(this.animT || (this.animT = 0)) * 1.1;
      this.animT += dt;
      this.head.rotation.y = this.headYaw + this.mesh.rotation.y * 0.4;
      if (canSee) {
        this.state = 'lock';
        this.stateT = 1.15;
        this.lockAngle = angleToP;
        audio.beamWarning();
      }
    } else if (this.state === 'lock') {
      this.head.rotation.y = angleToP;
      this.eye.material.color.setHex(0xff3340);
      const prog = 1 - this.stateT / 1.15;
      if (this.stateT <= 0) {
        this.state = 'fire';
        this.stateT = 0.15;
        audio.beamFire();
        this.game.spawnBeam(
          this.pos.clone().add(new THREE.Vector3(0, 4.7, 0)),
          new THREE.Vector3(Math.sin(angleToP), 0, Math.cos(angleToP)),
          46, 2, this,
        );
        this.game.camera.shake = 0.7;
      } else if (Math.random() < dt * 5) {
        // electric crackle particles on eye
        this.game.effects.sparkle(this.pos.x + Math.sin(angleToP) * 0.9, this.pos.y + 4.7, this.pos.z + Math.cos(angleToP) * 0.9, 0xff5566);
      }
    } else if (this.state === 'fire') {
      this.eye.material.color.setHex(0xffaa40);
      if (this.stateT <= 0) {
        this.state = 'recover';
        this.stateT = 3.0;
      }
    } else if (this.state === 'recover') {
      this.eye.material.color.setHex(0x66e0ff);
      this.headYaw += dt * 1.5;
      this.head.rotation.y = Math.sin(this.animT) * 0.6;
      this.animT += dt;
      if (this.stateT <= 0) this.state = 'idle';
    }

    // watcher head faces player if close
    if (dist < 6 && this.state !== 'lock') {
      this.head.rotation.y = angleToP;
    }

    // hp bar
    if (this.hp < this.maxHp && !this.dead) {
      this.hpSprite.visible = true;
      const c = this.hpCtx;
      c.clearRect(0, 0, 256, 12);
      c.fillStyle = '#102030';
      c.fillRect(0, 0, 256, 12);
      c.fillStyle = '#e04040';
      c.fillRect(2, 2, 252 * (this.hp / this.maxHp), 8);
      this.hpSprite.material.map.needsUpdate = true;
    }
  }
}
