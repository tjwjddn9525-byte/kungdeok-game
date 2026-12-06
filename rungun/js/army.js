// 아군 고양이 부대: "+N 병사" 게이트를 지나면 꼬마 고양이들이 쿵을 따라 달리며 함께 쏜다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon } from './toon.js';
import { piece, instancedOutline } from './swarm.js';

export const ARMY_MAX = 300;
export const ALLY_SCALE = 0.4;
// 병사 한 마리 화력 = 쿵 화력의 이 비율
export const ALLY_DPS = 0.08;

// 꼬마 고양이 한 마리 (앞이 +z, 생쥐 쪽을 본다). 파란 투구로 빨간 투구 생쥐와 구별
function allyGeometry() {
  const fur = '#f2a341', belly = '#fff1dc', helm = '#2f7bff', dark = '#3a3f4b';
  const S = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
  const furParts = [
    piece(S(1), fur, { s: [0.3, 0.34, 0.3], p: [0, 0.48, 0] }),                     // 몸
    piece(S(0.3, 10, 8), fur, { p: [0, 0.98, 0.02] }),                              // 머리
    piece(new THREE.ConeGeometry(0.11, 0.2, 5), fur, { p: [-0.18, 1.24, 0], r: [0, 0, 0.25] }), // 귀
    piece(new THREE.ConeGeometry(0.11, 0.2, 5), fur, { p: [0.18, 1.24, 0], r: [0, 0, -0.25] }),
  ];
  const helmet = piece(new THREE.SphereGeometry(0.32, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), helm, { p: [0, 1.02, 0], r: [-0.12, 0, 0] });
  const gun = piece(new THREE.BoxGeometry(0.09, 0.09, 0.42), dark, { p: [0.2, 0.6, 0.3] });
  const others = [
    piece(S(1), belly, { s: [0.2, 0.24, 0.1], p: [0, 0.46, 0.22] }),               // 배
    piece(S(0.05), '#1c1530', { p: [-0.1, 0.99, 0.27] }),                          // 눈
    piece(S(0.05), '#1c1530', { p: [0.1, 0.99, 0.27] }),
    piece(S(0.04), '#ff7d9a', { p: [0, 0.92, 0.3] }),                              // 코
    piece(S(1), belly, { s: [0.08, 0.05, 0.11], p: [-0.13, 0.04, 0.04] }),          // 발
    piece(S(1), belly, { s: [0.08, 0.05, 0.11], p: [0.13, 0.04, 0.04] }),
    piece(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 4), fur, { r: [1.0, 0, 0], p: [0, 0.5, -0.38] }), // 꼬리
  ];
  const body = mergeGeometries([...furParts, helmet, gun, ...others]);
  const outline = mergeGeometries([...furParts, helmet, gun].map((g) => { const o = g.clone(); o.deleteAttribute('color'); return o; }));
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
  }
  get count() { return this.list.length; }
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
