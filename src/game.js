// ---------------------------------------------------------------------------
// Game orchestrator: world assembly, game loop, modes, interactions, quests.
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { clamp, dist2D, pick, randRange, mulberry32 } from './core/utils.js';
import { audio } from './core/audio.js';
import { defaultState, loadState, saveState, clearSave, hasSave } from './core/state.js';
import { Terrain, WORLD_HALF, WATER_LEVEL } from './world/terrain.js';
import { Sky, DAY_LENGTH } from './world/sky.js';
import { Water } from './world/water.js';
import { Props } from './world/props.js';
import { Sanctuary, ShrineRoom, ResurrectionChamber } from './world/shrines.js';
import { SANCTUARY_SITES, CAMP_SITES, WATCHER_SITE, CHAMBER_EXIT } from './world/sites.js';
import { Player } from './entities/player.js';
import { Wildling, Watcher } from './entities/enemies.js';
import { Korok, HeartPickup, RupeePickup, Chest, ArrowProjectile, BeamProjectile } from './entities/worlditems.js';
import { Input } from './systems/input.js';
import { Camera } from './systems/camera.js';
import { Effects } from './systems/effects.js';
import { HUD } from './ui/hud.js';
import { Slate } from './ui/slate.js';
import { Menus } from './ui/menus.js';

const SEED_COUNT = 45;

export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.mode = 'title';
    this.timeScale = 1;
    this.playTime = 0;
    this.endingShown = false;
    this.hasSaveData = hasSave();

    // ---- renderer / scene ----
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camObj = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 2200);

    this.input = new Input(canvas);
    this.effects = new Effects(this.scene);
    this.camera = new Camera(this.camObj, null);

    this.save = defaultState();
    this.interactables = [];
    this.enemies = [];
    this.items = [];
    this.projectiles = [];
    this.koroks = [];
    this.sanctuaries = [];
    this.room = null;
    this.watcher = null;
    this.time = 9.5;

    this._autosaveT = 0;
    this._buildWorld();

    this.player = new Player(this);
    this.hud = new HUD(this, uiRoot);
    this.slate = new Slate(this, uiRoot);
    this.menus = new Menus(this, uiRoot);

    this.effects.setGroundSampler((x, z) => this.room ? this.room.groundHeight(x, z) : this.terrain.heightAt(x, z));

    // input callbacks
    this.input.onKeyDown = (k) => this._onKeyDown(k);
    this.input.onMouseButton = (btn, down) => this._onMouseButton(btn, down);

    window.addEventListener('resize', () => this._resize());

    // show title
    this.mode = 'title';
    this.menus.show('title');
  }

  // -------------------------------------------------------------------------
  // World construction (async-ish for loading bar)
  // -------------------------------------------------------------------------
  _buildWorld() {
    const bar = document.getElementById('loadbar');
    const hint = document.getElementById('loadinghint');
    let prog = 0;
    const step = (p, label, fn) => {
      prog += p;
      if (bar) bar.style.width = `${Math.min(100, prog)}%`;
      if (hint) hint.textContent = label;
      fn();
    };

    step(30, 'Sculpting the terrain…', () => {
      this.terrain = new Terrain();
      this.scene.add(this.terrain.mesh);
      this.camera.terrain = this.terrain;
    });
    step(20, 'Drawing the sky…', () => {
      this.sky = new Sky(this.scene);
    });
    step(15, 'Filling the lakes…', () => {
      this.water = new Water(this.scene);
    });
    step(20, 'Growing the forests…', () => {
      this.props = new Props(this.scene, this.terrain);
      this.colliders = this.props.colliders;
    });
    step(15, 'Raising the sanctuaries…', () => {
      this._buildSites();
      this._buildKoroks();
      this.rooms = [];
      this.rooms.push(new ResurrectionChamber(this));
      for (let i = 0; i < SANCTUARY_SITES.length; i++) {
        this.rooms.push(new ShrineRoom(this, i, SANCTUARY_SITES[i]));
      }
    });
    if (bar) setTimeout(() => bar.style.width = '100%', 150);
  }

  _buildSites() {
    // sanctuaries
    for (let i = 0; i < SANCTUARY_SITES.length; i++) {
      const s = new Sanctuary(this, i, SANCTUARY_SITES[i]);
      this.sanctuaries.push(s);
      this.interactables.push(s);
    }
    // wildling camps
    for (const camp of CAMP_SITES) {
      const n = 3;
      const rnd = mulberry32((camp.x * 13 + camp.z * 7) | 0);
      for (let i = 0; i < n; i++) {
        const ang = rnd() * Math.PI * 2;
        const dist = 2 + rnd() * 5;
        const wx = camp.x + Math.cos(ang) * dist;
        const wz = camp.z + Math.sin(ang) * dist;
        new Wildling(this, wx, wz, new THREE.Vector3(camp.x, 0, camp.z));
      }
    }
    // watcher
    this.watcher = new Watcher(this, WATCHER_SITE);
    if (this.save.watcherDead) { this.watcher.dead = true; this.watcher.mesh.visible = false; }
    // goddess statue at the old plaza ruins (the chamber has its own)
    const plazaX = 205, plazaZ = -330;
    this._addGoddessStatue(plazaX, plazaZ, 'Goddess Statue');
    // chamber entrance pad on the plateau (glowing ring)
    const hExit = this.terrain.heightAt(CHAMBER_EXIT.x, CHAMBER_EXIT.z);
    const pad = new THREE.Mesh(
      new THREE.CircleGeometry(1.3, 10),
      new THREE.MeshBasicMaterial({ color: 0x4ac8ff, transparent: true, opacity: 0.75 }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(CHAMBER_EXIT.x, hExit + 0.06, CHAMBER_EXIT.z);
    this.scene.add(pad);
    this.chamberPadMesh = pad;
    this.chamberPad = this._addInteractable(CHAMBER_EXIT.x, CHAMBER_EXIT.z, 'Descend to the Chamber', () => {
      this._enterChamber();
    });
  }

  statueSpeak() {
    const s = this.save;
    if (s.orbs >= 4) {
      audio.shrineChime();
      this.menus.show('upgrade');
      this.pause(true);
    } else if (s.orbs > 0) {
      this.hud.notify(`The statue awaits ${4 - s.orbs} more Spirit Orb${s.orbs === 3 ? '' : 's'}.`, 'info');
    } else {
      this.hud.notify('The Goddess Statue senses the Spirit Orbs of the sanctuaries…', 'info');
    }
  }

  _addGoddessStatue(x, z, label) {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xdfe6ee, flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 0.4, 8), mat);
    base.position.y = 0.2;
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.6, 2.2, 7), mat);
    body.position.y = 1.5;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), mat);
    head.position.y = 2.9;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 5, 14), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
    halo.position.y = 3.0;
    halo.rotation.x = Math.PI / 2;
    g.add(base, body, head, halo);
    const h = this.terrain.heightAt(x, z);
    g.position.set(x, h, z);
    this.scene.add(g);
    this.colliders.push({ x, z, r: 1.4 });
    this._addInteractable(x, z, label, () => {
      if (this.save.orbs >= 4) {
        audio.shrineChime();
        this.menus.show('upgrade');
        this.pause(true);
      } else if (this.save.orbs > 0) {
        this.hud.notify(`The statue awaits ${4 - this.save.orbs} more Spirit Orb${this.save.orbs === 3 ? '' : 's'}.`, 'info');
      } else {
        this.hud.notify('The Goddess Statue senses the Spirit Orbs of the sanctuaries…', 'info');
      }
    });
  }

  _addInteractable(x, z, label, fn) {
    const it = { x, z, label, onInteract: fn, interactPrompt: () => label };
    this.interactables.push(it);
    return it;
  }

  _buildKoroks() {
    const rnd = mulberry32(777);
    let attempts = 0;
    while (this.koroks.length < SEED_COUNT && attempts < 4000) {
      attempts++;
      const x = (rnd() - 0.5) * (WORLD_HALF * 2 - 60);
      const z = (rnd() - 0.5) * (WORLD_HALF * 2 - 60);
      const h = this.terrain.heightAt(x, z);
      if (h < WATER_LEVEL + 1.5) continue;
      if (this.terrain.slopeAt(x, z) > 1.25) continue;
      let ok = true;
      for (const s of SANCTUARY_SITES) {
        if (dist2D(x, z, s.x, s.z) < 28) { ok = false; break; }
      }
      if (!ok) continue;
      for (const k of this.koroks) {
        if (dist2D(x, z, k.pos.x, k.pos.z) < 26) { ok = false; break; }
      }
      if (!ok) continue;
      if (dist2D(x, z, 2160, 2600) < 30) continue;
      const korok = new Korok(this, x, z, { hidden: rnd() < 0.42 });
      this.koroks.push(korok);
      this.interactables.push(korok);
    }
    this.save.seedTotal = this.koroks.length;
  }

  // -------------------------------------------------------------------------
  // Modes / flow
  // -------------------------------------------------------------------------
  startNewGame() {
    audio.init();
    audio.uiClick();
    clearSave();
    this.save = defaultState();
    this._resetWorldState();
    this._applySaveToWorld();
    this.menus.hide('title');
    this.menus.refreshSaveButton(false);
    this.menus.runIntro(() => {
      this.mode = 'play';
      this.player.teleport(2160, -500 + 0.3, 2600, Math.PI);
      this._setRoom(this.rooms[0]);
      this.save.introDone = true;
      this.hud.hintMsg('Find the glowing door and step out onto the plateau', 7);
      this.hud.notify('Wake up, traveller.', 'quest', 4);
    });
  }

  /** restore the world to a fresh state (for a new game) */
  _resetWorldState() {
    for (const e of this.enemies) {
      e.dead = false;
      e.hp = e.maxHp;
      e.state = 'idle';
      e.mesh.rotation.z = 0;
      e.mesh.visible = true;
    }
    for (const k of this.koroks) { k.collected = false; k.mesh.visible = true; }
    for (const s of this.sanctuaries) s.cleared = false;
    for (const room of this.rooms) {
      if (room.isChamber === false && room.index >= 0) room.cleared = false;
    }
    if (this.watcher) {
      this.watcher.dead = false;
      this.watcher.hp = this.watcher.maxHp;
      this.watcher.state = 'idle';
      this.watcher.mesh.visible = true;
      this.watcher.mesh.rotation.set(0, 0, 0);
      this.watcher.mesh.position.copy(this.watcher.pos);
    }
    this._setRoom(null);
  }

  continueGame() {
    audio.init();
    audio.uiClick();
    const s = loadState();
    if (!s) { this.startNewGame(); return; }
    this.save = s;
    this._applySaveToWorld();
    this.menus.hide('title');
    this.mode = 'play';
    const [px, py, pz] = s.pos;
    this.player.teleport(px, py, pz, s.yaw || 0);
    if (py < -100) {
      // inside a room: restore to the matching room
      const room = this.rooms.find(r => Math.abs(r.baseX - px) < 100 && Math.abs(r.baseZ - pz) < 100);
      if (room) this._setRoom(room);
    }
    this.hud.notify('Welcome back, traveller.', 'quest', 3);
  }

  _applySaveToWorld() {
    const s = this.save;
    this.player.hearts = s.hearts;
    this.player.maxHearts = s.maxHearts;
    this.player.stamina = s.stamina;
    this.player.maxStamina = s.maxStamina;
    this.player.arrows = s.arrows;
    s.seedTotal = this.koroks.length;
    this.endingShown = s.endingShown || false;
    this.time = s.timeOfDay;
    if (this.sky) this.sky.time = s.timeOfDay;
    // sanctuary cleared states
    for (const sh of this.sanctuaries) sh.cleared = s.sanctuaries.includes(sh.index);
    for (const room of this.rooms) if (room.isChamber === false && room.index >= 0) room.cleared = s.sanctuaries.includes(room.index);
    // koroks already collected
    for (const k of this.koroks) {
      if (s.seedsFound.some(([sx, sz]) => Math.abs(sx - k.pos.x) < 1 && Math.abs(sz - k.pos.z) < 1)) {
        k.collected = true;
        k.mesh.visible = false;
      }
    }
  }

  syncSave() {
    this.player.syncSave();
    this.save.playtime = this.playTime;
    this.save.timeOfDay = this.time;
    saveState(this.save);
  }

  // -------------------------------------------------------------------------
  // Rooms (sanctuary interiors)
  // -------------------------------------------------------------------------
  enterSanctuary(index) {
    const room = this.rooms[index + 1];
    this.lastRoomIndex = index;
    this._setRoom(room);
    this.player.teleport(room.baseX, -500 + 0.3, room.baseZ - 20, Math.PI);
    this.hud.notify(room.site ? `Entered: ${room.site.name}` : 'Entered sanctuary', 'quest', 3);
    if (room.cleared) {
      this.hud.notify('This sanctuary has already been cleared.', 'info');
    } else {
      this.hud.hintMsg('Solve the puzzle to open the gate', 5);
    }
  }

  _setRoom(room) {
    // leave previous
    if (this.room) this.room.onLeave();
    this.room = room;
    if (room) {
      this.colliders = room.colliders;
      room.onEntered();
      this.camObj.far = 300;
      this.camObj.updateProjectionMatrix();
      if (this.sky) { this.sky.fog.near = 4; this.sky.fog.far = 70; }
    } else {
      this.colliders = this.props.colliders;
      this.camObj.far = 2200;
      this.camObj.updateProjectionMatrix();
      if (this.sky) { this.sky.fog.near = 40; this.sky.fog.far = 430; }
    }
  }

  leaveRoom() {
    const room = this.room;
    if (!room) return;
    if (room.isChamber) { this._exitChamber(); return; }
    // leave sanctuary: return to door outside
    const site = SANCTUARY_SITES[room.index];
    if (room._tempBeams) room.clearTempBeams();
    this._setRoom(null);
    const h = this.terrain.heightAt(site.x, site.z);
    this.player.teleport(site.x, h + 0.6, site.z, Math.PI);
    audio.uiBack();
  }

  _enterChamber() {
    const room = this.rooms[0];
    this._setRoom(room);
    this.player.teleport(2160, -500 + 0.3, 2600, Math.PI);
    this.hud.notify('You descend into the mountain…', 'quest', 3);
  }

  _exitChamber() {
    const room = this.rooms[0];
    if (room._tempBeams) room.clearTempBeams();
    this._setRoom(null);
    const h = this.terrain.heightAt(CHAMBER_EXIT.x, CHAMBER_EXIT.z);
    this.player.teleport(CHAMBER_EXIT.x, h + 0.6, CHAMBER_EXIT.z, Math.PI);
    this.save.introDone = true;
    this.hud.notify('The wilds spread out before you.', 'quest', 4);
    this.hud.hintMsg('Climb the cliffs, glide to the valleys below — and find the sanctuaries', 8);
    audio.shrineChime();
  }

  // -------------------------------------------------------------------------
  // Spawning helpers
  // -------------------------------------------------------------------------
  spawnHeart(x, y, z) {
    const h = new HeartPickup(this, x, y, z);
    this.items.push(h);
    return h;
  }
  spawnRupee(x, y, z) {
    const r = new RupeePickup(this, x, y, z);
    this.items.push(r);
    return r;
  }
  spawnChest(x, y, z, kind) {
    const c = new Chest(this, x, y, z, { kind, id: kind });
    this.interactables.push(c);
    this.items.push(c);
    return c;
  }
  spawnArrow(pos, dir, speed) {
    const a = new ArrowProjectile(this, pos, dir, speed);
    this.projectiles.push(a);
  }
  spawnBeam(pos, dir, speed, dmg, owner) {
    const b = new BeamProjectile(this, pos, dir, speed, dmg, owner);
    this.projectiles.push(b);
  }

  // -------------------------------------------------------------------------
  // Quests / state
  // -------------------------------------------------------------------------
  waypoint() {
    const cleared = this.save.sanctuaries.length;
    if (cleared < this.sanctuaries.length) {
      // nearest un-cleared sanctuary
      let best = null, bestD = Infinity;
      for (const s of this.sanctuaries) {
        if (s.cleared) continue;
        const d = dist2D(this.player.pos.x, this.player.pos.z, s.x, s.z);
        if (d < bestD) { bestD = d; best = s; }
      }
      return best ? { x: best.x, z: best.z } : null;
    }
    if (this.watcher && !this.save.watcherDead) return { x: this.watcher.pos.x, z: this.watcher.pos.z };
    return null;
  }

  checkEnding() {
    const allShrines = this.save.sanctuaries.length >= this.sanctuaries.length;
    if (this.save.watcherDead && allShrines && !this.endingShown) {
      this.endingShown = true;
      this.save.endingShown = true;
      this.syncSave();
      this.timeScale = 0.2;
      setTimeout(() => {
        this.timeScale = 1;
        this.menus.show('ending');
        this.pause(true);
        const s = this.save;
        this.menus.endBody.innerHTML = `
          Sanctuaries cleared: <b>${s.sanctuaries.length}</b><br>
          Seed Spirits found: <b>${s.seedsFound.length} / ${s.seedTotal}</b><br>
          Wildlings felled: <b>${s.wildlingsKilled}</b><br>
          Time in the wilds: <b>${Math.floor(s.playtime / 60)}m ${Math.floor(s.playtime % 60)}s</b><br><br>
          The light returns to the land. Thank you for playing this tribute.`;
        audio.shrineComplete();
      }, 1600);
    }
  }

  chooseUpgrade(kind) {
    if (kind === 'heart') {
      this.save.orbs -= 4;
      this.player.addMaxHeart();
      this.hud.notify('Your heart grows stronger!', 'heart');
    } else {
      this.save.orbs -= 4;
      this.player.addMaxStamina();
      this.hud.notify('Your stamina grows!', 'orb');
    }
    audio.upgrade();
    this.pause(false);
    this.syncSave();
  }

  onPlayerDeath() {
    this.mode = 'dead';
    this.timeScale = 0.35;
    audio.gameOver();
    this.player.syncSave();
    setTimeout(() => {
      this.timeScale = 1;
      this.mode = 'gameover';
      this.menus.show('gameover');
    }, 2200);
  }

  respawn() {
    this.menus.hide('gameover');
    // find last visited sanctuary door or plateau
    let pos = { x: CHAMBER_EXIT.x, z: CHAMBER_EXIT.z };
    if (this.lastRoomIndex !== undefined && this.lastRoomIndex >= 0) {
      const s = SANCTUARY_SITES[this.lastRoomIndex];
      pos = { x: s.x, z: s.z };
    }
    this._setRoom(null);
    this.player.dead = false;
    this.player.hearts = this.player.maxHearts;
    this.player.stamina = this.player.maxStamina;
    // the wilds stir again: revive fallen wildlings at their camps (world ones only)
    for (const e of this.enemies) {
      if (Math.abs(e.campCenter.x) > 1500) continue; // sanctuary-internal enemies stay felled
      e.dead = false;
      e.hp = e.maxHp;
      e.state = 'idle';
      e.mesh.rotation.z = 0;
      e.mesh.visible = true;
      e.pos.set(e.campCenter.x + randRange(-6, 6), e.groundH(), e.campCenter.z + randRange(-6, 6));
    }
    const h = this.terrain.heightAt(pos.x, pos.z);
    this.player.teleport(pos.x, h + 0.5, pos.z, Math.PI);
    this.mode = 'play';
    this.hud.notify('You awaken once more.', 'quest', 3);
    this.syncSave();
  }

  // -------------------------------------------------------------------------
  // Interaction scanning
  // -------------------------------------------------------------------------
  updateInteractables(player) {
    let best = null, bestD = 2.8;
    const inRoom = !!this.room;
    for (const it of this.interactables) {
      // room-bound interactables only usable inside their room; world ones only outside
      if (inRoom) { if (!it.room || it.room !== this.room) continue; }
      else if (it.room) continue;
      const d = dist2D(player.pos.x, player.pos.z, it.x, it.z);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    this.interactTarget = best;
    const label = best ? best.interactPrompt() : null;
    this.hud.setPrompt(label);
  }

  doInteract() {
    if (this.interactTarget) {
      audio.dialog();
      this.interactTarget.onInteract();
    }
  }

  // -------------------------------------------------------------------------
  // Damage flash
  // -------------------------------------------------------------------------
  flashDamage() {
    this.hud.damageFlash();
  }

  // -------------------------------------------------------------------------
  // Input handling
  // -------------------------------------------------------------------------
  _onKeyDown(k) {
    if (this.mode === 'title' || this.mode === 'gameover') return;
    if (this.slate.open) {
      if (k === 'tab' || k === 'escape') { this.slate.toggle(false); }
      return;
    }
    if (k === 'tab') {
      if (this.mode === 'play') this.slate.toggle(true);
      return;
    }
    if (k === 'escape') {
      if (this.mode === 'play') this.togglePause(true);
      else if (this.mode === 'paused') this.togglePause(false);
      return;
    }
    if (k === 'e' && this.mode === 'play') {
      this.doInteract();
    }
  }

  _onMouseButton(btn, down) {
    if (btn === 0 && down && this.mode === 'play' && !this.menus.visible('intro')) {
      // interaction vs attack: attack handled in player; nothing here
    }
  }

  pause(p) { this.togglePause(p); }

  togglePause(paused) {
    if (paused) {
      this.mode = 'paused';
      this.menus.show('pause');
    } else {
      this.mode = 'play';
      this.menus.hide('pause');
      audio.uiBack();
    }
  }

  quitToTitle() {
    this.syncSave();
    this._setRoom(null);
    this.mode = 'title';
    this.menus.hide('pause');
    this.menus.show('title');
    this.hasSaveData = hasSave();
    this.menus.refreshSaveButton(this.hasSaveData);
  }

  startBulletTime() { this._bt = true; }
  endBulletTime() { this._bt = false; }

  notify(text, kind, dur) { this.hud.notify(text, kind, dur); }
  notifyHint(key) {
    if (key === 'climb' && !this._hintClimb) {
      this._hintClimb = true;
      this.hud.hintMsg('You can climb this! Hold the wall and move with WASD — watch your stamina', 6);
    }
  }

  // -------------------------------------------------------------------------
  // Main loop
  // -------------------------------------------------------------------------
  loop(now) {
    const dt = Math.min(0.05, (now - (this._last ?? now)) / 1000);
    this._last = now;
    this.update(dt);
    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    const realDt = dt;
    if (this.mode === 'play' || this.mode === 'dead') {
      dt *= this.timeScale;
      this.playTime += dt;
      this.time += (dt / 60) * (24 / DAY_LENGTH);
      if (this.time >= 24) this.time -= 24;
      this.sky.time = this.time;
    }

    // sky & ambience
    if (this.sky) {
      this.sky.update();
      this.sky.driftClouds(realDt);
      audio.setNight(this.sky.nightFactor);
      // keep the sun's shadow frustum centered on the player
      if (this.mode !== 'title') {
        const pp = this.player.pos;
        this.sky.sun.position.copy(pp).addScaledVector(this.sky.sunDir, 150);
        this.sky.sun.target.position.copy(pp);
        this.sky.sun.target.updateMatrixWorld();
      }
    }
    if (this.water) this.water.update(realDt, this.sky ? this.sky.sunDir : new THREE.Vector3(0, 1, 0));
    this.props.update(realDt, this.sky ? this.sky.nightFactor : 0);

    // room ambient light pulse for lanterns
    if (this.room && this.room.lanternLights) {
      const pulse = 0.85 + Math.sin(performance.now() * 0.004) * 0.15;
      for (const l of this.room.lanternLights) l.intensity = 55 * pulse;
    }

    if (this.mode === 'play' || this.mode === 'dead') {
      // player
      if (this.mode === 'play') {
        this.player.update(dt);
      } else {
        this.player._deadUpdate(dt);
      }

      // sanctuaries exterior beams
      for (const s of this.sanctuaries) s.update(dt);
      // active room
      if (this.room) {
        this.room.update(dt);
        if (this.room.index === 3) this.room.clearTempBeams();
      }

      // enemies
      for (const e of this.enemies) {
        if (this.mode === 'play') e.update(dt);
      }
      if (this.watcher && this.mode === 'play') this.watcher.update(dt);

      // projectiles
      for (const p of this.projectiles) {
        p.update(dt);
        p.lateUpdate(dt);
      }
      this.projectiles = this.projectiles.filter(p => !p.removed);

      // koroks
      for (const k of this.koroks) k.update(dt);

      // pickups (proximity)
      for (const it of this.items) {
        if (it.opened || it.taken) continue;
        if (it.update) it.update(dt);
        if (it instanceof HeartPickup || it instanceof RupeePickup) {
          const d = dist2D(it.pos.x, it.pos.z, this.player.pos.x, this.player.pos.z);
          if (d < 1.4 && Math.abs(it.pos.y - this.player.pos.y) < 2.2) it.collect();
        }
      }
      this.items = this.items.filter(it => !it.opened && !it.taken || it instanceof Chest);
    }

    this.effects.update(dt);

    // camera (always, so title screen can show the world)
    if (this.mode !== 'title') {
      const aiming = this.player.aiming && this.mode === 'play';
      this.camera.update(realDt, this.input, this.player.pos, aiming);
      // audio listener at camera
      if (audio.ctx && audio.ctx.listener) {
        try {
          audio.ctx.listener.positionX.value = this.camObj.position.x;
          audio.ctx.listener.positionY.value = this.camObj.position.y;
          audio.ctx.listener.positionZ.value = this.camObj.position.z;
        } catch (e) { /* older API */ }
      }
    } else {
      // slow orbit around the world for the title backdrop
      const t = performance.now() * 0.00005;
      const r = 420, h = 120 + Math.sin(t * 0.5) * 30;
      this.camObj.position.set(Math.cos(t) * r, h, Math.sin(t) * r);
      this.camObj.lookAt(0, 20, 0);
    }

    this.hud.update(realDt);
    this.slate.update(realDt);

    // autosave
    if (this.mode === 'play') {
      this._autosaveT += realDt;
      if (this._autosaveT > 10) {
        this._autosaveT = 0;
        this.syncSave();
      }
    }

    // waypoint marker
    this._updateWaypointMarker(realDt);

    this.input.endFrame();
  }

  _updateWaypointMarker(dt) {
    const wp = this.waypoint();
    if (!wp || this.mode !== 'play') { this._removeWaypoint(); return; }
    const d = dist2D(this.player.pos.x, this.player.pos.z, wp.x, wp.z);
    if (d < 40) { this._removeWaypoint(); return; }
    if (!this._wpMarker) {
      const c = document.createElement('canvas');
      c.width = c.height = 48;
      const ctx = c.getContext('2d');
      ctx.strokeStyle = '#ffe9a0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(24, 4); ctx.lineTo(40, 24); ctx.lineTo(24, 44); ctx.lineTo(8, 24);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,233,160,.25)';
      ctx.fill();
      const tex = new THREE.CanvasTexture(c);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.scale.setScalar(3);
      this.scene.add(sp);
      this._wpMarker = sp;
    }
    const h = this.terrain.heightAt(wp.x, wp.z);
    this._wpMarker.position.set(wp.x, h + 14 + Math.sin(performance.now() * 0.003) * 1.5, wp.z);
  }

  _removeWaypoint() {
    if (this._wpMarker) {
      this.scene.remove(this._wpMarker);
      this._wpMarker.material.dispose();
      this._wpMarker = null;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camObj);
  }

  _resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camObj.aspect = w / h;
    this.camObj.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}
