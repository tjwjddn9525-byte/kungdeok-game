// 파티클, 발사체 묶음 그리기, 총구 섬광, 폭발 고리
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

// 같은 모양 여러 개를 한 번에 그리는 풀
export class InstPool {
  constructor(scene, geo, mat, max) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.max = max; this.items = [];
    scene.add(this.mesh);
  }
  add(o) { if (this.items.length < this.max) this.items.push(o); return o; }
  clear() { this.items.length = 0; this.mesh.count = 0; }
  flush(colorFn) {
    const it = this.items;
    for (let i = 0; i < it.length; i++) {
      const o = it[i];
      _e.set(o.rx || 0, o.ry || 0, o.rz || 0); _q.setFromEuler(_e);
      const sc = o.s === undefined ? 1 : o.s;
      _s.set(sc * (o.sx || 1), sc * (o.sy || 1), sc * (o.sz || 1));
      _m.compose(o.p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
      if (colorFn) this.mesh.setColorAt(i, colorFn(o, _c));
    }
    this.mesh.count = it.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (colorFn && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class Particles {
  constructor(scene) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
    this.pool = new InstPool(scene, new THREE.IcosahedronGeometry(1, 0), mat, 700);
    this.pool.mesh.setColorAt(0, new THREE.Color());
    this.pool.mesh.renderOrder = 6;
  }
  emit(pos, { n = 8, color = '#fff', speed = 4, up = 2, size = 0.12, life = 0.6, grav = 9, spread = 1, drag = 0 } = {}) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
      this.pool.add({
        p: pos.clone(), v: new THREE.Vector3(Math.cos(a) * speed * r, up * (0.4 + Math.random()), Math.sin(a) * speed * r),
        s: size * (0.6 + Math.random() * 0.8), s0: 0, life, max: life, grav, drag, col: c, rx: Math.random() * 6, ry: Math.random() * 6,
      });
    }
  }
  update(dt) {
    const it = this.pool.items;
    for (let i = it.length - 1; i >= 0; i--) {
      const o = it[i];
      o.life -= dt;
      if (o.life <= 0) { it[i] = it[it.length - 1]; it.pop(); continue; }
      o.v.y -= o.grav * dt;
      if (o.drag) o.v.multiplyScalar(1 - o.drag * dt);
      o.p.addScaledVector(o.v, dt);
      if (o.p.y < 0.05) { o.p.y = 0.05; o.v.y *= -0.35; o.v.x *= 0.7; o.v.z *= 0.7; }
      if (!o.s0) o.s0 = o.s;
      o.s = o.s0 * Math.min(1, o.life / o.max * 1.6);
      o.rx += dt * 5;
    }
    this.pool.flush((o, c) => c.copy(o.col));
  }
}

// 총구 섬광
function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(0.35, 'rgba(255,220,120,.9)'); r.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const FLASH_TEX = flashTexture();
export function createMuzzleFlash() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: FLASH_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.visible = false; s.renderOrder = 7;
  return s;
}
export { FLASH_TEX };

// 폭발 고리
export class Rings {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.geo = new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2);
  }
  add(pos, { color = '#fff3b0', size = 2.5, life = 0.45 } = {}) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos); m.position.y = Math.max(0.06, pos.y); m.renderOrder = 6;
    this.scene.add(m); this.list.push({ m, t: 0, life, size });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i]; r.t += dt;
      const k = r.t / r.life;
      r.m.scale.setScalar(0.2 + k * r.size);
      r.m.material.opacity = 1 - k;
      if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.list.splice(i, 1); }
    }
  }
  clear() { for (const r of this.list) this.scene.remove(r.m); this.list.length = 0; }
}
