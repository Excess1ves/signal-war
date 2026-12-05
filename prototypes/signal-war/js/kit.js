// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do relays (seeing the enemy) and gear salvage (changing your perks mid-match) make every fight a choice of what to grab and where to stand, not just who shoots first?
// Date: 2026-12-05
// Signal War: the Tripo models (the rifle and the gear pieces), reduced in Blender by
// tools/reduce_tripo.py and packed by tools/pack_models.py into assets/models/<name>.js, so they
// load from a double-clicked file. Each is fitted once to the soldier's rest pose and cut into
// rigid parts that ride the soldier's body groups (no skinning: the gear moves with the body part
// it sits on). Until they load, and if they fail, the coded models stand in.
'use strict';

const KIT = { ready: false, parts: {}, failed: [] };

/**
 * How each model sits on the soldier, in the soldier's space (feet at y 0, facing -Z).
 * size: the model's height (or length for the rifle) in metres once fitted; at: where its
 * bounding box's bottom-centre goes; turn: extra yaw. Tripo models face +Z, so all turn by pi.
 */
const KIT_FIT = {
  visor:   { size: 0.36, axis: 'x', width: 0.31, at: [0, 1.55, -0.02], turn: Math.PI, bone: 'neck' },
  comms:   { axis: 'x', width: 0.27, at: [0, 1.58, -0.01], turn: Math.PI, bone: 'neck' },
  plating: { axis: 'y', height: 0.74, at: [0, 0.86, 0.0], turn: Math.PI, bone: 'chest' },
  ammorig: { axis: 'y', height: 0.6, at: [0, 0.98, 0.0], turn: Math.PI, bone: 'chest' },
  exo:     { axis: 'y', height: 0.98, at: [0, 0.58, 0.02], turn: Math.PI, bone: 'chest', legsBelow: 0.86 },
  damper:  { axis: 'z', length: 0.3, at: [0, -0.07, -0.03], turn: Math.PI, feet: true },
};
// rest-pose positions of the soldier's body groups (from makeSoldier), in soldier space
const KIT_BONES = { hips: [0, 0.95, 0], chest: [0, 1.03, 0], neck: [0, 1.63, -0.01], thighL: [-0.105, 0.91, 0], thighR: [0.105, 0.91, 0], ankleL: [-0.105, 0.04, 0.03], ankleR: [0.105, 0.04, 0.03] };

const KIT_BUTT_Z = 0.34; // where the butt plate sits, in the gun's space (the coded carbine's)
function kitHas(id) { return KIT.ready && !!KIT.parts[id]; }

/** Decode every packed model, fit it, and call done() once all have answered. */
function loadKit(done) {
  const data = window.MODEL_DATA || {}, names = Object.keys(data);
  if (!names.length || !THREE.GLTFLoader) { KIT.ready = true; done(); return; }
  const loader = new THREE.GLTFLoader(); let left = names.length;
  const finish = () => { if (--left === 0) { KIT.ready = true; done(); } };
  for (const n of names) {
    let buf;
    try { const s = atob(data[n]); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); buf = u.buffer; }
    catch (e) { KIT.failed.push(n); finish(); continue; }
    loader.parse(buf, '', (g) => { try { KIT.parts[n] = fitKit(n, g.scene); } catch (e) { KIT.failed.push(n); console.warn('kit', n, e); } finish(); },
      (e) => { KIT.failed.push(n); console.warn('kit', n, e); finish(); });
  }
}

/** One geometry and material from a loaded scene, with the node transforms baked in. */
function kitMesh(scene) {
  let mesh = null; scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  const geo = mesh.geometry.clone(); geo.applyMatrix4(mesh.matrixWorld);
  const mat = mesh.material; mat.envMapIntensity = 1.0;
  return { geo, mat };
}

/** Fit a model to the soldier and cut it into parts per body group. */
function fitKit(name, scene) {
  const { geo, mat } = kitMesh(scene);
  if (name === 'rifle') { mat.envMapIntensity = 0.55; return fitRifle(geo, mat); }
  const f = KIT_FIT[name];
  geo.rotateY(f.turn); geo.computeBoundingBox();
  let bb = geo.boundingBox, sz = new THREE.Vector3(); bb.getSize(sz);
  const k = f.axis === 'x' ? f.width / sz.x : f.axis === 'z' ? f.length / sz.z : f.height / sz.y;
  geo.scale(k, k, k); geo.computeBoundingBox(); bb = geo.boundingBox;
  const c = new THREE.Vector3(); bb.getCenter(c);
  geo.translate(f.at[0] - c.x, f.at[1] - bb.min.y, f.at[2] - c.z);
  if (f.feet) { // one boot per foot: split at x = 0, centre each on its ankle
    return ['L', 'R'].map((side) => {
      const g = splitGeo(geo, (x) => side === 'L' ? x < 0 : x >= 0); g.computeBoundingBox();
      const cc = new THREE.Vector3(); g.boundingBox.getCenter(cc); const a = KIT_BONES['ankle' + side];
      g.translate(a[0] - cc.x, 0, 0);
      return bonePart(g, mat, 'ankle' + side);
    });
  }
  if (f.legsBelow) { // exo frame: the thigh braces ride the thighs, the rest the chest
    const up = splitGeo(geo, (x, y) => y >= f.legsBelow), parts = [bonePart(up, mat, f.bone)];
    for (const side of ['L', 'R']) parts.push(bonePart(splitGeo(geo, (x, y) => y < f.legsBelow && (side === 'L' ? x < 0 : x >= 0)), mat, 'thigh' + side));
    return parts;
  }
  return [bonePart(geo, mat, f.bone)];
}
function bonePart(geo, mat, bone) {
  const b = KIT_BONES[bone]; geo.translate(-b[0], -b[1], -b[2]); geo.computeBoundingSphere(); geo.computeBoundingBox();
  return { geo, mat, bone };
}
/** The triangles whose centre passes test(x, y, z), as a new geometry (non-indexed). */
function splitGeo(geo, test) {
  const src = geo.index ? geo.toNonIndexed() : geo, out = new THREE.BufferGeometry(), keep = [];
  const pos = src.attributes.position, n = pos.count / 3;
  for (let t = 0; t < n; t++) {
    const x = (pos.getX(t * 3) + pos.getX(t * 3 + 1) + pos.getX(t * 3 + 2)) / 3, y = (pos.getY(t * 3) + pos.getY(t * 3 + 1) + pos.getY(t * 3 + 2)) / 3, z = (pos.getZ(t * 3) + pos.getZ(t * 3 + 1) + pos.getZ(t * 3 + 2)) / 3;
    if (test(x, y, z)) keep.push(t);
  }
  for (const name in src.attributes) {
    const a = src.attributes[name], arr = new a.array.constructor(keep.length * 3 * a.itemSize);
    keep.forEach((t, i) => { for (let v = 0; v < 3; v++) for (let c = 0; c < a.itemSize; c++) arr[(i * 3 + v) * a.itemSize + c] = a.array[(t * 3 + v) * a.itemSize + c]; });
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  return out;
}

/**
 * The rifle sits at an angle in its file. Find its long axis (principal components), put the
 * muzzle (the thin end) toward -Z and the magazine (the long tail of the side profile) down,
 * then scale it to the carbine's length with the bore at the coded gun's muzzle height.
 */
function fitRifle(geo, mat) {
  const p = geo.attributes.position, n = p.count, mean = new THREE.Vector3();
  for (let i = 0; i < n; i++) { mean.x += p.getX(i); mean.y += p.getY(i); mean.z += p.getZ(i); }
  mean.multiplyScalar(1 / n);
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) { const d = [p.getX(i) - mean.x, p.getY(i) - mean.y, p.getZ(i) - mean.z]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b]; }
  const ev = jacobiEigen(C); // [{val, vec}] largest first
  let e1 = new THREE.Vector3(...ev[0].vec), e2 = new THREE.Vector3(...ev[1].vec);
  const proj = (v) => { const a = []; for (let i = 0; i < n; i++) a.push((p.getX(i) - mean.x) * v.x + (p.getY(i) - mean.y) * v.y + (p.getZ(i) - mean.z) * v.z); return a; };
  const a1 = proj(e1), a2 = proj(e2);
  const lo = Math.min(...a1), hi = Math.max(...a1), span = hi - lo;
  const spread = (from, to) => { let s = 0, m = 0, c = 0; for (let i = 0; i < n; i++) if (a1[i] >= from && a1[i] <= to) { m += a2[i]; c++; } m /= c || 1; for (let i = 0; i < n; i++) if (a1[i] >= from && a1[i] <= to) s += (a2[i] - m) ** 2; return Math.sqrt(s / (c || 1)); };
  if (spread(hi - span * 0.08, hi) > spread(lo, lo + span * 0.08)) e1.negate(); // muzzle end at +e1 now
  let m3 = 0; for (const v of a2) m3 += v * v * v; if (m3 > 0) e2.negate(); // magazine tail toward -e2
  const zAxis = e1.clone().negate(), yAxis = e2.clone().sub(zAxis.clone().multiplyScalar(e2.dot(zAxis))).normalize(), xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis);
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis).invert();
  geo.translate(-mean.x, -mean.y, -mean.z); geo.applyMatrix4(basis); geo.computeBoundingBox();
  let bb = geo.boundingBox; const L = bb.max.z - bb.min.z, k = 0.86 / L; geo.scale(k, k, k); geo.computeBoundingBox(); bb = geo.boundingBox;
  // the bore: the centre of the last 3 cm of the barrel
  let by = 0, bx = 0, bc = 0; for (let i = 0; i < p.count; i++) if (p.getZ(i) < bb.min.z + 0.03) { by += p.getY(i); bx += p.getX(i); bc++; }
  by /= bc || 1; bx /= bc || 1;
  // the butt plate goes where the coded carbine's was, so in your hands it sits behind the camera
  geo.translate(-bx, 0.04 - by, KIT_BUTT_Z - bb.max.z); geo.computeBoundingBox(); geo.computeBoundingSphere(); geo.computeVertexNormals();
  bb = geo.boundingBox;
  // the sight line: the top of the rear sight, on the gun's centre line just ahead of the stock
  let sy = -1; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > KIT_BUTT_Z - 0.5 && z < KIT_BUTT_Z - 0.22 && Math.abs(p.getX(i)) < 0.03) sy = Math.max(sy, p.getY(i)); }
  // the receiver's left face, where the glowing ammo counter is stuck on
  let cx = 0; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); if (z > -0.08 && z < 0 && y > 0.03 && y < 0.09) cx = Math.max(cx, -p.getX(i)); }
  return [{ geo, mat, bone: 'gun', counterX: cx || 0.03, sightY: (sy > 0 ? sy : bb.max.y) + 0.022, muzzleZ: bb.min.z }];
}
/** Eigen-decomposition of a symmetric 3x3 matrix (Jacobi rotations). */
function jacobiEigen(A) {
  const a = A.map((r) => r.slice()), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) off += a[i][j] * a[i][j];
    if (off < 1e-18) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-20) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  return [0, 1, 2].map((i) => ({ val: a[i][i], vec: [v[0][i], v[1][i], v[2][i]] })).sort((x, y) => y.val - x.val);
}

/** Put a fitted model's parts on a soldier rig ({hips, chest, neck, legs}). */
function wearKit(rig, id) {
  const parts = KIT.parts[id]; if (!parts) return false;
  const groups = { hips: rig.hips, chest: rig.chest, neck: rig.neck, thighL: rig.legs[0].thigh, thighR: rig.legs[1].thigh, ankleL: rig.legs[0].ankle, ankleR: rig.legs[1].ankle };
  for (const pt of parts) { const m = new THREE.Mesh(pt.geo, pt.mat); m.castShadow = true; m.receiveShadow = true; groups[pt.bone].add(m); }
  return true;
}
/** The fitted rifle in a gun group, with its muzzle and sight height. */
function kitRifle(g, out, view) {
  const pt = KIT.parts.rifle[0], m = new THREE.Mesh(pt.geo, pt.mat); m.castShadow = true; g.add(m);
  out.sightY = pt.sightY; out.muzzle.position.set(0, 0.04, pt.muzzleZ); out.mag = null; out.kit = true;
  if (view) { // a red-dot reticle floating on the sight line, as on the coded carbine's holo sight
    const r = new THREE.Group(); g.add(r); out.reticle = r; r.visible = false; // shown only while aiming
    const ret = new THREE.Mesh(new THREE.RingGeometry(0.0028, 0.0036, 20), MAT.reticle); ret.position.set(0, pt.sightY, -0.3); r.add(ret);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0006, 8), MAT.reticle); dot.position.set(0, pt.sightY, -0.2999); r.add(dot);
  }
  out.counterX = pt.counterX;
}
