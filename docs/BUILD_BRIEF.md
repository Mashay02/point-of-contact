# Point of Contact: build brief

Written 4 December 2026 as the handover for the first build session. Copied from the Plague Inc project on claude.ai. Read this first, then build in the order given under "Build order".

- Full design doc, including the Plague Inc. research: https://claude.ai/artifact/N5Zhs4amVz1shvXdRNQSmL (local copy: `docs/design-doc.txt`)
- UI mockups (main screen, household view, skill tree): https://claude.ai/artifact/7Tf2jU6KyPJHzmfM145ZNy (local copies: `docs/mockups/`)

## The game in one paragraph

A Plague Inc. style game where you play the disease, but at street level. Plague Inc. only tracks three counters per country; this game simulates individual people on a real map. You pick one person as patient zero, then watch the infection move person to person through homes, workplaces, pubs and buses, drawn as glowing trails on the streets. You earn points, spend them in a skill tree, and try to spread before the authorities trace you and a vaccine is finished.

"Point of Contact" is a working title. A UK trade mark search has not been done. Borrow the mechanics, but use our own names, trait list and art.

## Decisions

| Area | Decision |
| --- | --- |
| Platform | PC first, sold on Steam. Phones possibly later |
| How it is built | Web based, on 3D map technology, wrapped as a desktop app for Steam later. The simulation is kept separate from the drawing (see Technical rules) |
| Map | Real OpenStreetMap streets and buildings. England is the base game; other countries are paid map packs. London is the first test area |
| Price | Paid and cheap, about £3, with map packs doing the earning |
| Starting a game | You pick a person as patient zero. It costs points, and busier people cost more |
| People | Shown as coloured dots: healthy, carrier, ill. Each has a random name, age, job and daily routine drawn from 10 to 20 templates (shift worker, student, pensioner, delivery driver and so on), created as you zoom in |
| Homes and venues | Click a person to see where they live, then the household and how many in it are infected (for example 3 of 4). Venues work the same way, such as 12 of 40 pub regulars |
| Vehicles | Simple blocky buses on real routes and stops, each showing how many passengers are infected. Not in the first build |
| Animals | Rats, pigeons, foxes, pet dogs and cats |
| What infection does | Carriers with no symptoms spread best. Ill people stay home, infect the household and visit the GP. Deaths are an optional late upgrade |
| Detection | A suspicion meter per area, fed by GP and hospital reports. Once detected, tracers work back along the trail, isolating people and closing venues. Not in the first build |
| Points | Start with a few. Earned at milestones (first school, first new town, a day undetected), not per infection |
| Skill tree | Permanent across games, with early choices locking in a style such as stealthy or fast and deadly |
| Goal | Infect the whole UK before the vaccine is finished, in stages: street, town, county, country |
| Game length | Open-ended, from 20 minutes to an hour or more, with save and resume |
| Replay value | The skill tree, a different town or patient zero each time, unlockable disease types, challenge runs, shareable replays |
| Daily life | Rush hour, the school run and match days are super-spreader moments |
| Tone | The simulation is played straight; the humour lives in news headlines and character details |
| Sound | Sound effects only, no music |
| Later | A mode where you play the authorities, and two-player disease against authorities |

## First playable version

Deliberately tiny: a patch of central London, a few thousand dots with homes, jobs and pubs, and one disease. No authorities and no vehicles yet.

Flow from launch to playing:

1. Main menu: New game, Continue, Settings.
2. Map select: the small London patch is playable; full London is shown but locked.
3. Name your disease.
4. Zoom in and pick patient zero.
5. Watch it spread, with pause, speed controls and save.

Also in this build: sound effects, and a tutorial on the first new game that the player can skip.

The starting disease is weak and quiet. It has no symptoms and only passes through close contact over time, so households and workmates catch it and a passer-by does not. The first points buy upgrades such as Coughing, which spreads further but starts to get noticed.

## Build order

The riskiest parts come first, and every step ends with something you can see and test.

1. **The map.** Download the London patch from OpenStreetMap and draw its roads and buildings on a dark 3D map you can zoom and tilt.
2. **The people.** Give the patch homes, workplaces and pubs, then fill it with dots that follow a daily routine on a game clock, with pause and speed controls.
3. **The person card.** Click a dot to see name, job, routine, home and household.
4. **The infection.** Pick patient zero, spread by close contact, colour the dots and draw the trail.
5. **Points and the skill tree.** Milestone points, and the first few skills starting with Coughing.
6. **The front end.** Main menu, map select with full London locked, name your disease, save and continue.
7. **Tutorial and sound effects.**

If time runs out, stop after step 4: that is enough to tell whether the game is fun.

## Technical rules

- Web based, and committed to it. Plain code, no game-engine editor. It gets wrapped as a desktop app for Steam later. The same code should be able to run on PC, Mac and in a browser.
- Keep the simulation completely separate from the drawing. The simulation (people, routines, infection, points, skills, save data) must run with no knowledge of how it is drawn, and the renderer only reads from it. If the game ever outgrows web technology, the graphics can be swapped or ported to an engine such as Unity while the simulation rules carry over.
- Maps are data files. Each playable area is a data pack the game loads, so new towns and countries can be added later as map packs without changing the code.
- Leave room for later features without building them now: the authorities and contact tracing, vehicles, animals, a play-as-the-authorities mode and two-player.
- Single player only for now.

## Look and screens

- Dark map, background about `#0A0E15`, buildings as flat-coloured blocks in dark blue-grey, extruded to different heights.
- Buildings must look like a real mix: rows of narrow terraces, wide low sheds, mid-size blocks and the odd tower. Never a regular big-small-big-small pattern. Where the map data has no height, guess one from the building's type and footprint, with some variation.
- Buses, when they are added, are simple but recognisable: a light body, a dark window strip and wheels, with infected passengers shown as red dots in the windows.
- Infection shown in red-orange (`#FF4D3D`) as glowing lines along roads, with a dashed amber line for where it is heading.
- Camera: scroll to zoom; hold the middle mouse button and drag to tilt down towards a street-level view.
- Dark only to start. No light mode.
- Small UI so the map dominates.

**Main screen**

- Top bar: place, day and time; infected count; points; vaccine progress bar; suspicion meter. Settings gear at top right.
- Left: person card for the selected dot. Name, job and age, infection status, a "Lives at" row that opens the household, routine, who they caught it from, how many they have infected, and Show trail and Follow buttons.
- Bottom left: Skill tree button. Bottom right: pause, play, fast forward.
- Bottom edge: news ticker with headlines reacting to the outbreak.

**Household view:** the tilted camera on the selected house, with a panel listing each resident, their job, whether they are infected and for how long, a count such as 3 of 4 infected, and where they go next.

**Skill tree:** four main branch buttons down the left. Clicking one opens out its seven skills as a branching tree in the middle: one first skill, which splits into two, then three, then joins into one final skill. Each skill is a rounded tile with its own icon, joined by lines. Owned skills are filled red and glow, skills you can buy are outlined red, the rest are locked. A side panel shows the selected skill's description, cost, what it needs, and the buy button. (Confirmed by Ryan on 4 December: four main branches that each open into their in-depth skills.)

| Branch | First skill | Then | Then | Final skill |
| --- | --- | --- | --- | --- |
| Airways | Coughing | Sneezing, Deep cough | Lingering air, Crowds, Vents | Airborne |
| Touch | Dirty hands | Surfaces, Shared food | Cash and cards, Public transport, Takeaways | Water supply |
| Animals | Rats | Pigeons, Pets | Fleas, Foxes, Bins | Species jump |
| Stealth | Slow onset | Mild cases, Looks like a cold | Hard to test, False negatives, Scrambled trail | Mutation |

The individual skills and all point costs are proposals, not confirmed decisions. The mockup `docs/mockups/SkillTree.dc.html` holds draft descriptions, costs and icons for all 28.

## Map data: what is known

- OpenStreetMap data is under the Open Database License. Commercial use is allowed with no fees. The game must credit "© OpenStreetMap contributors" and say the data is under the ODbL.
- If the map data itself is improved (for example by adding building heights), players can ask for that improved dataset under the same licence. This point needs confirming before anything is sold. This is not legal advice.
- OpenStreetMap's own tile servers and API are not for commercial apps, so the data must be downloaded and bundled or self-hosted.
- Building heights are sparse. One global study found about 7% of buildings have a height or floor count, and under 1% in the one English area it listed. Expect to guess most heights from building type and footprint.
- A 2021 count for Great Britain found 43% of buildings tagged only as "building" with no type, so house versus flats will often be guessed too.
- Bus stops, pubs, schools and shops are tagged, but coverage for London has not been checked yet.

## Raised on the call but not decided

- A day and night cycle tied to people's routines, suggested in place of a light mode.
- Letting players start the outbreak in their own town.
- Sound effect ideas: a ping on each new infection. Nothing else was specified.
- Similar games, from one quick search that was not verified: Infection Free Zone (zombie survival on real OpenStreetMap streets) and a small prototype called Human.Kapital. Both have you fighting the outbreak; none was found where you play the disease at street level.

## How to start a session

Ryan should not have to repeat any of this. Read this whole brief, then carry on from the build order. Show something working at the end of each step before moving to the next. Ask only if something here is contradictory or missing.

## Still open

- Download the London data and see how the real buildings look.
- Search the UK trade mark register for Point of Contact.
- Confirm the share-alike point before charging for anything.
- Confirm the skill tree's individual skills and point costs.
