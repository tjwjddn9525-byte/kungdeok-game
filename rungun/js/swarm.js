// 생쥐 떼: 수십~수백 마리를 InstancedMesh 한 번으로 그린다 (폰에서도 가볍게)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, FOG } from './toon.js';

// 부품 하나를 만들어 색을 칠하고 위치/크기를 굽는다
export function piece(geo, color, { s = [1, 1, 1], p = [0, 0, 0], r = [0, 0, 0] } = {}) {
  const g = geo.toNonIndexed();
  g.deleteAttribute('uv');
  g.scale(...s);
  g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]);
  g.translate(...p);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

// 생쥐 한 마리 모양 (앞이 -z, 주인공 쪽을 본다)
function mouseGeometry() {
  const fur = '#9a95a6', pink = '#f39bb0', helm = '#e8343f';
  // 수백 마리를 그리니 면 수를 줄인 모양
  const S = (r, w = 8, h = 6) => new THREE.SphereGeometry(r, Math.min(w, 8), Math.min(h, 6));
  const furParts = [
    piece(S(1), fur, { s: [0.3, 0.36, 0.28], p: [0, 0.5, 0] }),                 // 몸
    piece(S(0.29, 14, 10), fur, { p: [0, 0.98, 0] }),                           // 머리
    piece(S(1, 10, 6), fur, { s: [0.18, 0.18, 0.06], p: [-0.25, 1.2, 0.02] }),   // 귀
    piece(S(1, 10, 6), fur, { s: [0.18, 0.18, 0.06], p: [0.25, 1.2, 0.02] }),
    piece(new THREE.ConeGeometry(0.11, 0.22, 6), fur, { r: [-Math.PI / 2, 0, 0], p: [0, 0.92, -0.31] }), // 주둥이
  ];
  const others = [
    piece(S(1, 10, 6), '#ddd6e6', { s: [0.2, 0.24, 0.1], p: [0, 0.48, -0.2] }),   // 배
    piece(S(1, 8, 6), pink, { s: [0.12, 0.12, 0.03], p: [-0.25, 1.2, -0.03] }),   // 귓속
    piece(S(1, 8, 6), pink, { s: [0.12, 0.12, 0.03], p: [0.25, 1.2, -0.03] }),
    piece(S(0.055, 8, 6), '#ff2a3a', { p: [-0.11, 1.01, -0.24] }),               // 눈
    piece(S(0.055, 8, 6), '#ff2a3a', { p: [0.11, 1.01, -0.24] }),
    piece(S(0.045, 8, 6), '#ff7d9a', { p: [0, 0.92, -0.43] }),                   // 코
    piece(new THREE.SphereGeometry(0.31, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), helm, { p: [0, 1.02, 0], r: [0.15, 0, 0] }), // 투구
    piece(S(1, 8, 6), pink, { s: [0.08, 0.05, 0.11], p: [-0.13, 0.04, -0.04] }),  // 발
    piece(S(1, 8, 6), pink, { s: [0.08, 0.05, 0.11], p: [0.13, 0.04, -0.04] }),
    piece(new THREE.CylinderGeometry(0.025, 0.03, 0.5, 4), pink, { r: [-1.1, 0, 0], p: [0, 0.42, 0.42] }), // 꼬리
  ];
  const body = mergeGeometries([...furParts, ...others]);
  const outline = mergeGeometries(furParts.concat([others[6]]).map((g) => { const o = g.clone(); o.deleteAttribute('color'); return o; }));
  return { body, outline };
}

// 인스턴스용 외곽선 (법선 방향으로 부풀린 뒷면)
export function instancedOutline(thickness) {
  return new THREE.ShaderMaterial({
    uniforms: { thickness: { value: thickness }, color: { value: new THREE.Color(0x2b1d1a) }, fogColor: { value: FOG.color }, fogNear: { value: FOG.near }, fogFar: { value: FOG.far } },
    vertexShader: `
      uniform float thickness; varying float vDepth;
      void main() {
        mat4 im = mat4(1.0);
        #ifdef USE_INSTANCING
          im = instanceMatrix;
        #endif
        vec4 mv = modelViewMatrix * im * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * mat3(im) * normal);
        mv.xyz += n * thickness * (1.0 + -mv.z * 0.02);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 color; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying float vDepth;
      void main() { gl_FragColor = vec4(mix(color, fogColor, smoothstep(fogNear, fogFar, vDepth)), 1.0); }`,
    side: THREE.BackSide,
  });
}

const MAX = 3000;
export const MOUSE_SCALE = 0.45;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class Swarm {
  constructor(scene) {
    const { body, outline } = mouseGeometry();
    this.mesh = new THREE.InstancedMesh(body, toon('#ffffff', { vertexColors: true, unique: true }), MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.castShadow = false; this.mesh.frustumCulled = false; this.mesh.count = 0;
    this.line = new THREE.InstancedMesh(outline, instancedOutline(0.022), MAX);
    this.line.instanceMatrix = this.mesh.instanceMatrix; // 같은 위치를 같이 쓴다
    this.line.frustumCulled = false; this.line.count = 0;
    scene.add(this.mesh, this.line);
    this.list = [];
    this.grid = new Map();
  }
  add(x, z, hp, spd = 2) {
    if (this.list.length >= MAX) return null;
    const m = { type: 'swarm', x, z, hp, max: hp, dead: false, active: false, ph: Math.random() * 6, flash: 0, s: MOUSE_SCALE, r: 0.42 * MOUSE_SCALE, spd: spd * (0.85 + Math.random() * 0.3) };
    this.list.push(m);
    return m;
  }
  clear() { this.list.length = 0; this.mesh.count = 0; this.line.count = 0; this.grid.clear(); }
  prune() { this.list = this.list.filter((m) => !m.dead); }
  // 총알 충돌용 격자 (1m 칸): z0~z1 사이 생쥐만 넣는다
  buildGrid(z0, z1) {
    const g = this.grid; g.clear();
    for (const m of this.list) {
      if (m.dead || m.z < z0 || m.z > z1) continue;
      const k = Math.floor(m.z) * 64 + (Math.floor(m.x) + 32);
      const c = g.get(k); if (c) c.push(m); else g.set(k, [m]);
    }
  }
  // (x, z) 반경 r 안의 살아 있는 생쥐 하나
  hitAt(x, z, r) {
    const ix = Math.floor(x) + 32, iz = Math.floor(z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const c = this.grid.get((iz + a) * 64 + ix + b);
      if (!c) continue;
      for (const m of c) {
        if (m.dead) continue;
        const dx = x - m.x, dz = z - m.z, rr = m.r + r;
        if (dx * dx + dz * dz < rr * rr) return m;
      }
    }
    return null;
  }
  // (x, z) 반경 r 안의 살아 있는 생쥐 모두에 fn
  eachIn(x, z, r, fn) {
    const ix = Math.floor(x) + 32, iz = Math.floor(z), span = Math.ceil(r);
    for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) {
      const c = this.grid.get((iz + a) * 64 + ix + b);
      if (!c) continue;
      for (const m of c) {
        if (m.dead) continue;
        const dx = x - m.x, dz = z - m.z, rr = m.r + r;
        if (dx * dx + dz * dz < rr * rr) fn(m);
      }
    }
  }
  render(dt, z0 = -Infinity, z1 = Infinity) {
    const L = this.list;
    let k = 0;
    for (let i = 0; i < L.length; i++) {
      const m = L[i];
      if (m.dead || m.z < z0 || m.z > z1) continue; // 안개 너머와 뒤쪽은 그리지 않는다
      m.ph += dt * (m.active ? 14 : 3);
      m.flash = Math.max(0, m.flash - dt * 7);
      const bob = m.active ? Math.abs(Math.sin(m.ph)) * 0.07 : 0;
      _e.set(m.active ? -0.18 : 0, 0, Math.sin(m.ph) * (m.active ? 0.14 : 0.04));
      _q.setFromEuler(_e);
      _p.set(m.x, bob, m.z);
      _s.setScalar(m.s);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(k, _m);
      const f = 1 + m.flash * 1.6;
      this.mesh.setColorAt(k, _c.setRGB(f, f * (1 - m.flash * 0.3), f * (1 - m.flash * 0.3)));
      k++;
    }
    this.mesh.count = this.line.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
