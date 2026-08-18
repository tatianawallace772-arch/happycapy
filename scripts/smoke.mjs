// ---------------------------------------------------------------------------
// Node smoke test: instantiates core systems and runs their update loops
// to catch runtime errors without a browser.
// Run: node scripts/smoke.mjs
// ---------------------------------------------------------------------------
import * as THREE from 'three';
import { Terrain } from '../src/world/terrain.js';
import { ShrineRoom, ResurrectionChamber } from '../src/world/shrines.js';
import { Player } from '../src/entities/player.js';
import { Wildling, Watcher } from '../src/entities/enemies.js';
import { Korok, ArrowProjectile, BeamProjectile, PushOrb, Pedestal } from '../src/entities/worlditems.js';

// minimal DOM stub for Node (entities create 2D canvases for sprites/bars)
if (typeof document === 'undefined') {
  globalThis.document = {
    createElement: (tag) => {
      if (tag === 'canvas') {
        return {
          width: 64, height: 64,
          getContext: () => new Proxy({}, {
            get: (t, p) => {
              if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => ({ addColorStop: () => {} });
              return () => {};
            },
          }),
        };
      }
      return {};
    },
    getElementById: () => null,
  };
}

let failures = 0;
function check(name, cond, extra = '') {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ FAIL: ${name} ${extra}`); }
}

// --- minimal game stub (mirrors the Game API used by entities) ---
function makeGame() {
  const terrain = new Terrain();
  const scene = new THREE.Scene();
  const camera = {
    forward: new THREE.Vector3(0, 0, -1),
    right: new THREE.Vector3(1, 0, 0),
    cam: { position: new THREE.Vector3(0, 5, 10), getWorldDirection: () => new THREE.Vector3(0, 0, -1) },
    shake: 0,
  };
  const save = {
    sanctuaries: [], orbs: 0, rupees: 0, seedsFound: [], seedTotal: 45,
    wildlingsKilled: 0, watcherDead: false, arrows: 15,
    hearts: 3, maxHearts: 3, stamina: 100, maxStamina: 100,
  };
  const hud = { notify: () => {}, setPrompt: () => {}, hintMsg: () => {}, pulse: () => {}, damageFlash: () => {} };
  const game = {
    terrain, scene, camera, save, hud, room: null, colliders: [],
    enemies: [], interactables: [], items: [], projectiles: [], koroks: [],
    mode: 'play', timeScale: 1, interactTarget: null,
    notify: () => {}, notifyHint: () => {}, flashDamage: () => {},
    syncSave: () => {}, checkEnding: () => {},
    updateInteractables: () => {}, onPlayerDeath: () => {},
    startBulletTime: () => {}, endBulletTime: () => {},
    spawnArrow: () => {}, spawnBeam: () => {}, spawnHeart: () => {}, spawnRupee: () => {}, spawnChest: () => {},
    sanctuaries: [],
    effects: {
      burst: () => {}, ring: () => {}, sparkle: () => {}, slashFlash: () => {}, beamLine: () => {},
    },
    input: null,
  };
  game.input = {
    keys: {}, mouse: { dx: 0, dy: 0, lmb: false, lmbPressed: false, rmb: false, rmbPressed: false, wheel: 0 },
    isDown: (k) => !!game.input.keys[k], pressed: () => false, endFrame: () => {},
  };
  game.player = null;
  return game;
}

console.log('--- terrain ---');
const terrain = new Terrain();
check('terrain built', terrain.heights.length === terrain.N * terrain.N);
check('plateau high near center', terrain.heightAt(70, -10) > 40, `got ${terrain.heightAt(70, -10)}`);
check('mountain high NW', terrain.heightAt(-430, 330) > 80, `got ${terrain.heightAt(-430, 330)}`);
check('lake below water', terrain.heightAt(160, -430) < 8, `got ${terrain.heightAt(160, -430)}`);
const ray = terrain.raycast(new THREE.Vector3(0, 60, -700), new THREE.Vector3(0, -1, 0), 200);
check('raycast downward hits', ray && ray.distance > 0 && ray.distance < 200);
const ray2 = terrain.raycast(new THREE.Vector3(0, 60, -700), new THREE.Vector3(0, 1, 0), 200);
check('raycast upward misses', ray2 === null);

console.log('--- shrine rooms ---');
const game = makeGame();
game.player = null;
for (let i = 0; i < 4; i++) {
  const room = new ShrineRoom(game, i, { x: 0, z: 0, name: `sanctuary ${i}` });
  check(`room ${i} built`, room.colliders.length > 10);
  const floorH = room.groundHeight(room.baseX, room.baseZ);
  check(`room ${i} floor`, Math.abs(floorH - (-500)) < 0.01, `got ${floorH}`);
  // gate blocks south doorway
  if (i !== 1) {
    const gate = room.gates[0];
    check(`room ${i} gate active`, gate.active === true);
    gate.mesh.position.y = 1000; // exercise gate anim
  }
  // run updates
  for (let f = 0; f < 5; f++) {
    game.room = room;
    game.colliders = room.colliders;
    room.update(0.016);
  }
  game.room = null;
  game.colliders = [];
}
const chamber = new ResurrectionChamber(game);
check('chamber built', chamber.colliders.length > 6);
game.room = chamber;
chamber.update(0.016);
game.room = null;

console.log('--- player ---');
const game2 = makeGame();
game2.player = null;
const player = new Player(game2);
game2.player = player;
player.spawn(70, -10);
check('player spawns on plateau', player.pos.y > 40, `got ${player.pos.y}`);
// simulate: walk forward
for (let f = 0; f < 120; f++) {
  game2.input.keys['w'] = true;
  player.update(0.016);
}
check('player can move', Math.hypot(player.vel.x, player.vel.z) > 1 || player.pos.x !== 70);
// jump
game2.input.keys['w'] = false;
player.vel.y = 9.4; player.onGround = false; player.state = 'air';
for (let f = 0; f < 200; f++) { player.update(0.016); }
check('player lands', player.onGround === true);
// damage / death path
player.damage(10, new THREE.Vector3(0, 0, 0));
check('player death triggers', player.dead === true && player.hearts === 0);
// revive & climb test
player.dead = false; player.hearts = player.maxHearts;
const climbHit = player._climbCandidate();
check('climb candidate on plateau edge exists or null (no crash)', true);

console.log('--- enemies ---');
const game3 = makeGame();
game3.player = player;
const w = new Wildling(game3, 100, 100, new THREE.Vector3(100, 0, 100));
for (let f = 0; f < 300; f++) { w.update(0.016); }
check('wildling alive after simulation', w.dead === false);
w.damage(1, new THREE.Vector3(0, 0, 0));
w.damage(2, new THREE.Vector3(0, 0, 0));
check('wildling dies', w.dead === true);
for (let f = 0; f < 120; f++) { w.update(0.016); } // death anim

const watcher = new Watcher(game3, { x: -430, z: 330 });
for (let f = 0; f < 600; f++) { watcher.update(0.016); }
check('watcher survives simulation', watcher.dead === false);

console.log('--- items & projectiles ---');
const korok = new Korok(game3, 50, 50, { hidden: false });
korok.update(0.016);
korok.onInteract();
check('korok collected', korok.collected === true);
const arrow = new ArrowProjectile(game3, new THREE.Vector3(0, 50, 0), new THREE.Vector3(0, -1, 0), 30);
for (let f = 0; f < 100; f++) { arrow.update(0.016); }
check('arrow stuck in terrain', arrow.alive === false);
const beam = new BeamProjectile(game3, new THREE.Vector3(0, 60, -600), new THREE.Vector3(0, -1, 0), 40, 2, null);
for (let f = 0; f < 300; f++) { beam.update(0.016); }
check('beam hits terrain', beam.alive === false);

// orb + pedestal
const room0 = new ShrineRoom(game3, 0, { x: 0, z: 0, name: 'x' });
game3.room = room0;
const orb = new PushOrb(game3, room0.baseX, -500, room0.baseZ - 6, room0);
orb.update(0.016);
orb.push(0, 0.1);
check('orb stays in room', Math.abs(orb.pos.x - room0.baseX) < 30);
const ped = new Pedestal(game3, room0.baseX, -500, room0.baseZ + 8, room0, () => {});
ped.tryActivate(orb);
check('pedestal waits for orb', ped.activated === false);

console.log(failures === 0 ? '\nALL SMOKE TESTS PASSED' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
