// 탈것: 보스를 쓰러뜨려 구간이 오를수록 더 센 탈것이 길에 나오고, 타면 탈것 무기가 같이 쏜다
import * as THREE from 'three';
import { toon, part, G, Label } from './toon.js';

// share: 탈것 무기 화력 = 지금 쿵 화력 × share, armor: 장갑 = 최대 체력 × armor
export const VEHICLES = [
  { key: 'kart', name: '골판지 카트', weapon: '쌍발 털실포', minLv: 1, share: 0.5, armor: 0.5, shot: 'yarn', rate: 9, speed: 34, pellets: 1, spread: 0, splash: 0, seatY: 0.31, seatZ: -0.15, camUp: 0.2 },
  { key: 'tank', name: '청소기 탱크', weapon: '먼지 대포', minLv: 2, share: 0.7, armor: 0.7, shot: 'shell', rate: 1.6, speed: 24, pellets: 1, spread: 0, splash: 2.2, seatY: 0.625, seatZ: -0.11, camUp: 0.3 },
  { key: 'mech', name: '참치캔 메카', weapon: '유도 미사일', minLv: 4, share: 0.9, armor: 0.85, shot: 'missile', rate: 3.4, speed: 17, pellets: 1, spread: 0, splash: 1.6, home: true, seatY: 1.09, seatZ: 0, camUp: 0.6 },
  { key: 'ufo', name: '냥냥 UFO', weapon: '삼중 레이저', minLv: 6, share: 1.0, armor: 1.0, shot: 'laser', rate: 8, speed: 50, pellets: 3, spread: 0.24, splash: 0, seatY: 1.06, seatZ: 0, camUp: 0.55 },
];

export function vehicleFor(level) {
  let v = null;
  for (const d of VEHICLES) if (level >= d.minLv) v = d;
  return v;
}

const uniq = (c, extra) => toon(c, { unique: true, emissive: 0x000000, ...extra });
function flasher(mats) {
  let f = 0;
  return {
    hit() { f = 1; },
    update(dt) {
      if (f <= 0) return;
      f = Math.max(0, f - dt * 6);
      for (const m of mats) m.emissive.setRGB(f * 0.9, f * 0.35, f * 0.35);
    },
  };
}
const muz = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
const glow = (c) => new THREE.MeshBasicMaterial({ color: c });

// ---------- 골판지 카트 ----------
function buildKart(g) {
  const mBox = uniq('#c98b4a'), mFlap = uniq('#b5773a');
  const body = part(G.box(1.7, 0.8, 2.0), mBox, { thick: 0.03 }); body.position.y = 0.68; g.add(body);
  for (const s of [-1, 1]) {
    const flap = part(G.box(0.06, 0.5, 1.9), mFlap, { thick: 0.02 }); flap.position.set(s * 0.98, 1.2, 0); flap.rotation.z = s * -0.55; g.add(flap);
  }
  const back = part(G.box(1.6, 0.45, 0.06), mFlap, { thick: 0.02 }); back.position.set(0, 1.18, -1.08); back.rotation.x = 0.5; g.add(back);
  const tape = new THREE.Mesh(G.box(1.72, 0.18, 0.04), toon('#efe0b0')); tape.position.set(0, 0.85, 1.01); g.add(tape);
  // 앞면 발바닥 스티커
  const pad = new THREE.Mesh(G.cyl(0.2, 0.2, 0.03, 20), toon('#ff6fae')); pad.rotation.x = Math.PI / 2; pad.position.set(0, 0.55, 1.02); g.add(pad);
  for (let i = 0; i < 3; i++) {
    const t = new THREE.Mesh(G.cyl(0.07, 0.07, 0.03, 12), toon('#ff6fae')); t.rotation.x = Math.PI / 2; t.position.set((i - 1) * 0.15, 0.8, 1.02); g.add(t);
  }
  const wheels = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sx * 0.92, 0.3, sz * 0.68); g.add(w);
    const tire = part(G.cyl(0.3, 0.3, 0.24, 18), toon('#3a3c4c'), { thick: 0.02 }); tire.rotation.z = Math.PI / 2; w.add(tire);
    const hub = new THREE.Mesh(G.cyl(0.13, 0.13, 0.26, 10), toon('#ffd23f')); hub.rotation.z = Math.PI / 2; w.add(hub);
    const spoke = new THREE.Mesh(G.box(0.27, 0.05, 0.42), toon('#ffd23f')); w.add(spoke);
    wheels.push(w);
  }
  // 양옆 털실포
  const muzzles = [];
  for (const s of [-1, 1]) {
    const gun = new THREE.Group(); gun.position.set(s * 0.98, 1.18, 0.55); g.add(gun);
    const drum = part(G.sphere(0.26, 16, 12), toon('#e8508a'), { thick: 0.02 }); gun.add(drum);
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(G.torus(0.26, 0.02, 4, 20), toon('#ffb0d0')); r.rotation.set(i * 0.9, i * 0.6, 0); gun.add(r); }
    const barrel = part(G.cyl(0.09, 0.11, 0.7, 14), toon('#5c5f73'), { thick: 0.02 }); barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.42; gun.add(barrel);
    const tip = new THREE.Mesh(G.cyl(0.12, 0.12, 0.08, 14), toon('#ff6fae')); tip.rotation.x = Math.PI / 2; tip.position.z = 0.78; gun.add(tip);
    muzzles.push(muz(gun, 0, 0, 0.85));
  }
  return {
    mats: [mBox, mFlap], muzzles, width: 2.1,
    update(dt, spd) { for (const w of wheels) w.rotation.x += dt * spd * 3.2; },
  };
}

// ---------- 청소기 탱크 (로봇청소기 위에 대포 두 문) ----------
function buildTank(g) {
  const mShell = uniq('#eef1f6'), mTrack = uniq('#3a3c4c');
  const body = part(G.cyl(1.12, 1.18, 0.52, 36), mShell, { thick: 0.03 }); body.position.y = 0.56; g.add(body);
  const top = new THREE.Mesh(G.cyl(0.92, 0.92, 0.04, 36), toon('#2f3242')); top.position.y = 0.83; g.add(top);
  const band = new THREE.Mesh(G.torus(1.15, 0.06, 8, 40), toon('#2ec4b6')); band.rotation.x = Math.PI / 2; band.position.y = 0.6; g.add(band);
  const eye = new THREE.Mesh(G.sphere(0.13, 14, 10), glow('#5cf2ff')); eye.position.set(0, 0.62, 1.12); g.add(eye);
  const btn = new THREE.Mesh(G.cyl(0.16, 0.16, 0.05, 20), glow('#7dffa8')); btn.position.set(0, 0.86, 0.62); g.add(btn);
  // 바퀴 궤도
  const cleats = [];
  for (const s of [-1, 1]) {
    const tr = part(G.box(0.42, 0.5, 2.2), mTrack, { thick: 0.025 }); tr.position.set(s * 1.25, 0.3, 0); g.add(tr);
    for (const z of [-0.8, 0, 0.8]) {
      const wh = new THREE.Mesh(G.cyl(0.19, 0.19, 0.44, 14), toon('#ffd23f')); wh.rotation.z = Math.PI / 2; wh.position.set(s * 1.25, 0.3, z); g.add(wh);
    }
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Mesh(G.box(0.46, 0.06, 0.12), toon('#23252f')); c.position.set(s * 1.25, 0.57, -1 + i * 0.33); g.add(c);
      cleats.push(c);
    }
  }
  // 대포 두 문
  const muzzles = [], barrels = [];
  for (const s of [-1, 1]) {
    const tur = new THREE.Group(); tur.position.set(s * 0.95, 1.0, 0.3); g.add(tur);
    const base = part(G.sphere(0.3, 16, 12), toon('#7b3fd1'), { thick: 0.02 }); base.scale.set(1, 0.8, 1.1); tur.add(base);
    const brl = new THREE.Group(); tur.add(brl);
    const b = part(G.cyl(0.13, 0.15, 1.1, 16), toon('#5c5f73'), { thick: 0.022 }); b.rotation.x = Math.PI / 2; b.position.z = 0.6; brl.add(b);
    const brake = part(G.cyl(0.2, 0.2, 0.18, 16), toon('#2f3242'), { thick: 0.02 }); brake.rotation.x = Math.PI / 2; brake.position.z = 1.15; brl.add(brake);
    barrels.push(brl);
    muzzles.push(muz(brl, 0, 0, 1.3));
  }
  let ct = 0;
  const kick = [0, 0];
  return {
    mats: [mShell, mTrack], muzzles, width: 2.6,
    kick(i) { kick[i] = 1; },
    update(dt, spd) {
      ct = (ct + dt * spd * 0.5) % 0.33;
      cleats.forEach((c, i) => { c.position.z = -1 + ((i % 7) * 0.33 + ct) % 2.1; });
      barrels.forEach((b, i) => { kick[i] = Math.max(0, kick[i] - dt * 6); b.position.z = -kick[i] * 0.25; });
    },
  };
}

// ---------- 참치캔 메카 (두 다리로 걷는 통조림 로봇) ----------
function buildMech(g) {
  const mCan = uniq('#d5dbe7'), mLeg = uniq('#5c5f73');
  const hips = new THREE.Group(); hips.position.y = 1.15; g.add(hips);
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.x = s * 0.55; hips.add(hip);
    const thigh = part(G.box(0.32, 0.65, 0.36), mLeg, { thick: 0.02 }); thigh.position.y = -0.3; hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.6; hip.add(knee);
    const kj = part(G.sphere(0.2, 12, 10), toon('#ffd23f'), { thick: 0.02 }); knee.add(kj);
    const shin = part(G.box(0.28, 0.55, 0.3), mLeg, { thick: 0.02 }); shin.position.y = -0.27; knee.add(shin);
    const foot = part(G.box(0.46, 0.14, 0.7), toon('#3a3c4c'), { thick: 0.02 }); foot.position.set(0, -0.52, 0.12); knee.add(foot);
    legs.push({ hip, knee });
  }
  const can = new THREE.Group(); can.position.y = 1.55; g.add(can);
  const body = part(G.cyl(0.92, 0.92, 0.95, 36), mCan, { thick: 0.03 }); can.add(body);
  const label = new THREE.Mesh(G.cyl(0.935, 0.935, 0.5, 36), toon('#3a7bd5')); can.add(label);
  for (const y of [-0.46, 0.46]) { const rim = new THREE.Mesh(G.torus(0.92, 0.05, 6, 36), toon('#aab3c5')); rim.rotation.x = Math.PI / 2; rim.position.y = y; can.add(rim); }
  // 라벨의 물고기 그림
  const fish = new THREE.Group(); fish.position.set(0, 0, 0.94); can.add(fish);
  const fb = new THREE.Mesh(G.sphere(0.16, 12, 8), toon('#ffd23f')); fb.scale.set(1.5, 0.8, 0.2); fish.add(fb);
  const ft = new THREE.Mesh(G.cone(0.13, 0.2, 3), toon('#ffd23f')); ft.rotation.z = Math.PI / 2; ft.scale.z = 0.2; ft.position.x = -0.3; fish.add(ft);
  // 어깨 미사일 상자
  const muzzles = [];
  for (const s of [-1, 1]) {
    const pod = new THREE.Group(); pod.position.set(s * 1.12, 0.55, 0); can.add(pod);
    const boxm = part(G.box(0.5, 0.5, 0.75), toon('#e8343f'), { thick: 0.025 }); pod.add(boxm);
    for (const [x, y] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]]) {
      const tip = new THREE.Mesh(G.cone(0.08, 0.18, 10), toon('#fff6e6')); tip.rotation.x = Math.PI / 2; tip.position.set(x, y, 0.42); pod.add(tip);
    }
    muzzles.push(muz(pod, 0, 0, 0.5));
  }
  let ph = 0;
  return {
    mats: [mCan, mLeg], muzzles, width: 2.4,
    update(dt, spd) {
      ph += dt * (spd > 0.5 ? spd * 1.1 : 0);
      const a = spd > 0.5 ? 1 : 0.15;
      legs.forEach((l, i) => {
        const p = ph + i * Math.PI;
        l.hip.rotation.x = Math.sin(p) * 0.55 * a;
        l.knee.rotation.x = Math.max(0, -Math.cos(p)) * 0.8 * a;
      });
      const bob = Math.abs(Math.cos(ph)) * 0.1 * a;
      hips.position.y = 1.15 - bob * 0.5;
      can.position.y = 1.55 - bob;
      can.rotation.z = Math.sin(ph) * 0.04 * a;
    },
  };
}

// ---------- 냥냥 UFO ----------
function buildUfo(g) {
  const mHull = uniq('#8a5be8'), mTop = uniq('#c7b6ff');
  const ship = new THREE.Group(); ship.position.y = 1.2; g.add(ship);
  const lower = part(G.cyl(1.55, 0.7, 0.42, 40), mHull, { thick: 0.03 }); ship.add(lower);
  const upper = part(G.cyl(0.95, 1.5, 0.22, 40), mTop, { thick: 0.025 }); upper.position.y = 0.3; ship.add(upper);
  const rim = new THREE.Mesh(G.torus(1.55, 0.07, 8, 48), toon('#ffd23f')); rim.rotation.x = Math.PI / 2; rim.position.y = 0.18; ship.add(rim);
  // 고양이 귀
  for (const s of [-1, 1]) {
    const ear = part(G.cone(0.32, 0.55, 4), mHull, { thick: 0.025 }); ear.position.set(s * 0.95, 0.62, -0.55); ear.rotation.set(-0.25, Math.PI / 4, s * -0.3); ship.add(ear);
  }
  // 둘레 불빛
  const lights = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const l = new THREE.Mesh(G.sphere(0.09, 8, 6), glow('#ffffff')); l.position.set(Math.sin(a) * 1.42, 0.02, Math.cos(a) * 1.42); ship.add(l);
    lights.push(l);
  }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.0, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#fff3a0', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = 0.5; beam.renderOrder = 3; g.add(beam);
  const muzzles = [];
  for (const [x, z] of [[-0.95, 1.15], [0, 1.5], [0.95, 1.15]]) {
    const em = part(G.cyl(0.1, 0.14, 0.4, 12), toon('#3a3c4c'), { thick: 0.02 }); em.rotation.x = Math.PI / 2; em.position.set(x, -0.05, z); ship.add(em);
    const tip = new THREE.Mesh(G.sphere(0.09, 10, 8), glow('#ff3b5f')); tip.position.set(x, -0.05, z + 0.22); ship.add(tip);
    muzzles.push(muz(ship, x, -0.05, z + 0.3));
  }
  const cols = ['#ff5a6e', '#ffd23f', '#7dffa8', '#5cf2ff'];
  let t = 0;
  return {
    mats: [mHull, mTop], muzzles, width: 3.0, volley: true,
    update(dt) {
      t += dt;
      ship.position.y = 1.2 + Math.sin(t * 3) * 0.08;
      ship.rotation.z = Math.sin(t * 1.7) * 0.03;
      lights.forEach((l, i) => l.material.color.set(cols[(i + Math.floor(t * 6)) % 4]));
      beam.material.opacity = 0.16 + Math.sin(t * 8) * 0.05;
    },
  };
}

const BUILDERS = { kart: buildKart, tank: buildTank, mech: buildMech, ufo: buildUfo };

// 쿵(0.85배 크기)과 어울리는 크기. seatY/seatZ는 이 배율을 곱한 값
const VSCALE = 0.75;
export function createVehicle(def) {
  const root = new THREE.Group();
  const body = new THREE.Group(); body.scale.setScalar(VSCALE); root.add(body);
  const v = BUILDERS[def.key](body);
  v.width *= VSCALE;
  const blob = new THREE.Mesh(new THREE.CircleGeometry(v.width * 0.6, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; root.add(blob);
  const fl = flasher(v.mats);
  let shot = 0;
  return {
    def, root, width: v.width, muzzles: v.muzzles, volley: !!v.volley, flash: fl,
    // 다음에 쏠 총구 (번갈아 쏜다)
    nextMuzzle() { const i = shot++ % v.muzzles.length; v.kick?.(i); return v.muzzles[i]; },
    update(dt, spd = 0) { v.update(dt, spd); fl.update(dt); },
  };
}

// 길에 세워 둔 탈것: 빛나는 받침 + 이름표
export function createVehiclePickup(def) {
  const g = new THREE.Group();
  const v = createVehicle(def);
  g.add(v.root);
  const pad = new THREE.Mesh(new THREE.RingGeometry(v.width * 0.62, v.width * 0.72, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.85, depthWrite: false }));
  pad.position.y = 0.03; pad.renderOrder = 2; g.add(pad);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(v.width * 0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.18, depthWrite: false }));
  disc.position.y = 0.025; g.add(disc);
  const label = new Label({ w: 512, h: 160, size: 70, bg: 'rgba(42,29,61,0.88)', color: '#ffcf33', stroke: null });
  label.set(`탈것 · ${def.name}`);
  const sp = label.sprite(2.6, 0.82); sp.position.y = def.key === 'kart' ? 2.0 : 2.6; g.add(sp);
  return { group: g, vehicle: v, pad, label: sp };
}
