# Point of Contact (working title)

A street-level outbreak game: you play the disease on real OpenStreetMap streets. Start with `docs/BUILD_BRIEF.md`; the full design doc and UI mockups are in `docs/`.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5173. Scroll to zoom, hold the middle mouse button and drag to tilt and turn, left-drag to move.

## How it is built

- **three.js + TypeScript, bundled with Vite.** Plain web code, no engine editor; it can be wrapped for Steam later.
- **Simulation and drawing are kept apart.** `src/sim/` (from step 2) must never import from `src/render/`. The renderer only reads simulation state.
- **Maps are data packs.** `public/maps/<pack>/map.json` holds roads, buildings (with real or guessed heights), parks, water and points of interest in local metres. The game never calls OpenStreetMap's servers.

## Adding or rebuilding a map pack

1. Add the area to `tools/packs.mjs` (a name and a bounding box).
2. `npm run map:fetch -- <pack-id>` downloads it once into `data/raw/` (not committed).
3. `npm run map:build -- <pack-id>` writes `public/maps/<pack-id>/map.json`.

The OpenStreetMap credit must stay on screen: "© OpenStreetMap contributors", data under the ODbL.

## Progress against the build order

1. The map: **done** (Angel, Islington: 3,269 buildings, 47 pubs, 16 schools, 314 shops).
2. The people: **done**. About 3,800 people in 1,800 households, from 19 routine templates
   (`src/sim/population.ts`). They walk the real street network (`src/sim/roadGraph.ts`) between
   homes, workplaces, schools, pubs, cafés and shops; commuters, nurses and students leave the patch
   through the road ends. Game clock: 2.5 game minutes per real second at 1×, then 4× and 16×.
   Space pauses; 1, 2, 3 pick a speed. People out and about are bright dots; people inside a building
   are dim dots scattered over its roof; a crowded roof draws a fair sample, about one dot per 30 m²
   (everyone is still simulated and counted).
3. The person card: **done**. Click a dot (a click, not a drag) to open the card: name, job and age,
   where they are now, their home address (real OSM addresses where the map has them, otherwise the
   nearest street), today's routine with the current step highlighted, and Follow. "Lives at" opens
   the household; click a family member to switch to them. Escape closes. Show trail and the
   infection lines ("caught it from", "has infected") arrive with step 4.
4. The infection: **done**. Click someone, then **Make patient zero** on their card. The starting
   disease (`src/sim/disease.ts`) has no symptoms and spreads only by close contact over time: the
   whole household at home, a few close contacts at work, school, the pub (bigger places dilute it),
   a short doorstep contact for deliveries and trades, never passers-by in the street. Infected dots
   turn red (and are always drawn on crowded roofs). The trail glows along the streets the disease
   actually travelled, from where each carrier caught it to where they passed it on, brightest where
   it moved most recently; carriers on the move show a dashed amber line to where they are heading.
   The card shows carrier status, who they caught it from and where, who they have infected, and
   **Show trail** (white: the chain from patient zero to them, and on to their infections).
   Every card has a **spread profile** worked out from the person's real week (`src/sim/profile.ts`):
   hours out and about a day, close contacts Low/Medium/High (thirds of the whole population),
   hours a week outside the area, and their two busiest moments. Exact infection chances stay hidden.
   Childminders look after up to three toddlers from nearby working families (within about 800 m);
   a parent drops off around 08:00 and collects around 17:30, and minded children count as part of
   the childminder's household for close contact while they are there.
   Headless test: a teacher as patient zero reaches about 600 people by day 5; a pensioner sits at
   2 for most of a week first.
5. Points and the skill tree: **done**. You start with 12 points; patient zero costs 2, 5 or 8 by
   how busy they are. Points come from milestones (`src/sim/Simulation.ts`): the first infection at
   each kind of place (school +5, pub +3, GP +3, others +1 to +2), outbreak sizes (10 to 3,000), and
   +2 for every day nobody suspects. The skill tree (button bottom left, or K) is the mockup's screen:
   four branches of seven skills (`src/sim/skills.ts`), each description saying exactly what it does.
   24 skills work now, adding routes such as street spread (Sneezing, Airborne), lingering places
   (Lingering air, Surfaces), shared ventilation, public transport, water and animals (rats, pets,
   pigeons by day, foxes by night). Four Stealth skills need the authorities and the vaccine and are
   marked "coming in a later build". The game pauses while the tree is open. Milestones and
   purchases appear as pop-ups and in the news ticker, whose headlines cheerfully miss the outbreak.
   Balance is a first pass: about 65 points by day 8 with no purchases. The tree is per game for now;
   the brief's "permanent across games" needs saving, which comes with step 6.
6. The front end: **done**. The game opens on a main menu over the slowly turning map: New game,
   Continue (shows the save: disease, day and time, infected), Settings. New game leads to map select
   (Angel playable; all of London and England shown locked) and then naming your disease (random
   suggestions, or type your own). In game, the gear (top right) or Esc opens the pause menu: Resume,
   Save game, Settings, Save and quit to menu. The game saves when it starts, when patient zero is
   picked, at the start of every game day (can be turned off), and when the window is closed or
   hidden. Saves live in the browser's local storage (`src/ui/storage.ts`, about 350 KB); the town is
   rebuilt from its seed, and a loaded game carries on exactly as it would have. Settings: controls
   hint on or off, speed once patient zero is picked, autosave, delete the saved game.
   **The authorities** (added after step 6, because without them nothing fights back): ill people
   report to their GP, which fills the **Suspicion** meter; a big enough outbreak gets noticed even
   with no symptoms. Once noticed, **vaccine** research starts (about six game days, faster when many
   are ill), community testing finds carriers at random, contact tracers work back and forward along
   the trail and isolate who they find (blue dots), and places with three traced cases close for
   three days. **Win**: infect 90% of the patch before the vaccine is ready. **Lose**: the vaccine
   gets there first. The four Stealth skills that were waiting for this now work. Headless balance
   check (3 seeds each): no skills always loses (about 75% infected); a loud Airways build loses
   narrowly (86 to 89%); a quiet Touch and Stealth build wins with the vaccine at 89 to 92%.
   **Difficulty, scoring and unlocks** (the brief's "skill tree permanent across games"): Casual,
   Normal and Hard (`src/sim/difficulty.ts`); winning one opens the next. A new player can only
   evolve the first skill of each branch. Every finished game is scored on the end screen
   (`src/sim/score.ts`: share infected, the win, speed, vaccine left, days hidden, times the
   difficulty), earns up to three stars (a loss earns at most one) and unlock points (one per 100
   score). Unlock points are spent from **Skill tree** on the main menu, following the tree's lines
   (3, 5 or 8 points a skill). The player profile is saved separately from the game
   (`poc.profile.v1`). Headless check: a brand-new player with starter skills loses Casual narrowly
   (86 to 89%); a full quiet build wins Casual with the vaccine at about 77%; Normal and Hard beat
   the test bot by a few percent, to be tuned from real play.
   **Main menu and trail look**: the main menu plays a live outbreak behind it (`src/ui/Attract.ts`,
   a real game with a random patient zero, filmed by a slow low camera that follows the newest
   infections, restarting every few game days), under a big title, numbered menu items, scanlines,
   grain and a LIVE panel. Fonts are bundled (Space Grotesk, Inter via @fontsource). Trails are
   drawn by a shader (`src/render/TrailRenderer.ts`): a bright core with a soft glow, thicker on
   routes used more often, pulses flowing the way the disease travelled, and a ripple for every
   new infection.
   **70 skills**: seven branches of ten (one, two, three, three, one). The original four (Airways,
   Touch, Animals, Stealth) each gained a fourth column; three new branches were added:
   **Daily life** (restless carriers run errands; rush hour, school gates, late nights and match days
   become super-spreader moments), **Resistance** (slows the vaccine, dodges tests and tracers,
   breaks isolation, shortens closures) and **Symptoms** (visible illness that spreads and earns
   points but draws attention, ending in Collapse, which kills a fifth of the ill). New players start
   with the four original first skills; the new branches' first skills cost 3 unlock points.
   Headless check: Resistance builds are the strongest (win Casual, coin flip on Normal); Symptoms
   is the loud, risky style; Daily life is a support branch that works best mixed with others.
7. Tutorial and sound effects: **done**. Sound effects only, no music, synthesised live with the
   Web Audio API (`src/ui/Sound.ts`), so there are no audio files: a soft ping for each new infection
   (throttled, and quieter as the outbreak grows), a heartbeat for patient zero, a chime for points,
   a rising sweep for evolving or unlocking, an alert when the outbreak is noticed, a thud for
   closures, win and lose stings, and quiet menu clicks and hover ticks. Volume is in Settings.
   The tutorial (`src/ui/Tutorial.ts`) plays on the first new game: nine coach-mark steps that
   highlight the real screen and move on when the player does what they ask; skippable at any point,
   and replayable from Settings.

**Easier first game**: Casual was tuned so a new player with only the four starter skills can win
(15 starting points, slower suspicion, a 9-day vaccine, weaker testing and tracing). Headless check:
a teacher as patient zero wins around day 11 to 13; a pensioner still wins, around day 18 to 21.
Normal needs unlocked skills. The skill tree scales its tree up or down to fill the screen.

**Central London (preview)**: zone 1, Kensington to Whitechapel and King's Cross to Elephant &
Castle (9.7 x 5.6 km): 62,570 buildings, about 20,000 simulated people. Pick it on the map screen
(marked Preview; it will later unlock by winning in Angel). Downloaded in 12 tiles
(`npm run map:fetch -- london-central`), a 23 MB map pack. To cope with the size: places are looked
up through a grid, people work near home, routing uses a slightly greedy A*, the trail fades on the
graphics card and only changed streets are uploaded, roads have no extra joint shapes, and saves
went from browser storage to IndexedDB (a London save is about 4.6 MB). Because only a sample of
London's homes is lived in, contact away from home is scaled up on thin maps (`spreadScale`: Angel
1, London about 4.8). Measured: loads in about 4 seconds, 59 to 61 frames a second even at 16x.
The Thames, the Serpentine and other big water come from `npm run map:fetch` plus
`node tools/fetch-water.mjs london-central` (multipolygon relations, joined into outlines and cut
to the map, islands as holes).

**London stages** (`src/data/maps.ts`): Angel (4,000 people), then West End (2.4 x 1.8 km,
12,000), Inner London (5 x 3.4 km, 25,000) and Central London (zone 1, 40,000), each cut from the
one central London pack and unlocked by winning the stage before. Every dot is one person; the real
1.2 million is far beyond what a browser can simulate one by one (about 60,000 is the practical
ceiling, 100,000 takes ~40 s of CPU per game day). Settings has "Unlock all maps (testing)", on for
now. Headless check with only the starter skills on Casual: all four are won (Central London on
about day 15, vaccine at 62%).

Routing searches a junction-only graph: each run of in-between street points becomes one link, so
central London's 187k points become 60k junctions, and weighted A* (W = 1.6) finds routes about 3%
longer than the shortest. Together that made a 40,000-person day about 2.5x cheaper.

The main menu draws the whole central London map with its live outbreak running in the West End,
and starting a game raises the loading cover before anything behind it changes. London stages
reuse that drawn map: the whole city stays visible around the stage, darkened outside its play
area (a shader fade in `MapRenderer.frame`), so a stage never floats on its own in empty space.
Zoomed out, healthy people indoors fade rather than all showing as two-pixel specks.

**Audit pass (December 2026)**: what changed after a full check of all four maps.

- *Play fixes.* Escape closes only the skill tree when it is open, and does nothing on the end
  screen. A finished game can no longer be saved or continued (the save is deleted, even if a save
  was still being written as the game ended), and its pause menu says Game over. "Keep looking"
  leaves a **Results** button that brings the score card back. The isolating and closed counts on
  the HUD are recounted every game hour, so they go down again. The infected counter shows the
  real number at once after Continue. The menu's LIVE panel names the map it is showing.
- *Balance.* Delivery and trades rounds stay local (the next stop is a home within 450 m, rarely up
  to 1.5 km), not anywhere on the map. Pigeons and foxes carry the disease to a place within their
  range (400 m by day, 900 m by night) with odds matched to Angel and scaled by `spreadScale`, so
  they work on the big maps too. Outbreak-size milestones carry on to 5,000, 10,000, 20,000 and
  30,000 (+8 each), and their headlines go by the share of the map infected. The Speed score's
  day to beat grows with the map: 16, 19, 21 and 23 days (`src/sim/score.ts`).
- *Speed.* The contact step keeps its counts in typed arrays and finds rat and pet neighbours
  through a grid when first needed (`PlaceGrid` in `src/sim/places.ts`); the router uses a typed
  heap and does not remember one-off routes (`route(a, b, remember)` in `src/sim/roadGraph.ts`);
  the dot renderer does nothing while paused and uploads only buffers that changed; the town is
  built about 2.5 times faster and comes out identical. CPU per game day, before and after:
  West End 1.1 to 4.4 s, now 0.3 to 1.3 s; Inner London 2.5 to 10.3 s, now 0.9 to 1.8 s; Central
  London 5.8 to 18.1 s, now 2.2 to 3.1 s. The longest single update on Central London went from
  1.3 s to about 0.19 s.
- *Saves.* The save format stores typed arrays straight into IndexedDB (Central London: 5.3 MB,
  written in about 13 ms, was 7.1 MB and 93 ms). Saves from earlier formats do not load.

- *From the code review.* Space and 1/2/3 do nothing while the pause menu, skill tree or end screen
  is up. The save database stays open, so the save made as the window closes is really written, and
  a save that fails says so (Save and quit asks before throwing the game away). A save that can
  never load is deleted. Jumping to a household member goes to where they are even when their dot
  is not drawn. The camera turns the short way round after the menu. Ill couriers stop their
  rounds. Parents really do the childminder drop-off and pick-up. A place can close again after it
  reopens. A Restless errand no longer sends someone home from a later shift. Secondary pupils go
  to one of the eight nearest schools, not anywhere on the map.
- *Checked after all of it* (test bot, Casual, starter skills only): Angel won on day 10, West End
  day 11, Inner London day 12. Central London is now a narrow loss with starter skills (86%), and
  is won on day 12 with unlocked skills on Casual and Normal: local schools removed the cross-city
  mixing that carried it before.
- *Balance pass.* Street spread now counts: each passer-by the 5-minute check sees stands for the
  30 it misses (`STREET_SEEN`), times `spreadScale`. Sneezing went from 0.2% of infections to
  about 6% on Angel and 8% on Central London; the full Airborne line gives about 14%. The
  authorities grow with the map: tests and tracers per hour are multiplied by people / 4,000, a GP
  report counts for less (divided by the square root of that), and the vaccine takes longer on
  bigger maps (x1.19, x1.33 and x1.41 on the London stages). Checked: Casual with starter skills
  wins Angel (day 10), West End (11) and Inner London (13); Central London stalls at 88% and needs
  one more skill (Sneezing alone wins it on day 20). Normal and Hard with unlocked skills win all
  the maps tried (days 7 to 12).
- *Last four review items.* People now go to leisure venues (cinemas, theatres, gyms): about three
  in ten pub evenings and weekend lunches go to the nearest few venues instead, so Air conditioning's
  venue bonus and the venue headline work. Skills are applied in the tree's order, so the same set
  always gives the same disease whatever order it was bought in. Skills bought late still count:
  Hard to test pushes back a vaccine that has already started, and shorter isolation or closures
  apply to people already isolating and places already shut. A delivery stop is timed from the
  real arrival, so rounds are the same at every speed. Save format is now 7 (the towns changed).
  Checked on Casual with starter skills: Angel won on day 12, West End 14, Inner London 14,
  Central London 20 (vaccine at 89%).

**Second pass (December 2026)**: what was added after the audit.

- *Harder Normal and Hard.* A growing outbreak is now noticed for its size (`sizeNotice` in
  `src/sim/difficulty.ts`), the vaccine is quicker (4.5 and 3 days before map scaling) and tests
  and tracers are busier. Campaign check from a new profile (a test player that spends each game's
  unlock points): Casual and Normal are won first try on every map with the vaccine at 46 to 90%
  on Normal; Hard is lost about half the time and takes two to four tries a map.
- *Starting diseases* (`STRAINS` in `src/sim/disease.ts`, picked on the name screen): The Whisper
  (the original), The Blaze (more contacts and 3 extra points, but carriers fall ill) and The
  Stray (rats from the start, stronger animals, weaker person to person).
- *Abilities* (`ABILITIES` in `src/sim/Simulation.ts`, bar above the skill tree button, keys Q, W,
  E): Super-spreader event (contact away from home doubles for six hours), Lie low (half the
  spread, a third of the suspicion, tests and tracing, for twelve hours) and Mutate (vaccine back
  8 points). Each costs points and rests for two or three game days.
- *The authorities on the map* (`src/render/AuthorityRenderer.ts`): a blue no-entry marker over
  every closed place and a blue ripple where tracers have just sent someone home.
- *End screen recap* (`src/sim/recap.ts`): the moments that decided the game in order, where most
  infections happened, the biggest spreader, and a tip after a loss or a narrow win.
- *Challenges* (`src/sim/challenges.ts`, main menu): ten extra goals for a win, each worth unlock
  points once. The map screen shows each map's best score and stars.
- *Ambience* (`setMood` in `src/ui/Sound.ts`): a synthesised city hum and low drone that gains a
  pulse as the vaccine nears and thins out as the city empties. Not yet tuned by ear.
- *Touch and small screens*: one finger moves the map, two fingers pinch to zoom, twist to turn
  and slide to tilt; below 900 px wide the top bar scrolls sideways and the person card becomes a
  bottom sheet. Tested with simulated touches, not on a real phone.
- *Lighter*: the scene is not redrawn while paused behind a menu; building colours are bytes and
  their unused normals are dropped. "Unlock all maps (testing)" is now off for new players.
- *Manchester* (`manchester-centre`, 2.7 x 2.7 km, 14,000 people, opens after the West End): the
  first map outside London, with the Irwell and the canals. Long culverts and tunnels are no
  longer drawn as open water by the map builder. The map files were already rounded to 0.1 m, so
  there was nothing to gain there; over the wire the London pack is 6.3 MB gzipped.
- Save format 8 (strain, ability cooldowns and recap figures added).

All seven build steps are done. Still open from the brief: confirm the OSM share-alike point
before selling anything, search the trade mark register for Point of Contact, and wrap the game
as a desktop app for Steam.
