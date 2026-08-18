// ---------------------------------------------------------------------------
// Save / load game state (localStorage).
// ---------------------------------------------------------------------------

const KEY = 'wild_horizon_save_v1';

export function defaultState() {
  return {
    version: 1,
    playtime: 0,
    // player
    pos: [70, 0, 55],            // resurrection chamber
    yaw: 0,
    hearts: 3,
    maxHearts: 3,
    stamina: 100,
    maxStamina: 100,
    arrows: 15,
    rupees: 0,
    // world
    orbs: 0,
    sanctuaries: [],             // indices cleared
    seedsFound: [],
    seedTotal: 0,
    wildlingsKilled: 0,
    watcherDead: false,
    chestsOpened: [],
    upgrades: { heart: 0, stamina: 0 },
    timeOfDay: 9.5,
    // flags
    introDone: false,
    endingShown: false,
    newGame: true,
  };
}

export function saveState(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch (e) { /* storage unavailable */ }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || s.version !== 1) return null;
    return { ...defaultState(), ...s };
  } catch (e) {
    return null;
  }
}

export function hasSave() {
  try { return !!localStorage.getItem(KEY); } catch (e) { return false; }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (e) { /* noop */ }
}
