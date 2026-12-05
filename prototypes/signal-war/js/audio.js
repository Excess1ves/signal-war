// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do relays (seeing the enemy) and gear salvage (changing your perks mid-match) make every fight a choice of what to grab and where to stand, not just who shoots first?
// Date: 2026-12-05
// Signal War: every sound synthesized with Web Audio. Positional sounds take {pan, gain, lp, pos, d}:
// with pos they are placed in 3D around the listener (HRTF, so front and back are told apart),
// d delays them by the speed of sound and sends more of them to the street echo.
'use strict';

let NOISE = null, ambience = null, REV = null;
const SOUND_SPEED = 343;

/** Called once the audio context exists: the noise buffer, the street echo and the city bed. */
function audioInit() {
  if (NOISE || !audio) return;
  const ac = audio.ac, len = ac.sampleRate * 2;
  NOISE = ac.createBuffer(1, len, ac.sampleRate);
  const d = NOISE.getChannelData(0); let s = 12345;
  for (let i = 0; i < len; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff) * 2 - 1; }
  // the street echo: a stereo impulse with early slaps off the facades and a long wet tail
  const irLen = Math.floor(ac.sampleRate * 2.6), ir = ac.createBuffer(2, irLen, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const o = ir.getChannelData(ch); let r = 777 + ch * 99, lp = 0;
    for (let i = 0; i < irLen; i++) {
      r = (r * 1103515245 + 12345) & 0x7fffffff; const n = (r / 0x7fffffff) * 2 - 1, t = i / ac.sampleRate;
      lp += (n - lp) * (0.9 - Math.min(0.75, t * 0.5)); // the tail darkens as it fades
      o[i] = lp * Math.exp(-t * 2.4) * 0.6;
    }
    for (const [ms, g] of [[19, 0.7], [37, 0.5], [61, 0.45], [94, 0.35], [131, 0.3], [187, 0.22], [260, 0.16]]) {
      const k = Math.floor((ms + ch * 7) / 1000 * ac.sampleRate); if (k < irLen) o[k] += g * (ch ? -1 : 1);
    }
  }
  REV = ac.createConvolver(); REV.buffer = ir;
  const revOut = ac.createGain(); revOut.gain.value = tune.reverb; REV.connect(revOut).connect(audio.out); REV.level = revOut;
  // rain: a hiss and a patter of drops on metal and puddles
  const loop = (gain, type, freq, q) => { const src = ac.createBufferSource(); src.buffer = NOISE; src.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7; const g = ac.createGain(); g.gain.value = gain; src.connect(f).connect(g).connect(audio.out); src.start(0, Math.random() * 1.5); return g; };
  const rg = loop(0.045, 'highpass', 2200); loop(0.03, 'bandpass', 900, 0.6); loop(0.02, 'lowpass', 300);
  // the city far away: traffic rumble breathing slowly
  const hum = ac.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 48;
  const hl = ac.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 140;
  const hg = ac.createGain(); hg.gain.value = 0.016; hum.connect(hl).connect(hg).connect(audio.out); hum.start();
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.07; const lg = ac.createGain(); lg.gain.value = 0.008; lfo.connect(lg).connect(hg.gain); lfo.start();
  ambience = { rg, hg, sirenT: 20, dropT: 0 };
}

/** Keep the listener on the camera (called every drawn frame). */
function updateListener() {
  if (!audio || !NOISE) return;
  const L = audio.ac.listener, p = CAM.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(CAM.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(CAM.quaternion);
  if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = u.x; L.upY.value = u.y; L.upZ.value = u.z; }
  else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  if (REV) REV.level.gain.value = tune.reverb;
  ambientEvents();
}
/** A siren now and then, far off and moving, and single heavy drops off the awnings. */
function ambientEvents() {
  const a = ambience; if (!a || muted) return;
  const now = audio.ac.currentTime;
  if (a.last === undefined) a.last = now;
  const dt = Math.min(0.2, now - a.last); a.last = now;
  a.sirenT -= dt;
  if (a.sirenT <= 0) {
    a.sirenT = 35 + Math.random() * 50;
    const ac = audio.ac, t = ac.currentTime, o = ac.createOscillator(); o.type = 'triangle';
    for (let i = 0; i < 6; i++) { o.frequency.setValueAtTime(620, t + i * 1.1); o.frequency.linearRampToValueAtTime(920, t + i * 1.1 + 0.55); o.frequency.linearRampToValueAtTime(620, t + i * 1.1 + 1.1); }
    const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1100;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.022, t + 2); g.gain.exponentialRampToValueAtTime(0.0001, t + 6.6);
    const p = ac.createStereoPanner(); p.pan.setValueAtTime(-0.8, t); p.pan.linearRampToValueAtTime(0.8, t + 6.6);
    o.connect(l).connect(g).connect(p); p.connect(audio.out); if (REV) p.connect(REV); o.start(t); o.stop(t + 6.7);
  }
  a.dropT -= dt;
  if (a.dropT <= 0) { a.dropT = 0.08 + Math.random() * 0.5; blip({ freq: 1800 + Math.random() * 1800, to: 700, dur: 0.03, gain: 0.012 + Math.random() * 0.02, type: 'sine', pan: Math.random() * 2 - 1, wet: 0.2 }); }
}

/** Route a source node: dry to the output (placed in 3D when pos is given), and a share to the street echo. */
function route(node, t, { pan = 0, pos = null, wet = 0.15 }) {
  const ac = audio.ac; let out;
  if (pos) {
    const p = ac.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; p.refDistance = 1; p.maxDistance = 10000;
    if (p.positionX) { p.positionX.setValueAtTime(pos.x, t); p.positionY.setValueAtTime(pos.y, t); p.positionZ.setValueAtTime(pos.z, t); } else p.setPosition(pos.x, pos.y, pos.z);
    node.connect(p); out = p;
  } else { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); out = p; }
  out.connect(audio.out);
  if (REV && wet > 0) { const w = ac.createGain(); w.gain.value = wet; out.connect(w).connect(REV); }
}

/** A shaped noise burst through a filter. */
function noiseBurst({ t0 = 0, dur = 0.1, gain = 0.5, type = 'lowpass', freq = 2000, q = 0.7, pan = 0, lp = 20000, attack = 0.002, sweepTo, pos = null, wet = 0.15 }) {
  if (!audio || muted || !NOISE) return;
  const ac = audio.ac, t = ac.currentTime + t0, ny = ac.sampleRate * 0.45;
  const src = ac.createBufferSource(); src.buffer = NOISE;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(Math.min(freq, ny), t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.min(sweepTo, ny), t + dur);
  const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = Math.min(lp, ny);
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(l).connect(g); route(g, t, { pan, pos, wet });
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
}
/** A pitched blip with an optional slide. */
function blip({ t0 = 0, freq = 440, to, dur = 0.1, gain = 0.3, type = 'sine', pan = 0, lp = 20000, pos = null, wet = 0.1 }) {
  if (!audio || muted) return;
  const ac = audio.ac, t = ac.currentTime + t0;
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = Math.min(lp, ac.sampleRate * 0.45);
  const g = ac.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(l).connect(g); route(g, t, { pan, pos, wet }); o.start(t); o.stop(t + dur + 0.02);
}
const vary = (x, k = 0.08) => x * (1 + (Math.random() * 2 - 1) * k);

const GUN_SOUND = {
  kv9: { crack: 2800, body: 950, thump: 120, dur: 0.15, tail: 0.7, gain: 0.6, mech: 1 },
  vex: { crack: 3600, body: 1350, thump: 150, dur: 0.1, tail: 0.5, gain: 0.5, mech: 1.3 },
  p12: { crack: 3200, body: 1150, thump: 170, dur: 0.11, tail: 0.55, gain: 0.55, mech: 0.8 },
  dmr: { crack: 2100, body: 720, thump: 70, dur: 0.24, tail: 1.3, gain: 0.75, mech: 0.6 },
  kv9s: { crack: 5200, body: 1900, thump: 170, dur: 0.06, tail: 0.18, gain: 0.22, mech: 1.4 },
};
GUN_SOUND.vex2 = GUN_SOUND.vex;
/**
 * A gunshot: the action's click (yours only), a sharp crack, the body, a low punch and the city's
 * echo. Far shots arrive late, lose their top end and are mostly echo. s = {pan, gain, lp, pos, d}.
 */
function sfxGun(type, s = { pan: 0, gain: 1, lp: 20000 }) {
  const k = GUN_SOUND[type] || GUN_SOUND.kv9, G = k.gain * s.gain;
  if (G < 0.004) return;
  const d = s.d || 0, mine = !s.pos, t0 = Math.min(0.3, d / SOUND_SPEED), far = Math.min(1, d / 60);
  const lp = Math.min(s.lp || 20000, 16000 - far * 13000), wet = 0.25 + far * 0.9, pos = s.pos || null;
  if (mine) noiseBurst({ dur: 0.018, gain: 0.25 * k.mech, type: 'highpass', freq: 4500, wet: 0 });
  noiseBurst({ t0, dur: k.dur * 0.35, gain: G * (1 - far * 0.6), type: 'highpass', freq: vary(k.crack), lp, pos, pan: s.pan, wet: wet * 0.5 });
  noiseBurst({ t0, dur: k.dur, gain: G, type: 'bandpass', freq: vary(k.body), q: 0.9, lp, pos, pan: s.pan, wet });
  blip({ t0, freq: vary(k.thump * 1.8), to: k.thump * 0.4, dur: k.dur * 1.3, gain: G * (mine ? 1.1 : 0.8), type: 'sine', lp, pos, pan: s.pan, wet: wet * 0.3 });
  noiseBurst({ t0: t0 + 0.02, dur: k.tail, gain: G * (0.22 + far * 0.25), type: 'lowpass', freq: 1100, sweepTo: 160, attack: 0.02, lp, pos, pan: -s.pan * 0.5, wet: 1.2 });
}
/** A footstep on wet asphalt: heel, toe and a splash; armour clinks, the exo frame whirs. s = {pan, gain, lp, pos, body}. */
function sfxStep(heavy, s) {
  const G = s.gain; if (G < 0.003) return;
  const o = { pan: s.pan, lp: s.lp, pos: s.pos || null, wet: 0.08 };
  noiseBurst({ ...o, dur: heavy ? 0.1 : 0.07, gain: G * (heavy ? 0.9 : 0.7), type: 'lowpass', freq: vary(heavy ? 480 : 760, 0.15) });
  noiseBurst({ ...o, t0: 0.045, dur: 0.05, gain: G * 0.45, type: 'lowpass', freq: vary(1100, 0.2) });
  noiseBurst({ ...o, t0: 0.01, dur: 0.09, gain: G * 0.4, type: 'bandpass', freq: vary(3600, 0.2), q: 1.2 }); // splash
  if (s.body === 'plating') blip({ ...o, t0: 0.02, freq: vary(2300, 0.1), dur: 0.09, gain: G * 0.12, type: 'triangle' });
  if (s.body === 'exo') blip({ ...o, t0: 0.03, freq: 300, to: 520, dur: 0.12, gain: G * 0.07, type: 'sawtooth', lp: Math.min(1600, s.lp || 1600) });
  if (heavy) blip({ ...o, freq: 90, to: 50, dur: 0.08, gain: G * 0.5 });
}
/** A bullet striking the world near you: chips off concrete, a ping off metal. */
function sfxImpact(metal, s) {
  const G = s.gain; if (G < 0.004) return;
  const o = { pos: s.pos, wet: 0.2, lp: s.lp };
  noiseBurst({ ...o, dur: 0.05, gain: G * 0.6, type: 'bandpass', freq: vary(2600, 0.2), q: 1.5 });
  noiseBurst({ ...o, t0: 0.02, dur: 0.12, gain: G * 0.25, type: 'highpass', freq: 5000 }); // debris
  if (metal) blip({ ...o, freq: vary(3400, 0.2), to: 2600, dur: 0.25, gain: G * 0.18, type: 'triangle' });
}
/** A bullet passing close: a crack and a falling whiz on the side it went by. */
function sfxWhiz(s) {
  noiseBurst({ pos: s.pos, dur: 0.025, gain: 0.5, type: 'highpass', freq: 3000, wet: 0.05 });
  noiseBurst({ pos: s.pos, t0: 0.01, dur: 0.16, gain: 0.32, type: 'bandpass', freq: 5200, sweepTo: 1300, q: 3, wet: 0.1 });
}
/** Thunder after a lightning flash: a crack, then a long rolling rumble. */
function sfxThunder(delay) {
  noiseBurst({ t0: delay, dur: 0.5, gain: 0.25, type: 'lowpass', freq: 1800, sweepTo: 400, attack: 0.01, wet: 0.8 });
  noiseBurst({ t0: delay + 0.1, dur: 3.6, gain: 0.32, type: 'lowpass', freq: 260, sweepTo: 50, attack: 0.3, wet: 1 });
  blip({ t0: delay + 0.05, freq: 55, to: 28, dur: 2.5, gain: 0.25, wet: 0.5 });
}
function sfxHit(kill, head) {
  blip({ freq: head ? 2400 : 1900, dur: 0.035, gain: 0.22, type: 'square', wet: 0 });
  noiseBurst({ dur: 0.05, gain: 0.18, type: 'lowpass', freq: 600, wet: 0 }); // the thud of the hit
  if (kill) { blip({ t0: 0.04, freq: 880, dur: 0.12, gain: 0.18, type: 'triangle' }); blip({ t0: 0.09, freq: 1320, dur: 0.18, gain: 0.16, type: 'triangle' }); noiseBurst({ dur: 0.12, gain: 0.25, freq: 400 }); }
}
function sfxHurt() { noiseBurst({ dur: 0.12, gain: 0.5, freq: 300, wet: 0 }); blip({ freq: 120, to: 60, dur: 0.15, gain: 0.4, wet: 0 }); noiseBurst({ dur: 0.3, gain: 0.08, type: 'bandpass', freq: 5000, q: 4, wet: 0 }); }
function sfxEmpty() { blip({ freq: 1800, dur: 0.02, gain: 0.25, type: 'square', wet: 0 }); noiseBurst({ dur: 0.03, gain: 0.2, type: 'highpass', freq: 3000, wet: 0 }); }
function sfxLowAmmo() { blip({ freq: 3200, dur: 0.025, gain: 0.09, type: 'square', wet: 0 }); }
function sfxReload(t) {
  noiseBurst({ dur: 0.05, gain: 0.35, type: 'bandpass', freq: 2200, q: 2, wet: 0.05 }); // mag release
  noiseBurst({ t0: 0.08, dur: 0.12, gain: 0.15, type: 'lowpass', freq: 900, wet: 0.05 }); // mag out
  blip({ t0: t * 0.55, freq: 700, dur: 0.04, gain: 0.25, type: 'square', wet: 0.05 }); noiseBurst({ t0: t * 0.55, dur: 0.06, gain: 0.4, type: 'bandpass', freq: 1500, q: 2, wet: 0.05 }); // mag in
  noiseBurst({ t0: t * 0.85, dur: 0.07, gain: 0.45, type: 'bandpass', freq: 2600, q: 3, wet: 0.05 }); blip({ t0: t * 0.85, freq: 1100, dur: 0.03, gain: 0.2, type: 'square', wet: 0.05 }); // bolt
}
function sfxServo() { blip({ freq: 180, to: 620, dur: 0.35, gain: 0.07, type: 'sawtooth', lp: 1800 }); blip({ t0: 0.05, freq: 900, to: 1400, dur: 0.2, gain: 0.03, type: 'sine' }); }
function sfxSwap() { noiseBurst({ dur: 0.08, gain: 0.25, type: 'bandpass', freq: 1800, q: 2 }); blip({ t0: 0.1, freq: 900, dur: 0.03, gain: 0.15, type: 'square' }); }
function sfxExplosion(s) {
  const o = { pos: s.pos || null, pan: s.pan, lp: s.lp }, t0 = Math.min(0.3, (s.d || 0) / SOUND_SPEED);
  noiseBurst({ ...o, t0, dur: 0.15, gain: 0.9 * s.gain, type: 'highpass', freq: 1500, wet: 0.4 });
  noiseBurst({ ...o, t0, dur: 1.4, gain: 1.1 * s.gain, type: 'lowpass', freq: 1600, sweepTo: 120, wet: 0.9 });
  blip({ ...o, t0, freq: 80, to: 26, dur: 0.9, gain: 0.9 * s.gain, wet: 0.3 });
  noiseBurst({ ...o, t0: t0 + 0.4, dur: 1.2, gain: 0.12 * s.gain, type: 'highpass', freq: 4000, attack: 0.2, wet: 0.5 }); // debris rain
}
function sfxBounce(s) { blip({ freq: 1400, dur: 0.05, gain: 0.2 * s.gain, type: 'triangle', pan: s.pan, lp: s.lp, pos: s.pos || null }); }
function sfxPin() { blip({ freq: 2200, dur: 0.04, gain: 0.15, type: 'square' }); blip({ t0: 0.06, freq: 1600, dur: 0.05, gain: 0.12, type: 'square' }); }
function sfxSting(win) {
  const n = win ? [523, 659, 784, 1046] : [392, 349, 311, 262];
  n.forEach((f, i) => blip({ t0: i * 0.14, freq: f, dur: 0.4, gain: 0.16, type: 'triangle', wet: 0.4 }));
}
function sfxMatchPoint() { [660, 880, 660, 880].forEach((f, i) => blip({ t0: i * 0.12, freq: f, dur: 0.1, gain: 0.14, type: 'square', lp: 3000 })); }
function sfxHeartbeat() { blip({ freq: 60, to: 40, dur: 0.12, gain: 0.35, wet: 0 }); blip({ t0: 0.18, freq: 55, to: 38, dur: 0.12, gain: 0.25, wet: 0 }); }
function sfxUI() { blip({ freq: 1200, dur: 0.04, gain: 0.12, type: 'square', lp: 4000, wet: 0 }); }
/** A radar sweep from a relay or drone your team owns: a rising ping. */
function sfxSweep() { blip({ freq: 900, to: 1800, dur: 0.35, gain: 0.08, type: 'sine', wet: 0.5 }); blip({ t0: 0.3, freq: 1800, dur: 0.25, gain: 0.05, type: 'sine', wet: 0.5 }); }
/** A relay captured (yours: bright; theirs: low). */
function sfxCapture(ours) { (ours ? [660, 880, 1320] : [440, 330, 220]).forEach((f, i) => blip({ t0: i * 0.1, freq: f, dur: 0.18, gain: 0.12, type: 'triangle', wet: 0.4 })); }
/** Gear salvaged: buckles and a servo click. */
function sfxSalvage() { noiseBurst({ dur: 0.08, gain: 0.3, type: 'bandpass', freq: 1500, q: 2 }); blip({ t0: 0.1, freq: 600, to: 1200, dur: 0.15, gain: 0.1, type: 'square', lp: 3000 }); }
/** A warning tone when an enemy sweep paints you. */
function sfxSwept() { blip({ freq: 520, dur: 0.12, gain: 0.08, type: 'square', lp: 2500 }); blip({ t0: 0.15, freq: 520, dur: 0.12, gain: 0.08, type: 'square', lp: 2500 }); }
