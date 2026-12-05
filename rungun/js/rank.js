// 친구 순위표: 아티팩트 링크로 열었을 때만 켜진다 (공유 저장소 db). 그 밖에서는 조용히 숨는다
const NAME_KEY = 'kungdeok_rungun_name';
const TOP = 20;

const st = { on: false, rows: [], uid: null, myBest: 0, canWrite: true, stale: false };
let db = null, onChange = () => {}, writing = Promise.resolve();

export function rankState() { return st; }

export function getName() {
  let n = '';
  try { n = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* 저장소 없음 */ }
  if (!n) { n = `냥이${Math.floor(1000 + Math.random() * 9000)}`; setName(n); }
  return n;
}
export function setName(n) {
  n = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 10);
  try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* 무시 */ }
  return n;
}

// 저장된 값은 다른 사람이 쓴 것이니 모양을 확인하고 쓴다
function clean(doc) {
  const d = doc.data() || {};
  const score = Number(d.score);
  if (!Number.isFinite(score) || score < 0) return null;
  return { id: doc.id, name: typeof d.name === 'string' ? d.name.slice(0, 10) : '이름 없음', score: Math.floor(score), phase: Number.isFinite(Number(d.phase)) ? Math.floor(Number(d.phase)) : 0 };
}

export async function initRank(cb) {
  onChange = cb;
  if (!window.claude || typeof window.claude.use !== 'function') return;
  const [d, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]).catch(() => [null, null]);
  if (!d || !u) return;
  const uid = await u.id().catch(() => null);
  if (!uid) return;
  db = d; st.uid = uid; st.on = true;
  try { const w = await u.can?.('data.write'); if (w === false) st.canWrite = false; } catch (e) { /* 모름: 일단 써 본다 */ }
  onChange();
  // 불러오기가 10초 넘게 걸리면 '불러오는 중'을 알린다
  const timer = setTimeout(() => { st.stale = true; onChange(); }, 10000);
  db.collection('scores').orderBy('score', 'desc').limit(TOP).onSnapshot((snap) => {
    st.rows = snap.docs.map(clean).filter(Boolean);
    const me = st.rows.find((r) => r.id === uid);
    if (me) st.myBest = Math.max(st.myBest, me.score);
    if (!snap.metadata.fromCache) { clearTimeout(timer); st.stale = false; }
    onChange();
  }, () => { clearTimeout(timer); st.stale = false; onChange(); });
  try {
    const mine = await db.doc(`scores/${uid}`).get();
    if (mine.exists) { const r = clean(mine); if (r) st.myBest = Math.max(st.myBest, r.score); }
  } catch (e) { /* 다음에 다시 */ }
}

// 내 최고 점수보다 높을 때만 올린다 (한 번에 하나씩)
export function submitScore(score, phase) {
  if (!st.on || !st.canWrite || !(score > st.myBest)) return;
  st.myBest = score;
  const body = { name: getName(), score, phase, at: Date.now() };
  writing = writing.then(() => db.doc(`scores/${st.uid}`).set(body)).catch((e) => {
    if (e && (e.code === 'invalid_argument' || e.code === 'not_granted')) st.canWrite = false;
    onChange();
  });
}
// 닉네임만 바꿨을 때 이미 올린 기록의 이름도 바꾼다
export function renameMine() {
  if (!st.on || !st.canWrite || !st.myBest) return;
  const name = getName();
  writing = writing.then(() => db.doc(`scores/${st.uid}`).update({ name })).catch(() => {});
}

// 순위 목록을 그린다 (이름은 남이 쓴 글자라 textContent로만)
export function renderRank(box, { limit = 5, highlight = true } = {}) {
  box.textContent = '';
  if (!st.rows.length) {
    const p = document.createElement('div'); p.className = 'rk-empty';
    p.textContent = st.stale ? '순위를 불러오는 중이에요…' : '아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!';
    box.appendChild(p);
    return;
  }
  const myIdx = st.rows.findIndex((r) => r.id === st.uid);
  const list = st.rows.slice(0, limit);
  if (highlight && myIdx >= limit) list.push(st.rows[myIdx]);
  for (const r of list) {
    const i = st.rows.indexOf(r);
    const row = document.createElement('div');
    row.className = 'rk-row' + (r.id === st.uid ? ' me' : '') + (i < 3 ? ` top${i + 1}` : '');
    const a = document.createElement('span'); a.className = 'rk-n'; a.textContent = i + 1;
    const b = document.createElement('span'); b.className = 'rk-name'; b.textContent = r.name + (r.id === st.uid ? ' (나)' : '');
    const c = document.createElement('span'); c.className = 'rk-s'; c.textContent = `${r.score.toLocaleString()}점`;
    row.append(a, b, c);
    box.appendChild(row);
  }
}
export function myRank() {
  const i = st.rows.findIndex((r) => r.id === st.uid);
  return i < 0 ? null : i + 1;
}
