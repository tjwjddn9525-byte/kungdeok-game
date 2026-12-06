// 오프라인 실행용 서비스 워커: 처음 열 때 게임 파일을 저장해 두고, 다음부터는 저장본을 먼저 보여 준다.
// 새 버전은 뒤에서 받아 두었다가 다음 실행 때 쓴다. 파일을 바꿔 배포하면 VERSION을 올린다.
const VERSION = 'rungun-v10';
const CORE = [
  './', 'index.html', 'manifest.webmanifest',
  'js/main.js', 'js/army.js', 'js/audio.js', 'js/cat.js', 'js/fx.js', 'js/glbcat.js', 'js/missions.js', 'js/models.js',
  'js/rank.js', 'js/swarm.js', 'js/toon.js', 'js/vehicles.js', 'js/weapons.js',
  'vendor/three.module.min.js', 'vendor/addons/loaders/GLTFLoader.js', 'vendor/addons/utils/BufferGeometryUtils.js',
  'assets/kung_2_L.png', 'assets/nodeok_2_L.png', 'assets/models/kung.gltf.json', 'assets/models/boss.gltf.json',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== self.location.origin && !font) return;
  // 저장본을 먼저 주고, 뒤에서 새로 받아 저장본을 갈아 둔다
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: !font });
    const net = fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (req.mode === 'navigate' ? c.match('index.html') : Response.error());
  }));
});
