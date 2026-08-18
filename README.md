# Wild Horizon

**An open-world tribute to *The Legend of Zelda: Breath of the Wild* — playable in your browser.**

Wake up in the Resurrection Chamber, step out onto the Great Plateau, and explore a
fully procedurally generated wild: climb cliffs, glide off the plateau, swim the lakes,
fight wildling scouts, solve sanctuary puzzles, and face the Watcher of the Mountain.

Everything — terrain, forests, ruins, sounds, and music — is generated in code.
No external assets, no downloads.

![tech](https://img.shields.io/badge/three.js-r170-black) ![build](https://img.shields.io/badge/build-vite-green)

---

## ▶️ Run it

```bash
npm install
npm run dev        # → http://localhost:5173
```

Or build for production:

```bash
npm run build && npm run preview
```

## 🎮 Controls

| Input | Action |
|---|---|
| `W A S D` | Move (camera-relative) |
| `Shift` | Sprint — drains the stamina wheel |
| `Space` | Jump · **hold in the air to deploy the paraglider** · jump off walls while climbing |
| `Left Click` | Sword — 3-hit combo (the third hit is a heavy blow) |
| `Right Click` | Aim the bow (slow-motion) — click / release to fire. Aiming drains stamina |
| `E` | Interact: enter sanctuaries, lift rocks, open chests, talk to statues, rotate mirrors |
| `Tab` | The Slate — full map, inventory, quest journal, controls |
| `Esc` | Pause |
| `Mouse` | Look around · scroll to zoom the camera |

## 🗺️ What's in the world

- **The Great Plateau** — flat-topped mesa ringed by ~70° cliffs. Climbable, but watch your stamina.
- **The Mountain** — a snow-capped peak in the north-west, home of **the Watcher** (a guardian-style sentinel with a sweeping laser eye).
- **4 Sanctuaries**, each with a different puzzle: push-the-orb, timed gates, combat gauntlet, and a mirror-beam light puzzle. Each grants a **Spirit Orb**.
- **The Goddess Statue** (in the Chamber and at the old plaza) — offer 4 orbs for +1 Heart or +1 Stamina ring.
- **45 Seed Spirits** hidden under rocks, on stumps, and on peaks.
- **Wildling camps** with campfires, watch towers, and loot; treasure chests; hearts and gems.
- **Day/night cycle** with sun, moon, stars, drifting clouds, crickets at night, glowing campfires.
- **Persistent saves** (localStorage) — Continue picks up exactly where you left off.

## 🧭 Journey

1. Awaken in the Chamber, step out onto the Plateau.
2. Glide to the valleys below. Follow the glowing waypoint to the sanctuaries.
3. Clear all four → claim the Spirit Orbs.
4. Offer 4 orbs at a Goddess Statue to grow stronger.
5. Face the Watcher of the Mountain and restore the wilds.

## 🛠️ Tech

- [Three.js](https://threejs.org/) (WebGL) — rendering, instancing, shadows, custom shaders for sky/water
- Vite — dev server & bundling
- All audio synthesized live with the Web Audio API (wind, crickets, swords, beams, jingles)

## 🧪 Tests

Node-based smoke tests exercise the terrain, physics, puzzles, enemies, and UI without a browser:

```bash
node scripts/smoke.mjs    # pure-logic tests (terrain, rooms, player, enemies)
node scripts/smoke2.mjs   # jsdom tests (sky, props, puzzles, HUD, slate, menus)
```

---

*An original fan-made tribute. Not affiliated with Nintendo. All content is procedurally generated original work.*
