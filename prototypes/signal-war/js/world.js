// PROTOTYPE - NOT FOR PRODUCTION
// Signal War: the map. "Kaito Crossing", a mirrored three-lane night-city district:
// Neon Street (north lane), Overpass Plaza (mid lane), the Container Yard (south lane),
// building blocks between them cut by alleys, and open courtyards at both ends.
'use strict';

const WORLD = { boxes: [], nav: null, rects: [], anim: [], lights: [], steam: [] };

// ---- Collision ------------------------------------------------------------------------------
/** Add an axis-aligned solid box: centre x,z; size w (x), d (z); from y0 to y0+h. */
function addSolid(cx, cz, w, d, h, y0 = 0, minimap = true) {
  const b = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0, y1: y0 + h };
  WORLD.boxes.push(b);
  if (minimap && y0 < 1.5 && h > 0.7) WORLD.rects.push(b);
  return b;
}
/** Solid for a rectangle rotated by ry about Y: stored as its bounding box. */
function addSolidRot(cx, cz, w, d, h, ry, y0 = 0) {
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
  return addSolid(cx, cz, w * c + d * s, w * s + d * c, h, y0);
}

/** The floor height under a circle at feet height feetY (boxes you can step or land on). */
function groundHeightAt(x, z, r, feetY) {
  let g = 0;
  for (const b of WORLD.boxes) {
    if (b.y1 > feetY + 0.42 || b.y1 <= g) continue;
    if (x + r * 0.6 < b.x0 || x - r * 0.6 > b.x1 || z + r * 0.6 < b.z0 || z - r * 0.6 > b.z1) continue;
    g = b.y1;
  }
  return g;
}

/** Push a standing circle (feet p.y, height h, radius r) out of every box it overlaps. */
function collideCircle(p, r, h) {
  for (let iter = 0; iter < 2; iter++) {
    for (const b of WORLD.boxes) {
      if (b.y1 <= p.y + 0.42 || b.y0 >= p.y + h) continue;
      const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1));
      let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 < 1e-8) { // centre inside: push out the shortest way
        const opts = [[b.x0 - r - p.x, 0], [b.x1 + r - p.x, 0], [0, b.z0 - r - p.z], [0, b.z1 + r - p.z]];
        opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
        p.x += opts[0][0]; p.z += opts[0][1];
      } else {
        const d = Math.sqrt(d2), push = (r - d) / d; p.x += dx * push; p.z += dz * push;
      }
    }
  }
}

const _hit = { t: 0, nx: 0, ny: 0, nz: 0 };
/** Ray against boxes and the ground. Returns the hit record (t = Infinity for none, up to maxT). */
function rayCast(ox, oy, oz, dx, dy, dz, maxT) {
  let best = maxT, nx = 0, ny = 0, nz = 0;
  if (Math.abs(dx) < 1e-9) dx = 1e-9; if (Math.abs(dy) < 1e-9) dy = 1e-9; if (Math.abs(dz) < 1e-9) dz = 1e-9;
  if (dy < -1e-6) { const t = -oy / dy; if (t > 0 && t < best) { best = t; nx = 0; ny = 1; nz = 0; } }
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
  for (const b of WORLD.boxes) {
    let t0x = (b.x0 - ox) * ix, t1x = (b.x1 - ox) * ix; let ax = -1;
    if (t0x > t1x) { const s = t0x; t0x = t1x; t1x = s; ax = 1; }
    let t0y = (b.y0 - oy) * iy, t1y = (b.y1 - oy) * iy; let ay = -1;
    if (t0y > t1y) { const s = t0y; t0y = t1y; t1y = s; ay = 1; }
    let t0z = (b.z0 - oz) * iz, t1z = (b.z1 - oz) * iz; let az = -1;
    if (t0z > t1z) { const s = t0z; t0z = t1z; t1z = s; az = 1; }
    const tn = Math.max(t0x, t0y, t0z), tf = Math.min(t1x, t1y, t1z);
    if (tn > tf || tf < 0 || tn >= best) continue;
    if (tn < 0) continue; // started inside
    best = tn;
    if (tn === t0x) { nx = ax; ny = 0; nz = 0; } else if (tn === t0y) { nx = 0; ny = ay; nz = 0; } else { nx = 0; ny = 0; nz = az; }
  }
  _hit.t = best < maxT ? best : Infinity; _hit.nx = nx; _hit.ny = ny; _hit.nz = nz;
  return _hit;
}
/** True when nothing solid lies between two points. */
function lineClear(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
  if (L < 1e-4) return true;
  return rayCast(a.x, a.y, a.z, dx / L, dy / L, dz / L, L).t === Infinity;
}

// ---- Navigation: a grid of walkable points, A* between them ----------------------------------
function buildNav() {
  const STEP = 3, nodes = [], idx = new Map();
  const free = (x, z, r) => {
    for (const b of WORLD.boxes) if (b.y0 < 1.6 && b.y1 > 0.45 && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return false;
    return true;
  };
  for (let x = -54; x <= 54; x += STEP) for (let z = -34.5; z <= 34.5; z += STEP) {
    if (!free(x, z, 0.8)) continue;
    idx.set(`${x},${z}`, nodes.length); nodes.push({ x, z, n: [] });
  }
  const segFree = (a, b) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 0.5);
    for (let i = 1; i < n; i++) { const t = i / n; if (!free(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.6)) return false; }
    return true;
  };
  for (const a of nodes) for (const [ox, oz] of [[STEP, 0], [0, STEP], [STEP, STEP], [STEP, -STEP]]) {
    const j = idx.get(`${a.x + ox},${a.z + oz}`); if (j === undefined) continue;
    const b = nodes[j]; if (!segFree(a, b)) continue;
    const ia = nodes.indexOf(a); a.n.push(j); b.n.push(ia);
  }
  WORLD.nav = { nodes, free };
}
/** Nearest node index to a point. */
function navNearest(x, z) {
  let best = 0, bd = Infinity; const N = WORLD.nav.nodes;
  for (let i = 0; i < N.length; i++) { const d = (N[i].x - x) ** 2 + (N[i].z - z) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
/** A* from a position to a node; returns an array of {x,z} waypoints. */
function navPath(x, z, goal) {
  const N = WORLD.nav.nodes, start = navNearest(x, z);
  const g = new Map([[start, 0]]), from = new Map(), open = [start], closed = new Set();
  const h = (i) => Math.hypot(N[i].x - N[goal].x, N[i].z - N[goal].z);
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (g.get(open[i]) + h(open[i]) < g.get(open[bi]) + h(open[bi])) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) break;
    closed.add(cur);
    for (const nb of N[cur].n) {
      if (closed.has(nb)) continue;
      const ng = g.get(cur) + Math.hypot(N[cur].x - N[nb].x, N[cur].z - N[nb].z);
      if (!g.has(nb) || ng < g.get(nb)) { g.set(nb, ng); from.set(nb, cur); if (!open.includes(nb)) open.push(nb); }
    }
    if (closed.size > 900) break;
  }
  const path = []; let c = goal;
  if (!from.has(goal) && goal !== start) return [{ x: N[goal].x, z: N[goal].z }];
  while (c !== undefined && c !== start) { path.unshift({ x: N[c].x, z: N[c].z }); c = from.get(c); }
  return path;
}

// ---- Geometry merging (static props drawn in few calls) ---------------------------------------
function mergeGeometries(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), index = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, vo * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, vo * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, vo * 2);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) index[io + i] = a[i] + vo; io += a.length; }
    else { for (let i = 0; i < c; i++) index[io + i] = vo + i; io += c; }
    vo += c;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingSphere();
  return out;
}
/** Replace every single-material mesh under root with one merged mesh per material. */
function mergeStatic(root, scene) {
  root.updateMatrixWorld(true);
  const groups = new Map(), keep = [];
  root.traverse((o) => {
    if (o.isSprite || o.isLine) { keep.push(o); return; }
    if (!o.isMesh) return;
    if (Array.isArray(o.material) || o.userData.keep) { keep.push(o); return; }
    const key = o.material.uuid + (o.castShadow ? 's' : '');
    if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, geos: [] });
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); groups.get(key).geos.push(g);
  });
  for (const { mat, cast, geos } of groups.values()) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = cast; m.receiveShadow = !mat.transparent;
    if (mat.transparent) m.renderOrder = 2;
    scene.add(m);
  }
  for (const o of keep) { o.updateMatrixWorld(true); const m = o.clone(); m.matrix.copy(o.matrixWorld); m.matrix.decompose(m.position, m.quaternion, m.scale); scene.add(m); }
}

// ---- Build ------------------------------------------------------------------------------------
/** UV-scale a box so its texture tiles at tile metres (x) by tileH metres (y). */
function boxGeoTiled(w, h, d, tile, tileH) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tileH);
  }
  return g;
}

// A light shaft: a soft cone of light through the rain under each street lamp.
const SHAFT_GEO = new THREE.ConeGeometry(3.0, 6.6, 24, 1, true);
const SHAFT_MAT = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { color: { value: new THREE.Color(1.0, 0.62, 0.3) }, strength: { value: 0.16 } },
  vertexShader: 'varying float h; varying vec3 n; varying vec3 v; void main(){ h = position.y / 6.6 + 0.5; vec4 w = modelViewMatrix * vec4(position,1.0); n = normalize(normalMatrix * normal); v = normalize(-w.xyz); gl_Position = projectionMatrix * w; }',
  fragmentShader: 'uniform vec3 color; uniform float strength; varying float h; varying vec3 n; varying vec3 v; void main(){ float f = pow(abs(dot(n, v)), 2.0); float a = strength * f * (0.25 + 0.75 * h) * smoothstep(0.0, 0.25, h); gl_FragColor = vec4(color * a, a); }',
});
function buildWorld(scene, cheap) {
  WORLD.shadowLamps = 0;
  const S = new THREE.Group(); // static, merged at the end
  const A = new THREE.Group(); scene.add(A); // animated
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const glowAdd = (color, op = 1) => new THREE.MeshBasicMaterial({ map: TEX.glow, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const M = {
    ground: std({ map: TEX.asphalt, roughnessMap: TEX.asphaltRough, bumpMap: TEX.asphaltBump, bumpScale: 0.6, roughness: tune.ground_roughness, metalness: 0.2, envMapIntensity: tune.ground_reflect }),
    sidewalk: std({ map: TEX.concrete, bumpMap: TEX.concreteBump, bumpScale: 0.5, color: 0x8a8c92, roughness: 0.55, metalness: 0.05 }),
    concrete: std({ map: TEX.concrete, bumpMap: TEX.concreteBump, bumpScale: 0.8, color: 0x9a9ca4, roughness: 0.75 }),
    roof: std({ color: 0x1b1d22, roughness: 0.9 }),
    steel: std({ color: 0x4a4f58, roughness: 0.45, metalness: 0.75 }),
    darkSteel: std({ color: 0x23262c, roughness: 0.5, metalness: 0.7 }),
    rubber: std({ color: 0x0e0f12, roughness: 0.9 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a1018, roughness: 0.04, metalness: 0.4, clearcoat: 1, envMapIntensity: 2 }),
    glassClear: new THREE.MeshStandardMaterial({ color: 0x8fb4d0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.18 }),
    hazard: std({ color: 0xd8a619, roughness: 0.6 }),
    plant: std({ color: 0x1e3324, roughness: 0.85 }),
    lampHead: std({ color: 0x1a1a1d, roughness: 0.5, metalness: 0.6 }),
    bulbOrange: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8), toneMapped: false }),
    stripCyan: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 3.2, 4), toneMapped: false }),
    stripRed: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.3, 0.3), toneMapped: false }),
    stripMagenta: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.6, 2.6), toneMapped: false }),
    stripWhite: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3.3), toneMapped: false }),
    cable: new THREE.LineBasicMaterial({ color: 0x050608 }),
  };
  const carPaints = [0x1a1d24, 0x6b6f78, 0x8a1d2a, 0x10304a, 0xd8d8dc, 0x2a2a2e].map((c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.1 }));
  const containerMats = TEX.containers.map((t) => std({ map: t.map, bumpMap: t.bump, bumpScale: 1.2, roughness: 0.6, metalness: 0.45 }));

  // ground and skyline
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 200), M.ground);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  M.ground.map.repeat.set(24, 20); M.ground.roughnessMap.repeat.set(30, 25); M.ground.bumpMap.repeat.set(48, 40);
  ground.userData.keep = true; S.add(ground);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.MeshBasicMaterial({ map: TEX.sky, side: THREE.BackSide, fog: false }));
  scene.add(sky);
  const towerMat = new THREE.MeshBasicMaterial({ map: TEX.tower, color: 0x9a9ab0, fog: false });
  const towerDark = new THREE.MeshBasicMaterial({ color: 0x07080d, fog: false });
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2 + vr(-0.03, 0.03), r = vr(120, 220), w = vr(14, 30), h = vr(40, 160);
    const geo = new THREE.BoxGeometry(w, h, w);
    const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 16, uv.getY(k) * h / 32);
    const t = new THREE.Mesh(geo, [towerMat, towerMat, towerDark, towerDark, towerMat, towerMat]);
    t.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); t.rotation.y = vr(0, 3); scene.add(t);
    if (vrand() < 0.5) { // aircraft warning light
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.8, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.3), fog: false, toneMapped: false }));
      l.position.set(t.position.x, h + 1, t.position.z); scene.add(l); WORLD.anim.push({ kind: 'blink', obj: l, phase: vrand() * 6 });
    }
  }
  // far holo ads on the skyline
  const farAds = [['HALCYON', 'live forever, legally', '#29e6ff', '#7a2bff'], ['ORBITA', 'tickets to low orbit', '#ff2fb0', '#ff8a2b'], ['KAITO', 'cold noodles / hot data', '#ffd23f', '#ff2f4f']];
  farAds.forEach(([t, s, a, b], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(48, 24), new THREE.MeshBasicMaterial({ map: makeHoloAd(t, s, a, b), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) }));
    const ang = [-0.5, 2.4, 4.0][i]; m.position.set(Math.cos(ang) * 115, 70 + i * 10, Math.sin(ang) * 115); m.lookAt(0, 30, 0); scene.add(m);
    WORLD.anim.push({ kind: 'holo', obj: m, phase: i });
  });

  // ---- buildings ----
  const facadeMats = TEX.facades.map((f) => std({ map: f.map, emissiveMap: f.emissive, emissive: 0xffffff, emissiveIntensity: 1.3, bumpMap: f.bump, bumpScale: 0.6, roughness: 0.7, metalness: 0.1 }));
  let fi = 0;
  function building(cx, cz, w, d, h) {
    const fm = facadeMats[fi++ % facadeMats.length];
    const mesh = new THREE.Mesh(boxGeoTiled(w, h, d, 12, 14), [fm, fm, M.roof, M.roof, fm, fm]);
    mesh.position.set(cx, h / 2, cz); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.keep = true; S.add(mesh);
    addSolid(cx, cz, w, d, h);
    // roof clutter: parapet, water tank, antenna
    B(S, w, 0.6, 0.3, M.concrete, cx, h + 0.3, cz - d / 2 + 0.15); B(S, w, 0.6, 0.3, M.concrete, cx, h + 0.3, cz + d / 2 - 0.15);
    if (w > 8) { C(S, 1.2, 2, M.darkSteel, cx + w * 0.25, h + 1, cz, 'y', 12); B(S, 2, 1.2, 1.5, M.steel, cx - w * 0.2, h + 0.6, cz); }
    return mesh;
  }
  // a ground-floor strip: shop windows, shutters, signs, awnings, along one face
  const signs = [['KAIRO RAMEN', '#ff3fb4'], ['NOVA 24', '#29e6ff'], ['PHARMA+', '#7cff5a'], ['VOLT BAR', '#ffb02f'], ['HOTEL ORBIT', '#a35bff'], ['SYNTH', '#29e6ff'], ['LUMEN', '#ff3fb4'], ['ARCADE 9', '#ffd23f'], ['NOODLE', '#ff6a2f'], ['CYBERDOC', '#29e6ff']];
  let si = 0;
  const signTex = signs.map(([t, c]) => [makeNeonSign(t, c), c]);
  const shopMats = [TEX.shutter, TEX.shopWarm, TEX.shopCool].map((t) => std({ map: t.map, emissiveMap: t.emissive || null, emissive: t.emissive ? 0xffffff : 0x000000, emissiveIntensity: 1.6, roughness: 0.4, metalness: 0.2 }));
  function frontage(x0, x1, zFace, dir, lights) { // dir: +1 face looks toward +z
    const z = zFace + dir * 0.03;
    for (let x = x0 + 1; x + 6 <= x1 - 0.5; x += 7) {
      const kind = vrand() < 0.45 ? 0 : (vrand() < 0.5 ? 1 : 2);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.6), shopMats[kind]);
      p.position.set(x + 3, 1.8, z); p.rotation.y = dir > 0 ? 0 : Math.PI; S.add(p);
      B(S, 6.4, 0.25, 0.3, M.darkSteel, x + 3, 3.75, zFace + dir * 0.15); // header beam
      if (kind !== 0 && vrand() < 0.7) { // awning with a light strip
        B(S, 6.2, 0.08, 1.4, M.darkSteel, x + 3, 3.95, zFace + dir * 0.75, dir * 0.15, 0, 0);
        B(S, 6.2, 0.04, 0.05, vrand() < 0.5 ? M.stripCyan : M.stripMagenta, x + 3, 3.88, zFace + dir * 1.45);
      }
      if (vrand() < 0.55) { // neon sign above
        const [tex, col] = signTex[si++ % signTex.length];
        const sm = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.62), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(2.2, 2.2, 2.2), blending: THREE.AdditiveBlending }));
        sm.position.set(x + 3, 5.1, zFace + dir * 0.12); sm.rotation.y = dir > 0 ? 0 : Math.PI; S.add(sm);
        // its light smeared on the wet ground
        const st = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 9), new THREE.MeshBasicMaterial({ map: TEX.streak, color: new THREE.Color(col).multiplyScalar(0.9), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        st.rotation.x = -Math.PI / 2; st.rotation.z = dir > 0 ? 0 : Math.PI; st.position.set(x + 3, 0.02, zFace + dir * 4.6); S.add(st);
        if (lights.n > 0) { lights.n--; const pl = new THREE.PointLight(new THREE.Color(col), 26, 20, 2); pl.position.set(x + 3, 4.6, zFace + dir * 1.6); scene.add(pl); WORLD.lights.push(pl); }
      }
      if (vrand() < 0.3) { // vertical blade sign
        const [tex] = signTex[si++ % signTex.length];
        const bm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, color: new THREE.Color(2, 2, 2), blending: THREE.AdditiveBlending }));
        bm.position.set(x + 0.2, 7.5, zFace + dir * 0.7); bm.rotation.set(0, Math.PI / 2, Math.PI / 2); S.add(bm);
        B(S, 0.1, 3.4, 0.08, M.darkSteel, x + 0.2, 7.5, zFace + dir * 0.7);
      }
      // AC units and pipes on the wall
      if (vrand() < 0.5) { B(S, 1, 0.7, 0.6, M.steel, x + vr(1, 5), vr(6, 9), zFace + dir * 0.3); }
      if (vrand() < 0.4) C(S, 0.09, 8, M.darkSteel, x + 6.4, 6, zFace + dir * 0.15, 'y', 8);
    }
    // sidewalk curb
    const sw = new THREE.Mesh(boxGeoTiled(x1 - x0, 0.14, 2.2, 3, 3), M.sidewalk); sw.position.set((x0 + x1) / 2, 0.07, zFace + dir * 1.1); sw.receiveShadow = true; S.add(sw);
  }
  function frontageX(z0, z1, xFace, dir) { // faces looking along x (alley sides): shutters and pipes
    for (let z = z0 + 1; z + 6 <= z1 - 0.5; z += 7) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.6), shopMats[vrand() < 0.7 ? 0 : 1]);
      p.position.set(xFace + dir * 0.03, 1.8, z + 3); p.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; S.add(p);
      C(S, 0.12, 10, M.darkSteel, xFace + dir * 0.2, 5, z + 6.3, 'y', 8);
    }
  }
  const lightBudget = { n: cheap ? 3 : 8 };
  const blockX = [[-44, -30], [-24, -4], [4, 24], [30, 44]];
  blockX.forEach(([x0, x1], i) => {
    const hN = [13, 10, 10, 13][i], hS = [11, 15, 15, 11][i];
    building((x0 + x1) / 2, -14, x1 - x0, 12, hN);
    building((x0 + x1) / 2, 14, x1 - x0, 12, hS);
    frontage(x0, x1, -20, -1, lightBudget); frontage(x0, x1, -8, 1, lightBudget);
    frontage(x0, x1, 8, -1, lightBudget); frontage(x0, x1, 20, 1, lightBudget);
    for (const zc of [-14, 14]) { frontageX(zc - 6, zc + 6, x0, -1); frontageX(zc - 6, zc + 6, x1, 1); }
  });
  // perimeter: tall buildings on all sides
  for (let x = -70; x < 70; x += 14) {
    building(x + 7, -42.5, 14, 13, vr(16, 34)); building(x + 7, 42.5, 14, 13, vr(16, 34));
    frontage(x, x + 14, -36, 1, lightBudget); frontage(x, x + 14, 36, -1, lightBudget);
  }
  for (let z = -36; z < 36; z += 12) { building(-62, z + 6, 12, 12, vr(16, 30)); building(62, z + 6, 12, 12, vr(16, 30)); frontageX(z, z + 12, -56, 1); frontageX(z, z + 12, 56, -1); }

  // ---- props ----
  function car(x, z, ry, paint) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S.add(g);
    const pm = carPaints[paint % carPaints.length];
    B(g, 1.9, 0.55, 4.5, pm, 0, 0.55, 0); // body
    B(g, 1.94, 0.2, 4.3, M.darkSteel, 0, 0.32, 0); // skirt
    B(g, 1.7, 0.5, 2.3, M.glass, 0, 1.05, 0.15); // canopy
    B(g, 1.66, 0.4, 0.6, M.glass, 0, 0.98, -1.15, -0.65); // windscreen slope
    B(g, 1.66, 0.4, 0.5, M.glass, 0, 0.98, 1.45, 0.7);
    B(g, 1.6, 0.06, 2.0, pm, 0, 1.31, 0.15); // roof
    B(g, 1.8, 0.06, 0.04, M.stripCyan, 0, 0.72, -2.26); // headlight bar
    B(g, 1.8, 0.07, 0.04, M.stripRed, 0, 0.75, 2.26); // tail bar
    for (const s of [-1, 1]) {
      B(g, 0.02, 0.03, 3.6, M.stripCyan, 0.965 * s, 0.4, 0); // side accent
      for (const wz of [-1.45, 1.45]) {
        C(g, 0.36, 0.26, M.rubber, 0.85 * s, 0.36, wz, 'x', 18);
        C(g, 0.24, 0.27, M.steel, 0.85 * s, 0.36, wz, 'x', 10);
      }
    }
    const st = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.5), new THREE.MeshBasicMaterial({ map: TEX.streak, color: 0x2ad8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    st.rotation.x = -Math.PI / 2; st.rotation.z = Math.PI; st.position.set(0, 0.02, -3.9); g.add(st);
    addSolidRot(x, z, 1.95, 4.5, 1.45, ry);
  }
  function barrier(x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S.add(g);
    B(g, 0.62, 0.35, 3, M.concrete, 0, 0.175, 0); B(g, 0.3, 0.55, 3, M.concrete, 0, 0.62, 0);
    for (let i = -1; i <= 1; i++) B(g, 0.32, 0.1, 0.35, M.hazard, 0, 0.75, i * 1.0);
    addSolidRot(x, z, 0.62, 3, 0.9, ry);
  }
  function container(x, z, ry, col, stack = 1) {
    for (let s = 0; s < stack; s++) {
      const g = new THREE.Group(); g.position.set(x, s * 2.6, z); g.rotation.y = ry + (s ? 0.04 : 0); S.add(g);
      const m = new THREE.Mesh(boxGeoTiled(2.44, 2.59, 6.06, 2.5, 2.6), containerMats[(col + s) % containerMats.length]); m.position.y = 1.295; m.castShadow = true; m.receiveShadow = true; g.add(m);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.16, 2.6, 0.16, M.darkSteel, sx * 1.15, 1.3, sz * 2.95); // corner posts
      for (const sx of [-0.6, -0.2, 0.2, 0.6]) C(g, 0.025, 2.3, M.steel, sx, 1.3, 3.06, 'y', 6); // lock bars
    }
    addSolidRot(x, z, 2.44, 6.06, 2.6 * stack, ry);
  }
  function crates(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); S.add(g);
    B(g, 1.2, 1.0, 1.2, M.darkSteel, 0, 0.5, 0); B(g, 1.22, 0.1, 1.22, M.hazard, 0, 0.98, 0);
    B(g, 1.2, 1.0, 1.2, M.steel, 1.25, 0.5, 0.1); B(g, 1.0, 0.8, 1.0, M.darkSteel, 0.6, 1.4, 0.05);
    B(g, 0.6, 0.05, 0.2, M.stripCyan, 0.6, 1.4, -0.51);
    addSolid(x + 0.62, z + 0.05, 2.5, 1.35, 1.0); addSolid(x + 0.6, z + 0.05, 1.0, 1.0, 0.8, 1.0, false);
  }
  function vending(x, z, ry, mat) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S.add(g);
    B(g, 1.0, 2.0, 0.8, M.darkSteel, 0, 1, 0); B(g, 0.8, 1.4, 0.02, mat, -0.05, 1.2, -0.41);
    B(g, 0.16, 0.6, 0.02, M.stripWhite, 0.38, 1.3, -0.41); B(g, 0.9, 0.08, 0.02, M.rubber, 0, 0.35, -0.41);
    addSolidRot(x, z, 1.0, 0.8, 2.0, ry);
  }
  function lamp(x, z, ry, light) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; S.add(g);
    C(g, 0.09, 7, M.lampHead, 0, 3.5, 0, 'y', 10, 0.13);
    B(g, 0.1, 0.1, 2, M.lampHead, 0, 6.95, -1); B(g, 0.45, 0.16, 0.9, M.lampHead, 0, 6.9, -1.9);
    B(g, 0.32, 0.03, 0.7, M.bulbOrange, 0, 6.81, -1.9);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffa040, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    gl.scale.set(3, 3, 1); gl.position.set(0, 6.7, -1.9); g.add(gl); gl.userData.keep = true;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshBasicMaterial({ map: TEX.glow, color: 0xff9030, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.025, -1.9); g.add(pool);
    addSolid(x, z, 0.3, 0.3, 7, 0, false);
    g.updateMatrixWorld(true);
    const head = new THREE.Vector3(0, 6.7, -1.9).applyMatrix4(g.matrixWorld);
    const shaft = new THREE.Mesh(SHAFT_GEO, SHAFT_MAT); shaft.position.copy(head).setY(head.y - 3.3); shaft.userData.keep = true; A.add(shaft);
    if (light) {
      const sp = new THREE.SpotLight(0xffa050, tune.lamp_intensity, 26, 0.78, 0.65, 1.6); sp.position.copy(head);
      sp.target.position.copy(head).setY(0); scene.add(sp); scene.add(sp.target); WORLD.lights.push(sp);
      if (!cheap && WORLD.shadowLamps < tune.lamp_shadows) { WORLD.shadowLamps++; sp.castShadow = true; sp.shadow.mapSize.set(512, 512); sp.shadow.bias = -0.0008; sp.shadow.normalBias = 0.03; sp.shadow.camera.near = 0.5; sp.shadow.camera.far = 14; }
    }
  }
  function planter(x, z) {
    B(S, 3.2, 0.9, 1.1, M.concrete, x, 0.45, z);
    for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(vr(0.3, 0.5), 0), M.plant); p.position.set(x + vr(-1.3, 1.3), 1.05, z + vr(-0.3, 0.3)); S.add(p); }
    B(S, 0.1, 0.03, 3, M.stripCyan, x, 0.9, z - 0.56, 0, Math.PI / 2, 0);
    addSolid(x, z, 3.2, 1.1, 0.95);
  }

  // Mirrored placement: each call places a prop and its twin at -x.
  const mirror = (fn, x, z, ry, ...rest) => { fn(x, z, ry, ...rest); fn(-x, z, -ry, ...rest); };
  // Neon Street (north lane)
  mirror(car, 38, -31, 0.05, 0); mirror(car, 15, -26.5, -0.25, 2); mirror(car, 46, -24, Math.PI / 2 + 0.1, 3);
  mirror(barrier, 25.5, -30, 0); mirror(barrier, 7, -24.5, Math.PI / 2);
  vending(-3, -34.9, 0, MAT.magenta); vending(3, -34.9, 0, MAT.cyan);
  // bus shelter (centre of Neon Street)
  {
    const g = new THREE.Group(); g.position.set(0, 0, -31); S.add(g);
    for (const s of [-1, 1]) C(g, 0.06, 2.6, M.steel, 2.2 * s, 1.3, 0.6, 'y', 8);
    B(g, 5, 0.1, 1.8, M.darkSteel, 0, 2.6, 0); B(g, 4.6, 2.2, 0.04, M.glassClear, 0, 1.35, 0.8);
    const ad = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2), new THREE.MeshBasicMaterial({ map: makeHoloAd('ORBITA', 'low orbit, low price', '#ff2fb0', '#3f2bff'), toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
    ad.position.set(1.6, 1.35, 0.78); ad.rotation.y = Math.PI; g.add(ad);
    B(g, 4, 0.45, 0.5, M.steel, 0, 0.45, 0.4);
    addSolid(0, -30.2, 4.8, 0.3, 2.3); addSolid(0, -30.6, 4, 0.6, 0.6);
  }
  mirror(lamp, 30, -21, 0, true); mirror(lamp, 8, -35, Math.PI, false);
  // Overpass Plaza (mid lane): transit kiosk with a holo pillar, planters, overpass pillars
  {
    B(S, 5, 3.2, 5, M.concrete, 0, 1.6, 0); B(S, 5.4, 0.25, 5.4, M.darkSteel, 0, 3.3, 0);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshBasicMaterial({ map: makeHoloAd('LINE 7', 'Kaito Crossing  >  Orbital Lift', '#29e6ff', '#0a3a7a'), toneMapped: false, color: new THREE.Color(1.4, 1.4, 1.4) }));
      p.position.set(Math.sin(ry) * 2.52, 1.8, Math.cos(ry) * 2.52); p.rotation.y = ry; S.add(p);
    }
    addSolid(0, 0, 5, 5, 3.4);
    const holo = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 6, 32, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 2.2), transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    holo.position.set(0, 6.5, 0); A.add(holo);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.04, 8, 48), M.stripCyan); ring.rotation.x = Math.PI / 2; ring.position.set(0, 4, 0); A.add(ring);
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ map: makeNeonSign('KAITO', '#29e6ff', 'CROSSING'), transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: new THREE.Color(2, 2, 2) }));
    logo.position.set(0, 7, 0); A.add(logo);
    WORLD.anim.push({ kind: 'kiosk', holo, ring, logo });
    const kl = new THREE.PointLight(0x40d8ff, 30, 18, 2); kl.position.set(0, 5, 0); scene.add(kl); WORLD.lights.push(kl);
  }
  mirror(planter, 12, -4.5, 0); mirror(planter, 12, 4.5, 0);
  for (const sx of [-1, 1]) { // overpass across the plaza
    const x = 20 * sx;
    B(S, 6, 1.0, 16.5, M.concrete, x, 7.0, 0); addSolid(x, 0, 6, 16.5, 1.0, 6.5, false);
    for (const s of [-1, 1]) { B(S, 0.12, 1.0, 16.5, M.steel, x + 2.95 * s, 8.0, 0); B(S, 0.06, 0.06, 16.5, M.stripMagenta, x + 2.9 * s, 6.45, 0); }
    for (const pz of [-5, 5]) { B(S, 1.3, 6.5, 1.3, M.concrete, x, 3.25, pz); addSolid(x, pz, 1.3, 1.3, 6.5); }
    const ul = new THREE.PointLight(0xff4fc0, 18, 14, 2); ul.position.set(x, 6, 0); if (!cheap) { scene.add(ul); WORLD.lights.push(ul); }
  }
  mirror(crates, 33.5, -3.5, 0); mirror(barrier, 27, 3.5, Math.PI / 2);
  // Container Yard (south lane)
  mirror(container, 36, 27, Math.PI / 2, 0, 1); mirror(container, 15, 31, Math.PI / 2, 1, 2); mirror(container, 9, 23.5, 0.08, 2, 1);
  crates(-0.6, 28.5); mirror(barrier, 25, 24, 0); mirror(lamp, 28, 35, 0, true);
  // scaffolding on the south blocks
  for (const sx of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(14 * sx, 0, 20.9); S.add(g);
    for (let i = 0; i <= 4; i++) { C(g, 0.04, 9, M.steel, -6 + i * 3, 4.5, 0.0, 'y', 6); C(g, 0.04, 9, M.steel, -6 + i * 3, 4.5, 1.2, 'y', 6); }
    for (const y of [3, 6, 9]) { B(g, 12, 0.06, 1.3, M.darkSteel, 0, y, 0.6); B(g, 12, 0.04, 0.04, M.steel, 0, y + 1, 1.2); }
    for (let i = 0; i < 4; i++) B(g, 0.03, 4.2, 0.03, M.steel, -4.5 + i * 3, 4.5, 1.2, 0, 0, 0.75);
    const tarp = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), std({ color: 0x1d4a6a, roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
    tarp.position.set(3, 5, 1.3); S.add(tarp); tarp.position.add(g.position);
  }
  // end courtyards
  for (const sx of [-1, 1]) {
    barrier(50 * sx, -9, 0); barrier(50 * sx, 9, 0); crates(49 * sx - 0.6, 0);
    container(52 * sx, -28, 0, 3, 1); container(52 * sx, 27, 0, 4, 1);
    lamp(54.5 * sx, -12, sx > 0 ? Math.PI / 2 : -Math.PI / 2, true);
  }
  // overhead cables and hanging lanterns across Neon Street
  for (let x = -40; x <= 40; x += 10) {
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(x + vr(-1, 1) * 0, 11 - Math.sin(t * Math.PI) * 2.2, -36 + 16 * t)); }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), M.cable); scene.add(line);
    if (Math.abs(x) % 20 === 0) for (const t of [0.3, 0.5, 0.7]) {
      const p = pts[Math.round(t * 12)];
      const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.5, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.6, 0.6), toneMapped: false }));
      lan.position.set(p.x, p.y - 0.4, p.z); S.add(lan);
    }
  }
  // steam vents
  for (const [x, z] of [[-10, -22], [10, -22], [-30, 34], [30, 34], [0, -7]]) {
    B(S, 1.2, 0.05, 0.8, M.darkSteel, x, 0.03, z);
    WORLD.steam.push({ x, z });
  }
  // patrol drones far overhead
  for (let i = 0; i < 5; i++) {
    const d = new THREE.Group();
    B(d, 0.9, 0.2, 0.9, M.darkSteel, 0, 0, 0);
    for (const [ax, az] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) C(d, 0.28, 0.03, M.steel, ax, 0.1, az, 'y', 16);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), M.stripRed); led.position.y = -0.15; d.add(led);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x80c0ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = -7; d.add(beam);
    A.add(d); WORLD.anim.push({ kind: 'drone', obj: d, led, phase: i * 1.3, r: 30 + i * 9, h: 22 + i * 3 });
  }

  // ---- lighting ----
  const hemi = new THREE.HemisphereLight(0x4a5888, 0x1a0f18, tune.sky_light); scene.add(hemi); WORLD.hemi = hemi;
  const moon = new THREE.DirectionalLight(0x9fb4ff, tune.moon_light); WORLD.moon = moon;
  moon.position.set(-40, 80, 30); moon.target.position.set(0, 0, 0); scene.add(moon); scene.add(moon.target);
  if (!cheap) {
    moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -75, right: 75, top: 60, bottom: -60, near: 10, far: 200 });
    moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.04;
  }
  scene.fog = new THREE.FogExp2(0x121828, tune.fog_density);

  mergeStatic(S, scene);
  buildNav();
  return A;
}

/** Environment map for reflections on wet ground and paint: sky plus neon panels. */
function buildEnvironment(renderer) {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ map: TEX.sky, side: THREE.BackSide })));
  const panel = (c, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, y, 0); env.add(m); };
  panel(new THREE.Color(3, 0.4, 2), 20, 4, -10, 8, 3); panel(new THREE.Color(0.4, 2.6, 3.2), -20, 5, 8, 10, 3); panel(new THREE.Color(3, 1.6, 0.5), 5, 8, 20, 6, 4);
  panel(new THREE.Color(0.4, 2.6, 3.2), 10, 3, 20, 6, 2); panel(new THREE.Color(3, 0.4, 2), -14, 3, -18, 6, 2); panel(new THREE.Color(2, 0.5, 3), 0, 12, -24, 12, 4);
  const pm = new THREE.PMREMGenerator(renderer);
  return pm.fromScene(env, 0.03).texture;
}

/** Falling rain streaks around a point. */
function makeRain(count) {
  const pos = new Float32Array(count * 6), seeds = [];
  for (let i = 0; i < count; i++) seeds.push([vr(-25, 25), vr(0, 24), vr(-25, 25), vr(0.8, 1.2)]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.32, depthWrite: false });
  const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false;
  return { lines, seeds, t: 0 };
}
function updateRain(rain, cx, cz, dt) {
  rain.t += dt; const p = rain.lines.geometry.attributes.position.array;
  for (let i = 0; i < rain.seeds.length; i++) {
    const s = rain.seeds[i];
    let y = s[1] - rain.t * 22 * s[3]; y = ((y % 24) + 24) % 24;
    const x = cx + ((s[0] - cx * 0 + rain.t * 2.0) % 50 + 75) % 50 - 25, z = cz + s[2];
    p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z;
    p[i * 6 + 3] = x - 0.06; p[i * 6 + 4] = y + 0.55; p[i * 6 + 5] = z;
  }
  rain.lines.geometry.attributes.position.needsUpdate = true;
}
