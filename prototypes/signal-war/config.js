// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do relays (seeing the enemy) and gear salvage (changing your perks mid-match) make every fight a choice of what to grab and where to stand, not just who shoots first?
// Date: 2026-12-05
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
// Units: metres, seconds, degrees unless named otherwise.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.6, min: 0, max: 1, step: 0.05 },

  // ---- Look: light, reflections, post (read at load; reload the page after changing) ----
  exposure: { value: 1.25, min: 0.5, max: 2.5, step: 0.05 },
  sky_light: { value: 1.1, min: 0, max: 3, step: 0.05 },          // the night sky's fill light
  moon_light: { value: 1.4, min: 0, max: 4, step: 0.05 },         // the shadow-casting moon
  lamp_intensity: { value: 160, min: 0, max: 400, step: 10 },     // street lamp spot lights
  lamp_shadows: { value: 4, min: 0, max: 8, step: 1 },            // how many lamps cast shadows
  fog_density: { value: 0.016, min: 0, max: 0.05, step: 0.001 },
  ground_roughness: { value: 0.72, min: 0.2, max: 1, step: 0.02 },  // lower: wetter, sharper reflections
  ground_reflect: { value: 2.2, min: 0, max: 5, step: 0.1 },      // how much of the city the street reflects
  env_reflect: { value: 1.0, min: 0, max: 3, step: 0.1 },         // reflections on everything else
  bloom: { value: 0.8, min: 0, max: 2, step: 0.05 },
  ao: { value: 0.9, min: 0, max: 1, step: 0.05 },                 // contact shadows where surfaces meet (0 = off)
  saturation: { value: 1.12, min: 0, max: 2, step: 0.02 },
  contrast: { value: 1.08, min: 0.5, max: 1.6, step: 0.02 },
  vignette: { value: 0.35, min: 0, max: 1, step: 0.05 },
  grain: { value: 0.035, min: 0, max: 0.2, step: 0.005 },
  lightning_every: { value: 40, min: 0, max: 200, step: 5 },      // mean seconds between lightning flashes (0 = none)
  reverb: { value: 0.32, min: 0, max: 1, step: 0.02 },            // how much the street echoes
  sensitivity: { value: 1.0, min: 0.2, max: 3, step: 0.05 }, // mouse look multiplier (pause screen)

  // ---- Match (6v6 Signal War) ----
  team_size: { value: 6, min: 2, max: 8, step: 1 },           // per team; every seat but yours is a bot, named as a bot
  score_limit: { value: 200, min: 20, max: 500, step: 10 },   // first team to this score wins
  time_limit: { value: 600, min: 60, max: 1200, step: 30 },   // seconds; higher score at the horn wins
  kill_points: { value: 1, min: 0, max: 5, step: 1 },         // team score per kill
  respawn_time: { value: 3, min: 1, max: 8, step: 0.5 },      // seconds dead before respawn
  match_point_at: { value: 20, min: 1, max: 60, step: 1 },    // score from the limit that calls MATCH POINT

  // ---- Relays ----
  relay_radius: { value: 5.5, min: 2, max: 10, step: 0.5 },   // capture ring radius (m)
  capture_time: { value: 6, min: 1, max: 20, step: 0.5 },     // seconds for one soldier to capture a neutral relay
  capture_crowd: { value: 0.5, min: 0, max: 2, step: 0.1 },   // extra capture speed per extra teammate in the ring
  relay_tick: { value: 5, min: 1, max: 20, step: 1 },         // seconds between score points per held relay
  sweep_interval: { value: 10, min: 3, max: 30, step: 1 },    // seconds between radar sweeps from each held relay
  sweep_reveal: { value: 3, min: 0.5, max: 10, step: 0.5 },   // seconds a swept enemy stays on the minimap
  intel_relays: { value: 2, min: 1, max: 3, step: 1 },        // relays held before enemy footsteps get marked for your team

  // ---- Salvage ----
  crate_life: { value: 30, min: 5, max: 120, step: 5 },       // seconds a dropped gear crate stays
  take_hold: { value: 0.5, min: 0.1, max: 2, step: 0.05 },    // seconds holding F to take a piece
  take_range: { value: 2.2, min: 1, max: 5, step: 0.1 },      // metres from a crate to reach it
  bot_chase_radius: { value: 30, min: 5, max: 80, step: 1 },     // metres: a bot leaves its relay to chase a shot or a sweep only this close
  bot_salvage_chance: { value: 0.35, min: 0, max: 1, step: 0.05 }, // chance a passing bot goes for a crate

  // ---- Killstreak: recon drone ----
  drone_streak: { value: 3, min: 1, max: 10, step: 1 },       // kills in a row to earn it
  drone_time: { value: 15, min: 3, max: 60, step: 1 },        // seconds it keeps the enemy on your minimap
  drone_pulse: { value: 2, min: 0.5, max: 5, step: 0.5 },     // seconds between its sweeps

  // ---- XP and ranks (saved in this browser) ----
  xp_kill: { value: 100, min: 0, max: 500, step: 10 },
  xp_capture: { value: 50, min: 0, max: 500, step: 10 },
  xp_salvage: { value: 50, min: 0, max: 500, step: 10 },
  xp_win: { value: 600, min: 0, max: 3000, step: 50 },
  xp_loss: { value: 250, min: 0, max: 3000, step: 50 },
  rank_xp: { value: 900, min: 100, max: 5000, step: 50 },     // XP for rank 2; each next rank needs this much more than the last step

  // ---- Player movement (classic CoD pace) ----
  walk_speed: { value: 4.7, min: 2, max: 8, step: 0.1 },      // m/s
  sprint_speed: { value: 6.6, min: 4, max: 11, step: 0.1 },   // m/s, before gear
  crouch_speed: { value: 2.3, min: 1, max: 4, step: 0.1 },    // m/s
  ads_move_mult: { value: 0.62, min: 0.3, max: 1, step: 0.02 }, // speed while aiming down sights
  accel: { value: 55, min: 10, max: 120, step: 5 },           // ground acceleration, m/s^2
  air_accel: { value: 9, min: 0, max: 40, step: 1 },
  jump_speed: { value: 4.6, min: 2, max: 8, step: 0.1 },      // m/s upward
  gravity: { value: 15, min: 5, max: 30, step: 0.5 },         // m/s^2
  sprint_time: { value: 4, min: 1, max: 12, step: 0.5 },      // seconds of sprint before it runs out
  sprint_recover: { value: 0.8, min: 0.1, max: 3, step: 0.1 }, // sprint seconds regained per second
  sprint_to_fire: { value: 0.22, min: 0, max: 0.6, step: 0.02 }, // delay before you can fire out of a sprint
  eye_height: { value: 1.62, min: 1.3, max: 1.9, step: 0.01 },
  crouch_eye: { value: 1.08, min: 0.7, max: 1.4, step: 0.01 },

  // ---- Health ----
  max_health: { value: 100, min: 30, max: 300, step: 5 },
  regen_delay: { value: 4.5, min: 1, max: 10, step: 0.5 },    // seconds out of damage before health comes back
  regen_rate: { value: 55, min: 10, max: 200, step: 5 },      // health per second while regenerating
  headshot_mult: { value: 1.5, min: 1, max: 3, step: 0.1 },

  // ---- Gear perks: head ----
  comms_hear_mult: { value: 2.2, min: 1, max: 4, step: 0.1 },   // Comms Headset: footstep hearing range multiplier
  comms_volume_mult: { value: 1.9, min: 1, max: 4, step: 0.1 }, // Comms Headset: enemy footstep loudness
  comms_marker_time: { value: 0.9, min: 0.2, max: 3, step: 0.1 }, // Comms Headset: screen-edge marker life per step
  tag_range: { value: 20, min: 5, max: 60, step: 1 },            // enemy name tags shown within this range
  visor_tag_range: { value: 60, min: 10, max: 120, step: 1 },    // Targeting Visor: name tag range
  visor_sway_mult: { value: 0.45, min: 0, max: 1, step: 0.05 },  // Targeting Visor: aim sway multiplier

  // ---- Gear perks: body ----
  exo_sprint_mult: { value: 1.28, min: 1, max: 2, step: 0.02 },  // Exo Frame: sprint speed multiplier
  exo_sprint_time: { value: 9, min: 2, max: 20, step: 0.5 },     // Exo Frame: seconds of sprint
  exo_jump_mult: { value: 1.15, min: 1, max: 2, step: 0.05 },    // Exo Frame: jump boost
  plating_health: { value: 135, min: 100, max: 250, step: 5 },   // Ballistic Plating: max health
  plating_speed_mult: { value: 0.9, min: 0.6, max: 1, step: 0.02 }, // Ballistic Plating: all movement

  jammer_tag_range_mult: { value: 0.5, min: 0, max: 1, step: 0.05 }, // Jammer Headset: how far enemy name tags show you (fraction)
  // ---- Gear perks: boots ----
  step_radius_walk: { value: 13, min: 2, max: 40, step: 1 },     // how far a walking footstep carries (m)
  step_radius_sprint: { value: 22, min: 2, max: 60, step: 1 },   // sprinting footstep
  step_radius_crouch: { value: 4, min: 0, max: 20, step: 1 },    // crouch-walking footstep
  damper_radius_mult: { value: 0, min: 0, max: 1, step: 0.05 },  // Damper Boots: footsteps carry this fraction (0 = silent)
  grip_ads_time: { value: 0.11, min: 0.04, max: 0.4, step: 0.01 }, // Grip Boots: time to aim down sights
  grip_move_spread_mult: { value: 0.45, min: 0, max: 1, step: 0.05 }, // Grip Boots: spread from moving
  ads_time: { value: 0.21, min: 0.05, max: 0.6, step: 0.01 },    // base time to aim down sights

  // ---- Weapons ----
  fov: { value: 78, min: 60, max: 100, step: 1 },              // hip field of view (vertical-ish, degrees)
  // KV-9 carbine
  kv9_damage: { value: 30, min: 5, max: 100, step: 1 }, kv9_damage_far: { value: 21, min: 5, max: 100, step: 1 },
  kv9_range: { value: 32, min: 5, max: 100, step: 1 },          // metres before damage starts to fall
  kv9_rpm: { value: 720, min: 200, max: 1200, step: 10 },
  kv9_mag: { value: 30, min: 5, max: 60, step: 1 }, kv9_reserve: { value: 120, min: 0, max: 400, step: 10 },
  kv9_reload: { value: 2.1, min: 0.5, max: 5, step: 0.1 },
  kv9_spread_hip: { value: 3.2, min: 0, max: 10, step: 0.1 }, kv9_spread_ads: { value: 0.18, min: 0, max: 3, step: 0.02 },
  kv9_kick: { value: 0.75, min: 0, max: 4, step: 0.05 },        // degrees of climb per shot
  kv9_ads_fov: { value: 52, min: 20, max: 80, step: 1 },
  // Vex SMG
  vex_damage: { value: 34, min: 5, max: 100, step: 1 }, vex_damage_far: { value: 17, min: 5, max: 100, step: 1 },
  vex_range: { value: 14, min: 5, max: 100, step: 1 },
  vex_rpm: { value: 900, min: 200, max: 1400, step: 10 },
  vex_mag: { value: 32, min: 5, max: 60, step: 1 }, vex_reserve: { value: 128, min: 0, max: 400, step: 8 },
  vex_reload: { value: 1.8, min: 0.5, max: 5, step: 0.1 },
  vex_spread_hip: { value: 2.2, min: 0, max: 10, step: 0.1 }, vex_spread_ads: { value: 0.55, min: 0, max: 3, step: 0.05 },
  vex_kick: { value: 0.55, min: 0, max: 4, step: 0.05 },
  vex_ads_fov: { value: 62, min: 20, max: 80, step: 1 },
  vex_move_mult: { value: 1.07, min: 0.8, max: 1.3, step: 0.01 }, // SMG moves a touch faster
  // P-12 sidearm
  p12_damage: { value: 42, min: 5, max: 100, step: 1 }, p12_damage_far: { value: 22, min: 5, max: 100, step: 1 },
  p12_range: { value: 12, min: 5, max: 100, step: 1 },
  p12_rpm: { value: 420, min: 100, max: 900, step: 10 },
  p12_mag: { value: 12, min: 3, max: 30, step: 1 }, p12_reserve: { value: 48, min: 0, max: 200, step: 6 },
  p12_reload: { value: 1.5, min: 0.5, max: 4, step: 0.1 },
  p12_spread_hip: { value: 2.0, min: 0, max: 10, step: 0.1 }, p12_spread_ads: { value: 0.3, min: 0, max: 3, step: 0.05 },
  p12_kick: { value: 1.8, min: 0, max: 5, step: 0.1 },
  p12_ads_fov: { value: 66, min: 20, max: 80, step: 1 },
  // Lancer DMR (anchor bots carry it)
  dmr_damage: { value: 55, min: 5, max: 150, step: 1 }, dmr_damage_far: { value: 45, min: 5, max: 150, step: 1 },
  dmr_range: { value: 60, min: 5, max: 150, step: 1 },
  dmr_rpm: { value: 260, min: 60, max: 600, step: 10 },
  dmr_mag: { value: 10, min: 3, max: 30, step: 1 },
  dmr_reload: { value: 2.6, min: 0.5, max: 5, step: 0.1 },
  low_ammo_frac: { value: 0.3, min: 0, max: 0.6, step: 0.05 }, // magazine fraction that starts the low-ammo warning
  swap_time: { value: 0.45, min: 0.1, max: 1.5, step: 0.05 },
  // KV-9 S (suppressed variant): no minimap ping when firing, a little less range
  kv9s_range_mult: { value: 0.8, min: 0.3, max: 1, step: 0.05 },
  suppressed_hear_radius: { value: 22, min: 0, max: 70, step: 1 }, // how far bots hear a suppressed shot
  // Vex Mk2 (variant): bigger magazine
  vex2_mag: { value: 42, min: 10, max: 80, step: 1 },
  // Frag grenade
  frag_count: { value: 2, min: 0, max: 6, step: 1 },
  frag_fuse: { value: 3.0, min: 0.5, max: 6, step: 0.1 },
  frag_radius: { value: 7, min: 2, max: 15, step: 0.5 },
  frag_damage: { value: 150, min: 20, max: 300, step: 5 },      // at the centre; falls off to 0 at the radius
  frag_throw_speed: { value: 17, min: 5, max: 30, step: 0.5 },

  // ---- Bots (the challenge) ----
  difficulty: { value: 1, min: 0, max: 2, step: 1 },            // 0 Recruit, 1 Regular, 2 Veteran (title screen)
  bot_reaction: { value: 0.42, min: 0.05, max: 1.5, step: 0.01 }, // seconds from seeing you to shooting (Regular)
  bot_aim_error: { value: 3.4, min: 0, max: 15, step: 0.1 },    // degrees of starting aim error (Regular)
  bot_aim_settle: { value: 0.7, min: 0.1, max: 3, step: 0.05 },  // seconds for the aim to settle onto you
  bot_turn_speed: { value: 5.0, min: 1, max: 15, step: 0.5 },   // radians per second
  bot_sight_range: { value: 55, min: 10, max: 120, step: 1 },
  bot_visor_sight_range: { value: 80, min: 10, max: 150, step: 1 },
  bot_fov: { value: 120, min: 40, max: 200, step: 5 },          // degrees they notice in front of them
  bot_ramp: { value: 0.4, min: 0, max: 1, step: 0.05 },         // how much sharper bots get by the end of the match
  bot_grenades_after: { value: 120, min: 0, max: 600, step: 10 }, // seconds into the match before bots throw frags
  bot_grenade_cooldown: { value: 16, min: 3, max: 60, step: 1 },
  bot_speed_mult: { value: 0.95, min: 0.5, max: 1.3, step: 0.05 },
};
