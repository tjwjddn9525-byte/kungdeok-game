// 아군 고양이 부대: "+N 병사" 게이트를 지나면 꼬마 고양이들이 쿵을 따라 달리며 함께 쏜다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon } from './toon.js';
import { piece, instancedOutline } from './swarm.js';

export const ARMY_MAX = 300;
export const ALLY_SCALE = 0.4;
// 병사 한 마리 화력 = 쿵 화력의 이 비율
export const ALLY_DPS = 0.08;

// 병사 등급별 무기 (강화 화면의 '병사'를 올릴 때마다 한 단계씩, 투구 색과 총 모양도 바뀐다)
// rate: 한 마리가 1초에 쏘는 수, mult: 화력 배수, cap: 화면 전체 초당 최대 발사 수
export const ALLY_WEAPONS = [
  { name: '콩알 새총', helm: '#2f7bff', gun: 'pistol', shot: 'ally', rate: 2.5, speed: 26, pellets: 1, mult: 1, cap: 160 },
  { name: '털실 기관총', helm: '#2fbf71', gun: 'rifle', shot: 'allyYarn', rate: 4.5, speed: 30, pellets: 1, mult: 1.25, cap: 180 },
  { name: '레이저 소총', helm: '#9b5cff', gun: 'laser', shot: 'allyLaser', rate: 2.2, speed: 44, pellets: 1, pierce: true, mult: 1.5, cap: 140 },
  { name: '캣닢 샷건', helm: '#dfe4ee', gun: 'shotgun', shot: 'allyPellet', rate: 1.5, speed: 25, pellets: 3, spread: 0.22, mult: 1.8, cap: 60 },
  { name: '츄르 바주카', helm: '#ffc928', gun: 'bazooka', shot: 'allyRocket', rate: 0.7, speed: 20, pellets: 1, splash: 1.3, mult: 2.1, cap: 36 },
];
export const allyRank = (level) => Math.min(level, ALLY_WEAPONS.length - 1);
// 마지막 무기 다음부터는 등급마다 화력 +10%
export const allyPower = (level) => ALLY_WEAPONS[allyRank(level)].mult * (1 + Math.max(0, level - (ALLY_WEAPONS.length - 1)) * 0.1);

function gunParts(kind) {
  const dark = '#3a3f4b';
  const B = (x, y, z) => new THREE.BoxGeometry(x, y, z), C = (r1, r2, h, n = 6) => new THREE.CylinderGeometry(r1, r2, h, n);
  const along = { r: [Math.PI / 2, 0, 0] }; // 원기둥을 앞(+z)으로 눕힌다
  if (kind === 'rifle') return [
    piece(B(0.1, 0.12, 0.62), '#4b6b3c', { p: [0.2, 0.6, 0.34] }),
    piece(C(0.035, 0.035, 0.3), dark, { ...along, p: [0.2, 0.62, 0.78] }),
    piece(B(0.06, 0.16, 0.08), dark, { p: [0.2, 0.48, 0.38] }),                 // 탄창
  ];
  if (kind === 'laser') return [
    piece(B(0.12, 0.13, 0.55), '#e8ecf5', { p: [0.2, 0.6, 0.32] }),
    piece(C(0.05, 0.05, 0.12, 8), '#ff5ad1', { ...along, p: [0.2, 0.6, 0.65] }), // 빛나는 총구
    piece(B(0.13, 0.04, 0.3), '#9b5cff', { p: [0.2, 0.68, 0.3] }),
  ];
  if (kind === 'shotgun') return [
    piece(C(0.04, 0.04, 0.6), dark, { ...along, p: [0.16, 0.62, 0.4] }),
    piece(C(0.04, 0.04, 0.6), dark, { ...along, p: [0.25, 0.62, 0.4] }),
    piece(B(0.14, 0.12, 0.26), '#8a5a2b', { p: [0.2, 0.56, 0.12] }),           // 나무 개머리
  ];
  if (kind === 'bazooka') return [
    piece(C(0.1, 0.1, 0.8, 8), '#5d6b45', { ...along, p: [0.22, 0.82, 0.18] }), // 어깨에 멘 통
    piece(C(0.12, 0.1, 0.1, 8), '#ffc928', { ...along, p: [0.22, 0.82, 0.6] }),
    piece(B(0.05, 0.16, 0.06), dark, { p: [0.22, 0.66, 0.2] }),
  ];
  return [piece(B(0.09, 0.09, 0.42), dark, { p: [0.2, 0.6, 0.3] })];
}

// 꼬마 고양이 한 마리 (앞이 +z, 생쥐 쪽을 본다). 투구 색으로 등급을 보여 준다 (빨간 투구 생쥐와 구별)
function allyGeometry(rank = 0) {
  const w = ALLY_WEAPONS[rank];
  const fur = '#f2a341', belly = '#fff1dc';
  const S = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
  const furParts = [
    piece(S(1), fur, { s: [0.3, 0.34, 0.3], p: [0, 0.48, 0] }),                     // 몸
    piece(S(0.3, 10, 8), fur, { p: [0, 0.98, 0.02] }),                              // 머리
    piece(new THREE.ConeGeometry(0.11, 0.2, 5), fur, { p: [-0.18, 1.24, 0], r: [0, 0, 0.25] }), // 귀
    piece(new THREE.ConeGeometry(0.11, 0.2, 5), fur, { p: [0.18, 1.24, 0], r: [0, 0, -0.25] }),
  ];
  const helmet = piece(new THREE.SphereGeometry(0.32, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), w.helm, { p: [0, 1.02, 0], r: [-0.12, 0, 0] });
  const gun = gunParts(w.gun);
  // 3등급부터 투구 꼭대기에 별
  const star = rank >= 2 ? [piece(new THREE.OctahedronGeometry(0.09, 0), '#ffe680', { p: [0, 1.36, 0] })] : [];
  const others = [
    piece(S(1), belly, { s: [0.2, 0.24, 0.1], p: [0, 0.46, 0.22] }),               // 배
    piece(S(0.05), '#1c1530', { p: [-0.1, 0.99, 0.27] }),                          // 눈
    piece(S(0.05), '#1c1530', { p: [0.1, 0.99, 0.27] }),
    piece(S(0.04), '#ff7d9a', { p: [0, 0.92, 0.3] }),                              // 코
    piece(S(1), belly, { s: [0.08, 0.05, 0.11], p: [-0.13, 0.04, 0.04] }),          // 발
    piece(S(1), belly, { s: [0.08, 0.05, 0.11], p: [0.13, 0.04, 0.04] }),
    piece(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 4), fur, { r: [1.0, 0, 0], p: [0, 0.5, -0.38] }), // 꼬리
  ];
  const lined = [...furParts, helmet, ...gun, ...star];
  const body = mergeGeometries([...lined, ...others]);
  const outline = mergeGeometries(lined.map((g) => { const o = g.clone(); o.deleteAttribute('color'); return o; }));
  return { body, outline };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const GOLD = 2.39996; // 해바라기 배치 각도

export class Army {
  constructor(scene) {
    const { body, outline } = allyGeometry();
    this.mesh = new THREE.InstancedMesh(body, toon('#ffffff', { vertexColors: true, unique: true }), ARMY_MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.line = new THREE.InstancedMesh(outline, instancedOutline(0.02), ARMY_MAX);
    this.line.instanceMatrix = this.mesh.instanceMatrix;
    this.line.frustumCulled = false; this.line.count = 0;
    scene.add(this.mesh, this.line);
    this.list = [];
    this.rank = 0;
  }
  get count() { return this.list.length; }
  // 등급이 바뀌면 병사 모양(투구, 총)을 새로 만든다
  setRank(r) {
    if (r === this.rank) return;
    this.rank = r;
    const { body, outline } = allyGeometry(r);
    this.mesh.geometry.dispose(); this.line.geometry.dispose();
    this.mesh.geometry = body; this.line.geometry = outline;
  }
  // 쿵 둘레에 퍼지는 자리 (뒤쪽으로 조금 치우친 원반)
  slot(i) {
    const r = 0.27 * Math.sqrt(i + 1.5), a = i * GOLD;
    return [Math.cos(a) * r * 0.9, Math.sin(a) * r * 1.05 - 0.45 - r * 0.3];
  }
  add(n, x, z) {
    n = Math.min(n, ARMY_MAX - this.list.length);
    for (let i = 0; i < n; i++) {
      this.list.push({ x: x + (Math.random() - 0.5) * 1.2, z: z + (Math.random() - 0.5) * 1.2, y: 1.2 + Math.random() * 0.8, vy: 0, ph: Math.random() * 6, dead: false });
    }
    return n;
  }
  // 뒤쪽 병사부터 n마리 잃는다 (죽은 자리 목록을 돌려준다)
  remove(n) {
    const out = [];
    for (let i = 0; i < n && this.list.length; i++) { const s = this.list.pop(); out.push(s); }
    return out;
  }
  clear() { this.list.length = 0; this.mesh.count = this.line.count = 0; }
  prune() { if (this.list.some((s) => s.dead)) this.list = this.list.filter((s) => !s.dead); }
  // 대형을 따라 움직인다 (running: 달리는 중이면 깡총깡총)
  update(dt, hx, hz, minX, maxX, running) {
    this.prune();
    const kx = Math.min(1, dt * 7), kz = Math.min(1, dt * 11);
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i];
      const [ox, oz] = this.slot(i);
      const tx = Math.max(minX, Math.min(maxX, hx + ox));
      s.x += (tx - s.x) * kx;
      s.z += (hz + oz - s.z) * kz;
      // 새로 들어온 병사는 공중에서 톡 떨어진다
      if (s.y > 0 || s.vy) { s.vy -= 22 * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; } }
      s.ph += dt * (running ? 15 : 4);
    }
  }
  render(running) {
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const s = L[i];
      const bob = running ? Math.abs(Math.sin(s.ph)) * 0.08 : 0;
      _e.set(running ? 0.15 : 0, 0, Math.sin(s.ph) * (running ? 0.12 : 0.03));
      _q.setFromEuler(_e);
      _p.set(s.x, s.y + bob, s.z);
      _s.setScalar(ALLY_SCALE);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.count = this.line.count = L.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  // 부대 한가운데 (머리 위 숫자를 띄울 곳)
  center(out) {
    const L = this.list;
    if (!L.length) return null;
    let x = 0, z = 0;
    for (const s of L) { x += s.x; z += s.z; }
    return out.set(x / L.length, 0, z / L.length);
  }
}
