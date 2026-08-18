// ---------------------------------------------------------------------------
// World items: korok seeds, heart/rupee pickups, chests, arrows & laser
// projectiles, plus shrine puzzle objects (push orb, pedestal).
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { clamp, randRange } from '../core/utils.js';
import { audio } from '../core/audio.js';
import { WATER_LEVEL } from '../world/terrain.js';

// ===========================================================================
// Korok seed (spirit of the woods)
// ===========================================================================
export class Korok {
  constructor(game, x, z, { hidden = false } = {}) {
    this.game = game;
    this.pos = new THREE.Vector3(x, 0, z);
    this.collected = false;
    this.hidden = hidden;
    this.pulse = Math.random() * 10;
    const h = game.terrain.heightAt(x, z);
    this.pos.y = h + 0.5;

    const g = new THREE.Group();
    // seed: small leaf star
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0x7dffa8 }),
    );
    star.scale.set(1, 1.6, 1);
    g.add(star);
    if (hidden) {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.5, 0),
        new THREE.MeshLambertMaterial({ color: 0x8d8d96, flatShading: true }),
      );
      rock.scale.y = 0.7;
      rock.position.y = -0.2;
      this.rock = rock;
      g.add(rock);
      star.visible = false;
    }
    // glow
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(140,255,180,0.9)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: hidden ? 0 : 0.9 }));
    glow.scale.setScalar(1.4);
    glow.position.y = 0.1;
    g.add(glow);
    this.glow = glow;

    g.position.copy(this.pos);
    this.mesh = g;
    game.scene.add(this.mesh);
  }

  interactPrompt() { return this.hidden ? 'Lift the rock' : 'Collect'; }

  onInteract() {
    if (this.collected) return;
    this.collected = true;
    audio.korok();
    if (this.rock) {
      this.rock.visible = false;
      this.mesh.children[0].visible = true;
    }
    this.game.save.seedsFound.push([this.pos.x, this.pos.z]);
    const total = this.game.save.seedTotal;
    const found = this.game.save.seedsFound.length;
    this.game.notify(`You found a Seed Spirit! ${found} / ${total}`, 'korok');
    this.game.effects.burst(this.pos.x, this.pos.y, this.pos.z, { count: 26, color: 0x7dffa8, speed: 3, life: 1, size: 0.35 });
    this.game.effects.ring(this.pos.x, this.pos.y, this.pos.z, 0x7dffa8, 1.6);
    this.game.hud.pulse('seed');
    this.game.checkEnding();
  }

  update(dt) {
    if (this.collected) {
      this.mesh.visible = false;
      return;
    }
    this.pulse += dt;
    const y = this.pos.y + 0.4 + Math.sin(this.pulse * 2) * 0.15;
    this.mesh.position.y = y;
    this.mesh.rotation.y += dt * 1.4;
    this.glow.material.opacity = 0.55 + Math.sin(this.pulse * 3) * 0.3;
    if (Math.random() < dt * 4) {
      this.game.effects.sparkle(this.pos.x + randRange(-0.3, 0.3), y + 0.3, this.pos.z + randRange(-0.3, 0.3), 0x8affb4);
    }
  }
}

// ===========================================================================
// Heart / rupee pickups
// ===========================================================================
export class HeartPickup {
  constructor(game, x, y, z) {
    this.game = game;
    this.pos = new THREE.Vector3(x, y, z);
    this.taken = false;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xff5060 });
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat);
    l.position.set(-0.12, 0.05, 0);
    const r = l.clone(); r.position.x = 0.12;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.3, 4), mat);
    c.rotation.z = Math.PI / 4;
    c.position.y = -0.14;
    g.add(l, r, c);
    this.mesh = g;
    this.mesh.position.copy(this.pos);
    game.scene.add(this.mesh);
  }
  update(dt) {
    if (this.taken) return;
    this.mesh.position.y = this.pos.y + Math.sin(performance.now() * 0.004) * 0.12;
    this.mesh.rotation.y += dt * 1.5;
  }
  collect() {
    if (this.taken) return;
    this.taken = true;
    this.mesh.visible = false;
    audio.heartPickup();
    this.game.player.restoreHealth(1);
    this.game.notify('+1 Heart', 'heart');
    this.game.effects.burst(this.pos.x, this.pos.y, this.pos.z, { count: 8, color: 0xff6070, speed: 2, life: 0.5, size: 0.3 });
  }
}

export class RupeePickup {
  constructor(game, x, y, z) {
    this.game = game;
    this.pos = new THREE.Vector3(x, y, z);
    this.taken = false;
    const mat = new THREE.MeshLambertMaterial({ color: 0x40c8e8, flatShading: true, emissive: 0x105060 });
    this.mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mat);
    this.mesh.position.copy(this.pos);
    game.scene.add(this.mesh);
  }
  update(dt) {
    if (this.taken) return;
    this.mesh.rotation.y += dt * 2.4;
    this.mesh.position.y = this.pos.y + Math.sin(performance.now() * 0.005) * 0.1;
  }
  collect() {
    if (this.taken) return;
    this.taken = true;
    this.mesh.visible = false;
    audio.rupee();
    this.game.save.rupees += 1;
    this.game.notify('+1 Gem', 'rupee');
    this.game.effects.burst(this.pos.x, this.pos.y, this.pos.z, { count: 10, color: 0x60d8f0, speed: 2.2, life: 0.6, size: 0.3 });
  }
}

// ===========================================================================
// Treasure chest
// ===========================================================================
export class Chest {
  constructor(game, x, y, z, { big = false, kind = 'random', id = null } = {}) {
    this.game = game;
    this.pos = new THREE.Vector3(x, y, z);
    this.opened = false;
    this.big = big;
    this.kind = kind;
    this.id = id;
    if (id && (game.save.chestsOpened || []).includes(id)) {
      this.opened = true;
    }
    const s = big ? 1.5 : 1;
    const gold = new THREE.MeshLambertMaterial({ color: 0x8a5a24, flatShading: true });
    const gold2 = new THREE.MeshLambertMaterial({ color: 0xc8903a, flatShading: true });
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.1 * s, 0.62 * s, 0.75 * s), gold);
    base.position.y = 0.31 * s;
    g.add(base);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.1 * s, 0.34 * s, 0.75 * s), gold2);
    lid.position.y = 0.72 * s;
    g.add(lid);
    this.lid = lid;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.14 * s, 0.16 * s, 0.8 * s), new THREE.MeshLambertMaterial({ color: 0xd9a441 }));
    band.position.y = 0.6 * s;
    g.add(band);
    g.position.copy(this.pos);
    this.mesh = g;
    if (this.opened) {
      this.mesh.visible = false;
      this.lid.rotation.x = -1.9;
    }
    game.scene.add(this.mesh);
  }

  interactPrompt() { return this.opened ? null : 'Open chest'; }

  onInteract() {
    if (this.opened) return;
    this.opened = true;
    if (this.id) {
      this.game.save.chestsOpened = this.game.save.chestsOpened || [];
      this.game.save.chestsOpened.push(this.id);
    }
    audio.chestOpen();
    this.lid.rotation.x = -1.9;
    this.game.effects.burst(this.pos.x, this.pos.y + 0.9, this.pos.z, { count: 22, color: 0xffe8a0, speed: 3.5, life: 0.9, size: 0.4 });
    // loot
    if (this.kind === 'watcher') {
      for (let i = 0; i < 3; i++) this.game.spawnHeart(this.pos.x + randRange(-1, 1), this.pos.y + 1, this.pos.z + randRange(-1, 1));
      this.game.spawnRupee(this.pos.x + 1, this.pos.y + 1, this.pos.z);
      this.game.player.arrows += 10;
      this.game.notify('Watcher vanquished! +10 Arrows', 'loot');
      this.game.checkEnding();
    } else if (this.kind === 'shrine') {
      this.game.player.arrows = clamp(this.game.player.arrows + 5, 0, 99);
      this.game.notify('+5 Arrows', 'loot');
    } else if (this.kind === 'rupees') {
      for (let i = 0; i < 3; i++) this.game.spawnRupee(this.pos.x + randRange(-1, 1), this.pos.y + 1, this.pos.z + randRange(-1, 1));
    } else {
      const r = Math.random();
      if (r < 0.4) { for (let i = 0; i < 2; i++) this.game.spawnHeart(this.pos.x + randRange(-1, 1), this.pos.y + 1, this.pos.z + randRange(-1, 1)); }
      else if (r < 0.7) { for (let i = 0; i < 2; i++) this.game.spawnRupee(this.pos.x + randRange(-1, 1), this.pos.y + 1, this.pos.z + randRange(-1, 1)); }
      else { this.game.player.arrows = clamp(this.game.player.arrows + 5, 0, 99); this.game.notify('+5 Arrows', 'loot'); }
    }
  }
}

// ===========================================================================
// Push orb + pedestal (shrine puzzle)
// ===========================================================================
export class PushOrb {
  constructor(game, x, y, z, room) {
    this.game = game;
    this.room = room;
    this.pos = new THREE.Vector3(x, y, z);
    this.radius = 0.55;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffcf6a, emissive: 0x442200, flatShading: true });
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(this.radius, 1), mat);
    this.mesh.position.copy(this.pos);
    game.scene.add(this.mesh);
  }

  update(dt) {
    // room floor + gentle friction on existing velocity
    this.pos.x += (this.vx || 0) * dt * 0.6;
    this.pos.z += (this.vz || 0) * dt * 0.6;
    this.vx = (this.vx || 0) * (1 - dt * 3);
    this.vz = (this.vz || 0) * (1 - dt * 3);
    const floorY = this.room ? this.room.groundHeight(this.pos.x, this.pos.z) : this.game.terrain.heightAt(this.pos.x, this.pos.z);
    this.pos.y = floorY + this.radius;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y += dt * 0.8;
  }

  push(dx, dz) {
    this.pos.x += dx;
    this.pos.z += dz;
    // room wall push-out
    if (this.room) this.room.resolveCircle(this.pos, this.radius);
  }
}

export class Pedestal {
  constructor(game, x, y, z, room, onActivate) {
    this.game = game;
    this.pos = new THREE.Vector3(x, y, z);
    this.room = room;
    this.onActivate = onActivate;
    this.activated = false;
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.5, 8), new THREE.MeshLambertMaterial({ color: 0x8a8f99, flatShading: true }));
    base.position.y = 0.25;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.15, 8), new THREE.MeshBasicMaterial({ color: 0x2a4a8a }));
    plate.position.y = 0.55;
    this.plate = plate;
    g.add(base, plate);
    g.position.copy(this.pos);
    this.mesh = g;
    game.scene.add(this.mesh);
  }

  tryActivate(orb) {
    if (this.activated) return;
    const d = Math.hypot(orb.pos.x - this.pos.x, orb.pos.z - this.pos.z);
    if (d < 1.5) {
      this.activated = true;
      this.plate.material.color.setHex(0x40d0a0);
      audio.shrineChime();
      this.game.effects.burst(this.pos.x, this.pos.y + 1, this.pos.z, { count: 30, color: 0x40d0a0, speed: 3, life: 1, size: 0.4 });
      if (this.onActivate) this.onActivate();
    }
  }
}

// ===========================================================================
// Projectiles
// ===========================================================================
export class ArrowProjectile {
  constructor(game, pos, dir, speed) {
    this.game = game;
    this.pos = pos.clone();
    this.vel = dir.clone().multiplyScalar(speed);
    this.alive = true;
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4), new THREE.MeshLambertMaterial({ color: 0xcaa76a }));
    shaft.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 4), new THREE.MeshLambertMaterial({ color: 0xcfd8e0 }));
    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.35;
    g.add(shaft, tip);
    this.mesh = g;
    this.mesh.position.copy(this.pos);
    game.scene.add(this.mesh);
  }

  update(dt) {
    if (!this.alive) return;
    this.vel.y -= 24 * dt;
    const prev = this.pos.clone();
    this.pos.addScaledVector(this.vel, dt);
    // hit enemies
    for (const e of this.game.enemies) {
      if (e.dead) continue;
      if (this.pos.distanceTo(e.pos) < 1.1) {
        e.damage(1, prev, this.vel.clone().normalize());
        this._stick(prev, true);
        return;
      }
    }
    const w = this.game.watcher;
    if (w && !w.dead && this.pos.distanceTo(w.pos.clone().add(new THREE.Vector3(0, 3.2, 0))) < 1.6) {
      w.damage(2, prev); // eye-shot deals more
      this._stick(prev, true);
      return;
    }
    // terrain
    const gh = this.game.terrain.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y < gh || this.pos.length() > 1400) {
      this._stick(prev, false);
      return;
    }
    this.mesh.position.copy(this.pos);
    this.mesh.lookAt(this.pos.clone().add(this.vel));
  }

  _stick(at, hitEnemy) {
    this.alive = false;
    this.mesh.position.copy(at);
    audio.arrowThunk();
    if (hitEnemy) {
      this.game.effects.burst(at.x, at.y, at.z, { count: 8, color: 0xff8060, speed: 2, life: 0.4, size: 0.3 });
      this.game.effects.sparkle(at.x, at.y, at.z, 0xffd0a0);
    }
    // fade out after a while
    this.fadeT = 6;
  }

  lateUpdate(dt) {
    if (!this.alive && this.fadeT !== undefined) {
      this.fadeT -= dt;
      if (this.fadeT <= 0) {
        this.game.scene.remove(this.mesh);
        this.removed = true;
      }
    }
  }
}

export class BeamProjectile {
  constructor(game, pos, dir, speed, dmg, owner) {
    this.game = game;
    this.pos = pos.clone();
    this.vel = dir.clone().multiplyScalar(speed);
    this.dmg = dmg;
    this.alive = true;
    this.owner = owner;
    const mat = new THREE.MeshBasicMaterial({ color: 0xff3350 });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), mat);
    this.mesh.position.copy(this.pos);
    game.scene.add(this.mesh);
    this.trail = 0;
  }

  update(dt) {
    if (!this.alive) return;
    this.trail += dt;
    if (this.trail > 0.05) {
      this.trail = 0;
      this.game.effects.sparkle(this.pos.x, this.pos.y, this.pos.z, 0xff5566);
    }
    const prev = this.pos.clone();
    this.pos.addScaledVector(this.vel, dt);
    // hit player
    const p = this.game.player;
    if (!p.dead && this.pos.distanceTo(p.pos.clone().add(new THREE.Vector3(0, 1, 0))) < 1.2) {
      p.damage(this.dmg, prev);
      this._explode(prev);
      return;
    }
    const gh = this.game.terrain.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y < gh) {
      this._explode(prev);
      return;
    }
    this.mesh.position.copy(this.pos);
  }

  _explode(at) {
    this.alive = false;
    this.mesh.visible = false;
    audio.beamHit();
    this.game.effects.burst(at.x, at.y, at.z, { count: 16, color: 0xff4460, speed: 5, life: 0.5, size: 0.5 });
    this.game.effects.ring(at.x, at.y, at.z, 0xff4460, 2);
    this.game.camera.shake = 0.5;
  }

  lateUpdate(dt) {
    if (!this.alive) {
      this.fadeT = (this.fadeT || 0) + dt;
      if (this.fadeT > 1.2) {
        this.game.scene.remove(this.mesh);
        this.removed = true;
      }
    }
  }
}
