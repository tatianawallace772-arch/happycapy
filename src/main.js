// ---------------------------------------------------------------------------
// Entry point: boot the game, fade the loading screen, start the loop.
// ---------------------------------------------------------------------------
import { Game } from './game.js';

const canvas = document.getElementById('world');
const ui = document.getElementById('ui');
const loading = document.getElementById('loading');

const game = new Game(canvas, ui);
window.__game = game; // handy for debugging

// small pause so the loading bar reads as "progress"
setTimeout(() => {
  loading.classList.add('hidden');
  requestAnimationFrame((t) => game.loop(t));
}, 500);

// Start audio only after the first user gesture (browser policy)
window.addEventListener('pointerdown', () => {
  if (game.mode === 'title' || game.mode === 'play') {
    // game.initAudio() is called from menu buttons; this is a safety net
  }
}, { once: false });
