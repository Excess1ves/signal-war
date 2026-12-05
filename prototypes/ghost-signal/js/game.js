// PROTOTYPE - NOT FOR PRODUCTION
// Ghost Signal: the match. Combatants (you and the bots), movement, footsteps and hearing,
// weapons and hits, frag grenades, bots' brains, spawns and the score.
// Gameplay randomness reads rng() (index.html); nothing here reads the real clock.
'use strict';

const DEG = Math.PI / 180;
const BOT_NAMES = ['Hex', 'Viper', 'Kestrel', 'Nomad', 'Wraith', 'Saber', 'Talon', 'Rook', 'Jinx'];
const BOT_ACCENTS = [0xff2fb0, 0x29e6ff, 0xffb02f, 0x7cff5a, 0xa35bff, 0xff4f4f, 0x4fa0ff, 0xffe14f, 0x4fffd0];
// role, weapon and gear for each bot seat: each bot wears gear, and it does to them what it does to you
const BOT_SEATS = [
  { role: 'rusher', weapon: 'vex', gear: { head: 'comms', body: 'exo', boots: 'damper' } },
  { role: 'rifleman', weapon: 'kv9', gear: { head: 'visor', body: 'exo', boots: 'grip' } },
  { role: 'anchor', weapon: 'dmr', gear: { head: 'visor', body: 'plating', boots: 'grip' } },
  { role: 'rusher', weapon: 'vex', gear: { head: 'visor', body: 'plating', boots: 'damper' } },
  { role: 'rifleman', weapon: 'kv9', gear: { head: 'comms', body: 'plating', boots: 'grip' } },
  { role: 'anchor', weapon: 'dmr', gear: { head: 'comms', body: 'exo', boots: 'damper' } },
  { role: 'rifleman', weapon: 'kv9', gear: { head: 'comms', body: 'exo', boots: 'grip' } },
  { role: 'rusher', weapon: 'vex', gear: { head: 'visor', body: 'exo', boots: 'damper' } },
  { role: 'anchor', weapon: 'dmr', gear: { head: 'visor', body: 'plating', boots: 'damper' } },
];
const WEAPON_NAME = { kv9: 'KV-9 Carbine', vex: 'Vex SMG', p12: 'P-12 Sidearm', dmr: 'Lancer DMR', frag: 'Frag' };

/** Weapon numbers, read live from config. */
function wstat(type) {
  const k = type;
  const auto = type === 'kv9' || type === 'vex';
  return {
    damage: tune[k + '_damage'], far: tune[k + '_damage_far'], range: tune[k + '_range'],
    interval: 60 / tune[k + '_rpm'], mag: tune[k + '_mag'], reserve: type === 'dmr' ? 999 : tune[k + '_reserve'],
    reload: tune[k + '_reload'], hip: type === 'dmr' ? 0.6 : tune[k + '_spread_hip'], ads: type === 'dmr' ? 0.1 : tune[k + '_spread_ads'],
    kick: type === 'dmr' ? 1.5 : tune[k + '_kick'], adsFov: type === 'dmr' ? 40 : tune[k + '_ads_fov'], auto,
  };
}
function newWeapon(type) { const s = wstat(type); return { type, mag: s.mag, reserve: s.reserve, cd: 0, reloadT: 0 }; }

/** Max health for a gear set. */
function gearHealth(gear) { return gear.body === 'plating' ? tune.plating_health : tune.max_health; }

/** A combatant: you or a bot. */
function makeEnt(name, isPlayer, gear, weaponType, role, idx) {
  const e = {
    id: idx, name, isPlayer, role, gear: { ...gear },
    pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(),
    yaw: 0, pitch: 0, crouch: false, crouchT: 0, onGround: true,
    hp: gearHealth(gear), alive: false, deadT: 99, kills: 0, deaths: 0, streak: 0, lastHurtT: -99,
    stepDist: 0, sprintLeft: 0, sprinting: false, sprintOff: 9, firedT: -99, model: null,
    weapons: isPlayer ? { primary: newWeapon(weaponType), secondary: newWeapon('p12') } : { primary: newWeapon(weaponType) },
    cur: 'primary', grenades: tune.frag_count, trigger: false, accent: BOT_ACCENTS[idx % BOT_ACCENTS.length],
    brain: isPlayer ? null : { scanT: 0, target: null, visible: false, reactT: 0, engageT: 0, seenT: -99, lastSeen: new THREE.Vector3(),
      heard: null, path: [], pathT: 0, goal: null, holdT: 0, strafe: 0, strafeT: 0, burstT: 0, pauseT: 0, nadeT: 0, stuckT: 0, stuckPos: new THREE.Vector3(), aimErr: 0 },
  };
  return e;
}

/** The match: you plus bot_count bots, everyone at zero. */
function newMatch(loadout) {
  const ents = [];
  const p = makeEnt('You', true, { head: loadout.head, body: loadout.body, boots: loadout.boots }, loadout.primary, 'player', 0);
  ents.push(p);
  const n = Math.round(tune.bot_count);
  for (let i = 0; i < n; i++) {
    const seat = BOT_SEATS[i % BOT_SEATS.length];
    const b = makeEnt(BOT_NAMES[i % BOT_NAMES.length], false, seat.gear, seat.weapon, seat.role, i + 1);
    b.model = makeSoldier(b.gear, seat.weapon, i, b.accent);
    b.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.flash, color: 0xffd0a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    b.flash.scale.set(0.5, 0.5, 1); b.flash.visible = false; b.model.gun.muzzle.add(b.flash);
    ents.push(b);
  }
  return ents;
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
  // head sphere
  let best = null;
  const ox = o.x - h.x, oy = o.y - h.y, oz = o.z - h.z, r = 0.17;
  const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - c;
  if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0 && t < maxT) best = { t, head: true }; }
  // body: closest approach between the ray and the vertical segment
  const y0 = e.pos.y + 0.15, y1 = e.pos.y + 1.45 - 0.42 * e.crouchT, rad = 0.32;
  const wx = o.x - e.pos.x, wz = o.z - e.pos.z, dd = d.x * d.x + d.z * d.z;
  if (dd > 1e-6) {
    let t = -(wx * d.x + wz * d.z) / dd; // t where the ray passes closest to the axis (in xz)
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
/** Pick a spawn far from living enemies, out of their sight, far from whoever got the last kill. */
function pickSpawn(ent, ents, avoid) {
  const N = WORLD.nav.nodes; let best = null, bestS = -Infinity;
  for (let i = 0; i < 40; i++) {
    const n = N[(rng() * N.length) | 0];
    let minD = 60, seen = false;
    for (const o of ents) {
      if (o === ent || !o.alive) continue;
      const d = Math.hypot(o.pos.x - n.x, o.pos.z - n.z); minD = Math.min(minD, d);
      if (d < 45 && !seen) { _v2.set(n.x, 1.5, n.z); if (lineClear(eyePos(o, _v3), _v2)) seen = true; }
    }
    let s = minD - (seen ? 30 : 0) + rng() * 4;
    if (avoid) s += Math.min(30, Math.hypot(avoid.x - n.x, avoid.z - n.z)) * 0.5;
    if (s > bestS) { bestS = s; best = n; }
  }
  return best;
}
function spawn(ent, ents, avoid) {
  const n = pickSpawn(ent, ents, avoid);
  ent.pos.set(n.x, 0, n.z); ent.prev.copy(ent.pos); ent.vel.set(0, 0, 0);
  ent.yaw = yawTo(-n.x * 0.8 + (rng() - 0.5) * 10, -n.z * 0.5); ent.pitch = 0;
  ent.hp = gearHealth(ent.gear); ent.alive = true; ent.deadT = 0; ent.crouch = false; ent.crouchT = 0; ent.lastHurtT = -99;
  ent.sprintLeft = ent.gear.body === 'exo' ? tune.exo_sprint_time : tune.sprint_time; ent.grenades = tune.frag_count;
  for (const k in ent.weapons) { const w = ent.weapons[k]; const s = wstat(w.type); w.mag = s.mag; w.reserve = s.reserve; w.reloadT = 0; w.cd = 0; }
  ent.cur = 'primary';
  if (ent.brain) Object.assign(ent.brain, { target: null, visible: false, heard: null, path: [], pathT: 0, holdT: 0, nadeT: 6 + rng() * 6 });
}

// ---- Footsteps and hearing --------------------------------------------------------------------
/** Advance a combatant's stride; on each footstep, make a noise others can hear. */
function stepFeet(ent, speed, dt, match) {
  if (!ent.onGround || speed < 1.0) { ent.stepDist = Math.min(ent.stepDist, 0.9); return; }
  ent.stepDist += speed * dt;
  const stride = ent.sprinting ? 2.3 : ent.crouch ? 1.15 : 1.75;
  if (ent.stepDist < stride) return;
  ent.stepDist = 0;
  let r = ent.sprinting ? tune.step_radius_sprint : ent.crouch ? tune.step_radius_crouch : tune.step_radius_walk;
  if (ent.gear.boots === 'damper') r *= tune.damper_radius_mult;
  const heavy = ent.gear.body !== 'damper' && (ent.gear.body === 'plating' || ent.gear.body === 'exo');
  const p = match.player;
  if (ent.isPlayer) { // your own feet, close and quiet
    sfxStep(heavy, { pan: 0, gain: ent.gear.boots === 'damper' ? 0.05 : 0.16, lp: ent.gear.boots === 'damper' ? 500 : 9000 });
  } else if (r > 0 && p.alive) {
    const comms = p.gear.head === 'comms';
    const hearR = r * (comms ? tune.comms_hear_mult : 1);
    const d = Math.hypot(ent.pos.x - p.pos.x, ent.pos.z - p.pos.z);
    if (d < hearR) {
      const sp = spatial(ent.pos);
      const g = Math.min(1, 0.6 * Math.pow(1 - d / hearR, 1.2) * (comms ? tune.comms_volume_mult : 1));
      sfxStep(heavy, { pan: sp.pan, gain: g, lp: sp.lp });
      if (comms) match.commsMarks.push({ x: ent.pos.x, z: ent.pos.z, t: tune.comms_marker_time, life: tune.comms_marker_time, heavy });
    }
  }
  if (r > 0) match.noises.push({ x: ent.pos.x, z: ent.pos.z, r, src: ent, kind: 'step' });
}

/** Listener-relative position: stereo pan, distance gain and a low-pass when behind. */
function spatial(pos) {
  const c = CAM.position; const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz) + 0.001;
  const yaw = LISTENER_YAW; const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const side = (dx * rx + dz * rz) / d, front = (dx * fx + dz * fz) / d;
  return { pan: side * 0.85, gain: 1 / (1 + d / 9), lp: front < -0.2 ? 2400 : 16000, d };
}

// ---- Damage, kills, the score ---------------------------------------------------------------
function applyDamage(match, target, dmg, attacker, wtype, head, from) {
  if (!target.alive || match.over) return;
  target.hp -= dmg; target.lastHurtT = match.t;
  if (target.isPlayer) {
    match.dmgDirs.push({ x: from.x, z: from.z, t: 1.4 }); sfxHurt(); match.punch += 0.03;
  }
  if (attacker && attacker.isPlayer && attacker !== target) { match.hitT = 0.18; match.hitHead = head; sfxHit(target.hp <= 0, head); }
  if (!target.isPlayer && attacker && attacker !== target) { // bots turn on whoever shot them
    const br = target.brain;
    if (!br.visible || br.target !== attacker) { br.heard = { x: from.x, z: from.z, t: match.t }; if (br.target !== attacker) br.reactT = Math.max(br.reactT, 0.15); }
  }
  if (target.hp <= 0) kill(match, target, attacker, wtype, head);
}

function kill(match, target, attacker, wtype, head) {
  target.alive = false; target.deadT = 0; target.deaths++; target.streak = 0; target.hp = 0;
  target.killer = attacker; target.killedWith = wtype;
  const self = !attacker || attacker === target;
  if (!self) { attacker.kills++; attacker.streak++; }
  match.killfeed.push({ a: self ? '' : attacker.name, v: target.name, w: WEAPON_NAME[wtype] || wtype, head, t: 6, mine: (attacker && attacker.isPlayer) || target.isPlayer });
  if (match.killfeed.length > 6) match.killfeed.shift();
  events.push({ type: 'kill', by: self ? null : attacker.name, victim: target.name, t: match.t });
  if (attacker && attacker.isPlayer && !self) { match.killT = 0.35; match.popups.push({ s: head ? '+100  HEADSHOT' : '+100', t: 1.4 }); }
  if (target.isPlayer) { match.deathInfo = { by: self ? null : attacker, w: wtype }; match.deathYaw = target.yaw; match.dmgDirs.length = 0; }
  match.state.score = match.player.kills;
  const lim = tune.kill_limit;
  if (!self && attacker.kills >= lim) endMatch(match, attacker);
  else if (!self && attacker.kills === lim - tune.match_point_at && !match.mpCalled) { match.mpCalled = true; match.banner = { s: attacker.isPlayer ? 'MATCH POINT: YOU' : `MATCH POINT: ${attacker.name.toUpperCase()}`, t: 2.6 }; sfxMatchPoint(); }
}

function endMatch(match, winner) {
  if (match.over) return;
  match.over = true;
  if (!winner) { winner = match.ents.slice().sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)[0]; }
  match.winner = winner;
  match.state.gained = winner.isPlayer ? 'VICTORY' : 'DEFEAT';
  sfxSting(winner.isPlayer);
  events.push({ type: 'end', winner: winner.name });
}

// ---- Shooting --------------------------------------------------------------------------------
/** Fire one round from ent along (yaw,pitch) with spread in degrees. */
function shoot(match, ent, w, spreadDeg) {
  const s = wstat(w.type);
  const o = eyePos(ent, new THREE.Vector3());
  const d = fwd(ent.yaw + (ent.swayYaw || 0), ent.pitch + (ent.swayPitch || 0), new THREE.Vector3());
  // random cone
  const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * spreadDeg * DEG;
  const up = Math.abs(d.y) > 0.99 ? _v2.set(1, 0, 0) : _v2.set(0, 1, 0);
  const right = _v3.crossVectors(d, up).normalize(); const up2 = new THREE.Vector3().crossVectors(right, d);
  d.addScaledVector(right, Math.cos(a) * Math.tan(r)).addScaledVector(up2, Math.sin(a) * Math.tan(r)).normalize();
  const MAX = 200;
  const wh = rayCast(o.x, o.y, o.z, d.x, d.y, d.z, MAX); let tW = wh.t; const nx = wh.nx, ny = wh.ny, nz = wh.nz;
  let hitE = null, hitHead = false, tE = tW;
  for (const e of match.ents) {
    if (e === ent || !e.alive) continue;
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
  } else if (tW !== Infinity) FX.impact(end, nx, ny, nz);
  ent.firedT = match.t;
  match.noises.push({ x: ent.pos.x, z: ent.pos.z, r: 70, src: ent, kind: 'shot' });
  if (!ent.isPlayer) {
    ent.model.root.updateMatrixWorld(true);
    const m = ent.model.gun.muzzle.getWorldPosition(new THREE.Vector3());
    FX.tracer(m, end); ent.flashT = 0.05;
    const sp = spatial(ent.pos); sfxGun(w.type, { pan: sp.pan, gain: Math.min(1, sp.gain * 2.2), lp: sp.d > 45 ? 2500 : sp.lp });
  } else {
    FX.tracer(VM_MUZZLE_WORLD(), end, true);
  }
}

// ---- Grenades -----------------------------------------------------------------------------------
function throwFrag(match, ent, target) {
  if (ent.grenades <= 0) return;
  ent.grenades--;
  const o = eyePos(ent, new THREE.Vector3());
  let v;
  if (target) { // bots lob onto a spot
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
    if (bounced && f.vel.length() > 2) { const sp = spatial(f.pos); sfxBounce({ pan: sp.pan, gain: sp.gain * 2, lp: sp.lp }); }
    f.mesh.position.copy(f.pos); f.mesh.rotation.x += f.vel.length() * dt * 2;
    if (f.fuse <= 0) {
      FX.explode(f.pos); const sp = spatial(f.pos); sfxExplosion({ pan: sp.pan, gain: Math.min(1, sp.gain * 3), lp: sp.lp });
      for (const e of match.ents) {
        if (!e.alive) continue;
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
  if (dt > 0) { // lose the velocity that hit a wall
    if (Math.abs(before.x - e.pos.x) > 1e-4) e.vel.x *= 0.2;
    if (Math.abs(before.z - e.pos.z) > 1e-4) e.vel.z *= 0.2;
  }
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
  const w = e.weapons[e.cur]; if (w && w.type === 'vex') s *= tune.vex_move_mult;
  return s;
}

// ---- Bots ---------------------------------------------------------------------------------------
function diffScale(match) {
  const d = Math.round(tune.difficulty);
  const base = d === 0 ? { react: 1.6, err: 1.7, turn: 0.7 } : d === 2 ? { react: 0.6, err: 0.55, turn: 1.35 } : { react: 1, err: 1, turn: 1 };
  const lead = Math.max(...match.ents.map((e) => e.kills));
  const prog = Math.min(1, Math.max(match.t / tune.time_limit, lead / tune.kill_limit));
  const ramp = 1 - tune.bot_ramp * prog;
  return { react: base.react * ramp, err: base.err * ramp, turn: base.turn };
}

function botPerceive(match, b) {
  const br = b.brain; let best = null, bestS = Infinity;
  const eye = eyePos(b, _v1.clone()), f = fwd(b.yaw, 0, _v2.clone());
  for (const e of match.ents) {
    if (e === b || !e.alive) continue;
    const dx = e.pos.x - b.pos.x, dz = e.pos.z - b.pos.z, d = Math.hypot(dx, dz);
    if (d > sightRange(b)) continue;
    const cos = (dx * f.x + dz * f.z) / (d + 1e-6);
    if (br.target !== e && d > 4 && cos < Math.cos(tune.bot_fov * DEG / 2)) continue;
    if (!lineClear(eye, headPos(e, _v3)) && !lineClear(eye, chestPos(e, _v3))) continue;
    const s = d * (e.isPlayer ? 0.8 : 1) * (br.target === e ? 0.6 : 1);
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

function botGoal(match, b) {
  const N = WORLD.nav.nodes, br = b.brain;
  if (b.role === 'anchor') { // hold a long lane end
    for (let k = 0; k < 20; k++) { const i = (rng() * N.length) | 0; if (Math.abs(N[i].x) > 26 && Math.abs(Math.abs(N[i].z) - 28) < 8 || Math.abs(N[i].x) > 30 && Math.abs(N[i].z) < 6) return i; }
  }
  if (b.role === 'rusher' && rng() < 0.6) { // head for the action
    const alive = match.ents.filter((e) => e !== b && e.alive);
    if (alive.length) { const t = alive[(rng() * alive.length) | 0]; return navNearest(t.pos.x + (rng() - 0.5) * 12, t.pos.z + (rng() - 0.5) * 12); }
  }
  void br;
  return (rng() * N.length) | 0;
}

function botFollow(b, dt, run) {
  const br = b.brain;
  while (br.path.length && Math.hypot(br.path[0].x - b.pos.x, br.path[0].z - b.pos.z) < 1.2) br.path.shift();
  if (!br.path.length) return { x: 0, z: 0 };
  const p = br.path[0]; const dx = p.x - b.pos.x, dz = p.z - b.pos.z, L = Math.hypot(dx, dz) || 1;
  void dt; void run;
  return { x: dx / L, z: dz / L };
}

function updateBot(match, b, dt) {
  const br = b.brain, ds = diffScale(match), w = b.weapons.primary, s = wstat(w.type);
  br.scanT -= dt; if (br.scanT <= 0) { br.scanT = 0.12; botPerceive(match, b); }
  if (br.target && !br.target.alive) { br.target = null; br.visible = false; }
  let wishX = 0, wishZ = 0, run = false, wantCrouch = false, faceYaw = null, facePitch = 0;
  w.cd -= dt;
  if (w.reloadT > 0) { w.reloadT -= dt; if (w.reloadT <= 0) w.mag = s.mag; }
  br.nadeT -= dt;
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
    wishX = rx * br.strafe * (b.role === 'anchor' ? 0.4 : 1) + fx * fwdAmt; wishZ = rz * br.strafe * (b.role === 'anchor' ? 0.4 : 1) + fz * fwdAmt;
    const L = Math.hypot(wishX, wishZ); if (L > 1) { wishX /= L; wishZ /= L; }
    // fire when settled
    const aimed = Math.abs(angDiff(b.yaw, faceYaw)) < 0.12;
    if (w.mag <= 0 && w.reloadT <= 0) w.reloadT = s.reload;
    br.burstT -= dt; br.pauseT -= dt;
    if (br.reactT <= 0 && aimed && w.reloadT <= 0 && w.mag > 0 && w.cd <= 0 && br.pauseT <= 0) {
      const settle = Math.max(0, 1 - br.engageT / tune.bot_aim_settle);
      const err = (br.aimErr * settle + 0.9 * ds.err) * (b.gear.boots === 'grip' ? 0.85 : 1) * (Math.hypot(b.vel.x, b.vel.z) > 2 ? 1.25 : 1);
      w.mag--; w.cd = s.interval * (s.auto ? 1 : 1.6 + rng());
      shoot(match, b, w, err + (s.auto ? 0.5 : 0));
      if (s.auto) { if (br.burstT <= 0) { br.burstT = 0.25 + rng() * 0.45; } if (br.burstT < 0.03) br.pauseT = 0.15 + rng() * 0.35; }
    }
  } else {
    // ---- move: hunt what was seen or heard, or roam ----
    let dest = null;
    if (br.target && match.t - br.seenT < 4) dest = br.lastSeen;
    else { br.target = null; if (br.heard && match.t - br.heard.t < 7) dest = br.heard; }
    // throw a frag at where they went
    if (br.target && match.t > tune.bot_grenades_after && br.nadeT <= 0 && b.grenades > 0) {
      const d = Math.hypot(br.lastSeen.x - b.pos.x, br.lastSeen.z - b.pos.z);
      if (d > 7 && d < 26 && match.t - br.seenT > 0.6) { throwFrag(match, b, br.lastSeen.clone().setY(0.2)); br.nadeT = tune.bot_grenade_cooldown * (0.8 + rng() * 0.6); }
    }
    br.pathT -= dt;
    if (dest) {
      if (br.pathT <= 0 || !br.path.length) { br.path = navPath(b.pos.x, b.pos.z, navNearest(dest.x, dest.z)); br.pathT = 1.5; }
      run = b.role === 'rusher';
      if (!br.path.length && br.heard && dest === br.heard) br.heard = null;
    } else if (br.holdT > 0) {
      br.holdT -= dt; wantCrouch = b.role === 'anchor' && br.holdT > 1;
      br.lookT = (br.lookT || 0) - dt; if (br.lookT <= 0) { br.lookT = 1.5 + rng() * 2; br.lookYaw = yawTo(-b.pos.x, (rng() - 0.5) * 30 - b.pos.z * 0.2); }
      faceYaw = br.lookYaw;
    } else {
      if (!br.path.length || br.pathT <= 0) {
        if (!br.path.length && br.goalSet) { br.holdT = b.role === 'anchor' ? 6 + rng() * 8 : rng() < 0.3 ? 1 + rng() * 2 : 0; br.goalSet = false; }
        else { br.path = navPath(b.pos.x, b.pos.z, botGoal(match, b)); br.pathT = 12; br.goalSet = true; }
      }
      run = b.role === 'rusher' ? rng() < 0.9 : b.role === 'rifleman' ? br.path.length > 6 : false;
    }
    const m = botFollow(b, dt, run); wishX = m.x; wishZ = m.z;
    if (faceYaw === null && (wishX || wishZ)) faceYaw = yawTo(wishX, wishZ);
    if (w.mag < s.mag * 0.4 && w.reloadT <= 0) w.reloadT = s.reload;
  }
  // stuck check
  br.stuckT += dt;
  if (br.stuckT > 1.5) { if (b.pos.distanceTo(br.stuckPos) < 0.4 && (wishX || wishZ) && !br.visible) { br.path = navPath(b.pos.x, b.pos.z, (rng() * WORLD.nav.nodes.length) | 0); br.goalSet = true; } br.stuckT = 0; br.stuckPos.copy(b.pos); }
  // separation from others
  for (const o of match.ents) { if (o === b || !o.alive) continue; const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 0.01) { wishX += dx / d * 0.6; wishZ += dz / d * 0.6; } }
  // turn
  if (faceYaw !== null) { const dyaw = angDiff(b.yaw, faceYaw), mx = tune.bot_turn_speed * ds.turn * dt; b.yaw += Math.max(-mx, Math.min(mx, dyaw)); }
  b.pitch += (facePitch - b.pitch) * Math.min(1, dt * 8);
  b.crouch = wantCrouch && !run;
  b.crouchT += ((b.crouch ? 1 : 0) - b.crouchT) * Math.min(1, dt * 8);
  if (sprintUpdate(b, run && (wishX || wishZ), dt) && b.gear.body === 'exo') { /* servo spin-up is heard only up close */ }
  const L = Math.hypot(wishX, wishZ); if (L > 1) { wishX /= L; wishZ /= L; }
  moveBody(b, wishX, wishZ, moveSpeed(b, false) * tune.bot_speed_mult, dt, 30);
  stepFeet(b, Math.hypot(b.vel.x, b.vel.z), dt, match);
  if (b.flashT > 0) b.flashT -= dt;
}

/** Hand a noise (a footstep or a shot) to every bot that can hear it. */
function deliverNoises(match) {
  for (const n of match.noises) for (const b of match.ents) {
    if (b.isPlayer || !b.alive || b === n.src) continue;
    const r = n.r * (n.kind === 'step' && b.gear.head === 'comms' ? tune.comms_hear_mult : 1);
    if (Math.hypot(n.x - b.pos.x, n.z - b.pos.z) < r && !(b.brain.visible)) b.brain.heard = { x: n.x + (rng() - 0.5) * 3, z: n.z + (rng() - 0.5) * 3, t: match.t };
  }
  match.noises.length = 0;
}
