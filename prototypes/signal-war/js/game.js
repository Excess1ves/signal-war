// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do relays (seeing the enemy) and gear salvage (changing your perks mid-match) make every fight a choice of what to grab and where to stand, not just who shoots first?
// Date: 2026-12-05
// Signal War: the match. Two teams (you and your bot squad against a bot squad), movement,
// footsteps and hearing, weapons, frags, three radio relays and their sweeps, gear crates,
// the recon drone, team bots, spawns, the score and XP.
// Gameplay randomness reads rng() (index.html); nothing here reads the real clock.
'use strict';

const DEG = Math.PI / 180;
const TEAM_NAMES = ['GHOST', 'VANDAL'];
const TEAM_CSS = ['#3ff0ff', '#ff3b3b'];
const TEAM_HEX = [0x29e6ff, 0xff3b3b];
const ALLY_NAMES = ['Kestrel', 'Nomad', 'Saber', 'Rook', 'Echo', 'Mako', 'Drift'];
const ENEMY_NAMES = ['Hex', 'Viper', 'Wraith', 'Talon', 'Jinx', 'Onyx', 'Razor', 'Vandal'];
const ROLES = ['rusher', 'rifleman', 'anchor', 'rifleman', 'rusher', 'anchor', 'rifleman', 'rusher'];
const ROLE_WEAPON = { rusher: 'vex', rifleman: 'kv9', anchor: 'dmr' };
const WEAPON_NAME = { kv9: 'KV-9 Carbine', kv9s: 'KV-9 S', vex: 'Vex SMG', vex2: 'Vex Mk2', p12: 'P-12 Sidearm', dmr: 'Lancer DMR', frag: 'Frag' };
const SLOTS = ['head', 'body', 'boots'];
const RELAYS = [{ id: 'A', x: 0, z: -26.5 }, { id: 'B', x: 0, z: 0 }, { id: 'C', x: 0, z: 25.5 }];

/** Weapon numbers, read live from config. Variants borrow their base gun's numbers. */
function wstat(type) {
  const base = type === 'kv9s' ? 'kv9' : type === 'vex2' ? 'vex' : type, k = base;
  const auto = base === 'kv9' || base === 'vex';
  return {
    base, suppressed: type === 'kv9s',
    damage: tune[k + '_damage'], far: tune[k + '_damage_far'], range: tune[k + '_range'] * (type === 'kv9s' ? tune.kv9s_range_mult : 1),
    interval: 60 / tune[k + '_rpm'], mag: type === 'vex2' ? tune.vex2_mag : tune[k + '_mag'], reserve: base === 'dmr' ? 999 : tune[k + '_reserve'],
    reload: tune[k + '_reload'], hip: base === 'dmr' ? 0.6 : tune[k + '_spread_hip'], ads: base === 'dmr' ? 0.1 : tune[k + '_spread_ads'],
    kick: base === 'dmr' ? 1.5 : tune[k + '_kick'], adsFov: base === 'dmr' ? 40 : tune[k + '_ads_fov'], auto,
  };
}
function newWeapon(type) { const s = wstat(type); return { type, mag: s.mag, reserve: s.reserve, cd: 0, reloadT: 0 }; }
function gearHealth(gear) { return gear.body === 'plating' ? tune.plating_health : tune.max_health; }

/** A combatant: you or a bot, on team 0 (yours) or team 1. */
function makeEnt(name, isPlayer, team, gear, weaponType, role, idx) {
  return {
    id: idx, name, isPlayer, team, role, gear: { ...gear }, kit: { ...gear }, weaponType,
    pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(),
    yaw: 0, pitch: 0, crouch: false, crouchT: 0, onGround: true,
    hp: gearHealth(gear), alive: false, deadT: 99, kills: 0, deaths: 0, streak: 0, lastHurtT: -99, caps: 0, salvages: 0,
    stepDist: 0, sprintLeft: 0, sprinting: false, sprintOff: 9, firedT: -99, firedLoud: false, revealT: -99, model: null,
    weapons: isPlayer ? { primary: newWeapon(weaponType), secondary: newWeapon('p12') } : { primary: newWeapon(weaponType) },
    cur: 'primary', grenades: tune.frag_count, trigger: false, accent: TEAM_HEX[team],
    brain: isPlayer ? null : { scanT: 0, target: null, visible: false, reactT: 0, engageT: 0, seenT: -99, lastSeen: new THREE.Vector3(),
      heard: null, path: [], pathT: 0, holdT: 0, strafe: 0, strafeT: 0, burstT: 0, pauseT: 0, nadeT: 0, stuckT: 0, stuckPos: new THREE.Vector3(), aimErr: 0,
      relay: null, planT: 0, crate: null, crateSeen: new Set(), defend: false },
  };
}

/** Gear for a bot seat: drawn with rng from every piece. */
function botGear() {
  const pick = (a) => a[(rng() * a.length) | 0].id;
  return { head: pick(GEAR.head), body: pick(GEAR.body), boots: pick(GEAR.boots) };
}

/** The match: you plus your bot squad, against the enemy squad. */
function newMatch(loadout) {
  const ents = [];
  const n = Math.round(tune.team_size);
  ents.push(makeEnt('You', true, 0, { head: loadout.head, body: loadout.body, boots: loadout.boots }, loadout.primary, 'player', 0));
  for (let team = 0; team < 2; team++) {
    const seats = team === 0 ? n - 1 : n, names = team === 0 ? ALLY_NAMES : ENEMY_NAMES;
    for (let i = 0; i < seats; i++) {
      const role = ROLES[(i + team) % ROLES.length];
      const b = makeEnt(names[i % names.length], false, team, botGear(), ROLE_WEAPON[role], role, ents.length);
      buildBotModel(b);
      ents.push(b);
    }
  }
  return ents;
}
/** (Re)build a bot's soldier model to match the gear it wears now. */
function buildBotModel(b) {
  const old = b.model;
  b.model = makeSoldier(b.gear, b.weaponType, b.id, b.accent);
  b.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.flash, color: 0xffd0a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  b.flash.scale.set(0.5, 0.5, 1); b.flash.visible = false; b.model.gun.muzzle.add(b.flash);
  if (old && old.root.parent) { const par = old.root.parent; par.remove(old.root); par.add(b.model.root); b.model.root.position.copy(old.root.position); b.model.root.rotation.y = old.root.rotation.y; }
}

// ---- Geometry helpers ---------------------------------------------------------------------
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
function eyeHeight(e) { return tune.eye_height + (tune.crouch_eye - tune.eye_height) * e.crouchT; }
function eyePos(e, out = new THREE.Vector3()) { return out.set(e.pos.x, e.pos.y + eyeHeight(e), e.pos.z); }
function chestPos(e, out = new THREE.Vector3()) { return out.set(e.pos.x, e.pos.y + 1.25 - 0.4 * e.crouchT, e.pos.z); }
function headPos(e, out = new THREE.Vector3()) { return out.set(e.pos.x, e.pos.y + 1.66 - 0.48 * e.crouchT, e.pos.z); }
function fwd(yaw, pitch, out = new THREE.Vector3()) { const c = Math.cos(pitch); return out.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); }
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function yawTo(dx, dz) { return Math.atan2(-dx, -dz); }
function sightRange(e) { return e.gear.head === 'visor' ? tune.bot_visor_sight_range : tune.bot_sight_range; }

/** Ray against a combatant's head sphere and body capsule. Returns {t, head} or null. */
function rayEnt(o, d, e, maxT) {
  const h = headPos(e, _v1);
  let best = null;
  const ox = o.x - h.x, oy = o.y - h.y, oz = o.z - h.z, r = 0.17;
  const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - c;
  if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < maxT) best = { t, head: true }; }
  const y0 = e.pos.y + 0.15, y1 = e.pos.y + 1.45 - 0.42 * e.crouchT, rad = 0.32;
  const wx = o.x - e.pos.x, wz = o.z - e.pos.z, dd = d.x * d.x + d.z * d.z;
  if (dd > 1e-6) {
    let t = -(wx * d.x + wz * d.z) / dd;
    const px = wx + d.x * t, pz = wz + d.z * t, dist2 = px * px + pz * pz;
    if (dist2 < rad * rad) {
      t -= Math.sqrt((rad * rad - dist2) / dd);
      const y = o.y + d.y * t;
      if (t > 0 && t < maxT && y >= y0 && y <= y1 && (!best || t < best.t)) best = { t, head: false };
    }
  }
  return best;
}

// ---- Spawning ------------------------------------------------------------------------------
/** A spawn on your team's side, out of enemy sight, away from the last killer, near friends. */
function pickSpawn(ent, ents, avoid) {
  const N = WORLD.nav.nodes; let best = null, bestS = -Infinity;
  const side = ent.team === 0 ? -1 : 1;
  for (let i = 0; i < 50; i++) {
    const n = N[(rng() * N.length) | 0];
    let minD = 60, seen = false, friend = 60;
    for (const o of ents) {
      if (o === ent || !o.alive) continue;
      const d = Math.hypot(o.pos.x - n.x, o.pos.z - n.z);
      if (o.team === ent.team) { friend = Math.min(friend, d); continue; }
      minD = Math.min(minD, d);
      if (d < 45 && !seen) { _v2.set(n.x, 1.5, n.z); if (lineClear(eyePos(o, _v3), _v2)) seen = true; }
    }
    let s = Math.min(minD, 40) - (seen ? 30 : 0) + n.x * side * 0.35 - Math.max(0, friend - 15) * 0.15 + rng() * 4;
    if (avoid) s += Math.min(30, Math.hypot(avoid.x - n.x, avoid.z - n.z)) * 0.4;
    if (s > bestS) { bestS = s; best = n; }
  }
  return best;
}
function spawn(ent, ents, avoid) {
  const n = pickSpawn(ent, ents, avoid);
  ent.pos.set(n.x, 0, n.z); ent.prev.copy(ent.pos); ent.vel.set(0, 0, 0);
  ent.yaw = yawTo(-n.x * 0.8 + (rng() - 0.5) * 10, -n.z * 0.5); ent.pitch = 0;
  if (!ent.isPlayer && SLOTS.some((s) => ent.gear[s] !== ent.kit[s])) { ent.gear = { ...ent.kit }; buildBotModel(ent); }
  ent.hp = gearHealth(ent.gear); ent.alive = true; ent.deadT = 0; ent.crouch = false; ent.crouchT = 0; ent.lastHurtT = -99;
  ent.sprintLeft = ent.gear.body === 'exo' ? tune.exo_sprint_time : tune.sprint_time; ent.grenades = tune.frag_count;
  for (const k in ent.weapons) { const w = ent.weapons[k]; const s = wstat(w.type); w.mag = s.mag; w.reserve = s.reserve; w.reloadT = 0; w.cd = 0; }
  ent.cur = 'primary';
  if (ent.brain) Object.assign(ent.brain, { target: null, visible: false, heard: null, path: [], pathT: 0, holdT: 0, nadeT: 6 + rng() * 6, planT: 0, crate: null });
}

// ---- Relays and intel ---------------------------------------------------------------------------
function newRelays() { return RELAYS.map((r) => ({ ...r, owner: -1, prog: 0, tickT: 0, sweepT: tune.sweep_interval * (0.3 + 0.2 * RELAYS.indexOf(r)), pulse: 0 })); }
function teamRelays(match, team) { return match.relays.filter((r) => r.owner === team).length; }
/** Mark every enemy of team (not wearing a Jammer) as seen on team's minimap for a while. */
function sweep(match, team, x, z) {
  let found = 0;
  for (const e of match.ents) {
    if (!e.alive || e.team === team || e.gear.head === 'jammer') continue;
    e.revealT = match.t + tune.sweep_reveal; found++;
    if (e.isPlayer) { match.sweptT = 1.2; if (match.deployed) sfxSwept(); }
  }
  if (team === match.player.team) { match.sweepFx.push({ x, z, t: 1.2 }); if (match.deployed) sfxSweep(); }
  // bots of that team chase what the sweep showed
  for (const b of match.ents) {
    if (b.isPlayer || !b.alive || b.team !== team || b.brain.visible) continue;
    let near = null, nd = tune.bot_chase_radius;
    for (const e of match.ents) { if (e.team === team || !e.alive || e.revealT < match.t) continue; const d = e.pos.distanceTo(b.pos); if (d < nd) { nd = d; near = e; } }
    if (near) b.brain.heard = { x: near.pos.x, z: near.pos.z, t: match.t };
  }
  return found;
}
function updateRelays(match, dt) {
  for (const r of match.relays) {
    const n = [0, 0];
    for (const e of match.ents) if (e.alive && e.pos.y < 3 && Math.hypot(e.pos.x - r.x, e.pos.z - r.z) < tune.relay_radius) n[e.team]++;
    r.present = n;
    const prev = r.owner;
    if (n[0] > 0 !== n[1] > 0) {
      const t = n[0] > 0 ? 0 : 1, dir = t === 0 ? 1 : -1, k = 1 + tune.capture_crowd * (Math.min(3, n[t]) - 1);
      r.prog = Math.max(-1, Math.min(1, r.prog + dir * dt * k / tune.capture_time));
      if (r.owner !== t && Math.abs(r.prog) >= 1) {
        r.owner = t; r.tickT = 0; r.sweepT = 1.0;
        for (const e of match.ents) if (e.alive && e.team === t && Math.hypot(e.pos.x - r.x, e.pos.z - r.z) < tune.relay_radius) {
          e.caps++; if (e.isPlayer) { match.popups.push({ s: `+${tune.xp_capture}  RELAY ${r.id}`, t: 1.6 }); }
        }
        chat(match, null, t === match.player.team ? `Relay ${r.id} is ours` : `Relay ${r.id} lost to ${TEAM_NAMES[t]}`, t === match.player.team ? 0 : 1);
        if (match.deployed) sfxCapture(t === match.player.team);
      }
      if (r.owner !== -1 && r.owner !== t && Math.sign(r.prog) !== Math.sign(r.owner === 0 ? 1 : -1)) r.owner = -1; // neutralised
    } else if (n[0] === 0 && n[1] === 0 && r.owner === -1) r.prog *= Math.max(0, 1 - dt * 0.2); // an abandoned half-capture drains
    if (prev !== r.owner && r.owner === -1) chat(match, null, `Relay ${r.id} neutral`, 2);
    if (r.owner >= 0) {
      r.tickT += dt; if (r.tickT >= tune.relay_tick) { r.tickT -= tune.relay_tick; addScore(match, r.owner, 1); }
      r.sweepT -= dt; if (r.sweepT <= 0) { r.sweepT = tune.sweep_interval; r.pulse = 1; sweep(match, r.owner, r.x, r.z); }
    }
    r.pulse = Math.max(0, r.pulse - dt);
  }
}

// ---- Recon drone (killstreak) ---------------------------------------------------------------------
function launchDrone(match, owner) {
  match.drones.push({ team: owner.team, t: tune.drone_time, pulseT: 0, owner: owner.name, mesh: makeDroneMesh(owner.team) });
  chat(match, owner.isPlayer ? null : owner, owner.team === match.player.team ? 'Recon drone up' : 'Enemy recon drone up!', owner.team === match.player.team ? 0 : 1);
  if (owner.team !== match.player.team) match.banner = { s: 'ENEMY RECON DRONE', t: 2.2, c: 'red' };
  else if (owner.isPlayer) match.banner = { s: 'RECON DRONE UP', t: 1.8, c: 'cyan' };
}
function updateDrones(match, dt) {
  for (let i = match.drones.length - 1; i >= 0; i--) {
    const d = match.drones[i]; d.t -= dt; d.pulseT -= dt;
    if (d.pulseT <= 0) { d.pulseT = tune.drone_pulse; sweep(match, d.team, 0, 0); }
    const a = (tune.drone_time - d.t) * 0.35 + d.team * Math.PI;
    d.mesh.position.set(Math.cos(a) * 30, 30, Math.sin(a) * 20); d.mesh.rotation.y = -a;
    if (d.t <= 0) { removeDroneMesh(d.mesh); match.drones.splice(i, 1); }
  }
}

// ---- Gear crates (salvage) -----------------------------------------------------------------------
function dropCrate(match, e) {
  match.crates.push({ pos: new THREE.Vector3(e.pos.x, groundHeightAt(e.pos.x, e.pos.z, 0.2, e.pos.y + 0.5), e.pos.z), gear: { ...e.gear }, t: tune.crate_life, from: e, mesh: makeCrateMesh(e.team) });
}
/** Swap one piece between a soldier and a crate. Returns the piece taken. */
function takeFromCrate(match, e, crate, slot) {
  const mine = e.gear[slot], theirs = crate.gear[slot];
  if (mine === theirs) return null;
  const ratio = e.hp / gearHealth(e.gear);
  e.gear[slot] = theirs; crate.gear[slot] = mine;
  e.hp = Math.max(1, ratio * gearHealth(e.gear));
  e.salvages++;
  if (e.isPlayer) { onPlayerGearChanged(); match.popups.push({ s: `+${tune.xp_salvage}  ${GEAR_NAME[theirs].toUpperCase()}`, t: 1.8 }); sfxSalvage(); }
  else buildBotModel(e);
  return theirs;
}
function updateCrates(match, dt) {
  for (let i = match.crates.length - 1; i >= 0; i--) {
    const c = match.crates[i]; c.t -= dt;
    c.mesh.position.copy(c.pos); c.mesh.rotation.y += dt * 0.8;
    if (c.t <= 0) { removeCrateMesh(c.mesh); match.crates.splice(i, 1); }
  }
}

// ---- Footsteps and hearing --------------------------------------------------------------------
function stepFeet(ent, speed, dt, match) {
  if (!ent.onGround || speed < 1.0) { ent.stepDist = Math.min(ent.stepDist, 0.9); return; }
  ent.stepDist += speed * dt;
  const stride = ent.sprinting ? 2.3 : ent.crouch ? 1.15 : 1.75;
  if (ent.stepDist < stride) return;
  ent.stepDist = 0;
  let r = ent.sprinting ? tune.step_radius_sprint : ent.crouch ? tune.step_radius_crouch : tune.step_radius_walk;
  if (ent.gear.boots === 'damper') r *= tune.damper_radius_mult;
  const heavy = ent.gear.body === 'plating' || ent.gear.body === 'exo';
  const p = match.player;
  if (ent.isPlayer) {
    sfxStep(heavy, { pan: 0, gain: ent.gear.boots === 'damper' ? 0.05 : 0.16, lp: ent.gear.boots === 'damper' ? 500 : 9000, body: ent.gear.body });
  } else if (r > 0 && p.alive) {
    const enemy = ent.team !== p.team, comms = p.gear.head === 'comms';
    const hearR = r * (comms && enemy ? tune.comms_hear_mult : 1);
    const d = Math.hypot(ent.pos.x - p.pos.x, ent.pos.z - p.pos.z);
    if (d < hearR) {
      const sp = spatial(ent.pos);
      const g = Math.min(1, 0.6 * Math.pow(1 - d / hearR, 1.2) * (comms && enemy ? tune.comms_volume_mult : 1) * (enemy ? 1 : 0.45));
      sfxStep(heavy, { pan: sp.pan, gain: g, lp: sp.lp, pos: { x: ent.pos.x, y: ent.pos.y + 0.1, z: ent.pos.z }, body: ent.gear.body });
      const intel = teamRelays(match, p.team) >= tune.intel_relays;
      if (enemy && (comms || intel)) match.commsMarks.push({ x: ent.pos.x, z: ent.pos.z, t: tune.comms_marker_time, life: tune.comms_marker_time, heavy, intel: !comms });
    }
  }
  if (r > 0) match.noises.push({ x: ent.pos.x, z: ent.pos.z, r, src: ent, kind: 'step' });
}

/** Listener-relative position: stereo pan, distance gain and a low-pass when behind. */
function spatial(pos) {
  const c = CAM.position; const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz) + 0.001;
  const yaw = LISTENER_YAW; const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const side = (dx * rx + dz * rz) / d, front = (dx * fx + dz * fz) / d;
  return { pan: side * 0.85, gain: 1 / (1 + d / 9), lp: front < -0.2 ? 5000 : 16000, d, pos: { x: pos.x, y: (pos.y || 0) + 1.2, z: pos.z } };
}

// ---- Radio chatter --------------------------------------------------------------------------------
function chat(match, who, s, kind) {
  match.chat.push({ who: who ? who.name : '', s, kind, t: 5 });
  if (match.chat.length > 4) match.chat.shift();
}

// ---- Damage, kills, the score ---------------------------------------------------------------
function addScore(match, team, n) {
  if (match.over) return;
  match.score[team] += n;
  const lim = tune.score_limit;
  if (match.score[team] >= lim) endMatch(match, team);
  else if (match.score[team] >= lim - tune.match_point_at && !match.mpCalled) {
    match.mpCalled = true; match.banner = { s: team === match.player.team ? 'MATCH POINT: GHOST' : 'MATCH POINT: VANDAL', t: 2.6, c: team === match.player.team ? 'cyan' : 'red' }; if (match.deployed) sfxMatchPoint();
  }
}
function applyDamage(match, target, dmg, attacker, wtype, head, from) {
  if (!target.alive || match.over) return;
  if (attacker && attacker !== target && attacker.team === target.team) return; // no friendly fire
  target.hp -= dmg; target.lastHurtT = match.t;
  if (target.isPlayer) { match.dmgDirs.push({ x: from.x, z: from.z, t: 1.4 }); sfxHurt(); match.punch += 0.03; }
  if (attacker && attacker.isPlayer && attacker !== target) { match.hitT = 0.18; match.hitHead = head; sfxHit(target.hp <= 0, head); }
  if (!target.isPlayer && attacker && attacker !== target) {
    const br = target.brain;
    if (!br.visible || br.target !== attacker) { br.heard = { x: from.x, z: from.z, t: match.t }; if (br.target !== attacker) br.reactT = Math.max(br.reactT, 0.15); }
  }
  if (target.hp <= 0) kill(match, target, attacker, wtype, head);
}

function kill(match, target, attacker, wtype, head) {
  target.alive = false; target.deadT = 0; target.deaths++; target.streak = 0; target.hp = 0;
  target.killer = attacker; target.killedWith = wtype;
  const self = !attacker || attacker === target;
  dropCrate(match, target);
  if (!self) { attacker.kills++; attacker.streak++; }
  match.killfeed.push({ a: self ? '' : attacker.name, at: self ? -1 : attacker.team, v: target.name, vt: target.team, w: WEAPON_NAME[wtype] || wtype, head, t: 6 });
  if (match.killfeed.length > 6) match.killfeed.shift();
  events.push({ type: 'kill', by: self ? null : attacker.name, victim: target.name, t: match.t });
  if (attacker && attacker.isPlayer && !self) { match.killT = 0.35; match.popups.push({ s: head ? `+${tune.xp_kill}  HEADSHOT` : `+${tune.xp_kill}`, t: 1.4 }); }
  if (target.isPlayer) { match.deathInfo = { by: self ? null : attacker, w: wtype }; match.dmgDirs.length = 0; match.droneReady = false; }
  if (!self && attacker.streak === tune.drone_streak) {
    if (attacker.isPlayer) { match.droneReady = true; match.banner = { s: 'RECON DRONE READY: PRESS 4', t: 2.4, c: 'cyan' }; sfxMatchPoint(); }
    else launchDrone(match, attacker);
  }
  match.state.score = match.player.kills;
  if (!self) addScore(match, attacker.team, tune.kill_points);
}

function endMatch(match, team) {
  if (match.over) return;
  match.over = true;
  if (team === null) team = match.score[0] === match.score[1] ? -1 : (match.score[0] > match.score[1] ? 0 : 1);
  match.winTeam = team;
  const won = team === match.player.team;
  match.state.gained = won ? 'VICTORY' : team === -1 ? 'DRAW' : 'DEFEAT';
  if (match.deployed) { awardXP(match, won); sfxSting(won); }
  events.push({ type: 'end', winner: team });
}

// ---- XP and ranks -----------------------------------------------------------------------------------
const UNLOCKS = { 2: 'jammer', 3: 'grip', 4: 'kv9s', 5: 'vex2' };
const UNLOCK_NAME = { jammer: 'Jammer Headset', grip: 'Grip Boots', kv9s: 'KV-9 S (suppressed)', vex2: 'Vex Mk2 (42-round mag)' };
/** Total XP needed to reach rank r (rank 1 at 0). */
function rankNeed(r) { return tune.rank_xp * (r - 1) * r / 2; }
function rankOf(xp) { let r = 1; while (r < 50 && xp >= rankNeed(r + 1)) r++; return r; }
function unlockRank(id) { for (const r in UNLOCKS) if (UNLOCKS[r] === id) return +r; return 1; }
function isUnlocked(id, xp) { return rankOf(xp) >= unlockRank(id); }
function awardXP(match, won) {
  const p = match.player;
  const parts = [['Kills', p.kills * tune.xp_kill], ['Relays captured', p.caps * tune.xp_capture], ['Gear salvaged', p.salvages * tune.xp_salvage], [won ? 'Victory' : 'Match played', won ? tune.xp_win : tune.xp_loss]];
  const gained = parts.reduce((a, b) => a + b[1], 0);
  const before = PROFILE.xp, after = before + gained, r0 = rankOf(before), r1 = rankOf(after);
  const unlocks = []; for (let r = r0 + 1; r <= r1; r++) if (UNLOCKS[r]) unlocks.push(UNLOCK_NAME[UNLOCKS[r]]);
  PROFILE.xp = after; saveProfile();
  match.xp = { parts, gained, before, after, r0, r1, unlocks };
}

// ---- Shooting --------------------------------------------------------------------------------
function shoot(match, ent, w, spreadDeg) {
  const s = wstat(w.type);
  const o = eyePos(ent, new THREE.Vector3());
  const d = fwd(ent.yaw + (ent.swayYaw || 0), ent.pitch + (ent.swayPitch || 0), new THREE.Vector3());
  const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * spreadDeg * DEG;
  const up = Math.abs(d.y) > 0.99 ? _v2.set(1, 0, 0) : _v2.set(0, 1, 0);
  const right = _v3.crossVectors(d, up).normalize(); const up2 = new THREE.Vector3().crossVectors(right, d);
  d.addScaledVector(right, Math.cos(a) * Math.tan(r)).addScaledVector(up2, Math.sin(a) * Math.tan(r)).normalize();
  const MAX = 200;
  const wh = rayCast(o.x, o.y, o.z, d.x, d.y, d.z, MAX); const tW = wh.t; const nx = wh.nx, ny = wh.ny, nz = wh.nz;
  let hitE = null, hitHead = false, tE = tW;
  for (const e of match.ents) {
    if (e === ent || !e.alive || e.team === ent.team) continue;
    const h = rayEnt(o, d, e, tE === Infinity ? MAX : tE);
    if (h && h.t < tE) { tE = h.t; hitE = e; hitHead = h.head; }
  }
  const end = o.clone().addScaledVector(d, Math.min(hitE ? tE : tW, MAX));
  if (hitE) {
    const dist = tE; let dmg = s.damage;
    if (dist > s.range) dmg = Math.max(s.far, s.damage - (s.damage - s.far) * Math.min(1, (dist - s.range) / s.range));
    if (hitHead) dmg *= tune.headshot_mult;
    FX.puff(end, hitE.isPlayer);
    applyDamage(match, hitE, dmg, ent, w.type, hitHead, ent.pos);
  } else if (tW !== Infinity) { FX.impact(end, nx, ny, nz); const si = spatial(end); if (si.d < 35 && match.deployed) sfxImpact(vrand() < 0.3, { gain: Math.min(0.8, si.gain * 2.5), lp: si.lp, pos: { x: end.x, y: end.y, z: end.z } }); }
  ent.firedT = match.t; ent.firedLoud = !s.suppressed;
  match.noises.push({ x: ent.pos.x, z: ent.pos.z, r: s.suppressed ? tune.suppressed_hear_radius : 70, src: ent, kind: 'shot' });
  if (!ent.isPlayer) {
    ent.model.root.updateMatrixWorld(true);
    const m = ent.model.gun.muzzle.getWorldPosition(new THREE.Vector3());
    FX.tracer(m, end); ent.flashT = 0.05;
    const sp = spatial(ent.pos); sfxGun(w.type, { pan: sp.pan, gain: Math.min(1, sp.gain * 2.2), lp: sp.lp, pos: sp.pos, d: sp.d });
    // a bullet that passes close to you cracks and whizzes by on that side
    const p = match.player;
    if (p.alive && hitE !== p && match.deployed) {
      const e = eyePos(p, _v3), seg = end.clone().sub(o), L2 = seg.lengthSq();
      const k = L2 > 0 ? Math.max(0, Math.min(1, e.clone().sub(o).dot(seg) / L2)) : 0, c = o.clone().addScaledVector(seg, k);
      if (k > 0.05 && k < 0.98 && c.distanceTo(e) < 2.2) sfxWhiz({ pos: c });
    }
  } else FX.tracer(VM_MUZZLE_WORLD(), end, true);
}

// ---- Grenades -----------------------------------------------------------------------------------
function throwFrag(match, ent, target) {
  if (ent.grenades <= 0) return;
  ent.grenades--;
  const o = eyePos(ent, new THREE.Vector3());
  let v;
  if (target) {
    const dx = target.x - o.x, dz = target.z - o.z, L = Math.hypot(dx, dz), T = Math.max(0.6, L / 13);
    v = new THREE.Vector3(dx / T, (target.y - o.y + 0.5 * tune.gravity * T * T) / T, dz / T);
  } else {
    v = fwd(ent.yaw, ent.pitch + 0.12).multiplyScalar(tune.frag_throw_speed); v.add(ent.vel.clone().multiplyScalar(0.5));
    o.addScaledVector(fwd(ent.yaw, 0), 0.4);
  }
  const mesh = FX.fragMesh(); mesh.position.copy(o);
  match.frags.push({ pos: o, vel: v, fuse: tune.frag_fuse, owner: ent, mesh });
}
function updateFrags(match, dt) {
  for (let i = match.frags.length - 1; i >= 0; i--) {
    const f = match.frags[i]; f.fuse -= dt;
    f.vel.y -= tune.gravity * dt;
    const prev = f.pos.clone(); f.pos.addScaledVector(f.vel, dt);
    let bounced = false;
    const g = groundHeightAt(f.pos.x, f.pos.z, 0.05, prev.y);
    if (f.pos.y < g + 0.06) { f.pos.y = g + 0.06; if (f.vel.y < 0) { f.vel.y *= -0.35; f.vel.x *= 0.6; f.vel.z *= 0.6; bounced = Math.abs(f.vel.y) > 0.6; } }
    for (const b of WORLD.boxes) {
      if (f.pos.x < b.x0 || f.pos.x > b.x1 || f.pos.z < b.z0 || f.pos.z > b.z1 || f.pos.y < b.y0 || f.pos.y > b.y1) continue;
      if (prev.x <= b.x0 || prev.x >= b.x1) { f.vel.x *= -0.4; f.pos.x = prev.x; } else if (prev.z <= b.z0 || prev.z >= b.z1) { f.vel.z *= -0.4; f.pos.z = prev.z; } else { f.pos.y = b.y1 + 0.06; f.vel.y = Math.abs(f.vel.y) * 0.3; }
      bounced = true;
    }
    if (bounced && f.vel.length() > 2) { const sp = spatial(f.pos); sfxBounce({ pan: sp.pan, gain: sp.gain * 2, lp: sp.lp, pos: { x: f.pos.x, y: f.pos.y, z: f.pos.z } }); }
    f.mesh.position.copy(f.pos); f.mesh.rotation.x += f.vel.length() * dt * 2;
    if (f.fuse <= 0) {
      FX.explode(f.pos); const sp = spatial(f.pos); sfxExplosion({ pan: sp.pan, gain: Math.min(1, sp.gain * 3), lp: sp.lp, pos: { x: f.pos.x, y: f.pos.y + 0.5, z: f.pos.z }, d: sp.d });
      for (const e of match.ents) {
        if (!e.alive || (e.team === f.owner.team && e !== f.owner)) continue;
        const c = chestPos(e, new THREE.Vector3()); const d = c.distanceTo(f.pos);
        if (d > tune.frag_radius) continue;
        if (!lineClear(f.pos.clone().setY(f.pos.y + 0.3), c)) continue;
        applyDamage(match, e, tune.frag_damage * (1 - d / tune.frag_radius), f.owner, 'frag', false, f.pos);
      }
      const pd = match.player.pos.distanceTo(f.pos); if (pd < 18) match.shake = Math.max(match.shake, 1 - pd / 18);
      match.noises.push({ x: f.pos.x, z: f.pos.z, r: 60, src: f.owner, kind: 'shot' });
      FX.removeFrag(f.mesh); match.frags.splice(i, 1);
    }
  }
}

// ---- Movement shared by you and the bots ------------------------------------------------------
function moveBody(e, wishX, wishZ, speed, dt, accel) {
  const tx = wishX * speed, tz = wishZ * speed;
  const a = (e.onGround ? accel : tune.air_accel) * dt;
  const dx = tx - e.vel.x, dz = tz - e.vel.z, dl = Math.hypot(dx, dz);
  if (dl <= a) { e.vel.x = tx; e.vel.z = tz; } else { e.vel.x += dx / dl * a; e.vel.z += dz / dl * a; }
  e.vel.y -= tune.gravity * dt;
  e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt; e.pos.y += e.vel.y * dt;
  const h = 1.8 - 0.6 * e.crouchT;
  const before = e.pos.clone(); collideCircle(e.pos, 0.38, h);
  if (Math.abs(before.x - e.pos.x) > 1e-4) e.vel.x *= 0.2;
  if (Math.abs(before.z - e.pos.z) > 1e-4) e.vel.z *= 0.2;
  const g = groundHeightAt(e.pos.x, e.pos.z, 0.38, e.pos.y);
  if (e.pos.y <= g + 0.001 && e.vel.y <= 0) { e.pos.y = g; e.vel.y = 0; e.onGround = true; }
  else e.onGround = e.pos.y <= g + 0.05 && e.vel.y <= 0;
  e.pos.x = Math.max(-55.5, Math.min(55.5, e.pos.x)); e.pos.z = Math.max(-35.5, Math.min(35.5, e.pos.z));
}
function sprintUpdate(e, wantSprint, dt) {
  const maxS = e.gear.body === 'exo' ? tune.exo_sprint_time : tune.sprint_time;
  const was = e.sprinting;
  e.sprinting = wantSprint && e.sprintLeft > 0.05;
  if (e.sprinting) { e.sprintLeft -= dt; e.sprintOff = 0; } else { e.sprintLeft = Math.min(maxS, e.sprintLeft + tune.sprint_recover * dt); e.sprintOff += dt; }
  return !was && e.sprinting;
}
function moveSpeed(e, ads) {
  let s = e.sprinting ? tune.sprint_speed * (e.gear.body === 'exo' ? tune.exo_sprint_mult : 1) : e.crouch ? tune.crouch_speed : tune.walk_speed;
  if (ads) s *= tune.ads_move_mult;
  if (e.gear.body === 'plating') s *= tune.plating_speed_mult;
  const w = e.weapons[e.cur]; if (w && wstat(w.type).base === 'vex') s *= tune.vex_move_mult;
  return s;
}

// ---- Bots ---------------------------------------------------------------------------------------
function diffScale(match) {
  const d = Math.round(tune.difficulty);
  const base = d === 0 ? { react: 1.6, err: 1.7, turn: 0.7 } : d === 2 ? { react: 0.6, err: 0.55, turn: 1.35 } : { react: 1, err: 1, turn: 1 };
  const prog = Math.min(1, Math.max(match.t / tune.time_limit, Math.max(...match.score) / tune.score_limit));
  const ramp = 1 - tune.bot_ramp * prog;
  return { react: base.react * ramp, err: base.err * ramp, turn: base.turn };
}

function botPerceive(match, b) {
  const br = b.brain; let best = null, bestS = Infinity;
  const eye = eyePos(b, _v1.clone()), f = fwd(b.yaw, 0, _v2.clone());
  for (const e of match.ents) {
    if (e.team === b.team || !e.alive) continue;
    const dx = e.pos.x - b.pos.x, dz = e.pos.z - b.pos.z, d = Math.hypot(dx, dz);
    if (d > sightRange(b)) continue;
    const cos = (dx * f.x + dz * f.z) / (d + 1e-6);
    if (br.target !== e && d > 4 && cos < Math.cos(tune.bot_fov * DEG / 2)) continue;
    if (!lineClear(eye, headPos(e, _v3)) && !lineClear(eye, chestPos(e, _v3))) continue;
    const s = d * (e.isPlayer ? 0.9 : 1) * (br.target === e ? 0.6 : 1);
    if (s < bestS) { bestS = s; best = e; }
  }
  if (best) {
    if (br.target !== best) {
      const ds = diffScale(match);
      br.target = best; br.reactT = tune.bot_reaction * ds.react * (0.8 + rng() * 0.5); br.engageT = 0;
      br.aimErr = tune.bot_aim_error * ds.err * (0.8 + rng() * 0.5);
    }
    br.visible = true; br.seenT = match.t; br.lastSeen.copy(best.pos);
  } else br.visible = false;
}

/** Team plan: send each bot to a relay, attackers to ones its team doesn't hold, some to defend. */
function planBot(match, b) {
  const br = b.brain;
  const owned = match.relays.filter((r) => r.owner === b.team);
  br.defend = b.role === 'anchor' && owned.length > 0 && rng() < 0.6;
  let best = null, bs = Infinity;
  const pool = br.defend ? owned : match.relays;
  for (const r of pool) {
    const load = match.ents.filter((o) => o !== b && o.alive && o.team === b.team && o.brain && o.brain.relay === r).length;
    const s = Math.hypot(r.x - b.pos.x, r.z - b.pos.z) + (!br.defend && r.owner === b.team ? 70 : 0) + load * 14 + rng() * 10 - (r.owner !== b.team && r.owner >= 0 ? 8 : 0);
    if (s < bs) { bs = s; best = r; }
  }
  const changed = br.relay !== best; br.relay = best;
  if (changed && best && !br.defend && best.owner !== b.team && match.t - (match.lastCall[b.team] || -99) > 6) {
    match.lastCall[b.team] = match.t; if (b.team === match.player.team) chat(match, b, `Moving on ${best.id}`, 0);
  }
  // rushers flank: a detour first, beside the straight line
  br.path = [];
  if (best) {
    const tx = best.x + (rng() - 0.5) * tune.relay_radius, tz = best.z + (rng() - 0.5) * tune.relay_radius;
    if (b.role === 'rusher' && rng() < 0.5) {
      const mx = (b.pos.x + tx) / 2, mz = (b.pos.z + tz) / 2 + (rng() < 0.5 ? -14 : 14);
      br.path = navPath(b.pos.x, b.pos.z, navNearest(mx, Math.max(-34, Math.min(34, mz)))).concat(navPath(mx, mz, navNearest(tx, tz)));
    } else br.path = navPath(b.pos.x, b.pos.z, navNearest(tx, tz));
  }
  br.planT = 10 + rng() * 8;
}

function updateBot(match, b, dt) {
  const br = b.brain, ds = diffScale(match), w = b.weapons.primary, s = wstat(w.type);
  br.scanT -= dt; if (br.scanT <= 0) { br.scanT = 0.12; botPerceive(match, b); }
  if (br.target && !br.target.alive) { br.target = null; br.visible = false; }
  let wishX = 0, wishZ = 0, run = false, wantCrouch = false, faceYaw = null, facePitch = 0;
  w.cd -= dt;
  if (w.reloadT > 0) { w.reloadT -= dt; if (w.reloadT <= 0) w.mag = s.mag; }
  br.nadeT -= dt; br.planT -= dt;
  if (br.target && br.visible) {
    // ---- engage ----
    const t = br.target; br.engageT += dt; br.reactT -= dt;
    const aimAt = (Math.round(tune.difficulty) === 2 && rng() < 0.02) ? headPos(t, _v3) : chestPos(t, _v3);
    const eye = eyePos(b, _v1);
    const dx = aimAt.x - eye.x, dy = aimAt.y - eye.y, dz = aimAt.z - eye.z, hd = Math.hypot(dx, dz);
    faceYaw = yawTo(dx, dz); facePitch = Math.atan2(dy, hd);
    const d = hd;
    br.strafeT -= dt; if (br.strafeT <= 0) { br.strafeT = 0.5 + rng() * 0.9; br.strafe = [-1, 0, 1][(rng() * 3) | 0]; }
    const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw), fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
    let fwdAmt = 0;
    if (b.role === 'rusher') fwdAmt = d > 5 ? 1 : 0;
    else if (b.role === 'rifleman') fwdAmt = d < 10 ? -0.6 : d > 26 ? 0.8 : 0;
    else { fwdAmt = d < 8 ? -0.5 : 0; wantCrouch = d > 14 && br.engageT > 0.6; }
    const sm = b.role === 'anchor' ? 0.4 : 1;
    wishX = rx * br.strafe * sm + fx * fwdAmt; wishZ = rz * br.strafe * sm + fz * fwdAmt;
    const L = Math.hypot(wishX, wishZ); if (L > 1) { wishX /= L; wishZ /= L; }
    const aimed = Math.abs(angDiff(b.yaw, faceYaw)) < 0.12;
    if (w.mag <= 0 && w.reloadT <= 0) w.reloadT = s.reload;
    br.burstT -= dt; br.pauseT -= dt;
    if (br.reactT <= 0 && aimed && w.reloadT <= 0 && w.mag > 0 && w.cd <= 0 && br.pauseT <= 0) {
      const settle = Math.max(0, 1 - br.engageT / tune.bot_aim_settle);
      const err = (br.aimErr * settle + 0.9 * ds.err) * (b.gear.boots === 'grip' ? 0.85 : 1) * (Math.hypot(b.vel.x, b.vel.z) > 2 ? 1.25 : 1);
      w.mag--; w.cd = s.interval * (s.auto ? 1 : 1.6 + rng());
      shoot(match, b, w, err + (s.auto ? 0.5 : 0));
      if (s.auto) { if (br.burstT <= 0) br.burstT = 0.25 + rng() * 0.45; if (br.burstT < 0.03) br.pauseT = 0.15 + rng() * 0.35; }
    }
  } else {
    // ---- move: what was seen, heard or swept; a gear crate; else the relay plan ----
    let dest = null;
    if (br.target && match.t - br.seenT < 4) dest = br.lastSeen;
    else { br.target = null; if (br.heard && match.t - br.heard.t < 6) dest = br.heard; }
    if (br.target && match.t > tune.bot_grenades_after && br.nadeT <= 0 && b.grenades > 0) {
      const d = Math.hypot(br.lastSeen.x - b.pos.x, br.lastSeen.z - b.pos.z);
      if (d > 7 && d < 26 && match.t - br.seenT > 0.6) { throwFrag(match, b, br.lastSeen.clone().setY(0.2)); br.nadeT = tune.bot_grenade_cooldown * (0.8 + rng() * 0.6); }
    }
    // salvage: a crate nearby with something different
    if (!dest && !br.crate) for (const c of match.crates) {
      if (br.crateSeen.has(c) || c.pos.distanceTo(b.pos) > 9) continue;
      br.crateSeen.add(c);
      if (SLOTS.some((sl) => c.gear[sl] !== b.gear[sl]) && rng() < tune.bot_salvage_chance) { br.crate = c; br.path = navPath(b.pos.x, b.pos.z, navNearest(c.pos.x, c.pos.z)); break; }
    }
    if (br.crate && !match.crates.includes(br.crate)) br.crate = null;
    br.pathT -= dt;
    if (dest) {
      if (br.pathT <= 0 || !br.path.length) { br.path = navPath(b.pos.x, b.pos.z, navNearest(dest.x, dest.z)); br.pathT = 1.5; }
      run = b.role === 'rusher';
      if (!br.path.length && br.heard && dest === br.heard) br.heard = null;
      br.planT = Math.min(br.planT, 2);
    } else if (br.crate) {
      if (br.crate.pos.distanceTo(b.pos) < tune.take_range) {
        const sl = SLOTS.filter((x) => br.crate.gear[x] !== b.gear[x]); if (sl.length) takeFromCrate(match, b, br.crate, sl[(rng() * sl.length) | 0]);
        br.crate = null; br.planT = 0;
      } else if (!br.path.length) br.path = navPath(b.pos.x, b.pos.z, navNearest(br.crate.pos.x, br.crate.pos.z));
      run = true;
    } else {
      if (br.planT <= 0 || (!br.relay && !br.path.length)) planBot(match, b);
      const r = br.relay;
      if (r) {
        const inRing = Math.hypot(r.x - b.pos.x, r.z - b.pos.z) < tune.relay_radius * 0.8;
        if (inRing && (r.owner !== b.team || br.defend)) { // hold the ring: small moves, watch the lanes
          br.path = [];
          br.lookT = (br.lookT || 0) - dt; if (br.lookT <= 0) { br.lookT = 1.2 + rng() * 1.5; br.lookYaw = rng() * Math.PI * 2; }
          faceYaw = br.lookYaw; wantCrouch = b.role === 'anchor';
          if (r.owner === b.team && !br.defend) br.planT = 0;
        } else if (!br.path.length) {
          if (r.owner === b.team && !br.defend) br.planT = 0;
          else br.path = navPath(b.pos.x, b.pos.z, navNearest(r.x + (rng() - 0.5) * 3, r.z + (rng() - 0.5) * 3));
        }
      }
      run = b.role === 'rusher' || br.path.length > 5;
    }
    const m = botFollow(b); wishX = m.x; wishZ = m.z;
    if (faceYaw === null && (wishX || wishZ)) faceYaw = yawTo(wishX, wishZ);
    if (w.mag < s.mag * 0.4 && w.reloadT <= 0) w.reloadT = s.reload;
  }
  // stuck check
  br.stuckT += dt;
  if (br.stuckT > 1.5) { if (b.pos.distanceTo(br.stuckPos) < 0.4 && (wishX || wishZ) && !br.visible) { br.path = navPath(b.pos.x, b.pos.z, (rng() * WORLD.nav.nodes.length) | 0); } br.stuckT = 0; br.stuckPos.copy(b.pos); }
  for (const o of match.ents) { if (o === b || !o.alive) continue; const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 0.01) { wishX += dx / d * 0.6; wishZ += dz / d * 0.6; } }
  if (faceYaw !== null) { const dyaw = angDiff(b.yaw, faceYaw), mx = tune.bot_turn_speed * ds.turn * dt; b.yaw += Math.max(-mx, Math.min(mx, dyaw)); }
  b.pitch += (facePitch - b.pitch) * Math.min(1, dt * 8);
  b.crouch = wantCrouch && !run;
  b.crouchT += ((b.crouch ? 1 : 0) - b.crouchT) * Math.min(1, dt * 8);
  sprintUpdate(b, run && (wishX || wishZ), dt);
  const L = Math.hypot(wishX, wishZ); if (L > 1) { wishX /= L; wishZ /= L; }
  moveBody(b, wishX, wishZ, moveSpeed(b, false) * tune.bot_speed_mult, dt, 30);
  stepFeet(b, Math.hypot(b.vel.x, b.vel.z), dt, match);
  if (b.flashT > 0) b.flashT -= dt;
}
function botFollow(b) {
  const br = b.brain;
  while (br.path.length && Math.hypot(br.path[0].x - b.pos.x, br.path[0].z - b.pos.z) < 1.2) br.path.shift();
  if (!br.path.length) return { x: 0, z: 0 };
  const p = br.path[0]; const dx = p.x - b.pos.x, dz = p.z - b.pos.z, L = Math.hypot(dx, dz) || 1;
  return { x: dx / L, z: dz / L };
}

/** Hand a noise to every enemy bot that can hear it. */
function deliverNoises(match) {
  for (const n of match.noises) for (const b of match.ents) {
    if (b.isPlayer || !b.alive || b === n.src || b.team === n.src.team) continue;
    // a team bot leaves its relay for a noise only when it is close: shots carry 70 m, but a squad holds its objective
    const r = Math.min(n.kind === 'shot' ? tune.bot_chase_radius : 999, n.r * (n.kind === 'step' && b.gear.head === 'comms' ? tune.comms_hear_mult : 1));
    if (Math.hypot(n.x - b.pos.x, n.z - b.pos.z) < r && !b.brain.visible) b.brain.heard = { x: n.x + (rng() - 0.5) * 3, z: n.z + (rng() - 0.5) * 3, t: match.t };
  }
  match.noises.length = 0;
}

// ---- Profile: XP saved in this browser ----------------------------------------------------------------
const PROFILE = { xp: 0 };
function loadProfile() {
  const q = new URLSearchParams(location.search).get('xp');
  if (q !== null) { PROFILE.xp = Number(q) || 0; PROFILE.temp = true; return; }
  try { PROFILE.xp = Number(localStorage.getItem('signalwar.xp')) || 0; } catch (e) { PROFILE.xp = 0; }
}
function saveProfile() { if (PROFILE.temp) return; try { localStorage.setItem('signalwar.xp', String(PROFILE.xp)); } catch (e) { /* private mode */ } }
