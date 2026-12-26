/* 오운완 — utils, storage (+ migrations), domain helpers. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* 오운완 (formerly IRON LOG) — app logic. Storage keys keep the ironlog_ prefix so existing records carry over. */

/* =====================================================================
   1. utils
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const toKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d); };
const today = () => toKey(new Date());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const r1 = n => Math.round(n * 10) / 10;
const trimNum = n => String(+(+n).toFixed(2));
const fmtInt = n => Math.round(n || 0).toLocaleString('ko-KR');
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const LB = 0.45359237;
const toKg = (w, u) => (u === 'lb' ? w * LB : w);
const fromKg = (kg, u) => (u === 'lb' ? kg / LB : kg);
const norm = s => String(s || '').toLowerCase().replace(/[\s·()\/\-]/g, '');
/* 초성 search: "ㄹㄱㅇㅅㅌㅅ" matches "레그 익스텐션" */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const chosung = s => Array.from(norm(s)).map(c => { const k = c.charCodeAt(0) - 0xAC00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join('');
const isChoQuery = q => q.length > 0 && Array.from(q).every(c => CHO.includes(c));
function matchQ(text, q) { if (!q) return true; const t = norm(text); return t.includes(q) || (isChoQuery(q) && chosung(text).includes(q)); }
const mcls = m => 'm-' + (MKEY[m] || 'full');
const mName = m => (m === '다리' ? '하체' : m);
const mtag = m => `<span class="mtag ${mcls(m)}">${esc(mName(m))}</span>`;
const fmtSec = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
function dateLabel(k) {
  const t = today();
  if (k === t) return '오늘';
  if (k === addDays(t, -1)) return '어제';
  if (k === addDays(t, 1)) return '내일';
  const d = fromKey(k);
  return `${d.getMonth() + 1}/${d.getDate()} (${WD[d.getDay()]})`;
}
const shortDate = k => { const d = fromKey(k); return `${d.getMonth() + 1}/${d.getDate()}`; };
const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);

/* =====================================================================
   2. storage (v2) + migration from the earlier single-file version
   ===================================================================== */
/* the diet tab is hidden for now; its code and saved meals stay so it can come back */
const SHOW_DIET = false;
const KEY = 'ironlog_v2';
const PHOTO_KEY = 'ironlog_photos_v2';
const DEFAULTS = () => ({
  v: 2,
  settings: { unit: 'kg', goals: { kcal: 2200, p: 140, c: 250, f: 60 }, bw: null, rest: 90, autoRest: true, theme: 'auto', notify: true },
  customEq: [], customFoods: [], fav: [], eqUnit: {}, recentFoods: [], days: {}, inbody: [], routines: [], prog: null,
  timer: { endAt: null, dur: 90, paused: null },
});
let DB;
let PHOTOS = {};
let LOAD_BROKEN = null;

function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

function load() {
  const raw = lsGet(KEY);
  if (raw) {
    try {
      const d = JSON.parse(raw);
      // keep the defaults' nested objects before merging: Object.assign(def, d) would replace them with the stored ones
      const def = DEFAULTS(), defSettings = def.settings, defTimer = def.timer;
      DB = Object.assign(def, d);
      DB.settings = Object.assign(defSettings, d.settings || {});
      DB.settings.goals = Object.assign(DEFAULTS().settings.goals, (d.settings || {}).goals || {});
      DB.timer = Object.assign(defTimer, d.timer || {});
    } catch (e) {
      // unreadable store: keep the original under its own key before anything can save over it
      LOAD_BROKEN = 'ironlog_v2_broken_' + Date.now(); lsSet(LOAD_BROKEN, raw); DB = DEFAULTS();
    }
  } else {
    DB = DEFAULTS();
    migrateV1();
    save();
  }
  try { PHOTOS = JSON.parse(lsGet(PHOTO_KEY) || '{}') || {}; } catch (e) { PHOTOS = {}; }
  // dumbbell pullover was filed under 등 at first; it's done on chest days
  for (const d of Object.values(DB.days || {})) for (const s of d.sets || []) if (s.eq === 'fw-db-pullover' && s.m === '등') s.m = '가슴';
  // arm equipment once mis-filed: "바이셉스컬" caught by the 스컬 (skull crusher) rule, arm moves filed under 어깨
  {
    const ARM = new Set(['바이셉 컬', '트라이셉 익스텐션', '트라이셉 딥']);
    const fix = e => {
      let ch = false;
      if (e.type === '트라이셉 익스텐션' && /바이셉|이두/.test(e.name || '') && !/트라이셉|삼두/.test(e.name || '')) { e.type = '바이셉 컬'; ch = true; }
      if (ARM.has(e.type) && e.m !== '팔') { e.m = '팔'; ch = true; }
      if (e.type === '랫 풀다운' && /암\s*풀다운|스트레이트\s*암/.test(e.name || '')) { e.type = '풀오버'; ch = true; } // straight-arm pulldown isn't a lat pulldown
      return ch;
    };
    const fixed = new Map();
    for (const e of DB.customEq || []) if (fix(e)) fixed.set(e.id, e);
    for (const d of Object.values(DB.days || {})) for (const s of d.sets || []) {
      const e = fixed.get(s.eq); if (e) { s.type = e.type; s.m = e.m; }
    }
  }
}

function migrateV1() {
  const j = k => { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } };
  const old = j('ironlog_data_v1');
  const goals = j('ironlog_goals_v1');
  const ceq = j('ironlog_custom_eq_v1');
  const ib = j('ironlog_inbody_v1');
  const rest = parseInt(lsGet('ironlog_rest_dur_v1'), 10);
  const unit = lsGet('ironlog_unit_v1');
  if (goals) Object.assign(DB.settings.goals, goals);
  if (rest > 0) DB.settings.rest = rest;
  if (unit === 'kg' || unit === 'lb') DB.settings.unit = unit;
  if (Array.isArray(ceq)) {
    DB.customEq = ceq.map(e => {
      const m = e.m === '프리웨이트' ? ((TYPE_INFO[e.type] || {}).m || '전신') : (e.m || '전신');
      return { id: e.id, name: e.name, brand: e.brand || '내 기구', m, type: e.type || inferType(e.name, m) || e.name, custom: true };
    });
  }
  if (old && typeof old === 'object') {
    for (const k of Object.keys(old)) {
      const o = old[k] || {};
      const sets = (o.workouts || []).map(w => {
        const t = w.type || inferType(w.name, w.m) || w.name;
        const m = w.m === '프리웨이트' ? ((TYPE_INFO[t] || {}).m || '전신') : w.m;
        const u = w.unit || 'kg';
        return { id: uid(), eq: w.eqId, name: w.name, brand: w.brand, m, type: t, w: +w.weight || 0, u, kg: w.weightKg != null ? w.weightKg : toKg(+w.weight || 0, u), r: +w.reps || 0, t: w.t || 0 };
      });
      const meals = (o.meals || []).map(m => ({ id: uid(), name: m.n, slot: '간식', qty: 1, mode: 'srv', k: m.k, p: m.p, c: m.c, f: m.f, t: m.t || 0 }));
      const done = (o.doneMuscles || []).filter(m => m !== '프리웨이트');
      if (sets.length || meals.length || done.length) DB.days[k] = { sets, meals, done };
    }
  }
  if (Array.isArray(ib)) {
    DB.inbody = ib.map(e => {
      const id = 'ib' + uid();
      if (e.photo) PHOTOS[id] = e.photo;
      return { id, date: e.date, weight: e.weight, muscle: e.muscle, fatKg: e.fatKg, fatPct: e.fatPct, hasPhoto: !!e.photo };
    });
    savePhotos();
  }
}

let _cache = {};
function bump() { _cache = {}; }
function memo(key, fn) { if (!(key in _cache)) _cache[key] = fn(); return _cache[key]; }
let SAVE_FAIL = false;
function save() {
  bump();
  const ok = lsSet(KEY, JSON.stringify(DB));
  // a failed save stays on screen until one works: the record exists only in memory and closing the app loses it
  if (ok !== !SAVE_FAIL) { SAVE_FAIL = !ok; const b = document.getElementById('savefail'); if (b) b.classList.toggle('hidden', ok); }
  if (!ok) toast('저장이 안 됐어요 — 화면 위 안내를 봐 주세요');
  return ok;
}
/* InBody result photos: kept in memory for drawing, stored in IndexedDB (key 'ib:<id>'); localStorage's ~5 MB filled up with a few photos */
let photoSync = Promise.resolve(), photosReady = null;
function savePhotos() {
  // runs after the startup load of stored photos, so a full sync can never wipe photos not yet read into memory
  photoSync = photoSync.then(() => photosReady).then(async () => {
    const snap = Object.assign({}, PHOTOS);
    const keys = (await eyeTx('readonly', st => st.getAllKeys())) || [];
    for (const k of keys) if (String(k).startsWith('ib:') && !(String(k).slice(3) in snap)) await eyeTx('readwrite', st => st.delete(k));
    for (const [id, u] of Object.entries(snap)) await eyeTx('readwrite', st => st.put(u, 'ib:' + id));
  }).catch(() => toast('인바디 사진을 저장하지 못했어요'));
  return true;
}
async function photosBoot() {
  try {
    // old localStorage photos move to IndexedDB; the original is removed only after every photo reads back intact
    // (a failure or the app closing midway leaves it in place, and the next start tries again)
    if (lsGet(PHOTO_KEY) && Object.keys(PHOTOS).length) {
      const ids = Object.keys(PHOTOS);
      for (const id of ids) await eyeTx('readwrite', st => st.put(PHOTOS[id], 'ib:' + id));
      let ok = true;
      for (const id of ids) { const back = await eyeTx('readonly', st => st.get('ib:' + id)); if (back !== PHOTOS[id]) { ok = false; break; } }
      if (ok) try { localStorage.removeItem(PHOTO_KEY); } catch (e) {}
    }
    const keys = (await eyeTx('readonly', st => st.getAllKeys())) || [];
    let n = 0;
    for (const k of keys) if (String(k).startsWith('ib:')) { const id = String(k).slice(3); if (!PHOTOS[id]) { PHOTOS[id] = await eyeTx('readonly', st => st.get(k)); n++; } }
    if (n && state.tab === 'body') render();
  } catch (e) {}
}

const EMPTY_DAY = Object.freeze({ sets: [], meals: [], done: [], check: {} });
function dayRO(k) { return DB.days[k] || EMPTY_DAY; }
function day(k) {
  if (!DB.days[k]) DB.days[k] = { sets: [], meals: [], done: [], check: {} };
  const d = DB.days[k];
  d.sets = d.sets || []; d.meals = d.meals || []; d.done = d.done || []; d.check = d.check || {};
  return d;
}

/* =====================================================================
   3. domain helpers
   ===================================================================== */
function allEq() {
  return memo('allEq', () => BUILTIN_EQ.concat(DB.customEq.map(e => Object.assign({}, e, { kind: e.m === '유산소' ? 'cardio' : 'custom', custom: true }))));
}
function eqById(id) {
  return memo('eqMap', () => { const m = {}; for (const e of allEq()) m[e.id] = e; return m; })[id];
}
const typeOfEq = e => e.type || inferType(e.name, e.m) || e.name;
const isCardioType = t => !!(TYPE_INFO[t] && TYPE_INFO[t].cardio);
const isCardioSet = s => s.mins != null || isCardioType(s.type);
const unitFor = eqId => DB.eqUnit[eqId] || DB.settings.unit || 'kg';
const setKg = s => (s.kg != null ? s.kg : toKg(+s.w || 0, s.u || 'kg'));
// Epley estimate. Reps capped at 15 — estimates get unreliable beyond that.
const e1rm = (kg, r) => (kg > 0 ? kg * (1 + Math.min(r, 15) / 30) : 0);
const isAssist = e => !!e && (/^(lf-assist|nw-chindip|hs-nordic)$/.test(e.id || e.eq || '') || /어시스트|assist|보조/i.test(e.name || ''));
// assisted machines record the help: the load moved is bodyweight − help (75 kg if no weight is known)
const setE1 = s => isAssist(s) ? e1rm(Math.max(1, (latestBodyweightSafe() || 75) - setKg(s)), +s.r || 0) : e1rm(setKg(s), +s.r || 0);
const latestBodyweightSafe = () => { try { return latestBodyweight(); } catch (e) { return null; } };
const fmtSetW = s => (+s.w > 0 ? `${trimNum(s.w)}${s.u || 'kg'}` : '맨몸');
const paceOf = s => { const p = s.mins / s.km, m = Math.floor(p), sec = Math.round((p - m) * 60); return sec === 60 ? `${m + 1}′00″` : `${m}′${String(sec).padStart(2, '0')}″`; };
const fmtSetFull = s => isCardioSet(s)
  ? `${s.sport ? `${s.sport} ` : ''}${trimNum(s.mins)}분${s.km ? ` · ${trimNum(s.km)}km` : ''}${s.km >= 0.5 && s.mins && /러닝|걷기/.test(s.sport || '') ? ` · ${paceOf(s)}/km` : ''}${s.hr ? ` · 심박 ${s.hr[0]}` : ''}${s.kcal ? ` · ${fmtInt(s.kcal)}kcal` : ''}${s.src === 'watch' ? ' · 워치' : s.src === 'phone' ? ' · 폰' : ''}`
  : `${fmtSetW(s)} × ${s.rR != null ? `왼${s.rL}/오${s.rR}` : s.r}${s.u === 'lb' && +s.w > 0 ? ` (${r1(setKg(s))}kg)` : ''}`;

function allSets() {
  return memo('allSets', () => {
    const out = [];
    for (const k of Object.keys(DB.days).sort()) {
      for (const s of (DB.days[k].sets || [])) out.push(Object.assign({ date: k }, s));
    }
    return out;
  });
}
function setsBetween(a, b) { return allSets().filter(s => s.date >= a && s.date <= b); }

/* best set (by e1RM, then reps for bodyweight) */
function better(a, b) {
  if (!b) return true;
  const ea = setE1(a), eb = setE1(b);
  if (ea !== eb) return ea > eb;
  return (+a.r || 0) > (+b.r || 0);
}
function prOfEq(eqId) {
  return memo('pr:' + eqId, () => { let best = null; for (const s of allSets()) if (s.eq === eqId && !isCardioSet(s) && better(s, best)) best = s; return best; });
}
function prOfType(type) {
  return memo('prt:' + type, () => { let best = null; for (const s of allSets()) if (s.type === type && !isCardioSet(s) && better(s, best)) best = s; return best; });
}
/* ids of sets that beat every earlier set on the same equipment (first-ever set excluded) */
function prFlags() {
  return memo('prFlags', () => {
    // A PR is the day's best set beating every earlier day on that equipment
    // (a later set out-repping an earlier one in the same session is not a PR).
    const best = {}, flags = new Set(), byDay = {};
    for (const s of allSets()) { if (isCardioSet(s)) continue; ((byDay[s.date] = byDay[s.date] || {})[s.eq] = byDay[s.date][s.eq] || []).push(s); }
    for (const k of Object.keys(byDay).sort()) {
      for (const [eq, list] of Object.entries(byDay[k])) {
        let top = null; for (const s of list) if (better(s, top)) top = s;
        if (best[eq] && better(top, best[eq])) flags.add(top.id);
        if (!best[eq] || better(top, best[eq])) best[eq] = top;
      }
    }
    return flags;
  });
}
function lastSetOfEq(eqId) {
  return memo('lastByEq', () => { const m = {}; for (const s of allSets()) m[s.eq] = s; return m; })[eqId];
}
/* most recent earlier session's sets for this equipment */
function prevSessionOfEq(eqId, beforeKey) {
  let list = allSets().filter(s => s.eq === eqId && s.date < beforeKey);
  if (!list.length) return null;
  // after a deload, the session to build on is the last normal one: light deload sessions (or ones marked 가볍게)
  // would set the table to 3 rows and the targets to deload weights. Kept only when nothing else exists.
  if (typeof deloadOn === 'function' && !deloadOn(beforeKey)) { const real = list.filter(s => !deloadOn(s.date) && (dayRO(s.date).effort || {})[eqId] !== 'light'); if (real.length) list = real; }
  const d = list[list.length - 1].date;
  return { date: d, sets: list.filter(s => s.date === d) };
}
function musclesOfDay(k) {
  const d = dayRO(k);
  const auto = new Set((d.sets || []).map(s => s.m).filter(Boolean));
  // a part shows only with real work that day (3+ sets and 20%+ of the day): one accessory doesn't make it a back day
  const n = {}, ss = (d.sets || []).filter(s => s.m); for (const s of ss) n[s.m] = (n[s.m] || 0) + 1;
  const top = Object.keys(n).sort((a, b) => n[b] - n[a]);
  // arms/shoulders/core are usually add-ons: 4+ sets is enough to show them
  const shown = new Set([...top.filter((m, i) => i === 0 || (n[m] >= 3 && n[m] / ss.length >= 0.2) || (['팔', '어깨', '코어'].includes(m) && n[m] >= 4)), ...(d.done || [])]);
  return { auto, all: [...top.filter(m => shown.has(m)), ...MUSCLES.filter(m => shown.has(m) && !n[m])] };
}
// a walk the watch picked up is daily movement, not a workout: it doesn't make the day a training day
const isWalkImport = s => !!s.src && /걷기/.test(s.sport || '');
// lifted today: decides whether the suggestion is for today or tomorrow (a run or walk leaves today's lifting open)
function liftedDay(k) { const d = dayRO(k); return (d.sets || []).some(s => !isCardioSet(s)) || (d.done && d.done.length > 0); }
function trainedDay(k) { const d = dayRO(k); return (d.sets || []).some(s => !isWalkImport(s)) || (d.done && d.done.length > 0); }

function allFoods() { return memo('allFoods', () => DB.customFoods.concat(FOODS)); }
function foodById(id) { return memo('foodMap', () => { const m = {}; for (const f of allFoods()) m[f.id] = f; return m; })[id]; }
function mealTotals(meals) {
  const t = { k: 0, p: 0, c: 0, f: 0 };
  for (const m of meals || []) { t.k += +m.k || 0; t.p += +m.p || 0; t.c += +m.c || 0; t.f += +m.f || 0; }
  return t;
}
/* all body-weight readings (daily check-in + InBody), oldest first */
function weightSeries() {
  return memo('wseries', () => {
    const m = {};
    for (const e of DB.inbody) if (e.weight) m[e.date] = +e.weight;
    for (const k of Object.keys(DB.days)) { const c = (DB.days[k].check || {}); if (c.bw) m[k] = +c.bw; }
    return Object.keys(m).sort().map(k => ({ date: k, w: m[k] }));
  });
}
function latestBodyweight() {
  const ws = weightSeries();
  if (ws.length && daysBetween(ws[ws.length - 1].date, today()) <= 21) return ws[ws.length - 1].w;
  if (DB.settings.bw) return +DB.settings.bw;
  return ws.length ? ws[ws.length - 1].w : null;
}
/* weekly change from 7-day averages (smooths day-to-day water swings) */
function weightTrend() {
  const ws = weightSeries(); if (ws.length < 4) return null;
  const t = today(), pts = ws.filter(x => x.date >= addDays(t, -20) && x.date <= t);
  const cur = pts.length ? pts.slice(-3).reduce((a, x) => a + x.w, 0) / Math.min(3, pts.length) : null;
  if (pts.length < 6 || daysBetween(pts[0].date, pts[pts.length - 1].date) < 10) return { cur };
  // least-squares slope over the last 3 weeks, in kg per day
  const xs = pts.map(x => daysBetween(pts[0].date, x.date)), ys = pts.map(x => x.w), n = pts.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0; for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const d = den ? num / den * 7 : 0;
  return { cur, d, pct: d / my * 100 };
}

/* ===== 7.21: recap, milestones, meaningful PRs ===== */
// days each piece of equipment was used (strength), for "is this PR meaningful" and the grouped picker
function eqDays() { return memo('eqDays', () => { const d = {}; for (const s of allSets()) { if (isCardioSet(s)) continue; (d[s.eq] = d[s.eq] || new Set()).add(s.date); } return d; }); }
// a PR worth celebrating: on equipment done on 3+ earlier days (a second-ever session always "beats" the first)
function meaningfulPR(eqId, k) { const S = eqDays()[eqId]; if (!S) return false; let n = 0; for (const x of S) if (x < k) n++; return n >= 3; }
// a run (not a walk): watch/phone runs, treadmill, or a typed-in run
const isRunSet = s => isCardioSet(s) && !isWalkImport(s) && (/러닝|달리기|트레드밀/.test(s.sport || '') || (!s.sport && /run|tread/i.test(s.eq || '') && +s.km > 0));
function monthRecap(ym) {
  const [y, m] = ym.split('-').map(Number), last = new Date(y, m, 0).getDate(), a = `${ym}-01`, b = `${ym}-${String(last).padStart(2, '0')}`;
  const all = setsBetween(a, b), str = all.filter(s => !isCardioSet(s)), runs = all.filter(isRunSet);
  const days = [...new Set(str.map(s => s.date))].sort(), vol = str.reduce((x, s) => x + setKg(s) * (+s.r || 0), 0);
  const byDay = {}; for (const s of str) byDay[s.date] = (byDay[s.date] || 0) + setKg(s) * (+s.r || 0);
  const maxDay = Object.entries(byDay).sort((p, q) => q[1] - p[1])[0] || null;
  // PRs that mean something, and the biggest jump over the old best
  const flags = prFlags(), prs = str.filter(s => flags.has(s.id) && meaningfulPR(s.eq, s.date));
  let best = null;
  for (const s of prs) { let old = null; for (const x of allSets()) if (x.eq === s.eq && x.date < s.date && !isCardioSet(x) && better(x, old)) old = x;
    const pct = old ? setE1(s) / Math.max(1, setE1(old)) - 1 : 0; if (!best || pct > best.pct) best = { s, old, pct, name: (eqById(s.eq) || s).name }; }
  const mv = muscleVolume(str).direct, topPart = STRENGTH_MUSCLES.map(k => [k, mv[k]]).sort((p, q) => q[1] - p[1])[0];
  let streak = 0, run = 0, prev = null; for (const k of [...new Set(all.filter(s => !isWalkImport(s)).map(s => s.date))].sort()) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; streak = Math.max(streak, run); prev = k; }
  return { ym, y, m, a, b, days, nDays: days.length, nSets: str.length, vol, maxDay, prs, best, topPart: topPart && topPart[1] ? topPart : null, streak,
    runKm: Math.round(runs.reduce((x, s) => x + (+s.km || 0), 0) * 10) / 10, reg: regionTotals(a, b) };
}
// all-time milestones, bronze → diamond, on three tracks
const TIERS = [['브론즈', '#b87333'], ['실버', '#9aa4ad'], ['골드', '#d4a017'], ['플래티넘', '#3fb1a3'], ['다이아', '#4f7cff']];
const MILES = [
  { id: 'vol', l: '누적 볼륨', u: '톤', steps: [10, 50, 100, 250, 500], val: L => L.filter(s => !isCardioSet(s)).reduce((x, s) => x + setKg(s) * (+s.r || 0), 0) / 1000 },
  { id: 'days', l: '운동한 날', u: '일', steps: [10, 30, 60, 100, 200], val: L => new Set(L.filter(s => !isWalkImport(s)).map(s => s.date)).size },
  { id: 'run', l: '누적 러닝', u: 'km', steps: [10, 50, 100, 300, 500], val: L => L.filter(isRunSet).reduce((x, s) => x + (+s.km || 0), 0) },
];
function milestones(upto) {
  const L = upto ? allSets().filter(s => s.date <= upto) : allSets();
  return MILES.map(M => { const v = M.val(L); let t = -1; M.steps.forEach((x, i) => { if (v >= x) t = i; });
    const next = M.steps[t + 1]; return { ...M, v, t, next, frac: next ? Math.min(1, (v - (t >= 0 ? M.steps[t] : 0)) / (next - (t >= 0 ? M.steps[t] : 0))) : 1 }; });
}
// share any canvas: native share sheet in the app, the browser's share or a download on the web
/* save a canvas as a picture: phone gallery (Pictures/오운완) in the app, download on the web */
async function saveCanvas(c, name) {
  const url = c.toDataURL('image/png');
  if (isNative && P.WearBridge && P.WearBridge.saveImage) {
    try { await P.WearBridge.saveImage({ data: url.split(',')[1], name }); toast('갤러리에 저장했어요 (사진 › 오운완)'); return true; } catch (e) {}
    return shareCanvas(c, name, false); // older phones / no gallery access: share sheet instead
  }
  const bin = atob(url.split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: 'image/png' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('이미지를 저장했어요');
  return true;
}
async function shareCanvas(c, name, story) {
  const url = c.toDataURL('image/png');
  if (isNative && P.Filesystem && P.Share) {
    try { const r = await P.Filesystem.writeFile({ path: name, data: url.split(',')[1], directory: 'CACHE' }); await P.Share.share({ files: [r.uri], dialogTitle: '공유' }); if (story) toast('Instagram → 스토리를 고르면 꽉 찬 화면으로 올라가요'); return; }
    catch (e) { if (/cancel/i.test(String(e && e.message || e))) return; }
  }
  const bin = atob(url.split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const blob = new Blob([u8], { type: 'image/png' });
  try { const file = new File([blob], name, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; } } catch (e) {}
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('이미지를 저장했어요');
}
async function shareText(text, title) {
  if (isNative && P.Share) { try { await P.Share.share({ title: title || '오운완', text, dialogTitle: '보내기' }); return; } catch (e) { if (/cancel/i.test(String(e && e.message || e))) return; } }
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast('복사했어요 — 카톡에 붙여넣어 보내세요'); } catch (e) { toast('복사하지 못했어요'); }
}
/* share codes: a routine or a gym's machines as one line of text (no server). Custom machines travel with the routine. */
const b64e = s => btoa(unescape(encodeURIComponent(s))), b64d = s => decodeURIComponent(escape(atob(s)));
function eqDef(e) { return { id: e.id, name: e.name, brand: e.brand || '', m: e.m, type: e.type || typeOfEq(e), unit: DB.eqUnit[e.id] || undefined }; }
function routineCode(name, list) {
  const custom = list.map(([id]) => (DB.customEq || []).find(e => e.id === id)).filter(Boolean).map(eqDef);
  return `오운완 루틴 「${name}」 — 오운완 앱 → 루틴 → 코드로 받기에 붙여넣으세요\nOUNWAN-R1:${b64e(JSON.stringify({ n: name, l: list, eq: custom }))}`;
}
function gymCode() {
  const L = (DB.customEq || []).map(eqDef);
  return `오운완 헬스장 기구 ${L.length}개 — 오운완 앱 → 설정 → 내 헬스장 → 코드로 받기에 붙여넣으세요\nOUNWAN-G1:${b64e(JSON.stringify({ eq: L, gym: DB.settings.gym || [] }))}`;
}
// add the sender's machines (matching ones by name + brand are reused), return old id → my id
function mergeEq(defs) {
  const map = {}, key = e => norm(`${e.name}${e.brand || ''}`); let added = 0;
  for (const d of defs || []) {
    if (!d || !d.name || !d.m) continue;
    const hit = allEq().find(e => key(e) === key(d));
    if (hit) { map[d.id] = hit.id; continue; }
    const id = 'c' + uid(); DB.customEq.push({ id, name: String(d.name).slice(0, 40), brand: String(d.brand || '').slice(0, 30), m: d.m, type: d.type, custom: true });
    if (d.unit === 'kg' || d.unit === 'lb') DB.eqUnit[id] = d.unit; map[d.id] = id; added++;
  }
  return { map, added };
}
function readCode(text) {
  const m = String(text || '').match(/OUNWAN-([RG])1:([A-Za-z0-9+/=]+)/); if (!m) return null;
  try { return { kind: m[1], data: JSON.parse(b64d(m[2])) }; } catch (e) { return null; }
}

/* one side at a time (single-arm row, lunge…): each set keeps left and right reps; r is the weaker side, so targets follow it */
const sideOn = id => !!(DB.eqSide || {})[id];

/* one-time hints: shown once, one per screen, never again after dismissing */
const HINT_KEYS = ['h_tc', 'h_gs', 'tab_records', 'tab_analysis', 'tab_body'];
function seen(k) { return !!((DB.settings.seen || {})[k]); }
function markSeen(k) { DB.settings.seen = DB.settings.seen || {}; if (!DB.settings.seen[k]) { DB.settings.seen[k] = 1; save(); } }
function trainedDays() { let n = 0; for (const k in DB.days) if (trainedDay(k)) n++; return n; }
let hintShown = false; // reset each render: one hint per screen
function hintHtml(k, html) {
  if (hintShown || seen(k) || (state.sheet && state.sheet.kind === 'tutorial')) return '';
  hintShown = true;
  return `<div class="hint1"><span>${html}</span><button data-act="hint-x" data-k="${k}" aria-label="닫기">✕</button></div>`;
}
// people who already use the app see none of the getting-started hints
function declineMigrate() {
  if (DB.settings.declMig) return; DB.settings.declMig = 1;
  for (const c of DB.customEq || []) if (/디클라인|decline/i.test(c.name || '') && !/푸시|push/i.test(c.name || '') && /체스트 프레스|벤치프레스/.test(c.type || '')) c.type = '디클라인 프레스';
  save();
}
function hintsMigrate() {
  if (DB.settings.seenInit) return;
  DB.settings.seenInit = 1;
  if (trainedDays() >= 1) { DB.settings.seen = DB.settings.seen || {}; HINT_KEYS.forEach(k => { DB.settings.seen[k] = 1; }); }
  if (Object.keys(DB.eqTempo || {}).length || DB.settings.tcVoice) DB.settings.tcUsed = 1;
  save();
}
