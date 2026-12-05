# Game Brief: Ghost Signal: Signal War *(guessed)*

## In your words
thought this was going to be a mp game
combine all 3
Ghost Signal multiplayer, combine all 3

1-8: skipped (usual answers taken)
After play: gameplay feels like it is good, graphics needs serious work, lighting and sound as well. how do we improve? How have some already generated assets in this folder C:\Users\lil_w\OneDrive\Desktop\claudcodexgame\Art\Tripo I also have a tripo 3d subscription to generate assets.

**Pitch:** 6v6 in a rain-soaked neon city: capture radio relays to see the enemy, strip gear off the soldiers you drop, and rank up between matches to unlock more gear.

**Genre:** First-person shooter + competitive multiplayer (team deathmatch with objectives, bots in every seat but yours)

**Controls:** Ghost Signal's, plus F (tap to pick, hold to take) gear from a fallen soldier, 4 to launch the recon drone *(inferred (strong))*

**Question:** Do relays (seeing the enemy) and gear salvage (changing your perks mid-match) make every fight a choice of what to grab and where to stand, not just who shoots first?

**Hooks:** Information is the prize: relays light up the enemy for your team, while Jammer gear and Damper Boots hide you; every kill can change your perks.

**Intent:**

## Look and references
- Look: Ghost Signal's look, kept: high-detail 3D near-future megacity at night in the rain, neon on wet asphalt, fully modelled soldiers with visible gear, detailed guns with a glowing ammo counter. After play: your Tripo rifle (the KV-9 in your hands and the bots'), visor helmet, comms headset, plate carrier, ammo rig, exo frame and damper boots, reduced in Blender and worn by every soldier; streetlamps that light the street and cast shadows, light shafts in the rain, reflections of the real city, contact shadows, lightning with thunder, a colour grade; sound placed in 3D around you with street echo, layered gunshots that arrive late from far away, bullets that whiz past, impacts, rain, distant traffic and sirens. New: three relay masts with dishes and a beacon that glows cyan (yours) or red (theirs), holo letters A/B/C above them; teammates with cyan name tags and armbands, enemies red; gear crates where soldiers fall. Every figure drawn, no emoji, no plain circles. *(provisional)*
- References: Call of Duty 4 multiplayer (UAV as information, create-a-class, rank-ups and the one-more-match loop, Domination's three points); Ghost Signal (gear as perks) *(guessed)*.
- View: 3D · Camera: first person, as Ghost Signal.

## First minute
Loadout shows your three gear slots and your rank (Rank 1, 0 XP) with the next unlock. Deploy with 5 bot teammates in the west courtyard; teammates call "Moving on B" and push out; the HUD shows relays A, B, C in grey. You sprint to the nearest relay and stand in its ring; it fills cyan, captured, "+50", and a radar sweep pulses enemy red dots onto your minimap. You follow a dot round a corner and win the fight; the enemy drops a gear crate; holding F shows their Jammer Headset; you take it, your head slot changes, and the enemy's sweeps stop seeing you. The hook pays off at the first sweep that shows you an enemy before they show themselves.

## Challenge
First fight within 30 seconds at the nearest relay. Enemy bots move in groups of 2-3, contest relays, flank down alleys and throw frags from minute two; some wear Jammers, so sweeps miss them. Losing a relay hands the enemy sweeps of you. A death costs a 3-second respawn, your streak, and drops your gear for anyone to take. A lost match still pays XP. Regular by default; Recruit / Veteran on the title. *(provisional)*

## Core loop
- Pick gear and gun → deploy with your squad.
- Take and hold relays → sweeps show enemies → fight on your terms.
- Kill → salvage one piece of their gear → your perks change; 3 kills in a row → recon drone.
- Score 200 or lead at 10:00 → XP → rank up → new gear unlocked → next match.
- Leads: the shooter leads aiming and guns; competitive multiplayer leads teams, score, respawns and bots; your words lead gear, relays and ranks.

## Goal & fail state
- Win: your team reaches 200 first (1 per kill, 1 per relay held every 5 s), or leads at 10:00 *(provisional)*.
- Lose: the enemy team does. End screen: scoreboard, XP earned, rank-up and its unlock; Rematch.

## Features
- [x] 6v6 team deathmatch: you + 5 bot teammates vs 6 bots; cyan / red name tags and armbands; team scoreboard
- [x] Three relays (A/B/C): stand in the ring to capture; each held relay ticks score and sends a radar sweep every 10 s that puts enemies on your team's minimap; holding two or more adds enemy footstep markers
- [x] Gear perks from Ghost Signal plus a third head piece, the Jammer Headset (hidden from sweeps and drones)
- [x] Gear salvage: fallen soldiers drop a gear crate; hold F to swap one piece into your matching slot
- [x] Killstreak: recon drone at 3 kills in a row, sweeps the map for 15 s
- [x] XP and ranks saved in this browser: each rank unlocks a gear piece or gun variant, shown on the loadout
- [x] Team bots that push relays in groups of 2-3, flank, and pick up gear themselves

## Your systems
- radio relays (Signal War) · in the slice
- take gear from kills (Salvage Run) · in the slice
- rank-ups and unlocks (the one-more-match loop) · in the slice *(guessed)*
- killstreaks · thin stand-in *(guessed)*
- multiplayer · thin stand-in *(guessed)*

## Keep
- gameplay feels like it is good *(you said)*

## Avoid
-

## Out of scope
- More killstreaks (sentry, airstrike): add it as a feature
- More maps: grow it
- Prestige and seasons: grow it
- Online matches, matchmaking, ranks shared between players: needs a server
- Online: dedicated servers: needs a server, so not built; built instead: 11 bots, named as bots, filling both teams on one machine

## Build order
1. The slice: one 6v6 match on Kaito Crossing with relays, sweeps, gear salvage, the drone streak, win or loss, then XP and a rank-up on the end screen.
2. Tune relay timers, sweep rate and the XP curve in config.js after play.

---
**Kill condition:** if relays and salvage still don't change where you go and what you wear after two tuning rounds (it plays like Ghost Signal with flags).

**Who it's for / what they feel:** classic CoD multiplayer fans who want the one-more-match pull and the feeling of out-thinking a lobby, not just out-aiming it.

**Games you love / don't:** love classic Call of Duty multiplayer.
