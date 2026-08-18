// ---------------------------------------------------------------------------
// Sanctuaries (shrines): glowing exterior doors + interiors with puzzles.
// Also the Resurrection Chamber where the hero wakes up.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { clamp, randRange } from '../core/utils.js';
import { audio } from '../core/audio.js';
import { PushOrb, Pedestal, Chest } from '../entities/worlditems.js';
import { Wildling } from '../entities/enemies.js';

const FLOOR_Y = -500;
const ROOM = 44;       // interior size
const WALL_H = 12;
const WALL_T = 1;

function rect(x1, z1, x2, z2, y0, y1) { return { x1, z1, x2, z2, y0, y1 }; }

// ===========================================================================
// Sanctuary exterior
// ===========================================================================
export class Sanctuary {
  constructor(game, index, site) {
    this.game = game;
    this.index = index;
    this.site = site;
    this.x = site.x;
    this.z = site.z;
    this.cleared = game.save.sanctuaries.includes(index);
    this._build();
  }

  get y() { return this.game.terrain.heightAt(this.x, this.z); }

  _build() {
    const h = this.y;
    const g = new THREE.Group();
    const stone = new THREE.MeshLambertMaterial({ color: 0x9aa0ad, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: 0x4a5058, flatShading: true });
    const glow = new THREE.MeshBasicMaterial({ color: 0x4ac8ff });

    // platform
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 6.2, 1.2, 8), stone);
    plat.position.y = 0.6;
    g.add(plat);
    // arch
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.55, 6, 10, Math.PI), stone);
    arch.rotation.z = Math.PI;
    arch.position.y = 2.9;
    g.add(arch);
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 3.4, 7), dark);
    p1.position.set(-2.2, 1.7, 0);
    const p2 = p1.clone();
    p2.position.x = 2.2;
    g.add(p1, p2);
    // glowing door
    const door = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.4), glow);
    door.position.y = 2.7;
    g.add(door);
    this.doorGlow = door;
    g.position.set(this.x, h, this.z);
    this.mesh = g;
    this.game.scene.add(this.mesh);

    // beacon of light (BotW shrine beam)
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.9, 190, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
    );
    beam.position.set(this.x, h + 95, this.z);
    this.game.scene.add(beam);
    this.beam = beam;
    this.beamPulse = 0;

    this.game.colliders.push({ x: this.x, z: this.z, r: 4.6 });
  }

  interactPrompt() { return this.cleared ? 'Enter sanctuary (cleared)' : 'Enter sanctuary'; }

  onInteract() {
    audio.uiClick();
    this.game.enterSanctuary(this.index);
  }

  update(dt) {
    this.beamPulse += dt;
    this.beam.material.opacity = 0.18 + Math.sin(this.beamPulse * 2.4) * 0.08;
    this.doorGlow.material.color.setHex(this.cleared ? 0x40d0a0 : 0x4ac8ff);
    this.beam.material.color.setHex(this.cleared ? 0x40d0a0 : 0x7fd8ff);
  }
}

// ===========================================================================
// Shrine interior room (built off-world at y = -500)
// ===========================================================================
export class ShrineRoom {
  constructor(game, index, site) {
    this.game = game;
    this.index = index;
    this.site = site;
    this.baseX = 2100 + index * 90;
    this.baseZ = 2400;
    this.isChamber = false;
    this.cleared = game.save.sanctuaries.includes(index);
    this.rects = [];
    this.colliders = [];
    this.gates = [];       // {aabb, active, mesh, openT}
    this.pads = [];
    this.mirrors = [];
    this.solvedT = 0;
    this._build();
  }

  _wallSegment(x1, z1, x2, z2, skip = false) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.ceil(len / 4));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const cx = x1 + (x2 - x1) * t;
      const cz = z1 + (z2 - z1) * t;
      const c = { x: this.baseX + cx, z: this.baseZ + cz, r: 1.1, skip };
      this.colliders.push(c);
    }
  }

  _addRect(x1, z1, x2, z2, y0, y1, mesh = null) {
    const r = rect(x1, z1, x2, z2, y0, y1);
    r.mesh = mesh;
    this.rects.push(r);
  }

  _buildBox(w, d, h, x, z, y, mat, name) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(this.baseX + x, FLOOR_Y + y, this.baseZ + z);
    this.game.scene.add(m);
    if (name) m.name = name;
    return m;
  }

  _build() {
    const game = this.game;
    const stone = new THREE.MeshLambertMaterial({ color: 0x8f96a3, flatShading: true });
    const floorMat = new THREE.MeshLambertMaterial({ color: 0x6d7482, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: 0x3c424c, flatShading: true });
    const gold = new THREE.MeshLambertMaterial({ color: 0xc8903a, flatShading: true });

    // floor
    this._buildBox(ROOM, ROOM, 1.5, 0, 0, -0.75, floorMat, 'floor');
    this._addRect(-ROOM / 2, -ROOM / 2, ROOM / 2, ROOM / 2, FLOOR_Y, FLOOR_Y);
    // ceiling
    this._buildBox(ROOM, ROOM, 1.5, 0, 0, WALL_H + 0.75, dark, 'ceiling');
    this.ceilingY = FLOOR_Y + WALL_H;

    // walls: doorway on north wall (entrance, x -4..4) and south wall (altar, x -4..4)
    const H = WALL_H / 2;
    this._wallSegment(-ROOM / 2, -ROOM / 2, -ROOM / 2, ROOM / 2); // west
    this._wallSegment(ROOM / 2, -ROOM / 2, ROOM / 2, ROOM / 2);   // east
    this._wallSegment(-ROOM / 2, -ROOM / 2, ROOM / 2, -ROOM / 2); // north
    this._wallSegment(-ROOM / 2, ROOM / 2, ROOM / 2, ROOM / 2);   // south
    const buildWall = (x, z, w, d, name) => this._buildBox(w, d, WALL_H, x, z, H, stone, name);
    // north wall: two segments flanking the entrance doorway
    buildWall(-13, -ROOM / 2 + WALL_T / 2, 18, WALL_T, 'wallNa');
    buildWall(13, -ROOM / 2 + WALL_T / 2, 18, WALL_T, 'wallNb');
    // south wall: two segments flanking the altar doorway
    buildWall(-13, ROOM / 2 - WALL_T / 2, 18, WALL_T, 'wallSa');
    buildWall(13, ROOM / 2 - WALL_T / 2, 18, WALL_T, 'wallSb');
    // west + east full walls
    buildWall(-ROOM / 2 + WALL_T / 2, 0, WALL_T, ROOM, 'wallW');
    buildWall(ROOM / 2 - WALL_T / 2, 0, WALL_T, ROOM, 'wallE');

    // doorway edge collision posts
    for (const dz of [-ROOM / 2, ROOM / 2]) {
      this._wallSegment(-4, dz, -4, dz + (dz < 0 ? WALL_T : -WALL_T));
      this._wallSegment(4, dz, 4, dz + (dz < 0 ? WALL_T : -WALL_T));
    }

    // decorative pillars
    for (const [px, pz] of [[-14, -12], [14, -12], [-14, 12], [14, 12]]) {
      this._buildBox(1.4, 1.4, 8, px, pz, 4, dark, 'pillar');
      this.colliders.push({ x: this.baseX + px, z: this.baseZ + pz, r: 1.1 });
    }

    // lantern lights
    for (const [lx, lz] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) {
      const light = new THREE.PointLight(0x7fd8ff, 60, 20, 2);
      light.position.set(this.baseX + lx, FLOOR_Y + 6, this.baseZ + lz);
      game.scene.add(light);
      this.lanternLights = this.lanternLights || [];
      this.lanternLights.push(light);
    }

    // entrance pad
    this.entrancePad = new THREE.Mesh(new THREE.CircleGeometry(1.4, 8), new THREE.MeshBasicMaterial({ color: 0x2a4a8a, transparent: true, opacity: 0.9 }));
    this.entrancePad.rotation.x = -Math.PI / 2;
    this.entrancePad.position.set(this.baseX, FLOOR_Y + 0.05, this.baseZ - ROOM / 2 + 2);
    game.scene.add(this.entrancePad);

    // ---- altar alcove (west) ----
    const altarBase = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 1.1, 8), gold);
    altarBase.position.set(this.baseX, FLOOR_Y + 0.55, this.baseZ + ROOM / 2 - 4);
    game.scene.add(altarBase);
    this.altarOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe9a0 }),
    );
    this.altarOrb.position.set(this.baseX, FLOOR_Y + 1.55, this.baseZ + ROOM / 2 - 4);
    game.scene.add(this.altarOrb);
    this.colliders.push({ x: this.baseX, z: this.baseZ + ROOM / 2 - 4, r: 1.9 });

    // leave statue (interact to exit) near entrance
    this._buildStatue(-ROOM / 2 + 5, -ROOM / 2 + 6);
    this.game.interactables.push({
      x: this.baseX - ROOM / 2 + 5, z: this.baseZ - ROOM / 2 + 6, room: this,
      interactPrompt: () => 'Leave sanctuary',
      onInteract: () => this.game.leaveRoom(),
    });

    // altar: receive the spirit orb
    this.game.interactables.push({
      x: this.baseX, z: this.baseZ + ROOM / 2 - 4, room: this,
      interactPrompt: () => this.cleared ? 'The sanctuary is complete' : 'Receive the Spirit Orb',
      onInteract: () => { if (!this.cleared) this.collectOrb(); },
    });

    // chest (appears after puzzle solved)
    this.chest = null;

    // ---- puzzle-specific ----
    const midX = ROOM / 2 - 8; // main room center offset
    this._buildPuzzle(midX);

    // gates
    for (const g of this.gates) this._addGateMeshes(g);

    if (this.cleared) this._setClearedVisuals();
  }

  _buildStatue(x, z) {
    const g = new THREE.Group();
    const stone = new THREE.MeshLambertMaterial({ color: 0x6e7684, flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.4, 8), stone);
    base.position.y = 0.2;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.4, 8), stone);
    body.position.y = 1.05;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), stone);
    head.position.y = 1.9;
    const arms = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.18, 0.4), stone);
    arms.position.y = 1.25;
    arms.rotation.x = -0.4;
    g.add(base, body, head, arms);
    g.position.set(this.baseX + x, FLOOR_Y, this.baseZ + z);
    this.game.scene.add(g);
    this.leaveStatue = g;
    this.colliders.push({ x: g.position.x, z: g.position.z, r: 0.9 });
  }

  _buildPuzzle(midX) {
    const game = this.game;
    const gz = this.baseZ, gx = this.baseX;
    const dark = new THREE.MeshLambertMaterial({ color: 0x2e343d, flatShading: true });

    // gate helper: blocks the south doorway at (0, 16) local
    const makeGate = () => {
      const gate = { x: 0, z: 16, r: 4.2, active: !this.cleared, openT: 0 };
      this.gates.push(gate);
      return gate;
    };

    if (this.index === 0) {
      // ---- MOTION: push the orb onto the pedestal ----
      this.orb = new PushOrb(game, gx + 0, FLOOR_Y + 0.55, gz - 6, this);
      this.pedestal = new Pedestal(game, gx + 0, FLOOR_Y, gz + 8, this, () => {
        const gate = this.gates[0];
        this._openGateVisual(gate);
        gate.openT = 1e9;
        audio.shrineComplete();
        this.game.notify('The gate opens!', 'quest');
      });
      this.pedestal.mesh.position.y = FLOOR_Y;
      makeGate();
    } else if (this.index === 1) {
      // ---- TIMING: stand on pads to open timed gates ----
      const padMat = new THREE.MeshBasicMaterial({ color: 0x8a3a4a, transparent: true, opacity: 0.85 });
      const mkPad = (px, pz) => {
        const pad = new THREE.Mesh(new THREE.CircleGeometry(1.1, 8), padMat);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(gx + px, FLOOR_Y + 0.06, gz + pz);
        game.scene.add(pad);
        this.pads.push({ mesh: pad, x: gx + px, z: gz + pz, timer: 0 });
      };
      mkPad(0, 0);     // opens gate A
      mkPad(0, 9);     // opens gate B
      const gateA = makeGate();
      gateA.z = 3;
      const gateB = makeGate();
      gateB.z = 13;
      gateA.pad = 0; gateB.pad = 1;
      gateA.active = !this.cleared; gateB.active = !this.cleared;
      // low obstacle walls to slow the run
      this._buildBox(10, 1, 2.4, -6, -8, 1.2, dark, 'block1');
      this._buildBox(10, 1, 2.4, 6, 2, 1.2, dark, 'block2');
      this.colliders.push({ x: gx - 6, z: gz - 8, r: 5 });
      this.colliders.push({ x: gx + 6, z: gz + 2, r: 5 });
    } else if (this.index === 2) {
      // ---- COMBAT: defeat the wildlings ----
      this.combatGate = makeGate();
      this.combatGate.active = !this.cleared;
      this.combatSpawned = this.cleared;
    } else {
      // ---- LIGHT: reflect the beam off mirrors onto the crystal ----
      // Geometry (local): emitter at (-18, 0) fires +x along z=0.
      // Mirror A sits on the beam path; set both mirrors to 135° to bounce
      // the beam up to mirror B and then east onto the crystal.
      const BEAM_Y = 6;
      const emitter = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 6), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
      emitter.position.set(gx - 18, FLOOR_Y + BEAM_Y, gz);
      emitter.rotation.x = Math.PI / 2;
      emitter.rotation.z = Math.PI / 2;
      game.scene.add(emitter);
      this.lightSource = new THREE.PointLight(0xffe9a0, 50, 18, 2);
      this.lightSource.position.copy(emitter.position);
      game.scene.add(this.lightSource);
      this.beamY = BEAM_Y;

      const mkMirror = (mx, mz) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, 2.6), new THREE.MeshLambertMaterial({ color: 0xc9d2e0, flatShading: true }));
        m.position.set(gx + mx, FLOOR_Y + BEAM_Y, gz + mz);
        m.rotation.y = 0;
        game.scene.add(m);
        const mir = { mesh: m, angle: 0, x: gx + mx, z: gz + mz, radius: 2.2 };
        this.mirrors.push(mir);
        this.colliders.push({ x: mir.x, z: mir.z, r: 1.5 });
        // interactable: rotate mirror 45°
        game.interactables.push({
          x: mir.x, z: mir.z, room: this,
          interactPrompt: () => 'Rotate mirror',
          onInteract: () => {
            mir.angle = (mir.angle + Math.PI / 4) % (Math.PI * 2);
            mir.mesh.rotation.y = -mir.angle;
            audio.uiClick();
          },
        });
        return mir;
      };
      mkMirror(-6, 0);
      mkMirror(-8.2, 19);
      // crystal on a pedestal
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.6, 8), new THREE.MeshLambertMaterial({ color: 0x8a8f99, flatShading: true }));
      ped.position.set(gx + 14, FLOOR_Y + 0.8, gz + 16.8);
      game.scene.add(ped);
      const crystal = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0x66e0ff }));
      crystal.position.set(gx + 14, FLOOR_Y + BEAM_Y, gz + 16.8);
      game.scene.add(crystal);
      this.crystal = { mesh: crystal, pos: crystal.position.clone() };
      makeGate();
    }
  }

  _addGateMeshes(gate) {
    const w = 8, h = 5;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, h, w),
      new THREE.MeshLambertMaterial({ color: 0x5a6270, flatShading: true }),
    );
    mesh.position.set(this.baseX + gate.x, FLOOR_Y + h / 2, this.baseZ + gate.z);
    this.game.scene.add(mesh);
    gate.mesh = mesh;
    gate.h = h;
    // collision circle
    const c = { x: this.baseX + gate.x, z: this.baseZ + gate.z, r: gate.r, skip: !gate.active };
    this.colliders.push(c);
    gate.collider = c;
  }

  _openGateVisual(gate) {
    gate.active = false;
    gate.collider.skip = true;
  }
  _closeGateVisual(gate) {
    gate.active = true;
    gate.collider.skip = false;
  }

  _setClearedVisuals() {
    for (const g of this.gates) {
      g.active = false;
      g.openT = 1e9;
      if (g.mesh) { g.mesh.position.y = FLOOR_Y - 10; g.collider.skip = true; }
    }
    this.altarOrb.material.color.setHex(0x40d0a0);
  }

  groundHeight(x, z) {
    // local coords
    const lx = x - this.baseX, lz = z - this.baseZ;
    if (Math.abs(lx) > ROOM / 2 + 1 || Math.abs(lz) > ROOM / 2 + 1) return -5000;
    let top = FLOOR_Y;
    for (const r of this.rects) {
      if (lx >= r.x1 && lx <= r.x2 && lz >= r.z1 && lz <= r.z2) {
        if (r.y1 > top) top = r.y1;
      }
    }
    return top;
  }

  resolveCircle(pos, radius) {
    for (const c of this.colliders) {
      if (c.skip) continue;
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const rr = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (rr - d) / d;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  onEntered() {
    const game = this.game;
    // spawn combat enemies on first entry
    if (this.index === 2 && !this.cleared && !this.combatSpawned) {
      this.combatSpawned = true;
      for (let i = 0; i < 3; i++) {
        const ang = Math.PI * 2 * (i / 3) + 0.4;
        const ex = this.baseX + Math.cos(ang) * 10;
        const ez = this.baseZ + 2 + Math.sin(ang) * 10;
        new Wildling(game, ex, ez, new THREE.Vector3(ex, 0, ez));
      }
    }
    if (this.cleared && !this.chest) {
      this.chest = new Chest(game, this.baseX - 8, FLOOR_Y + 0.05, this.baseZ + 14, { kind: 'shrine', id: `shrine-${this.index}` });
    }
  }

  onLeave() {
    // nothing persistent needed
  }

  update(dt) {
    const game = this.game;
    if (!game.player) return;
    const gx = this.baseX, gz = this.baseZ;
    // entrance pad pulse
    this.entrancePad.material.opacity = 0.6 + Math.sin(performance.now() * 0.003) * 0.3;

    // ---- puzzle 0: motion ----
    if (this.index === 0 && this.orb && !this.cleared) {
      this.orb.update(dt);
      // player pushing
      const p = game.player.pos;
      const d = Math.hypot(p.x - this.orb.pos.x, p.z - this.orb.pos.z);
      if (d < this.orb.radius + 0.5) {
        // push the orb away from the player
        const dx = (this.orb.pos.x - p.x) / Math.max(0.1, d);
        const dz = (this.orb.pos.z - p.z) / Math.max(0.1, d);
        this.orb.push(dx * dt * 3.2, dz * dt * 3.2);
      }
      this.pedestal.tryActivate(this.orb);
    }

    // ---- puzzle 1: timing pads ----
    if (this.index === 1 && !this.cleared) {
      const p = game.player.pos;
      this.pads.forEach((pad, pi) => {
        const on = Math.hypot(p.x - pad.x, p.z - pad.z) < 1.3;
        if (on) pad.timer = 3.6;
        pad.timer = Math.max(0, pad.timer - dt);
        pad.mesh.material.color.setHex(on || pad.timer > 0 ? 0x40d0a0 : 0x8a3a4a);
        const gate = this.gates[pi];
        if (pad.timer > 0) {
          if (gate.active) { this._openGateVisual(gate); audio.uiClick(); }
        } else if (!gate.active && !this.cleared) {
          this._closeGateVisual(gate);
          this.game.notify('The gate is closing!', 'warn');
        }
        // animate mesh
        const targetY = gate.active ? FLOOR_Y + gate.h / 2 : FLOOR_Y - 8;
        gate.mesh.position.y += (targetY - gate.mesh.position.y) * Math.min(1, dt * 4);
      });
    }

    // ---- puzzle 2: combat ----
    if (this.index === 2 && !this.cleared) {
      const alive = game.enemies.filter(e => !e.dead).length;
      if (this.combatSpawned && alive === 0 && this.combatGate.active) {
        this._openGateVisual(this.combatGate);
        this.combatGate.openT = 1e9;
        audio.shrineComplete();
        this.game.notify('All wildlings defeated! The gate opens.', 'quest');
      }
    }

    // ---- puzzle 3: light ----
    if (this.index === 3 && !this.cleared) {
      this._updateLightPuzzle(dt);
    }

    // ---- gates animation ----
    for (const gate of this.gates) {
      if (gate.mesh) {
        const targetY = !gate.active ? FLOOR_Y - 8 : FLOOR_Y + gate.h / 2;
        gate.mesh.position.y += (targetY - gate.mesh.position.y) * Math.min(1, dt * 3);
      }
    }

    // altar orb float
    this.altarOrb.position.y = FLOOR_Y + 1.55 + Math.sin(performance.now() * 0.002) * 0.12;
  }

  _updateLightPuzzle(dt) {
    // rotate mirrors on interact handled by game loop; here trace the beam
    const gx = this.baseX, gz = this.baseZ;
    const origin = new THREE.Vector3(gx - 18, FLOOR_Y + (this.beamY || 4), gz);
    let dir = new THREE.Vector3(1, 0, 0);
    let cur = origin.clone();
    let lit = false;
    const maxSegs = 4;
    const hitCrystal = () => {
      if (!lit) {
        lit = true;
        const gate = this.gates[0];
        if (gate.active) {
          this._openGateVisual(gate);
          gate.openT = 1e9;
          audio.shrineComplete();
          this.game.notify('The crystal blazes! The gate opens.', 'quest');
        }
        this.crystal.mesh.material.color.setHex(0xffffff);
        this.game.effects.burst(this.crystal.pos.x, this.crystal.pos.y, this.crystal.pos.z, { count: 20, color: 0x66e0ff, speed: 3, life: 1, size: 0.4 });
      }
    };

    for (let s = 0; s < maxSegs; s++) {
      // find nearest mirror hit along ray
      const hitCircle = (cx, cz, r) => {
        const ox = cur.x - cx, oz = cur.z - cz;
        const b = ox * dir.x + oz * dir.z;
        const c = ox * ox + oz * oz - r * r;
        const disc = b * b - c;
        if (disc < 0) return -1;
        const sq = Math.sqrt(disc);
        let t = -b - sq;          // entry
        if (t < 0.2) t = -b + sq; // inside the circle: exit point
        return t > 0.2 ? t : -1;
      };
      let bestT = 1e9, bestMirror = null;
      for (const m of this.mirrors) {
        const t = hitCircle(m.x, m.z, m.radius);
        if (t > 0 && t < bestT) { bestT = t; bestMirror = m; }
      }
      // crystal check
      const crystalT = hitCircle(this.crystal.pos.x, this.crystal.pos.z, 1.0);
      if (crystalT > 0 && crystalT < bestT) {
        const end = cur.clone().addScaledVector(dir, crystalT);
        this._beamSegment(cur, end);
        hitCrystal();
        return;
      }
      if (bestMirror) {
        const hitPt = cur.clone().addScaledVector(dir, bestT);
        this._beamSegment(cur, hitPt);
        // reflect about the mirror face normal (cos a, 0, sin a)
        const n = new THREE.Vector3(Math.cos(bestMirror.angle), 0, Math.sin(bestMirror.angle));
        dir = dir.clone().sub(n.clone().multiplyScalar(2 * dir.dot(n)));
        dir.y = 0; dir.normalize();
        cur = hitPt;
      } else {
        // hits east wall
        const t = (gx + ROOM / 2 - 1 - cur.x) / Math.max(0.01, dir.x);
        const end = cur.clone().addScaledVector(dir, Math.max(0, t));
        this._beamSegment(cur, end);
        return;
      }
    }
  }

  _beamSegment(a, b) {
    // cheap persistent-ish beam: draw each frame as fading lines via effects
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 0.01) return;
    const geo = new THREE.CylinderGeometry(0.05, 0.05, len, 4, 1, true);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.game.scene.add(mesh);
    this._tempBeams = this._tempBeams || [];
    this._tempBeams.push(mesh);
  }

  clearTempBeams() {
    if (!this._tempBeams) return;
    for (const m of this._tempBeams) {
      this.game.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this._tempBeams.length = 0;
  }

  collectOrb() {
    const game = this.game;
    this.cleared = true;
    game.save.sanctuaries.push(this.index);
    game.save.orbs += 1;
    game.syncSave();
    audio.orbCollect();
    this.altarOrb.material.color.setHex(0x40d0a0);
    game.effects.burst(this.altarOrb.position.x, this.altarOrb.position.y, this.altarOrb.position.z, { count: 40, color: 0xffe9a0, speed: 4, life: 1.2, size: 0.5 });
    game.effects.ring(this.altarOrb.position.x, this.altarOrb.position.y, this.altarOrb.position.z, 0xffe9a0, 3);
    this.game.sanctuaries[this.index].cleared = true;
    game.notify(`Spirit Orb acquired! (${game.save.orbs} total)`, 'orb');
    audio.shrineComplete();
    game.checkEnding();
    // auto-leave with fanfare
    setTimeout(() => {
      if (game.room === this) {
        game.leaveRoom();
        game.hud.hintMsg('Offer 4 Spirit Orbs at the Goddess Statue to grow stronger', 7);
      }
    }, 1800);
  }
}

// ===========================================================================
// Resurrection Chamber (wake-up room)
// ===========================================================================
export class ResurrectionChamber {
  constructor(game) {
    this.game = game;
    this.baseX = 2160;
    this.baseZ = 2600;
    this.isChamber = true;
    this.cleared = true;
    this.rects = [];
    this.colliders = [];
    this.gates = [];
    this._build();
  }

  _buildBox(w, d, h, x, z, y, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(this.baseX + x, FLOOR_Y + y, this.baseZ + z);
    this.game.scene.add(m);
    return m;
  }
  _wallSegment(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.ceil(len / 4));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      this.colliders.push({ x: this.baseX + x1 + (x2 - x1) * t, z: this.baseZ + z1 + (z2 - z1) * t, r: 1.1 });
    }
  }

  _build() {
    const game = this.game;
    const stone = new THREE.MeshLambertMaterial({ color: 0x7a8290, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: 0x333a44, flatShading: true });
    const W = 26, D = 20;
    this.W = W; this.D = D;
    this._buildBox(W, D, 1.5, 0, 0, -0.75, dark);
    this._buildBox(W, D, 1.5, 0, 0, 10.75, dark);
    this._buildBox(W, 1, 9, 0, -D / 2 + 0.5, 4.5, stone);
    this._buildBox(W, 1, 9, 0, D / 2 - 0.5, 4.5, stone);
    this._buildBox(1, D, 9, -W / 2 + 0.5, 0, 4.5, stone);
    this._buildBox(1, D, 9, W / 2 - 0.5, 0, 4.5, stone);
    this._wallSegment(-W / 2, -D / 2, W / 2, -D / 2);
    this._wallSegment(-W / 2, D / 2, W / 2, D / 2);
    this._wallSegment(-W / 2, -D / 2, -W / 2, D / 2);
    this._wallSegment(W / 2, -D / 2, W / 2, D / 2);

    // resurrection slab (where the hero wakes)
    const slab = this._buildBox(3.4, 7, 0.9, 0, 0, 0.45, stone);
    slab.name = 'slab';
    this.slab = slab;
    this.colliders.push({ x: this.baseX, z: this.baseZ, r: 1.8 });

    // exit door glow (to the plateau)
    const door = new THREE.Mesh(new THREE.PlaneGeometry(3, 5), new THREE.MeshBasicMaterial({ color: 0x4ac8ff, transparent: true, opacity: 0.85 }));
    door.position.set(this.baseX, FLOOR_Y + 5, this.baseZ + D / 2 - 0.6);
    this.game.scene.add(door);
    this.door = door;

    // goddess statue
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xdfe6ee, flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 8), mat);
    base.position.y = 0.25;
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.6, 7), mat);
    body.position.y = 1.7;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), mat);
    head.position.y = 3.3;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 5, 14), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
    halo.position.y = 3.4;
    halo.rotation.x = Math.PI / 2;
    g.add(base, body, head, halo);
    g.position.set(this.baseX - 8, FLOOR_Y, this.baseZ);
    this.game.scene.add(g);
    this.statue = g;
    this.colliders.push({ x: g.position.x, z: g.position.z, r: 1.4 });

    // lights
    const l1 = new THREE.PointLight(0x7fb8ff, 80, 24, 2);
    l1.position.set(this.baseX, FLOOR_Y + 7, this.baseZ);
    game.scene.add(l1);
    const l2 = new THREE.PointLight(0xffe9a0, 30, 12, 2);
    l2.position.set(this.baseX - 8, FLOOR_Y + 4, this.baseZ);
    game.scene.add(l2);
    this.lights = [l1, l2];

    // interactables (room-bound)
    game.interactables.push({
      x: this.baseX, z: this.baseZ + D / 2 - 0.5, room: this,
      interactPrompt: () => 'Step out onto the plateau',
      onInteract: () => this.game._exitChamber(),
    });
    game.interactables.push({
      x: g.position.x, z: g.position.z, room: this,
      interactPrompt: () => 'Speak with the Goddess Statue',
      onInteract: () => this.game.statueSpeak(),
    });
  }

  groundHeight(x, z) {
    const lx = x - this.baseX, lz = z - this.baseZ;
    if (Math.abs(lx) > this.W / 2 + 1 || Math.abs(lz) > this.D / 2 + 1) return -5000;
    return FLOOR_Y;
  }

  resolveCircle(pos, radius) {
    for (const c of this.colliders) {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const rr = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (rr - d) / d;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  update(dt) {
    this.door.material.opacity = 0.6 + Math.sin(performance.now() * 0.003) * 0.25;
  }
}
