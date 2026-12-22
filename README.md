# coral-cove-kart-club-a6f9be

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/amjoice/coral-cove-kart-club-a6f9be/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/amjoice/coral-cove-kart-club-a6f9be/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Coral Cove Kart Club** — a sunset island kart racer in the browser. Eight
karts, four laps, one trophy. You start seventh on the grid under the Coral
Cove gantry and fight through the pack: drift through the jungle esses to
charge a mini-turbo, grab glowing item boxes for turbo chilis, seeker shells,
banana peels, bubble shields and a race-turning storm cloud, hit the boost
pads on the volcano summit, and risk the sandy shortcut inside the grandstand
curve. Seven named rivals (Mango, Pepper, Bubbles, Ziggy, Noodle, Kelp and
Violet) race their own lines, dodge your peels and fire shells back at you.
Items are weighted by position, so leaders defend and trailers attack.

Everything is drawn and synthesized in code: pseudo-3D road, palms, torches,
a lighthouse, a volcano, grandstands, hot-air balloons, engine hum and an
island music loop — no assets, no network requests, no build step.

## Controls

- **W / ↑** accelerate, **S / ↓** brake and reverse
- **A D / ← →** steer (or hold the left/right side of the screen)
- **Shift** while steering — drift; release for a mini-turbo
- **Space** (or click the middle of the screen) — use item
- **P / Esc** pause, **M** mute, **Enter** start / race again
- Pick your kart colour on the menu

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`.
Node 22.18+ runs the hand-in program, which copies `game/` and
`screenshots/` to the output directory and writes the judge's dossier:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` + `game/style.css` — page frame
- `game/src/track.js` — circuit segments, scenery, pickups, minimap outline
- `game/src/karts.js` — racers, grid, rival AI, places
- `game/src/items.js` — item roulette, shells, peels, shields, storm
- `game/src/render.js` — sky, road, props, karts, particles
- `game/src/hud.js` — position/lap plates, standings, minimap, menus, podium
- `game/src/audio.js` — synthesized music, engine and effects
- `game/src/main.js` — game state, input, physics, race flow
- `main.ts` — hand-in program (copies the game, builds `dossier.json`)
- `screenshots/` — four real renders of the game (`?shot=cover|grid|drift|finish`)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
