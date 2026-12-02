// AI로 만든 3D 고양이(.glb)에 뼈대를 자동으로 붙이고 모션을 주는 모듈
// 모델은 팔을 옆으로 벌린 T자 자세라고 가정한다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const GRAD = (() => {
  const t = new THREE.DataTexture(new Uint8Array([110, 185, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();

const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 스키닝을 지원하는 외곽선 재질
function skinnedOutline(thickness) {
  const m = new THREE.MeshBasicMaterial({ color: 0x2b1d1a, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>\n transformed += normalize(objectNormal) * ${thickness.toFixed(4)};`);
  };
  return m;
}

const cache = {};
// 모델 파일(텍스처까지 담은 glTF JSON)을 직접 풀어서 읽는다.
// 공유 링크 화면은 data:/blob: 주소를 fetch 하는 걸 막을 수 있어서,
// 버퍼는 직접 디코딩하고 텍스처는 <img>로 따로 불러 붙인다.
async function loadEmbedded(url) {
  const j = await (await fetch(url)).json();
  const uri = j.buffers[0].uri || '';
  const raw = atob(uri.slice(uri.indexOf(',') + 1));
  const bin = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
  const view = (bv) => bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  const images = (j.images || []).map((im) => new Blob([view(j.bufferViews[im.bufferView])], { type: im.mimeType || 'image/jpeg' }));
  const matTex = (j.materials || []).map((m) => {
    const t = m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorTexture;
    if (!t) return -1;
    delete m.pbrMetallicRoughness.baseColorTexture;
    return j.textures[t.index].source;
  });
  delete j.textures; delete j.images; delete j.samplers;
  delete j.buffers[0].uri; j.buffers[0].byteLength = bin.byteLength;
  // 메모리 안에서 GLB로 다시 묶어 로더에 넘긴다
  let js = new TextEncoder().encode(JSON.stringify(j));
  const jsLen = Math.ceil(js.length / 4) * 4, binLen = Math.ceil(bin.length / 4) * 4;
  const glb = new Uint8Array(28 + jsLen + binLen);
  const dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
  dv.setUint32(12, jsLen, true); dv.setUint32(16, 0x4E4F534A, true);
  glb.fill(0x20, 20, 20 + jsLen); glb.set(js, 20);
  dv.setUint32(20 + jsLen, binLen, true); dv.setUint32(24 + jsLen, 0x004E4942, true);
  glb.set(bin, 28 + jsLen);
  const gltf = await new GLTFLoader().parseAsync(glb.buffer, '');
  const textures = await Promise.all(images.map((blob) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.needsUpdate = true; resolve(t); };
    img.onerror = reject;
    img.src = URL.createObjectURL(blob);
  })));
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const a = gltf.parser.associations.get(o.material);
    const mi = a && a.materials !== undefined ? a.materials : 0;
    const ti = matTex[mi] !== undefined ? matTex[mi] : 0;
    if (ti >= 0 && textures[ti]) { o.material.map = textures[ti]; o.material.needsUpdate = true; }
  });
  return gltf;
}

export function loadGlbCat(url) {
  if (!cache[url]) cache[url] = loadEmbedded(url);
  return cache[url];
}

// opts: { height, yaw, kind }
export function buildGlbCat(gltf, kind, opts = {}) {
  const H = opts.height || 1.8;
  gltf.scene.updateMatrixWorld(true);
  const parts = [];
  gltf.scene.traverse((o) => { if (o.isMesh) parts.push(o); });
  // 1) 모든 메시를 월드 좌표로 굽고, 방향/크기를 맞춘다
  const geos = parts.map((m) => { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); return g; });
  const rot = new THREE.Matrix4().makeRotationY(opts.yaw || 0);
  geos.forEach((g) => g.applyMatrix4(rot));
  const box = new THREE.Box3();
  geos.forEach((g) => { g.computeBoundingBox(); box.union(g.boundingBox); });
  const size = box.getSize(new THREE.Vector3());
  const s = H / size.y;
  const norm = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
  geos.forEach((g) => { g.applyMatrix4(norm); g.computeVertexNormals(); });

  // 2) 부위 기준값 (모델마다 분석해서 정한 값, 단위는 정규화된 좌표)
  const C = Object.assign({ cx: 0, cz: 0, hipY: 0.36, armY: 0.95, armHalf: 0.4, neckY: 1.08, tailDir: [0, -1], tailT: 0.55, legX: 0.17 }, opts.rig || {});
  // 몸 중심축이 원점에 오도록 옮긴다
  const shift = new THREE.Matrix4().makeTranslation(-C.cx, 0, -C.cz);
  geos.forEach((g) => g.applyMatrix4(shift));
  const { hipY, armY, armHalf, neckY } = C;
  const td = new THREE.Vector2(C.tailDir[0], C.tailDir[1]).normalize();
  const tailPt = (t, y) => new THREE.Vector3(td.x * t, y, td.y * t);

  // 3) 뼈대
  const B = (name, wp, parent) => {
    const b = new THREE.Bone(); b.name = name;
    b.userData.world = wp.clone();
    if (parent) { b.position.copy(wp).sub(parent.userData.world); parent.add(b); } else b.position.copy(wp);
    return b;
  };
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const hips = B('hips', V3(0, hipY, 0));
  const spine = B('spine', V3(0, (hipY + armY) / 2, 0), hips);
  const chest = B('chest', V3(0, armY, 0), spine);
  const head = B('head', V3(0, neckY, 0), chest);
  const armL = B('armL', V3(armHalf, armY, 0), chest);
  const armR = B('armR', V3(-armHalf, armY, 0), chest);
  const legL = B('legL', V3(C.legX, hipY, 0), hips);
  const legR = B('legR', V3(-C.legX, hipY, 0), hips);
  const tY = [hipY, 0.75 * H / 1.85, 1.15 * H / 1.85];
  const tail0 = B('tail0', tailPt(C.tailT, tY[0]), hips);
  const tail1 = B('tail1', tailPt(C.tailT + 0.35, tY[1]), tail0);
  const tail2 = B('tail2', tailPt(C.tailT + 0.4, tY[2]), tail1);
  const tailBones = [tail0, tail1, tail2];
  const bones = [hips, spine, chest, head, armL, armR, legL, legR, ...tailBones];
  const idx = (b) => bones.indexOf(b);

  // 4) 정점마다 뼈 가중치
  const weigh = (x, y, z) => {
    const ax = Math.abs(x);
    const inArm = y > armY - 0.15 && y < armY + 0.14 && ax > armHalf - 0.1 && z > -0.3 && (y < armY + 0.07 || ax > armHalf + 0.05);
    if (inArm) {
      const w = smooth(armHalf - 0.1, armHalf + 0.1, ax);
      return [idx(x > 0 ? armL : armR), idx(chest), w, 1 - w];
    }
    const t = x * td.x + z * td.y;
    if (t > C.tailT - 0.12) {
      const wt = smooth(C.tailT - 0.12, C.tailT + 0.05, t);
      let a, b, f;
      if (y < tY[1]) { a = tail0; b = tail1; f = smooth(tY[0], tY[1], y); } else { a = tail1; b = tail2; f = smooth(tY[1], tY[2], y); }
      // 몸 쪽 경계는 엉덩이와 섞는다
      if (wt < 1) return [idx(a), idx(hips), wt, 1 - wt];
      return [idx(a), idx(b), 1 - f, f];
    }
    if (y < hipY + 0.06) {
      const w = smooth(hipY + 0.06, hipY - 0.06, y) * smooth(0, 0.05, ax);
      return [idx(x > 0 ? legL : legR), idx(hips), w, 1 - w];
    }
    if (y > neckY - 0.06) {
      const w = smooth(neckY - 0.06, neckY + 0.05, y);
      return [idx(head), idx(chest), w, 1 - w];
    }
    const w = smooth(hipY, armY, y);
    return [idx(chest), idx(spine), w, 1 - w];
  };
  const torsoHalf = armHalf, hasTail = true;

  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const skeleton = new THREE.Skeleton(bones);
  const mats = [];
  const meshes = geos.map((g, gi) => {
    const p = g.attributes.position, n = p.count;
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const [a, b, wa, wb] = weigh(p.getX(i), p.getY(i), p.getZ(i));
      si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = wa; sw[i * 4 + 1] = wb;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const src = Array.isArray(parts[gi].material) ? parts[gi].material[0] : parts[gi].material;
    const mat = new THREE.MeshToonMaterial({ color: 0xffffff, map: src.map || null, gradientMap: GRAD, emissive: 0x000000 });
    if (!src.map && src.color) mat.color.copy(src.color);
    if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
    mats.push(mat);
    const m = new THREE.SkinnedMesh(g, mat);
    m.castShadow = true; m.frustumCulled = false;
    const o = new THREE.SkinnedMesh(g, skinnedOutline(0.012 * H));
    o.frustumCulled = false;
    return [m, o];
  });
  rig.add(hips);
  rig.updateMatrixWorld(true);
  for (const [m, o] of meshes) { rig.add(m, o); m.bind(skeleton); o.bind(skeleton); }

  // 그림자 원
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.01; root.add(blob);

  // 무기 거치점: 가슴 뼈에 붙여 몸 오른쪽 앞에
  const gunAnchor = new THREE.Group();
  gunAnchor.position.set(-torsoHalf * 1.45, 0.02, 0.4);
  gunAnchor.scale.setScalar(1.25);
  chest.add(gunAnchor);

  const rest = new Map(bones.map((b) => [b, b.quaternion.clone()]));
  let t = Math.random() * 10, recoil = 0, flash = 0, hop = 0, deadT = 0;
  const e = new THREE.Euler();
  const pose = (b, x, y, z) => { e.set(x, y, z); b.quaternion.copy(rest.get(b)).multiply(new THREE.Quaternion().setFromEuler(e)); };
  const api = {
    kind, root, gunAnchor, mode: 'idle', weapon: null, info: { hipY, armY, neckY, torsoHalf, hasTail }, debug: { bones, meshes, skeleton },
    setWeapon(w) { if (api.weapon) gunAnchor.remove(api.weapon.group); api.weapon = w; if (w) gunAnchor.add(w.group); },
    muzzle(out) { return api.weapon ? api.weapon.muzzle.getWorldPosition(out) : out.copy(root.position); },
    kick(a = 1) { recoil = Math.min(1.4, recoil + a); },
    hit() { flash = 1; },
    hop() { hop = 1; },
    update(dt) {
      t += dt;
      const mode = api.mode;
      recoil = Math.max(0, recoil - dt * 9);
      hop = Math.max(0, hop - dt * 1.6);
      if (flash > 0) { flash = Math.max(0, flash - dt * 4); for (const m of mats) m.emissive.setRGB(flash * 0.85, flash * 0.3, flash * 0.3); }
      let leg = 0, bob = 0, lean = 0.04, sway = 0, hx = 0, hy = 0, hz = 0, tailAmp = 0.12, tailSpd = 2.4;
      // T자 팔을 앞으로 모아 총을 잡는 자세
      let aY = 0.85, aZ = -0.22, aX = 0;
      if (mode === 'run') {
        const ph = t * 12;
        leg = Math.sin(ph) * 0.8; bob = Math.abs(Math.sin(ph)) * 0.09; lean = 0.14; sway = Math.sin(ph) * 0.06;
        hx = -0.06 - Math.sin(ph * 2) * 0.04; hz = -Math.sin(ph) * 0.05; tailAmp = 0.2; tailSpd = 7;
        aX = Math.sin(ph * 2) * 0.04;
      } else if (mode === 'idle' || mode === 'menu') {
        hy = Math.sin(t * 0.8) * 0.3; hx = Math.sin(t * 1.3) * 0.05; hz = Math.sin(t * 0.6) * 0.07;
        lean = Math.sin(t * 2.2) * 0.02;
        if (mode === 'menu') { aY = 0.5 + Math.sin(t * 1.7) * 0.08; aZ = -0.25; }
      } else if (mode === 'win') {
        const ph = t * 8;
        bob = Math.abs(Math.sin(ph)) * 0.45; leg = Math.sin(ph) * 0.4; aY = 0; aZ = 0.45 + Math.sin(ph) * 0.2; tailAmp = 0.25; tailSpd = 9;
      }
      if (hop > 0) bob += Math.sin(hop * Math.PI) * 0.45;
      rig.position.y += (bob - rig.position.y) * Math.min(1, dt * 20);
      pose(legL, leg, 0, 0); pose(legR, -leg, 0, 0);
      pose(spine, lean, 0, sway);
      pose(head, hx, hy, hz);
      pose(armL, aX - recoil * 0.15, -aY, aZ);
      pose(armR, aX - recoil * 0.15, aY, -aZ);
      tailBones.forEach((b, i) => pose(b, Math.sin(t * tailSpd * 0.5 - i * 0.7) * 0.1, 0, Math.sin(t * tailSpd - i * 0.6) * tailAmp));
      gunAnchor.position.z = 0.42 - recoil * 0.08;
      gunAnchor.visible = mode !== 'win';
      if (mode === 'dead') { deadT = Math.min(1, deadT + dt * 2.5); rig.rotation.x = -deadT * 1.45; rig.position.y = deadT * 0.25; }
      else { deadT = 0; rig.rotation.x = 0; }
      if (mode === 'win') root.rotation.y += dt * 4;
    },
  };
  return api;
}
