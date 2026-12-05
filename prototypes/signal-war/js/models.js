// PROTOTYPE - NOT FOR PRODUCTION
// Signal War: modelled figures. Soldiers wearing their gear (each gear piece is visible),
// detailed weapons for the hands and for the bots. Built from primitives in code.
'use strict';

const MAT = {};
/** Shared materials; call after buildTextures(). */
function buildMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  MAT.polymer = std({ color: 0x2a2d33, roughness: 0.62, metalness: 0.15, map: TEX.polymer });
  MAT.polymerDark = std({ color: 0x15171b, roughness: 0.7, metalness: 0.1 });
  MAT.metal = std({ color: 0x8a9098, roughness: 0.32, metalness: 0.85, map: TEX.metal });
  MAT.gunmetal = std({ color: 0x3c4148, roughness: 0.38, metalness: 0.8 });
  MAT.black = std({ color: 0x0c0d10, roughness: 0.5, metalness: 0.4 });
  MAT.tan = std({ color: 0x9a8a70, roughness: 0.7, metalness: 0.05, map: TEX.tan });
  MAT.glass = new THREE.MeshPhysicalMaterial({ color: 0x88aacc, roughness: 0.05, metalness: 0, transmission: 0, transparent: true, opacity: 0.22 });
  MAT.reticle = new THREE.MeshBasicMaterial({ color: 0xff3030, toneMapped: false });
  MAT.cyan = new THREE.MeshStandardMaterial({ color: 0x0a2a30, emissive: 0x29e6ff, emissiveIntensity: 2.2 });
  MAT.magenta = new THREE.MeshStandardMaterial({ color: 0x300a22, emissive: 0xff2fb0, emissiveIntensity: 2.2 });
  MAT.amber = new THREE.MeshStandardMaterial({ color: 0x301a00, emissive: 0xffa020, emissiveIntensity: 2.6 });
  MAT.redLed = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff2020, emissiveIntensity: 3 });
  MAT.skin = std({ color: 0x9c7a62, roughness: 0.75 });
  MAT.balaclava = std({ color: 0x1b1c1f, roughness: 0.95 });
  MAT.glove = std({ color: 0x23252a, roughness: 0.8, map: TEX.polymer });
  MAT.rubber = std({ color: 0x101114, roughness: 0.95 });
  MAT.orange = std({ color: 0xd2531c, roughness: 0.6 });
  MAT.visor = new THREE.MeshStandardMaterial({ color: 0x062a33, emissive: 0x18c8f0, emissiveIntensity: 0.9, roughness: 0.1, metalness: 0.6, transparent: true, opacity: 0.88 });
  MAT.camo = TEX.camo.map((t) => std({ color: 0xffffff, map: t, roughness: 0.9 }));
  MAT.carrier = [0x3d4148, 0x4a4436, 0x2c3440, 0x4b3f3c].map((c) => std({ color: c, roughness: 0.85, map: TEX.polymer }));
  MAT.plate = std({ color: 0x5a5e66, roughness: 0.45, metalness: 0.55, map: TEX.metal });
  MAT.plateTan = std({ color: 0x7c705c, roughness: 0.5, metalness: 0.35, map: TEX.tan });
}

// ---- tiny builders ----------------------------------------------------------------------
const _geoCache = new Map();
function boxGeo(w, h, d) {
  const k = `b${w.toFixed(4)},${h.toFixed(4)},${d.toFixed(4)}`;
  if (!_geoCache.has(k)) _geoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return _geoCache.get(k);
}
function cylGeo(rt, rb, h, seg = 12) {
  const k = `c${rt},${rb},${h},${seg}`;
  if (!_geoCache.has(k)) _geoCache.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
  return _geoCache.get(k);
}
/** Add a box mesh to parent at (x,y,z) with rotation (rx,ry,rz). */
function B(parent, w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(boxGeo(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; parent.add(m); return m;
}
/** Cylinder along an axis: 'x', 'y' or 'z'. */
function C(parent, r, len, mat, x = 0, y = 0, z = 0, axis = 'y', seg = 12, r2) {
  const m = new THREE.Mesh(cylGeo(r, r2 === undefined ? r : r2, len, seg), mat); m.position.set(x, y, z);
  if (axis === 'z') m.rotation.x = Math.PI / 2; else if (axis === 'x') m.rotation.z = Math.PI / 2;
  m.castShadow = true; parent.add(m); return m;
}
/** A capsule segment running from point a to point b (local Vector3s). */
function limb(parent, a, b, r, mat) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 2 + r * 0.6), 4, 10), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true; parent.add(m); return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---- Gear -------------------------------------------------------------------------------
/** Gear: three slots, two pieces each. Each piece is one perk. */
const GEAR = {
  head: [
    { id: 'comms', name: 'Comms Headset', perk: 'Enemy footsteps louder and heard from much farther; pulses mark them at the screen edge.' },
    { id: 'visor', name: 'Targeting Visor', perk: 'Enemy name tags at long range; steadier aim.' },
    { id: 'jammer', name: 'Jammer Headset', perk: 'Hidden from relay sweeps and drones; tags show you late.' },
  ],
  body: [
    { id: 'exo', name: 'Exo Frame', perk: 'Sprint faster and for longer; a higher jump.' },
    { id: 'plating', name: 'Ballistic Plating', perk: 'More health; all movement a little slower.' },
  ],
  boots: [
    { id: 'damper', name: 'Damper Boots', perk: 'Silent footsteps: nobody hears you coming.' },
    { id: 'grip', name: 'Grip Boots', perk: 'Faster aim down sights; steady shots on the move.' },
  ],
};
const GEAR_NAME = {}; for (const s in GEAR) for (const g of GEAR[s]) GEAR_NAME[g.id] = g.name;

// ---- Soldier ------------------------------------------------------------------------------
/**
 * Build a soldier wearing gear {head, body, boots}, holding weapon type.
 * Faces -Z. Returns a rig with the parts animateSoldier() moves.
 */
function makeSoldier(gear, weapon, look = 0, accent = 0xff2fb0) {
  const root = new THREE.Group();
  const camo = MAT.camo[look % MAT.camo.length], carrierMat = MAT.carrier[look % MAT.carrier.length];
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: accent, emissiveIntensity: 1.6 });
  const hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  // pelvis and belt
  B(hips, 0.34, 0.16, 0.22, camo, 0, 0, 0);
  B(hips, 0.37, 0.05, 0.25, MAT.polymerDark, 0, 0.06, 0);
  B(hips, 0.07, 0.08, 0.05, MAT.polymer, 0.17, 0.0, -0.06); // holster
  B(hips, 0.06, 0.07, 0.08, carrierMat, -0.17, 0.02, 0.02); // dump pouch
  const legs = [];
  for (const side of [-1, 1]) {
    const thigh = new THREE.Group(); thigh.position.set(0.105 * side, -0.04, 0); hips.add(thigh);
    limb(thigh, V(0, 0, 0), V(0, -0.43, 0.01), 0.085, camo);
    B(thigh, 0.07, 0.09, 0.06, carrierMat, 0.075 * side, -0.2, 0); // thigh pocket
    const knee = new THREE.Group(); knee.position.set(0, -0.43, 0.01); thigh.add(knee);
    limb(knee, V(0, 0, 0), V(0, -0.42, 0.02), 0.07, camo);
    B(knee, 0.12, 0.12, 0.05, MAT.polymerDark, 0, -0.03, -0.075, -0.15); // knee pad
    const ankle = new THREE.Group(); ankle.position.set(0, -0.44, 0.02); knee.add(ankle);
    // boots per gear
    if (gear.boots === 'damper' && kitHas('damper')) { /* the Tripo boots, worn below */ }
    else if (gear.boots === 'damper') {
      B(ankle, 0.13, 0.14, 0.27, MAT.polymerDark, 0, -0.02, -0.05);
      B(ankle, 0.15, 0.06, 0.3, MAT.rubber, 0, -0.1, -0.05); // thick soft sole
      B(ankle, 0.152, 0.015, 0.24, MAT.cyan, 0, -0.1, -0.05); // damper pad glow
      B(ankle, 0.145, 0.06, 0.1, MAT.black, 0, 0.06, 0.0); // ankle wrap
    } else if (gear.boots === 'grip') {
      B(ankle, 0.12, 0.15, 0.27, MAT.tan, 0, -0.01, -0.05);
      B(ankle, 0.13, 0.035, 0.29, MAT.orange, 0, -0.09, -0.05); // tread
      for (let i = 0; i < 4; i++) B(ankle, 0.135, 0.02, 0.025, MAT.black, 0, -0.11, -0.16 + i * 0.07);
      B(ankle, 0.14, 0.09, 0.04, MAT.gunmetal, 0, 0.05, 0.07); // ankle brace
    } else {
      B(ankle, 0.12, 0.14, 0.26, MAT.black, 0, -0.02, -0.05);
      B(ankle, 0.125, 0.035, 0.27, MAT.rubber, 0, -0.09, -0.05);
    }
    // body gear on legs
    if (gear.body === 'exo' && !kitHas('exo')) {
      B(thigh, 0.025, 0.4, 0.03, MAT.gunmetal, 0.1 * side, -0.21, 0.0);
      C(thigh, 0.035, 0.03, MAT.cyan, 0.105 * side, 0, 0, 'x', 14);
      C(thigh, 0.045, 0.04, MAT.gunmetal, 0.1 * side, 0, 0, 'x', 14);
      B(knee, 0.022, 0.38, 0.028, MAT.gunmetal, 0.085 * side, -0.2, 0.02);
      C(knee, 0.012, 0.22, MAT.metal, 0.085 * side, -0.18, 0.05, 'y', 8); // piston
      C(knee, 0.03, 0.035, MAT.gunmetal, 0.088 * side, 0, 0, 'x', 12);
    } else if (gear.body === 'plating') {
      B(thigh, 0.19, 0.2, 0.05, MAT.plateTan, 0, -0.14, -0.085, 0.08); // thigh plates
    }
    legs.push({ thigh, knee, ankle });
  }
  // spine / torso
  const spine = new THREE.Group(); spine.position.y = 0.08; hips.add(spine);
  const chest = new THREE.Group(); spine.add(chest);
  limb(chest, V(0, 0.05, 0), V(0, 0.48, 0), 0.17, camo);
  B(chest, 0.36, 0.3, 0.26, camo, 0, 0.36, 0);
  // plate carrier with pouches (the coded one, when no Tripo vest is loaded)
  const vestKit = gear.body === 'plating' ? kitHas('plating') : kitHas('ammorig');
  if (!vestKit) {
  B(chest, 0.39, 0.34, 0.06, carrierMat, 0, 0.32, -0.13);
  B(chest, 0.39, 0.34, 0.06, carrierMat, 0, 0.32, 0.13);
  for (let i = -1; i <= 1; i++) {
    B(chest, 0.095, 0.13, 0.05, carrierMat, i * 0.11, 0.22, -0.18);
    B(chest, 0.07, 0.03, 0.055, MAT.polymerDark, i * 0.11, 0.29, -0.18);
  }
  B(chest, 0.1, 0.08, 0.04, MAT.polymerDark, 0.12, 0.42, -0.17); // radio pouch
  C(chest, 0.008, 0.2, MAT.black, 0.15, 0.55, -0.1, 'y', 6); // radio whip
  B(chest, 0.06, 0.02, 0.005, accentMat, -0.12, 0.44, -0.165); // ID strip, the bot's colour
  }
  // backpack / battery
  B(chest, 0.3, 0.32, 0.12, carrierMat, 0, 0.32, 0.21);
  B(chest, 0.26, 0.05, 0.13, MAT.polymerDark, 0, 0.47, 0.21);
  if (gear.body === 'exo' && !kitHas('exo')) {
    // spine actuator, battery cells, shoulder frames
    for (let i = 0; i < 5; i++) B(chest, 0.07, 0.055, 0.06, MAT.gunmetal, 0, 0.12 + i * 0.075, 0.3);
    B(chest, 0.02, 0.36, 0.02, MAT.cyan, 0, 0.3, 0.335);
    B(chest, 0.22, 0.12, 0.08, MAT.gunmetal, 0, 0.5, 0.29);
    for (const s of [-1, 1]) { B(chest, 0.03, 0.12, 0.3, MAT.gunmetal, 0.2 * s, 0.55, 0.05); C(chest, 0.035, 0.04, MAT.cyan, 0.22 * s, 0.55, 0.0, 'x', 12); }
    B(hips, 0.36, 0.05, 0.05, MAT.gunmetal, 0, 0.04, 0.13);
  } else if (gear.body === 'plating' && !kitHas('plating')) {
    B(chest, 0.42, 0.38, 0.08, MAT.plateTan, 0, 0.33, -0.17);
    B(chest, 0.3, 0.12, 0.04, MAT.plate, 0, 0.42, -0.22);
    for (const s of [-1, 1]) {
      B(chest, 0.16, 0.08, 0.2, MAT.plateTan, 0.25 * s, 0.53, 0, 0, 0, -0.35 * s); // pauldron
      B(chest, 0.14, 0.06, 0.18, MAT.plate, 0.27 * s, 0.47, 0, 0, 0, -0.5 * s);
      B(chest, 0.05, 0.26, 0.2, MAT.plateTan, 0.21 * s, 0.3, 0); // side plate
    }
    B(hips, 0.24, 0.16, 0.04, MAT.plateTan, 0, -0.1, -0.13); // groin flap
  }
  // head
  const neck = new THREE.Group(); neck.position.set(0, 0.6, -0.01); chest.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), MAT.balaclava); head.scale.set(1, 1.12, 1.05); head.position.y = 0.1; head.castShadow = true; neck.add(head);
  limb(neck, V(0, -0.06, 0), V(0, 0.04, 0), 0.06, MAT.balaclava);
  // eyes strip of skin, goggles or visor
  const headKit = (gear.head === 'comms' || gear.head === 'visor') && kitHas(gear.head);
  if (!headKit) {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.138, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), carrierMat);
    helmet.position.y = 0.13; helmet.castShadow = true; neck.add(helmet);
    B(neck, 0.29, 0.02, 0.22, carrierMat, 0, 0.115, 0.01); // brim
    B(neck, 0.05, 0.05, 0.03, MAT.black, 0, 0.21, -0.125); // NVG shroud
    for (const s of [-1, 1]) B(neck, 0.012, 0.02, 0.18, MAT.gunmetal, 0.135 * s, 0.17, 0); // side rails
  }
  if (headKit) { /* the Tripo helmet or headset, worn below */ }
  else if (gear.head === 'comms') {
    for (const s of [-1, 1]) {
      C(neck, 0.06, 0.045, MAT.polymerDark, 0.13 * s, 0.08, 0, 'x', 16);
      C(neck, 0.045, 0.05, MAT.polymer, 0.135 * s, 0.08, 0, 'x', 16);
    }
    B(neck, 0.012, 0.012, 0.13, MAT.black, 0.1, 0.03, -0.08, 0, 0.5, 0); // boom mic
    B(neck, 0.02, 0.02, 0.025, MAT.polymerDark, 0.05, 0.03, -0.13);
    C(neck, 0.004, 0.32, MAT.black, -0.17, 0.24, 0.02, 'y', 6); // antenna
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), MAT.amber); tip.position.set(-0.17, 0.4, 0.02); neck.add(tip);
    B(neck, 0.04, 0.012, 0.012, MAT.amber, 0.165, 0.08, -0.02); // status LED
    // goggles
    B(neck, 0.2, 0.05, 0.05, MAT.black, 0, 0.12, -0.1);
    for (const s of [-1, 1]) B(neck, 0.07, 0.035, 0.012, MAT.glass, 0.045 * s, 0.12, -0.126);
  } else if (gear.head === 'visor') {
    const v = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 10, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.34, Math.PI * 0.28), MAT.visor);
    v.position.y = 0.1; neck.add(v);
    for (const s of [-1, 1]) { B(neck, 0.035, 0.06, 0.07, MAT.gunmetal, 0.145 * s, 0.12, -0.02); B(neck, 0.01, 0.02, 0.02, MAT.cyan, 0.165 * s, 0.13, -0.05); }
    B(neck, 0.12, 0.012, 0.012, MAT.cyan, 0, 0.07, -0.135); // sensor bar
  } else if (gear.head === 'jammer') {
    // one ear cup, a helmet-top emitter with glowing rings, and a backpack jammer box with antennas
    C(neck, 0.055, 0.045, MAT.polymerDark, 0.13, 0.08, 0, 'x', 16);
    C(neck, 0.03, 0.08, MAT.gunmetal, 0, 0.29, 0.02, 'y', 12);
    for (let i = 0; i < 3; i++) C(neck, 0.045 - i * 0.006, 0.008, MAT.magenta, 0, 0.27 + i * 0.025, 0.02, 'y', 16);
    B(neck, 0.2, 0.05, 0.05, MAT.black, 0, 0.12, -0.1);
    B(neck, 0.18, 0.012, 0.012, MAT.magenta, 0, 0.12, -0.128);
    B(chest, 0.22, 0.14, 0.1, MAT.gunmetal, 0, 0.56, 0.24);
    for (const [ax, h] of [[-0.08, 0.36], [0, 0.46], [0.08, 0.3]]) { C(chest, 0.005, h, MAT.black, ax, 0.62 + h / 2, 0.26, 'y', 6); const tp = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), MAT.magenta); tp.position.set(ax, 0.62 + h, 0.26); chest.add(tp); }
  } else {
    B(neck, 0.2, 0.05, 0.05, MAT.black, 0, 0.12, -0.1);
  }
  // weapon and arms (posed to hold it)
  const gun = makeGunModel(weapon, false);
  gun.group.position.set(0.1, 0.36, -0.28); chest.add(gun.group);
  const rShoulder = V(0.22, 0.52, 0), rElbow = V(0.25, 0.28, -0.12), rHand = V(0.1, 0.31, -0.25);
  const lShoulder = V(-0.22, 0.52, 0), lElbow = V(-0.16, 0.3, -0.3), lHand = V(0.08, 0.37, -0.55);
  limb(chest, rShoulder, rElbow, 0.062, camo); limb(chest, rElbow, rHand, 0.05, camo);
  limb(chest, lShoulder, lElbow, 0.062, camo); limb(chest, lElbow, lHand, 0.05, camo);
  B(chest, 0.07, 0.08, 0.09, MAT.glove, rHand.x, rHand.y, rHand.z);
  B(chest, 0.07, 0.08, 0.09, MAT.glove, lHand.x, lHand.y - 0.02, lHand.z);
  for (const e of [rElbow, lElbow]) B(chest, 0.09, 0.09, 0.07, MAT.polymerDark, e.x, e.y, e.z);
  for (const [sh, el] of [[rShoulder, rElbow], [lShoulder, lElbow]]) { const m = sh.clone().lerp(el, 0.35); limb(chest, m.clone().add(V(0, 0.03, 0)), m.clone().add(V(0, -0.03, 0)), 0.068, accentMat); }
  if (gear.body === 'exo') { limb(chest, rShoulder.clone().add(V(0.04, 0, 0)), rElbow.clone().add(V(0.05, 0, 0)), 0.014, MAT.gunmetal); limb(chest, lShoulder.clone().add(V(-0.04, 0, 0)), lElbow.clone().add(V(-0.05, 0, 0)), 0.014, MAT.gunmetal); }
  // the Tripo gear pieces, riding the body groups
  const rig = { hips, chest, neck, legs };
  if (headKit) wearKit(rig, gear.head);
  if (vestKit) wearKit(rig, gear.body === 'plating' ? 'plating' : 'ammorig');
  if (gear.body === 'exo' && kitHas('exo')) wearKit(rig, 'exo');
  if (gear.boots === 'damper' && kitHas('damper')) wearKit(rig, 'damper');
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, hips, legs, spine, chest, neck, gun, phase: 0, gear, weapon };
}

/**
 * Pose a soldier. move: 0..1 of run speed, crouch: 0..1, pitch: aim radians, dead: 0..1 fall.
 */
function animateSoldier(s, dt, move, sprint, crouch, pitch, dead) {
  s.phase += dt * (6 + move * 6 + sprint * 3) * (move > 0.05 ? 1 : 0);
  const sw = Math.sin(s.phase) * (0.55 + sprint * 0.25) * Math.min(1, move * 1.5);
  const cr = crouch;
  s.hips.position.y = 0.95 - cr * 0.36 - Math.abs(Math.cos(s.phase)) * 0.035 * move;
  s.legs[0].thigh.rotation.x = sw - cr * 1.1; s.legs[1].thigh.rotation.x = -sw - cr * 1.1;
  s.legs[0].knee.rotation.x = Math.max(0, -Math.sin(s.phase + 0.6)) * 0.9 * move + cr * 1.9;
  s.legs[1].knee.rotation.x = Math.max(0, Math.sin(s.phase + 0.6)) * 0.9 * move + cr * 1.9;
  s.legs[0].ankle.rotation.x = -cr * 0.8; s.legs[1].ankle.rotation.x = -cr * 0.8;
  s.spine.rotation.x = -0.08 * move - sprint * 0.15 + cr * 0.15;
  s.chest.rotation.x = pitch * 0.85 - (sprint ? 0.3 : 0);
  s.chest.rotation.y = sprint ? 0.35 : 0;
  s.neck.rotation.x = pitch * 0.15;
  if (dead > 0) {
    s.root.rotation.x = -Math.min(1, dead) * 1.45; s.hips.position.y = 0.95 - Math.min(1, dead) * 0.7;
  } else s.root.rotation.x = 0;
}

// ---- Guns ---------------------------------------------------------------------------------
/** A modelled weapon. view: true adds the glowing ammo counter and hands-level detail. */
function makeGunModel(variant, view) {
  const type = variant === 'kv9s' ? 'kv9' : variant === 'vex2' ? 'vex' : variant;
  const g = new THREE.Group(); const out = { group: g, type, variant };
  const muzzle = new THREE.Object3D(); g.add(muzzle); out.muzzle = muzzle;
  const P = MAT.polymer, D = MAT.polymerDark, M = MAT.gunmetal, K = MAT.black;
  const accent = type === 'vex' ? MAT.magenta : MAT.cyan;
  if (type === 'kv9' && kitHas('rifle')) kitRifle(g, out, view); // the Tripo rifle
  else if (type === 'kv9') {
    B(g, 0.05, 0.065, 0.22, P, 0, 0, -0.02); // lower
    B(g, 0.052, 0.048, 0.3, M, 0, 0.055, -0.05); // upper
    B(g, 0.03, 0.012, 0.34, K, 0, 0.085, -0.07); // rail
    for (let i = 0; i < 16; i++) B(g, 0.036, 0.007, 0.009, K, 0, 0.093, -0.22 + i * 0.019);
    B(g, 0.06, 0.062, 0.27, P, 0, 0.045, -0.33); // handguard
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) B(g, 0.004, 0.02, 0.03, K, 0.029 * s, 0.045, -0.24 - i * 0.04);
      B(g, 0.003, 0.006, 0.2, accent, 0.0305 * s, 0.07, -0.33);
    }
    B(g, 0.03, 0.03, 0.03, M, 0, 0.04, -0.48); // gas block
    C(g, 0.011, 0.16, M, 0, 0.04, -0.55, 'z', 10); // barrel
    C(g, 0.018, 0.065, K, 0, 0.04, -0.655, 'z', 8); // brake
    for (const s of [-1, 1]) B(g, 0.004, 0.012, 0.03, MAT.polymerDark, 0.017 * s, 0.04, -0.655);
    B(g, 0.012, 0.012, 0.04, M, 0.03, 0.06, 0.05); // charging handle
    B(g, 0.004, 0.025, 0.06, K, 0.027, 0.055, -0.03); // ejection port
    const mag = new THREE.Group(); mag.position.set(0, -0.03, -0.075); g.add(mag); out.mag = mag;
    B(mag, 0.032, 0.11, 0.07, D, 0, -0.05, 0, 0.12);
    B(mag, 0.032, 0.09, 0.066, D, 0, -0.14, 0.02, 0.32);
    B(mag, 0.036, 0.015, 0.075, K, 0, -0.185, 0.04, 0.32);
    B(g, 0.036, 0.11, 0.045, D, 0, -0.07, 0.07, -0.35); // grip
    B(g, 0.008, 0.008, 0.06, K, 0, -0.035, 0.02); // trigger guard
    C(g, 0.016, 0.18, M, 0, 0.035, 0.18, 'z', 10); // buffer tube
    B(g, 0.045, 0.12, 0.07, P, 0, 0.005, 0.3); // stock
    B(g, 0.04, 0.03, 0.09, D, 0, 0.065, 0.27); // cheek riser
    B(g, 0.046, 0.12, 0.012, MAT.rubber, 0, 0.005, 0.338); // butt pad
    // holo sight
    B(g, 0.04, 0.016, 0.085, K, 0, 0.1, -0.06);
    for (const s of [-1, 1]) B(g, 0.005, 0.045, 0.012, K, 0.021 * s, 0.13, -0.085);
    B(g, 0.047, 0.006, 0.02, K, 0, 0.155, -0.085);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.037, 0.04), MAT.glass); glass.position.set(0, 0.13, -0.085); g.add(glass);
    const ret = new THREE.Mesh(new THREE.RingGeometry(0.0028, 0.0036, 20), MAT.reticle); ret.position.set(0, 0.13, -0.0845); g.add(ret);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0006, 8), MAT.reticle); dot.position.set(0, 0.13, -0.0844); g.add(dot);
    out.sightY = 0.13;
    muzzle.position.set(0, 0.04, -0.7);
  } else if (type === 'vex') {
    B(g, 0.056, 0.1, 0.27, P, 0, 0.02, -0.06); // receiver
    B(g, 0.056, 0.04, 0.12, M, 0, 0.085, -0.15, -0.25); // sloped top front
    B(g, 0.028, 0.01, 0.2, K, 0, 0.076, -0.03); // rail
    for (let i = 0; i < 10; i++) B(g, 0.032, 0.006, 0.009, K, 0, 0.083, -0.12 + i * 0.019);
    for (const s of [-1, 1]) { B(g, 0.003, 0.05, 0.004, accent, 0.0285 * s, 0.03, -0.18); B(g, 0.003, 0.004, 0.12, accent, 0.0285 * s, -0.02, -0.06); }
    C(g, 0.024, 0.15, D, 0, 0.035, -0.27, 'z', 14); // shroud
    for (let i = 0; i < 4; i++) C(g, 0.0255, 0.008, K, 0, 0.035, -0.22 - i * 0.03, 'z', 14);
    C(g, 0.01, 0.04, M, 0, 0.035, -0.36, 'z', 8);
    C(g, 0.016, 0.1, D, 0, -0.06, -0.21, 'y', 10); // foregrip
    const mag = new THREE.Group(); mag.position.set(0, -0.03, -0.06); g.add(mag); out.mag = mag;
    B(mag, 0.03, 0.2, 0.048, D, 0, -0.1, 0, 0.05);
    B(mag, 0.034, 0.015, 0.052, K, 0, -0.2, 0.005, 0.05);
    B(g, 0.034, 0.1, 0.042, D, 0, -0.06, 0.06, -0.3);
    // folding wire stock
    for (const s of [-1, 1]) B(g, 0.006, 0.008, 0.2, M, 0.018 * s, 0.03, 0.17);
    B(g, 0.045, 0.1, 0.012, MAT.rubber, 0, 0.0, 0.27);
    // reflex sight
    B(g, 0.03, 0.012, 0.05, K, 0, 0.087, -0.03);
    B(g, 0.032, 0.035, 0.006, K, 0, 0.105, -0.05, -0.3);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.026), MAT.glass); glass.position.set(0, 0.106, -0.049); glass.rotation.x = -0.3; g.add(glass);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0012, 10), MAT.reticle); dot.position.set(0, 0.104, -0.047); g.add(dot);
    out.sightY = 0.104;
    muzzle.position.set(0, 0.035, -0.39);
  } else if (type === 'p12') {
    B(g, 0.03, 0.034, 0.19, M, 0, 0.04, -0.06); // slide
    for (let i = 0; i < 7; i++) B(g, 0.032, 0.026, 0.004, K, 0, 0.04, 0.0 + i * 0.008);
    B(g, 0.028, 0.026, 0.17, P, 0, 0.012, -0.05); // frame
    B(g, 0.031, 0.11, 0.045, D, 0, -0.045, 0.015, -0.25); // grip
    B(g, 0.007, 0.01, 0.04, K, 0, -0.005, -0.02);
    for (const s of [-1, 1]) B(g, 0.006, 0.012, 0.006, K, 0.009 * s, 0.062, 0.025);
    B(g, 0.004, 0.012, 0.006, K, 0, 0.062, -0.145);
    const fd = new THREE.Mesh(new THREE.CircleGeometry(0.0018, 8), MAT.amber); fd.position.set(0, 0.066, -0.141); fd.rotation.y = 0; g.add(fd);
    B(g, 0.003, 0.004, 0.08, MAT.cyan, 0.0155, 0.04, -0.08);
    const mag = new THREE.Group(); mag.position.set(0, -0.03, 0.01); g.add(mag); out.mag = mag;
    B(mag, 0.025, 0.09, 0.035, K, 0, -0.04, 0, -0.25);
    out.sightY = 0.064;
    muzzle.position.set(0, 0.04, -0.16);
  } else { // dmr
    B(g, 0.055, 0.075, 0.4, P, 0, 0.02, -0.08);
    B(g, 0.06, 0.06, 0.3, D, 0, 0.03, -0.42);
    C(g, 0.012, 0.3, M, 0, 0.03, -0.7, 'z', 10);
    C(g, 0.02, 0.08, K, 0, 0.03, -0.86, 'z', 8);
    C(g, 0.026, 0.28, K, 0, 0.1, -0.1, 'z', 14); // scope
    C(g, 0.033, 0.05, K, 0, 0.1, -0.26, 'z', 14);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 14), MAT.cyan); lens.position.set(0, 0.1, -0.286); lens.rotation.y = Math.PI; g.add(lens);
    B(g, 0.05, 0.12, 0.25, P, 0, -0.01, 0.25);
    const mag = new THREE.Group(); mag.position.set(0, -0.03, -0.1); g.add(mag); out.mag = mag;
    B(mag, 0.03, 0.1, 0.06, D, 0, -0.05, 0, 0.1);
    B(g, 0.035, 0.1, 0.045, D, 0, -0.06, 0.07, -0.3);
    out.sightY = 0.1;
    muzzle.position.set(0, 0.03, -0.9);
  }
  if (variant === 'kv9s') { // suppressor
    const mz = out.kit ? muzzle.position.z + 0.04 : -0.66; // the suppressor screws onto the muzzle
    C(g, 0.022, 0.2, MAT.black, 0, 0.04, mz - 0.1, 'z', 16);
    for (let i = 0; i < 4; i++) C(g, 0.0235, 0.006, MAT.gunmetal, 0, 0.04, mz - 0.02 - i * 0.05, 'z', 16);
    muzzle.position.set(0, 0.04, mz - 0.21);
  } else if (variant === 'vex2') { // extended magazine
    B(out.mag, 0.03, 0.12, 0.048, MAT.polymerDark, 0, -0.25, 0.005, 0.05);
    B(out.mag, 0.034, 0.015, 0.052, MAT.magenta, 0, -0.31, 0.008, 0.05);
  }
  if (view) {
    // the signature detail: a glowing ammo counter on the receiver
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.022), mat);
    if (type === 'kv9') { plane.position.set(out.kit ? -out.counterX - 0.004 : -0.0275, 0.06, -0.04); plane.rotation.y = -Math.PI / 2 + 0.25; }
    else if (type === 'vex') { plane.position.set(-0.0285, 0.03, -0.02); plane.rotation.y = -Math.PI / 2 + 0.25; }
    else { plane.position.set(0, 0.058, 0.036); plane.scale.set(0.6, 0.6, 1); }
    g.add(plane);
    out.counter = { canvas: c, tex, last: '' };
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return out;
}

/** Repaint the gun's ammo counter: digits glow cyan, red and flickering when low. */
function drawCounter(gun, ammo, mag, low, flickerOn) {
  if (!gun.counter) return;
  const key = `${ammo}|${low}|${flickerOn}`; if (gun.counter.last === key) return; gun.counter.last = key;
  const g = gun.counter.canvas.getContext('2d');
  g.clearRect(0, 0, 128, 64);
  g.fillStyle = 'rgba(0,10,14,0.85)'; g.fillRect(0, 0, 128, 64);
  const col = low ? (flickerOn ? '#ff3030' : '#601010') : '#3ff0ff';
  g.shadowColor = col; g.shadowBlur = 12; g.fillStyle = col;
  g.font = 'bold 46px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(ammo).padStart(2, '0'), 52, 34);
  g.shadowBlur = 0; g.fillRect(100, 8, 18, 48 * (1 - ammo / mag) | 0); g.fillStyle = 'rgba(0,0,0,0.8)'; g.fillRect(100, 8, 18, 48 * (1 - ammo / mag) | 0);
  g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(100, 8, 18, 48);
  g.fillStyle = col; const h = 48 * ammo / mag; g.fillRect(100, 56 - h, 18, h);
  gun.counter.tex.needsUpdate = true;
}

/** First-person hands: gloves and sleeves, wearing the body gear. Parented to the gun. */
function makeHands(gun, gear) {
  const camo = MAT.camo[0];
  const grp = new THREE.Group(); gun.group.add(grp);
  const t = gun.type;
  const rHand = t === 'p12' ? V(0, -0.05, 0.02) : V(0, -0.06, 0.075);
  const lHand = t === 'kv9' ? V(-0.01, 0.0, -0.32) : t === 'vex' ? V(0, -0.08, -0.21) : V(-0.02, -0.06, 0.03);
  for (const [hand, side] of [[rHand, 1], [lHand, -1]]) {
    // glove: palm and fingers wrapped around
    B(grp, 0.05, 0.07, 0.075, MAT.glove, hand.x + 0.018 * side, hand.y, hand.z);
    for (let i = 0; i < 4; i++) B(grp, 0.018, 0.018, 0.03, MAT.glove, hand.x - 0.02 * side, hand.y + 0.022 - i * 0.017, hand.z - 0.035);
    B(grp, 0.02, 0.06, 0.02, MAT.polymerDark, hand.x + 0.03 * side, hand.y + 0.01, hand.z + 0.02); // knuckle guard
    // forearm runs back and out of view
    const elbow = hand.clone().add(V(0.16 * side + (side < 0 ? -0.05 : 0.03), -0.16, 0.38));
    const wrist = hand.clone().add(V(0.03 * side, -0.02, 0.06));
    limb(grp, wrist, elbow, 0.042, camo);
    B(grp, 0.065, 0.03, 0.06, MAT.polymerDark, wrist.x, wrist.y + 0.01, wrist.z + 0.02); // cuff
    const mid = wrist.clone().lerp(elbow, 0.45);
    if (gear.body === 'exo') {
      const a = wrist.clone().add(V(0.03 * side, 0.035, 0.02)), b2 = elbow.clone().add(V(0.03 * side, 0.04, 0));
      limb(grp, a, b2, 0.008, MAT.gunmetal);
      const c0 = wrist.clone().lerp(elbow, 0.3).add(V(0.035 * side, 0.04, 0)), c1 = wrist.clone().lerp(elbow, 0.6).add(V(0.035 * side, 0.04, 0));
      limb(grp, c0, c1, 0.011, MAT.cyan);
      B(grp, 0.05, 0.05, 0.04, MAT.gunmetal, wrist.x, wrist.y + 0.02, wrist.z + 0.04);
    } else if (gear.body === 'plating') {
      limb(grp, wrist.clone().lerp(elbow, 0.15).add(V(0, 0.012, 0)), wrist.clone().lerp(elbow, 0.7).add(V(0, 0.012, 0)), 0.052, MAT.plateTan);
    }
    void mid;
    if (side > 0) { // watch / wrist display on the right
      B(grp, 0.03, 0.012, 0.035, MAT.black, wrist.x - 0.02, wrist.y + 0.03, wrist.z + 0.03);
      B(grp, 0.022, 0.003, 0.026, gear.head === 'comms' ? MAT.amber : MAT.cyan, wrist.x - 0.02, wrist.y + 0.037, wrist.z + 0.03);
    }
  }
  grp.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return grp;
}
