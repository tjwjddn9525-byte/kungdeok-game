// 카툰 셰이딩 재질, 외곽선, 글자 텍스처 같은 공용 도구
import * as THREE from 'three';

// 3단 명암 그라디언트
const GRAD = (() => {
  const data = new Uint8Array([90, 170, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const matCache = new Map();
export function toon(color, opts = {}) {
  const { unique, ...rest } = opts;
  const key = unique || rest.map || rest.emissive !== undefined || rest.transparent ? null : color;
  if (key !== null && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...rest });
  if (key !== null) matCache.set(key, m);
  return m;
}

// 외곽선: 법선 방향으로 부풀린 뒷면을 어둡게 그린다 (안개 지원)
export const FOG = { color: new THREE.Color(0xcfe9ff), near: 45, far: 100 }; // 멀리까지 보여서 생쥐 강이 길게 보이게
function outlineMaterial(thickness, color) {
  return new THREE.ShaderMaterial({
    uniforms: {
      thickness: { value: thickness },
      color: { value: new THREE.Color(color) },
      fogColor: { value: FOG.color },
      fogNear: { value: FOG.near },
      fogFar: { value: FOG.far },
    },
    vertexShader: `
      uniform float thickness;
      varying float vDepth;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        mv.xyz += n * thickness * (1.0 + -mv.z * 0.02);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 color; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
      varying float vDepth;
      void main() {
        float f = smoothstep(fogNear, fogFar, vDepth);
        gl_FragColor = vec4(mix(color, fogColor, f), 1.0);
      }`,
    side: THREE.BackSide,
  });
}
const OUTLINES = {};
export function outlineMat(thickness = 0.022, color = 0x2b1d1a) {
  const k = thickness + ':' + color;
  return OUTLINES[k] || (OUTLINES[k] = outlineMaterial(thickness, color));
}

// 메시 하나 만들고 그림자 + 외곽선까지 붙이는 헬퍼
export function part(geo, mat, { outline = true, thick = 0.022, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow;
  if (outline) {
    const o = new THREE.Mesh(geo, outlineMat(thick));
    o.raycast = () => {};
    m.add(o);
  }
  return m;
}

export const G = {
  sphere: (r = 1, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  cyl: (rt, rb, h, s = 16) => new THREE.CylinderGeometry(rt, rb, h, s),
  cone: (r, h, s = 12) => new THREE.ConeGeometry(r, h, s),
  capsule: (r, l) => new THREE.CapsuleGeometry(r, l, 6, 12),
  torus: (r, t, rs = 8, ts = 16, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc),
};

// 캔버스로 만든 글자 텍스처 (값이 바뀔 때만 다시 그림)
export class Label {
  constructor({ w = 256, h = 128, font = 'Black Han Sans', color = '#fff', stroke = '#1c1530', bg = null, size = 86 } = {}) {
    this.c = document.createElement('canvas');
    this.c.width = w; this.c.height = h;
    this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    Object.assign(this, { font, color, stroke, bg, size, text: null });
  }
  set(text, color) {
    text = String(text);
    if (text === this.text && (!color || color === this.color)) return;
    this.text = text; if (color) this.color = color;
    const { g, c } = this;
    g.clearRect(0, 0, c.width, c.height);
    if (this.bg) {
      g.fillStyle = this.bg;
      const r = c.height * 0.3;
      g.beginPath(); g.roundRect(4, 4, c.width - 8, c.height - 8, r); g.fill();
    }
    let size = this.size;
    g.font = `${size}px "${this.font}", "Jua", sans-serif`;
    while (g.measureText(text).width > c.width * 0.9 && size > 20) { size -= 4; g.font = `${size}px "${this.font}", "Jua", sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    if (this.stroke) { g.lineWidth = size * 0.2; g.strokeStyle = this.stroke; g.strokeText(text, c.width / 2, c.height / 2 + size * 0.04); }
    g.fillStyle = this.color; g.fillText(text, c.width / 2, c.height / 2 + size * 0.04);
    this.tex.needsUpdate = true;
  }
  // 위: 작은 글자, 아래: 큰 숫자
  lines(top, bottom) {
    const key = top + '|' + bottom;
    if (key === this.text) return;
    this.text = key;
    const { g, c } = this;
    g.clearRect(0, 0, c.width, c.height);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const draw = (t, size, y) => {
      g.font = `${size}px "${this.font}", "Jua", sans-serif`;
      while (g.measureText(t).width > c.width * 0.92 && size > 20) { size -= 4; g.font = `${size}px "${this.font}", "Jua", sans-serif`; }
      g.lineWidth = size * 0.18; g.strokeStyle = this.stroke; g.strokeText(t, c.width / 2, y);
      g.fillStyle = this.color; g.fillText(t, c.width / 2, y);
    };
    draw(top, c.height * 0.26, c.height * 0.24);
    draw(bottom, c.height * 0.56, c.height * 0.66);
    this.tex.needsUpdate = true;
  }
  sprite(scaleX, scaleY) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthWrite: false, transparent: true }));
    s.scale.set(scaleX, scaleY, 1);
    s.renderOrder = 10;
    return s;
  }
  plane(w, h) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false }));
    m.renderOrder = 5;
    return m;
  }
}

// 털 질감 텍스처 (구 UV 기준: u=0.25 가 정면)
export function furTexture(base, draw) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 256);
  // 잔털 얼룩
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 512, y = Math.random() * 256;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)';
    g.fillRect(x, y, 2 + Math.random() * 3, 1 + Math.random() * 6);
  }
  if (draw) draw(g, 512, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
