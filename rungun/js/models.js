// 적, 보스, 게이트, 상자, 벽, 배경 소품
import * as THREE from 'three';
import { toon, part, G, Label } from './toon.js';

const unique = (c, extra) => toon(c, { unique: true, emissive: 0x000000, ...extra });

// 맞았을 때 번쩍이는 재질 묶음
function flasher(mats, max = 1) {
  let f = 0;
  return {
    hit() { f = 1; },
    update(dt) {
      if (f <= 0) return;
      f = Math.max(0, f - dt * 7);
      for (const m of mats) m.emissive.setRGB(f * max, f * max, f * max);
    },
  };
}

// 머리 위 체력바
function hpBar(width, y) {
  const g = new THREE.Group(); g.position.y = y;
  const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x241a2e, depthWrite: false }));
  bg.scale.set(width + 0.06, 0.13, 1); g.add(bg);
  const fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3b5c, depthWrite: false }));
  fg.center.set(0, 0.5); fg.position.x = -width / 2; fg.scale.set(width, 0.08, 1); g.add(fg);
  bg.renderOrder = 8; fg.renderOrder = 9;
  return { group: g, set(r) { fg.scale.x = Math.max(0.001, width * r); g.visible = r < 0.999; } };
}

// ---------- 생쥐 병사 ----------
export function createMouse(kind = 'mouse') {
  const big = kind === 'brute';
  const furC = big ? '#6e6878' : '#9a95a6';
  const mBody = unique(furC), mHead = unique(furC), mHelm = unique(big ? '#ffc23a' : '#e8343f');
  const fl = flasher([mBody, mHead, mHelm]);
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  rig.scale.setScalar(big ? 2.2 : 1.35);
  const body = part(G.sphere(1, 16, 12), mBody, { thick: 0.018 });
  body.scale.set(0.27, 0.32, 0.25); body.position.y = 0.48; rig.add(body);
  const belly = new THREE.Mesh(G.sphere(1, 12, 10), toon('#ddd6e6'));
  belly.scale.set(0.18, 0.22, 0.1); belly.position.set(0, 0.46, 0.17); rig.add(belly);
  const head = new THREE.Group(); head.position.y = 0.88; rig.add(head);
  head.add(part(G.sphere(0.26, 18, 14), mHead, { thick: 0.02 }));
  for (const s of [-1, 1]) {
    const ear = part(G.sphere(1, 16, 10), mHead, { thick: 0.016 });
    ear.scale.set(0.16, 0.16, 0.05); ear.position.set(s * 0.22, 0.2, -0.02); head.add(ear);
    const inner = new THREE.Mesh(G.sphere(1, 14, 8), toon('#f39bb0'));
    inner.scale.set(0.11, 0.11, 0.03); inner.position.set(s * 0.22, 0.2, 0.02); head.add(inner);
    const eye = new THREE.Mesh(G.sphere(0.05, 10, 8), toon('#ff2a3a'));
    eye.position.set(s * 0.1, 0.03, 0.22); head.add(eye);
    const pupil = new THREE.Mesh(G.sphere(0.025, 8, 6), toon('#1a1218')); pupil.position.set(s * 0.1, 0.03, 0.265); head.add(pupil);
    const brow = new THREE.Mesh(G.box(0.1, 0.022, 0.03), toon('#1a1218'));
    brow.position.set(s * 0.1, 0.1, 0.235); brow.rotation.z = s * 0.4; head.add(brow);
  }
  const snout = part(G.cone(0.1, 0.2, 12), mHead, { thick: 0.014 });
  snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.06, 0.28); head.add(snout);
  const nose = new THREE.Mesh(G.sphere(0.04, 8, 6), toon('#ff7d9a')); nose.position.set(0, -0.06, 0.38); head.add(nose);
  const helm = part(new THREE.SphereGeometry(0.28, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), mHelm, { thick: 0.016 });
  helm.position.y = 0.04; helm.rotation.x = -0.15; head.add(helm);
  if (big) {
    for (const s of [-1, 0, 1]) { const sp = part(G.cone(0.05, 0.16, 8), toon('#fff1c2'), { thick: 0.01 }); sp.position.set(s * 0.12, 0.31, 0); head.add(sp); }
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.12, 0.26, 0);
    const leg = part(G.capsule(0.06, 0.1), mBody, { thick: 0.012 }); leg.position.y = -0.1; hip.add(leg);
    const foot = new THREE.Mesh(G.sphere(1, 10, 8), toon('#f39bb0')); foot.scale.set(0.07, 0.04, 0.1); foot.position.set(0, -0.22, 0.03); hip.add(foot);
    rig.add(hip); legs.push(hip);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.24, 0.6, 0.02);
    const arm = part(G.capsule(0.05, 0.12), mBody, { thick: 0.012 }); arm.position.y = -0.1; sh.add(arm);
    rig.add(sh); arms.push(sh);
  }
  let parent = new THREE.Group(); parent.position.set(0, 0.32, -0.22); rig.add(parent);
  const tail = [];
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Group(); if (i) seg.position.y = 0.1;
    const c = new THREE.Mesh(G.cyl(0.022, 0.026, 0.11, 6), toon('#f39bb0')); c.position.y = 0.05; seg.add(c);
    parent.add(seg); tail.push(seg); parent = seg;
  }
  const bar = hpBar(big ? 1.1 : 0.7, big ? 2.75 : 1.75);
  root.add(bar.group);
  root.rotation.y = Math.PI; // 주인공 쪽(-z)을 바라본다
  let t = Math.random() * 6;
  return {
    root, bar, radius: big ? 0.9 : 0.5, flash: fl,
    update(dt, running) {
      t += dt; fl.update(dt);
      const ph = t * (big ? 9 : 13);
      const a = running ? Math.sin(ph) * 0.9 : 0;
      legs[0].rotation.x = a; legs[1].rotation.x = -a;
      arms[0].rotation.x = -a * 0.8 - 0.3; arms[1].rotation.x = a * 0.8 - 0.3;
      rig.position.y = running ? Math.abs(Math.sin(ph)) * 0.08 * rig.scale.y : 0;
      rig.rotation.x = running ? 0.15 : 0;
      head.rotation.z = Math.sin(ph) * 0.06;
      for (let i = 0; i < tail.length; i++) { tail[i].rotation.x = i === 0 ? -1.9 : 0.25; tail[i].rotation.z = Math.sin(t * 6 - i) * 0.35; }
    },
  };
}

// ---------- 로봇 청소기 졸개 ----------
export function createRobot() {
  const mBody = unique('#5b3fa8'), mTop = unique('#8f6be0');
  const fl = flasher([mBody, mTop]);
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const body = part(G.cyl(0.5, 0.52, 0.2, 28), mBody, { thick: 0.02 }); body.position.y = 0.16; rig.add(body);
  const top = part(G.cyl(0.42, 0.46, 0.08, 28), mTop, { thick: 0.012 }); top.position.y = 0.3; rig.add(top);
  const bump = new THREE.Mesh(G.torus(0.5, 0.05, 6, 28, Math.PI), toon('#2a2238')); bump.rotation.x = Math.PI / 2; bump.position.y = 0.14; rig.add(bump);
  const eye = new THREE.Mesh(G.box(0.36, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: '#ff2a3a' }));
  eye.position.set(0, 0.25, 0.44); rig.add(eye);
  const brushes = [];
  for (const s of [-1, 1]) {
    const b = new THREE.Group(); b.position.set(s * 0.36, 0.05, 0.3);
    for (let i = 0; i < 3; i++) { const bristle = new THREE.Mesh(G.box(0.3, 0.02, 0.04), toon('#ffd23f')); bristle.rotation.y = (i / 3) * Math.PI; b.add(bristle); }
    rig.add(b); brushes.push(b);
  }
  rig.scale.setScalar(1.3);
  const bar = hpBar(0.8, 1.05); root.add(bar.group);
  root.rotation.y = Math.PI;
  let t = 0;
  return {
    root, bar, radius: 0.7, flash: fl,
    update(dt) {
      t += dt; fl.update(dt);
      for (const b of brushes) b.rotation.y += dt * 18;
      rig.position.y = Math.abs(Math.sin(t * 20)) * 0.03;
      rig.rotation.z = Math.sin(t * 9) * 0.04;
    },
  };
}

// ---------- 청소기 대마왕 ----------
export function createBoss() {
  const mBase = unique('#e8394a'), mCan = unique('#7b3fd1'), mDark = unique('#2d2a3a');
  const fl = flasher([mBase, mCan, mDark], 0.35);
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  // 바닥 흡입구 + 이빨
  const base = part(G.box(3.4, 0.9, 1.6), mBase, { thick: 0.04 }); base.position.set(0, 0.7, 0.3); rig.add(base);
  const mouth = new THREE.Mesh(G.box(2.8, 0.35, 0.1), toon('#1a1722')); mouth.position.set(0, 0.55, 1.12); rig.add(mouth);
  for (let i = 0; i < 9; i++) {
    const tooth = new THREE.Mesh(G.cone(0.12, 0.26, 4), toon('#ffffff'));
    tooth.rotation.x = Math.PI; tooth.position.set(-1.2 + i * 0.3, 0.62, 1.15); rig.add(tooth);
  }
  for (const s of [-1, 1]) for (const z of [-0.3, 0.9]) {
    const w = part(G.cyl(0.38, 0.38, 0.3, 20), mDark, { thick: 0.03 }); w.rotation.z = Math.PI / 2; w.position.set(s * 1.75, 0.38, z); rig.add(w);
  }
  // 먼지통 몸체
  const can = part(G.cyl(1.15, 1.25, 2.4, 28), mCan, { thick: 0.045 }); can.position.set(0, 2.3, 0); rig.add(can);
  const win = new THREE.Mesh(G.cyl(0.75, 0.75, 1.2, 24, 1, true), new THREE.MeshToonMaterial({ color: '#cfeaff', transparent: true, opacity: 0.55 }));
  win.position.set(0, 2.0, 0.55); win.scale.z = 0.6; rig.add(win);
  for (let i = 0; i < 7; i++) { const d = new THREE.Mesh(G.sphere(0.12 + Math.random() * 0.12, 10, 8), toon('#9a8f8a')); d.position.set(-0.4 + Math.random() * 0.8, 1.6 + Math.random() * 0.4, 0.75); rig.add(d); }
  const lid = part(G.cyl(1.05, 1.18, 0.35, 28), mDark, { thick: 0.03 }); lid.position.set(0, 3.65, 0); rig.add(lid);
  const handle = part(G.cyl(0.12, 0.12, 1.6, 12), mDark, { thick: 0.03 }); handle.position.set(0, 4.5, -0.3); rig.add(handle);
  const grip = part(G.box(1.0, 0.25, 0.3), toon('#ffcf33'), { thick: 0.03 }); grip.position.set(0, 5.3, -0.3); rig.add(grip);
  // 화난 눈
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * 0.48, 3.0, 1.05);
    const white = part(G.box(0.62, 0.42, 0.12), toon('#ffffff'), { thick: 0.03 }); e.add(white);
    const pupil = new THREE.Mesh(G.box(0.22, 0.22, 0.06), new THREE.MeshBasicMaterial({ color: '#ff1830' })); pupil.position.z = 0.08; e.add(pupil);
    const brow = part(G.box(0.75, 0.16, 0.14), mDark, { thick: 0.02 }); brow.position.set(0, 0.32, 0.04); brow.rotation.z = s * -0.38; e.add(brow);
    rig.add(e); eyes.push(pupil);
  }
  // 호스 팔
  const hose = [];
  let parent = new THREE.Group(); parent.position.set(1.25, 2.6, 0.2); parent.rotation.z = -0.9; rig.add(parent);
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Group(); if (i) seg.position.y = 0.36;
    const ring = part(G.cyl(0.2, 0.2, 0.34, 14), i % 2 ? mDark : toon('#4a4560'), { thick: 0.02 }); ring.position.y = 0.17; seg.add(ring);
    parent.add(seg); hose.push(seg); parent = seg;
  }
  const nozzle = part(G.cone(0.4, 0.6, 16), mBase, { thick: 0.03 }); nozzle.position.y = 0.55; parent.add(nozzle);
  root.rotation.y = Math.PI;
  let t = 0;
  return {
    root, flash: fl, width: 3.6,
    update(dt, targetX) {
      t += dt; fl.update(dt);
      rig.position.y = Math.abs(Math.sin(t * 2.2)) * 0.12;
      rig.rotation.z = Math.sin(t * 1.3) * 0.03;
      for (let i = 0; i < hose.length; i++) hose[i].rotation.z = (i === 0 ? -0.9 : 0.28) + Math.sin(t * 2.4 - i * 0.6) * 0.12;
      const look = THREE.MathUtils.clamp(-(targetX - root.position.x) * 0.04, -0.08, 0.08);
      for (const p of eyes) p.position.x = look;
    },
  };
}

// ---------- 게이트 (도로 절반) ----------
export function createGateHalf(width) {
  const g = new THREE.Group();
  const panelMat = new THREE.MeshBasicMaterial({ color: '#3b8bff', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.25, 2.3), panelMat);
  panel.position.y = 1.35; panel.renderOrder = 4; g.add(panel);
  const postMat = unique('#1f58c9');
  for (const s of [-1, 1]) {
    const p = part(G.cyl(0.12, 0.14, 2.8, 12), postMat, { thick: 0.02 }); p.position.set(s * (width / 2 - 0.1), 1.4, 0); g.add(p);
    const cap = part(G.sphere(0.18, 12, 10), postMat, { thick: 0.02 }); cap.position.set(s * (width / 2 - 0.1), 2.85, 0); g.add(cap);
  }
  const beam = part(G.box(width - 0.2, 0.22, 0.22), postMat, { thick: 0.02 }); beam.position.y = 2.6; g.add(beam);
  const stripe = new THREE.Mesh(G.box(width - 0.3, 0.12, 0.24), toon('#ffd23f')); stripe.position.y = 2.6; stripe.visible = false; g.add(stripe);
  const label = new Label({ w: 512, h: 300, size: 150 });
  const lp = label.plane(width - 0.35, (width - 0.35) * 0.586); lp.position.set(0, 1.4, -0.02); lp.rotation.y = Math.PI; g.add(lp);
  return {
    group: g, label,
    setStyle(good, shootable) {
      panelMat.color.set(good ? '#3b8bff' : '#ff4d5e');
      postMat.color.set(good ? '#1f58c9' : '#b8262f');
      stripe.visible = shootable;
    },
    fade(a) { panelMat.opacity = 0.42 * a; lp.material.opacity = a; },
  };
}

// ---------- 무기 상자 ----------
export function createCrate() {
  const mWood = unique('#c98b4a'), mEdge = unique('#6d4524');
  const fl = flasher([mWood, mEdge]);
  const g = new THREE.Group();
  const box = part(G.box(1.5, 1.5, 1.5), mWood, { thick: 0.03 }); box.position.y = 0.75; g.add(box);
  for (const y of [0.08, 1.42]) for (const s of [-1, 1]) {
    const e = new THREE.Mesh(G.box(1.56, 0.14, 0.14), mEdge); e.position.set(0, y, s * 0.72); g.add(e);
    const e2 = new THREE.Mesh(G.box(0.14, 0.14, 1.56), mEdge); e2.position.set(s * 0.72, y, 0); g.add(e2);
  }
  const x1 = new THREE.Mesh(G.box(0.14, 1.9, 0.06), mEdge); x1.position.set(0, 0.75, -0.76); x1.rotation.z = 0.78; g.add(x1);
  const x2 = x1.clone(); x2.rotation.z = -0.78; g.add(x2);
  const label = new Label({ w: 256, h: 128, size: 92 });
  const sp = label.sprite(1.6, 0.8); sp.position.y = 2.0; g.add(sp);
  const icon = new THREE.Group(); icon.position.y = 3.0; g.add(icon);
  const ring = new THREE.Mesh(G.torus(0.6, 0.05, 6, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f' })); ring.rotation.x = Math.PI / 2; icon.add(ring);
  return { group: g, label, icon, flash: fl, hw: 0.8 };
}

// ---------- 벽 ----------
function hazardTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#ffcc2e'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#1e1e24';
  for (let x = -64; x < 256; x += 48) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 24, 64); g.lineTo(x + 88, 0); g.lineTo(x + 64, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
let HAZ = null;
export function createWall(width) {
  HAZ = HAZ || hazardTex();
  const mStone = unique('#8b93a7');
  const fl = flasher([mStone]);
  const g = new THREE.Group();
  const block = part(G.box(width, 1.7, 0.8), mStone, { thick: 0.03 }); block.position.y = 0.85; g.add(block);
  const tex = HAZ.clone(); tex.needsUpdate = true; tex.repeat.set(width / 2, 1);
  for (const y of [0.18, 1.52]) {
    const band = new THREE.Mesh(G.box(width + 0.02, 0.26, 0.82), toon('#ffffff', { map: tex })); band.position.y = y; g.add(band);
  }
  const label = new Label({ w: 256, h: 128, size: 96 });
  const lp = label.plane(Math.min(width * 0.6, 2.4), Math.min(width * 0.6, 2.4) * 0.5); lp.position.set(0, 0.86, -0.42); lp.rotation.y = Math.PI; g.add(lp);
  return { group: g, label, flash: fl };
}

// ---------- 폭발 드럼통 ----------
export function createBarrel() {
  const mRed = unique('#e8394a');
  const fl = flasher([mRed]);
  const g = new THREE.Group();
  const b = part(G.cyl(0.45, 0.45, 1.1, 18), mRed, { thick: 0.025 }); b.position.y = 0.55; g.add(b);
  for (const y of [0.2, 0.9]) { const r = new THREE.Mesh(G.cyl(0.47, 0.47, 0.08, 18), toon('#7a1a22')); r.position.y = y; g.add(r); }
  const band = new THREE.Mesh(G.cyl(0.46, 0.46, 0.22, 18), toon('#ffd23f')); band.position.y = 0.55; g.add(band);
  const label = new Label({ w: 256, h: 128, size: 92 });
  const sp = label.sprite(1.0, 0.5); sp.position.y = 1.5; g.add(sp);
  return { group: g, label, flash: fl };
}

// ---------- 생선 (체력 회복) / 동전 ----------
export function createFish() {
  const g = new THREE.Group();
  const body = part(G.sphere(1, 16, 12), toon('#4fa7ff'), { thick: 0.02 }); body.scale.set(0.42, 0.24, 0.16); g.add(body);
  const belly = new THREE.Mesh(G.sphere(1, 12, 8), toon('#d9f0ff')); belly.scale.set(0.34, 0.12, 0.14); belly.position.y = -0.07; g.add(belly);
  const tail = part(G.cone(0.2, 0.28, 3), toon('#ff8a3d'), { thick: 0.02 }); tail.rotation.z = Math.PI / 2; tail.position.x = -0.5; tail.scale.z = 0.4; g.add(tail);
  const eye = new THREE.Mesh(G.sphere(0.04, 8, 6), toon('#1d1418')); eye.position.set(0.25, 0.05, 0.13); g.add(eye);
  const glow = new THREE.Mesh(G.torus(0.6, 0.04, 6, 30), new THREE.MeshBasicMaterial({ color: '#7dffa8' })); glow.rotation.y = Math.PI / 2; g.add(glow);
  return g;
}
const COIN_GEO = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 18).rotateX(Math.PI / 2);
const COIN_MAT = new THREE.MeshToonMaterial({ color: '#ffcf33', emissive: '#7a5200', emissiveIntensity: 0.4 });
export function createCoin() { const m = new THREE.Mesh(COIN_GEO, COIN_MAT); return m; }

// ---------- 배경 ----------
function roadTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#cbc3d6'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(60,40,90,.06)'; g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
  g.strokeStyle = 'rgba(90,70,120,.18)'; g.lineWidth = 3;
  for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(124, 20, 8, 90); g.fillRect(124, 148, 8, 90);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// 한 구간의 배경: start ~ len+80 까지 깐다 (끝없이 달릴 때 다음 구간이 이어서 붙는다)
export const WORLD_TAIL = 110;
export function buildWorld(len, rnd, start = -40) {
  const world = new THREE.Group();
  const end = len + WORLD_TAIL, total = end - start;
  const g0 = start < 0 ? start - 160 : start; // 첫 구간은 메뉴 화면 뒤쪽까지 땅을 깐다
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, end - g0), toon('#9fd98a'));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, (g0 + end) / 2); ground.receiveShadow = true; world.add(ground);
  const rt = roadTexture(); rt.repeat.set(2, total / 4);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(8.4, total), new THREE.MeshToonMaterial({ map: rt }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, (start + end) / 2); road.receiveShadow = true; world.add(road);

  // 연석 (번갈아 색)
  const curbN = Math.ceil(total / 2);
  const curb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.35, 1.96), toon('#ffffff'), curbN * 2);
  const m = new THREE.Matrix4(), col = new THREE.Color(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
  let k = 0;
  for (let i = 0; i < curbN; i++) for (const s of [-1, 1]) {
    m.compose(new THREE.Vector3(s * 4.45, 0.17, start + i * 2 + 1), q, sc);
    curb.setMatrixAt(k, m); curb.setColorAt(k, col.set(i % 2 ? '#ff6f86' : '#fff4e6')); k++;
  }
  curb.receiveShadow = true; world.add(curb);

  // 나무, 집, 바위, 캣타워
  const trunks = [], crowns = [], houses = [], roofs = [], rocks = [], posts = [], decks = [];
  for (let z = start + 2; z < end - 3; z += 3 + rnd() * 3) {
    for (const s of [-1, 1]) {
      const x = s * (6.2 + rnd() * 14), zz = z + rnd() * 3, r = rnd();
      if (r < 0.5) { const h = 0.8 + rnd() * 1.2, sz = 1 + rnd() * 1.1; trunks.push([x, zz, h]); crowns.push([x, zz, h, sz]); }
      else if (r < 0.68) houses.push([x + s * 2, zz, 1.6 + rnd() * 1.6, rnd()]);
      else if (r < 0.88) rocks.push([x, zz, 0.4 + rnd() * 0.8]);
      else { posts.push([x, zz]); decks.push([x, zz]); }
    }
  }
  const inst = (geo, mat, arr, fn, colors) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, arr.length));
    arr.forEach((a, i) => { fn(a, m); im.setMatrixAt(i, m); if (colors) im.setColorAt(i, col.set(colors(a, i))); });
    im.count = arr.length; im.castShadow = true; im.receiveShadow = true; world.add(im); return im;
  };
  const greens = ['#6cc75f', '#58b85a', '#8fd36a', '#4fae6a'];
  inst(new THREE.CylinderGeometry(0.16, 0.22, 1, 8), toon('#8a5a3a'), trunks, ([x, z, h], mm) => mm.compose(new THREE.Vector3(x, h / 2, z), q, new THREE.Vector3(1, h, 1)));
  inst(new THREE.IcosahedronGeometry(1, 1), toon('#ffffff'), crowns, ([x, z, h, s], mm) => mm.compose(new THREE.Vector3(x, h + s * 0.8, z), q, new THREE.Vector3(s, s * 1.1, s)), (a, i) => greens[i % 4]);
  const pastel = ['#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#ffc6ff', '#ffadad'];
  inst(new THREE.BoxGeometry(1, 1, 1), toon('#ffffff'), houses, ([x, z, h], mm) => mm.compose(new THREE.Vector3(x, h / 2, z), q, new THREE.Vector3(2.2, h, 2.2)), (a, i) => pastel[i % 6]);
  const rq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4);
  const roofC = ['#e8576b', '#5b6ee1', '#f08a3c', '#3fae8c'];
  inst(new THREE.ConeGeometry(1, 1, 4), toon('#ffffff'), houses, ([x, z, h], mm) => mm.compose(new THREE.Vector3(x, h + 0.6, z), rq, new THREE.Vector3(1.85, 1.2, 1.85)), (a, i) => roofC[i % 4]);
  inst(new THREE.DodecahedronGeometry(1, 0), toon('#a7a3b8'), rocks, ([x, z, s], mm) => mm.compose(new THREE.Vector3(x, s * 0.4, z), q, new THREE.Vector3(s, s * 0.7, s)));
  inst(new THREE.CylinderGeometry(0.18, 0.18, 3, 10), toon('#e9d7b8'), posts, ([x, z], mm) => mm.compose(new THREE.Vector3(x, 1.5, z), q, sc));
  inst(new THREE.CylinderGeometry(0.9, 0.9, 0.22, 16), toon('#5b6ee1'), decks, ([x, z], mm) => mm.compose(new THREE.Vector3(x, 3.0, z), q, sc));

  // 울타리와 꽃
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, total), toon('#fff8ec'));
    rail.position.set(s * 5.3, 0.55, (start + end) / 2); rail.castShadow = true; world.add(rail);
    const rail2 = rail.clone(); rail2.position.y = 0.3; world.add(rail2);
  }
  const fposts = [];
  for (let z = start; z < end; z += 1.6) { fposts.push([-5.3, z]); fposts.push([5.3, z]); }
  inst(new THREE.BoxGeometry(0.16, 0.8, 0.16), toon('#fff8ec'), fposts, ([x, z], mm) => mm.compose(new THREE.Vector3(x, 0.4, z), q, sc));
  const flowers = [];
  for (let i = 0; i < total * 2.2; i++) flowers.push([(rnd() < 0.5 ? -1 : 1) * (5.7 + rnd() * 9), start + rnd() * total]);
  const fc = ['#ff8fab', '#ffd23f', '#ffffff', '#b28dff', '#ff9f43'];
  inst(new THREE.IcosahedronGeometry(0.13, 0), toon('#ffffff'), flowers, ([x, z], mm) => mm.compose(new THREE.Vector3(x, 0.12, z), q, sc), (a, i) => fc[i % 5]);
  const tufts = [];
  for (let i = 0; i < total * 1.5; i++) tufts.push([(rnd() < 0.5 ? -1 : 1) * (5.6 + rnd() * 16), start + rnd() * total, 0.5 + rnd() * 0.6]);
  inst(new THREE.ConeGeometry(0.18, 0.5, 5), toon('#6fbf5c'), tufts, ([x, z, s], mm) => mm.compose(new THREE.Vector3(x, 0.2 * s, z), q, new THREE.Vector3(s, s, s)));

  // 결승 경기장
  const arena = new THREE.Group(); arena.position.z = len;
  const ck = document.createElement('canvas'); ck.width = 256; ck.height = 32;
  const cg = ck.getContext('2d');
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { cg.fillStyle = (i + j) % 2 ? '#222' : '#fff'; cg.fillRect(i * 16, j * 16, 16, 16); }
  const ckt = new THREE.CanvasTexture(ck); ckt.colorSpace = THREE.SRGBColorSpace; ckt.magFilter = THREE.NearestFilter;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.05), new THREE.MeshBasicMaterial({ map: ckt }));
  line.rotation.x = -Math.PI / 2; line.position.y = 0.012; arena.add(line);
  for (const s of [-1, 1]) {
    const p = part(G.cyl(0.2, 0.2, 4, 12), toon('#ffd23f'), { thick: 0.03 }); p.position.set(s * 4.6, 2, 0); arena.add(p);
  }
  for (const s of [-1, 1]) {
    const flag = part(G.box(1.2, 0.7, 0.05), toon('#7b3fd1'), { thick: 0.02 });
    flag.position.set(s * 4.6 - s * 0.62, 3.6, 0); arena.add(flag);
  }
  world.add(arena);
  return world;
}

// 구름
export function createCloud(rnd) {
  const g = new THREE.Group();
  const mat = toon('#ffffff');
  for (let i = 0; i < 5; i++) {
    const s = 1 + rnd() * 1.4;
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), mat);
    b.position.set((i - 2) * 1.3 + rnd(), rnd() * 0.6, rnd());
    g.add(b);
  }
  return g;
}

// ---------- AI로 만든 3D 보스 (assets/models/boss.gltf.json) ----------
// 팔다리가 없어서 뼈대 없이 통째로 움직인다: 통통 튀기, 흔들기, 맞으면 번쩍, 던질 때 뒤로 젖혔다 숙이기
export function createBossGlb(gltf, { height = 4.4, yaw = 0 } = {}) {
  const src = gltf.scene.clone(true);
  src.rotation.y = yaw;
  const holder = new THREE.Group(); holder.add(src);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const size = box.getSize(new THREE.Vector3());
  const s = height / size.y;
  src.scale.multiplyScalar(s);
  holder.updateMatrixWorld(true);
  box.setFromObject(holder);
  src.position.x -= (box.min.x + box.max.x) / 2; src.position.z -= (box.min.z + box.max.z) / 2; src.position.y -= box.min.y;
  const mats = [];
  const meshes = [];
  src.traverse((o) => { if (o.isMesh) meshes.push(o); });
  meshes.forEach((o) => {
    const m = new THREE.MeshToonMaterial({ color: 0xffffff, map: o.material.map || null, emissive: 0x000000 });
    if (!o.material.map && o.material.color) m.color.copy(o.material.color);
    o.material = m; mats.push(m);
    o.castShadow = true;
    const ol = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ color: 0x2b1d1a, side: THREE.BackSide }));
    ol.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * 0.012;'); };
    o.add(ol);
  });
  const fl = flasher(mats, 0.35);
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig); rig.add(holder);
  root.rotation.y = Math.PI;
  let t = 0, lunge = 0;
  return {
    root, flash: fl, width: Math.min(4, (box.max.x - box.min.x) * 0.9),
    attack() { lunge = 1; },
    update(dt) {
      t += dt; fl.update(dt);
      lunge = Math.max(0, lunge - dt * 2.2);
      const l = Math.sin(lunge * Math.PI); // 0 → 1 → 0
      rig.position.y = Math.abs(Math.sin(t * 2.2)) * 0.12;
      rig.rotation.z = Math.sin(t * 1.3) * 0.04;
      rig.rotation.x = (lunge > 0.5 ? -l : l) * 0.25;
      const sq = 1 + Math.sin(t * 4.4) * 0.02;
      rig.scale.set(1 / sq, sq, 1 / sq);
    },
  };
}
