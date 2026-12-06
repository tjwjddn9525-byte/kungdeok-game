// 무기 8단계: 모델과 성능
// pierce: 생쥐 떼를 데미지 그대로 꿰뚫음 (pierceMax 마리까지), home: 목표를 쫓아감, orb: 지나가는 둘레를 모두 태움
import * as THREE from 'three';
import { toon, part, G } from './toon.js';

export const WEAPONS = [
  { name: '물총', dmg: 6, rate: 4.2, speed: 28, pellets: 1, spread: 0, jitter: 0.02, splash: 0, shot: 'water' },
  { name: '레이저 포인터', dmg: 7, rate: 7.5, speed: 48, pellets: 1, spread: 0, jitter: 0, splash: 0, shot: 'laser' },
  { name: '털뭉치 개틀링', dmg: 6, rate: 14, speed: 34, pellets: 1, spread: 0, jitter: 0.09, splash: 0, shot: 'yarn' },
  { name: '캣닢 샷건', dmg: 7, rate: 3.4, speed: 32, pellets: 6, spread: 0.34, jitter: 0.03, splash: 0, shot: 'leaf' },
  { name: '츄르 바주카', dmg: 70, rate: 1.7, speed: 22, pellets: 1, spread: 0, jitter: 0, splash: 2.4, shot: 'rocket' },
  { name: '참치 레일건', dmg: 50, rate: 3.2, speed: 62, pellets: 1, spread: 0, jitter: 0, splash: 0, pierce: true, pierceMax: 24, shot: 'rail' },
  { name: '냥냥 미사일 포드', dmg: 90, rate: 1.35, speed: 24, pellets: 3, spread: 1.0, jitter: 0, splash: 1.9, home: true, shot: 'hmissile' },
  { name: '우주 츄르 캐논', dmg: 120, rate: 1.8, speed: 17, pellets: 1, spread: 0, jitter: 0, splash: 2.8, pierce: true, orb: 1.1, shot: 'plasma' },
];

const C = {
  ink: '#2b1d1a',
};

function grip(g, color) {
  const h = part(G.box(0.08, 0.16, 0.09), toon(color), { thick: 0.012 });
  h.position.set(0, -0.1, -0.04); h.rotation.x = 0.25; g.add(h);
}

export function buildWeapon(tier) {
  const group = new THREE.Group();
  const muzzle = new THREE.Object3D();
  let spin = null;
  const o = { thick: 0.014 };
  if (tier === 0) {
    // 물총: 파란 몸통 + 주황 물탱크
    const body = part(G.box(0.14, 0.15, 0.36), toon('#3aa0ff'), o); body.position.z = 0.06; group.add(body);
    const tank = part(G.sphere(0.1), toon('#ffb13b', { transparent: true, opacity: 0.85 }), o); tank.position.set(0, 0.14, 0.02); group.add(tank);
    const nozzle = part(G.cyl(0.035, 0.045, 0.16), toon('#ff7b2e'), o); nozzle.rotation.x = Math.PI / 2; nozzle.position.z = 0.31; group.add(nozzle);
    grip(group, '#2a7fe0');
    muzzle.position.z = 0.4;
  } else if (tier === 1) {
    // 레이저 포인터: 은색 막대 + 빨간 발광 끝
    const body = part(G.cyl(0.05, 0.055, 0.5), toon('#cfd6e6'), o); body.rotation.x = Math.PI / 2; body.position.z = 0.12; group.add(body);
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(G.cyl(0.058, 0.058, 0.025), toon('#7b8399')); r.rotation.x = Math.PI / 2; r.position.z = -0.05 + i * 0.07; group.add(r); }
    const tip = new THREE.Mesh(G.sphere(0.045), new THREE.MeshBasicMaterial({ color: '#ff2d55' })); tip.position.z = 0.38; group.add(tip);
    const btn = part(G.box(0.04, 0.03, 0.06), toon('#ff2d55'), o); btn.position.set(0, 0.055, 0.05); group.add(btn);
    grip(group, '#7b8399');
    muzzle.position.z = 0.42;
  } else if (tier === 2) {
    // 털뭉치 개틀링: 돌아가는 6연발 총열 + 털실 드럼
    const body = part(G.box(0.2, 0.18, 0.3), toon('#ff6fae'), o); body.position.z = -0.02; group.add(body);
    spin = new THREE.Group(); spin.position.z = 0.26; group.add(spin);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = part(G.cyl(0.03, 0.03, 0.4, 10), toon('#5c5f73'), { thick: 0.01 });
      b.rotation.x = Math.PI / 2; b.position.set(Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0); spin.add(b);
    }
    const cap = part(G.cyl(0.1, 0.1, 0.05), toon('#3a3c4c'), o); cap.rotation.x = Math.PI / 2; cap.position.z = 0.18; spin.add(cap);
    const drum = part(G.sphere(0.13), toon('#e8508a'), o); drum.position.set(-0.17, 0.02, -0.04); group.add(drum);
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(G.torus(0.13, 0.012, 4, 20), toon('#ffb0d0')); r.position.copy(drum.position); r.rotation.set(i * 0.9, i * 0.6, 0); group.add(r); }
    grip(group, '#c94f8a');
    muzzle.position.z = 0.48;
  } else if (tier === 3) {
    // 캣닢 샷건: 쌍열 초록 총열 + 나무 개머리
    const stock = part(G.box(0.12, 0.13, 0.3), toon('#9a5b2e'), o); stock.position.z = -0.12; group.add(stock);
    const recv = part(G.box(0.17, 0.15, 0.16), toon('#4c5a3c'), o); recv.position.z = 0.08; group.add(recv);
    for (const s of [-1, 1]) {
      const b = part(G.cyl(0.045, 0.045, 0.5, 14), toon('#3fbf62'), o); b.rotation.x = Math.PI / 2; b.position.set(s * 0.048, 0.02, 0.36); group.add(b);
    }
    const leaf = new THREE.Mesh(G.sphere(0.05, 8, 6), toon('#9cf06a')); leaf.scale.set(1.6, 0.3, 0.8); leaf.position.set(0, 0.09, 0.1); group.add(leaf);
    grip(group, '#7a4522');
    muzzle.position.z = 0.62;
  } else if (tier === 5) {
    // 참치 레일건: 남색 몸통 + 하늘색으로 빛나는 레일 두 줄 + 코일
    const body = part(G.box(0.16, 0.16, 0.5), toon('#2c3e7a'), o); body.position.z = 0.02; group.add(body);
    const glow = new THREE.MeshBasicMaterial({ color: '#5ff3ff' });
    for (const sx of [-1, 1]) {
      const rail = part(G.box(0.04, 0.05, 0.62), toon('#c9d3ea'), { thick: 0.01 }); rail.position.set(sx * 0.07, 0.03, 0.42); group.add(rail);
      const line = new THREE.Mesh(G.box(0.012, 0.055, 0.6), glow); line.position.set(sx * 0.045, 0.03, 0.42); group.add(line);
    }
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(G.torus(0.1, 0.018, 6, 16), toon('#ffb13b')); c.position.z = 0.25 + i * 0.13; group.add(c); }
    const fin = part(G.box(0.03, 0.12, 0.2), toon('#9fb0d8'), o); fin.position.set(0, 0.13, -0.05); group.add(fin);
    const tail = new THREE.Mesh(G.cone(0.09, 0.14, 6), toon('#5f7fd8')); tail.rotation.x = -Math.PI / 2; tail.position.z = -0.3; group.add(tail); // 참치 꼬리
    grip(group, '#1f2c5c');
    muzzle.position.z = 0.78;
  } else if (tier === 6) {
    // 냥냥 미사일 포드: 네모난 발사통 + 분홍 미사일 네 발
    const pod = part(G.box(0.36, 0.32, 0.55), toon('#4f8a5b'), o); pod.position.set(0, 0.08, 0.12); group.add(pod);
    const stripe = new THREE.Mesh(G.box(0.365, 0.06, 0.4), toon('#ffd23f')); stripe.position.set(0, 0.08, 0.12); group.add(stripe);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const tip = part(G.cone(0.05, 0.12, 8), toon('#ff5fa2'), { thick: 0.01 }); tip.rotation.x = Math.PI / 2; tip.position.set(sx * 0.085, 0.08 + sy * 0.075, 0.44); group.add(tip);
    }
    const sight = part(G.box(0.05, 0.08, 0.1), toon('#2b2f3a'), o); sight.position.set(0.13, 0.28, 0.05); group.add(sight);
    grip(group, '#2f5a3a');
    muzzle.position.set(0, 0.08, 0.52);
  } else if (tier === 7) {
    // 우주 츄르 캐논: 보라 통 + 빛나는 츄르 구슬 + 빙글 도는 고리
    const tube = part(G.cyl(0.15, 0.12, 0.75, 20), toon('#5b2fbf'), o); tube.rotation.x = Math.PI / 2; tube.position.set(0, 0.1, 0.1); group.add(tube);
    const core = new THREE.Mesh(G.sphere(0.12), new THREE.MeshBasicMaterial({ color: '#ff9cf0' })); core.position.set(0, 0.1, 0.56); group.add(core);
    spin = new THREE.Group(); spin.position.set(0, 0.1, 0.56); group.add(spin);
    for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(G.torus(0.2, 0.022, 6, 24), toon(i ? '#ffd23f' : '#7ff0ff')); r.rotation.y = i * Math.PI / 2; spin.add(r); }
    for (let i = 0; i < 3; i++) { const fin = part(G.box(0.03, 0.14, 0.22), toon('#ffd23f'), { thick: 0.01 }); const a = i * 2.09; fin.position.set(Math.cos(a) * 0.15, 0.1 + Math.sin(a) * 0.15, -0.2); fin.rotation.z = a - Math.PI / 2; group.add(fin); }
    const back = part(G.cone(0.16, 0.18, 20), toon('#3a2470'), o); back.rotation.x = -Math.PI / 2; back.position.set(0, 0.1, -0.33); group.add(back);
    grip(group, '#2e1c5c');
    muzzle.position.set(0, 0.1, 0.7);
  } else {
    // 츄르 바주카: 큰 통 + 츄르 포장 줄무늬
    const tube = part(G.cyl(0.13, 0.13, 0.85, 20), toon('#ff8a3d'), o); tube.rotation.x = Math.PI / 2; tube.position.set(0.0, 0.1, 0.1); group.add(tube);
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(G.cyl(0.134, 0.134, 0.06, 20), toon(i === 1 ? '#7b3fd1' : '#fff1d6')); r.rotation.x = Math.PI / 2; r.position.set(0, 0.1, -0.12 + i * 0.16); group.add(r); }
    const mouth = part(G.cyl(0.16, 0.13, 0.1, 20), toon('#ffd23f'), o); mouth.rotation.x = Math.PI / 2; mouth.position.set(0, 0.1, 0.55); group.add(mouth);
    const back = part(G.cone(0.15, 0.16, 20), toon('#3a3c4c'), o); back.rotation.x = -Math.PI / 2; back.position.set(0, 0.1, -0.38); group.add(back);
    const scope = part(G.cyl(0.035, 0.035, 0.2, 10), toon('#3a3c4c'), o); scope.rotation.x = Math.PI / 2; scope.position.set(0.11, 0.25, 0.12); group.add(scope);
    grip(group, '#3a3c4c');
    muzzle.position.set(0, 0.1, 0.62);
  }
  group.add(muzzle);
  return { group, muzzle, spin, tier };
}

// 발사체 모양 (InstancedMesh로 그린다)
export function shotGeometry(kind) {
  if (kind === 'water') { const g = new THREE.SphereGeometry(0.22, 12, 8); g.scale(1, 1, 1.7); return g; }
  if (kind === 'laser') { return new THREE.BoxGeometry(0.15, 0.15, 1.5); }
  if (kind === 'yarn') return new THREE.IcosahedronGeometry(0.23, 1);
  if (kind === 'leaf') { const g = new THREE.SphereGeometry(0.17, 8, 6); g.scale(1, 0.6, 1.5); return g; }
  if (kind === 'shell') return new THREE.IcosahedronGeometry(0.3, 1);
  if (kind === 'rail') return new THREE.BoxGeometry(0.12, 0.12, 2.2);
  if (kind === 'hmissile') { const g = new THREE.CylinderGeometry(0.08, 0.12, 0.55, 8); g.rotateX(Math.PI / 2); return g; }
  if (kind === 'plasma') return new THREE.IcosahedronGeometry(0.6, 2);
  if (kind === 'missile') { const g = new THREE.CylinderGeometry(0.1, 0.13, 0.6, 10); g.rotateX(Math.PI / 2); return g; }
  const g = new THREE.CylinderGeometry(0.16, 0.16, 0.65, 12); g.rotateX(Math.PI / 2); return g;
}
export const SHOT_COLOR = { water: '#7fd3ff', laser: '#ff3b5f', yarn: '#ff7fbf', leaf: '#8df05e', rocket: '#ffb03a', shell: '#ffe066', missile: '#ff6b6b', rail: '#5ff3ff', hmissile: '#ff5fa2', plasma: '#e68cff' };
