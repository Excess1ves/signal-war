// PROTOTYPE - NOT FOR PRODUCTION
// Ghost Signal: procedural textures, painted on canvases at load. Visual only: uses its own
// seeded random (vrand), never the gameplay rng().
'use strict';

let vseed = 1337;
/** Visual-only random in [0,1). Seeded so the city looks the same every load. */
function vrand() {
  vseed = (vseed + 0x6D2B79F5) | 0;
  let t = Math.imul(vseed ^ (vseed >>> 15), vseed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const vr = (a, b) => a + (b - a) * vrand();

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/** Wrap a canvas as a repeating texture. color: true for albedo/emissive (sRGB). */
function canvasTex(c, color = true, rep = [1, 1]) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function noiseFill(g, w, h, base, amt, count, sizeMin = 1, sizeMax = 3) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < count; i++) {
    const v = vr(-amt, amt) | 0, s = vr(sizeMin, sizeMax);
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v / 255})` : `rgba(0,0,0,${-v / 255})`;
    g.fillRect(vrand() * w, vrand() * h, s, s);
  }
}

const TEX = {};

/** Wet asphalt: albedo, roughness (puddles are smooth) and bump. */
function makeAsphalt() {
  const S = 1024;
  const a = makeCanvas(S, S), g = a.getContext('2d');
  noiseFill(g, S, S, '#1b1d22', 26, 60000, 1, 3);
  // aggregate speckle
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${vr(120, 180) | 0},${vr(120, 180) | 0},${vr(130, 190) | 0},${vr(0.05, 0.25)})`; g.fillRect(vrand() * S, vrand() * S, 1.5, 1.5); }
  // tar seams and cracks
  g.strokeStyle = 'rgba(5,5,8,0.7)'; g.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    g.beginPath(); let x = vrand() * S, y = vrand() * S; g.moveTo(x, y);
    for (let k = 0; k < 14; k++) { x += vr(-30, 30); y += vr(-30, 30); g.lineTo(x, y); }
    g.stroke();
  }
  // patch repairs
  for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(10,10,14,${vr(0.25, 0.45)})`; g.fillRect(vrand() * S, vrand() * S, vr(80, 220), vr(60, 180)); }
  // roughness: puddles dark (smooth)
  const r = makeCanvas(512, 512), rg = r.getContext('2d');
  noiseFill(rg, 512, 512, '#9a9a9a', 40, 12000, 1, 4);
  for (let i = 0; i < 22; i++) {
    const x = vrand() * 512, y = vrand() * 512, rad = vr(20, 80);
    const grd = rg.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(8,8,8,0.95)'); grd.addColorStop(0.7, 'rgba(20,20,20,0.7)'); grd.addColorStop(1, 'rgba(20,20,20,0)');
    rg.fillStyle = grd; rg.beginPath(); rg.ellipse(x, y, rad, rad * vr(0.4, 0.9), vrand() * 3, 0, 7); rg.fill();
  }
  const b = makeCanvas(512, 512), bg = b.getContext('2d');
  noiseFill(bg, 512, 512, '#808080', 70, 30000, 1, 2);
  TEX.asphalt = canvasTex(a); TEX.asphaltRough = canvasTex(r, false); TEX.asphaltBump = canvasTex(b, false);
}

/** Concrete with panel seams and streaks. */
function makeConcrete() {
  const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
  noiseFill(g, S, S, '#5d5f63', 22, 30000, 1, 3);
  for (let i = 0; i < 60; i++) { // rain streaks
    const x = vrand() * S; const grd = g.createLinearGradient(x, 0, x, S);
    grd.addColorStop(0, 'rgba(20,20,25,0.35)'); grd.addColorStop(1, 'rgba(20,20,25,0)');
    g.fillStyle = grd; g.fillRect(x, vr(0, 200), vr(2, 6), vr(100, 400));
  }
  g.strokeStyle = 'rgba(15,15,18,0.8)'; g.lineWidth = 3;
  g.strokeRect(1, 1, S - 2, S - 2); g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.stroke();
  for (const [x, y] of [[30, 30], [S - 30, 30], [30, S - 30], [S - 30, S - 30], [30, S / 2 - 30], [S - 30, S / 2 + 30]]) {
    g.fillStyle = '#2b2c30'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
  }
  TEX.concrete = canvasTex(c);
  const b = makeCanvas(256, 256), bg = b.getContext('2d'); noiseFill(bg, 256, 256, '#808080', 50, 9000, 1, 3);
  bg.strokeStyle = '#303030'; bg.lineWidth = 3; bg.strokeRect(1, 1, 254, 254); bg.beginPath(); bg.moveTo(0, 128); bg.lineTo(256, 128); bg.stroke();
  TEX.concreteBump = canvasTex(b, false);
}

/** Building facade: storeys of windows, some lit. Returns {map, emissive, bump}. */
function makeFacade(style) {
  const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
  const e = makeCanvas(S, S), eg = e.getContext('2d');
  const wall = ['#3a3d45', '#4a4440', '#2f3540', '#46484c'][style % 4];
  noiseFill(g, S, S, wall, 18, 20000, 1, 3);
  eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);
  const cols = 4, rows = 4, cw = S / cols, rh = S / rows;
  for (let r = 0; r < rows; r++) {
    // floor slab band
    g.fillStyle = 'rgba(15,15,20,0.55)'; g.fillRect(0, r * rh + rh - 14, S, 14);
    g.fillStyle = 'rgba(200,200,210,0.08)'; g.fillRect(0, r * rh + rh - 14, S, 2);
    for (let k = 0; k < cols; k++) {
      const x = k * cw + 16, y = r * rh + 18, w = cw - 32, h = rh - 46;
      g.fillStyle = '#0b0e14'; g.fillRect(x - 4, y - 4, w + 8, h + 8); // frame
      const lit = vrand() < 0.38;
      const glass = g.createLinearGradient(x, y, x + w, y + h);
      glass.addColorStop(0, '#1a2233'); glass.addColorStop(1, '#0a0d14');
      g.fillStyle = glass; g.fillRect(x, y, w, h);
      if (lit) {
        const warm = vrand() < 0.6;
        const col = warm ? `rgb(${vr(200, 255) | 0},${vr(140, 190) | 0},${vr(70, 110) | 0})` : `rgb(${vr(90, 140) | 0},${vr(170, 220) | 0},${vr(220, 255) | 0})`;
        const lv = vr(0.35, 0.9);
        eg.globalAlpha = lv; eg.fillStyle = col; eg.fillRect(x, y, w, h);
        // blinds
        eg.globalAlpha = 1; eg.fillStyle = 'rgba(0,0,0,0.5)';
        const bl = vr(0, h * 0.6); eg.fillRect(x, y, w, bl);
        for (let s = y + bl; s < y + h; s += 7) eg.fillRect(x, s, w, 2);
        // silhouette of something in the room
        if (vrand() < 0.3) { eg.fillStyle = 'rgba(0,0,0,0.7)'; eg.fillRect(x + vr(5, w - 30), y + h - 40, vr(14, 30), 40); }
        g.fillStyle = col; g.globalAlpha = 0.5; g.fillRect(x, y, w, h); g.globalAlpha = 1;
      }
      // mullion
      g.fillStyle = '#0b0e14'; g.fillRect(x + w / 2 - 2, y, 4, h);
      // AC unit under some windows
      if (vrand() < 0.18) {
        g.fillStyle = '#7d8088'; g.fillRect(x + w * 0.2, y + h + 4, 40, 22);
        g.fillStyle = '#3a3c40'; for (let s = 0; s < 5; s++) g.fillRect(x + w * 0.2 + 4, y + h + 7 + s * 4, 32, 2);
      }
    }
  }
  const b = makeCanvas(256, 256), bg = b.getContext('2d');
  bg.drawImage(c, 0, 0, 256, 256); const id = bg.getImageData(0, 0, 256, 256);
  for (let i = 0; i < id.data.length; i += 4) { const v = (id.data[i] + id.data[i + 1] + id.data[i + 2]) / 3; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; }
  bg.putImageData(id, 0, 0);
  return { map: canvasTex(c), emissive: canvasTex(e), bump: canvasTex(b, false) };
}

/** Corrugated steel (containers, shutters). */
function makeCorrugated(base, label) {
  const S = 512, c = makeCanvas(S, S), g = c.getContext('2d');
  noiseFill(g, S, S, base, 18, 14000, 1, 3);
  for (let x = 0; x < S; x += 16) {
    const grd = g.createLinearGradient(x, 0, x + 16, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0.35)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.12)'); grd.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = grd; g.fillRect(x, 0, 16, S);
  }
  for (let i = 0; i < 40; i++) { // rust
    g.fillStyle = `rgba(${vr(90, 140) | 0},${vr(40, 60) | 0},20,${vr(0.15, 0.45)})`;
    g.beginPath(); g.ellipse(vrand() * S, vrand() * S, vr(4, 30), vr(10, 60), 0, 0, 7); g.fill();
  }
  if (label) {
    g.font = 'bold 64px sans-serif'; g.fillStyle = 'rgba(235,235,235,0.75)'; g.textAlign = 'center';
    g.fillText(label, S / 2, S * 0.3); g.font = '24px monospace'; g.fillText('MAX GR 30480 KG  TARE 3750', S / 2, S * 0.3 + 40);
  }
  const b = makeCanvas(128, 128), bg = b.getContext('2d');
  for (let x = 0; x < 128; x += 4) { bg.fillStyle = x % 8 ? '#404040' : '#c0c0c0'; bg.fillRect(x, 0, 4, 128); }
  return { map: canvasTex(c), bump: canvasTex(b, false) };
}

/** Urban digital camo cloth. */
function makeCamo(colors) {
  const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
  g.fillStyle = colors[0]; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = colors[1 + ((vrand() * (colors.length - 1)) | 0)];
    const x = ((vrand() * S) / 4 | 0) * 4, y = ((vrand() * S) / 4 | 0) * 4;
    g.fillRect(x, y, 4 * (1 + (vrand() * 4 | 0)), 4 * (1 + (vrand() * 3 | 0)));
  }
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${vr(0, 0.15)})`; g.fillRect(vrand() * S, vrand() * S, 1, 1); }
  // weave
  g.globalAlpha = 0.08; g.fillStyle = '#000';
  for (let y = 0; y < S; y += 2) g.fillRect(0, y, S, 1);
  g.globalAlpha = 1;
  return canvasTex(c, true, [2, 2]);
}

/** Small polymer / plate texture with scuffs. */
function makeScuffed(base) {
  const S = 256, c = makeCanvas(S, S), g = c.getContext('2d');
  noiseFill(g, S, S, base, 14, 6000, 1, 2);
  g.strokeStyle = 'rgba(200,200,210,0.12)';
  for (let i = 0; i < 40; i++) { g.beginPath(); const x = vrand() * S, y = vrand() * S; g.moveTo(x, y); g.lineTo(x + vr(-20, 20), y + vr(-6, 6)); g.stroke(); }
  return canvasTex(c);
}

/** A neon sign: glowing text with tube outline, for an emissive plane. */
function makeNeonSign(textStr, color, sub) {
  const w = 512, h = 160, c = makeCanvas(w, h), g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w, h);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${sub ? 76 : 92}px "Arial Black", Impact, sans-serif`;
  for (const [blur, alpha] of [[30, 0.9], [14, 1], [4, 1]]) {
    g.shadowColor = color; g.shadowBlur = blur; g.strokeStyle = color; g.lineWidth = 7; g.globalAlpha = alpha;
    g.strokeText(textStr, w / 2, sub ? h * 0.42 : h / 2);
  }
  g.shadowBlur = 0; g.globalAlpha = 1; g.strokeStyle = '#ffffff'; g.lineWidth = 2;
  g.strokeText(textStr, w / 2, sub ? h * 0.42 : h / 2);
  if (sub) {
    g.font = 'bold 30px sans-serif'; g.shadowColor = color; g.shadowBlur = 10; g.fillStyle = '#fff';
    g.fillText(sub, w / 2, h * 0.82);
  }
  const t = canvasTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

/** Storefront: lit shop window or rolled-down shutter with graffiti. */
function makeStorefront(kind) {
  const w = 512, h = 256, c = makeCanvas(w, h), g = c.getContext('2d');
  const e = makeCanvas(w, h), eg = e.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, w, h);
  if (kind === 'shutter') {
    noiseFill(g, w, h, '#5a5c60', 18, 8000);
    for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y + 3, w, 1); }
    // graffiti tags
    const cols = ['#ff3fb4', '#29e3ff', '#ffd23f', '#7cff5a'];
    for (let i = 0; i < 3; i++) {
      g.save(); g.translate(vr(60, w - 60), vr(70, h - 50)); g.rotate(vr(-0.2, 0.2));
      g.font = `bold ${vr(40, 70) | 0}px Impact, sans-serif`; g.lineWidth = 6; g.strokeStyle = '#111';
      const tag = ['KRZ', 'GH0ST', 'NOVA', 'R3X', 'ZONE9', 'VOID'][(vrand() * 6) | 0];
      g.strokeText(tag, 0, 0); g.fillStyle = cols[(vrand() * 4) | 0]; g.fillText(tag, 0, 0); g.restore();
    }
  } else {
    g.fillStyle = '#121620'; g.fillRect(0, 0, w, h);
    const col = kind === 'warm' ? '#ffb46a' : '#7fe8ff';
    eg.fillStyle = col; eg.globalAlpha = 0.55; eg.fillRect(12, 20, w - 24, h - 40); eg.globalAlpha = 1;
    // shelves and goods in silhouette
    for (let s = 0; s < 3; s++) {
      const y = 60 + s * 60; eg.fillStyle = 'rgba(0,0,0,0.75)'; eg.fillRect(12, y, w - 24, 6);
      for (let x = 20; x < w - 30; x += vr(14, 30)) { eg.fillStyle = `rgba(${vr(0, 60) | 0},${vr(0, 60) | 0},${vr(0, 60) | 0},0.8)`; eg.fillRect(x, y - vr(14, 40), vr(8, 18), 40); }
    }
    g.drawImage(e, 0, 0); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, w, h);
    // window frames
    g.fillStyle = '#05070a'; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 20, w, 20); g.fillRect(w / 2 - 4, 0, 8, h);
    eg.fillStyle = '#000'; eg.fillRect(w / 2 - 4, 0, 8, h);
  }
  return { map: canvasTex(c), emissive: canvasTex(e) };
}

/** Holographic billboard ad. */
function makeHoloAd(title, sub, colA, colB) {
  const w = 512, h = 256, c = makeCanvas(w, h), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, colA); grd.addColorStop(1, colB);
  g.globalAlpha = 0.35; g.fillStyle = grd; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  g.strokeStyle = colA; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.font = 'bold 84px "Arial Black", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = colA; g.shadowBlur = 20;
  g.fillText(title, w / 2, h * 0.48); g.font = '28px sans-serif'; g.shadowBlur = 8; g.fillText(sub, w / 2, h * 0.78);
  g.shadowBlur = 0;
  for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y, w, 1); }
  const t = canvasTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

/** Soft round glow sprite (used for lamps, flashes and reflections). */
function makeGlow() {
  const S = 128, c = makeCanvas(S, S), g = c.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  TEX.glow = canvasTex(c); TEX.glow.wrapS = TEX.glow.wrapT = THREE.ClampToEdgeWrapping;
  // a vertical streak, for neon light smeared across wet ground
  const s = makeCanvas(64, 256), sg = s.getContext('2d');
  const lg = sg.createLinearGradient(0, 0, 64, 0);
  lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
  sg.fillStyle = lg; sg.fillRect(0, 0, 64, 256);
  const fade = sg.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(0.15, 'rgba(0,0,0,0.0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  sg.globalCompositeOperation = 'destination-out'; sg.fillStyle = fade; sg.fillRect(0, 0, 64, 256);
  TEX.streak = canvasTex(s); TEX.streak.wrapS = TEX.streak.wrapT = THREE.ClampToEdgeWrapping;
  // muzzle flash star
  const m = makeCanvas(128, 128), mg = m.getContext('2d');
  mg.translate(64, 64);
  for (let i = 0; i < 6; i++) {
    mg.rotate(Math.PI / 3 + vr(-0.2, 0.2));
    const fl = mg.createLinearGradient(0, 0, 60, 0); fl.addColorStop(0, 'rgba(255,240,200,1)'); fl.addColorStop(1, 'rgba(255,140,40,0)');
    mg.fillStyle = fl; mg.beginPath(); mg.moveTo(0, -7); mg.lineTo(vr(40, 62), 0); mg.lineTo(0, 7); mg.fill();
  }
  const core = mg.createRadialGradient(0, 0, 0, 0, 0, 26); core.addColorStop(0, 'rgba(255,255,240,1)'); core.addColorStop(1, 'rgba(255,170,60,0)');
  mg.fillStyle = core; mg.beginPath(); mg.arc(0, 0, 26, 0, 7); mg.fill();
  TEX.flash = canvasTex(m); TEX.flash.wrapS = TEX.flash.wrapT = THREE.ClampToEdgeWrapping;
  // bullet hole decal
  const d = makeCanvas(64, 64), dg = d.getContext('2d');
  const dgr = dg.createRadialGradient(32, 32, 0, 32, 32, 30);
  dgr.addColorStop(0, 'rgba(0,0,0,1)'); dgr.addColorStop(0.25, 'rgba(20,18,16,0.9)'); dgr.addColorStop(0.6, 'rgba(40,36,30,0.35)'); dgr.addColorStop(1, 'rgba(0,0,0,0)');
  dg.fillStyle = dgr; dg.fillRect(0, 0, 64, 64);
  TEX.hole = canvasTex(d); TEX.hole.wrapS = TEX.hole.wrapT = THREE.ClampToEdgeWrapping;
}

/** Night sky dome: city glow at the horizon under low clouds. */
function makeSky() {
  const w = 1024, h = 512, c = makeCanvas(w, h), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#02030a'); grd.addColorStop(0.35, '#0a0c1e'); grd.addColorStop(0.47, '#2a1638'); grd.addColorStop(0.5, '#3a1a3a'); grd.addColorStop(1, '#05060c');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { // cloud blobs lit from below
    const x = vrand() * w, y = vr(h * 0.15, h * 0.47), r = vr(30, 120);
    const cg = g.createRadialGradient(x, y, 0, x, y, r);
    const pink = vrand() < 0.5;
    cg.addColorStop(0, pink ? 'rgba(90,40,90,0.18)' : 'rgba(40,50,90,0.16)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = cg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Distant skyline windows: tall dark towers dotted with lights. */
function makeTowerTex() {
  const w = 256, h = 512, c = makeCanvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#07080d'; g.fillRect(0, 0, w, h);
  for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) {
    if (vrand() < 0.22) { g.fillStyle = vrand() < 0.7 ? `rgba(255,${vr(160, 210) | 0},120,${vr(0.4, 1)})` : `rgba(120,210,255,${vr(0.4, 1)})`; g.fillRect(x, y, 4, 4); }
  }
  return canvasTex(c);
}

/** Build every shared texture once. */
function buildTextures() {
  makeAsphalt(); makeConcrete(); makeGlow();
  TEX.facades = [0, 1, 2, 3].map(makeFacade);
  TEX.containers = [
    makeCorrugated('#7a2a22', 'HELIX'), makeCorrugated('#1f4d6b', 'ORBITA'),
    makeCorrugated('#c27a1c', 'KAITO LN'), makeCorrugated('#3b5a35', 'MERIDIAN'), makeCorrugated('#5d5f66', ''),
  ];
  TEX.shutter = makeStorefront('shutter'); TEX.shopWarm = makeStorefront('warm'); TEX.shopCool = makeStorefront('cool');
  TEX.camo = [
    makeCamo(['#4a4f57', '#2c3036', '#6b7078', '#1c1f24']),
    makeCamo(['#3c3a34', '#262520', '#5d5a50', '#14130f']),
    makeCamo(['#2b3340', '#1a2029', '#46556b', '#0f1218']),
    makeCamo(['#45403f', '#2a2524', '#6e5e58', '#171313']),
  ];
  TEX.polymer = makeScuffed('#24272c'); TEX.tan = makeScuffed('#6e6250'); TEX.metal = makeScuffed('#55595f');
  TEX.sky = makeSky(); TEX.tower = makeTowerTex();
}
