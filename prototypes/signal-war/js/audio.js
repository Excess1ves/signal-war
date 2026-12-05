// PROTOTYPE - NOT FOR PRODUCTION
// Signal War: every sound synthesized with Web Audio. Positional sounds take
// {pan, gain, lp}: stereo position, loudness, and a low-pass cutoff (muffled behind you).
'use strict';

let NOISE = null, ambience = null;
/** Called once the audio context exists: a noise buffer and the rain and city bed. */
function audioInit() {
  if (NOISE || !audio) return;
  const ac = audio.ac, len = ac.sampleRate * 2;
  NOISE = ac.createBuffer(1, len, ac.sampleRate);
  const d = NOISE.getChannelData(0); let s = 12345;
  for (let i = 0; i < len; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff) * 2 - 1; }
  // rain hiss
  const rain = ac.createBufferSource(); rain.buffer = NOISE; rain.loop = true;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
  const rg = ac.createGain(); rg.gain.value = 0.05;
  rain.connect(hp).connect(lp).connect(rg).connect(audio.out); rain.start();
  // city hum
  const hum = ac.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 55;
  const hl = ac.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 160;
  const hg = ac.createGain(); hg.gain.value = 0.018;
  hum.connect(hl).connect(hg).connect(audio.out); hum.start();
  ambience = { rg, hg };
}

/** A shaped noise burst through a filter. */
function noiseBurst({ t0 = 0, dur = 0.1, gain = 0.5, type = 'lowpass', freq = 2000, q = 0.7, pan = 0, lp = 20000, attack = 0.002, sweepTo }) {
  if (!audio || muted || !NOISE) return;
  const ac = audio.ac, t = ac.currentTime + t0;
  const src = ac.createBufferSource(); src.buffer = NOISE;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(Math.min(freq, ac.sampleRate * 0.45), t); f.Q.value = q;
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = Math.min(lp, ac.sampleRate * 0.45);
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
  src.connect(f).connect(l).connect(g).connect(p).connect(audio.out);
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
}
/** A pitched blip with an optional slide. */
function blip({ t0 = 0, freq = 440, to, dur = 0.1, gain = 0.3, type = 'sine', pan = 0, lp = 20000 }) {
  if (!audio || muted) return;
  const ac = audio.ac, t = ac.currentTime + t0;
  const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = Math.min(lp, ac.sampleRate * 0.45);
  const g = ac.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
  o.connect(l).connect(g).connect(p).connect(audio.out); o.start(t); o.stop(t + dur + 0.02);
}

const GUN_SOUND = {
  kv9: { crack: 2600, body: 900, thump: 110, dur: 0.16, tail: 0.45, gain: 0.55 },
  vex: { crack: 3400, body: 1300, thump: 140, dur: 0.1, tail: 0.3, gain: 0.45 },
  p12: { crack: 3000, body: 1100, thump: 170, dur: 0.12, tail: 0.35, gain: 0.5 },
  dmr: { crack: 2000, body: 700, thump: 70, dur: 0.24, tail: 0.9, gain: 0.7 },
  kv9s: { crack: 5200, body: 1800, thump: 160, dur: 0.07, tail: 0.12, gain: 0.25 },
};
GUN_SOUND.vex2 = GUN_SOUND.vex;
/** A gunshot: crack, body, low thump and a city echo tail. s = {pan, gain, lp}. */
function sfxGun(type, s = { pan: 0, gain: 1, lp: 20000 }) {
  const k = GUN_SOUND[type]; const G = k.gain * s.gain;
  if (G < 0.004) return;
  noiseBurst({ dur: k.dur * 0.5, gain: G * 0.9, type: 'highpass', freq: k.crack, pan: s.pan, lp: s.lp });
  noiseBurst({ dur: k.dur, gain: G, type: 'bandpass', freq: k.body, q: 0.8, pan: s.pan, lp: s.lp });
  blip({ freq: k.thump * 1.6, to: k.thump * 0.5, dur: k.dur * 1.2, gain: G * 0.9, type: 'sine', pan: s.pan, lp: s.lp });
  noiseBurst({ t0: 0.03, dur: k.tail, gain: G * 0.18, type: 'lowpass', freq: 900, sweepTo: 200, attack: 0.03, pan: -s.pan * 0.5, lp: s.lp });
}
/** A footstep on wet asphalt; heavy for armoured or exo soldiers. */
function sfxStep(heavy, s) {
  const G = s.gain; if (G < 0.003) return;
  noiseBurst({ dur: heavy ? 0.11 : 0.08, gain: G * (heavy ? 0.9 : 0.7), type: 'lowpass', freq: heavy ? 520 : 800, pan: s.pan, lp: s.lp });
  noiseBurst({ t0: 0.01, dur: 0.06, gain: G * 0.35, type: 'bandpass', freq: 3800, q: 1.5, pan: s.pan, lp: s.lp }); // splash
  if (heavy) blip({ freq: 90, to: 50, dur: 0.08, gain: G * 0.5, pan: s.pan, lp: s.lp });
}
function sfxHit(kill, head) {
  blip({ freq: head ? 2400 : 1900, dur: 0.035, gain: 0.22, type: 'square' });
  if (kill) { blip({ t0: 0.04, freq: 880, dur: 0.12, gain: 0.18, type: 'triangle' }); blip({ t0: 0.09, freq: 1320, dur: 0.18, gain: 0.16, type: 'triangle' }); noiseBurst({ dur: 0.12, gain: 0.25, freq: 400 }); }
}
function sfxHurt() { noiseBurst({ dur: 0.12, gain: 0.5, freq: 300 }); blip({ freq: 120, to: 60, dur: 0.15, gain: 0.4 }); }
function sfxEmpty() { blip({ freq: 1800, dur: 0.02, gain: 0.25, type: 'square' }); noiseBurst({ dur: 0.03, gain: 0.2, type: 'highpass', freq: 3000 }); }
function sfxLowAmmo() { blip({ freq: 3200, dur: 0.025, gain: 0.09, type: 'square' }); }
function sfxReload(t) {
  noiseBurst({ dur: 0.05, gain: 0.35, type: 'bandpass', freq: 2200, q: 2 }); // mag out
  blip({ t0: t * 0.55, freq: 700, dur: 0.04, gain: 0.25, type: 'square' }); noiseBurst({ t0: t * 0.55, dur: 0.06, gain: 0.4, type: 'bandpass', freq: 1500, q: 2 }); // mag in
  noiseBurst({ t0: t * 0.85, dur: 0.07, gain: 0.45, type: 'bandpass', freq: 2600, q: 3 }); blip({ t0: t * 0.85, freq: 1100, dur: 0.03, gain: 0.2, type: 'square' }); // bolt
}
function sfxServo() { blip({ freq: 180, to: 620, dur: 0.35, gain: 0.07, type: 'sawtooth', lp: 1800 }); blip({ t0: 0.05, freq: 900, to: 1400, dur: 0.2, gain: 0.03, type: 'sine' }); }
function sfxSwap() { noiseBurst({ dur: 0.08, gain: 0.25, type: 'bandpass', freq: 1800, q: 2 }); blip({ t0: 0.1, freq: 900, dur: 0.03, gain: 0.15, type: 'square' }); }
function sfxExplosion(s) {
  noiseBurst({ dur: 1.2, gain: 1.1 * s.gain, type: 'lowpass', freq: 1600, sweepTo: 120, pan: s.pan, lp: s.lp });
  blip({ freq: 80, to: 28, dur: 0.8, gain: 0.9 * s.gain, pan: s.pan });
  noiseBurst({ t0: 0.05, dur: 1.6, gain: 0.25 * s.gain, type: 'lowpass', freq: 500, sweepTo: 100, attack: 0.1, pan: -s.pan });
}
function sfxBounce(s) { blip({ freq: 1400, dur: 0.05, gain: 0.2 * s.gain, type: 'triangle', pan: s.pan, lp: s.lp }); }
function sfxPin() { blip({ freq: 2200, dur: 0.04, gain: 0.15, type: 'square' }); blip({ t0: 0.06, freq: 1600, dur: 0.05, gain: 0.12, type: 'square' }); }
function sfxSting(win) {
  const n = win ? [523, 659, 784, 1046] : [392, 349, 311, 262];
  n.forEach((f, i) => blip({ t0: i * 0.14, freq: f, dur: 0.4, gain: 0.16, type: 'triangle' }));
}
function sfxMatchPoint() { [660, 880, 660, 880].forEach((f, i) => blip({ t0: i * 0.12, freq: f, dur: 0.1, gain: 0.14, type: 'square', lp: 3000 })); }
function sfxHeartbeat() { blip({ freq: 60, to: 40, dur: 0.12, gain: 0.35 }); blip({ t0: 0.18, freq: 55, to: 38, dur: 0.12, gain: 0.25 }); }
function sfxUI() { blip({ freq: 1200, dur: 0.04, gain: 0.12, type: 'square', lp: 4000 }); }

/** A radar sweep from a relay or drone your team owns: a rising ping. */
function sfxSweep() { blip({ freq: 900, to: 1800, dur: 0.35, gain: 0.08, type: 'sine' }); blip({ t0: 0.3, freq: 1800, dur: 0.25, gain: 0.05, type: 'sine' }); }
/** A relay captured (yours: bright; theirs: low). */
function sfxCapture(ours) { (ours ? [660, 880, 1320] : [440, 330, 220]).forEach((f, i) => blip({ t0: i * 0.1, freq: f, dur: 0.18, gain: 0.12, type: 'triangle' })); }
/** Gear salvaged: buckles and a servo click. */
function sfxSalvage() { noiseBurst({ dur: 0.08, gain: 0.3, type: 'bandpass', freq: 1500, q: 2 }); blip({ t0: 0.1, freq: 600, to: 1200, dur: 0.15, gain: 0.1, type: 'square', lp: 3000 }); }
/** A warning tone when an enemy sweep paints you. */
function sfxSwept() { blip({ freq: 520, dur: 0.12, gain: 0.08, type: 'square', lp: 2500 }); blip({ t0: 0.15, freq: 520, dur: 0.12, gain: 0.08, type: 'square', lp: 2500 }); }
