// ---------------------------------------------------------------------------
// Deeper smoke test: jsdom for DOM modules + physics/puzzle simulation.
// Run: node scripts/smoke2.mjs
// ---------------------------------------------------------------------------
import { JSDOM } from 'jsdom';
import * as THREE from 'three';

const dom = new JSDOM('<!DOCTYPE html><html><body><canvas id="world"></canvas><div id="ui"></div><div id="loading"></div><div id="loadbar"></div><div id="loadinghint"></div><div id="flash"></div><div id="fade"></div></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
// stub 2D canvas context (jsdom needs the 'canvas' pkg otherwise)
dom.window.HTMLCanvasElement.prototype.getContext = function () {
  return new Proxy({}, {
    get: (t, p) => {
      if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => ({ addColorStop: () => {} });
      if (p === 'measureText') return () => ({ width: 0 });
      return typeof p === 'string' ? () => 0 : undefined;
    },
    set: () => true,
  });
};
globalThis.localStorage = {
  _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; },
};

let failures = 0;
const check = (name, cond, extra = '') => {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ FAIL: ${name} ${extra}`); }
};

// ---- Props / Sky / Water build in node with jsdom ----
import { Terrain, WATER_LEVEL } from '../src/world/terrain.js';
import { Sky } from '../src/world/sky.js';
import { Water } from '../src/world/water.js';
import { Props } from '../src/world/props.js';
import { Input } from '../src/systems/input.js';
import { Camera } from '../src/systems/camera.js';
import { HUD } from '../src/ui/hud.js';
import { Slate } from '../src/ui/slate.js';
import { Menus } from '../src/ui/menus.js';
import { ShrineRoom, ResurrectionChamber, Sanctuary } from '../src/world/shrines.js';
import { Player } from '../src/entities/player.js';
import { Wildling } from '../src/entities/enemies.js';
import { SANCTUARY_SITES } from '../src/world/sites.js';

console.log('--- world modules ---');
const terrain = new Terrain();
const scene = new THREE.Scene();
const sky = new Sky(scene);
sky.time = 12;
sky.update();
check('sky update', sky.nightFactor < 0.5);
sky.time = 0.5;
sky.update();
check('sky night', sky.nightFactor > 0.6);
sky.time = 18.5;
sky.update();
const water = new Water(scene);
water.update(0.1, new THREE.Vector3(0, 1, 0));
const props = new Props(scene, terrain);
check('props colliders', props.colliders.length > 500);
props.update(0.016, 0.5);

console.log('--- game stub with jsdom ---');
const camera = { forward: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), cam: { position: new THREE.Vector3(0, 5, 10), getWorldDirection: () => new THREE.Vector3(0, 0, -1) }, shake: 0 };
const save = {
  sanctuaries: [], orbs: 0, rupees: 0, seedsFound: [], seedTotal: 45,
  wildlingsKilled: 0, watcherDead: false, arrows: 15,
  hearts: 3, maxHearts: 3, stamina: 100, maxStamina: 100,
};
const root = document.getElementById('ui');
const hud = new HUD({
  save,
  terrain,
  player: { hearts: 3, maxHearts: 3, stamina: 100, maxStamina: 100, aiming: false, arrows: 10, pos: new THREE.Vector3(0, 10, 0), state: 'ground', yaw: 0 },
  input: { isDown: () => false },
  sanctuaries: [], watcher: null, endingShown: false,
}, root);
hud.update(0.016);
check('hud builds + updates', root.children.length >= 8);
const game = {
  terrain, scene, camera, save, hud, room: null, colliders: props.colliders,
  enemies: [], interactables: [], items: [], projectiles: [], koroks: [],
  sanctuaries: [], mode: 'play', timeScale: 1, interactTarget: null,
  notify: () => {}, notifyHint: () => {}, flashDamage: () => {},
  syncSave: () => {}, checkEnding: () => {},
  updateInteractables: () => {}, onPlayerDeath: () => {},
  startBulletTime: () => {}, endBulletTime: () => {},
  spawnArrow: () => {}, spawnBeam: () => {}, spawnHeart: () => {}, spawnRupee: () => {}, spawnChest: () => {},
  pause: () => {}, togglePause: () => {}, endingShown: false, slate: null,
  watcher: null,
  effects: { burst: () => {}, ring: () => {}, sparkle: () => {}, slashFlash: () => {}, beamLine: () => {} },
};
game.input = new Input(document.getElementById('world'));
game.player = null;
const player = new Player(game);
game.player = player;

console.log('--- player states ---');
// glide
player.spawn(70, -10);
player.state = 'air'; player.onGround = false;
player.pos.y = 120; player.vel.set(0, -15, 0);
for (let f = 0; f < 60; f++) { game.input.keys[' '] = true; player.update(0.016); }
check('glide slows fall', player.state === 'glide' || (player.pos.y < 120 && player.vel.y > -6));
game.input.keys[' '] = false;
for (let f = 0; f < 400; f++) player.update(0.016);
check('glide ends on ground', player.onGround === true);
// climb: spawn near plateau cliff, walk into it
player.spawn(70, 40);
player.pos.set(70, 30, -140); // near cliff face
player.yaw = Math.PI; // face +z (toward plateau center? no)
for (let f = 0; f < 300; f++) {
  game.input.keys['w'] = true;
  player.update(0.016);
  if (player.state === 'climb') break;
}
console.log(`  (climb state after 300f: ${player.state})`);
// jump off climb
if (player.state === 'climb') {
  game.input.keys[' '] = true;
  player.update(0.016);
  game.input.keys[' '] = false;
  check('climb jump-off', player.state === 'air');
}
// swim
player.spawn(160, -430); // lake center
for (let f = 0; f < 120; f++) player.update(0.016);
check('swim on lake', player.state === 'swim' && Math.abs(player.pos.y - 7.5) < 1.5, `state=${player.state} y=${player.pos.y}`);
// swim to shore
for (let f = 0; f < 600; f++) {
  game.input.keys['w'] = true;
  player.update(0.016);
  if (player.state === 'ground' && player.pos.y > 8.5) break;
}
check('swam to shore', player.state === 'ground', `state=${player.state}`);

console.log('--- shrine light puzzle solve ---');
const room3 = new ShrineRoom(game, 3, { x: 0, z: 0, name: 'light' });
game.room = room3;
game.colliders = room3.colliders;
// brute force mirror angles to find a solution
let solved = false;
for (let a1 = 0; a1 < 8 && !solved; a1++) {
  room3.mirrors[0].angle = (a1 * Math.PI) / 4;
  room3.mirrors[0].mesh.rotation.y = -room3.mirrors[0].angle;
  for (let a2 = 0; a2 < 8 && !solved; a2++) {
    room3.mirrors[1].angle = (a2 * Math.PI) / 4;
    room3.mirrors[1].mesh.rotation.y = -room3.mirrors[1].angle;
    // simulate: trace beam manually via update (needs player in room)
    game.player.teleport(room3.baseX, -500, room3.baseZ, 0);
    room3.update(0.016);
    if (!room3.gates[0].active) { solved = true; console.log(`  (solved with a1=${a1} a2=${a2})`); }
  }
}
check('light puzzle solvable', solved);
check('gate opens when solved', room3.gates[0].active === false);

console.log('--- timing puzzle simulation ---');
const room1 = new ShrineRoom(game, 1, { x: 0, z: 0, name: 'timing' });
game.room = room1;
game.colliders = room1.colliders;
// stand on pad A → gate A opens
game.player.teleport(room1.baseX, -500, room1.baseZ, 0);
for (let f = 0; f < 10; f++) room1.update(0.016);
check('pad A opens gate A', room1.gates[0].active === false);
// move to pad B
game.player.teleport(room1.baseX, -500, room1.baseZ + 9, 0);
for (let f = 0; f < 10; f++) room1.update(0.016);
check('pad B opens gate B', room1.gates[1].active === false);
game.room = null; game.colliders = props.colliders;

console.log('--- motion puzzle + orb push ---');
const room0 = new ShrineRoom(game, 0, { x: 0, z: 0, name: 'motion' });
game.room = room0;
game.colliders = room0.colliders;
const orb = room0.orb;
// walk player into the orb repeatedly to push it to the pedestal at z+8
game.player.teleport(orb.pos.x, -500, orb.pos.z - 0.8, 0);
for (let f = 0; f < 900 && room0.gates[0].active; f++) {
  // player walks north into the orb (like holding W)
  game.player.pos.z += 0.045;
  room0.update(0.016);
}
check('orb reaches pedestal + gate opens', room0.gates[0].active === false, `orb z=${orb.pos.z - room0.baseZ}`);
game.room = null; game.colliders = props.colliders;

console.log('--- combat puzzle ---');
const room2 = new ShrineRoom(game, 2, { x: 0, z: 0, name: 'combat' });
game.room = room2;
game.colliders = room2.colliders;
room2.onEntered();
const roomEnemies = game.enemies.filter(e => Math.abs(e.pos.x - room2.baseX) < 50);
check('combat room spawns wildlings', roomEnemies.length === 3);
for (const e of roomEnemies) { e.dead = true; }
room2.update(0.016);
check('combat gate opens when all dead', room2.combatGate.active === false);
game.room = null; game.colliders = props.colliders;

console.log('--- combat: player sword hit detection ---');
const gameC = game;
const wl = new Wildling(gameC, 70, 150, new THREE.Vector3(70, 0, 150));
gameC.player.pos.set(70, terrain.heightAt(70, 150), 150 - 1.5);
gameC.player.yaw = 0;
gameC.player._attackHit(1, 2.6);
check('sword hits enemy in front', wl.hp < 3);

console.log('--- sanctuary exterior + interact scan ---');
const san = new Sanctuary(game, 0, SANCTUARY_SITES[0]);
game.sanctuaries.push(san);
game.interactables.push(san);
san.update(0.016);
game.player.pos.set(SANCTUARY_SITES[0].x, terrain.heightAt(SANCTUARY_SITES[0].x, SANCTUARY_SITES[0].z), SANCTUARY_SITES[0].z);
// replicate updateInteractables scan
let bestI = null, bestD = 2.8;
for (const it of game.interactables) {
  if (it.room) continue;
  const d = Math.hypot(game.player.pos.x - it.x, game.player.pos.z - it.z);
  if (d < bestD) { bestD = d; bestI = it; }
}
check('sanctuary detected for interact', bestI === san);

console.log('--- ui overlays via jsdom ---');
const slate = new Slate(game, root);
slate.setTab('map');
slate.toggle(true);
slate._drawMap();
slate.setTab('quests');
slate.toggle(false);
check('slate works', true);
const menus = new Menus(game, root);
menus.runIntro(() => {});
menus.hide('intro');
check('menus built', true);

console.log(failures === 0 ? '\nALL SMOKE2 TESTS PASSED' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
