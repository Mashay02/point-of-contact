# Changes on the `cam-changes` branch

Everything here is built on top of `main` at d097794 ("Starting diseases, abilities, challenges…").
Nothing on `main` or `gh-pages` was touched. `npx tsc --noEmit` and `npm run build` both pass.

## 1. Look and feel (street-level game)

- **Palette** (`src/render/palette.ts`): the near-black navy lifted to a deep blue-grey so streets,
  parks and water read apart; red trails are still the brightest thing on screen. The colours of
  the people's dots moved in here too, and wall shading uses `PALETTE.wallFoot`
  (`MapRenderer.ts`).
- **Trails** (`TrailRenderer.ts`): infection trails are now depth-tested and drawn after the
  buildings, so a block hides the streets behind it. The selected person's chain and heading
  line stay on top so you can follow them behind blocks.
- **Main menu** (`Menus.ts`, `style.css`): the "01 / 02 / 03" numbered items, kicker text, pulsing
  dot and progress bar are gone; it is now one clear "New game" action plus plain links. The
  live outbreak card says "infected with X, and people have noticed" instead of the % bar.
- General CSS clean-up: no glows, scanlines, grain, glassmorphism or decorative pulsing.

## 2. Show-people switch

`src/ui/ViewSwitch.ts` (new), next to the speed controls: **All / Infected / Healthy** filters the
dots on the map. The V key cycles it.

## 3. Map events: things to click (the "fill the holes" loop)

`src/sim/events.ts` (new), `src/ui/MapEvents.ts` (new), plus `Simulation.ts` and `news.ts`.

Cards pop up pinned to real places, each on a clock:

- **Threats** (lose if ignored, pay points to stop):
  - GP asking questions: 2 pts to stop, else Suspicion +8.
  - Lab near a breakthrough: 4 pts, else Vaccine +3%.
  - Testing site: 3 pts, else tracers sweep 300 m round it.
- **Chances** (earn points):
  - **Cluster**: when several cases happen at one non-home place within 8 game hours. It's worth
    1 point per case, up to 3.
  - **Crowd**: +1 point, and contact there counts triple for 3 hours.
- **Rarity**: at most 1 cluster and 2 threats on the map at once. Clusters are at least
  12 game hours apart, the same at every game speed, so a game plays out the same however
  fast it is watched.
- **Animation**: on arrival, the stem grows and the card springs out. On a click, a ring and
  sparks burst out and "+N" arcs into the points total, which bumps. When one runs out it sinks
  and fades. With `prefers-reduced-motion` on, these animations are mostly switched off.
- Events are off for the menu's background outbreak (`events: false` in the sim options).

## 4. Buses and cars

`src/sim/transit.ts` (new), `src/render/Vehicles.ts` (new), `src/ui/BusCard.ts` (new), plus
changes in `Simulation.ts`, `PeopleRenderer.ts`, `describe.ts` and `main.ts`.

- **Bus routes**: up to 16 real bus routes are laid on the major roads, with stops and shelters.
  Each route has two buses half a cycle apart. A bus's position is worked out from the clock
  (`BusNetwork.pose`), so only the riders and the waiting people are saved.
- **How people travel**:
  - 40% of adults own a car and drive any trip over 400 m.
  - Trades and couriers use vans.
  - Anyone else with a long walk checks the buses. If a bus gets them there sooner, they walk
    to the stop, wait (giving up after 35 minutes), board, and get off at the best stop.
  - People on foot within 60 m of a stopped bus hop on if it saves them 3 or more minutes.
- **Infection on board**: riders get 3 contacts per minute, the same as a café. Cars give no
  street contact.
- **Models**: small die-cast-style red London buses with a front and back, side windows, doors
  and spinning wheels. Cars use toy-car colours. Infected vehicles get red windows and a red
  halo underneath.
- **On the map**: you can watch people walk to the bus door and board.
- **Bus card**: click a bus to see its route, where it's heading, the next stop, seats taken
  and how many on board are infected. You can click a rider to open their card, or follow
  the bus.
- **Saves**: older saves still load, because all the new save fields are optional.

## 5. Whole-UK map and head-to-head game

New pages:
- `uk.html`: the whole UK, played alone.
- `versus.html`: two players online.

New code is in `src/uk/`. The data is `public/uk/uk.json`, built by `tools/uk/build-uk.mjs`.

- **The model**: each of the 404 council areas is a SEIR "town of numbers". The disease spreads
  between areas along real 2011 Census commuter links and real domestic flight routes. You can
  zoom into any town to see its streets (OpenFreeMap vector tiles) and walking people in 3D.
- **Head to head** (`versus-model.ts`, `versus-server.ts`): Red against Teal over 120 game days,
  about 20 minutes at 1x, and most territory wins. Each player evolves their own strain with
  Ryan's skill tree (`uk-skills.ts`, reworded for the UK map).
  - **Race-to-claim events**: festival, mutation hotspot, packed flight, vaccine lab.
  - **Street moves on single people**: take them to the pub, or report them to a GP.
  - **Sabotage cards**: tip-off, muscle in, grounded, travel ban, scare story, leaked sample,
    lab strike and cover-up.
  - **Lockdowns and vaccine**: both run against each strain separately.
- **The game server** runs inside the Vite dev server, over its websocket. That's set up in the
  new `vite.config.ts`, which also builds all three pages. To play, run `npm run dev` and open
  `/versus.html` in two browsers. The first player in is Red, the second is Teal, and anyone
  after that watches.
- **Static hosting**: the head-to-head page needs that dev server, so it won't work on GitHub
  Pages alone. The street game and `uk.html` work anywhere.
- `SkillTree.ts` gained `openWith(mode)` / `refresh()` so the UK pages can reuse it.

## 6. Changes made when merging into main

- Bus riders and people waiting at stops are kept in a fixed order, so a loaded game carries on
  exactly as the original would have.
- Clusters no longer depend on the game speed.
- Rebalanced against main with the headless audit: street spread raised (`STREET_SEEN` 36) to
  make up for drivers, and event rewards and penalties trimmed so clicking every event nets
  about the same points as before events existed.
- Manchester's buses are yellow.
