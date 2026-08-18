// ---------------------------------------------------------------------------
// Landmark placement — single source of truth used by world, entities, HUD.
// ---------------------------------------------------------------------------

// Sanctuary (shrine) exterior door positions. Index 0 is on the Great Plateau.
export const SANCTUARY_SITES = [
  { x: 70, z: 60, name: 'Sanctuary of Dawn' },        // Great Plateau
  { x: -470, z: -170, name: 'Sanctuary of Whispering Wood' },
  { x: 490, z: -450, name: 'Sanctuary of the Still Lake' },
  { x: -480, z: 470, name: 'Sanctuary of the Ember Dunes' },
];

// Wildling camps
export const CAMP_SITES = [
  { x: -60, z: -300 },   // cliff base west of plateau
  { x: 330, z: 60 },     // east forest
  { x: -430, z: 60 },    // west plains
  { x: 180, z: 330 },    // north field
  { x: -560, z: -480 },  // far south-west
];

// The Watcher (guardian) — perched on the mountain
export const WATCHER_SITE = { x: -430, z: 330, y: 0 };

// Goddess statue — inside the Resurrection Chamber
export const STATUE_SITE = { x: 0, z: -16 };

// Resurrection chamber exit pad lands here on the plateau
export const CHAMBER_EXIT = { x: 70, z: 40 };

// Quest flow: clear sanctuaries in order, then the watcher.
export const WATCHER_QUEST_ID = 'watcher';
