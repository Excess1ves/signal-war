# Game Brief: Ghost Signal *(guessed)*

## In your words
a near future fps game where the based near future. I want it to be call of duty inspired with a perk system, but the perks are tied to the gear you are wearing. I want it to feel like a classic cod game and have high detail assets

1. Session: Multiplayer deathmatch
2. Gear perks: perk 1 can be comms where you hear footsteps better perk 2 can be exo where you spint faster and perk 3 can be damper boots which would be like ninja
3. Perk count: 3 slots
4. Feel: classic cod pace
5. Look: Usual
6. Challenge: feel like cod gameplay
7. Goal: usual
8. Slice or test: usual

**Pitch:** A classic-CoD-paced deathmatch in a rain-soaked near-future city where your perks *are* the gear you wear: a comms headset that hears footsteps, an exo frame that sprints faster, damper boots that go silent.

**Genre:** First-person shooter + competitive multiplayer (deathmatch vs bots)

**Controls:** WASD move, mouse look, left click fire, right click aim down sights, Shift sprint, C crouch, Space jump, R reload, G frag grenade, 1/2 swap weapon, Tab scoreboard, Esc pause (sensitivity setting) *(inferred (strong))*

**Question:** Do gear-tied perks make the loadout choice matter in a fast CoD-style deathmatch, hearing a rusher before he rounds the corner?

**Hooks:** Perks are physical gear, one per slot (head / body / boots); you see your gear, and it changes what you hear, how fast you move and how loud you are.

**Intent:**

## Look and references
- Look: high-detail 3D near-future megacity district at night in the rain. Wet asphalt reflecting magenta and cyan neon signage, concrete overpasses, shuttered storefronts, parked autonomous cars, cargo containers, scaffolding; rain streaks and distance fog. Bots are fully modelled soldiers in tactical rigs (visors, plate carriers, exo struts) with their gear visible. Detailed weapon viewmodels: rails, optics, magazines, an emissive ammo counter on the receiver. Palette: deep blue-black night; neon magenta and cyan accents; warm sodium-orange streetlights; red for enemy name tags and damage. Signature detail: your gun's ammo counter glows on the receiver and flickers red when low. Every figure drawn, no emoji, no plain circles. Built in code in the browser (modelled geometry, lighting, materials), no imported store assets. *(setting provisional)*
- References: Call of Duty 4 / MW2 multiplayer (pace, ADS snap, hit markers, three-tier perks, killfeed, three-lane maps); Titanfall 2 / Advanced Warfare for the near-future gear *(guessed)*.
- View: 3D · Camera: first person, weapon viewmodel, ADS zoom, sprint bob.

## First minute
A loadout screen shows three gear slots on a mannequin: Comms Headset, Exo Frame and Damper Boots equipped, each naming its perk. Pick carbine or SMG, press Deploy. You spawn in a neon alley in rain; minimap and score (0/30) on screen. Sprint, and the Exo Frame kicks your speed up with a servo whine. Within 15 seconds you hear heavy footsteps to the left, louder and clearer thanks to Comms, and a faint marker pulses on the screen edge. You ADS at the corner, the bot steps out: hit markers, kill sound, "+100", killfeed line. Then a crouch-walking bot you never heard drops you; respawn, and swap your boots at the respawn loadout. The hook pays off at the first corner you heard coming.

## Challenge
First fight within 20 seconds. Bots react with a human delay, miss sometimes, strafe, and throw grenades from about minute two; some wear Damper Boots, so you can't hear them. A death costs a 3-second respawn and your streak. You lose when a bot reaches 30 kills first. Bots get sharper as the match goes on; Recruit / Regular / Veteran on the title screen. *(inferred (strong))*

## Core loop
- Pick gear (3 slots = 3 perks) and a primary → deploy.
- Move the lanes, listen, take fights on your terms → kill, score, streak.
- Die → respawn far from your killer, change gear at the respawn screen.
- First to 30 kills, or most at 10:00, wins → rematch one key away.
- Leads: the shooter leads aiming, guns and hit feedback; competitive multiplayer leads the match, score, respawns and bots; your words lead the gear perks.

## Goal & fail state
- Win: first to 30 kills in free-for-all deathmatch, or most kills at 10:00 *(inferred (strong))*.
- Lose: a bot gets 30 first or leads at time. End scoreboard; Rematch one key away.

## Features
- [x] Classic-CoD gunplay: ADS snap, recoil, hit markers with a tick, kill sound, regenerating health with red-edged screen, damage direction indicators
- [x] 3 gear slots, 2 pieces each, one perk per piece. Head: Comms Headset (enemy footsteps louder, heard farther) · Targeting Visor (enemy name tags from far, less sway) *(guessed)*. Body: Exo Frame (faster, longer sprint) · Ballistic Plating (more health, slower sprint) *(guessed)*. Boots: Damper Boots (silent footsteps, bots can't hear you: ninja) · Grip Boots (faster ADS, steadier aim on the move) *(guessed)*
- [x] Footstep audio that matters: positional sound; bots hear you and you hear bots, unless dampers
- [x] Weapons: KV-9 carbine, Vex SMG, sidearm, frag grenades; each with its own kick, flash and sound; low-ammo warning and empty click
- [x] 6 bots, 3 behaviours: SMG rushers, mid-range carbine, anchors holding long lanes; they wear gear too, visibly
- [x] One mirrored three-lane night-city map with loops and cover; spawns away from the killer
- [x] HUD: minimap (bots show when they fire), score, timer, killfeed, ammo, match-point call at 29, end scoreboard

## Your systems
- gear-tied perk system · in the slice
- comms (hear footsteps better) · in the slice
- exo (sprint faster) · in the slice
- damper boots (like ninja) · in the slice
- multiplayer deathmatch · thin stand-in *(guessed)*

## Keep
-

## Avoid
-

## Out of scope
- Killstreaks (recon drone, airstrike): add it as a feature
- Weapon attachments and mods: add it as a feature
- Sound shaped by walls and rooms: add it as a feature
- Replays and a killcam: add it as a feature
- Wall runs and slides: change it after play
- More maps, a campaign: grow it
- Matches between machines, matchmaking, ranks: needs a server
- Online: dedicated servers: needs a server, so not built; built instead: 6 bots, named as bots, free-for-all on one machine

## Build order
1. The slice: one free-for-all match on the three-lane map vs 6 bots: loadout with 3 gear slots, footstep audio, all six perks working, first to 30 or 10 minutes, win/lose scoreboard, rematch.
2. Tune perk numbers in config.js after play.

---
**Kill condition:** if the gear choice still doesn't change how you play after two tuning rounds (perks feel like stat noise).

**Who it's for / what they feel:** classic CoD multiplayer fans who want that pace with a loadout that changes what they hear and how they move.

**Games you love / don't:** love classic Call of Duty (the pace and perks).
